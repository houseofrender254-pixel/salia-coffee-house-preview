/**
 * The SALIA account page.
 *
 * Sign-in is handled by the API — a password, a sign-in link, or a code by
 * email — and the resulting SALIA session lives in an httpOnly cookie, so
 * this file never sees a token. Every call goes through the adapter in
 * `auth-client.js`.
 *
 * The module keeps the contract the rest of the site relies on:
 *   exports  accountPage, performAccountAction, profileForm, profileValues
 *   markup   .account-page, #account-content, #account-status,
 *            .account-tabs [data-auth] [data-method], #account-form,
 *            #link-form, #code-form, #code-redeem-form, #reset-request-form,
 *            #reset-form, #profile-form
 *   events   listens for `salia:render`
 */
import * as auth from './auth-client.js';
import {forget, reconcile} from './account-sync.js';

const state = {
  mode: 'login',
  /** How the customer signs in: a link, a code, or a password. */
  method: 'link',
  /** The page is asking for a password reset, rather than a sign-in. */
  reset: false,
  /** The reset token from the address bar, when the page was opened from one. */
  resetToken: '',
  /** A sign-in code has been emailed, so the page is waiting for it to be typed. */
  codeSent: false,
  /** The address the sign-in code was sent to. */
  codeEmail: '',
  user: null,
  profile: null,
  loyalty: null,
  status: '',
  busy: false,
  /** The sign-in methods the server accepts. Nothing is offered until it says. */
  providers: {google: false, apple: false, password: false, emailLink: false, code: false},
};

/** The site's root, so links work under the preview prefix and in production. */
function siteRoot() {
  if (typeof location === 'undefined') return '';
  const marker = '/salia-coffee-house-preview';
  return location.pathname.indexOf(marker) === 0 ? marker : '';
}

function link(path) {
  return `${siteRoot()}${path}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => {
    return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character];
  });
}

// ── exported contract ──────────────────────────────────────────────────────

/** The account page shell. The content is filled in once we know the session. */
export function accountPage() {
  return `<section class="account-page container">
    <p class="eyebrow">YOUR SALIA ACCOUNT</p>
    <h1>Log in to your account.</h1>
    <div id="account-content"></div>
    <p id="account-status" class="form-status" role="status" aria-live="polite">${escapeHtml(state.status)}</p>
  </section>`;
}

/**
 * Validate the profile fields.
 *
 * The limits match the server's schema; the server remains the authority.
 */
export function profileValues(values) {
  const profile = {};
  for (const [field, limit] of Object.entries({full_name: 160, company: 160, country: 100, phone: 50})) {
    const value = String(values[field] ?? '').trim();
    if (value.length > limit || (field === 'full_name' && !value)) {
      throw new Error('Enter valid profile details.');
    }
    profile[field] = value;
  }
  return profile;
}

/** The signed-in view of the profile form. */
export function profileForm(user) {
  const details = user?.userMetadata || {};
  const name = user?.full_name || user?.display_name || details.full_name || user?.name || '';
  return `<form id="profile-form">
    <h2>Your details</h2>
    <label>Full name<input name="full_name" autocomplete="name" maxlength="160" value="${escapeHtml(name)}" required></label>
    <label>Company<input name="company" autocomplete="organization" maxlength="160" value="${escapeHtml(user?.company || details.company || '')}"></label>
    <label>Country<input name="country" autocomplete="country-name" maxlength="100" value="${escapeHtml(user?.country || details.country || '')}"></label>
    <label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="50" value="${escapeHtml(user?.phone || details.phone || '')}"></label>
    <button class="button" type="submit">Save profile</button>
    <p class="small">These details belong to your account. No partner sharing is enabled. <a href="${link('/pages/privacy')}">Privacy policy</a></p>
  </form>`;
}

/**
 * Run an account action.
 *
 * The third argument is the adapter, so this stays testable with a fake.
 */
export async function performAccountAction(action, values, api = auth) {
  switch (action) {
    case 'signup':
      await api.signInWithPassword(values.email, values.password, {create: true});
      return 'Your account is ready.';
    case 'login':
      await api.signInWithPassword(values.email, values.password);
      return 'You are logged in.';
    case 'link':
      await api.sendEmailLink(values.email);
      return 'Check your email for a sign-in link.';
    case 'code':
      await api.requestSignInCode(values.email);
      return 'Check your email for your sign-in code.';
    case 'code-redeem':
      await api.redeemSignInCode(values.email, values.code);
      return 'You are logged in.';
    case 'reset-request':
      await api.requestPasswordReset(values.email);
      return 'If that address has an account, a reset link is on its way.';
    case 'reset':
      await api.resetPassword(values.token, values.password);
      return 'Your password has been changed.';
    case 'profile':
      await api.updateProfile(values);
      return 'Your profile has been saved.';
    case 'logout':
      await api.signOut();
      return 'You are logged out.';
    default:
      throw new Error('Unsupported account action.');
  }
}

// ── rendering ──────────────────────────────────────────────────────────────

function heading() {
  if (state.user) return 'Your account.';
  if (state.resetToken) return 'Choose a new password.';
  if (state.codeSent) return 'Enter your code.';
  if (state.reset) return 'Reset your password.';
  if (state.mode === 'signup') return 'Create your account.';
  return 'Log in to your account.';
}

/**
 * The way in: a link, a code, or a password.
 *
 * Only the methods the server offers are shown, so there is never a button
 * that cannot work.
 */
function methodPicker(chosen, {isSignup = false} = {}) {
  const {password, emailLink, code} = state.providers;
  const options = [];

  if (emailLink) {
    options.push({id: 'link', label: 'Email me a link'});
  }
  // A code is only useful for an account that already exists.
  if (code && !isSignup) {
    options.push({id: 'code', label: 'Email me a code'});
  }
  if (password) {
    options.push({id: 'password', label: 'Use a password'});
  }

  if (options.length < 2) return '';

  return `<div class="account-tabs" role="group" aria-label="How would you like to sign in?">
    ${options
      .map(
        option =>
          `<button type="button" data-method="${option.id}" aria-pressed="${option.id === chosen}">${option.label}</button>`,
      )
      .join('\n    ')}
  </div>`;
}

/** The form for the chosen method. */
function methodForm(method) {
  const isSignup = state.mode === 'signup';
  const {password, emailLink, code} = state.providers;

  if (method === 'link' && emailLink) {
    return `<form id="link-form">
      <label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
      <button class="button" type="submit">Email me a sign-in link</button>
      <p class="small">We will email you a link that signs you in. It works once.</p>
    </form>`;
  }

  if (method === 'code' && code) {
    return `<form id="code-form">
      <label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
      <button class="button" type="submit">Email me a sign-in code</button>
      <p class="small">We will email you a six-digit code to type here instead of your password. Codes are only sent to an address that already has an account — use the link the first time.</p>
    </form>`;
  }

  if (password) {
    return `<form id="account-form">
      ${isSignup ? '<label>Full name<input name="full_name" autocomplete="name" maxlength="160" required></label>' : ''}
      <label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
      <label>Password<input type="password" name="password" autocomplete="${isSignup ? 'new-password' : 'current-password'}" minlength="12" maxlength="128" required></label>
      ${isSignup ? '<p class="small">Use at least 12 characters.</p>' : ''}
      <button class="button" type="submit">${isSignup ? 'Create account' : 'Log in'}</button>
    </form>`;
  }

  return '';
}

function signedOutMarkup() {
  const isSignup = state.mode === 'signup';
  const {password, emailLink, code} = state.providers;

  const anyMethod = password || emailLink || code;
  if (!anyMethod) {
    return `<p>Account sign-in is not available yet. Please contact SALIA.</p>`;
  }

  // The page was opened from a reset link: all it can do is set a password.
  if (state.resetToken) {
    return `<form id="reset-form">
      <input type="hidden" name="token" value="${escapeHtml(state.resetToken)}">
      <label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
      <p class="small">Use at least 12 characters.</p>
      <button class="button" type="submit">Choose this password</button>
    </form>
    <p class="small"><a href="${link('/pages/privacy')}">Privacy policy</a></p>`;
  }

  // A code is on its way: all that is left is to type it in.
  if (state.codeSent) {
    return `<form id="code-redeem-form">
      <p>We emailed a six-digit code to <strong>${escapeHtml(state.codeEmail)}</strong>.</p>
      <input type="hidden" name="email" value="${escapeHtml(state.codeEmail)}">
      <label>Sign-in code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <button class="button" type="submit">Sign in</button>
    </form>
    <p class="small"><button class="text-link" type="button" data-auth="code-again">Email me another code</button></p>
    <p class="small"><button class="text-link" type="button" data-auth="login">Back to signing in</button></p>`;
  }

  // The customer asked to reset their password.
  if (state.reset) {
    return `<form id="reset-request-form">
      <label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
      <button class="button" type="submit">Email me a reset link</button>
      <p class="small">We will email you a link that lets you choose a new password.</p>
    </form>
    <p class="small"><button class="text-link" type="button" data-auth="login">Back to signing in</button></p>
    <p class="small"><a href="${link('/pages/privacy')}">Privacy policy</a></p>`;
  }

  // A code needs an account, so it is not offered when creating one.
  const wanted = state.method === 'code' && isSignup ? 'link' : state.method;
  const method = password || emailLink || code ? wanted : 'link';

  return `<div class="account-tabs" aria-label="Account options">
      <button type="button" data-auth="login" aria-pressed="${!isSignup}">Log in</button>
      <button type="button" data-auth="signup" aria-pressed="${isSignup}">Create account</button>
    </div>
    ${methodPicker(method, {isSignup})}
    ${methodForm(method)}
    ${password && !isSignup ? '<p class="small"><button class="text-link" type="button" data-auth="reset">Forgotten your password?</button></p>' : ''}
    <p class="small"><a href="${link('/pages/privacy')}">Privacy policy</a></p>`;
}

function loyaltyMarkup() {
  if (!state.loyalty) return '';
  const tier = state.loyalty.tier;
  return `<div class="loyalty-summary">
    <p class="eyebrow">SALIA REWARDS</p>
    <p>${escapeHtml(tier?.name || 'SALIA Member')} · ${state.loyalty.points_balance || 0} points</p>
  </div>`;
}

function signedInMarkup() {
  const user = state.user;
  return `<p class="lead">${escapeHtml(user?.full_name || user?.display_name || user?.email || 'Welcome back.')}</p>
    <p>${escapeHtml(user?.email || '')}</p>
    <p>Your account is active. Online ordering and order history are not available yet.</p>
    ${loyaltyMarkup()}
    ${profileForm(user)}
    <p><a class="text-link" href="${link('/collections/all')}">Explore the coffees ↗</a></p>
    <button type="button" class="button" data-auth="logout">Log out</button>`;
}

function fill() {
  const title = document.querySelector('.account-page h1');
  if (title) title.textContent = heading();

  const content = document.querySelector('#account-content');
  if (!content) return;

  content.innerHTML = state.user ? signedInMarkup() : signedOutMarkup();
  setStatus(state.status);
}

function setStatus(message) {
  state.status = message || '';
  const element = document.querySelector('#account-status');
  if (element) element.textContent = state.status;
}

/** Load the current session and redraw. */
async function render() {
  if (!document.querySelector('#account-content')) return;
  try {
    const session = await auth.getSession();
    state.user = session?.user || null;
    state.profile = session?.profile || null;
    state.loyalty = session?.loyalty || null;
  } catch {
    state.user = null;
  }
  if (!state.user) {
    // The page only offers what the server accepts.
    state.providers = await auth.getProviders();
  }
  fill();
}

/**
 * Finish what the customer came here to do.
 *
 * Two things can arrive in the address bar: a sign-in link, which signs them
 * in, and a reset link, which opens the form for choosing a new password.
 */
async function completePendingSignIn() {
  if (!document.querySelector('#account-content')) return;

  const resetToken = auth.resetToken();
  if (resetToken) {
    state.resetToken = resetToken;
    state.reset = false;
    fill();
    return;
  }

  try {
    const fromLink = await auth.completeEmailLink();
    if (fromLink) {
      setStatus('Welcome to SALIA.');
      await render();
    }
  } catch (error) {
    setStatus(error?.message || 'That sign-in link is invalid or has expired. Please request a new one.');
  }
}

// ── events ─────────────────────────────────────────────────────────────────

function setBusy(busy) {
  state.busy = busy;
  const button = document.querySelector('#account-content button[type="submit"]');
  if (button) button.disabled = busy;
}

async function run(action, values) {
  if (state.busy) return;
  setBusy(true);
  setStatus('Please wait…');
  try {
    const message = await performAccountAction(action, values, auth);
    if (action === 'logout') {
      // The remembered session is no longer true.
      forget();
      state.user = null;
      state.mode = 'login';
      state.codeSent = false;
      fill();
      setStatus(message);
      return;
    }
    if (action === 'code') {
      // Nothing has changed in the session yet: the code still has to be typed in.
      state.codeEmail = values.email;
      state.codeSent = true;
      fill();
      setStatus(message);
      return;
    }
    // The session may have just changed — ask again, and let the account
    // hand over whatever it holds.
    state.codeSent = false;
    forget();
    await reconcile();
    await render();
    setStatus(message);
  } catch (error) {
    if (error?.code === 'popup_closed') {
      setStatus('');
      return;
    }
    setStatus(error?.message || 'The request could not be completed. Please try again.');
  } finally {
    setBusy(false);
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('salia:render', () => {
    render();
    completePendingSignIn();
  });

  document.addEventListener('click', async event => {
    const trigger = event.target.closest('[data-auth], [data-method]');
    if (!trigger || state.busy) return;

    const method = trigger.dataset.method;
    if (method) {
      state.method = method;
      state.codeSent = false;
      setStatus('');
      fill();
      return;
    }

    const action = trigger.dataset.auth;
    if (!action) return;

    if (action === 'logout') {
      await run('logout', {});
      return;
    }
    if (action === 'code-again') {
      state.method = 'code';
      state.codeSent = false;
      setStatus('');
      fill();
      return;
    }
    if (action === 'reset') {
      state.reset = true;
      state.codeSent = false;
      setStatus('');
      fill();
      return;
    }
    if (action === 'login' || action === 'signup') {
      state.mode = action;
      state.reset = false;
      state.codeSent = false;
      setStatus('');
      fill();
    }
  });

  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!['account-form', 'profile-form', 'link-form', 'code-form', 'code-redeem-form', 'reset-form', 'reset-request-form'].includes(form.id)) {
      return;
    }
    event.preventDefault();
    if (state.busy || !form.reportValidity()) return;

    const values = Object.fromEntries(new FormData(form));

    if (form.id === 'profile-form') {
      let profile;
      try {
        profile = profileValues(values);
      } catch (error) {
        setStatus(error.message);
        return;
      }
      await run('profile', profile);
      return;
    }

    if (form.id === 'link-form') {
      await run('link', values);
      return;
    }

    if (form.id === 'code-form') {
      await run('code', values);
      return;
    }

    if (form.id === 'code-redeem-form') {
      await run('code-redeem', values);
      return;
    }

    if (form.id === 'reset-request-form') {
      await run('reset-request', values);
      return;
    }

    if (form.id === 'reset-form') {
      await run('reset', values);
      return;
    }

    if (state.mode === 'signup') {
      let profile;
      try {
        profile = profileValues(values);
      } catch (error) {
        setStatus(error.message);
        return;
      }
      await run('signup', {...values, ...profile});
      return;
    }

    await run('login', values);
  });
}
