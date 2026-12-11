import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { Dica } from "@/components/Dica";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";
import { banir, desbanir } from "./actions";

type Venda = { valor: number; status: string; criado_em: string; comprador_id: string; compradores: { nome: string | null; telefone: string } | null };

const mostrarTel = (t: string) => (/^\d+$/.test(t) ? `+${t}` : "telefone oculto");

export default async function CompradoresPage({ searchParams }: PageProps<"/painel/compradores">) {
  const sp = await searchParams;
  const aba = sp.aba === "ban" ? "ban" : "lista";
  const busca = typeof sp.busca === "string" ? sp.busca.trim().toLowerCase() : "";
  const { supabase, loja } = await requireLojista();

  const { data: banidos } = await supabase.from("loja_banidos").select("telefone, motivo, criado_em").eq("loja_id", loja.id).order("criado_em", { ascending: false });
  const banSet = new Set((banidos ?? []).map((b) => b.telefone));

  let lista: { id: string; nome: string; tel: string; total: number; pago: number; aberto: number; atrasados: number; naoEfetuado: number; itens: number; ultima: string }[] = [];
  if (aba === "lista") {
    const { data } = await supabase.from("vendas").select("valor, status, criado_em, comprador_id, compradores(nome, telefone)")
      .eq("loja_id", loja.id).neq("status", "reservado").order("criado_em", { ascending: false }).limit(5000);
    const mapa = new Map<string, (typeof lista)[number]>();
    for (const v of (data ?? []) as unknown as Venda[]) {
      let c = mapa.get(v.comprador_id);
      if (!c) { c = { id: v.comprador_id, nome: v.compradores?.nome ?? "Sem nome", tel: v.compradores?.telefone ?? "", total: 0, pago: 0, aberto: 0, atrasados: 0, naoEfetuado: 0, itens: 0, ultima: v.criado_em }; mapa.set(v.comprador_id, c); }
      const valor = Number(v.valor);
      if (v.status === "nao_efetuado") { c.naoEfetuado++; continue; }
      c.itens++; c.total += valor;
      if (v.status === "pago") c.pago += valor; else c.aberto += valor;
      if (v.status === "atrasado") c.atrasados++;
    }
    lista = [...mapa.values()].filter((c) => !busca || c.nome.toLowerCase().includes(busca) || c.tel.includes(busca.replace(/\D/g, "") || "§"))
      .sort((a, b) => b.total - a.total);
  }

  return (
    <div className="max-w-5xl space-y-5">
      <h1 className="text-2xl font-semibold">Compradores</h1>
      <Dica titulo="Compradores e Ban List">
        <ul>
          <li>Todo mundo que já comprou na loja, do que mais comprou para o que menos comprou. Clique para ver o histórico.</li>
          <li><b>Não pagou</b> conta quantas vezes a venda foi cancelada por falta de pagamento: bom sinal de quem merece atenção.</li>
          <li><b>Ban List</b>: os votos de quem está banido são ignorados em todos os PDVs e essa pessoa não compra no catálogo. Vale só para a sua loja.</li>
        </ul>
      </Dica>
      {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{String(sp.erro)}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b">
        <div className="flex gap-1">
          <Link href="/painel/compradores" className={`-mb-px border-b-2 px-4 py-2 text-sm ${aba === "lista" ? "border-emerald-600 font-medium text-emerald-700" : "border-transparent text-zinc-500"}`}>Compradores</Link>
          <Link href="/painel/compradores?aba=ban" className={`-mb-px border-b-2 px-4 py-2 text-sm ${aba === "ban" ? "border-emerald-600 font-medium text-emerald-700" : "border-transparent text-zinc-500"}`}>Ban List ({banidos?.length ?? 0})</Link>
        </div>
        {aba === "lista" && <form className="pb-2"><input className="campo w-56 py-1.5" name="busca" placeholder="Nome ou telefone" defaultValue={busca} /></form>}
      </div>

      {aba === "lista" ? (
        <div className="cartao overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-zinc-500">
              <tr><th className="p-3">Comprador</th><th className="p-3 text-right">Itens</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Em aberto</th><th className="p-3 text-right">Não pagou</th><th className="p-3">Última compra</th></tr>
            </thead>
            <tbody className="divide-y">
              {lista.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50">
                  <td className="p-3">
                    <Link href={`/painel/compradores/${c.id}`} className="font-medium text-emerald-700">{c.nome}</Link>
                    {banSet.has(c.tel) && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-700">banido</span>}
                    <span className="block text-xs text-zinc-400">{mostrarTel(c.tel)}</span>
                  </td>
                  <td className="p-3 text-right">{c.itens}</td>
                  <td className="p-3 text-right">{reais(c.total)}</td>
                  <td className={`p-3 text-right ${c.atrasados ? "text-red-600" : ""}`}>{c.aberto ? reais(c.aberto) : "—"}{c.atrasados ? ` (${c.atrasados} atras.)` : ""}</td>
                  <td className={`p-3 text-right ${c.naoEfetuado ? "text-red-600" : "text-zinc-400"}`}>{c.naoEfetuado || "—"}</td>
                  <td className="p-3 text-xs text-zinc-500">{dataHoraBR(c.ultima)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!lista.length && <p className="p-8 text-center text-sm text-zinc-500">Nenhum comprador ainda.</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <form action={banir} className="cartao flex flex-wrap items-end gap-3 p-4">
            <div className="flex-1"><label className="rotulo">Telefone (com DDD)</label><input className="campo" name="telefone" inputMode="tel" placeholder="(43) 99999-9999" required /></div>
            <div className="flex-1"><label className="rotulo">Motivo (só você vê)</label><input className="campo" name="motivo" placeholder="Ex.: não pagou 3 vezes" /></div>
            <button className="botao-perigo">Banir</button>
          </form>
          <div className="cartao divide-y">
            {(banidos ?? []).map((b) => (
              <form key={b.telefone} action={desbanir} className="flex items-center justify-between gap-3 p-3 text-sm">
                <input type="hidden" name="telefone" value={b.telefone} />
                <span>{mostrarTel(b.telefone)} {!/^\d+$/.test(b.telefone) && <span className="font-mono text-xs text-zinc-400">{b.telefone}</span>}<span className="block text-xs text-zinc-500">{b.motivo ?? "sem motivo"} · desde {dataHoraBR(b.criado_em)}</span></span>
                <button className="botao-sec px-3 py-1 text-xs">Tirar da lista</button>
              </form>
            ))}
            {!banidos?.length && <p className="p-6 text-center text-sm text-zinc-500">Ninguém banido.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
