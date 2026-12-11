import "server-only";

// Cliente da Evolution API (versão fixada: 2.3.7 — a 2.4+ exige licença da Evolution Foundation).
// A Evolution roda numa VPS da PLATAFORMA; cada loja tem a própria instância (o próprio número).

function config() {
  const url = process.env.EVOLUTION_URL?.replace(/\/$/, "");
  const chave = process.env.EVOLUTION_API_KEY;
  if (!url || !chave) throw new Error("A plataforma ainda não configurou o servidor do WhatsApp (EVOLUTION_URL / EVOLUTION_API_KEY).");
  return { url, chave };
}

async function chamar<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const { url, chave } = config();
  const r = await fetch(`${url}${caminho}`, {
    ...init,
    headers: { apikey: chave, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const texto = await r.text();
  let corpo: unknown = texto;
  try { corpo = JSON.parse(texto); } catch {}
  if (!r.ok) {
    const msg = typeof corpo === "object" && corpo ? JSON.stringify((corpo as { response?: unknown }).response ?? corpo) : texto;
    throw new Error(`WhatsApp ${r.status}: ${msg.slice(0, 300)}`);
  }
  return corpo as T;
}

const EVENTOS = ["CONNECTION_UPDATE", "QRCODE_UPDATED", "MESSAGES_UPSERT", "MESSAGES_UPDATE"];

export function nomeInstancia(slug: string) {
  return `cw-${slug}`;
}

/** Cria a instância da loja (se já existir, só reconfigura o webhook). */
export async function criarInstancia(instancia: string, webhookUrl: string) {
  try {
    await chamar("/instance/create", {
      method: "POST",
      body: JSON.stringify({
        instanceName: instancia,
        integration: "WHATSAPP-BAILEYS",
        qrcode: true,
        groupsIgnore: false,
        webhook: { url: webhookUrl, byEvents: false, base64: false, events: EVENTOS },
      }),
    });
  } catch (e) {
    if (!/already|existe|in use|403/i.test((e as Error).message)) throw e;
  }
  await chamar(`/webhook/set/${instancia}`, {
    method: "POST",
    body: JSON.stringify({ webhook: { enabled: true, url: webhookUrl, byEvents: false, base64: false, events: EVENTOS } }),
  }).catch(() => {});
}

/** QR Code para conectar (imagem em base64) — ou null se já estiver conectado. */
export async function qrCode(instancia: string): Promise<string | null> {
  const r = await chamar<{ base64?: string; qrcode?: { base64?: string } }>(`/instance/connect/${instancia}`);
  return r.base64 ?? r.qrcode?.base64 ?? null;
}

export async function estado(instancia: string): Promise<"conectado" | "conectando" | "desconectado"> {
  try {
    const r = await chamar<{ instance?: { state?: string }; state?: string }>(`/instance/connectionState/${instancia}`);
    const s = r.instance?.state ?? r.state;
    return s === "open" ? "conectado" : s === "connecting" ? "conectando" : "desconectado";
  } catch {
    return "desconectado";
  }
}

export async function desconectar(instancia: string) {
  await chamar(`/instance/logout/${instancia}`, { method: "DELETE" }).catch(() => {});
}

export type Grupo = { id: string; subject: string; size?: number };

export async function listarGrupos(instancia: string): Promise<Grupo[]> {
  const r = await chamar<Grupo[]>(`/group/fetchAllGroups/${instancia}?getParticipants=false`);
  return Array.isArray(r) ? r : [];
}

type Enviada = { key?: { id?: string } };

export async function enviarTexto(instancia: string, destino: string, texto: string, opcoes?: { mencionarTodos?: boolean }) {
  return chamar<Enviada>(`/message/sendText/${instancia}`, {
    method: "POST",
    body: JSON.stringify({ number: destino, text: texto, ...(opcoes?.mencionarTodos ? { mentionsEveryOne: true } : {}) }),
  });
}

export async function enviarImagem(instancia: string, destino: string, urlImagem: string, legenda: string) {
  return chamar<Enviada>(`/message/sendMedia/${instancia}`, {
    method: "POST",
    body: JSON.stringify({ number: destino, mediatype: "image", mimetype: "image/jpeg", media: urlImagem, caption: legenda, fileName: "produto.jpg" }),
  });
}

/** Envia a enquete de escolha única e devolve o ID da mensagem (usado para ligar os votos). */
export async function enviarEnquete(instancia: string, destino: string, titulo: string, opcoes: string[]): Promise<string> {
  const r = await chamar<Enviada>(`/message/sendPoll/${instancia}`, {
    method: "POST",
    body: JSON.stringify({ number: destino, name: titulo, selectableCount: 1, values: opcoes }),
  });
  if (!r.key?.id) throw new Error("O WhatsApp não devolveu o ID da enquete.");
  return r.key.id;
}

/** Pausa com variação aleatória entre envios, para não parecer robô (protege o número). */
export function pausa(minMs = 3000, maxMs = 6000) {
  return new Promise((r) => setTimeout(r, minMs + Math.random() * (maxMs - minMs)));
}
