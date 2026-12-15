# SALIA API

The SALIA Coffee House backend.

| Concern | Choice |
|---|---|
| Database | **Supabase Postgres** (Supabase is only the Postgres host) |
| Data access | **Prisma** — the only thing that talks to the database |
| Sign-in | **SALIA's own** — a password (scrypt), a sign-in link, or a code, all emailed through Resend |
| Sessions | An SALIA access JWT in an httpOnly cookie, plus a rotated refresh token |
| Runtime | TypeScript + Hono on Node 22+ (Docker, or any Node host, or Vercel) |

Firebase cannot hold the passwords on this project — Identity Platform
refuses to initialise without a linked billing account, and SALIA stays on the
free plan — so the API keeps them itself.

```
Browser ── POST /api/auth/password/sign-in {email, password}
   └─ backend checks the scrypt hash, upserts the account in Postgres,
      and sets the session cookie
```

The link and the code work the same way, with the mail sent by Resend:

```
Browser ── POST /api/auth/email-link {email}
   └─ backend creates a single-use token, stores only its hash,
      and emails the link through Resend
        │
        └─ the customer clicks it
             └─ POST /api/auth/email-link/redeem {token}
                  └─ backend claims the token, upserts the account,
                     and sets the session cookie
```

Google and Apple sign-in are switched off. Turning either on needs the
Firebase project's providers enabled, which needs a billing account — see
`docs/sign-in-setup.md`.

Nothing else in the backend talks to Firebase, and nothing talks to Supabase
except Prisma.

---

## 1. Local setup

```bash
cd backend
npm install
cp .env.example .env      # then fill it in — see section 3
npm run db:migrate        # apply the schema to Supabase
npm run db:seed           # the three loyalty tiers
npm run dev               # http://localhost:8787
```

The API boots without a database or a Firebase project, so you can check
`GET /api/health` straight away — it reports `db: "not-configured"` until you
add `DATABASE_URL`.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Watch mode (`tsx`) |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run the compiled server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | The full test suite — no database, no network |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:migrate` | `prisma migrate deploy` (use this against Supabase) |
| `npm run db:seed` | Insert the loyalty tiers |
| `npm run db:diff` | Print the SQL for the current schema |

---

## 2. Where the pieces live

```
src/
  app.ts            the Hono app: middleware + routes
  config.ts         environment parsing and validation
  deps.ts           the dependency seam the tests use
  lib/              pure logic — tokens, JWT, provider mapping, profile rules,
                    identity linking, cookies, origins, enquiry rules
  middleware/       CORS, CSRF, auth, rate limiting, error handling
  routes/           health, auth, account, enquiry
  services/         Firebase verification, sign-in, sessions, loyalty
  store/            the `Store` interface and the only Prisma adapter
prisma/
  schema.prisma     the data model
  migrations/       committed SQL — applied with `prisma migrate deploy`
  seed.ts           the three loyalty tiers
tests/              unit and HTTP tests, all offline
```

Two rules keep this maintainable:

1. **Only `src/store/prisma.ts` knows Prisma exists.** Everything else talks to
   the narrow `Store` interface, which is why the tests run without a database.
2. **Only `src/services/firebase.ts` knows Firebase exists.** Provider names,
   subject extraction and account linking are pure functions in `src/lib/`, so
   they can be tested directly.

---

## 3. Environment

Copy `.env.example` to `.env`. The variables that matter:

| Variable | Secret | Notes |
|---|---|---|
| `DATABASE_URL` | yes | Supavisor **session mode** (`:5432`). See `docs/supabase-setup.md`. |
| `DIRECT_URL` | yes | Direct connection, used for migrations. |
| `JWT_SECRET` | yes | At least 32 characters. `openssl rand -hex 32`. |
| `JWT_ISSUER` / `JWT_AUDIENCE` | no | Verified on every request. |
| `ACCESS_TOKEN_TTL` / `REFRESH_TOKEN_TTL` | no | Seconds. Defaults 900 / 2592000. |
| `REFRESH_REUSE_GRACE_MS` | no | How long a double refresh stays benign. Default 10000. |
| `COOKIE_SECURE` / `COOKIE_SAMESITE` / `COOKIE_DOMAIN` | no | `Lax` by default; empty domain = host-only. |
| `CORS_ORIGINS` | no | Comma-separated exact origins. |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | yes | The service account. |
| `FIREBASE_CHECK_REVOKED` | no | Adds a network round-trip per token. Off by default. |
| `ENABLE_GOOGLE` / `ENABLE_APPLE` / `ENABLE_PASSWORD` / `ENABLE_EMAIL_LINK` | no | Which sign-in methods to offer. |
| `NODE_ENV` / `PORT` / `LOG_LEVEL` / `TRUST_PROXY` | no | Runtime. |

The service account's private key is stored with escaped newlines
(`"-----BEGIN PRIVATE KEY-----\nMII...\n-----END PRIVATE KEY-----\n"`); the app
restores them on boot.

The Firebase **web** configuration is public and belongs to the frontend, not
here. Copy it into `site-config.js` at the repository root (or into the
`<meta name="salia-firebase-*">` tags).

---

## 4. Sessions

- The browser signs in with Firebase and receives an **ID token**.
- The browser posts that token to `POST /api/auth/session`. The backend verifies
  it with firebase-admin, finds or creates the account, and replies with:
  - `salia_at` — the SALIA access token (JWT, HS256, 15 minutes)
  - `salia_rt` — the refresh token (opaque, 30 days)
  Both are `httpOnly`, `Secure`, `SameSite=Lax`, host-only cookies. **No token
  is ever visible to JavaScript.**
- `POST /api/auth/refresh` rotates the refresh token and mints a new access
  token. The old hash is kept, so a **replayed** refresh token is detected: the
  whole session family is revoked and the customer is asked to sign in again.
- `POST /api/auth/logout` revokes the session and clears both cookies.
- The access token is checked against the session row on every request, so a
  logout takes effect immediately rather than at token expiry.

---

## 5. Account linking

A customer may sign in with a password, with a link SALIA emailed them, or
with a code SALIA emailed them. All of them resolve to **one** account:

| Situation | Result |
|---|---|
| The identity is already known | That account is used. |
| The identity is new but the email is **verified** and matches an account | The identity is attached to that account. |
| The identity is new and the email is **not** verified | A separate account is created — an unverified email never merges. |
| Nothing matches | A new account is created, with a loyalty account on the entry tier. |

A password proves the account but not the mailbox, so an address created with
a password stays unverified until a link or a code proves it. Once it is, the
customer sees the same account whichever way they sign in.

---

## 6. The tables

Thirteen tables, all in the `public` schema of the Supabase project. The
migration that creates them is committed under `prisma/migrations/` and
applied with `prisma migrate deploy`.

| Table | Holds | Written by |
|---|---|---|
| `users` | One row per customer: email, name, company, country, phone. | `/api/auth/session`, `PATCH /api/account/profile` |
| `auth_identities` | One row per (provider, provider subject) — the linking anchor. | `/api/auth/session` |
| `sessions` | One row per browser session. The refresh token is stored only as a SHA-256 hash. | `/api/auth/session`, `/api/auth/refresh` |
| `addresses` | The customer's saved delivery addresses. | `/api/account/addresses` |
| `loyalty_tiers` | The three tiers, seeded. | `npm run db:seed` |
| `loyalty_accounts` | One row per customer: the points balance. | `/api/auth/session` |
| `loyalty_ledger_entries` | The append-only points history. | reserved for when earning opens |
| `enquiries` | Coffee enquiries from the contact form. | `POST /api/enquiries` |
| `green_coffee_enquiries` | Unroasted-coffee export enquiries. | `POST /api/enquiries/green-coffee` |
| `enquiry_attachments` | The files attached to an enquiry. The bytes live in Storage. | `POST /api/uploads/confirm` |
| `carts` | One row per customer — the enquiry bag. | `PUT /api/account/cart` |
| `cart_items` | The bag's lines: product, packaging version, quantity. | `PUT /api/account/cart` |
| `wishlist_items` | The saved coffees, by product id. | `POST`/`DELETE /api/account/wishlist` |
| `customer_preferences` | Country, currency and language. | `PUT /api/account/preferences` |

The last five exist because the site used to keep that data in the browser
only: the enquiry bag (`salia-selection`), the wishlist (`salia-wishlist`) and
the browsing preferences (`salia-market`) were lost with the device. The
account makes them portable.

The enquiry tables replace Netlify Forms. The forms still fall back to
Netlify when the API is not deployed on that host, so nothing is lost during
a rollout.

### SQL that Prisma does not own

Prisma owns the tables. Three things are not tables, and live in
`prisma/sql/` as committed SQL applied with `npx supabase db query --remote`:

| File | What it does |
|---|---|
| `20260114_realtime_rls.sql` | Row-level-security policies and the `supabase_realtime` publication. The API connects as the table owner and bypasses them; a browser does not. |
| `20260114_enquiry_notification_webhook.sql` | The trigger that calls the Edge Function when an enquiry arrives. |
| `20260114_todos_smoke_test.sql` | A scratch table used to prove the connection, and `20260114_drop_todos.sql` to remove it. |

The bucket lives in `supabase/config.toml` and reaches the hosted project
with `npx supabase config push --yes`.

---

## 7. Deploying

The service is host-agnostic. It runs as:

- **A container** — `docker build -t salia-api .` then run it with your
  environment.
- **A Node host** — `npm ci && npm run build && npm start`.
- **A Vercel serverless function** — `api/index.ts` exports the same app.

### One rule about hosting: keep it same-site

The session is a cookie, so the API host and the site host must share a
registrable domain.

- `salia-coffee-house.vercel.app` and `api.salia-coffee-house.vercel.app` are
  **same-site** — `SameSite=Lax` works, and Safari accepts it.
- `my-api.vercel.app` is **cross-site** — `SameSite=None; Secure` becomes
  mandatory, and Safari's ITP blocks third-party cookies outright, so the
  session silently stops working.

If you put the API on a different registrable domain, set
`COOKIE_SAMESITE=None` **and** `COOKIE_SECURE=true`, and expect Safari to
refuse. Prefer a subdomain of the site's own domain, or the site's own origin.

---

## 8. Tests

```bash
npm test
```

The suite runs entirely offline — no database, no network, no Firebase
account — because `createApp(deps)` takes its dependencies as arguments and
the tests supply an in-memory `Store` and a scripted Firebase verifier.

It covers the SHA-256 refresh-token hashing, the JWT round-trip and its
rejections (expired, wrong issuer, wrong audience, tampered, and alg
confusion), the provider mapping, the profile limits, the account-linking
rules, refresh-token rotation and replay detection, and the HTTP contract
(cookie attributes, status codes, CORS and CSRF behaviour).

It also covers the enquiries — the consent rule, the honeypot, the
Arabica/Robusta cultivar and grade rules — and the saved selection, the
wishlist and the browsing preferences. `tests/frontend-contract.test.ts` pins
the payloads the site's forms send to the schemas the API validates, so a
renamed form field is caught by the suite rather than by a customer.

---

## 9. More detail

- `docs/sign-in-setup.md` — the three sign-in methods, the mail provider, the
  one admin account, and what it takes to turn Firebase's Google or Apple
  sign-in back on.
- `docs/supabase-setup.md` — connection strings, the pooler, and the IPv6 trap.
- `docs/api.md` — every endpoint.
- `docs/e2e-checklist.md` — the manual end-to-end pass, once credentials exist.
