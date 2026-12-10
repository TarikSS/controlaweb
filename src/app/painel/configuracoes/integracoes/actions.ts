"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { salvarCredenciais } from "@/lib/credenciais";
import { numeroBR } from "@/lib/formato";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** Campo secreto: vazio = manter o atual; marcado "remover" = apagar. */
const secreto = (f: FormData, k: string) => (f.get(`${k}__remover`) === "on" ? null : texto(f, k) || undefined);

async function exigirDono() {
  const ctx = await requireLojista();
  if (!ctx.podeConfigurar) redirect("/painel/configuracoes/integracoes?erro=Apenas o dono da loja altera integrações.");
  return ctx;
}

function voltar(secao: string, erro?: string) {
  revalidatePath("/painel/configuracoes/integracoes");
  const q = erro ? `erro=${encodeURIComponent(erro)}` : `salvo=${secao}`;
  redirect(`/painel/configuracoes/integracoes?${q}#${secao}`);
}

export async function salvarClaude(f: FormData) {
  const { supabase, loja } = await exigirDono();
  const chave = secreto(f, "claude_api_key");
  if (chave && !chave.startsWith("sk-ant-")) voltar("claude", "A chave do Claude começa com sk-ant-. Confira se copiou a chave inteira.");
  await salvarCredenciais(loja.id, { claude_api_key: chave, claude_modelo: texto(f, "claude_modelo") || null });
  await supabase.from("configuracoes").upsert({ loja_id: loja.id, chave: "ia_instrucoes", valor: texto(f, "ia_instrucoes"), atualizado_em: new Date().toISOString() });
  voltar("claude");
}

export async function salvarMercadoPago(f: FormData) {
  const { supabase, loja } = await exigirDono();
  const token = secreto(f, "mp_access_token");
  if (token && !/^(APP_USR|TEST)-/.test(token)) voltar("mercadopago", "O Access Token começa com APP_USR- (produção) ou TEST- (teste).");
  await salvarCredenciais(loja.id, {
    mp_access_token: token,
    mp_public_key: secreto(f, "mp_public_key"),
    mp_webhook_secret: secreto(f, "mp_webhook_secret"),
  });
  const taxa = numeroBR(f.get("taxa_cartao"));
  if (taxa !== null) await supabase.from("configuracoes").upsert({ loja_id: loja.id, chave: "taxa_cartao_percentual", valor: taxa, atualizado_em: new Date().toISOString() });
  voltar("mercadopago");
}

export async function salvarSuperFrete(f: FormData) {
  const { loja } = await exigirDono();
  const so = (k: string) => texto(f, k).replace(/\D/g, "");
  await salvarCredenciais(loja.id, {
    superfrete_token: secreto(f, "superfrete_token"),
    remetente: {
      nome: texto(f, "nome"),
      documento: so("documento"),
      telefone: so("telefone"),
      email: texto(f, "email"),
      cep: so("cep"),
      endereco: texto(f, "endereco"),
      numero: texto(f, "numero"),
      complemento: texto(f, "complemento"),
      bairro: texto(f, "bairro"),
      cidade: texto(f, "cidade"),
      uf: texto(f, "uf").toUpperCase().slice(0, 2),
    },
  });
  voltar("superfrete");
}
