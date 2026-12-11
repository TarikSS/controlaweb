"use client";

import { use, useActionState } from "react";
import { entrar, type EstadoEntrar } from "./actions";
import { Porta } from "@/components/Porta";

export default function EntrarCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = use(searchParams);
  const [e, acao, pendente] = useActionState<EstadoEntrar, FormData>(entrar, { etapa: "telefone" });

  return (
    <Porta>
      <form action={acao} className="space-y-5">
        <div className="space-y-1.5 pb-3">
          <h1 className="text-[30px] leading-tight">{e.etapa === "telefone" ? "Entre com seu WhatsApp" : "Digite o código"}</h1>
          <p className="text-apagado">{e.etapa === "telefone" ? "Sem senha: mandamos um código para o seu número." : `Enviamos 6 números para +${e.telefone}.`}</p>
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
            <label className="rotulo" htmlFor="codigo">Código recebido no WhatsApp</label>
            <input className="campo numeros py-3 text-center text-2xl tracking-[0.5em]" id="codigo" name="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus />
          </div>
        )}

        {e.erro && <p className="text-sm text-alerta">{e.erro}</p>}

        <button className="botao w-full" disabled={pendente}>
          {pendente ? "Aguarde..." : e.etapa === "telefone" ? "Receber código no WhatsApp" : "Entrar"}
        </button>
        {e.etapa === "codigo" && (
          <button name="acao" value="reenviar" formNoValidate className="w-full text-sm text-apagado hover:text-tinta" disabled={pendente}>Não chegou? Enviar de novo</button>
        )}
      </form>
    </Porta>
  );
}
