import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";

// Página PÚBLICA de arremates de um PDV (link enviado no grupo ao encerrar).
// Mostra só o primeiro nome e os 4 últimos dígitos do telefone de quem levou.
export default async function ResultadosPage({ params }: PageProps<"/resultados/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = createAdminClient();

  const { data: pdv } = await admin.from("pdvs").select("id, nome, tipo, status, encerrado_em, prazo_pagamento, lojas(nome)").eq("id", id).single();
  if (!pdv || pdv.status === "preparacao" || pdv.status === "arquivado") notFound();

  const { data: itens } = await admin.from("pdv_itens")
    .select("id, ordem, status, produtos(nome, fotos), vendas(valor, status, compradores(nome, telefone))")
    .eq("pdv_id", id).order("ordem");

  const loja = (pdv.lojas as unknown as { nome: string } | null)?.nome;
  const quem = (c: { nome: string | null; telefone: string } | null) => {
    if (!c) return "—";
    const primeiro = c.nome?.trim().split(/\s+/)[0] ?? "Cliente";
    const final = /^\d+$/.test(c.telefone) ? ` (final ${c.telefone.slice(-4)})` : "";
    return `${primeiro}${final}`;
  };

  return (
    <main className="mx-auto max-w-2xl space-y-5 p-6">
      <div>
        <p className="text-sm text-zinc-500">{loja}</p>
        <h1 className="text-2xl font-semibold">{pdv.nome}</h1>
        <p className="text-sm text-zinc-500">
          {pdv.status === "execucao" ? "Em andamento: os vencedores aparecem quando encerrar." : `Encerrado ${dataHoraBR(pdv.encerrado_em)}`}
          {pdv.prazo_pagamento && pdv.status !== "execucao" && ` · pagamento até ${dataHoraBR(pdv.prazo_pagamento)}`}
        </p>
      </div>
      {pdv.status !== "execucao" && (
        <Link href="/entrar" className="botao w-full">Arrematou? Entre com seu WhatsApp para pagar</Link>
      )}
      <ul className="space-y-2">
        {(itens ?? []).filter((i) => pdv.status === "execucao" || i.status === "vendido").map((i) => {
          const p = i.produtos as unknown as { nome: string; fotos: string[] } | null;
          const vs = ((i.vendas ?? []) as unknown as { valor: number; status: string; compradores: { nome: string | null; telefone: string } | null }[]).filter((v) => v.status !== "nao_efetuado");
          return (
            <li key={i.id} className="cartao flex items-center gap-3 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p?.fotos?.[0] && <img src={p.fotos[0]} alt="" className="h-16 w-16 rounded-lg object-cover" />}
              <div className="flex-1 text-sm">
                <p className="font-medium">#{i.ordem} {p?.nome}</p>
                {vs.map((v, k) => <p key={k} className="text-zinc-600">{quem(v.compradores)} · <b>{reais(Number(v.valor))}</b></p>)}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
