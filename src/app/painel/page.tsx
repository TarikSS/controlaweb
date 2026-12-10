import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { reais } from "@/lib/formato";
import { Dica } from "@/components/Dica";

export default async function DashboardPage() {
  const { supabase, loja } = await requireLojista();
  const { data: produtos } = await supabase.from("produtos_saldo").select("quantidade, disponivel, valor_venda").eq("loja_id", loja.id).eq("ativo", true);

  const itens = produtos?.length ?? 0;
  const unidades = produtos?.reduce((s, p) => s + p.quantidade, 0) ?? 0;
  const valor = produtos?.reduce((s, p) => s + Number(p.valor_venda) * p.disponivel, 0) ?? 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Dica titulo="Por onde começar">
        <ol>
          <li>Em <b>Configurações → Integrações</b>, conecte o Claude (fotos), o Mercado Pago e o SuperFrete.</li>
          <li>Crie suas <b>Categorias</b> e as <b>Caixas de envio</b> que você usa.</li>
          <li>Cadastre o estoque pelo <b>Cadastro por foto (IA)</b>: tire as fotos e a IA preenche o resto.</li>
          <li>Confira as faixas em <b>Enquetes e leilão</b>. Com o WhatsApp conectado (Fase 3), você cria os PDVs.</li>
        </ol>
        <p>Com o tempo, esta tela vai mostrar o que precisa da sua atenção hoje: pagamentos, envios e atrasados.</p>
      </Dica>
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
