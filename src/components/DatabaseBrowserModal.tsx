import React, { useMemo, useState } from 'react';
import { X, Search, Database, FileSpreadsheet, Plus, Filter, AlertTriangle } from 'lucide-react';
import { ADDITIVE_LISTS, ADDITIVE_SOURCES, AdditiveList, REGULATION_DB, RegulationDatabase, ScheduleCode } from '../compliance';
import { CategoryRow, FOOD_CATEGORIES, categoryProvisions } from '../compliance/foodCategories';
import { PRODUCT_STANDARDS, citeStandard } from '../compliance/productStandards';
import { describeLimit } from '../compliance/specCheck';
import { normalize } from '../compliance/text';
import { downloadRegulationExcel } from '../utils/excelGenerator';
import { downloadStandardLimitsExcel } from '../utils/standardsExcel';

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

const ADDITIVE_LIST_LABELS: Record<string, string> = {
  HS: 'Additives: Health Supplements / Nutraceuticals / Pre-Probiotics (13.6)',
  FORMAT: 'Additives: Tablets / Capsules / Syrups',
  FSDU: 'Additives: FSDU (13.5)',
  FSMP: 'Additives: FSMP (13.3 / 13.4)',
  'GMP-ORDER': 'Additives: GMP-level additives (Order 10.05.2022)',
  'GMP-TABLE': 'Additives: GMP Table, all food categories (Appendix A, 2025)',
  'RULE-127': 'Colours: Rule 127, Drugs and Cosmetics Rules (tablets/capsules/syrups)',
};
type AdditiveView = `Add:${string}`;

export const DatabaseBrowserModal: React.FC<DatabaseBrowserModalProps> = ({
  isOpen,
  onClose,
  customDb,
  onInsertIngredient,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [view, setView] = useState<ScheduleCode | 'All' | AdditiveView | 'Standards'>('All');
  const [categoryNo, setCategoryNo] = useState('14.1.4');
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

  const category = view === 'Add:FCAT' ? categoryProvisions(categoryNo) : null;
  const additiveList: AdditiveList | null =
    view === 'Add:FCAT' ? ((category?.list as AdditiveList | undefined) ?? null) : view.startsWith('Add:') ? ADDITIVE_LISTS.find((l) => `Add:${l.id}` === view) ?? null : null;
  const additiveRows = useMemo(() => {
    if (!additiveList) return [];
    const term = normalize(searchTerm);
    return additiveList.rows.filter(
      (r) => !term || normalize(r.name).includes(term) || (r.insNo ?? '').includes(searchTerm.trim().toLowerCase()) || normalize(r.functionalUse ?? '').includes(term),
    );
  }, [additiveList, searchTerm]);

  const standards = useMemo(() => {
    if (view !== 'Standards') return [];
    const term = normalize(searchTerm);
    return PRODUCT_STANDARDS.filter(
      (s) => !term || s.no.startsWith(searchTerm.trim()) || normalize(s.title).includes(term) || s.names.some((n) => normalize(n).includes(term)),
    );
  }, [view, searchTerm]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden">
        <div className="bg-white px-4 sm:px-6 py-4 flex items-center justify-between border-b border-slate-200">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-brand-50 text-brand-700 ring-1 ring-brand-100 rounded-lg">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center flex-wrap gap-2">
                <span>Regulation database</span>
                <span className="text-xs bg-slate-100 text-slate-600 font-normal px-2 py-0.5 rounded border border-slate-200">
                  {db.entries.length} entries
                </span>
              </h3>
              <p className="text-xs text-slate-500">Source: {db.source}{customDb ? ' (uploaded)' : ''}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => downloadRegulationExcel(db)}
              className="hidden sm:flex items-center space-x-1 px-3 py-1.5 bg-brand-700 hover:bg-brand-600 text-white text-xs font-medium rounded-lg transition"
              title="Download the parsed database, with the machine-read ranges next to the original text, for checking"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download parsed .xlsx</span>
            </button>
            <button onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition" aria-label="Close">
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
              className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 bg-white"
            />
          </div>
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={view}
              onChange={(e) => setView(e.target.value as typeof view)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500 bg-white"
            >
              <option value="All">All schedules</option>
              {(Object.keys(SCHEDULE_LABELS) as ScheduleCode[]).map((k) => (
                <option key={k} value={k}>{SCHEDULE_LABELS[k]}</option>
              ))}
              {ADDITIVE_LISTS.map((l) => (
                <option key={l.id} value={`Add:${l.id}`}>{ADDITIVE_LIST_LABELS[l.id] ?? l.title}</option>
              ))}
              <option value="Add:FCAT">Additives: by food category, Tables 1-15 (Appendix A, 2025)</option>
              <option value="Standards">Product standards: FSS (FPS&amp;FA) Regulations, Chapter 2</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {view === 'Add:FCAT' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="fcat-input" className="font-semibold text-slate-700">Food category no.</label>
              <input
                id="fcat-input"
                data-testid="fcat-input"
                list="fcat-options"
                value={categoryNo}
                onChange={(e) => setCategoryNo(e.target.value)}
                className="w-28 font-mono px-2 py-1.5 border border-slate-300 rounded-md bg-white"
              />
              <datalist id="fcat-options">
                {FOOD_CATEGORIES.map((c) => (
                  <option key={c.no} value={c.no}>{`${c.no} - ${c.name}`}</option>
                ))}
              </datalist>
              {category ? (
                <span className="text-slate-600">
                  {category.no} {category.name}
                  {category.noAdditivesPermitted ? ' · No additives permitted' : ''}
                  {category.referral ? ` · ${category.referral}` : ''}
                </span>
              ) : (
                <span className="text-amber-700">Not a food category number of Appendix A.</span>
              )}
            </div>
          )}
          {view === 'Standards' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="text-xs text-slate-500 font-medium">
                  {standards.length} of {PRODUCT_STANDARDS.length} standards. Chapter 2.11 is from the 2016 consolidated text (its compendium link is broken).
                </div>
                <button
                  onClick={downloadStandardLimitsExcel}
                  data-testid="limits-download"
                  className="flex items-center space-x-1 px-3 py-1.5 bg-brand-700 hover:bg-brand-600 text-white text-xs font-medium rounded-lg transition"
                  title="Every limit as read, next to the row as printed, with columns to mark it checked"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Download limits for checking (.xlsx)</span>
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[600px] text-left text-xs" data-testid="standards-table">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-semibold">
                    <th className="py-2 px-3 w-24">No.</th>
                    <th className="py-2 px-3">Standard</th>
                    <th className="py-2 px-3">Additive clauses</th>
                    <th className="py-2 px-3">Numeric limits (checked against a specification)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {standards.map((s) => (
                    <tr key={s.no} className="align-top">
                      <td className="py-2 px-3 font-mono text-slate-600">{s.no}</td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{s.title}</div>
                        {s.names.length > 0 && <div className="text-[10px] text-slate-500">{s.names.slice(0, 8).join(' · ')}</div>}
                        <div className="text-[10px] text-slate-400">{citeStandard(s)}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {s.restrictions.length === 0 && <span className="text-slate-400">None found</span>}
                        {s.restrictions.filter((r, i) => s.restrictions.findIndex((x) => x.kind === r.kind) === i).map((r) => (
                          <div key={r.kind} className="mb-1">
                            <span className={r.kind === 'additives' ? 'text-green-700 font-semibold' : 'text-red-700 font-semibold'}>{r.kind}</span>
                            {r.allows?.length ? <span className="text-slate-500"> (allows {r.allows.join(', ')})</span> : null}: <span className="text-slate-600">{r.quote}</span>
                          </div>
                        ))}
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {s.limits.length === 0 && <span className="text-slate-400">None read</span>}
                        {s.limits.slice(0, 40).map((l, i) => (
                          <div key={i} title={`${l.text} (p. ${l.page})`}>
                            {l.variant && (i === 0 || s.limits[i - 1].variant !== l.variant) && <div className="font-semibold text-slate-800 mt-1">{l.variant}</div>}
                            {describeLimit(l)}
                          </div>
                        ))}
                        {s.limits.length > 40 && <div className="text-slate-400">… {s.limits.length - 40} more</div>}
                        {s.otherRequirements.length > 0 && <div className="text-amber-700 mt-1">{s.otherRequirements.length} more rows to check by hand</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </>
          ) : additiveList ? (
            <>
              <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold text-slate-900">{additiveList.title}</div>
                <div>Applies to: {additiveList.appliesTo}</div>
                <div className="text-slate-500">Source: {additiveList.reference}</div>
                {additiveList.note && <div className="text-slate-500">Note: {additiveList.note}</div>}
                <div className="text-slate-500">
                  Documents:{' '}
                  {ADDITIVE_SOURCES.map((src, i) => (
                    <span key={src.url}>
                      {i > 0 && ' · '}
                      <a href={src.url} target="_blank" rel="noreferrer" className="underline hover:text-brand-700">{src.document}</a>
                    </span>
                  ))}
                </div>
              </div>
              {additiveList.id === 'RULE-127' && (
                <div className="flex items-start space-x-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Transcribed from a printout of Rule 127 (Indian Kanoon), not from the Gazette. INS numbers are added for reference; the rule
                    itself gives Colour Index numbers (in the Class column).
                  </span>
                </div>
              )}
              <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-semibold">
                    <th className="py-2 px-3 w-14">S.No.</th>
                    {additiveList.id === 'FCAT' && <th className="py-2 px-3">Category (page)</th>}
                    <th className="py-2 px-3">Additive</th>
                    <th className="py-2 px-3">INS No.</th>
                    {(additiveList.id === 'FORMAT' || additiveList.id === 'RULE-127') && <th className="py-2 px-3">{additiveList.id === 'RULE-127' ? 'Class' : 'Function'}</th>}
                    <th className="py-2 px-3">Max. permitted level</th>
                    <th className="py-2 px-3">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {additiveRows.map((r) => (
                    <tr key={r.sNo} className="align-top">
                      <td className="py-2 px-3 text-slate-500">{r.sNo}</td>
                      {additiveList.id === 'FCAT' && (
                        <td className="py-2 px-3 font-mono text-slate-600">
                          {(r as CategoryRow).category} ({(r as CategoryRow).page})
                        </td>
                      )}
                      <td className="py-2 px-3 font-semibold text-slate-900">{r.name}</td>
                      <td className="py-2 px-3 font-mono">{(additiveList.id === 'FCAT' ? (r as CategoryRow).insText : r.insNo) || '—'}</td>
                      {(additiveList.id === 'FORMAT' || additiveList.id === 'RULE-127') && <td className="py-2 px-3 text-slate-700">{r.functionalUse ?? '—'}</td>}
                      <td className="py-2 px-3 text-slate-700">{r.maxLevel}</td>
                      <td className="py-2 px-3 text-slate-600">{r.note ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </>
          ) : (
            <>
              <div className="text-xs text-slate-500 font-medium px-1">
                Showing {Math.min(filtered.length, MAX_ROWS)} of {filtered.length} matching entries
                {filtered.length > MAX_ROWS ? '. Refine the search to see the rest.' : ''}
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[600px] text-left text-xs">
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
                            className="px-2.5 py-1 bg-brand-600 hover:bg-brand-700 text-white rounded text-[11px] font-medium inline-flex items-center space-x-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Insert</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
