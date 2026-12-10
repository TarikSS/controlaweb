import { requireLojista } from "@/lib/auth";
import { ProdutoForm } from "../ProdutoForm";

export default async function NovoProdutoPage() {
  const { supabase, loja } = await requireLojista();
  const { data: categorias } = await supabase.from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem").order("nome");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Novo produto</h1>
      <ProdutoForm categorias={categorias ?? []} lojaId={loja.id} />
    </div>
  );
}
