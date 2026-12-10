import Link from "next/link";
import { excluirProduto, salvarProduto } from "./actions";

export type Produto = {
  id: string;
  codigo: number;
  nome: string;
  categoria_id: string | null;
  descricao: string | null;
  observacao: string | null;
  valor: number;
  valor_venda: number;
  quantidade: number;
  peso_g: number | null;
  altura_cm: number | null;
  largura_cm: number | null;
  comprimento_cm: number | null;
  posicao: number;
  ativo: boolean;
  fotos: string[];
};

export function ProdutoForm({ produto, categorias }: { produto?: Produto; categorias: { id: string; nome: string }[] }) {
  return (
    <div className="max-w-3xl space-y-4">
      <form action={salvarProduto} className="cartao space-y-5 p-6">
        <input type="hidden" name="id" value={produto?.id ?? ""} />

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="rotulo">Nome *</label>
            <input className="campo" name="nome" defaultValue={produto?.nome} required />
          </div>
          <div>
            <label className="rotulo">Categoria</label>
            <select className="campo" name="categoria_id" defaultValue={produto?.categoria_id ?? ""}>
              <option value="">Sem categoria</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="rotulo">Descrição (vai na legenda da foto no WhatsApp)</label>
          <textarea className="campo min-h-28" name="descricao" defaultValue={produto?.descricao ?? ""} />
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="rotulo">Valor de mercado (R$)</label>
            <input className="campo" name="valor" inputMode="decimal" defaultValue={produto?.valor ?? ""} />
          </div>
          <div>
            <label className="rotulo">Valor para venda (R$)</label>
            <input className="campo" name="valor_venda" inputMode="decimal" defaultValue={produto?.valor_venda ?? ""} placeholder="igual ao de mercado" />
          </div>
          <div>
            <label className="rotulo">Quantidade</label>
            <input className="campo" name="quantidade" inputMode="numeric" defaultValue={produto?.quantidade ?? 1} />
          </div>
          <div>
            <label className="rotulo">Posição na lista</label>
            <input className="campo" name="posicao" inputMode="numeric" defaultValue={produto?.posicao ?? 0} />
          </div>
        </div>

        <fieldset>
          <legend className="rotulo">Envio (deixe em branco para usar o padrão da categoria)</legend>
          <div className="grid gap-4 sm:grid-cols-4">
            <input className="campo" name="peso_g" inputMode="numeric" placeholder="Peso (g)" defaultValue={produto?.peso_g ?? ""} />
            <input className="campo" name="altura_cm" inputMode="decimal" placeholder="Altura (cm)" defaultValue={produto?.altura_cm ?? ""} />
            <input className="campo" name="largura_cm" inputMode="decimal" placeholder="Largura (cm)" defaultValue={produto?.largura_cm ?? ""} />
            <input className="campo" name="comprimento_cm" inputMode="decimal" placeholder="Comprimento (cm)" defaultValue={produto?.comprimento_cm ?? ""} />
          </div>
        </fieldset>

        <div>
          <label className="rotulo">Observação interna</label>
          <input className="campo" name="observacao" defaultValue={produto?.observacao ?? ""} />
        </div>

        <div>
          <label className="rotulo">Fotos</label>
          {produto?.fotos?.length ? (
            <div className="mb-3 flex flex-wrap gap-3">
              {produto.fotos.map((url) => (
                <label key={url} className="flex flex-col items-center gap-1 text-xs text-zinc-500">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-24 w-24 rounded-lg border object-cover" />
                  <span><input type="checkbox" name="fotos_mantidas" value={url} defaultChecked /> manter</span>
                </label>
              ))}
            </div>
          ) : null}
          <input className="campo" type="file" name="fotos_novas" accept="image/*" multiple />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={produto?.ativo ?? true} /> Ativo (aparece no estoque e no catálogo)
        </label>

        <div className="flex gap-2">
          <button className="botao">Salvar</button>
          <Link href="/painel/estoque" className="botao-sec">Cancelar</Link>
        </div>
      </form>

      {produto && (
        <form action={excluirProduto} className="flex justify-end">
          <input type="hidden" name="id" value={produto.id} />
          <button className="botao-perigo">Excluir produto</button>
        </form>
      )}
    </div>
  );
}
