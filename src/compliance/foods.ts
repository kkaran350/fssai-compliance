import { containsPhrase, normalize } from './text';

/**
 * Ordinary foods that turn up in formulations. They are neither Schedule ingredients nor food additives:
 * an additive is a substance "not normally consumed as a food by itself or used as a typical ingredient of
 * the food" (Food Safety and Standards Act, 2006, s. 3(1)(k)).
 */
const ORDINARY_FOODS = [
  'sugar', 'sucrose', 'glucose syrup', 'liquid glucose', 'dextrose', 'fructose', 'invert sugar', 'invert syrup', 'jaggery', 'honey', 'maltodextrin',
  'malt extract', 'milk powder', 'milk solids', 'whey powder', 'cocoa powder', 'ghee',
  'pink salt', 'rock salt', 'iodised salt', 'iodized salt', 'table salt', 'common salt', 'sunflower oil', 'palm oil', 'soybean oil', 'coconut oil', 'rice bran oil', 'mustard oil', 'groundnut oil', 'olive oil', 'vegetable oil', 'vegetable fat',
  'wheat flour', 'atta', 'maida', 'refined flour', 'rice flour', 'ragi flour', 'barley flour', 'oat flour', 'gram flour', 'besan', 'corn flour', 'semolina', 'suji', 'oats', 'wheat bran', 'oat bran', 'puffed rice',
  'fruit pulp', 'fruit juice', 'pulp', 'puree', 'juice concentrate', 'juice', 'almonds', 'cashew', 'raisins', 'peanut butter', 'egg powder', 'vinegar', 'pistachio powder', 'almond powder', 'almond paste',
  'spices condiments', 'mixed spices', 'spice mix', 'potato flakes', 'potato solids', 'palmolein', 'toned milk', 'skimmed milk', 'full cream milk', 'milk fat', 'tomato paste', 'date paste', 'dates paste', 'wheat gluten',
];
/** Too short to find inside a longer name ("milk thistle", "tea tree"): the whole name must be this. */
const WHOLE_NAME_FOODS = new Set(['water', 'glucose', 'milk', 'cocoa', 'chocolate', 'butter', 'salt', 'dates', 'yeast', 'tea', 'coffee', 'cream', 'curd', 'eggs']);

/** The ordinary food a line names, or null. Extracts, isolates and flavours are not the food itself. */
export function ordinaryFood(name: string): string | null {
  const main = normalize(name.replace(/\([^)]*\)/g, ' '));
  if (/\b(isolate|flavour|flavor|flavouring|essence|hydrolysate|colour|color|lecithin|peptide|peptides)\b/.test(main)) return null;
  if (/\bextract\b/.test(main) && !/\bmalt extract\b/.test(main)) return null;
  if (WHOLE_NAME_FOODS.has(main)) return main;
  if (isWater(name)) return 'water';
  let best: string | null = null;
  for (const f of ORDINARY_FOODS) if ((!best || f.length > best.length) && containsPhrase(main, f)) best = f;
  return best;
}

export const isWater = (name: string) => /^(purified |potable |drinking |dm |deionized |deionised |demineralised |demineralized |treated )?water$/.test(normalize(name.replace(/\([^)]*\)/g, ' ')));

/** Additives that must not be used in any food, whatever the category. */
export const PROHIBITED_ADDITIVES: { names: string[]; ins: string[]; why: string }[] = [
  {
    names: ['potassium bromate'],
    ins: ['924', '924a'],
    why: 'Potassium bromate is not permitted in food in India: FSSAI withdrew it in 2016, and no food category or GMP Table entry of Appendix A (Version 3, 01.08.2025) lists it. Remove it.',
  },
];

export function prohibitedAdditive(text: string, ins: string | null): string | null {
  return PROHIBITED_ADDITIVES.find((p) => p.names.some((n) => containsPhrase(text, n)) || (ins && p.ins.includes(ins)))?.why ?? null;
}
