"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { conectar, verificarConexao, type EstadoConexao } from "./actions";

/** Mostra o QR Code e confere a cada 4 segundos se o celular já conectou. O QR é renovado a cada 40 segundos. */
export function Conexao({ inicial, podeConfigurar }: { inicial: EstadoConexao["estado"]; podeConfigurar: boolean }) {
  const [c, setC] = useState<EstadoConexao>({ estado: inicial, qr: null });
  const [pendente, iniciar] = useTransition();
  const router = useRouter();

  useEffect(() => {
    if (!c.qr) return;
    let voltas = 0;
    const t = setInterval(async () => {
      voltas++;
      const r = await verificarConexao();
      if (r.estado === "conectado") {
        setC(r);
        clearInterval(t);
        router.refresh();
      } else if (voltas % 10 === 0) {
        setC(await conectar()); // QR novo
      }
    }, 4000);
    return () => clearInterval(t);
  }, [c.qr, router]);

  if (c.estado === "conectado") return null;

  return (
    <div className="space-y-3">
      {!c.qr && podeConfigurar && (
        <button className="botao" disabled={pendente} onClick={() => iniciar(async () => setC(await conectar()))}>
          {pendente ? "Gerando QR Code..." : "Conectar WhatsApp"}
        </button>
      )}
      {c.erro && <p className="text-sm text-red-600">{c.erro}</p>}
      {c.qr && (
        <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-start sm:gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.qr.startsWith("data:") ? c.qr : `data:image/png;base64,${c.qr}`} alt="QR Code do WhatsApp" className="h-64 w-64 rounded-lg border bg-white p-2" />
          <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-700">
            <li>No celular da loja, abra o WhatsApp.</li>
            <li>Toque em <b>⋮</b> (Android) ou <b>Configurações</b> (iPhone) → <b>Dispositivos conectados</b>.</li>
            <li>Toque em <b>Conectar dispositivo</b> e aponte para este QR Code.</li>
            <li>Aguarde: esta tela atualiza sozinha quando conectar.</li>
          </ol>
        </div>
      )}
    </div>
  );
}
