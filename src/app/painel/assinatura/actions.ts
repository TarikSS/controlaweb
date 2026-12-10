"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { criarAssinatura } from "@/lib/mercadopago-plataforma";

/** Gera a assinatura no Mercado Pago da plataforma e manda o lojista para o checkout. */
export async function assinarPlano(formData: FormData) {
  const { loja, podeConfigurar } = await requireLojista();
  const voltar = (erro: string) => redirect(`/painel/assinatura?erro=${encodeURIComponent(erro)}`);
  if (!podeConfigurar) voltar("Apenas o dono da loja altera a assinatura.");

  const admin = createAdminClient();
  const planoId = String(formData.get("plano_id"));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) voltar("Informe o e-mail da conta do Mercado Pago que vai pagar.");

  const { data: plano } = await admin.from("planos").select("id, nome, preco").eq("id", planoId).eq("ativo", true).maybeSingle();
  if (!plano) voltar("Plano inválido.");

  const { data: atual } = await admin.from("lojas").select("assinatura_mp_id").eq("id", loja.id).single();
  const host = (await headers()).get("host");
  let link: string | undefined;
  try {
    const assinatura = await criarAssinatura({
      lojaId: loja.id,
      planoNome: plano!.nome,
      preco: Number(plano!.preco),
      email,
      voltarPara: `https://${host}/painel/assinatura?retorno=1`,
    });
    // Fica pendente até o Mercado Pago confirmar o pagamento (webhook). A assinatura atual continua valendo até lá.
    await admin.from("lojas").update({
      assinatura_pendente_mp_id: assinatura.id,
      plano_pendente_id: plano!.id,
      assinatura_email: email,
      // quem já tem assinatura vigente continua "ativa" até a nova ser confirmada
      ...(atual?.assinatura_mp_id ? {} : { assinatura_status: "pendente" }),
      assinatura_atualizada_em: new Date().toISOString(),
    }).eq("id", loja.id);
    link = assinatura.init_point;
  } catch (e) {
    voltar((e as Error).message);
  }
  if (!link) voltar("O Mercado Pago não devolveu o link de pagamento. Tente de novo.");
  redirect(link!);
}
