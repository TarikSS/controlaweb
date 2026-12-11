"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { sair } from "@/app/loja/actions";
import { trocarLoja } from "./actions";

export type GrupoMenu = { titulo: string; itens: { href: string; nome: string }[] };
type Props = {
  menu: GrupoMenu[];
  loja: { nome: string; ativa: boolean };
  email: string;
  superadmin: boolean;
  outrasLojas: { id: string; nome: string }[];
};

// Atalhos da barra de baixo no celular: o que o lojista abre durante o leilão
const ATALHOS = [
  { href: "/painel", nome: "Hoje", icone: IconeHoje },
  { href: "/painel/pdvs", nome: "PDVs", icone: IconeMartelo },
  { href: "/painel/financeiro", nome: "Cobrança", icone: IconeMoeda },
  { href: "/painel/envios", nome: "Envios", icone: IconeCaixa },
];

function ativo(caminho: string, href: string) {
  return href === "/painel" ? caminho === "/painel" : caminho === href || caminho.startsWith(`${href}/`);
}

export function Navegacao({ menu, loja, email, superadmin, outrasLojas }: Props) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  // o item mais específico que bate com a página atual (Estoque x Cadastro por foto)
  const todos = menu.flatMap((g) => g.itens.map((i) => i.href));
  const atual = todos.filter((h) => ativo(caminho, h)).sort((a, b) => b.length - a.length)[0];

  useEffect(() => {
    document.body.style.overflow = aberto ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [aberto]);

  const lista = (
    <>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {menu.map((grupo) => (
          <div key={grupo.titulo}>
            <p className="px-3 pb-1.5 text-[13px] font-medium text-white/45">{grupo.titulo}</p>
            {grupo.itens.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.href === atual ? "page" : undefined}
                onClick={() => setAberto(false)}
                className="block rounded-lg px-3 py-2 text-[15px] text-white/80 transition-colors hover:bg-white/8 hover:text-white aria-[current=page]:bg-white aria-[current=page]:font-semibold aria-[current=page]:text-tinta"
              >
                {item.nome}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="space-y-1 border-t border-white/10 p-3">
        {outrasLojas.length > 0 && (
          <form action={trocarLoja} className="flex gap-1 pb-2">
            <select name="loja_id" aria-label="Trocar de loja" className="w-full rounded-lg border border-white/15 bg-tinta-2 px-2 py-2 text-sm text-white" defaultValue="">
              <option value="" disabled>Trocar de loja</option>
              {outrasLojas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
            </select>
            <button className="rounded-lg bg-white/10 px-3 text-sm font-semibold text-white hover:bg-white/20">Ir</button>
          </form>
        )}
        {superadmin && <Link href="/admin" className="block rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/8 hover:text-white">Admin da plataforma</Link>}
        <p className="truncate px-3 pt-1 text-xs text-white/40">{email}</p>
        <form action={sair}>
          <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-white/70 hover:bg-white/8 hover:text-white">Sair</button>
        </form>
      </div>
    </>
  );

  const marca = (
    <div className="px-6 pt-6 pb-4">
      <p className="text-[13px] font-medium text-white/50">ControlaWeb</p>
      <p className="text-xl leading-tight font-bold text-white [font-variation-settings:'wdth'_120]">{loja.nome}</p>
      {!loja.ativa && <p className="mt-1 text-xs font-semibold text-lance">Loja desativada</p>}
    </div>
  );

  return (
    <>
      {/* Computador: menu lateral fixo */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-tinta lg:flex">
        {marca}
        {lista}
      </aside>

      {/* Celular: barra de cima */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-tinta px-4 lg:hidden">
        <p className="truncate text-lg font-bold text-white [font-variation-settings:'wdth'_120]">{loja.nome}</p>
        <span className="text-xs text-white/50">ControlaWeb</span>
      </header>

      {/* Celular: barra de baixo */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-linha bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Atalhos">
        {ATALHOS.map(({ href, nome, icone: Icone }) => (
          <Link key={href} href={href} aria-current={ativo(caminho, href) ? "page" : undefined}
            className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-apagado aria-[current=page]:text-folha">
            <Icone />
            {nome}
          </Link>
        ))}
        <button type="button" onClick={() => setAberto(true)} aria-expanded={aberto} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-apagado">
          <IconeMenu />
          Menu
        </button>
      </nav>

      {/* Celular: gaveta com o menu completo */}
      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-tinta/50" onClick={() => setAberto(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[min(20rem,88vw)] flex-col bg-tinta">
            <div className="flex items-start justify-between">
              {marca}
              <button type="button" onClick={() => setAberto(false)} className="m-3 rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/10">Fechar</button>
            </div>
            {lista}
          </div>
        </div>
      )}
    </>
  );
}

const svg = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
function IconeHoje() { return <svg {...svg}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4M8.5 14.5l2 2 4-4" /></svg>; }
function IconeMartelo() { return <svg {...svg}><path d="m13.5 4.5 6 6M11 7l6 6M10.5 7.5l-6.8 6.8a1.6 1.6 0 0 0 0 2.2l.8.8a1.6 1.6 0 0 0 2.2 0l6.8-6.8M14 21h7" /></svg>; }
function IconeMoeda() { return <svg {...svg}><circle cx="12" cy="12" r="8.5" /><path d="M14.8 9.2c-.5-.8-1.5-1.2-2.8-1.2-1.6 0-2.7.8-2.7 2s1.1 1.7 2.7 2 2.8.8 2.8 2-1.2 2-2.8 2c-1.3 0-2.4-.5-2.9-1.3M12 6.5v1.5M12 16v1.5" /></svg>; }
function IconeCaixa() { return <svg {...svg}><path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z" /><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9" /></svg>; }
function IconeMenu() { return <svg {...svg}><path d="M4 7h16M4 12h16M4 17h16" /></svg>; }
