-- Libera as tabelas para a API do Supabase (o site acessa o banco por ela).
-- Projetos novos podem vir com tabelas criadas por SQL fechadas para a API.
-- Quem pode ver o quê continua controlado pelas regras de segurança (RLS) do 0001_init.sql.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- Visitantes (catálogo público) só leem categorias e produtos ativos
grant select on public.categorias, public.produtos to anon;

-- Tabelas criadas no futuro já nascem liberadas
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
