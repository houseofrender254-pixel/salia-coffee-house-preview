# Supabase setup

Supabase provides the Postgres instance. SALIA uses **Prisma** to talk to it —
no Supabase client library, no PostgREST, no Storage. The Supabase dashboard's
table editor is useful for looking at data, but nothing in the app goes
through it.

## 1. Create the project

1. <https://supabase.com/dashboard> → **New project**.
2. Pick the region closest to your customers (the site's markets are in Europe
   and Kenya — Frankfurt or Nairobi are both reasonable).
3. Save the **database password** somewhere safe. It cannot be recovered from
   the dashboard afterwards; you can reset it under Settings → Database.

## 2. Connection strings

Project settings → **Database** → **Connection string**.

### Runtime — the pooler

```
postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require&pgbouncer=true&connection_limit=5
```

This is `DATABASE_URL`.

- **Port 5432 is session mode.** Transaction mode (`:6543`) forces Prisma onto
  unnamed prepared statements and disables the query plan cache — there is no
  need for it at this scale.
- `sslmode=require` is mandatory; Supabase refuses plaintext connections.
- `pgbouncer=true` tells Prisma the server may be a transaction pooler. It is
  harmless in session mode and saves a change later.
- `connection_limit=5` keeps Prisma's pool small so it cannot exhaust
  Supabase's connection budget.

### Migrations — the direct host

```
postgresql://postgres.<project-ref>:<password>@db.<project-ref>.supabase.co:5432/postgres?sslmode=require
```

This is `DIRECT_URL`.

> ### The IPv6 trap
>
> `db.<project-ref>.supabase.co` resolves to an **IPv6-only** address on many
> projects. From a host with no IPv6 route — some CI runners, some containers —
> `prisma migrate deploy` hangs and then fails with *Can't reach database
> server*, which reads like bad credentials but is really a network-family
> problem.
>
> If that happens:
> 1. Use the IPv4 pooler host for migrations too, or
> 2. Set `NODE_OPTIONS=--dns-result-order=ipv4first`, or
> 3. Run the migration from a machine with IPv6 connectivity.

## 3. Apply the schema

```bash
cd backend
npm run db:migrate    # prisma migrate deploy — applies the committed SQL
npm run db:seed       # the three loyalty tiers
```

`prisma migrate dev` does **not** work against Supabase: it wants to create a
shadow database, and Supabase's `postgres` role cannot `CREATE DATABASE`. The
migration SQL is therefore committed under `prisma/migrations/` and applied
with `migrate deploy`, which needs no shadow database.

To change the schema later:

```bash
# 1. edit prisma/schema.prisma
# 2. print the SQL for the change
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma \
  --to-schema-datamodel prisma/schema.prisma --script
# 3. add it as a new folder under prisma/migrations/ and deploy
```

`npm run db:diff` prints the SQL for a fresh database from the current schema.

## 4. Check it

```bash
npm run db:studio
```

Prisma Studio opens a browser view of the tables. Or in the Supabase dashboard,
open **Table editor** → `users`, `auth_identities`, `sessions`,
`loyalty_tiers`.

## 5. Notes

- Tables are created in the `public` schema. Supabase's own schemas (`auth`,
  `storage`, `realtime`) are untouched.
- No row-level security is configured. Access is through the API, which
  authenticates every request. If you later expose the tables through
  Supabase's own API, add policies first.
- Keep `connection_limit` low. Supabase's `max_connections` is modest on the
  smaller plans, and every open Prisma connection counts against it.
