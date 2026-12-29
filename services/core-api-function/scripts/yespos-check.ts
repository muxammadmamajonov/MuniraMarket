/**
 * Read-only YesPOS connectivity check. Makes 3 requests (branch list, catalogue,
 * price/stock), well inside the documented per-minute limits, and prints counts and branch
 * names only — never the API key, prices of individual products or raw upstream errors.
 *
 *   set -a; . ../../secrets/production-launch.env; set +a
 *   node scripts/yespos-check.ts
 */
import { createYesposClient, YesposError } from '../src/integrations/yespos/client.ts';
import { readYesposConfig } from '../src/integrations/yespos/config.ts';
import { isPartialList } from '../src/repositories/yesposSync.ts';

const config = readYesposConfig(process.env);
if (config === null) {
  console.error('YESPOS_API_KEY is not set: nothing to check.');
  process.exit(2);
}
const client = createYesposClient({ config, fetch: (input, init) => fetch(input, init) });

try {
  const branches = await client.listBranches();
  console.log(`Base URL: ${config.baseUrl}`);
  console.log(`Branches (${String(branches.length)}):`);
  for (const branch of branches) console.log(`  - id ${String(branch.id)}: ${branch.name}`);
  if (config.branchId === null && branches.length !== 1) {
    console.log('  -> set YESPOS_BRANCH_ID to one of the ids above');
  }

  const catalog = await client.listCatalog();
  console.log(
    `Catalogue: ${String(catalog.categories)} categories, ${String(catalog.products.length)} ` +
      `products, ${String(catalog.unreadable.count)} unreadable`,
  );

  // Unpaged, as the sync asks for it.
  const info = await client.productsInfo();
  const priced = info.items.filter((item) => item.price > 0).length;
  const inStock = info.items.filter((item) => item.stock > 0).length;
  console.log(
    `Price/stock: ${String(info.items.length)} items, ${String(info.unreadable.count)} ` +
      `unreadable, ${String(priced)} priced, ${String(inStock)} in stock, ` +
      `total ${String(info.pagination?.total_items ?? '?')}`,
  );
  if (isPartialList(info)) console.log('  -> only a part of the list: the sync would refuse it');
  console.log('OK');
} catch (error) {
  if (error instanceof YesposError) {
    console.error(
      `FAILED: ${error.kind}${error.status === null ? '' : ` (HTTP ${String(error.status)})`}`,
    );
    if (error.retryAfterSeconds !== null)
      console.error(`Retry in ${String(error.retryAfterSeconds)} s`);
  } else {
    console.error(`FAILED: ${error instanceof Error ? error.name : 'unknown error'}`);
  }
  process.exit(1);
}
