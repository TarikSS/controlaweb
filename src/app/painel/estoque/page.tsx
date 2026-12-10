import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { reais } from "@/lib/formato";
import { Dica } from "@/components/Dica";

type Linha = {
  id: string;
  codigo: number;
  nome: string;
  fotos: string[];
  valor: number;
  valor_venda: number;
  quantidade: number;
  disponivel: number;
  vinculado_em: string | null;
  categoria_id: string | null;
};

export default async function EstoquePage({ searchParams }: PageProps<"/painel/estoque">) {
  const sp = await searchParams;
  const categoria = typeof sp.categoria === "string" ? sp.categoria : "";
  const busca = typeof sp.busca === "string" ? sp.busca.trim() : "";
  const mostrar = sp.mostrar === "sem-saldo" ? "sem-saldo" : sp.mostrar === "inativos" ? "inativos" : "disponiveis";

  const { supabase, loja } = await requireLojista();
  const { data: categorias } = await supabase.from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("nome");

  let consulta = supabase
    .from("produtos_saldo")
    .select("id, codigo, nome, fotos, valor, valor_venda, quantidade, disponivel, vinculado_em, categoria_id")
    .eq("loja_id", loja.id)
    .eq("ativo", mostrar !== "inativos")
    .order("posicao")
    .order("criado_em", { ascending: false })
    .limit(500);
  if (categoria) consulta = consulta.eq("categoria_id", categoria);
  if (busca) consulta = consulta.ilike("nome", `%${busca}%`);
  if (mostrar === "disponiveis") consulta = consulta.gt("disponivel", 0);
  if (mostrar === "sem-saldo") consulta = consulta.eq("disponivel", 0);

  const { data, error } = await consulta;
  const produtos = (data ?? []) as Linha[];

  const unidades = produtos.reduce((s, p) => s + p.disponivel, 0);
  const valorTotal = produtos.reduce((s, p) => s + Number(p.valor_venda) * p.disponivel, 0);

  const link = (mudancas: Record<string, string>) => {
    const q = new URLSearchParams({ ...(categoria && { categoria }), ...(busca && { busca }), mostrar, ...mudancas });
    for (const [k, v] of [...q.entries()]) if (!v) q.delete(k);
    return `/painel/estoque?${q.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Estoque</h1>
        <div className="flex gap-2">
          <a className="botao-sec" href={`/painel/estoque/exportar?${new URLSearchParams({ categoria, busca, mostrar })}`}>Exportar CSV</a>
          <Link className="botao-sec" href="/painel/estoque/novo">+ Novo produto</Link>
          <Link className="botao" href="/painel/estoque/ia">Cadastrar por foto (IA)</Link>
        </div>
      </div>

      <Dica titulo="Como funciona o estoque">
        <ul>
          <li><b>Disponível</b> = quantidade menos o que já foi vendido e o que está reservado em PDV aberto.</li>
          <li>Produto colocado num PDV some do catálogo até o PDV terminar; o que não vender volta sozinho.</li>
          <li><b>Valor</b> é a referência de mercado; <b>valor p/ venda</b> é o que vai para a enquete e o catálogo.</li>
          <li>Clique no nome para editar. &quot;Exportar CSV&quot; abre no Excel com as colunas certas.</li>
          <li>Para cadastrar muitos de uma vez, use <b>Cadastrar por foto (IA)</b>.</li>
        </ul>
      </Dica>
      <div className="flex flex-wrap gap-2">
        <Aba ativo={!categoria} href={link({ categoria: "" })}>Todas</Aba>
        {categorias?.map((c) => (
          <Aba key={c.id} ativo={categoria === c.id} href={link({ categoria: c.id })}>{c.nome}</Aba>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <form className="flex gap-2">
          {categoria && <input type="hidden" name="categoria" value={categoria} />}
          <input type="hidden" name="mostrar" value={mostrar} />
          <input className="campo w-72" name="busca" placeholder="Buscar por nome..." defaultValue={busca} />
          <button className="botao-sec">Buscar</button>
        </form>
        <div className="flex gap-1 rounded-lg bg-zinc-100 p-1 text-sm">
          <Aba ativo={mostrar === "disponiveis"} href={link({ mostrar: "disponiveis" })} pequeno>Disponíveis</Aba>
          <Aba ativo={mostrar === "sem-saldo"} href={link({ mostrar: "sem-saldo" })} pequeno>Sem saldo</Aba>
          <Aba ativo={mostrar === "inativos"} href={link({ mostrar: "inativos" })} pequeno>Inativos</Aba>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Resumo titulo="Produtos" valor={String(produtos.length)} />
        <Resumo titulo="Unidades disponíveis" valor={String(unidades)} />
        <Resumo titulo="Valor disponível" valor={reais(valorTotal)} />
      </div>

      {error && <p className="text-sm text-red-600">Erro ao carregar: {error.message}</p>}

      <div className="cartao overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3">Foto</th>
              <th className="px-4 py-3">Produto</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3 text-right">Valor p/ venda</th>
              <th className="px-4 py-3 text-right">Qtd.</th>
              <th className="px-4 py-3 text-right">Disponível</th>
              <th className="px-4 py-3">Vinculado em</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {produtos.map((p) => (
              <tr key={p.id} className="hover:bg-zinc-50">
                <td className="px-4 py-2">
                  {p.fotos?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.fotos[0]} alt="" className="h-14 w-14 rounded-md object-cover" />
                  ) : (
                    <div className="h-14 w-14 rounded-md bg-zinc-100" />
                  )}
                </td>
                <td className="px-4 py-2">
                  <Link href={`/painel/estoque/${p.id}`} className="font-medium hover:text-emerald-700">{p.nome}</Link>
                  <p className="text-xs text-zinc-400">#{p.codigo}</p>
                </td>
                <td className="px-4 py-2 text-right">{reais(p.valor)}</td>
                <td className="px-4 py-2 text-right">{reais(p.valor_venda)}</td>
                <td className="px-4 py-2 text-right">{p.quantidade}</td>
                <td className="px-4 py-2 text-right font-medium">{p.disponivel}</td>
                <td className="px-4 py-2 text-zinc-500">{p.vinculado_em ?? "—"}</td>
              </tr>
            ))}
            {!produtos.length && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-zinc-500">Nenhum produto encontrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Aba({ ativo, href, children, pequeno }: { ativo: boolean; href: string; children: React.ReactNode; pequeno?: boolean }) {
  const base = pequeno ? "rounded-md px-3 py-1" : "rounded-full border px-4 py-1.5 text-sm";
  const cor = ativo
    ? pequeno ? "bg-white shadow-sm font-medium" : "border-emerald-600 bg-emerald-600 text-white"
    : pequeno ? "text-zinc-600" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100";
  return <Link href={href} className={`${base} ${cor}`}>{children}</Link>;
}

function Resumo({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="cartao p-4">
      <p className="text-xs text-zinc-500">{titulo}</p>
      <p className="mt-1 text-xl font-semibold">{valor}</p>
    </div>
  );
}
