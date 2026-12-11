import { describe, expect, it } from "vitest";
import { normalizarTelefone, taxaCartao, textoRelatorio } from "./cobranca";

describe("cobrança", () => {
  it("normaliza telefone", () => {
    expect(normalizarTelefone("(43) 99999-0000")).toBe("5543999990000");
    expect(normalizarTelefone("+55 43 9 9999-0000")).toBe("5543999990000");
    expect(normalizarTelefone("4332220000")).toBe("554332220000");
    expect(normalizarTelefone("123")).toBeNull();
  });
  it("taxa do cartão arredonda para cima no centavo", () => {
    expect(taxaCartao(100, 5)).toBe(5);
    expect(taxaCartao(68.3, 5)).toBe(3.42); // 3,415 -> 3,42
  });
  it("relatório normal e atrasado", () => {
    const base = { nomeCliente: "João Silva", loja: "MiniBox", itens: [{ nome: "Hot Wheels", valor: 68, ordem: 3 }], prazo: new Date("2026-12-21T02:59:00Z"), linkPagamento: "https://x/entrar" };
    const normal = textoRelatorio({ ...base, atrasado: false });
    expect(normal).toContain("Olá, João!");
    expect(normal).toContain("#3 Hot Wheels — R$ 68,00");
    expect(normal).toContain("Prazo para pagar: 20/12");
    const atrasado = textoRelatorio({ ...base, atrasado: true });
    expect(atrasado).toContain("Pagamento em atraso");
    expect(atrasado).not.toContain("Prazo para pagar");
  });
});
