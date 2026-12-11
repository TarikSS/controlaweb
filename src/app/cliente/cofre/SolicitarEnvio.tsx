"use client";

import { useState, useTransition } from "react";
import { reais } from "@/lib/formato";
import { cotarFrete, pedirEnvio, type ResultadoCotacao } from "../actions";

type Item = { id: string; nome: string; foto: string | null; valor: string; obs: string };

export function SolicitarEnvio({ lojaId, itens, enderecos }: { lojaId: string; itens: Item[]; enderecos: { i: number; texto: string }[] }) {
  const [sel, setSel] = useState<string[]>(itens.map((i) => i.id));
  const [endereco, setEndereco] = useState(enderecos[0]?.i ?? -1);
  const [cot, setCot] = useState<ResultadoCotacao | null>(null);
  const [servico, setServico] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  const alternar = (id: string) => { setCot(null); setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };

  return (
    <div className="space-y-3">
      <ul className="divide-y">
        {itens.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-2 text-sm">
            <input type="checkbox" checked={sel.includes(i.id)} onChange={() => alternar(i.id)} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {i.foto && <img src={i.foto} alt="" className="h-12 w-12 rounded object-cover" />}
            <span className="flex-1">{i.nome}<span className="block text-xs text-zinc-400">{i.obs}</span></span>
            <span>{i.valor}</span>
          </li>
        ))}
      </ul>
      {enderecos.length > 0 && (
        <div className="space-y-2 border-t pt-3">
          <select className="campo" value={endereco} onChange={(e) => { setEndereco(Number(e.target.value)); setCot(null); }}>
            {enderecos.map((e) => <option key={e.i} value={e.i}>{e.texto}</option>)}
          </select>
          {!cot?.opcoes && (
            <button className="botao" disabled={!sel.length || pendente} onClick={() => iniciar(async () => { setErro(""); const r = await cotarFrete(lojaId, sel, endereco); setCot(r); setServico(r.opcoes?.[0]?.id ?? null); if (r.erro) setErro(r.erro); })}>
              {pendente ? "Calculando..." : `Calcular frete de ${sel.length} item(ns)`}
            </button>
          )}
          {cot?.opcoes && (
            <div className="space-y-2">
              {cot.opcoes.map((o) => (
                <label key={o.id} className={`flex cursor-pointer items-center justify-between rounded-lg border p-3 text-sm ${servico === o.id ? "border-emerald-500 bg-emerald-50" : ""}`}>
                  <span><input type="radio" name={`servico-${lojaId}`} checked={servico === o.id} onChange={() => setServico(o.id)} className="mr-2" />{o.nome} · até {o.prazo} dia(s) úteis</span>
                  <b>{reais(o.preco)}</b>
                </label>
              ))}
              <div className="flex gap-2">
                <button className="botao" disabled={!servico || pendente} onClick={() => iniciar(async () => { const r = await pedirEnvio(lojaId, sel, endereco, servico!); if (r?.erro) setErro(r.erro); })}>
                  {pendente ? "Pedindo..." : "Pedir envio e pagar o frete"}
                </button>
                <button className="botao-sec" onClick={() => setCot(null)}>Recalcular</button>
              </div>
            </div>
          )}
          {erro && <p className="text-sm text-red-600">{erro}</p>}
        </div>
      )}
    </div>
  );
}
