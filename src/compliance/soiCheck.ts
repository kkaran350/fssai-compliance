/**
 * "Check an SOI": compare what a manufacturer declared in a Statement of Ingredients with what the
 * engine finds for the same ingredients. Every row gets one finding per column that was checked
 * (citation, INS, limit, %RDA) plus the engine's own checks of the quantity.
 *
 * Status: pass = the declaration agrees with the regulation; fail = the declaration is wrong and
 * must be corrected; review = a person must decide (the engine is unsure, or it is a policy choice).
 */
import { ADDITIVE_LISTS, formatIns, insEntry, matchInList, parseAdditiveLevel } from './additives';
import { evaluateFormulation } from './engine';
import { parseFormulation, servingsPerDayFromText } from './formulationParser';
import { REGULATION_DB } from './knowledgeBase';
import { CONFIDENT_SCORE, matchItem } from './matcher';
import { DeclaredProduct, DeclaredRow, DeclaredSoi } from './soiDocument';
import { canonicalNutrient } from './nutrients';
import { containsPhrase, normalize } from './text';
import {
  AdditiveAssessment,
  AdditiveListRow,
  CheckResult,
  CheckStatus,
  ComplianceReport,
  IngredientAssessment,
  ProductContext,
  RegulationDatabase,
  RegulationEntry,
} from './types';
import { convertMass, findQuantities, isMass } from './units';

// ---- Citations -----------------------------------------------------------------------------

export type ListId = 'HS' | 'FORMAT' | 'FSDU' | 'FSMP' | 'GMP-TABLE' | 'GMP-ORDER';

export interface ParsedCitation {
  kind: 'none' | 'schedule' | 'additive-list' | 'fpsfa' | 'other';
  schedule?: 'I' | 'II' | 'III' | 'IV';
  part?: 'A' | 'B';
  /** Schedule I sub-list. */
  group?: 'vitamins' | 'minerals' | 'amino' | 'nucleotides';
  /** Schedule IV sub-list. */
  sub?: 'prebiotics' | 'probiotics';
  /** S.No. as a number (Schedules II–IV, Schedule I vitamin/mineral number, list S.No.). */
  number?: number;
  /** Roman serial (Schedule I forms and amino acids). */
  roman?: string;
  list?: ListId;
  /** A numbered FSS (FPS&FA) regulation, e.g. "2.4.1", "3.2.1(18)". */
  fpsfaReg?: string;
}

const ROMAN = /^[ivxlc]+$/i;
const SCHEDULE_NUMERALS: Record<string, ParsedCitation['schedule']> = { i: 'I', ii: 'II', iii: 'III', iv: 'IV', '1': 'I', '2': 'II', '3': 'III', '4': 'IV' };

function romanValue(r: string): number {
  const v: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100 };
  let total = 0;
  const s = r.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    const a = v[s[i]];
    const b = v[s[i + 1]] ?? 0;
    total += a < b ? -a : a;
  }
  return total;
}

/** Read a citation as written in an SOI (or as the engine writes it). */
export function parseCitation(text: string): ParsedCitation {
  const t = (text || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  if (!t || /^(-+|n\/?a|nil|none|not applicable)\.?$/i.test(t)) return { kind: 'none' };
  const out: ParsedCitation = { kind: 'other' };

  const serial = t.match(/\b(?:s|sr|sl|serial)\.?\s*no\b\.?[\s.:,-]*([0-9]+|[ivxlc]+)\b(?:\s*\(\s*([ivxlc]+)\s*\))?/i);
  if (serial) {
    if (ROMAN.test(serial[1])) out.roman = serial[1].toLowerCase();
    else out.number = Number(serial[1]);
    if (serial[2]) out.roman = serial[2].toLowerCase();
  }

  if (/gmp\s*table/i.test(t)) {
    out.kind = 'additive-list';
    out.list = 'GMP-TABLE';
  } else if (/annex|additive|10\.05\.2022/i.test(t) && !/schedule\s*-?\s*(i|ii|iii|iv|[1-4])\b/i.test(t)) {
    out.kind = 'additive-list';
    if (/tablet|capsule|syrup/i.test(t)) out.list = 'FORMAT';
    else if (/special medical|fsmp/i.test(t)) out.list = 'FSMP';
    else if (/special dietary|fsdu/i.test(t)) out.list = 'FSDU';
    else if (/health supplement|nutraceutical/i.test(t)) out.list = 'HS';
    else if (/10\.05\.2022|additional/i.test(t)) out.list = 'GMP-ORDER';
    return out;
  }
  if (out.kind === 'additive-list') return out;

  const sch = t.match(/schedule\s*-?\s*(iv|iii|ii|i|[1-4])\b/i);
  if (sch) {
    out.kind = 'schedule';
    out.schedule = SCHEDULE_NUMERALS[sch[1].toLowerCase()];
    const part = t.match(/\bpart\s*-?\s*([ab])\b/i);
    if (part) out.part = part[1].toUpperCase() as 'A' | 'B';
    if (out.schedule === 'I') {
      if (/amino/i.test(t)) out.group = 'amino';
      else if (/nucleotide/i.test(t) && !/amino/i.test(t)) out.group = 'nucleotides';
      else if (/vitamin/i.test(t) && !/mineral/i.test(t)) out.group = 'vitamins';
      else if (/mineral/i.test(t) && !/vitamin/i.test(t)) out.group = 'minerals';
      // Engine style: "List of Amino Acids, (xxxii)", "Part B - Nucleotides, (i)", "S. No. 1 (ii)".
      if (!out.roman) {
        const r = t.match(/\(\s*([ivxlc]+)\s*\)/i);
        if (r) out.roman = r[1].toLowerCase();
      }
    }
    if (out.schedule === 'IV') {
      if (/probiotic/i.test(t) && !/prebiotic/i.test(t)) out.sub = 'probiotics';
      else if (/prebiotic/i.test(t) && !/probiotic/i.test(t)) out.sub = 'prebiotics';
    }
    return out;
  }

  const reg = t.match(/(?:^|[^\d.])(\d\.\d{1,2}\.\d{1,2}(?:\.\d{1,2})?(?:\s*\(\s*\d+\s*\))?)/);
  if (reg) {
    out.kind = 'fpsfa';
    out.fpsfaReg = reg[1].replace(/\s+/g, '');
  }
  return out;
}

/** Where a regulation entry sits, in the same terms as a parsed citation. */
export function entryLocation(entry: RegulationEntry): ParsedCitation {
  const c = parseCitation(entry.citation);
  const loc: ParsedCitation = { kind: 'schedule', number: c.number, roman: c.roman };
  if (entry.schedule === 'I') {
    loc.schedule = 'I';
    const g = entry.group.toLowerCase();
    loc.group = g.startsWith('vitamin') ? 'vitamins' : g.startsWith('mineral') ? 'minerals' : g.startsWith('amino') ? 'amino' : 'nucleotides';
    if (loc.group === 'amino' || loc.group === 'nucleotides') loc.number = undefined;
    loc.part = loc.group === 'vitamins' ? 'A' : loc.group === 'minerals' ? 'B' : undefined;
  } else if (entry.schedule === 'II') loc.schedule = 'II';
  else if (entry.schedule.startsWith('III')) {
    loc.schedule = 'III';
    loc.part = entry.schedule.endsWith('A') ? 'A' : 'B';
  } else if (entry.schedule.startsWith('IV')) {
    loc.schedule = 'IV';
    loc.sub = entry.schedule === 'IV-Probiotics' ? 'probiotics' : 'prebiotics';
  }
  return loc;
}

const describeLoc = (c: ParsedCitation) =>
  [
    c.schedule && `Schedule ${c.schedule}`,
    c.part && `Part ${c.part}`,
    c.group === 'amino' && 'amino acids',
    c.sub,
    c.number !== undefined && `S.No. ${c.number}`,
    c.roman && `(${c.roman})`,
  ]
    .filter(Boolean)
    .join(', ');

/** The entry a citation points to, if it points to exactly one. */
export function entryAt(c: ParsedCitation, db: RegulationDatabase = REGULATION_DB): RegulationEntry | null {
  if (c.kind !== 'schedule' || !c.schedule) return null;
  const hits = db.entries.filter((e) => {
    const l = entryLocation(e);
    if (l.schedule !== c.schedule) return false;
    if (c.schedule === 'III' && c.part && l.part !== c.part) return false;
    if (c.schedule === 'IV' && c.sub && l.sub !== c.sub) return false;
    if (c.schedule === 'I') {
      if (c.group && l.group !== c.group) return false;
      if (!c.group && c.number === undefined && l.group !== 'amino') return false; // a bare roman is read as an amino acid
      if (c.number !== undefined && l.number !== c.number) return false;
      return c.roman ? l.roman === c.roman : c.number !== undefined;
    }
    return c.number !== undefined && l.number === c.number;
  });
  return hits.length === 1 ? hits[0] : null;
}

type Finding = CheckResult & { field: 'citation' | 'ins' | 'limit' | 'rda' | 'quantity' | 'engine' | 'row' };

function compareIngredientCitation(declared: string, a: IngredientAssessment, db: RegulationDatabase): Finding {
  const field = 'citation' as const;
  const entry = a.match?.entry ?? null;
  const confident = a.checks.some((c) => c.rule === 'permitted-list' && c.status === 'pass');
  const d = parseCitation(declared);
  if (!entry) {
    // "Vitamin C", form not stated: every form shares one serial number, so the number can still be confirmed.
    const nutrient = canonicalNutrient(a.item.name);
    const forms = nutrient && d.schedule === 'I' && d.number !== undefined && d.group !== 'amino' ? db.entries.filter((e) => e.schedule === 'I' && canonicalNutrient(e.nutrient) === nutrient) : [];
    if (forms.length && forms.every((e) => entryLocation(e).number === d.number)) {
      return { field, rule: 'soi-citation', status: 'review', message: `S. No. ${d.number} is right for ${nutrient}. State which form is used, with its roman number: ${forms.map((e) => `${entryLocation(e).roman ? `(${entryLocation(e).roman}) ` : ''}${e.form ?? e.name}`).join('; ')}.` };
    }
    const why = a.checks.find((c) => c.rule === 'permitted-list')?.message ?? 'Not found in the regulation.';
    return { field, rule: 'soi-citation', status: d.kind === 'none' ? 'fail' : 'review', message: d.kind === 'none' ? `No citation given. ${why}` : `The engine could not confirm this ingredient, so the citation was not checked. ${why}` };
  }
  const right = entry.citation;
  const unsure = confident ? '' : ` (the engine's match is probable, not certain: confirm "${entry.name}")`;
  const status = (s: CheckStatus): CheckStatus => (s === 'fail' && !confident ? 'review' : s);
  if (d.kind === 'none') return { field, rule: 'soi-citation', status: status('fail'), message: `No citation given. It is ${right}${unsure}.` };
  if (d.kind === 'fpsfa') return { field, rule: 'soi-citation', status: status('fail'), message: `Cites FSS (FPS&FA) reg. ${d.fpsfaReg}, but this ingredient is listed in the Nutra Regulations 2022: ${right}${unsure}.` };
  if (d.kind === 'additive-list') return { field, rule: 'soi-citation', status: status('fail'), message: `Cites an additive list, but this is an ingredient: ${right}${unsure}.` };
  if (d.kind !== 'schedule') return { field, rule: 'soi-citation', status: 'review', message: `Citation not recognised. It should be ${right}${unsure}.` };

  const want = entryLocation(entry);
  // "Coffee Arabica (Natural Caffeine 99%)" names both the coffee extract entry and caffeine.
  const cited = entryAt(d, db);
  const line = [a.item.name, ...a.item.qualifiers].join(' ').replace(/\bcoffee (arabica|robusta)\b/gi, 'coffea $1');
  if (cited && cited.id !== entry.id && cited.aliases.some((x) => x.length > 6 && containsPhrase(line, x))) {
    return { field, rule: 'soi-citation', status: 'review', message: `The line names two listed ingredients. It cites ${describeLoc(d)}, ${cited.name}; ${entry.name} is ${right}, and its limits apply to the amount of ${entry.name.toLowerCase()}. Confirm which one describes the material, or cite both.` };
  }
  const wrongPlace =
    d.schedule !== want.schedule ||
    (want.schedule === 'III' && d.part && d.part !== want.part) ||
    (want.schedule === 'IV' && d.sub && d.sub !== want.sub) ||
    (want.schedule === 'I' && d.group && d.group !== want.group);
  if (wrongPlace) {
    return { field, rule: 'soi-citation', status: status('fail'), message: `Cites ${describeLoc(d)}; ${entry.name} is in ${right}${unsure}.` };
  }
  const serialGiven = d.number !== undefined || d.roman !== undefined;
  if (!serialGiven) return { field, rule: 'soi-citation', status: status('fail'), message: `No serial number. It is ${right}${unsure}.` };
  const numberOk = want.number === undefined || d.number === undefined || d.number === want.number;
  const romanOk = want.roman === undefined || d.roman === undefined || d.roman === want.roman;
  // Schedule I amino acids: a number written for a roman serial ("S.No. 32" for xxxii).
  const amino = want.group === 'amino' && d.roman === undefined && d.number !== undefined;
  const aminoOk = amino && want.roman ? romanValue(want.roman) === d.number : false;
  if ((numberOk && romanOk && !amino) || aminoOk) {
    return { field, rule: 'soi-citation', status: confident ? 'pass' : 'review', message: `Agrees: ${right}${unsure}.` };
  }
  const there = entryAt({ ...want, number: d.number ?? (amino ? undefined : want.number), roman: d.roman ?? (amino && d.number ? undefined : want.roman) }, db);
  const points = there && there.id !== entry.id ? ` That serial is ${there.name}.` : '';
  return { field, rule: 'soi-citation', status: status('fail'), message: `Wrong serial number (${describeLoc(d)}).${points} ${entry.name} is ${right}${unsure}.` };
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

const LIST_NAMES: Record<string, string> = {
  HS: 'the Health Supplements list',
  FORMAT: 'the tablets/capsules/syrups list',
  FSDU: 'the FSDU list',
  FSMP: 'the FSMP list',
  'GMP-TABLE': 'the GMP Table',
  'GMP-ORDER': 'the 10.05.2022 order',
};

function compareAdditiveCitation(declared: string, a: AdditiveAssessment): Finding {
  const field = 'citation' as const;
  const d = parseCitation(declared);
  const listing = a.listing;
  const engineWhy = a.checks.find((c) => c.rule === 'additive-list' && c.status !== 'pass')?.message ?? '';
  // Does the list the SOI names actually carry this additive, at that S.No.?
  const declaredList = d.list ? ADDITIVE_LISTS.find((l) => l.id === d.list) : undefined;
  const there = declaredList ? matchInList([a.item.name, ...a.item.qualifiers].join(' '), declaredList) : null;
  const rowAt = declaredList && d.number !== undefined ? declaredList.rows.find((r) => r.sNo === d.number) : undefined;

  if (d.kind === 'none') {
    return { field, rule: 'soi-citation', status: listing ? 'fail' : 'review', message: listing ? `No citation given. It is ${listing.citation}.` : `No citation given. ${engineWhy}` };
  }
  if (a.checks.some((c) => c.rule === 'additive-list' && /3\.1\.10/.test(c.message))) {
    return d.kind === 'fpsfa' && d.fpsfaReg?.startsWith('3.1.10')
      ? { field, rule: 'soi-citation', status: 'pass', message: 'Agrees: FSS (FPS&FA) reg. 3.1.10, flavouring agents.' }
      : { field, rule: 'soi-citation', status: 'fail', message: `Flavouring agents are FSS (FPS&FA) Regulations, 2011, reg. 3.1.10, not "${declared}".` };
  }
  if (d.kind === 'fpsfa') {
    return {
      field,
      rule: 'soi-citation',
      status: listing ? 'fail' : 'review',
      message: `Cites FSS (FPS&FA) reg. ${d.fpsfaReg}, an old numbering that Appendix A replaced.${listing ? ` It is ${listing.citation}.` : ` ${engineWhy}`}`,
    };
  }
  if (d.kind === 'schedule') {
    return { field, rule: 'soi-citation', status: 'review', message: `Cites a Nutra schedule for an additive. ${listing ? `As an additive it is ${listing.citation}.` : engineWhy} If it is an ingredient, move it to the ingredient table.` };
  }
  if (d.kind !== 'additive-list' || !d.list) {
    return { field, rule: 'soi-citation', status: 'review', message: `Citation not recognised.${listing ? ` It should be ${listing.citation}.` : ` ${engineWhy}`}` };
  }

  const wrongRow = rowAt && there?.row.sNo !== rowAt.sNo ? ` S.No. ${rowAt.sNo} of ${LIST_NAMES[d.list]} is ${rowAt.name}.` : '';
  const missingSerial = d.list !== 'GMP-TABLE' && d.number === undefined;
  if (listing && listing.list.id === d.list) {
    if (d.list === 'GMP-TABLE' || d.number === listing.row.sNo) return { field, rule: 'soi-citation', status: 'pass', message: `Agrees: ${listing.citation}.` };
    if (missingSerial) return { field, rule: 'soi-citation', status: 'fail', message: `No S.No. It is ${listing.citation}.` };
    return { field, rule: 'soi-citation', status: 'fail', message: `Wrong S.No.${wrongRow} It is ${listing.citation}.` };
  }
  // A different list from the engine's.
  if (there && (d.list === 'GMP-TABLE' || d.number === there.row.sNo)) {
    const alt = listing ? `the engine cites ${listing.citation}` : `the engine did not find it in a list that applies: ${engineWhy}`;
    return {
      field,
      rule: 'soi-citation',
      status: 'review',
      message: `${cap(LIST_NAMES[d.list])} does list it (S.No. ${there.row.sNo}), but for this category and format ${alt}. Confirm which list governs this product.`,
    };
  }
  if (there && missingSerial) {
    return { field, rule: 'soi-citation', status: listing ? 'fail' : 'review', message: `No S.No.; ${LIST_NAMES[d.list]} lists it at S.No. ${there.row.sNo}.${listing ? ` For this product it is ${listing.citation}.` : ` ${engineWhy}`}` };
  }
  // "Sorbitol" citing S.No. 63, "Sorbitol liquid": the listed form of the same thing.
  if (!there && !listing && rowAt && normalize(rowAt.name).startsWith(`${normalize(a.displayName)} `)) {
    return { field, rule: 'soi-citation', status: 'review', message: `S.No. ${rowAt.sNo} of ${LIST_NAMES[d.list]} is ${rowAt.name}. If that is what is used, write the name in full. Otherwise: ${engineWhy}` };
  }
  return {
    field,
    rule: 'soi-citation',
    status: listing ? 'fail' : 'review',
    message: `${there ? `Wrong S.No.${wrongRow} ${cap(LIST_NAMES[d.list])} lists it at S.No. ${there.row.sNo}.` : `${cap(LIST_NAMES[d.list])} does not list it.${wrongRow}`}${listing ? ` For this product it is ${listing.citation}.` : ` ${engineWhy}`}`,
  };
}

function compareIns(declared: string, a: AdditiveAssessment): Finding | null {
  const field = 'ins' as const;
  const raw = declared.replace(/\bINS\b|\bE(?=\d)|\bno\.?/gi, '').replace(/\s+/g, '').toLowerCase().replace(/^(?:[-\u2013\u2014.*]+|n\/?a\.?|nil|none)$/, '');
  const engine = a.insNo;
  const engineName = engine ? insEntry(engine)?.name : null;
  if (!raw) {
    if (!engine) return null;
    return { field, rule: 'soi-ins', status: 'fail', message: `INS number missing: ${formatIns(engine)}${engineName ? ` (${engineName})` : ''}.` };
  }
  if (/\d\s*[-–]\s*\d/.test(raw)) return { field, rule: 'soi-ins', status: 'fail', message: `"${declared}" is not an INS number.${engine ? ` It is ${formatIns(engine)}.` : ''}` };
  const ins = raw.match(/^\d{3,4}[a-z]?(?:\([ivx]+\))?/)?.[0];
  if (!ins) return { field, rule: 'soi-ins', status: 'review', message: `INS "${declared}" not recognised.` };
  const base = (s: string) => s.replace(/\(.*$/, '');
  if (engine && base(engine) === base(ins)) {
    return engine === ins || !engine.includes('(')
      ? { field, rule: 'soi-ins', status: 'pass', message: `Agrees: ${formatIns(engine)}.` }
      : { field, rule: 'soi-ins', status: 'review', message: `Write the full number, ${formatIns(engine)}${engineName ? ` (${engineName})` : ''}.` };
  }
  const named = insEntry(ins) ?? insEntry(`${ins}(i)`);
  const itIs = named ? ` INS ${ins} is ${named.name}.` : ` INS ${ins} is not in the FSSAI INS list.`;
  if (engine) return { field, rule: 'soi-ins', status: 'fail', message: `Wrong INS.${itIs} ${a.displayName} is ${formatIns(engine)}.` };
  // The engine has no INS for it (e.g. gelatin, vegetable oils): a declared INS that names something else is wrong.
  const close = named && normalize(named.name).split(' ').some((w) => w.length > 4 && normalize(a.item.name).includes(w));
  return close
    ? { field, rule: 'soi-ins', status: 'review', message: `INS ${ins} (${named!.name}) could not be confirmed for this additive.` }
    : { field, rule: 'soi-ins', status: 'fail', message: `Wrong INS.${itIs} ${a.displayName} has no INS number in the FSSAI lists.` };
}

/** Every amount in a text as "value unit-class", e.g. "4- 6 gm/day" → ["4000 mass", "6000 mass"]. */
export function amounts(text: string): string[] {
  const out: string[] = [];
  const t = text.toLowerCase().replace(/,(?=\d{3})/g, '');
  const re = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(mg\s*\/\s*kg|mcg|µg|mg|kg|gms?|g|ml|iu|%)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const unit = (m[3] ?? '').replace(/\s+/g, '');
    const factor: Record<string, [number, string]> = { mcg: [1e-3, 'mass'], 'µg': [1e-3, 'mass'], mg: [1, 'mass'], g: [1e3, 'mass'], gm: [1e3, 'mass'], gms: [1e3, 'mass'], kg: [1e6, 'mass'], ml: [1, 'ml'], iu: [1, 'iu'], '%': [1, '%'], 'mg/kg': [1, 'mg/kg'] };
    const [f, cls] = factor[unit] ?? [1, ''];
    for (const v of [m[1], m[2]]) if (v) out.push(`${+(Number(v) * f).toPrecision(6)} ${cls}`);
  }
  return out;
}

/** Numbers and a unit from a limit, e.g. "2,500 mg/kg" → [2500] "mg/kg"; "NMT 40gm/day" → [40] "g". */
function limitFigures(text: string): { values: number[]; unit: string } {
  const t = text.toLowerCase().replace(/,(?=\d{3})/g, '');
  const values = [...t.matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  const unit = /mg\s*\/\s*kg/.test(t) ? 'mg/kg' : /%/.test(t) ? '%' : /\bmcg|µg/.test(t) ? 'mcg' : /\bmg\b|\dmg/.test(t) ? 'mg' : /\bg(m|ms)?\b|\dg(m|ms)?\b/.test(t) ? 'g' : '';
  return { values, unit };
}

function compareIngredientLimit(declared: string, a: IngredientAssessment): Finding | null {
  const field = 'limit' as const;
  if (!declared) return null;
  const entry = a.match?.entry;
  if (!entry) return null;
  const d = limitFigures(declared);
  // Schedule I nutrients: the declared figure is usually the RDA.
  if (a.rdaPercent.length && d.values.length) {
    const declaredAmounts = amounts(declared);
    const ok = a.rdaPercent.some((r) => declaredAmounts.some((x) => amounts(`${r.rda.value} ${r.rda.unit}`).includes(x)));
    const list = [...new Set(a.rdaPercent.map((r) => `${r.rda.value} ${r.rda.unit} (${r.group.replace(/_/g, ' ')})`))].join(', ');
    return ok
      ? { field, rule: 'soi-limit', status: 'pass', message: `Agrees with the ICMR-NIN 2020 RDA: ${list}.` }
      : { field, rule: 'soi-limit', status: 'fail', message: `"${declared}" is not the ICMR-NIN 2020 RDA for this target group: ${list}.` };
  }
  const reg = entry.limitText?.trim();
  const asPerFormulation = !reg || entry.limits.every((l) => l.kind === 'as-per-formulation');
  if (asPerFormulation) {
    if (!d.values.length || /gmp|as per formulation/i.test(declared)) return { field, rule: 'soi-limit', status: 'pass', message: 'The regulation sets no limit; none is declared.' };
    return { field, rule: 'soi-limit', status: 'review', message: `The regulation sets no limit for ${entry.name} ("${reg || 'as per formulation'}"); where does "${declared}" come from?` };
  }
  const declaredAmounts = amounts(declared);
  const regAmounts = new Set(amounts(reg));
  // Unitless numbers in the regulation text ("3 mg/kg b/w ... 300mg") are matched by value too.
  const allFound = declaredAmounts.length > 0 && declaredAmounts.every((x) => regAmounts.has(x) || [...regAmounts].some((y) => y.split(' ')[0] === x.split(' ')[0] && (!y.split(' ')[1] || !x.split(' ')[1])));
  return allFound
    ? { field, rule: 'soi-limit', status: 'pass', message: `Agrees with the regulation: ${reg.replace(/\s*\n\s*/g, '; ')}.` }
    : { field, rule: 'soi-limit', status: 'fail', message: `The regulation says: ${reg.replace(/\s*\n\s*/g, '; ')}. Declared: "${declared}".` };
}

function levelAgrees(declared: string, maxLevel: string): boolean {
  if (parseAdditiveLevel(maxLevel).kind === 'gmp') return /gmp/i.test(declared);
  const d = limitFigures(declared);
  const r = limitFigures(maxLevel);
  return d.unit === r.unit && d.values.length > 0 && d.values[d.values.length - 1] === r.values[r.values.length - 1];
}

function compareAdditiveLimit(declared: string, a: AdditiveAssessment, declaredListRow: { listId: string; row: AdditiveListRow } | null): Finding | null {
  const field = 'limit' as const;
  if (!declared || !a.listing) return null;
  if (declaredListRow && declaredListRow.listId !== a.listing.list.id && !levelAgrees(declared, a.listing.row.maxLevel) && levelAgrees(declared, declaredListRow.row.maxLevel)) {
    return { field, rule: 'soi-limit', status: 'review', message: `"${declared}" is the level in ${LIST_NAMES[declaredListRow.listId]} (S.No. ${declaredListRow.row.sNo}); ${a.listing.citation} gives ${a.listing.row.maxLevel}. It depends on which list governs.` };
  }
  const level = parseAdditiveLevel(a.listing.row.maxLevel);
  const want = a.listing.row.maxLevel;
  if (level.kind === 'gmp') {
    return /gmp/i.test(declared)
      ? { field, rule: 'soi-limit', status: 'pass', message: 'Agrees: GMP.' }
      : { field, rule: 'soi-limit', status: 'fail', message: `The list permits it at GMP, not "${declared}".` };
  }
  const d = limitFigures(declared);
  const r = limitFigures(want);
  const same = d.unit === r.unit && d.values.length > 0 && d.values[d.values.length - 1] === r.values[r.values.length - 1];
  return same
    ? { field, rule: 'soi-limit', status: 'pass', message: `Agrees: ${want}.` }
    : { field, rule: 'soi-limit', status: 'fail', message: `The list gives ${want}${a.listing.list.id === 'FORMAT' ? ' (of unit weight)' : ''}, not "${declared}".` };
}

function compareRda(declared: string, a: IngredientAssessment): Finding | null {
  const field = 'rda' as const;
  const m = declared.match(/(\d+(?:\.\d+)?)\s*%?/);
  if (!m) return null;
  const v = Number(m[1]);
  if (!a.rdaPercent.length) return { field, rule: 'soi-rda', status: 'review', message: `Declares ${v}% RDA, but the engine has no RDA for this ingredient and target group.` };
  const near = a.rdaPercent.some((r) => Math.abs(r.percent - v) <= 2);
  const list = a.rdaPercent.map((r) => `${Math.round(r.percent)}% (${r.group.replace(/_/g, ' ')})`).join(', ');
  return near
    ? { field, rule: 'soi-rda', status: 'pass', message: `Agrees: ${list}.` }
    : { field, rule: 'soi-rda', status: 'fail', message: `Declares ${v}%; the engine computes ${list} from the ICMR-NIN 2020 RDA.` };
}

/** First mass in the text, in mg ("25kg", "13gm", "500 mg"), or null. */
export function massInMg(text: string): number | null {
  const m = (text || '').match(/(\d+(?:\.\d+)?)\s*(kg|kgs|gms?|grams?|g|mg|mcg|µg)\b/i);
  if (!m) return null;
  const u = m[2].toLowerCase();
  const factor = u.startsWith('kg') ? 1e6 : u.startsWith('mg') ? 1 : u === 'mcg' || u === 'µg' ? 1e-3 : 1e3;
  return Number(m[1]) * factor;
}

// ---- Product -------------------------------------------------------------------------------

export interface SoiProductResult {
  context: ProductContext;
  findings: CheckResult[];
}

/** Product context for the engine, and problems with the declared product details. */
export function productFromDeclared(p: DeclaredProduct): SoiProductResult {
  const findings: CheckResult[] = [];
  let servingSize = p.servingSize;
  let servingsText = p.servingsPerDay;

  // "Serving size: 25 kg / Serving per day: 10 g": the pack size and the serving swapped.
  const sizeMg = massInMg(servingSize);
  const perDayMg = massInMg(servingsText);
  if (sizeMg !== null && sizeMg >= 1e6) {
    if (perDayMg !== null && perDayMg < 1e6) {
      findings.push({ rule: 'soi-serving', status: 'fail', message: `Serving size "${p.servingSize}" is a pack size, and "servings per day" holds a weight ("${p.servingsPerDay}"). Checked with a ${p.servingsPerDay} serving, once a day.` });
      servingSize = p.servingsPerDay;
      servingsText = '';
    } else {
      findings.push({ rule: 'soi-serving', status: 'fail', message: `Serving size "${p.servingSize}" looks like a pack size. Limits per kg and per day cannot be checked.` });
    }
  } else if (perDayMg !== null && servingsText !== servingSize) {
    findings.push({ rule: 'soi-serving', status: 'fail', message: `"Servings per day" should be a number of servings, not a weight ("${p.servingsPerDay}").` });
    servingsText = '';
  }
  if (!servingSize) findings.push({ rule: 'soi-serving', status: 'fail', message: 'No serving size given.' });

  const count = Number(servingsText.match(/^\s*(\d+)\s*$/)?.[1]);
  const servingsPerDay = count > 0 ? count : servingsPerDayFromText(servingsText || servingSize) ?? 1;
  if (!(count > 0) && servingsPerDayFromText(servingsText || servingSize) === null) {
    findings.push({ rule: 'soi-serving', status: 'review', message: `Servings per day not stated as a number${servingsText ? ` ("${servingsText}")` : ''}; checked as 1 a day.` });
  }

  if (!p.categoryNo) findings.push({ rule: 'soi-category', status: 'fail', message: `No food category number${p.categoryName ? ` (only "${p.categoryName}")` : ''}. Nutraceuticals and health supplements are 13.6.` });
  if (!p.targetGroup) findings.push({ rule: 'soi-target', status: 'fail', message: 'No target group (age and sex); %RDA cannot be checked.' });
  if (!p.productFormat) findings.push({ rule: 'soi-format', status: 'fail', message: 'No product format (tablet, capsule, powder…); the additive lists depend on it.' });

  return {
    context: {
      productName: p.productName,
      categoryNo: p.categoryNo || '13.6',
      targetGroup: p.targetGroup,
      productFormat: p.productFormat,
      servingSize,
      servingsPerDay,
    },
    findings,
  };
}

// ---- Report --------------------------------------------------------------------------------

export interface SoiCheckRow {
  table: 'ingredient' | 'additive';
  /** Position in its table as declared (1-based). */
  index: number;
  declared: DeclaredRow;
  /** The table the row was written in, when it was moved (e.g. additives listed as ingredients). */
  declaredTable: 'ingredient' | 'additive';
  engine: {
    name: string;
    citation: string | null;
    insNo: string | null;
    limit: string | null;
    rdaPercent: string | null;
  };
  findings: Finding[];
  status: CheckStatus;
}

export interface SoiCheckReport {
  product: DeclaredProduct;
  context: ProductContext;
  productFindings: CheckResult[];
  rows: SoiCheckRow[];
  notes: string[];
  summary: { pass: number; review: number; fail: number; total: number };
  /** The engine report for the same formulation, for anyone who wants the generated SOI. */
  engineReport: ComplianceReport;
}

const RANK: Record<CheckStatus, number> = { pass: 0, review: 1, fail: 2 };
const worst = (s: CheckStatus[]) => s.reduce<CheckStatus>((w, x) => (RANK[x] > RANK[w] ? x : w), 'pass');

/** One formulation line for a declared row; " - " would split the name from the quantity. */
function lineFor(r: DeclaredRow, withIns: boolean): string {
  const name = r.name.replace(/\s+-\s+/g, ' ').replace(/\s+/g, ' ').trim();
  const ins = withIns && r.insNo && !/\(.*ins/i.test(name) ? ` (INS ${r.insNo.replace(/\bINS\b|\bno\.?/gi, '').trim()})` : '';
  const qty = r.quantity && findQuantities(r.quantity).length ? ` - ${r.quantity.replace(/\bgms?\b/gi, 'g').replace(/(\d)gms?\b/gi, '$1 g')}` : '';
  return `${name}${ins}${qty}`;
}

/** An additive-table row that cites a Nutra schedule and names a Schedule I–IV ingredient (e.g. PHGG). */
function isIngredientRow(row: DeclaredRow, db: RegulationDatabase): boolean {
  if (parseCitation(row.citation).kind !== 'schedule') return false;
  const item = parseFormulation(`Active Ingredients:\n- ${lineFor(row, false)}`)[0];
  const m = item ? matchItem(item, db).best : null;
  return !!m && m.score >= CONFIDENT_SCORE;
}

export function checkSoi(soi: DeclaredSoi, db: RegulationDatabase = REGULATION_DB): SoiCheckReport {
  const { context, findings: productFindings } = productFromDeclared(soi.product);

  // Rows written in the ingredient table that cite an additive list are checked as additives.
  const rows: { row: DeclaredRow; table: 'ingredient' | 'additive'; declaredTable: 'ingredient' | 'additive'; index: number }[] = [
    ...soi.ingredients.map((row, i) => ({ row, declaredTable: 'ingredient' as const, table: parseCitation(row.citation).kind === 'additive-list' ? ('additive' as const) : ('ingredient' as const), index: i + 1 })),
    ...soi.additives.map((row, i) => ({ row, declaredTable: 'additive' as const, table: isIngredientRow(row, db) ? ('ingredient' as const) : ('additive' as const), index: i + 1 })),
  ];

  const build = (withIns: boolean) => {
    const text = [
      'Active Ingredients:',
      ...rows.filter((r) => r.table === 'ingredient').map((r) => `- ${lineFor(r.row, false)}`),
      'Excipients:',
      ...rows.filter((r) => r.table === 'additive').map((r) => `- ${lineFor(r.row, withIns)}`),
    ].join('\n');
    return evaluateFormulation(parseFormulation(text), context, db);
  };
  // The engine identifies additives by name first, so a wrong declared INS cannot steer it. Where the
  // name alone finds nothing, the declared INS is used to identify it.
  const byName = build(false);
  const byIns = soi.additives.some((r) => r.insNo) ? build(true) : byName;

  const out: SoiCheckRow[] = [];
  let ii = 0;
  let ai = 0;
  for (const r of rows) {
    const findings: Finding[] = [];
    if (r.table !== r.declaredTable) {
      findings.push(
        r.table === 'additive'
          ? { field: 'row', rule: 'soi-table', status: 'fail', message: 'Written in the ingredient table, but it cites an additive list: list it under additives.' }
          : { field: 'row', rule: 'soi-table', status: 'fail', message: 'Written in the additive table, but it is a listed ingredient: list it under ingredients.' },
      );
    }
    if (r.table === 'ingredient') {
      const a = byName.ingredients[ii++];
      findings.push(compareIngredientCitation(r.row.citation, a, db));
      const lim = compareIngredientLimit(r.row.limit, a);
      if (lim) findings.push(lim);
      const rda = compareRda(r.row.rdaPercent, a);
      if (rda) findings.push(rda);
      if (!r.row.quantity) findings.push({ field: 'quantity', rule: 'soi-quantity', status: 'fail', message: 'No quantity per serving.' });
      else if (!a.item.quantity) findings.push({ field: 'quantity', rule: 'soi-quantity', status: 'fail', message: `Quantity "${r.row.quantity}" has no unit.` });
      const noQty = findings.some((f) => f.field === 'quantity');
      for (const c of a.checks) {
        if (c.rule === 'permitted-list' || c.status === 'pass') continue;
        if (noQty && /no quantity/i.test(c.message)) continue;
        findings.push({ ...c, field: 'engine' });
      }
      out.push({
        table: 'ingredient',
        index: r.index,
        declared: r.row,
        declaredTable: r.declaredTable,
        engine: {
          name: a.match?.entry.name ?? a.item.name,
          citation: a.match?.entry.citation ?? null,
          insNo: null,
          limit: a.match?.entry.limitText ?? null,
          rdaPercent: a.rdaPercent.length ? a.rdaPercent.map((x) => `${Math.round(x.percent)}%`).join(' / ') : null,
        },
        findings,
        status: worst(findings.map((f) => f.status)),
      });
    } else {
      const k = ai++;
      let a = byName.additives[k];
      let viaIns = false;
      if (!a.listing && !a.insNo && byIns.additives[k]?.listing) {
        a = byIns.additives[k];
        viaIns = true;
      }
      findings.push(compareAdditiveCitation(r.row.citation, a));
      if (viaIns) findings.push({ field: 'ins', rule: 'soi-ins', status: 'review', message: `Identified by the declared INS ${r.row.insNo}, not by name; confirm the name.` });
      const ins = viaIns ? null : compareIns(r.row.insNo, a);
      if (ins) findings.push(ins);
      const dc = parseCitation(r.row.citation);
      const dl = dc.list ? ADDITIVE_LISTS.find((l) => l.id === dc.list) : undefined;
      const dm = dl ? matchInList([a.item.name, ...a.item.qualifiers].join(' '), dl) : null;
      const lim = compareAdditiveLimit(r.row.limit, a, dm ? { listId: dl!.id, row: dm.row } : null);
      if (lim) findings.push(lim);
      for (const c of a.checks) if (c.rule !== 'additive-list' && c.rule !== 'ins' && c.status !== 'pass') findings.push({ ...c, field: 'engine' });
      // The engine's own list finding, when it is not about the citation (e.g. "an ingredient, not an additive").
      const moved = a.checks.find((c) => c.rule === 'additive-list' && /ingredient, not an additive/.test(c.message));
      if (moved) findings.push({ ...moved, field: 'row' });
      out.push({
        table: 'additive',
        index: r.index,
        declared: r.row,
        declaredTable: r.declaredTable,
        engine: {
          name: a.displayName,
          citation: a.listing?.citation ?? null,
          insNo: a.insNo,
          limit: a.permittedLevel,
          rdaPercent: null,
        },
        findings,
        status: worst(findings.map((f) => f.status)),
      });
    }
  }

  const summary = {
    pass: out.filter((r) => r.status === 'pass').length,
    review: out.filter((r) => r.status === 'review').length,
    fail: out.filter((r) => r.status === 'fail').length,
    total: out.length,
  };
  const notes = [...soi.notes];
  if (context.categoryNo && !/^13\.[3-6]\b/.test(context.categoryNo)) {
    notes.push(
      byName.additiveRules.basis.startsWith('Additives permitted for food category') || byName.additiveRules.basis.startsWith('No additives are permitted')
        ? `Category ${context.categoryNo} is a general food category: the additives were checked against its table in Appendix A of FSS (FPS&FA) Regulations; the ingredient rows against the Nutra schedules, which govern 13.3–13.6 only.`
        : `Category ${context.categoryNo} is outside 13.3–13.6, the categories of the Nutra Regulations, and not a food category of Appendix A. The rows were still checked against the Nutra schedules and additive lists.`,
    );
  }
  // Whole-product rules (age, category, claims, weight ...). Left out: what is already said above, in the notes or on the rows.
  const said = new Set(['servings', 'rda-reference', 'additive-schedule', 'nutra-scope', 'product-standard', 'ingredients', 'nutrient-total']);
  productFindings.push(...byName.productChecks.filter((c) => c.status !== 'pass' && !said.has(c.rule)));
  return { product: soi.product, context, productFindings, rows: out, notes, summary, engineReport: byName };
}
