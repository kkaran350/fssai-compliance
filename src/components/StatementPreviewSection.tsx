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
import * as XLSX from 'xlsx';
import {
  StatementData,
  IngredientValidationItem,
  AdditiveValidationItem
} from '../types';

interface StatementPreviewSectionProps {
  statementData: StatementData;
  onUpdateStatement: (updated: StatementData) => void;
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
      'Verification Status': ing.isVerified ? 'Validated' : 'Requires Manual Verification',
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
      'Verification Status': add.isVerified ? 'Validated' : 'Requires Manual Verification',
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
      schedule: 'Schedule I (Essential Nutrients)',
      quantityUsed: '10 mg (100% RDA)',
      purityCriteria: 'As per IP / BP / USP',
      isVerified: true,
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
      schedule: 'Schedule VF (Food Additives)',
      insNo: 'INS 460(i)',
      permittedLevel: 'GMP',
      isVerified: true,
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
    let letterheadHeaderFormatted = `**${company.companyName || '[Insert Company Name]'}**\n${company.address || '[Insert Address]'}`;
    const contactParts: string[] = [];
    if (company.phone) contactParts.push(`Phone: ${company.phone}`);
    if (company.email) contactParts.push(`Email: ${company.email}`);
    if (company.website) contactParts.push(`Website: ${company.website}`);
    if (company.fssaiLicenseNo) contactParts.push(`FSSAI Lic. No.: ${company.fssaiLicenseNo}`);
    if (contactParts.length > 0) {
      letterheadHeaderFormatted += `\n${contactParts.join(' | ')}`;
    }

    let markdown = `${letterheadHeaderFormatted}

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

    if (newIngredients.length === 0) {
      markdown += `| 1 | [No ingredients identified] | [Schedule] | [Quantity / % RDA] | [Purity Criteria] |\n`;
    } else {
      newIngredients.forEach((ing, idx) => {
        markdown += `| ${idx + 1} | ${ing.ingredientName || '[Ingredient Name]'} | ${ing.schedule || '[Schedule]'} | ${ing.quantityUsed || '[Quantity / % RDA]'} | ${ing.purityCriteria || '[Purity Criteria]'} |\n`;
      });
    }

    markdown += `\n### Additives:\n\n| S. No. | Name of the Food Additives or Group | Schedule under Nutraceutical Regulations in which the ingredient is permitted for use | INS No. | Permitted levels/ Limit per day |\n| :--- | :--- | :--- | :--- | :--- |\n`;

    if (newAdditives.length === 0) {
      markdown += `| 1 | [No additives identified] | [Schedule] | [INS No.] | [Permitted Level] |\n`;
    } else {
      newAdditives.forEach((add, idx) => {
        markdown += `| ${idx + 1} | ${add.additiveName || '[Additive Name]'} | ${add.schedule || '[Schedule]'} | ${add.insNo || '[INS No.]'} | ${add.permittedLevel || '[Permitted Level]'} |\n`;
      });
    }

    onUpdateStatement({
      ...statementData,
      ingredients: newIngredients,
      additives: newAdditives,
      generatedMarkdown: markdown,
    });
  };

  const unverifiedCount =
    ingredients.filter((i) => !i.isVerified || i.purityCriteria.includes('Manual')).length +
    additives.filter((a) => !a.isVerified || a.insNo.includes('Manual')).length;

  return (
    <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden print:shadow-none print:border-none">
      {/* Header Bar */}
      <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-emerald-500 text-slate-950 rounded-lg">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-base font-bold text-white">
                Generated Statement of Ingredients (SOI)
              </h2>
              {unverifiedCount > 0 ? (
                <span className="bg-amber-500/20 text-amber-300 text-xs px-2 py-0.5 rounded font-medium border border-amber-500/30 flex items-center space-x-1">
                  <AlertTriangle className="w-3 h-3" />
                  <span>{unverifiedCount} Manual Review Needed</span>
                </span>
              ) : (
                <span className="bg-emerald-500/20 text-emerald-300 text-xs px-2 py-0.5 rounded font-medium border border-emerald-500/30 flex items-center space-x-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>FSSAI Compliant Structure</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Official Markdown document formatted according to FSSAI licensing standards
            </p>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex items-center space-x-2">
          <div className="flex bg-slate-800 p-1 rounded-lg text-xs font-medium text-slate-300">
            <button
              onClick={() => setActiveTab('rendered')}
              className={`px-3 py-1.5 rounded-md transition flex items-center space-x-1.5 ${
                activeTab === 'rendered'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Document View</span>
            </button>

            <button
              onClick={() => setActiveTab('editor')}
              className={`px-3 py-1.5 rounded-md transition flex items-center space-x-1.5 ${
                activeTab === 'editor'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'hover:text-white'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Table Editor</span>
            </button>

            <button
              onClick={() => setActiveTab('markdown')}
              className={`px-3 py-1.5 rounded-md transition flex items-center space-x-1.5 ${
                activeTab === 'markdown'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'hover:text-white'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              <span>Raw Markdown</span>
            </button>
          </div>

          <div className="flex items-center space-x-2 pl-2 border-l border-slate-700">
            <button
              onClick={handleCopyMarkdown}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition"
              title="Copy Markdown to Clipboard"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>

            <button
              onClick={handlePrint}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition"
              title="Print / Save as PDF"
            >
              <Printer className="w-4 h-4" />
            </button>

            <button
              onClick={handleExportExcel}
              className="p-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg transition"
              title="Export as Excel .xlsx Workbook"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Document Content */}
      <div className="p-8 max-w-5xl mx-auto bg-white text-slate-900 leading-relaxed min-h-[600px] print:p-0">
        {activeTab === 'markdown' && (
          <div className="relative">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-mono text-slate-500">
                Exact Markdown Statement Code (Step 3 Output Format)
              </span>
              <button
                onClick={handleCopyMarkdown}
                className="text-xs text-emerald-600 font-medium hover:underline flex items-center space-x-1"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied!' : 'Copy Markdown'}</span>
              </button>
            </div>
            <textarea
              readOnly
              rows={24}
              value={generatedMarkdown}
              className="w-full text-xs font-mono p-4 bg-slate-950 text-slate-100 rounded-xl leading-relaxed selection:bg-emerald-800"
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
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight underline underline-offset-8 decoration-emerald-600">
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

              <div className="overflow-x-auto border border-slate-300 rounded-lg shadow-sm">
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
                        ing.purityCriteria.includes('[Requires Manual Verification]') ||
                        ing.schedule.includes('[Requires Manual Verification]');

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
                            {ing.schedule.includes('[Requires Manual Verification]') ? (
                              <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>[Requires Manual Verification]</span>
                              </span>
                            ) : (
                              ing.schedule
                            )}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-200 font-medium">
                            {ing.quantityUsed}
                          </td>
                          <td className="py-2.5 px-3">
                            {ing.purityCriteria.includes('[Requires Manual Verification]') ? (
                              <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>[Requires Manual Verification]</span>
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

              <div className="overflow-x-auto border border-slate-300 rounded-lg shadow-sm">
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
                        add.insNo.includes('[Requires Manual Verification]') ||
                        add.permittedLevel.includes('[Requires Manual Verification]');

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
                            {add.insNo.includes('[Requires Manual Verification]') ? (
                              <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>[Requires Manual Verification]</span>
                              </span>
                            ) : (
                              add.insNo
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {add.permittedLevel.includes('[Requires Manual Verification]') ? (
                              <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[11px] font-medium border border-amber-300">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>[Requires Manual Verification]</span>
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

        {/* Tab 3: Interactive Table Editor */}
        {activeTab === 'editor' && (
          <div className="space-y-8">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-start space-x-3">
              <Edit3 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-emerald-950">Interactive Statement Table Editor</h4>
                <p className="mt-0.5">
                  Directly edit, modify, add, or remove items and override any <code className="bg-emerald-200 px-1 py-0.5 rounded">[Requires Manual Verification]</code> values. Changes update the Markdown & document views in real-time.
                </p>
              </div>
            </div>

            {/* Ingredients Editor */}
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-sm text-slate-900">1. Active Ingredients</h3>
                <button
                  onClick={handleAddIngredient}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg flex items-center space-x-1"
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
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg flex items-center space-x-1"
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
