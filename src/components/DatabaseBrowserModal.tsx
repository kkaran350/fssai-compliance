import React, { useState } from 'react';
import { X, Search, Database, FileSpreadsheet, ExternalLink, Plus, Filter } from 'lucide-react';
import { FSSAI_NUTRA_DATABASE } from '../data/nutraDatabase';
import { NutraDatabaseEntry } from '../types';
import { downloadNutraDatabaseExcel } from '../utils/excelGenerator';

interface DatabaseBrowserModalProps {
  isOpen: boolean;
  onClose: () => void;
  customEntries?: NutraDatabaseEntry[];
  onInsertIngredient?: (text: string) => void;
}

export const DatabaseBrowserModal: React.FC<DatabaseBrowserModalProps> = ({
  isOpen,
  onClose,
  customEntries = [],
  onInsertIngredient,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | 'Ingredient' | 'Additive'>('All');
  const [selectedSchedule, setSelectedSchedule] = useState<string>('All');

  if (!isOpen) return null;

  const combinedDatabase = [...FSSAI_NUTRA_DATABASE, ...customEntries];

  const filteredItems = combinedDatabase.filter((item) => {
    const matchesCategory =
      selectedCategory === 'All' || item.category === selectedCategory;

    const matchesSchedule =
      selectedSchedule === 'All' || item.schedule.includes(selectedSchedule);

    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !term ||
      item.name.toLowerCase().includes(term) ||
      (item.synonyms && item.synonyms.some((s) => s.toLowerCase().includes(term))) ||
      item.schedule.toLowerCase().includes(term) ||
      (item.insNo && item.insNo.toLowerCase().includes(term)) ||
      (item.purityCriteria && item.purityCriteria.toLowerCase().includes(term));

    return matchesCategory && matchesSchedule && matchesSearch;
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-amber-500 text-slate-950 rounded-lg">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center space-x-2">
                <span>NUtra Regulation Data base.xlsx</span>
                <span className="text-xs bg-amber-500/20 text-amber-300 font-normal px-2 py-0.5 rounded border border-amber-500/30">
                  {combinedDatabase.length} Reference Records
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Official FSSAI Schedules, INS Numbers, Purity Standards, ICMR RDA & Permitted Daily Limits
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={downloadNutraDatabaseExcel}
              className="hidden sm:flex items-center space-x-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium rounded-lg transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download .xlsx</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-slate-50 border-b border-slate-200 p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ingredient, additive, INS No, or Schedule..."
              className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
            />
          </div>

          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e: any) => setSelectedCategory(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
            >
              <option value="All">All Categories (Ingredients & Additives)</option>
              <option value="Ingredient">Active Ingredients (Schedules I - VIII)</option>
              <option value="Additive">Food Additives (Schedule VF)</option>
            </select>
          </div>

          <div className="flex items-center space-x-2">
            <select
              value={selectedSchedule}
              onChange={(e) => setSelectedSchedule(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
            >
              <option value="All">All Schedules</option>
              <option value="Schedule I">Schedule I (Vitamins & Minerals)</option>
              <option value="Schedule II">Schedule II (Amino Acids & Nutrients)</option>
              <option value="Schedule III">Schedule III (Botanicals / Plants)</option>
              <option value="Schedule IV">Schedule IV (Nutraceuticals)</option>
              <option value="Schedule V">Schedule V (Probiotics & Prebiotics)</option>
              <option value="Schedule VI">Schedule VI (Enzymes)</option>
              <option value="Schedule VF">Schedule VF (Food Additives)</option>
            </select>
          </div>
        </div>

        {/* Database Items Table */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="text-xs text-slate-500 font-medium px-1 flex items-center justify-between">
            <span>Showing {filteredItems.length} matching entries</span>
            <span>Tip: Click "Insert" to add any item to your raw input list</span>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-800 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Name & Synonyms</th>
                  <th className="py-2.5 px-3">Schedule</th>
                  <th className="py-2.5 px-3">INS No. / Purity Criteria</th>
                  <th className="py-2.5 px-3">ICMR RDA / Max Limit</th>
                  <th className="py-2.5 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredItems.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 transition">
                    <td className="py-2.5 px-3">
                      {item.category === 'Additive' ? (
                        <span className="bg-purple-100 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded border border-purple-200">
                          Additive
                        </span>
                      ) : (
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded border border-emerald-200">
                          Ingredient
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{item.name}</div>
                      {item.synonyms && item.synonyms.length > 0 && (
                        <div className="text-[10px] text-slate-500 font-normal">
                          {item.synonyms.join(', ')}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 font-medium text-slate-700">
                      {item.schedule}
                    </td>

                    <td className="py-2.5 px-3">
                      {item.insNo ? (
                        <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-800 font-semibold">
                          {item.insNo}
                        </span>
                      ) : (
                        <span className="text-slate-600">{item.purityCriteria || 'As per IP/BP/USP'}</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-slate-700">
                      {item.adultRdaICMR2020 && (
                        <div>
                          <strong className="text-slate-900">RDA:</strong> {item.adultRdaICMR2020}
                        </div>
                      )}
                      {item.fssaiMaxLimit && (
                        <div className="text-[11px] text-slate-500">
                          <strong>Max:</strong> {item.fssaiMaxLimit}
                        </div>
                      )}
                      {item.permittedLevel && (
                        <div className="text-[11px] text-slate-600 font-medium">
                          <strong>Limit:</strong> {item.permittedLevel}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      {onInsertIngredient && (
                        <button
                          onClick={() => {
                            const textToInsert =
                              item.category === 'Additive'
                                ? `- ${item.name} (${item.insNo || 'Food Additive'})`
                                : `- ${item.name} - ${item.adultRdaICMR2020 || 'Quantity per serving'}`;
                            onInsertIngredient(textToInsert);
                            onClose();
                          }}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-medium flex items-center space-x-1 mx-auto"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Insert</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
