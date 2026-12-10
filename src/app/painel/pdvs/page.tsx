import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { Dica } from "@/components/Dica";
import { dataHoraBR } from "@/lib/regras/datas";
import { reais } from "@/lib/formato";
import { FormPdv } from "./FormPdv";

const ABAS = [
  { id: "preparacao", nome: "Preparação" },
  { id: "execucao", nome: "Em execução" },
  { id: "pagamento_envio", nome: "Pagamento e envio" },
  { id: "finalizado", nome: "Finalizados" },
  { id: "arquivado", nome: "Arquivados" },
];

export default async function PdvsPage({ searchParams }: PageProps<"/painel/pdvs">) {
  const sp = await searchParams;
  const aba = ABAS.some((a) => a.id === sp.aba) ? String(sp.aba) : "preparacao";
  const { supabase, loja } = await requireLojista();

  const [{ data: pdvs }, { data: contagem }, { data: grupos }] = await Promise.all([
    supabase.from("pdvs").select("id, nome, tipo, status, abertura, encerramento, abrir_sozinho, grupos_whatsapp(apelido, nome), pdv_itens(status, qtd_ofertada), vendas(valor, status)")
      .eq("loja_id", loja.id).eq("status", aba).order("abertura", { ascending: aba === "preparacao" || aba === "execucao" }).limit(100),
    supabase.from("pdvs").select("status").eq("loja_id", loja.id),
    supabase.from("grupos_whatsapp").select("id, apelido, nome").eq("loja_id", loja.id).eq("ativo", true).order("apelido"),
  ]);
  const qtdAba = (id: string) => (contagem ?? []).filter((p) => p.status === id).length;

  return (
    <div className="max-w-5xl space-y-5">
      <h1 className="text-2xl font-semibold">PDVs</h1>
      <Dica titulo="Como funciona um PDV">
        <ol>
          <li><b>Crie</b> o PDV: tipo (leilão ou venda direta), grupo e horários.</li>
          <li><b>Escolha os produtos</b> do estoque. Eles ficam reservados e somem do catálogo enquanto o PDV estiver aberto.</li>
          <li>No horário de abertura (ou pelo botão <b>Iniciar agora</b>), o sistema manda uma mensagem de início e depois cada item: foto, descrição e enquete, com pausas para proteger o número.</li>
          <li>No encerramento, ele apura os vencedores, registra as vendas, devolve ao estoque o que não vendeu e manda no grupo o link dos arremates.</li>
          <li>Depois, em <b>Pagamento e envio</b>, você acompanha quem pagou (Fase 5).</li>
        </ol>
        <p>Leilão: sempre 1 unidade por enquete; vence o maior valor e, no empate, quem marcou primeiro. Venda direta: valor e &quot;X&quot;; os primeiros a marcar o valor levam.</p>
      </Dica>

      <details className="cartao p-5" open={!pdvs?.length && aba === "preparacao"}>
        <summary className="cursor-pointer font-semibold">+ Novo PDV</summary>
        <div className="mt-4">
          {grupos?.length ? (
            <FormPdv grupos={grupos.map((g) => ({ id: g.id, nome: g.apelido ?? g.nome ?? "Grupo" }))} />
          ) : (
            <p className="text-sm text-zinc-500">Registre um grupo em <Link href="/painel/whatsapp" className="text-emerald-700 underline">WhatsApp</Link> antes de criar o PDV.</p>
          )}
        </div>
      </details>

      <div className="flex flex-wrap gap-1 border-b">
        {ABAS.map((a) => (
          <Link key={a.id} href={`/painel/pdvs?aba=${a.id}`}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${aba === a.id ? "border-emerald-600 font-medium text-emerald-700" : "border-transparent text-zinc-500 hover:text-zinc-800"}`}>
            {a.nome} <span className="ml-1 rounded-full bg-zinc-100 px-1.5 text-xs">{qtdAba(a.id)}</span>
          </Link>
        ))}
      </div>

      <div className="space-y-3">
        {(pdvs ?? []).map((p) => {
          const itens = p.pdv_itens ?? [];
          const enviados = itens.filter((i) => i.status !== "aguardando" && i.status !== "enviando").length;
          const vendas = (p.vendas ?? []).filter((v) => v.status !== "nao_efetuado");
          const pagas = vendas.filter((v) => v.status === "pago");
          const g = p.grupos_whatsapp as unknown as { apelido: string | null; nome: string | null } | null;
          return (
            <Link key={p.id} href={`/painel/pdvs/${p.id}`} className="cartao block p-4 hover:border-emerald-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs ${p.tipo === "leilao" ? "bg-violet-50 text-violet-700" : "bg-sky-50 text-sky-700"}`}>{p.tipo === "leilao" ? "Leilão" : "Venda direta"}</span>
                <span className="font-medium">{p.nome}</span>
                <span className="text-xs text-zinc-400">· {g?.apelido ?? g?.nome ?? "sem grupo"}</span>
              </div>
              <p className="mt-1 text-sm text-zinc-600">
                {dataHoraBR(p.abertura)} → {dataHoraBR(p.encerramento)} · {itens.length} item(ns)
                {aba === "preparacao" && !p.abrir_sozinho && " · início manual"}
                {aba === "execucao" && ` · ${enviados}/${itens.length} enviados`}
                {vendas.length > 0 && ` · ${vendas.length} venda(s), ${reais(vendas.reduce((s, v) => s + Number(v.valor), 0))} · ${pagas.length} paga(s)`}
              </p>
            </Link>
          );
        })}
        {!pdvs?.length && <p className="py-6 text-center text-sm text-zinc-500">Nenhum PDV aqui.</p>}
      </div>
    </div>
  );
}
