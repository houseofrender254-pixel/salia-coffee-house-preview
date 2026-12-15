# SALIA Coffee House

[Live website](https://salia-coffee-house.vercel.app/) · [Admin dashboard](https://salia-coffee-house.vercel.app/admin/) · [Tours](https://salia-coffee-house.vercel.app/tours) · [Blog](https://salia-coffee-house.vercel.app/blog)

GitHub Pages now forwards visitors to the independent Vercel website. Admin changes are stored privately and published there immediately. No ChatGPT account is needed.

The current catalogue prices are approved selling prices in USD, displayed with $. Tours includes an original illustrative coffee-farm film. Checkout remains disabled pending a dedicated commerce database and confirmed inventory, delivery, tax and payment settings. Catalogue content and pricing edits are persistent; transactional stock and order controls require that database connection.

## Accounts and the backend

Sign-in is live in this repository, backed by a real API.

| Piece | Where | What it does |
|---|---|---|
| `backend/` | [`backend/README.md`](backend/README.md) | The API: Supabase Postgres through Prisma, Firebase Auth for sign-in, an app-owned session cookie. |
| `auth-client.js` | repository root | The sign-in flows — a password, a sign-in link, and a code by email — and the calls that keep the SALIA session cookie alive. |
| `account.js` | repository root | The account page. It renders the sign-in and profile UI and holds no credentials. |
| `account-sync.js` | repository root | Keeps the enquiry bag, the wishlist and the browsing preferences in step with the account, so they follow a customer between devices. |
| `realtime-client.js` | repository root | Live updates: Supabase Realtime over a WebSocket, with the short-lived token the API signs for the browser. |
| `site-config.js` | repository root | The one file to edit per deployment: the Firebase web configuration, the API host and the Supabase project. |
| `supabase/` | repository root | The bucket, the Edge Function and the generated schema mirror. |

The session lives in an `httpOnly` cookie, so the session token is never readable by JavaScript. Products, prices and checkout are unchanged — the catalogue still comes from `catalog.js`.

## Local development

```bash
npm install          # once, in backend/
npm run dev          # the site on :5173 and the API on :8787
```

`npm run dev` starts both halves of the local stack:

| | |
|---|---|
| `http://localhost:5173` | the site, served from the repository root, with every `/api/…` request proxied to the API so the browser only ever talks to one origin |
| `http://localhost:8787` | the API, in watch mode — the same process as `npm run dev:api` in `backend/` |

The pages in this repository forward to the live website, because that is what a
GitHub Pages visit has to do. The local server takes the forward out of the
copy it serves, so a page stays where it is while you work on it.

| Command | What it does |
|---|---|
| `npm run dev` | the site and the API together |
| `npm run dev:site` | the site alone |
| `npm run dev:api` | the API alone |
| `npm run check` | parse every module |

### Supabase

The keys come from the Supabase CLI, not from the dashboard by hand:

```bash
npx supabase login        # once; it opens a browser
npm run supabase:setup    # writes backend/.env and site-config.js
```

The script reads the project's keys and region with the CLI and writes
`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_JWT_SECRET` into `backend/.env`, and
the public URL and anon key into `site-config.js`. The database password is
the one value the CLI cannot read back, so it is passed in:

```bash
npm run supabase:setup -- --db-password <password>
npm run supabase:setup -- --db-password <password> --migrate
```

`--migrate` applies the Prisma migrations and seeds the three loyalty tiers.

## What the database holds

The API stores thirteen tables in Supabase Postgres: the account (`users`,
`auth_identities`, `sessions`), the saved delivery addresses, the loyalty
programme (`loyalty_tiers`, `loyalty_accounts`, `loyalty_ledger_entries`), the
enquiries from both contact forms (`enquiries`, `green_coffee_enquiries`), the
files attached to them (`enquiry_attachments`) and the data the site used to
keep only in the browser (`carts`, `cart_items`, `wishlist_items`,
`customer_preferences`). The table list and what writes each one are in
[`backend/README.md`](backend/README.md#6-the-tables).

Three more things live in the same Supabase project: a private Storage bucket
for enquiry attachments, the `supabase_realtime` publication that pushes live
updates to the browser, and an Edge Function that acknowledges each enquiry by
email. The order of operations is in
[`backend/docs/connect-supabase.md`](backend/docs/connect-supabase.md).

The live site is built from a separate private repository. `account.js`, `auth-client.js`, `account-sync.js`, `realtime-client.js`, `site-config.js`, `account-auth.css`, `enquiries.js` and the privacy-copy updates in `experience.js`, `legal.js` and `app.js` have to be copied there; the checklist is in [`backend/docs/e2e-checklist.md`](backend/docs/e2e-checklist.md).

```bash
cd backend && npm install && npm test
```
