import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { Navegacao, type GrupoMenu } from "./Navegacao";
import { mesAtualBrasilia, situacaoPlano, type Plano } from "@/lib/regras/planos";

// Menu do painel (a barra de baixo do celular fica em Navegacao.tsx)
const menu: GrupoMenu[] = [
  { titulo: "Dia a dia", itens: [
    { href: "/painel", nome: "Hoje" },
    { href: "/painel/pdvs", nome: "PDVs (leilões e vendas)" },
    { href: "/painel/financeiro", nome: "Cobrança e financeiro" },
    { href: "/painel/envios", nome: "Cofre e envios" },
    { href: "/painel/compradores", nome: "Compradores e Ban List" },
  ] },
  { titulo: "Produtos", itens: [
    { href: "/painel/estoque", nome: "Estoque" },
    { href: "/painel/estoque/ia", nome: "Cadastro por foto" },
    { href: "/painel/categorias", nome: "Categorias" },
    { href: "/painel/caixas", nome: "Caixas de envio" },
  ] },
  { titulo: "Configurações", itens: [
    { href: "/painel/whatsapp", nome: "WhatsApp e grupos" },
    { href: "/painel/configuracoes/integracoes", nome: "Integrações (APIs)" },
    { href: "/painel/configuracoes/enquetes", nome: "Enquetes e leilão" },
    { href: "/painel/configuracoes/catalogo", nome: "Catálogo online" },
    { href: "/painel/assinatura", nome: "Minha assinatura" },
  ] },
];

export default async function PainelLayout({ children }: LayoutProps<"/painel">) {
  const { supabase, user, loja, superadmin, outrasLojas } = await requireLojista();
  const aviso = await avisoDaAssinatura(supabase, loja.id);

  return (
    <div className="min-h-screen lg:flex">
      <Navegacao
        menu={menu}
        loja={{ nome: loja.nome, ativa: loja.ativa }}
        email={user.email ?? ""}
        superadmin={superadmin}
        outrasLojas={outrasLojas.map((l) => ({ id: l.id, nome: l.nome }))}
      />
      <main className="min-w-0 flex-1 px-4 pt-5 pb-28 sm:px-6 lg:px-10 lg:pt-8 lg:pb-12">
        {aviso && (
          <Link href="/painel/assinatura" className="mb-5 block rounded-lg border border-lance bg-lance-clara p-3 text-sm text-tinta hover:bg-lance/30">
            {aviso} <span className="font-semibold underline">Ver assinatura</span>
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
