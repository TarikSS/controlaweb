import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { Dica } from "@/components/Dica";
import { reais } from "@/lib/formato";
import { dataHoraBR, paraCampoLocal } from "@/lib/regras/datas";
import { apurar, eventosDoBanco, type LinhaVoto } from "@/lib/regras/apuracao";
import { arquivarPdv, encerrarAgora, finalizarPdv, iniciarAgora, reenviarErros, removerItem } from "../actions";
import { AdicionarProdutos } from "../AdicionarProdutos";
import { FormPdv } from "../FormPdv";

const STATUS_ITEM: Record<string, string> = {
  aguardando: "na fila", enviando: "enviando...", enviado: "no grupo", erro: "erro no envio", vendido: "vendido", retornado: "voltou ao estoque",
};

export default async function PdvPage({ params, searchParams }: PageProps<"/painel/pdvs/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, loja } = await requireLojista();

  const { data: pdv } = await supabase.from("pdvs")
    .select("id, nome, tipo, status, abertura, encerramento, prazo_pagamento, abrir_sozinho, iniciado_em, encerrado_em, grupo_id, grupos_whatsapp(apelido, nome)")
    .eq("loja_id", loja.id).eq("id", id).single();
  if (!pdv) notFound();

  const itemIds = (await supabase.from("pdv_itens").select("id").eq("pdv_id", id)).data?.map((i) => i.id) ?? [];
  const [{ data: itens }, { data: enquetes }, { data: vendas }, { data: estoque }, { data: log }] = await Promise.all([
    supabase.from("pdv_itens").select("id, ordem, status, qtd_ofertada, opcoes, erro, produtos(nome, fotos, valor_venda)").eq("pdv_id", id).order("ordem"),
    supabase.from("enquetes").select("pdv_item_id, valores, opcoes, votos(telefone, nome_whatsapp, opcao_index, votado_em)").eq("loja_id", loja.id).not("pdv_item_id", "is", null)
      .in("pdv_item_id", itemIds),
    supabase.from("vendas").select("pdv_item_id, valor, status, compradores(nome, telefone)").eq("loja_id", loja.id).in("pdv_item_id", itemIds),
    pdv.status === "preparacao"
      ? supabase.from("produtos_saldo").select("id, nome, fotos, valor_venda, disponivel, categorias(nome)").eq("loja_id", loja.id).eq("ativo", true).gt("disponivel", 0).order("nome").limit(1000)
      : Promise.resolve({ data: [] }),
    supabase.from("log_eventos").select("tipo, detalhes, criado_em").eq("pdv_id", id).order("criado_em", { ascending: false }).limit(20),
  ]);

  const enqueteDo = (itemId: string) => enquetes?.find((e) => e.pdv_item_id === itemId);
  const vendasDo = (itemId: string) => (vendas ?? []).filter((v) => v.pdv_item_id === itemId);
  const lider = (itemId: string, qtd: number) => {
    const e = enqueteDo(itemId);
    if (!e) return [];
    return apurar({ tipo: pdv.tipo, valores: e.valores.map((v: number | null) => (v === null ? null : Number(v))), qtdOfertada: qtd, eventos: eventosDoBanco((e.votos ?? []) as LinhaVoto[]), encerramento: new Date() });
  };
  const lista = itens ?? [];
  const enviados = lista.filter((i) => !["aguardando", "enviando"].includes(i.status)).length;
  const comErro = lista.filter((i) => i.status === "erro").length;
  const totalVendido = lista.flatMap((i) => vendasDo(i.id)).reduce((s, v) => s + Number(v.valor), 0);
  const g = pdv.grupos_whatsapp as unknown as { apelido: string | null; nome: string | null } | null;
  const prep = pdv.status === "preparacao";
  const exec = pdv.status === "execucao";

  return (
    <div className="max-w-5xl space-y-5">
      <Link href={`/painel/pdvs?aba=${pdv.status}`} className="text-sm text-zinc-500 hover:text-zinc-800">← PDVs</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{pdv.nome}</h1>
          <p className="text-sm text-zinc-500">
            {pdv.tipo === "leilao" ? "Leilão" : "Venda direta"} · {g?.apelido ?? g?.nome} · {dataHoraBR(pdv.abertura)} → {dataHoraBR(pdv.encerramento)}
            {pdv.prazo_pagamento && ` · pagar até ${dataHoraBR(pdv.prazo_pagamento)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {prep && <Botao acao={iniciarAgora} id={id} texto="Iniciar agora" principal />}
          {exec && comErro > 0 && <Botao acao={reenviarErros} id={id} texto={`Reenviar ${comErro} com erro`} />}
          {exec && <Botao acao={encerrarAgora} id={id} texto="Encerrar agora" perigo />}
          {pdv.status === "pagamento_envio" && <Botao acao={finalizarPdv} id={id} texto="Marcar como finalizado" />}
          {pdv.status !== "execucao" && pdv.status !== "arquivado" && <Botao acao={arquivarPdv} id={id} texto={prep ? "Cancelar PDV" : "Arquivar"} perigo />}
          {pdv.status !== "preparacao" && <Link href={`/resultados/${id}`} target="_blank" className="botao-sec">Página de resultados</Link>}
        </div>
      </div>
      {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{String(sp.erro)}</p>}

      {prep && (
        <Dica titulo="Antes de iniciar">
          <ul>
            <li>Confira o horário: com &quot;abrir sozinho&quot; marcado, o envio começa no horário de abertura, sem você fazer nada.</li>
            <li>Cada item leva de 7 a 10 segundos para ir ao grupo (pausas que protegem o número). 60 itens ≈ 10 minutos.</li>
            <li>Os produtos escolhidos ficam reservados. Cancelar o PDV devolve tudo ao estoque.</li>
            <li>Leilão com mais de 1 unidade do mesmo produto vira várias enquetes, uma por unidade.</li>
          </ul>
        </Dica>
      )}
      {exec && (
        <div className="cartao p-4 text-sm">
          <p><b>{enviados}</b> de <b>{lista.length}</b> itens já foram para o grupo{comErro > 0 && <span className="text-red-600"> · {comErro} com erro</span>}.</p>
          <div className="mt-2 h-2 rounded-full bg-zinc-100"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${lista.length ? (enviados / lista.length) * 100 : 0}%` }} /></div>
          <p className="mt-2 text-xs text-zinc-500">O envio continua sozinho a cada minuto. A coluna &quot;Lance atual&quot; mostra quem está ganhando agora. Atualize a página para ver os novos votos.</p>
        </div>
      )}
      {(pdv.status === "pagamento_envio" || pdv.status === "finalizado") && (
        <div className="cartao p-4 text-sm">Encerrado {dataHoraBR(pdv.encerrado_em)} · <b>{lista.filter((i) => i.status === "vendido").length}</b> item(ns) vendido(s) · total <b>{reais(totalVendido)}</b></div>
      )}

      {prep && (
        <details className="cartao p-5">
          <summary className="cursor-pointer font-semibold">Editar nome e horários</summary>
          <div className="mt-4">
            <FormPdv grupos={[]} inicial={{ id, nome: pdv.nome, abertura: paraCampoLocal(pdv.abertura), encerramento: paraCampoLocal(pdv.encerramento), prazo_pagamento: paraCampoLocal(pdv.prazo_pagamento), abrir_sozinho: pdv.abrir_sozinho }} />
          </div>
        </details>
      )}

      {prep && (
        <section className="cartao space-y-3 p-5">
          <h2 className="font-semibold">Adicionar produtos do estoque</h2>
          <AdicionarProdutos pdvId={id} tipo={pdv.tipo} produtos={(estoque ?? []).map((p) => ({
            id: p.id, nome: p.nome, foto: p.fotos?.[0] ?? null, valor_venda: Number(p.valor_venda), disponivel: p.disponivel,
            categoria: (p.categorias as unknown as { nome: string } | null)?.nome ?? null,
          }))} />
        </section>
      )}

      <section className="cartao overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-3 py-2">#</th><th className="px-3 py-2">Produto</th><th className="px-3 py-2">Opções</th>
              <th className="px-3 py-2">Situação</th><th className="px-3 py-2">{exec ? "Lance atual" : prep ? "" : "Vencedor(es)"}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {lista.map((i) => {
              const prod = i.produtos as unknown as { nome: string; fotos: string[]; valor_venda: number } | null;
              const e = enqueteDo(i.id);
              const opcoes = e?.opcoes ?? (pdv.tipo === "venda_direta" ? [reais(Number(prod?.valor_venda)), "X"] : (i.opcoes ?? []).map((v: number) => reais(Number(v))));
              const lid = exec ? lider(i.id, i.qtd_ofertada) : [];
              const vs = vendasDo(i.id);
              return (
                <tr key={i.id} className="align-top">
                  <td className="px-3 py-2 text-zinc-400">{i.ordem}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {prod?.fotos?.[0] && <img src={prod.fotos[0]} alt="" className="h-10 w-10 rounded object-cover" />}
                      <span>{prod?.nome}{i.qtd_ofertada > 1 && <span className="text-xs text-zinc-500"> · {i.qtd_ofertada} un.</span>}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs text-zinc-500">{opcoes.join(" · ")}</td>
                  <td className="px-3 py-2 text-xs">
                    <span className={i.status === "erro" ? "text-red-600" : i.status === "vendido" ? "text-emerald-700" : ""}>{STATUS_ITEM[i.status]}</span>
                    {i.erro && <span className="block text-red-500">{i.erro}</span>}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {prep && (
                      <form action={removerItem}>
                        <input type="hidden" name="pdv_id" value={id} /><input type="hidden" name="item_id" value={i.id} />
                        <button className="text-red-600 hover:underline">remover</button>
                      </form>
                    )}
                    {exec && (lid.length ? lid.map((v) => <div key={v.telefone}>{reais(v.valor)} · {v.nome ?? v.telefone}</div>) : <span className="text-zinc-400">sem lances</span>)}
                    {!prep && !exec && (vs.length ? vs.map((v, k) => {
                      const c = v.compradores as unknown as { nome: string | null; telefone: string } | null;
                      return <div key={k}>{reais(Number(v.valor))} · {c?.nome ?? c?.telefone}</div>;
                    }) : <span className="text-zinc-400">—</span>)}
                  </td>
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-zinc-500">Nenhum produto neste PDV ainda.</td></tr>}
          </tbody>
        </table>
      </section>

      {!!log?.length && (
        <details className="cartao p-5 text-sm">
          <summary className="cursor-pointer font-semibold">Registro de eventos</summary>
          <ul className="mt-3 space-y-1 text-xs text-zinc-600">
            {log.map((l, k) => <li key={k}>{dataHoraBR(l.criado_em)} · {l.tipo} · {JSON.stringify(l.detalhes)}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

function Botao({ acao, id, texto, principal, perigo }: { acao: (f: FormData) => Promise<void>; id: string; texto: string; principal?: boolean; perigo?: boolean }) {
  return (
    <form action={acao}>
      <input type="hidden" name="pdv_id" value={id} />
      <button className={principal ? "botao" : perigo ? "botao-perigo" : "botao-sec"}>{texto}</button>
    </form>
  );
}
