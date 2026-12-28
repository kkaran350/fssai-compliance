/** Text normalisation and similarity helpers used by the matcher. */

const ROMAN_OR_NOISE = new Set([
  'and', 'or', 'the', 'of', 'as', 'from', 'with', 'in', 'for', 'to', 'a', 'an',
  'l', 'linn', 'syn', 'now', 'known', 'ssp', 'subsp', 'var', 'sp', 'spp', 'ex',
]);

/** Words that describe the material, not its identity. Ignored when comparing names. */
export const DESCRIPTOR_WORDS = new Set([
  'extract', 'extracts', 'powder', 'powdered', 'dried', 'dry', 'standardized', 'standardised',
  'std', 'min', 'minimum', 'max', 'purified', 'pure', 'natural', 'organic', 'fine', 'granules',
  'granular', 'elemental', 'source', 'equivalent', 'eq', 'providing', 'containing', 'whole',
  'plant', 'root', 'leaf', 'leaves', 'seed', 'seeds', 'fruit', 'bark', 'rhizome', 'herb',
  'aerial', 'parts', 'part', 'flower', 'stem', 'bulb', 'gum', 'resin', 'oil', 'juice', 'fresh',
  'concentrate', 'isolate', 'grade', 'food', 'usp', 'ip', 'bp', 'fcc', 'strain', 'cfu',
  'billion', 'million', 'bn', 'mg', 'mcg', 'g', 'iu', 'ml', 'kg',
]);

/** The matcher compares every line with every Schedule name, so the same strings come back thousands of times. */
function memo<T>(fn: (s: string) => T, limit = 20000): (s: string) => T {
  const seen = new Map<string, T>();
  return (s) => {
    let v = seen.get(s);
    if (v === undefined) {
      if (seen.size >= limit) seen.clear();
      seen.set(s, (v = fn(s)));
    }
    return v;
  };
}

/** Lower-case, strip accents and punctuation, unify spelling variants. */
export const normalize = memo(normalizeText);

function normalizeText(input: string): string {
  let s = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212]/g, '-') // dashes
    .replace(/[\u2018\u2019\u201c\u201d'`"]/g, '')
    .replace(/β/g, 'beta')
    .replace(/α/g, 'alpha')
    .replace(/µ/g, 'mc');

  s = s
    .replace(/\bvit\.?\s+/g, 'vitamin ')
    .replace(/methyl\s*-?\s*sul(?:f|ph)onyl\s*-?\s*methane/g, 'methyl sulphonyl methane')
    .replace(/\bsulfate\b/g, 'sulphate')
    .replace(/\bsulfonyl\b/g, 'sulphonyl')
    .replace(/\bfibre\b/g, 'fiber')
    .replace(/\bseleno[\s-]+methionine\b/g, 'selenomethionine')
    .replace(/\bhcl\b/g, 'hydrochloride')
    .replace(/\bco[\s-]*enzyme\b/g, 'coenzyme')
    .replace(/\bcoq\s?10\b/g, 'coenzyme q10')
    .replace(/\bfructo[\s-]?oligosaccharides?\b/g, 'fructo-oligosaccharides')
    .replace(/\bfos\b/g, 'fructo-oligosaccharides')
    // "vitamin b 12" / "vitamin b-12" -> "vitamin b12"
    .replace(/\b(vitamin)\s+([abcdek])[\s-]+(\d{1,2})\b/g, '$1 $2$3')
    .replace(/[^a-z0-9+\-\s]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

/** Normalised tokens without stop words. */
export function tokens(input: string, dropDescriptors = false): string[] {
  return normalize(input)
    .split(' ')
    .filter((t) => t.length > 0 && !ROMAN_OR_NOISE.has(t))
    .filter((t) => !dropDescriptors || !DESCRIPTOR_WORDS.has(t))
    .filter((t) => !/^\d+$/.test(t) || t.length <= 2); // drop long bare numbers (strain codes, quantities)
}

/** True when every token of `needle` appears in `haystack` as a whole word, in order. */
export function containsPhrase(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const h = ` ${normalize(haystack)} `;
  const n = ` ${normalize(needle)} `;
  return h.includes(n);
}

const trigrams = memo((s: string): Set<string> => {
  const padded = `  ${s} `;
  const out = new Set<string>();
  for (let i = 0; i < padded.length - 2; i++) out.add(padded.slice(i, i + 3));
  return out;
});

/** Dice coefficient on character trigrams: tolerant of small spelling differences. */
export function trigramSimilarity(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = trigrams(na);
  const tb = trigrams(nb);
  let overlap = 0;
  for (const t of ta) if (tb.has(t)) overlap++;
  return (2 * overlap) / (ta.size + tb.size);
}

/** Share of `needle`'s identity tokens found (exactly or nearly) in `haystack`. */
export function tokenCoverage(haystack: string, needle: string): number {
  const nt = tokens(needle, true);
  if (nt.length === 0) return 0;
  const ht = tokens(haystack, true);
  let hit = 0;
  for (const t of nt) {
    if (ht.includes(t)) {
      hit++;
    } else if (t.length >= 5 && ht.some((h) => h.length >= 5 && trigramSimilarity(h, t) >= 0.75)) {
      hit += 0.9; // spelling variant, e.g. "asculus" vs "aesculus"
    }
  }
  return hit / nt.length;
}
