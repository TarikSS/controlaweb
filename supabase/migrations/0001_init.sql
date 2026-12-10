-- ControlaWeb: esquema inicial completo
-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > colar > Run.

-- gen_random_uuid() já vem no Postgres 13+, sem extensão

-- ============================================================
-- PERFIS (quem é lojista/admin)
-- ============================================================
create table public.perfis (
  user_id uuid primary key references auth.users(id) on delete cascade,
  papel text not null default 'comprador' check (papel in ('admin','comprador')),
  criado_em timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where user_id = auth.uid() and papel = 'admin');
$$;

-- Cria perfil automaticamente quando alguém se cadastra
create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.criar_perfil();

-- ============================================================
-- CATÁLOGO
-- ============================================================
create table public.caixas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  altura_cm numeric(6,1) not null,
  largura_cm numeric(6,1) not null,
  comprimento_cm numeric(6,1) not null,
  peso_g integer not null default 0,
  criado_em timestamptz not null default now()
);

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  ordem integer not null default 0,
  peso_padrao_g integer,
  caixa_padrao_id uuid references public.caixas(id) on delete set null,
  criado_em timestamptz not null default now()
);

create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  codigo bigint generated always as identity,
  categoria_id uuid references public.categorias(id) on delete set null,
  nome text not null,
  descricao text,
  atributos jsonb not null default '{}'::jsonb,
  fotos text[] not null default '{}',
  valor numeric(10,2) not null default 0,          -- valor de mercado / referência
  valor_venda numeric(10,2) not null default 0,    -- valor usado nas enquetes e no catálogo
  quantidade integer not null default 0 check (quantidade >= 0),
  peso_g integer,
  altura_cm numeric(6,1),
  largura_cm numeric(6,1),
  comprimento_cm numeric(6,1),
  posicao integer not null default 0,
  ativo boolean not null default true,
  observacao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.produtos (categoria_id);
create index on public.produtos (ativo);

-- ============================================================
-- WHATSAPP
-- ============================================================
create table public.grupos_whatsapp (
  id uuid primary key default gen_random_uuid(),
  jid_grupo text not null unique,
  nome text,
  apelido text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Faixas de preço com percentuais das opções do leilão
create table public.faixas_enquete (
  id uuid primary key default gen_random_uuid(),
  ate_valor numeric(10,2),                 -- null = "acima de" (última faixa)
  percentuais numeric(6,2)[] not null,
  criado_em timestamptz not null default now()
);

-- ============================================================
-- PDVs
-- ============================================================
create table public.pdvs (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  tipo text not null check (tipo in ('leilao','venda_direta')),
  grupo_id uuid references public.grupos_whatsapp(id) on delete set null,
  abertura timestamptz,
  encerramento timestamptz,
  prazo_pagamento timestamptz,
  abrir_sozinho boolean not null default false,
  status text not null default 'preparacao'
    check (status in ('preparacao','execucao','pagamento_envio','finalizado','arquivado')),
  criado_em timestamptz not null default now()
);

create table public.pdv_itens (
  id uuid primary key default gen_random_uuid(),
  pdv_id uuid not null references public.pdvs(id) on delete cascade,
  produto_id uuid not null references public.produtos(id) on delete restrict,
  qtd_ofertada integer not null default 1 check (qtd_ofertada >= 1),  -- leilão: sempre 1
  opcoes numeric(10,2)[] not null default '{}',
  ordem integer not null default 0,
  id_mensagem_foto text,
  id_enquete text,
  status text not null default 'aguardando'
    check (status in ('aguardando','enviado','vendido','retornado')),
  criado_em timestamptz not null default now()
);
create index on public.pdv_itens (pdv_id);
create index on public.pdv_itens (produto_id);
create unique index on public.pdv_itens (id_enquete) where id_enquete is not null;

-- ============================================================
-- COMPRADORES E VOTOS
-- ============================================================
create table public.compradores (
  id uuid primary key default gen_random_uuid(),
  telefone text not null unique,           -- formato 5543999999999
  lid_whatsapp text unique,                -- código interno do WhatsApp, quando o telefone vier oculto
  nome text,
  email text,
  cpf text,
  enderecos jsonb not null default '[]'::jsonb,  -- até 3
  banido boolean not null default false,
  user_id uuid unique references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);

create table public.votos (
  id uuid primary key default gen_random_uuid(),
  pdv_item_id uuid not null references public.pdv_itens(id) on delete cascade,
  telefone text not null,
  nome_whatsapp text,
  opcao_index integer,                     -- null = voto retirado
  valor numeric(10,2),
  votado_em timestamptz not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on public.votos (pdv_item_id, ativo);

-- ============================================================
-- VENDAS, PAGAMENTOS, COFRE, ENVIOS
-- ============================================================
create table public.vendas (
  id uuid primary key default gen_random_uuid(),
  comprador_id uuid not null references public.compradores(id) on delete restrict,
  produto_id uuid not null references public.produtos(id) on delete restrict,
  pdv_item_id uuid references public.pdv_itens(id) on delete set null,  -- null = compra no catálogo
  origem text not null default 'pdv' check (origem in ('pdv','catalogo')),
  valor numeric(10,2) not null,
  status text not null default 'pendente'
    check (status in ('reservado','pendente','pago','atrasado','nao_efetuado')),
  prazo timestamptz,
  pago_em timestamptz,
  pagamento_id uuid,
  criado_em timestamptz not null default now()
);
create index on public.vendas (comprador_id, status);
create index on public.vendas (produto_id);

create table public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  comprador_id uuid not null references public.compradores(id),
  tipo text not null check (tipo in ('produtos','frete')),
  valor numeric(10,2) not null,
  taxa_cartao numeric(10,2) not null default 0,
  metodo text check (metodo in ('pix','cartao')),
  mp_payment_id text unique,
  mp_preference_id text,
  status text not null default 'pendente' check (status in ('pendente','aprovado','recusado','cancelado')),
  criado_em timestamptz not null default now()
);
alter table public.vendas
  add constraint vendas_pagamento_fk foreign key (pagamento_id) references public.pagamentos(id) on delete set null;

create table public.cofre_itens (
  id uuid primary key default gen_random_uuid(),
  venda_id uuid not null unique references public.vendas(id) on delete cascade,
  entrou_em timestamptz not null default now(),
  expira_em timestamptz,
  status text not null default 'guardado' check (status in ('guardado','expirado','em_envio','enviado'))
);

create table public.envios (
  id uuid primary key default gen_random_uuid(),
  comprador_id uuid not null references public.compradores(id),
  cofre_item_ids uuid[] not null,
  endereco jsonb not null,
  caixa_id uuid references public.caixas(id),
  peso_g integer,
  valor_frete numeric(10,2),
  servico text,
  pagamento_id uuid references public.pagamentos(id),
  superfrete_id text,
  codigo_rastreio text,
  etiqueta_url text,
  status text not null default 'aguardando_pagamento'
    check (status in ('aguardando_pagamento','pago','etiqueta_gerada','postado','entregue','cancelado')),
  criado_em timestamptz not null default now()
);

-- ============================================================
-- CONFIGURAÇÕES E LOG
-- ============================================================
create table public.configuracoes (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now()
);

create table public.log_eventos (
  id bigint generated always as identity primary key,
  tipo text not null,
  pdv_id uuid references public.pdvs(id) on delete set null,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
create index on public.log_eventos (pdv_id, criado_em desc);

-- ============================================================
-- SALDO DISPONÍVEL
-- disponível = quantidade - (vendas não canceladas) - (ofertas em PDV ainda não apurado)
-- ============================================================
create or replace view public.produtos_saldo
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
  where i.status in ('aguardando','enviado') and pd.status in ('preparacao','execucao')
  group by i.produto_id
) o on o.produto_id = p.id;

-- ============================================================
-- SEGURANÇA (RLS)
-- Admin vê e altera tudo. Comprador vê só o que é dele.
-- Visitante vê só o catálogo ativo.
-- ============================================================
alter table public.perfis enable row level security;
alter table public.caixas enable row level security;
alter table public.categorias enable row level security;
alter table public.produtos enable row level security;
alter table public.grupos_whatsapp enable row level security;
alter table public.faixas_enquete enable row level security;
alter table public.pdvs enable row level security;
alter table public.pdv_itens enable row level security;
alter table public.compradores enable row level security;
alter table public.votos enable row level security;
alter table public.vendas enable row level security;
alter table public.pagamentos enable row level security;
alter table public.cofre_itens enable row level security;
alter table public.envios enable row level security;
alter table public.configuracoes enable row level security;
alter table public.log_eventos enable row level security;

do $$
declare t text;
begin
  foreach t in array array['perfis','caixas','categorias','produtos','grupos_whatsapp','faixas_enquete',
    'pdvs','pdv_itens','compradores','votos','vendas','pagamentos','cofre_itens','envios',
    'configuracoes','log_eventos']
  loop
    execute format('create policy admin_tudo on public.%I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

create policy perfil_proprio on public.perfis for select using (user_id = auth.uid());

-- Catálogo público
create policy catalogo_categorias on public.categorias for select using (true);
create policy catalogo_produtos on public.produtos for select using (ativo);

-- Comprador
create policy comprador_proprio on public.compradores for select using (user_id = auth.uid());
create policy comprador_atualiza on public.compradores for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy comprador_vendas on public.vendas for select
  using (comprador_id in (select id from public.compradores where user_id = auth.uid()));
create policy comprador_pagamentos on public.pagamentos for select
  using (comprador_id in (select id from public.compradores where user_id = auth.uid()));
create policy comprador_cofre on public.cofre_itens for select
  using (venda_id in (select v.id from public.vendas v join public.compradores c on c.id = v.comprador_id where c.user_id = auth.uid()));
create policy comprador_envios on public.envios for select
  using (comprador_id in (select id from public.compradores where user_id = auth.uid()));

-- ============================================================
-- FOTOS (Storage)
-- ============================================================
insert into storage.buckets (id, name, public) values ('produtos', 'produtos', true)
  on conflict (id) do nothing;

create policy fotos_leitura on storage.objects for select using (bucket_id = 'produtos');
create policy fotos_admin_insere on storage.objects for insert with check (bucket_id = 'produtos' and public.is_admin());
create policy fotos_admin_altera on storage.objects for update using (bucket_id = 'produtos' and public.is_admin());
create policy fotos_admin_apaga on storage.objects for delete using (bucket_id = 'produtos' and public.is_admin());

-- ============================================================
-- DADOS INICIAIS
-- ============================================================
insert into public.faixas_enquete (ate_valor, percentuais) values
  (10,   array[80,90,100,110,120]),
  (30,   array[80,90,100,110,120]),
  (100,  array[80,90,100,110,120]),
  (null, array[80,90,100,110,120]);

insert into public.configuracoes (chave, valor) values
  ('taxa_cartao_percentual', '5'),
  ('cofre_retencao_dias', 'null'),
  ('reserva_catalogo_minutos', '15');
