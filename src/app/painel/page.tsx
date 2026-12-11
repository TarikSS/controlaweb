import Link from "next/link";
import { requireLojista } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { obterCredenciais } from "@/lib/credenciais";
import { reais } from "@/lib/formato";
import { dataHoraBR } from "@/lib/regras/datas";
import { Dica } from "@/components/Dica";

function periodos() {
  const agora = Date.now();
  const br = new Date(agora - 3 * 3600_000); // calendário de Brasília
  return {
    inicioMes: new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), 1, 3)).toISOString(), // dia 1, 00h de Brasília
    fimHoje: new Date(agora + 24 * 3600_000).toISOString(),
    umaSemana: new Date(agora - 7 * 86400_000).toISOString(),
  };
}

// Painel inicial: primeiro o que precisa de ação hoje, depois os números do mês.
export default async function DashboardPage() {
  const { supabase, loja } = await requireLojista();
  const admin = createAdminClient();
  const { inicioMes, fimHoje, umaSemana } = periodos();

  const [abertas, etiquetar, postar, pdvsAtivos, pdvsHoje, filaErros, alertas, lojaInfo, vendasMes, cred, categorias, caixas, produtos] = await Promise.all([
    supabase.from("vendas").select("valor, status").eq("loja_id", loja.id).in("status", ["pendente", "atrasado"]),
    supabase.from("envios").select("id", { count: "exact", head: true }).eq("loja_id", loja.id).eq("status", "pago"),
    supabase.from("envios").select("id", { count: "exact", head: true }).eq("loja_id", loja.id).eq("status", "etiqueta_gerada"),
    supabase.from("pdvs").select("id, nome").eq("loja_id", loja.id).eq("status", "execucao"),
    supabase.from("pdvs").select("id, nome, abertura").eq("loja_id", loja.id).eq("status", "preparacao").not("abertura", "is", null).lte("abertura", fimHoje).order("abertura"),
    supabase.from("fila_whatsapp").select("id", { count: "exact", head: true }).eq("loja_id", loja.id).eq("status", "erro").gte("criado_em", umaSemana),
    supabase.from("log_eventos").select("tipo, detalhes, criado_em").eq("loja_id", loja.id).in("tipo", ["pagamento_sem_venda", "erro_etiqueta"]).gte("criado_em", umaSemana).order("criado_em", { ascending: false }).limit(5),
    admin.from("lojas").select("whatsapp_status, whatsapp_instancia, catalogo_ativo, slug").eq("id", loja.id).single(),
    supabase.from("vendas").select("valor, status, comprador_id, origem").eq("loja_id", loja.id).neq("status", "reservado").gte("criado_em", inicioMes),
    obterCredenciais(loja.id),
    supabase.from("categorias").select("id", { count: "exact", head: true }).eq("loja_id", loja.id),
    supabase.from("caixas").select("id", { count: "exact", head: true }).eq("loja_id", loja.id),
    supabase.from("produtos_saldo").select("disponivel, valor_venda").eq("loja_id", loja.id).eq("ativo", true),
  ]);

  const soma = (l: { valor: number }[]) => l.reduce((s, v) => s + Number(v.valor), 0);
  const ab = abertas.data ?? [];
  const atrasadas = ab.filter((v) => v.status === "atrasado");
  const wa = lojaInfo.data;
  const vm = (vendasMes.data ?? []).filter((v) => v.status !== "nao_efetuado");
  const pagasMes = vm.filter((v) => v.status === "pago");
  const compradoresMes = new Set(vm.map((v) => v.comprador_id)).size;
  const estoqueValor = (produtos.data ?? []).reduce((s, p) => s + Number(p.valor_venda) * p.disponivel, 0);

  // O que fazer hoje (só aparece o que tem pendência)
  const tarefas: { texto: string; detalhe?: string; href: string; urgente?: boolean }[] = [];
  if (wa?.whatsapp_instancia && wa.whatsapp_status !== "conectado") tarefas.push({ texto: "WhatsApp desconectado", detalhe: "Os PDVs e as mensagens param até reconectar.", href: "/painel/whatsapp", urgente: true });
  for (const a of alertas.data ?? []) {
    tarefas.push(a.tipo === "pagamento_sem_venda"
      ? { texto: "Pagamento recebido de uma reserva que já tinha caído", detalhe: `${dataHoraBR(a.criado_em)}: confira no Mercado Pago e entregue ou devolva o valor.`, href: "/painel/financeiro?aba=pagos", urgente: true }
      : { texto: "Etiqueta não gerada automaticamente", detalhe: `${dataHoraBR(a.criado_em)}: ${(a.detalhes as { erro?: string })?.erro ?? "veja em Envios"}`, href: "/painel/envios?aba=etiquetar", urgente: true });
  }
  if (atrasadas.length) tarefas.push({ texto: `${atrasadas.length} venda(s) atrasada(s) · ${reais(soma(atrasadas))}`, detalhe: "Mande o relatório ou marque como pagamento não efetuado.", href: "/painel/financeiro?aba=atrasados", urgente: true });
  if ((etiquetar.count ?? 0) > 0) tarefas.push({ texto: `${etiquetar.count} envio(s) com frete pago sem etiqueta`, href: "/painel/envios?aba=etiquetar" });
  if ((postar.count ?? 0) > 0) tarefas.push({ texto: `${postar.count} pacote(s) para levar aos Correios`, detalhe: "Imprima as etiquetas e marque como postado.", href: "/painel/envios?aba=postar" });
  const pendentes = ab.filter((v) => v.status === "pendente");
  if (pendentes.length) tarefas.push({ texto: `${pendentes.length} pagamento(s) dentro do prazo · ${reais(soma(pendentes))}`, detalhe: "Ainda no prazo. Se quiser, mande o relatório.", href: "/painel/financeiro" });
  for (const p of pdvsAtivos.data ?? []) tarefas.push({ texto: `PDV rodando: ${p.nome}`, href: `/painel/pdvs/${p.id}` });
  for (const p of pdvsHoje.data ?? []) tarefas.push({ texto: `PDV agendado: ${p.nome}`, detalhe: `abre ${dataHoraBR(p.abertura)}`, href: `/painel/pdvs/${p.id}` });
  if ((filaErros.count ?? 0) > 0) tarefas.push({ texto: `${filaErros.count} mensagem(ns) no privado não enviada(s) esta semana`, detalhe: "Confira se o número do cliente está certo.", href: "/painel/financeiro" });

  // Primeiros passos (some quando tudo estiver pronto)
  const passos = [
    { feito: !!cred.claude_api_key || !!process.env.ANTHROPIC_API_KEY, texto: "Conectar o Claude (cadastro por foto)", href: "/painel/configuracoes/integracoes#claude" },
    { feito: !!cred.mp_access_token, texto: "Conectar o Mercado Pago (receber Pix e cartão)", href: "/painel/configuracoes/integracoes#mercadopago" },
    { feito: !!cred.superfrete_token, texto: "Conectar o SuperFrete (etiquetas)", href: "/painel/configuracoes/integracoes#superfrete" },
    { feito: wa?.whatsapp_status === "conectado", texto: "Conectar o WhatsApp e registrar os grupos", href: "/painel/whatsapp" },
    { feito: (categorias.count ?? 0) > 0, texto: "Criar as categorias", href: "/painel/categorias" },
    { feito: (caixas.count ?? 0) > 0, texto: "Cadastrar as caixas de envio", href: "/painel/caixas" },
    { feito: (produtos.data?.length ?? 0) > 0, texto: "Cadastrar o estoque (pode ser por foto)", href: "/painel/estoque/ia" },
  ];
  const faltam = passos.filter((p) => !p.feito);

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">Hoje na {loja.nome}</h1>
      <Dica titulo="Como usar esta tela">
        <p>Aqui aparece só o que precisa de você: atrasados, pacotes para postar, PDVs do dia, avisos de erro. Quando a lista fica vazia, está tudo em dia. Os números do mês ficam logo abaixo.</p>
      </Dica>

      {faltam.length > 0 && (
        <section className="cartao space-y-2 p-5">
          <h2 className="font-semibold">Primeiros passos ({passos.length - faltam.length}/{passos.length})</h2>
          <ul className="space-y-1 text-sm">
            {passos.map((p) => (
              <li key={p.texto}>{p.feito ? <span className="text-zinc-400 line-through">✓ {p.texto}</span> : <Link href={p.href} className="text-emerald-700 underline">○ {p.texto}</Link>}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">O que fazer</h2>
        {tarefas.length ? tarefas.map((t, i) => (
          <Link key={i} href={t.href} className={`cartao flex items-center justify-between gap-3 p-4 hover:border-emerald-400 ${t.urgente ? "border-red-200 bg-red-50/50" : ""}`}>
            <span>
              <span className={`block font-medium ${t.urgente ? "text-red-700" : ""}`}>{t.texto}</span>
              {t.detalhe && <span className="block text-sm text-zinc-500">{t.detalhe}</span>}
            </span>
            <span className="text-zinc-400">→</span>
          </Link>
        )) : <p className="cartao p-4 text-sm text-zinc-500">Tudo em dia por aqui. ✅</p>}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Este mês</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Cartao titulo="Vendido" valor={reais(soma(vm))} sub={`${vm.length} item(ns)`} />
          <Cartao titulo="Recebido" valor={reais(soma(pagasMes))} sub={`${pagasMes.length} item(ns)`} />
          <Cartao titulo="Compradores" valor={String(compradoresMes)} sub={compradoresMes ? `média ${reais(soma(vm) / compradoresMes)}` : ""} />
          <Cartao titulo="Pelo catálogo" valor={reais(soma(vm.filter((v) => v.origem === "catalogo")))} sub={wa?.catalogo_ativo ? "catálogo aberto" : "catálogo fechado"} />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Cartao titulo="A receber" valor={reais(soma(ab))} sub={`${ab.length} item(ns)`} />
          <Cartao titulo="Estoque disponível" valor={reais(estoqueValor)} sub={`${produtos.data?.length ?? 0} produto(s)`} />
        </div>
      </section>
    </div>
  );
}

function Cartao({ titulo, valor, sub }: { titulo: string; valor: string; sub?: string }) {
  return (
    <div className="cartao p-4">
      <p className="text-xs text-zinc-500">{titulo}</p>
      <p className="mt-1 text-xl font-semibold">{valor}</p>
      {sub && <p className="text-xs text-zinc-400">{sub}</p>}
    </div>
  );
}
