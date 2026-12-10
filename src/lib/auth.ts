import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const COOKIE_LOJA = "loja_atual";

export type Loja = { id: string; nome: string; slug: string; ativa: boolean };

async function usuarioLogado(destinoSemLogin: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(destinoSemLogin);

  const { data: perfil, error } = await supabase.from("perfis").select("papel").eq("user_id", user.id).maybeSingle();
  if (error) redirect(`${destinoSemLogin}?erro=perfil&detalhe=${encodeURIComponent(error.message)}`);

  return { supabase, user, superadmin: perfil?.papel === "superadmin" };
}

/**
 * Garante que quem chamou é lojista (dono ou equipe) da loja atual — ou superadmin.
 * Use no início de TODA página e Server Action do painel. Toda consulta deve filtrar por `loja.id`.
 */
export async function requireLojista() {
  const { supabase, user, superadmin } = await usuarioLogado("/loja");

  const { data: membros } = await supabase
    .from("loja_membros")
    .select("papel, lojas(id, nome, slug, ativa)")
    .eq("user_id", user.id);
  const minhas = (membros ?? [])
    .map((m) => ({ ...(m.lojas as unknown as Loja), papel: m.papel as "dono" | "equipe" }))
    .filter((l) => l.id);

  const escolhida = (await cookies()).get(COOKIE_LOJA)?.value;
  let loja: (Loja & { papel?: "dono" | "equipe" }) | null = minhas.find((l) => l.id === escolhida) ?? null;

  // Superadmin pode abrir o painel de qualquer loja
  if (!loja && superadmin && escolhida) {
    const { data } = await supabase.from("lojas").select("id, nome, slug, ativa").eq("id", escolhida).maybeSingle();
    loja = data;
  }
  loja ??= minhas[0] ?? null;

  if (!loja) redirect(superadmin ? "/admin" : `/loja?erro=sem-loja&detalhe=${encodeURIComponent(user.email ?? "")}`);
  if (!loja.ativa && !superadmin) redirect("/loja?erro=loja-inativa");

  // Dono e superadmin mexem em integrações e configurações sensíveis; equipe só opera
  const podeConfigurar = superadmin || loja.papel === "dono";
  return { supabase, user, loja, superadmin, podeConfigurar, outrasLojas: minhas.filter((l) => l.id !== loja.id) };
}

/** Garante que quem chamou é o dono da plataforma. */
export async function requireSuperadmin() {
  const ctx = await usuarioLogado("/loja");
  if (!ctx.superadmin) redirect("/painel");
  return ctx;
}
