import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLojista } from "@/lib/auth";
import { Dica } from "@/components/Dica";

async function salvarCatalogo(f: FormData) {
  "use server";
  const { supabase, loja, podeConfigurar } = await requireLojista();
  if (!podeConfigurar) redirect("/painel/configuracoes/catalogo?erro=1");
  await supabase.from("lojas").update({
    catalogo_ativo: f.get("catalogo_ativo") === "on",
    catalogo_texto: String(f.get("catalogo_texto") ?? "").trim().slice(0, 600) || null,
  }).eq("id", loja.id);
  revalidatePath("/painel/configuracoes/catalogo");
  redirect("/painel/configuracoes/catalogo?salvo=1");
}

export default async function CatalogoConfigPage({ searchParams }: PageProps<"/painel/configuracoes/catalogo">) {
  const sp = await searchParams;
  const { supabase, loja, podeConfigurar } = await requireLojista();
  const { data } = await supabase.from("lojas").select("slug, catalogo_ativo, catalogo_texto").eq("id", loja.id).single();
  const link = `https://${(await headers()).get("host")}/c/${data?.slug}`;

  return (
    <form action={salvarCatalogo} className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold">Catálogo online</h1>
      <Dica titulo="Para que serve o catálogo">
        <ul>
          <li>Uma vitrine com tudo o que tem saldo no estoque, separada pelas suas categorias. O cliente compra direto, sem enquete.</li>
          <li>Itens que estão em um PDV aberto somem do catálogo enquanto o PDV roda (o saldo é o mesmo).</li>
          <li>Ao finalizar, os itens ficam reservados por 15 minutos. Se o cliente não pagar, voltam sozinhos para a vitrine.</li>
          <li>Pago, vai para o cofre do cliente junto com os arremates. O frete é um só, pedido pelo cliente depois.</li>
          <li>Para funcionar precisa do Mercado Pago configurado em Integrações. Para clientes novos, o código de acesso sai pelo WhatsApp da loja.</li>
          <li>Divulgue o link no grupo, na bio do Instagram ou no status.</li>
        </ul>
      </Dica>
      {sp.salvo && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Salvo.</p>}
      {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Só o dono da loja altera o catálogo.</p>}
      <div className="cartao space-y-4 p-5">
        <label className="flex items-center gap-3">
          <input type="checkbox" name="catalogo_ativo" defaultChecked={data?.catalogo_ativo} className="h-5 w-5" disabled={!podeConfigurar} />
          <span className="font-medium">Catálogo aberto ao público</span>
        </label>
        <div>
          <label className="rotulo">Link do catálogo</label>
          <p className="break-all rounded-lg bg-zinc-50 p-2 font-mono text-sm">{link}</p>
          {data?.catalogo_ativo && <a href={link} target="_blank" rel="noreferrer" className="text-sm text-emerald-700 underline">Abrir o catálogo</a>}
        </div>
        <div>
          <label className="rotulo">Recado no topo do catálogo (opcional)</label>
          <textarea name="catalogo_texto" className="campo h-24" maxLength={600} defaultValue={data?.catalogo_texto ?? ""} placeholder="Ex.: Enviamos para todo o Brasil. Pagou, vai para o seu cofre: junte compras e pague um frete só." disabled={!podeConfigurar} />
        </div>
        {podeConfigurar && <button className="botao">Salvar</button>}
      </div>
    </form>
  );
}
