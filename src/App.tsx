import React, { useState } from 'react';
import { AppSidebar, type Mode } from './components/AppSidebar';
import { CompanyLetterheadSection } from './components/CompanyLetterheadSection';
import { ProductDetailsSection } from './components/ProductDetailsSection';
import { IngredientsInputSection } from './components/IngredientsInputSection';
import { StatementPreviewSection } from './components/StatementPreviewSection';
import { RegulatoryComplianceSummary } from './components/RegulatoryComplianceSummary';
import { DatabaseBrowserModal } from './components/DatabaseBrowserModal';
import { SoiCheckSection } from './components/SoiCheckSection';
import { StartSection } from './components/StartSection';
import { useTheme } from './utils/theme';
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

  const [mode, setMode] = useState<Mode>('start');
  const [theme, toggleTheme] = useTheme();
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
    <div className="min-h-screen bg-slate-50 bg-[radial-gradient(60rem_30rem_at_70%_-10%,var(--color-brand-100),transparent)] text-slate-900 font-sans antialiased lg:flex selection:bg-brand-100">
      <AppSidebar mode={mode} onModeChange={setMode} onOpenDatabase={() => setIsDatabaseModalOpen(true)} theme={theme} onToggleTheme={toggleTheme} />

      <main className="flex-1 min-w-0 px-3 sm:px-8 lg:px-10 pt-5 sm:pt-8 pb-28 lg:pb-8">
        <div className="max-w-6xl mx-auto space-y-6">
          {mode === 'start' && (
            <StartSection
              onGenerate={() => {
                setMode('generate');
                window.scrollTo({ top: 0 });
              }}
              onCheck={() => {
                setMode('check');
                window.scrollTo({ top: 0 });
              }}
            />
          )}

          {mode !== 'start' && (
          <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                {mode === 'generate' ? 'Generate an SOI' : 'Check an existing SOI'}
              </h1>
              <p className="mt-1 text-sm text-slate-500 max-w-2xl">
                {mode === 'generate'
                  ? 'Fill in the three steps below: who makes the product, what the product is, and what goes into it. Then press "Generate". Not sure what to enter? Press "Load a sample" to see a filled-in example, or point at the ⓘ next to a word.'
                  : 'Upload your Statement of Ingredients and press "Check SOI". Every line is compared with the FSSAI regulations, and you get a plain answer: what is right, what is wrong, and how to fix it.'}
              </p>
            </div>
            {mode === 'generate' && (
              <button
                onClick={() => setIsPresetModalOpen(true)}
                className="shrink-0 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-sm"
              >
                <FileText className="w-4 h-4 text-slate-500" />
                Load a sample
              </button>
            )}
          </header>
          )}

          {errorMessage && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-900 px-4 py-3 rounded-lg flex items-start gap-3 text-sm">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <p className="flex-1">{errorMessage}</p>
              <button onClick={() => setErrorMessage(null)} className="text-red-500 hover:text-red-800" aria-label="Dismiss">
                ×
              </button>
            </div>
          )}

          {mode === 'check' && <SoiCheckSection customDb={customDb} onOpenInGenerator={handleOpenInGenerator} />}

          {mode === 'generate' && (
            <>
              <CompanyLetterheadSection
                companyInfo={companyInfo}
                onChange={setCompanyInfo}
                onAutoParse={handleAutoParseLetterhead}
                isLoading={isLoading}
              />
              <ProductDetailsSection productDetails={productDetails} onChange={setProductDetails} />
              <IngredientsInputSection
                rawIngredientsText={rawIngredientsText}
                onChangeText={setRawIngredientsText}
                onGenerateStatement={handleGenerateStatement}
                onCustomDatabaseUploaded={setCustomDb}
                isLoading={isLoading}
                onLoadPreset={handleLoadPreset}
              />
              {statementData && (
                <div id="soi-output-section" className="space-y-6 pt-2 scroll-mt-6">
                  <StatementPreviewSection statementData={statementData} onUpdateStatement={setStatementData} />
                  <RegulatoryComplianceSummary statementData={statementData} />
                </div>
              )}
            </>
          )}

          <footer className="pt-6 pb-2 text-xs text-slate-400 border-t border-slate-200">
            Reference: Food Safety and Standards (Health Supplements, Nutraceuticals, FSDU, FSMP, Prebiotic and Probiotic)
            Regulations, 2022; FSS (Food Products Standards and Food Additives) Regulations, 2011, as amended.
          </footer>
        </div>
      </main>

      {/* Preset Formulations Selector Modal */}
      {isPresetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-base text-slate-900 flex items-center space-x-2">
                <FileText className="w-5 h-5 text-brand-600" />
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
                  className="p-4 rounded-xl border border-slate-200 hover:border-brand-500 hover:bg-brand-50/50 text-left transition group"
                >
                  <div className="flex justify-between items-start">
                    <h4 className="font-bold text-xs text-slate-900 group-hover:text-brand-950">
                      {preset.name}
                    </h4>
                    <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded group-hover:bg-brand-100">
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

    </div>
  );
}
