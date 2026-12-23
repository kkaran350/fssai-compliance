import React from 'react';
import { Database, Download, FilePlus2, FileSearch, Home, ShieldCheck } from 'lucide-react';
import { downloadRegulationExcel } from '../utils/excelGenerator';
import { REGULATION_DB } from '../compliance';

export type Mode = 'start' | 'generate' | 'check';

interface Props {
  mode: Mode;
  onModeChange: (m: Mode) => void;
  onOpenDatabase: () => void;
}

const WORK: { key: Mode; label: string; hint: string; Icon: typeof FileSearch }[] = [
  { key: 'start', label: 'Start here', hint: 'What this tool does', Icon: Home },
  { key: 'generate', label: 'Generate an SOI', hint: 'I have a recipe', Icon: FilePlus2 },
  { key: 'check', label: 'Check an existing SOI', hint: 'I have an SOI', Icon: FileSearch },
];

const item = (active: boolean) =>
  `w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
    active ? 'bg-brand-50 text-brand-800 font-semibold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

/** Navigation: a sidebar on wide screens, a bar on top on narrow ones. */
export const AppSidebar: React.FC<Props> = ({ mode, onModeChange, onOpenDatabase }) => (
  <aside className="bg-white border-b lg:border-b-0 lg:border-r border-slate-200 lg:w-64 lg:shrink-0 lg:h-screen lg:sticky lg:top-0 flex flex-col">
    <div className="flex items-center gap-3 px-5 h-16 shrink-0">
      <div className="w-9 h-9 rounded-lg bg-brand-700 text-white flex items-center justify-center">
        <ShieldCheck className="w-5 h-5" />
      </div>
      <div className="leading-tight">
        <div className="font-semibold text-slate-900 text-[15px]">FSSAI Compliance</div>
        <div className="text-xs text-slate-500">Statement of Ingredients</div>
      </div>
    </div>

    <nav className="px-3 pb-3 lg:pb-0 flex lg:flex-col gap-1 overflow-x-auto" role="tablist" aria-label="Workspace">
      <div className="hidden lg:block px-3 pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workspace</div>
      {WORK.map(({ key, label, hint, Icon }) => (
        <button key={key} role="tab" aria-selected={mode === key} onClick={() => onModeChange(key)} className={item(mode === key)}>
          <Icon className={`w-4 h-4 shrink-0 ${mode === key ? 'text-brand-700' : 'text-slate-400'}`} />
          <span className="whitespace-nowrap">
            {label}
            <span className="hidden lg:block text-xs font-normal text-slate-400">{hint}</span>
          </span>
        </button>
      ))}

      <div className="hidden lg:block px-3 pt-5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Reference</div>
      <button onClick={onOpenDatabase} className={item(false)}>
        <Database className="w-4 h-4 shrink-0 text-slate-400" />
        <span className="whitespace-nowrap">Regulation database</span>
      </button>
      <button
        onClick={() => downloadRegulationExcel(REGULATION_DB)}
        className={item(false)}
        title="The parsed regulation database, with the machine reading of each limit, for checking"
      >
        <Download className="w-4 h-4 shrink-0 text-slate-400" />
        <span className="whitespace-nowrap">Download database</span>
      </button>
    </nav>

    <div className="hidden lg:block mt-auto px-5 py-5 border-t border-slate-200 text-xs text-slate-500 space-y-2">
      <p className="font-medium text-slate-700">How results are made</p>
      <p>
        Every line is checked by fixed rules against the FSS regulations (Nutra Schedules I–IV, Appendix A, Chapter 2
        standards), with the clause cited. AI is only used to read PDFs and scans.
      </p>
      <p>Anything the rules cannot settle is marked for review.</p>
    </div>
  </aside>
);
