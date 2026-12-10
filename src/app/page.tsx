import Link from "next/link";

export default function Inicio() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6 text-center">
        <h1 className="text-3xl font-semibold">
          <span className="text-emerald-600">Controla</span>Web
        </h1>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/entrar" className="cartao block p-6 hover:border-emerald-400">
            <p className="font-medium">Sou cliente</p>
            <p className="mt-1 text-sm text-zinc-500">Pedidos, pagamentos, cofre e envios</p>
          </Link>
          <Link href="/loja" className="cartao block p-6 hover:border-emerald-400">
            <p className="font-medium">Sou lojista</p>
            <p className="mt-1 text-sm text-zinc-500">Estoque, PDVs e vendas</p>
          </Link>
        </div>
      </div>
    </main>
  );
}
