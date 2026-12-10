import Link from "next/link";

// Área do cliente: login pelo telefone com código no WhatsApp (Fase 5).
export default function EntrarCliente() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="cartao w-full max-w-sm space-y-4 p-8">
        <h1 className="text-2xl font-semibold">
          <span className="text-emerald-600">Controla</span>Web
        </h1>
        <p className="text-sm text-zinc-500">Área do cliente</p>
        <div>
          <label className="rotulo">Seu WhatsApp</label>
          <input className="campo" placeholder="(43) 99999-9999" disabled />
        </div>
        <button className="botao w-full" disabled>Receber código no WhatsApp</button>
        <p className="text-xs text-zinc-400">Em construção: o acesso do cliente chega na Fase 5.</p>
        <Link href="/" className="block text-center text-sm text-emerald-700">Voltar</Link>
      </div>
    </main>
  );
}
