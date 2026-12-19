import { MassUnit, Quantity, Unit } from './types';

const MASS_FACTOR_MG: Record<MassUnit, number> = { mcg: 0.001, mg: 1, g: 1000 };

export function isMass(unit: Unit): unit is MassUnit {
  return unit === 'mcg' || unit === 'mg' || unit === 'g';
}

/** Convert between mass units. Returns null for non-mass units. */
export function convertMass(value: number, from: Unit, to: Unit): number | null {
  if (!isMass(from) || !isMass(to)) return null;
  return (value * MASS_FACTOR_MG[from]) / MASS_FACTOR_MG[to];
}

/** Canonical unit for a unit token found in text, or null if it is not a unit we handle. */
export function canonicalUnit(token: string): Unit | null {
  const t = token.toLowerCase().replace(/\s+/g, '').replace(/\./g, '');
  if (['mcg', 'µg', 'ug', 'μg', 'microgram', 'micrograms', 'mcgre', 'mcgrae'].includes(t)) return 'mcg';
  if (['mg', 'milligram', 'milligrams', 'mgte', 'mgne', 'mgdfe'].includes(t)) return 'mg';
  if (['g', 'gm', 'gms', 'gram', 'grams'].includes(t)) return 'g';
  if (['iu', 'iunits'].includes(t)) return 'IU';
  if (['ml', 'millilitre', 'milliliter'].includes(t)) return 'ml';
  if (['cfu'].includes(t)) return 'CFU';
  if (['drop', 'drops'].includes(t)) return 'drops';
  return null;
}

/** Format a number for a document: up to 3 significant decimals, no trailing zeros. */
export function fmt(n: number): string {
  if (!isFinite(n)) return String(n);
  if (Math.abs(n) >= 100) return String(Math.round(n * 10) / 10);
  if (Math.abs(n) >= 1) return String(Math.round(n * 100) / 100);
  return String(Math.round(n * 1000) / 1000);
}

export function formatQuantity(q: Quantity): string {
  if (q.unit === 'CFU') return formatCfu(q.value);
  return `${fmt(q.value)} ${q.unit}`;
}

export function formatCfu(value: number): string {
  const exp = Math.floor(Math.log10(value));
  const mantissa = value / Math.pow(10, exp);
  const m = Math.round(mantissa * 100) / 100;
  return `${m} x 10^${exp} CFU`;
}

const NUM = String.raw`(\d+(?:[.,]\d+)*)`;
const MULTIPLIER: Record<string, number> = {
  billion: 1e9, bn: 1e9, b: 1e9, million: 1e6, mn: 1e6, m: 1e6, lakh: 1e5, crore: 1e7,
};

function toNumber(s: string): number {
  // "1,500" -> 1500 ; "2,5" (decimal comma) -> 2.5
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return parseFloat(s.replace(/,/g, ''));
  return parseFloat(s.replace(',', '.'));
}

/**
 * Find every quantity in a piece of text, in order of appearance.
 * Understands "600 IU", "15 mcg", "1.5 g", "2.5 Billion CFU", "2.5 x 10^9 CFU", "1x10^9 cfu".
 */
export function findQuantities(text: string): Quantity[] {
  const found: { index: number; q: Quantity }[] = [];
  const taken: [number, number][] = [];
  const overlaps = (s: number, e: number) => taken.some(([a, b]) => s < b && e > a);

  // Scientific notation CFU: 2.5 x 10^9 CFU, 1 × 10⁹ CFU
  const sci = new RegExp(String.raw`${NUM}\s*[x×*]\s*10\s*(?:\^|e)?\s*(\d{1,2})\s*cfu`, 'gi');
  for (const m of text.matchAll(sci)) {
    const v = toNumber(m[1]) * Math.pow(10, parseInt(m[2], 10));
    found.push({ index: m.index!, q: { value: v, unit: 'CFU', raw: m[0] } });
    taken.push([m.index!, m.index! + m[0].length]);
  }

  // Worded CFU: 2.5 Billion CFU, 5 bn cfu
  const worded = new RegExp(String.raw`${NUM}\s*(billion|bn|million|mn|lakh|crore|b|m)\s*cfu`, 'gi');
  for (const m of text.matchAll(worded)) {
    if (overlaps(m.index!, m.index! + m[0].length)) continue;
    const v = toNumber(m[1]) * MULTIPLIER[m[2].toLowerCase()];
    found.push({ index: m.index!, q: { value: v, unit: 'CFU', raw: m[0] } });
    taken.push([m.index!, m.index! + m[0].length]);
  }

  // Plain number + unit
  const plain = new RegExp(
    String.raw`(?<![\w.])${NUM}\s*(mcg|µg|μg|ug|mg|gms?|grams?|g|i\.?u\.?|ml|cfu|drops?)(?![a-z])`,
    'gi',
  );
  for (const m of text.matchAll(plain)) {
    if (overlaps(m.index!, m.index! + m[0].length)) continue;
    const unit = canonicalUnit(m[2]);
    if (!unit) continue;
    found.push({ index: m.index!, q: { value: toNumber(m[1]), unit, raw: m[0].trim() } });
    taken.push([m.index!, m.index! + m[0].length]);
  }

  return found.sort((a, b) => a.index - b.index).map((f) => f.q);
}
