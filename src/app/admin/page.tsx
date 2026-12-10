import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { sair } from "@/app/loja/actions";
import { abrirPainel, adicionarMembro, alternarIsencao, alternarLojaAtiva, definirPlano, removerMembro } from "./actions";
import { reais } from "@/lib/formato";
import { mesAtualBrasilia, situacaoPlano, type Plano } from "@/lib/regras/planos";
import { NovaLojaForm } from "./NovaLojaForm";
import { Dica } from "@/components/Dica";

type Membro = { user_id: string; papel: string };

export default async function AdminPage() {
  const { user } = await requireSuperadmin();
  const admin = createAdminClient();

  const mes = mesAtualBrasilia();
  const [{ data: lojas }, { data: membros }, { data: produtos }, { data: usuarios }, { data: planosRaw }, { data: fat }] = await Promise.all([
    admin.from("lojas").select("id, nome, slug, ativa, criado_em, plano_id, isenta, assinatura_status, plano_pendente_id").order("criado_em"),
    admin.from("loja_membros").select("loja_id, user_id, papel"),
    admin.from("produtos").select("loja_id").eq("ativo", true),
    admin.auth.admin.listUsers({ perPage: 1000 }),
    admin.from("planos").select("id, nome, limite_mensal, preco, ordem").order("ordem"),
    admin.rpc("faturamento_lojas", { p_inicio: mes.inicio, p_fim: mes.fim }),
  ]);
  const planos: Plano[] = (planosRaw ?? []).map((p) => ({ ...p, limite_mensal: p.limite_mensal === null ? null : Number(p.limite_mensal), preco: Number(p.preco) }));
  const fatDa = (id: string) => {
    const f = (fat ?? []).find((x: { loja_id: string }) => x.loja_id === id);
    return { total: Number(f?.total ?? 0), qtd: Number(f?.qtd ?? 0) };
  };
  const planoDa = (id: string) => planos.find((p) => p.id === id) ?? planos[0];
  const gmv = (lojas ?? []).reduce((s, l) => s + fatDa(l.id).total, 0);
  const mrr = (lojas ?? []).filter((l) => l.assinatura_status === "ativa" && !l.isenta).reduce((s, l) => s + planoDa(l.plano_id).preco, 0);
  const acima = (lojas ?? []).filter((l) => !l.isenta && situacaoPlano(fatDa(l.id).total, planoDa(l.plano_id), planos).nivel === "excedido").length;

  const emails = new Map((usuarios?.users ?? []).map((u) => [u.id, u.email ?? u.id]));
  const membrosDa = (id: string) => (membros ?? []).filter((m) => m.loja_id === id) as (Membro & { loja_id: string })[];
  const produtosDa = (id: string) => (produtos ?? []).filter((p) => p.loja_id === id).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            <span className="text-emerald-600">Controla</span>Web <span className="text-base font-normal text-zinc-400">· admin da plataforma</span>
          </h1>
          <p className="text-sm text-zinc-500">{user.email}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/painel" className="botao-sec">Meu painel de loja</Link>
          <form action={sair}><button className="botao-perigo">Sair</button></form>
        </div>
      </header>

      <Dica titulo="Como administrar a plataforma">
        <ul>
          <li><b>Nova loja</b>: informe o nome, o endereço (vai na URL do catálogo) e o e-mail do dono. Se o e-mail for novo, informe uma senha inicial e passe para ele.</li>
          <li>O dono entra em <code>/loja</code> e configura as integrações da própria loja.</li>
          <li><b>Acessos</b>: &quot;dono&quot; mexe em tudo, inclusive chaves de API; &quot;equipe&quot; opera estoque e vendas.</li>
          <li><b>Desativar</b> bloqueia o painel da loja sem apagar nada. <b>Abrir painel</b> deixa você operar a loja como suporte.</li>
          <li><b>Faturamento</b> = todas as vendas registradas no mês (pagas ou não). Acima de 80% do limite a loja fica amarela; acima de 100%, vermelha, com o plano indicado.</li>
          <li><b>Alterar plano</b> aqui é manual (cortesia, negociação) e não muda a cobrança no Mercado Pago. O normal é a loja trocar em &quot;Minha assinatura&quot;. <b>Isenta</b> não paga.</li>
        </ul>
      </Dica>
      <div className="grid gap-4 sm:grid-cols-4">
        <Resumo titulo={`Vendas das lojas em ${mes.rotulo}`} valor={reais(gmv)} />
        <Resumo titulo="Receita mensal (assinaturas ativas)" valor={reais(mrr)} />
        <Resumo titulo="Lojas ativas" valor={`${lojas?.filter((l) => l.ativa).length ?? 0} de ${lojas?.length ?? 0}`} />
        <Resumo titulo="Lojas acima do plano" valor={String(acima)} alerta={acima > 0} />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Lojas</h2>
        {lojas?.map((loja) => (
          <div key={loja.id} className="cartao space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">
                  {loja.nome}{" "}
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${loja.ativa ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
                    {loja.ativa ? "ativa" : "desativada"}
                  </span>
                </p>
                <p className="text-xs text-zinc-500">/{loja.slug} · {produtosDa(loja.id)} produtos ativos · desde {new Date(loja.criado_em).toLocaleDateString("pt-BR")}</p>
              </div>
              <div className="text-right">
                <p className="text-lg font-semibold">{reais(fatDa(loja.id).total)}</p>
                <p className="text-xs text-zinc-500">{fatDa(loja.id).qtd} venda(s) em {mes.rotulo}</p>
              </div>
              <div className="flex gap-2">
                <form action={abrirPainel}>
                  <input type="hidden" name="loja_id" value={loja.id} />
                  <button className="botao">Abrir painel</button>
                </form>
                <form action={alternarLojaAtiva}>
                  <input type="hidden" name="loja_id" value={loja.id} />
                  <input type="hidden" name="ativa" value={String(loja.ativa)} />
                  <button className={loja.ativa ? "botao-perigo" : "botao-sec"}>{loja.ativa ? "Desativar" : "Reativar"}</button>
                </form>
              </div>
            </div>

            <PlanoDaLoja loja={loja} plano={planoDa(loja.plano_id)} planos={planos} faturamento={fatDa(loja.id).total} />

            <div className="rounded-lg bg-zinc-50 p-3">
              <p className="mb-2 text-xs font-medium uppercase text-zinc-500">Acessos</p>
              <ul className="space-y-1 text-sm">
                {membrosDa(loja.id).map((m) => (
                  <li key={m.user_id} className="flex items-center justify-between">
                    <span>{emails.get(m.user_id)} <span className="text-xs text-zinc-400">({m.papel})</span></span>
                    <form action={removerMembro}>
                      <input type="hidden" name="loja_id" value={loja.id} />
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <button className="text-xs text-red-600 hover:underline">remover</button>
                    </form>
                  </li>
                ))}
              </ul>
              <form action={adicionarMembro} className="mt-3 flex flex-wrap gap-2">
                <input type="hidden" name="loja_id" value={loja.id} />
                <input className="campo w-56" name="email" type="email" placeholder="e-mail" required />
                <input className="campo w-44" name="senha" placeholder="senha (se for novo)" />
                <select className="campo w-28" name="papel" defaultValue="equipe">
                  <option value="equipe">equipe</option>
                  <option value="dono">dono</option>
                </select>
                <button className="botao-sec">Adicionar acesso</button>
              </form>
            </div>
          </div>
        ))}
      </section>

      <NovaLojaForm />
    </div>
  );
}

function Resumo({ titulo, valor, alerta }: { titulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="cartao p-4">
      <p className="text-xs text-zinc-500">{titulo}</p>
      <p className={`mt-1 text-xl font-semibold ${alerta ? "text-red-600" : ""}`}>{valor}</p>
    </div>
  );
}

const STATUS: Record<string, string> = {
  sem_assinatura: "sem assinatura", pendente: "aguardando pagamento", ativa: "assinatura ativa", pausada: "pausada", cancelada: "cancelada",
};

function PlanoDaLoja({ loja, plano, planos, faturamento }: {
  loja: { id: string; isenta: boolean; assinatura_status: string; plano_pendente_id: string | null };
  plano: Plano; planos: Plano[]; faturamento: number;
}) {
  const sit = situacaoPlano(faturamento, plano, planos);
  const cor = loja.isenta ? "text-zinc-500" : sit.nivel === "excedido" ? "text-red-600" : sit.nivel === "atencao" ? "text-amber-600" : "text-emerald-700";
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-200 p-3 text-sm">
      <span className="font-medium">Plano:</span>
      <form action={definirPlano} className="flex gap-1">
        <input type="hidden" name="loja_id" value={loja.id} />
        <select name="plano_id" defaultValue={plano.id} className="campo w-auto py-1 text-sm">
          {planos.map((p) => <option key={p.id} value={p.id}>{p.nome} ({reais(p.preco)})</option>)}
        </select>
        <button className="botao-sec px-2 py-1 text-xs">Alterar</button>
      </form>
      <span className={cor}>
        {loja.isenta ? "isenta" : sit.percentual === null ? "sem limite" : `${Math.round(sit.percentual)}% do limite`}
        {!loja.isenta && sit.nivel === "excedido" && ` · indicado: ${sit.planoIdeal.nome}`}
      </span>
      {!loja.isenta && <span className="text-zinc-500">· {STATUS[loja.assinatura_status]}{loja.plano_pendente_id && " (troca pendente)"}</span>}
      <form action={alternarIsencao} className="ml-auto">
        <input type="hidden" name="loja_id" value={loja.id} />
        <input type="hidden" name="isenta" value={String(loja.isenta)} />
        <button className="text-xs text-zinc-500 hover:underline">{loja.isenta ? "remover isenção" : "tornar isenta"}</button>
      </form>
    </div>
  );
}
