import React from 'react';
import { Package, Tag, Users, Activity, Layers, Scale } from 'lucide-react';
import { withWords } from '../data/categoryWords';
import { Term } from './Term';
import { ProductDetails } from '../types';
import { servingsPerDayFromText } from '../compliance/formulationParser';
import { FOOD_CATEGORIES, categoryProvisions } from '../compliance/foodCategories';
import { PRODUCT_STANDARDS, findStandard, suggestStandards } from '../compliance/productStandards';
import { applicable, canonicalParam, chooseVariant, parseSpecification } from '../compliance/specCheck';

interface ProductDetailsSectionProps {
  productDetails: ProductDetails;
  onChange: (updated: ProductDetails) => void;
}

// Food category numbers of FSS (FPS&FA) Regulations, Appendix A. The category decides which
// additive list applies: 13.3-13.6 use the FSS (Nutra) Regulations, 2022; the others use the
// category tables of Appendix A (Tables 1-15) and the GMP Table.
const NUTRA_OPTIONS = [
  { value: '13.6', label: '13.6 - Food supplements: Health Supplements, Nutraceuticals, Prebiotic & Probiotic food' },
  { value: '13.5', label: '13.5 - Dietetic foods: Food for Special Dietary Use (FSDU)' },
  { value: '13.3', label: '13.3 - Dietetic foods for special medical purposes (FSMP)' },
  { value: '13.4', label: '13.4 - Dietetic formulae for slimming and weight reduction (FSMP)' },
];
const CATEGORY_OPTIONS = [
  ...NUTRA_OPTIONS.map((o) => ({ ...o, label: withWords(o.value, o.label) })),
  ...FOOD_CATEGORIES.filter((c) => !c.no.startsWith('13.')).map((c) => ({ value: c.no, label: withWords(c.no, `${c.no} - ${c.name}`) })),
];

/** What the typed category number means for the additive checks. */
function categoryHint(value: string): string {
  const v = value.trim();
  if (!v) return 'Supplements and nutraceuticals: 13.6. Other foods: type what the product is, e.g. "biscuit", and pick from the list.';
  if (/^13\.6\b/.test(v)) return '13.6: health supplements, nutraceuticals, prebiotics and probiotics.';
  if (/^13\.5\b/.test(v)) return '13.5: food for special dietary use (e.g. for diabetics, sports nutrition).';
  if (/^13\.[34]\b/.test(v)) return '13.3 / 13.4: food for special medical purpose (used under medical supervision).';
  const c = categoryProvisions(v);
  if (!c) return 'Not a food category number of Appendix A, FSS (FPS&FA) Regulations.';
  if (c.no.startsWith('13')) return `${c.no} ${c.name}: not covered by the Nutra additive lists; use 13.3-13.6.`;
  return c.noAdditivesPermitted
    ? `${c.no} ${c.name}: no additives permitted (Appendix A, Table ${c.no.split('.')[0]}).`
    : `${c.no} ${c.name}: additives from Appendix A, Table ${c.no.split('.')[0]} (${c.list.rows.length} provisions incl. parent categories).`;
}

/** What the typed product standard number means, or standards suggested from the product name. */
function standardHint(value: string, productName: string, categoryNo: string): string {
  if (/^13\.[3-6]\b/.test(categoryNo.trim())) return 'Not needed for 13.3-13.6 (FSS (Nutra) Regulations, 2022).';
  const v = value.trim();
  if (v) {
    const s = findStandard(v);
    if (!s) return 'Not a standard number of FSS (FPS&FA) Regulations, Chapter 2.';
    const bans = [...new Set(s.restrictions.filter((r) => r.kind !== 'additives').map((r) => r.kind.replace('no-', 'no ')))];
    return `${s.no} ${s.title}${bans.length ? ` · ${bans.join(', ')}` : ''}${s.requirements.length ? ` · ${s.requirements.length} compositional lines` : ''}`;
  }
  const suggested = suggestStandards(productName);
  return suggested.length
    ? `From the product name: ${suggested.map((s) => `${s.no} ${s.title}`).join('; ')}`
    : 'Leave empty if the food has no standard in Chapter 2 (non-specified food).';
}

/** What the specification box will be checked against. */
function specHint(standardNo: string, productName: string, spec: string): string {
  const s = findStandard(standardNo);
  if (!s) return 'Set the product standard to check the specification against its limits.';
  if (!s.limits.length) return `No numeric limits were read from ${s.no}; check its requirements by hand.`;
  const { variants, chosen } = chooseVariant(s.limits, productName, s.title);
  if (chosen === null) return `${s.no} has limits for several products (${variants.slice(0, 4).join('; ')}${variants.length > 4 ? '; …' : ''}): name the product as one of them.`;
  const limits = applicable(s.limits, chosen);
  const keys = new Set(parseSpecification(spec).map((v) => v.key));
  const matched = limits.filter((l) => keys.has(canonicalParam(l.parameter))).length;
  return `${limits.length} limits${chosen ? ` for ${chosen}` : ''}${spec.trim() ? `; ${matched} matched by the specification` : ''}: ${limits.slice(0, 6).map((l) => l.parameter.replace(/,.*$/, '')).join(', ')}${limits.length > 6 ? ', …' : ''}`;
}

const TARGET_GROUPS = [
  'Adults (Men & Women)',
  'Adult Males (> 18 Years)',
  'Adult Females (> 18 Years)',
  'Elderly / Geriatric Population (> 60 Years)',
  'Children above 5 years of age',
  'Adolescents (12-18 Years)',
  'Athletes & Active Individuals',
  'Pregnant & Lactating Women (Under Medical Supervision)',
];

const PHYSIOLOGICAL_CONDITIONS = [
  'General Health, Daily Wellness & Vitality Support',
  'Immune Health & Antioxidant Protection',
  'Bone, Joint & Muscle Strength Support',
  'Cognitive Function, Focus & Brain Health',
  'Digestive & Gut Microbiome Balance',
  'Cardiovascular & Heart Health Support',
  'Skin, Hair & Nail Rejuvenation',
  'Weight Management & Metabolic Balance',
  'Blood Glucose Balance & Glycemic Support',
];

const PRODUCT_FORMATS = [
  'Hard Gelatin Capsule / HPMC Vegetable Capsule',
  'Uncoated / Film-Coated Tablet',
  'Effervescent Tablet',
  'Nutraceutical Powder / Sachet',
  'Liquid Syrup / Oral Drops',
  'Pectin / Gelatin Gummies',
  'Soft Gelatin Capsule (Softgel)',
  'Orally Disintegrating Strips / Granules',
];

export const ProductDetailsSection: React.FC<ProductDetailsSectionProps> = ({
  productDetails,
  onChange,
}) => {
  const detectedServings = servingsPerDayFromText(productDetails.servingSize);

  const handleChange = (field: keyof ProductDetails, value: string) => {
    onChange({
      ...productDetails,
      [field]: value,
    });
  };

  return (
    <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.10)] border border-slate-200/80 overflow-hidden">
      <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-4 flex items-start gap-3">
        <div className="p-2 bg-brand-50 text-brand-700 ring-1 ring-brand-100 rounded-lg">
          <Package className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-800">
            2. Product details
          </h2>
          <p className="text-xs text-slate-500">
            What the product is, who it is for, and how much makes one serving. These decide which rules apply.
          </p>
        </div>
      </div>

      <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
            <Package className="w-3.5 h-3.5 text-slate-400" />
            <span>Product name</span>
            <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={productDetails.productName}
            onChange={(e) => handleChange('productName', e.target.value)}
            placeholder="e.g. NutraShield Daily Gold Multivitamin Capsule"
            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500 font-medium"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
            <Tag className="w-3.5 h-3.5 text-slate-400" />
            <Term k="category">Food category</Term>
            <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type="text"
              list="category-options"
              value={productDetails.categoryNo}
              onChange={(e) => handleChange('categoryNo', e.target.value)}
              placeholder="Type a number or a word: 13.6, biscuit, capsule…"
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500 font-mono"
            />
            <datalist id="category-options">
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </datalist>
          </div>
          <span className="text-[10px] text-slate-400 mt-0.5 block" data-testid="category-hint">
            {categoryHint(productDetails.categoryNo)}
          </span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
            <Tag className="w-3.5 h-3.5 text-slate-400" />
            <Term k="standard">Product standard (optional)</Term>
          </label>
          <input
            type="text"
            list="standard-options"
            value={productDetails.productStandard ?? ''}
            onChange={(e) => handleChange('productStandard', e.target.value)}
            placeholder="Only for everyday foods, e.g. 2.3.27 or ketchup"
            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500 font-mono"
            data-testid="standard-input"
          />
          <datalist id="standard-options">
            {PRODUCT_STANDARDS.map((s) => (
              <option key={s.no} value={s.no}>
                {`${s.no} - ${s.title}`}
              </option>
            ))}
          </datalist>
          <span className="text-[10px] text-slate-400 mt-0.5 block" data-testid="standard-hint">
            {standardHint(productDetails.productStandard ?? '', productDetails.productName, productDetails.categoryNo)}
          </span>
        </div>

        {!/^13\.[3-6]\b/.test(productDetails.categoryNo.trim()) && (
          <div className="md:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
              <Scale className="w-3.5 h-3.5 text-slate-400" />
              <span>Product specification (optional, one value per line)</span>
            </label>
            <textarea
              value={productDetails.specification ?? ''}
              onChange={(e) => handleChange('specification', e.target.value)}
              rows={4}
              placeholder={'e.g.\nMoisture: max 12.5 %\nTotal soluble solids (salt free basis): 26 %\nAcidity as acetic acid: 1.1 %\nAcid insoluble ash (dry basis): NMT 0.5 %'}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500 font-mono"
              data-testid="spec-input"
            />
            <span className="text-[10px] text-slate-400 mt-0.5 block" data-testid="spec-hint">
              {specHint(productDetails.productStandard ?? '', productDetails.productName, productDetails.specification ?? '')}
            </span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            <Term k="target">Who is it for?</Term>
            <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            list="target-group-options"
            value={productDetails.targetGroup}
            onChange={(e) => handleChange('targetGroup', e.target.value)}
            placeholder="e.g. Adults (Men & Women)"
            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          />
          <datalist id="target-group-options">
            {TARGET_GROUPS.map((tg) => (
              <option key={tg} value={tg} />
            ))}
          </datalist>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
            <Activity className="w-3.5 h-3.5 text-slate-400" />
            <Term k="condition">Health purpose</Term>
            <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            list="condition-options"
            value={productDetails.targetPhysiologicalCondition}
            onChange={(e) => handleChange('targetPhysiologicalCondition', e.target.value)}
            placeholder="e.g. General health, Immunity support (or None)"
            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          />
          <datalist id="condition-options">
            {PHYSIOLOGICAL_CONDITIONS.map((cond) => (
              <option key={cond} value={cond} />
            ))}
          </datalist>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <Term k="format">Product format</Term>
            <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            list="format-options"
            value={productDetails.productFormat}
            onChange={(e) => handleChange('productFormat', e.target.value)}
            placeholder="e.g. Hard Gelatin Capsule (500 mg)"
            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          />
          <datalist id="format-options">
            {PRODUCT_FORMATS.map((fmt) => (
              <option key={fmt} value={fmt} />
            ))}
          </datalist>
          <span className="text-[10px] text-slate-400 mt-0.5 block">
            Add the unit weight, e.g. "Tablet (750 mg)", to check % and mg/kg additive limits.
          </span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
            <Scale className="w-3.5 h-3.5 text-slate-400" />
            <Term k="serving">Serving size</Term>
            <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={productDetails.servingSize}
            onChange={(e) => handleChange('servingSize', e.target.value)}
            placeholder="e.g. 1 capsule, 2 tablets, 30 g, 1 sachet (10 g)"
            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1.5">
            <Scale className="w-3.5 h-3.5 text-slate-400" />
            <span>Servings per day</span>
          </label>
          <input
            type="number"
            min={1}
            step={1}
            value={productDetails.servingsPerDay ?? ''}
            onChange={(e) =>
              onChange({
                ...productDetails,
                servingsPerDay: e.target.value === '' ? undefined : Math.max(1, Number(e.target.value)),
              })
            }
            placeholder={`From serving size: ${detectedServings ?? 'not stated, 1 assumed'}`}
            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          />
          <p className="text-[10px] text-slate-500 mt-1">
            Ingredient quantities are per serving; limits are checked on the daily total.
          </p>
        </div>
      </div>
    </div>
  );
};
