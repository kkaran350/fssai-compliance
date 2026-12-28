import { findStandard, standardChecks, suggestStandards } from './productStandards';
import { applicableAdditiveLists, isDosageFormat } from './additives';
import { assessAdditive, unitWeight } from './additiveEngine';
import { matchItem, CONFIDENT_SCORE } from './matcher';
import {
  canonicalNutrient,
  RDA_GROUP_LABELS,
  rdaFor,
  rdaGroupsForTarget,
  toNutrientAmount,
  targetAges,
  targetsChildren,
} from './nutrients';
import { REGULATION_DB } from './knowledgeBase';
import { isWater, ordinaryFood } from './foods';
import { nsfCheck } from './nsf';
import { ingredientRules, nameCheck, productRules, weightCheck } from './rules';
import { containsPhrase, normalize } from './text';
import {
  AdditiveAssessment,
  CheckResult,
  CheckStatus,
  ComplianceReport,
  FormulationItem,
  IngredientAssessment,
  Limit,
  ProductContext,
  Quantity,
  RegulationDatabase,
  RegulationEntry,
} from './types';
import { convertMass, fmt, formatQuantity, isMass } from './units';

/**
 * Policy: what an amount BELOW the permitted minimum means. Above the maximum is always a fail.
 * Kept as 'review' because some teams declare sub-minimum amounts with justification; change to
 * 'fail' if your regulatory team treats the minimum as binding.
 */
export const BELOW_MIN_STATUS: CheckStatus = 'review';

const RANK: Record<CheckStatus, number> = { pass: 0, review: 1, fail: 2 };
export function worst(statuses: CheckStatus[]): CheckStatus {
  return statuses.reduce<CheckStatus>((w, s) => (RANK[s] > RANK[w] ? s : w), 'pass');
}

function scale(q: Quantity, factor: number): Quantity {
  return { value: q.value * factor, unit: q.unit, raw: q.raw };
}

function describeLimit(l: Limit): string {
  if (l.kind === 'range') {
    const range = l.min !== null ? `${fmt(l.min)}–${fmt(l.max)} ${l.unit}` : `max ${fmt(l.max)} ${l.unit}`;
    return l.basis ? `${range} (${l.basis}${l.qualifier ? `, ${l.qualifier}` : ''})` : range;
  }
  return l.raw;
}

/** Choose which numeric range applies to this item. */
function pickRange(item: FormulationItem, ranges: Extract<Limit, { kind: 'range' }>[]): { range: Extract<Limit, { kind: 'range' }> | null; problem: string | null } {
  if (ranges.length === 0) return { range: null, problem: null };
  if (item.materialBasis) {
    const same = ranges.filter((r) => r.basis === item.materialBasis);
    if (same.length === 1) return { range: same[0], problem: null };
    if (same.length > 1) return { range: null, problem: `Several ${item.materialBasis} ranges apply (${same.map(describeLimit).join('; ')}); state the plant part.` };
    let noBasis = ranges.filter((r) => r.basis === null);
    // "Jamun Seed Powder": of "10-50 g (Pericarp and mesocarp)" and "3-5 g (Seed)", the seed's range applies.
    const named = noBasis.filter((r) => r.qualifier && normalize(r.qualifier).split(' ').some((w) => w.length > 3 && containsPhrase(item.name, w)));
    if (item.materialBasis === 'powder' && named.length === 1) noBasis = named;
    // A powder may use the one range that names no form ("3-5 g (Fruit pericarp)"): it is the dried part itself.
    if (noBasis.length === 1 && (ranges.length === 1 || item.materialBasis === 'powder')) return { range: noBasis[0], problem: null };
    return {
      range: null,
      problem: `No permitted range for the ${item.materialBasis} form. Ranges in the regulation: ${ranges.map(describeLimit).join('; ')}.`,
    };
  }
  if (ranges.length === 1) return { range: ranges[0], problem: null };
  return { range: null, problem: `State the form used (e.g. powder or extract). Ranges in the regulation: ${ranges.map(describeLimit).join('; ')}.` };
}

function compareToRange(daily: Quantity, r: Extract<Limit, { kind: 'range' }>): CheckResult {
  let value: number | null = daily.unit === r.unit ? daily.value : convertMass(daily.value, daily.unit, r.unit);
  if (value === null) {
    return { rule: 'range', status: 'review', message: `Amount is in ${daily.unit} but the limit is in ${r.unit} (${describeLimit(r)}); compare manually.` };
  }
  const shown = `${fmt(value)} ${r.unit}/day`;
  if (value > r.max + 1e-9) {
    return { rule: 'range', status: 'fail', message: `${shown} is above the permitted maximum: ${describeLimit(r)}.` };
  }
  if (r.min !== null && value < r.min - 1e-9) {
    return { rule: 'range', status: BELOW_MIN_STATUS, message: `${shown} is below the permitted minimum: ${describeLimit(r)}.` };
  }
  return { rule: 'range', status: 'pass', message: `${shown} is within ${describeLimit(r)}.` };
}

/**
 * Schedule II, Notes 4 and 5: the permitted range is ½ of the adult range for children of 5–16 years and
 * ¼ for 2–5 years. A group that spans both ("4–6 years") must suit its youngest child.
 */
function childShare(product: ProductContext): { factor: number; note: string } | null {
  if (!targetsChildren(product.targetGroup)) return null;
  const ages = targetAges(product.targetGroup);
  if (!ages) return { factor: 0.5, note: '½ of the adult range for children 5–16 years, Schedule II Note 4; state the age, as it is ¼ below 5 years' };
  if (ages.lo < 5) return { factor: 0.25, note: '¼ of the adult range for children 2–5 years, Schedule II Note 5' };
  if (ages.lo < 16) return { factor: 0.5, note: '½ of the adult range for children 5–16 years, Schedule II Note 4' };
  return null;
}

/** Numbers inside a limit the workbook gives as text: "maximum limit of 300mg per day", "200mg in a single dose". */
function textLimitBreach(raw: string, perServing: Quantity, daily: Quantity): string | null {
  const day = raw.match(/maximum limit of (\d+(?:\.\d+)?)\s*mg per day/i);
  const dose = raw.match(/not more than (\d+(?:\.\d+)?)\s*mg in a single dose/i);
  const mg = (q: Quantity) => convertMass(q.value, q.unit, 'mg');
  const d = mg(daily);
  const s = mg(perServing);
  if (day && d !== null && d > +day[1] + 1e-9) return `${fmt(d)} mg/day is above the permitted maximum of ${day[1]} mg/day.`;
  if (dose && s !== null && s > +dose[1] + 1e-9) return `${fmt(s)} mg per serving is above the permitted maximum of ${dose[1]} mg in a single dose.`;
  return null;
}

/** The entry covers only one form of the plant (an extract, the bran) and the line declares another. */
function formMismatch(item: FormulationItem, entry: RegulationEntry): string | null {
  if (!/^III/.test(entry.schedule) || !entry.botanicalName) return null;
  const listed = entry.botanicalName;
  if (item.materialBasis === 'powder' && /extract/i.test(listed) && !/powder/i.test(listed)) return `This entry covers an extract only (${listed}), but the line declares a powder. Use the extract, or cite an entry that permits the powder.`;
  if (/\bbran\b/i.test(listed) && !/\bbran\b/i.test(item.name)) return `This entry covers the bran only (${listed}), but the line does not say bran.`;
  return null;
}

function conditionChecks(conditions: string[], product: ProductContext): CheckResult[] {
  const t = product.targetGroup.toLowerCase();
  const out: CheckResult[] = [];
  for (const c of conditions) {
    const lc = c.toLowerCase();
    const childAge = lc.match(/children be(?:l)?ow (\d+)/);
    if (childAge) {
      const ages = targetAges(product.targetGroup);
      if (targetsChildren(product.targetGroup) && (!ages || ages.lo < parseInt(childAge[1], 10))) {
        out.push({ rule: 'condition', status: 'fail', message: `Regulation: "${c}", but the target group includes younger children.` });
        continue;
      }
    }
    if (/pregnan|lactat/.test(lc) && /pregnan|lactat/.test(t)) {
      out.push({ rule: 'condition', status: 'fail', message: `Regulation: "${c}", but the target group is pregnant / lactating women.` });
      continue;
    }
    if (/adults only|only for adults/.test(lc) && targetsChildren(product.targetGroup)) {
      out.push({ rule: 'condition', status: 'fail', message: `Regulation: "${c}", but the target group includes children.` });
      continue;
    }
    out.push({ rule: 'condition', status: 'review', message: `Regulation condition: "${c}". Confirm the label carries this advisory.` });
  }
  return out;
}

function assessIngredient(item: FormulationItem, product: ProductContext, db: RegulationDatabase, general: boolean): IngredientAssessment {
  const checks: CheckResult[] = [];
  const { best, alternatives, nutrientOnly } = matchItem(item, db);
  const food = ordinaryFood(item.name);
  // A herb or extract has no Nutra range to meet in an everyday food; vitamins and minerals are still compared with the RDA.
  const nutraOnly = general && !food && best && best.entry.schedule !== 'I' ? best.entry : null;
  // Outside category 13 the Nutra Schedules do not apply: flour, sugar or fruit pulp need no Schedule entry.
  let match = general && (food || nutraOnly) ? null : best;

  // 1. Is it on a permitted list?
  if (match && nutrientOnly === null && match.score >= CONFIDENT_SCORE) {
    checks.push({ rule: 'permitted-list', status: 'pass', message: `Listed: ${match.entry.citation}.` });
  } else if (nutrientOnly) {
    // A form is named when the line says more than the nutrient: "Zinc Carnosine", "Elemental Iron (as ...)".
    const nutrientWords = new Set(normalize(nutrientOnly.nutrient).split(' '));
    const extraWords = normalize([item.name, ...item.qualifiers].join(' '))
      .split(' ')
      .filter((w) => w && !nutrientWords.has(w) && !/^(elemental|total|as|from|of|vitamin|thiamine?|[abcdek]|b\d+|d\d|k\d)$/.test(w));
    const formNamed = extraWords.length > 0;
    const forms = nutrientOnly.permittedForms.map((f) => f.form ?? f.name).join('; ');
    // Note 1 to Schedule I: other suitable esters, derivatives and salts of vitamins, and salts and chelates of
    // minerals, may be used if the FBO notifies the Food Authority in writing. So an unlisted form is not
    // forbidden outright: it needs that notification, or a switch to a listed form.
    checks.push({
      rule: 'permitted-list',
      status: 'review',
      message: formNamed
        ? `This form of ${nutrientOnly.nutrient} is not in the Schedule I list (listed forms: ${forms}). Under Note 1 to Schedule I another suitable salt, chelate, ester or derivative may be used only if you notify the Food Authority in writing; otherwise use a listed form.`
        : `State which form of ${nutrientOnly.nutrient} is used. Permitted forms: ${forms}.`,
    });
    match = null;
  } else if (match) {
    checks.push({
      rule: 'permitted-list',
      status: 'review',
      message: `Probable match "${match.entry.name}" (${match.entry.citation}); confirm it is the same ingredient.`,
    });
  } else if (food && general) {
    checks.push({ rule: 'permitted-list', status: 'pass', message: `Ordinary food (${food}). The Nutra Schedules do not apply to this category; the product standard does.` });
  } else if (food) {
    checks.push({
      rule: 'permitted-list',
      status: 'review',
      message: `${item.name} is an ordinary food, not a Schedule ingredient, so it has no Schedule number. It must meet its own standard in FSS (FPS&FA) Regulations, 2011; declare it as part of the food base.`,
    });
  } else {
    checks.push({
      rule: 'permitted-list',
      status: 'review',
      message: nutraOnly ? `${nutraOnly.name} (${nutraOnly.citation}) is listed for categories 13.3–13.6 only, so its range does not apply here. Check that the product standard for this category allows it.` : general ? 'Not recognised as an ordinary food. Check that the product standard for this category allows it.' : 'Not found in the regulation workbook. It is not permitted unless it is listed under another name or approved separately.',
    });
  }

  // In no Schedule (or only a guess): show what FSSAI has decided on applications for it.
  if (checks[checks.length - 1]?.rule === 'permitted-list' && checks[checks.length - 1].status === 'review') {
    const decided = nsfCheck(item.rawLine);
    if (decided) checks.push(decided);
  }

  // Two entries match equally well (e.g. vitamin D3 from animal vs lichen source): a person picks.
  const tie = match && alternatives.find((c) => c.score >= match!.score - 0.005);
  // Cholecalciferol is made from lanolin (animal) unless the label says otherwise.
  const usualD3 = match && tie && /animal/i.test(match.entry.name) && /lichen|algae/i.test(tie.entry.name) && !/lichen|alga|vegan|plant/i.test(item.rawLine);
  if (match && tie && usualD3) {
    checks.push({ rule: 'ambiguous-match', status: 'pass', message: `Taken as the usual animal source (${match.entry.citation}). If yours comes from lichen or algae, say so: the species needs prior approval.` });
  } else if (match && tie) {
    checks.push({
      rule: 'ambiguous-match',
      status: 'review',
      message: `Matches "${match.entry.name}" and "${tie.entry.name}" equally; confirm which entry applies (shown: ${match.entry.citation}).`,
    });
  }

  const wrongForm = match && match.score >= CONFIDENT_SCORE ? formMismatch(item, match.entry) : null;
  if (wrongForm) checks.push({ rule: 'form', status: 'review', message: wrongForm });

  if (match?.entry.asterisk) {
    checks.push({ rule: 'footnote', status: 'review', message: 'This entry is marked * in the regulation; check the footnote (may need prior approval or a specified source).' });
  }

  // 2. Quantity
  const perServing = item.quantity;
  const dailyAmount = perServing ? scale(perServing, product.servingsPerDay) : null;
  let dailyNutrient: Quantity | null = null;
  const rdaPercent: IngredientAssessment['rdaPercent'] = [];
  if (!perServing) {
    checks.push({ rule: 'quantity', status: 'review', message: 'No quantity given for this ingredient.' });
  }

  // 3. Limits
  let alsoConditions: string[] = [];
  // The same botanical can be listed twice: "Momordica charantia" in Schedule II (extract 0.5–1 g) and
  // in Schedule III-B S.No. 117 ("fruit / seed extract", no quantity). When the best entry's range
  // rejects the amount and an almost equally good match in another schedule accepts it, the product
  // can rely on that entry: cite it, and say where the other listing is.
  if (match && dailyAmount && match.score >= CONFIDENT_SCORE && !match.entry.limits.some((l) => l.kind === 'rda')) {
    const verdict = (e: RegulationEntry): CheckStatus | 'none' => {
      if (e.limits.some((l) => l.kind === 'rda' || l.kind === 'text')) return 'review';
      const ranges = e.limits.filter((l): l is Extract<Limit, { kind: 'range' }> => l.kind === 'range');
      if (!ranges.length) return 'none';
      const { range, problem } = pickRange(item, ranges);
      return range && !problem ? compareToRange(dailyAmount, range).status : 'review';
    };
    const own = verdict(match.entry);
    if (own === 'fail' || own === 'review') {
      const better = alternatives.find(
        (a) =>
          a.score >= CONFIDENT_SCORE &&
          a.score >= match!.score - 0.03 &&
          // Two listings of the same plant or extract: same name matched, both botanical schedules.
          /^(II|III-A|III-B)$/.test(a.entry.schedule) &&
          /^(II|III-A|III-B)$/.test(match!.entry.schedule) &&
          a.entry.schedule !== match!.entry.schedule &&
          // Schedule III lists extracts: a plain fruit powder cannot use it to escape its Schedule II range.
          (!/^III/.test(a.entry.schedule) || (item.materialBasis === 'extract' && /extract/i.test(a.entry.name))) &&
          normalize(a.matchedAlias) === normalize(match!.matchedAlias) &&
          !a.entry.asterisk &&
          ['pass', 'none'].includes(verdict(a.entry)),
      );
      if (better) {
        const before = match;
        match = better;
        // Keep the other listing's advisories ("Not recommended for females planning to conceive").
        alsoConditions = before.entry.conditions;
        const listed = checks.findIndex((c) => c.rule === 'permitted-list');
        checks[listed] = { rule: 'permitted-list', status: 'pass', message: `Listed: ${better.entry.citation}.` };
        const amb = checks.findIndex((c) => c.rule === 'ambiguous-match');
        if (amb >= 0) checks.splice(amb, 1);
        checks.push({
          rule: 'range',
          status: 'pass',
          message: `Also listed in ${before.entry.citation}, whose range this amount does not meet; ${better.entry.citation} permits it. Cite ${better.entry.citation} on the SOI.`,
        });
      }
    }
  }

  // A nutrient in an unlisted form still counts: its form needs review, its amount has the same maximum.
  const unlisted = !match && !general ? (nutrientOnly?.permittedForms.find((f) => f.limits.some((l) => l.kind === 'rda')) ?? null) : null;
  if ((match || unlisted) && dailyAmount) {
    const entry = match?.entry ?? unlisted!;
    const rdaLimit = entry.limits.find((l): l is Extract<Limit, { kind: 'rda' }> => l.kind === 'rda');
    const share = entry.schedule === 'II' ? childShare(product) : null;
    const ranges = entry.limits
      .filter((l): l is Extract<Limit, { kind: 'range' }> => l.kind === 'range')
      .map((r) => (share ? { ...r, min: r.min === null ? null : r.min * share.factor, max: r.max * share.factor } : r));
    if (share && ranges.length) checks.push({ rule: 'range', status: 'pass', message: `Range used: ${share.note}.` });
    const texts = entry.limits.filter((l) => l.kind === 'text');

    if (rdaLimit) {
      const nutrient = canonicalNutrient(entry.nutrient) ?? canonicalNutrient(item.name);
      const rda = nutrient ? rdaFor(nutrient) : null;
      if (!nutrient || !rda) {
        checks.push({ rule: 'rda-range', status: 'review', message: `No RDA reference value for ${nutrient ?? entry.name}; %RDA must be worked out manually.` });
      } else {
        const conv = toNutrientAmount(nutrient, dailyAmount, item.quantityBasis, `${item.name} ${item.qualifiers.join(' ')} ${(match && entry.form) ?? ''}`, item.altQuantities.map((q) => scale(q, product.servingsPerDay)));
        if (!conv || !isMass(conv.amount.unit)) {
          checks.push({ rule: 'rda-range', status: 'review', message: conv?.notes.join(' ') || 'Could not convert the amount for %RDA.' });
        } else if (unlisted && !conv.certain) {
          checks.push({ rule: 'conversion', status: 'review', message: conv.notes.join(' ') });
        } else {
          dailyNutrient = conv.amount;
          if (conv.notes.length) {
            checks.push({ rule: 'conversion', status: conv.certain ? 'pass' : 'review', message: conv.notes.join(' ') });
          }
          const { groups, unsupported } = rdaGroupsForTarget(product.targetGroup);
          if (unsupported.length) {
            checks.push({ rule: 'rda-group', status: 'review', message: `No ICMR-NIN 2020 RDA group for ${unsupported.join('; ')}.` });
          }
          if (!groups.length && !unsupported.length) {
            checks.push({ rule: 'rda-group', status: 'review', message: `Target group "${product.targetGroup}" does not map to an ICMR-NIN 2020 group; %RDA not computed.` });
          }
          const missing = groups.filter((g) => rda.values[g] == null);
          if (missing.length) {
            checks.push({ rule: 'rda-group', status: 'review', message: `ICMR-NIN 2020 gives no ${nutrient} value for ${missing.map((g) => RDA_GROUP_LABELS[g].toLowerCase()).join(', ')}${rda.note ? ` (${rda.note})` : ''}; check %RDA by hand.` });
          }
          for (const g of groups) {
            const rdaValue = rda.values[g];
            if (rdaValue == null) continue;
            const pct = (conv.amount.value / rdaValue) * 100;
            rdaPercent.push({ group: RDA_GROUP_LABELS[g], percent: pct, rda: { value: rdaValue, unit: rda.unit, raw: '' }, verified: rda.verified });
            const label = `${fmt(pct)}% of RDA for ${RDA_GROUP_LABELS[g].toLowerCase()} (${fmt(conv.amount.value)} of ${fmt(rdaValue)} ${rda.unit})`;
            if (pct > rdaLimit.maxPct + 1e-9) {
              checks.push({ rule: 'rda-range', status: 'fail', message: `${label} is above the permitted ${rdaLimit.maxPct}%.` });
            } else if (pct < rdaLimit.minPct - 1e-9) {
              checks.push({ rule: 'rda-range', status: BELOW_MIN_STATUS, message: `${label} is below the permitted ${rdaLimit.minPct}%.` });
            } else {
              checks.push({ rule: 'rda-range', status: rda.verified ? 'pass' : 'review', message: `${label} is within ${rdaLimit.minPct}–${rdaLimit.maxPct}%${rda.verified ? '' : ' (RDA reference value not yet verified)'}.` });
            }
          }
        }
      }
    } else if (ranges.length) {
      const { range, problem } = pickRange(item, ranges);
      if (problem) checks.push({ rule: 'range', status: 'review', message: problem });
      if (range) checks.push(compareToRange(dailyAmount, range));
    } else if (entry.limits.some((l) => l.kind === 'as-per-formulation')) {
      checks.push({ rule: 'range', status: 'pass', message: 'No numeric limit in the regulation ("As per formulation").' });
    } else if (texts.length === 0) {
      checks.push({ rule: 'range', status: 'pass', message: 'No numeric range given in the regulation for this entry.' });
    }
    for (const t of texts) {
      const breach = perServing ? textLimitBreach(t.raw, perServing, dailyAmount) : null;
      if (breach) checks.push({ rule: 'range', status: 'fail', message: breach });
      checks.push({ rule: 'range', status: 'review', message: `Limit must be checked manually: "${t.raw}".` });
    }
  }

  if (match) checks.push(...conditionChecks([...new Set([...match.entry.conditions, ...alsoConditions])], product));

  // A probable match ("Meso-Zeaxanthin" against "Zeaxanthin") is not yet the listed ingredient: its
  // limits show what would apply, but a breach cannot fail the line until someone confirms the match.
  if (match && match.score < CONFIDENT_SCORE) {
    for (const c of checks) {
      if (c.status === 'fail' && (c.rule === 'range' || c.rule === 'rda-range' || c.rule === 'rda-group')) {
        c.status = 'review';
        c.message += ' (Applies only if this is the same ingredient.)';
      }
    }
  }

  checks.push(...ingredientRules(item, match, general));

  const status = worst(checks.map((c) => c.status));
  return {
    item,
    match,
    alternatives: match ? alternatives : best ? [best, ...alternatives].slice(0, 6) : alternatives,
    dailyAmount,
    dailyNutrient,
    rdaPercent,
    checks,
    status,
    declaredQuantity: declaredQuantity(item, product, dailyNutrient, rdaPercent, match?.entry.nutrient ?? unlisted?.nutrient ?? null),
  };
}

function declaredQuantity(
  item: FormulationItem,
  product: ProductContext,
  dailyNutrient: Quantity | null,
  rdaPercent: IngredientAssessment['rdaPercent'],
  nutrientLabel: string | null,
): string {
  if (!item.quantity) return '[Quantity not stated]';
  let text = formatQuantity(item.quantity);
  if (item.quantityBasis === 'compound' && dailyNutrient && nutrientLabel) {
    const perServingNutrient = dailyNutrient.value / product.servingsPerDay;
    text += ` (equivalent to ${fmt(perServingNutrient)} ${dailyNutrient.unit} ${canonicalNutrient(nutrientLabel)})`;
  }
  if (product.servingsPerDay > 1) text += ` per serving; ${product.servingsPerDay} servings/day`;
  if (rdaPercent.length) {
    const pcts = rdaPercent.map((r) => Math.round(r.percent));
    const unique = [...new Set(pcts)];
    text +=
      unique.length === 1
        ? ` (${unique[0]}% RDA)`
        : ` (${rdaPercent.map((r) => `${Math.round(r.percent)}% RDA ${r.group.startsWith('Adult man') ? 'men' : 'women'}`).join(', ')})`;
  }
  return text;
}

/** Check a whole formulation. Pure function: same input, same output. */
export function evaluateFormulation(
  items: FormulationItem[],
  product: ProductContext,
  db: RegulationDatabase = REGULATION_DB,
): ComplianceReport {
  const productChecks: CheckResult[] = [];
  const servings = product.servingsPerDay > 0 ? product.servingsPerDay : 1;
  const ctx = { ...product, servingsPerDay: servings };

  // Items listed under "additives" that are actually regulated ingredients, and vice versa.
  const ingredientItems = items.filter((i) => i.role === 'ingredient');
  const additiveItems = items.filter((i) => i.role === 'additive');

  // "Effervescent", serving size "1 tablet": the format alone does not say it is a tablet.
  const unitWord = /\b(effervescent|chewable|dispersible|mouth[\s-]dissolving)\b/i.test(product.productFormat) && !isDosageFormat(product.productFormat) ? product.servingSize?.match(/\b(tablet|capsule|softgel)s?\b/i)?.[1] : null;
  const format = unitWord ? `${product.productFormat} ${unitWord}` : product.productFormat;
  const additiveLists = applicableAdditiveLists(product.categoryNo, format);
  const general = additiveLists.productClass === 'GENERAL';
  const ingredients = ingredientItems.map((i) => assessIngredient(i, ctx, db, general));
  const unit = unitWeight(product, items);
  const additives = additiveItems.map((i) => assessAdditive(i, additiveLists, unit, format));

  // Same nutrient from several sources: the TOTAL must stay within the %RDA range.
  const byNutrient = new Map<string, IngredientAssessment[]>();
  for (const a of ingredients) {
    const n = a.match?.entry.schedule === 'I' ? canonicalNutrient(a.match.entry.nutrient) : !a.match ? canonicalNutrient(a.item.name) : null;
    if (n && a.dailyNutrient) byNutrient.set(n, [...(byNutrient.get(n) ?? []), a]);
  }
  for (const [nutrient, rows] of byNutrient) {
    if (rows.length < 2) continue;
    const rda = rdaFor(nutrient);
    if (!rda) continue;
    const total = rows.reduce((s, r) => s + (r.dailyNutrient?.value ?? 0), 0);
    const { groups } = rdaGroupsForTarget(ctx.targetGroup);
    for (const g of groups) {
      const rdaValue = rda.values[g];
      if (rdaValue == null) continue;
      const pct = (total / rdaValue) * 100;
      if (pct > 100 + 1e-9) {
        const msg = `${nutrient} from ${rows.length} sources totals ${fmt(total)} ${rda.unit}/day = ${fmt(pct)}% of RDA for ${RDA_GROUP_LABELS[g].toLowerCase()}, above 100%.`;
        productChecks.push({ rule: 'nutrient-total', status: 'fail', message: msg });
        for (const r of rows) {
          r.checks.push({ rule: 'nutrient-total', status: 'fail', message: msg });
          r.status = 'fail';
        }
      }
    }
  }

  if (!product.servingsPerDay || product.servingsPerDay < 1) {
    productChecks.push({ rule: 'servings', status: 'review', message: 'Servings per day not set; assumed 1.' });
  }
  if (ingredients.some((a) => a.rdaPercent.some((r) => !r.verified))) {
    productChecks.push({ rule: 'rda-reference', status: 'review', message: 'Some RDA values used are not yet verified against the ICMR-NIN 2020 report, so those %RDA results need review.' });
  }
  if (additiveLists.productClass === 'unknown') {
    productChecks.push({ rule: 'additive-schedule', status: 'review', message: `${additiveLists.basis} Use a category number from Appendix A, e.g. 13.6 (health supplements, nutraceuticals, pre/probiotics), 13.5 (FSDU), 13.3/13.4 (FSMP), or a general food category such as 14.1.4 (water-based flavoured drinks).` });
  } else if (additiveLists.productClass === 'GENERAL') {
    productChecks.push({ rule: 'additive-schedule', status: 'pass', message: additiveLists.basis });
    for (const r of additiveLists.remarks ?? []) productChecks.push({ rule: 'additive-schedule', status: 'review', message: `Appendix A remark for this category: ${r}` });
    const typed = (product.productStandard ?? '').trim();
    const standard = typed ? findStandard(typed) : null;
    if (standard) {
      const found = standardChecks(standard, additives, product.productName, product.specification ?? '');
      productChecks.push(...found.productChecks);
      for (const [i, check] of found.additiveChecks) {
        additives[i].checks.push(check);
        additives[i].status = worst([additives[i].status, check.status]);
      }
    } else if (typed) {
      productChecks.push({ rule: 'product-standard', status: 'review', message: `"${typed}" is not a product standard number of FSS (FPS&FA) Regulations, 2011, Chapter 2 (e.g. 2.3.27 for tomato ketchup).` });
    } else {
      const suggested = suggestStandards(product.productName);
      productChecks.push({
        rule: 'product-standard',
        status: 'review',
        message: suggested.length
          ? `No product standard set. From the product name, it may be ${suggested.map((s) => `${s.no} ${s.title}`).join('; or ')}. Set the standard to check it.`
          : 'No product standard set. If the product has a standard in FSS (FPS&FA) Regulations, 2011, Chapter 2, set it to check it; otherwise it is a non-specified food.',
      });
    }
    if (ingredients.length) {
      productChecks.push({ rule: 'nutra-scope', status: 'review', message: 'The ingredient rows were checked against the Schedules of the FSS (Nutra) Regulations, 2022, which apply to categories 13.3–13.6 only. For this category the ingredients must meet its product standard in FSS (FPS&FA) Regulations, 2011.' });
    }
  } else if (additiveLists.dosageFormat === null && additives.length) {
    productChecks.push({ rule: 'additive-schedule', status: 'review', message: 'Product format not set, so it is unclear whether the tablet/capsule/syrup additive list applies.' });
  }
  productChecks.push(...nameCheck(product.productName));
  const nutra = !general && additiveLists.productClass !== 'unknown';
  if (nutra && additiveLists.productClass !== 'FSMP') {
    // A food for special dietary use may name the condition it is for (reg. 6(3)(f)); it may not claim to cure it.
    const disease = product.productName.match(additiveLists.productClass === 'FSDU' ? /\b(cures?|treat\w*|heals?)\b/i : /\b(blood pressure|hypertension|diabet\w*|blood sugar|cough|asthma|arthritis|cancer|fever|infection|cholesterol|cure|treat\w*)\b/i);
    if (disease) {
      productChecks.push({ rule: 'claim', status: 'review', message: `The product name says "${disease[0]}". These products are not intended to treat or cure any disease or medical condition (FSS (Nutra) Regulations, 2022, reg. 6(1)(a), 6(2)(a)), and the label must say "NOT FOR MEDICINAL USE". Reword the name.` });
    }
  }
  const ages = targetAges(ctx.targetGroup);
  if (nutra && targetsChildren(ctx.targetGroup) && ages && ages.lo < 5) {
    productChecks.push({ rule: 'age', status: 'review', message: 'The target group includes children under 5: products for children of 2 to 5 years may be given only under medical advice by a doctor, dietician or nutritionist (FSS (Nutra) Regulations, 2022, reg. 5(10)).' });
  }
  if (nutra) productChecks.push(...weightCheck(ctx, items));
  if (nutra) productChecks.push(...productRules(ctx, ingredients, additiveLists.productClass));
  if (additiveLists.productClass === 'FSMP' && /\b(tablets?|capsules?|pills?|drops|gumm(y|ies)|jelly|chewables?|strips?)\b/i.test(format || '')) {
    productChecks.push({ rule: 'format', status: 'fail', message: `FSMP may not be made as tablets, capsules, pills, liquid drops, gummies, jelly, chewables or mouth-dissolving strips (FSS (Nutra) Regulations, 2022, FSMP delivery formats); format is "${product.productFormat}".` });
  }
  if (additiveLists.dosageFormat && ingredients.some((a) => a.match?.entry.schedule === 'IV-Probiotics')) {
    productChecks.push({ rule: 'format', status: 'review', message: 'Probiotic food in tablet/capsule/pill/liquid-drop format needs prior approval of the Food Authority (FSS (Nutra) Regulations, 2022, probiotic delivery formats).' });
  }
  if (ingredients.length === 0 && additiveLists.productClass !== 'GENERAL') {
    productChecks.push({ rule: 'ingredients', status: 'fail', message: 'No active ingredients found in the formulation.' });
  }

  const rows = [...ingredients.map((a) => a.status), ...additives.map((a) => a.status)];
  const pass = rows.filter((s) => s === 'pass').length;
  const review = rows.filter((s) => s === 'review').length;
  const fail = rows.filter((s) => s === 'fail').length;
  const overall = worst([...rows, ...productChecks.map((c) => c.status)]);

  return {
    product: ctx,
    ingredients,
    additives,
    productChecks,
    additiveRules: {
      basis: additiveLists.basis,
      lists: additiveLists.primary.map((l) => l.reference),
      unitWeight: unit ? `${unit.basis}${unit.exact ? '' : ' (lower bound)'}` : null,
    },
    summary: { pass, review, fail, score: rows.length ? Math.round((pass / rows.length) * 100) : 0, overall },
    regulationSource: db.source,
  };
}
