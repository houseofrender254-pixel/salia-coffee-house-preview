-- SALIA — row level security for the live updates.
--
-- The app connects as the table owner, which bypasses row level security, so
-- the API keeps working exactly as before. What changes is what a *browser*
-- may subscribe to: with these policies in place a customer sees the rows
-- that belong to them and nobody else's.
--
-- The policies read the customer id out of the token the API signs:
--
--   auth.jwt() ->> 'app_user_id'
--
-- Applied with:
--   npx supabase db query --remote --file backend/prisma/sql/20260114_realtime_rls.sql

-- ── the policies ────────────────────────────────────────────────────────────

alter table public.enquiries enable row level security;

drop policy if exists "enquiries_own_rows" on public.enquiries;
create policy "enquiries_own_rows" on public.enquiries
  for select to authenticated
  using (user_id = (auth.jwt() ->> 'app_user_id')::uuid);

alter table public.green_coffee_enquiries enable row level security;

drop policy if exists "green_coffee_enquiries_own_rows" on public.green_coffee_enquiries;
create policy "green_coffee_enquiries_own_rows" on public.green_coffee_enquiries
  for select to authenticated
  using (user_id = (auth.jwt() ->> 'app_user_id')::uuid);

alter table public.carts enable row level security;

drop policy if exists "carts_own_rows" on public.carts;
create policy "carts_own_rows" on public.carts
  for select to authenticated
  using (user_id = (auth.jwt() ->> 'app_user_id')::uuid);

alter table public.wishlist_items enable row level security;

drop policy if exists "wishlist_items_own_rows" on public.wishlist_items;
create policy "wishlist_items_own_rows" on public.wishlist_items
  for select to authenticated
  using (user_id = (auth.jwt() ->> 'app_user_id')::uuid);

alter table public.customer_preferences enable row level security;

drop policy if exists "customer_preferences_own_rows" on public.customer_preferences;
create policy "customer_preferences_own_rows" on public.customer_preferences
  for select to authenticated
  using (user_id = (auth.jwt() ->> 'app_user_id')::uuid);

-- ── the publication ──────────────────────────────────────────────────────────
--
-- A table is only broadcast when it is in the `supabase_realtime`
-- publication. The loop keeps this file safe to run twice.

do $$
declare
  target text;
begin
  foreach target in array array['enquiries', 'green_coffee_enquiries', 'carts', 'wishlist_items'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = target
    ) then
      execute format('alter publication supabase_realtime add table public.%I', target);
    end if;
  end loop;
end
$$;
