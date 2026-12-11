import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { obterCredenciais } from "@/lib/credenciais";
import { buscarPagamento, buscarPorReferencia, criarCheckoutCartao, criarPix, type PagamentoMP } from "@/lib/mercadopago-loja";
import { taxaCartao } from "@/lib/regras/cobranca";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Cria a cobrança no Mercado Pago DA LOJA para vendas (produtos) ou um envio (frete) de um comprador.
 * Pix: devolve o id do pagamento (a tela mostra o QR). Cartão: devolve o link do Checkout Pro.
 */
export async function iniciarPagamento(p: {
  lojaId: string; compradorId: string; metodo: "pix" | "cartao"; origem: string;
  vendaIds?: string[]; envioId?: string;
}): Promise<{ pagamentoId: string; link?: string }> {
  const admin = createAdminClient();
  const cred = await obterCredenciais(p.lojaId);
  if (!cred.mp_access_token) throw new Error("Esta loja ainda não configurou o recebimento pelo Mercado Pago.");

  const [{ data: loja }, { data: comprador }, { data: cfg }] = await Promise.all([
    admin.from("lojas").select("nome").eq("id", p.lojaId).single(),
    admin.from("compradores").select("email, telefone").eq("id", p.compradorId).single(),
    admin.from("configuracoes").select("valor").eq("loja_id", p.lojaId).eq("chave", "taxa_cartao_percentual").maybeSingle(),
  ]);

  let itens: { titulo: string; valor: number }[] = [];
  let vendaIds: string[] = [];
  let tipo: "produtos" | "frete" = "produtos";

  if (p.envioId) {
    tipo = "frete";
    const { data: envio } = await admin.from("envios").select("id, valor_frete, status, comprador_id, loja_id").eq("id", p.envioId).single();
    if (!envio || envio.comprador_id !== p.compradorId || envio.loja_id !== p.lojaId) throw new Error("Envio não encontrado.");
    if (envio.status !== "aguardando_pagamento") throw new Error("Este envio já foi pago.");
    itens = [{ titulo: `Frete - ${loja?.nome}`, valor: Number(envio.valor_frete) }];
  } else {
    const { data: vendas } = await admin.from("vendas").select("id, valor, status, produtos(nome)")
      .eq("loja_id", p.lojaId).eq("comprador_id", p.compradorId).in("id", p.vendaIds ?? []).in("status", ["pendente", "atrasado", "reservado"]);
    if (!vendas?.length) throw new Error("Nada para pagar.");
    vendaIds = vendas.map((v) => v.id);
    itens = vendas.map((v) => ({ titulo: (v.produtos as unknown as { nome: string } | null)?.nome ?? "Produto", valor: Number(v.valor) }));
  }

  const subtotal = itens.reduce((s, i) => s + i.valor, 0);
  const taxa = p.metodo === "cartao" ? taxaCartao(subtotal, Number(cfg?.valor ?? 0)) : 0;
  if (taxa > 0) itens.push({ titulo: "Taxa do cartão", valor: taxa });

  const { data: pag, error } = await admin.from("pagamentos").insert({
    loja_id: p.lojaId, comprador_id: p.compradorId, tipo, valor: subtotal + taxa, taxa_cartao: taxa, metodo: p.metodo,
    venda_ids: vendaIds, envio_id: p.envioId ?? null, status: "pendente",
  }).select("id").single();
  if (error) throw new Error(error.message);

  const notificacao = `${p.origem}/api/webhooks/mercadopago/${p.lojaId}`;
  const email = comprador?.email || `cliente${comprador?.telefone?.replace(/\D/g, "") ?? ""}@controlaweb.app`;
  const descricao = `${loja?.nome} - ${tipo === "frete" ? "frete" : `${itens.length - (taxa ? 1 : 0)} item(ns)`}`;

  if (p.metodo === "pix") {
    const mp = await criarPix({ token: cred.mp_access_token, valor: subtotal, descricao, email, referencia: pag.id, notificacao });
    const td = mp.point_of_interaction?.transaction_data;
    await admin.from("pagamentos").update({
      mp_payment_id: String(mp.id), pix_copia_cola: td?.qr_code ?? null, pix_qr_base64: td?.qr_code_base64 ?? null, link_pagamento: td?.ticket_url ?? null,
    }).eq("id", pag.id);
  } else {
    const pref = await criarCheckoutCartao({
      token: cred.mp_access_token, itens, referencia: pag.id, notificacao, email: comprador?.email ?? undefined,
      voltarPara: `${p.origem}/cliente/pagamento/${pag.id}`,
    });
    await admin.from("pagamentos").update({ mp_preference_id: pref.id, link_pagamento: pref.init_point }).eq("id", pag.id);
  }

  if (vendaIds.length) await admin.from("vendas").update({ pagamento_id: pag.id }).in("id", vendaIds);
  if (p.envioId) await admin.from("envios").update({ pagamento_id: pag.id }).eq("id", p.envioId);

  const { data: final } = await admin.from("pagamentos").select("link_pagamento").eq("id", pag.id).single();
  return { pagamentoId: pag.id, link: p.metodo === "cartao" ? final?.link_pagamento ?? undefined : undefined };
}

/** Aplica o resultado de um pagamento do Mercado Pago. Seguro para chamar mais de uma vez (idempotente). */
export async function aplicarPagamentoMP(admin: Admin, lojaId: string, mp: PagamentoMP, aoAprovarFrete?: (envioId: string) => Promise<void>) {
  const ref = mp.external_reference;
  if (!ref || !/^[0-9a-f-]{36}$/i.test(ref)) return "sem referência";
  const { data: pag } = await admin.from("pagamentos").select("id, status, tipo, venda_ids, envio_id, comprador_id").eq("id", ref).eq("loja_id", lojaId).maybeSingle();
  if (!pag) return "pagamento desconhecido";

  if (mp.status === "approved") {
    // Trava: só um processo muda de pendente para aprovado
    const { data: virou } = await admin.from("pagamentos")
      .update({ status: "aprovado", mp_payment_id: String(mp.id), aprovado_em: new Date().toISOString(), metodo: mp.payment_type_id === "bank_transfer" ? "pix" : "cartao" })
      .eq("id", pag.id).neq("status", "aprovado").select("id");
    if (!virou?.length) return "já aprovado";

    if (pag.tipo === "produtos") {
      const { data: vendas } = await admin.from("vendas").update({ status: "pago", pago_em: new Date().toISOString(), pagamento_id: pag.id })
        .in("id", pag.venda_ids).in("status", ["pendente", "atrasado", "reservado"]).select("id");
      const { data: cfg } = await admin.from("configuracoes").select("valor").eq("loja_id", lojaId).eq("chave", "cofre_retencao_dias").maybeSingle();
      const dias = Number(cfg?.valor);
      const expira = Number.isFinite(dias) && dias > 0 ? new Date(Date.now() + dias * 86400_000).toISOString() : null;
      if (vendas?.length) await admin.from("cofre_itens").upsert(vendas.map((v) => ({ venda_id: v.id, expira_em: expira })), { onConflict: "venda_id", ignoreDuplicates: true });
      await admin.from("log_eventos").insert({ loja_id: lojaId, tipo: "pagamento_aprovado", detalhes: { pagamento: pag.id, vendas: vendas?.length ?? 0, mp: mp.id } });
      // Pago depois que a reserva caiu (ou a venda foi cancelada): o lojista precisa resolver (entregar ou devolver)
      if ((vendas?.length ?? 0) < (pag.venda_ids?.length ?? 0)) {
        await admin.from("log_eventos").insert({ loja_id: lojaId, tipo: "pagamento_sem_venda", detalhes: { pagamento: pag.id, esperadas: pag.venda_ids.length, aplicadas: vendas?.length ?? 0, mp: mp.id } });
      }
    } else if (pag.envio_id) {
      await admin.from("envios").update({ status: "pago" }).eq("id", pag.envio_id).eq("status", "aguardando_pagamento");
      await admin.from("log_eventos").insert({ loja_id: lojaId, tipo: "frete_pago", detalhes: { pagamento: pag.id, envio: pag.envio_id } });
      if (aoAprovarFrete) await aoAprovarFrete(pag.envio_id).catch(async (e) =>
        admin.from("log_eventos").insert({ loja_id: lojaId, tipo: "erro_etiqueta", detalhes: { envio: pag.envio_id, erro: (e as Error).message } }));
    }
    return "aprovado";
  }
  if (["rejected", "cancelled", "refunded", "charged_back"].includes(mp.status) && pag.status === "pendente") {
    await admin.from("pagamentos").update({ status: mp.status === "rejected" ? "recusado" : "cancelado" }).eq("id", pag.id);
    return mp.status;
  }
  return `sem mudança (${mp.status})`;
}

/** Busca o pagamento no Mercado Pago pelo id e aplica. Usado pelo webhook. */
export async function processarAvisoMP(lojaId: string, mpId: string, aoAprovarFrete?: (envioId: string) => Promise<void>) {
  const cred = await obterCredenciais(lojaId);
  if (!cred.mp_access_token) return "loja sem token";
  const mp = await buscarPagamento(cred.mp_access_token, mpId);
  return aplicarPagamentoMP(createAdminClient(), lojaId, mp, aoAprovarFrete);
}

/** Confere no Mercado Pago os pagamentos pendentes recentes (caso algum aviso não tenha chegado). */
export async function conferirPendentes(aoAprovarFrete?: (envioId: string) => Promise<void>) {
  const admin = createAdminClient();
  const desde = new Date(Date.now() - 2 * 86400_000).toISOString();
  const ate = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data: pendentes } = await admin.from("pagamentos").select("id, loja_id").eq("status", "pendente").gte("criado_em", desde).lte("criado_em", ate).limit(30);
  let aprovados = 0;
  for (const p of pendentes ?? []) {
    try {
      const cred = await obterCredenciais(p.loja_id);
      if (!cred.mp_access_token) continue;
      const lista = await buscarPorReferencia(cred.mp_access_token, p.id);
      const melhor = lista.find((x) => x.status === "approved") ?? lista[0];
      if (melhor && (await aplicarPagamentoMP(admin, p.loja_id, melhor, aoAprovarFrete)) === "aprovado") aprovados++;
    } catch { /* tenta de novo no próximo minuto */ }
  }
  return aprovados;
}
