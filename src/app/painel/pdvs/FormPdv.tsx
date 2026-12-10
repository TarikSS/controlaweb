"use client";

import { useActionState, useRef } from "react";
import { criarPdv, atualizarPdv, type EstadoForm } from "./actions";

type Inicial = { id?: string; nome?: string; tipo?: string; grupo_id?: string; abertura?: string; encerramento?: string; prazo_pagamento?: string; abrir_sozinho?: boolean };

/** Atalhos de data: hoje/amanhã às 22h, em 3 ou 7 dias. Preenche o campo no horário local do navegador (Brasília). */
function atalho(dias: number, hora = 22) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  d.setHours(hora, 0, 0, 0);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function CampoData({ nome, rotulo, ajuda, valor }: { nome: string; rotulo: string; ajuda: string; valor?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const opcoes: [string, number, number][] = [["Hoje 20h", 0, 20], ["Hoje 22h", 0, 22], ["Amanhã 22h", 1, 22], ["Em 3 dias", 3, 22], ["Em 7 dias", 7, 22]];
  return (
    <div>
      <label className="rotulo">{rotulo}</label>
      <input ref={ref} className="campo" type="datetime-local" name={nome} defaultValue={valor} />
      <div className="mt-1 flex flex-wrap gap-1">
        {opcoes.map(([t, d, h]) => (
          <button key={t} type="button" className="rounded-full border px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100" onClick={() => { if (ref.current) ref.current.value = atalho(d, h); }}>{t}</button>
        ))}
      </div>
      <p className="mt-1 text-xs text-zinc-400">{ajuda}</p>
    </div>
  );
}

export function FormPdv({ grupos, inicial }: { grupos: { id: string; nome: string }[]; inicial?: Inicial }) {
  const editando = !!inicial?.id;
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(editando ? atualizarPdv : criarPdv, {});

  return (
    <form action={acao} className="space-y-4">
      {editando && <input type="hidden" name="id" value={inicial!.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="rotulo">Nome do PDV</label>
          <input className="campo" name="nome" defaultValue={inicial?.nome} placeholder="Ex.: Leilão de sexta - miniaturas" required />
        </div>
        {!editando && (
          <>
            <div>
              <label className="rotulo">Como vender</label>
              <select className="campo" name="tipo" defaultValue={inicial?.tipo ?? "leilao"}>
                <option value="leilao">Leilão (opções de lance por faixa de preço)</option>
                <option value="venda_direta">Venda direta (valor e X; quem marcar primeiro leva)</option>
              </select>
            </div>
            <div>
              <label className="rotulo">Grupo do WhatsApp</label>
              <select className="campo" name="grupo_id" defaultValue={inicial?.grupo_id ?? ""} required>
                <option value="" disabled>Escolha o grupo...</option>
                {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
              </select>
            </div>
          </>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <CampoData nome="abertura" rotulo="Abertura" ajuda="Quando os itens começam a ser enviados." valor={inicial?.abertura} />
        <CampoData nome="encerramento" rotulo="Encerramento" ajuda="Votos depois deste horário não valem." valor={inicial?.encerramento} />
        <CampoData nome="prazo_pagamento" rotulo="Prazo de pagamento" ajuda="Até quando o cliente pode pagar. Opcional." valor={inicial?.prazo_pagamento} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="abrir_sozinho" defaultChecked={inicial?.abrir_sozinho ?? true} />
        Abrir sozinho no horário de abertura (desmarcado, você inicia pelo botão &quot;Iniciar agora&quot;)
      </label>
      {estado.erro && <p className="text-sm text-red-600">{estado.erro}</p>}
      <button className="botao" disabled={pendente}>{pendente ? "Salvando..." : editando ? "Salvar alterações" : "Criar PDV e escolher produtos"}</button>
    </form>
  );
}
