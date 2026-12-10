@AGENTS.md

# ControlaWeb — contexto do projeto

Plataforma própria de vendas por enquete no WhatsApp (substitui o Trading Stock na operação da MiniBox).
Genérica: vende qualquer produto; categorias criadas pelo lojista. Sem gamificação (moedas, booster, coleção).
MULTI-LOJA: cada loja tem estoque, PDVs, vendas, WhatsApp, Mercado Pago e SuperFrete próprios.
A conta do CLIENTE é única e vale para todas as lojas (pedidos e cofre separados por loja).

## Três portas de entrada
- `/loja` — login do lojista (e-mail e senha). Leva ao `/painel` da loja.
- `/entrar` — login do cliente (telefone + código no WhatsApp, Fase 5).
- `/admin` — dono da plataforma (perfis.papel = 'superadmin'): cria lojas, dá acessos, ativa/desativa, abre o painel de qualquer loja.

Documento de requisitos completo: https://claude.ai/artifact/E5XRQyPGBYc7yVcck22utG

## Stack
- Next.js 16 (App Router, TypeScript, Tailwind 4). Cache Components DESLIGADO (next.config.ts).
  Na v16, middleware se chama `proxy` (src/proxy.ts). `params`, `searchParams` e `cookies()` são assíncronos.
- Supabase: Postgres, Auth, Storage (bucket `produtos`), Edge Functions e pg_cron (fases 3+).
- Evolution API (WhatsApp, VPS própria), Mercado Pago, SuperFrete, API do Claude.
- Testes: `npm test` (vitest). Build: `npm run build`.

## Estrutura
- `supabase/migrations/` — SQL do banco. Rodar no SQL Editor do Supabase, em ordem.
- `src/lib/regras/` — regras de negócio puras e testadas (enquete, apuração). Toda regra crítica fica aqui, com teste.
- `src/lib/supabase/server.ts` — `createClient()` (sessão do usuário, respeita RLS) e `createAdminClient()` (service role, só servidor).
- `src/lib/auth.ts` — `requireLojista()` devolve `{ supabase, user, loja }`: chamar no início de TODA página e Server Action
  do painel, e SEMPRE filtrar/gravar com `loja_id = loja.id` (o RLS protege, mas o superadmin enxerga todas as lojas).
  `requireSuperadmin()` para o /admin. A loja atual fica no cookie `loja_atual`.
- `src/app/painel/` — painel do lojista. `src/app/loja/` — login do lojista. `src/app/admin/` — admin da plataforma.
- Fotos no Storage: `produtos/<loja_id>/<produto_id>/<arquivo>` (a regra de segurança confere a pasta da loja).

## Regras de negócio (não mudar sem o dono pedir)
- Opções do leilão = valor_venda x percentual da faixa, SEMPRE arredondado para cima no real inteiro (R$ 7,50 -> R$ 8).
- Venda direta ("quantidade"): 2 opções, valor e "X". Votos no X são ignorados. Os N primeiros (qtd_ofertada) levam.
- Leilão: SEMPRE 1 unidade por enquete. Vence o maior valor; empate = quem marcou essa opção primeiro.
- Vale a escolha final de cada votante (troca/retirada de voto). Ignora banidos e votos após o encerramento.
- Encerramento: posta no grupo o link de arremates + login. Cobrança no privado é SEMPRE manual (risco de banimento).
- Prazo vencido -> venda "atrasado"; não volta sozinha ao estoque. Ação "Pagamento não efetuado" devolve ao estoque.
- Cartão: taxa (configuracoes.taxa_cartao_percentual) em linha separada. Pix sem acréscimo.
- Pago -> cofre do comprador. Envio: soma peso/medidas, escolhe a menor caixa que comporta, cota no SuperFrete.
- Catálogo: item reservado por 15 min no checkout.
- Comprador identificado pelo telefone 55DDDNUMERO. Login do comprador por código no WhatsApp.

## Banco multi-loja (0003_multi_loja.sql)
- `lojas`, `loja_membros` (dono/equipe), `loja_banidos` (Ban List por loja).
- Tabelas com `loja_id`: caixas, categorias, produtos, grupos_whatsapp, faixas_enquete, pdvs, vendas, pagamentos, envios,
  log_eventos, configuracoes (PK loja_id+chave). pdv_itens, votos e cofre_itens herdam pela relação.
- `compradores` é global (conta única). Funções security definer evitam recursão entre regras de compradores e vendas.
- Loja nova recebe faixas de enquete e configurações padrão por trigger.
- Views com `p.*` são fixadas na criação: ao adicionar coluna em produtos, recriar `produtos_saldo`.
- Projetos novos do Supabase podem não liberar tabelas para a API: toda migração que cria tabela deve ter os `grant`.

## Saldo do estoque
View `produtos_saldo`: disponivel = quantidade - vendas (exceto nao_efetuado) - ofertas em PDV em preparação/execução.
Ela usa security_invoker: para o catálogo público (fase 7) criar uma função security definer, porque visitante não lê vendas.

## Fases
- [x] Fase 1 — base e estoque: login do lojista, categorias, caixas, produtos com fotos, estoque com filtros e exportação CSV,
      faixas de enquete com prévia, regras de enquete/apuração com testes.
- [ ] Fase 2 — IA nas fotos (Claude lê a foto e sugere nome, descrição, categoria, atributos)
- [ ] Fase 3 — WhatsApp (Evolution API): conexão, grupos, envio de foto/enquete, webhook de votos. TESTAR CEDO se vem telefone ou LID.
- [ ] Fase 4 — PDVs: assistente, disparo agendado, encerramento, apuração, retorno ao estoque, log
- [ ] Fase 5 — área do comprador e Mercado Pago
- [ ] Fase 6 — cofre e envio (SuperFrete)
- [ ] Fase 7 — catálogo público
- [ ] Fase 8 — dashboard, financeiro, ban list
- [ ] Fase 9 — operação em paralelo com o Trading Stock

## Ambiente de desenvolvimento
O código é escrito numa sessão do Claude sem acesso de rede ao Supabase/Vercel: testar regras com vitest e
o SQL com PGlite; as integrações são testadas pelo dono no deploy da Vercel.
