"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { inteiro, numeroBR } from "@/lib/formato";

export async function salvarProduto(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  const id = String(formData.get("id") ?? "");

  const dados = {
    nome: String(formData.get("nome") ?? "").trim(),
    categoria_id: String(formData.get("categoria_id") ?? "") || null,
    descricao: String(formData.get("descricao") ?? "").trim() || null,
    observacao: String(formData.get("observacao") ?? "").trim() || null,
    valor: numeroBR(formData.get("valor")) ?? 0,
    valor_venda: numeroBR(formData.get("valor_venda")) ?? numeroBR(formData.get("valor")) ?? 0,
    quantidade: inteiro(formData.get("quantidade")) ?? 0,
    peso_g: inteiro(formData.get("peso_g")),
    altura_cm: numeroBR(formData.get("altura_cm")),
    largura_cm: numeroBR(formData.get("largura_cm")),
    comprimento_cm: numeroBR(formData.get("comprimento_cm")),
    posicao: inteiro(formData.get("posicao")) ?? 0,
    ativo: formData.get("ativo") === "on",
    atualizado_em: new Date().toISOString(),
  };
  if (!dados.nome) throw new Error("Informe o nome do produto");
  if (dados.categoria_id) {
    const { data: cat } = await supabase.from("categorias").select("id").eq("loja_id", loja.id).eq("id", dados.categoria_id).maybeSingle();
    if (!cat) throw new Error("Categoria inválida para esta loja");
  }

  // URLs das fotos, já enviadas pelo navegador direto ao Storage. Só aceita fotos da pasta desta loja.
  const prefixo = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/produtos/${loja.id}/`;
  const fotos = formData.getAll("fotos").map(String).filter((u) => u.startsWith(prefixo));

  if (id) {
    const { error } = await supabase.from("produtos").update({ ...dados, fotos }).eq("loja_id", loja.id).eq("id", id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("produtos").insert({ ...dados, fotos, loja_id: loja.id });
    if (error) throw new Error(error.message);
  }

  revalidatePath("/painel/estoque");
  redirect("/painel/estoque");
}

export async function excluirProduto(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  const id = String(formData.get("id"));
  const { error } = await supabase.from("produtos").delete().eq("loja_id", loja.id).eq("id", id);
  // Produto que já teve venda ou PDV não pode ser apagado: desativa em vez disso
  if (error) await supabase.from("produtos").update({ ativo: false }).eq("loja_id", loja.id).eq("id", id);
  revalidatePath("/painel/estoque");
  redirect("/painel/estoque");
}
