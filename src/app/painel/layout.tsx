import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { sair } from "@/app/loja/actions";
import { trocarLoja } from "./actions";
import { mesAtualBrasilia, situacaoPlano, type Plano } from "@/lib/regras/planos";

// O menu cresce a cada fase (ver CLAUDE.md). Itens "em breve" mostram o que vem a seguir.
const menu: { titulo: string; itens: { href: string; nome: string; embreve?: string }[] }[] = [
  { titulo: "Visão geral", itens: [{ href: "/painel", nome: "Dashboard" }] },
  {
    titulo: "WhatsApp",
    itens: [
      { href: "/painel/whatsapp", nome: "Conexão, grupos e teste" },
    ],
  },
  {
    titulo: "Vendas",
    itens: [
      { href: "/painel/pdvs", nome: "PDVs (leilões e vendas)" },
      { href: "/painel/financeiro", nome: "Financeiro e cobrança" },
      { href: "/painel/envios", nome: "Cofre e envios" },
      { href: "#", nome: "Compradores e Ban List", embreve: "Fase 8" },
    ],
  },
  {
    titulo: "Produtos",
    itens: [
      { href: "/painel/estoque", nome: "Estoque" },
      { href: "/painel/estoque/ia", nome: "Cadastro por foto (IA)" },
      { href: "/painel/categorias", nome: "Categorias" },
      { href: "/painel/caixas", nome: "Caixas de envio" },
    ],
  },
  {
    titulo: "Configurações",
    itens: [
      { href: "/painel/configuracoes/integracoes", nome: "Integrações (APIs)" },
      { href: "/painel/configuracoes/enquetes", nome: "Enquetes e leilão" },
      { href: "/painel/configuracoes/catalogo", nome: "Catálogo online" },
      { href: "/painel/assinatura", nome: "Minha assinatura" },
    ],
  },
];

export default async function PainelLayout({ children }: LayoutProps<"/painel">) {
  const { supabase, user, loja, superadmin, outrasLojas } = await requireLojista();
  const aviso = await avisoDaAssinatura(supabase, loja.id);

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-64 shrink-0 flex-col border-r border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-6 py-5">
          <p className="text-xl font-semibold">
            <span className="text-emerald-600">Controla</span>Web
          </p>
          <p className="mt-1 text-sm font-medium">{loja.nome}{!loja.ativa && <span className="ml-1 text-xs text-red-600">(desativada)</span>}</p>
          <p className="truncate text-xs text-zinc-500">{user.email}</p>
          {outrasLojas.length > 0 && (
            <form action={trocarLoja} className="mt-2 flex gap-1">
              <select name="loja_id" className="campo py-1 text-xs" defaultValue="">
                <option value="" disabled>Trocar de loja...</option>
                {outrasLojas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
              </select>
              <button className="botao-sec px-2 py-1 text-xs">Ir</button>
            </form>
          )}
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {menu.map((grupo) => (
            <div key={grupo.titulo}>
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{grupo.titulo}</p>
              {grupo.itens.map((item) =>
                item.embreve ? (
                  <span key={item.nome} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-zinc-400" title={`Chega na ${item.embreve}`}>
                    {item.nome}
                    <span className="rounded bg-zinc-100 px-1.5 text-[10px]">{item.embreve}</span>
                  </span>
                ) : (
                  <Link key={item.href} href={item.href} className="block rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-emerald-50 hover:text-emerald-700">
                    {item.nome}
                  </Link>
                ),
              )}
            </div>
          ))}
        </nav>
        <div className="space-y-1 border-t border-zinc-200 p-3">
          {superadmin && (
            <Link href="/admin" className="block rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100">Admin da plataforma</Link>
          )}
          <form action={sair}>
            <button className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">Sair</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-8">
        {aviso && (
          <Link href="/painel/assinatura" className="mb-6 block rounded-lg bg-amber-50 p-3 text-sm text-amber-900 hover:bg-amber-100">
            {aviso} <span className="underline">Ver assinatura</span>
          </Link>
        )}
        {children}
      </main>
    </div>
  );
}

async function avisoDaAssinatura(supabase: Awaited<ReturnType<typeof requireLojista>>["supabase"], lojaId: string): Promise<string | null> {
  const { data: l } = await supabase.from("lojas").select("plano_id, isenta, assinatura_status").eq("id", lojaId).single();
  if (!l || l.isenta) return null;
  if (l.assinatura_status === "pausada" || l.assinatura_status === "cancelada") return "Sua assinatura está com problema no pagamento.";
  if (l.assinatura_status === "sem_assinatura") return "Sua loja ainda não tem um plano assinado.";
  const mes = mesAtualBrasilia();
  const [{ data: planosRaw }, { data: fat }] = await Promise.all([
    supabase.from("planos").select("id, nome, limite_mensal, preco, ordem").order("ordem"),
    supabase.rpc("faturamento_lojas", { p_inicio: mes.inicio, p_fim: mes.fim }),
  ]);
  const planos: Plano[] = (planosRaw ?? []).map((p) => ({ ...p, limite_mensal: p.limite_mensal === null ? null : Number(p.limite_mensal), preco: Number(p.preco) }));
  const plano = planos.find((p) => p.id === l.plano_id);
  if (!plano) return null;
  const total = Number((fat ?? []).find((f: { loja_id: string }) => f.loja_id === lojaId)?.total ?? 0);
  const sit = situacaoPlano(total, plano, planos);
  if (sit.nivel === "excedido") return `Seu faturamento do mês passou do limite do plano ${plano.nome}. Plano indicado: ${sit.planoIdeal.nome}.`;
  if (sit.nivel === "atencao") return `Você já usou ${Math.round(sit.percentual!)}% do limite do plano ${plano.nome} neste mês.`;
  return null;
}
