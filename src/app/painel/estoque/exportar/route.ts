import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Exporta o estoque filtrado em CSV (abre no Excel e no Google Sheets).
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Não autorizado", { status: 401 });

  const sp = request.nextUrl.searchParams;
  let consulta = supabase
    .from("produtos_saldo")
    .select("codigo, nome, descricao, valor, valor_venda, quantidade, disponivel, peso_g, altura_cm, largura_cm, comprimento_cm, vinculado_em, fotos, categorias(nome)")
    .eq("ativo", sp.get("mostrar") !== "inativos")
    .order("posicao");
  if (sp.get("categoria")) consulta = consulta.eq("categoria_id", sp.get("categoria")!);
  if (sp.get("busca")) consulta = consulta.ilike("nome", `%${sp.get("busca")}%`);

  const { data, error } = await consulta;
  if (error) return new NextResponse(error.message, { status: 500 });

  const cab = ["Código", "Categoria", "Nome", "Descrição", "Valor", "Valor p/ venda", "Quantidade", "Disponível", "Peso (g)", "Altura", "Largura", "Comprimento", "Vinculado em", "Foto"];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const num = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(".", ","));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const linhas = (data ?? []).map((p: any) =>
    [p.codigo, esc(p.categorias?.nome), esc(p.nome), esc(p.descricao), num(p.valor), num(p.valor_venda), p.quantidade, p.disponivel,
     p.peso_g ?? "", num(p.altura_cm), num(p.largura_cm), num(p.comprimento_cm), esc(p.vinculado_em), esc(p.fotos?.[0])].join(";"),
  );
  // BOM + ponto e vírgula: o Excel em português abre com acentos e colunas certas
  const csv = "﻿" + [cab.join(";"), ...linhas].join("\r\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="estoque-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
