import * as XLSX from 'xlsx';
import { FSSAI_NUTRA_DATABASE } from '../data/nutraDatabase';
import { NutraDatabaseEntry } from '../types';

export function generateNutraDatabaseExcel(): Uint8Array {
  const ingredientsRows = FSSAI_NUTRA_DATABASE
    .filter(item => item.category === 'Ingredient')
    .map((item, idx) => ({
      'S. No.': idx + 1,
      'Ingredient Name': item.name,
      'Synonyms': item.synonyms ? item.synonyms.join(', ') : '',
      'Schedule under Nutraceutical Regulations': item.schedule,
      'Purity Criteria Adopted': item.purityCriteria || 'As per IP/BP/USP',
      'ICMR-NIN 2020 Adult RDA': item.adultRdaICMR2020 || 'N/A',
      'FSSAI Max Permitted Limit per day': item.fssaiMaxLimit || 'As per Schedule',
      'Regulatory Notes': item.notes || ''
    }));

  const additivesRows = FSSAI_NUTRA_DATABASE
    .filter(item => item.category === 'Additive')
    .map((item, idx) => ({
      'S. No.': idx + 1,
      'Additive / Group Name': item.name,
      'Synonyms': item.synonyms ? item.synonyms.join(', ') : '',
      'Schedule under Nutraceutical Regulations': item.schedule,
      'INS No.': item.insNo || '[Requires Manual Verification]',
      'Permitted Levels / Limit per day': item.permittedLevel || 'GMP',
      'Regulatory Notes': item.notes || ''
    }));

  const wb = XLSX.utils.book_new();

  const wsIngredients = XLSX.utils.json_to_sheet(ingredientsRows);
  const wsAdditives = XLSX.utils.json_to_sheet(additivesRows);

  XLSX.utils.book_append_sheet(wb, wsIngredients, 'Nutraceutical Ingredients');
  XLSX.utils.book_append_sheet(wb, wsAdditives, 'Permitted Food Additives');

  const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(excelBuffer);
}

export function downloadNutraDatabaseExcel() {
  const buffer = generateNutraDatabaseExcel();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'NUtra Regulation Data base.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseUploadedExcelDatabase(file: File): Promise<NutraDatabaseEntry[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const entries: NutraDatabaseEntry[] = [];

        workbook.SheetNames.forEach(sheetName => {
          const sheet = workbook.Sheets[sheetName];
          const json: any[] = XLSX.utils.sheet_to_json(sheet);

          json.forEach(row => {
            const name = row['Ingredient Name'] || row['Additive / Group Name'] || row['Name'] || row['Ingredient'] || row['Additive'];
            if (name) {
              const schedule = row['Schedule under Nutraceutical Regulations'] || row['Schedule'] || 'Schedule under Nutraceutical Regulations';
              const insNo = row['INS No.'] || row['INS No'] || row['INS'];
              const isAdditive = Boolean(insNo || sheetName.toLowerCase().includes('additive'));

              entries.push({
                category: isAdditive ? 'Additive' : 'Ingredient',
                name: String(name).trim(),
                synonyms: row['Synonyms'] ? String(row['Synonyms']).split(',').map(s => s.trim()) : [],
                schedule: String(schedule).trim(),
                purityCriteria: row['Purity Criteria Adopted'] || row['Purity Criteria'],
                insNo: insNo ? String(insNo).trim() : undefined,
                permittedLevel: row['Permitted Levels / Limit per day'] || row['Permitted Level'],
                adultRdaICMR2020: row['ICMR-NIN 2020 Adult RDA'] || row['Adult RDA'],
                fssaiMaxLimit: row['FSSAI Max Permitted Limit per day'] || row['Max Limit'],
                notes: row['Regulatory Notes'] || row['Notes']
              });
            }
          });
        });

        resolve(entries);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
}
