import { containsPhrase } from './text';
import { AdditiveReference } from './types';

/**
 * Additive reference list.
 *
 * The regulation workbook has NO additive sheet, so this list is a starting point only:
 * names and INS numbers follow the Codex/JECFA International Numbering System, and every row is
 * `verified: false` until a regulatory reviewer checks it against the FSSAI additive schedule
 * that applies to the product's category. Permitted levels are deliberately NOT filled in:
 * they must come from the regulation, not from memory.
 *
 * To complete it: add the FSSAI additive schedule(s) to the workbook (or a sheet in this repo),
 * then set `verified: true` and fill `ADDITIVE_SCHEDULE_BY_CATEGORY` below.
 */
export const ADDITIVE_REFERENCE: AdditiveReference[] = [
  { name: 'Microcrystalline Cellulose', aliases: ['microcrystalline cellulose', 'mcc', 'cellulose microcrystalline', 'avicel'], insNo: 'INS 460(i)', functionalClass: 'Bulking agent / Binder', verified: false },
  { name: 'Powdered Cellulose', aliases: ['powdered cellulose'], insNo: 'INS 460(ii)', functionalClass: 'Bulking agent', verified: false },
  { name: 'Silicon Dioxide (Amorphous)', aliases: ['silicon dioxide', 'colloidal silicon dioxide', 'colloidal anhydrous silica', 'aerosil', 'silica'], insNo: 'INS 551', functionalClass: 'Anticaking agent', verified: false },
  { name: 'Magnesium Stearate', aliases: ['magnesium stearate', 'mg stearate'], insNo: 'INS 470(iii)', functionalClass: 'Anticaking agent / Lubricant', verified: false },
  { name: 'Stearic Acid', aliases: ['stearic acid'], insNo: 'INS 570', functionalClass: 'Lubricant / Glazing agent', verified: false },
  { name: 'Talc', aliases: ['talc', 'purified talc'], insNo: 'INS 553(iii)', functionalClass: 'Anticaking agent', verified: false },
  { name: 'Hydroxypropyl Methyl Cellulose', aliases: ['hydroxypropyl methyl cellulose', 'hydroxypropyl methylcellulose', 'hpmc', 'hypromellose'], insNo: 'INS 464', functionalClass: 'Thickener / Capsule shell / Coating', verified: false },
  { name: 'Croscarmellose Sodium', aliases: ['croscarmellose sodium', 'crosscarmellose sodium', 'cross linked sodium carboxymethyl cellulose', 'ac di sol'], insNo: 'INS 468', functionalClass: 'Disintegrant', verified: false },
  { name: 'Sodium Carboxymethyl Cellulose', aliases: ['sodium carboxymethyl cellulose', 'carboxymethyl cellulose', 'cmc sodium'], insNo: 'INS 466', functionalClass: 'Thickener / Binder', verified: false },
  { name: 'Polyvinylpyrrolidone (Povidone)', aliases: ['polyvinylpyrrolidone', 'povidone', 'pvp'], insNo: 'INS 1201', functionalClass: 'Binder / Stabilizer', verified: false },
  { name: 'Polyethylene Glycol', aliases: ['polyethylene glycol', 'peg', 'macrogol'], insNo: 'INS 1521', functionalClass: 'Coating / Plasticizer', verified: false },
  { name: 'Citric Acid', aliases: ['citric acid', 'citric acid anhydrous', 'citric acid monohydrate'], insNo: 'INS 330', functionalClass: 'Acidity regulator', verified: false },
  { name: 'Sodium Bicarbonate', aliases: ['sodium bicarbonate', 'sodium hydrogen carbonate'], insNo: 'INS 500(ii)', functionalClass: 'Raising agent / Acidity regulator', verified: false },
  { name: 'Sodium Carbonate', aliases: ['sodium carbonate'], insNo: 'INS 500(i)', functionalClass: 'Acidity regulator', verified: false },
  { name: 'Mannitol', aliases: ['mannitol', 'd mannitol'], insNo: 'INS 421', functionalClass: 'Sweetener / Bulking agent', verified: false },
  { name: 'Sorbitol', aliases: ['sorbitol'], insNo: 'INS 420', functionalClass: 'Sweetener / Humectant', verified: false },
  { name: 'Sucralose', aliases: ['sucralose', 'trichlorogalactosucrose'], insNo: 'INS 955', functionalClass: 'Sweetener', verified: false },
  { name: 'Steviol Glycosides', aliases: ['steviol glycosides', 'stevia extract', 'stevioside', 'rebaudioside a'], insNo: 'INS 960', functionalClass: 'Sweetener', verified: false },
  { name: 'Sodium Benzoate', aliases: ['sodium benzoate'], insNo: 'INS 211', functionalClass: 'Preservative', verified: false },
  { name: 'Potassium Sorbate', aliases: ['potassium sorbate'], insNo: 'INS 202', functionalClass: 'Preservative', verified: false },
  { name: 'Titanium Dioxide', aliases: ['titanium dioxide', 'tio2'], insNo: 'INS 171', functionalClass: 'Colour', verified: false, notes: 'Check current FSSAI position on titanium dioxide before use.' },
  { name: 'Iron Oxide Black', aliases: ['iron oxide black', 'black iron oxide'], insNo: 'INS 172(i)', functionalClass: 'Colour', verified: false },
  { name: 'Iron Oxide Red', aliases: ['iron oxide red', 'red iron oxide', 'red oxide of iron'], insNo: 'INS 172(ii)', functionalClass: 'Colour', verified: false },
  { name: 'Iron Oxide Yellow', aliases: ['iron oxide yellow', 'yellow iron oxide'], insNo: 'INS 172(iii)', functionalClass: 'Colour', verified: false },
  { name: 'Sunset Yellow FCF', aliases: ['sunset yellow fcf', 'sunset yellow'], insNo: 'INS 110', functionalClass: 'Colour', verified: false },
  { name: 'Tartrazine', aliases: ['tartrazine'], insNo: 'INS 102', functionalClass: 'Colour', verified: false },
  { name: 'Glycerol', aliases: ['glycerol', 'glycerin', 'glycerine'], insNo: 'INS 422', functionalClass: 'Humectant / Plasticizer', verified: false },
  { name: 'Lecithin', aliases: ['lecithin', 'soy lecithin', 'soya lecithin', 'sunflower lecithin'], insNo: 'INS 322(i)', functionalClass: 'Emulsifier', verified: false },
  { name: 'Xanthan Gum', aliases: ['xanthan gum'], insNo: 'INS 415', functionalClass: 'Thickener', verified: false },
  { name: 'Gum Arabic', aliases: ['gum arabic', 'acacia gum', 'gum acacia'], insNo: 'INS 414', functionalClass: 'Stabilizer', verified: false },
  { name: 'Pectin', aliases: ['pectin'], insNo: 'INS 440', functionalClass: 'Gelling agent', verified: false },
  { name: 'Carrageenan', aliases: ['carrageenan'], insNo: 'INS 407', functionalClass: 'Gelling agent', verified: false },
  { name: 'Gelatin', aliases: ['gelatin', 'gelatine', 'hard gelatin capsule'], insNo: null, functionalClass: 'Capsule shell (food ingredient, no INS number)', verified: false },
  { name: 'Maltodextrin', aliases: ['maltodextrin'], insNo: null, functionalClass: 'Carrier (food ingredient, no INS number)', verified: false },
  { name: 'Flavouring substances', aliases: ['flavour', 'flavor', 'flavouring', 'flavoring'], insNo: null, functionalClass: 'Flavour (declared by class: natural / nature-identical / artificial)', verified: false },
  { name: 'Purified Water', aliases: ['purified water', 'dm water', 'deionized water', 'water'], insNo: null, functionalClass: 'Vehicle (no INS number)', verified: false },
];

/**
 * FSSAI additive schedule that applies to each food category, e.g. { '13.6': 'Schedule VA' }.
 * Left empty on purpose: fill it from the regulation text. While empty, additive rows are
 * marked "Needs review" with the schedule to be confirmed.
 */
export const ADDITIVE_SCHEDULE_BY_CATEGORY: Record<string, string> = {};

export function findAdditive(text: string): AdditiveReference | null {
  let best: { ref: AdditiveReference; len: number } | null = null;
  for (const ref of ADDITIVE_REFERENCE) {
    for (const alias of ref.aliases) {
      if (containsPhrase(text, alias) && (!best || alias.length > best.len)) best = { ref, len: alias.length };
    }
  }
  return best?.ref ?? null;
}
