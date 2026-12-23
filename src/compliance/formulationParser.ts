import { detectBasis } from './limitParser';
import { FormulationItem, ItemRole } from './types';
import { findQuantities } from './units';

const ADDITIVE_HEADER = /(additive|excipient|inactive|other ingredients|capsule shell|coating|carrier|flavou?r|colou?r|sweetener)/i;
const ACTIVE_HEADER = /(active|ingredient|composition|each .* contains|formula|nutrients?|botanicals?|probiotics?|prebiotics?)/i;

/**
 * Parse a free-text formulation into items, without AI.
 *
 * Expected shape (one item per line; bullets, numbering and tabs are fine):
 *   Active Ingredients:
 *   - Elemental Zinc (as Zinc Sulphate Monohydrate) - 17 mg
 *   - Vitamin D3 (Cholecalciferol) - 600 IU (15 mcg)
 *   Food Additives & Excipients:
 *   - Microcrystalline Cellulose (MCC)
 *
 * Lines it cannot read are still returned (with no quantity) so nothing is silently dropped.
 */
export function parseFormulation(text: string): FormulationItem[] {
  const items: FormulationItem[] = [];
  let role: ItemRole = 'ingredient';
  let n = 0;

  for (const rawLine of text.split(/\r?\n/)) {
    // Zero-width spaces and joiners come along when text is copied from web pages, chat apps and PDFs.
    const line = rawLine.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\t/g, ' ').trim();
    if (!line) continue;

    // Section headers: "Food Additives & Excipients:", "Active Ingredients:"
    const isHeader = /:\s*$/.test(line) && !findQuantities(line).length && line.length < 80;
    if (isHeader) {
      if (ADDITIVE_HEADER.test(line)) role = 'additive';
      else if (ACTIVE_HEADER.test(line)) role = 'ingredient';
      continue;
    }

    const body = line.replace(/^(?:[-*•·▪◦]+|\d+[.)]|[a-z][.)])\s*/i, '').trim();
    if (!body) continue;

    const quantities = findQuantities(body);
    // "Digestive Enzyme Blend (Bromelain 50 mg, Papain 50 mg): 100 mg": check each component, not the blend.
    const blend = body.match(/^[^()]*\b(?:blend|complex|mix|premix)\b[^()]*\(([^()]+)\)/i);
    const parts = blend ? blend[1].split(/\s*[,;+]\s*/) : [];
    if (parts.length >= 2 && parts.every((x) => findQuantities(x).length === 1 && /[a-z]{3}/i.test(x.replace(findQuantities(x)[0].raw, '')))) {
      for (const part of parts) {
        const [component] = parseFormulation(part);
        if (component) items.push({ ...component, id: `item-${++n}`, role, rawLine: rawLine.trim() });
      }
      continue;
    }
    const first = quantities[0] ?? null;
    let name = body;
    if (first) {
      const idx = body.indexOf(first.raw);
      name = body.slice(0, idx);
    }
    // "... - Q.S." or "... q.s." for excipients
    name = name
      .replace(/\b(q\.?\s?s\.?|qs)\b.*$/i, '')
      .replace(/[\s\-–—:=,]+$/, '')
      .trim();
    if (!name) name = body;

    const qualifiers = [...name.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].trim()).filter(Boolean);
    const lower = body.toLowerCase();

    let quantityBasis: FormulationItem['quantityBasis'] = 'unknown';
    if (/\belemental\b|\(\s*as\s+|\bequivalent to\b|\beq\.?\s|\bmcg\s*(re|rae)\b|\bmg\s*(ne|te|dfe)\b|\bproviding\b/i.test(lower)) {
      quantityBasis = 'nutrient';
    } else if (/^\s*vitamin\b/i.test(name)) {
      quantityBasis = 'nutrient';
    } else if (/(carbonate|oxide|hydroxide|citrate|gluconate|sulphate|sulfate|fumarate|phosphate|chloride|iodide|iodate|selenite|selenate|picolinate|bisglycinate|glycinate|lactate|molybdate|selenomethionine)\b/i.test(name)) {
      quantityBasis = 'compound';
    }

    items.push({
      id: `item-${++n}`,
      role,
      name,
      qualifiers,
      quantity: first,
      altQuantities: quantities.slice(1),
      quantityBasis,
      materialBasis: detectBasis(name),
      rawLine: rawLine.trim(),
    });
  }
  return items;
}

/**
 * Parse "Recommended serving size" text into servings per day, when it says so.
 * "1 Capsule daily" -> 1, "1 Tablet twice daily" -> 2, "2 capsules thrice a day" -> 3
 * (the per-serving amounts in the formulation already cover the units in one serving).
 */
export function servingsPerDayFromText(serving: string): number | null {
  const t = serving.toLowerCase();
  if (/\bonce\b|\bdaily\b|\bper day\b|\ba day\b/.test(t) && !/twice|thrice|times/.test(t)) return 1;
  if (/\btwice\b|\bbd\b|\bb\.i\.d/.test(t)) return 2;
  if (/\bthrice\b|\btds\b|\bt\.i\.d/.test(t)) return 3;
  const m = t.match(/(\d+)\s*times/);
  if (m) return parseInt(m[1], 10);
  return null;
}
