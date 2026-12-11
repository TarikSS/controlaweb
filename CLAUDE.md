@AGENTS.md

# ControlaWeb — contexto do projeto

Plataforma própria de vendas por enquete no WhatsApp (substitui o Trading Stock na operação da MiniBox).
Genérica: vende qualquer produto; categorias criadas pelo lojista. Sem gamificação (moedas, booster, coleção).
MULTI-LOJA: cada loja tem estoque, PDVs, vendas, WhatsApp, Mercado Pago e SuperFrete próprios.
A conta do CLIENTE é única e vale para todas as lojas (pedidos e cofre separados por loja).

## Princípios de produto (o objetivo é controle e vendas no WhatsApp, não copiar o Trading Stock)
1. Menos trabalho manual: tudo o que o lojista repete deve dar para fazer em lote (cadastro por foto, cobrança, etiquetas).
2. O painel mostra o que fazer hoje (pagamentos a conferir, envios a etiquetar, atrasados), não só relatórios.
3. Celular primeiro: o lojista opera pelo celular durante o leilão. Toda tela precisa funcionar bem em tela pequena.
4. WhatsApp é a parte mais frágil: proteger o número (ritmo de envio, nada automático no privado) e registrar tudo no log.
5. Toda tela tem uma Dica 💡 (src/components/Dica.tsx) que abre e explica; todo campo que exige configuração externa
   tem passo a passo ali mesmo, sem mandar para outra página. Linguagem simples, de lojista.
   Integrações ficam TODAS em Configurações → Integrações (APIs): Claude, Mercado Pago, SuperFrete, WhatsApp.
6. Fotos são reduzidas no navegador e enviadas direto ao Storage (a Vercel recusa envios acima de 4,5 MB).

## Chaves das integrações (0004_integracoes.sql)
- Tabela `loja_credenciais`: sem policies; só o servidor lê com service_role (`src/lib/credenciais.ts`).
  Nunca mandar chave completa ao navegador: usar `mascarar()`. Só dono da loja (ou superadmin) altera (`podeConfigurar`).
- Claude: chave e modelo da loja; ANTHROPIC_API_KEY da Vercel é só reserva enquanto a loja não configura a dela.
- Webhook do Mercado Pago (Fase 5): `/api/webhooks/mercadopago/<loja_id>`.

## Planos da plataforma (0005_planos.sql)
- Básico até R$ 10 mil/mês = R$ 69 · Crescimento até R$ 50 mil = R$ 149 · Profissional até R$ 100 mil = R$ 199 · Ilimitado = R$ 299.
- Faturamento = TODAS as vendas registradas no mês do calendário (Brasília), pagas ou não; exceto status 'reservado'.
  Função `faturamento_lojas(inicio, fim)` (security invoker). Regras puras em `src/lib/regras/planos.ts`.
- Passou do limite: NÃO bloqueia (nunca travar loja no meio de leilão). Aviso no painel a partir de 80% e plano indicado.
- Assinatura recorrente no Mercado Pago DA PLATAFORMA (env MP_PLATAFORMA_ACCESS_TOKEN / MP_PLATAFORMA_WEBHOOK_SECRET),
  `/preapproval` com status pending -> lojista paga no init_point. Webhook `/api/webhooks/assinatura` consulta o MP.
- Troca de plano: nova assinatura fica em `assinatura_pendente_mp_id`/`plano_pendente_id`; só quando autorizada vira a
  vigente e a antiga é cancelada (quem desiste no checkout não fica sem plano).
- Lojista não pode alterar plano/isenção/status pela API (sem grant de update em lojas); só servidor e superadmin.
- Loja `isenta` não paga (MiniBox). /admin mostra vendas do mês por loja, receita mensal, lojas acima do plano.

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
Ela usa security_invoker: o catálogo público lê com a service role no servidor (visitante não lê vendas).

## Fases
- [x] Fase 1 — base e estoque: login do lojista, categorias, caixas, produtos com fotos, estoque com filtros e exportação CSV,
      faixas de enquete com prévia, regras de enquete/apuração com testes.
- [x] Fase 2 — cadastro por foto com IA (/painel/estoque/ia): até 3 fotos analisadas em paralelo, revisão e salvamento em lote;
      estilo das descrições por loja (configuracoes.ia_instrucoes); lib em src/lib/ia/descrever.ts (structured outputs).
      Fotos do formulário de produto agora vão direto do navegador ao Storage (src/lib/fotos.ts).
- [~] Fase 3 — WhatsApp (código pronto, falta teste real): /painel/whatsapp com QR Code, grupos (busca ou comando
      `!registrar` no grupo), teste de enquete com votos ao vivo e diagnóstico (whatsapp_eventos, 7 dias).
      Evolution API FIXADA em v2.3.7 (2.4+ exige licença); instalação em infra/whatsapp/instalar.sh (Docker + Caddy HTTPS
      via sslip.io, salva mensagens para decifrar votos). Uma instância por loja (`cw-<slug>`), servidor da plataforma
      (env EVOLUTION_URL, EVOLUTION_API_KEY, WHATSAPP_WEBHOOK_TOKEN). Webhook /api/webhooks/whatsapp/<loja_id>?token=.
      Leitor de votos tolerante a formatos (src/lib/whatsapp/votos.ts): rótulo, objeto {name} ou hash SHA-256;
      telefone via participantAlt/participantPn, senão guarda o LID. NO PRIMEIRO TESTE REAL: conferir no diagnóstico o
      formato do voto e se vem telefone ou LID, e ajustar o leitor + testes.
- [~] Fase 4 — PDVs (código pronto, falta teste real junto com o WhatsApp): /painel/pdvs (abas por status, criação com
      atalhos de data), /painel/pdvs/[id] (adicionar produtos com saldo, iniciar/encerrar agora, reenviar erros, lance
      atual ao vivo, vencedores, log), /resultados/[id] público (primeiro nome + final do telefone).
      Motor src/lib/pdv/motor.ts chamado a cada minuto por pg_cron+pg_net (0008_agendamento.sql) em /api/cron/pdvs?token=
      (env CRON_TOKEN): abre agendados, mensagem de abertura, lotes de 6 itens com reserva SKIP LOCKED
      (reservar_itens_envio), orçamento de 200 s; encerra com trava em encerrado_em, apura (regras/apuracao.ts), cria
      compradores (telefone ou lid:) e vendas pendentes com prazo, devolve não vendidos, manda link no grupo.
      Leilão com N unidades = N itens de 1 unidade. Datas de formulário = horário de Brasília (regras/datas.ts).
- [x] Fase 5 — área do cliente e Mercado Pago (código pronto, testes reais no final): /entrar com código de 6 dígitos no
      WhatsApp (HMAC, 10 min, 5 tentativas, 3 códigos/15 min; sai pela instância da última loja onde comprou ou
      WHATSAPP_INSTANCIA_PLATAFORMA) e sessão por magiclink+verifyOtp com e-mail interno <tel>@clientes.controlaweb.app.
      /cliente: pedidos por loja (Pix /v1/payments ou cartão Checkout Pro, um pagamento por loja), /cliente/pagamento/[id]
      com QR e consulta a cada 5 s, endereços (até 3), perfil. Webhook /api/webhooks/mercadopago/<loja_id> e
      conferência de pendentes no cron (src/lib/pagamentos.ts, idempotente). /painel/financeiro: abas, relatório em lote
      (um texto por cliente com TODAS as pendências, em fila_whatsapp, pula quem só tem LID), marcar pago, não efetuado.
      Rotinas do minuto (src/lib/rotinas.ts): marcar_atrasados, conferir pagamentos, liberar reservas de 15 min,
      fila de mensagens (5 por minuto, pausa de 6 a 12 s, só com WhatsApp conectado).
- [x] Fase 6 — cofre e envio (código pronto, teste real no final): /cliente/cofre (itens por loja, escolhe endereço,
      cota no SuperFrete com a menor caixa — regras/caixas.ts —, cria envio e paga o frete), /cliente/envios (rastreio,
      cancelar envio não pago devolve ao cofre). Frete pago -> etiqueta emitida sozinha (src/lib/envios.ts gerarEtiqueta,
      usa o saldo da carteira SuperFrete da loja). /painel/envios: A etiquetar, A postar (imprimir em lote via /tag/print —
      endpoint NÃO verificado, com mensagem de reserva —, postado, rastreio pela fila), A caminho, Cofre dos clientes.
      Prazo de guarda: configuracoes.cofre_retencao_dias -> expirar_cofre() no cron (só marca, não devolve).
- [x] Fase 7 — catálogo público (0010_catalogo.sql): /c/<slug> (lido no servidor com service role, só ativos com saldo),
      carrinho no localStorage do aparelho, /c/<slug>/carrinho -> reservar_catalogo() (trava FOR UPDATE, vendas
      'reservado' origem catalogo, prazo 15 min) e pagamento na hora. liberar_reservas() no cron apaga reservas vencidas,
      mas espera o Pix (35 min) se já foi gerado; pago sem venda -> log 'pagamento_sem_venda'. Login vindo do catálogo
      usa o WhatsApp da loja (/entrar?voltar=&loja=). Liga/desliga e recado em /painel/configuracoes/catalogo
      (policy lojas_dono_altera + grant só de nome/catalogo_*).
- [x] Fase 8 — /painel mostra "O que fazer" (WhatsApp caído, pagamento sem venda, etiqueta com erro, atrasados, pacotes
      a postar, PDVs do dia, mensagens com erro), primeiros passos que somem quando prontos e números do mês.
      /painel/compradores (ranking, em aberto, quantas vezes não pagou, histórico em /[id], banir/desbanir) e Ban List
      (loja_banidos; aceita lid:). Aviso no grupo com @todos (mentionsEveryOne) em /painel/whatsapp.
- [ ] Fase 9 — operação em paralelo com o Trading Stock

## Ambiente de desenvolvimento
O código é escrito numa sessão do Claude sem acesso de rede ao Supabase/Vercel: testar regras com vitest e
o SQL com PGlite; as integrações são testadas pelo dono no deploy da Vercel.
