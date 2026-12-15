import 'dotenv/config';
import {PrismaClient} from '@prisma/client';

/**
 * Connection smoke test.
 *
 * Reads the `todos` row straight through the app's own Prisma client — the
 * same connection string, the same pool, the same driver the API uses — so a
 * successful read proves the app's database credentials really work against
 * the hosted project.
 *
 * The table is deliberately not in `prisma/schema.prisma`: it is a scratch
 * table for this check and nothing else, and Prisma will neither migrate nor
 * drop it.
 */

async function main() {
  const prisma = new PrismaClient();

  try {
    const rows = await prisma.$queryRaw<{id: string; title: string}[]>`
      SELECT id, title FROM public.todos ORDER BY title
    `;

    console.log(`[smoke] read ${rows.length} row(s) from public.todos through the app's connection:`);
    for (const row of rows) {
      console.log(`  ${row.id}  ${row.title}`);
    }

    if (!rows.length) {
      console.log('[smoke] the table is empty — apply backend/prisma/sql/20260114_todos_smoke_test.sql first');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error('[smoke] could not read public.todos:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  console.error('[smoke] failed', error);
  process.exit(1);
});
