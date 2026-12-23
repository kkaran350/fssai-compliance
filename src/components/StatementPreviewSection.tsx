import React, { useState } from 'react';
import {
  FileText,
  Copy,
  Printer,
  Download,
  Check,
  AlertTriangle,
  Code,
  Edit3,
  Eye,
  Plus,
  Trash2,
  HelpCircle,
  FileSpreadsheet,
  ShieldCheck
} from 'lucide-react';
import { downloadSoiWord } from '../utils/soiWord';
import * as XLSX from 'xlsx';
import { buildStatementMarkdown, MANUAL, PURITY_PLACEHOLDER } from '../compliance/statement';
import {
  StatementData,
  IngredientValidationItem,
  AdditiveValidationItem
} from '../types';

interface StatementPreviewSectionProps {
  statementData: StatementData;
  onUpdateStatement: (updated: StatementData) => void;
}

const statusLabel = (status: 'pass' | 'review' | 'fail' | undefined, verified: boolean) =>
  status === 'fail' ? 'Fail' : status === 'review' ? 'Needs review' : status === 'pass' ? 'Pass' : verified ? 'Pass' : 'Needs review';

const isPlaceholder = (v: string | undefined) => !v || v.trim().startsWith('[');

/** Phone layout of an SOI table: one card per row, numbered, with the columns as labelled lines. */
function SoiCards({ items }: { items: { name: string; attention: boolean; fields: [string, string][] }[] }) {
  return (
    <ol className="sm:hidden print:hidden space-y-2.5" data-testid="soi-cards">
      {items.map((it, i) => (
        <li key={i} className={`rounded-xl border p-3.5 ${it.attention ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200 bg-white'}`}>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 shrink-0 w-6 h-6 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-sm text-slate-900">{it.name}</div>
              <dl className="mt-2 space-y-1.5 text-xs">
                {it.fields.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[11px] uppercase tracking-wide text-slate-400">{label}</dt>
                    <dd className="text-slate-800">
                      {isPlaceholder(value) ? (
                        <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded border border-amber-300 font-medium">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          {value}
                        </span>
                      ) : (
                        value || '-'
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Labelled download actions: Word (editable), PDF (through the print dialog), Excel, copy as text. */
function DownloadButtons(p: { onWord: () => void; onPdf: () => void; onExcel: () => void; onCopy: () => void; copied: boolean; busy: boolean }) {
  const secondary = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition';
  return (
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
      <button onClick={p.onWord} disabled={p.busy} className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-semibold rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-sm transition disabled:opacity-60" data-testid="download-word">
        <Download className="w-4 h-4" /> {p.busy ? 'Preparing…' : 'Download Word'}
      </button>
      <button onClick={p.onPdf} className={secondary} title="Opens the print window: choose 'Save as PDF' as the printer" data-testid="download-pdf">
        <Printer className="w-4 h-4" /> PDF / Print
      </button>
      <button onClick={p.onExcel} className={secondary} data-testid="download-excel">
        <FileSpreadsheet className="w-4 h-4" /> Excel
      </button>
      <button onClick={p.onCopy} className={secondary} title="Copy the SOI as text">
        {p.copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />} {p.copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export const StatementPreviewSection: React.FC<StatementPreviewSectionProps> = ({
  statementData,
  onUpdateStatement,
}) => {
  const [activeTab, setActiveTab] = useState<'rendered' | 'markdown' | 'editor'>('rendered');
  const [copied, setCopied] = useState(false);

  const { company, product, ingredients, additives, generatedMarkdown } = statementData;

  const handleCopyMarkdown = () => {
    navigator.clipboard.writeText(generatedMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const [wordBusy, setWordBusy] = useState(false);
  const handleWord = async () => {
    setWordBusy(true);
    try {
      await downloadSoiWord(statementData);
    } finally {
      setWordBusy(false);
    }
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Product & Letterhead Info
    const metaRows = [
      ['STATEMENT OF INGREDIENTS & ADDITIVES (FSSAI LICENSE APPLICATION)'],
      ['Generated Date:', statementData.generatedDate],
      [''],
      ['COMPANY DETAILS'],
      ['Company Name:', company.companyName || ''],
      ['Address:', company.address || ''],
      ['Phone:', company.phone || ''],
      ['Email:', company.email || ''],
      ['FSSAI Lic. No.:', company.fssaiLicenseNo || ''],
      ['GSTIN:', company.gstin || ''],
      [''],
      ['PRODUCT SPECIFICATIONS'],
      ['Food Product Name:', product.productName || ''],
      ['Food Category No.:', product.categoryNo || ''],
      ['Target Group:', product.targetGroup || ''],
      ['Target Physiological Condition:', product.targetPhysiologicalCondition || ''],
      ['Product Format:', product.productFormat || ''],
      ['Recommended Serving Size:', product.servingSize || ''],
    ];
    const wsMeta = XLSX.utils.aoa_to_sheet(metaRows);
    XLSX.utils.book_append_sheet(wb, wsMeta, 'Product Info');

    // Sheet 2: Ingredients
    const ingRows = ingredients.map((ing, idx) => ({
      'S. No.': idx + 1,
      'Ingredients': ing.ingredientName,
      'Schedule under Nutraceutical Regulations in which the ingredient is permitted for use': ing.schedule,
      'Quantity of ingredient used in the product (In case Micronutrients percentage of RDA to be declared)': ing.quantityUsed,
      'Purity Criteria adopted': ing.purityCriteria,
      'Compliance Status': statusLabel(ing.status, ing.isVerified),
      'Reasons / Actions': ing.manualVerificationReason ?? '',
    }));
    const wsIng = XLSX.utils.json_to_sheet(ingRows);
    XLSX.utils.book_append_sheet(wb, wsIng, 'Ingredients');

    // Sheet 3: Additives
    const addRows = additives.map((add, idx) => ({
      'S. No.': idx + 1,
      'Name of the Food Additives or Group': add.additiveName,
      'Schedule under Nutraceutical Regulations in which the ingredient is permitted for use': add.schedule,
      'INS No.': add.insNo,
      'Permitted levels/ Limit per day': add.permittedLevel,
      'Compliance Status': statusLabel(add.status, add.isVerified),
      'Reasons / Actions': add.manualVerificationReason ?? '',
    }));
    const wsAdd = XLSX.utils.json_to_sheet(addRows);
    XLSX.utils.book_append_sheet(wb, wsAdd, 'Additives');

    XLSX.writeFile(wb, `Statement_of_Ingredients_${product.productName.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`);
  };

  // Inline Editor Handlers
  const handleIngredientChange = (index: number, field: keyof IngredientValidationItem, value: any) => {
    const updatedIngredients = [...ingredients];
    updatedIngredients[index] = {
      ...updatedIngredients[index],
      [field]: value,
    };
    rebuildStatementData(updatedIngredients, additives);
  };

  const handleAdditiveChange = (index: number, field: keyof AdditiveValidationItem, value: any) => {
    const updatedAdditives = [...additives];
    updatedAdditives[index] = {
      ...updatedAdditives[index],
      [field]: value,
    };
    rebuildStatementData(ingredients, updatedAdditives);
  };

  const handleAddIngredient = () => {
    const newIng: IngredientValidationItem = {
      id: `ing-${Date.now()}`,
      ingredientName: 'New Ingredient',
      schedule: MANUAL,
      quantityUsed: '[Quantity / % RDA]',
      purityCriteria: PURITY_PLACEHOLDER,
      isVerified: false,
      status: 'review',
      manualVerificationReason: 'Added by hand: not checked by the compliance engine. Add it to the formulation and regenerate to check it.',
    };
    rebuildStatementData([...ingredients, newIng], additives);
  };

  const handleRemoveIngredient = (index: number) => {
    const updated = ingredients.filter((_, i) => i !== index);
    rebuildStatementData(updated, additives);
  };

  const handleAddAdditive = () => {
    const newAdd: AdditiveValidationItem = {
      id: `add-${Date.now()}`,
      additiveName: 'New Food Additive',
      schedule: MANUAL,
      insNo: MANUAL,
      permittedLevel: MANUAL,
      isVerified: false,
      status: 'review',
      manualVerificationReason: 'Added by hand: not checked.',
    };
    rebuildStatementData(ingredients, [...additives, newAdd]);
  };

  const handleRemoveAdditive = (index: number) => {
    const updated = additives.filter((_, i) => i !== index);
    rebuildStatementData(ingredients, updated);
  };

  const rebuildStatementData = (
    newIngredients: IngredientValidationItem[],
    newAdditives: AdditiveValidationItem[]
  ) => {
    const markdown = buildStatementMarkdown(company, product, newIngredients, newAdditives);

    onUpdateStatement({
      ...statementData,
      ingredients: newIngredients,
      additives: newAdditives,
      generatedMarkdown: markdown,
    });
  };

  /** Lines of the recipe that break a rule; the SOI document itself does not show them. */
  const recipeFails = statementData.compliance?.summary.fail ?? 0;

  const unverifiedCount =
    ingredients.filter((i) => !i.isVerified || isPlaceholder(i.purityCriteria)).length +
    additives.filter((a) => !a.isVerified || isPlaceholder(a.insNo)).length;

  return (
    <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden print:shadow-none print:border-none">
      {/* Header Bar */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-start gap-3">
          <div className="hidden sm:block p-2 bg-brand-50 text-brand-700 ring-1 ring-brand-100 rounded-lg">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Your Statement of Ingredients
              </h2>
              {unverifiedCount > 0 ? (
                <span className="bg-amber-50 text-amber-800 text-xs px-2 py-0.5 rounded font-medium border border-amber-200 flex items-center space-x-1">
                  <AlertTriangle className="w-3 h-3" />
                  <span>{unverifiedCount} {unverifiedCount === 1 ? 'detail' : 'details'} to fill in or check</span>
                </span>
              ) : (
                <span className="bg-green-50 text-green-800 text-xs px-2 py-0.5 rounded font-medium border border-green-200 flex items-center space-x-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>FSSAI Compliant Structure</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Your SOI, ready to print or download. Yellow boxes are details only you can fill in, such as the quality standard (IP, BP, USP…) your supplier's ingredient meets: open "Table Editor" to fill them.
            </p>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="w-full lg:w-auto flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="grid grid-cols-3 sm:flex bg-slate-100 p-1 rounded-lg text-xs font-medium text-slate-600">
            <button
              onClick={() => setActiveTab('rendered')}
              className={`px-2 sm:px-3 py-1.5 rounded-md transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'rendered'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Document<span className="hidden sm:inline"> View</span></span>
            </button>

            <button
              onClick={() => setActiveTab('editor')}
              className={`px-2 sm:px-3 py-1.5 rounded-md transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'editor'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'hover:text-slate-900'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span><span className="hidden sm:inline">Table </span>Editor</span>
            </button>

            <button
              onClick={() => setActiveTab('markdown')}
              className={`px-2 sm:px-3 py-1.5 rounded-md transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                activeTab === 'markdown'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'hover:text-slate-900'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              <span><span className="hidden sm:inline">Raw </span>Markdown</span>
            </button>
          </div>

          <DownloadButtons onWord={handleWord} onPdf={handlePrint} onExcel={handleExportExcel} onCopy={handleCopyMarkdown} copied={copied} busy={wordBusy} />
        </div>
      </div>

      {/* Main Document Content */}
      <div className="p-4 sm:p-8 max-w-5xl mx-auto bg-white text-slate-900 leading-relaxed min-h-[600px] print:p-0">
        {activeTab === 'markdown' && (
          <div className="relative">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-mono text-slate-500">
                Exact Markdown Statement Code (Step 3 Output Format)
              </span>
              <button
                onClick={handleCopyMarkdown}
                className="text-xs text-brand-600 font-medium hover:underline flex items-center space-x-1"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied!' : 'Copy Markdown'}</span>
              </button>
            </div>
            <textarea
              readOnly
              rows={24}
              value={generatedMarkdown}
              className="w-full text-xs font-mono p-4 bg-slate-950 text-slate-100 rounded-xl leading-relaxed selection:bg-brand-800"
            />
          </div>
        )}

        {activeTab === 'rendered' && (
          <div className="space-y-6">
            {/* Letterhead Header Simulation */}
            <div className="border-b-2 border-slate-900 pb-4 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
                  {company.companyName || '[Company Name]'}
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl whitespace-pre-line">
                  {company.address || '[Company Registered Address]'}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 mt-2 font-mono">
                  {company.phone && <span>Ph: {company.phone}</span>}
                  {company.email && <span>Email: {company.email}</span>}
                  {company.fssaiLicenseNo && (
                    <span className="font-semibold text-slate-800">
                      FSSAI Lic No: {company.fssaiLicenseNo}
                    </span>
                  )}
                  {company.gstin && <span>GSTIN: {company.gstin}</span>}
                </div>
              </div>

              {company.logoUrl ? (
                <img
                  src={company.logoUrl}
                  alt="Company Logo"
                  className="h-16 w-auto object-contain max-w-[160px]"
                />
              ) : (
                <div className="hidden sm:flex flex-col items-end text-right">
                  <span className="text-[10px] text-slate-400 font-mono">
                    Ref: FSSAI-SOI-{new Date().getFullYear()}
                  </span>
                  <span className="text-xs text-slate-500 font-medium mt-1">
                    Date: {statementData.generatedDate}
                  </span>
                </div>
              )}
            </div>

            {/* Document Title */}
            <div className="text-center my-6">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight underline underline-offset-8 decoration-brand-600">
                Statement of Ingredients & Additives
              </h1>
              <p className="text-xs text-slate-500 mt-2">
                (Submitted for FSSAI Licensing / Registration Application under Food Safety & Standards Act)
              </p>
            </div>

            {/* Product Specifications Grid */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                <div>
                  <strong className="text-slate-900">Name of the Food Product:</strong>{' '}
                  <span className="text-slate-800 font-semibold">{product.productName || '[Insert Name]'}</span>
                </div>

                <div>
                  <strong className="text-slate-900">Food Category No.:</strong>{' '}
                  <span className="text-slate-800 font-mono">{product.categoryNo || '[Insert Category No.]'}</span>
                </div>

                <div>
                  <strong className="text-slate-900">Target Group:</strong>{' '}
                  <span className="text-slate-800">{product.targetGroup || '[Insert Target Group]'}</span>
                </div>

                <div>
                  <strong className="text-slate-900">Target Physiological Condition:</strong>{' '}
                  <span className="text-slate-800">{product.targetPhysiologicalCondition || '[Insert Condition]'}</span>
                </div>

                <div>
                  <strong className="text-slate-900">Product Format:</strong>{' '}
                  <span className="text-slate-800">{product.productFormat || '[Insert Format]'}</span>
                </div>

                <div>
                  <strong className="text-slate-900">Recommended serving Size:</strong>{' '}
                  <span className="text-slate-800 font-medium">{product.servingSize || '[Insert Serving Size]'}</span>
                </div>
              </div>
            </div>

            {/* Table 1: Ingredients */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center justify-between border-b border-slate-200 pb-1">
                <span>Ingredients:</span>
                <span className="text-xs font-normal text-slate-500">
                  Total Active Items: {ingredients.length}
                </span>
              </h3>

              <SoiCards
                items={ingredients.map((x) => ({
                  name: x.ingredientName,
                  attention: !x.isVerified || isPlaceholder(x.purityCriteria) || isPlaceholder(x.schedule),
                  fields: [
                    ['Permitted under', x.schedule],
                    ['Quantity used', x.quantityUsed],
                    ['Purity criteria', x.purityCriteria],
                  ],
                }))}
              />
              <div className="hidden sm:block print:block overflow-x-auto border border-slate-300 rounded-lg shadow-sm">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                      <th className="py-2.5 px-3 font-bold border-r border-slate-300 w-12 text-center">
                        S. No.
                      </th>
                      <th className="py-2.5 px-3 font-bold border-r border-slate-300 min-w-[180px]">
                        Ingredients
                      </th>
                      <th className="py-2.5 px-3 font-bold border-r border-slate-300 min-w-[200px]">
                        Schedule under Nutraceutical Regulations in which the ingredient is permitted for use
                      </th>
                      <th className="py-2.5 px-3 font-bold border-r border-slate-300 min-w-[180px]">
                        Quantity of ingredient used in the product (In case Micronutrients percentage of RDA to be declared)
                      </th>
                      <th className="py-2.5 px-3 font-bold min-w-[160px]">
                        Purity Criteria adopted
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-800">
                    {ingredients.map((ing, idx) => {
                      const isManual =
                        !ing.isVerified ||
                        isPlaceholder(ing.purityCriteria) ||
                        isPlaceholder(ing.schedule);

                      return (
                        <tr
                          key={ing.id || idx}
                          className={isManual ? 'bg-amber-50/60 hover:bg-amber-100/50' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-medium">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-900">
                            {ing.ingredientName}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-200">
                            {isPlaceholder(ing.schedule) ? (
                              <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>{ing.schedule}</span>
                              </span>
                            ) : (
                              ing.schedule
                            )}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-200 font-medium">
                            {ing.quantityUsed}
                          </td>
                          <td className="py-2.5 px-3">
                            {isPlaceholder(ing.purityCriteria) ? (
                              <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>{ing.purityCriteria}</span>
                              </span>
                            ) : (
                              ing.purityCriteria
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 2: Additives */}
            <div className="space-y-3 pt-2">
              <h3 className="text-base font-bold text-slate-900 flex items-center justify-between border-b border-slate-200 pb-1">
                <span>Additives:</span>
                <span className="text-xs font-normal text-slate-500">
                  Total Additives: {additives.length}
                </span>
              </h3>

              <SoiCards
                items={additives.map((x) => ({
                  name: x.additiveName,
                  attention: !x.isVerified || isPlaceholder(x.insNo) || isPlaceholder(x.schedule) || isPlaceholder(x.permittedLevel),
                  fields: [
                    ['Permitted under', x.schedule],
                    ['INS No.', x.insNo],
                    ['Permitted level / day', x.permittedLevel],
                  ],
                }))}
              />
              <div className="hidden sm:block print:block overflow-x-auto border border-slate-300 rounded-lg shadow-sm">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                      <th className="py-2.5 px-3 font-bold border-r border-slate-300 w-12 text-center">
                        S. No.
                      </th>
                      <th className="py-2.5 px-3 font-bold border-r border-slate-300 min-w-[180px]">
                        Name of the Food Additives or Group
                      </th>
                      <th className="py-2.5 px-3 font-bold border-r border-slate-300 min-w-[200px]">
                        Schedule under Nutraceutical Regulations in which the ingredient is permitted for use
                      </th>
                      <th className="py-2.5 px-3 font-bold border-r border-slate-300 min-w-[120px]">
                        INS No.
                      </th>
                      <th className="py-2.5 px-3 font-bold min-w-[160px]">
                        Permitted levels/ Limit per day
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-800">
                    {additives.map((add, idx) => {
                      const isManual =
                        !add.isVerified ||
                        isPlaceholder(add.insNo) ||
                        isPlaceholder(add.permittedLevel);

                      return (
                        <tr
                          key={add.id || idx}
                          className={isManual ? 'bg-amber-50/60 hover:bg-amber-100/50' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-medium">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-200 font-semibold text-slate-900">
                            {add.additiveName}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-200">
                            {add.schedule}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-200 font-mono font-medium">
                            {isPlaceholder(add.insNo) ? (
                              <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>{add.insNo}</span>
                              </span>
                            ) : (
                              add.insNo
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {isPlaceholder(add.permittedLevel) ? (
                              <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>{add.permittedLevel}</span>
                              </span>
                            ) : (
                              add.permittedLevel
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Official Signature Footer */}
            <div className="pt-12 mt-12 border-t border-slate-300 flex justify-between items-end text-xs text-slate-700">
              <div>
                <p className="font-semibold text-slate-900">Declaration:</p>
                <p className="text-[11px] text-slate-500 max-w-md mt-1">
                  We hereby declare that the ingredients and food additives listed above comply with the Food Safety & Standards (Health Supplements, Nutraceuticals, etc.) Regulations, 2022.
                </p>
                <p className="mt-4 font-mono text-[11px] text-slate-400">
                  Place: _________________ &nbsp;&nbsp;|&nbsp;&nbsp; Date: {statementData.generatedDate}
                </p>
              </div>

              <div className="text-center font-medium">
                <div className="h-16 border-b border-slate-400 w-48 mb-2"></div>
                <p className="font-bold text-slate-900">Authorized Signatory</p>
                <p className="text-[11px] text-slate-500">{company.companyName || 'For Manufacturer'}</p>
              </div>
            </div>
          </div>
        )}

      <div
        className={`border-t px-4 sm:px-6 py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 print:hidden ${
          recipeFails > 0 ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-brand-50/60'
        }`}
        data-testid="soi-ready-bar"
      >
        {recipeFails > 0 ? (
          <div data-testid="soi-not-ready">
            <div className="font-semibold text-red-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Fix the recipe before filing this SOI
            </div>
            <p className="text-sm text-red-800">
              {recipeFails} {recipeFails === 1 ? 'line breaks' : 'lines break'} the regulations (red in "Is the recipe allowed?" below). The document
              does not show these problems, so change the recipe and generate the SOI again before you file it.
            </p>
          </div>
        ) : (
          <div>
            <div className="font-semibold text-slate-900">Your SOI is ready</div>
            <p className="text-sm text-slate-600">
              Download it, fill in any yellow boxes, print it on your letterhead, sign it, and attach it to your FSSAI application.
            </p>
          </div>
        )}
        <DownloadButtons onWord={handleWord} onPdf={handlePrint} onExcel={handleExportExcel} onCopy={handleCopyMarkdown} copied={copied} busy={wordBusy} />
      </div>

        {/* Tab 3: Interactive Table Editor */}
        {activeTab === 'editor' && (
          <div className="space-y-8">
            <div className="p-4 bg-brand-50 border border-brand-200 rounded-lg text-xs text-brand-900 flex items-start space-x-3">
              <Edit3 className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-brand-950">Interactive Statement Table Editor</h4>
                <p className="mt-0.5">
                  Directly edit, modify, add, or remove items and override any <code className="bg-brand-200 px-1 py-0.5 rounded">[Requires Manual Verification]</code> values. Changes update the Markdown & document views in real-time.
                </p>
              </div>
            </div>

            {/* Ingredients Editor */}
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-sm text-slate-900">1. Active Ingredients</h3>
                <button
                  onClick={handleAddIngredient}
                  className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-medium rounded-lg flex items-center space-x-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Ingredient</span>
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-300 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                    <tr>
                      <th className="py-2 px-2 w-10 text-center">#</th>
                      <th className="py-2 px-2 min-w-[150px]">Ingredient Name</th>
                      <th className="py-2 px-2 min-w-[180px]">Schedule</th>
                      <th className="py-2 px-2 min-w-[160px]">Quantity / % RDA</th>
                      <th className="py-2 px-2 min-w-[160px]">Purity Criteria</th>
                      <th className="py-2 px-2 w-10 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {ingredients.map((ing, idx) => (
                      <tr key={ing.id || idx}>
                        <td className="py-2 px-2 text-center font-mono font-medium">{idx + 1}</td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={ing.ingredientName}
                            onChange={(e) => handleIngredientChange(idx, 'ingredientName', e.target.value)}
                            className="w-full text-xs px-2 py-1 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={ing.schedule}
                            onChange={(e) => handleIngredientChange(idx, 'schedule', e.target.value)}
                            className="w-full text-xs px-2 py-1 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={ing.quantityUsed}
                            onChange={(e) => handleIngredientChange(idx, 'quantityUsed', e.target.value)}
                            className="w-full text-xs px-2 py-1 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={ing.purityCriteria}
                            onChange={(e) => handleIngredientChange(idx, 'purityCriteria', e.target.value)}
                            className="w-full text-xs px-2 py-1 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            onClick={() => handleRemoveIngredient(idx)}
                            className="text-red-500 hover:text-red-700 p-1"
                            title="Delete Item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Additives Editor */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-sm text-slate-900">2. Food Additives & Excipients</h3>
                <button
                  onClick={handleAddAdditive}
                  className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-medium rounded-lg flex items-center space-x-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Food Additive</span>
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-300 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                    <tr>
                      <th className="py-2 px-2 w-10 text-center">#</th>
                      <th className="py-2 px-2 min-w-[150px]">Additive / Group Name</th>
                      <th className="py-2 px-2 min-w-[180px]">Schedule</th>
                      <th className="py-2 px-2 min-w-[120px]">INS No.</th>
                      <th className="py-2 px-2 min-w-[160px]">Permitted Level / Limit</th>
                      <th className="py-2 px-2 w-10 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {additives.map((add, idx) => (
                      <tr key={add.id || idx}>
                        <td className="py-2 px-2 text-center font-mono font-medium">{idx + 1}</td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={add.additiveName}
                            onChange={(e) => handleAdditiveChange(idx, 'additiveName', e.target.value)}
                            className="w-full text-xs px-2 py-1 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={add.schedule}
                            onChange={(e) => handleAdditiveChange(idx, 'schedule', e.target.value)}
                            className="w-full text-xs px-2 py-1 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={add.insNo}
                            onChange={(e) => handleAdditiveChange(idx, 'insNo', e.target.value)}
                            className="w-full text-xs px-2 py-1 border border-slate-300 rounded font-mono"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={add.permittedLevel}
                            onChange={(e) => handleAdditiveChange(idx, 'permittedLevel', e.target.value)}
                            className="w-full text-xs px-2 py-1 border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            onClick={() => handleRemoveAdditive(idx)}
                            className="text-red-500 hover:text-red-700 p-1"
                            title="Delete Item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
