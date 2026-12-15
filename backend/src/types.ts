/**
 * Domain types shared by the services, the routes and the tests.
 *
 * These deliberately do NOT reuse Prisma's generated types: the app talks to a
 * narrow `Store` interface, so a test double is a handful of plain objects
 * rather than a mock of Prisma's enormous query API.
 */

export type AuthProvider = 'GOOGLE' | 'APPLE' | 'PASSWORD' | 'EMAIL_LINK';

export type UserStatus = 'ACTIVE' | 'BLOCKED';

/** What an account may do. There is only ever one admin. */
export type UserRole = 'CUSTOMER' | 'ADMIN';

export type SessionStatus = 'ACTIVE' | 'REVOKED';

export type LedgerEntryType = 'EARN' | 'REDEEM' | 'ADJUST' | 'EXPIRE';

export interface AccountUser {
  id: string;
  email: string | null;
  emailNormalized: string | null;
  emailVerified: boolean;
  displayName: string | null;
  avatarUrl: string | null;
  /** The Firebase UID of the account's primary identity. */
  firebaseUid: string | null;
  fullName: string | null;
  company: string | null;
  country: string | null;
  phone: string | null;
  status: UserStatus;
  role: UserRole;
  defaultAddressId: string | null;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
}

export interface AccountIdentity {
  id: string;
  userId: string;
  provider: AuthProvider;
  providerUid: string;
  firebaseUid: string | null;
  email: string | null;
  emailVerified: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
}

export interface AccountSession {
  id: string;
  userId: string;
  familyId: string;
  refreshTokenHash: string;
  previousRefreshTokenHash: string | null;
  status: SessionStatus;
  userAgent: string | null;
  ip: string | null;
  createdAt: Date;
  updatedAt: Date;
  lastUsedAt: Date;
  rotatedAt: Date | null;
  expiresAt: Date;
  revokedAt: Date | null;
}

/**
 * One single-use sign-in link.
 *
 * The token itself is never stored — only its hash — so this record cannot
 * be turned back into a working link.
 */
export interface AccountSignInLink {
  id: string;
  tokenHash: string;
  email: string;
  emailNormalized: string;
  /** `sign_in` opens the account; `password_reset` sets a new password. */
  purpose: string;
  /** The account the link belongs to, when it is known. */
  userId: string | null;
  expiresAt: Date;
  usedAt: Date | null;
  ip: string | null;
  createdAt: Date;
}

/** The password of an account, when it has one. */
export interface AccountPasswordCredential {
  userId: string;
  passwordHash: string;
  changedAt: Date;
  failedAttempts: number;
  lockedUntil: Date | null;
}

/** A six-digit code, emailed as an alternative to a password. */
export interface AccountSignInCode {
  id: string;
  emailNormalized: string;
  salt: string;
  codeHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  attempts: number;
  createdAt: Date;
}

export interface AccountAddress {  id: string;
  userId: string;
  label: string | null;
  fullName: string;
  phone: string | null;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  country: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LoyaltyTierRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  minPoints: number;
  earnRate: string;
  sortOrder: number;
  active: boolean;
}

export interface LoyaltyAccountRecord {
  id: string;
  userId: string;
  tierId: string | null;
  pointsBalance: number;
  lifetimePoints: number;
  tierChangedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LoyaltyLedgerRecord {
  id: string;
  accountId: string;
  type: LedgerEntryType;
  points: number;
  balanceAfter: number;
  reason: string | null;
  reference: string | null;
  createdAt: Date;
}

/** The four sign-in methods SALIA offers. */
export interface ProviderFlags {
  google: boolean;
  apple: boolean;
  password: boolean;
  emailLink: boolean;
}

// ── enquiries ───────────────────────────────────────────────────────────────

export type EnquiryType = 'CUSTOMER' | 'WHOLESALE' | 'PRODUCT_INFORMATION';

export type EnquiryStatus = 'NEW' | 'REVIEWED' | 'CLOSED';

export interface EnquiryRecord {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  country: string;
  phone: string | null;
  company: string | null;
  message: string;
  selection: string | null;
  enquiryType: EnquiryType;
  consent: boolean;
  status: EnquiryStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface GreenCoffeeEnquiryRecord {
  id: string;
  userId: string | null;
  company: string;
  name: string;
  email: string;
  country: string;
  phone: string | null;
  requestType: string;
  species: string;
  variety: string | null;
  grade: string | null;
  screen: string | null;
  processing: string | null;
  lotKnown: boolean;
  lot: string | null;
  quantity: number;
  terms: string;
  message: string;
  consent: boolean;
  status: EnquiryStatus;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * A file a customer attached to an enquiry.
 *
 * The file itself lives in Supabase Storage; this row is the record of it —
 * where it is, what it is called and who put it there.
 */
export interface EnquiryAttachmentRecord {
  id: string;
  /** Set when the file was attached to a coffee enquiry. */
  enquiryId: string | null;
  /** Set when it was attached to a green-coffee enquiry. */
  greenCoffeeEnquiryId: string | null;
  /** The path of the object inside the storage bucket. */
  objectPath: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  /** The customer who uploaded it, when they were signed in. */
  uploadedBy: string | null;
  createdAt: Date;
}

// ── customer data ───────────────────────────────────────────────────────────

export interface CartRecord {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CartItemRecord {
  id: string;
  cartId: string;
  productId: string;
  variantId: string;
  quantity: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WishlistItemRecord {
  id: string;
  userId: string;
  productId: string;
  createdAt: Date;
}

export interface CustomerPreferenceRecord {
  id: string;
  userId: string;
  country: string;
  currency: string;
  language: string;
  createdAt: Date;
  updatedAt: Date;
}
