import type {Store} from '../../src/store/store.js';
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
} from '../../src/types.js';

function uniqueViolation(): Error {
  return Object.assign(new Error('Unique constraint failed'), {code: 'P2002'});
}

/**
 * An in-memory `Store` for the test suite.
 *
 * It implements exactly the interface the app depends on, so the tests never
 * need a database — and the assertions read like the domain they describe.
 */
export class FakeStore implements Store {
  readonly users: AccountUser[] = [];
  readonly identities: AccountIdentity[] = [];
  readonly sessions: AccountSession[] = [];
  readonly addresses: AccountAddress[] = [];
  readonly tiers: LoyaltyTierRecord[] = [];
  readonly loyaltyAccounts: LoyaltyAccountRecord[] = [];
  readonly ledger: LoyaltyLedgerRecord[] = [];
  readonly enquiries: EnquiryRecord[] = [];
  readonly greenEnquiries: GreenCoffeeEnquiryRecord[] = [];
  readonly attachments: EnquiryAttachmentRecord[] = [];
  readonly carts: CartRecord[] = [];
  readonly cartItems: CartItemRecord[] = [];
  readonly wishlist: WishlistItemRecord[] = [];
  readonly preferences: CustomerPreferenceRecord[] = [];
  readonly signInLinks: AccountSignInLink[] = [];
  readonly passwordCredentials: AccountPasswordCredential[] = [];
  readonly signInCodes: AccountSignInCode[] = [];

  online = true;

  constructor() {
    this.tiers.push(
      {
        id: 'tier-member',
        code: 'member',
        name: 'SALIA Member',
        description: 'A welcome to the SALIA world.',
        minPoints: 0,
        earnRate: '1.00',
        sortOrder: 1,
        active: true,
      },
      {
        id: 'tier-gold',
        code: 'gold',
        name: 'SALIA Gold',
        description: null,
        minPoints: 500,
        earnRate: '1.50',
        sortOrder: 2,
        active: true,
      },
    );
  }

  async ping() {
    return this.online;
  }

  // ── users ───────────────────────────────────────────────────────────────
  async findUserById(id: string) {
    return this.users.find(user => user.id === id) ?? null;
  }

  async findUserByEmail(emailNormalized: string) {
    return this.users.find(user => user.emailNormalized === emailNormalized) ?? null;
  }

  async findUserByFirebaseUid(firebaseUid: string) {
    return this.users.find(user => user.firebaseUid === firebaseUid) ?? null;
  }

  async createUser(input: {
    email: string | null;
    emailNormalized: string | null;
    emailVerified: boolean;
    displayName: string | null;
    avatarUrl: string | null;
    firebaseUid: string | null;
    role?: UserRole;
  }) {
    if (input.emailNormalized && this.users.some(user => user.emailNormalized === input.emailNormalized)) {
      throw uniqueViolation();
    }
    const now = new Date();
    const user: AccountUser = {
      id: crypto.randomUUID(),
      email: input.email,
      emailNormalized: input.emailNormalized,
      emailVerified: input.emailVerified,
      displayName: input.displayName,
      avatarUrl: input.avatarUrl,
      firebaseUid: input.firebaseUid,
      fullName: null,
      company: null,
      country: null,
      phone: null,
      status: 'ACTIVE',
      role: input.role ?? 'CUSTOMER',
      defaultAddressId: null,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
    this.users.push(user);
    return user;
  }

  async updateUser(id: string, patch: Partial<AccountUser>) {
    const user = this.users.find(entry => entry.id === id);
    if (!user) throw new Error(`No user ${id}`);
    Object.assign(user, patch, {updatedAt: new Date()});
    return user;
  }

  // ── identities ──────────────────────────────────────────────────────────
  async findIdentity(provider: AuthProvider, providerUid: string) {
    return (
      this.identities.find(
        identity => identity.provider === provider && identity.providerUid === providerUid,
      ) ?? null
    );
  }

  async listIdentities(userId: string) {
    return this.identities.filter(identity => identity.userId === userId);
  }

  async createIdentity(input: {
    userId: string;
    provider: AuthProvider;
    providerUid: string;
    firebaseUid: string | null;
    email: string | null;
    emailVerified: boolean;
  }) {
    if (this.identities.some(i => i.provider === input.provider && i.providerUid === input.providerUid)) {
      throw uniqueViolation();
    }
    const identity: AccountIdentity = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: new Date(),
      lastLoginAt: null,
    };
    this.identities.push(identity);
    return identity;
  }

  async touchIdentity(id: string, patch: {emailVerified?: boolean; lastLoginAt?: Date}) {
    const identity = this.identities.find(entry => entry.id === id);
    if (!identity) throw new Error(`No identity ${id}`);
    Object.assign(identity, patch);
  }

  // ── sessions ────────────────────────────────────────────────────────────
  async findSessionById(id: string) {
    return this.sessions.find(session => session.id === id) ?? null;
  }

  async findSessionByRefreshHash(hash: string) {
    return this.sessions.find(session => session.refreshTokenHash === hash) ?? null;
  }

  async findSessionByPreviousRefreshHash(hash: string) {
    return this.sessions.find(session => session.previousRefreshTokenHash === hash) ?? null;
  }

  // ── sign-in links ───────────────────────────────────────────────────────
  async createSignInLink(input: {
    tokenHash: string;
    email: string;
    emailNormalized: string;
    purpose: string;
    userId: string | null;
    expiresAt: Date;
    ip: string | null;
  }) {
    const link: AccountSignInLink = {
      id: crypto.randomUUID(),
      tokenHash: input.tokenHash,
      email: input.email,
      emailNormalized: input.emailNormalized,
      purpose: input.purpose,
      userId: input.userId,
      expiresAt: input.expiresAt,
      usedAt: null,
      ip: input.ip,
      createdAt: new Date(),
    };
    this.signInLinks.push(link);
    return link;
  }

  async findSignInLink(tokenHash: string) {
    return this.signInLinks.find(link => link.tokenHash === tokenHash) ?? null;
  }

  async consumeSignInLink(id: string, usedAt: Date) {
    const link = this.signInLinks.find(entry => entry.id === id);
    if (!link || link.usedAt) return false;
    link.usedAt = usedAt;
    return true;
  }

  // ── passwords ───────────────────────────────────────────────────────────
  async findPasswordCredential(userId: string) {
    return this.passwordCredentials.find(entry => entry.userId === userId) ?? null;
  }

  async setPasswordCredential(input: {userId: string; passwordHash: string}) {
    const existing = this.passwordCredentials.find(entry => entry.userId === input.userId);
    if (existing) {
      existing.passwordHash = input.passwordHash;
      existing.changedAt = new Date();
      existing.failedAttempts = 0;
      existing.lockedUntil = null;
      return existing;
    }
    const credential: AccountPasswordCredential = {
      userId: input.userId,
      passwordHash: input.passwordHash,
      changedAt: new Date(),
      failedAttempts: 0,
      lockedUntil: null,
    };
    this.passwordCredentials.push(credential);
    return credential;
  }

  async updatePasswordCredential(userId: string, patch: Partial<AccountPasswordCredential>) {
    const credential = this.passwordCredentials.find(entry => entry.userId === userId);
    if (!credential) throw new Error('no password credential');
    Object.assign(credential, patch);
    return credential;
  }

  async deletePasswordCredential(userId: string) {
    const index = this.passwordCredentials.findIndex(entry => entry.userId === userId);
    if (index >= 0) this.passwordCredentials.splice(index, 1);
  }

  // ── sign-in codes ───────────────────────────────────────────────────────
  async createSignInCode(input: {
    emailNormalized: string;
    salt: string;
    codeHash: string;
    expiresAt: Date;
  }) {
    const code: AccountSignInCode = {
      id: crypto.randomUUID(),
      emailNormalized: input.emailNormalized,
      salt: input.salt,
      codeHash: input.codeHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      attempts: 0,
      createdAt: new Date(),
    };
    this.signInCodes.push(code);
    return code;
  }

  async findSignInCodes(emailNormalized: string) {
    return this.signInCodes.filter(entry => entry.emailNormalized === emailNormalized);
  }

  async consumeSignInCode(id: string, usedAt: Date) {
    const code = this.signInCodes.find(entry => entry.id === id);
    if (!code || code.usedAt) return false;
    code.usedAt = usedAt;
    return true;
  }

  async updateSignInCode(id: string, patch: {attempts: number}) {
    const code = this.signInCodes.find(entry => entry.id === id);
    if (code) code.attempts = patch.attempts;
  }

  async createSession(input: {
    userId: string;
    familyId: string;
    refreshTokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
    ip: string | null;
  }) {
    const now = new Date();
    const session: AccountSession = {
      id: crypto.randomUUID(),
      userId: input.userId,
      familyId: input.familyId,
      refreshTokenHash: input.refreshTokenHash,
      previousRefreshTokenHash: null,
      status: 'ACTIVE',
      userAgent: input.userAgent,
      ip: input.ip,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: now,
      rotatedAt: null,
      expiresAt: input.expiresAt,
      revokedAt: null,
    };
    this.sessions.push(session);
    return session;
  }

  async rotateSession(
    id: string,
    expectedRefreshHash: string,
    patch: {
      refreshTokenHash: string;
      previousRefreshTokenHash: string;
      rotatedAt: Date;
      lastUsedAt: Date;
      expiresAt: Date;
    },
  ) {
    const session = this.sessions.find(entry => entry.id === id);
    if (!session || session.refreshTokenHash !== expectedRefreshHash) return false;
    Object.assign(session, patch, {updatedAt: new Date()});
    return true;
  }

  async updateSession(id: string, patch: Partial<AccountSession>) {
    const session = this.sessions.find(entry => entry.id === id);
    if (!session) throw new Error(`No session ${id}`);
    Object.assign(session, patch, {updatedAt: new Date()});
    return session;
  }

  async revokeSessionFamily(familyId: string, at: Date) {
    let count = 0;
    for (const session of this.sessions) {
      if (session.familyId === familyId && session.status === 'ACTIVE') {
        session.status = 'REVOKED';
        session.revokedAt = at;
        count += 1;
      }
    }
    return count;
  }

  async revokeUserSessions(userId: string, at: Date) {
    let count = 0;
    for (const session of this.sessions) {
      if (session.userId === userId && session.status === 'ACTIVE') {
        session.status = 'REVOKED';
        session.revokedAt = at;
        count += 1;
      }
    }
    return count;
  }

  // ── addresses ───────────────────────────────────────────────────────────
  async listAddresses(userId: string) {
    return this.addresses.filter(address => address.userId === userId);
  }

  async findAddress(userId: string, id: string) {
    return this.addresses.find(address => address.id === id && address.userId === userId) ?? null;
  }

  async createAddress(input: {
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
  }) {
    const now = new Date();
    const address: AccountAddress = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.addresses.push(address);
    return address;
  }

  async updateAddress(id: string, patch: Partial<AccountAddress>) {
    const address = this.addresses.find(entry => entry.id === id);
    if (!address) throw new Error(`No address ${id}`);
    Object.assign(address, patch, {updatedAt: new Date()});
    return address;
  }

  async deleteAddress(id: string) {
    const index = this.addresses.findIndex(entry => entry.id === id);
    if (index >= 0) this.addresses.splice(index, 1);
  }

  // ── loyalty ─────────────────────────────────────────────────────────────
  async findLoyaltyTierByCode(code: string) {
    return this.tiers.find(tier => tier.code === code) ?? null;
  }

  async findLoyaltyTierById(id: string) {
    return this.tiers.find(tier => tier.id === id) ?? null;
  }

  async findNextLoyaltyTier(minPoints: number) {
    const candidates = this.tiers.filter(tier => tier.active && tier.minPoints > minPoints);
    candidates.sort((a, b) => a.minPoints - b.minPoints);
    return candidates[0] ?? null;
  }

  async findLoyaltyAccount(userId: string) {
    return this.loyaltyAccounts.find(account => account.userId === userId) ?? null;
  }

  async createLoyaltyAccount(input: {userId: string; tierId: string | null}) {
    if (this.loyaltyAccounts.some(account => account.userId === input.userId)) {
      throw uniqueViolation();
    }
    const now = new Date();
    const account: LoyaltyAccountRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tierId: input.tierId,
      pointsBalance: 0,
      lifetimePoints: 0,
      tierChangedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.loyaltyAccounts.push(account);
    return account;
  }

  async listLoyaltyEntries(accountId: string, limit: number) {
    return this.ledger.filter(entry => entry.accountId === accountId).slice(0, limit);
  }

  // ── enquiries ───────────────────────────────────────────────────────────
  async createEnquiry(input: {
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
  }) {
    const now = new Date();
    const enquiry: EnquiryRecord = {
      id: crypto.randomUUID(),
      ...input,
      status: 'NEW',
      createdAt: now,
      updatedAt: now,
    };
    this.enquiries.push(enquiry);
    return enquiry;
  }

  async createGreenCoffeeEnquiry(input: Omit<GreenCoffeeEnquiryRecord, 'id' | 'status' | 'createdAt' | 'updatedAt'>) {
    const now = new Date();
    const enquiry: GreenCoffeeEnquiryRecord = {
      id: crypto.randomUUID(),
      ...input,
      status: 'NEW',
      createdAt: now,
      updatedAt: now,
    };
    this.greenEnquiries.push(enquiry);
    return enquiry;
  }

  // ── enquiry attachments ─────────────────────────────────────────────────
  async findEnquiryById(id: string) {
    return this.enquiries.find(enquiry => enquiry.id === id) ?? null;
  }

  async findGreenCoffeeEnquiryById(id: string) {
    return this.greenEnquiries.find(enquiry => enquiry.id === id) ?? null;
  }

  async listEnquiriesForUser(userId: string) {
    return this.enquiries.filter(enquiry => enquiry.userId === userId);
  }

  async listGreenCoffeeEnquiriesForUser(userId: string) {
    return this.greenEnquiries.filter(enquiry => enquiry.userId === userId);
  }

  async createEnquiryAttachment(input: {
    enquiryId: string | null;
    greenCoffeeEnquiryId: string | null;
    objectPath: string;
    fileName: string;
    contentType: string;
    byteSize: number;
    uploadedBy: string | null;
  }) {
    const attachment: EnquiryAttachmentRecord = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: new Date(),
    };
    this.attachments.push(attachment);
    return attachment;
  }

  async listEnquiryAttachments(enquiryId: string) {
    return this.attachments.filter(attachment => attachment.enquiryId === enquiryId);
  }

  async findEnquiryAttachmentById(id: string) {
    return this.attachments.find(attachment => attachment.id === id) ?? null;
  }

  // ── cart ────────────────────────────────────────────────────────────────
  async findCart(userId: string) {
    return this.carts.find(cart => cart.userId === userId) ?? null;
  }

  async createCart(userId: string) {
    if (this.carts.some(cart => cart.userId === userId)) {
      throw uniqueViolation();
    }
    const now = new Date();
    const cart: CartRecord = {id: crypto.randomUUID(), userId, createdAt: now, updatedAt: now};
    this.carts.push(cart);
    return cart;
  }

  async listCartItems(cartId: string) {
    return this.cartItems.filter(item => item.cartId === cartId);
  }

  async replaceCartItems(
    cartId: string,
    items: {productId: string; variantId: string; quantity: number}[],
  ) {
    for (let index = this.cartItems.length - 1; index >= 0; index -= 1) {
      if (this.cartItems[index]?.cartId === cartId) this.cartItems.splice(index, 1);
    }

    const now = new Date();
    const created = items.map(item => {
      const record: CartItemRecord = {
        id: crypto.randomUUID(),
        cartId,
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
        createdAt: now,
        updatedAt: now,
      };
      this.cartItems.push(record);
      return record;
    });
    return created;
  }

  // ── wishlist ────────────────────────────────────────────────────────────
  async listWishlistItems(userId: string) {
    return this.wishlist.filter(item => item.userId === userId);
  }

  async addWishlistItem(userId: string, productId: string) {
    const existing = this.wishlist.find(item => item.userId === userId && item.productId === productId);
    if (existing) return existing;

    const record: WishlistItemRecord = {
      id: crypto.randomUUID(),
      userId,
      productId,
      createdAt: new Date(),
    };
    this.wishlist.push(record);
    return record;
  }

  async removeWishlistItem(userId: string, productId: string) {
    const index = this.wishlist.findIndex(item => item.userId === userId && item.productId === productId);
    if (index < 0) return false;
    this.wishlist.splice(index, 1);
    return true;
  }

  // ── preferences ─────────────────────────────────────────────────────────
  async findPreference(userId: string) {
    return this.preferences.find(preference => preference.userId === userId) ?? null;
  }

  async savePreference(input: {userId: string; country: string; currency: string; language: string}) {
    const existing = this.preferences.find(preference => preference.userId === input.userId);
    if (existing) {
      Object.assign(existing, input, {updatedAt: new Date()});
      return existing;
    }

    const now = new Date();
    const preference: CustomerPreferenceRecord = {id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now};
    this.preferences.push(preference);
    return preference;
  }
}
