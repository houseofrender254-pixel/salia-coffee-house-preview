import type {Config} from './config.js';
import type {Mailer} from './lib/mail.js';
import type {FirebaseVerifier} from './services/firebase.js';
import type {Store} from './store/store.js';
import type {AccountSession, AccountUser} from './types.js';

/** Everything the app needs. Tests supply fakes; production supplies the real thing. */
export interface AppDeps {
  config: Config;
  store: Store;
  firebase: FirebaseVerifier;
  /** The mailer. Tests supply a recording one; production builds it from the config. */
  mailer?: Mailer | null;
  /** Injectable clock, so time-dependent rules can be tested. */
  now?: () => Date;
}

/** The values a route can read from the Hono context after `requireAuth`. */
export interface AppEnv {
  Variables: {
    user: AccountUser;
    session: AccountSession;
    /** The caller, when a session was present but not required. */
    viewer?: AccountUser;
  };
}
