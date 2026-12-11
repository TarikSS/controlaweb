"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { textoRelatorio } from "@/lib/regras/cobranca";

/** Uma ação só para os botões da tela: relatório, marcar pago ou pagamento não efetuado. */
export async function acaoFinanceiro(f: FormData) {
  const { supabase, loja } = await requireLojista();
  const acao = String(f.get("acao"));
  const vendaIds = f.getAll("venda_id").map(String);
  const voltar = String(f.get("voltar") ?? "/painel/financeiro");
  if (!vendaIds.length) redirect(`${voltar}${voltar.includes("?") ? "&" : "?"}erro=${encodeURIComponent("Marque pelo menos uma venda.")}`);

  const { data: vendas } = await supabase.from("vendas")
    .select("id, valor, status, prazo, comprador_id, compradores(nome, telefone), produtos(nome), pdv_itens(ordem)")
    .eq("loja_id", loja.id).in("id", vendaIds);
  let msg = "";

  if (acao === "relatorio") {
    // Um relatório por cliente, com TODAS as pendências dele na loja (não só as marcadas)
    const compradorIds = [...new Set((vendas ?? []).map((v) => v.comprador_id))];
    const { data: todas } = await supabase.from("vendas")
      .select("valor, status, prazo, comprador_id, compradores(nome, telefone), produtos(nome), pdv_itens(ordem)")
      .eq("loja_id", loja.id).in("comprador_id", compradorIds).in("status", ["pendente", "atrasado"]);
    const host = (await headers()).get("host");
    const fila = [];
    let semTelefone = 0;
    for (const cid of compradorIds) {
      const suas = (todas ?? []).filter((v) => v.comprador_id === cid);
      if (!suas.length) continue;
      const c = suas[0].compradores as unknown as { nome: string | null; telefone: string };
      if (!/^\d+$/.test(c.telefone)) { semTelefone++; continue; }
      const prazos = suas.map((v) => v.prazo).filter(Boolean).sort();
      fila.push({
        loja_id: loja.id, destino: c.telefone, motivo: "relatorio",
        texto: textoRelatorio({
          nomeCliente: c.nome, loja: loja.nome, atrasado: suas.some((v) => v.status === "atrasado"),
          prazo: prazos[0] ? new Date(prazos[0]) : null, linkPagamento: `https://${host}/entrar`,
          itens: suas.map((v) => ({ nome: (v.produtos as unknown as { nome: string } | null)?.nome ?? "Produto", valor: Number(v.valor), ordem: (v.pdv_itens as unknown as { ordem: number } | null)?.ordem })),
        }),
      });
    }
    if (fila.length) await supabase.from("fila_whatsapp").insert(fila);
    msg = `${fila.length} relatório(s) na fila de envio${semTelefone ? ` · ${semTelefone} cliente(s) sem telefone identificado` : ""}. Eles saem aos poucos, com pausas, para proteger o número.`;
  } else if (acao === "pago") {
    const abertas = (vendas ?? []).filter((v) => ["pendente", "atrasado"].includes(v.status)).map((v) => v.id);
    if (abertas.length) {
      await supabase.from("vendas").update({ status: "pago", pago_em: new Date().toISOString() }).in("id", abertas);
      await supabase.from("cofre_itens").upsert(abertas.map((id) => ({ venda_id: id })), { onConflict: "venda_id", ignoreDuplicates: true });
      await supabase.from("log_eventos").insert({ loja_id: loja.id, tipo: "pago_manual", detalhes: { vendas: abertas } });
    }
    msg = `${abertas.length} venda(s) marcada(s) como paga(s) e enviada(s) ao cofre do cliente.`;
  } else if (acao === "nao_efetuado") {
    const abertas = (vendas ?? []).filter((v) => ["pendente", "atrasado"].includes(v.status)).map((v) => v.id);
    if (abertas.length) {
      await supabase.from("vendas").update({ status: "nao_efetuado" }).in("id", abertas);
      await supabase.from("log_eventos").insert({ loja_id: loja.id, tipo: "pagamento_nao_efetuado", detalhes: { vendas: abertas } });
    }
    msg = `${abertas.length} venda(s) cancelada(s). Os produtos voltaram ao estoque.`;
  }
  revalidatePath("/painel/financeiro");
  redirect(`${voltar}${voltar.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}`);
}
