"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { COOKIE_LOJA, requireSuperadmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

export type EstadoAdmin = { erro?: string; ok?: string };

/** Acha o usuário pelo e-mail ou cria um novo (já confirmado) com a senha informada. */
async function obterOuCriarUsuario(email: string, senha: string) {
  const admin = createAdminClient();
  const { data: existente } = await admin.rpc("id_usuario_por_email", { p_email: email });
  if (existente) return { id: existente as string, criado: false };

  if (senha.length < 8) throw new Error("Usuário novo: informe uma senha inicial com pelo menos 8 caracteres.");
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error || !data.user) throw new Error(`Não consegui criar o usuário: ${error?.message}`);
  return { id: data.user.id, criado: true };
}

export async function criarLoja(_: EstadoAdmin, formData: FormData): Promise<EstadoAdmin> {
  await requireSuperadmin();
  const admin = createAdminClient();

  const nome = String(formData.get("nome") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const senha = String(formData.get("senha") ?? "");
  if (!nome || !slug || !email) return { erro: "Preencha nome, endereço e e-mail do dono." };
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return { erro: "Endereço: de 3 a 40 letras minúsculas, números ou hífen (ex.: loja-do-joao)." };

  try {
    const { data: loja, error } = await admin.from("lojas").insert({ nome, slug }).select("id").single();
    if (error) return { erro: error.code === "23505" ? "Já existe uma loja com esse endereço." : error.message };

    const usuario = await obterOuCriarUsuario(email, senha);
    const { error: e2 } = await admin.from("loja_membros").insert({ loja_id: loja.id, user_id: usuario.id, papel: "dono" });
    if (e2) return { erro: `Loja criada, mas falhou ao vincular o dono: ${e2.message}` };

    revalidatePath("/admin");
    return { ok: `Loja "${nome}" criada. ${usuario.criado ? `Usuário ${email} criado com a senha informada.` : `${email} já existia e virou dono da loja.`}` };
  } catch (e) {
    return { erro: (e as Error).message };
  }
}

export async function adicionarMembro(formData: FormData) {
  await requireSuperadmin();
  const admin = createAdminClient();
  const lojaId = String(formData.get("loja_id"));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const senha = String(formData.get("senha") ?? "");
  const papel = formData.get("papel") === "equipe" ? "equipe" : "dono";
  if (!email) return;
  const usuario = await obterOuCriarUsuario(email, senha);
  await admin.from("loja_membros").upsert({ loja_id: lojaId, user_id: usuario.id, papel });
  revalidatePath("/admin");
}

export async function removerMembro(formData: FormData) {
  await requireSuperadmin();
  const admin = createAdminClient();
  await admin.from("loja_membros").delete().eq("loja_id", String(formData.get("loja_id"))).eq("user_id", String(formData.get("user_id")));
  revalidatePath("/admin");
}

export async function alternarLojaAtiva(formData: FormData) {
  await requireSuperadmin();
  const admin = createAdminClient();
  await admin.from("lojas").update({ ativa: formData.get("ativa") !== "true" }).eq("id", String(formData.get("loja_id")));
  revalidatePath("/admin");
}

/** Abre o painel de uma loja (o superadmin pode operar qualquer loja). */
export async function abrirPainel(formData: FormData) {
  await requireSuperadmin();
  (await cookies()).set(COOKIE_LOJA, String(formData.get("loja_id")), { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/painel");
}

/** Troca manual do plano (ex.: cortesia, negociação). A cobrança no Mercado Pago não muda sozinha. */
export async function definirPlano(formData: FormData) {
  await requireSuperadmin();
  await createAdminClient().from("lojas").update({ plano_id: String(formData.get("plano_id")) }).eq("id", String(formData.get("loja_id")));
  revalidatePath("/admin");
}

export async function alternarIsencao(formData: FormData) {
  await requireSuperadmin();
  await createAdminClient().from("lojas").update({ isenta: formData.get("isenta") !== "true" }).eq("id", String(formData.get("loja_id")));
  revalidatePath("/admin");
}
