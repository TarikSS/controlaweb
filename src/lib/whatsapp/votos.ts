import { createHash } from "node:crypto";

// Leitura de votos de enquete vindos da Evolution API.
// O formato exato varia entre versões da Evolution/Baileys, então o leitor procura os campos conhecidos
// em qualquer profundidade do aviso. Todo aviso bruto também fica salvo em whatsapp_eventos para conferência.

export type VotoLido = {
  enqueteMensagemId: string;
  /** telefone 55DDDNUMERO, quando disponível */
  telefone: string | null;
  /** identificador interno do WhatsApp (@lid), quando o telefone vem oculto */
  lid: string | null;
  nome: string | null;
  /** rótulos escolhidos (vazio = voto retirado) — ou hashes, se a Evolution não decifrou */
  escolhas: string[];
  votadoEm: Date;
};

type Qualquer = Record<string, unknown>;
const ehObj = (v: unknown): v is Qualquer => typeof v === "object" && v !== null;

/** Procura a primeira ocorrência de uma chave em qualquer nível do objeto. */
function achar(obj: unknown, chave: string, prof = 0): unknown {
  if (!ehObj(obj) || prof > 8) return undefined;
  if (chave in obj) return obj[chave];
  for (const v of Object.values(obj)) {
    const r = achar(v, chave, prof + 1);
    if (r !== undefined) return r;
  }
  return undefined;
}

/** "5543999999999@s.whatsapp.net" -> "5543999999999"; "123@lid" -> null */
export function telefoneDoJid(jid: unknown): string | null {
  if (typeof jid !== "string") return null;
  const m = jid.match(/^(\d{10,15})(?::\d+)?@(s\.whatsapp\.net|c\.us)$/);
  return m ? m[1] : null;
}

function lidDoJid(jid: unknown): string | null {
  return typeof jid === "string" && jid.endsWith("@lid") ? jid : null;
}

function normalizarEscolhas(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  return v
    .map((x) => (typeof x === "string" ? x : ehObj(x) ? (x.name ?? x.optionName ?? x.text) : null))
    .filter((x): x is string => typeof x === "string");
}

/** Extrai um voto do aviso da Evolution API, ou null se o aviso não for de voto. */
export function extrairVoto(payload: unknown): VotoLido | null {
  const data = ehObj(payload) && ehObj(payload.data) ? payload.data : payload;
  if (!ehObj(data)) return null;

  const temVoto = achar(data, "pollUpdateMessage") !== undefined || achar(data, "pollUpdates") !== undefined;
  if (!temVoto) return null;

  const chaveEnquete = achar(data, "pollCreationMessageKey");
  const enqueteMensagemId = ehObj(chaveEnquete) && typeof chaveEnquete.id === "string" ? chaveEnquete.id : null;
  if (!enqueteMensagemId) return null;

  const escolhas =
    normalizarEscolhas(achar(data, "selectedOptions")) ??
    normalizarEscolhas(achar(data, "selectedOptionNames")) ??
    normalizarEscolhas(achar(data, "votes"));
  if (escolhas === null) return null;

  // Quem votou: em grupo vem em key.participant (ou nas variantes "Alt"/"Pn" com o telefone real)
  const key = ehObj(data.key) ? data.key : {};
  const candidatos = [key.participantAlt, key.participantPn, data.participantPn, data.senderPn, key.participant, data.participant, key.remoteJid];
  const telefone = candidatos.map(telefoneDoJid).find(Boolean) ?? null;
  const lid = candidatos.map(lidDoJid).find(Boolean) ?? null;

  const ts = Number(data.messageTimestamp ?? achar(data, "senderTimestampMs"));
  const votadoEm = Number.isFinite(ts) && ts > 0 ? new Date(ts > 1e12 ? ts : ts * 1000) : new Date();

  return {
    enqueteMensagemId,
    telefone,
    lid,
    nome: typeof data.pushName === "string" ? data.pushName : null,
    escolhas,
    votadoEm,
  };
}

/**
 * Converte as escolhas em índice da opção. Aceita o rótulo ("R$ 68") ou o hash SHA-256 do rótulo
 * (formato cru do WhatsApp, em hex ou base64). Retorna null se o voto foi retirado ou não bateu.
 */
export function indiceDaEscolha(escolhas: string[], opcoes: string[]): number | null {
  if (!escolhas.length) return null;
  const e = escolhas[0].trim();
  const direto = opcoes.findIndex((o) => o.trim() === e);
  if (direto >= 0) return direto;
  for (let i = 0; i < opcoes.length; i++) {
    const h = createHash("sha256").update(opcoes[i]).digest();
    if (e.toLowerCase() === h.toString("hex") || e === h.toString("base64")) return i;
  }
  return null;
}
