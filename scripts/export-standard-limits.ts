/**
 * Writes the product-standard limits workbook (see src/utils/standardsExcel.ts):
 *   npm run export:limits -- [output.xlsx]
 */
import * as XLSX from 'xlsx';
import { LIMITS_WORKBOOK_NAME, buildLimitsWorkbook } from '../src/utils/standardsExcel';

const out = process.argv[2] ?? LIMITS_WORKBOOK_NAME;
XLSX.writeFile(buildLimitsWorkbook(), out);
console.log(`wrote ${out}`);
