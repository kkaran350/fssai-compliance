/**
 * Additive checks against the FSSAI additive lists. Pure functions; used by evaluateFormulation.
 */
import {
  ADDITIVE_LISTS,
  ApplicableLists,
  INS_SOURCE,
  ListMatch,
  citeRow,
  findAdditive,
  formatAdditiveLevel,
  formatIns,
  insEntry,
  insFromName,
  insInText,
  isCurrentIns,
  listLabel,
  matchInList,
  parseAdditiveLevel,
} from './additives';
import { categoriesPermitting } from './foodCategories';
import { isWater, ordinaryFood, prohibitedAdditive } from './foods';
import { CONFIDENT_SCORE, matchItem } from './matcher';
import { containsPhrase, normalize } from './text';
import { AdditiveAssessment, CheckResult, CheckStatus, FormulationItem, ProductContext } from './types';
import { convertMass, findQuantities, fmt, isMass } from './units';

const RANK: Record<CheckStatus, number> = { pass: 0, review: 1, fail: 2 };
const worstOf = (s: CheckStatus[]) => s.reduce<CheckStatus>((w, x) => (RANK[x] > RANK[w] ? x : w), 'pass');

/** Reg. 3.1.10(4) of FSS (FPS&FA) Regulations, 2011. */
const PROHIBITED_FLAVOURS = /\b(?:dihydro)?coumarin\b|\btonka\s?beans?\b|\basarone\b|\bcinn?amyl anthracilate\b|\bestragole\b|\bethyl methyl ketone\b|\bethyl[\s-]3[\s-]phenylglycidate\b|\beugenyl methyl ether\b|\bnapth?yl ketone\b|\bpropylanisole\b|\b(?:iso)?saff?role\b|\b(?:iso)?thujone\b/i;
const FLAVOUR_WORDS = ['flavour', 'flavours', 'flavor', 'flavors', 'flavouring', 'flavourings', 'flavoring', 'flavorings', 'flavouring substances', 'flavoring substances'];

const ANNEXURE_INS_SOURCE = 'FSSAI additive list (Annexure 3)';
const GMP_TABLE_INS_SOURCE = 'GMP Table (FSS (FPS&FA) Regulations, Appendix A, Ver. 3, 2025)';
const GROUP_INS_SOURCE = 'additive groups (FSS (FPS&FA) Regulations, Appendix A, Ver. 3, Annexure-1)';
const CURRENT_INS_SOURCE = 'FSS (FPS&FA) Regulations, Appendix A, Ver. 3 (2025)';
const FSSAI_INS_SOURCE = 'FSSAI INS list (FSS (FPS&FA) Regulations, 2011, Appendix A)';
const CATEGORY_INS_SOURCE = 'food category table (FSS (FPS&FA) Regulations, Appendix A, Ver. 3, 2025)';
const rowInsSource = (id: string) => (id === 'GMP-TABLE' ? GMP_TABLE_INS_SOURCE : id === 'FCAT' ? CATEGORY_INS_SOURCE : ANNEXURE_INS_SOURCE);
const insSourceFor = (insNo: string) => (isCurrentIns(insNo) ? CURRENT_INS_SOURCE : FSSAI_INS_SOURCE);

export interface UnitWeight {
  mg: number;
  /** Where the weight came from, for the message. */
  basis: string;
  /** False when it is only a lower bound (sum of declared quantities, some missing or q.s.). */
  exact: boolean;
}

/**
 * Weight of one serving unit, used for "%" and "mg/kg" limits. Taken from the product format or
 * serving size ("Capsule (500 mg)", "Powder Sachet (1.5g)"); failing that, the sum of all declared
 * quantities, which is a lower bound (q.s. items, and nutrients declared as the element).
 */
export function unitWeight(product: ProductContext, items: FormulationItem[]): UnitWeight | null {
  for (const field of [product.productFormat, product.servingSize]) {
    const q = findQuantities(field || '').find((x) => isMass(x.unit));
    if (q) {
      const mg = convertMass(q.value, q.unit, 'mg')!;
      if (mg > 0) return { mg, basis: `${fmt(q.value)} ${q.unit} from "${field.trim()}"`, exact: true };
    }
    const kg = (field || '').match(/(\d+(?:\.\d+)?)\s*kg\b/i);
    if (kg && parseFloat(kg[1]) > 0) return { mg: parseFloat(kg[1]) * 1e6, basis: `${kg[1]} kg from "${field.trim()}"`, exact: true };
  }
  // A volume (beverages): read as grams at 1 g/ml, which is only approximate.
  for (const field of [product.productFormat, product.servingSize]) {
    const v = (field || '').match(/(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?)\b/i);
    if (v && parseFloat(v[1]) > 0) {
      const ml = parseFloat(v[1]) * (/^ml$/i.test(v[2]) ? 1 : 1000);
      return { mg: ml * 1000, basis: `${v[1]} ${v[2]} from "${field.trim()}", taken as ${fmt(ml)} g (1 g/ml)`, exact: false };
    }
  }
  let total = 0;
  for (const i of items) {
    if (i.quantity && isMass(i.quantity.unit)) total += convertMass(i.quantity.value, i.quantity.unit, 'mg')!;
  }
  if (total > 0) return { mg: total, basis: `sum of declared quantities, ${fmt(total)} mg`, exact: false };
  return null;
}

function massMg(item: FormulationItem): number | null {
  const q = item.quantity;
  return q && isMass(q.unit) ? convertMass(q.value, q.unit, 'mg') : null;
}

/** Compare the amount used with the list's maximum level. */
function levelCheck(m: ListMatch, item: FormulationItem, unit: UnitWeight | null): { check: CheckResult; actual: string | null } {
  const level = parseAdditiveLevel(m.row.maxLevel);
  const where =
    m.list.id === 'GMP-TABLE'
      ? 'the GMP Table of FSS (FPS&FA), Appendix A'
      : m.list.id === 'FCAT'
        ? `Appendix A, ${citeRow(m.list, m.row).split('(Ver. 3, 01.08.2025), ')[1]}`
        : `${m.list.id === 'GMP-ORDER' ? 'the 10.05.2022 order' : 'Annexure 3'} (S.No. ${m.row.sNo})`;
  if (level.kind === 'gmp') {
    return { check: { rule: 'additive-level', status: 'pass', message: `Permitted at GMP level under ${where}.` }, actual: null };
  }
  if (level.kind === 'text') {
    return { check: { rule: 'additive-level', status: 'review', message: `Permitted level "${level.text}" needs a manual check.` }, actual: null };
  }
  const mg = massMg(item);
  if (mg == null) {
    return {
      check: { rule: 'additive-level', status: 'review', message: `Maximum ${formatAdditiveLevel(level)}; quantity not given (or q.s.), so usage cannot be checked. Add the amount per unit.` },
      actual: null,
    };
  }
  if (level.kind === 'mg/unit') {
    const ok = mg <= level.max + 1e-9;
    return {
      check: { rule: 'additive-level', status: ok ? 'pass' : 'fail', message: `${fmt(mg)} mg per ${level.unit}; maximum ${level.max} mg per ${level.unit}.` },
      actual: `${fmt(mg)} mg per ${level.unit}`,
    };
  }
  if (!unit) {
    return {
      check: { rule: 'additive-level', status: 'review', message: `Maximum ${formatAdditiveLevel(level)}; unit weight unknown. Add it to the product format, e.g. "Capsule (500 mg)".` },
      actual: null,
    };
  }
  const ratio = mg / unit.mg;
  const actualText = level.kind === 'percent' ? `${fmt(ratio * 100)}% of ${fmt(unit.mg)} mg` : `${fmt(ratio * 1e6)} mg/kg`;
  const max = level.kind === 'percent' ? level.max / 100 : level.max / 1e6;
  const basis = `unit weight ${unit.basis}`;
  if (ratio > max + 1e-12) {
    return {
      check: unit.exact
        ? { rule: 'additive-level', status: 'fail', message: `${actualText} is above the maximum ${formatAdditiveLevel(level)} (${basis}).` }
        : unit.basis.includes('g/ml') && ratio > max * CLEAR_EXCESS
          ? { rule: 'additive-level', status: 'fail', message: `${actualText} is far above the maximum ${formatAdditiveLevel(level)} (${basis}).` }
        : unit.basis.includes('g/ml')
          ? { rule: 'additive-level', status: 'review', message: `${actualText} may be above the maximum ${formatAdditiveLevel(level)}: the ${basis} is an estimate. Add the net weight to the product format, e.g. "Bottle (520 g)".` }
          : { rule: 'additive-level', status: 'review', message: `${actualText} may be above the maximum ${formatAdditiveLevel(level)}: the ${basis} is a lower bound. Add the unit weight to the product format.` },
      actual: actualText,
    };
  }
  if (level.kind === 'percent' && level.min != null && ratio < level.min / 100 - 1e-12) {
    return {
      check: { rule: 'additive-level', status: 'review', message: `${actualText} is below the listed range ${formatAdditiveLevel(level)} (${basis}).` },
      actual: actualText,
    };
  }
  return {
    check: { rule: 'additive-level', status: 'pass', message: `${actualText}, within ${formatAdditiveLevel(level)} (${basis}).` },
    actual: actualText,
  };
}

/** Group limits stated as the acid or element, with the share of it in each salt (by molar mass). */
const LIMIT_BASIS: { group: RegExp; as: string; always?: boolean; salts: [string, number][] }[] = [
  { group: /benzoate|benzoic/i, as: 'benzoic acid', salts: [['sodium benzoate', 0.8475], ['potassium benzoate', 0.7624], ['calcium benzoate', 0.8653]] },
  { group: /sorbate|sorbic/i, as: 'sorbic acid', salts: [['potassium sorbate', 0.7464], ['calcium sorbate', 0.8549]] },
  // Annexure 3 prints "PHOSPHATES 2,200 mg/kg" with no basis; Appendix A Note 33 is "as phosphorus".
  { group: /^phosphates$/i, as: 'phosphorus', always: true, salts: [['tricalcium phosphate', 0.1997], ['dicalcium phosphate', 0.2277], ['trisodium phosphate', 0.1889], ['disodium phosphate', 0.2182], ['dipotassium phosphate', 0.1778]] },
];

/** The synthetic food colours of reg. 3.1.2(4): ponceau 4R, carmoisine, erythrosine, tartrazine, sunset yellow, indigo carmine, brilliant blue, fast green. */
const SYNTHETIC_COLOURS = new Set(['124', '122', '127', '102', '110', '132', '133', '143']);

/** Net weight guessed from a volume can be off, but no drink or syrup weighs 1.5 times as much as water. */
const CLEAR_EXCESS = 1.5;

export function assessAdditive(item: FormulationItem, lists: ApplicableLists, unit: UnitWeight | null, productFormat = ''): AdditiveAssessment {
  // "Malic Acid (Flavor Enhancer)": a bracket that only states the function must not steer the match
  // (here, to "flavouring substances"). Colour brackets stay: "Beetroot Powder (Color)" is a colour.
  const ROLE_ONLY = /^(acidity regulator|flavou?r enhancer|sweetener|humectant|glazing agent|emulsifier|antioxidant|carrier|anti-?caking agent|instantizing agent|stabili[sz]er|thickener|preservative|binder|filler|diluent|disintegrant|lubricant|glidant|coating agent)$/i;
  const nameOnly = item.name.replace(/\(([^()]*)\)/g, (all, inner: string) => (ROLE_ONLY.test(inner.trim()) ? ' ' : all)).replace(/\s+/g, ' ').trim();
  const text = [nameOnly, ...item.qualifiers.filter((q) => !ROLE_ONLY.test(q.trim()) && !item.name.includes(q))].join(' ');
  const checks: CheckResult[] = [];
  const reference = findAdditive(text);

  const single = (status: CheckStatus, message: string): AdditiveAssessment => ({
    item,
    displayName: item.name,
    listing: null,
    reference,
    insNo: insInText(text) ?? reference?.insNo ?? null,
    insSource: null,
    permittedLevel: null,
    actualLevel: null,
    checks: [{ rule: 'additive-list', status, message }],
    status,
  });
  const prohibited = prohibitedAdditive(text, insInText(text));
  if (prohibited) return single('fail', prohibited);
  if (isWater(item.name)) {
    const water = single('pass', 'Water is a food, not an additive, so it needs no additive listing. It must be potable.');
    water.checks.push({ rule: 'ins', status: 'pass', message: 'No INS number: not an additive.' });
    return water;
  }

  if (lists.noAdditives) {
    return {
      item,
      displayName: reference?.name ?? item.name,
      listing: null,
      reference,
      insNo: reference?.insNo ?? insInText(text),
      insSource: null,
      permittedLevel: null,
      actualLevel: null,
      checks: [{ rule: 'additive-list', status: 'fail', message: `${lists.noAdditives} Remove it, or check the food category.` }],
      status: 'fail',
    };
  }

  // An ingredient written in the additive table, e.g. "Partially hydrolysed guar gum" (a Schedule IV
  // prebiotic, not guar gum INS 412). Probiotics and prebiotics are ingredients, never additives.
  // Sugar alcohols are both (sorbitol: Schedule IV S.No. 12 and INS 420), so only redirect when the
  // ingredient name is more specific than any additive listing it matches.
  const asIngredient = matchItem(item).best;
  const additiveStrength = Math.max(0, ...ADDITIVE_LISTS.map((l) => matchInList(text, l)?.strength ?? 0));
  if (
    asIngredient &&
    asIngredient.score >= CONFIDENT_SCORE &&
    asIngredient.entry.schedule.startsWith('IV') &&
    asIngredient.matchedAlias.length > additiveStrength
  ) {
    const message = `This is an ingredient, not an additive: ${asIngredient.entry.citation} (${asIngredient.entry.name}). Move it to the ingredient table.`;
    return {
      item,
      displayName: item.name,
      listing: null,
      reference: null,
      insNo: null,
      insSource: null,
      permittedLevel: null,
      actualLevel: null,
      checks: [{ rule: 'additive-list', status: 'review', message }],
      status: 'review',
    };
  }

  const matchAll = (ls: typeof lists.primary) => ls.map((l) => matchInList(text, l)).filter((m): m is ListMatch => !!m);
  const primary = matchAll(lists.primary);
  // A colour word that names no Rule 127 colour (e.g. "Allura red") is not a listing: review, with no citation.
  const unlistedColour = primary.some((m) => m.via === 'colour');
  const best = primary.filter((m) => m.via !== 'colour').reduce<ListMatch | null>((b, m) => (!b || m.strength > b.strength ? m : b), null);
  const alsoListed = best ? primary.filter((m) => m !== best && m.strength === best.strength) : [];

  let actualLevel: string | null = null;
  let secondaryBest: ListMatch | null = null;
  if (!best && unlistedColour) {
    checks.push({ rule: 'additive-list', status: 'review', message: 'Colour not found in the Rule 127 list (Drugs and Cosmetics Rules, 1945), which tablet-list S.No. 52 refers to; confirm it is permitted, or name the colour.' });
  } else if (best) {
    checks.push({ rule: 'additive-list', status: 'pass', message: `Listed: ${citeRow(best.list, best.row)}${best.member ? ` (group ${best.row.name}: ${best.member.name}, INS ${best.member.insNo})` : ''}.` });
    if (best.row.note) {
      checks.push({ rule: 'additive-note', status: /only/i.test(best.row.note) ? 'review' : 'pass', message: `List note: ${best.row.note}.` });
    }
    if (best.via.startsWith('Rule 127: ')) {
      const lake = /\blake\b/i.test(text) ? ' Lakes (aluminium or calcium salts) of the water-soluble colours are permitted too.' : '';
      checks.push({ rule: 'additive-list', status: 'pass', message: `${best.via.slice(10)} is a colour listed in Rule 127 of the Drugs and Cosmetics Rules, 1945.${lake} Label it by its common name (Rule 127(2)).` });
    }
    const lv = levelCheck(best, item, unit);
    actualLevel = lv.actual;
    // Levels "as phosphorus", "as benzoic acid", ... (Appendix A notes): the compound's own weight
    // overstates use, so an excess is only a reason to recalculate.
    const expressedAs = best.row.note?.match(/Note \w+: As (?!added|a result|the|served)([^.;]+?)\./i);
    const conversion = LIMIT_BASIS.find((b) => b.group.test(best.row.name) && b.salts.some(([n]) => containsPhrase(text, n)));
    const mg = massMg(item);
    const level = parseAdditiveLevel(best.row.maxLevel);
    if (lv.check.status !== 'pass' && conversion && (expressedAs || conversion.always) && mg !== null && unit && level.kind === 'mg/kg') {
      const factor = conversion.salts.find(([n]) => containsPhrase(text, n))![1];
      const converted = (mg * factor * 1e6) / unit.mg;
      const over = converted > level.max + 1e-9;
      if (!over) {
        lv.check.status = 'review';
        lv.check.message = `${fmt(converted)} mg/kg as ${conversion.as} (${lv.actual} of the salt), within ${formatAdditiveLevel(level)} if the limit is read as ${conversion.as}, which is how Appendix A states this group's limits${expressedAs ? '' : '; Annexure 3 does not say'}. Confirm the basis.`;
      } else if (unit.exact || converted > level.max * CLEAR_EXCESS) {
        lv.check.status = 'fail';
        lv.check.message = `${fmt(converted)} mg/kg as ${conversion.as} (${lv.actual} of the salt) is above the maximum ${formatAdditiveLevel(level)} (unit weight ${unit.basis}).`;
      }
    } else if (lv.check.status === 'fail' && expressedAs) {
      lv.check.status = 'review';
      lv.check.message += ` The maximum is expressed as ${expressedAs[1]}: recalculate the amount as ${expressedAs[1]} before deciding.`;
    }
    // Listed at GMP somewhere else that also applies (e.g. croscarmellose sodium in the 10.05.2022 order).
    if (lv.check.status === 'fail' && alsoListed.some((m) => parseAdditiveLevel(m.row.maxLevel).kind === 'gmp')) {
      lv.check.status = 'review';
      lv.check.message += ` Also listed at GMP in ${alsoListed.map((m) => citeRow(m.list, m.row)).join('; ')}; confirm which limit applies.`;
    }
    // The tablet list caps citric acid as a disintegrant; in an effervescent tablet it is there to react.
    if (lv.check.status === 'fail' && /effervescent/i.test(productFormat) && /citric acid/i.test(best.row.name)) {
      lv.check.status = 'review';
      lv.check.message += ' That limit is for use as a disintegrant. Here the acid makes the tablet fizz, which the list does not mention: confirm the limit with the Food Authority.';
    }
    checks.push(lv.check);
  } else if (PROHIBITED_FLAVOURS.test(text)) {
    checks.push({ rule: 'additive-list', status: 'fail', message: `${text.match(PROHIBITED_FLAVOURS)![0]} is a flavouring agent prohibited in any food (FSS (FPS&FA) Regulations, 2011, reg. 3.1.10(4)).` });
  } else if (/\bnatur(?:e[\s-]identical|al)\b/i.test(text) && FLAVOUR_WORDS.some((w) => containsPhrase(text, w))) {
    checks.push({
      rule: 'additive-list',
      status: 'pass',
      message: 'Flavours are governed by FSS (FPS&FA) Regulations, 2011, reg. 3.1.10, not by the additive lists. The type is stated; declare it on the label, and have the supplier confirm it contains none of the flavours prohibited by reg. 3.1.10(4).',
    });
  } else if (FLAVOUR_WORDS.some((w) => containsPhrase(text, w))) {
    checks.push({
      rule: 'additive-list',
      status: 'review',
      message:
        'Flavouring agents are governed by FSS (FPS&FA) Regulations, 2011, reg. 3.1.10, not by the additive lists. State the type (natural, nature-identical or artificial), check it is not one of the flavours prohibited by reg. 3.1.10(4), and declare it on the label.',
    });
  } else if ((lists.productClass === 'HS' || lists.productClass === 'FSDU') && lists.dosageFormat === false && SYNTHETIC_COLOURS.has((insInText(text) ?? reference?.insNo ?? insFromName(text) ?? '').replace(/\(.*/, ''))) {
    checks.push({
      rule: 'additive-list',
      status: 'fail',
      message: `Synthetic colour not permitted in this product: it is not in ${lists.primary.map(listLabel).join(' or ')}, and FSS (FPS&FA) Regulations, 2011, reg. 3.1.2(6) prohibits synthetic colours in any food it does not name. Use a listed colour (e.g. a carotenoid or riboflavin), or remove it.`,
    });
  } else if (ordinaryFood(item.name) && !matchAll(lists.secondary).length) {
    const food = single(
      'review',
      `${item.name} is an ordinary food, not a food additive (Food Safety and Standards Act, 2006, s. 3(1)(k)). Move it to the ingredient table; it needs no INS number, but must meet its own standard in FSS (FPS&FA) Regulations, 2011.`,
    );
    food.checks.push({ rule: 'ins', status: 'pass', message: 'No INS number: not an additive.' });
    return food;
  } else {
    const secondary = matchAll(lists.secondary);
    secondaryBest = secondary.reduce<ListMatch | null>((b, m) => (!b || m.strength > b.strength ? m : b), null);
    const otherFormat = !lists.secondary.length && lists.dosageFormat === false && lists.productClass !== 'GENERAL' ? matchAll(ADDITIVE_LISTS.filter((l) => l.id === 'FORMAT')) : [];
    if (secondary.length) {
      checks.push({
        rule: 'additive-list',
        status: 'review',
        message: `Not in ${lists.primary.length ? lists.primary.map(listLabel).join(' or ') : 'a list chosen for this product'}; listed in ${secondary.map((m) => citeRow(m.list, m.row)).join('; ')}. Confirm it applies to this product.${lists.dosageFormat && lists.productClass !== 'GENERAL' ? ' FDA Maharashtra (order 1878/2026, cl. 4.3) reads the FSSAI Direction dated 05.06.2024 as also allowing additives per Codex and the GMP Table in tablets, capsules and liquids until the final Regulations are notified; check the Direction itself.' : ''}`,
      });
    } else if (otherFormat.length) {
      checks.push({ rule: 'additive-list', status: 'review', message: `Listed only for tablets, capsules and syrups (${citeRow(otherFormat[0].list, otherFormat[0].row)}); not in the category list or the GMP Table for this format. It needs prior approval (reg. 5(4)(d)) unless another provision permits it.` });
    } else {
      const ins = insInText(text) ?? reference?.insNo ?? insFromName(text);
      const elsewhere = lists.productClass === 'GENERAL' && ins ? categoriesPermitting(ins) : [];
      const hint = elsewhere.length
        ? ` Appendix A permits it in ${elsewhere.length} other categor${elsewhere.length === 1 ? 'y' : 'ies'}, e.g. ${elsewhere.slice(0, 6).join(', ')}: check the category number.`
        : '';
      checks.push({
        rule: 'additive-list',
        status: 'review',
        message: `Not in ${lists.primary.length ? lists.primary.map(listLabel).join(' or ') : 'a list chosen for this product'}${lists.secondary.length ? ` or ${lists.secondary.map(listLabel).join(', ')}` : ''}. Check the name; if it is right, ${lists.productClass === 'GENERAL' ? 'it is not permitted in this food category unless a product standard or another provision of FSS (FPS&FA) permits it' : 'the additive needs prior approval (reg. 5(4)(d))'}.${hint}`,
      });
    }
  }

  // INS number: list row, then group member, then what the formulation says, then the reference list, then the INS list by name.
  let insNo: string | null = null;
  let insSource: string | null = null;
  const written = insInText(text);
  // "Sunflower Oil (INS 1450)": INS 1450 is a modified starch. A number whose name shares no word with this additive is not its number.
  const writtenEntry = written ? insEntry(written) : null;
  const knownAs = normalize([item.name, ...item.qualifiers, best?.row.name, best?.member?.name, secondaryBest?.row.name, secondaryBest?.member?.name, reference?.name, ...(reference?.aliases ?? [])].filter(Boolean).join(' ')).split(' ');
  const strayIns =
    !!writtenEntry && !best?.row.insNo && !best?.member && !(reference?.insNo && (reference.insNo.startsWith(written!) || written!.startsWith(reference.insNo))) &&
    !normalize(writtenEntry.name).split(' ').some((w) => w.length > 3 && knownAs.includes(w));
  if (best?.row.insNo) {
    insNo = best.row.insNo;
    insSource = rowInsSource(best.list.id);
  } else if (best?.member) {
    insNo = best.member.insNo;
    insSource = best.list.id === 'FORMAT' ? FSSAI_INS_SOURCE : GROUP_INS_SOURCE;
  } else if (written && insEntry(written) && !strayIns) {
    insNo = written;
    insSource = insSourceFor(written);
  } else if (reference?.insNo) {
    insNo = reference.insNo;
    insSource = insSourceFor(reference.insNo);
  } else if (secondaryBest?.row.insNo || secondaryBest?.member) {
    // Not permitted for this product by these lists, but the list that names it gives its INS number.
    insNo = secondaryBest.row.insNo ?? secondaryBest.member!.insNo;
    insSource = secondaryBest.row.insNo ? rowInsSource(secondaryBest.list.id) : GROUP_INS_SOURCE;
  } else if (!reference) {
    const byName = insFromName(text);
    if (byName) {
      insNo = byName;
      insSource = insSourceFor(byName);
    }
  }
  if (insNo) {
    const e = insEntry(insNo);
    checks.push({ rule: 'ins', status: 'pass', message: `${formatIns(insNo)}${e ? ` (${e.name})` : ''}, from the ${insSource}.` });
    if (written && written !== insNo && !insNo.startsWith(written) && !written.startsWith(insNo)) {
      checks.push({ rule: 'ins', status: 'review', message: `The formulation says INS ${written} but the ${insSource} gives ${formatIns(insNo)}.` });
    }
  } else if (strayIns) {
    // reported below
  } else if (reference && !reference.insNo) {
    checks.push({ rule: 'ins', status: 'pass', message: `No INS number: ${reference.functionalClass}.` });
  } else if (best && (best.list.id === 'FORMAT' || best.list.id === 'GMP-ORDER')) {
    // These lists permit excipients by name and print no INS column; many (e.g. lactose, starch) have none.
    checks.push({ rule: 'ins', status: 'pass', message: 'Permitted by name; no INS number in the FSSAI list or the FSSAI INS list.' });
  } else {
    checks.push({ rule: 'ins', status: 'review', message: `INS number not found in the FSSAI INS list (${INS_SOURCE.split(':')[0]}); add it by hand.` });
  }
  if (strayIns && !(insNo && written !== insNo)) {
    checks.push({ rule: 'ins', status: 'review', message: `INS ${written} is ${writtenEntry!.name} in the FSSAI INS list, not ${item.name.replace(/\s*\(?\s*INS\b[^)]*\)*/i, '').trim() || item.name}. Correct or remove the number.` });
  }
  if (reference?.notes) checks.push({ rule: 'additive-note', status: /\bcheck\b/i.test(reference.notes) ? 'review' : 'pass', message: reference.notes });

  const groupName = best?.member ? best.row.name : null;
  const asWritten = item.name.replace(/\(?\s*\b(?:INS|E)\s*-?\s*\d{3,4}[a-z]?(?:\([ivx]+\))?[^)]*\)?/gi, '').replace(/\s+/g, ' ').trim();
  const colourName = best?.via.startsWith('Rule 127: ') ? best.via.slice(10) : null;
  const citation = best ? `${citeRow(best.list, best.row)}${colourName ? `; Rule 127, Drugs and Cosmetics Rules 1945: ${colourName}` : ''}` : null;
  const genericRow = best && /^vegetable oils$/i.test(best.row.name) && normalize(asWritten) !== 'vegetable oils';
  const baseName =
    reference?.name ??
    (genericRow ? `${asWritten} (${best!.row.name})` : best?.member ? asWritten || best.member.name : colourName ?? (best && best.via !== 'colour' ? best.row.name : item.name));
  return {
    item,
    displayName: groupName && normalize(groupName) !== normalize(baseName) ? `${baseName} (${groupName})` : baseName,
    listing: best ? { list: best.list, row: best.row, citation: citation!, member: best.member } : null,
    reference,
    insNo,
    insSource,
    permittedLevel: best ? formatAdditiveLevel(parseAdditiveLevel(best.row.maxLevel)) : null,
    actualLevel,
    checks,
    status: worstOf(checks.map((c) => c.status)),
  };
}
