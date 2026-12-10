import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { reais } from "@/lib/formato";

export default async function DashboardPage() {
  const { supabase, loja } = await requireLojista();
  const { data: produtos } = await supabase.from("produtos_saldo").select("quantidade, disponivel, valor_venda").eq("loja_id", loja.id).eq("ativo", true);

  const itens = produtos?.length ?? 0;
  const unidades = produtos?.reduce((s, p) => s + p.quantidade, 0) ?? 0;
  const valor = produtos?.reduce((s, p) => s + Number(p.valor_venda) * p.disponivel, 0) ?? 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <Cartao titulo="Produtos no estoque" valor={String(itens)} />
        <Cartao titulo="Unidades" valor={String(unidades)} />
        <Cartao titulo="Valor disponível" valor={reais(valor)} />
      </div>
      <p className="text-sm text-zinc-500">
        Vendas, PDVs e financeiro aparecem aqui nas próximas fases. Comece pelo{" "}
        <Link className="text-emerald-700 underline" href="/painel/estoque">estoque</Link>.
      </p>
    </div>
  );
}

function Cartao({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="cartao p-5">
      <p className="text-sm text-zinc-500">{titulo}</p>
      <p className="mt-2 text-2xl font-semibold">{valor}</p>
    </div>
  );
}
