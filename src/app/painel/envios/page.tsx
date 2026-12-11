import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { Dica } from "@/components/Dica";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";
import type { Endereco } from "@/lib/envios";
import { acaoEnvios } from "./actions";

const ABAS = [
  { id: "etiquetar", nome: "A etiquetar", status: ["pago"], acoes: [["etiqueta", "Gerar etiquetas"]] },
  { id: "postar", nome: "A postar", status: ["etiqueta_gerada"], acoes: [["imprimir", "Imprimir etiquetas"], ["postado", "Marcar como postado"], ["rastreio", "Mandar rastreio no WhatsApp"]] },
  { id: "caminho", nome: "A caminho", status: ["postado"], acoes: [["rastreio", "Mandar rastreio no WhatsApp"], ["entregue", "Marcar como entregue"]] },
  { id: "frete", nome: "Frete não pago", status: ["aguardando_pagamento"], acoes: [] },
  { id: "entregues", nome: "Entregues", status: ["entregue"], acoes: [] },
  { id: "cofre", nome: "Cofre dos clientes", status: [], acoes: [] },
] as const;

export default async function EnviosPage({ searchParams }: PageProps<"/painel/envios">) {
  const sp = await searchParams;
  const aba = ABAS.find((a) => a.id === sp.aba) ?? ABAS[0];
  const { supabase, loja } = await requireLojista();
  const voltar = `/painel/envios?aba=${aba.id}`;

  const contagens = await Promise.all(ABAS.slice(0, 3).map((a) =>
    supabase.from("envios").select("id", { count: "exact", head: true }).eq("loja_id", loja.id).in("status", [...a.status]).then((r) => r.count ?? 0)));

  return (
    <div className="max-w-5xl space-y-5">
      <h1 className="text-2xl font-semibold">Cofre e envios</h1>
      <Dica titulo="Como funcionam os envios">
        <ul>
          <li>O cliente junta os itens pagos no cofre, escolhe o endereço e paga o frete. Aí o envio aparece aqui.</li>
          <li>Com o frete pago, a etiqueta é gerada <b>sozinha</b> no SuperFrete (usa o saldo da sua carteira lá). Se der erro (ex.: sem saldo), ela fica em <b>A etiquetar</b>: coloque saldo e clique em Gerar etiquetas.</li>
          <li>Em <b>A postar</b>: imprima todas de uma vez, cole nas caixas e leve aos Correios. Depois marque como postado.</li>
          <li>O rastreio aparece para o cliente na área dele. Mandar no WhatsApp é opcional e sai aos poucos, pela fila.</li>
          <li>A caixa de cada envio é escolhida pelo sistema (a menor que comporta). Cadastre as suas em Produtos → Caixas de envio.</li>
        </ul>
      </Dica>
      {sp.ok && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{String(sp.ok)}</p>}
      {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{String(sp.erro)}</p>}

      <div className="flex flex-wrap gap-1 border-b">
        {ABAS.map((a, i) => (
          <Link key={a.id} href={`/painel/envios?aba=${a.id}`} className={`-mb-px border-b-2 px-3 py-2 text-sm ${a.id === aba.id ? "border-emerald-600 font-medium text-emerald-700" : "border-transparent text-zinc-500"}`}>
            {a.nome}{i < 3 && contagens[i] > 0 && <span className="ml-1 rounded-full bg-emerald-100 px-1.5 text-xs text-emerald-800">{contagens[i]}</span>}
          </Link>
        ))}
      </div>

      {aba.id === "cofre" ? <CofreClientes lojaId={loja.id} /> : <ListaEnvios lojaId={loja.id} status={[...aba.status]} acoes={aba.acoes.map((a) => [...a] as [string, string])} voltar={voltar} />}
    </div>
  );
}

async function ListaEnvios({ lojaId, status, acoes, voltar }: { lojaId: string; status: string[]; acoes: [string, string][]; voltar: string }) {
  const { supabase } = await requireLojista();
  const { data } = await supabase.from("envios")
    .select("id, status, valor_frete, servico, codigo_rastreio, endereco, cofre_item_ids, peso_g, criado_em, compradores(nome, telefone), caixas(nome)")
    .eq("loja_id", lojaId).in("status", status).order("criado_em").limit(300);
  const envios = data ?? [];
  // nomes dos produtos de cada envio, para a separação
  const todosItens = envios.flatMap((e) => e.cofre_item_ids as string[]);
  const { data: itens } = todosItens.length
    ? await supabase.from("cofre_itens").select("id, vendas(produtos(nome, codigo), pdv_itens(ordem))").in("id", todosItens)
    : { data: [] };
  const nomes = new Map((itens ?? []).map((i) => {
    const v = i.vendas as unknown as { produtos: { nome: string; codigo: number } | null; pdv_itens: { ordem: number } | null };
    return [i.id, `${v.produtos?.codigo ? `#${v.produtos.codigo} ` : ""}${v.produtos?.nome ?? "Produto"}`];
  }));

  return (
    <form action={acaoEnvios} className="space-y-3">
      <input type="hidden" name="voltar" value={voltar} />
      {acoes.length > 0 && envios.length > 0 && (
        <div className="sticky top-0 z-10 flex flex-wrap gap-2 rounded-lg border bg-white/95 p-2 backdrop-blur">
          {acoes.map(([acao, nome], i) => <button key={acao} name="acao" value={acao} className={i === 0 ? "botao" : "botao-sec"}>{nome}</button>)}
        </div>
      )}
      {envios.map((e) => {
        const c = e.compradores as unknown as { nome: string | null; telefone: string } | null;
        const end = e.endereco as Endereco;
        const [, servico] = String(e.servico ?? "").split("|");
        return (
          <label key={e.id} className="cartao flex gap-3 p-3 text-sm">
            {acoes.length > 0 && <input type="checkbox" name="envio_id" value={e.id} defaultChecked className="mt-1" />}
            <div className="flex-1 space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-medium">{end.nome || c?.nome || "Cliente"} <span className="font-normal text-zinc-400">{/^\d+$/.test(c?.telefone ?? "") ? `+${c?.telefone}` : ""}</span></p>
                <p>{servico} · {reais(Number(e.valor_frete))}</p>
              </div>
              <p className="text-zinc-500">{end.endereco}, {end.numero}{end.complemento ? ` ${end.complemento}` : ""} - {end.bairro}, {end.cidade}/{end.uf} · CEP {end.cep}</p>
              <p className="text-zinc-500">Caixa: {(e.caixas as unknown as { nome: string } | null)?.nome ?? "padrão"} · {((e.peso_g ?? 0) / 1000).toLocaleString("pt-BR")} kg · pedido {dataHoraBR(e.criado_em)}</p>
              <ul className="list-inside list-disc text-zinc-700">{(e.cofre_item_ids as string[]).map((id) => <li key={id}>{nomes.get(id) ?? "Item"}</li>)}</ul>
              {e.codigo_rastreio && <p>Rastreio: <span className="font-mono">{e.codigo_rastreio}</span></p>}
            </div>
          </label>
        );
      })}
      {!envios.length && <p className="py-10 text-center text-sm text-zinc-500">Nada por aqui.</p>}
    </form>
  );
}

async function CofreClientes({ lojaId }: { lojaId: string }) {
  const { supabase } = await requireLojista();
  const { data } = await supabase.from("cofre_itens")
    .select("id, status, entrou_em, expira_em, vendas!inner(loja_id, valor, comprador_id, compradores(nome, telefone), produtos(nome))")
    .eq("vendas.loja_id", lojaId).in("status", ["guardado", "expirado"]).order("entrou_em").limit(2000);
  type L = { id: string; status: string; entrou_em: string; expira_em: string | null; vendas: { valor: number; comprador_id: string; compradores: { nome: string | null; telefone: string } | null; produtos: { nome: string } | null } };
  const grupos = Object.values(((data ?? []) as unknown as L[]).reduce<Record<string, { nome: string; tel: string; itens: L[] }>>((m, i) => {
    (m[i.vendas.comprador_id] ??= { nome: i.vendas.compradores?.nome ?? "Sem nome", tel: i.vendas.compradores?.telefone ?? "", itens: [] }).itens.push(i);
    return m;
  }, {})).sort((a, b) => a.itens[0].entrou_em.localeCompare(b.itens[0].entrou_em));

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-500">Itens pagos que os clientes ainda não pediram para enviar. Os mais antigos aparecem primeiro.</p>
      {grupos.map((g) => (
        <div key={g.tel} className="cartao p-3 text-sm">
          <p className="font-medium">{g.nome} <span className="font-normal text-zinc-400">{/^\d+$/.test(g.tel) ? `+${g.tel}` : ""} · {g.itens.length} item(ns) · {reais(g.itens.reduce((s, i) => s + Number(i.vendas.valor), 0))}</span></p>
          <ul className="mt-1 text-zinc-600">
            {g.itens.map((i) => (
              <li key={i.id}>{i.vendas.produtos?.nome} <span className={`text-xs ${i.status === "expirado" ? "text-red-600" : "text-zinc-400"}`}>· {i.status === "expirado" ? "prazo de guarda vencido" : `desde ${dataHoraBR(i.entrou_em)}`}</span></li>
            ))}
          </ul>
        </div>
      ))}
      {!grupos.length && <p className="py-10 text-center text-sm text-zinc-500">Nenhum item guardado.</p>}
    </div>
  );
}
