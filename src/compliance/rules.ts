import { CONFIDENT_SCORE } from './matcher';
import { elementFraction } from './chemistry';
import { canonicalNutrient, findSalt, targetAges, targetsChildren } from './nutrients';
import type { CheckResult, FormulationItem, IngredientAssessment, MatchCandidate, ProductContext, RegulationEntry } from './types';
import { convertMass, findQuantities, fmt, formatCfu, isMass } from './units';

/**
 * Rules in the text and notes of the FSS (Nutra) Regulations, 2022, as opposed to the limits in its tables.
 * docs/regulation-coverage.md lists every rule of the regulation and says where each one is checked.
 */

const review = (rule: string, message: string): CheckResult => ({ rule, status: 'review', message });
const fail = (rule: string, message: string): CheckResult => ({ rule, status: 'fail', message });
const confident = (m: MatchCandidate | null): RegulationEntry | null => (m && m.score >= CONFIDENT_SCORE ? m.entry : null);

// ---------------------------------------------------------------- substances that may not be used, reg. 2(5)

const HORMONES = /\b(dhea|dehydroepiandrosterone|prasterone|pregnenolone|androstenedione|testosterone|o?estradiol|o?estrogens?|progesterone|hydrocortisone|cortisone|prednisolone|dexamethasone|(?:levo)?thyroxine|liothyronine|somatropin|growth hormone|insulin|stanozolol|nandrolone|oxandrolone|anabolic steroids?)\b/i;
/** Narcotic or poisonous plants. The official lists could not be opened when this was written, so a person confirms. */
const TOXIC_PLANTS = /\b(cannabis|bhang|ganja|charas|opium|papaver somniferum|datura|dhattura|dhatura|nux[\s-]?vomica|kuchla|aconitum|vatsanabha|abrus precatorius|croton tiglium|jaipala|semecarpus|bhallataka|calotropis|nerium|oleander|baliospermum|hyoscyamus|erythroxylum|coca lea(?:f|ves))\b/i;

/** Only the root is listed, and FSSAI's advisory bans the leaf in every form, so a root-and-leaf extract fails too. */
const ashwagandhaLeaf = (item: FormulationItem) =>
  /\b(ashwagandha|ashwaganda|asgandh|withania)\b/i.test(item.rawLine) &&
  /\b(leaf|leaves)\b/i.test(item.rawLine.replace(/\b(leaf|leaves)[\s-]*free\b|\b(?:no|without|free (?:of|from))\s+(leaf|leaves)\b/gi, ' '));

function prohibited(item: FormulationItem, entry: RegulationEntry | null): CheckResult | null {
  if (ashwagandhaLeaf(item)) {
    return fail('prohibited', 'Ashwagandha leaves may not be used in food in crude, extract or any other form; only the root and root extract may (FSSAI Advisory dated 16.04.2026, F. No. RCD-15001/11/2021-Regulatory-FSSAI, as cited in FDA Maharashtra order 1878/2026). The Karnataka High Court is reported to have stayed the advisory; FDA Maharashtra applies such an order only to the parties to the case. Use root extract, or take legal advice.');
  }
  if (/\bSAM-?e\b/.test(item.rawLine) || /adenosyl[\s-]*(?:l[\s-]*)?methionine/i.test(item.rawLine)) {
    return review('prohibited', "S-adenosyl-L-methionine (SAMe) is in no Schedule. FSSAI rejected it several times as a non-specified food ingredient and in March 2021 revoked the approvals it had given (FSSAI's application list as on 04.01.2023). Do not use it unless you hold a current approval.");
  }
  const hormone = !entry && item.name.match(HORMONES);
  if (hormone) return fail('prohibited', `${hormone[0]} is a hormone or steroid. Products under the FSS (Nutra) Regulations, 2022 shall not contain hormones or steroids (reg. 2(5)).`);
  const plant = item.name.match(TOXIC_PLANTS);
  if (plant && !(entry && /\bseeds?\b/i.test(item.name))) {
    return review('prohibited', `${plant[0]} may be a narcotic or poisonous plant. Reg. 2(5) prohibits narcotic and psychotropic substances and those in Schedules E and E(1) of the Drugs and Cosmetics Rules, 1945. Check those lists before going further.`);
  }
  return null;
}

// ---------------------------------------------------------------- delivery, reg. 5(1)(c)

const MODIFIED_DELIVERY = /\b(nano\w*|liposom\w*|(?:sustained|extended|controlled|delayed|modified)[\s-]release)\b/i;
const deliveryCheck = (text: string): CheckResult | null => {
  const m = text.match(MODIFIED_DELIVERY);
  return m ? review('delivery', `"${m[0]}": nano ingredients and modified delivery formats need prior approval under the FSS (Approval of Non-Specified Food and Food Ingredients) Regulations, 2017 (reg. 5(1)(c)).`) : null;
};

// ---------------------------------------------------------------- plant part, reg. 5(2)(a)

const PARTS: [string, RegExp][] = [
  ['root', /\b(roots?|root ?stock|rhizomes?|tubers?|tuberous|corms?|stolon)\b/i],
  ['leaf', /\b(leaf|leaves|shoots?)\b/i],
  ['seed', /\b(seeds?|kernels?|endosperm)\b/i],
  ['fruit', /\b(fruits?|berry|berries|pods?|pericarp|rind|peel|pulp|husk)\b/i],
  ['bark', /\bbark\b/i],
  ['flower', /\b(flowers?|buds?|stigma|style|inflorescence)\b/i],
  ['calyx', /\b(calyx|calyces|sepals)\b/i],
  ['stem', /\b(stems?|wood|heartwood)\b/i],
];
const partsIn = (s: string) => PARTS.filter(([, re]) => re.test(s)).map(([p]) => p);

function plantPart(item: FormulationItem, entry: RegulationEntry): CheckResult | null {
  if (!/^II/.test(entry.schedule) || ashwagandhaLeaf(item)) return null;
  const listedText = `${entry.botanicalName ?? entry.name} ${entry.limits.map((l) => l.raw).join(' ')}`;
  if (/\b(whole plant|plant|aerial)\b/i.test(listedText)) return null;
  const listed = partsIn(listedText);
  const stated = partsIn(item.name);
  if (!listed.length || !stated.length || stated.every((p) => listed.includes(p))) return null;
  return review('plant-part', `The line says ${stated.join(' / ')}, but the Schedule lists ${listed.join(' / ')} (${entry.citation}). An extract must come from the listed part only (reg. 5(2)(a)).`);
}

// ---------------------------------------------------------------- overages, reg. 5(11) and Schedule I Table C

/** Keyed by the names canonicalNutrient() returns. */
const OVERAGE_MAX: Record<string, number> = {
  'Vitamin A': 30, 'Vitamin C': 20, 'Vitamin D': 30, 'Vitamin E': 10, 'Vitamin B1': 25, 'Vitamin B2': 25, Niacin: 10,
  'Vitamin B6': 25, 'Vitamin B12': 25, Folate: 25, 'Pantothenic acid': 10, 'Vitamin K': 30, Iodine: 20,
};
const MINERAL_OVERAGE_MAX = 10;

/** Works from the nutrient on the line, so an unlisted salt is checked too. */
function overage(item: FormulationItem, entry: RegulationEntry | null): CheckResult | null {
  const m = item.rawLine.match(/(\d+(?:\.\d+)?)\s*%\s*overages?\b|\boverages?\s*(?:of|:|-)?\s*(\d+(?:\.\d+)?)\s*%/i);
  if (!m || (entry && entry.schedule !== 'I')) return null;
  const nutrient = canonicalNutrient(entry?.nutrient ?? item.name);
  if (!nutrient || nutrient === 'Biotin') return null; // Table C gives no figure for biotin
  const pct = Number(m[1] ?? m[2]);
  const max = OVERAGE_MAX[nutrient] ?? MINERAL_OVERAGE_MAX;
  return pct > max
    ? review('overage', `An overage of ${fmt(pct)}% is above the ${max}% listed for ${nutrient} (Schedule I, Table C). It needs a scientific justification.`)
    : null;
}

// ---------------------------------------------------------------- purity criteria, Schedule III Part A

/** Only the entries whose purity criterion is a number; the others just name the marker compound. */
const PURITY: Record<string, { marker: RegExp; name: string; min: number; max?: number }[]> = {
  'III-A:1': [{ marker: /ginsenosides?/i, name: 'ginsenosides', min: 10 }],
  'III-A:10': [{ marker: /triterpen\w*/i, name: 'triterpene glycosides', min: 0.4 }],
  'III-A:17': [
    { marker: /flavon\w*|flavanol\w*|glycosides?/i, name: 'flavonoids', min: 20.2, max: 27 },
    { marker: /terpenes?|lactones?|ginkgolides?/i, name: 'terpene lactones', min: 5.4, max: 12 },
  ],
  'III-A:27': [{ marker: /ginsenosides?/i, name: 'ginsenosides', min: 3, max: 10 }],
  'III-A:31': [{ marker: /schi[sz]andrins?/i, name: 'schizandrin', min: 2.5, max: 3 }],
  'III-A:32': [{ marker: /bai?cc?all?ins?/i, name: 'baicalin', min: 30, max: 50 }],
};

function purity(item: FormulationItem, entry: RegulationEntry): CheckResult[] {
  const criteria = PURITY[entry.id];
  if (!criteria) return [];
  const segments = item.rawLine.split(/[,;()/&+]/);
  const out: CheckResult[] = [];
  criteria.forEach((c, i) => {
    const need = c.max ? `${c.min}–${c.max}%` : `at least ${c.min}%`;
    const seg = segments.find((s) => c.marker.test(s) && /\d\s*%/.test(s));
    const pct = seg ? Number(seg.match(/(\d+(?:\.\d+)?)\s*%/)![1]) : null;
    if (pct === null) {
      if (i === 0) out.push(review('purity', `State the strength: the regulation requires ${need} ${c.name} (${entry.citation}, purity criteria).`));
    } else if (pct < c.min - 1e-9 || (c.max && pct > c.max + 1e-9)) {
      out.push(review('purity', `${fmt(pct)}% ${c.name} does not meet the purity criterion of ${need} (${entry.citation}). Use a grade that does, or get approval for this one.`));
    }
  });
  return out;
}

export function ingredientRules(item: FormulationItem, match: MatchCandidate | null, general: boolean): CheckResult[] {
  const entry = confident(match);
  const out: (CheckResult | null)[] = [prohibited(item, entry)];
  if (!general) out.push(deliveryCheck(item.name), overage(item, entry));
  if (!general && entry) {
    out.push(plantPart(item, entry), ...purity(item, entry));
    // Bhumi amla is sold as P. niruri, but the regulation names other species.
    if (/\bniruri\b/i.test(item.rawLine) && /phyllanthus amarus/i.test(entry.name)) {
      out.push(review('species', `The line says Phyllanthus niruri, but ${entry.citation} lists ${entry.name}. Confirm the species with the supplier.`));
    }
    const isomer = item.name.match(/(?:^|[\s(])(DL?)-\s?[a-z]+/i);
    if (isomer && entry.schedule === 'I' && /amino/i.test(entry.group ?? '') && /^L-/i.test(entry.form ?? entry.name)) {
      out.push(review('isomer', `The line says ${isomer[1].toUpperCase()}-, but Schedule I lists the L- form (${entry.name}, ${entry.citation}).`));
    }
    if (/\b(synthetic|synthesi[sz]ed)\b/i.test(item.rawLine) && /^III/.test(entry.schedule)) {
      out.push(review('source', 'Chemically synthesised ingredients of Schedule III may be used only with prior approval of the Food Authority (Schedule III, Note 2).'));
    }
  }
  return out.filter((c): c is CheckResult => c !== null);
}

// ---------------------------------------------------------------- whole-product rules

/** Words FSSAI does not allow in the name of any food. */
export function nameCheck(name: string): CheckResult[] {
  const out: CheckResult[] = [];
  if (/(?:^|[^A-Za-z])ORS(?:[A-Z]{0,2})(?![A-Za-z])/.test(name) || /\bO\.R\.S\b/i.test(name)) {
    out.push(fail('name', 'The product name uses "ORS". FSSAI does not allow the term in the name, brand name or trade mark of any food, alone or with a prefix or suffix (Order dated 14.10.2025, clarified 15.10.2025).'));
  }
  if (/\b100\s?(?:%|per ?cent)/i.test(name)) {
    out.push(review('name', 'The product name says "100%". FSSAI has asked food businesses to stop using it on labels, packs and advertising (Advisory dated 28.05.2025). Reword the name, or check the current status of the advisory.'));
  }
  return out;
}

const SPORTS = /\b(sports?(?:person|persons|people|men|women)?|athletes?|body\s?builders?)\b/i;
const SPECIAL_GROUP = /\b(diabet\w*|hypertensi\w*|blood pressure|obes\w*|overweight|weight (?:loss|management|control)|c(?:o)?eliac|pregnan\w*|lactating|elderly|geriatric|seniors?)\b/i;
const isEnzymeOrProtein = (e: RegulationEntry) => !!e.asterisk || /protein|collagen|enzyme|lactase|galactosidase/i.test(e.name);

const SHELL = /\b(gelatin|gelatine|glycerin|glycerol|hpmc|hydroxypropyl ?methyl ?cellulose|pullulan|sorbitol|capsule|shell|water)\b/i;

/**
 * The declared amounts must fit in the serving. Only a lower bound is known (CFU, IU and q.s. items are
 * left out, and so is a capsule shell), so only a clear excess is reported.
 */
export function weightCheck(product: ProductContext, items: FormulationItem[]): CheckResult[] {
  const massOf = (s: string) => findQuantities(s).find((q) => isMass(q.unit));
  const manyUnits = /^\s*(?:[2-9]|\d{2,})\b(?!\s*(?:mg|g|ml)\b)/i.test(product.servingSize || '');
  const stated = massOf(product.servingSize || '') ?? (manyUnits ? undefined : massOf(product.productFormat || ''));
  if (!stated) return [];
  const limit = convertMass(stated.value, stated.unit, 'mg')!;
  const capsule = /capsule|softgel|soft gel/i.test(`${product.productFormat} ${product.servingSize}`);
  let total = 0;
  const salts: string[] = [];
  for (const i of items) {
    if (!i.quantity || !isMass(i.quantity.unit) || (capsule && i.role === 'additive' && SHELL.test(i.name))) continue;
    let mg = convertMass(i.quantity.value, i.quantity.unit, 'mg')!;
    const salt = i.quantityBasis === 'nutrient' ? findSalt([i.name, ...i.qualifiers].join(' ')) : null;
    if (salt) {
      mg /= elementFraction(salt.formula, salt.element);
      salts.push(`${salt.names[0]} about ${fmt(Math.round(mg))} mg`);
    }
    total += mg;
  }
  if (total <= limit * 1.03) return [];
  return [{ rule: 'weight', status: 'review', message: `The ingredients weigh at least ${fmt(Math.round(total))} mg, more than the ${fmt(limit)} mg serving.${salts.length ? ` This counts the full weight of each mineral salt (${salts.join(', ')}).` : ''} Check the amounts, or whether a mineral amount is the salt and not the element.` }];
}

export function productRules(product: ProductContext, ingredients: IngredientAssessment[], productClass: string): CheckResult[] {
  const out: CheckResult[] = [];
  const target = product.targetGroup;
  const children = targetsChildren(target);
  const entries = ingredients.map((a) => confident(a.match));

  const ages = targetAges(target);
  const infants = /\b(infants?|newborns?|neonat\w*)\b/i.test(target) && !/lactat|breast|nursing|mother/i.test(target);
  if (infants || (ages && ages.lo < 2)) {
    out.push(fail('infant', 'These regulations cover foods for people above 2 years only (reg. 2(1)). Foods for infants up to 2 years must follow the FSS (Food for Infant Nutrition) Regulations, 2020.'));
  }

  const delivery = deliveryCheck(product.productFormat || '');
  if (delivery) out.push(delivery);

  if (ingredients.length === 1 && entries[0] && /^III/.test(entries[0].schedule) && !entries[0].asterisk &&
      !/extract|powder|algae|spirulina|chlorella|protein|collagen|yeast|colostrum|\boil\b/i.test(`${ingredients[0].item.name} ${entries[0].name}`)) {
    out.push(review('single-entity', `${ingredients[0].item.name} is the only active ingredient. A single purified chemical entity may not be sold on its own without prior approval of the Food Authority; vitamins, minerals, amino acids, nucleotides and plant extracts are excepted (reg. 5(6)).`));
  }

  if (ingredients.length && ingredients.every((a, i) => entries[i]?.schedule === 'II' && a.item.materialBasis !== 'extract')) {
    out.push(review('plain-herbs', 'Every active ingredient is a plain Schedule II plant. Selling these as such or minimally processed (cleaned, sorted, dried or powdered), alone or combined, is not permitted (reg. 2(7) and Schedule II, Note 1). Show the processing, or use extracts.'));
  }

  if (productClass === 'HS') {
    const nutraOnly = ingredients.filter((_, i) => entries[i] && /^III/.test(entries[i]!.schedule) && !isEnzymeOrProtein(entries[i]!)).map((a) => a.item.name);
    if (nutraOnly.length) {
      const names = nutraOnly.slice(0, 3).join(', ') + (nutraOnly.length > 3 ? ` and ${nutraOnly.length - 3} more` : '');
      const why = `Contains Schedule III ingredients (${names}). A health supplement may use only the enzymes and proteins of Schedule III (reg. 6(1)(b), order of 10.05.2022)`;
      out.push(/\b(health|dietary|food) supplement/i.test(product.productName)
        ? review('product-category', `${why}, but the name says supplement. Declare it as a NUTRACEUTICAL.`)
        : { rule: 'product-category', status: 'pass', message: `${why}, so declare this product as a NUTRACEUTICAL.` });
    }
    const special = target.match(SPORTS) ?? target.match(SPECIAL_GROUP);
    if (special) {
      out.push(review('fsdu-scope', `The target group is "${special[0]}". Foods made specially for this group are Food for Special Dietary Use, category 13.5 (reg. 6(3)(a)). Confirm that 13.6 is the right category.`));
    }
  }

  if (SPORTS.test(target)) {
    out.push(review('wada', 'Food for sportspersons must contain nothing on the current WADA Prohibited List, and is to be used only under medical advice (reg. 6(3.1.2)). This app does not hold the WADA list; check it by hand.'));
  }
  if (productClass === 'FSDU' && /\b(meal replacement|weight (?:loss|management|control))\b/i.test(`${product.productName} ${target}`)) {
    out.push(review('composition', 'Weight-management foods have composition limits: 200–400 kcal per meal replaced, or 800–1,200 kcal a day for the whole diet; protein 25–50% of energy and at most 125 g a day; fat at most 30% of energy (reg. 6(3.1.1)). Check these from the nutrition facts.'));
  }

  const prebiotics = ingredients.filter((_, i) => entries[i]?.schedule === 'IV-Prebiotics');
  const grams = prebiotics.reduce((t, a) => t + ((a.dailyAmount && convertMass(a.dailyAmount.value, a.dailyAmount.unit, 'g')) || 0), 0);
  if (!children && grams > 40 + 1e-9) out.push(fail('prebiotic-total', `Prebiotics total ${fmt(grams)} g a day, above the maximum 40 g a day for adults (reg. 6(5)(c)).`));

  const probiotics = ingredients.filter((_, i) => entries[i]?.schedule === 'IV-Probiotics');
  if (probiotics.length && probiotics.every((a) => a.dailyAmount?.unit === 'CFU')) {
    const cfu = probiotics.reduce((t, a) => t + a.dailyAmount!.value, 0);
    if (cfu < 1e8) out.push(review('probiotic-total', `Probiotics total ${formatCfu(cfu)} a day, below the minimum 10^8 CFU. A lower number needs prior approval with studies that prove the benefit (reg. 6(5)(c)).`));
  }
  return out;
}
