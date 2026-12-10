// Regras de cálculo das opções da enquete.

export type Faixa = {
  ate_valor: number | null; // null = última faixa ("acima de")
  percentuais: number[];
};

/** Arredonda sempre para cima até o real inteiro. Ex.: 7,50 -> 8; 7,01 -> 8; 8,00 -> 8. */
export function arredondarParaCima(valor: number): number {
  // Corrige ruído de ponto flutuante (ex.: 85 * 1.1 = 93.50000000000001)
  const centavos = Math.round(valor * 100);
  return Math.ceil(centavos / 100);
}

/** Escolhe a faixa de preço do produto: a primeira cujo "ate_valor" é >= preço. */
export function escolherFaixa(preco: number, faixas: Faixa[]): Faixa {
  const ordenadas = [...faixas].sort((a, b) => {
    if (a.ate_valor === null) return 1;
    if (b.ate_valor === null) return -1;
    return a.ate_valor - b.ate_valor;
  });
  const faixa = ordenadas.find((f) => f.ate_valor === null || preco <= f.ate_valor);
  if (!faixa) throw new Error(`Nenhuma faixa de enquete cobre o valor R$ ${preco}`);
  return faixa;
}

/** Opções do leilão: preço x percentual, arredondado para cima. Sem valores repetidos, em ordem crescente. */
export function opcoesLeilao(preco: number, faixas: Faixa[]): number[] {
  const faixa = escolherFaixa(preco, faixas);
  const valores = faixa.percentuais.map((p) => arredondarParaCima((preco * p) / 100));
  const unicos = [...new Set(valores)].sort((a, b) => a - b);
  if (unicos.length < 2) throw new Error("A enquete precisa de pelo menos 2 opções diferentes");
  if (unicos.length > 12) throw new Error("O WhatsApp aceita no máximo 12 opções");
  return unicos;
}

export const OPCAO_X = "X";

/** Rótulos das opções como aparecem no WhatsApp. Venda direta: valor + "X". */
export function rotulosEnquete(tipo: "leilao" | "venda_direta", preco: number, faixas: Faixa[]): string[] {
  if (tipo === "venda_direta") return [formatarReais(arredondarParaCima(preco)), OPCAO_X];
  return opcoesLeilao(preco, faixas).map(formatarReais);
}

export function formatarReais(valor: number): string {
  // Espaço comum (não o espaço especial do toLocaleString), para o texto ficar igual no WhatsApp
  const numero = Number.isInteger(valor)
    ? valor.toLocaleString("pt-BR")
    : valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `R$ ${numero}`;
}
