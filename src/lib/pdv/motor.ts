import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import * as wa from "@/lib/whatsapp/evolution";
import { apurar, eventosDoBanco } from "@/lib/regras/apuracao";
import { arredondarParaCima, formatarReais, opcoesLeilao, type Faixa } from "@/lib/regras/enquete";
import { dataHoraBR } from "@/lib/regras/datas";

// Motor dos PDVs. Chamado a cada minuto pelo agendamento do Supabase (/api/cron/pdvs).
// Cada chamada: abre os PDVs agendados, envia um lote de itens e encerra os que passaram do horário.
// Tudo é retomável: se uma chamada cair no meio, a próxima continua de onde parou, sem duplicar.

const LOTE = 6;                 // itens por chamada
const ORCAMENTO_MS = 200_000;   // para de enviar antes do limite de tempo da Vercel

type Admin = ReturnType<typeof createAdminClient>;
type Pdv = {
  id: string; loja_id: string; nome: string; tipo: "leilao" | "venda_direta"; grupo_id: string | null;
  abertura: string | null; encerramento: string | null; prazo_pagamento: string | null; mensagem_abertura_enviada: boolean;
};

export async function processarPdvs(origem: string) {
  const admin = createAdminClient();
  const inicio = Date.now();
  const agora = new Date().toISOString();
  const resumo: string[] = [];

  // 1) Abre os agendados ("abrir sozinho")
  const { data: abertos } = await admin.from("pdvs")
    .update({ status: "execucao", iniciado_em: agora })
    .eq("status", "preparacao").eq("abrir_sozinho", true).lte("abertura", agora)
    .select("id, nome");
  for (const p of abertos ?? []) resumo.push(`aberto: ${p.nome}`);

  // 2) PDVs em execução
  const { data: pdvs } = await admin.from("pdvs")
    .select("id, loja_id, nome, tipo, grupo_id, abertura, encerramento, prazo_pagamento, mensagem_abertura_enviada")
    .eq("status", "execucao").is("encerrado_em", null).order("abertura");

  for (const pdv of (pdvs ?? []) as Pdv[]) {
    try {
      const passouDoHorario = !!pdv.encerramento && new Date(pdv.encerramento) <= new Date();
      if (passouDoHorario) {
        resumo.push(await tentarEncerrar(admin, pdv, origem));
        continue;
      }
      if (Date.now() - inicio > ORCAMENTO_MS) continue;
      resumo.push(await enviarLote(admin, pdv, inicio));
    } catch (e) {
      await log(admin, pdv, "erro_motor", { erro: (e as Error).message });
      resumo.push(`erro em ${pdv.nome}: ${(e as Error).message}`);
    }
  }
  return resumo;
}

async function contexto(admin: Admin, pdv: Pdv) {
  const [{ data: loja }, { data: grupo }] = await Promise.all([
    admin.from("lojas").select("whatsapp_instancia, whatsapp_status, ativa").eq("id", pdv.loja_id).single(),
    pdv.grupo_id ? admin.from("grupos_whatsapp").select("jid_grupo").eq("id", pdv.grupo_id).single() : Promise.resolve({ data: null }),
  ]);
  return { instancia: loja?.whatsapp_instancia as string | null, conectado: loja?.whatsapp_status === "conectado" && loja?.ativa, grupo: grupo?.jid_grupo as string | undefined };
}

async function enviarLote(admin: Admin, pdv: Pdv, inicio: number) {
  const { instancia, conectado, grupo } = await contexto(admin, pdv);
  if (!instancia || !conectado) return `${pdv.nome}: WhatsApp desconectado, aguardando`;
  if (!grupo) return `${pdv.nome}: sem grupo`;

  if (!pdv.mensagem_abertura_enviada) {
    const texto = pdv.tipo === "leilao"
      ? `🔔 *Começou: ${pdv.nome}*\nOs lances são pelas enquetes de cada item. Vale o maior valor; no empate, quem votou primeiro.${pdv.encerramento ? `\nEncerra ${dataHoraBR(pdv.encerramento)}.` : ""}`
      : `🔔 *Começou: ${pdv.nome}*\nPara comprar, marque o valor na enquete do item. Quem marcar primeiro leva.${pdv.encerramento ? `\nEncerra ${dataHoraBR(pdv.encerramento)}.` : ""}`;
    await wa.enviarTexto(instancia, grupo, texto);
    await admin.from("pdvs").update({ mensagem_abertura_enviada: true }).eq("id", pdv.id);
    await wa.pausa(2000, 3000);
  }

  const { data: itens } = await admin.rpc("reservar_itens_envio", { p_pdv: pdv.id, p_qtd: LOTE });
  let enviados = 0;
  for (const item of itens ?? []) {
    // Sem tempo para este item: devolve para a fila da próxima chamada
    if (Date.now() - inicio > ORCAMENTO_MS) {
      await admin.from("pdv_itens").update({ status: "aguardando" }).eq("id", item.id).eq("status", "enviando");
      continue;
    }
    try {
      await enviarItem(admin, pdv, item, instancia, grupo);
      enviados++;
    } catch (e) {
      await admin.from("pdv_itens").update({ status: "erro", erro: (e as Error).message.slice(0, 300) }).eq("id", item.id);
      await log(admin, pdv, "erro_envio", { item: item.id, erro: (e as Error).message });
    }
    await wa.pausa(); // 3 a 6 segundos entre itens
  }
  return `${pdv.nome}: ${enviados} item(ns) enviado(s)`;
}

type Item = { id: string; produto_id: string; qtd_ofertada: number; opcoes: number[]; ordem: number };

async function enviarItem(admin: Admin, pdv: Pdv, item: Item, instancia: string, grupo: string) {
  const { data: produto } = await admin.from("produtos").select("nome, descricao, fotos, valor_venda").eq("id", item.produto_id).single();
  if (!produto) throw new Error("Produto não encontrado");
  if (!produto.fotos?.[0]) throw new Error("Produto sem foto");

  let valores: (number | null)[];
  if (pdv.tipo === "venda_direta") {
    valores = [arredondarParaCima(Number(produto.valor_venda)), null];
  } else if (item.opcoes?.length) {
    valores = item.opcoes.map(Number);
  } else {
    const { data: f } = await admin.from("faixas_enquete").select("ate_valor, percentuais").eq("loja_id", pdv.loja_id);
    const faixas: Faixa[] = (f ?? []).map((x) => ({ ate_valor: x.ate_valor === null ? null : Number(x.ate_valor), percentuais: x.percentuais.map(Number) }));
    valores = opcoesLeilao(Number(produto.valor_venda), faixas);
  }
  const rotulos = valores.map((v) => (v === null ? "X" : formatarReais(v)));

  const n = `#${item.ordem}`;
  const qtd = pdv.tipo === "venda_direta" && item.qtd_ofertada > 1 ? ` (${item.qtd_ofertada} unidades)` : "";
  await wa.enviarImagem(instancia, grupo, produto.fotos[0], `*${n} ${produto.nome}*${qtd}${produto.descricao ? `\n\n${produto.descricao}` : ""}`);
  await wa.pausa(1500, 2500);
  const titulo = `${pdv.tipo === "leilao" ? "🔨" : "🛒"} ${n} ${produto.nome}`.slice(0, 250);
  const mensagemId = await wa.enviarEnquete(instancia, grupo, titulo, rotulos);

  await admin.from("enquetes").insert({ loja_id: pdv.loja_id, pdv_item_id: item.id, grupo_jid: grupo, mensagem_id: mensagemId, titulo, opcoes: rotulos, valores });
  await admin.from("pdv_itens").update({ status: "enviado", enviado_em: new Date().toISOString(), id_enquete: mensagemId, opcoes: valores.filter((v) => v !== null), erro: null }).eq("id", item.id);
}

/** Apura e encerra. Só um processo consegue (trava pelo encerrado_em). */
async function tentarEncerrar(admin: Admin, pdv: Pdv, origem: string) {
  // Ainda há itens sendo enviados por outra chamada: espera o próximo minuto
  const { count: enviando } = await admin.from("pdv_itens").select("id", { count: "exact", head: true }).eq("pdv_id", pdv.id).eq("status", "enviando");
  if (enviando) return `${pdv.nome}: aguardando lote terminar para encerrar`;

  const { data: trava } = await admin.from("pdvs").update({ encerrado_em: new Date().toISOString() }).eq("id", pdv.id).is("encerrado_em", null).select("id");
  if (!trava?.length) return `${pdv.nome}: já encerrado por outra chamada`;

  const encerramento = new Date(pdv.encerramento!);
  const [{ data: itens }, { data: banidosRaw }] = await Promise.all([
    admin.from("pdv_itens").select("id, produto_id, qtd_ofertada, status").eq("pdv_id", pdv.id),
    admin.from("loja_banidos").select("telefone").eq("loja_id", pdv.loja_id),
  ]);
  const banidos = new Set((banidosRaw ?? []).map((b) => b.telefone));
  let vendidos = 0;

  for (const item of itens ?? []) {
    if (item.status !== "enviado") {
      await admin.from("pdv_itens").update({ status: "retornado" }).eq("id", item.id);
      continue;
    }
    const { data: enquete } = await admin.from("enquetes").select("id, valores").eq("pdv_item_id", item.id).maybeSingle();
    const { data: votos } = enquete
      ? await admin.from("votos").select("telefone, nome_whatsapp, opcao_index, votado_em").eq("enquete_id", enquete.id)
      : { data: [] };
    const vencedores = apurar({
      tipo: pdv.tipo,
      valores: (enquete?.valores ?? []).map((v: number | null) => (v === null ? null : Number(v))),
      qtdOfertada: item.qtd_ofertada,
      eventos: eventosDoBanco(votos ?? []),
      encerramento,
      banidos,
    });

    for (const v of vencedores) {
      const compradorId = await comprador(admin, v.telefone, v.nome ?? null);
      await admin.from("vendas").insert({
        loja_id: pdv.loja_id, comprador_id: compradorId, produto_id: item.produto_id, pdv_item_id: item.id,
        origem: "pdv", valor: v.valor, status: "pendente", prazo: pdv.prazo_pagamento,
      });
      vendidos++;
    }
    await admin.from("pdv_itens").update({ status: vencedores.length ? "vendido" : "retornado" }).eq("id", item.id);
  }

  await admin.from("pdvs").update({ status: vendidos ? "pagamento_envio" : "finalizado" }).eq("id", pdv.id);

  const { instancia, conectado, grupo } = await contexto(admin, pdv);
  if (instancia && conectado && grupo) {
    await wa.enviarTexto(instancia, grupo,
      `🏁 *Encerrado: ${pdv.nome}*\n${vendidos ? `${vendidos} arremate(s)! Veja quem levou: ${origem}/resultados/${pdv.id}\n\nPara pagar, entre com o seu WhatsApp em: ${origem}/entrar` : "Desta vez não houve arremates."}`,
    ).catch((e) => log(admin, pdv, "erro_envio", { etapa: "mensagem_final", erro: (e as Error).message }));
  }
  await log(admin, pdv, "encerrado", { vendidos });
  return `${pdv.nome}: encerrado com ${vendidos} venda(s)`;
}

/** Acha ou cria o comprador pelo telefone (ou pelo código LID, quando o telefone veio oculto). */
async function comprador(admin: Admin, identificacao: string, nome: string | null) {
  const ehLid = !/^\d+$/.test(identificacao);
  const { data: existente } = await admin.from("compradores").select("id, nome")
    .eq(ehLid ? "lid_whatsapp" : "telefone", identificacao).maybeSingle();
  if (existente) {
    if (!existente.nome && nome) await admin.from("compradores").update({ nome }).eq("id", existente.id);
    return existente.id as string;
  }
  const { data, error } = await admin.from("compradores")
    .insert({ telefone: ehLid ? `lid:${identificacao}` : identificacao, lid_whatsapp: ehLid ? identificacao : null, nome })
    .select("id").single();
  if (error) throw new Error(`Comprador: ${error.message}`);
  return data.id as string;
}

async function log(admin: Admin, pdv: Pdv, tipo: string, detalhes: Record<string, unknown>) {
  await admin.from("log_eventos").insert({ loja_id: pdv.loja_id, pdv_id: pdv.id, tipo, detalhes });
}
