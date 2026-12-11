import "server-only";

// API do SuperFrete (https://api.superfrete.com/api/v0). Token da loja em loja_credenciais.
// Serviços: 1 = PAC, 2 = SEDEX, 17 = Mini Envios.
const API = "https://api.superfrete.com/api/v0";

async function chamar<T>(token: string, caminho: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${caminho}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`, "Content-Type": "application/json", accept: "application/json",
      "User-Agent": "ControlaWeb (suporte@controlaweb.app)", ...init.headers,
    },
    cache: "no-store",
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`SuperFrete ${r.status}: ${corpo.message ?? JSON.stringify(corpo).slice(0, 250)}`);
  return corpo as T;
}

export type Pacote = { height: number; width: number; length: number; weight: number };
export type Cotacao = { id: number; name: string; price: number; delivery_time: number; company?: { name: string }; error?: string };
export type EnderecoSF = { name: string; address: string; number?: string; complement?: string; district: string; city: string; state_abbr: string; postal_code: string };

export async function cotar(token: string, cepOrigem: string, cepDestino: string, pacote: Pacote, valorDeclarado: number) {
  const r = await chamar<Cotacao[]>(token, "/calculator", {
    method: "POST",
    body: JSON.stringify({
      from: { postal_code: cepOrigem }, to: { postal_code: cepDestino }, services: "1,2,17", package: pacote,
      options: { own_hand: false, receipt: false, insurance_value: valorDeclarado, use_insurance_value: valorDeclarado > 0 },
    }),
  });
  return (Array.isArray(r) ? r : []).filter((c) => !c.error && c.price > 0).sort((a, b) => a.price - b.price);
}

/** Cria a etiqueta no carrinho do SuperFrete, paga com o saldo da carteira e devolve id e rastreio. */
export async function emitirEtiqueta(token: string, p: {
  de: EnderecoSF; para: EnderecoSF; servico: number; pacote: Pacote; produtos: { name: string; quantity: number; unitary_value: number }[];
  valorDeclarado: number; referencia: string;
}) {
  const carrinho = await chamar<{ id: string }>(token, "/cart", {
    method: "POST",
    body: JSON.stringify({
      from: p.de, to: p.para, service: p.servico,
      volumes: { height: p.pacote.height, width: p.pacote.width, length: p.pacote.length, weight: p.pacote.weight },
      products: p.produtos,
      options: { insurance_value: p.valorDeclarado, own_hand: false, receipt: false, non_commercial: true, tags: [{ tag: p.referencia }] },
      platform: "ControlaWeb",
    }),
  });
  await chamar(token, "/checkout", { method: "POST", body: JSON.stringify({ orders: [carrinho.id] }) });
  const info = await informacoes(token, carrinho.id);
  return { id: carrinho.id, rastreio: info.tracking ?? null, status: info.status };
}

export function informacoes(token: string, id: string) {
  return chamar<{ id: string; status: string; tracking?: string; print?: { url?: string } }>(token, `/order/info/${id}`);
}

/** Link do PDF com as etiquetas (várias de uma vez). */
export async function linkImpressao(token: string, ids: string[]) {
  const r = await chamar<{ url?: string }>(token, "/tag/print", { method: "POST", body: JSON.stringify({ orders: ids }) });
  return r.url ?? null;
}
