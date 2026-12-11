import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { FinalizarCompra } from "./FinalizarCompra";

export default async function CarrinhoPage({ params, searchParams }: PageProps<"/c/[slug]/carrinho">) {
  const { slug } = await params;
  const sp = await searchParams;
  const admin = createAdminClient();
  const { data: loja } = await admin.from("lojas").select("id, nome").eq("slug", slug).eq("ativa", true).eq("catalogo_ativo", true).maybeSingle();
  if (!loja) notFound();
  const { data: { user } } = await (await createClient()).auth.getUser();
  const { data: taxa } = await admin.from("configuracoes").select("valor").eq("loja_id", loja.id).eq("chave", "taxa_cartao_percentual").maybeSingle();

  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Carrinho · {loja.nome}</h1>
        <Link href={`/c/${slug}`} className="text-sm text-emerald-700">← Continuar comprando</Link>
      </div>
      {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{String(sp.erro)}</p>}
      <FinalizarCompra slug={slug} logado={!!user} taxaCartao={Number(taxa?.valor ?? 0)} />
    </div>
  );
}
