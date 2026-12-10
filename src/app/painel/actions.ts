"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_LOJA, requireLojista } from "@/lib/auth";

export async function trocarLoja(formData: FormData) {
  await requireLojista();
  (await cookies()).set(COOKIE_LOJA, String(formData.get("loja_id")), { httpOnly: true, sameSite: "lax", path: "/" });
  // requireLojista da próxima página confere se o usuário realmente tem acesso a essa loja
  redirect("/painel");
}
