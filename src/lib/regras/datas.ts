// Datas no horário de Brasília (UTC-3, sem horário de verão desde 2019).

/** "2026-12-10T22:00" (campo datetime-local do navegador) -> Date, interpretando como horário de Brasília. */
export function dataLocalBR(texto: FormDataEntryValue | string | null): Date | null {
  const s = String(texto ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const d = new Date(`${s}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date -> "2026-12-10T22:00" no horário de Brasília (para preencher datetime-local). */
export function paraCampoLocal(d: Date | string | null | undefined): string {
  if (!d) return "";
  const br = new Date(new Date(d).getTime() - 3 * 3600_000);
  return br.toISOString().slice(0, 16);
}

/** "10/12 às 22:00" no horário de Brasília. */
export function dataHoraBR(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const x = new Date(d);
  const data = x.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
  const hora = x.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  return `${data} às ${hora}`;
}
