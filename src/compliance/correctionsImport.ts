/**
 * Reads a limits workbook marked by the regulatory team (see src/utils/standardsExcel.ts, "Read me") and
 * turns the marks into corrections (standardCorrections.ts), merged with those already recorded.
 *
 * Per row of "Limits": Y = checked; N with changed cells = corrected; N with nothing changed = marked
 * possibly wrong; Delete = removed; a new row without ID = an added limit. Changed cells without a mark
 * are applied too, with a warning. Per row of "Additive clauses": Y, N (= possibly wrong) or Delete.
 * Free text is never acted on; comments are kept with the correction and shown in reports.
 */
import * as XLSX from 'xlsx';
import type { ProductStandard, StandardLimit } from './productStandards';
import { AddedLimit, LimitCorrection, StandardCorrections, addedId } from './standardCorrections';

const UNITS = new Set(['%', 'mg/kg', 'mg/l', 'g/l', 'mg/100 g', 'µg/100 g', 'IU/g', '']);
const UNIT_NONE = '(none)';
const VARIANT_TITLE = '(the product of the title)';
const BASIS: Record<string, '' | 'dry' | 'salt-free'> = { 'as is': '', 'dry basis': 'dry', dry: 'dry', 'salt-free basis': 'salt-free', 'salt free basis': 'salt-free', 'salt-free': 'salt-free' };
const BASIS_LABEL = { '': 'As is', dry: 'Dry basis', 'salt-free': 'Salt-free basis' } as const;

export interface ImportSummary {
  confirmed: string[];
  corrected: string[];
  disputed: string[];
  deleted: string[];
  added: string[];
  clauses: string[];
  /** Rows of "Check by hand" with a mark or comment: noted, not applied. */
  notes: string[];
  warnings: string[];
  errors: string[];
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

function mark(v: unknown): 'Y' | 'N' | 'Delete' | '' | null {
  const t = str(v).toLowerCase();
  if (!t) return '';
  if (/^(y|yes|ok|correct|true|✓|✔)$/.test(t)) return 'Y';
  if (/^(n|no|wrong|incorrect|false|✗|✘)$/.test(t)) return 'N';
  if (/^(delete|del|d|remove|x)$/.test(t)) return 'Delete';
  return null;
}

/** A number cell: number, "12.5", "12,5", "" or "-" (no bound). */
function numberCell(v: unknown): number | undefined | 'bad' {
  if (typeof v === 'number') return v;
  const t = str(v);
  if (!t || t === '-' || t === '—') return undefined;
  const n = Number(t.replace(/\s/g, '').replace(/,(?=\d{1,3}$)/, '.').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 'bad';
}

function unitCell(v: unknown): string | 'bad' {
  const t = str(v);
  if (t === UNIT_NONE || t === '') return '';
  const u = t.replace(/^ppm$/i, 'mg/kg').replace(/^percent$/i, '%').replace(/^mcg\/100 ?g$/i, 'µg/100 g').replace(/^mg\/100g$/, 'mg/100 g').replace(/^µg\/100g$/, 'µg/100 g');
  return UNITS.has(u) ? u : 'bad';
}

function basisCell(v: unknown): '' | 'dry' | 'salt-free' | 'bad' {
  const t = str(v).toLowerCase();
  if (!t) return '';
  return t in BASIS ? BASIS[t] : 'bad';
}

const label = (no: string, l: Pick<StandardLimit, 'parameter' | 'variant'>) => `${no}${l.variant ? ` [${l.variant}]` : ''} ${l.parameter}`;
const today = () => new Date().toISOString().slice(0, 10);

interface ReadLimit {
  parameter: string;
  variant?: string;
  min?: number;
  max?: number;
  unit: string;
  basis: '' | 'dry' | 'salt-free';
}

/** The limit fields of a row, or the problems with them. */
function readLimit(row: Row, where: string, errors: string[]): ReadLimit | null {
  const min = numberCell(row.Min);
  const max = numberCell(row.Max);
  const unit = unitCell(row.Unit);
  const basis = basisCell(row.Basis);
  const parameter = str(row['Parameter as read']);
  const variantText = str(row['Product (variant)']);
  const bad: string[] = [];
  if (min === 'bad') bad.push(`Min "${str(row.Min)}" is not a number`);
  if (max === 'bad') bad.push(`Max "${str(row.Max)}" is not a number`);
  if (unit === 'bad') bad.push(`Unit "${str(row.Unit)}" is not one of %, mg/kg, mg/l, g/l, mg/100 g, µg/100 g, IU/g, ${UNIT_NONE}`);
  if (basis === 'bad') bad.push(`Basis "${str(row.Basis)}" is not As is, Dry basis or Salt-free basis`);
  if (!parameter) bad.push('Parameter is empty');
  if (min === undefined && max === undefined) bad.push('neither Min nor Max is given');
  if (typeof min === 'number' && typeof max === 'number' && min > max) bad.push(`Min ${min} is above Max ${max}`);
  if (bad.length) {
    errors.push(`${where}: ${bad.join('; ')}. Row not applied.`);
    return null;
  }
  const out: ReadLimit = { parameter, unit: unit as string, basis: basis as ReadLimit['basis'] };
  if (variantText && variantText !== VARIANT_TITLE) out.variant = variantText;
  if (typeof min === 'number') out.min = min;
  if (typeof max === 'number') out.max = max;
  return out;
}

/** What differs between a limit and the row's reading: the "set" of an edit, against the extracted limit. */
function difference(base: StandardLimit, r: ReadLimit): Extract<LimitCorrection, { action: 'edit' }>['set'] | null {
  const set: Extract<LimitCorrection, { action: 'edit' }>['set'] = {};
  const clear: ('min' | 'max' | 'variant')[] = [];
  if (r.parameter !== base.parameter) set.parameter = r.parameter;
  if (r.unit !== base.unit) set.unit = r.unit;
  if (r.basis !== base.basis) set.basis = r.basis;
  for (const k of ['min', 'max'] as const) {
    if (r[k] === base[k]) continue;
    if (r[k] === undefined) clear.push(k);
    else set[k] = r[k];
  }
  if ((r.variant ?? '') !== (base.variant ?? '')) {
    if (r.variant === undefined) clear.push('variant');
    else set.variant = r.variant;
  }
  if (clear.length) set.clear = clear;
  return Object.keys(set).length ? set : null;
}

function describe(r: Pick<StandardLimit, 'min' | 'max' | 'unit' | 'basis'>): string {
  const u = r.unit === '%' ? '%' : r.unit ? ` ${r.unit}` : '';
  const range = r.min !== undefined && r.max !== undefined ? `${r.min}–${r.max}${u}` : r.max !== undefined ? `max ${r.max}${u}` : `min ${r.min}${u}`;
  return `${range}${r.basis ? `, ${BASIS_LABEL[r.basis].toLowerCase()}` : ''}`;
}

/**
 * The corrections a marked workbook gives, merged into `existing`. `extracted` is the data as read from
 * the PDFs (before corrections), `current` the data the workbook was made from (with them).
 */
export function importCorrections(
  wb: XLSX.WorkBook,
  extracted: ProductStandard[],
  existing: StandardCorrections,
  date = today(),
): { corrections: StandardCorrections; summary: ImportSummary } {
  const summary: ImportSummary = { confirmed: [], corrected: [], disputed: [], deleted: [], added: [], clauses: [], notes: [], warnings: [], errors: [] };
  const out: StandardCorrections = { version: 1, limits: { ...existing.limits }, added: [...existing.added], clauses: { ...existing.clauses } };
  const sheet = wb.Sheets.Limits;
  if (!sheet) {
    summary.errors.push('The workbook has no "Limits" sheet. Export the limits workbook from the app and mark that file.');
    return { corrections: existing, summary };
  }
  const rows = XLSX.utils.sheet_to_json<Row>(sheet, { defval: '' });
  if (rows.length && !('ID' in rows[0])) {
    summary.errors.push('The "Limits" sheet has no ID column: this file was exported before corrections could be imported. Export it again from the app and copy the marks across.');
    return { corrections: existing, summary };
  }

  const byId = new Map<string, { s: ProductStandard; l: StandardLimit }>();
  for (const s of extracted) for (const l of s.limits) byId.set(l.id, { s, l });
  const standards = new Map(extracted.map((s) => [s.no, s]));

  rows.forEach((row, i) => {
    const where = `Limits row ${i + 2}`;
    const id = str(row.ID);
    const m = mark(row['Correct? (Y/N)']);
    const checkedBy = str(row['Checked by']) || undefined;
    const comment = str(row['Correct reading / comment']) || undefined;
    const review = { checkedBy, comment, date };
    if (m === null) {
      summary.errors.push(`${where}: "Correct? (Y/N)" is "${str(row['Correct? (Y/N)'])}"; use Y, N or Delete. Row not applied.`);
      return;
    }

    // A limit added by the team: a row without ID, or one added before (ID "A-...").
    if (!id || id.startsWith('A-')) {
      const before = id ? out.added.findIndex((a) => addedId(a) === id) : -1;
      if (id && before < 0) {
        summary.errors.push(`${where}: added limit ${id} is not in the recorded corrections. Row not applied.`);
        return;
      }
      if (m === 'Delete') {
        if (before >= 0) {
          summary.deleted.push(`${label(out.added[before].standard, out.added[before])} (added limit)`);
          out.added.splice(before, 1);
        }
        return;
      }
      const no = str(row.Standard);
      const s = standards.get(no);
      if (!s) {
        if (!id && !no && !str(row['Parameter as read'])) return; // an empty row
        summary.errors.push(`${where}: standard "${no}" is not a standard number of Chapter 2. Row not applied.`);
        return;
      }
      const r = readLimit(row, where, summary.errors);
      if (!r) return;
      const page = numberCell(row.Page);
      const added: AddedLimit = {
        standard: no,
        ...r,
        page: typeof page === 'number' ? page : s.page,
        text: str(row['Row as printed']) || `Added by the regulatory team${checkedBy ? ` (${checkedBy})` : ''}`,
        ...review,
      };
      if (before >= 0) {
        if (addedId(out.added[before]) === addedId(added) && !m) return; // unchanged
        out.added[before] = added;
      } else out.added.push(added);
      if (!checkedBy) summary.warnings.push(`${where}: added limit has no "Checked by".`);
      summary.added.push(`${label(no, r)}: ${describe(r)}`);
      return;
    }

    const found = byId.get(id);
    if (!found) {
      summary.errors.push(`${where}: ID ${id} is not a limit of the current data (the file may be from an older version). Row not applied.`);
      return;
    }
    const { s, l } = found;
    if (str(row.Standard) && str(row.Standard) !== s.no) {
      summary.warnings.push(`${where}: Standard was changed to "${str(row.Standard)}"; a limit cannot be moved. Delete it and add a row to the other standard instead. Standard left as ${s.no}.`);
    }
    const name = label(s.no, l);
    if (m === 'Delete') {
      out.limits[id] = { action: 'delete', ...review };
      summary.deleted.push(name);
      return;
    }
    const r = readLimit(row, where, summary.errors);
    if (!r) return;
    const set = difference(l, r);
    const prev = existing.limits[id];
    const sameAsBefore = prev?.action === 'edit' ? JSON.stringify(prev.set) === JSON.stringify(set) : !set;
    if (!m) {
      // No mark: only a change to the cells (against what the workbook showed) is acted on.
      if (sameAsBefore) return;
      if (set) {
        out.limits[id] = { action: 'edit', set, ...review };
        summary.warnings.push(`${where}: values of ${name} were changed but the row is not marked N; applied as a correction.`);
        summary.corrected.push(`${name}: ${describe(l)} → ${describe({ ...l, ...r })}`);
      } else if (prev?.action === 'edit') {
        delete out.limits[id];
        summary.warnings.push(`${where}: ${name} was set back to the value read from the PDF; the earlier correction is removed.`);
      }
      return;
    }
    if (set) {
      out.limits[id] = { action: 'edit', set, ...review };
      summary.corrected.push(`${name}: ${describe(l)} → ${describe({ ...l, ...r })}${m === 'Y' ? ' (marked Y but changed: applied as a correction)' : ''}`);
    } else if (m === 'Y') {
      out.limits[id] = { action: 'confirm', ...review };
      summary.confirmed.push(name);
    } else {
      out.limits[id] = { action: 'dispute', ...review };
      summary.disputed.push(`${name}${comment ? `: ${comment}` : ''}`);
      if (!comment) summary.warnings.push(`${where}: ${name} is marked N with no corrected value and no comment; say what is wrong.`);
    }
    if (!checkedBy) summary.warnings.push(`${where}: no "Checked by".`);
  });

  const clauseSheet = wb.Sheets['Additive clauses'];
  if (clauseSheet) {
    const ids = new Map<string, ProductStandard>();
    for (const s of extracted) for (const r of s.restrictions) ids.set(r.id, s);
    XLSX.utils.sheet_to_json<Row>(clauseSheet, { defval: '' }).forEach((row, i) => {
      const m = mark(row['Correct? (Y/N)']);
      if (!m) {
        if (m === null) summary.errors.push(`Additive clauses row ${i + 2}: "Correct? (Y/N)" is "${str(row['Correct? (Y/N)'])}"; use Y, N or Delete.`);
        return;
      }
      const id = str(row.ID);
      const s = ids.get(id);
      if (!s) {
        summary.errors.push(`Additive clauses row ${i + 2}: ID ${id || '(empty)'} is not a clause of the current data. Row not applied.`);
        return;
      }
      const action = m === 'Y' ? 'confirm' : m === 'N' ? 'dispute' : 'delete';
      out.clauses[id] = { action, checkedBy: str(row['Checked by']) || undefined, comment: str(row['Correct reading / comment']) || undefined, date };
      summary.clauses.push(`${s.no} ${str(row.Clause)}: ${{ confirm: 'checked', dispute: 'marked possibly wrong (additives sent for review)', delete: 'removed' }[action]}`);
    });
  }

  const byHand = wb.Sheets['Check by hand'];
  if (byHand) {
    XLSX.utils.sheet_to_json<Row>(byHand, { defval: '' }).forEach((row) => {
      const c = str(row['Correct reading / comment']);
      const m = str(row['Correct? (Y/N)']);
      if (c || m) summary.notes.push(`${str(row.Standard)}: ${str(row['Row as printed']).slice(0, 80)} — ${[m, c].filter(Boolean).join(': ')}`);
    });
  }
  return { corrections: out, summary };
}

export function summaryText(s: ImportSummary): string {
  const part = (title: string, xs: string[]) => (xs.length ? [`${title} (${xs.length}):`, ...xs.map((x) => `  - ${x}`)] : []);
  return [
    ...part('Errors, not applied', s.errors),
    ...part('Corrected', s.corrected),
    ...part('Added', s.added),
    ...part('Removed', s.deleted),
    ...part('Marked possibly wrong', s.disputed),
    ...part('Checked', s.confirmed),
    ...part('Additive clauses', s.clauses),
    ...part('Warnings', s.warnings),
    ...part('Notes on "Check by hand" rows (not applied: add them as new rows of "Limits")', s.notes),
  ].join('\n') || 'No marks or changes found.';
}
