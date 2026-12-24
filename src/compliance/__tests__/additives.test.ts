import { describe, expect, it } from 'vitest';
import {
  ADDITIVE_GROUPS,
  ADDITIVE_LISTS,
  ADDITIVE_REFERENCE,
  GMP_TABLE_EXCLUDED_CATEGORIES,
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
    expect(counts).toEqual({ FSMP: 26, FSDU: 24, HS: 40, FORMAT: 86, 'GMP-ORDER': 7, 'GMP-TABLE': 184, 'RULE-127': 28 });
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

  it('has the GMP Table of Appendix A, Version 3 (2025)', () => {
    const gmp = ADDITIVE_LISTS.find((l) => l.id === 'GMP-TABLE')!;
    const byIns = (ins: string) => gmp.rows.filter((r) => r.insNo === ins).map((r) => r.name);
    expect(byIns('470(iii)')).toEqual(['Magnesium stearate']);
    expect(byIns('322(i)')).toEqual(['Lecithins']);
    expect(byIns('322(ii)')).toEqual(['Lecithins']);
    expect(byIns('551')).toEqual(['Silicon dioxide, amorphous']);
    expect(byIns('469')).toEqual(['Sodium carboxymethyl cellulose, enzymatically hydrolysed (Cellulose gum, enzymatically hydrolyzed)']);
    expect(byIns('1201')).toEqual([]); // povidone is in the tablet list, not the GMP Table
    expect(gmp.rows.every((r) => r.maxLevel === 'GMP' && r.insNo)).toBe(true);
    // The Annex lists items 1-86 and 60A-60D; no category 13 is excluded.
    expect(GMP_TABLE_EXCLUDED_CATEGORIES).toHaveLength(90);
    expect(GMP_TABLE_EXCLUDED_CATEGORIES.filter((c) => c.startsWith('13'))).toEqual([]);
    expect(GMP_TABLE_EXCLUDED_CATEGORIES).toContain('11.1.6.3');
  });

  it('has the additive groups of Annexure-1', () => {
    expect(Object.keys(ADDITIVE_GROUPS)).toHaveLength(23);
    expect(ADDITIVE_GROUPS.CAROTENOIDS.map((m) => m.insNo)).toEqual(['160a(i)', '160a(iii)', '160e', '160f']);
    expect(ADDITIVE_GROUPS.SACCHARINS.map((m) => m.insNo)).toEqual(['954(i)', '954(ii)', '954(iii)', '954(iv)']);
    expect(ADDITIVE_GROUPS.TOCOPHEROLS.map((m) => m.insNo)).toEqual(['307c', '307a', '307b']);
    expect(ADDITIVE_GROUPS.PHOSPHATES).toHaveLength(29);
  });

  it('has the full FSSAI INS list', () => {
    expect(INS_LIST).toHaveLength(555);
    expect(insEntry('551')?.name).toBe('Silicon dioxide, amorphous');
    expect(insEntry('421')?.name).toBe('Mannitol');
  });

  it('only uses INS numbers that are in Appendix A (2025) or the FSSAI INS list', () => {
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
    expect(applicableAdditiveLists('13.6', 'Film-coated tablet').secondary.map((l) => l.id)).toEqual(['HS', 'GMP-TABLE']);
    expect(applicableAdditiveLists('13.6', 'Powder sachet').primary.map((l) => l.id)).toEqual(['HS', 'GMP-TABLE', 'GMP-ORDER']);
    expect(applicableAdditiveLists('13.5', 'Ready-to-drink').primary.map((l) => l.id)).toEqual(['FSDU', 'GMP-TABLE', 'GMP-ORDER']);
    expect(applicableAdditiveLists('13.4', 'Powder').primary.map((l) => l.id)).toEqual(['FSMP', 'GMP-ORDER']);
    expect(applicableAdditiveLists('13.4', 'Powder').secondary.map((l) => l.id)).toEqual(['GMP-TABLE']);
    expect(applicableAdditiveLists('99.1', 'Capsule').primary).toEqual([]);
    expect(applicableAdditiveLists('99.1', 'Capsule').productClass).toBe('unknown');
    expect(applicableAdditiveLists('14.0', 'Bottle').productClass).toBe('GENERAL');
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

  it('accepts GMP Table additives for powders and cites the GMP Table', () => {
    const a = additive('Colloidal Silicon Dioxide - 5 mg', { productFormat: 'Powder sachet (5 g)' });
    expect(a.listing?.list.id).toBe('GMP-TABLE');
    expect(a.listing?.citation).toBe('FSS (FPS&FA) Regs 2011, Appendix A (Ver. 3, 01.08.2025), GMP Table: Silicon dioxide, amorphous, INS 551 (GMP)');
    expect(a.insNo).toBe('551');
    expect(a.status).toBe('pass');
    expect(additive('Magnesium Stearate - 50 mg', { productFormat: 'Powder sachet (5 g)' })).toMatchObject({ insNo: '470(iii)', status: 'pass' });
  });

  it('sends GMP Table additives in a tablet to review, never fail', () => {
    const a = additive('Colloidal Silicon Dioxide - 5 mg');
    expect(a.listing).toBeNull();
    expect(a.insNo).toBe('551');
    expect(a.checks.find((c) => c.rule === 'additive-list')?.message).toMatch(/GMP Table: Silicon dioxide/);
    expect(a.status).toBe('review');
  });

  it('takes group members from Annexure-1', () => {
    const a = additive('Sodium Saccharin - 1 mg', { productFormat: 'Powder sachet (5 g)' });
    expect(a.listing?.row.name).toBe('SACCHARINS');
    expect(a.insNo).toBe('954(iv)');
  });

  it('checks tablet colours against Rule 127', () => {
    const tio2 = additive('Titanium Dioxide - 2 mg');
    expect(tio2.listing?.row.sNo).toBe(52);
    expect(tio2.displayName).toBe('Titanium Dioxide');
    expect(tio2.insNo).toBe('171');
    expect(tio2.status).toBe('pass');
    expect(tio2.listing?.citation).toMatch(/S\.No\. 52 .*; Rule 127, Drugs and Cosmetics Rules 1945: Titanium dioxide$/);
    const lake = additive('Sunset Yellow FCF Lake - 0.5 mg');
    expect(lake.status).toBe('pass');
    expect(lake.checks.some((c) => /Lakes/.test(c.message))).toBe(true);
    expect(additive('Red Iron Oxide - 1 mg').status).toBe('pass');
    // Allura red is not in Rule 127.
    const allura = additive('Allura Red colour - 0.5 mg');
    expect(allura.checks.find((c) => /Rule 127/.test(c.message))?.status).toBe('review');
    expect(allura.listing).toBeNull();
    expect(allura.status).toBe('review');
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

  // Cases found in real SOIs.
  describe('real SOI cases', () => {
    const powder = { productFormat: 'Powder', servingSize: '10 g' };

    it('sends a Schedule IV prebiotic written as an additive to the ingredient table (PHGG is not guar gum)', () => {
      const a = additive('Partially Hydrolyzed Guar Gum (PHGG)', powder);
      expect(a.insNo).toBeNull();
      expect(a.listing).toBeNull();
      expect(a.status).toBe('review');
      expect(a.checks[0].message).toMatch(/ingredient, not an additive: Schedule IV, S\. No 14/);
      // Plain guar gum stays an additive.
      expect(additive('Guar gum', powder).insNo).toBe('412');
    });

    it('keeps sugar alcohols as additives although Schedule IV lists them too', () => {
      const s = additive('Sorbitol - 5 mg', powder);
      expect(s.insNo).toBe('420(i)');
      expect(s.listing?.list.id).toBe('GMP-TABLE');
    });

    it('permits named vegetable oils under tablet-list S.No. 73', () => {
      const a = additive('Soybean Oil - 100 mg', { productFormat: 'Softgel Capsule (1000 mg)' });
      expect(a.listing?.row.sNo).toBe(73);
      expect(a.displayName).toBe('Soybean Oil (Vegetable oils)');
      expect(a.status).toBe('pass');
      // Hydrogenated oil has its own row with a 1% limit.
      expect(additive('Hydrogenated soybean oil - 5 mg', { productFormat: 'Softgel Capsule (1000 mg)' }).listing?.row.sNo).toBe(30);
    });

    it('gives the INS number of an additive listed only in a secondary list', () => {
      const a = additive('Beeswax - 10 mg', { productFormat: 'Softgel Capsule (1000 mg)' });
      expect(a.insNo).toBe('901');
      expect(a.status).toBe('review');
    });

    it('points flavourings to reg. 3.1.10 instead of asking for prior approval', () => {
      const a = additive('Natural Flavouring Substances (Lemon)', powder);
      expect(a.status).toBe('pass'); // the type is stated; without it the line stays in review
      expect(additive('Lemon Flavouring', powder).status).toBe('review');
      expect(a.checks.find((c) => c.rule === 'additive-list')?.message).toMatch(/reg\. 3\.1\.10/);
      expect(a.checks.some((c) => /prior approval/.test(c.message))).toBe(false);
    });
  });
});
