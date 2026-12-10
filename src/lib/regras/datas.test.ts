import { describe, expect, it } from "vitest";
import { dataHoraBR, dataLocalBR, paraCampoLocal } from "./datas";
import { apurar, eventosDoBanco } from "./apuracao";

describe("datas em Brasília", () => {
  it("campo local vira horário de Brasília", () => {
    expect(dataLocalBR("2026-12-10T22:00")!.toISOString()).toBe("2026-12-11T01:00:00.000Z");
    expect(dataLocalBR("")).toBeNull();
    expect(dataLocalBR("10/12/2026")).toBeNull();
  });
  it("ida e volta", () => {
    expect(paraCampoLocal(dataLocalBR("2026-12-10T22:00"))).toBe("2026-12-10T22:00");
    expect(dataHoraBR("2026-12-11T01:00:00Z")).toBe("10/12 às 22:00");
  });
});

describe("apuração a partir do banco", () => {
  it("histórico com troca de voto", () => {
    const linhas = [
      { telefone: "A", opcao_index: 2, votado_em: "2026-12-10T22:00:00Z" },
      { telefone: "B", opcao_index: 2, votado_em: "2026-12-10T22:01:00Z" },
      { telefone: "A", opcao_index: 0, votado_em: "2026-12-10T22:02:00Z" },
    ];
    const r = apurar({ tipo: "leilao", valores: [68, 77, 85], qtdOfertada: 1, eventos: eventosDoBanco(linhas), encerramento: new Date("2026-12-10T23:00:00Z") });
    expect(r[0]).toMatchObject({ telefone: "B", valor: 85 });
  });
});
