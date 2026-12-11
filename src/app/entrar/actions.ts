"use server";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { emailDoCliente } from "@/lib/cliente";
import { normalizarTelefone } from "@/lib/regras/cobranca";
import * as wa from "@/lib/whatsapp/evolution";

export type EstadoEntrar = { etapa: "telefone" | "codigo"; telefone?: string; erro?: string; aviso?: string };

const hash = (telefone: string, codigo: string) =>
  createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "x").update(`${telefone}:${codigo}`).digest("hex");

/** Escolhe por qual número de WhatsApp mandar o código: o da loja onde o cliente comprou por último. */
async function instanciaParaCliente(admin: ReturnType<typeof createAdminClient>, telefone: string, lojaSlug?: string) {
  // Veio do catálogo de uma loja: usa o número dessa loja (cliente novo ainda não tem compras)
  if (lojaSlug) {
    const { data: l } = await admin.from("lojas").select("whatsapp_instancia, whatsapp_status").eq("slug", lojaSlug).eq("catalogo_ativo", true).maybeSingle();
    if (l?.whatsapp_instancia && l.whatsapp_status === "conectado") return l.whatsapp_instancia;
  }
  const { data: comprador } = await admin.from("compradores").select("id").eq("telefone", telefone).maybeSingle();
  if (comprador) {
    const { data: vendas } = await admin.from("vendas").select("lojas(whatsapp_instancia, whatsapp_status)").eq("comprador_id", comprador.id).order("criado_em", { ascending: false }).limit(20);
    for (const v of vendas ?? []) {
      const l = v.lojas as unknown as { whatsapp_instancia: string | null; whatsapp_status: string } | null;
      if (l?.whatsapp_instancia && l.whatsapp_status === "conectado") return l.whatsapp_instancia;
    }
  }
  return process.env.WHATSAPP_INSTANCIA_PLATAFORMA || null;
}

export async function entrar(estado: EstadoEntrar, f: FormData): Promise<EstadoEntrar> {
  const admin = createAdminClient();

  // Etapa 1: pedir o código
  if (estado.etapa === "telefone" || f.get("acao") === "reenviar") {
    const telefone = normalizarTelefone(String(f.get("telefone") ?? estado.telefone ?? ""));
    if (!telefone) return { etapa: "telefone", erro: "Confira o número: DDD + número, com o 9." };

    const desde = new Date(Date.now() - 15 * 60_000).toISOString();
    const { count } = await admin.from("login_codigos").select("id", { count: "exact", head: true }).eq("telefone", telefone).gte("criado_em", desde);
    if ((count ?? 0) >= 3) return { etapa: "codigo", telefone, erro: "Muitos pedidos de código. Espere 15 minutos." };

    // trava geral contra uso abusivo (muitos números pedindo código): protege o WhatsApp das lojas
    const umaHora = new Date(Date.now() - 60 * 60_000).toISOString();
    const { count: total } = await admin.from("login_codigos").select("id", { count: "exact", head: true }).gte("criado_em", umaHora);
    if ((total ?? 0) >= 120) return { etapa: "telefone", erro: "Muitos acessos agora. Tente de novo em alguns minutos." };

    const instancia = await instanciaParaCliente(admin, telefone, String(f.get("loja") ?? "") || undefined);
    if (!instancia) return { etapa: "telefone", erro: "Não encontramos compras com este número. Confira o número usado no grupo." };

    const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await admin.from("login_codigos").insert({ telefone, codigo_hash: hash(telefone, codigo), expira_em: new Date(Date.now() + 10 * 60_000).toISOString() });
    try {
      await wa.enviarTexto(instancia, telefone, `Seu código de acesso é *${codigo}*.\nVale por 10 minutos. Não passe para ninguém.`);
    } catch {
      return { etapa: "telefone", erro: "Não consegui mandar o código agora. Tente de novo em instantes." };
    }
    return { etapa: "codigo", telefone, aviso: "Enviamos um código de 6 dígitos no seu WhatsApp." };
  }

  // Etapa 2: conferir o código e entrar
  const telefone = estado.telefone!;
  const codigo = String(f.get("codigo") ?? "").replace(/\D/g, "");
  const { data: registro } = await admin.from("login_codigos").select("id, codigo_hash, expira_em, tentativas, usado")
    .eq("telefone", telefone).order("criado_em", { ascending: false }).limit(1).maybeSingle();
  if (!registro || registro.usado || new Date(registro.expira_em) < new Date()) return { etapa: "codigo", telefone, erro: "Código vencido. Peça um novo." };
  if (registro.tentativas >= 5) return { etapa: "codigo", telefone, erro: "Muitas tentativas. Peça um novo código." };
  const ok = codigo.length === 6 && timingSafeEqual(Buffer.from(hash(telefone, codigo)), Buffer.from(registro.codigo_hash));
  if (!ok) {
    await admin.from("login_codigos").update({ tentativas: registro.tentativas + 1 }).eq("id", registro.id);
    return { etapa: "codigo", telefone, erro: "Código incorreto." };
  }
  await admin.from("login_codigos").update({ usado: true }).eq("id", registro.id);

  // Conta de login (e-mail interno) + vínculo com o comprador
  const email = emailDoCliente(telefone);
  const criado = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { telefone } });
  let userId = criado.data.user?.id;
  if (!userId) {
    const { data: id } = await admin.rpc("id_usuario_por_email", { p_email: email });
    userId = id as string;
  }
  const { data: comprador } = await admin.from("compradores").select("id, user_id").eq("telefone", telefone).maybeSingle();
  if (comprador) {
    if (comprador.user_id !== userId) await admin.from("compradores").update({ user_id: userId }).eq("id", comprador.id);
  } else {
    await admin.from("compradores").insert({ telefone, user_id: userId });
  }

  // Sessão: gera um link mágico sem enviar e-mail e confirma aqui mesmo
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !link.properties?.hashed_token) return { etapa: "codigo", telefone, erro: "Não consegui abrir sua sessão. Tente de novo." };
  const supabase = await createClient();
  const { error: e2 } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  if (e2) return { etapa: "codigo", telefone, erro: "Não consegui abrir sua sessão. Tente de novo." };

  const voltar = String(f.get("voltar") ?? "");
  redirect(/^\/c\/[a-z0-9-]+(\/carrinho)?$/.test(voltar) ? voltar : "/cliente");
}

export async function sairCliente() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/entrar");
}
