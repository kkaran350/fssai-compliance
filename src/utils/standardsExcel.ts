/**
 * Workbook of the product-standard data, for the regulatory team to check against the regulation text:
 * every numeric limit as the engine reads it, next to the row as printed, with columns to mark it.
 * Used by the database browser's download button and by `npm run export:limits`.
 */
import * as XLSX from 'xlsx';
import { PRODUCT_STANDARDS, PRODUCT_STANDARD_SOURCE, ProductStandard, citeStandard } from '../compliance/productStandards';
import { canonicalParam } from '../compliance/specCheck';
import type { ReviewStatus } from '../compliance/standardCorrections';

export const LIMITS_WORKBOOK_NAME = 'FSSAI product standard limits (for checking).xlsx';

const REVIEW_COLUMNS = { 'Checked by': '', 'Correct? (Y/N)': '', 'Correct reading / comment': '' };

function sheet(rows: Record<string, unknown>[], widths: number[]): XLSX.WorkSheet {
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = widths.map((wch) => ({ wch }));
  if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
  return ws;
}

export const UNIT_NONE = '(none)';
export const VARIANT_TITLE = '(the product of the title)';
export const BASIS_LABELS: Record<string, '' | 'dry' | 'salt-free'> = { 'As is': '', 'Dry basis': 'dry', 'Salt-free basis': 'salt-free' };

function statusLabel(r: ReviewStatus | undefined): string {
  if (!r) return '';
  const what = { checked: 'Checked', corrected: 'Corrected', disputed: 'Marked possibly wrong', added: 'Added' }[r.state];
  return `${what}${r.checkedBy ? ` by ${r.checkedBy}` : ''} (${r.date})${r.comment ? `: ${r.comment}` : ''}`;
}

const basisLabel = (b: string) => (b === 'dry' ? 'Dry basis' : b === 'salt-free' ? 'Salt-free basis' : 'As is');
const sourceLabel = (s: ProductStandard) => (s.source.includes('fps-compendium') ? `Compendium ch. ${s.chapter}${s.version ? `, ${s.version}` : ''}` : 'Consolidated text 2016 (ch. 2.11)');

export function buildLimitsWorkbook(standards: ProductStandard[] = PRODUCT_STANDARDS): XLSX.WorkBook {
  const limits = standards.flatMap((s) =>
    s.limits.map((l) => ({
      ID: l.id,
      Status: statusLabel(l.review),
      Standard: s.no,
      'Standard title': s.title,
      'Product (variant)': l.variant ?? VARIANT_TITLE,
      'Parameter as read': l.parameter,
      'Matched to spec lines named': canonicalParam(l.parameter),
      Min: l.min ?? '',
      Max: l.max ?? '',
      Unit: l.unit || UNIT_NONE,
      Basis: basisLabel(l.basis),
      Page: l.page,
      Source: sourceLabel(s),
      'Row as printed': l.text,
      ...REVIEW_COLUMNS,
    })),
  );
  const byHand = standards.flatMap((s) =>
    s.otherRequirements.map((r) => ({
      Standard: s.no,
      'Standard title': s.title,
      'Starts on page': s.page,
      Source: sourceLabel(s),
      'Row as printed': r,
      ...REVIEW_COLUMNS,
    })),
  );
  const clauses = standards.flatMap((s) =>
    s.restrictions
      .filter((r) => r.kind !== 'additives')
      .map((r) => ({
        ID: r.id,
        Status: statusLabel(r.review),
        Standard: s.no,
        'Standard title': s.title,
        Clause: r.kind === 'no-colour' ? 'No added colour' : r.kind === 'no-preservative' ? 'No preservative' : 'No artificial sweetener',
        'Still allowed': (r.allows ?? []).join(', '),
        'Applied as': s.length > 8000 ? 'Review (standard covers several products)' : 'Fail',
        'Sentence as printed': r.quote,
        Source: sourceLabel(s),
        ...REVIEW_COLUMNS,
      })),
  );
  const summary = standards.map((s) => ({
    Standard: s.no,
    Title: s.title,
    Chapter: s.chapter,
    Page: s.page,
    Source: sourceLabel(s),
    'Numeric limits': s.limits.length,
    'Products with own limits': [...new Set(s.limits.map((l) => l.variant).filter(Boolean))].join('; '),
    'Rows to check by hand': s.otherRequirements.length,
    'Additive clauses': [...new Set(s.restrictions.map((r) => r.kind))].join(', '),
    Citation: citeStandard(s),
  }));

  const readMe = [
    ['FSSAI product standard limits: data for checking'],
    [],
    ['What this is', 'The numeric limits, additive clauses and other requirements that the compliance tool reads from FSS (Food Products Standards and Food Additives) Regulations, 2011, Chapter 2 (food product standards), and uses to check product specifications.'],
    ['Source', `${PRODUCT_STANDARD_SOURCE.document}. Chapter PDFs in ${PRODUCT_STANDARD_SOURCE.files}. Chapter 2.11 is from the 2016 consolidated text because FSSAI's compendium link for it is broken.`],
    ['Generated', new Date().toISOString().slice(0, 10)],
    [],
    ['Sheet', 'Rows', 'What to check'],
    ['Limits', limits.length, 'Each limit as read (parameter, min, max, unit, basis, product variant) next to the row as printed. Check the numbers, the min/max direction, the unit, the basis and the product it is assigned to, against the PDF page given.'],
    ['Check by hand', byHand.length, 'Requirement rows the tool could not read as a number (one value per product column, descriptive limits). The tool lists these for manual checking; nothing is checked automatically.'],
    ['Additive clauses', clauses.length, 'Sentences that bar added colour or preservatives. "Applied as" says whether an additive of that class fails, or is sent for review because the standard covers several products.'],
    ['Standards', summary.length, 'One row per standard, with counts.'],
    [],
    ['How to mark (Limits)', '', 'Fill "Checked by" and "Correct? (Y/N)" on each row you check. The import reads these marks and the value cells; it does not act on free text, so put the corrected values in the cells themselves:'],
    ['', 'Y', 'The limit is correct. It is recorded as checked, by whom and when, and reports say so.'],
    ['', 'N', 'The limit is wrong. Correct it in the cells (Min, Max, Unit, Basis, Parameter as read, Product (variant)); clear a cell to remove a bound. With no cell changed, the limit is marked possibly wrong and every comparison with it becomes "Needs review", showing your comment.'],
    ['', 'Delete', 'The row is not a limit (or not of this standard). It is removed.'],
    ['', 'New row', 'To add a limit the tool missed (e.g. from "Check by hand"), add a row at the end with the ID cell empty: fill Standard, Parameter as read, Min and/or Max, Unit, Basis and, for a standard covering several products, Product (variant).'],
    ['', 'Units', `Use %, mg/kg, mg/l, g/l, mg/100 g, µg/100 g, IU/g or ${UNIT_NONE}. Basis: As is, Dry basis or Salt-free basis.`],
    ['How to mark (Additive clauses)', '', 'Y: the clause is right. N: it is misread; additives are then sent for review instead of failed. Delete: not such a clause; it is ignored.'],
    ['Do not change', '', 'The ID column, or the order of the header row. Rows can be sorted and filtered freely.'],
    ['Status column', '', 'The result of earlier reviews. A file can be marked, imported, exported again and marked again.'],
    ['Column "Matched to spec lines named"', '', 'The canonical name used to match specification lines. A spec line is compared with this limit when its parameter reduces to the same name (e.g. "TSS" and "Total soluble solids" both reduce to "total soluble solids").'],
    ['Basis', '', 'Dry basis: the tool converts a spec value with the spec moisture (value × 100 / (100 − moisture)). Salt-free basis: TSS minus salt. As is: compared directly.'],
  ];
  const rm = XLSX.utils.aoa_to_sheet(readMe);
  rm['!cols'] = [{ wch: 34 }, { wch: 12 }, { wch: 120 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, rm, 'Read me');
  XLSX.utils.book_append_sheet(wb, sheet(limits, [16, 24, 10, 36, 30, 44, 26, 8, 8, 9, 14, 6, 30, 70, 14, 14, 36]), 'Limits');
  XLSX.utils.book_append_sheet(wb, sheet(byHand, [10, 36, 8, 30, 90, 14, 14, 36]), 'Check by hand');
  XLSX.utils.book_append_sheet(wb, sheet(clauses, [16, 24, 10, 36, 22, 16, 30, 80, 30, 14, 14, 36]), 'Additive clauses');
  XLSX.utils.book_append_sheet(wb, sheet(summary, [10, 44, 8, 6, 30, 10, 50, 10, 30, 80]), 'Standards');
  return wb;
}

export function downloadStandardLimitsExcel() {
  XLSX.writeFile(buildLimitsWorkbook(), LIMITS_WORKBOOK_NAME);
}
