/** Checked against FSSAI's list of non-specified food applications (approved, rejected, closed) as on 04.01.2023. */
import { describe, expect, it } from 'vitest';
import { evaluateFormulation } from '../engine';
import { parseFormulation } from '../formulationParser';

const one = (text: string) =>
  evaluateFormulation(parseFormulation(text), { productName: 'Test', categoryNo: '13.6', targetGroup: 'Adults', productFormat: 'Powder', servingSize: '5 g', servingsPerDay: 1 }).ingredients[0];
const id = (text: string) => one(text).match?.entry.id ?? null;

describe('a derivative of an amino acid or nutrient is not the plain one', () => {
  it.each([
    'S-Adenosyl-L-Methionine 400 mg', 'SAMe (S-Adenosyl Methionine) 400 mg', '5-Hydroxy-L-Tryptophan 50 mg',
    'L-Arginine Alpha-Ketoglutarate 1 g', 'L-Ornithine alpha-ketoglutarate 1 g', 'L-Arginine nitrate 1 g', 'L-Arginine silicate 500 mg',
    'Choline stabilized orthosilicic acid 10 mg', 'Alpha GPC (Choline alfoscerate) 300 mg', 'Glycine propionyl-L-carnitine 1 g',
    'Leucine (HMB) beta-hydroxy beta-methylbutyrate 1 g', 'Creatine ethyl ester 1 g',
  ])('%s goes to review', (text) => expect(one(text).status).toBe('review'));
  it.each([
    ['Acetyl L-Carnitine 500 mg', 'I:151'], ['N-Acetyl-L-Tyrosine 300 mg', 'I:202'], ['N-Acetyl L-Cysteine 300 mg', 'I:198'],
    ['L-Arginine hydrochloride 1 g', 'I:162'], ['L-Methionine 500 mg', 'I:188'], ['L-Tryptophan 100 mg', 'I:193'],
    ['Choline bitartrate 200 mg', 'I:153'], ['L-Leucine 2 g', 'I:181'], ['Ubiquinol acetate 100 mg', 'III-A:12'],
  ])('%s is still found', (text, expected) => expect(id(text)).toBe(expected));
  it('says what FSSAI decided about SAMe', () => {
    const m = one('S-Adenosyl-L-Methionine 400 mg').checks.map((c) => c.message).join(' ');
    expect(m).toMatch(/rejected/);
    expect(m).toMatch(/04\.01\.2023/);
  });
});
