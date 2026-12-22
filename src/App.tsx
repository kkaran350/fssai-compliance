import React, { useState } from 'react';
import { HeaderNavbar } from './components/HeaderNavbar';
import { CompanyLetterheadSection } from './components/CompanyLetterheadSection';
import { ProductDetailsSection } from './components/ProductDetailsSection';
import { IngredientsInputSection } from './components/IngredientsInputSection';
import { StatementPreviewSection } from './components/StatementPreviewSection';
import { RegulatoryComplianceSummary } from './components/RegulatoryComplianceSummary';
import { DatabaseBrowserModal } from './components/DatabaseBrowserModal';
import { SoiCheckSection } from './components/SoiCheckSection';
import { PRESET_FORMULATIONS } from './data/presets';
import {
  CompanyLetterhead,
  ProductDetails,
  StatementData,
} from './types';
import type { RegulationDatabase } from './compliance';
import {
  Sparkles,
  FileText,
  CheckCircle2,
  AlertCircle,
  Database,
  ArrowRight,
  ChevronRight,
  Building,
  Package,
  ListFilter
} from 'lucide-react';

export default function App() {
  const [companyInfo, setCompanyInfo] = useState<CompanyLetterhead>({
    companyName: 'Apex Healthcare & Nutraceuticals Pvt. Ltd.',
    address: 'Plot No. 128, Phase-II, GIDC Industrial Estate, Gandhinagar - 382016, Gujarat, India',
    phone: '+91 79 2321 4567',
    email: 'regulatory@apexnutra.com',
    website: 'www.apexnutra.com',
    fssaiLicenseNo: '10020011000123',
    gstin: '24AAACA123411Z5',
    logoDescription: 'Apex Nutra ISO 22000 Crest',
  });

  const [productDetails, setProductDetails] = useState<ProductDetails>({
    productName: 'NutraShield Daily Gold Multivitamin & Minerals Capsule',
    categoryNo: '13.6',
    targetGroup: 'Adults (Men & Women)',
    targetPhysiologicalCondition: 'General Health, Immunity & Daily Vitality',
    productFormat: 'HPMC Vegetable Capsule',
    servingSize: '1 Capsule daily after meal',
  });

  const [rawIngredientsText, setRawIngredientsText] = useState<string>(
    PRESET_FORMULATIONS.multivitamin.rawIngredientsText
  );

  const [customDb, setCustomDb] = useState<RegulationDatabase | null>(null);
  const [statementData, setStatementData] = useState<StatementData | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [mode, setMode] = useState<'generate' | 'check'>('generate');
  const [isDatabaseModalOpen, setIsDatabaseModalOpen] = useState(false);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);

  // Auto-parse letterhead image or text via Gemini (the only AI step; compliance checks are rule-based)
  const handleAutoParseLetterhead = async (
    text?: string,
    imageBase64?: string,
    mimeType?: string
  ) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const res = await fetch('/api/parse-letterhead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          letterheadText: text,
          letterheadImageBase64: imageBase64,
          mimeType,
        }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        setCompanyInfo((prev) => ({
          ...prev,
          ...json.data,
        }));
      } else {
        setErrorMessage(json.error || 'Failed to extract letterhead details.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error communicating with server.');
    } finally {
      setIsLoading(false);
    }
  };

  // Generate Statement of Ingredients (SOI) via server API
  const handleGenerateStatement = async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const res = await fetch('/api/validate-soi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyInfo,
          productDetails,
          rawIngredientsText,
          regulationDb: customDb ?? undefined,
        }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        setStatementData(json.data);

        // Scroll smoothly to output
        setTimeout(() => {
          const el = document.getElementById('soi-output-section');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
          }
        }, 150);
      } else {
        setErrorMessage(json.error || 'Failed to generate Statement of Ingredients.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Server network error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadPreset = (presetKey: string) => {
    const preset = PRESET_FORMULATIONS[presetKey];
    if (preset) {
      setCompanyInfo(preset.company);
      setProductDetails(preset.product);
      setRawIngredientsText(preset.rawIngredientsText);
      setIsPresetModalOpen(false);
    }
  };

  // From "Check an SOI": load the checked product and its rows into the generator.
  const handleOpenInGenerator = (product: ProductDetails, formulation: string) => {
    setProductDetails(product);
    setRawIngredientsText(formulation);
    setStatementData(null);
    setMode('generate');
    setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 50);
  };

  const handleInsertIngredientFromDB = (text: string) => {
    setRawIngredientsText((prev) => `${prev}\n${text}`);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans antialiased flex flex-col selection:bg-emerald-200">
      <HeaderNavbar
        onOpenDatabase={() => setIsDatabaseModalOpen(true)}
        onOpenSamples={() => setIsPresetModalOpen(true)}
      />

      {/* Main Workflow Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white rounded-2xl p-6 shadow-xl border border-slate-700/60 relative overflow-hidden">
          <div className="absolute right-0 top-0 -mt-10 -mr-10 opacity-10 pointer-events-none">
            <Sparkles className="w-96 h-96 text-emerald-400" />
          </div>

          <div className="relative z-10 max-w-3xl space-y-3">
            <div className="flex items-center space-x-2">
              <span className="bg-emerald-500/20 text-emerald-300 text-xs px-2.5 py-1 rounded-full font-bold tracking-wide uppercase border border-emerald-500/30 flex items-center space-x-1">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                <span>FSSAI License Compliance Engine</span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
              Statement of Ingredients & Additives (SOI) Generator
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Automate your FSSAI license document creation. Input letterhead details, product specifications, and raw formulation lists to check every line against the FSSAI Nutraceutical regulation workbook (<strong>NUtra Regulation Data base.xlsx</strong>). Each result cites the schedule entry it came from, and anything the rules cannot settle is marked for review.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300">
              <span className="flex items-center space-x-1 bg-slate-800/80 px-2.5 py-1 rounded border border-slate-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Schedules I–IV (928 entries)</span>
              </span>

              <span className="flex items-center space-x-1 bg-slate-800/80 px-2.5 py-1 rounded border border-slate-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>% RDA with elemental conversion</span>
              </span>

              <span className="flex items-center space-x-1 bg-slate-800/80 px-2.5 py-1 rounded border border-slate-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Rule-based, with citations</span>
              </span>
            </div>
          </div>
        </div>

        {/* Global Error Banner */}
        {errorMessage && (
          <div className="bg-red-50 border border-red-200 text-red-900 px-5 py-4 rounded-xl flex items-start space-x-3 text-xs shadow-sm">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <strong className="font-bold">Execution Notice:</strong>
              <p className="mt-0.5 text-red-800">{errorMessage}</p>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-red-500 hover:text-red-800 font-bold text-sm"
            >
              ×
            </button>
          </div>
        )}

        {/* Mode switch */}
        <div className="flex gap-2" role="tablist">
          {([
            ['generate', 'Generate an SOI', Sparkles],
            ['check', 'Check an existing SOI', FileText],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              role="tab"
              aria-selected={mode === key}
              onClick={() => setMode(key)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold border flex items-center gap-2 transition ${
                mode === key ? 'bg-slate-900 text-white border-slate-900 shadow' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {mode === 'check' && <SoiCheckSection customDb={customDb} onOpenInGenerator={handleOpenInGenerator} />}

        {mode === 'generate' && (<>
        {/* Step 1: Company Letterhead */}
        <CompanyLetterheadSection
          companyInfo={companyInfo}
          onChange={setCompanyInfo}
          onAutoParse={handleAutoParseLetterhead}
          isLoading={isLoading}
        />

        {/* Step 2: Product Details */}
        <ProductDetailsSection
          productDetails={productDetails}
          onChange={setProductDetails}
        />

        {/* Step 3: Raw Ingredients Input */}
        <IngredientsInputSection
          rawIngredientsText={rawIngredientsText}
          onChangeText={setRawIngredientsText}
          onGenerateStatement={handleGenerateStatement}
          onCustomDatabaseUploaded={setCustomDb}
          isLoading={isLoading}
          onLoadPreset={handleLoadPreset}
        />

        {/* Output Statement Preview */}
        {statementData && (
          <div id="soi-output-section" className="space-y-8 pt-4">
            <StatementPreviewSection
              statementData={statementData}
              onUpdateStatement={setStatementData}
            />

            <RegulatoryComplianceSummary statementData={statementData} />
          </div>
        )}
        </>)}
      </main>

      {/* Preset Formulations Selector Modal */}
      {isPresetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-base text-slate-900 flex items-center space-x-2">
                <FileText className="w-5 h-5 text-emerald-600" />
                <span>Load Sample FSSAI Formulations</span>
              </h3>
              <button
                onClick={() => setIsPresetModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 font-bold text-lg"
              >
                ×
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Select a pre-built standard formulation template to instantly populate Letterhead, Product Specifications, and Raw Ingredients lists:
            </p>

            <div className="grid grid-cols-1 gap-3 pt-2">
              {Object.entries(PRESET_FORMULATIONS).map(([key, preset]) => (
                <button
                  key={key}
                  onClick={() => handleLoadPreset(key)}
                  className="p-4 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 text-left transition group"
                >
                  <div className="flex justify-between items-start">
                    <h4 className="font-bold text-xs text-slate-900 group-hover:text-emerald-950">
                      {preset.name}
                    </h4>
                    <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded group-hover:bg-emerald-100">
                      Cat {preset.product.categoryNo}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{preset.description}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Reference Database Inspector Modal */}
      <DatabaseBrowserModal
        isOpen={isDatabaseModalOpen}
        onClose={() => setIsDatabaseModalOpen(false)}
        customDb={customDb}
        onInsertIngredient={handleInsertIngredientFromDB}
      />

      {/* Simple Footer */}
      <footer className="bg-slate-900 text-slate-400 text-xs border-t border-slate-800 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-2">
          <p>
            FSSAI Regulatory Compliance Assistant — Statement of Ingredients (SOI) Document Generator
          </p>
          <p className="text-[11px] text-slate-500">
            Reference Database: Food Safety and Standards (Health Supplements, Nutraceuticals, FSDU, FSMP, Prebiotics & Probiotics) Regulations, 2022 / 2024.
          </p>
        </div>
      </footer>
    </div>
  );
}
