-- Chaves das integrações de cada loja (Claude, Mercado Pago, SuperFrete).
-- Tabela SEM regras de leitura para usuários: só o servidor (chave service_role) lê e grava.
-- O painel mostra apenas os últimos 4 caracteres de cada chave.

create table public.loja_credenciais (
  loja_id uuid primary key references public.lojas(id) on delete cascade,
  claude_api_key text,
  claude_modelo text,
  mp_access_token text,
  mp_public_key text,
  mp_webhook_secret text,
  superfrete_token text,
  remetente jsonb not null default '{}'::jsonb,  -- nome, documento, telefone, email, cep, endereco, numero, complemento, bairro, cidade, uf
  atualizado_em timestamptz not null default now()
);

alter table public.loja_credenciais enable row level security;
-- Nenhuma policy: anon e authenticated não leem nem gravam. O servidor usa service_role.
revoke all on public.loja_credenciais from anon, authenticated;
grant select, insert, update, delete on public.loja_credenciais to service_role;
