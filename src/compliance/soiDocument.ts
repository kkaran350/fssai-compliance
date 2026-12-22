/**
 * Reads a manufacturer's Statement of Ingredients (SOI) into a plain structure: product details and
 * the ingredient and additive rows exactly as written. Nothing here judges compliance; soiCheck.ts
 * compares what was declared with what the engine finds.
 *
 * Word (.docx) files are read directly from their XML. Text pasted from a Word or Excel table
 * arrives tab-separated and is read the same way. PDFs and scans are transcribed elsewhere (server)
 * into the same DeclaredSoi shape.
 */
import * as XLSX from 'xlsx';

export interface DeclaredRow {
  name: string;
  quantity: string;
  citation: string;
  insNo: string;
  /** "Permissible limits / RDA" column as written. */
  limit: string;
  /** "% RDA" column as written. */
  rdaPercent: string;
}

export interface DeclaredProduct {
  productName: string;
  categoryNo: string;
  categoryName: string;
  targetGroup: string;
  physiologicalCondition: string;
  productFormat: string;
  servingSize: string;
  servingsPerDay: string;
}

export interface DeclaredSoi {
  product: DeclaredProduct;
  ingredients: DeclaredRow[];
  additives: DeclaredRow[];
  /** Things the reader could not place, for the person to look at. */
  notes: string[];
}

export type SoiBlock = { type: 'p'; text: string } | { type: 'table'; rows: string[][] };

export const EMPTY_PRODUCT: DeclaredProduct = {
  productName: '',
  categoryNo: '',
  categoryName: '',
  targetGroup: '',
  physiologicalCondition: '',
  productFormat: '',
  servingSize: '',
  servingsPerDay: '',
};

// ---- Word (.docx) -------------------------------------------------------------------------

const decodeXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');

const tidy = (s: string) => s.replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

/** Paragraphs and tables of a document.xml body, in order. Nested tables are flattened into their cell. */
export function blocksFromDocumentXml(xml: string): SoiBlock[] {
  const blocks: SoiBlock[] = [];
  const tableStack: { rows: string[][]; row: string[] | null; cell: string[] | null }[] = [];
  let para: string[] = [];
  let inText = false;
  const tagRe = /<(\/?)(w:[a-zA-Z]+)\b[^>]*?(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(xml))) {
    const [, close, tag, selfClose, text] = m;
    if (text !== undefined) {
      if (inText) para.push(decodeXml(text));
      continue;
    }
    const t = tableStack[tableStack.length - 1];
    if (tag === 'w:t') inText = !close && !selfClose;
    else if (tag === 'w:tab' && !close) para.push('\t');
    else if ((tag === 'w:br' || tag === 'w:cr') && !close) para.push('\n');
    else if (tag === 'w:p' && (close || selfClose)) {
      const text = para.join('');
      para = [];
      if (t?.cell) t.cell.push(text);
      else if (tidy(text)) blocks.push({ type: 'p', text: tidy(text) });
    } else if (tag === 'w:tbl') {
      if (!close) tableStack.push({ rows: [], row: null, cell: null });
      else {
        const done = tableStack.pop()!;
        const parent = tableStack[tableStack.length - 1];
        if (parent?.cell) parent.cell.push(done.rows.map((r) => r.join(' ')).join('\n'));
        else blocks.push({ type: 'table', rows: done.rows });
      }
    } else if (tag === 'w:tr' && t) {
      if (!close) t.row = [];
      else if (t.row) {
        t.rows.push(t.row);
        t.row = null;
      }
    } else if (tag === 'w:tc' && t) {
      if (!close) t.cell = [];
      else if (t.cell && t.row) {
        t.row.push(tidy(t.cell.join('\n')));
        t.cell = null;
      }
    }
  }
  return blocks;
}

/** The body of a .docx file (bytes), or throws when it is not a Word 2007+ document. */
export function blocksFromDocx(bytes: Uint8Array): SoiBlock[] {
  let zip: ReturnType<typeof XLSX.CFB.read>;
  try {
    zip = XLSX.CFB.read(bytes, { type: 'array' });
  } catch {
    throw Object.assign(new Error('Not a readable .docx file.'), { status: 400 });
  }
  const i = zip.FullPaths.findIndex((p) => p.endsWith('/word/document.xml'));
  if (i < 0) throw Object.assign(new Error('Not a Word .docx file (word/document.xml is missing). Save older .doc files as .docx first.'), { status: 400 });
  const content = zip.FileIndex[i].content as Uint8Array;
  return blocksFromDocumentXml(new TextDecoder('utf-8').decode(content));
}

// ---- Pasted text ---------------------------------------------------------------------------

/** Text copied from a Word/Excel table (tab-separated) or a Markdown table (pipes); other lines are paragraphs. */
export function blocksFromText(text: string): SoiBlock[] {
  const blocks: SoiBlock[] = [];
  let table: string[][] | null = null;
  const flush = () => {
    if (table && table.length) blocks.push({ type: 'table', rows: table });
    table = null;
  };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    let cells: string[] | null = null;
    if (line.includes('\t')) cells = line.split('\t').map((c) => c.trim());
    else if (/^\s*\|.*\|\s*$/.test(line)) {
      if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue; // Markdown separator row
      cells = line.trim().slice(1, -1).split('|').map((c) => c.trim());
    }
    if (cells && cells.filter(Boolean).length >= 2) {
      (table ??= []).push(cells);
    } else {
      flush();
      if (line.trim()) blocks.push({ type: 'p', text: tidy(line) });
    }
  }
  flush();
  return blocks;
}

// ---- Blocks to a declared SOI --------------------------------------------------------------

/** 'source' is the botanical / chemical source column; it is added to the name in brackets. */
type Column = keyof DeclaredRow | 'source';

/** Which column a header cell names. Order matters: "% RDA" before "RDA", "INS" before "name". */
function columnFor(header: string): Column | null {
  const h = header.toLowerCase().replace(/\s+/g, ' ');
  if (!h.trim()) return null;
  // "Chemical component source as per FSSR (for botanicals mention part of the plant used)".
  if (/source|part of the plant/.test(h) && !/fssr std|standard no|reference no|permitted to use/.test(h)) return 'source';
  if (/%\s*rda|rda\s*achiev|% of rda/.test(h)) return 'rdaPercent';
  if (/\bins\b/.test(h)) return 'insNo';
  if (/permissible|limit|rda|maximum|max\.? level|gmp/.test(h)) return 'limit';
  if (/quantit|per serving|amount|dose/.test(h)) return 'quantity';
  if (/fssr|reference|schedule|standard|regulation|permitted to use|std\.? ?no/.test(h)) return 'citation';
  if (/ingredient|additive|name|compound|component/.test(h)) return 'name';
  return null;
}

const SERIAL_HEADER = /^(s\.?\s*no\.?|sr\.?\s*no\.?|sl\.?\s*no\.?|sr\.|no\.?|serial)$/i;

interface Header {
  rowIndex: number;
  columns: (Column | null)[];
  isAdditive: boolean;
}

function findHeader(rows: string[][]): Header | null {
  for (let r = 0; r < Math.min(rows.length, 4); r++) {
    const columns = rows[r].map((c) => (SERIAL_HEADER.test(c.trim()) ? null : columnFor(c)));
    const found = new Set(columns.filter(Boolean));
    if (found.has('name') && (found.has('citation') || found.has('insNo') || found.has('quantity'))) {
      // Take the first column of each kind; later duplicates (e.g. a "Source" column) are ignored.
      const seen = new Set<Column>();
      const unique = columns.map((c) => (c && !seen.has(c) ? (seen.add(c), c) : null));
      const isAdditive = rows[r].some((c) => /additive/i.test(c)) || found.has('insNo');
      return { rowIndex: r, columns: unique, isAdditive };
    }
  }
  return null;
}

const PLACEHOLDER = /^(-+|–|—|n\/?a|nil|none|\*+)$/i;
const clean = (s: string | undefined) => {
  const t = (s ?? '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return PLACEHOLDER.test(t) ? '' : t;
};

function rowsFromTable(rows: string[][], header: Header): DeclaredRow[] {
  const out: DeclaredRow[] = [];
  for (const cells of rows.slice(header.rowIndex + 1)) {
    const row: DeclaredRow = { name: '', quantity: '', citation: '', insNo: '', limit: '', rdaPercent: '' };
    let source = '';
    header.columns.forEach((col, i) => {
      if (col === 'source') source = clean(cells[i]);
      else if (col) row[col] = clean(cells[i]);
    });
    if (source && row.name && !row.name.toLowerCase().includes(source.toLowerCase())) row.name = `${row.name} (${source})`;
    // Sub-header rows ("Men"), section rows, signature rows.
    if (!row.name || columnFor(row.name) === 'name' || /signature|authori[sz]ed/i.test(row.name)) continue;
    if (!row.citation && !row.quantity && !row.insNo && !row.limit) continue;
    row.name = row.name.replace(/^\d+[.)]\s*/, '');
    out.push(row);
  }
  return out;
}

/** "Label: value" pairs from paragraphs ("4. Serving Size: 10 g") and two-column tables. */
function labelledValues(blocks: SoiBlock[]): [string, string][] {
  const pairs: [string, string][] = [];
  for (const b of blocks) {
    if (b.type === 'p') {
      for (const line of b.text.split('\n')) {
        const m = line.match(/^\s*(?:\d+[.)]\s*)?([^:]{3,80}?)\s*(?::|–|—|-{1,2})\s*(.*)$/);
        if (m) pairs.push([m[1], m[2]]);
      }
    } else if (!findHeader(b.rows)) {
      for (const r of b.rows) {
        const cells = r.filter((c) => c.trim());
        if (cells.length === 2) pairs.push([cells[0], cells[1]]);
        else if (cells.length === 1) {
          const m = cells[0].match(/^([^:]{3,80}?)\s*(?::|–|—|-{1,2})\s*(.+)$/);
          if (m) pairs.push([m[1], m[2]]);
        }
      }
    }
  }
  return pairs;
}

const CATEGORY_NO = /\b(\d{1,2}\.\d{1,2}(?:\.\d{1,2})*)\b/;

function productFrom(blocks: SoiBlock[]): DeclaredProduct {
  const p: DeclaredProduct = { ...EMPTY_PRODUCT };
  const set = (k: keyof DeclaredProduct, v: string) => {
    const t = clean(v);
    if (t && !p[k]) p[k] = t;
  };
  for (const [labelRaw, value] of labelledValues(blocks)) {
    const label = labelRaw.toLowerCase();
    if (/serving size\s*(?:and|&)/.test(label)) {
      set('servingSize', value);
      set('servingsPerDay', value);
    } else if (/serving size/.test(label)) set('servingSize', value);
    else if (/servings? per day|no\.? of (recommended )?servings|recommended servings?/.test(label)) set('servingsPerDay', value);
    else if (/category/.test(label)) {
      const no = value.match(CATEGORY_NO)?.[1];
      if (no && !p.categoryNo) p.categoryNo = no;
      if (/name|type/.test(label) || !no) set('categoryName', value.replace(CATEGORY_NO, '').replace(/\(\s*\)/g, ''));
    } else if (/type of (the )?food/.test(label)) set('categoryName', value);
    else if (/physiolog|physical condition/.test(label)) set('physiologicalCondition', value);
    else if (/target/.test(label)) set('targetGroup', value);
    else if (/format|product form|dosage form/.test(label)) set('productFormat', value);
    else if (/name of the (food )?product|generic name|product name/.test(label)) set('productName', value);
  }
  return p;
}

/** Product details and rows from document blocks. */
export function declaredSoiFromBlocks(blocks: SoiBlock[]): DeclaredSoi {
  const ingredients: DeclaredRow[] = [];
  const additives: DeclaredRow[] = [];
  const notes: string[] = [];
  let lastHeading = '';
  for (const b of blocks) {
    if (b.type === 'p') {
      lastHeading = b.text;
      continue;
    }
    const header = findHeader(b.rows);
    if (!header) continue;
    const rows = rowsFromTable(b.rows, header);
    const additive = header.isAdditive || /additive/i.test(lastHeading);
    (additive ? additives : ingredients).push(...rows);
    lastHeading = '';
  }
  if (!ingredients.length && !additives.length) notes.push('No ingredient or additive table was found. Tables need a header row with the ingredient name and the FSSR reference.');
  return { product: productFrom(blocks), ingredients, additives, notes };
}

/** A DeclaredSoi from untrusted JSON (the browser, or a model's transcription): strings only, bounded sizes. */
export function sanitizeDeclaredSoi(input: unknown): DeclaredSoi {
  const o = (input ?? {}) as Record<string, any>;
  const str = (v: unknown, max = 600) => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\s+/g, ' ').trim().slice(0, max);
  const product = { ...EMPTY_PRODUCT };
  for (const k of Object.keys(EMPTY_PRODUCT) as (keyof DeclaredProduct)[]) product[k] = str(o.product?.[k]);
  const rows = (v: unknown): DeclaredRow[] =>
    (Array.isArray(v) ? v : [])
      .slice(0, 200)
      .map((r: any) => ({
        name: str(r?.name, 300),
        quantity: str(r?.quantity, 100),
        citation: str(r?.citation),
        insNo: str(r?.insNo, 50),
        limit: str(r?.limit, 300),
        rdaPercent: str(r?.rdaPercent, 50),
      }))
      .map((r) => ({ ...r, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, PLACEHOLDER.test(v) ? '' : v])) }) as DeclaredRow)
      .filter((r) => r.name);
  return {
    product,
    ingredients: rows(o.ingredients),
    additives: rows(o.additives),
    notes: (Array.isArray(o.notes) ? o.notes : []).slice(0, 20).map((n: unknown) => str(n, 300)).filter(Boolean),
  };
}
