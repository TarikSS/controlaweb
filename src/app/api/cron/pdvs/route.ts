import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { processarPdvs } from "@/lib/pdv/motor";

// Chamado a cada minuto pelo pg_cron do Supabase (0008_agendamento.sql).
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const esperado = process.env.CRON_TOKEN ?? "";
  if (!esperado || token.length !== esperado.length || !timingSafeEqual(Buffer.from(token), Buffer.from(esperado))) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }
  const resumo = await processarPdvs(request.nextUrl.origin);
  return NextResponse.json({ ok: true, resumo });
}
