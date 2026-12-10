"use client";

import { createBrowserClient } from "@supabase/ssr";

/** Cliente do Supabase no navegador (usa a sessão do usuário logado; respeita as regras de segurança). */
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
