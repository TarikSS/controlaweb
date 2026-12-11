import "server-only";

// Mercado Pago DA LOJA (cada loja recebe na própria conta). Token vem de loja_credenciais.
const API = "https://api.mercadopago.com";

async function chamar<T>(token: string, caminho: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${caminho}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mercado Pago ${r.status}: ${corpo.message ?? JSON.stringify(corpo).slice(0, 200)}`);
  return corpo as T;
}

export type PagamentoMP = {
  id: number;
  status: string; // approved, pending, in_process, rejected, cancelled, refunded...
  external_reference?: string;
  transaction_amount: number;
  payment_type_id?: string;
  point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string } };
};

/** Pix pela API de pagamentos: devolve o QR Code e o "copia e cola". Vale por 30 minutos. */
export function criarPix(p: { token: string; valor: number; descricao: string; email: string; referencia: string; notificacao: string }) {
  const expira = new Date(Date.now() + 30 * 60_000).toISOString().replace("Z", "-00:00");
  return chamar<PagamentoMP>(p.token, "/v1/payments", {
    method: "POST",
    headers: { "X-Idempotency-Key": p.referencia },
    body: JSON.stringify({
      transaction_amount: Math.round(p.valor * 100) / 100,
      description: p.descricao.slice(0, 250),
      payment_method_id: "pix",
      payer: { email: p.email },
      external_reference: p.referencia,
      notification_url: p.notificacao,
      date_of_expiration: expira,
    }),
  });
}

/** Cartão pelo Checkout Pro do Mercado Pago (só cartões: Pix fica no fluxo próprio, sem taxa). */
export function criarCheckoutCartao(p: {
  token: string; itens: { titulo: string; valor: number }[]; referencia: string; notificacao: string; voltarPara: string; email?: string;
}) {
  return chamar<{ id: string; init_point: string }>(p.token, "/checkout/preferences", {
    method: "POST",
    body: JSON.stringify({
      items: p.itens.map((i) => ({ title: i.titulo.slice(0, 250), quantity: 1, unit_price: Math.round(i.valor * 100) / 100, currency_id: "BRL" })),
      payer: p.email ? { email: p.email } : undefined,
      external_reference: p.referencia,
      notification_url: p.notificacao,
      back_urls: { success: p.voltarPara, pending: p.voltarPara, failure: p.voltarPara },
      auto_return: "approved",
      payment_methods: {
        excluded_payment_types: [{ id: "ticket" }, { id: "bank_transfer" }, { id: "atm" }, { id: "digital_currency" }],
        installments: 12,
      },
      statement_descriptor: "CONTROLAWEB",
    }),
  });
}

export function buscarPagamento(token: string, id: string | number) {
  return chamar<PagamentoMP>(token, `/v1/payments/${id}`);
}

/** Procura pagamentos por external_reference (usado para conferir pendentes quando o aviso não chega). */
export async function buscarPorReferencia(token: string, referencia: string) {
  const r = await chamar<{ results: PagamentoMP[] }>(token, `/v1/payments/search?external_reference=${encodeURIComponent(referencia)}&sort=date_created&criteria=desc`);
  return r.results ?? [];
}
