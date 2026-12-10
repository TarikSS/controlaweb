import { requireLojista } from "@/lib/auth";
import { Dica } from "@/components/Dica";
import { reais } from "@/lib/formato";
import { mesAtualBrasilia, situacaoPlano, type Plano } from "@/lib/regras/planos";
import { assinarPlano } from "./actions";

const STATUS: Record<string, { texto: string; cor: string }> = {
  sem_assinatura: { texto: "Sem assinatura", cor: "bg-zinc-100 text-zinc-600" },
  pendente: { texto: "Aguardando pagamento", cor: "bg-amber-50 text-amber-700" },
  ativa: { texto: "Ativa", cor: "bg-emerald-50 text-emerald-700" },
  pausada: { texto: "Pausada", cor: "bg-red-50 text-red-600" },
  cancelada: { texto: "Cancelada", cor: "bg-red-50 text-red-600" },
};

export default async function AssinaturaPage({ searchParams }: PageProps<"/painel/assinatura">) {
  const sp = await searchParams;
  const { supabase, loja, podeConfigurar, user } = await requireLojista();
  const mes = mesAtualBrasilia();

  const [{ data: dados }, { data: planosRaw }, { data: fat }] = await Promise.all([
    supabase.from("lojas").select("plano_id, isenta, assinatura_status, assinatura_email, plano_pendente_id").eq("id", loja.id).single(),
    supabase.from("planos").select("id, nome, limite_mensal, preco, ordem").eq("ativo", true).order("ordem"),
    supabase.rpc("faturamento_lojas", { p_inicio: mes.inicio, p_fim: mes.fim }),
  ]);
  const planos: Plano[] = (planosRaw ?? []).map((p) => ({ ...p, limite_mensal: p.limite_mensal === null ? null : Number(p.limite_mensal), preco: Number(p.preco) }));
  const plano = planos.find((p) => p.id === dados?.plano_id) ?? planos[0];
  const linha = (fat ?? []).find((f: { loja_id: string }) => f.loja_id === loja.id);
  const faturamento = Number(linha?.total ?? 0);
  const qtd = Number(linha?.qtd ?? 0);
  const sit = situacaoPlano(faturamento, plano, planos);
  const status = STATUS[dados?.assinatura_status ?? "sem_assinatura"];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Minha assinatura</h1>
        <Dica titulo="Como funcionam os planos">
          <ul>
            <li>O plano é escolhido pelo <b>faturamento do mês</b>: a soma de todas as vendas registradas (arremates e compras no catálogo), pagas ou não.</li>
            <li>O mês fecha no dia 1º. Se passar do limite, nada é bloqueado: você recebe um aviso para trocar de plano.</li>
            <li>O pagamento é mensal e automático pelo Mercado Pago (cartão de crédito). Para trocar de plano, é só assinar o novo: o antigo é cancelado sozinho quando o novo for confirmado.</li>
            <li>Use o e-mail da conta do Mercado Pago com que você vai pagar: o Mercado Pago confere esse e-mail no pagamento.</li>
          </ul>
        </Dica>
        {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{String(sp.erro)}</p>}
        {sp.retorno && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Recebemos o seu retorno do Mercado Pago. A confirmação pode levar alguns minutos para aparecer aqui.</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="cartao p-5">
          <p className="text-xs text-zinc-500">Plano atual</p>
          <p className="mt-1 text-xl font-semibold">{dados?.isenta ? "Isenta" : plano.nome}</p>
          {!dados?.isenta && <span className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs ${status.cor}`}>{status.texto}</span>}
        </div>
        <div className="cartao p-5">
          <p className="text-xs text-zinc-500">Faturamento em {mes.rotulo}</p>
          <p className="mt-1 text-xl font-semibold">{reais(faturamento)}</p>
          <p className="text-xs text-zinc-500">{qtd} venda(s)</p>
        </div>
        <div className="cartao p-5">
          <p className="text-xs text-zinc-500">Uso do limite</p>
          {sit.percentual === null || dados?.isenta ? (
            <p className="mt-1 text-xl font-semibold">Sem limite</p>
          ) : (
            <>
              <p className={`mt-1 text-xl font-semibold ${sit.nivel === "excedido" ? "text-red-600" : sit.nivel === "atencao" ? "text-amber-600" : ""}`}>
                {Math.round(sit.percentual)}%
              </p>
              <div className="mt-2 h-2 rounded-full bg-zinc-100">
                <div className={`h-2 rounded-full ${sit.nivel === "excedido" ? "bg-red-500" : sit.nivel === "atencao" ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, sit.percentual)}%` }} />
              </div>
              <p className="mt-1 text-xs text-zinc-500">de {reais(plano.limite_mensal)}</p>
            </>
          )}
        </div>
      </div>

      {!dados?.isenta && sit.nivel === "excedido" && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          Seu faturamento passou do limite do plano {plano.nome}. O plano indicado é o <b>{sit.planoIdeal.nome}</b>.
        </p>
      )}
      {dados?.plano_pendente_id && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Troca para o plano {planos.find((p) => p.id === dados.plano_pendente_id)?.nome} aguardando confirmação do pagamento.
        </p>
      )}

      {dados?.isenta ? (
        <p className="text-sm text-zinc-500">Esta loja é isenta de mensalidade.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {planos.map((p) => {
            const atual = p.id === plano.id && dados?.assinatura_status === "ativa";
            const indicado = p.id === sit.planoIdeal.id;
            return (
              <form key={p.id} action={assinarPlano} className={`cartao flex flex-col gap-3 p-5 ${indicado ? "border-emerald-500 ring-2 ring-emerald-100" : ""}`}>
                <input type="hidden" name="plano_id" value={p.id} />
                <div>
                  <p className="font-semibold">{p.nome}</p>
                  <p className="text-sm text-zinc-500">{p.limite_mensal === null ? "Faturamento sem limite" : `Até ${reais(p.limite_mensal)} por mês`}</p>
                </div>
                <p className="text-2xl font-semibold">{reais(p.preco)}<span className="text-sm font-normal text-zinc-500">/mês</span></p>
                {indicado && <p className="text-xs font-medium text-emerald-700">Indicado para o seu faturamento</p>}
                {atual ? (
                  <p className="mt-auto rounded-lg bg-emerald-50 py-2 text-center text-sm text-emerald-700">Seu plano</p>
                ) : podeConfigurar ? (
                  <>
                    <input className="campo mt-auto" name="email" type="email" required placeholder="e-mail do Mercado Pago" defaultValue={dados?.assinatura_email ?? user.email ?? ""} />
                    <button className="botao">Assinar</button>
                  </>
                ) : null}
              </form>
            );
          })}
        </div>
      )}
    </div>
  );
}
