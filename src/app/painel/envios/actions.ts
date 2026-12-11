"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { gerarEtiqueta } from "@/lib/envios";
import { obterCredenciais } from "@/lib/credenciais";
import { linkImpressao } from "@/lib/superfrete";

function voltar(f: FormData, chave: "ok" | "erro", msg: string): never {
  const v = String(f.get("voltar") ?? "/painel/envios");
  redirect(`${v}${v.includes("?") ? "&" : "?"}${chave}=${encodeURIComponent(msg)}`);
}

/** Botões da tela de envios, sempre em lote. */
export async function acaoEnvios(f: FormData) {
  const { supabase, loja } = await requireLojista();
  const acao = String(f.get("acao"));
  const ids = f.getAll("envio_id").map(String);
  if (!ids.length) voltar(f, "erro", "Marque pelo menos um envio.");
  const { data: envios } = await supabase.from("envios")
    .select("id, status, superfrete_id, codigo_rastreio, comprador_id, compradores(nome, telefone)")
    .eq("loja_id", loja.id).in("id", ids);
  const lista = envios ?? [];
  let msg = "";

  if (acao === "etiqueta") {
    let ok = 0; const erros: string[] = [];
    for (const e of lista.filter((x) => x.status === "pago" && !x.superfrete_id)) {
      try { await gerarEtiqueta(e.id); ok++; } catch (err) { erros.push((err as Error).message); }
    }
    msg = `${ok} etiqueta(s) gerada(s).${erros.length ? ` ${erros.length} com erro: ${[...new Set(erros)].join("; ")}` : ""}`;
  } else if (acao === "imprimir") {
    const sf = lista.map((e) => e.superfrete_id).filter(Boolean) as string[];
    if (!sf.length) voltar(f, "erro", "Nenhum dos envios marcados tem etiqueta gerada.");
    const cred = await obterCredenciais(loja.id);
    let url: string | null = null;
    try { url = cred.superfrete_token ? await linkImpressao(cred.superfrete_token, sf) : null; } catch { url = null; }
    if (url) redirect(url);
    voltar(f, "erro", "Não consegui o PDF pelo sistema. Imprima pelo site do SuperFrete (menu Etiquetas): as etiquetas já estão lá.");
  } else if (acao === "postado") {
    const alvo = lista.filter((e) => e.status === "etiqueta_gerada").map((e) => e.id);
    if (alvo.length) await supabase.from("envios").update({ status: "postado" }).in("id", alvo);
    msg = `${alvo.length} envio(s) marcado(s) como postado(s).`;
  } else if (acao === "entregue") {
    const alvo = lista.filter((e) => e.status === "postado").map((e) => e.id);
    if (alvo.length) await supabase.from("envios").update({ status: "entregue" }).in("id", alvo);
    msg = `${alvo.length} envio(s) marcado(s) como entregue(s).`;
  } else if (acao === "rastreio") {
    // Mensagem manual em lote, pela fila (com pausas), só para quem tem telefone e código
    const fila = lista.filter((e) => e.codigo_rastreio && /^\d+$/.test((e.compradores as unknown as { telefone: string } | null)?.telefone ?? ""))
      .map((e) => {
        const c = e.compradores as unknown as { nome: string | null; telefone: string };
        const nome = c.nome?.split(" ")[0];
        return {
          loja_id: loja.id, destino: c.telefone, motivo: "rastreio",
          texto: `Olá${nome ? `, ${nome}` : ""}! Seu pedido da ${loja.nome} foi enviado 📦\nCódigo de rastreio: *${e.codigo_rastreio}*\nAcompanhe: https://rastreamento.correios.com.br/app/index.php?objeto=${e.codigo_rastreio}`,
        };
      });
    if (fila.length) await supabase.from("fila_whatsapp").insert(fila);
    msg = `${fila.length} mensagem(ns) de rastreio na fila.`;
  }
  revalidatePath("/painel/envios");
  voltar(f, "ok", msg);
}
