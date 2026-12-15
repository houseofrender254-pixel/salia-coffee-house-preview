-- SALIA — what is in the database.
--
-- A read-only look at the hosted project: every table in the `public`
-- schema with its row count, and the migration history on both sides.
--
-- Applied with:
--   npx supabase db query --remote --read-only --file backend/prisma/sql/list_tables.sql

select
  table_name,
  (select count(*) from information_schema.tables t2 where t2.table_name = t1.table_name) as present
from information_schema.tables t1
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name;

select * from supabase_migrations.schema_migrations order by version desc limit 20;
