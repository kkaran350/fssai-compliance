/**
 * Build src/compliance/data/regulations.json from the FSSAI Nutraceutical regulation workbook.
 *
 *   npm run build:regulations                       # uses data/NUtra Regulation Data base.xlsx
 *   npm run build:regulations -- path/to/file.xlsx
 *
 * Re-run this whenever the workbook is updated; commit the JSON so changes can be reviewed.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import * as XLSX from 'xlsx';
import { buildRegulationDatabase } from '../src/compliance/workbook';

const input = process.argv[2] ?? path.join(process.cwd(), 'data', 'NUtra Regulation Data base.xlsx');
const output = path.join(process.cwd(), 'src', 'compliance', 'data', 'regulations.json');

const fileBuf = fs.readFileSync(input);
const wb = XLSX.read(fileBuf, { type: 'buffer' });
const db = buildRegulationDatabase(
  wb,
  `${path.basename(input)} (sha256 ${crypto.createHash('sha256').update(fileBuf).digest('hex').slice(0, 12)})`,
);
const entries = db.entries;

fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(db, null, 1) + '\n');
// Report what needs a person's attention.
const bySchedule: Record<string, number> = {};
let textLimits = 0;
const textExamples: string[] = [];
for (const e of entries) {
  bySchedule[e.schedule] = (bySchedule[e.schedule] ?? 0) + 1;
  for (const l of e.limits) {
    if (l.kind === 'text') {
      textLimits++;
      if (textExamples.length < 15) textExamples.push(`  ${e.id} ${e.name.slice(0, 40)}: ${l.raw.slice(0, 80)}`);
    }
  }
}
console.log(`Wrote ${entries.length} entries to ${path.relative(process.cwd(), output)}`);
console.log('By schedule:', bySchedule);
console.log(`Limit lines needing manual reading: ${textLimits}`);
console.log(textExamples.join('\n'));
