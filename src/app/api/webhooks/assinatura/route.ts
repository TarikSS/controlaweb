import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { buscarAssinatura, cancelarAssinatura, traduzirStatus, webhookValido } from "@/lib/mercadopago-plataforma";

// Notificações do Mercado Pago da PLATAFORMA sobre as assinaturas das lojas.
// Configurar no Mercado Pago: evento "Planos e assinaturas", URL https://<site>/api/webhooks/assinatura
export async function POST(request: NextRequest) {
  const corpo = await request.json().catch(() => ({}));
  const url = request.nextUrl;
  const tipo = corpo.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const id = corpo.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id");

  const segredo = process.env.MP_PLATAFORMA_WEBHOOK_SECRET;
  if (segredo && !webhookValido({
    xSignature: request.headers.get("x-signature"),
    xRequestId: request.headers.get("x-request-id"),
    dataId: url.searchParams.get("data.id") ?? id,
    segredo,
  })) {
    return NextResponse.json({ erro: "assinatura inválida" }, { status: 401 });
  }

  if (!id || !String(tipo ?? "").includes("preapproval")) return NextResponse.json({ ignorado: true });

  // A fonte da verdade é o Mercado Pago: buscamos a assinatura lá, não confiamos no corpo da notificação
  const assinatura = await buscarAssinatura(String(id));
  const lojaId = assinatura.external_reference;
  if (!lojaId) return NextResponse.json({ ignorado: "sem external_reference" });

  const admin = createAdminClient();
  const { data: loja } = await admin
    .from("lojas")
    .select("id, assinatura_mp_id, assinatura_pendente_mp_id, plano_pendente_id")
    .eq("id", lojaId)
    .maybeSingle();
  if (!loja) return NextResponse.json({ ignorado: "loja não encontrada" });

  const status = traduzirStatus(assinatura.status);
  const agora = new Date().toISOString();

  if (assinatura.id === loja.assinatura_pendente_mp_id) {
    // Nova assinatura (primeira ou troca de plano). Só vira a vigente quando o pagamento for autorizado.
    if (status === "ativa") {
      if (loja.assinatura_mp_id) await cancelarAssinatura(loja.assinatura_mp_id).catch(() => {}); // encerra a antiga
      await admin.from("lojas").update({
        assinatura_mp_id: assinatura.id,
        plano_id: loja.plano_pendente_id ?? undefined,
        assinatura_pendente_mp_id: null,
        plano_pendente_id: null,
        assinatura_status: "ativa",
        assinatura_atualizada_em: agora,
      }).eq("id", lojaId);
    }
  } else if (assinatura.id === loja.assinatura_mp_id) {
    await admin.from("lojas").update({ assinatura_status: status, assinatura_atualizada_em: agora }).eq("id", lojaId);
  } else {
    return NextResponse.json({ ignorado: "assinatura antiga" });
  }

  await admin.from("log_eventos").insert({ loja_id: lojaId, tipo: "assinatura", detalhes: { mp_id: assinatura.id, status_mp: assinatura.status, status } });
  return NextResponse.json({ ok: true, status });
}
