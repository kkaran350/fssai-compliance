/**
 * Product standards of FSS (Food Products Standards and Food Additives) Regulations, 2011, Chapter 2,
 * from the FSSAI compendium (data/fssai/fps-compendium/). Chapter 2.11 is from the 2016 consolidated
 * text, because its compendium link is broken.
 *
 * Data: src/compliance/data/product-standards.json, made by scripts/extract-product-standards.py.
 *
 * What a recipe can be checked against:
 *  - clauses that ban a class of additive ("shall not contain any added colour", "shall be free from
 *    added colouring matter", "shall not contain any preservative"), with what they still allow
 *    ("It may contain caramel but shall not contain any other added colour");
 *  - the standard's compositional requirements ("Total soluble solids ... Not less than 25.0 percent"),
 *    which need an analysis or specification, so they are listed for review.
 */
import correctionsJson from './data/standard-corrections.json';
import standardsJson from './data/product-standards.json';
import { ReviewStatus, StandardCorrections, applyCorrections, assignIds } from './standardCorrections';
import { specChecks } from './specCheck';
import { AdditiveAssessment, CheckResult } from './types';

/** A numeric limit of a standard: "Moisture Not more than 13.0 percent by weight". */
export interface StandardLimit {
  parameter: string;
  min?: number;
  max?: number;
  /** "%", "mg/kg", "mg/l", ... or "" for a number without unit (pH, acid value). */
  unit: string;
  basis: '' | 'dry' | 'salt-free';
  page: number;
  /** For a standard covering several products, the one the limit belongs to. */
  variant?: string;
  /** The row as printed. */
  text: string;
  /** Stable ID, from what was read (see standardCorrections.ts). */
  id: string;
  /** The regulatory team's review, if any. */
  review?: ReviewStatus;
}

export type RestrictionKind = 'no-colour' | 'no-preservative' | 'no-sweetener' | 'additives';

export interface ProductStandard {
  /** Sub-regulation number, e.g. "2.3.27"; numbered products within one: "2.6.1(14)". */
  no: string;
  title: string;
  chapter: string;
  /** Page within the chapter PDF. */
  page: number;
  source: string;
  version: string | null;
  /** Products named inside the standard ("1. Biscuit.-", "(1) Chilli Sauce"). */
  names: string[];
  requirements: string[];
  /** Numeric limits read from the requirement rows. */
  limits: StandardLimit[];
  /** Requirement rows with a limit that could not be read as a number. */
  otherRequirements: string[];
  restrictions: { kind: RestrictionKind; quote: string; allows?: string[]; id: string; review?: ReviewStatus }[];
  /** Length of the full text; long standards cover several products. */
  length: number;
  /** The opening of the standard (its definition). */
  text: string;
}

interface StandardsData {
  source: { document: string; files: string };
  chapters: { no: string; title: string }[];
  standards: ProductStandard[];
}
const DATA = standardsJson as unknown as StandardsData;
assignIds(DATA.standards);

export const PRODUCT_STANDARD_SOURCE = DATA.source;
export const PRODUCT_STANDARD_CHAPTERS = DATA.chapters;
/** The standards as read from the PDFs, before the team's corrections. */
export const EXTRACTED_STANDARDS: ProductStandard[] = DATA.standards;
export const STANDARD_CORRECTIONS = correctionsJson as unknown as StandardCorrections;
const APPLIED = applyCorrections(EXTRACTED_STANDARDS, STANDARD_CORRECTIONS);
/** Corrections whose limit or clause is no longer in the extracted data; a test keeps this empty. */
export const ORPHAN_CORRECTIONS = APPLIED.orphans;
/** The standards the engine uses: as read, with the team's corrections applied. */
export const PRODUCT_STANDARDS: ProductStandard[] = APPLIED.standards;

/** A standard longer than this covers several products, so a clause in it may apply to only one. */
const BROAD = 8000;

export function findStandard(no: string): ProductStandard | null {
  const v = no.trim().replace(/\s+/g, '').replace(/\.$/, '');
  if (!v) return null;
  return PRODUCT_STANDARDS.find((s) => s.no === v) ?? null;
}

/** Words too general to suggest a standard on their own. */
const GENERIC = /^(products?|foods?|standard|other|general|definition|its by products|fruits?|vegetables?|mix|mixes|powders?|sauces?|paste|pastes|water|oils?|fats?|milk|sugar|flour|meat|fish|beverages?|drinks?|syrups?|concentrate|puree|pulp|juice|whole|seeds?|leaves|dried|frozen|canned)$/;

/** "Standard for Ice Cream, Kulfi, ..." -> the product names it covers, lower case. */
function titleNames(title: string): string[] {
  const t = title
    .toLowerCase()
    .replace(/\b(whole|powder|in solid form)$/g, ' ')
    .replace(/^standards?\s+for\s+/, '')
    .replace(/\b(thermally processed|fresh or chilled or frozen|quick frozen)\b/g, ' ');
  const inParens = [...t.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const parts = [t.replace(/\([^)]*\)/g, ' '), ...inParens]
    .flatMap((p) => p.split(/[\/,&]|\bor\b|\band\b/))
    .map((p) => p.replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 3 && !GENERIC.test(p));
  return [...new Set(parts)];
}

/**
 * Standards whose title names appear in the product name, best first: "Tomato Ketchup 500 g" ->
 * 2.3.27 Tomato Ketchup and Tomato Sauce. Only a suggestion: a product's standard is the one whose
 * definition it meets.
 */
export function suggestStandards(productName: string, limit = 3): ProductStandard[] {
  const name = ` ${productName.toLowerCase().replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (name.trim().length < 3) return [];
  const hits: { s: ProductStandard; phrase: string }[] = [];
  for (const s of PRODUCT_STANDARDS) {
    let phrase = '';
    for (const n of [...titleNames(s.title), ...s.names.flatMap(titleNames)]) {
      const singular = n.replace(/(?<=[^s])s$/, '');
      const forms = [n, singular, `${singular}s`, `${singular}es`];
      if (n.length > phrase.length && forms.some((f) => name.includes(` ${f} `))) phrase = n;
    }
    if (phrase) hits.push({ s, phrase });
  }
  hits.sort((a, b) => b.phrase.length - a.phrase.length || a.s.no.localeCompare(b.s.no, undefined, { numeric: true }));
  // "ice cream" also contains "cream": drop a hit whose phrase lies inside a better one.
  const kept = hits.filter((h, i) => !hits.slice(0, i).some((b) => b.phrase !== h.phrase && b.phrase.includes(h.phrase)));
  return kept.slice(0, limit).map((h) => h.s);
}

export function citeStandard(s: ProductStandard): string {
  const where = s.source.includes('fps-compendium') ? `compendium chapter ${s.chapter}${s.version ? `, ${s.version}` : ''}, p. ${s.page}` : `2016 consolidated text, p. ${s.page}`;
  return `FSS (FPS&FA) Regulations, 2011, sub-regulation ${s.no} (${where})`;
}

// INS numbers by class (FSSAI INS list / Codex CAC/GL 36).
const PRESERVATIVES = new Set([
  '200', '201', '202', '203', '210', '211', '212', '213', '214', '215', '216', '217', '218', '219',
  '220', '221', '222', '223', '224', '225', '226', '227', '228', '234', '235', '239', '242', '249',
  '250', '251', '252', '280', '281', '282', '283', '1105',
]);
const ARTIFICIAL_SWEETENERS = new Set(['950', '951', '952', '954', '955', '956', '957', '959', '960', '961', '962', '969']);

function insBase(ins: string | null): string | null {
  const m = ins?.match(/^\s*(\d{3,4})/);
  return m ? m[1] : null;
}

export function additiveClasses(a: AdditiveAssessment): Set<'colour' | 'preservative' | 'artificial-sweetener'> {
  const out = new Set<'colour' | 'preservative' | 'artificial-sweetener'>();
  const base = insBase(a.insNo);
  const n = Number(base);
  const text = `${a.displayName} ${a.item.name} ${a.reference?.functionalClass ?? ''}`.toLowerCase();
  if ((base && n >= 100 && n < 200) || /\bcolou?r(s|ing)?\b/.test(text)) out.add('colour');
  if ((base && PRESERVATIVES.has(base)) || /\bpreservatives?\b/.test(text)) out.add('preservative');
  if ((base && ARTIFICIAL_SWEETENERS.has(base)) || /\b(artificial|non[- ]nutritive|high[- ]intensity) sweeteners?\b/.test(text)) out.add('artificial-sweetener');
  return out;
}

const KIND_CLASS = { 'no-colour': 'colour', 'no-preservative': 'preservative', 'no-sweetener': 'artificial-sweetener' } as const;
const KIND_LABEL = { 'no-colour': 'added colour', 'no-preservative': 'preservatives', 'no-sweetener': 'artificial sweeteners' } as const;

/** Whether a clause's exception ("It may contain caramel but ...") covers this additive. */
function allowed(a: AdditiveAssessment, allows: string[] | undefined): boolean {
  if (!allows?.length) return false;
  const text = `${a.displayName} ${a.item.name}`.toLowerCase();
  const base = insBase(a.insNo);
  return allows.some((x) => (x === 'caramel' ? /caramel/.test(text) || base === '150' : text.includes(x.replace(/s$/, ''))));
}

export interface StandardFindings {
  standard: ProductStandard;
  productChecks: CheckResult[];
  /** Additive rows the standard bans: index in the additives array -> check. */
  additiveChecks: Map<number, CheckResult>;
}

export function standardChecks(s: ProductStandard, additives: AdditiveAssessment[], productName = '', specification = ''): StandardFindings {
  const productChecks: CheckResult[] = [];
  const additiveChecks = new Map<number, CheckResult>();
  const cite = citeStandard(s);
  productChecks.push({ rule: 'product-standard', status: 'pass', message: `Product standard: ${s.no} ${s.title}, ${cite}.` });
  if (!s.source.includes('fps-compendium')) {
    productChecks.push({ rule: 'product-standard', status: 'review', message: `Standard ${s.no} is taken from the 2016 consolidated text of the regulations (FSSAI's compendium link for chapter 2.11 is broken); check it against the current text.` });
  }
  const broad = s.length > BROAD;
  for (const kind of ['no-colour', 'no-preservative', 'no-sweetener'] as const) {
    const clauses = s.restrictions.filter((r) => r.kind === kind);
    const disputed = clauses.find((c) => c.review?.state === 'disputed');
    if (!clauses.length) continue;
    const quote = clauses[0].quote;
    const allows = clauses.flatMap((c) => c.allows ?? []);
    additives.forEach((a, i) => {
      if (!additiveClasses(a).has(KIND_CLASS[kind]) || allowed(a, allows)) return;
      if (disputed) {
        additiveChecks.set(i, { rule: 'product-standard', status: 'review', message: `Standard ${s.no} bars ${KIND_LABEL[kind]} ("${quote}"), but the regulatory team marked this reading as possibly wrong${disputed.review?.comment ? `: ${disputed.review.comment}` : ''}.` });
        return;
      }
      const message = broad
        ? `Standard ${s.no} bars ${KIND_LABEL[kind]} for some of the products it covers: "${quote}" Check whether this applies to the product.`
        : `Standard ${s.no} ${s.title} bars ${KIND_LABEL[kind]}: "${quote}"`;
      additiveChecks.set(i, { rule: 'product-standard', status: broad ? 'review' : 'fail', message });
    });
  }
  const where = (l: StandardLimit) => `${s.no}, p. ${l.page}`;
  if (s.limits.length || specification.trim()) {
    productChecks.push(...specChecks(s, productName, specification, where));
  } else if (s.requirements.length) {
    const shown = s.requirements.slice(0, 12);
    productChecks.push({
      rule: 'product-standard-composition',
      status: 'review',
      message: `Compositional requirements of standard ${s.no} (confirm by analysis or specification): ${shown.join(' · ')}${s.requirements.length > shown.length ? ` · … ${s.requirements.length - shown.length} more lines (${cite})` : ''}`,
    });
  }
  return { standard: s, productChecks, additiveChecks };
}
