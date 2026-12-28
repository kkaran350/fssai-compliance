import rdaData from './data/rda-reference.json';
import { molarMass, SALTS, SaltInfo, elementFraction } from './chemistry';
import { normalize } from './text';
import { Quantity } from './types';
import { convertMass, isMass } from './units';

export type RdaGroup =
  | 'adult_man' | 'adult_woman' | 'elderly_man' | 'elderly_woman'
  | 'pregnant' | 'lactating_0_6m' | 'lactating_7_12m'
  | 'child_1_3' | 'child_4_6' | 'child_7_9'
  | 'boy_10_12' | 'girl_10_12' | 'boy_13_15' | 'girl_13_15' | 'boy_16_18' | 'girl_16_18';

export interface RdaRow {
  nutrient: string;
  unit: 'mg' | 'mcg';
  /** ICMR-NIN 2020 value per group; a group without a value has none in the tables used. */
  values: Partial<Record<RdaGroup, number>>;
  verified: boolean;
  note?: string;
}

export const RDA_TABLE: RdaRow[] = rdaData.nutrients as RdaRow[];
export const RDA_GROUP_LABELS: Record<RdaGroup, string> = rdaData.groups as Record<RdaGroup, string>;

/** Map Schedule I nutrient labels (and common names) to the RDA table's nutrient names. */
const MINERALS = 'calcium|magnesium|iron|zinc|iodine|selenium|copper|manganese|chromium|potassium|sodium|molybdenum|boron|chloride|phosphorus|phosphorous';

const VITAMIN_RULES: [RegExp, string][] = [
  [/^(pro)?vitamin a\b|retin|beta carotene/, 'Vitamin A'],
  [/^vitamin d\b|^vitamin d[23]\b|calciferol/, 'Vitamin D'],
  [/^vitamin e\b|tocopher/, 'Vitamin E'],
  [/^vitamin k|phyllo|menaquin|phytomenadione|menatetrenone/, 'Vitamin K'],
  [/^vitamin b1\b|thiamin/, 'Vitamin B1'],
  [/^vitamin b2\b|riboflavin/, 'Vitamin B2'],
  [/^vitamin b3\b|^niacin|^(?!chromium).*nicotin/, 'Niacin'],
  [/^vitamin b5\b|pantothen|panthenol/, 'Pantothenic acid'],
  [/^vitamin b6\b|pyridox/, 'Vitamin B6'],
  [/^vitamin b7\b|biotin/, 'Biotin'],
  [/^vitamin b9\b|fol(ic|ate)|methyltetrahydrofol/, 'Folate'],
  [/^vitamin b12\b|cobalamin/, 'Vitamin B12'],
  [/^vitamin c\b|ascorb/, 'Vitamin C'],
];

function mineralName(m: string): string {
  if (m.startsWith('phosph')) return 'Phosphorus';
  return m.charAt(0).toUpperCase() + m.slice(1);
}

/**
 * The nutrient a line or a Schedule I label refers to, using the RDA table's names.
 * Order matters: an explicit leading "Vitamin X" or "Elemental Iron (as ...)" decides first, so
 * "Elemental Iron (as Ferrous Ascorbate)" is iron and "Vitamin B5 (Calcium D-Pantothenate)" is B5.
 */
export function canonicalNutrient(label: string | null | undefined): string | null {
  if (!label) return null;
  const n = normalize(label);
  // 1. Explicit vitamin label at the start.
  if (/^(pro)?vitamin\b/.test(n)) {
    for (const [re, name] of VITAMIN_RULES) if (re.test(n)) return name;
  }
  // 2. "Elemental Zinc ...", "Zinc (as ...)", or a Schedule I nutrient label like "Zinc".
  const mineral = n.match(new RegExp(`^(?:elemental )?(${MINERALS})\\b(?: as\\b|$| elemental\\b)`));
  if (mineral) return mineralName(mineral[1]);
  // 3. A vitamin compound named anywhere ("Calcium D-Pantothenate", "Cholecalciferol").
  for (const [re, name] of VITAMIN_RULES) if (re.test(n)) return name;
  // 4. A mineral compound at the start ("Zinc sulphate monohydrate").
  const lead = n.match(new RegExp(`^(?:elemental )?(${MINERALS})\\b`));
  if (lead) return mineralName(lead[1]);
  return null;
}

export function rdaFor(nutrient: string): RdaRow | null {
  return RDA_TABLE.find((r) => r.nutrient === nutrient) ?? null;
}

/** Child and adolescent bands of ICMR-NIN 2020 Table A2: [first year, last year, group(s)]. */
const CHILD_BANDS: [number, number, RdaGroup, RdaGroup][] = [
  [1, 3, 'child_1_3', 'child_1_3'],
  [4, 6, 'child_4_6', 'child_4_6'],
  [7, 9, 'child_7_9', 'child_7_9'],
  [10, 12, 'boy_10_12', 'girl_10_12'],
  [13, 15, 'boy_13_15', 'girl_13_15'],
  [16, 18, 'boy_16_18', 'girl_16_18'],
];

/**
 * Which ICMR-NIN 2020 groups a free-text target group maps to, e.g. "Adult Males (> 18 Years)"
 * -> adult man; "Children (4-12 years)" -> child 4-6, child 7-9, boy and girl 10-12;
 * "Pregnant & Lactating Women" -> pregnant, lactating; "Adults & Elderly (> 40 Years)" -> adult and
 * elderly men and women. `unsupported` lists what the tables do not cover (infants, children of
 * unstated age).
 */
/** Youngest and oldest age (years) the target group names, or null when it gives no age. */
export function targetAges(targetGroup: string): { lo: number; hi: number } | null {
  const t = targetGroup.toLowerCase().replace(/[–—]/g, '-');
  const range = t.match(/(\d{1,2})\s*(?:-|to)\s*(\d{1,3})\s*(?:y|yr|yrs|year|years)\b/);
  if (range) return { lo: +range[1], hi: +range[2] };
  const above = t.match(/(?:>|≥|>=|above|over|\bage[sd]?\s+)\s*(\d{1,2})|(\d{1,2})\s*\+/);
  if (above) return { lo: +(above[1] ?? above[2]), hi: /child|kid|adolescent|teen/.test(t) && !/adult/.test(t) ? 18 : 200 };
  return null;
}

/** True when the product is meant for people under 18 (by words or by age). */
export function targetsChildren(targetGroup: string): boolean {
  const ages = targetAges(targetGroup);
  if (ages) return ages.lo < 18;
  return /child|kid\b|kids|adolescent|teen|toddler/.test(targetGroup.toLowerCase());
}

export function rdaGroupsForTarget(targetGroup: string): { groups: RdaGroup[]; unsupported: string[] } {
  const t = targetGroup.toLowerCase().replace(/[–—]/g, '-');
  const unsupported: string[] = [];
  const groups = new Set<RdaGroup>();
  const female = /\b(females?|women|woman|ladies|girls?|mothers?)\b/.test(t);
  const male = /\b(males?|men|man|boys?)\b/.test(t);
  const sexes = female && !male ? ['f'] : male && !female ? ['m'] : ['m', 'f'];

  const pregnant = /pregnan|expecting/.test(t);
  const lactating = /lactat|breast\s*feed|nursing/.test(t);
  const infants = /infant|neonat|newborn/.test(t) || (!lactating && /\b0\s*-\s*(6|12)\s*m/.test(t));
  if (infants) unsupported.push('infants (food supplements are not for infants)');
  const elderlyWord = /elderly|senior|geriatric|old age/.test(t);
  if (pregnant) groups.add('pregnant');
  if (lactating) {
    if (/7\s*-\s*12\s*m/.test(t)) groups.add('lactating_7_12m');
    else if (/0\s*-\s*6\s*m/.test(t)) groups.add('lactating_0_6m');
    else (groups.add('lactating_0_6m'), groups.add('lactating_7_12m'));
  }

  // Age range in years: "4-12 years", "(13 to 18 y)", "> 18 years", "60+", "above 40".
  const range = t.match(/(\d{1,2})\s*(?:-|to)\s*(\d{1,3})\s*(?:y|yr|yrs|year|years)\b/);
  const above = t.match(/(?:>|≥|>=|above|over|\bage[sd]?\s+)\s*(\d{1,2})\s*\+?\s*(?:y|yr|yrs|year|years)?\b|(\d{1,2})\s*\+\s*(?:y|yr|yrs|year|years)?/);
  let lo: number | null = null;
  let hi: number | null = null;
  if (range) [lo, hi] = [+range[1], +range[2]];
  // An open-ended "> 18 years" means adults; the elderly groups apply only from 60 or when named.
  else if (above) {
    lo = +(above[1] ?? above[2]) + (/[>]|above|over/.test(above[0]) && !/≥|>=/.test(above[0]) ? 1 : 0);
    hi = lo >= 60 ? 200 : Math.max(lo, 59);
  }
  const childWords = /child|kid|adolescent|teen|toddler|school|\bboys?\b|\bgirls?\b/.test(t);
  // "Children above 5 years" stops at 18.
  if (!range && above && childWords && !/adult/.test(t) && hi !== null) hi = Math.min(hi, 18);

  if (lo !== null && hi !== null) {
    if (lo < 18) for (const [a, b, boy, girl] of CHILD_BANDS) if (lo <= b && hi >= a) for (const s of sexes) groups.add(s === 'm' ? boy : girl);
    if (hi > 18 && !pregnant && !lactating) {
      if (lo < 60) for (const s of sexes) groups.add(s === 'm' ? 'adult_man' : 'adult_woman');
      if (hi >= 60) for (const s of sexes) groups.add(s === 'm' ? 'elderly_man' : 'elderly_woman');
    }
  } else if (childWords) {
    unsupported.push('children / adolescents of unstated age (state the age range, e.g. "Children 4-9 years")');
  } else if (!pregnant && !lactating && !infants && (!elderlyWord || /adult/.test(t))) {
    for (const s of sexes) groups.add(s === 'm' ? 'adult_man' : 'adult_woman');
  }
  if (elderlyWord && !pregnant && !lactating) for (const s of sexes) groups.add(s === 'm' ? 'elderly_man' : 'elderly_woman');

  const ORDER = Object.keys(RDA_GROUP_LABELS) as RdaGroup[];
  return { groups: ORDER.filter((g) => groups.has(g)), unsupported };
}

/** Mineral salt named in the text, choosing the longest (most specific) name. */
export function findSalt(text: string): SaltInfo | null {
  const n = ` ${normalize(text)} `;
  let best: { salt: SaltInfo; len: number } | null = null;
  for (const salt of SALTS) {
    for (const name of salt.names) {
      const nn = normalize(name);
      if (n.includes(` ${nn} `) && (!best || nn.length > best.len)) best = { salt, len: nn.length };
    }
  }
  return best?.salt ?? null;
}

/** Vitamin compounds whose label weight differs from the vitamin weight. Ratios from molar masses. */
const VITAMIN_FORMS: { names: string[]; nutrient: string; compound: string; active: string; activeCount?: number }[] = [
  { names: ['retinyl acetate'], nutrient: 'Vitamin A', compound: 'C22H32O2', active: 'C20H30O' },
  { names: ['retinyl palmitate'], nutrient: 'Vitamin A', compound: 'C36H60O2', active: 'C20H30O' },
  { names: ['pyridoxine hydrochloride'], nutrient: 'Vitamin B6', compound: 'C8H12ClNO3', active: 'C8H11NO3' },
  { names: ['thiamine mononitrate', 'thiamine nitrate'], nutrient: 'Vitamin B1', compound: 'C12H17N5O4S', active: 'C12H17N4OS' },
  { names: ['thiamine hydrochloride', 'thiamine chloride hydrochloride'], nutrient: 'Vitamin B1', compound: 'C12H18Cl2N4OS', active: 'C12H17N4OS' },
  { names: ['calcium pantothenate', 'calcium d pantothenate', 'd pantothenate calcium'], nutrient: 'Pantothenic acid', compound: 'C18H32CaN2O10', active: 'C9H17NO5', activeCount: 2 },
];

export interface NutrientConversion {
  amount: Quantity;
  notes: string[];
  /** False when the conversion relied on an assumption a person must confirm. */
  certain: boolean;
}

/**
 * Convert the declared amount to the nutrient amount, in the RDA table's unit.
 * `basis` says whether the declared amount is of the nutrient or of the compound.
 */
export function toNutrientAmount(
  nutrient: string,
  declared: Quantity,
  basis: 'nutrient' | 'compound' | 'unknown',
  text: string,
  alt: Quantity[] = [],
): NutrientConversion | null {
  const rda = rdaFor(nutrient);
  if (!rda) return null;
  const notes: string[] = [];
  let certain = true;
  let q = declared;

  // Prefer a mass quantity given alongside an IU figure: "600 IU (15 mcg)".
  if (q.unit === 'IU') {
    const massAlt = alt.find((a) => isMass(a.unit));
    if (massAlt) q = massAlt;
  }

  if (q.unit === 'IU') {
    if (nutrient === 'Vitamin D') {
      q = { value: q.value * 0.025, unit: 'mcg', raw: q.raw };
      notes.push('Converted at 1 mcg = 40 IU.');
    } else if (nutrient === 'Vitamin A' && !/carotene/.test(normalize(text))) {
      q = { value: q.value * 0.3, unit: 'mcg', raw: q.raw };
      notes.push('Converted at 1 IU = 0.3 mcg retinol.');
    } else {
      return { amount: q, notes: ['IU to mass conversion for this nutrient depends on the form; give the amount in mg/mcg.'], certain: false };
    }
  }

  if (!isMass(q.unit)) return null;

  let value = q.value;
  if (basis === 'compound') {
    const salt = findSalt(text);
    const vit = VITAMIN_FORMS.find((v) => v.nutrient === nutrient && v.names.some((nm) => normalize(text).includes(normalize(nm))));
    if (salt && salt.nutrient === nutrient) {
      const f = elementFraction(salt.formula, salt.element);
      value = value * f;
      notes.push(`${fmtPct(f)} ${nutrient.toLowerCase()} in ${salt.names[0]} (${salt.formula}).`);
      if (salt.hydrateNote) {
        notes.push(salt.hydrateNote);
        certain = false;
      }
    } else if (vit) {
      const f = (molarMass(vit.active) * (vit.activeCount ?? 1)) / molarMass(vit.compound);
      value = value * f;
      notes.push(`${fmtPct(f)} ${nutrient} activity in ${vit.names[0]}.`);
    } else if (!/^vitamin [ck]|biotin|folate|vitamin b12|vitamin b2|niacin|vitamin e|vitamin d/i.test(nutrient)) {
      notes.push('The amount looks like the weight of the compound, and its nutrient content is not in the conversion table; give the elemental amount.');
      certain = false;
    }
  } else if (basis === 'unknown' && /^(Calcium|Magnesium|Iron|Zinc|Iodine|Selenium|Copper|Manganese|Chromium|Phosphorus|Potassium)$/.test(nutrient)) {
    notes.push('Not stated whether the amount is elemental or the weight of the salt; treated as elemental.');
    certain = false;
  }

  if (nutrient === 'Vitamin A' && /carotene/.test(normalize(text))) {
    notes.push('Beta-carotene counts towards vitamin A only after a conversion factor; confirm the factor your team declares.');
    certain = false;
  }

  const converted = convertMass(value, q.unit, rda.unit)!;
  return { amount: { value: converted, unit: rda.unit, raw: q.raw }, notes, certain };
}

function fmtPct(f: number): string {
  return `${Math.round(f * 1000) / 10}%`;
}
