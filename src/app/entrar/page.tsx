"use client";

import { use, useActionState } from "react";
import Link from "next/link";
import { entrar, type EstadoEntrar } from "./actions";

export default function EntrarCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = use(searchParams);
  const [e, acao, pendente] = useActionState<EstadoEntrar, FormData>(entrar, { etapa: "telefone" });

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form action={acao} className="cartao w-full max-w-sm space-y-4 p-8">
        <div>
          <h1 className="text-2xl font-semibold"><span className="text-emerald-600">Controla</span>Web</h1>
          <p className="text-sm text-zinc-500">Área do cliente: pedidos, pagamentos, cofre e envios</p>
        </div>

        <input type="hidden" name="voltar" value={String(sp.voltar ?? "")} />
        <input type="hidden" name="loja" value={String(sp.loja ?? "")} />
        {e.etapa === "telefone" ? (
          <div>
            <label className="rotulo" htmlFor="telefone">Seu WhatsApp (o mesmo que você usa no grupo)</label>
            <input className="campo" id="telefone" name="telefone" inputMode="tel" autoComplete="tel" placeholder="(43) 99999-9999" required />
          </div>
        ) : (
          <div>
            <p className="mb-2 text-sm text-zinc-600">Número: +{e.telefone}</p>
            <label className="rotulo" htmlFor="codigo">Código recebido no WhatsApp</label>
            <input className="campo text-center text-2xl tracking-[0.5em]" id="codigo" name="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus />
          </div>
        )}

        {e.aviso && !e.erro && <p className="text-sm text-emerald-700">{e.aviso}</p>}
        {e.erro && <p className="text-sm text-red-600">{e.erro}</p>}

        <button className="botao w-full" disabled={pendente}>
          {pendente ? "Aguarde..." : e.etapa === "telefone" ? "Receber código no WhatsApp" : "Entrar"}
        </button>
        {e.etapa === "codigo" && (
          <button name="acao" value="reenviar" formNoValidate className="w-full text-sm text-zinc-500 hover:text-zinc-800" disabled={pendente}>Não chegou? Enviar de novo</button>
        )}
        <Link href="/" className="block text-center text-xs text-zinc-400">Voltar</Link>
      </form>
    </main>
  );
}
