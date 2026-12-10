import { requireLojista } from "@/lib/auth";
import { ProdutoForm } from "../ProdutoForm";
import { Dica } from "@/components/Dica";

export default async function NovoProdutoPage() {
  const { supabase, loja } = await requireLojista();
  const { data: categorias } = await supabase.from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("nome");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Novo produto</h1>
      <Dica titulo="Dicas do cadastro">
        <ul>
          <li>A <b>descrição</b> vai como legenda da foto no WhatsApp. A primeira foto é a capa.</li>
          <li><b>Quantidade</b> é o total que você tem; o sistema desconta vendas e PDVs sozinho.</li>
          <li>Peso e medidas são opcionais: sem eles, vale o padrão da categoria no cálculo do frete.</li>
          <li>Desmarcar <b>Ativo</b> esconde o produto sem apagar o histórico de vendas.</li>
        </ul>
      </Dica>
      <ProdutoForm categorias={categorias ?? []} lojaId={loja.id} />
    </div>
  );
}
