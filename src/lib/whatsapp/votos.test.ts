import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { extrairVoto, indiceDaEscolha, telefoneDoJid } from "./votos";

const opcoes = ["R$ 68", "R$ 77", "R$ 85"];

describe("leitura de votos", () => {
  it("telefone do JID", () => {
    expect(telefoneDoJid("5543999990000@s.whatsapp.net")).toBe("5543999990000");
    expect(telefoneDoJid("5543999990000:12@s.whatsapp.net")).toBe("5543999990000");
    expect(telefoneDoJid("123456789@lid")).toBeNull();
    expect(telefoneDoJid("1203630@g.us")).toBeNull();
  });

  it("formato decifrado com nomes das opções (messages.update / pollUpdates)", () => {
    const v = extrairVoto({
      event: "messages.update",
      data: {
        key: { remoteJid: "120363@g.us", participant: "5543999990000@s.whatsapp.net", id: "VOTO1" },
        pushName: "João",
        messageTimestamp: 1765400000,
        pollUpdates: [{ pollUpdateMessageKey: { id: "VOTO1" }, vote: { selectedOptions: [{ name: "R$ 85" }] } }],
        message: { pollUpdateMessage: { pollCreationMessageKey: { id: "ENQ1" } } },
      },
    });
    expect(v).toMatchObject({ enqueteMensagemId: "ENQ1", telefone: "5543999990000", nome: "João", escolhas: ["R$ 85"] });
    expect(v!.votadoEm.toISOString()).toBe(new Date(1765400000 * 1000).toISOString());
    expect(indiceDaEscolha(v!.escolhas, opcoes)).toBe(2);
  });

  it("participante com LID e telefone na variante Alt", () => {
    const v = extrairVoto({
      data: {
        key: { participant: "987654321@lid", participantAlt: "5511988887777@s.whatsapp.net" },
        message: { pollUpdateMessage: { pollCreationMessageKey: { id: "ENQ2" }, vote: { selectedOptions: ["R$ 68"] } } },
      },
    });
    expect(v).toMatchObject({ telefone: "5511988887777", lid: "987654321@lid", escolhas: ["R$ 68"] });
  });

  it("só LID, sem telefone", () => {
    const v = extrairVoto({
      data: { key: { participant: "987654321@lid" }, message: { pollUpdateMessage: { pollCreationMessageKey: { id: "E" }, vote: { selectedOptions: [] } } } },
    });
    expect(v).toMatchObject({ telefone: null, lid: "987654321@lid", escolhas: [] });
    expect(indiceDaEscolha(v!.escolhas, opcoes)).toBeNull(); // voto retirado
  });

  it("escolha em hash SHA-256 (WhatsApp cru)", () => {
    const hex = createHash("sha256").update("R$ 77").digest("hex");
    const b64 = createHash("sha256").update("R$ 77").digest("base64");
    expect(indiceDaEscolha([hex], opcoes)).toBe(1);
    expect(indiceDaEscolha([b64], opcoes)).toBe(1);
    expect(indiceDaEscolha(["outra coisa"], opcoes)).toBeNull();
  });

  it("aviso que não é voto", () => {
    expect(extrairVoto({ event: "messages.upsert", data: { key: { id: "X" }, message: { conversation: "oi" } } })).toBeNull();
  });
});
