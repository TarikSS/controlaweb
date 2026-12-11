import { describe, expect, it } from "vitest";
import { cabe, escolherCaixa, montarPacote, type Caixa } from "./caixas";

const caixas: Caixa[] = [
  { id: "G", nome: "G", altura: 20, largura: 30, comprimento: 40, peso: 300 },
  { id: "P", nome: "P", altura: 6, largura: 12, comprimento: 18, peso: 60 },
  { id: "M", nome: "M", altura: 12, largura: 20, comprimento: 28, peso: 150 },
];
const carrinho = { altura: 4, largura: 11, comprimento: 16, peso: 80 };

describe("caixas", () => {
  it("cabe em qualquer rotação", () => {
    expect(cabe({ altura: 16, largura: 4, comprimento: 11 }, caixas[1])).toBe(true);
    expect(cabe({ altura: 25, largura: 4, comprimento: 11 }, caixas[1])).toBe(false);
  });
  it("menor caixa que comporta", () => {
    expect(escolherCaixa([carrinho], caixas)?.id).toBe("P");
    expect(escolherCaixa([{ ...carrinho, quantidade: 3 }], caixas)?.id).toBe("M");
    expect(escolherCaixa([{ ...carrinho, quantidade: 25 }], caixas)?.id).toBe("G");
    expect(escolherCaixa([{ ...carrinho, quantidade: 40 }], caixas)).toBeNull(); // não cabe em nenhuma
    expect(escolherCaixa([{ altura: 50, largura: 50, comprimento: 50, peso: 1000 }], caixas)).toBeNull();
  });
  it("pacote com peso da caixa e mínimos dos Correios", () => {
    expect(montarPacote([carrinho], caixas[1])).toEqual({ height: 6, width: 12, length: 18, weight: 0.14 });
    expect(montarPacote([{ altura: 1, largura: 5, comprimento: 5, peso: 10 }], null)).toEqual({ height: 2, width: 11, length: 16, weight: 0.1 });
  });
});
