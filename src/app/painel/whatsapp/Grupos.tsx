"use client";

import { useState, useTransition } from "react";
import { buscarGrupos, registrarGrupo } from "./actions";

/** Lista os grupos do número conectado para o lojista registrar os que vai usar nos PDVs. */
export function BuscarGrupos({ registrados }: { registrados: string[] }) {
  const [grupos, setGrupos] = useState<{ id: string; subject: string; size?: number }[] | null>(null);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [pendente, iniciar] = useTransition();

  const filtrados = (grupos ?? []).filter((g) => !registrados.includes(g.id) && g.subject.toLowerCase().includes(busca.toLowerCase()));

  return (
    <div className="space-y-3">
      <button className="botao-sec" disabled={pendente} onClick={() => iniciar(async () => {
        const r = await buscarGrupos();
        setGrupos(r.grupos);
        setErro(r.erro ?? "");
      })}>
        {pendente ? "Buscando..." : grupos ? "Atualizar lista" : "Buscar meus grupos"}
      </button>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      {grupos && (
        <>
          <input className="campo" placeholder="Filtrar por nome..." value={busca} onChange={(e) => setBusca(e.target.value)} />
          <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
            {filtrados.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>{g.subject} {g.size ? <span className="text-xs text-zinc-400">· {g.size} pessoas</span> : null}</span>
                <button className="botao-sec px-3 py-1 text-xs" onClick={() => iniciar(async () => { await registrarGrupo(g.id, g.subject); setGrupos((l) => l!.filter((x) => x.id !== g.id)); })}>
                  Registrar
                </button>
              </li>
            ))}
            {!filtrados.length && <li className="px-3 py-4 text-center text-sm text-zinc-500">Nenhum grupo para mostrar.</li>}
          </ul>
        </>
      )}
    </div>
  );
}
