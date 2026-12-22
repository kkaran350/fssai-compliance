/**
 * The food category system and the category additive provisions of FSS (FPS&FA) Regulations, 2011,
 * Appendix A, Version 3 (01.08.2025): Part I (category numbers and names) and Part IV, Tables 1-15
 * ("Use of food additives in food products"), with the Notes to the provisions.
 *
 * Data: src/compliance/data/food-additive-tables.json, made by scripts/extract-appendix-a-tables.py
 * from data/fssai/fpsfa-appendix-a-v3-2025-08-01.pdf.
 *
 * The system is hierarchical (Appendix A, I(a)): an additive permitted in a category is permitted in
 * all its sub-categories unless stated otherwise. So the list for 1.2.1.2 holds the rows of 1.2.1.2,
 * 1.2.1, 1.2 and 1.0. A category marked "No additives permitted" stops that inheritance.
 */
import appendixJson from './data/appendix-a.json';
import tablesJson from './data/food-additive-tables.json';
import { AdditiveList, AdditiveListRow } from './types';

interface Provision {
  category: string;
  page: number;
  name: string;
  insNo: string;
  maxLevel: string;
  notes: string;
  /** The Annex-1 group a capitalised name stands for, e.g. "PHOSPHATES". */
  group?: string;
}
interface FoodAdditiveTables {
  source: { document: string; file: string; part: string };
  categories: { no: string; name: string }[];
  noAdditives: string[];
  referrals: Record<string, string>;
  remarks: Record<string, string[]>;
  provisions: Provision[];
  notes: Record<string, string>;
}
const DATA = tablesJson as FoodAdditiveTables;

export const FOOD_CATEGORY_SOURCE = DATA.source;
export const FOOD_CATEGORIES: { no: string; name: string }[] = DATA.categories;
export const ADDITIVE_NOTES: Record<string, string> = DATA.notes;

const NAMES = new Map(DATA.categories.map((c) => [c.no, c.name]));
const NO_ADDITIVES = new Set(DATA.noAdditives);
const BY_CATEGORY = new Map<string, Provision[]>();
for (const p of DATA.provisions) BY_CATEGORY.set(p.category, [...(BY_CATEGORY.get(p.category) ?? []), p]);

/** "1.2.1" from "1.2.1 Fermented milks", "1.2.1." or " 1.2.1 "; "" if there is no number. */
export function categoryNumber(text: string): string {
  const m = (text || '').trim().match(/^(\d{1,2}(?:\.\d{1,2}){0,4})(?![\d.]*\d)/);
  if (!m) return '';
  const n = m[1].replace(/\.$/, '');
  return /^\d{1,2}$/.test(n) ? `${n}.0` : n;
}

export function categoryName(no: string): string | undefined {
  return NAMES.get(no);
}

/** The parent of a category: 1.2.1.1 -> 1.2.1, 1.2 -> 1.0, 1.0 -> null. */
export function parentCategory(no: string): string | null {
  const parts = no.split('.');
  if (parts.length > 2) return parts.slice(0, -1).join('.');
  if (parts.length === 2 && parts[1] !== '0') return `${parts[0]}.0`;
  return null;
}

/** The category and its parents, nearest first, up to the first "No additives permitted" category. */
export function categoryChain(no: string): string[] {
  const out: string[] = [];
  for (let c: string | null = no; c; c = parentCategory(c)) {
    out.push(c);
    if (NO_ADDITIVES.has(c)) break;
  }
  return out;
}

/** "33, 227" -> "Note 33: As phosphorus. Note 227: For use in sterilized and UHT treated milks only." */
export function expandNotes(notes: string): string | null {
  const t = (notes || '').trim();
  if (!t) return null;
  const keys = t.split(/[,\s]+/).filter(Boolean);
  if (keys.every((k) => ADDITIVE_NOTES[k])) return keys.map((k) => `Note ${k}: ${ADDITIVE_NOTES[k]}`).join(' ');
  // Free text ("Permitted in khoya only"), sometimes with note numbers mixed in.
  const known = keys.filter((k) => /^(X[ST]|FS)?\d{1,3}[a-z]?$/.test(k) && ADDITIVE_NOTES[k]);
  const text = t.replace(/\bcalculate d\b/g, 'calculated').replace(/\s+/g, ' ');
  return [text, ...known.map((k) => `Note ${k}: ${ADDITIVE_NOTES[k]}`)].join(' ');
}

/** One INS number in the form the INS list uses ("160a(ii)", "950"); null for lists of several. */
function singleIns(ins: string): string | null {
  const t = ins.replace(/\s+/g, '');
  return /^\d{3,4}[a-z]?(\([ivx]+\))?$/.test(t) ? t : null;
}

export interface CategoryRow extends AdditiveListRow {
  /** The category the row is printed under (the product's category or a parent of it). */
  category: string;
  page: number;
  /** INS numbers as printed when the row gives several, e.g. "160b(i),(ii)". */
  insText: string;
}

export interface CategoryProvisions {
  no: string;
  name: string;
  /** Additive list for the category: its own rows and its parents'. Empty when no additives are permitted. */
  list: Omit<AdditiveList, 'rows'> & { rows: CategoryRow[] };
  noAdditivesPermitted: boolean;
  /** Remarks the table prints for the category or its parents ("No colours permitted in iced tea ..."). */
  remarks: string[];
  /** For category 13: provisions are in the product standards or the Nutra Regulations. */
  referral: string | null;
}

export function categoryProvisions(categoryText: string): CategoryProvisions | null {
  const no = categoryNumber(categoryText);
  const name = NAMES.get(no);
  if (!name) return null;
  const chain = categoryChain(no);
  const rows: CategoryRow[] = [];
  for (const c of chain) {
    for (const p of BY_CATEGORY.get(c) ?? []) {
      rows.push({
        sNo: rows.length + 1,
        name: p.group ?? p.name,
        insNo: singleIns(p.insNo),
        insText: p.insNo,
        functionalUse: null,
        maxLevel: p.maxLevel,
        note: expandNotes(p.notes),
        category: c,
        page: p.page,
      });
    }
  }
  const top = no.split('.')[0];
  const remarks = chain.flatMap((c) => DATA.remarks[c] ?? []);
  return {
    no,
    name,
    noAdditivesPermitted: NO_ADDITIVES.has(no),
    remarks,
    referral: DATA.referrals[`${top}.0`] ?? null,
    list: {
      id: 'FCAT',
      title: `Appendix A, Table ${top}: food category ${no} (${name})`,
      appliesTo: `Food category ${no} and, by the hierarchy, its sub-categories`,
      reference: `FSS (Food Products Standards and Food Additives) Regulations, 2011, Appendix A, Version 3 (01.08.2025), IV. Use of food additives in food products, Table ${top}, food category ${no} (${name})${chain.length > 1 ? ` with the provisions of its parent categories ${chain.slice(1).join(', ')}` : ''}`,
      note: remarks.length ? remarks.join(' ') : null,
      rows,
    },
  };
}

/** Citation for one row, e.g. "FSS (FPS&FA) Regs 2011, Appendix A (Ver. 3, 01.08.2025), Table 1, cat. 1.1.2: Acesulfame potassium, INS 950". */
export function citeCategoryRow(row: CategoryRow): string {
  const table = row.category.split('.')[0];
  const ins = row.insText ? `, INS ${row.insText}` : '';
  return `FSS (FPS&FA) Regs 2011, Appendix A (Ver. 3, 01.08.2025), Table ${table}, cat. ${row.category}: ${row.name}${ins}`;
}

const GROUP_INS = new Map<string, string[]>(
  (appendixJson as { groups: { name: string; members: { insNo: string }[] }[] }).groups.map((g) => [g.name, g.members.map((m) => m.insNo)]),
);

/** Categories whose own rows permit an additive (by INS number, directly or through its group), in table order. */
export function categoriesPermitting(insNo: string): string[] {
  const base = insNo.replace(/\(.*$/, '');
  const hits = new Set<string>();
  for (const p of DATA.provisions) {
    const own = singleIns(p.insNo);
    const ok =
      (own && (own === insNo || own === base || own.replace(/\(.*$/, '') === insNo)) ||
      (p.group && (GROUP_INS.get(p.group) ?? []).some((i) => i === insNo || i.replace(/\(.*$/, '') === base));
    if (ok && !/^0/.test(p.maxLevel)) hits.add(p.category);
  }
  return [...hits];
}
