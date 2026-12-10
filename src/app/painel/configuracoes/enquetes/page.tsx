import { requireLojista } from "@/lib/auth";
import { formatarReais, opcoesLeilao, type Faixa } from "@/lib/regras/enquete";
import { excluirFaixa, salvarFaixa } from "./actions";

type Linha = Faixa & { id: string };

export default async function EnquetesConfigPage() {
  const { supabase, loja } = await requireLojista();
  const { data } = await supabase.from("faixas_enquete").select("id, ate_valor, percentuais").eq("loja_id", loja.id);
  const faixas = ((data ?? []) as Linha[])
    .map((f) => ({ ...f, ate_valor: f.ate_valor === null ? null : Number(f.ate_valor), percentuais: f.percentuais.map(Number) }))
    .sort((a, b) => (a.ate_valor ?? Infinity) - (b.ate_valor ?? Infinity));

  const exemplo = (f: Linha) => {
    const anterior = faixas[faixas.indexOf(f) - 1]?.ate_valor ?? 0;
    const preco = f.ate_valor ?? Math.max(anterior * 2, 150);
    try {
      return `Produto de ${formatarReais(preco)}: ${opcoesLeilao(preco, faixas).map(formatarReais).join(" · ")}`;
    } catch (e) {
      return (e as Error).message;
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Enquetes e leilão</h1>
        <p className="text-sm text-zinc-500">
          Percentual de cada opção do leilão em relação ao valor de venda, por faixa de preço. Os valores são sempre
          arredondados para cima no real inteiro. A venda direta usa sempre o valor do produto e &quot;X&quot;.
        </p>
      </div>

      {faixas.map((f, i) => (
        <div key={f.id} className="cartao space-y-3 p-4">
          <form action={salvarFaixa} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="id" value={f.id} />
            <div>
              <label className="rotulo">Faixa até (R$) — vazio = acima da anterior</label>
              <input className="campo w-40" name="ate_valor" defaultValue={f.ate_valor ?? ""} placeholder={`acima de ${faixas[i - 1]?.ate_valor ?? 0}`} />
            </div>
            <div className="flex-1">
              <label className="rotulo">Percentuais das opções (separados por vírgula)</label>
              <input className="campo" name="percentuais" defaultValue={f.percentuais.join(", ")} />
            </div>
            <button className="botao-sec">Salvar</button>
          </form>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-emerald-700">{exemplo(f)}</p>
            <form action={excluirFaixa}>
              <input type="hidden" name="id" value={f.id} />
              <button className="botao-perigo">Excluir</button>
            </form>
          </div>
        </div>
      ))}

      <form action={salvarFaixa} className="cartao flex flex-wrap items-end gap-3 border-dashed p-4">
        <div>
          <label className="rotulo">Nova faixa até (R$)</label>
          <input className="campo w-40" name="ate_valor" />
        </div>
        <div className="flex-1">
          <label className="rotulo">Percentuais</label>
          <input className="campo" name="percentuais" placeholder="80, 90, 100, 110, 120" required />
        </div>
        <button className="botao">Adicionar faixa</button>
      </form>
    </div>
  );
}
