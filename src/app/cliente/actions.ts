"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCliente } from "@/lib/cliente";
import { iniciarPagamento } from "@/lib/pagamentos";
import { cancelarEnvio, cotarEnvio, criarEnvio, type Endereco } from "@/lib/envios";

async function origem() {
  const h = await headers();
  return `https://${h.get("host")}`;
}

/** Paga as vendas escolhidas de UMA loja (cada loja recebe no próprio Mercado Pago). */
export async function pagar(f: FormData) {
  const { comprador } = await requireCliente();
  const lojaId = String(f.get("loja_id"));
  const metodo = f.get("metodo") === "cartao" ? "cartao" : "pix";
  const vendaIds = f.getAll("venda_id").map(String);
  let destino = "/cliente";
  try {
    const r = await iniciarPagamento({ lojaId, compradorId: comprador.id, metodo, vendaIds, origem: await origem() });
    destino = r.link ?? `/cliente/pagamento/${r.pagamentoId}`;
  } catch (e) {
    destino = `/cliente?erro=${encodeURIComponent((e as Error).message)}`;
  }
  redirect(destino);
}

export async function pagarFrete(f: FormData) {
  const { comprador } = await requireCliente();
  const metodo = f.get("metodo") === "cartao" ? "cartao" : "pix";
  let destino = "/cliente/envios";
  try {
    const r = await iniciarPagamento({ lojaId: String(f.get("loja_id")), compradorId: comprador.id, metodo, envioId: String(f.get("envio_id")), origem: await origem() });
    destino = r.link ?? `/cliente/pagamento/${r.pagamentoId}`;
  } catch (e) {
    destino = `/cliente/envios?erro=${encodeURIComponent((e as Error).message)}`;
  }
  redirect(destino);
}

/** Usado pela tela do Pix para saber se já foi pago. */
export async function statusPagamento(id: string) {
  const { admin, comprador } = await requireCliente();
  const { data } = await admin.from("pagamentos").select("status").eq("id", id).eq("comprador_id", comprador.id).maybeSingle();
  return data?.status ?? "desconhecido";
}

export async function salvarEnderecos(f: FormData) {
  const { admin, comprador } = await requireCliente();
  const lista: Endereco[] = [];
  for (let i = 0; i < 3; i++) {
    const v = (k: string) => String(f.get(`${k}_${i}`) ?? "").trim();
    if (!v("cep")) continue;
    lista.push({ apelido: v("apelido") || `Endereço ${i + 1}`, nome: v("nome"), cep: v("cep").replace(/\D/g, ""), endereco: v("endereco"), numero: v("numero"), complemento: v("complemento"), bairro: v("bairro"), cidade: v("cidade"), uf: v("uf").toUpperCase().slice(0, 2) });
  }
  await admin.from("compradores").update({ enderecos: lista }).eq("id", comprador.id);
  revalidatePath("/cliente/enderecos");
  redirect("/cliente/enderecos?salvo=1");
}

export async function salvarPerfil(f: FormData) {
  const { admin, comprador } = await requireCliente();
  await admin.from("compradores").update({
    nome: String(f.get("nome") ?? "").trim() || null,
    email: String(f.get("email") ?? "").trim().toLowerCase() || null,
    cpf: String(f.get("cpf") ?? "").replace(/\D/g, "") || null,
  }).eq("id", comprador.id);
  revalidatePath("/cliente/perfil");
  redirect("/cliente/perfil?salvo=1");
}

export type ResultadoCotacao = { erro?: string; opcoes?: { id: number; nome: string; preco: number; prazo: number }[]; caixa?: string | null };

export async function cotarFrete(lojaId: string, cofreIds: string[], enderecoIndex: number): Promise<ResultadoCotacao> {
  const { comprador } = await requireCliente();
  const endereco = (comprador.enderecos as Endereco[])[enderecoIndex];
  if (!endereco) return { erro: "Cadastre um endereço primeiro." };
  try {
    const c = await cotarEnvio(lojaId, comprador.id, cofreIds, endereco.cep);
    if (!c.opcoes.length) return { erro: "Nenhuma opção de frete para este endereço." };
    return { opcoes: c.opcoes.map((o) => ({ id: o.id, nome: o.name, preco: o.price, prazo: o.delivery_time })), caixa: c.caixa?.nome ?? null };
  } catch (e) {
    return { erro: (e as Error).message };
  }
}

export async function pedirEnvio(lojaId: string, cofreIds: string[], enderecoIndex: number, servicoId: number): Promise<{ erro?: string }> {
  const { comprador } = await requireCliente();
  const endereco = (comprador.enderecos as Endereco[])[enderecoIndex];
  if (!endereco) return { erro: "Endereço inválido." };
  try {
    await criarEnvio(lojaId, comprador.id, cofreIds, endereco, servicoId);
  } catch (e) {
    return { erro: (e as Error).message };
  }
  redirect("/cliente/envios");
}

export async function cancelarPedidoEnvio(f: FormData) {
  const { comprador } = await requireCliente();
  await cancelarEnvio(String(f.get("envio_id")), comprador.id);
  revalidatePath("/cliente/envios");
}
