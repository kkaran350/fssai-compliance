import React from 'react';
import { ShieldCheck, AlertTriangle, XCircle, CheckCircle2, HelpCircle, Info } from 'lucide-react';
import { StatementData } from '../types';
import type { CheckResult, CheckStatus } from '../compliance';
import { formatQuantity } from '../compliance';

interface RegulatoryComplianceSummaryProps {
  statementData: StatementData | null;
}

const STATUS_STYLE: Record<CheckStatus, { label: string; pill: string; text: string; Icon: React.FC<{ className?: string }> }> = {
  pass: { label: 'Pass', pill: 'bg-green-100 text-green-800 border-green-300', text: 'text-green-700', Icon: CheckCircle2 },
  review: { label: 'Needs review', pill: 'bg-amber-100 text-amber-900 border-amber-300', text: 'text-amber-800', Icon: HelpCircle },
  fail: { label: 'Fail', pill: 'bg-red-100 text-red-800 border-red-300', text: 'text-red-700', Icon: XCircle },
};

const StatusPill: React.FC<{ status: CheckStatus }> = ({ status }) => {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded border text-[11px] font-bold whitespace-nowrap ${s.pill}`}>
      <s.Icon className="w-3 h-3" />
      <span>{s.label}</span>
    </span>
  );
};

const CheckList: React.FC<{ checks: CheckResult[] }> = ({ checks }) => (
  <ul className="space-y-1">
    {checks.map((c, i) => {
      const s = STATUS_STYLE[c.status];
      return (
        <li key={i} className={`flex items-start space-x-1.5 ${c.status === 'pass' ? 'text-slate-500' : s.text}`}>
          <s.Icon className="w-3 h-3 mt-0.5 shrink-0" />
          <span>{c.message}</span>
        </li>
      );
    })}
  </ul>
);

export const RegulatoryComplianceSummary: React.FC<RegulatoryComplianceSummaryProps> = ({ statementData }) => {
  const report = statementData?.compliance;
  if (!report) return null;
  const { summary } = report;
  const total = summary.pass + summary.review + summary.fail;

  return (
    <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.10)] border border-slate-200/80 overflow-hidden p-6 space-y-6 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-brand-50 text-brand-700 ring-1 ring-brand-100 rounded-lg">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-800">Is the recipe allowed?</h3>
            <p className="text-xs text-slate-500">
              Every line of your recipe compared with the FSSAI regulations. Red lines must be fixed in the recipe; amber lines need a person to confirm.
              <span className="block text-slate-400 mt-0.5">Checked against {report.regulationSource}; {report.product.servingsPerDay} serving(s) a day.</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <StatusPill status={summary.overall} />
          <div className="text-right">
            <span className="text-2xl font-black text-slate-900 font-mono">
              {summary.pass}/{total}
            </span>
            <span className="text-[10px] text-slate-500 block font-medium">rows pass every check</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        {(['pass', 'review', 'fail'] as CheckStatus[]).map((s) => (
          <div key={s} className={`rounded-lg border p-3 ${STATUS_STYLE[s].pill}`}>
            <div className="text-xl font-black font-mono">{summary[s]}</div>
            <div className="text-[11px] font-semibold">{STATUS_STYLE[s].label}</div>
          </div>
        ))}
      </div>

      {report.productChecks.length > 0 && (
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs space-y-2">
          <div className="font-bold text-slate-800 flex items-center space-x-1.5">
            <Info className="w-4 h-4" />
            <span>Product-level findings</span>
          </div>
          <CheckList checks={report.productChecks} />
        </div>
      )}

      <div>
        <h4 className="text-sm font-bold text-slate-800 mb-2">Ingredients</h4>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-semibold">
                <th className="py-2 px-3 w-28">Status</th>
                <th className="py-2 px-3 w-1/4">As written</th>
                <th className="py-2 px-3 w-1/4">Matched regulation entry</th>
                <th className="py-2 px-3">Checks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {report.ingredients.map((a) => (
                <tr key={a.item.id} className="align-top">
                  <td className="py-2.5 px-3"><StatusPill status={a.status} /></td>
                  <td className="py-2.5 px-3 text-slate-800">
                    <div className="font-medium">{a.item.rawLine.replace(/^[-*•\s]+/, '')}</div>
                    {a.dailyAmount && report.product.servingsPerDay > 1 && (
                      <div className="text-[10px] text-slate-500 mt-0.5">Daily: {formatQuantity(a.dailyAmount)}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    {a.match ? (
                      <>
                        <div className="font-semibold text-slate-900">{a.match.entry.name}</div>
                        <div className="text-[10px] text-slate-500">{a.match.entry.citation}</div>
                        {a.match.entry.limitText && (
                          <div className="text-[10px] text-slate-500 mt-1 whitespace-pre-line">Limit: {a.match.entry.limitText}</div>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-400">No confident match</span>
                    )}
                    {a.alternatives.length > 0 && (!a.match || a.status !== 'pass') && (
                      <div className="text-[10px] text-slate-500 mt-1">
                        Other candidates: {a.alternatives.slice(0, 3).map((c) => c.entry.name).join('; ')}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3"><CheckList checks={a.checks} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {report.additives.length > 0 && (
        <div>
          <h4 className="text-sm font-bold text-slate-800 mb-1">Additives</h4>
          {report.additiveRules && (
            <p className="text-[11px] text-slate-600 mb-2">
              {report.additiveRules.basis}
              {report.additiveRules.unitWeight && <> Unit weight for % and mg/kg limits: {report.additiveRules.unitWeight}.</>}
            </p>
          )}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-semibold">
                  <th className="py-2 px-3 w-28">Status</th>
                  <th className="py-2 px-3 w-1/5">As written</th>
                  <th className="py-2 px-3 w-1/4">FSSAI listing</th>
                  <th className="py-2 px-3">Checks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.additives.map((a) => (
                  <tr key={a.item.id} className="align-top">
                    <td className="py-2.5 px-3"><StatusPill status={a.status} /></td>
                    <td className="py-2.5 px-3 text-slate-800 font-medium">{a.item.rawLine.replace(/^[-*•\s]+/, '')}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{a.displayName}</div>
                      {a.listing ? (
                        <div className="text-[10px] text-slate-500">{a.listing.citation}</div>
                      ) : (
                        <div className="text-[10px] text-amber-700">Not in an applicable FSSAI list</div>
                      )}
                      <div className="text-[10px] text-slate-600 mt-0.5">
                        {a.insNo ? `INS ${a.insNo}` : 'No INS'}
                        {a.permittedLevel && <> · Limit: {a.permittedLevel}</>}
                        {a.actualLevel && <> · Used: {a.actualLevel}</>}
                      </div>
                    </td>
                    <td className="py-2.5 px-3"><CheckList checks={a.checks} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex items-start space-x-2 text-[11px] text-slate-500 border-t border-slate-200 pt-3">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          This check applies the regulation workbook and the FSSAI additive lists (Annexure 3 of the 29.03.2022 direction, the 10.05.2022 order, the GMP Table of
          FSS (FPS&amp;FA) Appendix A, Ver. 3 of 01.08.2025, and the Rule 127 colours) mechanically. "Needs review" means the rules could not settle the question on their own;
          a regulatory reviewer must confirm those rows before the SOI is submitted.
        </span>
      </div>
    </div>
  );
};
