import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { PRODUCT_STANDARDS } from '../productStandards';
import { buildLimitsWorkbook } from '../../utils/standardsExcel';

describe('product standard limits workbook', () => {
  const wb = XLSX.read(XLSX.write(buildLimitsWorkbook(), { type: 'array', bookType: 'xlsx' }), { type: 'array' });
  const rows = (name: string) => XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name]);

  it('has one row per limit, per hand-check row, per clause and per standard', () => {
    expect(wb.SheetNames).toEqual(['Read me', 'Limits', 'Check by hand', 'Additive clauses', 'Standards']);
    expect(rows('Limits').length).toBe(PRODUCT_STANDARDS.reduce((n, s) => n + s.limits.length, 0));
    expect(rows('Check by hand').length).toBe(PRODUCT_STANDARDS.reduce((n, s) => n + s.otherRequirements.length, 0));
    expect(rows('Additive clauses').length).toBe(PRODUCT_STANDARDS.reduce((n, s) => n + s.restrictions.filter((r) => r.kind !== 'additives').length, 0));
    expect(rows('Standards').length).toBe(PRODUCT_STANDARDS.length);
  });

  it('puts the reading next to the printed row, with columns to mark it', () => {
    const row = rows('Limits').find((r) => r.Standard === '2.9.2' && r['Product (variant)'] === 'Cardamom (Chhoti Elaichi) powder' && r['Parameter as read'] === 'Moisture');
    expect(row).toMatchObject({ Max: 11, Unit: '%', Basis: 'As is', 'Matched to spec lines named': 'moisture' });
    expect(String(row!['Row as printed'])).toMatch(/Moisture Not more than 11\.0 percent/);
    expect(Object.keys(rows('Limits')[0])).toEqual(expect.arrayContaining(['Page', 'Source']));
    const ws = wb.Sheets.Limits;
    expect(XLSX.utils.sheet_to_json<string[]>(ws, { header: 1 })[0].slice(-3)).toEqual(['Checked by', 'Correct? (Y/N)', 'Correct reading / comment']);
  });
});
