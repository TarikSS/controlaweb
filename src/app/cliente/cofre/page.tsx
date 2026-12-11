import Link from "next/link";
import { requireCliente } from "@/lib/cliente";
import { Dica } from "@/components/Dica";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";
import type { Endereco } from "@/lib/envios";
import { SolicitarEnvio } from "./SolicitarEnvio";

type Linha = { id: string; status: string; entrou_em: string; expira_em: string | null; vendas: { valor: number; loja_id: string; lojas: { nome: string } | null; produtos: { nome: string; fotos: string[] } | null } };

export default async function CofrePage() {
  const { admin, comprador } = await requireCliente();
  const { data } = await admin.from("cofre_itens")
    .select("id, status, entrou_em, expira_em, vendas!inner(valor, loja_id, comprador_id, lojas(nome), produtos(nome, fotos))")
    .eq("vendas.comprador_id", comprador.id).in("status", ["guardado", "expirado"]).order("entrou_em", { ascending: false });
  const itens = (data ?? []) as unknown as Linha[];
  const porLoja = Object.values(itens.reduce<Record<string, { id: string; nome: string; itens: Linha[] }>>((m, i) => {
    (m[i.vendas.loja_id] ??= { id: i.vendas.loja_id, nome: i.vendas.lojas?.nome ?? "Loja", itens: [] }).itens.push(i);
    return m;
  }, {}));
  const enderecos = ((comprador.enderecos as Endereco[]) ?? []).map((e, i) => ({ i, texto: `${e.apelido ?? "Endereço"} · ${e.endereco}, ${e.numero} - ${e.cidade}/${e.uf}` }));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Meu cofre</h1>
      <Dica titulo="Como funciona o cofre">
        <p>Tudo o que você paga fica guardado aqui. Junte o que quiser e peça o envio de uma vez: o frete sai mais barato. Cada loja envia separado.</p>
      </Dica>
      {!enderecos.length && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Cadastre um endereço em <Link href="/cliente/enderecos" className="underline">Endereços</Link> para pedir envio.</p>}
      {porLoja.map((loja) => (
        <section key={loja.id} className="cartao space-y-3 p-4">
          <p className="font-medium">{loja.nome}</p>
          <SolicitarEnvio
            lojaId={loja.id}
            enderecos={enderecos}
            itens={loja.itens.map((i) => ({
              id: i.id, nome: i.vendas.produtos?.nome ?? "Produto", foto: i.vendas.produtos?.fotos?.[0] ?? null, valor: reais(Number(i.vendas.valor)),
              obs: i.status === "expirado" ? "Prazo de guarda vencido: fale com a loja" : i.expira_em ? `Guardado até ${dataHoraBR(i.expira_em)}` : `No cofre desde ${dataHoraBR(i.entrou_em)}`,
            }))}
          />
        </section>
      ))}
      {!porLoja.length && <p className="py-10 text-center text-sm text-zinc-500">Seu cofre está vazio. Os itens aparecem aqui depois de pagos.</p>}
    </div>
  );
}
