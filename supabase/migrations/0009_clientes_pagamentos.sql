-- 0009 - Área do cliente, pagamentos (Mercado Pago da loja), fila de mensagens e atrasados.
-- Pode ser rodada de novo sem erro (pula o que já existe).

-- Códigos de acesso do cliente (enviados pelo WhatsApp). Só o servidor lê.
create table if not exists public.login_codigos (
  id uuid primary key default gen_random_uuid(),
  telefone text not null,
  codigo_hash text not null,
  expira_em timestamptz not null,
  tentativas int not null default 0,
  usado boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists login_codigos_tel_idx on public.login_codigos (telefone, criado_em desc);
alter table public.login_codigos enable row level security;
revoke all on public.login_codigos from anon, authenticated;
grant select, insert, update, delete on public.login_codigos to service_role;

-- Pagamentos: quais vendas cada tentativa cobre e os dados do Pix
alter table public.pagamentos
  add column if not exists venda_ids uuid[] not null default '{}',
  add column if not exists envio_id uuid references public.envios(id) on delete set null,
  add column if not exists pix_copia_cola text,
  add column if not exists pix_qr_base64 text,
  add column if not exists link_pagamento text,
  add column if not exists aprovado_em timestamptz;
create index if not exists pagamentos_loja_status_idx on public.pagamentos (loja_id, status);

-- Fila de mensagens no privado (relatórios de cobrança, rastreios). Enviada aos poucos pelo agendamento.
create table if not exists public.fila_whatsapp (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas(id) on delete cascade,
  destino text not null,                 -- telefone 55DDDNUMERO
  texto text not null,
  motivo text not null default 'relatorio',
  status text not null default 'pendente' check (status in ('pendente','enviando','enviado','erro')),
  erro text,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz
);
create index if not exists fila_whatsapp_status_idx on public.fila_whatsapp (status, criado_em);
alter table public.fila_whatsapp enable row level security;
drop policy if exists loja_membro on public.fila_whatsapp;
create policy loja_membro on public.fila_whatsapp for all using (public.membro_loja(loja_id)) with check (public.membro_loja(loja_id));
grant select, insert, update, delete on public.fila_whatsapp to authenticated, service_role;

create or replace function public.reservar_fila_whatsapp(p_qtd int)
returns setof public.fila_whatsapp language sql security definer set search_path = public as $$
  update public.fila_whatsapp set status = 'enviando'
  where id in (select id from public.fila_whatsapp where status = 'pendente' order by criado_em limit p_qtd for update skip locked)
  returning *;
$$;
revoke execute on function public.reservar_fila_whatsapp(int) from public, anon, authenticated;
grant execute on function public.reservar_fila_whatsapp(int) to service_role;

-- Prazo vencido -> atrasado (não volta ao estoque sozinho)
create or replace function public.marcar_atrasados()
returns int language sql security definer set search_path = public as $$
  with x as (update public.vendas set status = 'atrasado' where status = 'pendente' and prazo is not null and prazo < now() returning 1)
  select count(*)::int from x;
$$;
revoke execute on function public.marcar_atrasados() from public, anon, authenticated;
grant execute on function public.marcar_atrasados() to service_role;
