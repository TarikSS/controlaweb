import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCliente } from "@/lib/cliente";
import { reais } from "@/lib/formato";
import { AguardarPagamento } from "./AguardarPagamento";

export default async function PagamentoPage({ params }: PageProps<"/cliente/pagamento/[id]">) {
  const { id } = await params;
  const { admin, comprador } = await requireCliente();
  const { data: p } = await admin.from("pagamentos").select("id, status, valor, metodo, tipo, pix_copia_cola, pix_qr_base64, link_pagamento, lojas(nome)")
    .eq("id", id).eq("comprador_id", comprador.id).maybeSingle();
  if (!p) notFound();
  const loja = (p.lojas as unknown as { nome: string } | null)?.nome;

  if (p.status === "aprovado") {
    return (
      <div className="cartao space-y-3 p-6 text-center">
        <p className="text-4xl">✅</p>
        <h1 className="text-xl font-semibold">Pagamento confirmado!</h1>
        <p className="text-sm text-zinc-600">{p.tipo === "frete" ? "Seu envio vai ser preparado." : "Os itens já estão no seu cofre. Quando quiser, peça o envio."}</p>
        <Link href={p.tipo === "frete" ? "/cliente/envios" : "/cliente/cofre"} className="botao">{p.tipo === "frete" ? "Ver envios" : "Ir para o cofre"}</Link>
      </div>
    );
  }

  return (
    <div className="cartao space-y-4 p-6">
      <div className="text-center">
        <p className="text-sm text-zinc-500">{loja}</p>
        <h1 className="text-xl font-semibold">{reais(Number(p.valor))}</h1>
      </div>
      {p.metodo === "pix" && p.pix_qr_base64 ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${p.pix_qr_base64}`} alt="QR Code do Pix" className="mx-auto h-56 w-56" />
          <p className="text-center text-sm text-zinc-600">Abra o app do banco, escolha Pix e escaneie, ou use o &quot;copia e cola&quot;:</p>
          <AguardarPagamento id={p.id} copiaCola={p.pix_copia_cola} />
          <p className="text-center text-xs text-zinc-400">O código vale por 30 minutos. Esta tela confirma sozinha quando o pagamento cair.</p>
        </>
      ) : p.link_pagamento ? (
        <>
          <a href={p.link_pagamento} className="botao w-full">Continuar no Mercado Pago</a>
          <AguardarPagamento id={p.id} copiaCola={null} />
        </>
      ) : (
        <p className="text-center text-sm text-red-600">Não foi possível gerar o pagamento. Volte e tente de novo.</p>
      )}
      <Link href="/cliente" className="block text-center text-sm text-zinc-500">Voltar aos pedidos</Link>
    </div>
  );
}
