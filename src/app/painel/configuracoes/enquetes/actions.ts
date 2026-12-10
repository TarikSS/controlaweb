"use server";

import { revalidatePath } from "next/cache";
import { requireLojista } from "@/lib/auth";
import { numeroBR } from "@/lib/formato";

function lerPercentuais(texto: FormDataEntryValue | null): number[] {
  return String(texto ?? "")
    .split(/[;,\s]+/)
    .map((p) => numeroBR(p))
    .filter((n): n is number => n !== null && n > 0);
}

export async function salvarFaixa(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  const id = String(formData.get("id") ?? "");
  const percentuais = lerPercentuais(formData.get("percentuais"));
  if (percentuais.length < 2 || percentuais.length > 12) throw new Error("Informe de 2 a 12 percentuais");
  const dados = { ate_valor: numeroBR(formData.get("ate_valor")), percentuais };
  if (id) await supabase.from("faixas_enquete").update(dados).eq("loja_id", loja.id).eq("id", id);
  else await supabase.from("faixas_enquete").insert({ ...dados, loja_id: loja.id });
  revalidatePath("/painel/configuracoes/enquetes");
}

export async function excluirFaixa(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  await supabase.from("faixas_enquete").delete().eq("loja_id", loja.id).eq("id", String(formData.get("id")));
  revalidatePath("/painel/configuracoes/enquetes");
}
