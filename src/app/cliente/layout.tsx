import Link from "next/link";
import { requireCliente } from "@/lib/cliente";
import { sairCliente } from "@/app/entrar/actions";

const menu = [
  { href: "/cliente", nome: "Pedidos" },
  { href: "/cliente/cofre", nome: "Cofre" },
  { href: "/cliente/envios", nome: "Envios" },
  { href: "/cliente/enderecos", nome: "Endereços" },
  { href: "/cliente/perfil", nome: "Perfil" },
];

export default async function ClienteLayout({ children }: LayoutProps<"/cliente">) {
  const { comprador } = await requireCliente();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <p className="font-semibold"><span className="text-emerald-600">Controla</span>Web</p>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-zinc-500 sm:inline">{comprador.nome ?? `+${comprador.telefone}`}</span>
            <form action={sairCliente}><button className="text-red-600">Sair</button></form>
          </div>
        </div>
        <nav className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-2 pb-2">
          {menu.map((m) => (
            <Link key={m.href} href={m.href} className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm text-zinc-600 hover:bg-emerald-50 hover:text-emerald-700">{m.nome}</Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-3xl p-4">{children}</main>
    </div>
  );
}
