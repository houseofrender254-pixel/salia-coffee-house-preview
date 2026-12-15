/**
 * SALIA live updates.
 *
 * Supabase Realtime pushes changes to the browser over a WebSocket. Two
 * things are needed for that:
 *
 *   1. A Supabase client. The site has no build step, so the library is
 *      loaded as an ES module from a CDN — the same way `auth-client.js`
 *      loads the Firebase SDK.
 *   2. Proof of who the customer is. The app's session is an httpOnly
 *      cookie that JavaScript cannot read, and Realtime does not know that
 *      cookie. So the API hands out a short-lived Supabase token
 *      (`POST /api/realtime/token`) that the row-level-security policies
 *      can check. A customer sees their own rows and nobody else's.
 *
 * Everything here is optional: when the project is not configured, or the
 * customer is not signed in, the functions return null and the site simply
 * carries on without live updates.
 */
import {siteConfig} from './site-config.js';
import * as auth from './auth-client.js';

const SUPABASE_VERSION = '2';
const SUPABASE_CDN = `https://esm.sh/@supabase/supabase-js@${SUPABASE_VERSION}`;

/**
 * The tables a signed-in customer may watch.
 *
 * The cart's items carry no customer id of their own, so the cart row is
 * what signals a change — the API touches it whenever the bag is replaced.
 */
const CUSTOMER_TABLES = ['carts', 'wishlist_items', 'enquiries', 'green_coffee_enquiries'];

let clientPromise = null;

function metaValue(name) {
  if (typeof document === 'undefined') return '';
  const element = document.querySelector(`meta[name="${name}"]`);
  const content = element?.getAttribute('content');
  return content ? content.trim() : '';
}

/** The Supabase project URL. */
export function supabaseUrl() {
  const fromMeta = metaValue('salia-supabase-url');
  const fromWindow = typeof window !== 'undefined' ? window.SALIA_SUPABASE_URL : '';
  return (fromMeta || fromWindow || siteConfig.supabaseUrl || '').replace(/\/+$/, '');
}

/** The Supabase anon key. It identifies the project; it is not a secret. */
export function supabaseAnonKey() {
  const fromMeta = metaValue('salia-supabase-anon-key');
  const fromWindow = typeof window !== 'undefined' ? window.SALIA_SUPABASE_ANON_KEY : '';
  return fromMeta || fromWindow || siteConfig.supabaseAnonKey || '';
}

/** Whether live updates are possible at all. */
export function isEnabled() {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

async function client() {
  if (!clientPromise) {
    clientPromise = (async () => {
      const {createClient} = await import(`${SUPABASE_CDN}`);
      return createClient(supabaseUrl(), supabaseAnonKey(), {
        // The app's own session is the authority; Supabase must not keep a
        // session of its own in the browser.
        auth: {persistSession: false, autoRefreshToken: false},
      });
    })();
  }
  return clientPromise;
}

/**
 * Watch the tables that belong to the signed-in customer.
 *
 * `onChange` is called with the table and the event, and the caller is
 * expected to read the new state through the API rather than trust the
 * payload: the API applies the rules, and the payload may be a partial row.
 *
 * Returns a handle with `unsubscribe()`, or null when live updates are not
 * possible.
 */
export async function subscribeToAccount(onChange) {
  if (!isEnabled()) return null;

  const session = await auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return null;

  const supabase = await client();

  // A fresh token for every subscription: they are short-lived, and a new
  // one costs nothing.
  const body = await auth.requestRealtimeToken();
  const token = body?.realtime?.token;
  if (!token) return null;

  await supabase.realtime.setAuth(token);

  const channels = CUSTOMER_TABLES.map(table =>
    supabase
      .channel(`salia:${table}`)
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table, filter: `user_id=eq.${userId}`},
        payload => onChange({table, event: payload.eventType, payload}),
      )
      .subscribe(),
  );

  return {
    tables: CUSTOMER_TABLES,
    async unsubscribe() {
      for (const channel of channels) {
        await supabase.removeChannel(channel);
      }
    },
  };
}

/**
 * Watch one table — for the staff view of incoming enquiries, for instance.
 *
 * The rows a subscriber may see are decided by the row-level-security
 * policies in the project, not by this function.
 */
export async function subscribeToTable(table, onChange, filter) {
  if (!isEnabled()) return null;

  const supabase = await client();

  const body = await auth.requestRealtimeToken();
  const token = body?.realtime?.token;
  if (!token) return null;

  await supabase.realtime.setAuth(token);

  const channel = supabase
    .channel(`salia:watch:${table}`)
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table, ...(filter ? {filter} : {})},
      payload => onChange({table, event: payload.eventType, payload}),
    )
    .subscribe();

  return {
    table,
    async unsubscribe() {
      await supabase.removeChannel(channel);
    },
  };
}
