import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { obterCredenciais } from "@/lib/credenciais";
import { cotar, emitirEtiqueta, type Cotacao, type EnderecoSF } from "@/lib/superfrete";
import { escolherCaixa, montarPacote, PADRAO_ITEM, type Caixa, type ItemEnvio } from "@/lib/regras/caixas";

export type Endereco = { apelido?: string; nome: string; cep: string; endereco: string; numero: string; complemento?: string; bairro: string; cidade: string; uf: string };

type Admin = ReturnType<typeof createAdminClient>;

/** Itens do cofre do comprador naquela loja, com peso e medidas (do produto, da categoria ou padrão). */
async function itensDoCofre(admin: Admin, lojaId: string, compradorId: string, cofreIds: string[]) {
  const { data } = await admin.from("cofre_itens")
    .select("id, status, vendas!inner(id, valor, loja_id, comprador_id, produtos(nome, peso_g, altura_cm, largura_cm, comprimento_cm, categorias(peso_padrao_g, caixa_padrao_id)))")
    .in("id", cofreIds).eq("status", "guardado");
  type Linha = { id: string; vendas: { valor: number; loja_id: string; comprador_id: string; produtos: { nome: string; peso_g: number | null; altura_cm: number | null; largura_cm: number | null; comprimento_cm: number | null; categorias: { peso_padrao_g: number | null } | null } | null } };
  const linhas = ((data ?? []) as unknown as Linha[]).filter((l) => l.vendas.loja_id === lojaId && l.vendas.comprador_id === compradorId);
  return linhas.map((l) => {
    const p = l.vendas.produtos;
    const item: ItemEnvio = {
      altura: Number(p?.altura_cm) || PADRAO_ITEM.altura,
      largura: Number(p?.largura_cm) || PADRAO_ITEM.largura,
      comprimento: Number(p?.comprimento_cm) || PADRAO_ITEM.comprimento,
      peso: Number(p?.peso_g) || Number(p?.categorias?.peso_padrao_g) || PADRAO_ITEM.peso,
    };
    return { cofreId: l.id, nome: p?.nome ?? "Produto", valor: Number(l.vendas.valor), item };
  });
}

/** Cota o frete dos itens escolhidos do cofre para um endereço. */
export async function cotarEnvio(lojaId: string, compradorId: string, cofreIds: string[], cep: string) {
  const admin = createAdminClient();
  const cred = await obterCredenciais(lojaId);
  if (!cred.superfrete_token || !cred.remetente.cep) throw new Error("Esta loja ainda não configurou os envios.");
  const itens = await itensDoCofre(admin, lojaId, compradorId, cofreIds);
  if (!itens.length) throw new Error("Escolha os itens do cofre.");
  const { data: caixasRaw } = await admin.from("caixas").select("id, nome, altura_cm, largura_cm, comprimento_cm, peso_g").eq("loja_id", lojaId);
  const caixas: Caixa[] = (caixasRaw ?? []).map((c) => ({ id: c.id, nome: c.nome, altura: Number(c.altura_cm), largura: Number(c.largura_cm), comprimento: Number(c.comprimento_cm), peso: Number(c.peso_g) }));
  const caixa = escolherCaixa(itens.map((i) => i.item), caixas);
  const pacote = montarPacote(itens.map((i) => i.item), caixa);
  const valor = itens.reduce((s, i) => s + i.valor, 0);
  const opcoes = await cotar(cred.superfrete_token, cred.remetente.cep, cep.replace(/\D/g, ""), pacote, valor);
  return { itens, caixa, pacote, valor, opcoes };
}

/** Cria o pedido de envio (aguardando pagamento do frete) e separa os itens do cofre. */
export async function criarEnvio(lojaId: string, compradorId: string, cofreIds: string[], endereco: Endereco, servicoId: number) {
  const admin = createAdminClient();
  const cot = await cotarEnvio(lojaId, compradorId, cofreIds, endereco.cep);
  const escolhida: Cotacao | undefined = cot.opcoes.find((o) => o.id === servicoId);
  if (!escolhida) throw new Error("Opção de frete indisponível. Cote de novo.");

  const { data: separados } = await admin.from("cofre_itens").update({ status: "em_envio" })
    .in("id", cot.itens.map((i) => i.cofreId)).eq("status", "guardado").select("id");
  if ((separados?.length ?? 0) !== cot.itens.length) {
    if (separados?.length) await admin.from("cofre_itens").update({ status: "guardado" }).in("id", separados.map((s) => s.id));
    throw new Error("Algum item já está em outro envio. Atualize a página.");
  }

  const { data: envio, error } = await admin.from("envios").insert({
    loja_id: lojaId, comprador_id: compradorId, cofre_item_ids: cot.itens.map((i) => i.cofreId), endereco,
    caixa_id: cot.caixa?.id ?? null, peso_g: Math.round(cot.pacote.weight * 1000), valor_frete: escolhida.price,
    servico: `${escolhida.id}|${escolhida.name}|${escolhida.delivery_time}`, status: "aguardando_pagamento",
  }).select("id").single();
  if (error) {
    await admin.from("cofre_itens").update({ status: "guardado" }).in("id", cot.itens.map((i) => i.cofreId));
    throw new Error(error.message);
  }
  return envio.id as string;
}

/** Cancela um envio ainda não pago e devolve os itens ao cofre. */
export async function cancelarEnvio(envioId: string, compradorId?: string) {
  const admin = createAdminClient();
  let q = admin.from("envios").update({ status: "cancelado" }).eq("id", envioId).eq("status", "aguardando_pagamento");
  if (compradorId) q = q.eq("comprador_id", compradorId);
  const { data } = await q.select("cofre_item_ids");
  if (data?.[0]) await admin.from("cofre_itens").update({ status: "guardado" }).in("id", data[0].cofre_item_ids).eq("status", "em_envio");
  return !!data?.length;
}

/** Emite a etiqueta no SuperFrete (paga com o saldo da carteira da loja). Chamado quando o frete é pago. */
export async function gerarEtiqueta(envioId: string) {
  const admin = createAdminClient();
  const { data: envio } = await admin.from("envios").select("id, loja_id, comprador_id, status, endereco, servico, cofre_item_ids, peso_g, caixa_id, superfrete_id").eq("id", envioId).single();
  if (!envio || envio.status !== "pago" || envio.superfrete_id) return;
  const cred = await obterCredenciais(envio.loja_id);
  if (!cred.superfrete_token) throw new Error("Loja sem token do SuperFrete");

  const { data: comprador } = await admin.from("compradores").select("nome").eq("id", envio.comprador_id).single();
  const { data: itensRaw } = await admin.from("cofre_itens").select("vendas(valor, produtos(nome))").in("id", envio.cofre_item_ids);
  const produtos = ((itensRaw ?? []) as unknown as { vendas: { valor: number; produtos: { nome: string } | null } }[])
    .map((i) => ({ name: i.vendas.produtos?.nome ?? "Produto", quantity: 1, unitary_value: Number(i.vendas.valor) }));
  const valor = produtos.reduce((s, p) => s + p.unitary_value, 0);
  const { data: caixa } = envio.caixa_id ? await admin.from("caixas").select("altura_cm, largura_cm, comprimento_cm").eq("id", envio.caixa_id).single() : { data: null };
  const pacote = {
    height: Math.max(2, Math.ceil(Number(caixa?.altura_cm) || 5)), width: Math.max(11, Math.ceil(Number(caixa?.largura_cm) || 11)),
    length: Math.max(16, Math.ceil(Number(caixa?.comprimento_cm) || 16)), weight: Math.max(0.1, (envio.peso_g ?? 100) / 1000),
  };

  const r = cred.remetente;
  const e = envio.endereco as Endereco;
  const de: EnderecoSF = { name: r.nome ?? "", address: r.endereco ?? "", number: r.numero, complement: r.complemento, district: r.bairro ?? "", city: r.cidade ?? "", state_abbr: r.uf ?? "", postal_code: r.cep ?? "" };
  const para: EnderecoSF = { name: e.nome || comprador?.nome || "Cliente", address: e.endereco, number: e.numero, complement: e.complemento, district: e.bairro, city: e.cidade, state_abbr: e.uf, postal_code: e.cep.replace(/\D/g, "") };

  const etiqueta = await emitirEtiqueta(cred.superfrete_token, {
    de, para, servico: Number(String(envio.servico).split("|")[0]) || 1, pacote, produtos, valorDeclarado: valor, referencia: envio.id,
  });
  await admin.from("envios").update({ superfrete_id: etiqueta.id, codigo_rastreio: etiqueta.rastreio, status: "etiqueta_gerada" }).eq("id", envio.id);
  await admin.from("cofre_itens").update({ status: "enviado" }).in("id", envio.cofre_item_ids);
  await admin.from("log_eventos").insert({ loja_id: envio.loja_id, tipo: "etiqueta_gerada", detalhes: { envio: envio.id, superfrete: etiqueta.id, rastreio: etiqueta.rastreio } });
}
