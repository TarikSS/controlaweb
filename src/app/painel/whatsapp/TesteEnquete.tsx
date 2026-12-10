"use client";

import { useActionState } from "react";
import { enviarTeste, type ResultadoTeste } from "./actions";

export function TesteEnquete({ grupos, produtos }: { grupos: { id: string; nome: string }[]; produtos: { id: string; nome: string }[] }) {
  const [r, acao, pendente] = useActionState<ResultadoTeste, FormData>(enviarTeste, {});
  return (
    <form action={acao} className="grid gap-3 sm:grid-cols-4">
      <select name="grupo_id" className="campo" required defaultValue="">
        <option value="" disabled>Grupo...</option>
        {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
      </select>
      <select name="produto_id" className="campo sm:col-span-2" required defaultValue="">
        <option value="" disabled>Produto com foto...</option>
        {produtos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
      <select name="tipo" className="campo" defaultValue="leilao">
        <option value="leilao">Leilão</option>
        <option value="venda_direta">Venda direta</option>
      </select>
      <div className="flex items-center gap-3 sm:col-span-4">
        <button className="botao" disabled={pendente}>{pendente ? "Enviando..." : "Enviar teste"}</button>
        {r.ok && <span className="text-sm text-emerald-700">{r.ok}</span>}
        {r.erro && <span className="text-sm text-red-600">{r.erro}</span>}
      </div>
    </form>
  );
}
