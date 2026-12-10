"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { inteiro } from "@/lib/formato";

export async function salvarCategoria(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const dados = {
    nome: String(formData.get("nome") ?? "").trim(),
    ordem: inteiro(formData.get("ordem")) ?? 0,
    peso_padrao_g: inteiro(formData.get("peso_padrao_g")),
    caixa_padrao_id: String(formData.get("caixa_padrao_id") ?? "") || null,
  };
  if (!dados.nome) return;
  if (id) await supabase.from("categorias").update(dados).eq("id", id);
  else await supabase.from("categorias").insert(dados);
  revalidatePath("/painel/categorias");
}

export async function excluirCategoria(formData: FormData) {
  const { supabase } = await requireAdmin();
  await supabase.from("categorias").delete().eq("id", String(formData.get("id")));
  revalidatePath("/painel/categorias");
}
