"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { statusPagamento } from "../../actions";

/** Botão de copiar o Pix e verificação a cada 5 segundos até o pagamento ser aprovado. */
export function AguardarPagamento({ id, copiaCola }: { id: string; copiaCola: string | null }) {
  const [copiado, setCopiado] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const t = setInterval(async () => {
      if ((await statusPagamento(id)) === "aprovado") {
        clearInterval(t);
        router.refresh();
      }
    }, 5000);
    return () => clearInterval(t);
  }, [id, router]);

  if (!copiaCola) return null;
  return (
    <div className="space-y-2">
      <textarea readOnly value={copiaCola} className="campo h-20 font-mono text-xs" onFocus={(e) => e.target.select()} />
      <button type="button" className="botao w-full" onClick={async () => { await navigator.clipboard.writeText(copiaCola); setCopiado(true); }}>
        {copiado ? "Copiado!" : "Copiar código Pix"}
      </button>
    </div>
  );
}
