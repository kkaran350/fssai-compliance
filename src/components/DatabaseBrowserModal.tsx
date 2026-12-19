import React, { useMemo, useState } from 'react';
import { X, Search, Database, FileSpreadsheet, Plus, Filter, AlertTriangle } from 'lucide-react';
import { ADDITIVE_REFERENCE, REGULATION_DB, RegulationDatabase, ScheduleCode } from '../compliance';
import { normalize } from '../compliance/text';
import { downloadRegulationExcel } from '../utils/excelGenerator';

interface DatabaseBrowserModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Database built from an uploaded workbook; the built-in one is shown when absent. */
  customDb?: RegulationDatabase | null;
  onInsertIngredient?: (text: string) => void;
}

const SCHEDULE_LABELS: Record<ScheduleCode, string> = {
  I: 'Schedule I: Vitamins, minerals, amino acids, nucleotides',
  II: 'Schedule II: Plants / botanicals',
  'III-A': 'Schedule III Part A: Molecules / isolates / extracts (with limits)',
  'III-B': 'Schedule III Part B: Molecules / isolates / extracts',
  'IV-Prebiotics': 'Schedule IV: Prebiotics',
  'IV-Probiotics': 'Schedule IV: Probiotics',
};

const MAX_ROWS = 250;

export const DatabaseBrowserModal: React.FC<DatabaseBrowserModalProps> = ({
  isOpen,
  onClose,
  customDb,
  onInsertIngredient,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [view, setView] = useState<ScheduleCode | 'All' | 'Additives'>('All');
  const db = customDb ?? REGULATION_DB;

  const filtered = useMemo(() => {
    const term = normalize(searchTerm);
    return db.entries.filter((e) => {
      if (view !== 'All' && e.schedule !== view) return false;
      if (!term) return true;
      return (
        normalize(e.name).includes(term) ||
        e.aliases.some((a) => a.includes(term)) ||
        normalize(e.citation).includes(term)
      );
    });
  }, [db, view, searchTerm]);

  const additives = useMemo(() => {
    const term = normalize(searchTerm);
    return ADDITIVE_REFERENCE.filter(
      (a) => !term || normalize(a.name).includes(term) || a.aliases.some((x) => x.includes(term)) || (a.insNo ?? '').toLowerCase().includes(searchTerm.toLowerCase()),
    );
  }, [searchTerm]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-amber-500 text-slate-950 rounded-lg">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center flex-wrap gap-2">
                <span>Regulation database</span>
                <span className="text-xs bg-amber-500/20 text-amber-300 font-normal px-2 py-0.5 rounded border border-amber-500/30">
                  {db.entries.length} entries
                </span>
              </h3>
              <p className="text-xs text-slate-400">Source: {db.source}{customDb ? ' (uploaded)' : ''}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => downloadRegulationExcel(db)}
              className="hidden sm:flex items-center space-x-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium rounded-lg transition"
              title="Download the parsed database, with the machine-read ranges next to the original text, for checking"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download parsed .xlsx</span>
            </button>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="bg-slate-50 border-b border-slate-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, botanical name, synonym or citation..."
              className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
            />
          </div>
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={view}
              onChange={(e) => setView(e.target.value as typeof view)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
            >
              <option value="All">All schedules</option>
              {(Object.keys(SCHEDULE_LABELS) as ScheduleCode[]).map((k) => (
                <option key={k} value={k}>{SCHEDULE_LABELS[k]}</option>
              ))}
              <option value="Additives">Additives (reference list, not yet verified)</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {view === 'Additives' ? (
            <>
              <div className="flex items-start space-x-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  The regulation workbook has no additive schedule. This list gives names and INS numbers only, and none of it is verified
                  against the FSSAI additive schedules yet. Permitted levels are not filled in on purpose.
                </span>
              </div>
              <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-semibold">
                    <th className="py-2 px-3">Additive</th>
                    <th className="py-2 px-3">INS No.</th>
                    <th className="py-2 px-3">Function</th>
                    <th className="py-2 px-3">Verified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {additives.map((a) => (
                    <tr key={a.name}>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{a.name}</div>
                        <div className="text-[10px] text-slate-500">{a.aliases.join(', ')}</div>
                      </td>
                      <td className="py-2 px-3 font-mono">{a.insNo ?? 'None'}</td>
                      <td className="py-2 px-3 text-slate-700">{a.functionalClass}</td>
                      <td className="py-2 px-3">{a.verified ? 'Yes' : 'No'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <>
              <div className="text-xs text-slate-500 font-medium px-1">
                Showing {Math.min(filtered.length, MAX_ROWS)} of {filtered.length} matching entries
                {filtered.length > MAX_ROWS ? '. Refine the search to see the rest.' : ''}
              </div>
              <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-semibold">
                    <th className="py-2 px-3">Name</th>
                    <th className="py-2 px-3">Citation</th>
                    <th className="py-2 px-3">Permitted range (per day, adults)</th>
                    <th className="py-2 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.slice(0, MAX_ROWS).map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50 align-top">
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{e.name}</div>
                        <div className="text-[10px] text-slate-500">{e.group}{e.asterisk ? ' · marked * in source' : ''}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-700">{e.citation}</td>
                      <td className="py-2 px-3 text-slate-700 whitespace-pre-line">
                        {e.limitText ?? <span className="text-slate-400">Not specified</span>}
                        {e.conditions.length > 0 && (
                          <div className="text-[10px] text-amber-700 mt-1">{e.conditions.join('; ')}</div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-center">
                        {onInsertIngredient && (
                          <button
                            onClick={() => {
                              onInsertIngredient(`- ${e.form ? `${e.nutrient} (as ${e.form})` : e.commonName ?? e.name} - [quantity]`);
                              onClose();
                            }}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-medium inline-flex items-center space-x-1"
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
