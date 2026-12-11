"use client";

import { useActionState } from "react";
import { avisarGrupo, type ResultadoTeste } from "./actions";

export function AvisoGrupo({ grupos }: { grupos: { id: string; nome: string }[] }) {
  const [r, acao, pendente] = useActionState<ResultadoTeste, FormData>(avisarGrupo, {});
  return (
    <form action={acao} className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {grupos.map((g) => (
          <label key={g.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="grupo_id" value={g.id} defaultChecked={grupos.length === 1} />{g.nome}</label>
        ))}
      </div>
      <textarea name="texto" className="campo h-28" placeholder="Ex.: Hoje às 20h tem leilão de Hot Wheels! Separei 40 peças 🔥" required />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="todos" /> Marcar todos do grupo (@todos)</label>
      <p className="text-xs text-zinc-500">Use a marcação com moderação: em excesso, as pessoas silenciam o grupo ou saem.</p>
      <button className="botao" disabled={pendente}>{pendente ? "Enviando..." : "Enviar aviso"}</button>
      {r.ok && <p className="text-sm text-emerald-700">{r.ok}</p>}
      {r.erro && <p className="text-sm text-red-600">{r.erro}</p>}
    </form>
  );
}
