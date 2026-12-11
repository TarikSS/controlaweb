import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import * as wa from "@/lib/whatsapp/evolution";
import { conferirPendentes } from "@/lib/pagamentos";
import { gerarEtiqueta } from "@/lib/envios";

// Rotinas de cada minuto, além do motor dos PDVs (chamadas por /api/cron/pdvs).

/** Envia até 5 mensagens da fila no privado, com 6 a 12 segundos entre elas (protege o número). */
export async function processarFila(limiteMs = 80_000) {
  const admin = createAdminClient();
  const inicio = Date.now();
  const { data: itens } = await admin.rpc("reservar_fila_whatsapp", { p_qtd: 5 });
  let enviados = 0;
  const instancias = new Map<string, string | null>();
  for (const m of itens ?? []) {
    if (Date.now() - inicio > limiteMs) {
      await admin.from("fila_whatsapp").update({ status: "pendente" }).eq("id", m.id);
      continue;
    }
    if (!instancias.has(m.loja_id)) {
      const { data: l } = await admin.from("lojas").select("whatsapp_instancia, whatsapp_status").eq("id", m.loja_id).single();
      instancias.set(m.loja_id, l?.whatsapp_status === "conectado" ? l.whatsapp_instancia : null);
    }
    const instancia = instancias.get(m.loja_id);
    if (!instancia) {
      await admin.from("fila_whatsapp").update({ status: "pendente" }).eq("id", m.id); // espera reconectar
      continue;
    }
    try {
      await wa.enviarTexto(instancia, m.destino, m.texto);
      await admin.from("fila_whatsapp").update({ status: "enviado", enviado_em: new Date().toISOString() }).eq("id", m.id);
      enviados++;
    } catch (e) {
      await admin.from("fila_whatsapp").update({ status: "erro", erro: (e as Error).message.slice(0, 300) }).eq("id", m.id);
    }
    await wa.pausa(6000, 12000);
  }
  return enviados;
}

/** Libera reservas do catálogo não pagas em 15 minutos (o produto volta a ficar disponível). */
export async function liberarReservas() {
  const admin = createAdminClient();
  const limite = new Date(Date.now() - 15 * 60_000).toISOString();
  const { data } = await admin.from("vendas").delete().eq("status", "reservado").lt("criado_em", limite).select("id");
  return data?.length ?? 0;
}

export async function rotinasDoMinuto() {
  const admin = createAdminClient();
  const r: Record<string, number | string> = {};
  try { r.atrasados = (await admin.rpc("marcar_atrasados")).data ?? 0; } catch (e) { r.atrasados = (e as Error).message; }
  try { r.reservasLiberadas = await liberarReservas(); } catch (e) { r.reservasLiberadas = (e as Error).message; }
  try { r.pagamentosConferidos = await conferirPendentes(gerarEtiqueta); } catch (e) { r.pagamentosConferidos = (e as Error).message; }
  try { r.mensagens = await processarFila(); } catch (e) { r.mensagens = (e as Error).message; }
  return r;
}
