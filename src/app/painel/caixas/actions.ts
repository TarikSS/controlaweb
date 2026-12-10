"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { inteiro, numeroBR } from "@/lib/formato";

export async function salvarCaixa(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const dados = {
    nome: String(formData.get("nome") ?? "").trim(),
    altura_cm: numeroBR(formData.get("altura_cm")) ?? 0,
    largura_cm: numeroBR(formData.get("largura_cm")) ?? 0,
    comprimento_cm: numeroBR(formData.get("comprimento_cm")) ?? 0,
    peso_g: inteiro(formData.get("peso_g")) ?? 0,
  };
  if (!dados.nome) return;
  if (id) await supabase.from("caixas").update(dados).eq("id", id);
  else await supabase.from("caixas").insert(dados);
  revalidatePath("/painel/caixas");
}

export async function excluirCaixa(formData: FormData) {
  const { supabase } = await requireAdmin();
  await supabase.from("caixas").delete().eq("id", String(formData.get("id")));
  revalidatePath("/painel/caixas");
}
