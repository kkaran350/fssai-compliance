/**
 * Corrections by the regulatory team to the product-standard data read from the PDFs.
 *
 * The team checks the limits workbook (src/utils/standardsExcel.ts) and the import
 * (src/compliance/correctionsImport.ts, `npm run import:corrections`) turns their marks into
 * src/compliance/data/standard-corrections.json. That file is applied on top of the extracted data when
 * it is loaded, so running the extractor again keeps the corrections. Each limit and clause has a stable
 * ID made from what was read (standard, product, parameter, printed row), which the workbook carries.
 */
import type { ProductStandard, RestrictionKind, StandardLimit } from './productStandards';

export interface Review {
  checkedBy?: string;
  comment?: string;
  /** Date the correction was imported (YYYY-MM-DD). */
  date: string;
}

export type LimitCorrection = Review &
  (
    | { action: 'confirm' }
    | { action: 'delete' }
    /** Marked wrong without a corrected value: comparisons with it are sent for review. */
    | { action: 'dispute' }
    | { action: 'edit'; set: Partial<Pick<StandardLimit, 'parameter' | 'min' | 'max' | 'unit' | 'basis' | 'variant'>> & { clear?: ('min' | 'max' | 'variant')[] } }
  );

export type AddedLimit = Review & { standard: string } & Omit<StandardLimit, 'id' | 'review'>;

export type ClauseCorrection = Review & { action: 'confirm' | 'delete' | 'dispute' };

export interface StandardCorrections {
  version: 1;
  limits: Record<string, LimitCorrection>;
  added: AddedLimit[];
  clauses: Record<string, ClauseCorrection>;
}

export const EMPTY_CORRECTIONS: StandardCorrections = { version: 1, limits: {}, added: [], clauses: {} };

/** Status of a limit or clause after the team's review, for reports and the workbook. */
export interface ReviewStatus {
  state: 'checked' | 'corrected' | 'disputed' | 'added';
  checkedBy?: string;
  comment?: string;
  date: string;
}

// Two FNV-1a hashes with different seeds: 64 bits, written in base 36.
function fnv(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
function hashId(prefix: string, text: string): string {
  return `${prefix}-${fnv(text, 2166136261).toString(36)}${fnv(text, 0x9747b28c).toString(36)}`;
}

/** Gives every limit and clause of the extracted data its stable ID (in place). Same content twice: "-2", "-3". */
export function assignIds(standards: ProductStandard[]): void {
  const seen = new Map<string, number>();
  const unique = (id: string) => {
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return n === 1 ? id : `${id}-${n}`;
  };
  for (const s of standards) {
    for (const l of s.limits) l.id = unique(hashId('L', [s.no, l.variant ?? '', l.parameter, l.text].join('|')));
    for (const r of s.restrictions) r.id = unique(hashId('C', [s.no, r.kind, r.quote].join('|')));
  }
}

export interface Applied {
  standards: ProductStandard[];
  /** Corrections whose limit or clause is no longer in the extracted data (the extractor changed). */
  orphans: string[];
}

/** The extracted standards with the corrections applied; the input is not changed. */
export function applyCorrections(base: ProductStandard[], c: StandardCorrections): Applied {
  const used = new Set<string>();
  const orphans: string[] = [];
  const standards = base.map((s) => {
    const limits: StandardLimit[] = [];
    for (const l of s.limits) {
      const corr = c.limits[l.id];
      if (!corr) {
        limits.push(l);
        continue;
      }
      used.add(l.id);
      const review: ReviewStatus = { state: 'checked', checkedBy: corr.checkedBy, comment: corr.comment, date: corr.date };
      if (corr.action === 'delete') continue;
      if (corr.action === 'confirm') limits.push({ ...l, review });
      else if (corr.action === 'dispute') limits.push({ ...l, review: { ...review, state: 'disputed' } });
      else {
        const next: StandardLimit = { ...l, ...corr.set, review: { ...review, state: 'corrected' } };
        delete (next as { clear?: unknown }).clear;
        for (const k of corr.set.clear ?? []) delete next[k];
        limits.push(next);
      }
    }
    for (const a of c.added.filter((x) => x.standard === s.no)) {
      const { standard, checkedBy, comment, date, ...limit } = a;
      void standard;
      limits.push({ ...limit, id: addedId(a), review: { state: 'added', checkedBy, comment, date } });
    }
    const restrictions = s.restrictions.flatMap((r) => {
      const corr = c.clauses[r.id];
      if (!corr) return [r];
      used.add(r.id);
      if (corr.action === 'delete') return [];
      return [{ ...r, review: { state: corr.action === 'dispute' ? ('disputed' as const) : ('checked' as const), checkedBy: corr.checkedBy, comment: corr.comment, date: corr.date } }];
    });
    return { ...s, limits, restrictions };
  });
  for (const id of [...Object.keys(c.limits), ...Object.keys(c.clauses)]) if (!used.has(id)) orphans.push(id);
  const known = new Set(base.map((s) => s.no));
  for (const a of c.added) if (!known.has(a.standard)) orphans.push(addedId(a));
  return { standards, orphans };
}

export function addedId(a: AddedLimit): string {
  return hashId('A', [a.standard, a.variant ?? '', a.parameter, a.min ?? '', a.max ?? '', a.unit, a.basis].join('|'));
}

export type { RestrictionKind };
