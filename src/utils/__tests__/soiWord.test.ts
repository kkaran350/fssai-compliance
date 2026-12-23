import { describe, expect, it } from 'vitest';
import { Packer } from 'docx';
import { strFromU8, unzipSync } from 'fflate';
import { buildSoiDocument, soiFileName } from '../soiWord';
import type { StatementData } from '../../types';

const data = {
  company: { companyName: 'Test Foods Pvt. Ltd.', address: 'Plot 1, Pune', phone: '1', email: 'a@b.c', website: '', fssaiLicenseNo: '10020011000123', gstin: '', logoDescription: '' },
  product: { productName: 'Daily Multi Capsule', categoryNo: '13.6', targetGroup: 'Adults', targetPhysiologicalCondition: 'General health', productFormat: 'Capsule', servingSize: '1 capsule' },
  ingredients: [{ id: '1', ingredientName: 'Vitamin C - L-ascorbic acid', schedule: 'Schedule I, Part A, S. No. 7 (i)', quantityUsed: '40 mg (50% RDA)', purityCriteria: '[State purity criteria: IP / BP / USP]', isVerified: true }],
  additives: [{ id: 'a', additiveName: 'Silicon dioxide', schedule: 'GMP Table', insNo: 'INS 551', permittedLevel: 'GMP', isVerified: true }],
  generatedMarkdown: '',
  generatedDate: '23 December 2026',
} as unknown as StatementData;

describe('SOI as Word', () => {
  it('contains the letterhead, both tables and the declaration, with placeholders highlighted', async () => {
    const buf = await Packer.toBuffer(buildSoiDocument(data));
    // A .docx is a zip; read the main document part.
    const xml = strFromU8(unzipSync(new Uint8Array(buf))['word/document.xml']);
    for (const t of ['TEST FOODS PVT. LTD.', 'STATEMENT OF INGREDIENTS AND ADDITIVES', 'Daily Multi Capsule', 'Vitamin C - L-ascorbic acid', 'INS 551', 'We hereby declare', 'Authorized Signatory']) {
      expect(xml).toContain(t);
    }
    expect(xml).toMatch(/<w:highlight w:val="yellow"\/>[\s\S]{0,400}\[State purity criteria/);
    expect(soiFileName(data, 'docx')).toBe('Statement_of_Ingredients_Daily_Multi_Capsule.docx');
  });
});
