/**
 * Types for the deterministic FSSAI compliance engine.
 *
 * Every regulatory decision (schedule, permitted range, %RDA, pass/fail) is made
 * by code in this folder from the regulation workbook — never by an AI model.
 */

export type ScheduleCode =
  | 'I'
  | 'II'
  | 'III-A'
  | 'III-B'
  | 'IV-Prebiotics'
  | 'IV-Probiotics';

export type MassUnit = 'mcg' | 'mg' | 'g';
export type Unit = MassUnit | 'IU' | 'ml' | 'CFU' | 'drops' | 'mg/kg bw' | 'FCC units';

/** One permitted-usage statement parsed from the workbook's limit column. */
export type Limit =
  /** Schedule I micronutrients: "15% to 100% of RDA". */
  | { kind: 'rda'; minPct: number; maxPct: number; raw: string }
  /** A numeric daily range, e.g. "0.5-1 g (Extract)". `min` is null for "Max only" limits. */
  | {
      kind: 'range';
      min: number | null;
      max: number;
      unit: Unit;
      /** How the material is taken, normalised: powder, extract, decoction, fresh, juice, oil, ... */
      basis: string | null;
      /** Plant part or other qualifier from the same bracket, e.g. "Root". */
      qualifier: string | null;
      raw: string;
    }
  /** "As per formulation": listed as permitted, no numeric limit. */
  | { kind: 'as-per-formulation'; raw: string }
  /** Limit text present but not machine-readable; a person must read it. */
  | { kind: 'text'; raw: string };

export interface RegulationEntry {
  /** Stable id, e.g. "I:12" (schedule code + S. No. within the sheet). */
  id: string;
  schedule: ScheduleCode;
  sheet: string;
  serialNo: number;
  /** Human-readable group: Vitamins, Minerals, Amino Acids and other nutrients, Plant or botanicals, ... */
  group: string;
  /** Citation exactly as it should appear on the SOI, whitespace-normalised. */
  citation: string;
  /** Display name for the SOI. */
  name: string;
  commonName: string | null;
  botanicalName: string | null;
  /** Schedule I only: the nutrient the form counts towards, e.g. "Zinc". */
  nutrient: string | null;
  /** Schedule I only: the chemical form, e.g. "Zinc sulphate". */
  form: string | null;
  /** All names the matcher should recognise (lower-case, normalised). */
  aliases: string[];
  limitText: string | null;
  limits: Limit[];
  /** Restrictions found in the limit text, e.g. "Not recommended during pregnancy". */
  conditions: string[];
  /** The source marks this entry with an asterisk (e.g. enzymes in Schedule III Part B). */
  asterisk: boolean;
}

export interface RegulationDatabase {
  source: string;
  builtAt: string;
  entries: RegulationEntry[];
}

/** A quantity as written in a formulation. */
export interface Quantity {
  value: number;
  unit: Unit;
  raw: string;
}

export type ItemRole = 'ingredient' | 'additive';

/** One line of a formulation after parsing. */
export interface FormulationItem {
  id: string;
  role: ItemRole;
  /** Full text of the line (without bullet/quantity). */
  name: string;
  /** Text inside "(as ...)" or other brackets, used for matching. */
  qualifiers: string[];
  quantity: Quantity | null;
  /** Other quantities on the line, e.g. "(15 mcg)" after "600 IU". */
  altQuantities: Quantity[];
  /**
   * Whether `quantity` is of the nutrient itself (e.g. "Elemental Zinc (as Zinc Sulphate) 17 mg")
   * or of the compound that supplies it (e.g. "Zinc Sulphate Monohydrate 47 mg").
   */
  quantityBasis: 'nutrient' | 'compound' | 'unknown';
  /** powder / extract / ... if stated. */
  materialBasis: string | null;
  rawLine: string;
}

export type CheckStatus = 'pass' | 'review' | 'fail';

export interface CheckResult {
  /** Machine id of the rule, e.g. "permitted-list", "range", "rda-range". */
  rule: string;
  status: CheckStatus;
  message: string;
}

export interface MatchCandidate {
  entry: RegulationEntry;
  score: number;
  matchedAlias: string;
}

export interface IngredientAssessment {
  item: FormulationItem;
  match: MatchCandidate | null;
  alternatives: MatchCandidate[];
  /** Daily amount of the item as it is checked against the limit (after servings/day). */
  dailyAmount: Quantity | null;
  /** Daily amount of the nutrient (Schedule I), after salt → elemental conversion. */
  dailyNutrient: Quantity | null;
  /** %RDA per RDA reference group, when applicable. */
  rdaPercent: { group: string; percent: number; rda: Quantity; verified: boolean }[];
  checks: CheckResult[];
  status: CheckStatus;
  /** Text for the SOI "Quantity" column. */
  declaredQuantity: string;
}

export interface AdditiveReference {
  name: string;
  aliases: string[];
  insNo: string | null;
  functionalClass: string;
  /** True only once a regulatory reviewer has confirmed this row against the regulation text. */
  verified: boolean;
  notes?: string;
}

export interface AdditiveAssessment {
  item: FormulationItem;
  reference: AdditiveReference | null;
  checks: CheckResult[];
  status: CheckStatus;
}

export interface ProductContext {
  productName: string;
  categoryNo: string;
  targetGroup: string;
  productFormat: string;
  servingSize: string;
  /** Number of servings per day; the per-serving quantities are multiplied by this. */
  servingsPerDay: number;
}

export interface ComplianceReport {
  product: ProductContext;
  ingredients: IngredientAssessment[];
  additives: AdditiveAssessment[];
  /** Product-level findings (e.g. unknown target group, unverified reference data). */
  productChecks: CheckResult[];
  summary: {
    pass: number;
    review: number;
    fail: number;
    /** Share of rows that pass outright, 0–100. Computed, never estimated. */
    score: number;
    overall: CheckStatus;
  };
  regulationSource: string;
}
