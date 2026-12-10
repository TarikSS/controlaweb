import { requireLojista } from "@/lib/auth";
import { excluirCaixa, salvarCaixa } from "./actions";

type Caixa = { id: string; nome: string; altura_cm: number; largura_cm: number; comprimento_cm: number; peso_g: number };

function Campos({ c }: { c?: Caixa }) {
  return (
    <>
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <input className="campo w-48" name="nome" placeholder="Nome (ex.: Caixa P)" defaultValue={c?.nome} required />
      <input className="campo w-24" name="altura_cm" placeholder="Alt. cm" defaultValue={c?.altura_cm} required />
      <input className="campo w-24" name="largura_cm" placeholder="Larg. cm" defaultValue={c?.largura_cm} required />
      <input className="campo w-24" name="comprimento_cm" placeholder="Comp. cm" defaultValue={c?.comprimento_cm} required />
      <input className="campo w-28" name="peso_g" placeholder="Peso vazia (g)" defaultValue={c?.peso_g} />
    </>
  );
}

export default async function CaixasPage() {
  const { supabase, loja } = await requireLojista();
  const { data: caixas } = await supabase.from("caixas").select("*").eq("loja_id", loja.id).order("nome");

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Caixas de envio</h1>
        <p className="text-sm text-zinc-500">As caixas que você usa para despachar. No pedido de envio, o sistema escolhe a menor que comporta os itens.</p>
      </div>

      <form action={salvarCaixa} className="cartao flex flex-wrap gap-2 p-4">
        <Campos />
        <button className="botao">Adicionar</button>
      </form>

      <div className="space-y-2">
        {caixas?.length ? (
          caixas.map((c) => (
            <div key={c.id} className="cartao flex flex-wrap items-center gap-2 p-3">
              <form action={salvarCaixa} className="flex flex-1 flex-wrap gap-2">
                <Campos c={c} />
                <button className="botao-sec">Salvar</button>
              </form>
              <form action={excluirCaixa}>
                <input type="hidden" name="id" value={c.id} />
                <button className="botao-perigo">Excluir</button>
              </form>
            </div>
          ))
        ) : (
          <p className="text-sm text-zinc-500">Nenhuma caixa cadastrada.</p>
        )}
      </div>
    </div>
  );
}
