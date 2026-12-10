"use server";

import { revalidatePath } from "next/cache";
import { requireLojista } from "@/lib/auth";
import { inteiro, numeroBR } from "@/lib/formato";

export async function salvarCaixa(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  const id = String(formData.get("id") ?? "");
  const dados = {
    nome: String(formData.get("nome") ?? "").trim(),
    altura_cm: numeroBR(formData.get("altura_cm")) ?? 0,
    largura_cm: numeroBR(formData.get("largura_cm")) ?? 0,
    comprimento_cm: numeroBR(formData.get("comprimento_cm")) ?? 0,
    peso_g: inteiro(formData.get("peso_g")) ?? 0,
  };
  if (!dados.nome) return;
  if (id) await supabase.from("caixas").update(dados).eq("loja_id", loja.id).eq("id", id);
  else await supabase.from("caixas").insert({ ...dados, loja_id: loja.id });
  revalidatePath("/painel/caixas");
}

export async function excluirCaixa(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  await supabase.from("caixas").delete().eq("loja_id", loja.id).eq("id", String(formData.get("id")));
  revalidatePath("/painel/caixas");
}
