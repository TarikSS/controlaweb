-- ControlaWeb: transforma o banco em multi-loja.
-- Cada loja tem seu estoque, PDVs, vendas e configurações.
-- A conta do CLIENTE comprador é única e vale para todas as lojas.
-- Rode DEPOIS do 0001 e do 0002. Seguro de rodar com o banco vazio ou com poucos testes:
-- tudo o que já existe passa a ser da loja MiniBox.

-- ============================================================
-- LOJAS E MEMBROS
-- ============================================================
create table public.lojas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),  -- usado no endereço do catálogo
  ativa boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.loja_membros (
  loja_id uuid not null references public.lojas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  papel text not null default 'dono' check (papel in ('dono','equipe')),
  criado_em timestamptz not null default now(),
  primary key (loja_id, user_id)
);

-- Papéis globais: 'superadmin' (dono da plataforma) ou 'comprador'
alter table public.perfis drop constraint if exists perfis_papel_check;
update public.perfis set papel = 'superadmin' where papel = 'admin';
alter table public.perfis add constraint perfis_papel_check check (papel in ('superadmin','comprador'));

-- Loja inicial
insert into public.lojas (nome, slug) values ('MiniBox', 'minibox');

-- Quem era admin vira dono da MiniBox
insert into public.loja_membros (loja_id, user_id, papel)
select (select id from public.lojas where slug = 'minibox'), user_id, 'dono'
from public.perfis where papel = 'superadmin';

-- ============================================================
-- FUNÇÕES DE PERMISSÃO
-- ============================================================
create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where user_id = auth.uid() and papel = 'superadmin');
$$;

create or replace function public.membro_loja(p_loja uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_superadmin()
      or exists (select 1 from public.loja_membros where loja_id = p_loja and user_id = auth.uid());
$$;

-- ============================================================
-- loja_id EM CADA TABELA DA LOJA
-- (compradores, votos, pdv_itens e cofre_itens herdam a loja pelo vínculo)
-- ============================================================
do $$
declare
  t text;
  minibox uuid := (select id from public.lojas where slug = 'minibox');
begin
  foreach t in array array['caixas','categorias','produtos','grupos_whatsapp','faixas_enquete','pdvs',
    'vendas','pagamentos','envios','log_eventos']
  loop
    execute format('alter table public.%I add column loja_id uuid references public.lojas(id) on delete cascade', t);
    execute format('update public.%I set loja_id = %L', t, minibox);
    execute format('alter table public.%I alter column loja_id set not null', t);
    execute format('create index on public.%I (loja_id)', t);
  end loop;
end $$;

-- ============================================================
-- SALDO: recria a view para incluir loja_id (o "p.*" de uma view é fixado na criação)
-- ============================================================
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
  where i.status in ('aguardando','enviado') and pd.status in ('preparacao','execucao')
  group by i.produto_id
) o on o.produto_id = p.id;
grant select on public.produtos_saldo to authenticated, service_role;

-- Nomes únicos por loja, não globais
alter table public.categorias drop constraint if exists categorias_nome_key;
alter table public.categorias add constraint categorias_loja_nome_key unique (loja_id, nome);
alter table public.grupos_whatsapp drop constraint if exists grupos_whatsapp_jid_grupo_key;
alter table public.grupos_whatsapp add constraint grupos_loja_jid_key unique (loja_id, jid_grupo);

-- Configurações por loja
alter table public.configuracoes add column loja_id uuid references public.lojas(id) on delete cascade;
update public.configuracoes set loja_id = (select id from public.lojas where slug = 'minibox');
alter table public.configuracoes alter column loja_id set not null;
alter table public.configuracoes drop constraint configuracoes_pkey;
alter table public.configuracoes add primary key (loja_id, chave);

-- Ban List por loja (uma loja banir alguém não afeta as outras)
create table public.loja_banidos (
  loja_id uuid not null references public.lojas(id) on delete cascade,
  telefone text not null,
  motivo text,
  criado_em timestamptz not null default now(),
  primary key (loja_id, telefone)
);
alter table public.compradores drop column banido;

-- Loja nova já nasce com faixas de enquete e configurações padrão
create or replace function public.preparar_loja()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.faixas_enquete (loja_id, ate_valor, percentuais) values
    (new.id, 10,   array[80,90,100,110,120]),
    (new.id, 30,   array[80,90,100,110,120]),
    (new.id, 100,  array[80,90,100,110,120]),
    (new.id, null, array[80,90,100,110,120]);
  insert into public.configuracoes (loja_id, chave, valor) values
    (new.id, 'taxa_cartao_percentual', '5'),
    (new.id, 'cofre_retencao_dias', 'null'),
    (new.id, 'reserva_catalogo_minutos', '15');
  return new;
end $$;
create trigger loja_criada after insert on public.lojas for each row execute function public.preparar_loja();

-- ============================================================
-- REGRAS DE SEGURANÇA (RLS) — refeitas por loja
-- ============================================================
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

alter table public.lojas enable row level security;
alter table public.loja_membros enable row level security;
alter table public.loja_banidos enable row level security;

-- Plataforma
create policy lojas_leitura on public.lojas for select using (true);  -- nome e slug são públicos (catálogo)
create policy lojas_super on public.lojas for all using (public.is_superadmin()) with check (public.is_superadmin());
create policy membros_leitura on public.loja_membros for select using (user_id = auth.uid() or public.membro_loja(loja_id));
create policy membros_super on public.loja_membros for all using (public.is_superadmin()) with check (public.is_superadmin());
create policy perfil_proprio on public.perfis for select using (user_id = auth.uid() or public.is_superadmin());
create policy perfis_super on public.perfis for all using (public.is_superadmin()) with check (public.is_superadmin());

-- Tabelas com loja_id: membro da loja faz tudo
do $$
declare t text;
begin
  foreach t in array array['caixas','categorias','produtos','grupos_whatsapp','faixas_enquete','pdvs',
    'vendas','pagamentos','envios','log_eventos','configuracoes','loja_banidos']
  loop
    execute format('create policy loja_membro on public.%I for all using (public.membro_loja(loja_id)) with check (public.membro_loja(loja_id))', t);
  end loop;
end $$;

-- Tabelas que herdam a loja
create policy loja_membro on public.pdv_itens for all
  using (public.membro_loja((select loja_id from public.pdvs where id = pdv_id)))
  with check (public.membro_loja((select loja_id from public.pdvs where id = pdv_id)));
create policy loja_membro on public.votos for all
  using (public.membro_loja((select p.loja_id from public.pdv_itens i join public.pdvs p on p.id = i.pdv_id where i.id = pdv_item_id)))
  with check (public.membro_loja((select p.loja_id from public.pdv_itens i join public.pdvs p on p.id = i.pdv_id where i.id = pdv_item_id)));
create policy loja_membro on public.cofre_itens for all
  using (public.membro_loja((select loja_id from public.vendas where id = venda_id)))
  with check (public.membro_loja((select loja_id from public.vendas where id = venda_id)));

-- Funções auxiliares (security definer evita que as regras de compradores e vendas se consultem em círculo)
create or replace function public.meu_comprador_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.compradores where user_id = auth.uid();
$$;

create or replace function public.comprador_da_minha_loja(p_comprador uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_superadmin() or exists (
    select 1 from public.vendas v
    join public.loja_membros m on m.loja_id = v.loja_id and m.user_id = auth.uid()
    where v.comprador_id = p_comprador);
$$;

create or replace function public.venda_do_comprador(p_venda uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.vendas where id = p_venda and comprador_id = public.meu_comprador_id());
$$;

-- Compradores: lojista vê quem já comprou na loja dele; superadmin vê todos
create policy loja_ve_comprador on public.compradores for select using (public.comprador_da_minha_loja(id));
create policy loja_cria_comprador on public.compradores for insert with check (auth.uid() is not null);

-- Catálogo público
create policy catalogo_categorias on public.categorias for select using (true);
create policy catalogo_produtos on public.produtos for select using (ativo);

-- Comprador (conta única, vê o que é dele em todas as lojas)
create policy comprador_proprio on public.compradores for select using (user_id = auth.uid());
create policy comprador_atualiza on public.compradores for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy comprador_vendas on public.vendas for select using (comprador_id = public.meu_comprador_id());
create policy comprador_pagamentos on public.pagamentos for select using (comprador_id = public.meu_comprador_id());
create policy comprador_cofre on public.cofre_itens for select using (public.venda_do_comprador(venda_id));
create policy comprador_envios on public.envios for select using (comprador_id = public.meu_comprador_id());

-- ============================================================
-- FOTOS: cada loja grava na própria pasta  produtos/<loja_id>/<produto_id>/arquivo
-- ============================================================
drop policy if exists fotos_admin_insere on storage.objects;
drop policy if exists fotos_admin_altera on storage.objects;
drop policy if exists fotos_admin_apaga on storage.objects;
create policy fotos_loja_insere on storage.objects for insert
  with check (bucket_id = 'produtos' and public.membro_loja(((storage.foldername(name))[1])::uuid));
create policy fotos_loja_altera on storage.objects for update
  using (bucket_id = 'produtos' and public.membro_loja(((storage.foldername(name))[1])::uuid));
create policy fotos_loja_apaga on storage.objects for delete
  using (bucket_id = 'produtos' and public.membro_loja(((storage.foldername(name))[1])::uuid));

drop function if exists public.is_admin();

-- ============================================================
-- PERMISSÕES DA API para as tabelas novas
-- ============================================================
grant select, insert, update, delete on public.lojas, public.loja_membros, public.loja_banidos to authenticated, service_role;
grant select on public.lojas to anon;
grant execute on function public.is_superadmin(), public.membro_loja(uuid), public.meu_comprador_id(),
  public.comprador_da_minha_loja(uuid), public.venda_do_comprador(uuid) to anon, authenticated, service_role;

-- Usado pelo painel /admin (com a chave service_role) para achar um usuário existente pelo e-mail
create or replace function public.id_usuario_por_email(p_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1;
$$;
revoke execute on function public.id_usuario_por_email(text) from public, anon, authenticated;
grant execute on function public.id_usuario_por_email(text) to service_role;
