import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Garante que quem chamou é o lojista (admin). Use no início de toda página e ação do painel. */
export async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: perfil } = await supabase.from("perfis").select("papel").eq("user_id", user.id).single();
  if (perfil?.papel !== "admin") redirect("/login?erro=sem-permissao");

  return { supabase, user };
}
