import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { extrairVoto, indiceDaEscolha, telefoneDoJid } from "@/lib/whatsapp/votos";

// Avisos da Evolution API para a loja. URL: /api/webhooks/whatsapp/<loja_id>?token=<WHATSAPP_WEBHOOK_TOKEN>
export async function POST(request: NextRequest, { params }: RouteContext<"/api/webhooks/whatsapp/[lojaId]">) {
  const { lojaId } = await params;
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const esperado = process.env.WHATSAPP_WEBHOOK_TOKEN ?? "";
  if (!esperado || token.length !== esperado.length || !timingSafeEqual(Buffer.from(token), Buffer.from(esperado))) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }

  const payload = await request.json().catch(() => null);
  if (!payload) return NextResponse.json({ ignorado: true });
  const evento = String(payload.event ?? "").toLowerCase().replace(/_/g, ".");
  const admin = createAdminClient();

  // 1) Conexão
  if (evento === "connection.update") {
    const s = payload.data?.state;
    const status = s === "open" ? "conectado" : s === "connecting" ? "conectando" : "desconectado";
    const numero = telefoneDoJid(payload.sender ?? payload.data?.wuid ?? null);
    await admin.from("lojas").update({ whatsapp_status: status, ...(numero ? { whatsapp_numero: numero } : {}), whatsapp_atualizado_em: new Date().toISOString() }).eq("id", lojaId);
    await registrar(admin, lojaId, evento, `conexão: ${status}`, payload);
    return NextResponse.json({ ok: true });
  }
  if (evento === "qrcode.updated") return NextResponse.json({ ok: true }); // a tela busca o QR direto; não precisa guardar

  // 2) Voto em enquete
  const voto = extrairVoto(payload);
  if (voto) {
    const { data: enquete } = await admin.from("enquetes").select("id, pdv_item_id, opcoes, valores").eq("loja_id", lojaId).eq("mensagem_id", voto.enqueteMensagemId).maybeSingle();
    const quem = voto.telefone ?? voto.lid ?? "desconhecido";
    if (!enquete) {
      await registrar(admin, lojaId, evento, `voto em enquete desconhecida (${voto.enqueteMensagemId})`, payload);
      return NextResponse.json({ ignorado: "enquete desconhecida" });
    }
    const indice = indiceDaEscolha(voto.escolhas, enquete.opcoes);
    const valores = enquete.valores as (number | null)[];

    // Escolha anterior da mesma pessoa deixa de valer; a nova entra com a hora da troca
    await admin.from("votos").update({ ativo: false }).eq("enquete_id", enquete.id).eq("telefone", quem).eq("ativo", true);
    await admin.from("votos").insert({
      enquete_id: enquete.id,
      pdv_item_id: enquete.pdv_item_id,
      telefone: quem,
      lid: voto.lid,
      nome_whatsapp: voto.nome,
      opcao_index: indice,
      valor: indice === null ? null : valores?.[indice] ?? null,
      votado_em: voto.votadoEm.toISOString(),
      ativo: true,
    });
    const resumo = `voto de ${voto.nome ?? quem} (${voto.telefone ? "telefone" : voto.lid ? "LID" : "sem identificação"}): ${indice === null ? (voto.escolhas.length ? `não reconhecido "${voto.escolhas[0]}"` : "retirado") : enquete.opcoes[indice]}`;
    await registrar(admin, lojaId, evento, resumo, payload);
    return NextResponse.json({ ok: true });
  }

  // 3) Comando "!registrar" enviado pelo próprio número da loja dentro de um grupo
  const d = payload.data ?? {};
  const texto = d.message?.conversation ?? d.message?.extendedTextMessage?.text ?? "";
  const jid: string = d.key?.remoteJid ?? "";
  if (evento === "messages.upsert" && d.key?.fromMe && jid.endsWith("@g.us") && /^!registrar\b/i.test(String(texto).trim())) {
    const apelido = String(texto).trim().slice("!registrar".length).trim() || null;
    await admin.from("grupos_whatsapp").upsert({ loja_id: lojaId, jid_grupo: jid, apelido, ativo: true }, { onConflict: "loja_id,jid_grupo" });
    await registrar(admin, lojaId, evento, `grupo registrado por comando: ${jid}`, payload);
    return NextResponse.json({ ok: true });
  }

  // Demais avisos: guarda só os ligados a enquetes, para diagnóstico (evita encher o banco com conversas)
  if (JSON.stringify(payload).includes("poll")) await registrar(admin, lojaId, evento, "aviso de enquete não reconhecido", payload);
  return NextResponse.json({ ignorado: true });
}

async function registrar(admin: ReturnType<typeof createAdminClient>, lojaId: string, evento: string, resumo: string, payload: unknown) {
  await admin.from("whatsapp_eventos").insert({ loja_id: lojaId, evento, resumo, payload });
}
