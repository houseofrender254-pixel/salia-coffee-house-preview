import {beforeEach, describe, expect, it} from 'vitest';
import {createApp} from '../src/app.js';
import {FakeStore} from './helpers/fake-store.js';
import {fakeFirebase, googleToken, testConfig} from './helpers/env.js';

const ORIGIN = 'https://site.example.com';

async function readJson(response: Response): Promise<any> {
  return (await response.json()) as any;
}

function cookiePair(response: Response): string {
  return response.headers
    .getSetCookie()
    .map(entry => entry.split(';')[0])
    .join('; ');
}

function cookieValue(response: Response, name: string): string | undefined {
  for (const entry of response.headers.getSetCookie()) {
    if (entry.startsWith(`${name}=`)) return entry.split(';')[0]!.slice(name.length + 1);
  }
  return undefined;
}

describe('HTTP API', () => {
  let store: FakeStore;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    store = new FakeStore();
    app = createApp({
      config: testConfig(),
      store,
      firebase: fakeFirebase({'token-1': googleToken()}),
    });
  });

  describe('POST /api/auth/session', () => {
    it('exchanges a Firebase token for a session cookie', async () => {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: ORIGIN},
        body: JSON.stringify({idToken: 'token-1'}),
      });

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.user.email).toBe('ada@example.com');
      expect(body.user.providers).toEqual(['GOOGLE']);
      expect(body.session.access_token_expires_at).toBeTruthy();

      const cookies = response.headers.getSetCookie();
      const access = cookies.find(entry => entry.startsWith('salia_at='))!;
      const refresh = cookies.find(entry => entry.startsWith('salia_rt='))!;

      expect(access).toContain('HttpOnly');
      expect(access).toContain('Secure');
      expect(access).toContain('SameSite=Lax');
      expect(access).toContain('Path=/');
      expect(access).toContain('Max-Age=900');
      expect(refresh).toContain('HttpOnly');
      expect(refresh).toContain('Max-Age=2592000');
    });

    it('rejects an unknown token', async () => {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'nope'}),
      });

      expect(response.status).toBe(401);
      const body = await readJson(response);
      expect(body.error.code).toBe('invalid_token');
    });

    it('rejects a request with no token', async () => {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({}),
      });

      expect(response.status).toBe(400);
      expect((await readJson(response)).error.code).toBe('invalid_request');
    });

    it('creates the account once and reuses it on the next sign-in', async () => {
      await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'token-1'}),
      });
      await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'token-1'}),
      });

      expect(store.users).toHaveLength(1);
      expect(store.identities).toHaveLength(1);
      expect(store.loyaltyAccounts).toHaveLength(1);
    });
  });

  describe('authenticated routes', () => {
    async function signIn(): Promise<string> {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'token-1'}),
      });
      return cookiePair(response);
    }

    it('refuses an unauthenticated request', async () => {
      const response = await app.request('/api/auth/me');
      expect(response.status).toBe(401);
      expect((await readJson(response)).error.code).toBe('unauthenticated');
    });

    it('returns the signed-in account', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/auth/me', {headers: {cookie: cookies}});

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.user.email).toBe('ada@example.com');
      expect(body.loyalty.tier.code).toBe('member');
      expect(body.loyalty.points_balance).toBe(0);
    });

    it('rotates the refresh token', async () => {
      const cookies = await signIn();
      const original = cookies
        .split('; ')
        .find(entry => entry.startsWith('salia_rt='))!
        .slice('salia_rt='.length);

      const response = await app.request('/api/auth/refresh', {method: 'POST', headers: {cookie: cookies}});

      expect(response.status).toBe(200);
      const refreshed = cookieValue(response, 'salia_rt');
      expect(refreshed).toBeTruthy();
      expect(refreshed).not.toBe(original);
    });

    it('logs out and clears both cookies', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/auth/logout', {method: 'POST', headers: {cookie: cookies}});

      expect(response.status).toBe(204);
      for (const entry of response.headers.getSetCookie()) {
        expect(entry).toContain('Max-Age=0');
      }
      expect(store.sessions.every(session => session.status === 'REVOKED')).toBe(true);
    });

    it('rejects a request from an origin that is not allowed', async () => {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: 'https://evil.example.net'},
        body: JSON.stringify({idToken: 'token-1'}),
      });

      expect(response.status).toBe(403);
      expect((await readJson(response)).error.code).toBe('forbidden');
    });

    it('echoes an allowed origin and allows credentials', async () => {
      const response = await app.request('/api/auth/providers', {headers: {origin: ORIGIN}});
      expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
      expect(response.headers.get('access-control-allow-credentials')).toBe('true');
      expect(response.headers.get('vary')).toBe('Origin');
    });

    it('never answers with a wildcard origin', async () => {
      const response = await app.request('/api/auth/providers', {headers: {origin: 'https://evil.example.net'}});
      expect(response.headers.get('access-control-allow-origin')).toBeNull();
    });
  });

  describe('account', () => {
    async function signIn(): Promise<string> {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'token-1'}),
      });
      return cookiePair(response);
    }

    it('saves the profile', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/profile', {
        method: 'PATCH',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({full_name: 'Ada Lovelace', company: 'Analytical Engines', country: 'KE'}),
      });

      expect(response.status).toBe(200);
      expect((await readJson(response)).profile.full_name).toBe('Ada Lovelace');
      expect(store.users[0]!.company).toBe('Analytical Engines');
    });

    it('reports which field is wrong', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/profile', {
        method: 'PATCH',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({full_name: '', phone: 'a'.repeat(51)}),
      });

      expect(response.status).toBe(400);
      const body = await readJson(response);
      expect(body.error.code).toBe('validation_failed');
      expect(body.error.details.map((detail: {path: string}) => detail.path)).toContain('full_name');
    });

    it('stores an address and makes the first one the default', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/addresses', {
        method: 'POST',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({
          full_name: 'Ada Lovelace',
          line1: '12 Kenyatta Avenue',
          city: 'Nairobi',
          country: 'KE',
        }),
      });

      expect(response.status).toBe(201);
      expect((await readJson(response)).address.is_default).toBe(true);
      expect(store.users[0]!.defaultAddressId).toBe(store.addresses[0]!.id);
    });

    it('does not leak another customer address', async () => {
      const cookies = await signIn();
      const other = await store.createAddress({
        userId: 'someone-else',
        label: null,
        fullName: 'Other Person',
        phone: null,
        line1: '1 Elsewhere',
        line2: null,
        city: 'Nairobi',
        region: null,
        postalCode: null,
        country: 'KE',
      });

      const response = await app.request(`/api/account/addresses/${other.id}`, {
        method: 'PATCH',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({city: 'Mombasa'}),
      });

      expect(response.status).toBe(404);
    });

    it('reports the loyalty account', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/loyalty', {headers: {cookie: cookies}});

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.tier.name).toBe('SALIA Member');
      expect(body.points_balance).toBe(0);
      expect(body.next_tier.code).toBe('gold');
    });
  });

  describe('health', () => {
    it('reports that the service is up', async () => {
      const response = await app.request('/api/health');
      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.status).toBe('ok');
      expect(body.service).toBe('salia-api');
    });
  });

  describe('enquiries', () => {
    const validEnquiry = {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      country: 'KE',
      message: 'I would like to know about the Mount Kenya lot.',
      consent: true,
    };

    it('accepts a guest enquiry', async () => {
      const response = await app.request('/api/enquiries', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({...validEnquiry, selection: 'mount-kenya / mount-kenya-200g × 2'}),
      });

      expect(response.status).toBe(201);
      expect(store.enquiries).toHaveLength(1);
      expect(store.enquiries[0]?.email).toBe('ada@example.com');
      expect(store.enquiries[0]?.userId).toBeNull();
      expect(store.enquiries[0]?.selection).toBe('mount-kenya / mount-kenya-200g × 2');
    });

    it('maps the form label onto the enquiry type', async () => {
      const response = await app.request('/api/enquiries', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({...validEnquiry, enquiry_type: 'Wholesale enquiry'}),
      });

      expect(response.status).toBe(201);
      expect(store.enquiries[0]?.enquiryType).toBe('WHOLESALE');
    });

    it('links an enquiry to the signed-in account', async () => {
      const signIn = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'token-1'}),
      });

      const response = await app.request('/api/enquiries', {
        method: 'POST',
        headers: {'content-type': 'application/json', cookie: cookiePair(signIn)},
        body: JSON.stringify(validEnquiry),
      });

      expect(response.status).toBe(201);
      expect(store.enquiries[0]?.userId).toBe(store.users[0]?.id);
    });

    it('refuses an enquiry without consent', async () => {
      const response = await app.request('/api/enquiries', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({...validEnquiry, consent: false}),
      });

      expect(response.status).toBe(400);
      expect((await readJson(response)).error.code).toBe('validation_failed');
      expect(store.enquiries).toHaveLength(0);
    });

    it('refuses a honeypot submission', async () => {
      const response = await app.request('/api/enquiries', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({...validEnquiry, 'bot-field': 'https://spam.example.net'}),
      });

      expect(response.status).toBe(400);
      expect(store.enquiries).toHaveLength(0);
    });

    it('accepts a green-coffee enquiry', async () => {
      const response = await app.request('/api/enquiries/green-coffee', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          company: 'Roasters Ltd',
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          country: 'KE',
          phone: '+254700000000',
          request_type: 'Quotation',
          species: 'Arabica',
          variety: 'SL28',
          grade: 'AA',
          processing: 'Washed',
          lot_known: 'yes',
          lot: 'LOT-42',
          quantity: 1200,
          terms: 'FOB',
          message: 'Please quote one container.',
          consent: true,
        }),
      });

      expect(response.status).toBe(201);
      expect(store.greenEnquiries).toHaveLength(1);
      expect(store.greenEnquiries[0]?.lotKnown).toBe(true);
      expect(store.greenEnquiries[0]?.quantity).toBe(1200);
    });

    it('refuses a Robusta request for an Arabica cultivar', async () => {
      const response = await app.request('/api/enquiries/green-coffee', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          company: 'Roasters Ltd',
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          country: 'KE',
          request_type: 'Quotation',
          species: 'Robusta',
          variety: 'SL28',
          grade: 'Screen 18',
          processing: 'Washed',
          lot_known: 'no',
          quantity: 500,
          terms: 'FOB',
          message: 'Please quote.',
          consent: true,
        }),
      });

      expect(response.status).toBe(400);
      const body = await readJson(response);
      expect(body.error.code).toBe('validation_failed');
      expect(body.error.details.some((detail: any) => detail.path === 'variety')).toBe(true);
      expect(store.greenEnquiries).toHaveLength(0);
    });

    it('refuses a grade that does not match the species', async () => {
      const response = await app.request('/api/enquiries/green-coffee', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          company: 'Roasters Ltd',
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          country: 'KE',
          request_type: 'Quotation',
          species: 'Robusta',
          grade: 'AA',
          processing: 'Washed',
          lot_known: 'no',
          quantity: 500,
          terms: 'FOB',
          message: 'Please quote.',
          consent: true,
        }),
      });

      expect(response.status).toBe(400);
      expect(store.greenEnquiries).toHaveLength(0);
    });
  });

  describe('saved selection', () => {
    async function signIn(): Promise<string> {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'token-1'}),
      });
      return cookiePair(response);
    }

    it('starts with an empty bag', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/cart', {headers: {cookie: cookies}});

      expect(response.status).toBe(200);
      expect((await readJson(response)).items).toEqual([]);
    });

    it('saves the bag and reads it back', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/cart', {
        method: 'PUT',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({
          items: [
            {product: 'mount-kenya', variant: 'mount-kenya-200g', quantity: 2},
            {product: 'classic-espresso-drip', variant: 'classic-espresso-drip-12g', quantity: 1},
          ],
        }),
      });

      expect(response.status).toBe(200);
      expect((await readJson(response)).items).toHaveLength(2);

      const read = await app.request('/api/account/cart', {headers: {cookie: cookies}});
      const body = await readJson(read);
      expect(body.items[0]).toEqual({product: 'mount-kenya', variant: 'mount-kenya-200g', quantity: 2});
    });

    it('replaces the bag rather than adding to it', async () => {
      const cookies = await signIn();
      const body = JSON.stringify({items: [{product: 'mount-kenya', variant: 'mount-kenya-200g', quantity: 2}]});

      await app.request('/api/account/cart', {
        method: 'PUT',
        headers: {'content-type': 'application/json', cookie: cookies},
        body,
      });
      const response = await app.request('/api/account/cart', {
        method: 'PUT',
        headers: {'content-type': 'application/json', cookie: cookies},
        body,
      });

      expect(response.status).toBe(200);
      expect((await readJson(response)).items).toHaveLength(1);
    });

    it('merges duplicate lines for the same packaging version', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/cart', {
        method: 'PUT',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({
          items: [
            {product: 'mount-kenya', variant: 'mount-kenya-200g', quantity: 2},
            {product: 'mount-kenya', variant: 'mount-kenya-200g', quantity: 3},
          ],
        }),
      });

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.items).toHaveLength(1);
      expect(body.items[0].quantity).toBe(5);
    });

    it('refuses a quantity outside the allowed range', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/cart', {
        method: 'PUT',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({items: [{product: 'mount-kenya', variant: 'mount-kenya-200g', quantity: 0}]}),
      });

      expect(response.status).toBe(400);
      expect((await readJson(response)).error.code).toBe('validation_failed');
    });

    it('refuses the bag to an anonymous caller', async () => {
      const response = await app.request('/api/account/cart');
      expect(response.status).toBe(401);
    });
  });

  describe('wishlist', () => {
    async function signIn(): Promise<string> {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'token-1'}),
      });
      return cookiePair(response);
    }

    it('saves and removes a coffee', async () => {
      const cookies = await signIn();

      const added = await app.request('/api/account/wishlist', {
        method: 'POST',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({product_id: 'mount-kenya'}),
      });
      expect(added.status).toBe(201);
      expect((await readJson(added)).product_ids).toEqual(['mount-kenya']);

      const removed = await app.request('/api/account/wishlist/mount-kenya', {
        method: 'DELETE',
        headers: {cookie: cookies},
      });
      expect(removed.status).toBe(200);
      expect((await readJson(removed)).product_ids).toEqual([]);
    });

    it('is not duplicated when the same coffee is saved twice', async () => {
      const cookies = await signIn();

      for (let attempt = 0; attempt < 2; attempt += 1) {
        await app.request('/api/account/wishlist', {
          method: 'POST',
          headers: {'content-type': 'application/json', cookie: cookies},
          body: JSON.stringify({product_id: 'mount-kenya'}),
        });
      }

      const response = await app.request('/api/account/wishlist', {headers: {cookie: cookies}});
      expect((await readJson(response)).product_ids).toEqual(['mount-kenya']);
    });
  });

  describe('preferences', () => {
    async function signIn(): Promise<string> {
      const response = await app.request('/api/auth/session', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({idToken: 'token-1'}),
      });
      return cookiePair(response);
    }

    it('has no preferences until one is saved', async () => {
      const cookies = await signIn();
      const response = await app.request('/api/account/preferences', {headers: {cookie: cookies}});

      expect(response.status).toBe(200);
      expect((await readJson(response)).preferences).toBeNull();
    });

    it('saves and replaces the preferences', async () => {
      const cookies = await signIn();

      const saved = await app.request('/api/account/preferences', {
        method: 'PUT',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({country: 'KE', currency: 'USD', language: 'en'}),
      });
      expect(saved.status).toBe(200);
      expect((await readJson(saved)).preferences.country).toBe('KE');

      await app.request('/api/account/preferences', {
        method: 'PUT',
        headers: {'content-type': 'application/json', cookie: cookies},
        body: JSON.stringify({country: 'DE', currency: 'EUR', language: 'en'}),
      });

      const response = await app.request('/api/account/preferences', {headers: {cookie: cookies}});
      const body = await readJson(response);
      expect(body.preferences.country).toBe('DE');
      expect(body.preferences.currency).toBe('EUR');
      expect(store.preferences).toHaveLength(1);
    });
  });
});
