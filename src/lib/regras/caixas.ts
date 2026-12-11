// Escolha da caixa e montagem do pacote para o frete.

export type Dimensoes = { altura: number; largura: number; comprimento: number }; // cm
export type ItemEnvio = Dimensoes & { peso: number; quantidade?: number };       // peso em gramas
export type Caixa = Dimensoes & { id: string; nome: string; peso: number };

// Padrões quando o produto e a categoria não informam nada (pequeno objeto colecionável)
export const PADRAO_ITEM: ItemEnvio = { altura: 5, largura: 11, comprimento: 16, peso: 100 };
// Mínimos aceitos pelos Correios
const MIN = { altura: 2, largura: 11, comprimento: 16 };

const ordenar = (d: Dimensoes) => [d.altura, d.largura, d.comprimento].sort((a, b) => a - b);

/** O item cabe na caixa em alguma rotação? */
export function cabe(item: Dimensoes, caixa: Dimensoes): boolean {
  const a = ordenar(item);
  const b = ordenar(caixa);
  return a[0] <= b[0] && a[1] <= b[1] && a[2] <= b[2];
}

/**
 * Menor caixa (por volume) que comporta todos os itens: o maior item precisa caber em alguma rotação e o volume
 * somado dos itens, com 15% de folga para acomodação, precisa caber no volume da caixa.
 * Sem caixa que sirva, devolve null (o lojista ajusta manualmente).
 */
export function escolherCaixa(itens: ItemEnvio[], caixas: Caixa[]): Caixa | null {
  const unidades = itens.flatMap((i) => Array.from({ length: i.quantidade ?? 1 }, () => i));
  if (!unidades.length) return null;
  const volumeItens = unidades.reduce((s, i) => s + i.altura * i.largura * i.comprimento, 0) * 1.15;
  const candidatas = [...caixas]
    .filter((c) => unidades.every((i) => cabe(i, c)) && c.altura * c.largura * c.comprimento >= volumeItens)
    .sort((a, b) => a.altura * a.largura * a.comprimento - b.altura * b.largura * b.comprimento);
  return candidatas[0] ?? null;
}

/** Pacote enviado ao SuperFrete: medidas da caixa (respeitando mínimos) e peso total em kg. */
export function montarPacote(itens: ItemEnvio[], caixa: Caixa | null) {
  const pesoItens = itens.reduce((s, i) => s + i.peso * (i.quantidade ?? 1), 0);
  const base: Dimensoes = caixa ?? itens.reduce<Dimensoes>((m, i) => ({
    altura: m.altura + i.altura * (i.quantidade ?? 1), largura: Math.max(m.largura, i.largura), comprimento: Math.max(m.comprimento, i.comprimento),
  }), { altura: 0, largura: 0, comprimento: 0 });
  return {
    height: Math.max(MIN.altura, Math.ceil(base.altura)),
    width: Math.max(MIN.largura, Math.ceil(base.largura)),
    length: Math.max(MIN.comprimento, Math.ceil(base.comprimento)),
    weight: Math.max(0.1, Math.round(((pesoItens + (caixa?.peso ?? 0)) / 1000) * 1000) / 1000),
  };
}
