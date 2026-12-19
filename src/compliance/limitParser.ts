import { Limit, Unit } from './types';

/**
 * Parse the "Permitted range of usage" text of one workbook row into structured limits.
 *
 * Handles the shapes found in the FSSAI Nutraceutical workbook, e.g.
 *   "15% to 100% of RDA (as per ICMR)"
 *   "As per formulation"
 *   "3-6 g (as powder - Root)\n0.5-1 g (Extract - Asgandh)"
 *   "1-3 g (Bulb) (Not recommended during pregnancy)"
 *   "250 - 1,500 mg extract/day, Max"
 *   "3 5 g (as powder)"            (dash missing in source)
 *   "2 mg/day of selenium, Max"
 * Anything it cannot read becomes { kind: 'text' } so a person reviews it.
 */
export function parseLimitText(text: string | null | undefined): { limits: Limit[]; conditions: string[] } {
  const limits: Limit[] = [];
  const conditions: string[] = [];
  if (!text || !String(text).trim()) return { limits, conditions };

  const lines = String(text)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Conditions can appear in any line, in brackets or after "Max".
    for (const c of extractConditions(line)) if (!conditions.includes(c)) conditions.push(c);

    const rda = line.match(/(\d+(?:\.\d+)?)\s*%\s*(?:to|-|–)\s*(\d+(?:\.\d+)?)\s*%\s*of\s*RDA/i);
    if (rda) {
      limits.push({ kind: 'rda', minPct: parseFloat(rda[1]), maxPct: parseFloat(rda[2]), raw: line });
      continue;
    }
    if (/as per formulation/i.test(line)) {
      limits.push({ kind: 'as-per-formulation', raw: line });
      continue;
    }
    const range = parseRangeLine(line);
    if (range) limits.push(range);
    else limits.push({ kind: 'text', raw: line });
  }
  return { limits, conditions };
}

const NUM = String.raw`(\d+(?:,\d{3})*(?:\.\d+)?)`;
const UNIT = String.raw`(mcg|mg|g|ml|drops?|IU(?:\s*\(or FCC units\))?)`;

function num(s: string): number {
  return parseFloat(s.replace(/,/g, ''));
}

function unitOf(s: string): Unit | null {
  const t = s.toLowerCase();
  if (t.startsWith('iu')) return 'IU';
  if (t === 'mcg') return 'mcg';
  if (t === 'mg') return 'mg';
  if (t === 'g') return 'g';
  if (t === 'ml') return 'ml';
  if (t === 'drops' || t === 'drop') return 'drops';
  return null;
}

function parseRangeLine(line: string): Limit | null {
  // Lines that depend on body weight or have compound wording need a person.
  if (/mg\s*\/\s*kg/i.test(line)) return null;

  const dash = String.raw`\s*(?:-|–|—|to|\s)\s*`;
  // "min-max unit" (min may carry its own unit: "500mg – 2 g", "0.5 g - 2 g")
  const r = new RegExp(String.raw`^(?:upto\s+)?${NUM}\s*${UNIT}?${dash}${NUM}\s*${UNIT}`, 'i');
  const m = line.match(r);
  let min: number | null = null;
  let max: number;
  let unit: Unit | null;
  let rest: string;
  if (m) {
    unit = unitOf(m[4]);
    if (!unit) return null;
    max = num(m[3]);
    min = num(m[1]);
    const minUnit = m[2] ? unitOf(m[2]) : unit;
    if (minUnit && minUnit !== unit) min = convertSimple(min, minUnit, unit);
    rest = line.slice(m[0].length);
  } else {
    // Single value maximum: "40 mg/day, Max", "Upto 6 g per day ..."
    const s = line.match(new RegExp(String.raw`^(?:upto\s+)?${NUM}\s*${UNIT}`, 'i'));
    if (!s) return null;
    unit = unitOf(s[2]);
    if (!unit) return null;
    max = num(s[1]);
    rest = line.slice(s[0].length);
    if (!/max|upto/i.test(line)) min = max; // a single stated dose
    if (/upto/i.test(line)) min = null;
  }
  if (min !== null && min > max) return null; // e.g. "3 5" parsed oddly; leave for a person
  // "15 mg/day of piperine", "2 mg/day of selenium": the limit is on a constituent, not the
  // ingredient itself. A person has to check it against the specification.
  if (/^\s*(?:\/\s*day|per day)?\s*of\s+[a-z]/i.test(rest)) return null;

  const { basis, qualifier } = basisFromBrackets(rest, line);
  return { kind: 'range', min, max, unit, basis, qualifier, raw: line };
}

function convertSimple(v: number, from: Unit, to: Unit): number {
  const f: Record<string, number> = { mcg: 0.001, mg: 1, g: 1000 };
  if (f[from] && f[to]) return (v * f[from]) / f[to];
  return v;
}

/** Map the bracket text to a material basis (powder, extract, ...) and a qualifier (plant part). */
export function basisFromBrackets(rest: string, whole: string): { basis: string | null; qualifier: string | null } {
  const brackets = [...rest.matchAll(/\(([^)]*)\)/g)].map((b) => b[1].trim());
  const afterUnit = rest.replace(/\([^)]*\)/g, ' ').toLowerCase();
  let basis: string | null = null;
  let qualifier: string | null = null;

  for (const b of brackets) {
    if (/not recomm|duration|pregnan|children|adults only|prolonged/i.test(b)) continue;
    const parts = b.split(/\s+[-–]\s+/);
    const head = parts[0].toLowerCase();
    const detected = detectBasis(head);
    if (detected) {
      basis = basis ?? detected;
      if (parts.length > 1) qualifier = qualifier ?? parts.slice(1).join(' - ');
    } else {
      // "(Seed)", "(Bulb)", "(Fruit / Leaf)": a plant part only
      qualifier = qualifier ?? b;
    }
  }
  if (!basis) basis = detectBasis(afterUnit) ?? detectBasis(whole.toLowerCase().includes('extract') ? 'extract' : '');
  return { basis, qualifier };
}

export function detectBasis(s: string): string | null {
  const t = s.toLowerCase();
  if (/extract|ghan|satva/.test(t)) return 'extract';
  if (/decoction|infusion/.test(t)) return 'decoction';
  if (/powder/.test(t)) return 'powder';
  if (/juice/.test(t)) return 'juice';
  if (/fresh/.test(t)) return 'fresh';
  if (/\boil\b|oleo/.test(t)) return 'oil';
  if (/pulp/.test(t)) return 'pulp';
  return null;
}

function extractConditions(line: string): string[] {
  const out: string[] = [];
  const patterns = [
    /not recomm\w*[^)\n]*/gi,
    /not more than \d+ weeks? at a stretch/gi,
    /duration of use[^)\n]*/gi,
    /for adults only/gi,
    /not more than \d+\s*mg in a single dose[^)\n]*/gi,
  ];
  for (const p of patterns) {
    for (const m of line.matchAll(p)) out.push(capitalize(m[0].trim().replace(/[.,;]+$/, '')));
  }
  return out;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
