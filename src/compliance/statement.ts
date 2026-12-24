import type {
  AdditiveValidationItem,
  CompanyLetterhead,
  IngredientValidationItem,
  ProductDetails,
} from '../types';
import { formatIns } from './additives';
import { ComplianceReport } from './types';

export const MANUAL = '[Requires Manual Verification]';
/** Shown for a passed row with no Schedule or additive listing: flour, sugar, water. */
const FLAVOUR = 'FSS (FPS&FA) Regulations, 2011, reg. 3.1.10: flavouring agents';
const ORDINARY_FOOD = 'Not applicable: ordinary food, FSS (FPS&FA) Regulations, 2011';
export const PURITY_PLACEHOLDER = '[State purity criteria: IP / BP / USP / FCC / supplier specification]';

/** Turn an engine report into the SOI rows. Every regulatory value comes from the report. */
export function reportToStatementRows(report: ComplianceReport): {
  ingredients: IngredientValidationItem[];
  additives: AdditiveValidationItem[];
  warnings: string[];
} {
  const ingredients: IngredientValidationItem[] = report.ingredients.map((a, i) => {
    const problems = a.checks.filter((c) => c.status !== 'pass').map((c) => c.message);
    return {
      id: a.item.id || `ing-${i + 1}`,
      ingredientName: a.match ? a.match.entry.name : a.item.name,
      schedule: a.match ? a.match.entry.citation : a.checks.some((c) => c.rule === 'permitted-list' && c.status === 'pass') ? ORDINARY_FOOD : MANUAL,
      quantityUsed: a.declaredQuantity,
      percentageRda: a.rdaPercent.length ? a.rdaPercent.map((r) => `${Math.round(r.percent)}%`).join(' / ') : undefined,
      purityCriteria: PURITY_PLACEHOLDER,
      isVerified: a.status === 'pass',
      status: a.status,
      notes: `As written: ${a.item.rawLine}`,
      manualVerificationReason: problems.length ? problems.join(' ') : undefined,
    };
  });

  const additives: AdditiveValidationItem[] = report.additives.map((a, i) => {
    const problems = a.checks.filter((c) => c.status !== 'pass').map((c) => c.message);
    const notes = [a.reference?.functionalClass ?? a.listing?.row.functionalUse, a.actualLevel ? `Used: ${a.actualLevel}` : null, a.insSource ? `INS from ${a.insSource}` : null]
      .filter(Boolean)
      .join('. ');
    return {
      id: a.item.id || `add-${i + 1}`,
      additiveName: a.displayName,
      schedule: a.listing?.citation ?? (a.status !== 'pass' ? MANUAL : a.checks.some((c) => c.rule === 'additive-list' && /3\.1\.10/.test(c.message)) ? FLAVOUR : ORDINARY_FOOD),
      insNo: formatIns(a.insNo) ?? (a.checks.some((c) => c.rule === 'ins' && c.status === 'pass') ? 'Not applicable' : MANUAL),
      permittedLevel: a.permittedLevel ?? (a.status === 'pass' ? 'Not applicable' : MANUAL),
      isVerified: a.status === 'pass',
      status: a.status,
      notes: notes || undefined,
      manualVerificationReason: problems.length ? problems.join(' ') : undefined,
    };
  });

  return { ingredients, additives, warnings: report.productChecks.filter((c) => c.status !== 'pass').map((c) => c.message) };
}

const cell = (s: string | undefined, fallback: string) => (s && s.trim() ? s : fallback).replace(/\|/g, '/').replace(/\n/g, ' ');

/** The SOI in the FSSAI table format, as Markdown. */
export function buildStatementMarkdown(
  company: CompanyLetterhead | undefined,
  product: ProductDetails,
  ingredients: IngredientValidationItem[],
  additives: AdditiveValidationItem[],
): string {
  let header = `**${company?.companyName || '[Insert Company Name]'}**\n${company?.address || '[Insert Address]'}`;
  const contact: string[] = [];
  if (company?.phone) contact.push(`Phone: ${company.phone}`);
  if (company?.email) contact.push(`Email: ${company.email}`);
  if (company?.website) contact.push(`Website: ${company.website}`);
  if (company?.fssaiLicenseNo) contact.push(`FSSAI Lic. No.: ${company.fssaiLicenseNo}`);
  if (contact.length) header += `\n${contact.join(' | ')}`;

  let md = `${header}

# Statement of Ingredients & Additives

**Name of the Food Product:** ${product.productName || '[Insert Name]'}
**Food Category No.:** ${product.categoryNo || '[Insert Category No.]'}
**Target Group:** ${product.targetGroup || '[Insert Target Group]'}
**Target Physiological Condition:** ${product.targetPhysiologicalCondition || '[Insert Condition]'}
**Product Format:** ${product.productFormat || '[Insert Format]'}
**Recommended serving Size:** ${product.servingSize || '[Insert Serving Size]'}

### Ingredients:

| S. No. | Ingredients | Schedule under Nutraceutical Regulations in which the ingredient is permitted for use | Quantity of ingredient used in the product (In case Micronutrients percentage of RDA to be declared) | Purity Criteria adopted |
| :--- | :--- | :--- | :--- | :--- |
`;
  if (!ingredients.length) md += `| 1 | [No ingredients identified] | [Schedule] | [Quantity / % RDA] | [Purity Criteria] |\n`;
  ingredients.forEach((ing, i) => {
    md += `| ${i + 1} | ${cell(ing.ingredientName, '[Ingredient Name]')} | ${cell(ing.schedule, '[Schedule]')} | ${cell(ing.quantityUsed, '[Quantity / % RDA]')} | ${cell(ing.purityCriteria, '[Purity Criteria]')} |\n`;
  });

  md += `\n### Additives:\n\n| S. No. | Name of the Food Additives or Group | Schedule under Nutraceutical Regulations in which the ingredient is permitted for use | INS No. | Permitted levels/ Limit per day |\n| :--- | :--- | :--- | :--- | :--- |\n`;
  if (!additives.length) md += `| 1 | [No additives identified] | [Schedule] | [INS No.] | [Permitted Level] |\n`;
  additives.forEach((add, i) => {
    md += `| ${i + 1} | ${cell(add.additiveName, '[Additive Name]')} | ${cell(add.schedule, '[Schedule]')} | ${cell(add.insNo, '[INS No.]')} | ${cell(add.permittedLevel, '[Permitted Level]')} |\n`;
  });
  return md;
}
