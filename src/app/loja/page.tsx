"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { entrar, type EstadoLogin } from "./actions";
import { Porta } from "@/components/Porta";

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
    <div className="border-l-2 border-lance py-1 pl-3 text-sm text-tinta">
      <p>{mensagens[erro] ?? erro}</p>
      {sp.get("detalhe") && <p className="mt-1 break-all font-mono text-xs">{sp.get("detalhe")}</p>}
    </div>
  );
}

export default function LoginPage() {
  const [estado, acao, pendente] = useActionState<EstadoLogin, FormData>(entrar, {});

  return (
    <Porta>
      <form action={acao} className="space-y-5">
        <div className="space-y-1.5 pb-3">
          <h1 className="text-[30px] leading-tight">Entrar na loja</h1>
          <p className="text-apagado">Acesso do lojista e da equipe.</p>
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
        {estado.erro && <p className="text-sm text-alerta">{estado.erro}</p>}
        <button className="botao w-full" disabled={pendente}>{pendente ? "Entrando..." : "Entrar"}</button>
      </form>
    </Porta>
  );
}
