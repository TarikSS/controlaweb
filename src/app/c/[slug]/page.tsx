import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/server";
import { reais } from "@/lib/formato";
import { BotaoAdicionar, LinkCarrinho } from "./Carrinho";

// Catálogo público: visitante não tem acesso ao banco, então o servidor lê com a service role
// e devolve só o necessário (produtos ativos com saldo).
async function carregarLoja(slug: string) {
  const admin = createAdminClient();
  const { data: loja } = await admin.from("lojas").select("id, nome, slug, catalogo_texto").eq("slug", slug).eq("ativa", true).eq("catalogo_ativo", true).maybeSingle();
  return { admin, loja };
}

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const { loja } = await carregarLoja((await params).slug);
  return { title: loja ? `${loja.nome} · Catálogo` : "Catálogo" };
}

export default async function CatalogoPage({ params, searchParams }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const { admin, loja } = await carregarLoja(slug);
  if (!loja) notFound();
  const cat = typeof sp.cat === "string" ? sp.cat : "";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";

  let consulta = admin.from("produtos_saldo").select("id, nome, descricao, fotos, valor_venda, disponivel, categoria_id")
    .eq("loja_id", loja.id).eq("ativo", true).gt("disponivel", 0).gt("valor_venda", 0).order("posicao").order("criado_em", { ascending: false }).limit(300);
  if (cat) consulta = consulta.eq("categoria_id", cat);
  if (q) consulta = consulta.ilike("nome", `%${q.replace(/[%_]/g, "")}%`);
  const [{ data: produtos }, { data: categorias }] = await Promise.all([
    consulta,
    admin.from("categorias").select("id, nome").eq("loja_id", loja.id).order("nome"),
  ]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href={`/c/${slug}`} className="text-lg font-semibold">{loja.nome}</Link>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/cliente" className="text-zinc-500">Minha conta</Link>
            <LinkCarrinho slug={slug} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-4 p-4">
        {loja.catalogo_texto && <p className="whitespace-pre-line text-sm text-zinc-600">{loja.catalogo_texto}</p>}
        <form className="flex gap-2">
          {cat && <input type="hidden" name="cat" value={cat} />}
          <input name="q" defaultValue={q} placeholder="Buscar produto" className="campo" />
          <button className="botao-sec">Buscar</button>
        </form>
        {!!categorias?.length && (
          <nav className="flex gap-2 overflow-x-auto pb-1">
            <Link href={`/c/${slug}`} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${!cat ? "bg-emerald-600 text-white" : "border bg-white"}`}>Tudo</Link>
            {categorias.map((c) => (
              <Link key={c.id} href={`/c/${slug}?cat=${c.id}`} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${cat === c.id ? "bg-emerald-600 text-white" : "border bg-white"}`}>{c.nome}</Link>
            ))}
          </nav>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {(produtos ?? []).map((p) => (
            <div key={p.id} className="cartao flex flex-col overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.fotos?.[0] ? <img src={p.fotos[0]} alt={p.nome} className="aspect-square w-full object-cover" loading="lazy" /> : <div className="aspect-square bg-zinc-100" />}
              <div className="flex flex-1 flex-col gap-1 p-3">
                <p className="line-clamp-2 text-sm font-medium">{p.nome}</p>
                {p.descricao && <p className="line-clamp-2 text-xs text-zinc-500">{p.descricao}</p>}
                <p className="mt-auto pt-1 text-lg font-semibold">{reais(Number(p.valor_venda))}</p>
                <p className="text-xs text-zinc-400">{p.disponivel === 1 ? "Última unidade" : `${p.disponivel} disponíveis`}</p>
                <BotaoAdicionar slug={slug} item={{ id: p.id, nome: p.nome, valor: Number(p.valor_venda), foto: p.fotos?.[0] ?? null, max: p.disponivel }} />
              </div>
            </div>
          ))}
        </div>
        {!produtos?.length && <p className="py-16 text-center text-sm text-zinc-500">Nenhum produto disponível{q || cat ? " com esse filtro" : " no momento"}.</p>}
      </main>
    </div>
  );
}
