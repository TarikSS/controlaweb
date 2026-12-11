-- 0010 — Catálogo público (Fase 7) e prazo de guarda do cofre
-- Rodar no SQL Editor do Supabase depois da 0009.

-- Catálogo liga/desliga por loja (o lojista pode alterar estas colunas)
alter table public.lojas
  add column if not exists catalogo_ativo boolean not null default false,
  add column if not exists catalogo_texto text;
grant update (nome, catalogo_ativo, catalogo_texto) on public.lojas to authenticated;

-- Reserva atômica do carrinho: trava os produtos, confere o saldo e cria vendas "reservado" (1 por unidade).
-- Duas pessoas comprando o último item ao mesmo tempo: só a primeira consegue.
create or replace function public.reservar_catalogo(p_loja uuid, p_comprador uuid, p_itens jsonb)
returns uuid[]
language plpgsql security definer set search_path = public as $$
declare
  it jsonb;
  v_prod uuid;
  v_qtd int;
  v_disp int;
  v_valor numeric;
  v_nome text;
  ids uuid[] := '{}';
  novo uuid;
begin
  if not exists (select 1 from lojas where id = p_loja and ativa and catalogo_ativo) then
    raise exception 'Catálogo desta loja está fechado.';
  end if;
  if exists (select 1 from loja_banidos b join compradores c on c.telefone = b.telefone where b.loja_id = p_loja and c.id = p_comprador) then
    raise exception 'Não foi possível concluir a compra.';
  end if;

  -- trava as linhas dos produtos na mesma ordem (evita deadlock)
  perform 1 from produtos where id in (select (x->>'produto_id')::uuid from jsonb_array_elements(p_itens) x) and loja_id = p_loja
    order by id for update;

  for it in select * from jsonb_array_elements(p_itens) loop
    v_prod := (it->>'produto_id')::uuid;
    v_qtd := greatest(1, least(coalesce((it->>'qtd')::int, 1), 50));
    select s.disponivel, s.valor_venda, s.nome into v_disp, v_valor, v_nome
      from produtos_saldo s where s.id = v_prod and s.loja_id = p_loja and s.ativo;
    if v_disp is null then raise exception 'Produto indisponível.'; end if;
    if v_disp < v_qtd then
      raise exception 'Só restam % unidade(s) de "%".', v_disp, v_nome;
    end if;
    for i in 1..v_qtd loop
      insert into vendas (loja_id, comprador_id, produto_id, origem, valor, status, prazo)
        values (p_loja, p_comprador, v_prod, 'catalogo', v_valor, 'reservado', now() + interval '15 minutes')
        returning id into novo;
      ids := ids || novo;
    end loop;
  end loop;
  return ids;
end $$;
revoke all on function public.reservar_catalogo(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.reservar_catalogo(uuid, uuid, jsonb) to service_role;

-- Libera reservas vencidas. Se o cliente já gerou um Pix (vale 30 min), espera o Pix vencer antes de liberar.
create or replace function public.liberar_reservas()
returns integer
language sql security definer set search_path = public as $$
  with apagadas as (
    delete from vendas v
    where v.status = 'reservado' and v.criado_em < now() - interval '15 minutes'
      and not exists (
        select 1 from pagamentos p where p.id = v.pagamento_id and p.status = 'pendente' and p.criado_em > now() - interval '35 minutes'
      )
    returning 1
  ) select count(*)::int from apagadas;
$$;
revoke all on function public.liberar_reservas() from public, anon, authenticated;
grant execute on function public.liberar_reservas() to service_role;

-- Prazo de guarda do cofre (configuracoes.cofre_retencao_dias): marca como expirado o que passou do prazo
create or replace function public.expirar_cofre()
returns integer
language sql security definer set search_path = public as $$
  with x as (
    update cofre_itens set status = 'expirado'
    where status = 'guardado' and expira_em is not null and expira_em < now()
    returning 1
  ) select count(*)::int from x;
$$;
revoke all on function public.expirar_cofre() from public, anon, authenticated;
grant execute on function public.expirar_cofre() to service_role;

-- O dono altera nome e catálogo da própria loja (as demais colunas seguem sem grant)
drop policy if exists lojas_dono_altera on public.lojas;
create policy lojas_dono_altera on public.lojas for update
  using (exists (select 1 from public.loja_membros m where m.loja_id = lojas.id and m.user_id = auth.uid() and m.papel = 'dono'))
  with check (exists (select 1 from public.loja_membros m where m.loja_id = lojas.id and m.user_id = auth.uid() and m.papel = 'dono'));
