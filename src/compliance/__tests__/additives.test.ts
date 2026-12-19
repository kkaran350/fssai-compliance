import { describe, expect, it } from 'vitest';
import {
  ADDITIVE_LISTS,
  ADDITIVE_REFERENCE,
  INS_LIST,
  applicableAdditiveLists,
  insEntry,
  insInText,
  parseAdditiveLevel,
} from '../additives';
import { evaluateFormulation } from '../engine';
import { parseFormulation } from '../formulationParser';
import { ProductContext } from '../types';

const base: ProductContext = {
  productName: 'Test',
  categoryNo: '13.6',
  targetGroup: 'Adult Males (> 18 Years)',
  productFormat: 'Tablet (500 mg)',
  servingSize: '1 tablet daily',
  servingsPerDay: 1,
};

function additive(line: string, product: Partial<ProductContext> = {}) {
  const r = evaluateFormulation(parseFormulation(`Active Ingredients:\n- Glucosamine Hydrochloride - 250 mg\nExcipients:\n- ${line}`), { ...base, ...product });
  return r.additives[0];
}

describe('FSSAI additive data', () => {
  it('has every row of Annexure 3 and the 10.05.2022 order', () => {
    const counts = Object.fromEntries(ADDITIVE_LISTS.map((l) => [l.id, l.rows.length]));
    expect(counts).toEqual({ FSMP: 26, FSDU: 24, HS: 40, FORMAT: 86, 'GMP-ORDER': 7 });
    for (const l of ADDITIVE_LISTS) expect(l.rows.map((r) => r.sNo)).toEqual(l.rows.map((_, i) => i + 1));
  });

  it('keeps the printed values (spot checks against the PDF)', () => {
    const row = (id: string, sNo: number) => ADDITIVE_LISTS.find((l) => l.id === id)!.rows[sNo - 1];
    expect(row('HS', 38)).toMatchObject({ name: 'Sucralose (Trichloro galactosucrose)', insNo: '955', maxLevel: '2,400 mg/kg' });
    expect(row('HS', 23)).toMatchObject({ name: 'IRON OXIDES', maxLevel: '7,500 mg/kg', note: 'For use in surface treatment only' });
    expect(row('FSMP', 23)).toMatchObject({ insNo: '960', maxLevel: '350 mg/kg', note: '270 mg/kg for slimming and weight reduction products' });
    expect(row('FSDU', 22)).toMatchObject({ name: 'Steviol glycosides', maxLevel: '660 mg/kg' });
    expect(row('FORMAT', 41)).toMatchObject({ name: 'Magnesium stearate', functionalUse: 'Antisticking agent, Glidant', maxLevel: '2%' });
    expect(row('FORMAT', 18)).toMatchObject({ name: 'Cross carmellose sodium', maxLevel: '0.5 to 5 %' });
    expect(row('FORMAT', 34)).toMatchObject({ name: 'Lactitol', maxLevel: '200 mgper capsule' });
    expect(row('FORMAT', 86)).toMatchObject({ name: 'Magnesium Aluminometasilicate', functionalUse: null, maxLevel: '1%' });
  });

  it('has the full FSSAI INS list', () => {
    expect(INS_LIST).toHaveLength(555);
    expect(insEntry('551')?.name).toBe('Silicon dioxide, amorphous');
    expect(insEntry('421')?.name).toBe('Mannitol');
  });

  it('only uses INS numbers that are in the FSSAI INS list', () => {
    for (const r of ADDITIVE_REFERENCE) if (r.insNo) expect(insEntry(r.insNo), `${r.name} ${r.insNo}`).toBeDefined();
    // Annexure 3 prints a few numbers assigned after the 2005 INS list (neotame, aspartame-acesulfame salt, PVA).
    const notInInsList = new Set<string>();
    for (const l of ADDITIVE_LISTS) for (const r of l.rows) if (r.insNo && !insEntry(r.insNo)) notInInsList.add(r.insNo);
    expect([...notInInsList].sort()).toEqual(['1203', '961', '962']);
  });

  it('parses permitted levels', () => {
    expect(parseAdditiveLevel('2,400 mg/kg')).toMatchObject({ kind: 'mg/kg', max: 2400 });
    expect(parseAdditiveLevel('0.5 to 5 %')).toMatchObject({ kind: 'percent', min: 0.5, max: 5 });
    expect(parseAdditiveLevel('5-15%')).toMatchObject({ kind: 'percent', min: 5, max: 15 });
    expect(parseAdditiveLevel('200 mgper capsule')).toMatchObject({ kind: 'mg/unit', max: 200 });
    expect(parseAdditiveLevel('GMP (does not remain in the tablet)')).toMatchObject({ kind: 'gmp' });
  });

  it('reads INS numbers written in a formulation, but not vitamin E doses', () => {
    expect(insInText('Silicon dioxide (INS 551)')).toBe('551');
    expect(insInText('Iron oxide red INS No. 172 (ii)')).toBe('172(ii)');
    expect(insInText('Colour E110')).toBe('110');
    expect(insInText('Vitamin E 400 IU')).toBeNull();
  });
});

describe('which list applies', () => {
  it('chooses by category and format', () => {
    expect(applicableAdditiveLists('13.6', 'Film-coated tablet').primary.map((l) => l.id)).toEqual(['FORMAT', 'GMP-ORDER']);
    expect(applicableAdditiveLists('13.6', 'Powder sachet').primary.map((l) => l.id)).toEqual(['HS', 'GMP-ORDER']);
    expect(applicableAdditiveLists('13.5', 'Ready-to-drink').primary.map((l) => l.id)).toEqual(['FSDU', 'GMP-ORDER']);
    expect(applicableAdditiveLists('13.4', 'Powder').primary.map((l) => l.id)).toEqual(['FSMP', 'GMP-ORDER']);
    expect(applicableAdditiveLists('14.0', 'Capsule').primary).toEqual([]);
  });
});

describe('additive checks', () => {
  it('passes a listed GMP excipient and cites the S.No.', () => {
    const a = additive('Microcrystalline Cellulose - 200 mg');
    expect(a.status).toBe('pass');
    expect(a.listing?.citation).toBe('Annexure 3, Tablets/Capsules/Syrups list, S.No. 48 (FSSAI Direction 29.03.2022)');
    expect(a.insNo).toBe('460(i)');
    expect(a.permittedLevel).toBe('GMP');
  });

  it('checks a % limit against the unit weight', () => {
    expect(additive('Magnesium Stearate - 10 mg').status).toBe('pass'); // 2% of 500 mg
    const over = additive('Magnesium Stearate - 15 mg'); // 3%
    expect(over.status).toBe('fail');
    expect(over.actualLevel).toBe('3% of 500 mg');
  });

  it('only sends a level to review when the unit weight is a lower bound', () => {
    expect(additive('Magnesium Stearate - 15 mg', { productFormat: 'Tablet' }).status).toBe('review');
  });

  it('checks mg/kg limits for other formats', () => {
    const ok = additive('Sucralose - 3 mg', { productFormat: 'Powder sachet (1.5 g)' }); // 2000 mg/kg
    expect(ok.status).toBe('pass');
    expect(ok.listing?.row.insNo).toBe('955');
    expect(ok.permittedLevel).toBe('2,400 mg/kg (max)');
    expect(additive('Sucralose - 4 mg', { productFormat: 'Powder sachet (1.5 g)' }).status).toBe('fail'); // 2667 mg/kg
  });

  it('matches group members and takes their INS from the FSSAI INS list', () => {
    const a = additive('Polysorbate 80 - 100 mg', { productFormat: 'Powder sachet (5 g)' });
    expect(a.listing?.row.name).toBe('POLYSORBATES');
    expect(a.insNo).toBe('433');
    expect(a.displayName).toBe('Polysorbate 80 (POLYSORBATES)');
    expect(a.status).toBe('pass');
  });

  it('accepts additives from the 10.05.2022 order at GMP', () => {
    const a = additive('Sodium Starch Glycolate - 20 mg', { productFormat: 'Powder sachet (2 g)' });
    expect(a.listing?.list.id).toBe('GMP-ORDER');
    expect(a.status).toBe('pass');
  });

  it('sends unlisted additives to review, never fail', () => {
    const a = additive('Colloidal Silicon Dioxide - 5 mg');
    expect(a.listing).toBeNull();
    expect(a.insNo).toBe('551');
    expect(a.status).toBe('review');
  });

  it('asks for confirmation when the additive is only in the category list for a tablet', () => {
    const a = additive('Sucralose - 1 mg');
    expect(a.listing).toBeNull();
    expect(a.checks.find((c) => c.rule === 'additive-list')?.message).toMatch(/Health Supplements.*S\.No\. 38/);
    expect(a.status).toBe('review');
  });

  it('fails FSMP in tablet format', () => {
    const r = evaluateFormulation(parseFormulation('Active Ingredients:\n- Glucosamine Hydrochloride - 250 mg'), { ...base, categoryNo: '13.3' });
    expect(r.productChecks.find((c) => c.rule === 'format')?.status).toBe('fail');
  });
});
