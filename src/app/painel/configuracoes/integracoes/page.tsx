import Link from "next/link";
import { headers } from "next/headers";
import { requireLojista } from "@/lib/auth";
import { mascarar, obterCredenciais } from "@/lib/credenciais";
import { Dica } from "@/components/Dica";
import { salvarClaude, salvarMercadoPago, salvarSuperFrete } from "./actions";
import { CepInput } from "./CepInput";

const MODELOS = [
  { id: "", nome: "Padrão (Claude Sonnet 5.5, equilibrado)" },
  { id: "claude-haiku-5-5", nome: "Claude Haiku 5.5 (mais barato e rápido)" },
  { id: "claude-opus-5-5", nome: "Claude Opus 5.5 (mais preciso, mais caro)" },
];

export default async function IntegracoesPage({ searchParams }: PageProps<"/painel/configuracoes/integracoes">) {
  const sp = await searchParams;
  const { supabase, loja, podeConfigurar } = await requireLojista();
  const cred = await obterCredenciais(loja.id);
  const { data: configs } = await supabase.from("configuracoes").select("chave, valor").eq("loja_id", loja.id);
  const config = Object.fromEntries((configs ?? []).map((c) => [c.chave, c.valor]));
  const host = (await headers()).get("host");
  const urlWebhook = `https://${host}/api/webhooks/mercadopago/${loja.id}`;
  const r = cred.remetente;

  const claudeOk = !!cred.claude_api_key;
  const mpOk = !!cred.mp_access_token && !!cred.mp_public_key;
  const sfOk = !!cred.superfrete_token && !!r.cep && !!r.nome;
  const { data: wa } = await supabase.from("lojas").select("whatsapp_status").eq("id", loja.id).single();
  const waOk = wa?.whatsapp_status === "conectado";

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Integrações (APIs)</h1>
        <Dica titulo="Para que serve esta tela">
          <p>Aqui você conecta a sua loja aos serviços que fazem o trabalho pesado:</p>
          <ul>
            <li><b>Claude</b>: lê as fotos e escreve as descrições dos produtos.</li>
            <li><b>Mercado Pago</b>: recebe os pagamentos por Pix e cartão, direto na sua conta.</li>
            <li><b>SuperFrete</b>: calcula o frete e gera as etiquetas de envio.</li>
            <li><b>WhatsApp</b>: conectado por QR Code na tela de WhatsApp.</li>
          </ul>
          <p>Cada bloco tem o passo a passo. As chaves ficam guardadas com segurança e só aparecem os 4 últimos caracteres.</p>
        </Dica>
        {sp.salvo && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Salvo com sucesso.</p>}
        {sp.erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{String(sp.erro)}</p>}
        {!podeConfigurar && <p className="rounded-lg bg-zinc-100 p-3 text-sm text-zinc-600">Você pode ver o status, mas só o dono da loja altera as integrações.</p>}
      </div>

      {/* CLAUDE */}
      <Bloco id="claude" titulo="Claude (IA para fotos e descrições)" ok={claudeOk} textoPendente="Sem chave própria: usando a da plataforma, se houver">
        <Dica titulo="Como pegar a chave do Claude (5 minutos)">
          <ol>
            <li>Acesse <a className="underline" href="https://console.anthropic.com" target="_blank" rel="noreferrer">console.anthropic.com</a> e crie uma conta (pode entrar com o Google).</li>
            <li>No menu, abra <b>Billing</b> (Faturamento) e adicione crédito. US$ 5 dão para centenas de fotos.</li>
            <li>Abra <b>API Keys</b> e clique em <b>Create Key</b>. Dê o nome &quot;ControlaWeb&quot;.</li>
            <li>Copie a chave (começa com <code>sk-ant-</code>). Ela só aparece uma vez.</li>
            <li>Cole no campo abaixo e clique em Salvar.</li>
          </ol>
          <p>Custo médio: alguns centavos por foto no modelo padrão. O Haiku custa menos; o Opus acerta mais em itens raros.</p>
        </Dica>
        <form action={salvarClaude} className="space-y-3">
          <CampoSecreto nome="claude_api_key" rotulo="Chave da API" atual={mascarar(cred.claude_api_key)} placeholder="sk-ant-..." />
          <div>
            <label className="rotulo">Modelo</label>
            <select className="campo" name="claude_modelo" defaultValue={cred.claude_modelo ?? ""}>
              {MODELOS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="rotulo">Como a IA deve escrever as descrições (opcional)</label>
            <textarea className="campo min-h-28" name="ia_instrucoes" defaultValue={typeof config.ia_instrucoes === "string" ? config.ia_instrucoes : ""}
              placeholder={"Ex.: Comece com a marca em maiúsculas. Máximo 3 linhas e 2 emojis.\nInforme o estado da embalagem. Termine com \"Boa sorte! 🍀\""} />
            <p className="mt-1 text-xs text-zinc-400">Escreva como se explicasse a um funcionário. Em branco, a IA usa um estilo direto, focado no que o colecionador quer saber.</p>
          </div>
          {podeConfigurar && <button className="botao">Salvar Claude</button>}
        </form>
      </Bloco>

      {/* MERCADO PAGO */}
      <Bloco id="mercadopago" titulo="Mercado Pago (pagamentos)" ok={mpOk} textoPendente="Pendente: necessário para cobrar (Fase 5)">
        <Dica titulo="Como pegar as credenciais do Mercado Pago (10 minutos)">
          <ol>
            <li>Entre em <a className="underline" href="https://www.mercadopago.com.br/developers/panel/app" target="_blank" rel="noreferrer">mercadopago.com.br/developers</a> com a conta que vai <b>receber</b> os pagamentos.</li>
            <li>Clique em <b>Criar aplicação</b>. Nome: &quot;ControlaWeb&quot;. Tipo de solução: <b>Pagamentos online</b>. Produto: <b>Checkout Pro</b>.</li>
            <li>Dentro da aplicação, abra <b>Credenciais de produção</b> (pode pedir para ativar: informe o ramo e o site <code>{host}</code>).</li>
            <li>Copie o <b>Access Token</b> (começa com <code>APP_USR-</code>) e a <b>Public Key</b> e cole abaixo.</li>
            <li>Na mesma aplicação, abra <b>Webhooks → Configurar notificações</b>, modo produção, e cole esta URL:
              <code className="mt-1 block break-all rounded bg-white px-2 py-1">{urlWebhook}</code>
              Marque o evento <b>Pagamentos</b> e salve.</li>
            <li>O Mercado Pago mostra uma <b>Assinatura secreta</b>: copie e cole no campo &quot;Assinatura do webhook&quot;.</li>
          </ol>
          <p>Os nomes dos menus do Mercado Pago mudam de vez em quando. Se algo estiver diferente, procure por &quot;Credenciais&quot; e &quot;Webhooks&quot; dentro da sua aplicação.</p>
        </Dica>
        <form action={salvarMercadoPago} className="space-y-3">
          <CampoSecreto nome="mp_access_token" rotulo="Access Token" atual={mascarar(cred.mp_access_token)} placeholder="APP_USR-..." />
          <CampoSecreto nome="mp_public_key" rotulo="Public Key" atual={mascarar(cred.mp_public_key)} placeholder="APP_USR-..." />
          <CampoSecreto nome="mp_webhook_secret" rotulo="Assinatura do webhook" atual={mascarar(cred.mp_webhook_secret)} />
          <div className="max-w-48">
            <label className="rotulo">Taxa repassada no cartão (%)</label>
            <input className="campo" name="taxa_cartao" inputMode="decimal" defaultValue={String(config.taxa_cartao_percentual ?? 5)} />
          </div>
          <p className="text-xs text-zinc-400">A taxa aparece como linha separada quando o cliente paga no cartão. No Pix não há acréscimo.</p>
          {podeConfigurar && <button className="botao">Salvar Mercado Pago</button>}
        </form>
      </Bloco>

      {/* SUPERFRETE */}
      <Bloco id="superfrete" titulo="SuperFrete (frete e etiquetas)" ok={sfOk} textoPendente="Pendente: necessário para enviar (Fase 6)">
        <Dica titulo="Como pegar o token do SuperFrete (5 minutos)">
          <ol>
            <li>Entre em <a className="underline" href="https://web.superfrete.com" target="_blank" rel="noreferrer">superfrete.com</a> com a conta que vai pagar as etiquetas.</li>
            <li>Abra <b>Configurações → Integrações → API</b> (ou &quot;Desenvolvedores&quot;).</li>
            <li>Gere um <b>token</b>, copie e cole abaixo.</li>
            <li>Preencha o endereço de onde as encomendas saem. Digite o CEP que o resto se completa.</li>
            <li>Deixe saldo na carteira do SuperFrete: as etiquetas são pagas por lá.</li>
          </ol>
          <p>Peso e medidas vêm de cada produto (ou do padrão da categoria) e das caixas cadastradas em Produtos → Caixas de envio.</p>
        </Dica>
        <form action={salvarSuperFrete} className="space-y-3">
          <CampoSecreto nome="superfrete_token" rotulo="Token do SuperFrete" atual={mascarar(cred.superfrete_token)} />
          <p className="pt-2 text-sm font-medium">Remetente</p>
          <div className="grid gap-3 sm:grid-cols-6">
            <Campo nome="nome" rotulo="Nome completo" valor={r.nome} col={4} />
            <Campo nome="documento" rotulo="CPF ou CNPJ" valor={r.documento} col={2} />
            <Campo nome="telefone" rotulo="Telefone" valor={r.telefone} col={2} />
            <Campo nome="email" rotulo="E-mail" valor={r.email} col={4} />
            <div className="sm:col-span-2"><label className="rotulo">CEP</label><CepInput defaultValue={r.cep} /></div>
            <Campo nome="endereco" rotulo="Rua / Avenida" valor={r.endereco} col={3} />
            <Campo nome="numero" rotulo="Número" valor={r.numero} col={1} />
            <Campo nome="complemento" rotulo="Complemento" valor={r.complemento} col={2} />
            <Campo nome="bairro" rotulo="Bairro" valor={r.bairro} col={2} />
            <Campo nome="cidade" rotulo="Cidade" valor={r.cidade} col={1} />
            <Campo nome="uf" rotulo="UF" valor={r.uf} col={1} />
          </div>
          {podeConfigurar && <button className="botao">Salvar SuperFrete</button>}
        </form>
      </Bloco>

      {/* WHATSAPP */}
      <Bloco id="whatsapp" titulo="WhatsApp" ok={waOk} textoPendente="Desconectado">
        <p className="text-sm text-zinc-600">Não precisa de chave: a conexão é por QR Code, como no WhatsApp Web.</p>
        <Link href="/painel/whatsapp" className="botao-sec">Ir para a tela de WhatsApp</Link>
      </Bloco>
    </div>
  );
}

function Bloco({ id, titulo, ok, textoPendente, children }: { id: string; titulo: string; ok: boolean; textoPendente: string; children: React.ReactNode }) {
  return (
    <section id={id} className="cartao scroll-mt-6 space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs ${ok ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-500"}`}>
          {ok ? "Configurado" : textoPendente}
        </span>
      </div>
      {children}
    </section>
  );
}

function CampoSecreto({ nome, rotulo, atual, placeholder }: { nome: string; rotulo: string; atual: string | null; placeholder?: string }) {
  return (
    <div>
      <label className="rotulo">{rotulo}</label>
      <input className="campo font-mono" name={nome} type="password" autoComplete="off" placeholder={atual ? `${atual} (deixe vazio para manter)` : placeholder} />
      {atual && (
        <label className="mt-1 flex items-center gap-1 text-xs text-zinc-500">
          <input type="checkbox" name={`${nome}__remover`} /> remover esta chave
        </label>
      )}
    </div>
  );
}

function Campo({ nome, rotulo, valor, col }: { nome: string; rotulo: string; valor?: string; col: number }) {
  const span = { 1: "sm:col-span-1", 2: "sm:col-span-2", 3: "sm:col-span-3", 4: "sm:col-span-4" }[col];
  return (
    <div className={span}>
      <label className="rotulo">{rotulo}</label>
      <input className="campo" name={nome} defaultValue={valor} />
    </div>
  );
}
