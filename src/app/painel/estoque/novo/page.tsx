import { requireAdmin } from "@/lib/auth";
import { ProdutoForm } from "../ProdutoForm";

export default async function NovoProdutoPage() {
  const { supabase } = await requireAdmin();
  const { data: categorias } = await supabase.from("categorias").select("id, nome").order("ordem").order("nome");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Novo produto</h1>
      <ProdutoForm categorias={categorias ?? []} />
    </div>
  );
}
