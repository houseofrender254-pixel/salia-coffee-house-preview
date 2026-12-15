import {beforeEach, describe, expect, it} from 'vitest';
import {createApp} from '../src/app.js';
import {createRecordingMailer} from '../src/lib/mail.js';
import {hashPassword, verifyPassword, passwordProblem} from '../src/lib/password.js';
import {FakeStore} from './helpers/fake-store.js';
import {fakeFirebase, testConfig} from './helpers/env.js';

const ORIGIN = 'https://site.example.com';
const PASSWORD = 'a-long-enough-password';

async function readJson(response: Response): Promise<any> {
  return (await response.json()) as any;
}

/** The reset link out of the email the API sent. */
function tokenFrom(messages: {text: string}[]): string {
  const match = /reset_password=([A-Za-z0-9_-]+)/.exec(messages[0]?.text ?? '');
  if (!match) throw new Error('the email did not carry a reset token');
  return match[1]!;
}

/** The six-digit code out of the email the API sent. */
function codeFrom(messages: {text: string}[]): string {
  const match = /sign-in code is (\d{6})/.exec(messages[0]?.text ?? '');
  if (!match) throw new Error('the email did not carry a code');
  return match[1]!;
}

describe('passwords', () => {
  let store: FakeStore;
  let mailer: ReturnType<typeof createRecordingMailer>;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    store = new FakeStore();
    mailer = createRecordingMailer();
    app = createApp({
      config: testConfig(),
      store,
      firebase: fakeFirebase({}),
      mailer,
    });
  });

  function post(path: string, body: unknown) {
    return app.request(path, {
      method: 'POST',
      headers: {'content-type': 'application/json', origin: ORIGIN},
      body: JSON.stringify(body),
    });
  }

  describe('the hash', () => {
    it('never stores the password itself', async () => {
      const hash = await hashPassword(PASSWORD);
      expect(hash).not.toContain(PASSWORD);
      expect(hash.startsWith('scrypt$')).toBe(true);
    });

    it('checks the right password and refuses the wrong one', async () => {
      const hash = await hashPassword(PASSWORD);
      expect(await verifyPassword(PASSWORD, hash)).toBe(true);
      expect(await verifyPassword('something-else-entirely', hash)).toBe(false);
      expect(await verifyPassword(PASSWORD, 'nonsense')).toBe(false);
    });

    it('rejects a password that is too short', () => {
      expect(passwordProblem('short')).toContain('12');
      expect(passwordProblem(PASSWORD)).toBeNull();
    });
  });

  describe('signing up', () => {
    it('creates the account and starts a session', async () => {
      const response = await post('/api/auth/password/sign-up', {email: 'ada@example.com', password: PASSWORD});

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.user.email).toBe('ada@example.com');
      expect(body.user.providers).toEqual(['PASSWORD']);

      // The password is a hash, and it is not the password.
      const credential = store.passwordCredentials[0]!;
      expect(credential.passwordHash).not.toContain(PASSWORD);
      expect(await verifyPassword(PASSWORD, credential.passwordHash)).toBe(true);
    });

    it('refuses a second account for the same address', async () => {
      await post('/api/auth/password/sign-up', {email: 'ada@example.com', password: PASSWORD});
      const second = await post('/api/auth/password/sign-up', {email: 'ada@example.com', password: PASSWORD});

      expect(second.status).toBe(409);
      expect(store.users).toHaveLength(1);
    });

    it('refuses a password that is too short', async () => {
      const response = await post('/api/auth/password/sign-up', {email: 'ada@example.com', password: 'short'});
      expect(response.status).toBe(400);
      expect(store.users).toHaveLength(0);
    });
  });

  describe('signing in', () => {
    beforeEach(async () => {
      await post('/api/auth/password/sign-up', {email: 'ada@example.com', password: PASSWORD});
    });

    it('signs in with the right password', async () => {
      const response = await post('/api/auth/password/sign-in', {email: 'ada@example.com', password: PASSWORD});

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.user.email).toBe('ada@example.com');
      expect(response.headers.getSetCookie().some(entry => entry.startsWith('salia_at='))).toBe(true);
    });

    it('says the same thing whether the account or the password is wrong', async () => {
      const wrongPassword = await post('/api/auth/password/sign-in', {email: 'ada@example.com', password: 'not-the-password'});
      const wrongAccount = await post('/api/auth/password/sign-in', {email: 'nobody@example.com', password: PASSWORD});

      expect(wrongPassword.status).toBe(400);
      expect(wrongAccount.status).toBe(400);
      expect((await readJson(wrongPassword)).error.message).toBe((await readJson(wrongAccount)).error.message);
    });

    it('locks the account after too many wrong passwords', async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await post('/api/auth/password/sign-in', {email: 'ada@example.com', password: 'not-the-password'});
      }

      // The right password is now refused too, because the account is locked.
      const response = await post('/api/auth/password/sign-in', {email: 'ada@example.com', password: PASSWORD});
      expect(response.status).toBe(429);
      expect(store.passwordCredentials[0]!.lockedUntil).toBeTruthy();
    });
  });

  describe('resetting a password', () => {
    beforeEach(async () => {
      await post('/api/auth/password/sign-up', {email: 'ada@example.com', password: PASSWORD});
    });

    it('emails a reset link and sets the new password', async () => {
      const request = await post('/api/auth/password/reset-request', {email: 'ada@example.com'});
      expect(request.status).toBe(202);
      expect(mailer.messages).toHaveLength(1);

      const response = await post('/api/auth/password/reset', {
        token: tokenFrom(mailer.messages),
        password: 'a-different-password',
      });

      expect(response.status).toBe(200);
      const credential = store.passwordCredentials[0]!;
      expect(await verifyPassword('a-different-password', credential.passwordHash)).toBe(true);
      expect(await verifyPassword(PASSWORD, credential.passwordHash)).toBe(false);
    });

    it('lets a reset link be used only once', async () => {
      await post('/api/auth/password/reset-request', {email: 'ada@example.com'});
      const token = tokenFrom(mailer.messages);

      expect((await post('/api/auth/password/reset', {token, password: 'a-different-password'})).status).toBe(200);
      expect((await post('/api/auth/password/reset', {token, password: 'yet-another-password'})).status).toBe(401);
    });

    it('says nothing about an address that has no account', async () => {
      const response = await post('/api/auth/password/reset-request', {email: 'nobody@example.com'});
      expect(response.status).toBe(202);
      expect(mailer.messages).toHaveLength(0);
    });

    it('revokes the sessions that were open with the old password', async () => {
      await post('/api/auth/password/reset-request', {email: 'ada@example.com'});
      await post('/api/auth/password/reset', {token: tokenFrom(mailer.messages), password: 'a-different-password'});

      // The session opened before the reset is gone; the one opened by the
      // reset is the only one left.
      const active = store.sessions.filter(session => session.status === 'ACTIVE');
      expect(active).toHaveLength(1);
    });
  });

  describe('signing in with a code', () => {
    beforeEach(async () => {
      await post('/api/auth/password/sign-up', {email: 'ada@example.com', password: PASSWORD});
      mailer.messages.length = 0;
    });

    it('emails a code and signs the customer in with it', async () => {
      const request = await post('/api/auth/code/request', {email: 'ada@example.com'});
      expect(request.status).toBe(202);

      const response = await post('/api/auth/code/redeem', {
        email: 'ada@example.com',
        code: codeFrom(mailer.messages),
      });

      expect(response.status).toBe(200);
      const body = await readJson(response);
      expect(body.user.email).toBe('ada@example.com');
      expect(body.user.email_verified).toBe(true);
    });

    it('refuses a wrong code', async () => {
      await post('/api/auth/code/request', {email: 'ada@example.com'});
      const before = store.sessions.length;

      const response = await post('/api/auth/code/redeem', {email: 'ada@example.com', code: '000000'});

      expect(response.status).toBe(400);
      // No new session: the wrong code signed nobody in.
      expect(store.sessions).toHaveLength(before);
    });

    it('lets a code be used only once', async () => {
      await post('/api/auth/code/request', {email: 'ada@example.com'});
      const code = codeFrom(mailer.messages);

      expect((await post('/api/auth/code/redeem', {email: 'ada@example.com', code})).status).toBe(200);
      expect((await post('/api/auth/code/redeem', {email: 'ada@example.com', code})).status).toBe(400);
    });

    it('says nothing about an address that has no account', async () => {
      const response = await post('/api/auth/code/request', {email: 'nobody@example.com'});
      expect(response.status).toBe(202);
      expect(mailer.messages).toHaveLength(0);
    });

    it('never stores the code itself', async () => {
      await post('/api/auth/code/request', {email: 'ada@example.com'});
      const code = codeFrom(mailer.messages);
      expect(store.signInCodes[0]!.codeHash).not.toContain(code);
    });
  });

  describe('the admin account', () => {
    it('is the one address the deployment names', async () => {
      const admin = createApp({
        config: testConfig({ADMIN_EMAIL: 'saliacoffeehousebackend@gmail.com'}),
        store,
        firebase: fakeFirebase({}),
        mailer,
      });

      const response = await admin.request('/api/auth/password/sign-up', {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: ORIGIN},
        body: JSON.stringify({email: 'saliacoffeehousebackend@gmail.com', password: PASSWORD}),
      });

      expect(response.status).toBe(200);
      expect((await readJson(response)).user.role).toBe('ADMIN');
      expect(store.users[0]!.role).toBe('ADMIN');
    });

    it('leaves every other address a customer', async () => {
      const admin = createApp({
        config: testConfig({ADMIN_EMAIL: 'saliacoffeehousebackend@gmail.com'}),
        store,
        firebase: fakeFirebase({}),
        mailer,
      });

      await admin.request('/api/auth/password/sign-up', {
        method: 'POST',
        headers: {'content-type': 'application/json', origin: ORIGIN},
        body: JSON.stringify({email: 'someone@example.com', password: PASSWORD}),
      });

      expect(store.users[0]!.role).toBe('CUSTOMER');
    });
  });
});
