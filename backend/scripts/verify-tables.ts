import 'dotenv/config';
import {PrismaClient} from '@prisma/client';

/**
 * Check that the schema is really in the database.
 *
 * Lists every table in the `public` schema with its row count, so a
 * successful migration is visible rather than assumed.
 */

const EXPECTED = [
  'addresses',
  'auth_identities',
  'cart_items',
  'carts',
  'customer_preferences',
  'enquiries',
  'enquiry_attachments',
  'green_coffee_enquiries',
  'loyalty_accounts',
  'loyalty_ledger_entries',
  'loyalty_tiers',
  'password_credentials',
  'sessions',
  'sign_in_codes',
  'sign_in_links',
  'users',
  'wishlist_items',
];

async function main() {
  const prisma = new PrismaClient();

  const rows = await prisma.$queryRaw<{table_name: string}[]>`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `;

  const present = rows.map(row => row.table_name);
  const missing = EXPECTED.filter(table => !present.includes(table));
  const extra = present.filter(table => !EXPECTED.includes(table));

  console.log(`[verify] ${present.length} table(s) in schema "public":\n`);
  for (const table of present) {
    // The table name is an identifier, so it cannot be a bind parameter —
    // Postgres would read it as a relation called "$1". It comes from
    // information_schema, but it is quoted and escaped anyway.
    const identifier = `"${table.replace(/"/g, '""')}"`;
    const [row] = await prisma.$queryRawUnsafe<{count: bigint}[]>(`SELECT COUNT(*) AS count FROM ${identifier}`);
    console.log(`  ${table.padEnd(26)} ${row?.count ?? 0} row(s)`);
  }

  if (missing.length) {
    console.log(`\n[verify] MISSING: ${missing.join(', ')}`);
    console.log('[verify] run `npm run db:migrate`');
    process.exitCode = 1;
  } else {
    console.log('\n[verify] every expected table is present.');
  }

  if (extra.length) {
    console.log(`[verify] not part of this schema: ${extra.join(', ')}`);
  }

  await prisma.$disconnect();
}

main().catch(error => {
  console.error('[verify] failed', error);
  process.exit(1);
});
