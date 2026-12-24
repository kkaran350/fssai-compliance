/**
 * Elemental content of mineral salts, computed from chemical formulas with standard
 * atomic weights (IUPAC, conventional values). Nothing here is a regulatory value:
 * it is chemistry, and every factor can be re-derived from the formula shown.
 */

const ATOMIC_WEIGHT: Record<string, number> = {
  H: 1.008, C: 12.011, N: 14.007, O: 15.999, Na: 22.99, Mg: 24.305, P: 30.974, S: 32.06,
  Cl: 35.45, K: 39.098, Ca: 40.078, Cr: 51.996, Mn: 54.938, Fe: 55.845, Cu: 63.546,
  Zn: 65.38, Se: 78.971, Mo: 95.95, I: 126.904,
};

/** Parse a formula like "Ca3(C6H5O7)2·4H2O" into element counts. */
export function parseFormula(formula: string): Record<string, number> {
  const parts = formula.split(/[·.*]/);
  const total: Record<string, number> = {};
  for (const part of parts) {
    const m = part.match(/^(\d+)(.*)$/);
    const mult = m ? parseInt(m[1], 10) : 1;
    const counts = parseGroup(m ? m[2] : part);
    for (const [el, n] of Object.entries(counts)) total[el] = (total[el] ?? 0) + n * mult;
  }
  return total;
}

function parseGroup(s: string): Record<string, number> {
  const stack: Record<string, number>[] = [{}];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '(') {
      stack.push({});
      i++;
    } else if (ch === ')') {
      i++;
      let digits = '';
      while (i < s.length && /\d/.test(s[i])) digits += s[i++];
      const mult = digits ? parseInt(digits, 10) : 1;
      const group = stack.pop()!;
      const top = stack[stack.length - 1];
      for (const [el, n] of Object.entries(group)) top[el] = (top[el] ?? 0) + n * mult;
    } else {
      const m = s.slice(i).match(/^([A-Z][a-z]?)(\d*)/);
      if (!m) throw new Error(`Cannot parse formula "${s}" at "${s.slice(i)}"`);
      if (!(m[1] in ATOMIC_WEIGHT)) throw new Error(`Unknown element ${m[1]}`);
      const top = stack[stack.length - 1];
      top[m[1]] = (top[m[1]] ?? 0) + (m[2] ? parseInt(m[2], 10) : 1);
      i += m[0].length;
    }
  }
  return stack[0];
}

export function molarMass(formula: string): number {
  return Object.entries(parseFormula(formula)).reduce((sum, [el, n]) => sum + ATOMIC_WEIGHT[el] * n, 0);
}

/** Mass fraction of `element` in `formula`, 0–1. */
export function elementFraction(formula: string, element: string): number {
  const counts = parseFormula(formula);
  if (!counts[element]) return 0;
  return (ATOMIC_WEIGHT[element] * counts[element]) / molarMass(formula);
}

export interface SaltInfo {
  /** Names as they appear in formulations (normalised by the matcher). */
  names: string[];
  formula: string;
  element: string;
  /** Nutrient name as used in Schedule I and the RDA table. */
  nutrient: string;
  /** Set when the same name is commonly sold in several hydration states. */
  hydrateNote?: string;
}

/**
 * Common mineral sources. The most specific name should come first in `names`,
 * because the lookup picks the longest name found in the text.
 */
export const SALTS: SaltInfo[] = [
  { names: ['calcium carbonate'], formula: 'CaCO3', element: 'Ca', nutrient: 'Calcium' },
  { names: ['calcium citrate malate'], formula: 'Ca6(C6H5O7)2(C4H4O5)3', element: 'Ca', nutrient: 'Calcium', hydrateNote: 'Composition of calcium citrate malate varies by supplier; use the certificate of analysis.' },
  { names: ['calcium citrate', 'tricalcium citrate'], formula: 'Ca3(C6H5O7)2·4H2O', element: 'Ca', nutrient: 'Calcium', hydrateNote: 'Assumed tetrahydrate.' },
  { names: ['calcium lactate'], formula: 'C6H10CaO6·5H2O', element: 'Ca', nutrient: 'Calcium', hydrateNote: 'Assumed pentahydrate.' },
  { names: ['calcium gluconate'], formula: 'C12H22CaO14·H2O', element: 'Ca', nutrient: 'Calcium', hydrateNote: 'Assumed monohydrate.' },
  { names: ['dicalcium phosphate', 'calcium hydrogen phosphate', 'calcium phosphate dibasic'], formula: 'CaHPO4·2H2O', element: 'Ca', nutrient: 'Calcium', hydrateNote: 'Assumed dihydrate.' },
  { names: ['tricalcium phosphate', 'calcium phosphate tribasic'], formula: 'Ca3(PO4)2', element: 'Ca', nutrient: 'Calcium' },
  { names: ['magnesium oxide'], formula: 'MgO', element: 'Mg', nutrient: 'Magnesium' },
  { names: ['magnesium hydroxide'], formula: 'Mg(OH)2', element: 'Mg', nutrient: 'Magnesium' },
  { names: ['magnesium carbonate'], formula: 'MgCO3', element: 'Mg', nutrient: 'Magnesium' },
  { names: ['magnesium citrate'], formula: 'Mg3(C6H5O7)2', element: 'Mg', nutrient: 'Magnesium', hydrateNote: 'Assumed anhydrous.' },
  { names: ['magnesium sulphate'], formula: 'MgSO4·7H2O', element: 'Mg', nutrient: 'Magnesium', hydrateNote: 'Assumed heptahydrate.' },
  { names: ['magnesium glycinate', 'magnesium bisglycinate'], formula: 'C4H8MgN2O4', element: 'Mg', nutrient: 'Magnesium' },
  { names: ['magnesium l-threonate', 'magnesium threonate'], formula: 'C8H14MgO10', element: 'Mg', nutrient: 'Magnesium' },
  { names: ['magnesium malate'], formula: 'C4H4MgO5', element: 'Mg', nutrient: 'Magnesium', hydrateNote: 'Assumed anhydrous.' },
  { names: ['zinc picolinate'], formula: 'C12H8N2O4Zn', element: 'Zn', nutrient: 'Zinc' },
  { names: ['zinc sulphate monohydrate'], formula: 'ZnSO4·H2O', element: 'Zn', nutrient: 'Zinc' },
  { names: ['zinc sulphate heptahydrate'], formula: 'ZnSO4·7H2O', element: 'Zn', nutrient: 'Zinc' },
  { names: ['zinc sulphate'], formula: 'ZnSO4·H2O', element: 'Zn', nutrient: 'Zinc', hydrateNote: 'Hydration state not stated; monohydrate assumed.' },
  { names: ['zinc oxide'], formula: 'ZnO', element: 'Zn', nutrient: 'Zinc' },
  { names: ['zinc gluconate'], formula: 'C12H22O14Zn', element: 'Zn', nutrient: 'Zinc' },
  { names: ['zinc citrate'], formula: 'Zn3(C6H5O7)2·2H2O', element: 'Zn', nutrient: 'Zinc', hydrateNote: 'Assumed dihydrate.' },
  { names: ['zinc bisglycinate', 'zinc glycinate'], formula: 'C4H8N2O4Zn', element: 'Zn', nutrient: 'Zinc' },
  { names: ['ferrous fumarate'], formula: 'C4H2FeO4', element: 'Fe', nutrient: 'Iron' },
  { names: ['ferrous sulphate dried', 'dried ferrous sulphate'], formula: 'FeSO4·H2O', element: 'Fe', nutrient: 'Iron' },
  { names: ['ferrous sulphate'], formula: 'FeSO4·7H2O', element: 'Fe', nutrient: 'Iron', hydrateNote: 'Assumed heptahydrate; dried ferrous sulphate contains more iron.' },
  { names: ['ferrous gluconate'], formula: 'C12H22FeO14·2H2O', element: 'Fe', nutrient: 'Iron', hydrateNote: 'Assumed dihydrate.' },
  { names: ['ferrous bisglycinate', 'ferrous glycinate', 'iron bisglycinate'], formula: 'C4H8FeN2O4', element: 'Fe', nutrient: 'Iron' },
  { names: ['cupric sulphate', 'copper sulphate'], formula: 'CuSO4·5H2O', element: 'Cu', nutrient: 'Copper', hydrateNote: 'Assumed pentahydrate.' },
  { names: ['cupric oxide', 'copper oxide'], formula: 'CuO', element: 'Cu', nutrient: 'Copper' },
  { names: ['cupric gluconate', 'copper gluconate'], formula: 'C12H22CuO14', element: 'Cu', nutrient: 'Copper' },
  { names: ['manganese sulphate'], formula: 'MnSO4·H2O', element: 'Mn', nutrient: 'Manganese', hydrateNote: 'Assumed monohydrate.' },
  { names: ['manganese gluconate'], formula: 'C12H22MnO14·2H2O', element: 'Mn', nutrient: 'Manganese', hydrateNote: 'Assumed dihydrate.' },
  { names: ['potassium iodide'], formula: 'KI', element: 'I', nutrient: 'Iodine' },
  { names: ['potassium iodate'], formula: 'KIO3', element: 'I', nutrient: 'Iodine' },
  { names: ['sodium iodide'], formula: 'NaI', element: 'I', nutrient: 'Iodine' },
  { names: ['sodium selenite'], formula: 'Na2SeO3', element: 'Se', nutrient: 'Selenium', hydrateNote: 'Assumed anhydrous; the pentahydrate contains less selenium.' },
  { names: ['sodium selenate'], formula: 'Na2SeO4', element: 'Se', nutrient: 'Selenium' },
  { names: ['selenomethionine', 'l-selenomethionine'], formula: 'C5H11NO2Se', element: 'Se', nutrient: 'Selenium' },
  { names: ['chromium picolinate'], formula: 'C18H12CrN3O6', element: 'Cr', nutrient: 'Chromium' },
  { names: ['chromium chloride', 'chromic chloride'], formula: 'CrCl3·6H2O', element: 'Cr', nutrient: 'Chromium', hydrateNote: 'Assumed hexahydrate.' },
  { names: ['sodium molybdate'], formula: 'Na2MoO4·2H2O', element: 'Mo', nutrient: 'Molybdenum', hydrateNote: 'Assumed dihydrate.' },
  { names: ['potassium chloride'], formula: 'KCl', element: 'K', nutrient: 'Potassium' },
  { names: ['potassium citrate'], formula: 'K3C6H5O7·H2O', element: 'K', nutrient: 'Potassium', hydrateNote: 'Assumed monohydrate.' },
];
