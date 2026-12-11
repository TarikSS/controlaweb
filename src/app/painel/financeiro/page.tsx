import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { Dica } from "@/components/Dica";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";
import { acaoFinanceiro } from "./actions";

const ABAS = [
  { id: "receber", nome: "A receber", status: ["pendente", "atrasado"] },
  { id: "atrasados", nome: "Atrasados", status: ["atrasado"] },
  { id: "pagos", nome: "Pagos", status: ["pago"] },
  { id: "cancelados", nome: "Não efetuados", status: ["nao_efetuado"] },
];

type Venda = {
  id: string; valor: number; status: string; prazo: string | null; pago_em: string | null; criado_em: string; origem: string;
  comprador_id: string; compradores: { nome: string | null; telefone: string } | null; produtos: { nome: string } | null;
  pdv_itens: { ordem: number; pdvs: { nome: string } | null } | null;
};

export default async function FinanceiroPage({ searchParams }: PageProps<"/painel/financeiro">) {
  const sp = await searchParams;
  const aba = ABAS.find((a) => a.id === sp.aba) ?? ABAS[0];
  const busca = typeof sp.busca === "string" ? sp.busca.trim().toLowerCase() : "";
  const { supabase, loja } = await requireLojista();

  const inicioMes = new Date(); inicioMes.setDate(1); inicioMes.setHours(0, 0, 0, 0);
  const [{ data }, { data: abertas }, { data: pagosMes }, { count: naFila }] = await Promise.all([
    supabase.from("vendas")
      .select("id, valor, status, prazo, pago_em, criado_em, origem, comprador_id, compradores(nome, telefone), produtos(nome), pdv_itens(ordem, pdvs(nome))")
      .eq("loja_id", loja.id).in("status", aba.status).order("criado_em", { ascending: false }).limit(1000),
    supabase.from("vendas").select("valor, status").eq("loja_id", loja.id).in("status", ["pendente", "atrasado"]),
    supabase.from("vendas").select("valor").eq("loja_id", loja.id).eq("status", "pago").gte("pago_em", inicioMes.toISOString()),
    supabase.from("fila_whatsapp").select("id", { count: "exact", head: true }).eq("loja_id", loja.id).in("status", ["pendente", "enviando"]),
  ]);

  const vendas = ((data ?? []) as unknown as Venda[]).filter((v) => !busca ||
    (v.compradores?.nome ?? "").toLowerCase().includes(busca) || (v.compradores?.telefone ?? "").includes(busca.replace(/\D/g, "") || "§") ||
    (v.produtos?.nome ?? "").toLowerCase().includes(busca));
  const porCliente = Object.values(vendas.reduce<Record<string, { id: string; nome: string; tel: string; itens: Venda[] }>>((m, v) => {
    (m[v.comprador_id] ??= { id: v.comprador_id, nome: v.compradores?.nome ?? "Sem nome", tel: v.compradores?.telefone ?? "", itens: [] }).itens.push(v);
    return m;
  }, {})).sort((a, b) => b.itens.reduce((s, v) => s + Number(v.valor), 0) - a.itens.reduce((s, v) => s + Number(v.valor), 0));

  const soma = (l: { valor: number }[] | null) => (l ?? []).reduce((s, v) => s + Number(v.valor), 0);
  const atrasadas = (abertas ?? []).filter((v) => v.status === "atrasado");
  const voltar = `/painel/financeiro?aba=${aba.id}${busca ? `&busca=${encodeURIComponent(busca)}` : ""}`;
  const podeCobrar = aba.id === "receber" || aba.id === "atrasados";

  return (
    <div className="max-w-5xl space-y-5">
      <h1 className="text-2xl sm:text-3xl">Financeiro e cobrança</h1>
      <Dica titulo="Como cobrar sem arriscar o número">
        <ul>
          <li>Ao encerrar um PDV, o link de pagamento já vai no grupo. Muitos clientes pagam só com isso.</li>
          <li>Para cobrar no privado, marque os clientes e clique em <b>Enviar relatório</b>. Cada cliente recebe UMA mensagem com todas as pendências dele. Se estiver atrasado, a mensagem avisa.</li>
          <li>As mensagens saem aos poucos (uma a cada poucos segundos), nunca todas de uma vez.</li>
          <li><b>Marcar como pago</b>: para quem pagou por fora (dinheiro, Pix direto). O item vai para o cofre do cliente.</li>
          <li><b>Pagamento não efetuado</b>: cancela a venda e o produto volta ao estoque. Atrasados nunca voltam sozinhos.</li>
        </ul>
      </Dica>

      <div className="grid gap-3 sm:grid-cols-4">
        <Cartao titulo="A receber" valor={reais(soma(abertas))} sub={`${abertas?.length ?? 0} venda(s)`} />
        <Cartao titulo="Atrasado" valor={reais(soma(atrasadas))} sub={`${atrasadas.length} venda(s)`} alerta={atrasadas.length > 0} />
        <Cartao titulo="Recebido no mês" valor={reais(soma(pagosMes))} sub={`${pagosMes?.length ?? 0} venda(s)`} />
        <Cartao titulo="Mensagens na fila" valor={String(naFila ?? 0)} sub="saindo aos poucos" />
      </div>

      {sp.ok && <p className="rounded-lg bg-folha-clara p-3 text-sm text-folha-escura">{String(sp.ok)}</p>}
      {sp.erro && <p className="rounded-lg bg-alerta-clara p-3 text-sm text-alerta">{String(sp.erro)}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b">
        <div className="flex flex-wrap gap-1">
          {ABAS.map((a) => (
            <Link key={a.id} href={`/painel/financeiro?aba=${a.id}`} className={`-mb-px border-b-2 px-4 py-2 text-sm ${a.id === aba.id ? "border-folha font-medium text-folha" : "border-transparent text-apagado"}`}>{a.nome}</Link>
          ))}
        </div>
        <form className="pb-2"><input type="hidden" name="aba" value={aba.id} /><input className="campo w-64 py-1.5" name="busca" placeholder="Cliente, telefone ou produto" defaultValue={busca} /></form>
      </div>

      <form action={acaoFinanceiro} className="space-y-3">
        <input type="hidden" name="voltar" value={voltar} />
        {podeCobrar && porCliente.length > 0 && (
          <div className="sticky top-0 z-10 flex flex-wrap gap-2 rounded-lg border bg-white/95 p-2 backdrop-blur">
            <button name="acao" value="relatorio" className="botao">Enviar relatório no WhatsApp</button>
            <button name="acao" value="pago" className="botao-sec">Marcar como pago</button>
            <button name="acao" value="nao_efetuado" className="botao-perigo">Pagamento não efetuado</button>
          </div>
        )}
        {porCliente.map((c) => (
          <div key={c.id} className="cartao p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
              <p className="text-sm font-medium">{c.nome} <span className="font-normal text-apagado">{/^\d+$/.test(c.tel) ? `+${c.tel}` : "telefone oculto (LID)"}</span></p>
              <p className="text-sm">{c.itens.length} item(ns) · <b>{reais(c.itens.reduce((s, v) => s + Number(v.valor), 0))}</b></p>
            </div>
            <ul className="divide-y text-sm">
              {c.itens.map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-1.5">
                  {podeCobrar && <input type="checkbox" name="venda_id" value={v.id} defaultChecked />}
                  <span className="flex-1">
                    {v.pdv_itens?.ordem ? `#${v.pdv_itens.ordem} ` : ""}{v.produtos?.nome}
                    <span className="block text-xs text-apagado">
                      {v.origem === "catalogo" ? "Catálogo" : v.pdv_itens?.pdvs?.nome} ·{" "}
                      {v.status === "pago" ? `pago ${dataHoraBR(v.pago_em)}` : v.status === "atrasado" ? <span className="text-alerta">atrasado desde {dataHoraBR(v.prazo)}</span> : v.prazo ? `prazo ${dataHoraBR(v.prazo)}` : `vendido ${dataHoraBR(v.criado_em)}`}
                    </span>
                  </span>
                  <span>{reais(Number(v.valor))}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!porCliente.length && <p className="py-10 text-center text-sm text-apagado">Nada por aqui.</p>}
      </form>
    </div>
  );
}

function Cartao({ titulo, valor, sub, alerta }: { titulo: string; valor: string; sub: string; alerta?: boolean }) {
  return (
    <div className="cartao p-4">
      <p className="text-xs text-apagado">{titulo}</p>
      <p className={`valor mt-1 text-[clamp(1.1rem,4.8vw,1.5rem)] ${alerta ? "!text-alerta" : ""}`}>{valor}</p>
      <p className="text-xs text-apagado">{sub}</p>
    </div>
  );
}
