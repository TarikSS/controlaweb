import { NextResponse, type NextRequest } from "next/server";
import { obterCredenciais } from "@/lib/credenciais";
import { webhookValido } from "@/lib/mercadopago-plataforma";
import { processarAvisoMP } from "@/lib/pagamentos";
import { gerarEtiqueta } from "@/lib/envios";

// Avisos de pagamento do Mercado Pago DA LOJA. URL: /api/webhooks/mercadopago/<loja_id>
export async function POST(request: NextRequest, { params }: RouteContext<"/api/webhooks/mercadopago/[lojaId]">) {
  const { lojaId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(lojaId)) return NextResponse.json({ ignorado: true });
  const corpo = await request.json().catch(() => ({}));
  const url = request.nextUrl;
  const tipo = String(corpo.type ?? corpo.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
  const id = String(corpo.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (!id || !tipo.includes("payment")) return NextResponse.json({ ignorado: true });

  const cred = await obterCredenciais(lojaId);
  if (cred.mp_webhook_secret && !webhookValido({
    xSignature: request.headers.get("x-signature"), xRequestId: request.headers.get("x-request-id"),
    dataId: url.searchParams.get("data.id") ?? id, segredo: cred.mp_webhook_secret,
  })) {
    return NextResponse.json({ erro: "assinatura inválida" }, { status: 401 });
  }

  // A fonte da verdade é a consulta ao Mercado Pago, não o corpo do aviso
  const resultado = await processarAvisoMP(lojaId, id, gerarEtiqueta).catch((e) => `erro: ${(e as Error).message}`);
  return NextResponse.json({ ok: true, resultado });
}
