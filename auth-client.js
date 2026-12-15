/**
 * SALIA account client.
 *
 * Owns two things and nothing else:
 *   1. the sign-in flows — a password, a sign-in link, and a code by email;
 *   2. the calls that keep the SALIA session cookie alive.
 *
 * The session itself lives in an httpOnly cookie, so no token is ever read or
 * stored by JavaScript. `account.js` renders the UI and delegates every call
 * to this module — it contains no markup of its own.
 */
import {siteConfig} from './site-config.js';

const OTP_EMAIL_KEY = 'salia:otp-email';

export class ApiError extends Error {
  constructor(message, code = 'internal', status = 500) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

// ── configuration ──────────────────────────────────────────────────────────

function metaValue(name) {
  if (typeof document === 'undefined') return '';
  const element = document.querySelector(`meta[name="${name}"]`);
  const content = element?.getAttribute('content');
  return content ? content.trim() : '';
}

export function apiBase() {
  const fromMeta = metaValue('salia-api-base');
  const fromWindow = typeof window !== 'undefined' ? window.SALIA_API_BASE : '';
  const configured = fromMeta || fromWindow || siteConfig.apiBase || '';
  return configured.replace(/\/+$/, '');
}

// ── API plumbing ───────────────────────────────────────────────────────────

async function toApiError(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const error = payload?.error;
  return new ApiError(
    error?.message || 'The request could not be completed. Please try again.',
    error?.code || 'internal',
    response.status,
  );
}

async function rawRequest(path, {method = 'GET', body, retryOnUnauthorized = true} = {}) {
  const headers = {'X-Requested-With': 'salia-web'};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${apiBase()}${path}`, {
    method,
    headers,
    credentials: 'include',
    body,
  });

  if (response.status === 401 && retryOnUnauthorized && path !== '/api/auth/session' && path !== '/api/auth/refresh') {
    // The access token may simply have expired — try the refresh cookie once.
    if (await refreshSession()) {
      return rawRequest(path, {method, body, retryOnUnauthorized: false});
    }
  }

  if (!response.ok) throw await toApiError(response);
  return response;
}

async function requestJson(path, options) {
  const response = await rawRequest(path, options);
  return response.json();
}

// ── session ────────────────────────────────────────────────────────────────


/** Rotate the session. Returns false when there is nothing to refresh. */
export async function refreshSession() {
  try {
    const response = await fetch(`${apiBase()}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** The signed-in account, or null. */
export async function getSession() {
  try {
    return await requestJson('/api/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/**
 * The sign-in methods the server is willing to accept.
 *
 * The API decides: a provider that is switched off there is not offered here,
 * so the page never shows a button that cannot work.
 */
export async function getProviders() {
  try {
    const providers = await requestJson('/api/auth/providers');
    return {
      google: providers?.google === true,
      apple: providers?.apple === true,
      password: providers?.password !== false,
      emailLink: providers?.emailLink !== false,
      code: providers?.code !== false,
    };
  } catch {
    // Without the server's answer, offer nothing rather than something broken.
    return {google: false, apple: false, password: false, emailLink: false, code: false};
  }
}

/** Save the profile details. */
export async function updateProfile(values) {
  return requestJson('/api/account/profile', {method: 'PATCH', body: JSON.stringify(values)});
}

// ── enquiries ───────────────────────────────────────────────────────────────

/**
 * Send a coffee enquiry.
 *
 * The fields are the form's own names, so what the browser validated is what
 * the server checks. A guest may enquire without an account.
 */
export async function submitEnquiry(values) {
  return requestJson('/api/enquiries', {
    method: 'POST',
    body: JSON.stringify({
      name: values.name,
      email: values.email,
      country: values.country,
      phone: values.phone || '',
      company: values.company || '',
      message: values.message,
      selection: values.selection || '',
      enquiry_type: values.enquiry_type || '',
      // The form's consent checkbox is required, so it is either the agreed
      // label or nothing at all. The server refuses an enquiry without it.
      consent: values.consent === true || values.consent === 'Enquiry processing consent',
      'bot-field': values['bot-field'] || '',
    }),
  });
}

/** Send a green-coffee export enquiry. */
export async function submitGreenCoffeeEnquiry(values) {
  return requestJson('/api/enquiries/green-coffee', {
    method: 'POST',
    body: JSON.stringify({
      company: values.company,
      name: values.name,
      email: values.email,
      country: values.country,
      phone: values.phone || '',
      request_type: values.request_type,
      species: values.species,
      variety: values.variety || '',
      grade: values.grade || '',
      screen: values.screen || '',
      processing: values.processing,
      lot_known: values.lot_known,
      lot: values.lot || '',
      quantity: Number(values.quantity),
      terms: values.terms,
      message: values.message,
      consent: values.consent === true || values.consent === 'Enquiry processing consent',
      'bot-field': values['bot-field'] || '',
    }),
  });
}

// ── file attachments ────────────────────────────────────────────────────────

/**
 * Ask for a URL to upload one file to.
 *
 * The file goes straight from the browser to Supabase Storage; the API only
 * decides whether it may and where it may go.
 */
export async function signUpload({enquiry_id, file_name, content_type, size, email}) {
  return requestJson('/api/uploads/sign', {
    method: 'POST',
    body: JSON.stringify({enquiry_id, file_name, content_type, size, email: email || ''}),
  });
}

/** Record an upload that has finished. */
export async function confirmUpload({enquiry_id, path, file_name, content_type, size, email}) {
  return requestJson('/api/uploads/confirm', {
    method: 'POST',
    body: JSON.stringify({enquiry_id, path, file_name, content_type, size, email: email || ''}),
  });
}

/** A short-lived URL to download one attachment. */
export async function getAttachmentUrl(id, email) {
  const query = email ? `?email=${encodeURIComponent(email)}` : '';
  return requestJson(`/api/uploads/${encodeURIComponent(id)}/url${query}`);
}

// ── live updates ────────────────────────────────────────────────────────────

/**
 * A short-lived Supabase token for Realtime.
 *
 * The session cookie cannot be read by JavaScript, so the API signs a token
 * that Supabase's own policies can check.
 */
export async function requestRealtimeToken() {
  return requestJson('/api/realtime/token', {method: 'POST'});
}

// ── the saved selection ─────────────────────────────────────────────────────

/** The enquiries the customer has sent, newest first. */
export async function getEnquiries() {
  const body = await requestJson('/api/account/enquiries');
  return Array.isArray(body?.enquiries) ? body.enquiries : [];
}

/** The enquiry bag stored on the account. */
export async function getCart() {
  const body = await requestJson('/api/account/cart');
  return Array.isArray(body?.items) ? body.items : [];
}

/** Replace the enquiry bag stored on the account. */
export async function saveCart(items) {
  const body = await requestJson('/api/account/cart', {method: 'PUT', body: JSON.stringify({items})});
  return Array.isArray(body?.items) ? body.items : [];
}

/** The coffees saved to the wishlist. */
export async function getWishlist() {
  const body = await requestJson('/api/account/wishlist');
  return Array.isArray(body?.product_ids) ? body.product_ids : [];
}

/** Save a coffee to the wishlist. */
export async function addToWishlist(productId) {
  const body = await requestJson('/api/account/wishlist', {method: 'POST', body: JSON.stringify({product_id: productId})});
  return Array.isArray(body?.product_ids) ? body.product_ids : [];
}

/** Remove a coffee from the wishlist. */
export async function removeFromWishlist(productId) {
  const body = await requestJson(`/api/account/wishlist/${encodeURIComponent(productId)}`, {method: 'DELETE'});
  return Array.isArray(body?.product_ids) ? body.product_ids : [];
}

// ── browsing preferences ────────────────────────────────────────────────────

/** The country, currency and language saved on the account, or null. */
export async function getPreferences() {
  const body = await requestJson('/api/account/preferences');
  return body?.preferences ?? null;
}

/** Save the country, currency and language on the account. */
export async function savePreferences(values) {
  const body = await requestJson('/api/account/preferences', {method: 'PUT', body: JSON.stringify(values)});
  return body?.preferences ?? null;
}

/** End the session. */
export async function signOut() {
  try {
    await rawRequest('/api/auth/logout', {method: 'POST', retryOnUnauthorized: false});
  } catch {
    // Even if the call fails, the local session is cleared below.
  }
}

// ── sign-in flows ──────────────────────────────────────────────────────────

/**
 * Wrap an error so the UI can show something a customer can read.
 *
 * The API's own messages are already written for customers, so they are
 * passed through unchanged.
 */
function toFriendly(error) {
  if (error instanceof ApiError) return error;
  return new ApiError(error?.message || 'The request could not be completed. Please try again.', error?.code || 'auth_error', 400);
}

/**
 * Sign in with a password.
 *
 * SALIA holds the passwords itself, so this is a plain call to the API: the
 * password never goes near Firebase, and the session that comes back is the
 * httpOnly cookie.
 */
export async function signInWithPassword(email, password, {create = false} = {}) {
  try {
    await requestJson(create ? '/api/auth/password/sign-up' : '/api/auth/password/sign-in', {
      method: 'POST',
      body: JSON.stringify({email, password}),
    });
    return getSession();
  } catch (error) {
    throw toFriendly(error);
  }
}

/** Ask for a sign-in code to be emailed. */
export async function requestSignInCode(email) {
  try {
    await requestJson('/api/auth/code/request', {
      method: 'POST',
      body: JSON.stringify({email}),
    });
  } catch (error) {
    throw toFriendly(error);
  }
}

/** Sign in with the code that was emailed. */
export async function redeemSignInCode(email, code) {
  try {
    await requestJson('/api/auth/code/redeem', {
      method: 'POST',
      body: JSON.stringify({email, code}),
    });
    return getSession();
  } catch (error) {
    throw toFriendly(error);
  }
}

/** Ask for a password reset link. */
export async function requestPasswordReset(email) {
  try {
    await requestJson('/api/auth/password/reset-request', {
      method: 'POST',
      body: JSON.stringify({email}),
    });
  } catch (error) {
    throw toFriendly(error);
  }
}

/** Set a new password with the token from a reset link. */
export async function resetPassword(token, password) {
  try {
    await requestJson('/api/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify({token, password}),
    });
    return getSession();
  } catch (error) {
    throw toFriendly(error);
  }
}

/** The token in the address bar fragment, if the page was opened from a link. */
function linkToken() {
  if (typeof location === 'undefined') return '';
  const hash = location.hash.replace(/^#/, '');
  if (!hash) return '';
  const params = new URLSearchParams(hash);
  return params.get('sign_in_token') || '';
}

/** The reset token in the address bar fragment, if the page was opened from one. */
export function resetToken() {
  if (typeof location === 'undefined') return '';
  const hash = location.hash.replace(/^#/, '');
  if (!hash) return '';
  const params = new URLSearchParams(hash);
  return params.get('reset_password') || '';
}

/** Take the token out of the address bar, so it cannot be copied or shared. */
export function clearLinkToken() {
  if (typeof history === 'undefined' || typeof location === 'undefined') return;
  if (!location.hash) return;
  history.replaceState(null, '', `${location.pathname}${location.search}`);
}

/**
 * Ask for a sign-in link.
 *
 * SALIA emails the link itself, so the message comes from SALIA's own
 * domain rather than from a shared sender.
 */
export async function sendEmailLink(email) {
  if (typeof localStorage !== 'undefined') localStorage.setItem(OTP_EMAIL_KEY, email);
  try {
    await requestJson('/api/auth/email-link', {
      method: 'POST',
      body: JSON.stringify({email}),
    });
  } catch (error) {
    throw toFriendly(error);
  }
}

/**
 * Finish an email sign-in, if the page was opened from a sign-in link.
 * Returns the session, or null when the page was not opened from a link.
 */
export async function completeEmailLink() {
  const token = linkToken();
  if (!token) return null;

  // Remove it from the address bar before anything else can go wrong.
  clearLinkToken();
  if (typeof localStorage !== 'undefined') localStorage.removeItem(OTP_EMAIL_KEY);

  try {
    return await requestJson('/api/auth/email-link/redeem', {
      method: 'POST',
      body: JSON.stringify({token}),
    });
  } catch (error) {
    throw toFriendly(error);
  }
}

