-- 0008 - Agendamento: chama o motor dos PDVs a cada minuto (abre, envia em lotes e encerra).
-- ANTES DE RODAR: troque SEU_SITE pelo endereço da Vercel e SEU_TOKEN pelo valor de CRON_TOKEN cadastrado na Vercel.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('controlaweb-pdvs') where exists (select 1 from cron.job where jobname = 'controlaweb-pdvs');

select cron.schedule(
  'controlaweb-pdvs',
  '* * * * *',
  $$ select net.http_get(
       url := 'https://SEU_SITE/api/cron/pdvs?token=SEU_TOKEN',
       timeout_milliseconds := 290000
     ); $$
);

-- Limpeza diária dos avisos de diagnóstico do WhatsApp (guarda 7 dias)
select cron.unschedule('controlaweb-limpeza') where exists (select 1 from cron.job where jobname = 'controlaweb-limpeza');
select cron.schedule('controlaweb-limpeza', '0 7 * * *', $$ select public.limpar_eventos_whatsapp(); $$);
