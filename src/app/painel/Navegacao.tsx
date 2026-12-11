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
      <nav className="flex-1 space-y-7 overflow-y-auto px-3 py-4">
        {menu.map((grupo) => (
          <div key={grupo.titulo}>
            <p className="px-3 pb-1 text-[12px] text-apagado">{grupo.titulo}</p>
            {grupo.itens.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.href === atual ? "page" : undefined}
                onClick={() => setAberto(false)}
                className="group flex items-center gap-2.5 rounded-lg px-3 py-[7px] text-[14.5px] text-tinta-2 transition-colors hover:text-tinta aria-[current=page]:font-medium aria-[current=page]:text-tinta"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-transparent group-aria-[current=page]:bg-folha" aria-hidden />
                {item.nome}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="space-y-0.5 border-t p-3">
        {outrasLojas.length > 0 && (
          <form action={trocarLoja} className="flex gap-1 pb-2">
            <select name="loja_id" aria-label="Trocar de loja" className="campo py-1.5 text-sm" defaultValue="">
              <option value="" disabled>Trocar de loja</option>
              {outrasLojas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
            </select>
            <button className="botao-sec min-h-0 px-3 py-1.5">Ir</button>
          </form>
        )}
        {superadmin && <Link href="/admin" className="block rounded-lg px-3 py-2 text-sm text-tinta-2 hover:text-tinta">Admin da plataforma</Link>}
        <p className="truncate px-3 pt-1 text-xs text-apagado">{email}</p>
        <form action={sair}>
          <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-tinta-2 hover:text-alerta">Sair</button>
        </form>
      </div>
    </>
  );

  const marca = (
    <div className="px-6 pt-7 pb-3">
      <p className="text-[17px] leading-tight font-medium tracking-tight text-tinta">{loja.nome}</p>
      <p className="text-xs text-apagado">{loja.ativa ? "ControlaWeb" : "Loja desativada"}</p>
    </div>
  );

  return (
    <>
      {/* Computador: menu lateral fixo */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-papel lg:flex">
        {marca}
        {lista}
      </aside>

      {/* Celular: barra de cima */}
      <header className="sticky top-0 z-30 flex h-13 items-center justify-between border-b bg-papel/90 px-4 backdrop-blur-md lg:hidden">
        <p className="truncate text-[16px] font-medium tracking-tight">{loja.nome}</p>
        <span className="text-xs text-apagado">ControlaWeb</span>
      </header>

      {/* Celular: barra de baixo */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-white/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden" aria-label="Atalhos">
        {ATALHOS.map(({ href, nome, icone: Icone }) => (
          <Link key={href} href={href} aria-current={ativo(caminho, href) ? "page" : undefined}
            className="flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] text-apagado aria-[current=page]:text-tinta">
            <Icone />
            {nome}
          </Link>
        ))}
        <button type="button" onClick={() => setAberto(true)} aria-expanded={aberto} className="flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] text-apagado">
          <IconeMenu />
          Menu
        </button>
      </nav>

      {/* Celular: gaveta com o menu completo */}
      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-tinta/25 backdrop-blur-[2px]" onClick={() => setAberto(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[min(19rem,86vw)] flex-col bg-papel">
            <div className="flex items-start justify-between">
              {marca}
              <button type="button" onClick={() => setAberto(false)} className="m-4 rounded-full px-3 py-1.5 text-sm text-tinta-2 hover:bg-linha/60">Fechar</button>
            </div>
            {lista}
          </div>
        </div>
      )}
    </>
  );
}

const svg = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
function IconeHoje() { return <svg {...svg}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4M8.5 14.5l2 2 4-4" /></svg>; }
function IconeMartelo() { return <svg {...svg}><path d="m13.5 4.5 6 6M11 7l6 6M10.5 7.5l-6.8 6.8a1.6 1.6 0 0 0 0 2.2l.8.8a1.6 1.6 0 0 0 2.2 0l6.8-6.8M14 21h7" /></svg>; }
function IconeMoeda() { return <svg {...svg}><circle cx="12" cy="12" r="8.5" /><path d="M14.8 9.2c-.5-.8-1.5-1.2-2.8-1.2-1.6 0-2.7.8-2.7 2s1.1 1.7 2.7 2 2.8.8 2.8 2-1.2 2-2.8 2c-1.3 0-2.4-.5-2.9-1.3M12 6.5v1.5M12 16v1.5" /></svg>; }
function IconeCaixa() { return <svg {...svg}><path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z" /><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9" /></svg>; }
function IconeMenu() { return <svg {...svg}><path d="M4 7h16M4 12h16M4 17h16" /></svg>; }
