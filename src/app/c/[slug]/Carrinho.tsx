"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

export type ItemCarrinho = { id: string; nome: string; valor: number; foto: string | null; max: number; qtd?: number };

// Carrinho no próprio aparelho (localStorage), um por loja. O estoque só é travado ao finalizar.
const chave = (slug: string) => `carrinho:${slug}`;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

export function lerCarrinho(slug: string): ItemCarrinho[] {
  try { return JSON.parse(localStorage.getItem(chave(slug)) ?? "[]"); } catch { return []; }
}
export function gravarCarrinho(slug: string, itens: ItemCarrinho[]) {
  try { localStorage.setItem(chave(slug), JSON.stringify(itens)); } catch { /* modo privado */ }
  avisar();
}

export function useCarrinho(slug: string) {
  const texto = useSyncExternalStore(
    (f) => { ouvintes.add(f); window.addEventListener("storage", f); return () => { ouvintes.delete(f); window.removeEventListener("storage", f); }; },
    () => { try { return localStorage.getItem(chave(slug)) ?? "[]"; } catch { return "[]"; } },
    () => "[]",
  );
  try { return JSON.parse(texto) as ItemCarrinho[]; } catch { return []; }
}

export function BotaoAdicionar({ slug, item }: { slug: string; item: ItemCarrinho }) {
  const itens = useCarrinho(slug);
  const atual = itens.find((i) => i.id === item.id)?.qtd ?? 0;
  const [ok, setOk] = useState(false);
  useEffect(() => { if (!ok) return; const t = setTimeout(() => setOk(false), 1200); return () => clearTimeout(t); }, [ok]);
  const cheio = atual >= item.max;
  return (
    <button type="button" disabled={cheio} className="botao mt-2 w-full text-sm" onClick={() => {
      const lista = lerCarrinho(slug);
      const ex = lista.find((i) => i.id === item.id);
      if (ex) ex.qtd = Math.min(item.max, (ex.qtd ?? 1) + 1); else lista.push({ ...item, qtd: 1 });
      gravarCarrinho(slug, lista);
      setOk(true);
    }}>
      {ok ? "Adicionado ✓" : cheio ? (atual ? "No carrinho" : "Esgotado") : atual ? `Adicionar mais (${atual})` : "Adicionar"}
    </button>
  );
}

export function LinkCarrinho({ slug }: { slug: string }) {
  const n = useCarrinho(slug).reduce((s, i) => s + (i.qtd ?? 1), 0);
  return (
    <Link href={`/c/${slug}/carrinho`} className="rounded-full bg-emerald-600 px-3 py-1.5 font-medium text-white">
      🛒 {n}
    </Link>
  );
}
