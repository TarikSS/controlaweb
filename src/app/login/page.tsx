"use client";

import { useActionState } from "react";
import { entrar, type EstadoLogin } from "./actions";

export default function LoginPage() {
  const [estado, acao, pendente] = useActionState<EstadoLogin, FormData>(entrar, {});

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form action={acao} className="cartao w-full max-w-sm space-y-4 p-8">
        <div>
          <h1 className="text-2xl font-semibold">
            <span className="text-emerald-600">Controla</span>Web
          </h1>
          <p className="text-sm text-zinc-500">Entre no painel da loja</p>
        </div>
        <div>
          <label className="rotulo" htmlFor="email">E-mail</label>
          <input className="campo" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div>
          <label className="rotulo" htmlFor="senha">Senha</label>
          <input className="campo" id="senha" name="senha" type="password" required autoComplete="current-password" />
        </div>
        {estado.erro && <p className="text-sm text-red-600">{estado.erro}</p>}
        <button className="botao w-full" disabled={pendente}>{pendente ? "Entrando..." : "Entrar"}</button>
      </form>
    </main>
  );
}
