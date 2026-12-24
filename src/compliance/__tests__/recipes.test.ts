import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluateFormulation, parseFormulation } from '../index';
import type { ComplianceReport, ProductContext } from '../types';

/**
 * The 75 trial recipes, frozen. Each verdict in recipes/verdicts.txt is what the engine said when it was last
 * reviewed: any change shows up here as a diff. Read the diff line by line against the regulation, then accept
 * it with `npx vitest run src/compliance/__tests__/recipes.test.ts -u`. A frozen verdict is not proof that the
 * verdict is right; the hand-checked expectations are in the other test files.
 */
const read = (f: string) => readFileSync(new URL(`./recipes/${f}`, import.meta.url), 'utf8');
type Recipe = { id: string; text: string; product: ProductContext };

function first20(): Recipe[] {
  return read('first20.txt').split(/^(?=Batch \d+:)/m).filter((p) => /^Batch/.test(p)).map((p) => {
    const [title, ...rest] = p.split('\n');
    const productFormat = /softgel/i.test(title) ? 'Softgel' : /powder/i.test(title) ? 'Powder' : /tablet/i.test(title) ? 'Tablet' : 'Capsule';
    const targetGroup = /prenatal/i.test(title) ? 'Pregnant women' : 'Adults (Men & Women)';
    return { id: title.trim(), text: rest.join('\n'), product: { productName: title.replace(/^Batch \d+: /, '').trim(), categoryNo: '13.6', targetGroup, productFormat, servingSize: '1', servingsPerDay: 1 } };
  });
}

function varied15(): Recipe[] {
  const CATEGORY: Record<string, string[]> = { 13: ['7.2.2', '7.2.1'], 14: ['14.1.4', '14.1.4.2', '14.1.2.1'] };
  return read('varied15.txt').split(/^(?=\d+\. )/m).filter((p) => p.trim()).flatMap((p) => {
    const [, no, name] = p.match(/^(\d+)\. (.*)/)!;
    const field = (k: string) => p.match(new RegExp(`[*-] ${k}: (.*)`))![1].trim();
    return (CATEGORY[no] ?? ['13.6']).map((categoryNo) => ({
      id: `Recipe ${no}: ${name.trim()} (cat. ${categoryNo})`,
      text: p.slice(p.indexOf('Active Ingredients')),
      product: { productName: name.trim(), categoryNo, targetGroup: field('Target Group'), productFormat: field('Format'), servingSize: field('Serving Size'), servingsPerDay: Number(field('Servings per Day').match(/\d+/)![0]) },
    }));
  });
}

/** The blind batches: scored before their answer keys were seen. Kept exactly as pasted, headings glued to lines included. */
function blind20(file: string, label: string): Recipe[] {
  return read(file).split(/^(?=\d+\. )/m).filter((p) => p.trim()).map((p) => {
    const [, no, name] = p.match(/^(\d+)\. (.*)/)!;
    const field = (k: string) => p.match(new RegExp(`[*-] ${k}: (.*)`))![1].trim();
    return {
      id: `${label} ${no}: ${name.trim()}`,
      text: p,
      product: { productName: name.trim(), categoryNo: field('Category'), targetGroup: field('Target Group'), productFormat: field('Format'), servingSize: field('Serving Size'), servingsPerDay: Number(field('Servings per Day').match(/\d+/)![0]) },
    };
  });
}

function verdict(id: string, r: ComplianceReport): string {
  const why = (checks: { rule: string; status: string }[]) => [...new Set(checks.filter((c) => c.status !== 'pass').map((c) => `${c.status} ${c.rule}`))].join(', ');
  const line = (status: string, name: string, cites: string, reasons: string) => `${status.padEnd(6)} ${name} -> ${cites}${reasons ? ` | ${reasons}` : ''}`;
  return [
    `## ${id}: ${r.summary.overall}`,
    ...r.ingredients.map((a) => line(a.status, a.item.name, a.match?.entry.id ?? 'no entry', why(a.checks))),
    ...r.additives.map((a) => line(a.status, `[additive] ${a.item.name}`, a.listing ? `${a.displayName}, ${a.permittedLevel}` : 'no listing', why(a.checks))),
    ...r.productChecks.filter((c) => c.status !== 'pass').map((c) => line(c.status, '[product]', c.rule, '')),
  ].join('\n');
}

describe('the 75 trial recipes', () => {
  const recipes = [...first20(), ...varied15(), ...blind20('blind20.txt', 'Blind'), ...blind20('blind20b.txt', 'BlindB')];
  it('has all 75 recipes', () => expect(new Set(recipes.map((r) => r.id.split(/[:(]/)[0].trim())).size).toBe(75));
  it('gives the reviewed verdicts', async () => {
    const out = recipes.map((r) => verdict(r.id, evaluateFormulation(parseFormulation(r.text), r.product))).join('\n\n');
    await expect(`${out}\n`).toMatchFileSnapshot('./recipes/verdicts.txt');
  }, 60000);
});
