"use client";

import { useMemo, useState, useTransition } from "react";
import { reais } from "@/lib/formato";
import { adicionarItens } from "./actions";

type P = { id: string; nome: string; foto: string | null; valor_venda: number; disponivel: number; categoria: string | null };

/** Seleção de produtos do estoque para o PDV, com busca, filtro por categoria e quantidade. */
export function AdicionarProdutos({ pdvId, tipo, produtos }: { pdvId: string; tipo: "leilao" | "venda_direta"; produtos: P[] }) {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [sel, setSel] = useState<Record<string, number>>({});
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  const categorias = useMemo(() => [...new Set(produtos.map((p) => p.categoria).filter(Boolean))] as string[], [produtos]);
  const lista = produtos.filter((p) => (!categoria || p.categoria === categoria) && p.nome.toLowerCase().includes(busca.toLowerCase()));
  const escolhidos = Object.entries(sel).filter(([, q]) => q > 0);
  const marcarTodos = () => setSel((s) => ({ ...s, ...Object.fromEntries(lista.map((p) => [p.id, s[p.id] || 1])) }));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className="campo max-w-xs" placeholder="Buscar produto..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select className="campo w-auto" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button type="button" className="botao-sec" onClick={marcarTodos}>Marcar todos da lista</button>
      </div>
      <div className="max-h-96 divide-y overflow-y-auto rounded-lg border">
        {lista.map((p) => {
          const q = sel[p.id] ?? 0;
          return (
            <label key={p.id} className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${q ? "bg-emerald-50" : ""}`}>
              <input type="checkbox" checked={q > 0} onChange={(e) => setSel((s) => ({ ...s, [p.id]: e.target.checked ? 1 : 0 }))} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.foto ? <img src={p.foto} alt="" className="h-10 w-10 rounded object-cover" /> : <div className="h-10 w-10 rounded bg-zinc-100" />}
              <span className="flex-1">{p.nome}<span className="block text-xs text-zinc-400">{reais(p.valor_venda)} · {p.disponivel} disponível(is){!p.foto && " · SEM FOTO"}</span></span>
              {q > 0 && p.disponivel > 1 && (
                <span className="flex items-center gap-1 text-xs" onClick={(e) => e.preventDefault()}>
                  {tipo === "leilao" ? "enquetes:" : "unidades:"}
                  <input type="number" min={1} max={p.disponivel} value={q} className="campo w-16 py-1"
                    onChange={(e) => setSel((s) => ({ ...s, [p.id]: Math.min(p.disponivel, Math.max(1, Number(e.target.value) || 1)) }))} />
                </span>
              )}
            </label>
          );
        })}
        {!lista.length && <p className="px-3 py-6 text-center text-sm text-zinc-500">Nenhum produto disponível.</p>}
      </div>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <button className="botao" disabled={!escolhidos.length || pendente} onClick={() => iniciar(async () => {
        const r = await adicionarItens(pdvId, escolhidos.map(([produtoId, qtd]) => ({ produtoId, qtd })));
        if (r.erro) setErro(r.erro); else { setSel({}); setErro(""); }
      })}>
        {pendente ? "Adicionando..." : `Adicionar ${escolhidos.length} produto(s)`}
      </button>
    </div>
  );
}
