import React from 'react';
import { FileSpreadsheet, ShieldCheck, Database, FileText, Download, HelpCircle } from 'lucide-react';
import { downloadRegulationExcel } from '../utils/excelGenerator';
import { REGULATION_DB } from '../compliance';

interface HeaderNavbarProps {
  onOpenDatabase: () => void;
  onOpenSamples: () => void;
}

export const HeaderNavbar: React.FC<HeaderNavbarProps> = ({ onOpenDatabase, onOpenSamples }) => {
  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-emerald-600 text-white p-2 rounded-lg shadow-inner flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-100">
                FSSAI Compliance Assistant
              </h1>
              <span className="bg-emerald-500/20 text-emerald-400 text-xs px-2 py-0.5 rounded font-medium border border-emerald-500/30">
                SOI Generator
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">
              Statement of Ingredients & Additives for FSSAI License Application
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3">
          <button
            onClick={onOpenSamples}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-md transition border border-slate-700"
            title="Load standard sample formulations"
          >
            <FileText className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">Preset Formulas</span>
          </button>

          <button
            onClick={onOpenDatabase}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-md transition border border-slate-700"
            title="Browse FSSAI Nutraceutical Regulations Database"
          >
            <Database className="w-3.5 h-3.5 text-amber-400" />
            <span>Search Regulations DB</span>
          </button>

          <button
            onClick={() => downloadRegulationExcel(REGULATION_DB)}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-100 bg-emerald-950/80 hover:bg-emerald-900 rounded-md transition border border-emerald-700/50"
            title="Download the parsed regulation database, with the machine reading of each limit, for checking"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden md:inline">Download parsed database</span>
            <Download className="w-3 h-3 text-emerald-400" />
          </button>
        </div>
      </div>
    </header>
  );
};
