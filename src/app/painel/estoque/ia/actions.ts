"use server";

import { revalidatePath } from "next/cache";
import { requireLojista } from "@/lib/auth";
import { descreverProduto } from "@/lib/ia/descrever";
import { obterCredenciais } from "@/lib/credenciais";

export type Rascunho = {
  foto: string;
  nome: string;
  descricao: string;
  categoria_id: string;
  atributos: { chave: string; valor: string }[];
  confianca: "alta" | "media" | "baixa";
  observacao: string;
};

function fotoDaLoja(url: string, lojaId: string) {
  return url.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/produtos/${lojaId}/`);
}

/** Manda a foto (já no Storage) para o Claude e devolve a sugestão de cadastro. */
export async function analisarFoto(url: string): Promise<{ ok: true; rascunho: Rascunho } | { ok: false; erro: string }> {
  const { supabase, loja } = await requireLojista();
  // Só fotos da pasta desta loja: impede usar a IA da plataforma com imagens de fora
  if (!fotoDaLoja(url, loja.id)) return { ok: false, erro: "Foto inválida." };

  const [{ data: categorias }, { data: config }, cred] = await Promise.all([
    supabase.from("categorias").select("id, nome").eq("loja_id", loja.id).order("ordem"),
    supabase.from("configuracoes").select("valor").eq("loja_id", loja.id).eq("chave", "ia_instrucoes").maybeSingle(),
    obterCredenciais(loja.id),
  ]);

  try {
    const s = await descreverProduto({
      urlFoto: url,
      categorias: (categorias ?? []).map((c) => c.nome),
      instrucoesLoja: typeof config?.valor === "string" ? config.valor : null,
      apiKeyLoja: cred.claude_api_key,
      modeloLoja: cred.claude_modelo,
    });
    const categoria = (categorias ?? []).find((c) => c.nome.toLowerCase() === s.categoria.trim().toLowerCase());
    return {
      ok: true,
      rascunho: { foto: url, nome: s.nome, descricao: s.descricao, categoria_id: categoria?.id ?? "", atributos: s.atributos, confianca: s.confianca, observacao: s.observacao },
    };
  } catch (e) {
    console.error("analisarFoto", e);
    const msg = (e as Error).message;
    if (/401|authentication|invalid x-api-key/i.test(msg)) return { ok: false, erro: "Chave do Claude inválida. Confira em Integrações (APIs)." };
    if (/credit|billing|402/i.test(msg)) return { ok: false, erro: "Sem crédito na conta do Claude. Adicione em console.anthropic.com → Billing." };
    return { ok: false, erro: msg };
  }
}

export type DadosNovoProduto = {
  foto: string;
  nome: string;
  descricao: string;
  categoria_id: string;
  atributos: { chave: string; valor: string }[];
  valor: number;
  quantidade: number;
  peso_g: number | null;
};

/** Cria o produto a partir do rascunho revisado pelo lojista. */
export async function criarProduto(d: DadosNovoProduto): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  const { supabase, loja } = await requireLojista();
  if (!d.nome.trim()) return { ok: false, erro: "Informe o nome." };
  if (!fotoDaLoja(d.foto, loja.id)) return { ok: false, erro: "Foto inválida." };
  if (d.categoria_id) {
    const { data: cat } = await supabase.from("categorias").select("id").eq("loja_id", loja.id).eq("id", d.categoria_id).maybeSingle();
    if (!cat) return { ok: false, erro: "Categoria inválida." };
  }

  const atributos = Object.fromEntries(d.atributos.filter((a) => a.chave.trim() && a.valor.trim()).map((a) => [a.chave.trim(), a.valor.trim()]));
  const { data, error } = await supabase
    .from("produtos")
    .insert({
      loja_id: loja.id,
      nome: d.nome.trim(),
      descricao: d.descricao.trim() || null,
      categoria_id: d.categoria_id || null,
      atributos,
      fotos: [d.foto],
      valor: d.valor,
      valor_venda: d.valor,
      quantidade: Math.max(0, Math.round(d.quantidade)),
      peso_g: d.peso_g,
    })
    .select("id")
    .single();
  if (error) return { ok: false, erro: error.message };
  revalidatePath("/painel/estoque");
  return { ok: true, id: data.id };
}
