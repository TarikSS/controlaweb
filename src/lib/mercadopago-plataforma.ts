import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Assinaturas das LOJAS com a PLATAFORMA, cobradas no Mercado Pago do dono da plataforma.
// (O Mercado Pago de cada loja, para cobrar os clientes dela, fica em loja_credenciais — Fase 5.)

const API = "https://api.mercadopago.com";

function token() {
  const t = process.env.MP_PLATAFORMA_ACCESS_TOKEN;
  if (!t) throw new Error("A plataforma ainda não configurou o Mercado Pago das assinaturas (MP_PLATAFORMA_ACCESS_TOKEN).");
  return t;
}

async function chamar<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${caminho}`, {
    ...init,
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mercado Pago ${r.status}: ${corpo.message ?? JSON.stringify(corpo)}`);
  return corpo as T;
}

export type Preapproval = { id: string; status: string; init_point?: string; external_reference?: string; reason?: string };

/** Cria a assinatura mensal com pagamento pendente: o lojista conclui no link (init_point) do Mercado Pago. */
export function criarAssinatura(p: { lojaId: string; planoNome: string; preco: number; email: string; voltarPara: string }) {
  return chamar<Preapproval>("/preapproval", {
    method: "POST",
    body: JSON.stringify({
      reason: `ControlaWeb - plano ${p.planoNome}`,
      external_reference: p.lojaId,
      payer_email: p.email,
      auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: p.preco, currency_id: "BRL" },
      back_url: p.voltarPara,
      status: "pending",
    }),
  });
}

export function buscarAssinatura(id: string) {
  return chamar<Preapproval>(`/preapproval/${encodeURIComponent(id)}`);
}

export function cancelarAssinatura(id: string) {
  return chamar<Preapproval>(`/preapproval/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ status: "cancelled" }) });
}

/** Status do Mercado Pago -> status da assinatura na plataforma. */
export function traduzirStatus(status: string): "pendente" | "ativa" | "pausada" | "cancelada" {
  if (status === "authorized") return "ativa";
  if (status === "paused") return "pausada";
  if (status === "cancelled") return "cancelada";
  return "pendente";
}

/**
 * Confere a assinatura (x-signature) do webhook do Mercado Pago.
 * Modelo: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" em HMAC-SHA256 com a assinatura secreta.
 */
export function webhookValido(p: { xSignature: string | null; xRequestId: string | null; dataId: string | null; segredo: string }): boolean {
  if (!p.xSignature) return false;
  const partes = Object.fromEntries(p.xSignature.split(",").map((x) => x.trim().split("=", 2) as [string, string]));
  if (!partes.ts || !partes.v1) return false;
  let manifesto = "";
  if (p.dataId) manifesto += `id:${/^[a-z0-9]+$/i.test(p.dataId) ? p.dataId.toLowerCase() : p.dataId};`;
  if (p.xRequestId) manifesto += `request-id:${p.xRequestId};`;
  manifesto += `ts:${partes.ts};`;
  const esperado = createHmac("sha256", p.segredo).update(manifesto).digest("hex");
  const a = Buffer.from(esperado);
  const b = Buffer.from(partes.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
