import { describe, expect, it } from 'vitest';
import { parseLimitText } from '../limitParser';
import { findQuantities } from '../units';
import { elementFraction } from '../chemistry';
import { parseFormulation, servingsPerDayFromText } from '../formulationParser';
import { canonicalNutrient, RDA_TABLE } from '../nutrients';
import { REGULATION_DB } from '../knowledgeBase';

describe('limit text parsing', () => {
  it('reads %RDA ranges', () => {
    const { limits } = parseLimitText('15% to 100% of RDA (as per ICMR)');
    expect(limits).toEqual([{ kind: 'rda', minPct: 15, maxPct: 100, raw: '15% to 100% of RDA (as per ICMR)' }]);
  });

  it('reads multi-form botanical ranges with their basis', () => {
    const { limits } = parseLimitText('3-6 g (as powder - Root)\n0.5-1 g (Extract - Asgandh)');
    expect(limits).toMatchObject([
      { kind: 'range', min: 3, max: 6, unit: 'g', basis: 'powder', qualifier: 'Root' },
      { kind: 'range', min: 0.5, max: 1, unit: 'g', basis: 'extract' },
    ]);
  });

  it('tolerates a missing dash and thousands separators', () => {
    expect(parseLimitText('3 5 g (as powder)').limits[0]).toMatchObject({ min: 3, max: 5, unit: 'g' });
    expect(parseLimitText('250 - 1,500 mg extract/day, Max').limits[0]).toMatchObject({ min: 250, max: 1500, unit: 'mg', basis: 'extract' });
  });

  it('captures conditions', () => {
    const { limits, conditions } = parseLimitText('4 - 6 g / day, Max (not more than 4 weeks at a stretch)');
    expect(limits[0]).toMatchObject({ min: 4, max: 6, unit: 'g' });
    expect(conditions).toContain('Not more than 4 weeks at a stretch');
  });

  it('leaves body-weight and constituent limits for a person', () => {
    expect(parseLimitText('3 mg/kg b/w per day, subject to a maximum limit of 300mg per day').limits[0].kind).toBe('text');
    expect(parseLimitText('15 mg/day of piperine, Max').limits[0].kind).toBe('text');
  });
});

describe('quantities', () => {
  it('finds IU with a mass equivalent', () => {
    expect(findQuantities('Vitamin D3 - 600 IU (15 mcg)').map((q) => [q.value, q.unit])).toEqual([[600, 'IU'], [15, 'mcg']]);
  });
  it('reads CFU in words and scientific notation', () => {
    const q = findQuantities('2.5 Billion CFU (2.5 x 10^9 CFU)');
    expect(q.map((x) => x.value)).toEqual([2.5e9, 2.5e9]);
  });
  it('does not read vitamin names as quantities', () => {
    expect(findQuantities('Vitamin B12 (Methylcobalamin)')).toEqual([]);
  });
});

describe('chemistry', () => {
  it('computes elemental fractions from formulas', () => {
    expect(elementFraction('CaCO3', 'Ca')).toBeCloseTo(0.4004, 3);
    expect(elementFraction('ZnSO4·H2O', 'Zn')).toBeCloseTo(0.3643, 3);
    expect(elementFraction('MgO', 'Mg')).toBeCloseTo(0.603, 3);
    expect(elementFraction('C4H2FeO4', 'Fe')).toBeCloseTo(0.3287, 3);
  });
});

describe('formulation parsing', () => {
  const items = parseFormulation(`Active Ingredients:
- Elemental Zinc (as Zinc Sulphate Monohydrate) - 17 mg
- Zinc Sulphate Monohydrate - 47 mg
- Ashwagandha Extract (Withania somnifera 5% Withanolides) - 250 mg
Food Additives & Excipients:
- Magnesium Stearate
- Purified Talc q.s.`);

  it('splits sections into ingredients and additives', () => {
    expect(items.map((i) => i.role)).toEqual(['ingredient', 'ingredient', 'ingredient', 'additive', 'additive']);
  });
  it('knows elemental vs compound amounts', () => {
    expect(items[0].quantityBasis).toBe('nutrient');
    expect(items[1].quantityBasis).toBe('compound');
  });
  it('detects extract material and strips q.s.', () => {
    expect(items[2].materialBasis).toBe('extract');
    expect(items[4].name).toBe('Purified Talc');
  });
  it('reads servings per day', () => {
    expect(servingsPerDayFromText('1 Capsule daily after meal')).toBe(1);
    expect(servingsPerDayFromText('1 Tablet twice daily')).toBe(2);
    expect(servingsPerDayFromText('2 capsules thrice a day')).toBe(3);
  });
});

describe('nutrient detection', () => {
  it('uses the leading label first', () => {
    expect(canonicalNutrient('Elemental Iron (as Ferrous Ascorbate)')).toBe('Iron');
    expect(canonicalNutrient('Vitamin B5 (Calcium D-Pantothenate)')).toBe('Pantothenic acid');
    expect(canonicalNutrient('Calcium D-Pantothenate')).toBe('Pantothenic acid');
    expect(canonicalNutrient('Zinc sulphate monohydrate')).toBe('Zinc');
    expect(canonicalNutrient('Phosphorous')).toBe('Phosphorus');
  });
});

describe('regulation database', () => {
  it('contains every workbook row with a unique id and a citation', () => {
    expect(REGULATION_DB.entries.length).toBe(928);
    const ids = new Set(REGULATION_DB.entries.map((e) => e.id));
    expect(ids.size).toBe(REGULATION_DB.entries.length);
    expect(REGULATION_DB.entries.every((e) => e.citation.startsWith('Schedule'))).toBe(true);
  });
  it('uses the workbook schedule numbering', () => {
    const byId = (id: string) => REGULATION_DB.entries.find((e) => e.id === id)!;
    expect(byId('II:432').citation).toMatch(/^Schedule II, S\. No\. 432/);
    expect(byId('IV-Probiotics:1').group).toBe('Probiotics');
  });
});

describe('RDA reference table', () => {
  // ICMR-NIN 2020 brief note (nin.res.in/rdabook/brief_note.pdf), Tables 3 and 4: [men, women]
  const OFFICIAL: Record<string, [number, number]> = {
    'Vitamin A': [1000, 840], 'Vitamin D': [15, 15], 'Vitamin B1': [1.8, 1.7], 'Vitamin B2': [2.5, 2.4],
    Niacin: [18, 14], 'Vitamin B6': [2.4, 1.9], Folate: [300, 220], 'Vitamin B12': [2.2, 2.2],
    'Vitamin C': [80, 65], Calcium: [1000, 1000], Magnesium: [440, 370], Iron: [19, 29],
    Zinc: [17, 13], Iodine: [150, 150],
  };

  it('matches the official ICMR-NIN 2020 values for every verified row', () => {
    const verified = RDA_TABLE.filter((r) => r.verified);
    expect(verified.map((r) => r.nutrient).sort()).toEqual(Object.keys(OFFICIAL).sort());
    for (const r of verified) expect([r.adult_man, r.adult_woman]).toEqual(OFFICIAL[r.nutrient]);
  });
});
