import type {
  AccountAddress,
  AccountIdentity,
  AccountSession,
  AccountSignInLink,
  AccountPasswordCredential,
  AccountSignInCode,
  AccountUser,
  AuthProvider,
  UserRole,
  CartItemRecord,
  CartRecord,
  CustomerPreferenceRecord,
  EnquiryAttachmentRecord,
  EnquiryRecord,
  EnquiryType,
  GreenCoffeeEnquiryRecord,
  LoyaltyAccountRecord,
  LoyaltyLedgerRecord,
  LoyaltyTierRecord,
  WishlistItemRecord,
} from '../types.js';

/**
 * Every database read and write the API performs goes through this interface.
 * `src/store/prisma.ts` is the only file that knows Prisma exists; the tests
 * use an in-memory double.
 */
export interface Store {
  ping(): Promise<boolean>;

  // ── users ───────────────────────────────────────────────────────────────
  findUserById(id: string): Promise<AccountUser | null>;
  findUserByEmail(emailNormalized: string): Promise<AccountUser | null>;
  findUserByFirebaseUid(firebaseUid: string): Promise<AccountUser | null>;
  createUser(input: {
    email: string | null;
    emailNormalized: string | null;
    emailVerified: boolean;
    displayName: string | null;
    avatarUrl: string | null;
    firebaseUid: string | null;
    role?: UserRole;
  }): Promise<AccountUser>;
  updateUser(
    id: string,
    patch: Partial<
      Pick<
        AccountUser,
        | 'email'
        | 'emailNormalized'
        | 'emailVerified'
        | 'displayName'
        | 'avatarUrl'
        | 'firebaseUid'
        | 'fullName'
        | 'company'
        | 'country'
        | 'phone'
        | 'status'
        | 'role'
        | 'defaultAddressId'
        | 'lastLoginAt'
      >
    >,
  ): Promise<AccountUser>;

  // ── identities ──────────────────────────────────────────────────────────
  findIdentity(provider: AuthProvider, providerUid: string): Promise<AccountIdentity | null>;
  listIdentities(userId: string): Promise<AccountIdentity[]>;
  createIdentity(input: {
    userId: string;
    provider: AuthProvider;
    providerUid: string;
    firebaseUid: string | null;
    email: string | null;
    emailVerified: boolean;
  }): Promise<AccountIdentity>;
  touchIdentity(id: string, patch: {emailVerified?: boolean; lastLoginAt?: Date}): Promise<void>;

  // ── sign-in links ───────────────────────────────────────────────────────
  createSignInLink(input: {
    tokenHash: string;
    email: string;
    emailNormalized: string;
    purpose: string;
    userId: string | null;
    expiresAt: Date;
    ip: string | null;
  }): Promise<AccountSignInLink>;
  findSignInLink(tokenHash: string): Promise<AccountSignInLink | null>;
  /**
   * Mark a link as used. Only succeeds if it was not used already, so a link
   * can be redeemed exactly once even if two requests arrive together.
   */
  consumeSignInLink(id: string, usedAt: Date): Promise<boolean>;

  // ── passwords ───────────────────────────────────────────────────────────
  findPasswordCredential(userId: string): Promise<AccountPasswordCredential | null>;
  setPasswordCredential(input: {userId: string; passwordHash: string}): Promise<AccountPasswordCredential>;
  updatePasswordCredential(
    userId: string,
    patch: Partial<Pick<AccountPasswordCredential, 'passwordHash' | 'changedAt' | 'failedAttempts' | 'lockedUntil'>>,
  ): Promise<AccountPasswordCredential>;
  deletePasswordCredential(userId: string): Promise<void>;

  // ── sign-in codes ───────────────────────────────────────────────────────
  createSignInCode(input: {
    emailNormalized: string;
    salt: string;
    codeHash: string;
    expiresAt: Date;
  }): Promise<AccountSignInCode>;
  /** The codes still worth trying for an address. */
  findSignInCodes(emailNormalized: string): Promise<AccountSignInCode[]>;
  /** Mark a code as used. Only succeeds if it was not used already. */
  consumeSignInCode(id: string, usedAt: Date): Promise<boolean>;
  updateSignInCode(id: string, patch: {attempts: number}): Promise<void>;

  // ── sessions ────────────────────────────────────────────────────────────
  findSessionById(id: string): Promise<AccountSession | null>;
  findSessionByRefreshHash(hash: string): Promise<AccountSession | null>;
  findSessionByPreviousRefreshHash(hash: string): Promise<AccountSession | null>;
  createSession(input: {
    userId: string;
    familyId: string;
    refreshTokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
    ip: string | null;
  }): Promise<AccountSession>;
  /**
   * Optimistic rotation. Only succeeds when the row still holds
   * `expectedRefreshHash`; returns false when another request rotated first.
   */
  rotateSession(
    id: string,
    expectedRefreshHash: string,
    patch: {
      refreshTokenHash: string;
      previousRefreshTokenHash: string;
      rotatedAt: Date;
      lastUsedAt: Date;
      expiresAt: Date;
    },
  ): Promise<boolean>;
  updateSession(
    id: string,
    patch: Partial<Pick<AccountSession, 'status' | 'revokedAt' | 'lastUsedAt'>>,
  ): Promise<AccountSession>;
  revokeSessionFamily(familyId: string, at: Date): Promise<number>;
  /** Revoke every session of an account — used when a password is changed. */
  revokeUserSessions(userId: string, at: Date): Promise<number>;

  // ── addresses ───────────────────────────────────────────────────────────
  listAddresses(userId: string): Promise<AccountAddress[]>;
  findAddress(userId: string, id: string): Promise<AccountAddress | null>;
  createAddress(input: {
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
  }): Promise<AccountAddress>;
  updateAddress(
    id: string,
    patch: Partial<
      Pick<
        AccountAddress,
        'label' | 'fullName' | 'phone' | 'line1' | 'line2' | 'city' | 'region' | 'postalCode' | 'country'
      >
    >,
  ): Promise<AccountAddress>;
  deleteAddress(id: string): Promise<void>;

  // ── loyalty ─────────────────────────────────────────────────────────────
  findLoyaltyTierByCode(code: string): Promise<LoyaltyTierRecord | null>;
  findLoyaltyTierById(id: string): Promise<LoyaltyTierRecord | null>;
  findNextLoyaltyTier(minPoints: number): Promise<LoyaltyTierRecord | null>;
  findLoyaltyAccount(userId: string): Promise<LoyaltyAccountRecord | null>;
  createLoyaltyAccount(input: {
    userId: string;
    tierId: string | null;
  }): Promise<LoyaltyAccountRecord>;
  listLoyaltyEntries(accountId: string, limit: number): Promise<LoyaltyLedgerRecord[]>;

  // ── enquiries ───────────────────────────────────────────────────────────
  createEnquiry(input: {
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
  }): Promise<EnquiryRecord>;
  createGreenCoffeeEnquiry(input: {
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
  }): Promise<GreenCoffeeEnquiryRecord>;

  // ── enquiry attachments ─────────────────────────────────────────────────
  findEnquiryById(id: string): Promise<EnquiryRecord | null>;
  findGreenCoffeeEnquiryById(id: string): Promise<GreenCoffeeEnquiryRecord | null>;
  /** The enquiries a customer has sent, newest first. */
  listEnquiriesForUser(userId: string): Promise<EnquiryRecord[]>;
  listGreenCoffeeEnquiriesForUser(userId: string): Promise<GreenCoffeeEnquiryRecord[]>;
  createEnquiryAttachment(input: {
    enquiryId: string | null;
    greenCoffeeEnquiryId: string | null;
    objectPath: string;
    fileName: string;
    contentType: string;
    byteSize: number;
    uploadedBy: string | null;
  }): Promise<EnquiryAttachmentRecord>;
  listEnquiryAttachments(enquiryId: string): Promise<EnquiryAttachmentRecord[]>;
  findEnquiryAttachmentById(id: string): Promise<EnquiryAttachmentRecord | null>;

  // ── cart ────────────────────────────────────────────────────────────────
  findCart(userId: string): Promise<CartRecord | null>;
  createCart(userId: string): Promise<CartRecord>;
  listCartItems(cartId: string): Promise<CartItemRecord[]>;
  /** Replace the whole bag. The site's save-a-selection button is idempotent. */
  replaceCartItems(
    cartId: string,
    items: {productId: string; variantId: string; quantity: number}[],
  ): Promise<CartItemRecord[]>;

  // ── wishlist ────────────────────────────────────────────────────────────
  listWishlistItems(userId: string): Promise<WishlistItemRecord[]>;
  addWishlistItem(userId: string, productId: string): Promise<WishlistItemRecord>;
  removeWishlistItem(userId: string, productId: string): Promise<boolean>;

  // ── preferences ─────────────────────────────────────────────────────────
  findPreference(userId: string): Promise<CustomerPreferenceRecord | null>;
  savePreference(input: {
    userId: string;
    country: string;
    currency: string;
    language: string;
  }): Promise<CustomerPreferenceRecord>;
}
