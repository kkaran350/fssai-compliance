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

// ---- FSS (FPS&FA) Regulations, Appendix A, Version 3 (01.08.2025) ----
// data/fssai/gmp-table.txt: "GMP Table Provisions For all Food Categories" and "Annex to GMP Table".
// data/fssai/annex1-groups.txt: "Annexure-1", the additive groups (BENZOATES, ...) used in Tables 1-15.

const APPENDIX_A = {
  document: 'FSS (Food Products Standards and Food Additives) Regulations, 2011, Appendix A, Version 3 (01.08.2025), FSSAI compendium',
  file: 'data/fssai/fpsfa-appendix-a-v3-2025-08-01.pdf',
  url: 'https://fssai.gov.in/docs/food-law/regulations/compendium/food-products-standards/Appendix%20A(4).pdf',
};

const INS_TOKEN = String.raw`\d{3,4}\s?[a-z]?\s?(?:\(\s*[ivx]+\s*\))?(?:\s*,\s*\(\s*[ivx]+\s*\))*`;
const isFooter = (l: string) => /V\s?e\s?r\s?s\s?i\s?o\s?n\s+3|^\s*\d{1,3}\s*$/.test(l);

/** "322(i), (ii)" -> ["322(i)", "322(ii)"]; "470 (iii)" -> ["470(iii)"]. */
function expandIns(token: string): string[] {
  const t = token.replace(/\s+/g, '');
  const m = t.match(/^(\d{3,4}[a-z]?)((?:\([ivx]+\))(?:,\([ivx]+\))*)?$/);
  if (!m) return [t];
  if (!m[2]) return [m[1]];
  return m[2].split(',').map((s) => m[1] + s);
}

function parseGmpTable(text: string) {
  const lines = text.split('\n');
  const annexAt = lines.findIndex((l) => /ANNEX TO GMP Table/i.test(l));
  const rows: Row[] = [];
  let last: Row | null = null;
  const rowRe = new RegExp(String.raw`^\s*\[?\s*(${INS_TOKEN})\s+(\S.*?)\]?\s*$`);
  for (const line of lines.slice(0, annexAt)) {
    if (!line.trim() || isFooter(line) || /^\s*INS No\.|GMP Table Provisions|following additives|except those categories|conditions\s*$|Good Manufacturing Practice/i.test(line)) continue;
    const m = line.match(rowRe);
    if (m) {
      for (const ins of expandIns(m[1])) {
        last = { sNo: rows.length + 1, name: tidy(m[2]), insNo: ins, functionalUse: null, maxLevel: 'GMP', note: null };
        rows.push(last);
      }
      continue;
    }
    if (last) {
      const cont = tidy(line.replace(/\]\s*$/, ''));
      // Wrapped name; applies to every row expanded from the same line.
      for (const r of rows.filter((x) => x.name === last!.name)) r.name = tidy(`${r.name} ${cont}`);
    }
  }
  const excluded: string[] = [];
  for (const line of lines.slice(annexAt)) {
    // "  5. 1.2 ...", "[60A 11.1.6 ...", or a category printed alone with its item number on the next line.
    const m = line.match(/^\s*\[?\s*(?:\d+[A-Z]?\.?\s+)?(\d{1,2}(?:\.\d+)+)(?:\s|$)/);
    if (m) excluded.push(m[1]);
  }
  if (rows.length !== 184) throw new Error(`GMP Table: expected 184 rows (183 lines, 322(i),(ii) split), got ${rows.length}`);
  if (excluded.length !== 90) throw new Error(`GMP Table annex: expected 90 categories (items 1-86 and 60A-60D), got ${excluded.length}`);
  return { rows, excluded };
}

const GROUP_ORDER = [
  'SULFITES', 'PHOSPHATES', 'RIBOFLAVINS', 'ASCORBYL ESTERS', 'BENZOATES', 'CAROTENOIDS',
  'CHLOROPHYLLS AND CHLOROPHYLLINS, COPPER COMPLEXES', 'HYDROXYBENZOATES, PARA-', 'NITRITES', 'QUILLAIA EXTRACTS',
  'SODIUM ALUMINIUM PHOSPHATES', 'STEAROYL LACTYLATES', 'THIODIPROPIONATES', 'TOCOPHEROLS', 'SACCHARINS', 'SORBATES',
  'POLYSORBATES', 'POLYOXYETHYLENE STEARATES', 'IRON OXIDES', 'FERROCYANIDES', 'TARTRATES',
  'ETHYLENE DIAMINE TETRA ACETATES', 'SORBITAN ESTERS OF FATTY ACIDS',
];

function parseGroups(text: string) {
  const letters = (s: string) => s.replace(/[^A-Z]/g, '');
  const groups: { name: string; members: { name: string; insNo: string }[] }[] = [];
  let next = 0;
  let lastMember: { name: string; insNo: string } | null = null;
  const insEnd = /\s(\d\s?\d{2,3}[a-z]?(?:\([ivx]+\)?)?)\s*$/;
  for (const raw of text.split('\n')) {
    if (/^Note No\./.test(raw)) break;
    if (!raw.trim() || isFooter(raw) || /Group Name|^\s*No\.\s*$|Annexure-1|All capital and bold|as listed below/.test(raw)) continue;
    let line = raw.replace(/^\s*\[\s*/, '').replace(/\]\s*$/, '');
    // Leading upper-case words are (part of) a group name.
    const capsMatch = line.match(/^\s*((?:[A-Z][A-Z,\-'.]*\s+)*[A-Z][A-Z,\-'.]*)(?=\s|$)/);
    const caps = capsMatch && !/[a-z]/.test(capsMatch[1]) ? capsMatch[1] : '';
    if (caps && next < GROUP_ORDER.length && letters(caps).length >= 2 && letters(GROUP_ORDER[next]).startsWith(letters(caps))) {
      groups.push({ name: GROUP_ORDER[next++], members: [] });
    }
    if (caps) line = line.slice(capsMatch![0].length);
    const g = groups[groups.length - 1];
    if (!g) continue;
    const ins = line.match(insEnd);
    if (ins) {
      lastMember = { name: tidy(line.slice(0, ins.index)), insNo: ins[1].replace(/\s+/g, '') };
      g.members.push(lastMember);
    } else if (line.trim() === ')' && lastMember) {
      lastMember.insNo += ')';
    } else if (line.trim() && lastMember && g.members.includes(lastMember)) {
      lastMember.name = tidy(`${lastMember.name} ${line}`);
    }
  }
  // Typo in the printed Annexure-1 ("Tripotassium ydrogen phosphate"); Codex name for 340(iii).
  for (const g of groups) for (const m of g.members) if (m.insNo === '340(iii)') m.name = 'Tripotassium phosphate';
  if (next !== GROUP_ORDER.length) throw new Error(`Annexure-1: found ${next} of ${GROUP_ORDER.length} groups`);
  return groups;
}

/**
 * Rule 127 of the Drugs and Cosmetics Rules, 1945: colours permitted in drugs. Annexure 3 permits
 * these in tablets/capsules/syrups (S.No. 52). Transcribed by hand from the Indian Kanoon text of
 * the rule (data/fssai/dc-rules-1945-rule-127-indiankanoon.pdf).
 */
const RULE_127 = {
  title: 'Rule 127, Drugs and Cosmetics Rules, 1945: colours permitted in drugs',
  source: 'Drugs and Cosmetics Rules, 1945, Rule 127 (as amended; text from indiankanoon.org/doc/43130809)',
  file: 'data/fssai/dc-rules-1945-rule-127-indiankanoon.pdf',
  lakes: 'The aluminium or calcium salts (lakes) of any of the water-soluble colours listed are also permitted.',
  colours: [
    ['Natural', 'Annatto', null], ['Natural', 'Carotene', null], ['Natural', 'Chlorophyll', null], ['Natural', 'Cochineal', null],
    ['Natural', 'Curcumin', null], ['Natural', 'Red oxide of iron', null], ['Natural', 'Yellow oxide of iron', null],
    ['Natural', 'Titanium dioxide', null], ['Natural', 'Black oxide of iron', null], ['Natural', 'Titanium dioxide coated mica pearlescent pigments', null],
    ['Artificial', 'Caramel', null], ['Artificial', 'Riboflavine', null],
    ['Coal tar (green)', 'Quinazarine Green SS', '61565'], ['Coal tar (green)', 'Alizarin Cyanine Green F', '61570'], ['Coal tar (green)', 'Fast Green FCF', '42053'],
    ['Coal tar (yellow)', 'Tartrazine', '19140'], ['Coal tar (yellow)', 'Sunset Yellow FCF', '15985'], ['Coal tar (yellow)', 'Quinoline Yellow WS', '47005'],
    ['Coal tar (red)', 'Erythrosine', '45430'], ['Coal tar (red)', 'Eosin YS (Eosine G)', '45380'], ['Coal tar (red)', 'Toney Red (Sudan III)', '26100'],
    ['Coal tar (red)', 'Ponceau 4R', '16255'], ['Coal tar (red)', 'Carmoisine', '14720'],
    ['Coal tar (blue)', 'Indigo Carmine', '73015'], ['Coal tar (blue)', 'Brilliant Blue FCF', '42090'],
    ['Coal tar (orange)', 'Orange G', '16230'], ['Coal tar (brown)', 'Resorcin Brown', '20170'], ['Coal tar (black)', 'Naphthol Blue Black', '20470'],
  ].map(([cls, name, ci]) => ({ class: cls, name, colourIndex: ci })),
};

const gmp = parseGmpTable(fs.readFileSync(path.join(ROOT, 'data', 'fssai', 'gmp-table.txt'), 'utf8'));
const groups = parseGroups(fs.readFileSync(path.join(ROOT, 'data', 'fssai', 'annex1-groups.txt'), 'utf8'));
const appendixOut = path.join(ROOT, 'src', 'compliance', 'data', 'appendix-a.json');
fs.writeFileSync(
  appendixOut,
  JSON.stringify(
    {
      source: APPENDIX_A,
      gmpTable: {
        id: 'GMP-TABLE',
        title: 'GMP Table: additives permitted in all food categories at GMP',
        appliesTo: 'All food categories except those in the Annex to the GMP Table (no category 13 is excluded)',
        reference: `${APPENDIX_A.document}: GMP Table Provisions For all Food Categories`,
        note: 'Food categories in the Annex to the GMP Table are excluded.',
        rows: gmp.rows,
      },
      gmpExcludedCategories: gmp.excluded,
      groups,
      rule127: RULE_127,
    },
    null,
    1,
  ) + '\n',
);
console.log(`Wrote ${path.relative(ROOT, appendixOut)}: GMP Table ${gmp.rows.length} rows, ${gmp.excluded.length} excluded categories, ${groups.length} groups (${groups.reduce((s, g) => s + g.members.length, 0)} members), Rule 127 ${RULE_127.colours.length} colours`);
