/**
 * Convert the FSSAI Nutraceutical regulation workbook into structured entries.
 * Shared by scripts/build-regulations.ts (Node) and the "Upload workbook" button (browser).
 */
import * as XLSX from 'xlsx';
import { parseLimitText } from './limitParser';
import { normalize, tokens } from './text';
import { RegulationDatabase, RegulationEntry, ScheduleCode } from './types';

export function scheduleFor(sheet: string): ScheduleCode {
  const s = sheet.toLowerCase();
  if (/iv/.test(s) && /probiotic/.test(s)) return 'IV-Probiotics';
  if (/iv/.test(s) && /prebiotic/.test(s)) return 'IV-Prebiotics';
  if (/iii/.test(s) && /part a/.test(s)) return 'III-A';
  if (/iii/.test(s) && /part b/.test(s)) return 'III-B';
  if (/\bii\b/.test(s)) return 'II';
  if (/\bi\b/.test(s)) return 'I';
  throw new Error(`Unrecognised sheet name: ${sheet}`);
}

const clean = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, ' ').trim();
  return s.length ? s : null;
};

/** Find a column by a header prefix, tolerant of trailing spaces. */
function col(row: Record<string, unknown>, ...prefixes: string[]): unknown {
  for (const key of Object.keys(row)) {
    const k = key.trim().toLowerCase();
    if (prefixes.some((p) => k.startsWith(p.toLowerCase()))) return row[key];
  }
  return undefined;
}

/**
 * Fragments that are not a name on their own: "safed" (white) from "Jeera / safed" matched Safed Musli to
 * cumin, and "whey" from "Hydrolysed whey peptide" matched whey protein concentrate to the peptide.
 */
const GENERIC_ALIASES = new Set(['safed', 'whey', 'concentrates', 'hydrolysates', 'collagen and', 'medium chain']);

function addAlias(set: Set<string>, value: string | null | undefined) {
  if (!value) return;
  const n = normalize(value.replace(/\*/g, ''));
  // An alias must contain at least one identifying word: "extract" or "powder" alone would match anything.
  if (tokens(n, true).length === 0) return;
  if (GENERIC_ALIASES.has(n)) return;
  if (n.length >= 3) set.add(n);
  // Variant without a leading "l " / "d " / "dl " stereo prefix ("L-Arginine" -> "arginine").
  const stripped = n.replace(/^(l|d|dl)\s+/, '');
  if (stripped !== n && stripped.length >= 4) set.add(stripped);
  // "Sodium-L-ascorbate" is written "sodium ascorbate": drop an inner L- marker (not D-, which changes the form).
  const inner = n.replace(/\s+l\s+/g, ' ');
  if (inner !== n && inner.split(' ').length >= 2) set.add(inner);
}

/** "Withania somnifera (L.) Dunal. (Root, Extract)" -> ["withania somnifera"], plus any "Now known as" name. */
function binomials(botanical: string): string[] {
  const out: string[] = [];
  const firstTwo = botanical.match(/^([A-Z][a-z]+)\s+([a-z][a-z-]+)/);
  if (firstTwo && !['extract', 'powder', 'from'].includes(firstTwo[2])) out.push(`${firstTwo[1]} ${firstTwo[2]}`);
  for (const m of botanical.matchAll(/now known as\s+([A-Z][a-z]+)\s+([a-z][a-z-]+)/gi)) out.push(`${m[1]} ${m[2]}`);
  return out;
}

/**
 * The contents of the outermost brackets, nesting respected: "Copper oxide (copper (II) oxide, cupric oxide)"
 * gives "copper (II) oxide, cupric oxide", where a non-nesting regex would stop at "copper (II".
 */
export function outerBrackets(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') {
      if (depth++ === 0) start = i + 1;
    } else if (s[i] === ')' && depth > 0) {
      if (--depth === 0) out.push(s.slice(start, i));
    }
  }
  return out;
}

/**
 * A bracket that lists synonyms or members, "(copper (II) oxide, cupric oxide, black copper oxide)" or
 * "(docosahexaenoic acid - eicosapentaenoic acid - alpha - linolenic acid)", as separate names. A part
 * must be two words or one distinctive word, so fragments like "alpha" are not names.
 */
export function listedNames(bracket: string): string[] {
  // Only a bracket that lists several names: "(chocolate)" or "(from citrus fruit)" is a description.
  if (!/,|\s[–-]\s|\sand\s/.test(bracket)) return [];
  return bracket
    .split(/\s*,\s*|\s+[–-]\s+|\s+and\s+/)
    .map((x) => x.trim().replace(/^(?:(?:from|or|and|as|including|source:?)\s+)+/i, '').trim())
    .filter((x) => {
      if (/\d/.test(x)) return false; // chemical locants: "1,4-napthoquinone"
      const words = x.replace(/\(.*?\)/g, ' ').replace(/[.]/g, ' ').trim().split(/\s+/).filter(Boolean);
      if (words.some((w) => w.length === 1)) return false; // "C.A. Meyer", "E. purpurea"
      if (words.some((w) => /aceae$/i.test(w))) return false; // plant family, not an ingredient
      if (words.some((w) => /^(belonging|including|type|sources?)$/i.test(w))) return false;
      if (words.every((w) => /^(natural|mixed|synthetic|liquid|powder|extract|dry|oil)$/i.test(w))) return false;
      return words.length >= 2 || (words.length === 1 && words[0].length >= 8);
    });
}

function splitNames(s: string | null): string[] {
  if (!s) return [];
  return s
    .split(/\s*[/,;]\s*/)
    .map((x) => x.replace(/\(.*?\)/g, '').trim())
    .filter((x) => x.length >= 3);
}

function groupFor(schedule: ScheduleCode, citation: string): string {
  if (schedule === 'I') {
    if (/nucleotide/i.test(citation)) return 'Nucleotides';
    if (/amino/i.test(citation)) return 'Amino Acids and other nutrients';
    if (/part a/i.test(citation)) return 'Vitamins';
    return 'Minerals';
  }
  if (schedule === 'II') return 'Plant or botanicals';
  if (schedule === 'III-A' || schedule === 'III-B') return 'Molecules / isolates / extracts';
  if (schedule === 'IV-Prebiotics') return 'Prebiotics';
  return 'Probiotics';
}

/** Throws if a sheet name is not one of the known schedules, so a renamed sheet is never skipped silently. */
export function buildRegulationEntries(wb: XLSX.WorkBook): RegulationEntry[] {
  const entries: RegulationEntry[] = [];
  for (const sheetName of wb.SheetNames) {
    const schedule = scheduleFor(sheetName);
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], { defval: null });
    for (const row of rows) {
      const serialNo = Number(col(row, 'S. No'));
      const citation = clean(col(row, 'Schedule No'));
      if (!citation || !serialNo) continue;
      const limitText = col(row, 'Permitted');
      const limitStr = limitText === null || limitText === undefined ? null : String(limitText).trim() || null;
      const { limits, conditions } = parseLimitText(limitStr);
      const aliases = new Set<string>();

      let name: string;
      let commonName: string | null = null;
      let botanicalName: string | null = null;
      let nutrient: string | null = null;
      let form: string | null = null;

      if (schedule === 'I') {
        name = clean(col(row, 'Ingredient'))!;
        const group = groupFor(schedule, citation);
        if (group === 'Vitamins' || group === 'Minerals') {
          const idx = name.indexOf(' - ');
          nutrient = idx > 0 ? name.slice(0, idx).trim() : name;
          form = idx > 0 ? name.slice(idx + 3).trim() : null;
          if (form) {
            addAlias(aliases, form.split(' - ')[0]);
            addAlias(aliases, form.replace(/\(.*?\)/g, ' '));
            for (const p of outerBrackets(form)) {
              if (/^(i|ii|iii|iv|vi)$/i.test(p.trim())) continue;
              addAlias(aliases, p);
              for (const n of listedNames(p)) addAlias(aliases, n);
            }
            addAlias(aliases, `${nutrient} ${form.split(' - ')[0]}`);
          }
        } else {
          addAlias(aliases, name);
          addAlias(aliases, name.replace(/\(.*?\)/g, ' '));
          for (const p of name.matchAll(/\(([^)]+)\)/g)) addAlias(aliases, p[1].replace(/^=/, ''));
        }
      } else {
        commonName = clean(col(row, 'Common Name'));
        botanicalName = clean(col(row, 'Botanical Name'));
        const same = commonName && botanicalName && (normalize(botanicalName).includes(normalize(commonName.replace(/\(.*?\)/g, ''))) || normalize(commonName).includes(normalize(botanicalName)));
        name = commonName && botanicalName && !same ? `${commonName} (${botanicalName})` : (commonName ?? botanicalName ?? '');
        for (const c of splitNames(commonName)) addAlias(aliases, c);
        // Bracketed full names, e.g. "Bifidobacterium lactis (Bifidobacterium animalis subsp. lactis)"
        if (schedule === 'IV-Probiotics' || schedule === 'IV-Prebiotics') {
          for (const p of `${commonName ?? ''} ${botanicalName ?? ''}`.matchAll(/\(([^)]+)\)/g)) addAlias(aliases, p[1]);
        }
        if (botanicalName) {
          for (const b of binomials(botanicalName)) addAlias(aliases, b);
          // "Boswellia serrata – gum resin extract" -> "boswellia serrata"; "Alpha-lipoic acid" -> itself
          const beforeDash = botanicalName.split(/\s+[–-]\s+/)[0].replace(/\(.*?\)/g, ' ');
          addAlias(aliases, beforeDash);
          // "Aloe barbadensis / A. vera": write the abbreviated genus out ("aloe vera"); a bare "a vera" or
          // "a officinalis" would match any "... vera" or "... officinalis" plant. Lone plant parts are skipped.
          const genus = beforeDash.trim().match(/^([A-Z][a-z]+)\s/)?.[1];
          for (const c of splitNames(beforeDash)) {
            const t = c.trim();
            if (/^(crystals?|seeds?|leaf|leaves|roots?|bark|flowers?|fruits?)$/i.test(t)) continue;
            const abbreviated = t.match(/^([A-Z])\.?\s+(.*)$/);
            if (abbreviated) {
              if (genus && genus[0] === abbreviated[1]) addAlias(aliases, `${genus} ${abbreviated[2]}`);
              continue;
            }
            addAlias(aliases, c);
          }
          // Schedule III members listed in brackets: "Omega-3 fatty acids (docosahexaenoic acid - eicosapentaenoic acid ...)"
          if (schedule === 'III-A' || schedule === 'III-B') {
            for (const p of outerBrackets(botanicalName)) for (const n of listedNames(p)) addAlias(aliases, n);
          }
        }
      }

      const asterisk = /\*/.test(`${name}`);
      entries.push({
        id: `${schedule}:${serialNo}`,
        schedule,
        sheet: sheetName.trim(),
        serialNo,
        group: groupFor(schedule, citation),
        citation,
        name: name.replace(/\*/g, '').trim(),
        commonName,
        botanicalName: botanicalName?.replace(/\*/g, '').trim() ?? null,
        nutrient,
        form,
        aliases: [...aliases],
        limitText: limitStr,
        limits,
        conditions,
        asterisk,
      });
    }
  }
  return entries;
}

export function buildRegulationDatabase(wb: XLSX.WorkBook, source: string): RegulationDatabase {
  return { source, builtAt: new Date().toISOString(), entries: buildRegulationEntries(wb) };
}
