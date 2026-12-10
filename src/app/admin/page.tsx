import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { sair } from "@/app/loja/actions";
import { abrirPainel, adicionarMembro, alternarLojaAtiva, removerMembro } from "./actions";
import { NovaLojaForm } from "./NovaLojaForm";
import { Dica } from "@/components/Dica";

type Membro = { user_id: string; papel: string };

export default async function AdminPage() {
  const { user } = await requireSuperadmin();
  const admin = createAdminClient();

  const [{ data: lojas }, { data: membros }, { data: produtos }, { data: usuarios }] = await Promise.all([
    admin.from("lojas").select("id, nome, slug, ativa, criado_em").order("criado_em"),
    admin.from("loja_membros").select("loja_id, user_id, papel"),
    admin.from("produtos").select("loja_id").eq("ativo", true),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const emails = new Map((usuarios?.users ?? []).map((u) => [u.id, u.email ?? u.id]));
  const membrosDa = (id: string) => (membros ?? []).filter((m) => m.loja_id === id) as (Membro & { loja_id: string })[];
  const produtosDa = (id: string) => (produtos ?? []).filter((p) => p.loja_id === id).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            <span className="text-emerald-600">Controla</span>Web <span className="text-base font-normal text-zinc-400">· admin da plataforma</span>
          </h1>
          <p className="text-sm text-zinc-500">{user.email}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/painel" className="botao-sec">Meu painel de loja</Link>
          <form action={sair}><button className="botao-perigo">Sair</button></form>
        </div>
      </header>

      <Dica titulo="Como administrar a plataforma">
        <ul>
          <li><b>Nova loja</b>: informe o nome, o endereço (vai na URL do catálogo) e o e-mail do dono. Se o e-mail for novo, informe uma senha inicial e passe para ele.</li>
          <li>O dono entra em <code>/loja</code> e configura as integrações da própria loja.</li>
          <li><b>Acessos</b>: &quot;dono&quot; mexe em tudo, inclusive chaves de API; &quot;equipe&quot; opera estoque e vendas.</li>
          <li><b>Desativar</b> bloqueia o painel da loja sem apagar nada. <b>Abrir painel</b> deixa você operar a loja como suporte.</li>
        </ul>
      </Dica>
      <div className="grid gap-4 sm:grid-cols-3">
        <Resumo titulo="Lojas" valor={lojas?.length ?? 0} />
        <Resumo titulo="Lojas ativas" valor={lojas?.filter((l) => l.ativa).length ?? 0} />
        <Resumo titulo="Produtos ativos (todas)" valor={produtos?.length ?? 0} />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Lojas</h2>
        {lojas?.map((loja) => (
          <div key={loja.id} className="cartao space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">
                  {loja.nome}{" "}
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${loja.ativa ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
                    {loja.ativa ? "ativa" : "desativada"}
                  </span>
                </p>
                <p className="text-xs text-zinc-500">/{loja.slug} · {produtosDa(loja.id)} produtos ativos · desde {new Date(loja.criado_em).toLocaleDateString("pt-BR")}</p>
              </div>
              <div className="flex gap-2">
                <form action={abrirPainel}>
                  <input type="hidden" name="loja_id" value={loja.id} />
                  <button className="botao">Abrir painel</button>
                </form>
                <form action={alternarLojaAtiva}>
                  <input type="hidden" name="loja_id" value={loja.id} />
                  <input type="hidden" name="ativa" value={String(loja.ativa)} />
                  <button className={loja.ativa ? "botao-perigo" : "botao-sec"}>{loja.ativa ? "Desativar" : "Reativar"}</button>
                </form>
              </div>
            </div>

            <div className="rounded-lg bg-zinc-50 p-3">
              <p className="mb-2 text-xs font-medium uppercase text-zinc-500">Acessos</p>
              <ul className="space-y-1 text-sm">
                {membrosDa(loja.id).map((m) => (
                  <li key={m.user_id} className="flex items-center justify-between">
                    <span>{emails.get(m.user_id)} <span className="text-xs text-zinc-400">({m.papel})</span></span>
                    <form action={removerMembro}>
                      <input type="hidden" name="loja_id" value={loja.id} />
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <button className="text-xs text-red-600 hover:underline">remover</button>
                    </form>
                  </li>
                ))}
              </ul>
              <form action={adicionarMembro} className="mt-3 flex flex-wrap gap-2">
                <input type="hidden" name="loja_id" value={loja.id} />
                <input className="campo w-56" name="email" type="email" placeholder="e-mail" required />
                <input className="campo w-44" name="senha" placeholder="senha (se for novo)" />
                <select className="campo w-28" name="papel" defaultValue="equipe">
                  <option value="equipe">equipe</option>
                  <option value="dono">dono</option>
                </select>
                <button className="botao-sec">Adicionar acesso</button>
              </form>
            </div>
          </div>
        ))}
      </section>

      <NovaLojaForm />
    </div>
  );
}

function Resumo({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className="cartao p-4">
      <p className="text-xs text-zinc-500">{titulo}</p>
      <p className="mt-1 text-xl font-semibold">{valor}</p>
    </div>
  );
}
