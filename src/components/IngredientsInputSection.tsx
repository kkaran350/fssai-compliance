import React, { useState } from 'react';
import {
  ListFilter,
  Sparkles,
  FileSpreadsheet,
  Upload,
  Zap,
  CheckCircle2,
  Database
} from 'lucide-react';
import { parseUploadedRegulationWorkbook } from '../utils/excelGenerator';
import type { RegulationDatabase } from '../compliance';

interface IngredientsInputSectionProps {
  rawIngredientsText: string;
  onChangeText: (val: string) => void;
  onGenerateStatement: () => void;
  onCustomDatabaseUploaded: (db: RegulationDatabase) => void;
  isLoading: boolean;
  onLoadPreset: (presetKey: string) => void;
}

export const IngredientsInputSection: React.FC<IngredientsInputSectionProps> = ({
  rawIngredientsText,
  onChangeText,
  onGenerateStatement,
  onCustomDatabaseUploaded,
  isLoading,
  onLoadPreset,
}) => {
  const [excelFileName, setExcelFileName] = useState<string | null>(null);
  const [excelItemCount, setExcelItemCount] = useState<number | null>(null);
  const [excelError, setExcelError] = useState<string | null>(null);

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        setExcelError(null);
        setExcelFileName(file.name);
        const db = await parseUploadedRegulationWorkbook(file);
        setExcelItemCount(db.entries.length);
        onCustomDatabaseUploaded(db);
      } catch (err: any) {
        setExcelFileName(null);
        setExcelError(`Could not read this workbook: ${err?.message ?? 'unknown error'}. It must have the same sheets and columns as the NUtra Regulation Data base workbook.`);
        console.error(err);
      }
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.10)] border border-slate-200/80 overflow-hidden">
      <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-brand-50 text-brand-700 ring-1 ring-brand-100 rounded-lg">
            <ListFilter className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-800">
              3. Ingredients and additives
            </h2>
            <p className="text-xs text-slate-500">
              Everything that goes into one serving, with its amount. List additives (colours, preservatives, sweeteners…) too.
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center space-x-2">
          <label className="cursor-pointer bg-brand-50 hover:bg-brand-100 text-brand-800 border border-brand-300 text-xs font-medium px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition">
            <FileSpreadsheet className="w-4 h-4 text-brand-600" />
            <span className="hidden sm:inline">Use an updated regulation workbook (.xlsx)</span>
            <input
              type="file"
              accept=".xlsx, .xls"
              className="hidden"
              onChange={handleExcelUpload}
            />
          </label>
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-4">
        {excelFileName && (
          <div className="p-3 bg-brand-50 border border-brand-200 rounded-lg flex items-center justify-between text-xs text-brand-900">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-brand-600 shrink-0" />
              <span>
                Checking against uploaded workbook: <strong>{excelFileName}</strong> ({excelItemCount} entries)
              </span>
            </div>
            <span className="text-[10px] bg-brand-200/60 px-2 py-0.5 rounded font-mono text-brand-800">
              Active Reference DB
            </span>
          </div>
        )}

        {excelError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
            {excelError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <label className="block text-xs font-semibold text-slate-700">
            Ingredient list, one per line with the amount per serving <span className="text-red-500">*</span>
          </label>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
            <span>Examples:</span>
            <button
              type="button"
              onClick={() => onLoadPreset('multivitamin')}
              className="text-brand-600 hover:underline font-medium"
            >
              Multivitamin Capsule
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => onLoadPreset('joint')}
              className="text-brand-600 hover:underline font-medium"
            >
              Joint Health Tablet
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => onLoadPreset('ashwagandha')}
              className="text-brand-600 hover:underline font-medium"
            >
              Immunity Effervescent
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => onLoadPreset('probiotic')}
              className="text-brand-600 hover:underline font-medium hidden md:inline"
            >
              Probiotic Sachet
            </button>
          </div>
        </div>

        <textarea
          rows={10}
          value={rawIngredientsText}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder={`Paste your raw recipe or ingredient list here. Both ingredients and additives can be listed together.

Example Raw Input:
Active Ingredients:
- Vitamin C (L-Ascorbic Acid) - 80 mg
- Vitamin D3 (Cholecalciferol) - 600 IU (15 mcg)
- Elemental Zinc (as Zinc Gluconate) - 17 mg
- Vitamin B12 (Cyanocobalamin) - 2.2 mcg
- Ashwagandha Extract (Withania somnifera) 5% Withanolides - 250 mg
- Curcuminoids 95% (Curcuma longa extract) - 100 mg

Additives / Excipients:
- Microcrystalline Cellulose (MCC)
- Colloidal Silicon Dioxide
- Magnesium Stearate
- Hydroxypropyl Methylcellulose (HPMC Capsule Shell)
- Titanium Dioxide`}
          className="w-full text-xs font-mono p-4 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 bg-slate-50/50 leading-relaxed"
        />

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-500 flex items-center space-x-2">
            <Zap className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              Write one ingredient per line, like "Vitamin C 40 mg" or "Citric acid (INS 330) 50 mg". Each line is checked against the FSSAI lists of allowed ingredients and additives.
            </span>
          </div>

          <button
            type="button"
            onClick={onGenerateStatement}
            disabled={isLoading || !rawIngredientsText.trim()}
            className="w-full sm:w-auto px-6 py-3 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-md hover:shadow-lg flex items-center justify-center space-x-2 transition transform active:scale-95"
          >
            <Sparkles className="w-4 h-4 text-brand-200" />
            <span>
              {isLoading
                ? 'Validating & Generating SOI...'
                : 'Generate Statement of Ingredients (SOI)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
