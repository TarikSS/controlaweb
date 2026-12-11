import Link from "next/link";

/** Moldura das portas de entrada (início, login do lojista, login do cliente): aberta, sem caixa. */
export function Porta({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col px-6 sm:px-10">
      <header className="py-6">
        <Link href="/" className="text-[15px] font-medium tracking-tight">ControlaWeb</Link>
      </header>
      <main className="flex flex-1 items-center pb-24">
        <div className="mx-auto w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}

function Item({ href, titulo, texto }: { href: string; titulo: string; texto: string }) {
  return (
    <li className="border-b last:border-b-0">
      <Link href={href} className="group flex items-center gap-4 py-5">
        <span className="flex-1">
          <span className="block text-[17px] text-tinta">{titulo}</span>
          <span className="block text-sm text-apagado">{texto}</span>
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-apagado transition-transform group-hover:translate-x-0.5 group-hover:text-tinta" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
      </Link>
    </li>
  );
}
Porta.Item = Item;
