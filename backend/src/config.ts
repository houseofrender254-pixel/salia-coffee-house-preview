import {z} from 'zod';

export interface FirebaseServiceAccountConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

/**
 * The Supabase project the API talks to beyond Postgres.
 *
 * The service-role key and the JWT secret are secrets; the anon key is not,
 * and the frontend has a copy of it.
 */
export interface SupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  jwtSecret: string;
  /** The bucket that holds enquiry attachments. */
  bucket: string;
}

export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  trustProxy: boolean;

  databaseUrl: string | null;
  directUrl: string | null;

  jwtSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  accessTokenTtl: number;
  refreshTokenTtl: number;
  refreshReuseGraceMs: number;

  cookieSecure: boolean;
  cookieSameSite: 'Lax' | 'Strict' | 'None';
  cookieDomain: string | null;

  corsOrigins: string[];

  firebase: FirebaseServiceAccountConfig | null;
  firebaseCheckRevoked: boolean;

  /** Null when the project is not configured — the API still boots. */
  supabase: SupabaseConfig | null;

  /** Null when no mail provider is configured — the API still boots. */
  resend: {apiKey: string; from: string} | null;

  /** How the sign-in links are built and how long they last. */
  signInLink: {
    /** Seconds a link stays usable. */
    ttlSeconds: number;
    /** The page the emailed link returns to. */
    accountUrl: string;
  };

  /** The rules around a password. */
  password: {
    /** Wrong passwords in a row before the account is locked. */
    maxAttempts: number;
    /** How long the lock lasts. */
    lockMinutes: number;
  };

  /** The rules around the emailed sign-in code. */
  code: {
    /** Seconds a code stays usable. */
    ttlSeconds: number;
    /** How many times a code may be tried. */
    maxAttempts: number;
  };

  /** The one address that is an admin, or null when there is none. */
  adminEmail: string | null;

  providers: {
    google: boolean;
    apple: boolean;
    password: boolean;
    emailLink: boolean;
    code: boolean;
  };
}

/** Parse a truthy string. Missing/empty falls back to the default. */
function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  TRUST_PROXY: z.string().optional(),

  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ISSUER: z.string().min(1).default('salia-api'),
  JWT_AUDIENCE: z.string().min(1).default('salia-web'),
  ACCESS_TOKEN_TTL: z.coerce.number().int().min(60).max(86_400).default(900),
  REFRESH_TOKEN_TTL: z.coerce.number().int().min(300).default(2_592_000),
  REFRESH_REUSE_GRACE_MS: z.coerce.number().int().min(0).default(10_000),

  COOKIE_SECURE: z.string().optional(),
  COOKIE_SAMESITE: z.enum(['Lax', 'Strict', 'None']).default('Lax'),
  COOKIE_DOMAIN: z.string().optional(),

  CORS_ORIGINS: z.string().default(''),

  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  FIREBASE_CHECK_REVOKED: z.string().optional(),

  SUPABASE_URL: z.string().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_JWT_SECRET: z.string().optional(),
  STORAGE_BUCKET: z.string().default('enquiry-attachments'),

  ENABLE_GOOGLE: z.string().optional(),
  ENABLE_APPLE: z.string().optional(),
  ENABLE_PASSWORD: z.string().optional(),
  ENABLE_EMAIL_LINK: z.string().optional(),
  ENABLE_CODE: z.string().optional(),

  PASSWORD_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  PASSWORD_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  CODE_TTL: z.coerce.number().int().min(60).default(600),
  CODE_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  ADMIN_EMAIL: z.string().optional(),

  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().optional(),
  SIGN_IN_LINK_TTL: z.coerce.number().int().min(60).default(900),
  SITE_URL: z.string().optional(),
  ACCOUNT_PATH: z.string().default('/account'),
});

export type EnvSource = Record<string, string | undefined>;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * Build the runtime configuration from environment variables.
 *
 * Only `JWT_SECRET` is strictly required: the API must boot without a database
 * or a Firebase project so `/api/health` can still report what is missing.
 */
export function loadConfig(source: EnvSource = process.env): Config {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map(issue => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new ConfigError(`Invalid environment — ${detail}`);
  }
  const env = parsed.data;

  const cookieSecure = flag(env.COOKIE_SECURE, env.NODE_ENV === 'production');
  const cookieSameSite = env.COOKIE_SAMESITE;
  if (cookieSameSite === 'None' && !cookieSecure) {
    throw new ConfigError('COOKIE_SAMESITE=None requires COOKIE_SECURE=true (browsers reject it otherwise).');
  }

  const corsOrigins = env.CORS_ORIGINS.split(',')
    .map(origin => origin.trim().replace(/\/+$/, ''))
    .filter(origin => origin.length > 0);

  // Where the emailed sign-in link returns to. In development that is the
  // local site; in production it is the first allowed origin, unless
  // SITE_URL says otherwise.
  const siteUrl =
    env.SITE_URL?.trim() ||
    (env.NODE_ENV === 'development' ? 'http://localhost:5173' : corsOrigins[0] || 'http://localhost:5173');

  const hasFirebase = Boolean(env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY);
  const firebase = hasFirebase
    ? {
        projectId: env.FIREBASE_PROJECT_ID!,
        clientEmail: env.FIREBASE_CLIENT_EMAIL!,
        privateKey: env.FIREBASE_PRIVATE_KEY!,
      }
    : null;

  // Storage and Realtime need the project URL and a key. The service-role key
  // is the one that can sign URLs and mint Realtime tokens; the anon key is
  // only ever handed to the browser.
  const hasSupabase = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
  const supabase = hasSupabase
    ? {
        url: env.SUPABASE_URL!.replace(/\/+$/, ''),
        anonKey: env.SUPABASE_ANON_KEY?.trim() ?? '',
        serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY!,
        jwtSecret: env.SUPABASE_JWT_SECRET?.trim() ?? '',
        bucket: env.STORAGE_BUCKET,
      }
    : null;

  return {
    env: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    trustProxy: flag(env.TRUST_PROXY, false),

    databaseUrl: env.DATABASE_URL?.trim() || null,
    directUrl: env.DIRECT_URL?.trim() || env.DATABASE_URL?.trim() || null,

    jwtSecret: env.JWT_SECRET,
    jwtIssuer: env.JWT_ISSUER,
    jwtAudience: env.JWT_AUDIENCE,
    accessTokenTtl: env.ACCESS_TOKEN_TTL,
    refreshTokenTtl: env.REFRESH_TOKEN_TTL,
    refreshReuseGraceMs: env.REFRESH_REUSE_GRACE_MS,

    cookieSecure,
    cookieSameSite,
    cookieDomain: env.COOKIE_DOMAIN?.trim() || null,

    corsOrigins,

    firebase,
    firebaseCheckRevoked: flag(env.FIREBASE_CHECK_REVOKED, false),

    supabase,

    resend:
      env.RESEND_API_KEY?.trim() && env.RESEND_FROM?.trim()
        ? {apiKey: env.RESEND_API_KEY.trim(), from: env.RESEND_FROM.trim()}
        : null,

    signInLink: {
      ttlSeconds: env.SIGN_IN_LINK_TTL,
      accountUrl: `${siteUrl.replace(/\/+$/, '')}${env.ACCOUNT_PATH.startsWith('/') ? env.ACCOUNT_PATH : `/${env.ACCOUNT_PATH}`}`,
    },

    password: {
      maxAttempts: env.PASSWORD_MAX_ATTEMPTS,
      lockMinutes: env.PASSWORD_LOCK_MINUTES,
    },

    code: {
      ttlSeconds: env.CODE_TTL,
      maxAttempts: env.CODE_MAX_ATTEMPTS,
    },

    adminEmail: env.ADMIN_EMAIL?.trim().toLowerCase() || null,

    providers: {
      google: flag(env.ENABLE_GOOGLE, false),
      apple: flag(env.ENABLE_APPLE, false),
      password: flag(env.ENABLE_PASSWORD, true),
      emailLink: flag(env.ENABLE_EMAIL_LINK, true),
      code: flag(env.ENABLE_CODE, true),
    },
  };
}
