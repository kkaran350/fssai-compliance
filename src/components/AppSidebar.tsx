import React from "react";
import {
  Database,
  Download,
  FilePlus2,
  FileSearch,
  Home,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { downloadRegulationExcel } from "../utils/excelGenerator";
import { REGULATION_DB } from "../compliance";
import type { Theme } from "../utils/theme";

export type Mode = "start" | "generate" | "check";

interface Props {
  mode: Mode;
  onModeChange: (m: Mode) => void;
  onOpenDatabase: () => void;
  theme: Theme;
  onToggleTheme: () => void;
}

const WORK: {
  key: Mode;
  label: string;
  hint: string;
  Icon: typeof FileSearch;
}[] = [
  {
    key: "start",
    label: "Start here",
    hint: "What this tool does",
    Icon: Home,
  },
  {
    key: "generate",
    label: "Generate an SOI",
    hint: "I have a recipe",
    Icon: FilePlus2,
  },
  {
    key: "check",
    label: "Check an existing SOI",
    hint: "I have an SOI",
    Icon: FileSearch,
  },
];

const SHORT: Partial<Record<Mode, string>> = {
  start: "Start",
  generate: "Generate SOI",
  check: "Check SOI",
};

const item = (active: boolean) =>
  `relative w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
    active
      ? "bg-brand-50 text-brand-800 font-semibold ring-1 ring-brand-100 before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:rounded-r-full before:bg-brand-600 lg:before:-left-3"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
  }`;

/** Navigation: a sidebar on wide screens, a bar on top on narrow ones. */
export const AppSidebar: React.FC<Props> = ({
  mode,
  onModeChange,
  onOpenDatabase,
  theme,
  onToggleTheme,
}) => (
  <>
    <aside className="sticky top-0 bg-white/85 backdrop-blur-md border-b lg:border-b-0 lg:border-r border-slate-200 lg:w-72 lg:shrink-0 lg:h-screen flex flex-col z-30">
      <div className="flex items-center gap-2.5 px-4 lg:px-5 h-14 lg:h-20 shrink-0">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white flex items-center justify-center shadow-md shadow-brand-600/20">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="leading-tight flex-1 min-w-0">
          <div className="font-semibold text-slate-900 text-[15px] tracking-tight">
            FSSAI Compliance
          </div>
          <div className="text-xs text-slate-500">Statement of Ingredients</div>
        </div>
        <button
          onClick={onOpenDatabase}
          className="lg:hidden w-9 h-9 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition"
          aria-label="Regulation database"
          title="Regulation database"
        >
          <Database className="w-4 h-4" />
        </button>
        <button
          onClick={onToggleTheme}
          className="w-9 h-9 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition"
          aria-label={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          title={theme === "dark" ? "Light mode" : "Dark mode"}
          data-testid="theme-toggle"
        >
          {theme === "dark" ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>

      <nav
        className="hidden lg:flex px-4 flex-col gap-1"
        role="tablist"
        aria-label="Workspace"
      >
        <div className="hidden lg:block px-3 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Workspace
        </div>
        {WORK.map(({ key, label, hint, Icon }) => (
          <button
            key={key}
            role="tab"
            aria-selected={mode === key}
            onClick={() => onModeChange(key)}
            className={item(mode === key)}
          >
            <Icon
              className={`w-4 h-4 shrink-0 ${mode === key ? "text-brand-700" : "text-slate-400"}`}
            />
            <span className="whitespace-nowrap">
              {label}
              <span className="hidden lg:block text-xs font-normal text-slate-400">
                {hint}
              </span>
            </span>
          </button>
        ))}

        <div className="hidden lg:block px-3 pt-5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Reference
        </div>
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

      <div className="hidden lg:block mt-auto m-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 space-y-2">
        <p className="font-medium text-slate-700">How results are made</p>
        <p>
          Every line is checked by fixed rules against the FSS regulations
          (Nutra Schedules I–IV, Appendix A, Chapter 2 standards), with the
          clause cited. AI is only used to read PDFs and scans.
        </p>
        <p>Anything the rules cannot settle is marked for review.</p>
      </div>
    </aside>

    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/90 backdrop-blur-md border-t border-slate-200 grid grid-cols-3 pb-[env(safe-area-inset-bottom)] print:hidden"
      role="tablist"
      aria-label="Workspace"
      data-testid="bottom-tabs"
    >
      {WORK.map(({ key, label, Icon }) => (
        <button
          key={key}
          role="tab"
          aria-selected={mode === key}
          onClick={() => onModeChange(key)}
          className={`flex flex-col items-center gap-0.5 pt-2 pb-2.5 text-[11px] font-medium transition ${
            mode === key ? "text-brand-700" : "text-slate-500"
          }`}
        >
          <span
            className={`px-4 py-1 rounded-full transition ${mode === key ? "bg-brand-100" : ""}`}
          >
            <Icon className="w-5 h-5" />
          </span>
          {SHORT[key] ?? label}
        </button>
      ))}
    </nav>
  </>
);
