import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {jwtVerify} from 'jose';
import {createApp} from '../src/app.js';
import {safeFileName} from '../src/lib/storage.js';
import {FakeStore} from './helpers/fake-store.js';
import {fakeFirebase, googleToken, testConfig} from './helpers/env.js';

/**
 * The Supabase features: file attachments and live updates.
 *
 * Both talk to Supabase over HTTP, so the network is stubbed. The rules the
 * API enforces around them — who may attach what, and what the Realtime
 * token says — are the parts worth pinning down.
 */

const SUPABASE_URL = 'https://project.supabase.co';
const SERVICE_ROLE_KEY = 'service-role-key';
const JWT_SECRET = 'a-supabase-jwt-secret-long-enough-for-the-test';

function supabaseConfig() {
  return {
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_JWT_SECRET: JWT_SECRET,
  };
}

function cookiePair(response: Response): string {
  return response.headers
    .getSetCookie()
    .map(entry => entry.split(';')[0])
    .join('; ');
}

async function readJson(response: Response): Promise<any> {
  return (await response.json()) as any;
}

describe('Supabase features', () => {
  let store: FakeStore;
  let app: ReturnType<typeof createApp>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    store = new FakeStore();
    app = createApp({
      config: testConfig(supabaseConfig()),
      store,
      firebase: fakeFirebase({'token-1': googleToken()}),
    });

    fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const href = String(url);
      if (href.includes('/object/upload/sign/')) {
        const path = decodeURIComponent(href.split('/object/upload/sign/')[1]?.split('?')[0] ?? '');
        return new Response(JSON.stringify({signedUrl: 'https://storage.example/upload', token: 'tok', path}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      if (href.includes('/object/sign/')) {
        return new Response(JSON.stringify({signedURL: 'https://storage.example/download'}), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      return new Response(JSON.stringify({message: 'not found'}), {status: 404});
    });

    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function signIn(): Promise<string> {
    const response = await app.request('/api/auth/session', {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({idToken: 'token-1'}),
    });
    return cookiePair(response);
  }

  async function guestEnquiry() {
    return store.createEnquiry({
      userId: null,
      name: 'Grace Hopper',
      email: 'grace@example.com',
      country: 'KE',
      phone: null,
      company: null,
      message: 'Tell me about the Kenya lot.',
      selection: null,
      enquiryType: 'CUSTOMER',
      consent: true,
    });
  }

  describe('POST /api/uploads/sign', () => {
    it('gives a guest a signed upload URL for their own enquiry', async () => {
      const enquiry = await guestEnquiry();

      const response = await app.request('/api/uploads/sign', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          enquiry_id: enquiry.id,
          email: 'grace@example.com',
          file_name: 'lot-sheet.pdf',
          content_type: 'application/pdf',
          size: 2048,
        }),
      });

      expect(response.status).toBe(201);
      const body = await readJson(response);
      expect(body.upload.url).toBe('https://storage.example/upload');
      expect(body.upload.path.startsWith(`enquiries/${enquiry.id}/`)).toBe(true);
      expect(body.upload.path.endsWith('-lot-sheet.pdf')).toBe(true);
    });

    it('refuses a guest who cannot prove the enquiry is theirs', async () => {
      const enquiry = await guestEnquiry();

      const response = await app.request('/api/uploads/sign', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          enquiry_id: enquiry.id,
          email: 'someone-else@example.com',
          file_name: 'lot-sheet.pdf',
          content_type: 'application/pdf',
          size: 2048,
        }),
      });

      expect(response.status).toBe(401);
      expect((await readJson(response)).error.code).toBe('unauthenticated');
    });

    it('refuses a file type the bucket does not accept', async () => {
      const enquiry = await guestEnquiry();

      const response = await app.request('/api/uploads/sign', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          enquiry_id: enquiry.id,
          email: 'grace@example.com',
          file_name: 'program.exe',
          content_type: 'application/octet-stream',
          size: 2048,
        }),
      });

      expect(response.status).toBe(400);
      expect((await readJson(response)).error.code).toBe('validation_failed');
    });

    it('refuses a file whose name does not match its type', async () => {
      const enquiry = await guestEnquiry();

      const response = await app.request('/api/uploads/sign', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          enquiry_id: enquiry.id,
          email: 'grace@example.com',
          file_name: 'sheet.png',
          content_type: 'application/pdf',
          size: 2048,
        }),
      });

      expect(response.status).toBe(400);
    });

    it('refuses a file that is too large', async () => {
      const enquiry = await guestEnquiry();

      const response = await app.request('/api/uploads/sign', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          enquiry_id: enquiry.id,
          email: 'grace@example.com',
          file_name: 'huge.pdf',
          content_type: 'application/pdf',
          size: 20 * 1024 * 1024,
        }),
      });

      expect(response.status).toBe(400);
    });

    it('refuses an enquiry that does not exist', async () => {
      const response = await app.request('/api/uploads/sign', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          enquiry_id: '00000000-0000-4000-8000-000000000000',
          email: 'grace@example.com',
          file_name: 'lot-sheet.pdf',
          content_type: 'application/pdf',
          size: 2048,
        }),
      });

      expect(response.status).toBe(404);
    });
  });

  describe('POST /api/uploads/confirm', () => {
    it('records the attachment', async () => {
      const enquiry = await guestEnquiry();
      const path = `enquiries/${enquiry.id}/abc-lot-sheet.pdf`;

      const response = await app.request('/api/uploads/confirm', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          enquiry_id: enquiry.id,
          email: 'grace@example.com',
          path,
          file_name: 'lot-sheet.pdf',
          content_type: 'application/pdf',
          size: 2048,
        }),
      });

      expect(response.status).toBe(201);
      expect(store.attachments).toHaveLength(1);
      expect(store.attachments[0]?.objectPath).toBe(path);
      expect(store.attachments[0]?.enquiryId).toBe(enquiry.id);
    });

    it('refuses a path that belongs to another enquiry', async () => {
      const enquiry = await guestEnquiry();

      const response = await app.request('/api/uploads/confirm', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          enquiry_id: enquiry.id,
          email: 'grace@example.com',
          path: 'enquiries/11111111-1111-4111-8111-111111111111/abc-lot-sheet.pdf',
          file_name: 'lot-sheet.pdf',
          content_type: 'application/pdf',
          size: 2048,
        }),
      });

      expect(response.status).toBe(403);
      expect(store.attachments).toHaveLength(0);
    });
  });

  describe('GET /api/uploads/:id/url', () => {
    it('gives the owner a short-lived download URL', async () => {
      const enquiry = await guestEnquiry();
      const attachment = await store.createEnquiryAttachment({
        enquiryId: enquiry.id,
        greenCoffeeEnquiryId: null,
        objectPath: `enquiries/${enquiry.id}/abc-lot-sheet.pdf`,
        fileName: 'lot-sheet.pdf',
        contentType: 'application/pdf',
        byteSize: 2048,
        uploadedBy: null,
      });

      const response = await app.request(`/api/uploads/${attachment.id}/url?email=grace%40example.com`, {
        headers: {'content-type': 'application/json'},
      });

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.url).toBe('https://storage.example/download');
      expect(body.expires_in).toBe(60);
    });

    it('refuses an attachment that does not exist', async () => {
      const response = await app.request('/api/uploads/00000000-0000-4000-8000-000000000000/url');
      expect(response.status).toBe(404);
    });
  });

  describe('POST /api/realtime/token', () => {
    it('signs a token that names the customer', async () => {
      const cookies = await signIn();

      const response = await app.request('/api/realtime/token', {
        method: 'POST',
        headers: {'content-type': 'application/json', cookie: cookies},
      });

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.realtime.url).toBe(SUPABASE_URL);

      const verified = await jwtVerify(body.realtime.token, new TextEncoder().encode(JWT_SECRET), {
        issuer: `${SUPABASE_URL}/auth/v1`,
        audience: 'authenticated',
      });
      expect(verified.payload.role).toBe('authenticated');
      expect(verified.payload.app_user_id).toBe(store.users[0]?.id);
      expect(verified.payload.sub).toBe(store.users[0]?.id);
    });

    it('refuses a caller with no session', async () => {
      const response = await app.request('/api/realtime/token', {method: 'POST'});
      expect(response.status).toBe(401);
    });

    it('refuses when the project is not configured', async () => {
      const plain = createApp({
        config: testConfig(),
        store,
        firebase: fakeFirebase({'token-1': googleToken()}),
      });

      const response = await plain.request('/api/realtime/token', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({}),
      });

      expect(response.status).toBe(401);
    });
  });

  describe('safeFileName', () => {
    it('strips the path and the characters a URL cannot carry', () => {
      expect(safeFileName('../../etc/passwd')).toBe('passwd');
      expect(safeFileName('lot sheet (1).pdf')).toBe('lot-sheet-1.pdf');
      expect(safeFileName('')).toBe('file');
    });
  });
});
