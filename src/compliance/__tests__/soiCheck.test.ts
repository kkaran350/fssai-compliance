import { describe, expect, it } from 'vitest';
import { checkSoi, entryAt, parseCitation, productFromDeclared } from '../soiCheck';
import {
  blocksFromDocumentXml,
  blocksFromText,
  declaredSoiFromBlocks,
  DeclaredRow,
  DeclaredSoi,
  EMPTY_PRODUCT,
  sanitizeDeclaredSoi,
} from '../soiDocument';

const row = (name: string, quantity: string, citation: string, extra: Partial<DeclaredRow> = {}): DeclaredRow => ({
  name,
  quantity,
  citation,
  insNo: '',
  limit: '',
  rdaPercent: '',
  ...extra,
});

const powder = { ...EMPTY_PRODUCT, productName: 'BCAA', categoryNo: '13.6', targetGroup: 'Adult', productFormat: 'Powder', servingSize: '10 g', servingsPerDay: '1' };
const soi = (ingredients: DeclaredRow[], additives: DeclaredRow[] = [], product = powder): DeclaredSoi => ({ product, ingredients, additives, notes: [] });
const findings = (r: ReturnType<typeof checkSoi>['rows'][number], field: string) => r.findings.filter((f) => f.field === field);

describe('reading citations', () => {
  it('reads the ways SOIs write schedule citations', () => {
    expect(parseCitation('Schedule – I, List of amino acids and other nutrients, S. No. xxxii, Nutraceutical Regulation 2022')).toMatchObject({ kind: 'schedule', schedule: 'I', group: 'amino', roman: 'xxxii' });
    expect(parseCitation('Schedule III, Part A; Sr.No.3, Molecules/isolates/extracts')).toMatchObject({ schedule: 'III', part: 'A', number: 3 });
    expect(parseCitation('Schedule II, plant and Botanicals, Sr no, 118.')).toMatchObject({ schedule: 'II', number: 118 });
    expect(parseCitation('Schedule IV List of prebiotic compounds Sr No: 14 Nutra Regulations, 2022')).toMatchObject({ schedule: 'IV', sub: 'prebiotics', number: 14 });
    expect(parseCitation('Nutraceutical regulation 2022, Schedule-I, List of amino acids, Part-A, S.no.-xxxii')).toMatchObject({ schedule: 'I', roman: 'xxxii' });
  });

  it('reads additive lists, the GMP Table and old FPS&FA numbers', () => {
    expect(parseCitation('Annexure 3, List of food additives to be used in formats such as tablets, capsules and syrups, S.No. 37')).toMatchObject({ kind: 'additive-list', list: 'FORMAT', number: 37 });
    expect(parseCitation('Annexure 3, S. No. 38, List of food additives for use for Health supplements, Nutraceuticals')).toMatchObject({ list: 'HS', number: 38 });
    expect(parseCitation('GMP table of FSS (FPS&FA) Regulation,2011')).toMatchObject({ list: 'GMP-TABLE' });
    expect(parseCitation('3.2.1(18)')).toMatchObject({ kind: 'fpsfa', fpsfaReg: '3.2.1(18)' });
    expect(parseCitation('2.4.1 of FSS (FPS & FA) Regulation 2011')).toMatchObject({ kind: 'fpsfa', fpsfaReg: '2.4.1' });
    expect(parseCitation('N/A').kind).toBe('none');
  });

  it('finds the entry a serial points to', () => {
    expect(entryAt(parseCitation('Schedule I, amino acids, S.No. xviii'))?.name).toBe('L-Carnitine tartrate');
    expect(entryAt(parseCitation('Schedule III, Part B, S.No. 91'))?.name).toMatch(/Hyaluronic/);
  });
});

describe('reading documents', () => {
  const cell = (t: string) => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
  const tr = (...cells: string[]) => `<w:tr>${cells.map(cell).join('')}</w:tr>`;
  const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const xml = `<w:document><w:body>
    ${p('2. Nearest Food Category no.: 13.6')}
    ${p('4. Serving Size: 25kg')}
    ${p('5. Serving per day: 10 g')}
    ${p('6. Target group: Adult')}
    ${p('7. Product Format: Powder')}
    ${p('For Ingredients:')}
    <w:tbl>${tr('S.No.', 'Name of the Ingredients', 'Quantity of ingredients per serving', 'FSSR Reference No. (Schedule and Serial No.)', 'Permissible Limits/RDA')}
      ${tr('1', 'L-Leucine', '4.1 g', 'Schedule – I, List of amino acids and other nutrients, S. No. xxxii', '--')}
      ${tr('2', 'Glycine', '0.45 g', 'Schedule – I, List of amino acids and other nutrients, S. No. xviii', '--')}</w:tbl>
    ${p('For Additives:')}
    <w:tbl>${tr('SR. NO.', 'ADDITIVES', 'INS NO.', 'FSSR STANDARD NO.', 'FSSR RDA VALUE /LIMIT PER DAY')}
      ${tr('1.', 'Steviol Glycosides', 'INS No. 960', 'Annexure 3, List of food additives to be used in formats such as tablets, capsules and syrups, S.No. 37', '2,500 mg/kg')}</w:tbl>
    ${p('Signature of FBO/Authorized Signatory with seal')}
  </w:body></w:document>`;

  it('reads product details and both tables from Word XML', () => {
    const d = declaredSoiFromBlocks(blocksFromDocumentXml(xml));
    expect(d.product).toMatchObject({ categoryNo: '13.6', servingSize: '25kg', servingsPerDay: '10 g', targetGroup: 'Adult', productFormat: 'Powder' });
    expect(d.ingredients.map((r) => r.name)).toEqual(['L-Leucine', 'Glycine']);
    expect(d.ingredients[0]).toMatchObject({ quantity: '4.1 g', limit: '' });
    expect(d.additives[0]).toMatchObject({ name: 'Steviol Glycosides', insNo: 'INS No. 960', limit: '2,500 mg/kg' });
  });

  it('reads tables pasted from Word (tab-separated)', () => {
    const text = [
      'Food Category No: 13.6',
      'Product Form: Powder',
      'S.No\tIngredient/Compound\tFSSR Std No/Permitted to use in FSSR\tQuantity used per Serving Size\tPermissible Limits/RDA\t%RDA',
      '1\tInulin\tSchedule IV List of Prebiotic compounds Sr. No 7\t1.4 gm\tNMT 40gm/day\tNA',
    ].join('\n');
    const d = declaredSoiFromBlocks(blocksFromText(text));
    expect(d.product.categoryNo).toBe('13.6');
    expect(d.ingredients).toEqual([row('Inulin', '1.4 gm', 'Schedule IV List of Prebiotic compounds Sr. No 7', { limit: 'NMT 40gm/day' })]);
  });

  it('cleans untrusted JSON', () => {
    const d = sanitizeDeclaredSoi({ product: { categoryNo: 13.6, x: 'y' }, ingredients: [{ name: 'Inulin', citation: 'N/A', quantity: 5 }, { name: '' }], additives: 'no' });
    expect(d.product.categoryNo).toBe('13.6');
    expect(d.ingredients).toEqual([row('Inulin', '5', '')]);
    expect(d.additives).toEqual([]);
  });
});

describe('checking an SOI', () => {
  it('agrees with correct citations', () => {
    const r = checkSoi(soi([row('L-Leucine', '4.1 g', 'Schedule – I, List of amino acids and other nutrients, S. No. xxxii')]));
    expect(r.rows[0].status).toBe('pass');
  });

  it('names what a wrong serial actually points to', () => {
    const r = checkSoi(soi([row('L-Glycine', '0.6 g', 'Schedule-I, List of amino acids and other nutrients, Part-A, S.no.-xlvi')]));
    const c = findings(r.rows[0], 'citation')[0];
    expect(c.status).toBe('fail');
    expect(c.message).toMatch(/That serial is L-Valine\. Glycine is .*\(viii\)/);
  });

  it('rejects an FPS&FA standard for a listed ingredient, and a wrong schedule part', () => {
    const r = checkSoi(
      soi([
        row('Wheat Dextrin Fiber', '8.5 g', '2.4.1 of FSS (FPS & FA) Regulation 2011'),
        row('Coffee Arabica (Natural Caffeine 99%)', '150 mg', 'Schedule – III, Part B, Sr No. 83'),
      ]),
    );
    expect(findings(r.rows[0], 'citation')[0].message).toMatch(/FPS&FA\) reg\. 2\.4\.1.*Schedule IV, S\. No 16/);
    expect(findings(r.rows[1], 'citation')[0].message).toMatch(/Caffeine is in Schedule – III, Part A, S\. No\.6/);
  });

  it('flags limits the regulation does not set, and RDA figures that are not ICMR-NIN', () => {
    const r = checkSoi(
      soi(
        [
          row('L-Leucine', '3.4 g', 'Schedule-I, List of amino acids, S.no.-xxxii', { limit: '2535 mg/day' }),
          row('L-Theanine', '200 mg', 'Schedule III, Part A; Sr.No.24', { limit: '50 to 200mg per day' }),
          row('Vitamin C (as Ascorbic Acid)', '35 mg', 'Schedule I, Part A, S.No. 7', { limit: '85 MG/DAY', rdaPercent: '41.18 %' }),
        ],
        [],
        { ...powder, targetGroup: 'Adult men' },
      ),
    );
    expect(findings(r.rows[0], 'limit')[0].status).toBe('review');
    expect(findings(r.rows[1], 'limit')[0].status).toBe('pass');
    const vitC = r.rows[2];
    expect(findings(vitC, 'limit')[0]).toMatchObject({ status: 'fail' });
    expect(findings(vitC, 'limit')[0].message).toMatch(/80 mg/);
    expect(findings(vitC, 'rda')[0]).toMatchObject({ status: 'fail' });
    expect(findings(vitC, 'rda')[0].message).toMatch(/44%/);
  });

  it('checks additive lists, serials, INS numbers and limits', () => {
    const softgel = { ...powder, productFormat: 'Softgel Capsule', servingSize: '1 capsule a day' };
    const r = checkSoi(
      soi(
        [],
        [
          row('Steviol Glycosides', '', 'Annexure 3, List of food additives to be used in formats such as tablets, capsules and syrups, S.No. 37', { insNo: 'INS No. 960', limit: '2,500 mg/kg' }),
          row('GELATIN', '', '2.11.3', { insNo: 'INS NO. 441', limit: '10GM/DAY' }),
          row('HYDROGENATED VEGETABLE OIL', '', 'N/A', { insNo: 'INS NO. 470-477' }),
          row('METHYLPARABEN', '', 'Annexure 3, tablets, capsules and syrups, S.No. 47', { insNo: '218', limit: '0-10MG/KG' }),
          row('Titanium dioxide', '', 'Annexure 3, tablets, capsules and syrups, S.No. 52', { insNo: '171', limit: 'GMP' }),
        ],
        softgel,
      ),
    );
    const [stevia, gelatin, hvo, paraben, tio2] = r.rows;
    expect(findings(stevia, 'citation')[0].message).toMatch(/S\.No\. 37 of the tablets\/capsules\/syrups list is Light magnesium carbonate/);
    expect(findings(gelatin, 'citation')[0].message).toMatch(/old numbering/);
    expect(findings(gelatin, 'ins')[0].message).toMatch(/INS 441 is Superglycerinated hydrogenated rapeseed oil/);
    expect(findings(gelatin, 'limit')[0].status).toBe('fail');
    expect(findings(hvo, 'ins')[0].message).toMatch(/not an INS number/);
    expect(findings(paraben, 'citation')[0].status).toBe('pass');
    expect(findings(paraben, 'ins')[0].status).toBe('pass');
    expect(findings(paraben, 'limit')[0].message).toMatch(/0\.2%/);
    expect(tio2.status).toBe('pass');
  });

  it('marks a list choice as a decision, not an error, when the cited list does carry the additive', () => {
    const r = checkSoi(soi([], [row('Citric Acid', '', 'Annexure 3, Sr No. 13 List of food additives to be used in formats such as tablets, capsules and syrups.', { insNo: '330', limit: '2%' })]));
    expect(findings(r.rows[0], 'citation')[0].status).toBe('review');
    expect(findings(r.rows[0], 'limit')[0].status).toBe('review');
    expect(r.rows[0].status).toBe('review');
  });

  it('moves rows written in the wrong table', () => {
    const r = checkSoi(
      soi(
        [row('Erythritol', '', 'FSSR, Appendix A, GMP Table Provisions For all Food Categories', { limit: 'GMP' })],
        [row('Partially Hydrolyzed Guar Gum (PHGG)', '1 g', 'Schedule IV List of prebiotic compounds Sr No: 14')],
      ),
    );
    const ery = r.rows.find((x) => x.declared.name === 'Erythritol')!;
    const phgg = r.rows.find((x) => x.declared.name.startsWith('Partially'))!;
    expect(ery.table).toBe('additive');
    expect(findings(ery, 'row')[0].status).toBe('fail');
    expect(findings(ery, 'citation')[0].status).toBe('pass');
    expect(phgg.table).toBe('ingredient');
    expect(findings(phgg, 'citation')[0].status).toBe('pass');
  });

  it('points flavourings to reg. 3.1.10', () => {
    const r = checkSoi(soi([], [row('Natural Flavors and Natural Flavoring Substances', '', '3.3.1 of FSS FPS and FA', { limit: 'GMP' })]));
    expect(findings(r.rows[0], 'citation')[0].message).toMatch(/reg\. 3\.1\.10/);
  });
});

describe('product details', () => {
  it('catches a pack size written as the serving size', () => {
    const p = productFromDeclared({ ...powder, servingSize: '25kg', servingsPerDay: '10 g' });
    expect(p.findings[0]).toMatchObject({ status: 'fail' });
    expect(p.findings[0].message).toMatch(/pack size/);
    expect(p.context.servingSize).toBe('10 g');
  });

  it('asks for a category number and target group', () => {
    const p = productFromDeclared({ ...EMPTY_PRODUCT, categoryName: 'NUTRACEUTICALS', productFormat: 'Softgel', servingSize: '1 capsule a day' });
    expect(p.findings.map((f) => f.rule)).toEqual(expect.arrayContaining(['soi-category', 'soi-target']));
    expect(p.context.categoryNo).toBe('13.6');
  });
});
