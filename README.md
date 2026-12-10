# ControlaWeb

Estoque, PDVs por enquete no WhatsApp, cobrança e envio. Contexto completo em `CLAUDE.md`.

## Primeira instalação

### 1. Banco (Supabase)
1. Crie o projeto em supabase.com (região São Paulo).
2. Abra **SQL Editor > New query**, cole todo o arquivo `supabase/migrations/0001_init.sql` e clique em **Run**.
3. Em **Authentication > Users > Add user**, crie o seu usuário (e-mail e senha) e marque "Auto Confirm User".
4. No **SQL Editor**, rode (trocando o e-mail):
   ```sql
   update public.perfis set papel = 'admin'
   where user_id = (select id from auth.users where email = 'seu@email.com');
   ```
5. Em **Project Settings > API**, copie a *Project URL*, a chave *anon public* e a *service_role*.

### 2. Site (Vercel)
1. Em vercel.com, **Add New > Project**, escolha o repositório `controlaweb`.
2. Em **Environment Variables**, cadastre as três variáveis do `.env.example`.
3. Clique em **Deploy**. Cada novo envio ao GitHub publica sozinho.

### 3. Primeiro teste
Abra o endereço da Vercel, entre com o e-mail e senha do passo 1.3, crie 2 categorias, cadastre produtos com foto e exporte o CSV.

## Comandos
- `npm run dev` — rodar localmente
- `npm test` — testes das regras de negócio
- `npm run build` — conferir se compila
