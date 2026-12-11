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
    hoje: new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(agora),
  };
}

// Painel inicial: primeiro o que precisa de ação hoje, depois os números do mês.
export default async function DashboardPage() {
  const { supabase, loja } = await requireLojista();
  const admin = createAdminClient();
  const { inicioMes, fimHoje, umaSemana, hoje } = periodos();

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
    <div className="mx-auto max-w-3xl space-y-12">
      <header className="space-y-3">
        <p className="text-sm text-apagado first-letter:uppercase">{hoje}</p>
        <h1 className="text-[34px] leading-none sm:text-[40px]">{tarefas.length ? `${tarefas.length} ${tarefas.length === 1 ? "coisa pede" : "coisas pedem"} sua atenção` : "Tudo em dia"}</h1>
        <Dica titulo="Como usar esta tela">
          <p>Aqui aparece só o que precisa de você: atrasados, pacotes para postar, PDVs do dia e avisos de erro. Quando a lista fica vazia, está tudo em dia. Os números do mês ficam logo abaixo.</p>
        </Dica>
      </header>

      {tarefas.length > 0 && (
        <ul className="border-y">
          {tarefas.map((t, i) => (
            <li key={i} className="border-b last:border-b-0">
              <Link href={t.href} className="group flex items-center gap-4 py-4">
                <span className={`h-2 w-2 shrink-0 rounded-full ${t.urgente ? "bg-alerta" : "bg-linha group-hover:bg-tinta"}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className={`block ${t.urgente ? "text-alerta" : "text-tinta"}`}>{t.texto}</span>
                  {t.detalhe && <span className="block text-sm text-apagado">{t.detalhe}</span>}
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-apagado transition-transform group-hover:translate-x-0.5 group-hover:text-tinta" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="space-y-5">
        <h2 className="text-lg">Este mês</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
          <Numero titulo="Vendido" valor={reais(soma(vm))} sub={`${vm.length} ${vm.length === 1 ? "item" : "itens"}`} />
          <Numero titulo="Recebido" valor={reais(soma(pagasMes))} sub={`${pagasMes.length} ${pagasMes.length === 1 ? "item" : "itens"}`} />
          <Numero titulo="A receber" valor={reais(soma(ab))} sub={`${ab.length} ${ab.length === 1 ? "item" : "itens"}`} />
          <Numero titulo="Compradores" valor={String(compradoresMes)} sub={compradoresMes ? `média de ${reais(soma(vm) / compradoresMes)}` : "nenhum ainda"} />
          <Numero titulo="Pelo catálogo" valor={reais(soma(vm.filter((v) => v.origem === "catalogo")))} sub={wa?.catalogo_ativo ? "catálogo aberto" : "catálogo fechado"} />
          <Numero titulo="Em estoque" valor={reais(estoqueValor)} sub={`${produtos.data?.length ?? 0} produtos`} />
        </dl>
      </section>

      {faltam.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg">Para começar</h2>
            <span className="numeros text-sm text-apagado">{passos.length - faltam.length} de {passos.length}</span>
          </div>
          <div className="h-px w-full bg-linha"><div className="h-px bg-folha" style={{ width: `${((passos.length - faltam.length) / passos.length) * 100}%` }} /></div>
          <ul className="space-y-1">
            {passos.map((p) => (
              <li key={p.texto}>
                {p.feito ? (
                  <span className="flex items-center gap-3 py-1.5 text-apagado"><Check />{p.texto}</span>
                ) : (
                  <Link href={p.href} className="flex items-center gap-3 py-1.5 text-tinta hover:underline hover:decoration-linha hover:underline-offset-4">
                    <span className="h-4 w-4 shrink-0 rounded-full border border-tinta/30" aria-hidden />{p.texto}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Numero({ titulo, valor, sub }: { titulo: string; valor: string; sub?: string }) {
  return (
    <div className="space-y-1.5 border-t pt-4">
      <dt className="text-sm text-apagado">{titulo}</dt>
      <dd className="valor text-[clamp(1.45rem,6vw,2rem)]">{valor}</dd>
      {sub && <dd className="text-[13px] text-apagado">{sub}</dd>}
    </div>
  );
}

function Check() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-folha" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
}
