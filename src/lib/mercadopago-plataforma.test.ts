import { describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
vi.mock("server-only", () => ({}));
const { webhookValido, traduzirStatus } = await import("./mercadopago-plataforma");

describe("webhook do Mercado Pago", () => {
  const segredo = "segredo-teste";
  const assinar = (manifesto: string) => createHmac("sha256", segredo).update(manifesto).digest("hex");

  it("aceita assinatura correta e recusa adulterada", () => {
    const v1 = assinar("id:abc123;request-id:req-1;ts:1700000000;");
    const ok = webhookValido({ xSignature: `ts=1700000000,v1=${v1}`, xRequestId: "req-1", dataId: "ABC123", segredo });
    expect(ok).toBe(true);
    expect(webhookValido({ xSignature: `ts=1700000001,v1=${v1}`, xRequestId: "req-1", dataId: "ABC123", segredo })).toBe(false);
    expect(webhookValido({ xSignature: null, xRequestId: "req-1", dataId: "ABC123", segredo })).toBe(false);
  });
  it("traduz status", () => {
    expect(traduzirStatus("authorized")).toBe("ativa");
    expect(traduzirStatus("cancelled")).toBe("cancelada");
    expect(traduzirStatus("pending")).toBe("pendente");
  });
});
