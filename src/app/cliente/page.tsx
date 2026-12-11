import { requireCliente } from "@/lib/cliente";
import { Dica } from "@/components/Dica";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";
import { pagar } from "./actions";

type Venda = {
  id: string; valor: number; status: string; prazo: string | null; criado_em: string; loja_id: string;
  lojas: { nome: string } | null; produtos: { nome: string; fotos: string[] } | null;
};

export default async function PedidosPage({ searchParams }: PageProps<"/cliente">) {
  const sp = await searchParams;
  const { admin, comprador } = await requireCliente();
  const historico = sp.aba === "historico";

  const { data } = await admin.from("vendas")
    .select("id, valor, status, prazo, criado_em, loja_id, lojas(nome), produtos(nome, fotos)")
    .eq("comprador_id", comprador.id)
    .in("status", historico ? ["pago", "nao_efetuado"] : ["reservado", "pendente", "atrasado"])
    .order("criado_em", { ascending: false }).limit(300);
  const vendas = (data ?? []) as unknown as Venda[];
  const porLoja = Object.values(vendas.reduce<Record<string, { nome: string; id: string; itens: Venda[] }>>((m, v) => {
    (m[v.loja_id] ??= { id: v.loja_id, nome: v.lojas?.nome ?? "Loja", itens: [] }).itens.push(v);
    return m;
  }, {}));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Meus pedidos</h1>
      <div className="flex gap-2">
        <a href="/cliente" className={`rounded-full px-4 py-1.5 text-sm ${!historico ? "bg-emerald-600 text-white" : "border bg-white"}`}>Para pagar</a>
        <a href="/cliente?aba=historico" className={`rounded-full px-4 py-1.5 text-sm ${historico ? "bg-emerald-600 text-white" : "border bg-white"}`}>Histórico</a>
      </div>
      {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{String(sp.erro)}</p>}
      {!historico && (
        <Dica titulo="Como pagar">
          <ul>
            <li>Marque os itens e escolha <b>Pix</b> (sem taxa, confirma na hora) ou <b>Cartão</b> (com a taxa da loja).</li>
            <li>Cada loja recebe separado: se você comprou em mais de uma, pague uma de cada vez.</li>
            <li>Depois de pago, o item vai para o seu <b>Cofre</b>. De lá você pede o envio de tudo junto.</li>
          </ul>
        </Dica>
      )}

      {porLoja.map((loja) => (
        <form key={loja.id} action={pagar} className="cartao space-y-3 p-4">
          <input type="hidden" name="loja_id" value={loja.id} />
          <p className="font-medium">{loja.nome}</p>
          <ul className="divide-y">
            {loja.itens.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-2 text-sm">
                {!historico && <input type="checkbox" name="venda_id" value={v.id} defaultChecked />}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {v.produtos?.fotos?.[0] && <img src={v.produtos.fotos[0]} alt="" className="h-12 w-12 rounded object-cover" />}
                <span className="flex-1">
                  {v.produtos?.nome}
                  <span className={`block text-xs ${v.status === "reservado" ? `Compra no catálogo: reservado até ${dataHoraBR(v.prazo)}` : v.status === "atrasado" ? "text-red-600" : "text-zinc-400"}`}>
                    {v.status === "reservado" ? `Compra no catálogo: reservado até ${dataHoraBR(v.prazo)}` : v.status === "atrasado" ? `Atrasado (prazo era ${dataHoraBR(v.prazo)})` : v.status === "pendente" ? (v.prazo ? `Pagar até ${dataHoraBR(v.prazo)}` : "Aguardando pagamento") : v.status === "pago" ? "Pago" : "Cancelado"}
                  </span>
                </span>
                <span className="font-medium">{reais(Number(v.valor))}</span>
              </li>
            ))}
          </ul>
          {!historico && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <p className="text-sm">Total: <b>{reais(loja.itens.reduce((s, v) => s + Number(v.valor), 0))}</b> <span className="text-xs text-zinc-400">(itens marcados)</span></p>
              <div className="flex gap-2">
                <button name="metodo" value="pix" className="botao">Pagar com Pix</button>
                <button name="metodo" value="cartao" className="botao-sec">Cartão</button>
              </div>
            </div>
          )}
        </form>
      ))}
      {!porLoja.length && <p className="py-10 text-center text-sm text-zinc-500">{historico ? "Nenhuma compra ainda." : "Nenhum pagamento pendente. Tudo em dia!"}</p>}
    </div>
  );
}
