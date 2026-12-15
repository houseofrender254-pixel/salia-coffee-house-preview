-- SALIA — remove the connection smoke-test table.
--
-- Applied with:
--   npx supabase db query --remote --file backend/prisma/sql/20260114_drop_todos.sql
--
-- The app's own tables are untouched: `todos` was never part of the Prisma
-- schema, so nothing else has to be cleaned up.

drop policy if exists "todos_read_public" on public.todos;
drop table if exists public.todos;
