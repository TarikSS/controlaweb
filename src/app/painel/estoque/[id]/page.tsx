import { notFound } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { ProdutoForm } from "../ProdutoForm";
import { Dica } from "@/components/Dica";

export default async function EditarProdutoPage({ params }: PageProps<"/painel/estoque/[id]">) {
  const { id } = await params;
  const { supabase, loja } = await requireLojista();
  const [{ data: produto }, { data: categorias }] = await Promise.all([
    supabase.from("produtos").select("*").eq("loja_id", loja.id).eq("id", id).single(),
    supabase.from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("nome"),
  ]);
  if (!produto) notFound();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">
        Editar produto <span className="text-base font-normal text-zinc-400">#{produto.codigo}</span>
      </h1>
      <Dica titulo="Dicas do cadastro">
        <ul>
          <li>A <b>descrição</b> vai como legenda da foto no WhatsApp. A primeira foto é a capa.</li>
          <li><b>Quantidade</b> é o total que você tem; o sistema desconta vendas e PDVs sozinho.</li>
          <li>Peso e medidas são opcionais: sem eles, vale o padrão da categoria no cálculo do frete.</li>
          <li>Desmarcar <b>Ativo</b> esconde o produto sem apagar o histórico de vendas.</li>
        </ul>
      </Dica>
      <ProdutoForm produto={produto} categorias={categorias ?? []} lojaId={loja.id} />
    </div>
  );
}
