import * as XLSX from 'xlsx';
import { prepareDatabase, RegulationDatabase } from '../compliance';
import { buildRegulationDatabase } from '../compliance/workbook';

/**
 * Export the parsed regulation database for checking: each row shows the workbook text next to
 * what the engine read from it, so a reviewer can confirm the machine reading line by line.
 */
export function downloadRegulationExcel(db: RegulationDatabase) {
  const rows = db.entries.flatMap((e) => {
    const base = {
      'Entry ID': e.id,
      Name: e.name,
      Citation: e.citation,
      'Permitted range (workbook text)': e.limitText ?? '',
      Conditions: e.conditions.join('; '),
      'Synonyms used for matching': e.aliases.join(', '),
    };
    if (e.limits.length === 0) return [{ ...base, 'Read as': 'No limit given' }];
    return e.limits.map((l) => ({
      ...base,
      'Read as':
        l.kind === 'rda'
          ? `${l.minPct}% to ${l.maxPct}% of RDA`
          : l.kind === 'range'
            ? `${l.min ?? 'no minimum'} to ${l.max} ${l.unit}${l.basis ? ` (${l.basis})` : ''}${l.qualifier ? ` [${l.qualifier}]` : ''}`
            : l.kind === 'as-per-formulation'
              ? 'As per formulation (no numeric limit)'
              : 'NOT MACHINE-READABLE: check manually',
    }));
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Parsed regulations');
  XLSX.writeFile(wb, 'Parsed regulation database.xlsx');
}

/**
 * Read an uploaded regulation workbook in the browser with the same converter as
 * `npm run build:regulations`. Throws with a readable message if a sheet is not recognised.
 */
export async function parseUploadedRegulationWorkbook(file: File): Promise<RegulationDatabase> {
  const data = new Uint8Array(await file.arrayBuffer());
  const wb = XLSX.read(data, { type: 'array' });
  const db = buildRegulationDatabase(wb, `${file.name} (uploaded ${new Date().toLocaleDateString('en-IN')})`);
  if (db.entries.length === 0) throw new Error('No regulation rows found in this workbook.');
  return prepareDatabase(db);
}
