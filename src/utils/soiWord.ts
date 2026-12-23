/**
 * The generated Statement of Ingredients as a Word document (.docx), laid out like the on-screen SOI:
 * letterhead, title, product details, the ingredient and additive tables, declaration and signature.
 * Built in the browser; nothing is sent anywhere. Placeholders the user must fill in ("[State purity
 * criteria ...]", "[Requires Manual Verification]") are highlighted yellow.
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { StatementData } from '../types';

const FONT = 'Calibri';
const isPlaceholder = (t: string) => /^\s*\[.*\]\s*$/.test(t) || /Requires Manual Verification/i.test(t);

function run(text: string, opts: { bold?: boolean; size?: number; color?: string } = {}) {
  return new TextRun({
    text,
    font: FONT,
    bold: opts.bold,
    size: opts.size ?? 20,
    color: opts.color,
    highlight: isPlaceholder(text) ? 'yellow' : undefined,
  });
}

const para = (text: string, opts: { bold?: boolean; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; after?: number; color?: string } = {}) =>
  new Paragraph({ alignment: opts.align, spacing: { after: opts.after ?? 60 }, children: [run(text, opts)] });

const border = { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' };
const borders = { top: border, bottom: border, left: border, right: border };

function cell(text: string, opts: { header?: boolean; width: number; center?: boolean }) {
  return new TableCell({
    width: { size: opts.width, type: WidthType.PERCENTAGE },
    borders,
    shading: opts.header ? { type: ShadingType.CLEAR, color: 'auto', fill: 'E2E8F0' } : undefined,
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    children: [
      new Paragraph({
        alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: [run(text || '-', { bold: opts.header, size: opts.header ? 18 : 19 })],
      }),
    ],
  });
}

function table(headers: string[], widths: number[], rows: string[][]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, { header: true, width: widths[i], center: i === 0 })) }),
      ...rows.map((r) => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, { width: widths[i], center: i === 0 })) })),
    ],
  });
}

function detailsTable(pairs: [string, string][]) {
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: none, bottom: none, left: none, right: none };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: pairs.map(
      ([k, v]) =>
        new TableRow({
          children: [
            new TableCell({ width: { size: 34, type: WidthType.PERCENTAGE }, borders: noBorders, children: [para(k, { bold: true, after: 40 })] }),
            new TableCell({ width: { size: 66, type: WidthType.PERCENTAGE }, borders: noBorders, children: [para(v || '-', { after: 40 })] }),
          ],
        }),
    ),
  });
}

export function buildSoiDocument(data: StatementData): Document {
  const { company: c, product: p } = data;
  const contact = [c.phone && `Ph: ${c.phone}`, c.email && `Email: ${c.email}`, c.website].filter(Boolean).join('   |   ');
  const ids = [c.fssaiLicenseNo && `FSSAI Lic. No.: ${c.fssaiLicenseNo}`, c.gstin && `GSTIN: ${c.gstin}`].filter(Boolean).join('   |   ');

  return new Document({
    creator: c.companyName || 'FSSAI Compliance',
    title: `Statement of Ingredients - ${p.productName}`,
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: [
      {
        properties: { page: { margin: { top: 900, bottom: 900, left: 900, right: 900 } } },
        children: [
          para((c.companyName || '').toUpperCase(), { bold: true, size: 30, after: 40 }),
          ...(c.address ? [para(c.address, { size: 18, after: 20 })] : []),
          ...(contact ? [para(contact, { size: 18, after: 20 })] : []),
          ...(ids ? [para(ids, { size: 18, bold: true, after: 120 })] : []),
          new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: '0F172A' } }, spacing: { after: 240 }, children: [] }),
          new Paragraph({
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [run('STATEMENT OF INGREDIENTS AND ADDITIVES', { bold: true, size: 28 })],
          }),
          para('(Submitted for FSSAI Licensing / Registration Application under the Food Safety and Standards Act)', {
            size: 17,
            align: AlignmentType.CENTER,
            after: 240,
            color: '475569',
          }),
          detailsTable([
            ['Name of the Food Product', p.productName],
            ['Food Category No.', p.categoryNo],
            ['Target Group', p.targetGroup],
            ['Target Physiological Condition', p.targetPhysiologicalCondition],
            ['Product Format', p.productFormat],
            ['Recommended Serving Size', p.servingSize],
          ]),
          para('', { after: 120 }),
          para('Ingredients:', { bold: true, size: 22, after: 100 }),
          table(
            ['S. No.', 'Ingredients', 'Schedule under Nutraceutical Regulations in which the ingredient is permitted for use', 'Quantity of ingredient used in the product (in case of micronutrients, % of RDA to be declared)', 'Purity Criteria adopted'],
            [7, 23, 27, 23, 20],
            data.ingredients.map((x, i) => [String(i + 1), x.ingredientName, x.schedule, x.quantityUsed, x.purityCriteria]),
          ),
          para('', { after: 200 }),
          ...(data.additives.length
            ? [
                para('Additives:', { bold: true, size: 22, after: 100 }),
                table(
                  ['S. No.', 'Name of the Food Additives or Group', 'Schedule under Nutraceutical Regulations in which the ingredient is permitted for use', 'INS No.', 'Permitted levels / Limit per day'],
                  [7, 25, 33, 13, 22],
                  data.additives.map((x, i) => [String(i + 1), x.additiveName, x.schedule, x.insNo, x.permittedLevel]),
                ),
                para('', { after: 200 }),
              ]
            : []),
          para('Declaration:', { bold: true, after: 40 }),
          para(
            'We hereby declare that the ingredients and food additives listed above comply with the Food Safety and Standards (Health Supplements, Nutraceuticals, Food for Special Dietary Use, Food for Special Medical Purpose, Functional Food and Novel Food) Regulations, 2022.',
            { size: 19, after: 360 },
          ),
          para(`Place: ____________________          Date: ${data.generatedDate}`, { size: 19, after: 600 }),
          para('______________________________', { align: AlignmentType.RIGHT, after: 40 }),
          para('Authorized Signatory', { bold: true, align: AlignmentType.RIGHT, after: 20 }),
          para(`For ${c.companyName || 'the Manufacturer'}`, { align: AlignmentType.RIGHT, size: 18 }),
        ],
      },
    ],
  });
}

export const soiFileName = (data: StatementData, ext: string) =>
  `Statement_of_Ingredients_${(data.product.productName || 'product').replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 60)}.${ext}`;

export async function downloadSoiWord(data: StatementData): Promise<void> {
  const blob = await Packer.toBlob(buildSoiDocument(data));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = soiFileName(data, 'docx');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
