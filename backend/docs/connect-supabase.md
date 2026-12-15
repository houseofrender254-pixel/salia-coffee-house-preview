# Connecting SALIA to a Supabase project

The order matters: the project has to be identified before anything is written
to it, and the credentials have to be in place before the API can talk to it.

Every command below is run from `backend/`, except the ones that say
otherwise.

## 0. The credentials

Put these in `backend/.env` (gitignored). Never in the repository, never in a
commit message.

| Value | Where it comes from |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Account → Personal Access Tokens → Generate |
| `SUPABASE_PROJECT_REF` | Settings → API → Project URL — the middle part |
| `DATABASE_URL` | Settings → Database → URI, **session mode** `:5432` |
| `DIRECT_URL` | Settings → Database → **Direct connection** |
| `SUPABASE_URL` | Settings → API |
| `SUPABASE_ANON_KEY` | Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Settings → API |
| `SUPABASE_JWT_SECRET` | Settings → API → JWT Secret |
| `SUPABASE_DB_PASSWORD` | The database password, unencoded — only if it differs from the one inside `DATABASE_URL` |

The Firebase values (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
`FIREBASE_PRIVATE_KEY`) come from the Firebase console, and the five public
web values go into `site-config.js` in the repository root.

## 1. Find the project

```bash
. scripts/supabase-env.sh
npx supabase projects list          # find "…'s Project" and take its ref
npx supabase link --project-ref <ref>
```

`link` asks for the database password; the helper feeds it in from the
environment so it never appears on a command line.

## 2. Look before you write

```bash
npx supabase db query --remote --read-only \
  --file prisma/sql/list_tables.sql
npx supabase migration list --linked
```

## 3. The schema

Prisma owns the schema. The committed migrations are applied with:

```bash
npm run db:migrate      # prisma migrate deploy
npm run db:seed         # the three loyalty tiers
npm run db:verify       # every table, with its row count
```

Then the declarative mirror is regenerated, and the two are checked against
each other:

```bash
npx supabase db schema declarative generate --remote   # writes supabase/schemas/
npx supabase db push --dry-run --remote                # expects: no changes
```

## 4. The parts Prisma does not own

```bash
npx supabase db query --remote --file prisma/sql/20260114_realtime_rls.sql
npx supabase config push --yes                        # the enquiry-attachments bucket
```

The bucket is private. The API hands out short-lived signed URLs, so the
service-role key never reaches a browser.

## 5. Live updates

The browser cannot read the session cookie, so the API signs a short-lived
Supabase token for it (`POST /api/realtime/token`). The policies in
`20260114_realtime_rls.sql` read the customer id out of that token.

Nothing else is needed: the tables are in the `supabase_realtime` publication
by the time that file has run.

## 6. The enquiry notification

```bash
npx supabase secrets set WEBHOOK_SECRET=<a-long-random-string>
npx supabase functions deploy enquiry-notification --use-api --no-verify-jwt --yes
```

`--use-api` bundles the function on Supabase's own servers, which is what
lets the deploy work without Docker. `--no-verify-jwt` is deliberate: the
function checks the shared secret itself.

The same secret goes into the database, where the trigger reads it:

```sql
select vault.create_secret(
  '<the same string>',
  'salia_webhook_secret',
  'SALIA enquiry webhook'
);
```

Then the trigger that calls the function:

```bash
npx supabase db query --remote --file prisma/sql/20260114_enquiry_notification_webhook.sql
```

Replace `PROJECT_REF` in that file with the project's ref before applying it.

The mail itself needs a provider:

```bash
npx supabase secrets set RESEND_API_KEY=<key> RESEND_FROM="SALIA Coffee House <coffee@example.com>" SALIA_OPS_EMAIL=<where the team is notified>
```

## 7. The frontend

`site-config.js` in the repository root takes the Firebase web configuration,
the API host, and — when live updates are wanted — the Supabase URL and anon
key:

```js
export const apiBase = 'https://api.salia-coffee-house.vercel.app';
export const supabaseUrl = 'https://<ref>.supabase.co';
export const supabaseAnonKey = '…';
```

The files that have to be copied into the private live repository are listed
in `docs/e2e-checklist.md`.

## 8. Prove it

```bash
npm run db:smoke       # reads the scratch row through the app's own connection
```

The scratch table is created with
`prisma/sql/20260114_todos_smoke_test.sql` and removed with
`prisma/sql/20260114_drop_todos.sql`.
