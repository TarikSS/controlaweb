# Checklist final: o que depende do Tarik

Tudo abaixo é configuração. O código das fases 1 a 8 está pronto.

## 1. Banco (Supabase → SQL Editor, nesta ordem)
- [ ] 0006_whatsapp.sql
- [ ] 0007_pdvs.sql
- [ ] 0008_agendamento.sql: antes de rodar, troque `SEU_TOKEN` pelo mesmo valor de `CRON_TOKEN` da Vercel
- [ ] 0009_clientes_pagamentos.sql
- [ ] 0010_catalogo.sql

## 2. Vercel → Settings → Environment Variables (depois, Redeploy)
- [ ] `CRON_TOKEN`: uma senha longa inventada (a mesma da 0008)
- [ ] `EVOLUTION_URL`, `EVOLUTION_API_KEY`, `WHATSAPP_WEBHOOK_TOKEN`: o instalador da VPS mostra no fim
- [ ] `MP_PLATAFORMA_ACCESS_TOKEN` e `MP_PLATAFORMA_WEBHOOK_SECRET`: Mercado Pago da plataforma (assinaturas)
- [ ] `WHATSAPP_INSTANCIA_PLATAFORMA` (opcional): nome da instância que manda o código de login quando a loja não tem número conectado
- [ ] `ANTHROPIC_API_KEY` (opcional, só reserva)

## 3. VPS do WhatsApp
- [ ] Criar a máquina (Oracle quando liberar capacidade, ou outra Ubuntu com 2 GB+)
- [ ] Rodar `infra/whatsapp/instalar.sh` com sudo e copiar os 3 valores para a Vercel

## 4. Na loja (painel → Configurações → Integrações)
- [ ] Claude, Mercado Pago (copiar a URL do webhook mostrada na tela para o painel do MP), SuperFrete (token, endereço do remetente e saldo na carteira)
- [ ] WhatsApp: ler o QR e registrar os grupos
- [ ] Categorias, caixas de envio, faixas de enquete, taxa do cartão, prazo de guarda do cofre
- [ ] Catálogo online: ligar quando quiser

## 5. Testes reais (nesta ordem)
1. Teste de enquete num grupo de teste: conferir no diagnóstico se o voto chega com telefone ou LID (me mandar o print)
2. PDV pequeno (2 itens): abrir, votar, encerrar, ver o link no grupo
3. Login do cliente pelo código no WhatsApp
4. Pagar 1 item por Pix (valor baixo) e conferir que foi para o cofre
5. Pedir envio, pagar o frete, conferir a etiqueta no SuperFrete e o botão Imprimir
6. Catálogo: comprar 1 item, deixar 1 reserva vencer
7. Relatório de cobrança no privado para você mesmo

Depois: ajustes do teste e design.
