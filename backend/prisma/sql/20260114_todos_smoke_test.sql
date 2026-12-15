-- SALIA — connection smoke test.
--
-- A deliberately trivial table used to prove that the hosted Supabase project
-- and the app's own connection agree with each other. It is NOT part of the
-- app's schema: `prisma/schema.prisma` does not mention it, so Prisma will
-- never migrate or drop it.
--
-- Applied with:
--   npx supabase db query --remote --file backend/prisma/sql/20260114_todos_smoke_test.sql
--
-- To remove it again:
--   npx supabase db query --remote --file backend/prisma/sql/20260114_drop_todos.sql

-- The table itself.
create table if not exists public.todos (
  id    uuid primary key default gen_random_uuid(),
  title text not null
);

-- Row level security on, with a policy that lets anyone read the row. The
-- app connects as the table owner, which bypasses RLS; the point of the
-- policy is that the row is also visible through the public API.
alter table public.todos enable row level security;

drop policy if exists "todos_read_public" on public.todos;
create policy "todos_read_public" on public.todos
  for select to anon, authenticated
  using (true);

-- Grants, in case the project does not auto-expose new tables.
grant select on public.todos to anon, authenticated;
grant insert, update, delete on public.todos to service_role;

-- One row, so there is something to read.
insert into public.todos (title)
  select 'Salia connection smoke test'
  where not exists (select 1 from public.todos);
