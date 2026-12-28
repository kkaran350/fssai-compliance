import { canonicalNutrient } from './nutrients';
import { containsPhrase, normalize, tokenCoverage, trigramSimilarity, tokens } from './text';
import { FormulationItem, MatchCandidate, RegulationDatabase, RegulationEntry } from './types';
import { REGULATION_DB } from './knowledgeBase';

/** Score at or above which a match is accepted without a person confirming it. */
export const CONFIDENT_SCORE = 0.9;
/** Score at or above which a match is offered as a suggestion. */
export const SUGGEST_SCORE = 0.65;

export interface MatchResult {
  best: MatchCandidate | null;
  alternatives: MatchCandidate[];
  /**
   * Schedule I: the nutrient the line refers to, when the form named on the line is not
   * among the permitted forms (e.g. "Vitamin B12 (Methylcobalamin)").
   */
  nutrientOnly: { nutrient: string; permittedForms: RegulationEntry[] } | null;
}

function itemText(item: FormulationItem): string {
  return [item.name, ...item.qualifiers].join(' ');
}

/** "subsp. lactis" in the query must not match an entry for "subsp. animalis". */
function subspeciesConflict(query: string, entry: RegulationEntry): boolean {
  const q = normalize(query).match(/subsp (\w+)/);
  const e = normalize(entry.name).match(/subsp (\w+)/);
  if (q && e) return q[1] !== e[1];
  if (q && !e && entry.schedule === 'IV-Probiotics') {
    // The query names a subspecies; an entry without one is a weaker (species-level) match.
    return false;
  }
  return false;
}

/** "Natural Caffeine 99%", "Curcumin 95 %": a bracket that gives a purity of 90% or more. */
function isPurityQualifier(q: string): boolean {
  const m = q.match(/(\d{2,3}(?:\.\d+)?)\s*%/);
  return !!m && Number(m[1]) >= 90 && Number(m[1]) <= 100;
}

const DERIVATIVES = [
  /adenosyl/, /hydroxy(?!chloride)/, /keto ?glutarate|\bakg\b/, /\bnitrate\b/, /silic(?:ate|ic)/, /propionyl/, /alfoscerate|\bgpc\b|phosphocholine|citicoline/,
  /acetyl/, /methylbutyrate|\bhmb\b/, /\bester\b/, /nicotinate/, /pyroglutamate/, /orotate/,
];

/** True when the line names a derivative of an amino acid or similar nutrient that the entry does not name. */
function isDerivativeOnly(text: string, entry: RegulationEntry): boolean {
  if (!(entry.schedule === 'I' && /amino/i.test(entry.group ?? '')) && !/^creatine/i.test(entry.name)) return false;
  const t = normalize(text);
  const own = normalize(`${entry.name} ${entry.form ?? ''}`);
  return DERIVATIVES.some((re) => re.test(t) && !re.test(own));
}

function scoreEntry(fullText: string, item: FormulationItem, entry: RegulationEntry): MatchCandidate | null {
  if (subspeciesConflict(fullText, entry)) return null;
  // "Elemental Iron (as Ferrous Ascorbate)": for a Schedule I vitamin/mineral the form is what
  // follows "as", so "elemental iron" in the label must not match the "Elemental iron" form.
  let text = fullText;
  if (entry.schedule === 'I' && entry.form) {
    const asForm = item.qualifiers.find((q) => /^as\s+/i.test(q));
    if (asForm) text = asForm.replace(/^as\s+/i, '');
  }
  // "Calcium Citrate Malate" is a mixed salt, not calcium citrate: an acid named on the line must be in the entry.
  if (entry.schedule === 'I' && entry.form && /\bmalate\b/i.test(text) && !/malate|malic/i.test(entry.form)) return null;
  // Names that contain a listed name but are another substance: wheat grass is not wheat bran, and
  // D-chiro-inositol is neither myo-inositol nor the sugar alcohol of Schedule IV.
  if (/\bwheat ?grass\b/i.test(text) && /triticum/i.test(entry.name)) return null;
  if (/\bchiro\b/i.test(text) && !/chiro/i.test(entry.name) && /inositol/i.test(entry.name)) return null;
  // A derivative needs its own entry: S-adenosyl methionine is not methionine, 5-hydroxytryptophan is not tryptophan.
  if (isDerivativeOnly(text, entry)) return null;
  // Omega 3-6-9 is a blend, not the omega-3 entry.
  if (/\bomega[\s-]*3[\s,&/+-]+(?:omega[\s-]*)?6\b/i.test(text) && /^omega-/i.test(entry.name)) return null;
  // Schedule I lists calcium pantothenate as the D- form only.
  if (/\bdl\b/i.test(text) && /^D-pantothenate/i.test(entry.form ?? '')) return null;
  let best = 0;
  let matchedAlias = '';

  for (const alias of entry.aliases) {
    let s = 0;
    if (containsPhrase(text, alias)) {
      // Longer phrases are more specific: "zinc sulphate" beats "zinc".
      s = 0.9 + 0.1 * Math.min(1, alias.length / 25);
    } else if (entry.schedule !== 'I') {
      // Spelling-tolerant matching only for botanical / common names. Schedule I chemical forms
      // must match exactly: "methylcobalamin" is NOT "cyanocobalamin".
      const identity = tokens(alias, true);
      if (identity.length >= 2) {
        const cov = tokenCoverage(text, alias);
        if (cov >= 0.85) s = 0.8 * cov;
      } else if (identity.length === 1 && identity[0].length >= 6) {
        // Single distinctive word, allow a spelling variant ("ashwaganda" ~ "ashwagandha").
        const near = tokens(text, true).some((t) => t.length >= 6 && trigramSimilarity(t, identity[0]) >= 0.72);
        if (near) s = 0.75;
      }
    }
    if (s > best) {
      best = s;
      matchedAlias = alias;
    }
  }
  if (best === 0) return null;

  // Schedule I: the nutrient on the line must agree with the entry's nutrient.
  if (entry.schedule === 'I' && entry.nutrient) {
    const lineNutrient = canonicalNutrient(item.name) ?? canonicalNutrient(text);
    const entryNutrient = canonicalNutrient(entry.nutrient);
    if (lineNutrient && entryNutrient && lineNutrient !== entryNutrient) {
      // "Calcium D-Pantothenate" names calcium but is vitamin B5: not a calcium source here.
      return null;
    }
    if (lineNutrient && lineNutrient === entryNutrient) best += 0.02;
  }

  // The words outside brackets name the ingredient; bracketed text is supporting detail.
  // "Curcuminoids 95% (Curcuma longa extract)" is curcuminoids first, turmeric second.
  const mainName = item.name.replace(/\([^)]*\)/g, ' ');
  if (matchedAlias && containsPhrase(mainName, matchedAlias)) best += 0.03;
  // "Coffee arabica (Natural Caffeine 99%)": a bracket that names a substance at 90% purity or more
  // says what the material is, so that substance outranks the source plant.
  if (matchedAlias && item.qualifiers.some((q) => isPurityQualifier(q) && containsPhrase(q, matchedAlias))) best += 0.1;

  // Prefer an entry that has a limit for the material basis stated on the line (extract vs powder).
  if (item.materialBasis && entry.limits.some((l) => l.kind === 'range' && l.basis === item.materialBasis)) {
    best += 0.03;
  } else if (item.materialBasis === 'extract' && /extract|isolate/i.test(entry.botanicalName ?? entry.name)) {
    best += 0.02;
  }
  // Matches a person must confirm (a probable match, never a confident one):
  // - "Bromelain (from Pineapple Stem)": the name was found only in a "from ..." source bracket, so the
  //   line names something made from that source, not the source itself;
  // - "Meso-Zeaxanthin", "CDP-Choline": the name is the tail of a different, hyphenated compound.
  if (matchedAlias && !containsPhrase(mainName, matchedAlias)) {
    const inSourceOnly = item.qualifiers.some((q) => /^from\s/i.test(q.trim()) && containsPhrase(q, matchedAlias)) &&
      !item.qualifiers.some((q) => !/^from\s/i.test(q.trim()) && containsPhrase(q, matchedAlias));
    if (inSourceOnly) best = Math.min(best, CONFIDENT_SCORE - 0.05);
  }
  if (matchedAlias && hyphenPrefixed([item.name, ...item.qualifiers].join(' '), matchedAlias)) {
    best = Math.min(best, CONFIDENT_SCORE - 0.05);
  }
  return { entry, score: Math.min(best, 1.05), matchedAlias };
}

/** Prefixes that do not change what a compound is: stereo / isomer markers and "N-" in N-acetyl names. */
const NEUTRAL_PREFIX = /^(l|d|dl|trans|cis|all|alpha|beta|gamma|delta|n|co|s|r|rs)$/i;

/** True when the alias's first word follows "Something-" in the written text: "Meso-Zeaxanthin" vs "zeaxanthin". */
function hyphenPrefixed(raw: string, alias: string): boolean {
  const first = alias.split(' ')[0];
  if (!first || first.length < 3) return false;
  const re = new RegExp(`(?:^|[^A-Za-z0-9])([A-Za-z0-9]+)-${first.replace(/[^a-z0-9]/gi, '')}(?![a-z])`, 'i');
  const m = raw.match(re);
  if (!m || NEUTRAL_PREFIX.test(m[1])) return false;
  // The alias itself may include the prefix ("beta alanine"): then it is the same name.
  return !containsPhrase(alias, `${m[1]} ${first}`);
}

export function matchItem(item: FormulationItem, db: RegulationDatabase = REGULATION_DB): MatchResult {
  const text = itemText(item);
  const candidates: MatchCandidate[] = [];
  for (const entry of db.entries) {
    const c = scoreEntry(text, item, entry);
    if (c && c.score >= SUGGEST_SCORE) candidates.push(c);
  }
  candidates.sort((a, b) => b.score - a.score || b.matchedAlias.length - a.matchedAlias.length);

  // Keep one candidate per entry and drop very weak tails.
  const seen = new Set<string>();
  const unique = candidates.filter((c) => (seen.has(c.entry.id) ? false : (seen.add(c.entry.id), true)));

  const best = unique[0] ?? null;
  const alternatives = unique.slice(1, 6);

  // Schedule I nutrient named but its form not permitted / not matched.
  let nutrientOnly: MatchResult['nutrientOnly'] = null;
  const nutrient = canonicalNutrient(item.name);
  const bestIsSameNutrient =
    best && best.entry.schedule === 'I' && canonicalNutrient(best.entry.nutrient) === nutrient;
  // "Sodium hyaluronate" names sodium, but it is listed whole (Schedule III); it is not a sodium source.
  const listedWhole =
    best && best.entry.schedule !== 'I' && best.score >= CONFIDENT_SCORE && nutrient && containsPhrase(best.matchedAlias, nutrient);
  if (nutrient && !bestIsSameNutrient && !listedWhole) {
    const forms = db.entries.filter(
      (e) => e.schedule === 'I' && e.nutrient && canonicalNutrient(e.nutrient) === nutrient && e.group !== 'Amino Acids and other nutrients',
    );
    if (forms.length) nutrientOnly = { nutrient, permittedForms: forms };
  }

  return { best, alternatives, nutrientOnly };
}
