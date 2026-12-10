import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Garante que quem chamou é o lojista (admin). Use no início de toda página e ação do painel. */
export async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: perfil, error } = await supabase.from("perfis").select("papel").eq("user_id", user.id).maybeSingle();

  if (error) {
    console.error("requireAdmin: erro ao ler perfil", error);
    redirect(`/login?erro=perfil&detalhe=${encodeURIComponent(error.message)}`);
  }
  if (!perfil) redirect(`/login?erro=sem-perfil&detalhe=${encodeURIComponent(user.email ?? user.id)}`);
  if (perfil.papel !== "admin") redirect(`/login?erro=sem-permissao&detalhe=${encodeURIComponent(`${user.email}: papel=${perfil.papel}`)}`);

  return { supabase, user };
}
