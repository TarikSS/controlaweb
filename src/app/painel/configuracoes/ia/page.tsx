import { revalidatePath } from "next/cache";
import { requireLojista } from "@/lib/auth";

async function salvar(formData: FormData) {
  "use server";
  const { supabase, loja } = await requireLojista();
  const texto = String(formData.get("instrucoes") ?? "").trim();
  await supabase.from("configuracoes").upsert({ loja_id: loja.id, chave: "ia_instrucoes", valor: texto || null, atualizado_em: new Date().toISOString() });
  revalidatePath("/painel/configuracoes/ia");
}

const EXEMPLO = `- Comece com a marca e o modelo em maiúsculas.
- Use no máximo 3 linhas e 2 emojis.
- Informe o estado da embalagem (lacrada, card amassado etc.).
- Termine com "Boa sorte no leilão! 🍀"`;

export default async function ConfigIAPage() {
  const { supabase, loja } = await requireLojista();
  const { data } = await supabase.from("configuracoes").select("valor").eq("loja_id", loja.id).eq("chave", "ia_instrucoes").maybeSingle();
  const atual = typeof data?.valor === "string" ? data.valor : "";

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">IA nas descrições</h1>
        <p className="text-sm text-zinc-500">
          Como a IA deve escrever as descrições dos seus produtos. Escreva do seu jeito, como se explicasse a um funcionário.
          Em branco, ela usa um estilo direto, focado no que o colecionador quer saber.
        </p>
      </div>
      <form action={salvar} className="cartao space-y-3 p-5">
        <label className="rotulo" htmlFor="instrucoes">Instruções para a IA</label>
        <textarea id="instrucoes" name="instrucoes" className="campo min-h-48 font-mono" defaultValue={atual} placeholder={EXEMPLO} />
        <button className="botao">Salvar</button>
      </form>
    </div>
  );
}
