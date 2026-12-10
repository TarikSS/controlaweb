import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { sair } from "@/app/login/actions";

const menu = [
  { titulo: "Visão geral", itens: [{ href: "/painel", nome: "Dashboard" }] },
  {
    titulo: "Produtos",
    itens: [
      { href: "/painel/estoque", nome: "Estoque" },
      { href: "/painel/categorias", nome: "Categorias" },
      { href: "/painel/caixas", nome: "Caixas de envio" },
    ],
  },
  {
    titulo: "Configurações",
    itens: [{ href: "/painel/configuracoes/enquetes", nome: "Enquetes e leilão" }],
  },
];

export default async function PainelLayout({ children }: LayoutProps<"/painel">) {
  const { user } = await requireAdmin();

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 shrink-0 flex-col border-r border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-6 py-5">
          <p className="text-xl font-semibold">
            <span className="text-emerald-600">Controla</span>Web
          </p>
          <p className="truncate text-xs text-zinc-500">{user.email}</p>
        </div>
        <nav className="flex-1 space-y-5 px-3 py-4">
          {menu.map((grupo) => (
            <div key={grupo.titulo}>
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{grupo.titulo}</p>
              {grupo.itens.map((item) => (
                <Link key={item.href} href={item.href} className="block rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-emerald-50 hover:text-emerald-700">
                  {item.nome}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <form action={sair} className="border-t border-zinc-200 p-3">
          <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">Sair</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-8">{children}</main>
    </div>
  );
}
