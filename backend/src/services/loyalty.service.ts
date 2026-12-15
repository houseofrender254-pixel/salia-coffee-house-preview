import type {Store} from '../store/store.js';
import type {LoyaltyAccountRecord, LoyaltyTierRecord} from '../types.js';
import {ensureLoyaltyAccount} from './user.service.js';

export interface LoyaltySummary {
  account: LoyaltyAccountRecord | null;
  tier: LoyaltyTierRecord | null;
  nextTier: LoyaltyTierRecord | null;
}

/**
 * The loyalty state for one account.
 *
 * The account row is created on first read so a brand-new customer always has
 * a tier and a balance, even before anything has been earned.
 */
export async function loyaltySummary(store: Store, userId: string): Promise<LoyaltySummary> {
  await ensureLoyaltyAccount(store, userId);
  const account = await store.findLoyaltyAccount(userId);
  const tier = account?.tierId ? await store.findLoyaltyTierById(account.tierId) : null;
  const nextTier = await store.findNextLoyaltyTier(tier?.minPoints ?? 0);
  return {account, tier, nextTier};
}
