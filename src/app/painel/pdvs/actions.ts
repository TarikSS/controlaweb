"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { dataLocalBR } from "@/lib/regras/datas";
import { opcoesLeilao, type Faixa } from "@/lib/regras/enquete";

export type EstadoForm = { erro?: string };

function lerDatas(f: FormData) {
  return {
    abertura: dataLocalBR(f.get("abertura")),
    encerramento: dataLocalBR(f.get("encerramento")),
    prazo: dataLocalBR(f.get("prazo_pagamento")),
  };
}

function validarDatas(d: ReturnType<typeof lerDatas>): string | null {
  if (!d.abertura || !d.encerramento) return "Informe a abertura e o encerramento.";
  if (d.encerramento <= d.abertura) return "O encerramento precisa ser depois da abertura.";
  if (d.prazo && d.prazo <= d.encerramento) return "O prazo de pagamento precisa ser depois do encerramento.";
  return null;
}

export async function criarPdv(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const { supabase, loja } = await requireLojista();
  const nome = String(f.get("nome") ?? "").trim();
  const tipo = f.get("tipo") === "venda_direta" ? "venda_direta" : "leilao";
  const grupoId = String(f.get("grupo_id") ?? "");
  const d = lerDatas(f);
  if (!nome) return { erro: "Dê um nome ao PDV." };
  if (!grupoId) return { erro: "Escolha o grupo do WhatsApp." };
  const erroData = validarDatas(d);
  if (erroData) return { erro: erroData };

  const { data: grupo } = await supabase.from("grupos_whatsapp").select("id").eq("loja_id", loja.id).eq("id", grupoId).maybeSingle();
  if (!grupo) return { erro: "Grupo inválido." };

  const { data, error } = await supabase.from("pdvs").insert({
    loja_id: loja.id, nome, tipo, grupo_id: grupoId,
    abertura: d.abertura!.toISOString(), encerramento: d.encerramento!.toISOString(), prazo_pagamento: d.prazo?.toISOString() ?? null,
    abrir_sozinho: f.get("abrir_sozinho") === "on",
  }).select("id").single();
  if (error) return { erro: error.message };
  redirect(`/painel/pdvs/${data.id}`);
}

async function pdvDaLoja(id: string) {
  const ctx = await requireLojista();
  const { data: pdv } = await ctx.supabase.from("pdvs").select("id, tipo, status, encerramento").eq("loja_id", ctx.loja.id).eq("id", id).single();
  if (!pdv) throw new Error("PDV não encontrado");
  return { ...ctx, pdv };
}

export async function atualizarPdv(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const id = String(f.get("id"));
  const { supabase, pdv } = await pdvDaLoja(id);
  if (pdv.status !== "preparacao") return { erro: "Só dá para alterar datas na preparação." };
  const d = lerDatas(f);
  const erroData = validarDatas(d);
  if (erroData) return { erro: erroData };
  await supabase.from("pdvs").update({
    nome: String(f.get("nome") ?? "").trim() || undefined,
    abertura: d.abertura!.toISOString(), encerramento: d.encerramento!.toISOString(), prazo_pagamento: d.prazo?.toISOString() ?? null,
    abrir_sozinho: f.get("abrir_sozinho") === "on",
  }).eq("id", id);
  revalidatePath(`/painel/pdvs/${id}`);
  return {};
}

/** Adiciona produtos ao PDV. Leilão: "qtd" vira N enquetes de 1 unidade. Venda direta: 1 enquete com N unidades. */
export async function adicionarItens(pdvId: string, escolhas: { produtoId: string; qtd: number }[]): Promise<{ erro?: string }> {
  const { supabase, loja, pdv } = await pdvDaLoja(pdvId);
  if (pdv.status !== "preparacao") return { erro: "Só dá para adicionar produtos na preparação." };

  const ids = escolhas.map((e) => e.produtoId);
  const [{ data: saldos }, { data: faixasRaw }, { data: ultimo }] = await Promise.all([
    supabase.from("produtos_saldo").select("id, nome, disponivel, valor_venda, fotos").eq("loja_id", loja.id).in("id", ids),
    supabase.from("faixas_enquete").select("ate_valor, percentuais").eq("loja_id", loja.id),
    supabase.from("pdv_itens").select("ordem").eq("pdv_id", pdvId).order("ordem", { ascending: false }).limit(1),
  ]);
  const faixas: Faixa[] = (faixasRaw ?? []).map((x) => ({ ate_valor: x.ate_valor === null ? null : Number(x.ate_valor), percentuais: x.percentuais.map(Number) }));
  let ordem = ultimo?.[0]?.ordem ?? 0;

  const linhas = [];
  for (const e of escolhas) {
    const p = saldos?.find((s) => s.id === e.produtoId);
    const qtd = Math.max(1, Math.floor(e.qtd));
    if (!p) return { erro: "Produto não encontrado." };
    if (!p.fotos?.length) return { erro: `"${p.nome}" não tem foto.` };
    if (qtd > p.disponivel) return { erro: `"${p.nome}" tem só ${p.disponivel} disponível(is).` };
    if (pdv.tipo === "leilao") {
      let opcoes: number[];
      try { opcoes = opcoesLeilao(Number(p.valor_venda), faixas); } catch (err) { return { erro: `"${p.nome}": ${(err as Error).message}` }; }
      for (let i = 0; i < qtd; i++) linhas.push({ pdv_id: pdvId, produto_id: p.id, qtd_ofertada: 1, opcoes, ordem: ++ordem });
    } else {
      linhas.push({ pdv_id: pdvId, produto_id: p.id, qtd_ofertada: qtd, opcoes: [], ordem: ++ordem });
    }
  }
  const { error } = await supabase.from("pdv_itens").insert(linhas);
  if (error) return { erro: error.message };
  revalidatePath(`/painel/pdvs/${pdvId}`);
  return {};
}

export async function removerItem(f: FormData) {
  const pdvId = String(f.get("pdv_id"));
  const { supabase, pdv } = await pdvDaLoja(pdvId);
  if (pdv.status !== "preparacao") return;
  await supabase.from("pdv_itens").delete().eq("pdv_id", pdvId).eq("id", String(f.get("item_id")));
  revalidatePath(`/painel/pdvs/${pdvId}`);
}

/** Começa agora: o agendamento envia o primeiro lote em até 1 minuto. */
export async function iniciarAgora(f: FormData) {
  const pdvId = String(f.get("pdv_id"));
  const { supabase, pdv } = await pdvDaLoja(pdvId);
  if (pdv.status !== "preparacao") return;
  const { count } = await supabase.from("pdv_itens").select("id", { count: "exact", head: true }).eq("pdv_id", pdvId);
  if (!count) redirect(`/painel/pdvs/${pdvId}?erro=${encodeURIComponent("Adicione produtos antes de iniciar.")}`);
  const agora = new Date();
  await supabase.from("pdvs").update({
    status: "execucao", iniciado_em: agora.toISOString(), abertura: agora.toISOString(),
    ...(pdv.encerramento && new Date(pdv.encerramento) <= agora ? { encerramento: new Date(agora.getTime() + 3600_000).toISOString() } : {}),
  }).eq("id", pdvId);
  revalidatePath(`/painel/pdvs/${pdvId}`);
}

/** Encerra agora: a apuração acontece na próxima rodada do agendamento (até 1 minuto). */
export async function encerrarAgora(f: FormData) {
  const pdvId = String(f.get("pdv_id"));
  const { supabase, pdv } = await pdvDaLoja(pdvId);
  if (pdv.status !== "execucao") return;
  await supabase.from("pdvs").update({ encerramento: new Date().toISOString() }).eq("id", pdvId);
  revalidatePath(`/painel/pdvs/${pdvId}`);
}

export async function reenviarErros(f: FormData) {
  const pdvId = String(f.get("pdv_id"));
  const { supabase, pdv } = await pdvDaLoja(pdvId);
  if (pdv.status !== "execucao") return;
  await supabase.from("pdv_itens").update({ status: "aguardando", erro: null }).eq("pdv_id", pdvId).eq("status", "erro");
  revalidatePath(`/painel/pdvs/${pdvId}`);
}

export async function arquivarPdv(f: FormData) {
  const pdvId = String(f.get("pdv_id"));
  const { supabase, pdv } = await pdvDaLoja(pdvId);
  if (pdv.status === "execucao") return;
  if (pdv.status === "preparacao") await supabase.from("pdv_itens").delete().eq("pdv_id", pdvId); // libera o estoque
  await supabase.from("pdvs").update({ status: "arquivado" }).eq("id", pdvId);
  redirect("/painel/pdvs");
}

export async function finalizarPdv(f: FormData) {
  const pdvId = String(f.get("pdv_id"));
  const { supabase, pdv } = await pdvDaLoja(pdvId);
  if (pdv.status !== "pagamento_envio") return;
  await supabase.from("pdvs").update({ status: "finalizado" }).eq("id", pdvId);
  revalidatePath(`/painel/pdvs/${pdvId}`);
}
