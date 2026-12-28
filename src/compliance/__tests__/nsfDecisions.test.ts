/** FSSAI's list of non-specified food applications as on 09.12.2026, shown beside ingredients that are in no Schedule. */
import { describe, expect, it } from 'vitest';
import { evaluateFormulation } from '../engine';
import { parseFormulation } from '../formulationParser';
import { checkSoi } from '../soiCheck';
import { NSF_DECISIONS, NSF_SUBSTANCES, decisionsFor } from '../nsf';

const one = (text: string) =>
  evaluateFormulation(parseFormulation(text), { productName: 'Test', categoryNo: '13.6', targetGroup: 'Adults', productFormat: 'Powder', servingSize: '5 g', servingsPerDay: 1 }).ingredients[0];
const nsf = (text: string) => one(text).checks.find((c) => c.rule === 'nsf');

describe('the data', () => {
  it('holds every row of the approved and rejected lists', () => {
    const count = (s: string) => NSF_DECISIONS.filter((d) => d.status === s).length;
    expect([count('approved'), count('rejected'), count('revoked'), count('pending')]).toEqual([403, 339, 13, 70]);
  });
  it.each(NSF_SUBSTANCES.map((s) => s.name))('%s is found in the list by its own name', (name) => expect(decisionsFor(name)?.rows.length).toBeGreaterThan(0));
});

describe('messages', () => {
  it('approved for some and rejected for others', () => {
    const c = nsf('5-HTP (Griffonia simplicifolia) 50 mg')!;
    expect(c.status).toBe('review');
    expect(c.message).toMatch(/approved once \(13\.02\.2024\)/);
    expect(c.message).toMatch(/rejected once \(13\.12\.2024\)/);
    expect(c.message).toMatch(/only the company/);
  });
  it('gives the latest date when there are several', () => {
    expect(nsf('Palmitoylethanolamide 300 mg')!.message).toMatch(/approved \d+ times \(latest 02\.12\.2026\)/);
  });
  it('only rejected', () => {
    const m = nsf('NMN 250 mg')!.message;
    expect(m).toMatch(/rejected \d+ times/);
    expect(m).not.toMatch(/approved/);
    expect(m).toMatch(/Do not use it/);
  });
  it.each(['D-Chiro-Inositol 50 mg', "Devil's claw extract 200 mg", 'S-Adenosyl-L-Methionine 400 mg', 'SAMe 400 mg'])('%s: approval revoked', (t) => {
    expect(nsf(t)!.message).toMatch(/revoked/);
    expect(nsf(t)!.message).toMatch(/Do not use it/);
  });
  it.each(['Magnesium L-Threonate 1 g', 'Magnesium bisglycinate 500 mg', 'Zinc carnosine 75 mg', "Lion's Mane mushroom extract 500 mg", 'Açai berry powder 500 mg', 'Maca root powder 1 g', 'Lactobacillus crispatus 1 billion CFU'])('covers %s', (t) => expect(nsf(t)).toBeDefined());
});

it('names shilajit, not the fulvic acid in it', () => expect(nsf('Shilajit extract (50% Fulvic Acid) 300 mg')!.message).toMatch(/naming Shilajit/));

it('is shown in SOI check too', () => {
  const product = { productName: 'T', categoryNo: '13.6', targetGroup: 'Adults', productFormat: 'Powder', servingSize: '5 g', servingsPerDay: '1' };
  const row = { name: 'Tongkat ali extract', quantity: '200 mg', citation: '', limit: '', rdaPercent: '', insNo: '' };
  const r = checkSoi({ product, ingredients: [row], additives: [], notes: [] } as never);
  expect(r.rows[0].findings.some((x) => /naming Tongkat ali/.test(x.message))).toBe(true);
});

describe('stays quiet', () => {
  it.each(['Vitamin C (Ascorbic acid) 40 mg', 'Ashwagandha root extract 600 mg', 'Myo-Inositol 500 mg', 'Pea protein isolate 5 g', 'L-Arginine 1 g', 'Magnesium oxide 100 mg', 'Macadamia 1 g', 'Unknown herb 5 mg'])('%s', (t) => expect(nsf(t)).toBeUndefined());
});
