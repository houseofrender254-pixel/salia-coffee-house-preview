# API reference

Base URL: the API host, or the site's own origin when the API is mounted there.
All request and response bodies are JSON.

## Authentication

The browser signs in with a password, a sign-in link or a code, and the API
sets the session cookies straight away. From then on the session travels in two
cookies:

| Cookie | Contents | Lifetime |
|---|---|---|
| `salia_at` | The SALIA access token (JWT) | 15 minutes |
| `salia_rt` | The refresh token (opaque) | 30 days |

Both are `httpOnly`, `Secure`, `SameSite=Lax` and host-only. JavaScript never
sees them.

A request may also present `Authorization: Bearer <access token>` instead of
the cookie, which is handy for scripts.

## Errors

Every error has the same shape:

```json
{"error": {"code": "validation_failed", "message": "…", "details": [{"path": "full_name", "message": "…"}]}}
```

`code` is one of `invalid_request`, `unsupported_provider`, `invalid_token`,
`unauthenticated`, `forbidden`, `not_found`, `validation_failed`, `conflict`,
`rate_limited`, `service_unavailable`, `internal`.

## CORS and CSRF

`CORS_ORIGINS` holds a comma-separated list of exact origins. A request from
an origin that is not on the list gets no CORS headers and the browser blocks
it. `Access-Control-Allow-Credentials: true` is always sent with a specific
origin, never `*`.

State-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`) must carry an
`Origin` header that is on the list. A request with no `Origin` and no
`Referer` is treated as a non-browser client and allowed through.

---

## `GET /api/health`

Public. Reports whether the service and the database are up.

```json
{"status":"ok","service":"salia-api","version":"0.1.0","db":"up","firebase":"configured","time":"…"}
```

`200` when the database is reachable or not configured; `503` when it is
configured but unreachable.

---

## `GET /api/auth/providers`

Public. Which sign-in methods this deployment offers.

```json
{"google":false,"apple":false,"password":true,"emailLink":true,"code":true}
```

---

## `POST /api/auth/password/sign-up`

Public. Creates an account with a password and starts a session. Rate limited
to 5 per ten minutes per client.

**Request**

```json
{"email": "ada@example.com", "password": "at-least-twelve-characters"}
```

**Response `200`** — sets `salia_at` and `salia_rt`, and returns the same
envelope as `POST /api/auth/session`.

**Errors** — `400 validation_failed` (the password is shorter than twelve
characters) · `400 invalid_request` · `409 conflict` (there is already an
account with that address) · `429 rate_limited`.

The address is left unverified: a password proves the account, not the
mailbox.

---

## `POST /api/auth/password/sign-in`

Public. Signs in with a password. Rate limited to 10 per ten minutes per
client.

**Request**

```json
{"email": "ada@example.com", "password": "…"}
```

**Response `200`** — the same envelope as `POST /api/auth/session`.

**Errors** — `400 invalid_request` (the address and the password do not
match — the same message either way, so this cannot be used to find out who
has an account) · `429 rate_limited` (the account is locked after too many
wrong passwords).

---

## `POST /api/auth/password/reset-request`

Public. Emails a password reset link. Rate limited to 5 per ten minutes per
client.

**Request**

```json
{"email": "ada@example.com"}
```

**Response `202`** — `{"ok": true}`, whether or not the address has an
account. The same answer either way, so this cannot be used to find out who
has one.

---

## `POST /api/auth/password/reset`

Public. Sets a new password with the token from a reset link, and signs the
customer in. Rate limited to 10 per ten minutes per client.

**Request**

```json
{"token": "<from #reset_password=…>", "password": "a-new-password"}
```

**Response `200`** — the same envelope as `POST /api/auth/session`.

Every session that was open with the old password is revoked.

**Errors** — `400 validation_failed` · `401 invalid_token` (the link is
unknown, used already, or expired) · `429 rate_limited`.

---

## `POST /api/auth/email-link`

Public. Emails a sign-in link. Rate limited to 5 per ten minutes per client.

**Request**

```json
{"email": "ada@example.com"}
```

**Response `202`** — `{"ok": true}`.

The account is created when the link is used, so the answer is the same
whether or not the address is known.

---

## `POST /api/auth/email-link/redeem`

Public. Redeems a sign-in link and starts a session. Rate limited to 20 a
minute per client.

**Request**

```json
{"token": "<from #sign_in_token=…>"}
```

**Response `200`** — the same envelope as `POST /api/auth/session`.

**Errors** — `401 invalid_token` (the link is unknown, used already, or
expired) · `429 rate_limited`.

---

## `POST /api/auth/code/request`

Public. Emails a six-digit sign-in code. Rate limited to 5 per ten minutes per
client.

**Request**

```json
{"email": "ada@example.com"}
```

**Response `202`** — `{"ok": true}`.

A code is only useful for an account that exists, but the answer is the same
either way.

---

## `POST /api/auth/code/redeem`

Public. Signs in with a code. Rate limited to 20 per ten minutes per client.

**Request**

```json
{"email": "ada@example.com", "code": "123456"}
```

**Response `200`** — the same envelope as `POST /api/auth/session`.

The address becomes verified, because the code arrived in the mailbox.

**Errors** — `400 invalid_request` (the code is not right, or it has expired)
· `429 rate_limited`.

---

## `POST /api/auth/session`

Public. Exchanges a Firebase ID token for a session. This is the path for a
Google or Apple sign-in, which are switched off unless the Firebase project's
providers are enabled. Rate limited to 20 a minute per client.

**Request**

```json
{"idToken": "<firebase id token>"}
```

**Response `200`** — sets `salia_at` and `salia_rt`.

```json
{
  "user": {
    "id": "…",
    "email": "ada@example.com",
    "email_verified": true,
    "full_name": null,
    "display_name": "Ada Lovelace",
    "avatar_url": "https://…",
    "company": null,
    "country": null,
    "phone": null,
    "providers": ["GOOGLE"],
    "created_at": "2026-01-01T00:00:00.000Z"
  },
  "profile": {"full_name": "", "company": "", "country": "", "phone": ""},
  "session": {
    "access_token_expires_at": "2026-01-01T00:15:00.000Z",
    "refresh_token_expires_at": "2026-01-31T00:00:00.000Z"
  }
}
```

**Errors** — `400 invalid_request` (no token) · `400 unsupported_provider`
(phone or anonymous sign-in) · `401 invalid_token` · `409 conflict` (the
account is blocked) · `429 rate_limited` · `503 service_unavailable` (Firebase
or the database is not configured).

---

## `POST /api/auth/refresh`

Rotates the refresh token and mints a new access token. No body. Uses the
`salia_rt` cookie.

**Response `200`** — the same envelope as `POST /api/auth/session`, with new
cookies.

**Errors** — `401` with `refresh_missing`, `refresh_invalid`, `refresh_expired`
or `refresh_reuse_detected`. All of them clear both cookies.

A refresh token that is replayed after it has already been rotated is treated
as a stolen credential: the whole session family is revoked.

---

## `POST /api/auth/logout`

Revokes the session and clears both cookies. Idempotent — `204` even when
there is no session.

---

## `GET /api/auth/me`

Requires a session.

```json
{
  "user": { … },
  "profile": { … },
  "loyalty": {
    "tier": {"code":"member","name":"SALIA Member","description":"…","min_points":0,"earn_rate":"1.00"},
    "points_balance": 0,
    "lifetime_points": 0,
    "next_tier": {"code":"gold","name":"SALIA Gold", …}
  },
  "providers": {"google":true,"apple":true,"password":true,"emailLink":true}
}
```

---

## `GET /api/account/profile`

Requires a session. Returns `{"profile": {"full_name","company","country","phone"}}`.

## `PATCH /api/account/profile`

Requires a session. Any subset of the profile fields.

```json
{"full_name":"Ada Lovelace","company":"Analytical Engines","country":"KE","phone":"+254700000000"}
```

`full_name` is required when present, and must not be blank. `company`,
`country` and `phone` may be sent as `""` to clear them.

**Response `200`** — `{"profile": { … }}`.
**Errors** — `400 validation_failed` with `details[]`.

---

## `GET /api/account/addresses`

Requires a session. `{"addresses": [ … ]}`, oldest first. Each address carries
`is_default`.

## `POST /api/account/addresses`

Requires a session.

```json
{"label":"Home","full_name":"Ada Lovelace","phone":"+254700000000","line1":"12 Kenyatta Avenue","line2":"","city":"Nairobi","region":"","postal_code":"00100","country":"KE"}
```

`label`, `phone`, `line2`, `region` and `postal_code` are optional. The first
address a customer saves becomes their default.

**Response `201`** — `{"address": { … }}`.

## `PATCH /api/account/addresses/:id`

Requires a session. Partial update, same fields.

**Response `200`** — `{"address": { … }}`.
**Errors** — `400 validation_failed` · `404 not_found` (also returned for an
address belonging to another customer, so the API never reveals that it
exists).

## `DELETE /api/account/addresses/:id`

Requires a session. `204`. If the deleted address was the default, the next one
becomes the default.

---

## `GET /api/account/loyalty`

Requires a session.

```json
{
  "tier": {"code":"member","name":"SALIA Member","description":"…","min_points":0,"earn_rate":"1.00"},
  "points_balance": 0,
  "lifetime_points": 0,
  "next_tier": {"code":"gold", …},
  "recent_entries": [
    {"id":"…","type":"EARN","points":50,"balance_after":50,"reason":"Order","reference":"ORD-1","created_at":"…"}
  ]
}
```

---

## `POST /api/enquiries`

Public — a guest may enquire without an account. When the request carries a
valid session, the enquiry is linked to that account.

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "country": "KE",
  "phone": "+254700000000",
  "company": "",
  "message": "I would like to know about the Mount Kenya lot.",
  "selection": "mount-kenya / mount-kenya-200g × 2",
  "enquiry_type": "Customer enquiry",
  "consent": true
}
```

`enquiry_type` is one of `Customer enquiry`, `Wholesale enquiry` or
`Product information`. `consent` must be `true` — the form's checkbox is what
the customer agreed to, so an enquiry without it is never stored.

**Response `201`** — `{"enquiry": {"id": "…", "created_at": "…"}}`.
**Errors** — `400 validation_failed` · `429 rate_limited` (5 per 10 minutes).

## `POST /api/enquiries/green-coffee`

Public, same rules as above. The unroasted-coffee desk has its own form.

```json
{
  "company": "Roasters Ltd",
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "country": "KE",
  "phone": "+254700000000",
  "request_type": "Quotation",
  "species": "Arabica",
  "variety": "SL28",
  "grade": "AA",
  "screen": "",
  "processing": "Washed",
  "lot_known": "yes",
  "lot": "LOT-42",
  "quantity": 1200,
  "terms": "FOB",
  "message": "Please quote one container.",
  "consent": true
}
```

`species` is `Arabica` or `Robusta`. `variety` applies to Arabica only
(`SL28`, `SL34`, `Ruiru 11`, `Batian`, `Please advise`) and must be empty for
Robusta. `grade` must be one the chosen species offers. `lot` is required when
`lot_known` is `yes`. `quantity` is whole kilograms.

**Response `201`** — `{"enquiry": {"id": "…", "created_at": "…"}}`.
**Errors** — `400 validation_failed` · `429 rate_limited`.

---

## `GET /api/account/cart`

Requires a session. The saved selection, in the shape the site keeps in
`localStorage`.

```json
{"items": [{"product": "mount-kenya", "variant": "mount-kenya-200g", "quantity": 2}]}
```

## `PUT /api/account/cart`

Requires a session. Replaces the whole bag.

```json
{"items": [{"product": "mount-kenya", "variant": "mount-kenya-200g", "quantity": 2}]}
```

Duplicate lines for the same product and packaging version are merged, and the
merged quantity is capped at 99.

**Response `200`** — `{"items": [ … ]}`.
**Errors** — `400 validation_failed`.

## `GET /api/account/wishlist`

Requires a session. `{"product_ids": ["mount-kenya"]}`.

## `POST /api/account/wishlist`

Requires a session. `{"product_id": "mount-kenya"}`. Saving the same coffee
twice does not duplicate it.

**Response `201`** — `{"product_ids": [ … ]}`.

## `DELETE /api/account/wishlist/:productId`

Requires a session.

**Response `200`** — `{"product_ids": [ … ]}`.

## `GET /api/account/preferences`

Requires a session. `{"preferences": {"country": "KE", "currency": "USD", "language": "en"}}`,
or `{"preferences": null}` when nothing is saved.

## `PUT /api/account/preferences`

Requires a session. `{"country": "KE", "currency": "USD", "language": "en"}`.

**Response `200`** — `{"preferences": { … }}`.

## `GET /api/account/enquiries`

Requires a session. The enquiries the customer has sent, newest first.

**Response `200`** — `{"enquiries": [{"id": "…", "kind": "coffee", "message": "…", "status": "NEW", "company": "", "created_at": "…"}]}`.

---

## `POST /api/uploads/sign`

Prepare one file for upload. The bucket is private, so the browser is given
a short-lived URL and sends the bytes straight to Supabase Storage.

```json
{"enquiry_id": "…", "email": "ada@example.com", "file_name": "lot-sheet.pdf", "content_type": "application/pdf", "size": 2048}
```

`email` is only needed by a guest: it must be the address the enquiry was
sent from. A signed-in customer attaches to their own enquiries.

Accepted types are PDF, PNG, JPEG, CSV and plain text, 10 MB at most, and
the file name's extension must match the type.

**Response `201`** — `{"upload": {"url": "https://…", "path": "enquiries/<id>/<uuid>-lot-sheet.pdf", "expires_in": 900}}`.

**Errors** — `400 validation_failed`, `401 unauthenticated` (a guest who
cannot prove the enquiry is theirs), `403 forbidden`, `404 not_found`.

## `POST /api/uploads/confirm`

Record an upload that has finished. The path must be one `POST
/api/uploads/sign` handed out for the same enquiry.

```json
{"enquiry_id": "…", "email": "ada@example.com", "path": "enquiries/<id>/<uuid>-lot-sheet.pdf", "file_name": "lot-sheet.pdf", "content_type": "application/pdf", "size": 2048}
```

**Response `201`** — `{"attachment": {"id": "…", "file_name": "…", "content_type": "…", "size": 2048, "created_at": "…"}}`.

## `GET /api/uploads/:id/url`

A download URL for one attachment, valid for a minute. A guest passes
`?email=` — the address the enquiry was sent from.

**Response `200`** — `{"url": "https://…", "expires_in": 60}`.

---

## `POST /api/realtime/token`

Requires a session. A short-lived Supabase token for Realtime: the browser
cannot read the session cookie, so the API signs a token that the project's
row-level-security policies can check.

**Response `200`** — `{"realtime": {"token": "…", "url": "https://<ref>.supabase.co", "expires_at": "…"}}`.

## `GET /api/realtime/config`

Requires a session. The project URL and the anon key the browser needs to
open a Realtime connection.

**Response `200`** — `{"realtime": {"url": "…", "anon_key": "…", "bucket": "enquiry-attachments"}}`.
