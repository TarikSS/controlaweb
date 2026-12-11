import "server-only";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/** E-mail interno (não recebe mensagens) usado só para a conta de login do cliente no Supabase. */
export const emailDoCliente = (telefone: string) => `${telefone}@clientes.controlaweb.app`;

/**
 * Garante que quem chamou é um cliente logado. Devolve o comprador e um cliente admin.
 * Na área do cliente, TODA consulta deve filtrar por comprador.id (o servidor usa a chave admin).
 */
export async function requireCliente() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");
  const admin = createAdminClient();
  const { data: comprador } = await admin.from("compradores").select("id, nome, telefone, email, cpf, enderecos").eq("user_id", user.id).maybeSingle();
  if (!comprador) redirect("/entrar?erro=sem-cadastro");
  return { admin, user, comprador };
}
