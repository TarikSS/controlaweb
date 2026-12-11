"use server";

import { headers } from "next/headers";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { iniciarPagamento } from "@/lib/pagamentos";

type Resultado = { ir?: string; limpar?: boolean };

/** Reserva os itens (15 min, com trava de estoque no banco) e abre o pagamento. */
export async function finalizarCompra(slug: string, itens: { produto_id: string; qtd: number }[], metodo: "pix" | "cartao"): Promise<Resultado> {
  const volta = (msg: string): Resultado => ({ ir: `/c/${slug}/carrinho?erro=${encodeURIComponent(msg)}` });
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return { ir: `/entrar?voltar=${encodeURIComponent(`/c/${slug}/carrinho`)}&loja=${slug}` };

  const admin = createAdminClient();
  const [{ data: loja }, { data: comprador }] = await Promise.all([
    admin.from("lojas").select("id").eq("slug", slug).eq("ativa", true).eq("catalogo_ativo", true).maybeSingle(),
    admin.from("compradores").select("id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!loja) return volta("Este catálogo está fechado.");
  if (!comprador) return volta("Entre com o seu WhatsApp para comprar.");
  const limpos = itens.filter((i) => /^[0-9a-f-]{36}$/i.test(i.produto_id)).slice(0, 50).map((i) => ({ produto_id: i.produto_id, qtd: Math.max(1, Math.min(50, Math.floor(i.qtd))) }));
  if (!limpos.length) return volta("Carrinho vazio.");

  const { data: ids, error } = await admin.rpc("reservar_catalogo", { p_loja: loja.id, p_comprador: comprador.id, p_itens: limpos });
  if (error) return volta(error.message.replace(/^.*?: /, ""));

  const origem = `https://${(await headers()).get("host")}`;
  try {
    const r = await iniciarPagamento({ lojaId: loja.id, compradorId: comprador.id, metodo, vendaIds: ids as string[], origem });
    return { limpar: true, ir: r.link ?? `/cliente/pagamento/${r.pagamentoId}` };
  } catch (e) {
    // a reserva fica em "Meus pedidos" até vencer; o cliente pode tentar pagar de lá
    return { limpar: true, ir: `/cliente?erro=${encodeURIComponent((e as Error).message)}` };
  }
}
