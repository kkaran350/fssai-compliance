import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { importCorrections } from '../correctionsImport';
import { evaluateFormulation } from '../engine';
import { parseFormulation } from '../formulationParser';
import { EXTRACTED_STANDARDS, ORPHAN_CORRECTIONS, STANDARD_CORRECTIONS, standardChecks } from '../productStandards';
import { EMPTY_CORRECTIONS, StandardCorrections, applyCorrections } from '../standardCorrections';
import { specChecks } from '../specCheck';
import { buildLimitsWorkbook } from '../../utils/standardsExcel';

type Row = Record<string, unknown>;

/** The workbook as the team gets it, after a round trip through an .xlsx file. */
function exported(standards = EXTRACTED_STANDARDS): XLSX.WorkBook {
  return XLSX.read(XLSX.write(buildLimitsWorkbook(standards), { type: 'array', bookType: 'xlsx' }), { type: 'array' });
}
const rowsOf = (wb: XLSX.WorkBook, name: string) => XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], { defval: '' });
function setRows(wb: XLSX.WorkBook, name: string, rows: Row[]) {
  wb.Sheets[name] = XLSX.utils.json_to_sheet(rows);
}
const cardamom = (rows: Row[], param: RegExp) =>
  rows.find((r) => r.Standard === '2.9.2' && r['Product (variant)'] === 'Cardamom (Chhoti Elaichi) powder' && param.test(String(r['Parameter as read'])))!;

describe('stable IDs', () => {
  it('gives every limit and clause a unique ID, and the recorded corrections all match something', () => {
    const ids = EXTRACTED_STANDARDS.flatMap((s) => [...s.limits.map((l) => l.id), ...s.restrictions.map((r) => r.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ORPHAN_CORRECTIONS).toEqual([]);
  });
});

describe('importing a marked workbook', () => {
  const wb = exported();
  const limits = rowsOf(wb, 'Limits');
  const mark = (r: Row, m: string, by = 'A. Rao', comment = '') => Object.assign(r, { 'Correct? (Y/N)': m, 'Checked by': by, 'Correct reading / comment': comment });
  mark(cardamom(limits, /^Moisture/), 'Y');
  Object.assign(mark(cardamom(limits, /^Total ash/), 'N', 'A. Rao', 'Max is 9.0 in the 2025 amendment'), { Max: 9 });
  mark(cardamom(limits, /^Ash insoluble/), 'N', 'A. Rao', 'Basis unclear in the PDF');
  const extraneous = limits.find((r) => r.Standard === '2.9.2' && r['Product (variant)'] === 'Cardamom (Chhoti Elaichi) Whole' && /^Extraneous/.test(String(r['Parameter as read'])))!;
  mark(extraneous, 'Delete');
  const unmarked = limits.find((r) => r.Standard === '2.4.1' && /^Moisture/.test(String(r['Parameter as read'])) && r['Product (variant)'] === '(the product of the title)')!;
  unmarked.Max = 13.5;
  limits.push({ ID: '', Standard: '2.3.27', 'Parameter as read': 'Total ash', Min: '', Max: '3,5', Unit: '%', Basis: 'As is', 'Product (variant)': '', 'Checked by': 'A. Rao', 'Correct? (Y/N)': '' });
  limits.push({ ID: '', Standard: '2.3.27', 'Parameter as read': 'Salt', Max: 'three', Unit: '%', Basis: 'As is' });
  limits.push({ ID: 'L-nothere', Standard: '2.3.27', 'Parameter as read': 'X', Max: 1, Unit: '%', Basis: 'As is', 'Correct? (Y/N)': 'Y' });
  limits.push({ ID: '', Standard: '', 'Parameter as read': '' });
  mark(limits.find((r) => r.Standard === '2.3.28')!, 'maybe');
  setRows(wb, 'Limits', limits);

  const clauses = rowsOf(wb, 'Additive clauses');
  mark(clauses.find((r) => r.Standard === '2.3.28')!, 'N', 'B. Shah', 'Caramel exception reads differently');
  setRows(wb, 'Additive clauses', clauses);
  const byHand = rowsOf(wb, 'Check by hand');
  byHand[0]['Correct reading / comment'] = 'Moisture max 4.0 for all classes';
  setRows(wb, 'Check by hand', byHand);

  const { corrections, summary } = importCorrections(wb, EXTRACTED_STANDARDS, EMPTY_CORRECTIONS, '2026-12-22');
  const applied = applyCorrections(EXTRACTED_STANDARDS, corrections);
  const std = (no: string) => applied.standards.find((s) => s.no === no)!;

  it('reports what each mark did', () => {
    expect(summary.confirmed).toEqual(['2.9.2 [Cardamom (Chhoti Elaichi) powder] Moisture']);
    expect(summary.corrected).toEqual([
      '2.4.1 Moisture, % by mass: max 14% → max 13.5%',
      '2.9.2 [Cardamom (Chhoti Elaichi) powder] Total ash on dry basis: max 8%, dry basis → max 9%, dry basis',
    ]);
    expect(summary.disputed).toEqual(['2.9.2 [Cardamom (Chhoti Elaichi) powder] Ash insoluble in dilute HCl on dry basis: Basis unclear in the PDF']);
    expect(summary.deleted).toEqual(['2.9.2 [Cardamom (Chhoti Elaichi) Whole] Extraneous matter']);
    expect(summary.added).toEqual(['2.3.27 Total ash: max 3.5%']);
    expect(summary.clauses).toEqual(['2.3.28 No added colour: marked possibly wrong (additives sent for review)']);
    expect(summary.notes).toHaveLength(1);
    expect(summary.warnings.some((w) => /not marked N; applied as a correction/.test(w))).toBe(true);
    expect(summary.errors).toEqual([
      expect.stringMatching(/^Limits row \d+: "Correct\? \(Y\/N\)" is "maybe"/),
      expect.stringMatching(/^Limits row \d+: Max "three" is not a number/),
      expect.stringMatching(/^Limits row \d+: ID L-nothere is not a limit/),
    ]);
    expect(applied.orphans).toEqual([]);
  });

  it('applies the corrections to the data the engine uses', () => {
    const powder = std('2.9.2').limits.filter((l) => l.variant === 'Cardamom (Chhoti Elaichi) powder');
    expect(powder.map((l) => [l.max, l.review?.state])).toEqual([
      [11, 'checked'],
      [9, 'corrected'],
      [3, 'disputed'],
    ]);
    expect(std('2.9.2').limits.some((l) => l.variant === 'Cardamom (Chhoti Elaichi) Whole' && /^Extraneous/.test(l.parameter))).toBe(false);
    expect(std('2.3.27').limits.find((l) => l.parameter === 'Total ash')).toMatchObject({ max: 3.5, unit: '%', review: { state: 'added', checkedBy: 'A. Rao' } });
    // The extracted data is unchanged.
    expect(EXTRACTED_STANDARDS.find((s) => s.no === '2.9.2')!.limits.every((l) => !l.review)).toBe(true);
  });

  it('changes the specification results: corrected limit passes, disputed limit goes to review', () => {
    const checks = specChecks(std('2.9.2'), 'Cardamom powder', 'Moisture 10%\nTotal ash 7.5%\nAcid insoluble ash 1%', (l) => `2.9.2, p. ${l.page}`);
    expect(checks[0]).toMatchObject({ status: 'pass' });
    expect(checks[0].message).toMatch(/Limit checked by A\. Rao \(2026-12-22\)\.$/);
    expect(checks[1]).toMatchObject({ status: 'pass' }); // 8.333% dry against the corrected max 9
    expect(checks[1].message).toMatch(/Limit corrected by A\. Rao/);
    expect(checks[2]).toMatchObject({ status: 'review' });
    expect(checks[2].message).toMatch(/marked this limit as possibly misread by A\. Rao: Basis unclear in the PDF/);
  });

  it('sends a barred colour for review when the clause is disputed', () => {
    const r = evaluateFormulation(parseFormulation('Ingredients:\n- Chilli paste 600 g\nFood Additives:\n- Sunset Yellow FCF (INS 110) 50 mg'), {
      productName: 'Chilli Sauce', categoryNo: '12.6.2', targetGroup: 'Adults', productFormat: 'Bottle (1 kg)', servingSize: '15 g', servingsPerDay: 1,
    });
    const found = standardChecks(std('2.3.28'), r.additives, 'Chilli Sauce');
    expect(found.additiveChecks.get(0)).toMatchObject({ status: 'review' });
    expect(found.additiveChecks.get(0)!.message).toMatch(/possibly wrong: Caramel exception reads differently/);
  });

  it('leaves the corrections as they are when the re-exported file comes back unmarked', () => {
    const again = exported(applied.standards);
    const second = importCorrections(again, EXTRACTED_STANDARDS, corrections, '2027-01-05');
    expect(second.corrections).toEqual(corrections);
    expect([...second.summary.errors, ...second.summary.corrected, ...second.summary.added]).toEqual([]);
    expect(rowsOf(again, 'Limits').find((r) => r.Status && /^Corrected by A\. Rao \(2026-12-22\): Max is 9\.0/.test(String(r.Status)))).toBeTruthy();
  });

  it('can delete an added limit and undo a correction from a re-exported file', () => {
    const again = exported(applied.standards);
    const rows = rowsOf(again, 'Limits');
    rows.find((r) => String(r.ID).startsWith('A-'))!['Correct? (Y/N)'] = 'Delete';
    const ash = cardamom(rows, /^Total ash/);
    ash.Max = 8; // back to what the PDF says
    setRows(again, 'Limits', rows);
    const third = importCorrections(again, EXTRACTED_STANDARDS, corrections);
    expect(third.corrections.added).toEqual([]);
    expect(Object.values(third.corrections.limits).filter((c) => c.action === 'edit')).toHaveLength(1); // only the atta one is left
  });

  it('refuses a workbook without the Limits sheet or without IDs', () => {
    const empty = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(empty, XLSX.utils.aoa_to_sheet([['x']]), 'Other');
    expect(importCorrections(empty, EXTRACTED_STANDARDS, EMPTY_CORRECTIONS).summary.errors[0]).toMatch(/no "Limits" sheet/);
    const old = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(old, XLSX.utils.json_to_sheet([{ Standard: '2.9.2', Min: 1 }]), 'Limits');
    expect(importCorrections(old, EXTRACTED_STANDARDS, EMPTY_CORRECTIONS).summary.errors[0]).toMatch(/no ID column/);
  });

  it('starts from an empty corrections file', () => {
    expect(STANDARD_CORRECTIONS as StandardCorrections).toEqual(EMPTY_CORRECTIONS);
  });
});
