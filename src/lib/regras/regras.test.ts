import { describe, expect, it } from "vitest";
import { arredondarParaCima, escolherFaixa, opcoesLeilao, rotulosEnquete, type Faixa } from "./enquete";
import { apurar, type EventoVoto } from "./apuracao";

const faixas: Faixa[] = [
  { ate_valor: 10, percentuais: [75, 90, 100, 110, 120] },
  { ate_valor: 30, percentuais: [80, 90, 100, 110, 120] },
  { ate_valor: 100, percentuais: [80, 90, 100, 110, 120] },
  { ate_valor: null, percentuais: [80, 90, 100, 110, 120] },
];

describe("arredondamento", () => {
  it("sempre para cima no real inteiro", () => {
    expect(arredondarParaCima(7.5)).toBe(8);
    expect(arredondarParaCima(7.01)).toBe(8);
    expect(arredondarParaCima(8)).toBe(8);
    expect(arredondarParaCima(85 * 1.1)).toBe(94); // 93,5 -> 94
    expect(arredondarParaCima(100 * 1.1)).toBe(110); // sem ruído de ponto flutuante
  });
});

describe("faixas e opções", () => {
  it("escolhe a faixa certa", () => {
    expect(escolherFaixa(10, faixas).ate_valor).toBe(10);
    expect(escolherFaixa(10.01, faixas).ate_valor).toBe(30);
    expect(escolherFaixa(500, faixas).ate_valor).toBeNull();
  });
  it("produto de R$ 10 com 75% na primeira opção = R$ 8", () => {
    expect(opcoesLeilao(10, faixas)[0]).toBe(8);
  });
  it("produto de R$ 85 = 68, 77, 85, 94, 102", () => {
    expect(opcoesLeilao(85, faixas)).toEqual([68, 77, 85, 94, 102]);
  });
  it("venda direta = valor e X", () => {
    expect(rotulosEnquete("venda_direta", 39, faixas)).toEqual(["R$ 39", "X"]);
  });
});

const fim = new Date("2026-12-10T22:00:00-03:00");
const t = (min: number) => new Date(fim.getTime() - (60 - min) * 60_000);
const v = (telefone: string, opcaoIndex: number | null, min: number): EventoVoto => ({ telefone, opcaoIndex, votadoEm: t(min) });

describe("apuração do leilão (sempre 1 unidade)", () => {
  const valores = [68, 77, 85, 94, 102];

  it("vence o maior valor", () => {
    const r = apurar({ tipo: "leilao", valores, qtdOfertada: 1, encerramento: fim, eventos: [v("A", 4, 1), v("B", 2, 2)] });
    expect(r.map((x) => x.telefone)).toEqual(["A"]);
  });

  it("empate: vence quem marcou primeiro", () => {
    const r = apurar({ tipo: "leilao", valores, qtdOfertada: 1, encerramento: fim, eventos: [v("B", 4, 5), v("A", 4, 3)] });
    expect(r[0].telefone).toBe("A");
  });

  it("vale a escolha final; a hora conta a partir da troca", () => {
    // A marcou 102 cedo, trocou para 85 e voltou para 102 depois de B
    const r = apurar({
      tipo: "leilao", valores, qtdOfertada: 1, encerramento: fim,
      eventos: [v("A", 4, 1), v("A", 2, 2), v("B", 4, 3), v("A", 4, 4)],
    });
    expect(r[0].telefone).toBe("B");
  });

  it("voto retirado não conta", () => {
    const r = apurar({ tipo: "leilao", valores, qtdOfertada: 1, encerramento: fim, eventos: [v("A", 4, 1), v("A", null, 2), v("B", 0, 3)] });
    expect(r[0].telefone).toBe("B");
  });

  it("ignora votos depois do encerramento e banidos", () => {
    const depois = { telefone: "C", opcaoIndex: 4, votadoEm: new Date(fim.getTime() + 1000) };
    const r = apurar({
      tipo: "leilao", valores, qtdOfertada: 1, encerramento: fim,
      eventos: [v("A", 0, 1), v("BAN", 4, 2), depois], banidos: new Set(["BAN"]),
    });
    expect(r[0].telefone).toBe("A");
  });

  it("leilão ignora quantidade ofertada maior que 1", () => {
    const r = apurar({ tipo: "leilao", valores, qtdOfertada: 3, encerramento: fim, eventos: [v("A", 4, 1), v("B", 4, 2), v("C", 4, 3)] });
    expect(r).toHaveLength(1);
  });

  it("sem votos válidos = sem vencedor (volta ao estoque)", () => {
    expect(apurar({ tipo: "leilao", valores, qtdOfertada: 1, encerramento: fim, eventos: [] })).toEqual([]);
  });
});

describe("apuração da venda direta", () => {
  const valores = [39, null]; // valor, X

  it("os N primeiros a marcar o valor levam; X é ignorado", () => {
    const r = apurar({
      tipo: "venda_direta", valores, qtdOfertada: 2, encerramento: fim,
      eventos: [v("X1", 1, 1), v("B", 0, 3), v("A", 0, 2), v("C", 0, 4)],
    });
    expect(r.map((x) => x.telefone)).toEqual(["A", "B"]);
  });
});
