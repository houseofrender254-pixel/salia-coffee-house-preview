import {beforeEach, describe, expect, it} from 'vitest';
import {createApp} from '../src/app.js';
import {createRecordingMailer} from '../src/lib/mail.js';
import {FakeStore} from './helpers/fake-store.js';
import {fakeFirebase, googleToken, testConfig} from './helpers/env.js';

const ORIGIN = 'https://site.example.com';

async function readJson(response: Response): Promise<any> {
  return (await response.json()) as any;
}

/** The token out of the email the API sent. */
function tokenFrom(messages: {text: string}[]): string {
  const match = /sign_in_token=([A-Za-z0-9_-]+)/.exec(messages[0]?.text ?? '');
  if (!match) throw new Error('the email did not carry a sign-in token');
  return match[1]!;
}

describe('sign-in by email link', () => {
  let store: FakeStore;
  let mailer: ReturnType<typeof createRecordingMailer>;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    store = new FakeStore();
    mailer = createRecordingMailer();
    app = createApp({
      config: testConfig(),
      store,
      firebase: fakeFirebase({'token-1': googleToken()}),
      mailer,
    });
  });

  async function requestLink(email = 'ada@example.com'): Promise<Response> {
    return app.request('/api/auth/email-link', {
      method: 'POST',
      headers: {'content-type': 'application/json', origin: ORIGIN},
      body: JSON.stringify({email}),
    });
  }

  async function redeem(token: string, target = app): Promise<Response> {
    return target.request('/api/auth/email-link/redeem', {
      method: 'POST',
      headers: {'content-type': 'application/json', origin: ORIGIN},
      body: JSON.stringify({token}),
    });
  }

  it('emails a link and stores only its hash', async () => {
    const response = await requestLink();

    expect(response.status).toBe(202);
    expect(mailer.messages).toHaveLength(1);
    expect(mailer.messages[0]!.to).toBe('ada@example.com');

    const token = tokenFrom(mailer.messages);
    const stored = store.signInLinks[0]!;

    // The raw token is never written down.
    expect(stored.tokenHash).not.toBe(token);
    expect(stored.tokenHash).toHaveLength(64);
    expect(stored.emailNormalized).toBe('ada@example.com');
    expect(stored.usedAt).toBeNull();
  });

  it('creates the account and starts a session when the link is used', async () => {
    await requestLink();
    const response = await redeem(tokenFrom(mailer.messages));

    expect(response.status).toBe(200);
    const body = await readJson(response);
    expect(body.user.email).toBe('ada@example.com');
    expect(body.user.email_verified).toBe(true);
    expect(body.user.providers).toEqual(['EMAIL_LINK']);

    expect(store.users).toHaveLength(1);
    expect(store.identities[0]!.provider).toBe('EMAIL_LINK');
    expect(store.identities[0]!.providerUid).toBe('ada@example.com');

    const cookies = response.headers.getSetCookie();
    expect(cookies.some(entry => entry.startsWith('salia_at='))).toBe(true);
    expect(cookies.some(entry => entry.startsWith('salia_rt='))).toBe(true);
  });

  it('lets a link be used only once', async () => {
    await requestLink();
    const token = tokenFrom(mailer.messages);

    expect((await redeem(token)).status).toBe(200);

    const second = await redeem(token);
    expect(second.status).toBe(401);
    expect((await readJson(second)).error.code).toBe('invalid_token');
    expect(store.users).toHaveLength(1);
  });

  it('refuses a link that has expired', async () => {
    const start = new Date('2026-01-01T10:00:00Z');
    const early = createApp({
      config: testConfig(),
      store,
      firebase: fakeFirebase({}),
      mailer,
      now: () => start,
    });

    await early.request('/api/auth/email-link', {
      method: 'POST',
      headers: {'content-type': 'application/json', origin: ORIGIN},
      body: JSON.stringify({email: 'ada@example.com'}),
    });

    const later = createApp({
      config: testConfig(),
      store,
      firebase: fakeFirebase({}),
      mailer,
      now: () => new Date(start.getTime() + 3600 * 1000),
    });

    const response = await redeem(tokenFrom(mailer.messages), later);
    expect(response.status).toBe(401);
    expect(store.users).toHaveLength(0);
  });

  it('attaches to an account that already exists for the address', async () => {
    // The customer signed up with Google first.
    await app.request('/api/auth/session', {
      method: 'POST',
      headers: {'content-type': 'application/json', origin: ORIGIN},
      body: JSON.stringify({idToken: 'token-1'}),
    });
    expect(store.users).toHaveLength(1);
    const googleUserId = store.users[0]!.id;

    await requestLink('ada@example.com');
    const response = await redeem(tokenFrom(mailer.messages));

    expect(response.status).toBe(200);
    // One account, now with two identities.
    expect(store.users).toHaveLength(1);
    expect(store.users[0]!.id).toBe(googleUserId);
    expect(store.identities.map(entry => entry.provider).sort()).toEqual(['EMAIL_LINK', 'GOOGLE']);
  });

  it('refuses to send a link when no mail provider is configured', async () => {
    const withoutMail = createApp({
      config: testConfig(),
      store,
      firebase: fakeFirebase({}),
      mailer: null,
    });

    const response = await withoutMail.request('/api/auth/email-link', {
      method: 'POST',
      headers: {'content-type': 'application/json', origin: ORIGIN},
      body: JSON.stringify({email: 'ada@example.com'}),
    });

    expect(response.status).toBe(503);
    expect(store.signInLinks).toHaveLength(0);
  });
});
