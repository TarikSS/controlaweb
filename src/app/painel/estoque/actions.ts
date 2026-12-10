"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { inteiro, numeroBR } from "@/lib/formato";

export async function salvarProduto(formData: FormData) {
  const { supabase } = await requireAdmin();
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

  // Fotos atuais que continuam (as desmarcadas são removidas)
  const fotosMantidas = formData.getAll("fotos_mantidas").map(String);

  let produtoId = id;
  if (id) {
    const { error } = await supabase.from("produtos").update(dados).eq("id", id);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await supabase.from("produtos").insert(dados).select("id").single();
    if (error) throw new Error(error.message);
    produtoId = data.id;
  }

  // Upload das fotos novas
  const novas: string[] = [];
  for (const arquivo of formData.getAll("fotos_novas")) {
    if (!(arquivo instanceof File) || arquivo.size === 0) continue;
    const ext = (arquivo.name.split(".").pop() || "jpg").toLowerCase();
    const caminho = `${produtoId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("produtos").upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) throw new Error(`Falha ao enviar foto: ${error.message}`);
    novas.push(supabase.storage.from("produtos").getPublicUrl(caminho).data.publicUrl);
  }

  await supabase.from("produtos").update({ fotos: [...fotosMantidas, ...novas] }).eq("id", produtoId);

  revalidatePath("/painel/estoque");
  redirect("/painel/estoque");
}

export async function excluirProduto(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const { error } = await supabase.from("produtos").delete().eq("id", id);
  // Produto que já teve venda ou PDV não pode ser apagado: desativa em vez disso
  if (error) await supabase.from("produtos").update({ ativo: false }).eq("id", id);
  revalidatePath("/painel/estoque");
  redirect("/painel/estoque");
}
