-- 0007 - PDVs: disparo em lotes, status dos itens, apuração e resultados.
-- Pode ser rodada de novo sem erro (pula o que já existe).

-- Novos status dos itens: "enviando" (reservado por um lote) e "erro" (falhou no envio)
alter table public.pdv_itens drop constraint if exists pdv_itens_status_check;
alter table public.pdv_itens add constraint pdv_itens_status_check
  check (status in ('aguardando','enviando','enviado','erro','vendido','retornado'));
alter table public.pdv_itens
  add column if not exists erro text,
  add column if not exists enviado_em timestamptz;

alter table public.pdvs
  add column if not exists iniciado_em timestamptz,
  add column if not exists encerrado_em timestamptz,
  add column if not exists mensagem_abertura_enviada boolean not null default false;

-- Reserva até N itens para envio sem que duas execuções peguem o mesmo item (SKIP LOCKED).
create or replace function public.reservar_itens_envio(p_pdv uuid, p_qtd int)
returns setof public.pdv_itens language sql security definer set search_path = public as $$
  update public.pdv_itens set status = 'enviando'
  where id in (
    select id from public.pdv_itens
    where pdv_id = p_pdv and status = 'aguardando'
    order by ordem, criado_em
    limit p_qtd
    for update skip locked
  )
  returning *;
$$;
revoke execute on function public.reservar_itens_envio(uuid, int) from public, anon, authenticated;
grant execute on function public.reservar_itens_envio(uuid, int) to service_role;

-- Saldo: itens em qualquer etapa antes da apuração contam como "em PDV"
drop view if exists public.produtos_saldo;
create view public.produtos_saldo
with (security_invoker = true) as
select
  p.*,
  coalesce(v.qtd_vendida, 0) as qtd_vendida,
  coalesce(o.qtd_em_pdv, 0) as qtd_em_pdv,
  greatest(p.quantidade - coalesce(v.qtd_vendida, 0) - coalesce(o.qtd_em_pdv, 0), 0) as disponivel,
  o.pdv_nome as vinculado_em
from public.produtos p
left join (
  select produto_id, count(*)::int as qtd_vendida
  from public.vendas where status <> 'nao_efetuado'
  group by produto_id
) v on v.produto_id = p.id
left join (
  select i.produto_id, sum(i.qtd_ofertada)::int as qtd_em_pdv, min(pd.nome) as pdv_nome
  from public.pdv_itens i join public.pdvs pd on pd.id = i.pdv_id
  where i.status in ('aguardando','enviando','enviado','erro') and pd.status in ('preparacao','execucao')
  group by i.produto_id
) o on o.produto_id = p.id;
grant select on public.produtos_saldo to authenticated, service_role;
