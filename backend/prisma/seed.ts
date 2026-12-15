import {PrismaClient} from '@prisma/client';

/**
 * Seed the loyalty tiers.
 *
 * The three tiers come from `proposedTiers` in the site's commerce-core.js;
 * the blurbs come from the rewards page. Earning and redemption stay closed
 * during pre-launch — the tiers exist so an account always has one.
 */
const TIERS = [
  {
    code: 'member',
    name: 'SALIA Member',
    description: 'A welcome to the SALIA world.',
    minPoints: 0,
    earnRate: '1.00',
    sortOrder: 1,
  },
  {
    code: 'gold',
    name: 'SALIA Gold',
    description: 'A closer connection to your daily ritual.',
    minPoints: 500,
    earnRate: '1.50',
    sortOrder: 2,
  },
  {
    code: 'reserve',
    name: 'SALIA Reserve',
    description: 'A considered expression of recognition.',
    minPoints: 1500,
    earnRate: '2.00',
    sortOrder: 3,
  },
];

async function main() {
  const prisma = new PrismaClient();

  for (const tier of TIERS) {
    const record = await prisma.loyaltyTier.upsert({
      where: {code: tier.code},
      update: {
        name: tier.name,
        description: tier.description,
        minPoints: tier.minPoints,
        earnRate: tier.earnRate,
        sortOrder: tier.sortOrder,
        active: true,
      },
      create: {
        code: tier.code,
        name: tier.name,
        description: tier.description,
        minPoints: tier.minPoints,
        earnRate: tier.earnRate,
        sortOrder: tier.sortOrder,
      },
    });
    console.log(`[seed] tier ${record.code} → ${record.name}`);
  }

  await prisma.$disconnect();
}

main().catch(error => {
  console.error('[seed] failed', error);
  process.exit(1);
});
