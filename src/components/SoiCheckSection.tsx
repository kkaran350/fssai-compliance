import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSearch,
  FileUp,
  Loader2,
  RefreshCw,
  Wand2,
  XCircle,
} from 'lucide-react';
import type { RegulationDatabase } from '../compliance';
import type { SoiCheckReport, SoiCheckRow } from '../compliance/soiCheck';
import type { DeclaredProduct, DeclaredSoi } from '../compliance/soiDocument';
import type { ProductDetails } from '../types';

interface CheckResponse {
  source: 'docx' | 'text' | 'ai' | 'edited';
  declared: DeclaredSoi;
  report: Omit<SoiCheckReport, 'engineReport'>;
  unitWeight: string | null;
  additiveBasis: string;
}

interface Props {
  customDb: RegulationDatabase | null;
  /** Load the declared formulation into the generator, to produce a corrected SOI. */
  onOpenInGenerator: (product: ProductDetails, formulationText: string) => void;
}

type Status = 'pass' | 'review' | 'fail';

const STATUS_STYLE: Record<Status, { badge: string; text: string; label: string; Icon: typeof CheckCircle2 }> = {
  pass: { badge: 'bg-emerald-100 text-emerald-800 border-emerald-300', text: 'text-emerald-700', label: 'Correct', Icon: CheckCircle2 },
  review: { badge: 'bg-amber-100 text-amber-900 border-amber-300', text: 'text-amber-700', label: 'Check', Icon: AlertTriangle },
  fail: { badge: 'bg-red-100 text-red-800 border-red-300', text: 'text-red-700', label: 'Fix', Icon: XCircle },
};

const FIELD_LABEL: Record<string, string> = {
  citation: 'Citation',
  ins: 'INS',
  limit: 'Limit',
  rda: '% RDA',
  quantity: 'Quantity',
  engine: 'Regulation',
  row: 'Table',
};

const PRODUCT_FIELDS: [keyof DeclaredProduct, string][] = [
  ['productName', 'Product name'],
  ['categoryNo', 'Food category no.'],
  ['targetGroup', 'Target group'],
  ['productFormat', 'Format'],
  ['servingSize', 'Serving size'],
  ['servingsPerDay', 'Servings per day'],
];

const SOURCE_TEXT: Record<CheckResponse['source'], string> = {
  docx: 'Read from the Word file.',
  text: 'Read from the pasted text.',
  ai: 'Transcribed from the PDF or image by an AI model: compare the rows with the document.',
  edited: 'Re-checked with your edits.',
};

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function Badge({ status }: { status: Status }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded border ${s.badge}`}>
      <s.Icon className="w-3 h-3" />
      {s.label}
    </span>
  );
}

function formulationText(soi: DeclaredSoi, rows: SoiCheckRow[]): string {
  const line = (r: SoiCheckRow) => `- ${r.declared.name}${r.declared.quantity ? ` - ${r.declared.quantity}` : ''}`;
  return [
    'Active Ingredients:',
    ...rows.filter((r) => r.table === 'ingredient').map(line),
    'Excipients:',
    ...rows.filter((r) => r.table === 'additive').map(line),
  ].join('\n');
}

function downloadReport(res: CheckResponse) {
  const wb = XLSX.utils.book_new();
  const p = res.report.product;
  const info: (string | number)[][] = [
    ['SOI check', new Date().toLocaleDateString('en-IN')],
    ['Product', p.productName],
    ['Food category', `${p.categoryNo} ${p.categoryName}`.trim()],
    ['Target group', p.targetGroup],
    ['Format', p.productFormat],
    ['Serving size', p.servingSize],
    ['Servings per day', p.servingsPerDay],
    [],
    ['Rows correct', res.report.summary.pass],
    ['Rows to check', res.report.summary.review],
    ['Rows to fix', res.report.summary.fail],
    [],
    ['Product findings'],
    ...res.report.productFindings.map((f) => [f.status.toUpperCase(), f.message]),
    ...res.report.notes.map((n) => ['NOTE', n]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(info), 'Summary');
  const rows = res.report.rows.flatMap((r) =>
    r.findings.map((f, i) => ({
      Table: r.table === 'ingredient' ? 'Ingredient' : 'Additive',
      'S.No.': i === 0 ? r.index : '',
      Name: i === 0 ? r.declared.name : '',
      'Row status': i === 0 ? r.status.toUpperCase() : '',
      'Declared citation': i === 0 ? r.declared.citation : '',
      'Correct citation': i === 0 ? r.engine.citation ?? '' : '',
      'Declared INS': i === 0 ? r.declared.insNo : '',
      'Correct INS': i === 0 ? r.engine.insNo ?? '' : '',
      'Declared limit': i === 0 ? r.declared.limit : '',
      Check: FIELD_LABEL[f.field] ?? f.field,
      Status: f.status.toUpperCase(),
      Finding: f.message,
    })),
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Rows');
  const safe = (p.productName || 'SOI').replace(/[^\w-]+/g, '_').slice(0, 40);
  XLSX.writeFile(wb, `SOI_check_${safe}.xlsx`);
}

export const SoiCheckSection: React.FC<Props> = ({ customDb, onOpenInGenerator }) => {
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState('');
  const [usePaste, setUsePaste] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResponse | null>(null);
  const [product, setProduct] = useState<DeclaredProduct | null>(null);
  const [onlyIssues, setOnlyIssues] = useState(false);

  const run = async (body: Record<string, unknown>) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/check-soi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, regulationDb: customDb ?? undefined }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'The SOI could not be checked.');
      setResult(json.data);
      setProduct(json.data.declared.product);
    } catch (e: any) {
      setError(e.message || 'Server error.');
    } finally {
      setLoading(false);
    }
  };

  const check = async () => {
    if (usePaste) {
      if (!pasted.trim()) return setError('Paste the SOI first.');
      return run({ text: pasted });
    }
    if (!file) return setError('Choose a file first.');
    if (file.size > 15 * 1024 * 1024) return setError('The file is larger than 15 MB.');
    const fileBase64 = await readAsBase64(file);
    return run({ fileBase64, fileName: file.name, mimeType: file.type });
  };

  const recheck = () => result && product && run({ declared: { ...result.declared, product } });

  const edited = useMemo(
    () => !!result && !!product && PRODUCT_FIELDS.some(([k]) => product[k] !== result.declared.product[k]),
    [result, product],
  );

  const openInGenerator = () => {
    if (!result) return;
    const p = result.report.product;
    const ctx = result.report.context;
    onOpenInGenerator(
      {
        productName: p.productName,
        categoryNo: ctx.categoryNo,
        targetGroup: p.targetGroup,
        targetPhysiologicalCondition: p.physiologicalCondition,
        productFormat: p.productFormat,
        servingSize: ctx.servingSize,
        servingsPerDay: ctx.servingsPerDay,
      },
      formulationText(result.declared, result.report.rows),
    );
  };

  const rows = result ? result.report.rows.filter((r) => !onlyIssues || r.status !== 'pass') : [];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex items-center space-x-3">
          <div className="p-2 bg-indigo-600 text-white rounded-lg">
            <FileSearch className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-800">Check an existing SOI</h2>
            <p className="text-xs text-slate-500">
              Upload a Statement of Ingredients. Every citation, INS number, limit and %RDA is compared with the regulation.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex gap-2 text-xs">
            <button
              onClick={() => setUsePaste(false)}
              className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${!usePaste ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}
            >
              <FileUp className="w-3.5 h-3.5" /> Upload file
            </button>
            <button
              onClick={() => setUsePaste(true)}
              className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${usePaste ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" /> Paste text
            </button>
          </div>

          {!usePaste ? (
            <label className="block border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl p-6 text-center cursor-pointer transition">
              <FileUp className="w-8 h-8 mx-auto text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">{file ? file.name : 'Choose the SOI file'}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Word (.docx) is read directly. PDF and scanned images are transcribed by AI (needs the Gemini key on the server). Save old .doc files as .docx.
              </p>
              <input
                type="file"
                accept=".docx,.pdf,.png,.jpg,.jpeg,.webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,image/*"
                className="hidden"
                data-testid="soi-file"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setError(null);
                }}
              />
            </label>
          ) : (
            <textarea
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              rows={10}
              placeholder={'Copy the whole SOI from Word (product details and tables) and paste it here.\nTables copied from Word or Excel keep their columns.'}
              className="w-full text-xs font-mono border border-slate-300 rounded-lg p-3 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          )}

          {error && <div className="text-xs bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">{error}</div>}

          <button
            onClick={check}
            disabled={loading}
            className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSearch className="w-4 h-4" />}
            Check SOI
          </button>
        </div>
      </div>

      {result && product && (
        <div id="soi-check-result" className="space-y-6">
          {/* Summary */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900">{result.report.product.productName || 'Untitled product'}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{SOURCE_TEXT[result.source]}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => downloadReport(result)} className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" /> Download report (.xlsx)
                </button>
                <button onClick={openInGenerator} className="text-xs font-medium px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5" /> Generate a corrected SOI
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3" data-testid="soi-check-summary">
              {(['fail', 'review', 'pass'] as Status[]).map((s) => (
                <div key={s} className={`rounded-lg border px-4 py-3 ${STATUS_STYLE[s].badge}`}>
                  <div className="text-2xl font-extrabold">{result.report.summary[s]}</div>
                  <div className="text-[11px] font-semibold">
                    {s === 'fail' ? 'rows to fix' : s === 'review' ? 'rows to check' : 'rows correct'}
                  </div>
                </div>
              ))}
            </div>

            {(result.report.productFindings.length > 0 || result.report.notes.length > 0) && (
              <ul className="space-y-1.5">
                {result.report.productFindings.map((f, i) => (
                  <li key={i} className={`text-xs flex gap-2 ${STATUS_STYLE[f.status as Status].text}`}>
                    <Badge status={f.status as Status} />
                    <span>{f.message}</span>
                  </li>
                ))}
                {result.report.notes.map((n, i) => (
                  <li key={`n${i}`} className="text-xs text-slate-600 flex gap-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded border bg-slate-100 border-slate-300">Note</span>
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* Product details, editable */}
            <div className="border-t border-slate-200 pt-4">
              <p className="text-xs font-semibold text-slate-700 mb-2">Product details as read. Correct them and re-check if needed.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {PRODUCT_FIELDS.map(([k, label]) => (
                  <label key={k} className="text-[11px] text-slate-600 space-y-1">
                    <span className="font-medium">{label}</span>
                    <input
                      value={product[k]}
                      onChange={(e) => setProduct({ ...product, [k]: e.target.value })}
                      className="w-full text-xs border border-slate-300 rounded-md px-2 py-1.5 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </label>
                ))}
              </div>
              {edited && (
                <button onClick={recheck} disabled={loading} className="mt-3 text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1.5">
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Re-check with these details
                </button>
              )}
              <p className="text-[11px] text-slate-500 mt-2">
                Checked as category {result.report.context.categoryNo}, serving {result.report.context.servingSize || 'unknown'}, {result.report.context.servingsPerDay} serving(s) a day.
                {result.unitWeight ? ` Unit weight for additive limits: ${result.unitWeight}.` : ''}
              </p>
            </div>
          </div>

          {/* Rows */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">Row by row</h3>
              <label className="text-xs text-slate-600 flex items-center gap-2">
                <input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />
                Only rows with problems
              </label>
            </div>
            <div className="divide-y divide-slate-200" data-testid="soi-check-rows">
              {rows.map((r) => (
                <div key={`${r.declaredTable}-${r.index}-${r.declared.name}`} className="px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-4 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Badge status={r.status} />
                      <span className="text-[10px] uppercase tracking-wide text-slate-500">
                        {r.declaredTable === 'ingredient' ? 'Ingredient' : 'Additive'} {r.index}
                      </span>
                    </div>
                    <div className="font-semibold text-sm text-slate-900">{r.declared.name}</div>
                    <dl className="text-[11px] text-slate-600 space-y-0.5">
                      {r.declared.quantity && (
                        <div><dt className="inline font-medium">Quantity: </dt><dd className="inline">{r.declared.quantity}</dd></div>
                      )}
                      <div><dt className="inline font-medium">Declared: </dt><dd className="inline">{r.declared.citation || '—'}</dd></div>
                      {r.declared.insNo && <div><dt className="inline font-medium">INS: </dt><dd className="inline">{r.declared.insNo}</dd></div>}
                      {r.declared.limit && <div><dt className="inline font-medium">Limit: </dt><dd className="inline">{r.declared.limit}</dd></div>}
                      {r.declared.rdaPercent && <div><dt className="inline font-medium">% RDA: </dt><dd className="inline">{r.declared.rdaPercent}</dd></div>}
                    </dl>
                  </div>
                  <ul className="lg:col-span-8 space-y-1.5">
                    {r.findings.map((f, i) => (
                      <li key={i} className="text-xs flex gap-2">
                        <span className={`shrink-0 w-20 font-semibold ${STATUS_STYLE[f.status as Status].text}`}>
                          {FIELD_LABEL[f.field] ?? f.field}
                        </span>
                        <span className={f.status === 'pass' ? 'text-slate-600' : 'text-slate-900'}>{f.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {!rows.length && <p className="px-6 py-6 text-xs text-slate-500">No rows with problems.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
