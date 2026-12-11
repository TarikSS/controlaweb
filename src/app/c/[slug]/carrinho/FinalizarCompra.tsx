"use client";

import Link from "next/link";
import { useTransition } from "react";
import { reais } from "@/lib/formato";
import { gravarCarrinho, useCarrinho } from "../Carrinho";
import { finalizarCompra } from "./actions";

export function FinalizarCompra({ slug, logado, taxaCartao }: { slug: string; logado: boolean; taxaCartao: number }) {
  const itens = useCarrinho(slug);
  const [pendente, iniciar] = useTransition();
  const total = itens.reduce((s, i) => s + i.valor * (i.qtd ?? 1), 0);

  const mudar = (id: string, delta: number) => {
    const lista = itens.map((i) => (i.id === id ? { ...i, qtd: Math.max(0, Math.min(i.max, (i.qtd ?? 1) + delta)) } : i)).filter((i) => (i.qtd ?? 1) > 0);
    gravarCarrinho(slug, lista);
  };

  if (!itens.length) return <p className="py-16 text-center text-sm text-zinc-500">Seu carrinho está vazio.</p>;

  const comprar = (metodo: "pix" | "cartao") => iniciar(async () => {
    const r = await finalizarCompra(slug, itens.map((i) => ({ produto_id: i.id, qtd: i.qtd ?? 1 })), metodo);
    if (r?.limpar) gravarCarrinho(slug, []);
    if (r?.ir) window.location.href = r.ir;
  });

  return (
    <div className="space-y-4">
      <ul className="cartao divide-y">
        {itens.map((i) => (
          <li key={i.id} className="flex items-center gap-3 p-3 text-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {i.foto ? <img src={i.foto} alt="" className="h-14 w-14 rounded object-cover" /> : <div className="h-14 w-14 rounded bg-zinc-100" />}
            <div className="flex-1">
              <p>{i.nome}</p>
              <p className="text-zinc-500">{reais(i.valor)}</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="h-8 w-8 rounded-full border" onClick={() => mudar(i.id, -1)}>−</button>
              <span className="w-5 text-center">{i.qtd ?? 1}</span>
              <button type="button" className="h-8 w-8 rounded-full border disabled:opacity-30" disabled={(i.qtd ?? 1) >= i.max} onClick={() => mudar(i.id, 1)}>+</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="cartao space-y-3 p-4">
        <p className="flex justify-between text-lg"><span>Total</span><b>{reais(total)}</b></p>
        {taxaCartao > 0 && <p className="text-xs text-zinc-500">No cartão há taxa de {taxaCartao.toLocaleString("pt-BR")}%. No Pix, sem acréscimo.</p>}
        <p className="text-xs text-zinc-500">Ao finalizar, os itens ficam reservados para você por 15 minutos enquanto paga. O frete é escolhido depois, no seu cofre, junto com outras compras.</p>
        {logado ? (
          <div className="flex gap-2">
            <button className="botao flex-1" disabled={pendente} onClick={() => comprar("pix")}>{pendente ? "Reservando..." : "Pagar com Pix"}</button>
            <button className="botao-sec" disabled={pendente} onClick={() => comprar("cartao")}>Cartão</button>
          </div>
        ) : (
          <Link href={`/entrar?voltar=${encodeURIComponent(`/c/${slug}/carrinho`)}&loja=${slug}`} className="botao w-full">Entrar com meu WhatsApp para pagar</Link>
        )}
      </div>
    </div>
  );
}
