import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { Dica } from "@/components/Dica";
import { AvisoGrupo } from "./AvisoGrupo";
import { desconectarWhatsapp, removerGrupo, salvarApelido } from "./actions";
import { Conexao } from "./Conexao";
import { BuscarGrupos } from "./Grupos";
import { TesteEnquete } from "./TesteEnquete";

export default async function WhatsappPage() {
  const { supabase, loja, podeConfigurar } = await requireLojista();
  const admin = createAdminClient();

  const [{ data: l }, { data: grupos }, { data: produtos }, { data: enquetes }, { data: eventos }] = await Promise.all([
    admin.from("lojas").select("whatsapp_status, whatsapp_numero, whatsapp_instancia").eq("id", loja.id).single(),
    supabase.from("grupos_whatsapp").select("id, jid_grupo, nome, apelido").eq("loja_id", loja.id).eq("ativo", true).order("apelido"),
    supabase.from("produtos").select("id, nome, fotos").eq("loja_id", loja.id).eq("ativo", true).order("criado_em", { ascending: false }).limit(200),
    supabase.from("enquetes").select("id, titulo, opcoes, enviada_em, votos(telefone, lid, nome_whatsapp, opcao_index, votado_em, ativo)")
      .eq("loja_id", loja.id).is("pdv_item_id", null).order("enviada_em", { ascending: false }).limit(3),
    supabase.from("whatsapp_eventos").select("id, evento, resumo, payload, recebido_em").eq("loja_id", loja.id).order("recebido_em", { ascending: false }).limit(15),
  ]);
  const conectado = l?.whatsapp_status === "conectado";
  const produtosComFoto = (produtos ?? []).filter((p) => p.fotos?.length).map((p) => ({ id: p.id, nome: p.nome }));

  return (
    <div className="max-w-4xl space-y-6">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">WhatsApp</h1>
        <Dica titulo="Como funciona e cuidados com o número">
          <ul>
            <li>Use um <b>número só da loja</b>, com WhatsApp (pode ser o Business) num celular que fique ligado e com internet.</li>
            <li>A conexão funciona como o WhatsApp Web: o celular continua funcionando normalmente.</li>
            <li>O número precisa estar nos grupos onde você vai vender. Registre esses grupos aqui embaixo.</li>
            <li>Para proteger o número, o sistema espaça os envios e <b>nunca</b> manda mensagem automática no privado dos clientes.</li>
            <li>Números novos são mais vigiados pelo WhatsApp: comece com PDVs pequenos e aumente aos poucos.</li>
          </ul>
        </Dica>
      </div>

      {/* CONEXÃO */}
      <section className="cartao space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Conexão</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs ${conectado ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-500"}`}>
            {conectado ? `Conectado${l?.whatsapp_numero ? ` · +${l.whatsapp_numero}` : ""}` : "Desconectado"}
          </span>
        </div>
        <Conexao inicial={conectado ? "conectado" : "desconectado"} podeConfigurar={podeConfigurar} />
        {conectado && podeConfigurar && (
          <form action={desconectarWhatsapp}>
            <button className="botao-perigo">Desconectar</button>
          </form>
        )}
        {!podeConfigurar && !conectado && <p className="text-sm text-zinc-500">Peça ao dono da loja para conectar o WhatsApp.</p>}
      </section>

      {/* GRUPOS */}
      <section className="cartao space-y-4 p-5">
        <h2 className="text-lg font-semibold">Grupos de venda</h2>
        <Dica titulo="Como registrar os grupos">
          <p>Registre só os grupos onde a loja vende. Há dois jeitos:</p>
          <ol>
            <li>Clique em <b>Buscar meus grupos</b> e depois em <b>Registrar</b> nos grupos certos; ou</li>
            <li>Pelo celular da loja, envie dentro do grupo a mensagem <code>!registrar</code> (ou <code>!registrar Apelido</code>).</li>
          </ol>
          <p>O <b>apelido</b> é o nome que aparece para você ao criar um PDV.</p>
        </Dica>
        <ul className="divide-y rounded-lg border">
          {(grupos ?? []).map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <form action={salvarApelido} className="flex flex-1 gap-2">
                <input type="hidden" name="id" value={g.id} />
                <input className="campo" name="apelido" defaultValue={g.apelido ?? g.nome ?? ""} />
                <button className="botao-sec px-3 text-xs">Salvar</button>
              </form>
              <span className="text-xs text-zinc-400">{g.nome}</span>
              <form action={removerGrupo}>
                <input type="hidden" name="id" value={g.id} />
                <button className="text-xs text-red-600 hover:underline">remover</button>
              </form>
            </li>
          ))}
          {!grupos?.length && <li className="px-3 py-4 text-center text-sm text-zinc-500">Nenhum grupo registrado.</li>}
        </ul>
        {conectado && <BuscarGrupos registrados={(grupos ?? []).map((g) => g.jid_grupo)} />}
      </section>

      {/* AVISO NO GRUPO */}
      {conectado && !!grupos?.length && (
        <section className="cartao space-y-4 p-5">
          <h2 className="text-lg font-semibold">Aviso no grupo</h2>
          <Dica titulo="Quando usar">
            <p>Para chamar o pessoal antes de um leilão, avisar sobre o catálogo ou lembrar do prazo de pagamento. Vai para os grupos marcados, com uma pausa entre um grupo e outro.</p>
          </Dica>
          <AvisoGrupo grupos={grupos.map((g) => ({ id: g.id, nome: g.apelido ?? g.nome ?? g.jid_grupo }))} />
        </section>
      )}

      {/* TESTE */}
      <section className="cartao space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Teste de enquete</h2>
          <Link href="/painel/whatsapp" className="botao-sec px-3 py-1 text-xs">Atualizar</Link>
        </div>
        <Dica titulo="Para que serve o teste">
          <p>Manda um produto para um grupo exatamente como num PDV: foto com a descrição e, em seguida, a enquete. Vote pelo celular (troque o voto, retire) e confira aqui se os votos chegam certinhos, com o telefone de quem votou.</p>
          <p>Use um grupo de teste, só com você e mais uma ou duas pessoas.</p>
        </Dica>
        {conectado && grupos?.length ? (
          <TesteEnquete grupos={(grupos ?? []).map((g) => ({ id: g.id, nome: g.apelido ?? g.nome ?? g.jid_grupo }))} produtos={produtosComFoto} />
        ) : (
          <p className="text-sm text-zinc-500">Conecte o WhatsApp e registre um grupo para testar.</p>
        )}
        {(enquetes ?? []).map((e) => (
          <div key={e.id} className="rounded-lg border p-3 text-sm">
            <p className="font-medium">{e.titulo} <span className="text-xs font-normal text-zinc-400">· {new Date(e.enviada_em).toLocaleString("pt-BR")}</span></p>
            <p className="text-xs text-zinc-500">Opções: {e.opcoes.join(" · ")}</p>
            <table className="mt-2 w-full text-xs">
              <thead className="text-left text-zinc-500"><tr><th>Quem</th><th>Identificação</th><th>Escolha</th><th>Hora</th><th>Vale?</th></tr></thead>
              <tbody>
                {(e.votos ?? []).sort((a, b) => a.votado_em.localeCompare(b.votado_em)).map((v, i) => (
                  <tr key={i} className={v.ativo ? "" : "text-zinc-400 line-through"}>
                    <td>{v.nome_whatsapp ?? "—"}</td>
                    <td>{/^\d+$/.test(v.telefone) ? `+${v.telefone}` : v.lid ? `LID ${v.lid}` : v.telefone}</td>
                    <td>{v.opcao_index === null ? "retirou" : e.opcoes[v.opcao_index]}</td>
                    <td>{new Date(v.votado_em).toLocaleTimeString("pt-BR")}</td>
                    <td>{v.ativo ? "sim" : "trocou"}</td>
                  </tr>
                ))}
                {!e.votos?.length && <tr><td colSpan={5} className="py-2 text-zinc-400">Nenhum voto ainda.</td></tr>}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {/* DIAGNÓSTICO */}
      <details className="cartao p-5">
        <summary className="cursor-pointer font-semibold">Diagnóstico (avisos recebidos do WhatsApp)</summary>
        <p className="mt-2 text-xs text-zinc-500">Usado pelo suporte para conferir o que o WhatsApp está mandando. Guardado por 7 dias.</p>
        <ul className="mt-3 space-y-2 text-xs">
          {(eventos ?? []).map((ev) => (
            <li key={ev.id}>
              <details>
                <summary className="cursor-pointer">{new Date(ev.recebido_em).toLocaleString("pt-BR")} · {ev.evento} · {ev.resumo}</summary>
                <pre className="mt-1 max-h-64 overflow-auto rounded bg-zinc-50 p-2">{JSON.stringify(ev.payload, null, 2)}</pre>
              </details>
            </li>
          ))}
          {!eventos?.length && <li className="text-zinc-400">Nada recebido ainda.</li>}
        </ul>
      </details>
    </div>
  );
}
