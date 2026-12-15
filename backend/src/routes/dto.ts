import type {
  AccountIdentity,
  AccountUser,
  EnquiryRecord,
  GreenCoffeeEnquiryRecord,
  LoyaltyAccountRecord,
  LoyaltyTierRecord,
} from '../types.js';
import type {IssuedSession} from '../services/session.service.js';

export function userDto(user: AccountUser, identities: AccountIdentity[] = []) {
  return {
    id: user.id,
    email: user.email,
    email_verified: user.emailVerified,
    /** The name saved on the profile. */
    full_name: user.fullName,
    /** The name the identity provider supplied. */
    display_name: user.displayName,
    avatar_url: user.avatarUrl,
    company: user.company,
    country: user.country,
    phone: user.phone,
    /** The one admin account is the only one that is ever an admin. */
    role: user.role,
    providers: identities.map(identity => identity.provider),
    created_at: user.createdAt.toISOString(),
  };
}

export function profileDto(user: AccountUser) {
  return {
    full_name: user.fullName ?? '',
    company: user.company ?? '',
    country: user.country ?? '',
    phone: user.phone ?? '',
  };
}

export function sessionDto(session: IssuedSession) {
  return {
    access_token_expires_at: session.accessTokenExpiresAt.toISOString(),
    refresh_token_expires_at: session.refreshTokenExpiresAt.toISOString(),
  };
}

/**
 * An enquiry, as the customer sees it.
 *
 * The message is the customer's own words, so it is safe to send back. The
 * staff notes that may be added to a row later are not part of this shape.
 */
export function enquiryDto(enquiry: EnquiryRecord | GreenCoffeeEnquiryRecord) {
  const green = 'species' in enquiry;

  return {
    id: enquiry.id,
    kind: green ? 'green-coffee' : 'coffee',
    message: enquiry.message,
    status: enquiry.status,
    company: enquiry.company ?? '',
    created_at: enquiry.createdAt.toISOString(),
  };
}

export function tierDto(tier: LoyaltyTierRecord | null) {
  if (!tier) return null;
  return {
    code: tier.code,
    name: tier.name,
    description: tier.description,
    min_points: tier.minPoints,
    earn_rate: tier.earnRate,
  };
}

export function loyaltyDto(
  account: LoyaltyAccountRecord | null,
  tier: LoyaltyTierRecord | null,
  nextTier: LoyaltyTierRecord | null,
) {
  return {
    tier: tierDto(tier),
    points_balance: account?.pointsBalance ?? 0,
    lifetime_points: account?.lifetimePoints ?? 0,
    next_tier: tierDto(nextTier),
  };
}

export function addressDto(
  address: {
    id: string;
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
  },
  isDefault: boolean,
) {
  return {
    id: address.id,
    label: address.label,
    full_name: address.fullName,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2,
    city: address.city,
    region: address.region,
    postal_code: address.postalCode,
    country: address.country,
    is_default: isDefault,
    created_at: address.createdAt.toISOString(),
  };
}
