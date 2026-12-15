-- SALIA — the trigger that calls the enquiry-notification function.
--
-- When a row lands in `public.enquiries`, this trigger posts the enquiry to
-- the Edge Function, which acknowledges it to the customer and notifies the
-- team.
--
-- The shared secret lives in Supabase Vault, not in this file. Create it
-- first — the value is yours to choose, and it never enters the repository:
--
--   select vault.create_secret(
--     'a-long-random-string',
--     'salia_webhook_secret',
--     'SALIA enquiry webhook'
--   );
--
-- The same value must be given to the function:
--
--   npx supabase secrets set WEBHOOK_SECRET=a-long-random-string
--
-- The function is deployed with `--no-verify-jwt`, so the header below is
-- what proves the request really came from this database.
--
-- The request is queued with `net.http_post` and is **not** waited for.
-- pg_net only hands a request to its worker once the transaction that queued
-- it has committed, so a trigger that waited for the response would deadlock
-- against itself: the queued row stays invisible to the worker until the
-- insert commits, and the insert will not commit until the response arrives.
-- The request is therefore sent just after the enquiry is committed, and the
-- response is recorded in `net._http_response` rather than raised here.
--
-- Applied with:
--   npx supabase db query --remote --file backend/prisma/sql/20260114_enquiry_notification_webhook.sql

create or replace function public.salia_enquiry_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret text;
begin
  select decrypted_secret into secret
  from vault.decrypted_secrets
  where name = 'salia_webhook_secret';

  if secret is null then
    raise exception 'The SALIA webhook secret is not in Vault.';
  end if;

  perform net.http_post(
    'https://PROJECT_REF.supabase.co/functions/v1/enquiry-notification',
    jsonb_build_object(
      'type', tg_op,
      'table', tg_table_name,
      'schema', tg_table_schema,
      'record', case when tg_op = 'DELETE' then null else to_jsonb(new) end,
      'old_record', case when tg_op = 'DELETE' then null else to_jsonb(old) end
    ),
    params := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', secret
    ),
    timeout_milliseconds := 5000
  );

  return null;
end;
$$;

drop trigger if exists salia_enquiry_notification on public.enquiries;

create trigger salia_enquiry_notification
after insert or update on public.enquiries
for each row execute function public.salia_enquiry_notification();
