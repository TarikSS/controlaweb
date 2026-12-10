export function reais(valor: number | null | undefined): string {
  return (valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Converte "1.234,56" ou "1234.56" em número. Vazio = null. */
export function numeroBR(texto: FormDataEntryValue | null): number | null {
  if (texto === null) return null;
  const s = String(texto).trim();
  if (!s) return null;
  const normalizado = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(normalizado);
  return Number.isFinite(n) ? n : null;
}

export function inteiro(texto: FormDataEntryValue | null): number | null {
  const n = numeroBR(texto);
  return n === null ? null : Math.round(n);
}
