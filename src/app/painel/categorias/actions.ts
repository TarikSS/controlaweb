"use server";

import { revalidatePath } from "next/cache";
import { requireLojista } from "@/lib/auth";
import { inteiro } from "@/lib/formato";

export async function salvarCategoria(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  const id = String(formData.get("id") ?? "");
  const dados = {
    nome: String(formData.get("nome") ?? "").trim(),
    ordem: inteiro(formData.get("ordem")) ?? 0,
    peso_padrao_g: inteiro(formData.get("peso_padrao_g")),
    caixa_padrao_id: String(formData.get("caixa_padrao_id") ?? "") || null,
  };
  if (!dados.nome) return;
  if (id) await supabase.from("categorias").update(dados).eq("loja_id", loja.id).eq("id", id);
  else await supabase.from("categorias").insert({ ...dados, loja_id: loja.id });
  revalidatePath("/painel/categorias");
}

export async function excluirCategoria(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  await supabase.from("categorias").delete().eq("loja_id", loja.id).eq("id", String(formData.get("id")));
  revalidatePath("/painel/categorias");
}
