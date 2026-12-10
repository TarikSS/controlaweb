-- Planos da plataforma por faturamento mensal (soma de TODAS as vendas registradas, pagas ou não).
-- A loja assina pelo Mercado Pago da PLATAFORMA (assinatura recorrente mensal).

create table public.planos (
  id text primary key,
  nome text not null,
  limite_mensal numeric(12,2),        -- null = sem limite
  preco numeric(10,2) not null,
  ordem integer not null,
  ativo boolean not null default true
);

insert into public.planos (id, nome, limite_mensal, preco, ordem) values
  ('basico',       'Básico',       10000,  69,  1),
  ('crescimento',  'Crescimento',  50000,  149, 2),
  ('profissional', 'Profissional', 100000, 199, 3),
  ('ilimitado',    'Ilimitado',    null,   299, 4);

alter table public.lojas
  add column plano_id text not null default 'basico' references public.planos(id),
  add column isenta boolean not null default false,       -- não paga (ex.: a loja do dono da plataforma)
  add column assinatura_status text not null default 'sem_assinatura'
    check (assinatura_status in ('sem_assinatura','pendente','ativa','pausada','cancelada')),
  add column assinatura_mp_id text,                       -- assinatura vigente no Mercado Pago
  add column assinatura_pendente_mp_id text,              -- nova assinatura aguardando pagamento (troca de plano)
  add column plano_pendente_id text references public.planos(id),
  add column assinatura_email text,
  add column assinatura_atualizada_em timestamptz;

-- A loja do dono da plataforma não paga
update public.lojas set isenta = true, plano_id = 'ilimitado' where slug = 'minibox';

-- Faturamento por loja num período. SECURITY INVOKER: as regras de segurança valem
-- (o lojista só soma a própria loja; o superadmin e o servidor somam todas).
-- Conta todas as vendas registradas, pagas ou não; só não conta reserva de carrinho não concluída.
create or replace function public.faturamento_lojas(p_inicio timestamptz, p_fim timestamptz)
returns table (loja_id uuid, total numeric, qtd bigint)
language sql stable security invoker set search_path = public as $$
  select v.loja_id, coalesce(sum(v.valor), 0), count(*)
  from public.vendas v
  where v.criado_em >= p_inicio and v.criado_em < p_fim and v.status <> 'reservado'
  group by v.loja_id;
$$;

alter table public.planos enable row level security;
create policy planos_leitura on public.planos for select using (true);
create policy planos_super on public.planos for all using (public.is_superadmin()) with check (public.is_superadmin());

grant select on public.planos to anon, authenticated;
grant select, insert, update, delete on public.planos to service_role;
grant execute on function public.faturamento_lojas(timestamptz, timestamptz) to authenticated, service_role;

-- O lojista NÃO pode mudar o próprio plano, isenção ou status da assinatura direto pela API:
-- isso só acontece pelo servidor (webhook do Mercado Pago) ou pelo superadmin.
revoke update on public.lojas from authenticated;
grant update (nome) on public.lojas to authenticated;
