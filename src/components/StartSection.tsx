import React from 'react';
import { ArrowRight, CheckCircle2, ClipboardList, FilePlus2, FileSearch, ListChecks, ShieldCheck } from 'lucide-react';
import { GLOSSARY } from '../data/glossary';

interface Props {
  onGenerate: () => void;
  onCheck: () => void;
}

const STEPS = [
  { Icon: ClipboardList, title: 'You give us the details', text: 'Either your recipe, or an SOI you have already written (a Word file, PDF or even a phone photo).' },
  { Icon: ListChecks, title: 'Every line is checked', text: 'Each ingredient and additive is compared with the FSSAI regulations: is it allowed, is the amount within the limit, is it cited correctly.' },
  { Icon: CheckCircle2, title: 'You get a clear answer', text: 'A ready Statement of Ingredients, or a list of what to fix, with the rule behind each point.' },
];

const choice =
  'group text-left bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-sm hover:border-brand-400 hover:shadow-md transition focus:outline-none focus:ring-2 focus:ring-brand-500';

export const StartSection: React.FC<Props> = ({ onGenerate, onCheck }) => (
  <div className="space-y-8">
    <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-8 shadow-sm">
      <div className="max-w-3xl space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-brand-700 bg-brand-50 border border-brand-100 rounded-full px-3 py-1">
          <ShieldCheck className="w-3.5 h-3.5" /> New to this? Start here.
        </div>
        <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">
          Get your Statement of Ingredients right the first time
        </h2>
        <p className="text-slate-600 leading-relaxed">
          When you apply for an FSSAI food licence, or add a product to one, FSSAI asks for a <strong>Statement of Ingredients (SOI)</strong>:
          a list of everything in the product, how much of each, and which rule allows it. Mistakes in it are a common reason applications
          are sent back. This tool writes the SOI for you, or checks one you already have, and explains anything that is wrong in plain words.
        </p>
      </div>
    </section>

    <section>
      <h2 className="text-sm font-semibold text-slate-900 mb-3">What would you like to do?</h2>
      <div className="grid md:grid-cols-2 gap-4">
        <button onClick={onGenerate} className={choice} data-testid="start-generate">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-brand-50 text-brand-700 ring-1 ring-brand-100 flex items-center justify-center shrink-0">
              <FilePlus2 className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">I have a recipe. Make the SOI for me.</div>
              <p className="text-sm text-slate-600">
                Enter your company, the product and its ingredients with amounts. You get a finished SOI to download or print.
              </p>
              <p className="text-xs text-slate-500">You will need: FSSAI licence number, product name and type, serving size, and the ingredient list with amounts per serving.</p>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 group-hover:gap-2 transition-all">
                Start <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </div>
        </button>

        <button onClick={onCheck} className={choice} data-testid="start-check">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-brand-50 text-brand-700 ring-1 ring-brand-100 flex items-center justify-center shrink-0">
              <FileSearch className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">I already have an SOI. Check it.</div>
              <p className="text-sm text-slate-600">
                Upload it and every line is compared with the regulations. You see what is right, what is wrong, and how to fix it.
              </p>
              <p className="text-xs text-slate-500">You will need: the SOI as a Word file (.docx), a PDF, or a clear photo or scan.</p>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 group-hover:gap-2 transition-all">
                Start <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </div>
        </button>
      </div>
    </section>

    <section>
      <h2 className="text-sm font-semibold text-slate-900 mb-3">How it works</h2>
      <ol className="grid md:grid-cols-3 gap-4">
        {STEPS.map(({ Icon, title, text }, i) => (
          <li key={title} className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-brand-700">
              <span className="w-6 h-6 rounded-full bg-brand-600 text-white text-xs font-semibold flex items-center justify-center">{i + 1}</span>
              <Icon className="w-4 h-4" />
            </div>
            <div className="mt-3 font-medium text-slate-900">{title}</div>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-slate-500">
        The checks follow fixed rules taken from the regulations, so the same SOI always gets the same answer, and every point names the rule
        it comes from. When the rules alone cannot decide something, it is marked <strong>"Needs checking"</strong> for a person to look at.
        This tool helps you prepare; it does not replace FSSAI's own review.
      </p>
    </section>

    <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6" data-testid="glossary">
      <h2 className="text-sm font-semibold text-slate-900">Words you will see</h2>
      <p className="text-xs text-slate-500 mt-0.5">You can also point at (or tap) the <span className="font-semibold">ⓘ</span> next to these words anywhere in the app.</p>
      <dl className="mt-4 grid md:grid-cols-2 gap-x-8 gap-y-4">
        {Object.values(GLOSSARY).map((g) => (
          <div key={g.term}>
            <dt className="text-sm font-medium text-slate-900">{g.term}</dt>
            <dd className="text-sm text-slate-600 mt-0.5">{g.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  </div>
);
