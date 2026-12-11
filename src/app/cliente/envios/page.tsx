import { requireCliente } from "@/lib/cliente";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";
import { cancelarPedidoEnvio, pagarFrete } from "../actions";

const STATUS: Record<string, string> = {
  aguardando_pagamento: "Aguardando pagamento do frete", pago: "Frete pago: preparando etiqueta", etiqueta_gerada: "Etiqueta gerada: aguardando postagem",
  postado: "Enviado", entregue: "Entregue", cancelado: "Cancelado",
};

export default async function EnviosPage({ searchParams }: PageProps<"/cliente/envios">) {
  const sp = await searchParams;
  const { admin, comprador } = await requireCliente();
  const { data: envios } = await admin.from("envios").select("id, loja_id, status, valor_frete, servico, codigo_rastreio, cofre_item_ids, criado_em, lojas(nome)")
    .eq("comprador_id", comprador.id).neq("status", "cancelado").order("criado_em", { ascending: false }).limit(50);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Meus envios</h1>
      {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{String(sp.erro)}</p>}
      {(envios ?? []).map((e) => {
        const [, servico, prazo] = String(e.servico ?? "").split("|");
        return (
          <div key={e.id} className="cartao space-y-2 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{(e.lojas as unknown as { nome: string } | null)?.nome}</p>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs">{STATUS[e.status]}</span>
            </div>
            <p className="text-zinc-600">{e.cofre_item_ids.length} item(ns) · {servico}{prazo && ` (até ${prazo} dias úteis)`} · frete {reais(Number(e.valor_frete))} · pedido {dataHoraBR(e.criado_em)}</p>
            {e.codigo_rastreio && (
              <p>Rastreio: <a className="font-mono text-emerald-700 underline" href={`https://rastreamento.correios.com.br/app/index.php?objeto=${e.codigo_rastreio}`} target="_blank" rel="noreferrer">{e.codigo_rastreio}</a></p>
            )}
            {e.status === "aguardando_pagamento" && (
              <div className="flex flex-wrap gap-2 pt-1">
                <form action={pagarFrete}><input type="hidden" name="envio_id" value={e.id} /><input type="hidden" name="loja_id" value={e.loja_id} /><button name="metodo" value="pix" className="botao">Pagar frete com Pix</button></form>
                <form action={pagarFrete}><input type="hidden" name="envio_id" value={e.id} /><input type="hidden" name="loja_id" value={e.loja_id} /><button name="metodo" value="cartao" className="botao-sec">Cartão</button></form>
                <form action={cancelarPedidoEnvio}><input type="hidden" name="envio_id" value={e.id} /><button className="botao-perigo">Cancelar (itens voltam ao cofre)</button></form>
              </div>
            )}
          </div>
        );
      })}
      {!envios?.length && <p className="py-10 text-center text-sm text-zinc-500">Nenhum envio ainda. Peça pelo seu cofre.</p>}
    </div>
  );
}
