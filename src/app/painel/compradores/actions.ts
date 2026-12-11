"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { normalizarTelefone } from "@/lib/regras/cobranca";

export async function banir(f: FormData) {
  const { supabase, loja } = await requireLojista();
  const bruto = String(f.get("telefone") ?? "").trim();
  // aceita telefone digitado ou o identificador interno (lid:...) de quem votou sem telefone visível
  const telefone = bruto.startsWith("lid:") ? bruto : normalizarTelefone(bruto);
  const voltar = String(f.get("voltar") ?? "/painel/compradores?aba=ban");
  if (!telefone) redirect(`${voltar}${voltar.includes("?") ? "&" : "?"}erro=${encodeURIComponent("Telefone inválido.")}`);
  await supabase.from("loja_banidos").upsert({ loja_id: loja.id, telefone, motivo: String(f.get("motivo") ?? "").trim() || null });
  await supabase.from("log_eventos").insert({ loja_id: loja.id, tipo: "banido", detalhes: { telefone } });
  revalidatePath("/painel/compradores");
  redirect(voltar);
}

export async function desbanir(f: FormData) {
  const { supabase, loja } = await requireLojista();
  const telefone = String(f.get("telefone"));
  await supabase.from("loja_banidos").delete().eq("loja_id", loja.id).eq("telefone", telefone);
  await supabase.from("log_eventos").insert({ loja_id: loja.id, tipo: "desbanido", detalhes: { telefone } });
  revalidatePath("/painel/compradores");
  redirect(String(f.get("voltar") ?? "/painel/compradores?aba=ban"));
}
