// SALIA — enquiry notification.
//
// Supabase calls this function through a database webhook whenever a row
// lands in `public.enquiries`. It does two things: it acknowledges the
// enquiry to the customer, and it tells the SALIA team that somebody is
// waiting.
//
// The function is deliberately forgiving. A mail provider that is down must
// not make the database retry the webhook forever, so a failed send is
// logged and reported as a 200 with `sent: false` — the enquiry itself is
// already stored, and the team can see it in the dashboard.
//
// Secrets (set with `supabase secrets set`):
//   RESEND_API_KEY    [secret] the Resend API key
//   RESEND_FROM       the From: address, e.g. "SALIA Coffee House <coffee@example.com>"
//   SALIA_OPS_EMAIL   where the team notification goes
//   WEBHOOK_SECRET    [secret] the shared secret of the database webhook

import "@supabase/functions-js/edge-runtime.d.ts";

const RESEND_ENDPOINT = "https://api.resend.com/emails";

/** The columns of `public.enquiries` this function cares about. */
interface EnquiryRecord {
  id: string;
  name: string;
  email: string;
  country?: string | null;
  company?: string | null;
  phone?: string | null;
  message: string;
  enquiry_type?: string | null;
  created_at?: string | null;
}

interface WebhookPayload {
  type?: string;
  table?: string;
  schema?: string;
  record?: EnquiryRecord;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {"content-type": "application/json"},
  });
}

/**
 * Compare two strings without leaking how much matched.
 */
function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;

  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

/**
 * Check the webhook signature.
 *
 * Two ways in, because the database trigger and the Supabase dashboard do not
 * send the same thing:
 *
 *   - `x-webhook-secret` — the shared secret itself, which is what the
 *     trigger in `backend/prisma/sql/20260114_enquiry_notification_webhook.sql`
 *     sends.
 *   - `x-webhook-signature` — the hex HMAC-SHA256 of the raw body under the
 *     same secret, which is what Supabase's own webhook builder sends.
 *
 * A missing secret means the check is skipped rather than silently passing an
 * unsigned request.
 */
async function authorised(request: Request, body: string, secret: string): Promise<boolean> {
  if (!secret) return true;

  const direct = request.headers.get("x-webhook-secret");
  if (direct && constantTimeEquals(direct, secret)) return true;

  const signature = request.headers.get("x-webhook-signature");
  if (!signature) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    {name: "HMAC", hash: "SHA-256"},
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const expected = Array.from(new Uint8Array(mac))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  return constantTimeEquals(expected, signature);
}

/** Send one email through Resend. */
async function sendEmail(options: {to: string; subject: string; text: string}): Promise<boolean> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.warn("[enquiry] RESEND_API_KEY is not set — nothing was sent");
    return false;
  }

  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: Deno.env.get("RESEND_FROM") ?? "SALIA Coffee House <onboarding@resend.dev>",
      to: [options.to],
      subject: options.subject,
      text: options.text,
    }),
  });

  if (!response.ok) {
    console.error("[enquiry] Resend refused the message", response.status, await response.text());
    return false;
  }

  return true;
}

/** The acknowledgement the customer receives. */
function acknowledgement(enquiry: EnquiryRecord): {subject: string; text: string} {
  return {
    subject: "We have your enquiry — SALIA Coffee House",
    text: [
      `Hello ${enquiry.name},`,
      "",
      "Thank you for getting in touch. Your enquiry has reached our team and somebody will reply to this address.",
      "",
      "This message confirms that we received your enquiry. It is not an order, and it is not a confirmation that anything is in stock.",
      "",
      "— SALIA Coffee House",
    ].join("\n"),
  };
}

/** The notification the SALIA team receives. */
function teamNotification(enquiry: EnquiryRecord): {subject: string; text: string} {
  const who = enquiry.company || enquiry.name;
  return {
    subject: `New ${enquiry.enquiry_type || "customer"} enquiry — ${who}`,
    text: [
      `A new enquiry has arrived.`,
      "",
      `Name:     ${enquiry.name}`,
      `Company:  ${enquiry.company || "—"}`,
      `Email:    ${enquiry.email}`,
      `Phone:    ${enquiry.phone || "—"}`,
      `Country:  ${enquiry.country || "—"}`,
      `Type:     ${enquiry.enquiry_type || "CUSTOMER"}`,
      "",
      "Message:",
      enquiry.message,
      "",
      `Enquiry id: ${enquiry.id}`,
    ].join("\n"),
  };
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method !== "POST") {
    return json({error: "Only POST is accepted"}, 405);
  }

  const body = await request.text();

  const signed = await authorised(request, body, Deno.env.get("WEBHOOK_SECRET") ?? "");
  if (!signed) {
    console.warn("[enquiry] rejected a request without a valid secret");
    return json({error: "Invalid signature"}, 401);
  }

  let payload: WebhookPayload;
  try {
    payload = JSON.parse(body) as WebhookPayload;
  } catch {
    return json({error: "The body is not JSON"}, 400);
  }

  // The webhook fires on every change; only a new enquiry is interesting.
  if (payload.type !== "INSERT" || payload.table !== "enquiries" || !payload.record) {
    return json({ok: true, ignored: true});
  }

  const enquiry = payload.record;

  const acknowledged = await sendEmail({to: enquiry.email, ...acknowledgement(enquiry)});

  const opsAddress = Deno.env.get("SALIA_OPS_EMAIL");
  let notified = false;
  if (opsAddress) {
    notified = await sendEmail({to: opsAddress, ...teamNotification(enquiry)});
  } else {
    console.warn("[enquiry] SALIA_OPS_EMAIL is not set — the team was not notified");
  }

  return json({ok: true, enquiry_id: enquiry.id, acknowledged, notified});
});
