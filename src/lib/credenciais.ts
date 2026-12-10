import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

export type Remetente = {
  nome?: string;
  documento?: string;
  telefone?: string;
  email?: string;
  cep?: string;
  endereco?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
};

export type Credenciais = {
  claude_api_key: string | null;
  claude_modelo: string | null;
  mp_access_token: string | null;
  mp_public_key: string | null;
  mp_webhook_secret: string | null;
  superfrete_token: string | null;
  remetente: Remetente;
};

const VAZIO: Credenciais = {
  claude_api_key: null,
  claude_modelo: null,
  mp_access_token: null,
  mp_public_key: null,
  mp_webhook_secret: null,
  superfrete_token: null,
  remetente: {},
};

/** Lê as chaves da loja. SÓ no servidor: a tabela não é acessível pelo navegador. */
export async function obterCredenciais(lojaId: string): Promise<Credenciais> {
  const { data } = await createAdminClient().from("loja_credenciais").select("*").eq("loja_id", lojaId).maybeSingle();
  return data ? { ...VAZIO, ...data, remetente: data.remetente ?? {} } : VAZIO;
}

/** Grava só os campos informados (campo vazio no formulário = manter o valor atual). */
export async function salvarCredenciais(lojaId: string, campos: Partial<Credenciais>) {
  const limpos = Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined));
  const { error } = await createAdminClient()
    .from("loja_credenciais")
    .upsert({ loja_id: lojaId, ...limpos, atualizado_em: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** "sk-ant-api03-abc...xyz9" -> "••••xyz9" */
export function mascarar(valor: string | null | undefined): string | null {
  if (!valor) return null;
  return `••••${valor.slice(-4)}`;
}
