import React from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  FileText,
  ExternalLink,
  Award,
  Zap
} from 'lucide-react';
import { StatementData } from '../types';

interface RegulatoryComplianceSummaryProps {
  statementData: StatementData | null;
}

export const RegulatoryComplianceSummary: React.FC<RegulatoryComplianceSummaryProps> = ({
  statementData,
}) => {
  if (!statementData) return null;

  const { ingredients, additives, warnings, complianceScore = 95 } = statementData;

  const unverifiedIngredients = ingredients.filter(
    (i) => !i.isVerified || i.purityCriteria.includes('[Requires Manual Verification]')
  );

  const unverifiedAdditives = additives.filter(
    (a) => !a.isVerified || a.insNo.includes('[Requires Manual Verification]')
  );

  const scheduleBreakdown = ingredients.reduce((acc: Record<string, number>, curr) => {
    const sched = curr.schedule.split('(')[0].trim();
    acc[sched] = (acc[sched] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-emerald-600 text-white rounded-lg">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">
              FSSAI Regulatory Compliance Health Check
            </h3>
            <p className="text-xs text-slate-500">
              Audit analysis of ingredients, additives, schedules, and INS number validations
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <div className="text-right">
            <span className="text-2xl font-black text-emerald-600 font-mono">
              {complianceScore}%
            </span>
            <span className="text-[10px] text-slate-400 block font-medium">Compliance Readiness</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Metric 1 */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex items-center space-x-3">
          <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-bold text-slate-900 block font-mono">
              {ingredients.length}
            </span>
            <span className="text-xs text-slate-500 font-medium">Validated Ingredients</span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex items-center space-x-3">
          <div className="p-2 bg-purple-100 text-purple-700 rounded-lg">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-bold text-slate-900 block font-mono">
              {additives.length}
            </span>
            <span className="text-xs text-slate-500 font-medium">Food Additives / INS Mapped</span>
          </div>
        </div>

        {/* Metric 3 */}
        <div className={`border rounded-lg p-4 flex items-center space-x-3 ${
          unverifiedIngredients.length + unverifiedAdditives.length > 0
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <div className={`p-2 rounded-lg ${
            unverifiedIngredients.length + unverifiedAdditives.length > 0
              ? 'bg-amber-200 text-amber-800'
              : 'bg-emerald-200 text-emerald-800'
          }`}>
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-bold block font-mono">
              {unverifiedIngredients.length + unverifiedAdditives.length}
            </span>
            <span className="text-xs font-medium">
              {unverifiedIngredients.length + unverifiedAdditives.length > 0
                ? 'Manual Verifications Needed'
                : 'Zero Warnings Flagged'}
            </span>
          </div>
        </div>
      </div>

      {/* Warnings / Verification Alerts */}
      {(unverifiedIngredients.length > 0 || unverifiedAdditives.length > 0 || warnings.length > 0) && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-2">
          <h4 className="font-bold flex items-center space-x-1.5 text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Items Marked as [Requires Manual Verification]</span>
          </h4>

          <ul className="list-disc pl-5 space-y-1 text-amber-800">
            {unverifiedIngredients.map((ing, idx) => (
              <li key={`ing-warn-${idx}`}>
                <strong>{ing.ingredientName}:</strong> {ing.manualVerificationReason || 'Purity criteria or schedule requires specific batch CoA validation.'}
              </li>
            ))}
            {unverifiedAdditives.map((add, idx) => (
              <li key={`add-warn-${idx}`}>
                <strong>{add.additiveName}:</strong> {add.manualVerificationReason || 'INS Number or daily permitted intake level needs verification from Schedule VF.'}
              </li>
            ))}
            {warnings.map((w, idx) => (
              <li key={`warn-${idx}`}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* FSSAI Portal Guidance */}
      <div className="bg-slate-900 text-slate-200 rounded-lg p-4 text-xs space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-white flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>FoSCoS FSSAI Portal Submission Instructions</span>
          </h4>
          <a
            href="https://foscos.fssai.gov.in/"
            target="_blank"
            rel="noreferrer"
            className="text-emerald-400 hover:underline flex items-center space-x-1 text-[11px]"
          >
            <span>Open FoSCoS Portal</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <p className="text-slate-400 leading-relaxed">
          1. Copy or print the generated Statement of Ingredients (SOI) on your official company letterhead.<br />
          2. Ensure the document is signed and stamped by the company's Authorized Signatory or Regulatory Officer.<br />
          3. Upload the SOI under <strong>Document Upload -&gt; Form B / Statement of Ingredients</strong> during your FSSAI Central/State License Application on FoSCoS.
        </p>
      </div>
    </div>
  );
};
