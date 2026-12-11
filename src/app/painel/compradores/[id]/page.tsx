import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";
import { banir, desbanir } from "../actions";

const STATUS: Record<string, string> = { reservado: "Reservado", pendente: "A pagar", atrasado: "Atrasado", pago: "Pago", nao_efetuado: "Não pagou" };

export default async function CompradorPage({ params }: PageProps<"/painel/compradores/[id]">) {
  const { id } = await params;
  const { supabase, loja } = await requireLojista();
  const [{ data: comprador }, { data: vendas }, { data: envios }] = await Promise.all([
    supabase.from("compradores").select("id, nome, telefone, email, enderecos, criado_em").eq("id", id).maybeSingle(),
    supabase.from("vendas").select("id, valor, status, criado_em, pago_em, origem, produtos(nome), pdv_itens(ordem, pdvs(nome))").eq("loja_id", loja.id).eq("comprador_id", id).order("criado_em", { ascending: false }).limit(500),
    supabase.from("envios").select("id, status, codigo_rastreio, valor_frete, criado_em").eq("loja_id", loja.id).eq("comprador_id", id).order("criado_em", { ascending: false }).limit(50),
  ]);
  if (!comprador || !vendas?.length) notFound();
  const { data: ban } = await supabase.from("loja_banidos").select("motivo").eq("loja_id", loja.id).eq("telefone", comprador.telefone).maybeSingle();
  const validas = vendas.filter((v) => v.status !== "nao_efetuado" && v.status !== "reservado");
  const voltar = `/painel/compradores/${id}`;
  const temTel = /^\d+$/.test(comprador.telefone);

  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/painel/compradores" className="text-sm text-zinc-500">← Compradores</Link>
      <div className="cartao space-y-2 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{comprador.nome ?? "Sem nome"}</h1>
            <p className="text-sm text-zinc-500">
              {temTel ? <a className="text-emerald-700 underline" href={`https://wa.me/${comprador.telefone}`} target="_blank" rel="noreferrer">+{comprador.telefone}</a> : "Telefone oculto pelo WhatsApp (só aparece quando ele entrar na área do cliente)"}
              {comprador.email && ` · ${comprador.email}`}
            </p>
          </div>
          {ban ? (
            <form action={desbanir}><input type="hidden" name="telefone" value={comprador.telefone} /><input type="hidden" name="voltar" value={voltar} /><button className="botao-sec">Tirar da Ban List</button></form>
          ) : (
            <form action={banir}><input type="hidden" name="telefone" value={comprador.telefone} /><input type="hidden" name="voltar" value={voltar} /><button className="botao-perigo">Banir</button></form>
          )}
        </div>
        {ban && <p className="rounded bg-red-50 p-2 text-sm text-red-700">Banido nesta loja{ban.motivo ? `: ${ban.motivo}` : ""}.</p>}
        <div className="grid grid-cols-3 gap-3 pt-2 text-sm">
          <div><p className="text-xs text-zinc-500">Comprou</p><p className="font-semibold">{reais(validas.reduce((s, v) => s + Number(v.valor), 0))}</p></div>
          <div><p className="text-xs text-zinc-500">Itens</p><p className="font-semibold">{validas.length}</p></div>
          <div><p className="text-xs text-zinc-500">Não pagou</p><p className="font-semibold">{vendas.filter((v) => v.status === "nao_efetuado").length}</p></div>
        </div>
      </div>

      <section className="cartao p-4">
        <h2 className="mb-2 font-semibold">Compras</h2>
        <ul className="divide-y text-sm">
          {vendas.map((v) => {
            const item = v.pdv_itens as unknown as { ordem: number; pdvs: { nome: string } | null } | null;
            return (
              <li key={v.id} className="flex items-center justify-between gap-3 py-2">
                <span>{(v.produtos as unknown as { nome: string } | null)?.nome}<span className="block text-xs text-zinc-400">{v.origem === "catalogo" ? "Catálogo" : `${item?.pdvs?.nome ?? "PDV"} #${item?.ordem ?? ""}`} · {dataHoraBR(v.criado_em)}</span></span>
                <span className="text-right">{reais(Number(v.valor))}<span className={`block text-xs ${v.status === "atrasado" || v.status === "nao_efetuado" ? "text-red-600" : "text-zinc-400"}`}>{STATUS[v.status]}</span></span>
              </li>
            );
          })}
        </ul>
      </section>

      {!!envios?.length && (
        <section className="cartao p-4">
          <h2 className="mb-2 font-semibold">Envios</h2>
          <ul className="divide-y text-sm">
            {envios.map((e) => (
              <li key={e.id} className="flex justify-between py-2"><span>{dataHoraBR(e.criado_em)} · {e.status.replace("_", " ")}{e.codigo_rastreio && <span className="ml-1 font-mono text-xs">{e.codigo_rastreio}</span>}</span><span>{reais(Number(e.valor_frete))}</span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
