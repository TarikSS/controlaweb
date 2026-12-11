// Regras de cobrança: telefone, taxa do cartão e texto do relatório.

/** "(43) 99999-0000", "43999990000", "+55 43 9 9999-0000" -> "5543999990000". Null se inválido. */
export function normalizarTelefone(texto: string): string | null {
  let d = texto.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (!/^55\d{10,11}$/.test(d)) return null;
  return d;
}

/** Taxa do cartão repassada ao cliente, arredondada para cima no centavo. */
export function taxaCartao(subtotal: number, percentual: number): number {
  return Math.ceil(subtotal * percentual) / 100;
}

export type ItemRelatorio = { nome: string; valor: number; ordem?: number | null; pdv?: string | null };

export function textoRelatorio(p: {
  nomeCliente: string | null; loja: string; itens: ItemRelatorio[]; prazo: Date | null; atrasado: boolean; linkPagamento: string;
}): string {
  const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const total = p.itens.reduce((s, i) => s + i.valor, 0);
  const linhas = p.itens.map((i) => `• ${i.ordem ? `#${i.ordem} ` : ""}${i.nome} — ${reais(i.valor)}`).join("\n");
  const prazo = p.prazo
    ? p.prazo.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })
    : null;
  return [
    `Olá${p.nomeCliente ? `, ${p.nomeCliente.split(" ")[0]}` : ""}! Aqui é da *${p.loja}*.`,
    p.atrasado ? `⚠️ *Pagamento em atraso*${prazo ? ` (o prazo era ${prazo})` : ""}.` : "Seus arremates:",
    linhas,
    `*Total: ${reais(total)}*`,
    !p.atrasado && prazo ? `Prazo para pagar: ${prazo}.` : null,
    `Pague por Pix ou cartão entrando com este número de WhatsApp em:\n${p.linkPagamento}`,
  ].filter(Boolean).join("\n\n");
}
