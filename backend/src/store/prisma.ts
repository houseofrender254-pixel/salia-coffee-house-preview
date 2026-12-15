import {Prisma, PrismaClient} from '@prisma/client';
import {AppError} from '../lib/errors.js';
import type {Store} from './store.js';
import type {
  AccountAddress,
  AccountIdentity,
  AccountSession,
  AccountSignInLink,
  AccountPasswordCredential,
  AccountSignInCode,
  AccountUser,
  AuthProvider,
  CartItemRecord,
  CartRecord,
  CustomerPreferenceRecord,
  EnquiryRecord,
  EnquiryType,
  EnquiryAttachmentRecord,
  GreenCoffeeEnquiryRecord,
  LoyaltyAccountRecord,
  LoyaltyLedgerRecord,
  LoyaltyTierRecord,
  WishlistItemRecord,
} from '../types.js';

/**
 * The only file in the project that knows Prisma exists.
 *
 * Every other module talks to the `Store` interface, which is what makes the
 * API testable without a database.
 */
export function createPrismaStore(databaseUrl: string): Store {
  const prisma = new PrismaClient({
    datasources: {db: {url: databaseUrl}},
    log: process.env.PRISMA_LOG === 'query' ? ['query', 'warn', 'error'] : ['warn', 'error'],
  });

  const toUser = (row: any): AccountUser => ({
    id: row.id,
    email: row.email ?? null,
    emailNormalized: row.emailNormalized ?? null,
    emailVerified: row.emailVerified,
    displayName: row.displayName ?? null,
    avatarUrl: row.avatarUrl ?? null,
    firebaseUid: row.firebaseUid ?? null,
    fullName: row.fullName ?? null,
    company: row.company ?? null,
    country: row.country ?? null,
    phone: row.phone ?? null,
    status: row.status,
    role: row.role ?? 'CUSTOMER',
    defaultAddressId: row.defaultAddressId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lastLoginAt: row.lastLoginAt ?? null,
  });

  const toIdentity = (row: any): AccountIdentity => ({
    id: row.id,
    userId: row.userId,
    provider: row.provider as AuthProvider,
    providerUid: row.providerUid,
    firebaseUid: row.firebaseUid ?? null,
    email: row.email ?? null,
    emailVerified: row.emailVerified,
    createdAt: row.createdAt,
    lastLoginAt: row.lastLoginAt ?? null,
  });

  const toSignInLink = (row: any): AccountSignInLink => ({
    id: row.id,
    tokenHash: row.tokenHash,
    email: row.email,
    emailNormalized: row.emailNormalized,
    purpose: row.purpose,
    userId: row.userId ?? null,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt ?? null,
    ip: row.ip ?? null,
    createdAt: row.createdAt,
  });

  const toPasswordCredential = (row: any): AccountPasswordCredential => ({
    userId: row.userId,
    passwordHash: row.passwordHash,
    changedAt: row.changedAt,
    failedAttempts: row.failedAttempts,
    lockedUntil: row.lockedUntil ?? null,
  });

  const toSignInCode = (row: any): AccountSignInCode => ({
    id: row.id,
    emailNormalized: row.emailNormalized,
    salt: row.salt,
    codeHash: row.codeHash,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt ?? null,
    attempts: row.attempts,
    createdAt: row.createdAt,
  });

  const toSession = (row: any): AccountSession => ({    id: row.id,
    userId: row.userId,
    familyId: row.familyId,
    refreshTokenHash: row.refreshTokenHash,
    previousRefreshTokenHash: row.previousRefreshTokenHash ?? null,
    status: row.status,
    userAgent: row.userAgent ?? null,
    ip: row.ip ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lastUsedAt: row.lastUsedAt,
    rotatedAt: row.rotatedAt ?? null,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt ?? null,
  });

  const toAddress = (row: any): AccountAddress => ({
    id: row.id,
    userId: row.userId,
    label: row.label ?? null,
    fullName: row.fullName,
    phone: row.phone ?? null,
    line1: row.line1,
    line2: row.line2 ?? null,
    city: row.city,
    region: row.region ?? null,
    postalCode: row.postalCode ?? null,
    country: row.country,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const toTier = (row: any): LoyaltyTierRecord => ({
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description ?? null,
    minPoints: row.minPoints,
    earnRate: row.earnRate.toString(),
    sortOrder: row.sortOrder,
    active: row.active,
  });

  const toLoyaltyAccount = (row: any): LoyaltyAccountRecord => ({
    id: row.id,
    userId: row.userId,
    tierId: row.tierId ?? null,
    pointsBalance: row.pointsBalance,
    lifetimePoints: row.lifetimePoints,
    tierChangedAt: row.tierChangedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const toLedgerEntry = (row: any): LoyaltyLedgerRecord => ({
    id: row.id,
    accountId: row.accountId,
    type: row.type,
    points: row.points,
    balanceAfter: row.balanceAfter,
    reason: row.reason ?? null,
    reference: row.reference ?? null,
    createdAt: row.createdAt,
  });

  const toEnquiry = (row: any): EnquiryRecord => ({
    id: row.id,
    userId: row.userId ?? null,
    name: row.name,
    email: row.email,
    country: row.country,
    phone: row.phone ?? null,
    company: row.company ?? null,
    message: row.message,
    selection: row.selection ?? null,
    enquiryType: row.enquiryType as EnquiryType,
    consent: row.consent,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const toGreenEnquiry = (row: any): GreenCoffeeEnquiryRecord => ({
    id: row.id,
    userId: row.userId ?? null,
    company: row.company,
    name: row.name,
    email: row.email,
    country: row.country,
    phone: row.phone ?? null,
    requestType: row.requestType,
    species: row.species,
    variety: row.variety ?? null,
    grade: row.grade ?? null,
    screen: row.screen ?? null,
    processing: row.processing ?? null,
    lotKnown: row.lotKnown,
    lot: row.lot ?? null,
    quantity: row.quantity,
    terms: row.terms,
    message: row.message,
    consent: row.consent,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const toAttachment = (row: any): EnquiryAttachmentRecord => ({
    id: row.id,
    enquiryId: row.enquiryId ?? null,
    greenCoffeeEnquiryId: row.greenCoffeeEnquiryId ?? null,
    objectPath: row.objectPath,
    fileName: row.fileName,
    contentType: row.contentType,
    byteSize: row.byteSize,
    uploadedBy: row.uploadedBy ?? null,
    createdAt: row.createdAt,
  });

  const toCart = (row: any): CartRecord => ({
    id: row.id,
    userId: row.userId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const toCartItem = (row: any): CartItemRecord => ({
    id: row.id,
    cartId: row.cartId,
    productId: row.productId,
    variantId: row.variantId,
    quantity: row.quantity,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const toWishlistItem = (row: any): WishlistItemRecord => ({
    id: row.id,
    userId: row.userId,
    productId: row.productId,
    createdAt: row.createdAt,
  });

  const toPreference = (row: any): CustomerPreferenceRecord => ({
    id: row.id,
    userId: row.userId,
    country: row.country,
    currency: row.currency,
    language: row.language,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const store: Store = {
    async ping() {
      try {
        await prisma.$queryRaw`SELECT 1`;
        return true;
      } catch {
        return false;
      }
    },

    async findUserById(id) {
      const row = await prisma.user.findUnique({where: {id}});
      return row ? toUser(row) : null;
    },

    async findUserByEmail(emailNormalized) {
      const row = await prisma.user.findUnique({where: {emailNormalized}});
      return row ? toUser(row) : null;
    },

    async findUserByFirebaseUid(firebaseUid) {
      const row = await prisma.user.findFirst({where: {firebaseUid}});
      return row ? toUser(row) : null;
    },

    async createUser(input) {
      const row = await prisma.user.create({
        data: {
          email: input.email,
          emailNormalized: input.emailNormalized,
          emailVerified: input.emailVerified,
          displayName: input.displayName,
          avatarUrl: input.avatarUrl,
          firebaseUid: input.firebaseUid,
          // The role has to be written here: an account created without it
          // falls back to the database default, which would make the first
          // sign-in of the admin address a customer sign-in.
          role: input.role,
        },
      });
      return toUser(row);
    },

    async updateUser(id, patch) {
      // The unchecked variant accepts the raw column names we keep here
      // (including a null defaultAddressId).
      const row = await prisma.user.update({where: {id}, data: patch as Prisma.UserUncheckedUpdateInput});
      return toUser(row);
    },

    async findIdentity(provider, providerUid) {
      const row = await prisma.authIdentity.findUnique({
        where: {provider_providerUid: {provider, providerUid}},
      });
      return row ? toIdentity(row) : null;
    },

    async createIdentity(input) {
      const row = await prisma.authIdentity.create({data: input});
      return toIdentity(row);
    },

    async listIdentities(userId) {
      const rows = await prisma.authIdentity.findMany({where: {userId}, orderBy: {createdAt: 'asc'}});
      return rows.map(toIdentity);
    },

    async touchIdentity(id, patch) {
      await prisma.authIdentity.update({where: {id}, data: patch});
    },

    async findSessionById(id) {
      const row = await prisma.session.findUnique({where: {id}});
      return row ? toSession(row) : null;
    },

    async findSessionByRefreshHash(hash) {
      const row = await prisma.session.findUnique({where: {refreshTokenHash: hash}});
      return row ? toSession(row) : null;
    },

    async findSessionByPreviousRefreshHash(hash) {
      const row = await prisma.session.findFirst({where: {previousRefreshTokenHash: hash}});
      return row ? toSession(row) : null;
    },

    async createSignInLink(input) {
      const row = await prisma.signInLink.create({data: input});
      return toSignInLink(row);
    },

    async findSignInLink(tokenHash) {
      const row = await prisma.signInLink.findUnique({where: {tokenHash}});
      return row ? toSignInLink(row) : null;
    },

    async consumeSignInLink(id, usedAt) {
      // The `usedAt: null` condition is what makes the link single-use: two
      // requests arriving together cannot both claim it.
      const result = await prisma.signInLink.updateMany({
        where: {id, usedAt: null},
        data: {usedAt},
      });
      return result.count === 1;
    },

    async findPasswordCredential(userId) {
      const row = await prisma.passwordCredential.findUnique({where: {userId}});
      return row ? toPasswordCredential(row) : null;
    },

    async setPasswordCredential(input) {
      const row = await prisma.passwordCredential.upsert({
        where: {userId: input.userId},
        create: input,
        update: {passwordHash: input.passwordHash, changedAt: new Date(), failedAttempts: 0, lockedUntil: null},
      });
      return toPasswordCredential(row);
    },

    async updatePasswordCredential(userId, patch) {
      const row = await prisma.passwordCredential.update({where: {userId}, data: patch});
      return toPasswordCredential(row);
    },

    async deletePasswordCredential(userId) {
      await prisma.passwordCredential.deleteMany({where: {userId}});
    },

    async createSignInCode(input) {
      const row = await prisma.signInCode.create({data: input});
      return toSignInCode(row);
    },

    async findSignInCodes(emailNormalized) {
      const rows = await prisma.signInCode.findMany({
        where: {emailNormalized},
        orderBy: {createdAt: 'desc'},
      });
      return rows.map(toSignInCode);
    },

    async consumeSignInCode(id, usedAt) {
      const result = await prisma.signInCode.updateMany({where: {id, usedAt: null}, data: {usedAt}});
      return result.count === 1;
    },

    async updateSignInCode(id, patch) {
      await prisma.signInCode.update({where: {id}, data: patch});
    },

    async createSession(input) {
      const row = await prisma.session.create({data: input});
      return toSession(row);
    },

    async rotateSession(id, expectedRefreshHash, patch) {
      const result = await prisma.session.updateMany({
        where: {id, refreshTokenHash: expectedRefreshHash},
        data: patch,
      });
      return result.count === 1;
    },

    async updateSession(id, patch) {
      const row = await prisma.session.update({where: {id}, data: patch});
      return toSession(row);
    },

    async revokeSessionFamily(familyId, at) {
      const result = await prisma.session.updateMany({
        where: {familyId, status: 'ACTIVE'},
        data: {status: 'REVOKED', revokedAt: at},
      });
      return result.count;
    },

    async revokeUserSessions(userId, at) {
      const result = await prisma.session.updateMany({
        where: {userId, status: 'ACTIVE'},
        data: {status: 'REVOKED', revokedAt: at},
      });
      return result.count;
    },

    async listAddresses(userId) {
      const rows = await prisma.address.findMany({where: {userId}, orderBy: {createdAt: 'asc'}});
      return rows.map(toAddress);
    },

    async findAddress(userId, id) {
      const row = await prisma.address.findFirst({where: {id, userId}});
      return row ? toAddress(row) : null;
    },

    async createAddress(input) {
      const row = await prisma.address.create({data: input});
      return toAddress(row);
    },

    async updateAddress(id, patch) {
      const row = await prisma.address.update({where: {id}, data: patch});
      return toAddress(row);
    },

    async deleteAddress(id) {
      await prisma.address.delete({where: {id}});
    },

    async findLoyaltyTierByCode(code) {
      const row = await prisma.loyaltyTier.findUnique({where: {code}});
      return row ? toTier(row) : null;
    },

    async findLoyaltyTierById(id) {
      const row = await prisma.loyaltyTier.findUnique({where: {id}});
      return row ? toTier(row) : null;
    },

    async findNextLoyaltyTier(minPoints) {
      const row = await prisma.loyaltyTier.findFirst({
        where: {active: true, minPoints: {gt: minPoints}},
        orderBy: {minPoints: 'asc'},
      });
      return row ? toTier(row) : null;
    },

    async findLoyaltyAccount(userId) {
      const row = await prisma.loyaltyAccount.findUnique({where: {userId}});
      return row ? toLoyaltyAccount(row) : null;
    },

    async createLoyaltyAccount(input) {
      const row = await prisma.loyaltyAccount.create({data: input});
      return toLoyaltyAccount(row);
    },

    async listLoyaltyEntries(accountId, limit) {
      const rows = await prisma.loyaltyLedgerEntry.findMany({
        where: {accountId},
        orderBy: {createdAt: 'desc'},
        take: limit,
      });
      return rows.map(toLedgerEntry);
    },

    async createEnquiry(input) {
      const row = await prisma.enquiry.create({data: input});
      return toEnquiry(row);
    },

    async createGreenCoffeeEnquiry(input) {
      const row = await prisma.greenCoffeeEnquiry.create({data: input});
      return toGreenEnquiry(row);
    },

    // ── enquiry attachments ─────────────────────────────────────────────────
    async findEnquiryById(id) {
      const row = await prisma.enquiry.findUnique({where: {id}});
      return row ? toEnquiry(row) : null;
    },

    async findGreenCoffeeEnquiryById(id) {
      const row = await prisma.greenCoffeeEnquiry.findUnique({where: {id}});
      return row ? toGreenEnquiry(row) : null;
    },

    async listEnquiriesForUser(userId) {
      const rows = await prisma.enquiry.findMany({where: {userId}, orderBy: {createdAt: 'desc'}});
      return rows.map(toEnquiry);
    },

    async listGreenCoffeeEnquiriesForUser(userId) {
      const rows = await prisma.greenCoffeeEnquiry.findMany({where: {userId}, orderBy: {createdAt: 'desc'}});
      return rows.map(toGreenEnquiry);
    },

    async createEnquiryAttachment(input) {
      const row = await prisma.enquiryAttachment.create({data: input});
      return toAttachment(row);
    },

    async listEnquiryAttachments(enquiryId) {
      const rows = await prisma.enquiryAttachment.findMany({
        where: {enquiryId},
        orderBy: {createdAt: 'asc'},
      });
      return rows.map(toAttachment);
    },

    async findEnquiryAttachmentById(id) {
      const row = await prisma.enquiryAttachment.findUnique({where: {id}});
      return row ? toAttachment(row) : null;
    },

    async findCart(userId) {
      const row = await prisma.cart.findUnique({where: {userId}});
      return row ? toCart(row) : null;
    },

    async createCart(userId) {
      const row = await prisma.cart.create({data: {userId}});
      return toCart(row);
    },

    async listCartItems(cartId) {
      const rows = await prisma.cartItem.findMany({where: {cartId}, orderBy: {createdAt: 'asc'}});
      return rows.map(toCartItem);
    },

    async replaceCartItems(cartId, items) {
      // The bag is small and always sent whole, so a transaction keeps the
      // swap atomic: the customer never sees a half-written selection.
      await prisma.$transaction([
        prisma.cartItem.deleteMany({where: {cartId}}),
        ...items.map(item =>
          prisma.cartItem.create({
            data: {cartId, productId: item.productId, variantId: item.variantId, quantity: item.quantity},
          }),
        ),
        // Touching the cart row is what tells a live subscriber that the bag
        // changed — the items themselves carry no customer id to filter on.
        prisma.cart.update({where: {id: cartId}, data: {updatedAt: new Date()}}),
      ]);
      const rows = await prisma.cartItem.findMany({where: {cartId}, orderBy: {createdAt: 'asc'}});
      return rows.map(toCartItem);
    },

    async listWishlistItems(userId) {
      const rows = await prisma.wishlistItem.findMany({where: {userId}, orderBy: {createdAt: 'asc'}});
      return rows.map(toWishlistItem);
    },

    async addWishlistItem(userId, productId) {
      const row = await prisma.wishlistItem.upsert({
        where: {userId_productId: {userId, productId}},
        update: {},
        create: {userId, productId},
      });
      return toWishlistItem(row);
    },

    async removeWishlistItem(userId, productId) {
      const result = await prisma.wishlistItem.deleteMany({where: {userId, productId}});
      return result.count > 0;
    },

    async findPreference(userId) {
      const row = await prisma.customerPreference.findUnique({where: {userId}});
      return row ? toPreference(row) : null;
    },

    async savePreference(input) {
      const row = await prisma.customerPreference.upsert({
        where: {userId: input.userId},
        update: {
          country: input.country,
          currency: input.currency,
          language: input.language,
        },
        create: input,
      });
      return toPreference(row);
    },
  };

  return store;
}

/**
 * A store used when no database is configured. It fails loudly on the first
 * write instead of silently pretending the account was created.
 */
export function createUnavailableStore(reason: string): Store {
  const fail = async (): Promise<never> => {
    throw new AppError('service_unavailable', reason);
  };
  return new Proxy({} as Store, {
    get() {
      return fail;
    },
  });
}
