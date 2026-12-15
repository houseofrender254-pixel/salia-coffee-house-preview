# End-to-end checklist

Run this once the Firebase project and the Supabase project exist. It is the
pass that proves the whole chain works, not just the unit tests.

## Before you start

- [ ] Resend: `RESEND_API_KEY` and a verified `RESEND_FROM` in `backend/.env`,
      and `SITE_URL` pointing at the site
- [ ] `ADMIN_EMAIL` in `backend/.env` — the one admin account
- [ ] Firebase: authorized domains include `localhost`, the site domain and the
      API domain (only needed if Google or Apple sign-in is ever turned on)
- [ ] Firebase: service account JSON downloaded, its three values in `backend/.env`
- [ ] Supabase: `DATABASE_URL` and `DIRECT_URL` in `backend/.env`
- [ ] Supabase: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
      and `SUPABASE_JWT_SECRET` in `backend/.env`
- [ ] Supabase: `SUPABASE_ACCESS_TOKEN` in `backend/.env`, so the CLI can
      reach the project
- [ ] `backend/.env` has `JWT_SECRET` (32+ characters)
- [ ] The site's `site-config.js` has the Firebase **web** configuration, and
      `apiBase` points at the API (empty for same-origin)

## 1. Database

```bash
cd backend
npm run db:migrate
npm run db:seed
```

- [ ] `prisma migrate deploy` succeeds
- [ ] `npm run db:studio` shows `users`, `auth_identities`, `sessions`,
      `addresses`, `loyalty_tiers`, `loyalty_accounts`, `loyalty_ledger_entries`
- [ ] `loyalty_tiers` holds SALIA Member, SALIA Gold and SALIA Reserve

## 2. The API

```bash
npm run dev
```

- [ ] `curl http://localhost:8787/api/health` returns `200` with `"db":"up"`
      and `"firebase":"configured"`

## 3. The site

```bash
npx serve .          # from the repository root
```

- [ ] <http://localhost:5173/account> renders the sign-in page
- [ ] The Google, Apple and email options are all visible

## 4. Each sign-in method

For each of the four, sign in and check the same list:

- [ ] The signed-in view appears (name, email, the profile form, Log out)
- [ ] DevTools → Application → Cookies shows `salia_at` and `salia_rt`, both
      `HttpOnly`, `SameSite=Lax`
- [ ] `GET /api/auth/me` in the console returns the account
- [ ] The account appears in `users` and `auth_identities` in the database

- [ ] **Google** — signs in without a prompt loop (only if it is enabled)
- [ ] **Apple** — the Apple consent sheet appears and returns to the site (only
      if it is enabled)
- [ ] **Email + password** — creating an account, then logging in with it
- [ ] **Password, forgotten** — the reset link arrives, a new password is set,
      the old one stops working, and the other sessions are gone
- [ ] **Sign-in link** — the mail arrives from SALIA's own domain, the link opens
      the site, and the customer is signed in
- [ ] **Sign-in link, used twice** — the second click is refused with
      `invalid_token`, and no second session is created
- [ ] **Sign-in code** — the code arrives by email and signs the customer in;
      a wrong code is refused
- [ ] **The admin account** — signing in with `ADMIN_EMAIL` gives the admin
      role, and no second admin can be created

## 5. The session

- [ ] Delete `salia_at` in DevTools, reload the page — it comes back and
      `/api/auth/me` still returns 200
- [ ] Sign out — both cookies disappear and `/api/auth/me` returns 401
- [ ] Copy a `salia_rt` value, sign in again, then `POST /api/auth/refresh`
      with that old value → `401 refresh_reuse_detected`, and the session is
      revoked

## 6. Account linking

- [ ] Create an account with an email and password.
- [ ] Sign out, then sign in with **Google** using the same email address.
- [ ] The database shows **one** user with two rows in `auth_identities`
      (`PASSWORD` and `GOOGLE`).

## 7. The profile and addresses

- [ ] Saving the profile persists it, and `/api/account/profile` returns it
- [ ] Saving an address makes it the default; deleting it promotes the next one
- [ ] An address belonging to another customer returns `404`, not `403`

## 8. Cross-origin and Safari

Deploy the API, then repeat sections 4–5 against the real domain.

- [ ] The API is on a subdomain of the site's own domain (or the site's origin)
- [ ] Sign-in works in **Safari** — Safari is the browser that catches a
      same-site mistake first
- [ ] The console shows no CORS errors

## 9. Porting

The live site is built from a **separate private repository**. These files have
to be copied there, or production keeps the old sign-in:

- [ ] `account.js`
- [ ] `auth-client.js`
- [ ] `site-config.js` (with the real Firebase web configuration)
- [ ] `account-auth.css` — and a `<link>` to it in the page head
- [ ] The copy updates in `experience.js`, `legal.js` and `app.js`
- [ ] `account-sync.js`
- [ ] `realtime-client.js`
- [ ] `enquiries.js` — for the attachment field

## 10. File attachments

- [ ] `npx supabase config push --yes` has run, so the
      `enquiry-attachments` bucket exists
- [ ] Send an enquiry with a PDF attached
- [ ] The API answers `201` for `POST /api/uploads/sign`, and the browser
      PUTs the file to Storage
- [ ] `POST /api/uploads/confirm` answers `201`
- [ ] The file appears in the bucket:
      `npx supabase storage ls enquiry-attachments --remote`
- [ ] The bucket is **not** public: fetching the object's plain path fails
- [ ] `GET /api/uploads/:id/url` gives a URL that opens the file, and stops
      working after a minute

## 11. Live updates

- [ ] `npx supabase db query --remote --file prisma/sql/20260114_realtime_rls.sql`
      has run
- [ ] `npx supabase db push --dry-run --remote` reports no drift
- [ ] Signed in on two browsers, saving the bag in one updates the other
- [ ] The console shows a `salia:carts` channel subscribed

## 12. The enquiry notification

- [ ] `npx supabase secrets set WEBHOOK_SECRET=… RESEND_API_KEY=… SALIA_OPS_EMAIL=…`
- [ ] `npx supabase functions deploy enquiry-notification --use-api --no-verify-jwt --yes`
- [ ] The webhook secret is in Vault:
      `select * from vault.decrypted_secrets where name = 'salia_webhook_secret';`
- [ ] `npx supabase db query --remote --file prisma/sql/20260114_enquiry_notification_webhook.sql`
      has run
- [ ] Sending an enquiry sends the customer an acknowledgement and the team a
      notification
- [ ] `npx supabase functions logs enquiry-notification` shows the call
