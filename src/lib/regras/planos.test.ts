import { describe, expect, it } from "vitest";
import { mesAtualBrasilia, planoIdeal, situacaoPlano, type Plano } from "./planos";

const planos: Plano[] = [
  { id: "basico", nome: "Básico", limite_mensal: 10000, preco: 69, ordem: 1 },
  { id: "crescimento", nome: "Crescimento", limite_mensal: 50000, preco: 149, ordem: 2 },
  { id: "profissional", nome: "Profissional", limite_mensal: 100000, preco: 199, ordem: 3 },
  { id: "ilimitado", nome: "Ilimitado", limite_mensal: null, preco: 299, ordem: 4 },
];
const [basico, , , ilimitado] = planos;

describe("planos", () => {
  it("plano ideal pelo faturamento", () => {
    expect(planoIdeal(0, planos).id).toBe("basico");
    expect(planoIdeal(10000, planos).id).toBe("basico");
    expect(planoIdeal(10000.01, planos).id).toBe("crescimento");
    expect(planoIdeal(100000, planos).id).toBe("profissional");
    expect(planoIdeal(250000, planos).id).toBe("ilimitado");
  });
  it("níveis de alerta", () => {
    expect(situacaoPlano(7000, basico, planos).nivel).toBe("ok");
    expect(situacaoPlano(8000, basico, planos).nivel).toBe("atencao");
    expect(situacaoPlano(10720, basico, planos)).toMatchObject({ nivel: "excedido", planoIdeal: { id: "crescimento" } });
    expect(situacaoPlano(999999, ilimitado, planos)).toMatchObject({ nivel: "ok", percentual: null });
  });
  it("mês no horário de Brasília", () => {
    // 01/12 às 01h em Brasília (04h UTC) já é dezembro
    expect(mesAtualBrasilia(new Date("2026-12-01T04:00:00Z")).inicio).toBe("2026-12-01T03:00:00.000Z");
    // 01/12 às 02h UTC ainda é 30/11 em Brasília
    expect(mesAtualBrasilia(new Date("2026-12-01T02:00:00Z")).inicio).toBe("2026-11-01T03:00:00.000Z");
    expect(mesAtualBrasilia(new Date("2026-12-10T15:00:00Z")).fim).toBe("2027-01-01T03:00:00.000Z");
  });
});
