-- 0006 - WhatsApp: conexão por loja, grupos, enquetes enviadas, votos e diagnóstico.
-- Pode ser rodada de novo sem erro (pula o que já existe).

-- Conexão de cada loja (uma instância da Evolution API por loja)
alter table public.lojas
  add column if not exists whatsapp_instancia text unique,        -- nome da instância na Evolution API
  add column if not exists whatsapp_status text not null default 'desconectado'
    check (whatsapp_status in ('desconectado','conectando','conectado')),
  add column if not exists whatsapp_numero text,
  add column if not exists whatsapp_atualizado_em timestamptz;

-- O lojista não altera esses campos direto pela API (só o servidor) — já não tem grant de update em lojas (0005).

-- Toda enquete enviada (de PDV ou de teste). Liga o ID da mensagem do WhatsApp às opções e ao produto.
create table if not exists public.enquetes (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas(id) on delete cascade,
  pdv_item_id uuid references public.pdv_itens(id) on delete cascade,   -- null = enquete de teste
  grupo_jid text not null,
  mensagem_id text not null,
  titulo text not null,
  opcoes text[] not null,                 -- rótulos exatamente como enviados ("R$ 68", "X")
  valores numeric(10,2)[] not null,       -- valor de cada opção; null no "X"
  enviada_em timestamptz not null default now(),
  unique (loja_id, mensagem_id)
);
create index if not exists enquetes_pdv_item_idx on public.enquetes (pdv_item_id);

-- Votos passam a apontar para a enquete (o pdv_item vem por ela)
alter table public.votos add column if not exists enquete_id uuid references public.enquetes(id) on delete cascade;
alter table public.votos alter column pdv_item_id drop not null;
alter table public.votos add column if not exists lid text;            -- identificador interno do WhatsApp, quando vier no lugar do telefone
create index if not exists votos_enquete_idx on public.votos (enquete_id, votado_em);

-- Avisos brutos recebidos da Evolution API (diagnóstico). Limpeza automática dos antigos pela função abaixo.
create table if not exists public.whatsapp_eventos (
  id bigint generated always as identity primary key,
  loja_id uuid references public.lojas(id) on delete cascade,
  evento text,
  resumo text,
  payload jsonb not null,
  recebido_em timestamptz not null default now()
);
create index if not exists whatsapp_eventos_loja_idx on public.whatsapp_eventos (loja_id, recebido_em desc);

create or replace function public.limpar_eventos_whatsapp()
returns void language sql security definer set search_path = public as $$
  delete from public.whatsapp_eventos where recebido_em < now() - interval '7 days';
$$;

-- Segurança
alter table public.enquetes enable row level security;
alter table public.whatsapp_eventos enable row level security;
drop policy if exists loja_membro on public.enquetes;
create policy loja_membro on public.enquetes for all using (public.membro_loja(loja_id)) with check (public.membro_loja(loja_id));
drop policy if exists loja_membro_leitura on public.whatsapp_eventos;
create policy loja_membro_leitura on public.whatsapp_eventos for select using (public.membro_loja(loja_id));

-- votos: a regra antiga dependia de pdv_item_id; agora vale pela enquete
drop policy if exists loja_membro on public.votos;
create policy loja_membro on public.votos for all
  using (public.membro_loja((select loja_id from public.enquetes where id = enquete_id)))
  with check (public.membro_loja((select loja_id from public.enquetes where id = enquete_id)));

grant select, insert, update, delete on public.enquetes to authenticated, service_role;
grant select on public.whatsapp_eventos to authenticated;
grant select, insert, update, delete on public.whatsapp_eventos to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on function public.limpar_eventos_whatsapp() to service_role;
