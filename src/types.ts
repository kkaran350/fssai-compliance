/**
 * Types for FSSAI Statement of Ingredients (SOI) Compliance Assistant
 */

export interface CompanyLetterhead {
  companyName: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  fssaiLicenseNo?: string;
  gstin?: string;
  cin?: string;
  logoDescription?: string;
  logoUrl?: string; // base64 or photo URL
  rawText?: string;
}

export interface ProductDetails {
  productName: string;
  categoryNo: string;
  targetGroup: string;
  targetPhysiologicalCondition: string;
  productFormat: string;
  servingSize: string;
}

export interface IngredientValidationItem {
  id: string;
  ingredientName: string;
  schedule: string;
  quantityUsed: string; // e.g. "15 mg", "500 mg (100% RDA)"
  percentageRda?: string; // e.g. "100%", "50%"
  purityCriteria: string; // e.g. "As per IP", "Food Grade >= 98%"
  isVerified: boolean;
  notes?: string;
  manualVerificationReason?: string;
}

export interface AdditiveValidationItem {
  id: string;
  additiveName: string;
  schedule: string; // e.g. "Schedule VF" or "Food Additive Schedule"
  insNo: string; // e.g. "INS 460(i)"
  permittedLevel: string; // e.g. "GMP", "100 mg/kg"
  isVerified: boolean;
  notes?: string;
  manualVerificationReason?: string;
}

export interface StatementData {
  company: CompanyLetterhead;
  product: ProductDetails;
  ingredients: IngredientValidationItem[];
  additives: AdditiveValidationItem[];
  generatedMarkdown: string;
  generatedDate: string;
  complianceScore?: number;
  warnings?: string[];
}

export interface NutraDatabaseEntry {
  category: 'Ingredient' | 'Additive';
  name: string;
  synonyms?: string[];
  schedule: string;
  insNo?: string;
  purityCriteria?: string;
  permittedLevel?: string;
  adultRdaICMR2020?: string;
  unit?: string;
  fssaiMaxLimit?: string;
  notes?: string;
}

export interface ProcessRequestPayload {
  letterheadText?: string;
  letterheadImageBase64?: string;
  productDetails: ProductDetails;
  companyInfo?: CompanyLetterhead;
  rawIngredientsText: string;
  customDatabaseEntries?: NutraDatabaseEntry[];
}
