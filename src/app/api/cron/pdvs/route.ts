import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { processarPdvs } from "@/lib/pdv/motor";
import { rotinasDoMinuto } from "@/lib/rotinas";

// Chamado a cada minuto pelo pg_cron do Supabase (0008_agendamento.sql): PDVs, fila de mensagens, atrasados,
// conferência de pagamentos e liberação de reservas do catálogo.
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const esperado = process.env.CRON_TOKEN ?? "";
  if (!esperado || token.length !== esperado.length || !timingSafeEqual(Buffer.from(token), Buffer.from(esperado))) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  // PDVs e rotinas (fila de mensagens, atrasados, pagamentos, reservas) rodam em paralelo
  const [pdvs, rotinas] = await Promise.all([
    processarPdvs(request.nextUrl.origin).catch((e) => [`erro: ${(e as Error).message}`]),
    rotinasDoMinuto(),
  ]);
  return NextResponse.json({ ok: true, pdvs, rotinas });
}
