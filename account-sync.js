/**
 * Keeps the browser's saved data in step with the customer's account.
 *
 * The site keeps the enquiry bag, the wishlist and the browsing preferences
 * in `localStorage`. The account makes them portable: a signed-in customer's
 * selection follows them between devices.
 *
 * Two rules hold everywhere in this module:
 *
 *   1. The account is optional. A guest browses exactly as before, and no
 *      call here ever blocks the page.
 *   2. The browser stays the source of truth while browsing. The account is
 *      a copy, so a failed sync loses nothing.
 */
import * as auth from './auth-client.js';
import * as realtime from './realtime-client.js';

let pending = null;

/**
 * The signed-in account, or null.
 *
 * Asked once per page, and remembered: a guest who never signs in should not
 * pay for a session check on every tap.
 */
export function session() {
  if (!pending) {
    pending = auth.getSession().catch(() => null);
  }
  return pending;
}

/**
 * Forget the remembered session.
 *
 * Called after signing in or out, when the answer may have changed.
 */
export function forget() {
  pending = null;
}

/** True when someone is signed in. */
export async function signedIn() {
  const current = await session();
  return Boolean(current?.user?.id);
}

/** The signed-in customer's id, or null. */
async function userId() {
  const current = await session();
  return current?.user?.id ?? null;
}

// ── the enquiry bag ─────────────────────────────────────────────────────────

/** Copy the bag to the account. Does nothing for a guest. */
export async function pushCart(items) {
  if (!(await userId())) return;
  try {
    await auth.saveCart(items);
  } catch {
    // The bag stays in the browser; the account copy is simply out of date.
  }
}

/** The bag stored on the account, or null when there is none. */
export async function pullCart() {
  if (!(await userId())) return null;
  try {
    const items = await auth.getCart();
    return items.length ? items : null;
  } catch {
    return null;
  }
}

// ── the wishlist ────────────────────────────────────────────────────────────

/** Copy the wishlist to the account. Does nothing for a guest. */
export async function pushWishlist(productIds) {
  if (!(await userId())) return;
  try {
    const current = await auth.getWishlist();
    for (const id of productIds) {
      if (!current.includes(id)) await auth.addToWishlist(id);
    }
    for (const id of current) {
      if (!productIds.includes(id)) await auth.removeFromWishlist(id);
    }
  } catch {
    // The wishlist stays in the browser.
  }
}

/** The wishlist stored on the account, or null when there is none. */
export async function pullWishlist() {
  if (!(await userId())) return null;
  try {
    const ids = await auth.getWishlist();
    return ids.length ? ids : null;
  } catch {
    return null;
  }
}

// ── browsing preferences ────────────────────────────────────────────────────

/** Copy the browsing preferences to the account. Does nothing for a guest. */
export async function pushPreferences(preferences) {
  if (!(await userId())) return;
  try {
    await auth.savePreferences(preferences);
  } catch {
    // The preferences stay in the browser.
  }
}

/** The preferences stored on the account, or null when there are none. */
export async function pullPreferences() {
  if (!(await userId())) return null;
  try {
    return await auth.getPreferences();
  } catch {
    return null;
  }
}

// ── enquiries ───────────────────────────────────────────────────────────────

/** The enquiries stored on the account, or null when there are none. */
export async function pullEnquiries() {
  if (!(await userId())) return null;
  try {
    const enquiries = await auth.getEnquiries();
    return enquiries.length ? enquiries : null;
  } catch {
    return null;
  }
}

// ── reconciling the two ─────────────────────────────────────────────────────

/**
 * Ask the account what it holds and hand it to the page.
 *
 * Called after a sign-in so the selection follows the customer. Each event
 * carries what the account has, or null when the account has nothing — the
 * page decides which side wins, because only the page knows what the browser
 * already holds.
 */
export async function reconcile() {
  if (typeof document === 'undefined') return;

  const [cart, wishlist, preferences, enquiries] = await Promise.all([
    pullCart(),
    pullWishlist(),
    pullPreferences(),
    pullEnquiries(),
  ]);

  document.dispatchEvent(new CustomEvent('salia:account-cart', {detail: cart}));
  document.dispatchEvent(new CustomEvent('salia:account-wishlist', {detail: wishlist}));
  document.dispatchEvent(new CustomEvent('salia:account-preferences', {detail: preferences}));
  document.dispatchEvent(new CustomEvent('salia:account-enquiries', {detail: enquiries}));
}

/**
 * Watch the account for changes made elsewhere.
 *
 * When the bag, the wishlist or an enquiry changes on another device, the
 * account tells us and we hand the new state to the page in the same way a
 * sign-in does.
 *
 * Live updates are optional. Without them — no Supabase project, no session,
 * a browser that blocks the socket — the page keeps working exactly as
 * before, so a failure here is swallowed.
 */
export async function watch() {
  if (typeof document === 'undefined') return null;

  try {
    return await realtime.subscribeToAccount(async ({table}) => {
      if (table === 'carts') {
        document.dispatchEvent(new CustomEvent('salia:account-cart', {detail: await pullCart()}));
      } else if (table === 'wishlist_items') {
        document.dispatchEvent(new CustomEvent('salia:account-wishlist', {detail: await pullWishlist()}));
      } else {
        document.dispatchEvent(new CustomEvent('salia:account-enquiries', {detail: await pullEnquiries()}));
      }
    });
  } catch {
    return null;
  }
}
