/**
 * Build src/compliance/data/additive-schedules.json from the FSSAI additive lists.
 *
 *   npm run build:additives
 *
 * Sources (copies in data/fssai/):
 *  - Direction dated 29.03.2022 operationalising the FSS (Nutra) Regulations, 2022, Annexure 3:
 *    four additive lists. data/fssai/annexure3.txt is `pdftotext -layout` output of pages 68–75.
 *  - Order dated 10.05.2022: seven additives allowed at GMP level. That PDF is a scanned image,
 *    so its list is transcribed by hand below (ORDER_2022_05_10).
 *  - Direction dated 18.10.2022: re-operationalises both of the above from 01.10.2022.
 *
 *  - FSS (Food Products Standards and Food Additives) Regulations, 2011, Appendix A: "International
 *    Numbering System (INS) for Food Additives", list A (sorted by INS number), as published there
 *    from the Codex list of 23.11.2005. data/fssai/ins-list.txt is `pdftotext -layout` output of it.
 *    It is used to give INS numbers for additives whose FSSAI list row has none.
 *
 * The parser reads the fixed-width text by column position. Rows are numbered "N." in the
 * source; continuation lines are attached to the column they sit under. Re-run it after any
 * change to annexure3.txt and review the JSON diff.
 */
import fs from 'fs';
import path from 'path';

interface Row {
  sNo: number;
  name: string;
  insNo: string | null;
  functionalUse: string | null;
  maxLevel: string;
  note: string | null;
}

interface List {
  id: string;
  title: string;
  appliesTo: string;
  reference: string;
  note: string | null;
  rows: Row[];
}

const ROOT = process.cwd();
const input = path.join(ROOT, 'data', 'fssai', 'annexure3.txt');
const output = path.join(ROOT, 'src', 'compliance', 'data', 'additive-schedules.json');

const insInput = path.join(ROOT, 'data', 'fssai', 'ins-list.txt');
const insOutput = path.join(ROOT, 'src', 'compliance', 'data', 'ins-list.json');

const DIRECTION = 'FSSAI Direction dated 29.03.2022 (FSS (Nutra) Regulations, 2022), Annexure 3';

const LIST_META: { match: RegExp; id: string; appliesTo: string }[] = [
  { match: /Special Medical Purpose/i, id: 'FSMP', appliesTo: 'Food for Special Medical Purpose, including dietetic formulae for slimming and weight reduction (categories 13.3, 13.4)' },
  { match: /special Dietary Use/i, id: 'FSDU', appliesTo: 'Food for Special Dietary Use (category 13.5)' },
  { match: /Health supplements/i, id: 'HS', appliesTo: 'Health Supplements, Nutraceuticals, Prebiotic and Probiotic food (category 13.6), formats other than tablet/capsule/pills/syrup' },
  { match: /tablets, capsules and syrups/i, id: 'FORMAT', appliesTo: 'Products in tablet, capsule, pill or syrup format' },
];

const ORDER_2022_05_10: List = {
  id: 'GMP-ORDER',
  title: 'Additives allowed at GMP level in addition to the GMP Table (Appendix A) of FSS (FPS&FA) Regulations, 2011',
  appliesTo: 'All products under the FSS (Nutra) Regulations, 2022',
  reference: 'FSSAI Order dated 10.05.2022 (Std/SP-05/T(Nutraceutical-2022) [E-5148]), para 2(i) and 3(i)',
  note: 'These were in Schedule VE of the FSS (Nutraceutical) Regulations, 2016 but are not in the GMP Table.',
  rows: [
    'Ammonium acetate',
    'Ammonium lactate',
    'Choline salt and esters',
    'Cross carmellose sodium',
    'Potassium hydrogen malate',
    'Sodium starch glycolate',
    'Sucrose oligoesters - Type I and II',
  ].map((name, i) => ({ sNo: i + 1, name, insNo: null, functionalUse: null, maxLevel: 'GMP', note: null })),
};

// Corrections for places where the PDF's columns run into each other. Keyed by list id + S.No.
const FIXES: Record<string, Partial<Row>> = {
  // "Propane 1, 2 diol alginate (INS -   1200mg/kg" + "405)": the "-" is the empty function column.
  'FORMAT:82': { name: 'Propane 1, 2 diol alginate (INS 405)', functionalUse: null },
};

const tidy = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s+([,)])/g, '$1')
    .replace(/\(\s+/g, '(')
    .trim();

const INS_RE = /^\d{3,4}[a-z]?(\([ivx]+\))?$/;
const LEVEL_RE = /mg\s*\/?\s*kg|^GMP|%|mg\s*per/i;

type Frag = { start: number; text: string };
function fragments(line: string): Frag[] {
  const out: Frag[] = [];
  for (const m of line.matchAll(/\S+(?: \S+)*/g)) out.push({ start: m.index!, text: m[0] });
  return out;
}

function parse(text: string): List[] {
  const lines = text.split('\n');
  const lists: List[] = [];
  let list: List | null = null;
  let row: (Row & { cols: Record<string, number> }) | null = null;
  let inTitle = false;

  const finishRow = () => {
    if (row && list) {
      const { cols: _c, ...r } = row;
      list.rows.push({
        ...r,
        name: tidy(r.name),
        functionalUse: r.functionalUse ? tidy(r.functionalUse) : null,
        maxLevel: tidy(r.maxLevel),
        note: r.note ? tidy(r.note) : null,
        ...FIXES[`${list.id}:${r.sNo}`],
      });
    }
    row = null;
  };

  for (const raw of lines) {
    const line = raw.replace(/\t/g, '    ');
    if (!line.trim() || /Page \d+ of \d+/.test(line) || /^\s*Annexure 3\s*$/.test(line)) continue;

    if (/List of food additives/i.test(line)) {
      finishRow();
      const meta = LIST_META.find((m) => m.match.test(line));
      if (!meta) throw new Error(`Unknown list title: ${line.trim()}`);
      list = { id: meta.id, title: line.trim(), appliesTo: meta.appliesTo, reference: '', note: null, rows: [] };
      lists.push(list);
      inTitle = true;
      continue;
    }
    if (!list) continue;
    if (/^\s*S\.\s?No/.test(line)) {
      inTitle = false;
      continue;
    }
    if (/^\s*Note:/.test(line)) {
      finishRow();
      list.note = line.trim().replace(/^Note:\s*/, '');
      continue;
    }
    if (list.note && !row) {
      list.note += ' ' + line.trim();
      continue;
    }
    if (inTitle) {
      // Second line of a two-line title.
      if (!/^\s*(Level|Aid\)|Permitted|Max)/.test(line)) list.title += ' ' + line.trim();
      continue;
    }

    const m = line.match(/^(\s*)(\d+)\.\s+/);
    if (m) {
      finishRow();
      const frags = fragments(line.slice(m[0].length)).map((f) => ({ ...f, start: f.start + m[0].length }));
      row = { sNo: parseInt(m[2], 10), name: '', insNo: null, functionalUse: null, maxLevel: '', note: null, cols: {} };
      const [first, ...rest] = frags;
      row.name = first.text;
      row.cols.name = first.start;
      if (list.id === 'FORMAT') {
        // name | pharmaceutical function | max level
        if (rest.length === 1) {
          if (LEVEL_RE.test(rest[0].text)) {
            row.maxLevel = rest[0].text;
            row.cols.level = rest[0].start;
          } else {
            row.functionalUse = rest[0].text;
            row.cols.fn = rest[0].start;
          }
        } else if (rest.length >= 2) {
          row.functionalUse = rest[0].text;
          row.cols.fn = rest[0].start;
          row.maxLevel = rest.slice(1).map((f) => f.text).join(' ');
          row.cols.level = rest[1].start;
        }
      } else {
        // name | INS | max level | note
        let i = 0;
        if (rest[i] && INS_RE.test(rest[i].text)) {
          row.insNo = rest[i].text;
          row.cols.ins = rest[i].start;
          i++;
        }
        if (rest[i]) {
          row.maxLevel = rest[i].text;
          row.cols.level = rest[i].start;
          i++;
        }
        if (rest[i]) {
          row.note = rest.slice(i).map((f) => f.text).join(' ');
          row.cols.note = rest[i].start;
        }
      }
      continue;
    }

    // Continuation line: attach each fragment to the column it sits under.
    if (!row) continue;
    const r = row as Row & { cols: Record<string, number> };
    for (const f of fragments(line)) {
      if (list.id === 'FORMAT') {
        if (f.start < 30) r.name += ' ' + f.text;
        else if (f.start < (r.cols.level ?? 60) - 3) {
          if (f.text !== '-') r.functionalUse = (r.functionalUse ? r.functionalUse + ' ' : '') + f.text;
          else r.cols.fn = f.start;
        } else r.maxLevel = (r.maxLevel ? r.maxLevel + ' ' : '') + f.text;
      } else if (f.start > r.cols.name + 30) {
        r.note = (r.note ? r.note + ' ' : '') + f.text;
      } else {
        r.name += ' ' + f.text;
      }
    }
  }
  finishRow();

  for (const l of lists) {
    l.title = tidy(l.title);
    l.reference = `${DIRECTION}: ${l.title}`;
    for (const r of l.rows) if (r.functionalUse === '-') r.functionalUse = null;
  }
  return lists;
}

const lists = parse(fs.readFileSync(input, 'utf8'));
const expected: Record<string, number> = { FSMP: 26, FSDU: 24, HS: 40, FORMAT: 86 };
for (const l of lists) {
  const want = expected[l.id];
  const nums = l.rows.map((r) => r.sNo);
  const gaps = nums.filter((n, i) => n !== i + 1);
  if (l.rows.length !== want || gaps.length) throw new Error(`${l.id}: ${l.rows.length} rows (expected ${want}); out of order: ${gaps.join(', ')}`);
  const empty = l.rows.filter((r) => !r.maxLevel);
  if (empty.length) throw new Error(`${l.id}: no level for S.No. ${empty.map((r) => r.sNo).join(', ')}`);
}

const out = {
  sources: [
    { document: 'FSSAI Direction dated 29.03.2022 operationalising the FSS (Nutra) Regulations, 2022 (Annexure 3, pages 68–75)', file: 'data/fssai/2022-03-29_direction_nutra_regulations_2022.pdf', url: 'https://fssai.gov.in/docs/food-law/advisory/624ac1be799dbDirection_Nutra_30_03_2022.pdf' },
    { document: 'FSSAI Order dated 10.05.2022 (additional additives at GMP level)', file: 'data/fssai/2022-05-10_order_additional_additives.pdf', url: 'https://fssai.gov.in/docs/food-law/advisory/627a160339d32Order_FSS_Nutra_10_05_2022.pdf' },
    { document: 'FSSAI Direction dated 18.10.2022 re-operationalising both of the above from 01.10.2022', file: 'data/fssai/2022-10-18_direction_reoperationalisation.pdf', url: 'https://fssai.gov.in/docs/food-law/advisory/63849e4f8ba75Direction_Nutra_28_11_2022.pdf' },
  ],
  lists: [...lists, ORDER_2022_05_10],
};
fs.writeFileSync(output, JSON.stringify(out, null, 1) + '\n');
console.log(`Wrote ${path.relative(ROOT, output)}`);
for (const l of out.lists) console.log(`  ${l.id.padEnd(10)} ${String(l.rows.length).padStart(3)} rows  ${l.title.slice(0, 80)}`);

// ---- INS list (FSS (FPS&FA) Regulations, 2011, Appendix A) ----
interface InsEntry {
  slNo: number;
  insNo: string;
  name: string;
  functions: string;
}
function parseIns(text: string): InsEntry[] {
  const rows: InsEntry[] = [];
  let last: InsEntry | null = null;
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(\d+)\.?\s+(\d{3,4}\s?[a-z]?\s?(?:\([ivx]+\))?)\.?\s+(.*)$/);
    if (m) {
      const [name, ...fns] = m[3].split(/\s{2,}/);
      last = { slNo: parseInt(m[1], 10), insNo: m[2].replace(/\s+/g, ''), name: tidy(name), functions: tidy(fns.join(' ')) };
      rows.push(last);
      continue;
    }
    // Wrapped names sit in the name column (left of ~40); wrapped functions further right are dropped.
    const c = line.match(/^(\s*)(\S.*)$/);
    if (last && c && c[1].length < 40 && !/GAZETTE|Hkkx|Sl\.|^\s*No\.|Number|List|Codex|latest updates/.test(line)) {
      const frag = c[2].split(/\s{2,}/)[0];
      // A bare "1" under a name is a footnote mark in the gazette (e.g. "Mannitol" + "1").
      if (!/^\d$/.test(frag)) last.name = tidy(`${last.name} ${frag}`);
    }
  }
  return rows;
}
const ins = parseIns(fs.readFileSync(insInput, 'utf8'));
const insGaps = ins.filter((r, i) => r.slNo !== i + 1);
if (ins.length !== 555 || insGaps.length) throw new Error(`INS list: ${ins.length} rows (expected 555); out of order at ${insGaps.slice(0, 5).map((r) => r.slNo)}`);
fs.writeFileSync(
  insOutput,
  JSON.stringify(
    {
      source: 'FSS (Food Products Standards and Food Additives) Regulations, 2011, Appendix A: International Numbering System (INS) for Food Additives, list A (as published by Codex on 23.11.2005)',
      file: 'data/fssai/fss-fpsfa-regulations-2011.pdf',
      url: 'https://fssai.gov.in/docs/food-law/regulations/Food_Additives_Regulations.pdf',
      entries: ins,
    },
    null,
    1,
  ) + '\n',
);
console.log(`Wrote ${path.relative(ROOT, insOutput)}: ${ins.length} INS entries`);
