/**
 * Applies a limits workbook marked by the regulatory team:
 *   npm run import:corrections -- marked.xlsx            # writes src/compliance/data/standard-corrections.json
 *   npm run import:corrections -- marked.xlsx --dry-run  # only prints what would change
 * Then run the tests (npm test) and commit the corrections file.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as XLSX from 'xlsx';
import { importCorrections, summaryText } from '../src/compliance/correctionsImport';
import { EXTRACTED_STANDARDS, STANDARD_CORRECTIONS } from '../src/compliance/productStandards';
import { applyCorrections } from '../src/compliance/standardCorrections';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('Usage: npm run import:corrections -- marked.xlsx [--dry-run]');
  process.exit(2);
}
const wb = XLSX.read(readFileSync(file), { type: 'buffer' });
const { corrections, summary } = importCorrections(wb, EXTRACTED_STANDARDS, STANDARD_CORRECTIONS);
console.log(summaryText(summary));
const { orphans } = applyCorrections(EXTRACTED_STANDARDS, corrections);
if (orphans.length) console.log(`\nCorrections that match nothing in the current data: ${orphans.join(', ')}`);
const out = resolve(process.cwd(), 'src/compliance/data/standard-corrections.json'); // npm runs scripts from the project root
if (args.includes('--dry-run')) {
  console.log('\nDry run: nothing written.');
} else {
  writeFileSync(out, JSON.stringify(corrections, null, 1) + '\n');
  console.log(`\nWrote ${out}${summary.errors.length ? ` (${summary.errors.length} rows with errors were left out)` : ''}.`);
}
process.exit(summary.errors.length ? 1 : 0);
