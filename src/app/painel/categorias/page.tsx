import { requireLojista } from "@/lib/auth";
import { excluirCategoria, salvarCategoria } from "./actions";
import { Dica } from "@/components/Dica";

export default async function CategoriasPage() {
  const { supabase, loja } = await requireLojista();
  const [{ data: categorias }, { data: caixas }] = await Promise.all([
    supabase.from("categorias").select("*").eq("loja_id", loja.id).order("ordem").order("nome"),
    supabase.from("caixas").select("id, nome").eq("loja_id", loja.id).order("nome"),
  ]);

  const camposCategoria = (c?: { id: string; nome: string; ordem: number; peso_padrao_g: number | null; caixa_padrao_id: string | null }) => (
    <>
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <input className="campo" name="nome" placeholder="Nome (ex.: Miniaturas)" defaultValue={c?.nome} required />
      <input className="campo w-24" name="ordem" placeholder="Ordem" defaultValue={c?.ordem ?? ""} />
      <input className="campo w-32" name="peso_padrao_g" placeholder="Peso padrão (g)" defaultValue={c?.peso_padrao_g ?? ""} />
      <select className="campo w-48" name="caixa_padrao_id" defaultValue={c?.caixa_padrao_id ?? ""}>
        <option value="">Sem caixa padrão</option>
        {caixas?.map((cx) => <option key={cx.id} value={cx.id}>{cx.nome}</option>)}
      </select>
    </>
  );

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Categorias</h1>
        <p className="text-sm text-zinc-500">Organizam o estoque e as abas do catálogo. Peso e caixa padrão ajudam no cálculo do frete.</p>
      </div>

      <Dica titulo="Como usar categorias">
        <ul>
          <li>Crie as categorias do jeito que seu cliente procura (ex.: Miniaturas, Cartas, Funko, Roupas).</li>
          <li><b>Ordem</b> define a sequência das abas no estoque e no catálogo (menor primeiro).</li>
          <li><b>Peso padrão</b> e <b>caixa padrão</b> são usados no frete quando o produto não tem peso e medidas próprios. Assim você não precisa pesar item por item.</li>
        </ul>
      </Dica>
      <form action={salvarCategoria} className="cartao flex flex-wrap gap-2 p-4">
        {camposCategoria()}
        <button className="botao">Adicionar</button>
      </form>

      <div className="space-y-2">
        {categorias?.length ? (
          categorias.map((c) => (
            <div key={c.id} className="cartao flex flex-wrap items-center gap-2 p-3">
              <form action={salvarCategoria} className="flex flex-1 flex-wrap gap-2">
                {camposCategoria(c)}
                <button className="botao-sec">Salvar</button>
              </form>
              <form action={excluirCategoria}>
                <input type="hidden" name="id" value={c.id} />
                <button className="botao-perigo">Excluir</button>
              </form>
            </div>
          ))
        ) : (
          <p className="text-sm text-zinc-500">Nenhuma categoria ainda.</p>
        )}
      </div>
    </div>
  );
}
