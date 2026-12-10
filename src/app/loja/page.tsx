"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { entrar, type EstadoLogin } from "./actions";

const mensagens: Record<string, string> = {
  "sem-loja": "Seu usuário entrou, mas não está vinculado a nenhuma loja.",
  "loja-inativa": "Esta loja está desativada. Fale com o suporte da plataforma.",
  "sem-perfil": "Seu usuário entrou, mas não tem perfil no banco.",
  perfil: "Erro ao ler o perfil no banco.",
};

function AvisoErro() {
  const sp = useSearchParams();
  const erro = sp.get("erro");
  if (!erro) return null;
  return (
    <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
      <p>{mensagens[erro] ?? erro}</p>
      {sp.get("detalhe") && <p className="mt-1 break-all font-mono text-xs">{sp.get("detalhe")}</p>}
    </div>
  );
}

export default function LoginPage() {
  const [estado, acao, pendente] = useActionState<EstadoLogin, FormData>(entrar, {});

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form action={acao} className="cartao w-full max-w-sm space-y-4 p-8">
        <div>
          <h1 className="text-2xl font-semibold">
            <span className="text-emerald-600">Controla</span>Web
          </h1>
          <p className="text-sm text-zinc-500">Acesso do lojista</p>
        </div>
        <Suspense>
          <AvisoErro />
        </Suspense>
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
