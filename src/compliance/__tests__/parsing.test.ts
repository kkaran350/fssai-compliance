import { describe, expect, it } from 'vitest';
import { parseLimitText } from '../limitParser';
import { findQuantities } from '../units';
import { elementFraction } from '../chemistry';
import { parseFormulation, servingsPerDayFromText } from '../formulationParser';
import { canonicalNutrient, RDA_TABLE, rdaGroupsForTarget } from '../nutrients';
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
  // ICMR-NIN 2020 full report, Table A2 (adults at moderate activity, pregnancy, a child and an
  // adolescent band) and Table A5 (other minerals, adults). Vitamin D in mcg (IU / 40).
  const A2: Record<string, Record<string, number>> = {
    'Vitamin A': { adult_man: 1000, adult_woman: 840, pregnant: 900, child_4_6: 510, girl_13_15: 890, elderly_woman: 840 },
    'Vitamin D': { adult_man: 15, adult_woman: 15, pregnant: 15, child_4_6: 15, girl_13_15: 15, elderly_woman: 20 },
    'Vitamin B1': { adult_man: 1.8, adult_woman: 1.7, pregnant: 2.0, child_4_6: 0.9, girl_13_15: 1.6, elderly_woman: 1.4 },
    'Vitamin B2': { adult_man: 2.5, adult_woman: 2.4, pregnant: 2.7, lactating_7_12m: 2.9, girl_13_15: 2.2 },
    Niacin: { adult_man: 18, adult_woman: 14, pregnant: 13, child_4_6: 9, elderly_woman: 11 },
    'Vitamin B6': { adult_man: 2.4, adult_woman: 1.9, lactating_0_6m: 2.16, lactating_7_12m: 2.07 },
    Folate: { adult_man: 300, adult_woman: 220, pregnant: 570, boy_16_18: 340, elderly_woman: 200 },
    'Vitamin B12': { adult_man: 2.2, pregnant: 2.45, lactating_0_6m: 3.2, child_1_3: 1.2 },
    'Vitamin C': { adult_man: 80, adult_woman: 65, lactating_0_6m: 115, child_1_3: 30 },
    Calcium: { adult_man: 1000, adult_woman: 1000, lactating_0_6m: 1200, boy_16_18: 1050, elderly_man: 1200 },
    Magnesium: { adult_man: 440, adult_woman: 370, girl_10_12: 250, boy_13_15: 345 },
    Iron: { adult_man: 19, adult_woman: 29, pregnant: 27, girl_16_18: 32, elderly_woman: 19 },
    Zinc: { adult_man: 17, adult_woman: 13.2, boy_16_18: 17.6, girl_13_15: 12.8 },
    Iodine: { adult_man: 140, adult_woman: 140, pregnant: 220, lactating_0_6m: 280, child_7_9: 90, boy_10_12: 100 },
    Phosphorus: { adult_man: 600, adult_woman: 600 },
    Potassium: { adult_man: 3500 },
    Copper: { adult_man: 1.7, adult_woman: 1.7 },
    Manganese: { adult_man: 4 },
    Chromium: { adult_man: 50 },
    Selenium: { adult_man: 40 },
    // Section 13.3: FAO/WHO values accepted (vitamin E 7.5-10 mg, vitamin K 55 mcg for adults).
    'Vitamin E': { adult_man: 10, adult_woman: 7.5, elderly_woman: 7.5 },
    'Vitamin K': { adult_man: 55, adult_woman: 55 },
    // Tables 12.9.1 and 12.8.1 (adequate intakes).
    Biotin: { adult_man: 25, adult_woman: 25, lactating_0_6m: 30, child_1_3: 7, girl_10_12: 16, boy_13_15: 20 },
    'Pantothenic acid': { adult_man: 5, pregnant: 5, lactating_7_12m: 7, child_4_6: 3, child_7_9: 4, girl_16_18: 5 },
  };

  it('matches the ICMR-NIN 2020 full report for every row', () => {
    const verified = RDA_TABLE.filter((r) => r.verified);
    expect(verified.map((r) => r.nutrient).sort()).toEqual(Object.keys(A2).sort());
    for (const r of verified) for (const [g, v] of Object.entries(A2[r.nutrient])) expect(r.values[g as keyof typeof r.values], `${r.nutrient} ${g}`).toBe(v);
    // A2 nutrients cover all 16 groups; A5 minerals only adults and the elderly.
    for (const r of verified) expect(Object.keys(r.values)).toHaveLength(r.nutrient in { Phosphorus: 1, Potassium: 1, Copper: 1, Manganese: 1, Chromium: 1, Selenium: 1, 'Vitamin E': 1, 'Vitamin K': 1 } ? 4 : 16);
    expect(RDA_TABLE.filter((r) => !r.verified).map((r) => r.nutrient)).toEqual([]);
  });
});

describe('RDA groups from the target group', () => {
  it('maps target-group text to ICMR-NIN groups', () => {
    const g = (t: string) => rdaGroupsForTarget(t).groups;
    expect(g('Adult Males (> 18 Years)')).toEqual(['adult_man']);
    expect(g('Adults (Men & Women)')).toEqual(['adult_man', 'adult_woman']);
    expect(g('Adults & Elderly (> 40 Years)')).toEqual(['adult_man', 'adult_woman', 'elderly_man', 'elderly_woman']);
    expect(g('Pregnant & Lactating Women')).toEqual(['pregnant', 'lactating_0_6m', 'lactating_7_12m']);
    expect(g('Lactating mothers (0-6 months)')).toEqual(['lactating_0_6m']);
    expect(g('Children (4-12 years)')).toEqual(['child_4_6', 'child_7_9', 'boy_10_12', 'girl_10_12']);
    expect(g('Girls 13-18 years')).toEqual(['girl_13_15', 'girl_16_18']);
    expect(g('Children above 5 years of age')).toEqual(['child_4_6', 'child_7_9', 'boy_10_12', 'girl_10_12', 'boy_13_15', 'girl_13_15', 'boy_16_18', 'girl_16_18']);
    expect(g('Adolescents (12-18 Years)')).toEqual(['boy_10_12', 'girl_10_12', 'boy_13_15', 'girl_13_15', 'boy_16_18', 'girl_16_18']);
    expect(g('Elderly / Geriatric Population (> 60 Years)')).toEqual(['elderly_man', 'elderly_woman']);
    expect(g('Athletes & Active Individuals')).toEqual(['adult_man', 'adult_woman']);
    expect(g('Senior citizens')).toEqual(['elderly_man', 'elderly_woman']);
    expect(rdaGroupsForTarget('Children')).toMatchObject({ groups: [], unsupported: [expect.stringMatching(/unstated age/)] });
    expect(rdaGroupsForTarget('Infants 0-6 months')).toMatchObject({ groups: [], unsupported: [expect.stringMatching(/infants/)] });
  });
});
