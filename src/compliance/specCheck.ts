/**
 * Checks a product specification (one parameter per line, e.g. "Moisture: max 12.5 %") against the
 * numeric limits of its product standard (FSS (FPS&FA) Regulations, 2011, Chapter 2).
 *
 * - Parameters are matched by canonical name: "TSS" = "Total soluble solids (m/m) Salt free basis",
 *   "Acid insoluble ash" = "Ash insoluble in dilute HCl on dry basis".
 * - A spec value may be exact ("12.5 %"), a bound ("max 12.5 %", "NMT 12.5%", "≤ 12.5%") or a range
 *   ("12-13 %"). A spec maximum proves a standard maximum; it says nothing about a standard minimum.
 * - Limits on a dry basis are compared after converting the spec value with the spec's moisture
 *   (value × 100 / (100 − moisture)); salt-free TSS is TSS minus salt. Without the moisture or salt the
 *   row is sent for review.
 * - A standard that covers several products (cardamom whole, seeds, powder) has limits per variant;
 *   the variant is picked from the product name.
 */
import { CheckResult } from './types';
import type { ProductStandard, StandardLimit } from './productStandards';

export interface SpecValue {
  raw: string;
  parameter: string;
  key: string;
  /** Exact value, or the bounds the spec gives. */
  exact?: number;
  min?: number;
  max?: number;
  unit: string;
  basis: '' | 'dry' | 'salt-free' | 'as-is';
}

function normUnit(u: string): string {
  const t = u.toLowerCase().replace(/\s+/g, '');
  if (!t) return '';
  if (/^(%|percent|percent\.?|percent(by)?(mass|weight|w\/w|m\/m)?|w\/w|m\/m)$/.test(t) || /^per ?cent/.test(u.toLowerCase())) return '%';
  if (t === 'ppm' || t === 'mg/kg') return 'mg/kg';
  if (t === 'mg/l' || t === 'mg/litre' || t === 'mg/liter') return 'mg/l';
  if (t === 'g/l' || t === 'g/litre') return 'g/l';
  return t;
}

function basisOf(text: string): SpecValue['basis'] {
  const t = text.toLowerCase();
  if (/salt[\s-]*free/.test(t)) return 'salt-free';
  if (/dry\s*(matter|mass|weight)?\s*basis|on\s+dry|\bdmb\b|\bdb\b|moisture[\s-]free/.test(t)) return 'dry';
  if (/as[\s-]+is|wet\s+basis/.test(t)) return 'as-is';
  return '';
}

const SYNONYMS: [RegExp, string][] = [
  [/\b(tss|total soluble solids?|soluble solids?|brix)\b/, 'total soluble solids'],
  [/acid[\s-]*insoluble ash|ash insoluble in (dilute )?(hcl|hydrochloric acid)|\bhcl[\s-]*insoluble ash/, 'acid insoluble ash'],
  [/water[\s-]*soluble ash|ash soluble in .*water/, 'water soluble ash'],
  [/alkalinity of (water[\s-]*)?soluble ash/, 'alkalinity of soluble ash'],
  [/alcoholic acidity/, 'alcoholic acidity'],
  [/^(total |titratable )?acidity\b/, 'acidity'],
  [/\bacid value\b/, 'acid value'],
  [/peroxide value/, 'peroxide value'],
  [/free fatty acids?|\bffa\b/, 'free fatty acids'],
  [/^(total )?ash\b(?! insoluble| soluble)/, 'total ash'],
  [/\bmoisture\b|loss on drying|\blod\b|water content/, 'moisture'],
  [/crude fib(re|er)/, 'crude fibre'],
  [/dietary fib(re|er)/, 'dietary fibre'],
  [/volatile oil/, 'volatile oil'],
  [/^(total |crude )?protein\b/, 'protein'],
  [/^(total |milk |crude )?fat\b(?! free)/, 'fat'],
  [/extraneous matter|foreign matter/, 'extraneous matter'],
  [/insect[\s-]*damaged/, 'insect damaged matter'],
  [/hydroxymethylfurfural|\bhmf\b/, 'hmf'],
  [/reducing sugars?/, 'reducing sugar'],
  [/total sugars?/, 'total sugar'],
  [/^ph\b/, 'ph'],
  [/\bgluten\b/, 'gluten'],
  [/(prepared )?fruit content/, 'fruit content'],
  [/^(common )?salt\b|sodium chloride|\bnacl\b/, 'salt'],
  [/\b(lead|arsenic|cadmium|mercury|copper|iron|zinc|tin|nickel|chromium)\b/, '$1'],
];

/** Canonical name of a parameter, for matching spec lines to limits. */
export function canonicalParam(text: string): string {
  let t = text
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/\((?:m\/m|w\/w|v\/v|%|mg\/kg|ppm|mg\/l)\)/g, ' ')
    .replace(/\(?\s*(on\s+)?(dry\s*(matter|mass|weight)?\s*basis|salt[\s-]*free\s*basis|as\s+is)\s*\)?/g, ' ')
    .replace(/,?\s*(%|per\s*cent\.?|percent)(\s*(by|on)\s*(mass|weight|m\/m|w\/w))?/g, ' ')
    .replace(/,?\s*(mg\/kg|mg\/l|ppm|g\/l)\b/g, ' ')
    .replace(/\b(by mass|by weight|on dry|determined)\b/g, ' ')
    .replace(/[^a-z0-9()\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [rx, name] of SYNONYMS) {
    const m = t.match(rx);
    if (m) return name.replace('$1', m[1] ?? '');
  }
  t = t.replace(/\([^)]*\)/g, ' ').replace(/\bcontent\b/g, ' ').replace(/\s+/g, ' ').trim();
  return t;
}

const BOUND = /(max(?:imum)?\.?|min(?:imum)?\.?|nmt|nlt|not more than|not less than|less than|more than|up ?to|<=|>=|≤|≥|<|>)/i;
const NUMBER = /(\d+(?:[.,]\d+)?)\s*(?:[-–to]+\s*(\d+(?:[.,]\d+)?))?\s*(%|per\s*cent\.?|percent|mg\/kg|ppm|mg\/l(?:itre)?|g\/l(?:itre)?|[a-z]+\/[a-z0-9 ]+)?/i;

/** Parses specification lines: "Moisture: max 12.5 %", "TSS (salt free) 27%", "pH 3.8-4.2". */
export function parseSpecification(text: string): SpecValue[] {
  const out: SpecValue[] = [];
  for (const rawLine of text.split(/\r?\n|;/)) {
    const raw = rawLine.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s+/, '').trim();
    if (!raw) continue;
    // The value is the last number on the line; the parameter is the text before it (and before a bound word).
    const nums = [...raw.matchAll(new RegExp(NUMBER.source, 'gi'))].filter((m) => m.index !== undefined && m.index > 0);
    const m = nums[nums.length - 1];
    if (!m || m.index === undefined) continue;
    const before = raw.slice(0, m.index);
    const bound = before.match(new RegExp(`${BOUND.source}\\s*:?\\s*$`, 'i'));
    const paramText = (bound ? before.slice(0, bound.index) : before).replace(/[:=\-–]+\s*$/, '').trim();
    if (!/[a-z]{2}/i.test(paramText)) continue;
    const a = Number(m[1].replace(',', '.'));
    const b = m[2] ? Number(m[2].replace(',', '.')) : undefined;
    const v: SpecValue = {
      raw,
      parameter: paramText.replace(/[\s,]+$/, ''),
      key: canonicalParam(paramText),
      unit: normUnit(m[3] ?? ''),
      basis: basisOf(raw),
    };
    const w = bound?.[1].toLowerCase() ?? '';
    if (b !== undefined) {
      v.min = Math.min(a, b);
      v.max = Math.max(a, b);
    } else if (/^(max|nmt|not more|less than|up ?to|<|≤)/.test(w)) v.max = a;
    else if (/^(min|nlt|not less|more than|>|≥)/.test(w)) v.min = a;
    else v.exact = a;
    out.push(v);
  }
  return out;
}

const tokens = (s: string) => new Set(s.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((t) => t.length > 2).map((t) => t.replace(/s$/, '')));

/**
 * Which of a standard's products this one is, from its name. Limits printed before any named product
 * belong to the product of the standard's title (key ""). Each candidate scores the words of its name
 * found in the product name, less half the words not found; null if the best is tied.
 */
export function chooseVariant(limits: StandardLimit[], productName: string, title = ''): { variants: string[]; chosen: string | null } {
  const variants = [...new Set(limits.map((l) => l.variant).filter((v): v is string => !!v))];
  const hasMain = limits.some((l) => !l.variant);
  if (variants.length === 0) return { variants, chosen: '' };
  const name = tokens(productName);
  const score = (label: string) => {
    const t = [...tokens(label)].filter((w) => !['standard', 'product'].includes(w));
    const hit = t.filter((w) => name.has(w)).length;
    return hit ? hit - 0.5 * (t.length - hit) : -Infinity;
  };
  const cands = [...(hasMain ? [{ v: '', score: score(title) }] : []), ...variants.map((v) => ({ v, score: score(v) }))];
  if (cands.length === 1) return { variants, chosen: cands[0].v };
  cands.sort((x, y) => y.score - x.score);
  if (cands[0].score === -Infinity || cands[1].score === cands[0].score) return { variants, chosen: null };
  return { variants, chosen: cands[0].v };
}

/** Limits that apply to the chosen product: its own, and those of a label that covers it ("jams, jellies and marmalades" for "jams"). */
export function applicable(limits: StandardLimit[], chosen: string): StandardLimit[] {
  if (chosen === '') return limits.filter((l) => !l.variant);
  const mine = tokens(chosen);
  return limits.filter((l) => l.variant === chosen || (!!l.variant && [...mine].every((w) => tokens(l.variant!).has(w))));
}

const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

export function describeLimit(l: StandardLimit): string {
  const u = l.unit ? (l.unit === '%' ? '%' : ` ${l.unit}`) : '';
  const range = l.min !== undefined && l.max !== undefined ? `${fmt(l.min)}–${fmt(l.max)}${u}` : l.max !== undefined ? `max ${fmt(l.max)}${u}` : `min ${fmt(l.min!)}${u}`;
  const said = /dry|salt[\s-]*free/i.test(l.parameter);
  return `${l.parameter} ${range}${l.basis && !said ? ` (${l.basis === 'dry' ? 'dry basis' : 'salt-free basis'})` : ''}`;
}

function describeSpec(v: SpecValue, value?: { lo?: number; hi?: number }): string {
  const lo = value ? value.lo : v.exact ?? v.min;
  const hi = value ? value.hi : v.exact ?? v.max;
  const u = v.unit === '%' ? '%' : v.unit ? ` ${v.unit}` : '';
  if (lo !== undefined && hi !== undefined) return lo === hi ? `${fmt(lo)}${u}` : `${fmt(lo)}–${fmt(hi)}${u}`;
  return hi !== undefined ? `max ${fmt(hi)}${u}` : `min ${fmt(lo!)}${u}`;
}

/** The spec value on the limit's basis, as [lowest, highest] possible, or a reason it cannot be had. */
function onBasis(v: SpecValue, l: StandardLimit, spec: SpecValue[]): { lo?: number; hi?: number; note?: string } | { problem: string } {
  let lo = v.exact ?? v.min;
  let hi = v.exact ?? v.max;
  const want = l.basis || '';
  const have = v.basis === 'as-is' ? '' : v.basis;
  if (want === have) return { lo, hi };
  if (want === 'dry' && have === '') {
    const m = spec.find((s) => s.key === 'moisture' && s.basis !== 'dry');
    const mHi = m ? m.exact ?? m.max : undefined;
    const mLo = m ? m.exact ?? m.min ?? 0 : undefined;
    if (mHi === undefined || mHi >= 100) return { problem: 'the limit is on a dry basis; give the value on a dry basis, or the moisture' };
    const conv = (x: number | undefined, moist: number) => (x === undefined ? undefined : (x * 100) / (100 - moist));
    return { lo: conv(lo, mLo ?? 0), hi: conv(hi, mHi), note: `converted to a dry basis with moisture ${describeSpec(m!)}` };
  }
  if (want === '' && have === 'dry') {
    const m = spec.find((s) => s.key === 'moisture' && s.basis !== 'dry');
    const mHi = m ? m.exact ?? m.max : undefined;
    const mLo = m ? m.exact ?? m.min ?? 0 : undefined;
    if (mHi === undefined) return { problem: 'the spec value is on a dry basis and the limit is not; give the moisture' };
    const conv = (x: number | undefined, moist: number) => (x === undefined ? undefined : (x * (100 - moist)) / 100);
    return { lo: conv(lo, mHi), hi: conv(hi, mLo ?? 0), note: `converted from a dry basis with moisture ${describeSpec(m!)}` };
  }
  if (want === 'salt-free' && have === '') {
    const s = spec.find((x) => x.key === 'salt');
    const sHi = s ? s.exact ?? s.max : undefined;
    const sLo = s ? s.exact ?? s.min ?? 0 : undefined;
    if (sHi === undefined) return { problem: 'the limit is on a salt-free basis; give the value on that basis, or the salt content' };
    return {
      lo: lo === undefined ? undefined : lo - sHi,
      hi: hi === undefined ? undefined : hi - (sLo ?? 0),
      note: `salt-free value = value − salt ${describeSpec(s!)}`,
    };
  }
  return { problem: `the limit is on a ${want || 'as-is'} basis and the spec value on a ${have || 'as-is'} basis` };
}

/** Adds the regulatory team's review of the limit: a limit marked possibly wrong sends the row for review. */
function withReview(c: CheckResult, l: StandardLimit): CheckResult {
  const r = l.review;
  if (!r) return c;
  const who = r.checkedBy ? ` by ${r.checkedBy}` : '';
  if (r.state === 'disputed') {
    return { ...c, status: 'review', message: `${c.message} The regulatory team marked this limit as possibly misread${who}${r.comment ? `: ${r.comment}` : ''}; confirm against the standard.` };
  }
  const what = r.state === 'checked' ? 'Limit checked' : r.state === 'corrected' ? 'Limit corrected' : 'Limit added';
  return { ...c, message: `${c.message} ${what}${who} (${r.date}).` };
}

function compare(v: SpecValue, l: StandardLimit, spec: SpecValue[], where: string): CheckResult {
  const head = `${l.parameter}: spec ${describeSpec(v)} against ${describeLimit(l).slice(l.parameter.length + 1)} (${where})`;
  if (l.unit && v.unit && v.unit !== l.unit) {
    return { rule: 'spec-limit', status: 'review', message: `${head}: units differ (${v.unit} and ${l.unit}).` };
  }
  const b = onBasis(v, l, spec);
  if ('problem' in b) return { rule: 'spec-limit', status: 'review', message: `${head}: ${b.problem}.` };
  const note = b.note ? `; ${b.note}` : '';
  const unitNote = l.unit && !v.unit ? `; spec value taken as ${l.unit}` : '';
  const problems: string[] = [];
  let unknown = false;
  if (l.max !== undefined) {
    if (b.hi !== undefined) {
      if (b.hi > l.max + 1e-9) problems.push(b.lo !== undefined && b.lo > l.max + 1e-9 ? `above the maximum ${fmt(l.max)}` : `may exceed the maximum ${fmt(l.max)} (spec allows up to ${fmt(b.hi)})`);
    } else unknown = true;
  }
  if (l.min !== undefined) {
    if (b.lo !== undefined) {
      if (b.lo < l.min - 1e-9) problems.push(b.hi !== undefined && b.hi < l.min - 1e-9 ? `below the minimum ${fmt(l.min)}` : `may fall below the minimum ${fmt(l.min)} (spec allows down to ${fmt(b.lo)})`);
    } else unknown = true;
  }
  const value = b.lo !== undefined || b.hi !== undefined ? ` = ${describeSpec(v, b)}` : '';
  if (problems.length) {
    const definite = problems.every((p) => /^(above|below)/.test(p));
    return { rule: 'spec-limit', status: definite ? 'fail' : 'review', message: `${head}${value}${note}${unitNote}: ${problems.join('; ')}.` };
  }
  if (unknown) return { rule: 'spec-limit', status: 'review', message: `${head}${note}: the spec gives only the other bound, so the limit is not shown to be met.` };
  return { rule: 'spec-limit', status: 'pass', message: `${head}${value}${note}${unitNote}: within the limit.` };
}

export function specChecks(s: ProductStandard, productName: string, specText: string, cite: (l: StandardLimit) => string): CheckResult[] {
  const out: CheckResult[] = [];
  if (!s.limits.length) {
    if (specText.trim()) out.push({ rule: 'spec-limit', status: 'review', message: `No numeric limits were read from standard ${s.no}; check the specification against its text by hand.` });
    return out;
  }
  const { variants, chosen } = chooseVariant(s.limits, productName, s.title);
  if (chosen === null) {
    out.push({
      rule: 'spec-limit',
      status: 'review',
      message: `Standard ${s.no} sets limits for several products: ${[...(s.limits.some((l) => !l.variant) ? [s.title] : []), ...variants].join('; ')}. Name the product as one of them (e.g. "${variants[0]}") to check the right limits.`,
    });
    return out;
  }
  const limits = applicable(s.limits, chosen);
  const label = chosen ? ` for ${chosen}` : '';
  const spec = parseSpecification(specText);
  if (!spec.length) {
    out.push({
      rule: 'spec-limit',
      status: 'review',
      message: `Standard ${s.no}${label} sets ${limits.length} limits: ${limits.slice(0, 15).map(describeLimit).join(' · ')}${limits.length > 15 ? ` · … ${limits.length - 15} more` : ''}. Enter the product specification to check them.`,
    });
    return out;
  }
  const used = new Set<SpecValue>();
  const missing: StandardLimit[] = [];
  for (const l of limits) {
    const key = canonicalParam(l.parameter);
    const v = spec.find((x) => x.key === key);
    if (!v) {
      missing.push(l);
      continue;
    }
    used.add(v);
    out.push(withReview(compare(v, l, spec, cite(l)), l));
  }
  if (missing.length) {
    out.push({ rule: 'spec-limit', status: 'review', message: `Not in the specification (standard ${s.no}${label}): ${missing.map(describeLimit).join(' · ')}.` });
  }
  const helper = new Set(['moisture', 'salt']);
  const unused = spec.filter((x) => !used.has(x) && !helper.has(x.key));
  if (unused.length) {
    out.push({ rule: 'spec-limit', status: 'pass', message: `Specification lines with no limit in standard ${s.no}${label}: ${unused.map((x) => x.raw).join(' · ')}.` });
  }
  if (s.otherRequirements.length) {
    out.push({ rule: 'spec-limit', status: 'review', message: `Requirements of standard ${s.no} not read as numeric limits; check by hand: ${s.otherRequirements.slice(0, 6).join(' · ')}${s.otherRequirements.length > 6 ? ` · … ${s.otherRequirements.length - 6} more` : ''}` });
  }
  return out;
}
