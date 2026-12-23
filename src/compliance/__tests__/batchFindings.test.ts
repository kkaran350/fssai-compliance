import { describe, expect, it } from 'vitest';
import { evaluateFormulation, matchItem, parseFormulation } from '../index';
import { CONFIDENT_SCORE } from '../matcher';

const item = (line: string) => parseFormulation(`- ${line}`)[0];
const best = (line: string) => matchItem(item(line)).best;

// Cases found by running 20 test formulations; each was checked against the 2022 Nutra Regulations text.
describe('findings from the 20-formulation test batch', () => {
  it('matches salts written without the L- marker ("Sodium-L-ascorbate")', () => {
    expect(best('Vitamin C (as Sodium Ascorbate) - 90 mg')?.entry.id).toBe('I:14');
    expect(best('Vitamin C (as Calcium Ascorbate) - 200 mg')?.entry.id).toBe('I:15');
  });

  it('matches copper salts written as "copper ..." instead of "cupric ..."', () => {
    expect(best('Elemental Copper (as Copper Gluconate) - 1 mg')?.entry.id).toBe('I:72');
  });

  it('matches amino acid chelates where the schedule lists "as amino acid chelate"', () => {
    expect(best('Elemental Manganese (as Manganese Bisglycinate) - 2.3 mg')?.entry.id).toBe('I:111');
    expect(best('Elemental Iron (as Iron Bisglycinate) - 27 mg')?.entry.id).toBe('I:90');
  });

  it('matches MK-7, DHA and green tea names', () => {
    expect(best('Vitamin K2 (MK-7) - 90 mcg')?.entry.id).toBe('I:34');
    expect(best('DHA (from Algal Oil) - 200 mg')?.entry.id).toBe('III-B:129');
    expect(best('Green Tea Leaf Extract (98% Polyphenols, 50% EGCG) - 400 mg')?.entry.id).toMatch(/^III-A:4[01]$/);
  });

  it('does not match lemon balm (Melissa officinalis) to wormwood (Artemisia ... A. officinalis)', () => {
    expect(best('Lemon Balm Leaf Extract (Melissa officinalis) - 150 mg')?.entry.id ?? null).not.toBe('II:40');
    expect(best('Aloe vera gel powder - 1 g')?.entry.id).toBe('II:22');
  });

  it('treats a different compound with a hyphenated prefix as probable only', () => {
    const meso = best('Meso-Zeaxanthin - 10 mg');
    expect(meso === null || meso.score < CONFIDENT_SCORE).toBe(true);
    const cdp = best('Citicoline (CDP-Choline) - 250 mg');
    expect(cdp === null || cdp.score < CONFIDENT_SCORE).toBe(true);
    expect(best('Trans-Resveratrol (from Japanese Knotweed) - 250 mg')!.score).toBeGreaterThanOrEqual(CONFIDENT_SCORE);
    expect(best('Beta-Alanine - 3200 mg')!.score).toBeGreaterThanOrEqual(CONFIDENT_SCORE);
  });

  it('does not fail a probable match on the limit of the entry it might be', () => {
    const r = evaluateFormulation(parseFormulation('Active Ingredients:\n- Meso-Zeaxanthin - 10 mg'), {
      productName: 'x', categoryNo: '13.6', targetGroup: 'Adults', productFormat: 'Capsule', servingSize: '1', servingsPerDay: 1,
    } as never);
    expect(r.ingredients[0].status).toBe('review');
    expect(r.ingredients[0].checks.some((c) => /same ingredient/.test(c.message))).toBe(true);
  });

  it('treats a match found only in a "(from ...)" source as probable only', () => {
    const b = best('Bromelain (from Pineapple Stem) - 150 mg');
    expect(b === null || b.score < CONFIDENT_SCORE).toBe(true);
  });

  it('asks for the form when the bracket only repeats the nutrient ("Vitamin B3 (Niacin)")', () => {
    const r = evaluateFormulation(parseFormulation('Active Ingredients:\n- Vitamin B3 (Niacin) - 14 mg'), {
      productName: 'x', categoryNo: '13.6', targetGroup: 'Adults', productFormat: 'Capsule', servingSize: '1', servingsPerDay: 1,
    } as never);
    expect(r.ingredients[0].checks.find((c) => c.rule === 'permitted-list')!.message).toMatch(/State which form of Niacin/);
  });

  it('does not let a function-only bracket steer an additive match', () => {
    const r = evaluateFormulation(parseFormulation('Food Additives & Excipients:\n- Malic Acid (Flavor Enhancer)'), {
      productName: 'x', categoryNo: '13.6', targetGroup: 'Adults', productFormat: 'Powder', servingSize: '10 g', servingsPerDay: 1,
    } as never);
    expect(r.additives[0].displayName).not.toMatch(/flavour/i);
    expect(r.additives[0].insNo).toBe('296');
  });
});
