"use client";

import { useState } from "react";
import Link from "next/link";
import { enviarFoto } from "@/lib/fotos";
import { numeroBR } from "@/lib/formato";
import { analisarFoto, criarProduto, type Rascunho } from "./actions";

type Item = {
  chave: string;
  previa: string; // imagem local para mostrar enquanto envia
  etapa: "enviando" | "analisando" | "pronto" | "erro" | "salvando" | "salvo";
  erro?: string;
  r?: Rascunho;
  valor: string;
  quantidade: string;
  peso: string;
};

const SIMULTANEAS = 3;

export function CadastroPorFoto({ lojaId, categorias }: { lojaId: string; categorias: { id: string; nome: string }[] }) {
  const [itens, setItens] = useState<Item[]>([]);

  const atualizar = (chave: string, mudanca: Partial<Item>) =>
    setItens((lista) => lista.map((i) => (i.chave === chave ? { ...i, ...mudanca } : i)));
  const atualizarR = (chave: string, mudanca: Partial<Rascunho>) =>
    setItens((lista) => lista.map((i) => (i.chave === chave && i.r ? { ...i, r: { ...i.r, ...mudanca } } : i)));

  async function processar(item: Item, arquivo: File) {
    try {
      const url = await enviarFoto(arquivo, lojaId, "fotos");
      atualizar(item.chave, { etapa: "analisando" });
      const res = await analisarFoto(url);
      if (res.ok) atualizar(item.chave, { etapa: "pronto", r: res.rascunho });
      else atualizar(item.chave, { etapa: "erro", erro: res.erro });
    } catch (e) {
      atualizar(item.chave, { etapa: "erro", erro: (e as Error).message });
    }
  }

  async function adicionar(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const novos = Array.from(arquivos).map((arquivo) => ({
      arquivo,
      item: { chave: crypto.randomUUID(), previa: URL.createObjectURL(arquivo), etapa: "enviando", valor: "", quantidade: "1", peso: "" } as Item,
    }));
    setItens((lista) => [...lista, ...novos.map((n) => n.item)]);
    // Fila com até 3 fotos ao mesmo tempo
    const fila = [...novos];
    await Promise.all(
      Array.from({ length: SIMULTANEAS }, async () => {
        for (let n = fila.shift(); n; n = fila.shift()) await processar(n.item, n.arquivo);
      }),
    );
  }

  async function salvar(item: Item) {
    if (!item.r) return;
    const valor = numeroBR(item.valor);
    if (valor === null || valor <= 0) return atualizar(item.chave, { erro: "Informe o valor." });
    atualizar(item.chave, { etapa: "salvando", erro: undefined });
    const res = await criarProduto({
      foto: item.r.foto,
      nome: item.r.nome,
      descricao: item.r.descricao,
      categoria_id: item.r.categoria_id,
      atributos: item.r.atributos,
      valor,
      quantidade: numeroBR(item.quantidade) ?? 1,
      peso_g: numeroBR(item.peso),
    });
    atualizar(item.chave, res.ok ? { etapa: "salvo" } : { etapa: "pronto", erro: res.erro });
  }

  const prontos = itens.filter((i) => i.etapa === "pronto" && numeroBR(i.valor));
  const salvos = itens.filter((i) => i.etapa === "salvo").length;

  return (
    <div className="space-y-5">
      <label className="cartao flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed p-8 text-center hover:border-emerald-400">
        <span className="font-medium">Escolher fotos</span>
        <span className="text-sm text-zinc-500">Uma foto por produto. Pode escolher várias de uma vez, inclusive pela câmera do celular.</span>
        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
      </label>

      {itens.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-zinc-500">
            {itens.length} foto(s) · {salvos} salvo(s)
            {itens.some((i) => i.etapa === "enviando" || i.etapa === "analisando") && " · a IA está trabalhando..."}
          </p>
          <div className="flex gap-2">
            {salvos > 0 && <Link href="/painel/estoque" className="botao-sec">Ver estoque</Link>}
            <button className="botao" disabled={!prontos.length} onClick={() => prontos.forEach(salvar)}>
              Salvar {prontos.length} com valor preenchido
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {itens.map((i) => (
          <div key={i.chave} className={`cartao flex flex-col gap-4 p-4 sm:flex-row ${i.etapa === "salvo" ? "opacity-60" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.r?.foto ?? i.previa} alt="" className="h-40 w-40 shrink-0 rounded-lg object-cover" />

            {(i.etapa === "enviando" || i.etapa === "analisando") && (
              <p className="self-center text-sm text-zinc-500">{i.etapa === "enviando" ? "Enviando foto..." : "A IA está analisando a foto..."}</p>
            )}

            {i.etapa === "erro" && <p className="self-center text-sm text-red-600">Erro: {i.erro}</p>}

            {i.r && i.etapa !== "erro" && (
              <div className="grid flex-1 gap-3 sm:grid-cols-6">
                <div className="sm:col-span-4">
                  <label className="rotulo">Nome</label>
                  <input className="campo" value={i.r.nome} onChange={(e) => atualizarR(i.chave, { nome: e.target.value })} disabled={i.etapa === "salvo"} />
                </div>
                <div className="sm:col-span-2">
                  <label className="rotulo">Categoria</label>
                  <select className="campo" value={i.r.categoria_id} onChange={(e) => atualizarR(i.chave, { categoria_id: e.target.value })} disabled={i.etapa === "salvo"}>
                    <option value="">Sem categoria</option>
                    {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-6">
                  <label className="rotulo">Descrição (legenda no WhatsApp)</label>
                  <textarea className="campo min-h-20" value={i.r.descricao} onChange={(e) => atualizarR(i.chave, { descricao: e.target.value })} disabled={i.etapa === "salvo"} />
                </div>
                {i.r.atributos.length > 0 && (
                  <p className="text-xs text-zinc-500 sm:col-span-6">
                    {i.r.atributos.map((a) => `${a.chave}: ${a.valor}`).join(" · ")}
                  </p>
                )}
                <div className="sm:col-span-2">
                  <label className="rotulo">Valor (R$) *</label>
                  <input className="campo" inputMode="decimal" value={i.valor} onChange={(e) => atualizar(i.chave, { valor: e.target.value })} disabled={i.etapa === "salvo"} />
                </div>
                <div className="sm:col-span-2">
                  <label className="rotulo">Quantidade</label>
                  <input className="campo" inputMode="numeric" value={i.quantidade} onChange={(e) => atualizar(i.chave, { quantidade: e.target.value })} disabled={i.etapa === "salvo"} />
                </div>
                <div className="sm:col-span-2">
                  <label className="rotulo">Peso (g)</label>
                  <input className="campo" inputMode="numeric" placeholder="padrão da categoria" value={i.peso} onChange={(e) => atualizar(i.chave, { peso: e.target.value })} disabled={i.etapa === "salvo"} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-6">
                  <p className={`text-xs ${i.r.confianca === "alta" ? "text-emerald-700" : i.r.confianca === "media" ? "text-amber-700" : "text-red-600"}`}>
                    Confiança da IA: {i.r.confianca}{i.r.observacao && ` · ${i.r.observacao}`}
                  </p>
                  <div className="flex items-center gap-2">
                    {i.erro && <span className="text-sm text-red-600">{i.erro}</span>}
                    {i.etapa === "salvo" ? (
                      <span className="text-sm font-medium text-emerald-700">Salvo no estoque</span>
                    ) : (
                      <>
                        <button className="text-sm text-zinc-500 hover:text-red-600" onClick={() => setItens((l) => l.filter((x) => x.chave !== i.chave))}>Descartar</button>
                        <button className="botao" onClick={() => salvar(i)} disabled={i.etapa === "salvando"}>{i.etapa === "salvando" ? "Salvando..." : "Salvar"}</button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
