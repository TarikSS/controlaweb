"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireLojista } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import * as wa from "@/lib/whatsapp/evolution";
import { arredondarParaCima, formatarReais, opcoesLeilao, rotulosEnquete, type Faixa } from "@/lib/regras/enquete";

async function instanciaDaLoja(criarSeFaltar = false) {
  const ctx = await requireLojista();
  const admin = createAdminClient();
  const { data } = await admin.from("lojas").select("whatsapp_instancia").eq("id", ctx.loja.id).single();
  let instancia = data?.whatsapp_instancia ?? null;
  if (!instancia && criarSeFaltar) {
    if (!ctx.podeConfigurar) throw new Error("Apenas o dono da loja conecta o WhatsApp.");
    instancia = wa.nomeInstancia(ctx.loja.slug);
    const host = (await headers()).get("host");
    const webhook = `https://${host}/api/webhooks/whatsapp/${ctx.loja.id}?token=${process.env.WHATSAPP_WEBHOOK_TOKEN}`;
    await wa.criarInstancia(instancia, webhook);
    await admin.from("lojas").update({ whatsapp_instancia: instancia }).eq("id", ctx.loja.id);
  }
  return { ...ctx, admin, instancia };
}

export type EstadoConexao = { estado: "conectado" | "conectando" | "desconectado"; qr: string | null; erro?: string };

/** Cria a instância (se preciso) e devolve o QR Code ou o estado atual. */
export async function conectar(): Promise<EstadoConexao> {
  try {
    const { admin, loja, instancia } = await instanciaDaLoja(true);
    const estado = await wa.estado(instancia!);
    if (estado === "conectado") {
      await admin.from("lojas").update({ whatsapp_status: "conectado", whatsapp_atualizado_em: new Date().toISOString() }).eq("id", loja.id);
      return { estado, qr: null };
    }
    return { estado: "conectando", qr: await wa.qrCode(instancia!) };
  } catch (e) {
    return { estado: "desconectado", qr: null, erro: (e as Error).message };
  }
}

/** Consultado a cada poucos segundos enquanto o QR está na tela. */
export async function verificarConexao(): Promise<EstadoConexao> {
  const { admin, loja, instancia } = await instanciaDaLoja();
  if (!instancia) return { estado: "desconectado", qr: null };
  const estado = await wa.estado(instancia);
  await admin.from("lojas").update({ whatsapp_status: estado, whatsapp_atualizado_em: new Date().toISOString() }).eq("id", loja.id);
  return { estado, qr: null };
}

export async function desconectarWhatsapp() {
  const { admin, loja, instancia, podeConfigurar } = await instanciaDaLoja();
  if (!podeConfigurar || !instancia) return;
  await wa.desconectar(instancia);
  await admin.from("lojas").update({ whatsapp_status: "desconectado", whatsapp_atualizado_em: new Date().toISOString() }).eq("id", loja.id);
  revalidatePath("/painel/whatsapp");
}

export async function buscarGrupos(): Promise<{ grupos: wa.Grupo[]; erro?: string }> {
  try {
    const { instancia } = await instanciaDaLoja();
    if (!instancia) return { grupos: [], erro: "Conecte o WhatsApp primeiro." };
    const grupos = await wa.listarGrupos(instancia);
    return { grupos: grupos.sort((a, b) => a.subject.localeCompare(b.subject)) };
  } catch (e) {
    return { grupos: [], erro: (e as Error).message };
  }
}

export async function registrarGrupo(jid: string, nome: string) {
  const { supabase, loja } = await requireLojista();
  if (!jid.endsWith("@g.us")) return;
  await supabase.from("grupos_whatsapp").upsert({ loja_id: loja.id, jid_grupo: jid, nome, apelido: nome, ativo: true }, { onConflict: "loja_id,jid_grupo" });
  revalidatePath("/painel/whatsapp");
}

export async function salvarApelido(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  await supabase.from("grupos_whatsapp").update({ apelido: String(formData.get("apelido") ?? "").trim() || null }).eq("loja_id", loja.id).eq("id", String(formData.get("id")));
  revalidatePath("/painel/whatsapp");
}

export async function removerGrupo(formData: FormData) {
  const { supabase, loja } = await requireLojista();
  await supabase.from("grupos_whatsapp").update({ ativo: false }).eq("loja_id", loja.id).eq("id", String(formData.get("id")));
  revalidatePath("/painel/whatsapp");
}

export type ResultadoTeste = { ok?: string; erro?: string };

/** Envia foto + legenda + enquete de UM produto para um grupo, como num PDV de verdade. */
export async function enviarTeste(_: ResultadoTeste, formData: FormData): Promise<ResultadoTeste> {
  try {
    const { supabase, loja, admin, instancia } = await instanciaDaLoja();
    if (!instancia) return { erro: "Conecte o WhatsApp primeiro." };
    const tipo = formData.get("tipo") === "venda_direta" ? "venda_direta" : "leilao";

    const [{ data: grupo }, { data: produto }, { data: faixasRaw }] = await Promise.all([
      supabase.from("grupos_whatsapp").select("jid_grupo, apelido").eq("loja_id", loja.id).eq("id", String(formData.get("grupo_id"))).single(),
      supabase.from("produtos").select("nome, descricao, fotos, valor_venda").eq("loja_id", loja.id).eq("id", String(formData.get("produto_id"))).single(),
      supabase.from("faixas_enquete").select("ate_valor, percentuais").eq("loja_id", loja.id),
    ]);
    if (!grupo || !produto) return { erro: "Escolha o grupo e o produto." };
    if (!produto.fotos?.[0]) return { erro: "Este produto não tem foto." };

    const faixas: Faixa[] = (faixasRaw ?? []).map((f) => ({ ate_valor: f.ate_valor === null ? null : Number(f.ate_valor), percentuais: f.percentuais.map(Number) }));
    const preco = Number(produto.valor_venda);
    const opcoes = rotulosEnquete(tipo, preco, faixas);
    const valores = tipo === "venda_direta" ? [arredondarParaCima(preco), null] : opcoesLeilao(preco, faixas);

    const legenda = `*${produto.nome}*${produto.descricao ? `\n\n${produto.descricao}` : ""}`;
    await wa.enviarImagem(instancia, grupo.jid_grupo, produto.fotos[0], legenda);
    await wa.pausa(1500, 2500);
    const titulo = tipo === "leilao" ? `🔨 ${produto.nome} — dê seu lance` : `🛒 ${produto.nome} — ${formatarReais(arredondarParaCima(preco))}`;
    const mensagemId = await wa.enviarEnquete(instancia, grupo.jid_grupo, titulo, opcoes);

    await admin.from("enquetes").insert({ loja_id: loja.id, grupo_jid: grupo.jid_grupo, mensagem_id: mensagemId, titulo, opcoes, valores });
    await admin.from("log_eventos").insert({ loja_id: loja.id, tipo: "teste_enquete", detalhes: { grupo: grupo.apelido, produto: produto.nome, mensagemId } });
    revalidatePath("/painel/whatsapp");
    return { ok: `Enviado para ${grupo.apelido ?? "o grupo"}. Vote pelo celular e clique em "Atualizar" para ver os votos chegando.` };
  } catch (e) {
    return { erro: (e as Error).message };
  }
}

/** Aviso no grupo (ex.: "leilão começa às 20h"), com opção de marcar todos os participantes. */
export async function avisarGrupo(_: ResultadoTeste, formData: FormData): Promise<ResultadoTeste> {
  try {
    const { supabase, loja, admin, instancia } = await instanciaDaLoja();
    if (!instancia) return { erro: "Conecte o WhatsApp primeiro." };
    const texto = String(formData.get("texto") ?? "").trim();
    if (!texto) return { erro: "Escreva a mensagem." };
    const ids = formData.getAll("grupo_id").map(String);
    const { data: grupos } = await supabase.from("grupos_whatsapp").select("jid_grupo, apelido, nome").eq("loja_id", loja.id).in("id", ids);
    if (!grupos?.length) return { erro: "Escolha pelo menos um grupo." };
    const mencionarTodos = formData.get("todos") === "on";
    for (const [i, g] of grupos.entries()) {
      if (i > 0) await wa.pausa(4000, 8000);
      await wa.enviarTexto(instancia, g.jid_grupo, texto, { mencionarTodos });
    }
    await admin.from("log_eventos").insert({ loja_id: loja.id, tipo: "aviso_grupo", detalhes: { grupos: grupos.map((g) => g.apelido ?? g.nome), mencionarTodos, texto: texto.slice(0, 200) } });
    return { ok: `Aviso enviado para ${grupos.length} grupo(s).` };
  } catch (e) {
    return { erro: (e as Error).message };
  }
}
