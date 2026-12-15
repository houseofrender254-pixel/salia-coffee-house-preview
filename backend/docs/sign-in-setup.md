# Sign-in setup

SALIA holds its own sign-in. The API keeps the passwords, sends the links and
the codes, and issues the session cookie. Nothing about signing in goes
through Firebase.

That is not a preference — it is a constraint. Identity Platform, which now
hosts Firebase Authentication, refuses to initialise on a project without a
linked billing account, and Firebase's own password API answers
`CONFIGURATION_NOT_FOUND` until it does. Since SALIA stays on the free Spark
plan, the credentials live in the API instead.

There are three ways in, and the account page offers whichever the deployment
has switched on:

| Method | What the customer does | What the API does |
|---|---|---|
| **Password** | Types an email and a password | Checks the scrypt hash in `password_credentials` |
| **Sign-in link** | Clicks a link in their inbox | Emails a single-use token through Resend, then issues the session |
| **Sign-in code** | Types six digits they were emailed | Checks the code, then issues the session |

All three resolve to the same account: the lower-cased email address is the
account key.

## 1. The mail provider

Resend sends the links and the codes, so the messages come from SALIA's own
domain.

1. <https://resend.com> → **Domains** → add the domain, and add the DNS
   records it asks for.
2. **API keys** → create a key. A *send-only* key is enough.
3. Put both values in the backend's `.env`:

```
RESEND_API_KEY="re_…"
RESEND_FROM="SALIA Coffee House <coffee@your-domain>"
```

`RESEND_FROM` must be a sender Resend has verified. `onboarding@resend.dev`
works while testing, but it only delivers to the account owner's inbox.

## 2. The site the links return to

```
SITE_URL="https://salia-coffee-house.vercel.app"
ACCOUNT_PATH="/account"
```

The emailed link points at `<SITE_URL><ACCOUNT_PATH>#sign_in_token=…` and the
reset link at `#reset_password=…`. The token rides in the fragment, so it
never reaches the web server and never appears in a referrer.

`SITE_URL` is optional: in development the API falls back to
`http://localhost:5173`, and in production to the first allowed CORS origin.

## 3. The one admin

```
ADMIN_EMAIL="you@example.com"
```

The account with that address is the admin. The role follows the address, so
it cannot drift, and the database carries a partial unique index that makes a
second admin impossible:

```sql
CREATE UNIQUE INDEX "users_single_admin_idx" ON "users" ("role") WHERE "role" = 'ADMIN';
```

Nobody else can become an admin, and no duplicate can be created even by
hand.

## 4. Which methods are on offer

```
ENABLE_PASSWORD="true"
ENABLE_EMAIL_LINK="true"
ENABLE_CODE="true"
```

The account page asks the API which of these are on
(`GET /api/auth/providers`) and offers only those, so there is never a button
that cannot work.

The rules around guessing:

```
PASSWORD_MAX_ATTEMPTS="5"    # wrong passwords before the account is locked
PASSWORD_LOCK_MINUTES="15"
CODE_TTL="600"               # how long a code is good for
CODE_MAX_ATTEMPTS="5"        # how many times a code may be tried
```

## 5. The passwords

A password is hashed with scrypt and kept in `password_credentials`. The hash
carries its own salt and parameters, so they can be raised later without
invalidating anyone's password. The raw password is never written down, never
logged, and never leaves the request that carried it.

Changing a password revokes every session that was open with the old one.

## 6. The Firebase project

The Firebase project (`salia-coffee-house`, number `242174305987`) still
exists, and it is still wired into the API — but only for a Google or Apple
sign-in that is switched off. To turn either on:

1. Link a billing account to the Google Cloud project, which lets Identity
   Platform initialise.
2. Firebase console → **Authentication** → **Sign-in method** → enable the
   provider.
3. Add the site's domain to **Authentication → Settings → Authorized
   domains**.
4. Set `ENABLE_GOOGLE="true"` or `ENABLE_APPLE="true"`.

Apple needs a paid Apple Developer account: a Services ID, a `.p8` key and
your Team ID, with the return URL
`https://<projectId>.firebaseapp.com/__/auth/handler`.

Until that is done, the Firebase service account in `.env` is unused by the
sign-in flow, and `/api/health` reports the project as configured but the
providers as off.
