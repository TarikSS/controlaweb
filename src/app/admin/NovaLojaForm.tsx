"use client";

import { useActionState } from "react";
import { criarLoja, type EstadoAdmin } from "./actions";

export function NovaLojaForm() {
  const [estado, acao, pendente] = useActionState<EstadoAdmin, FormData>(criarLoja, {});
  return (
    <form action={acao} className="cartao space-y-3 p-5">
      <h2 className="font-semibold">Nova loja</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="rotulo">Nome da loja</label>
          <input className="campo" name="nome" required placeholder="Loja do João" />
        </div>
        <div>
          <label className="rotulo">Endereço (usado no catálogo)</label>
          <input className="campo" name="slug" required placeholder="loja-do-joao" pattern="[a-z0-9\-]{3,40}" />
        </div>
        <div>
          <label className="rotulo">E-mail do dono</label>
          <input className="campo" name="email" type="email" required />
        </div>
        <div>
          <label className="rotulo">Senha inicial (só se o e-mail for novo)</label>
          <input className="campo" name="senha" type="text" minLength={8} placeholder="mínimo 8 caracteres" />
        </div>
      </div>
      {estado.erro && <p className="text-sm text-red-600">{estado.erro}</p>}
      {estado.ok && <p className="text-sm text-emerald-700">{estado.ok}</p>}
      <button className="botao" disabled={pendente}>{pendente ? "Criando..." : "Criar loja"}</button>
    </form>
  );
}
