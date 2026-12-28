/**
 * FSSAI's own decisions on ingredients that are in no Schedule: its list of applications under the
 * FSS (Approval for Non-Specified Food and Food Ingredients) Regulations, 2017.
 *
 * An approval is given to one applicant for one product, and the list prints names in many spellings, so the
 * app never passes or fails an ingredient on it. It shows what FSSAI decided, for a person to follow up.
 */
import data from './data/nsf-decisions.json';
import { CheckResult } from './types';

export type NsfStatus = 'approved' | 'rejected' | 'revoked' | 'pending';
export interface NsfDecision { status: NsfStatus; no: number; name: string; date: string }

export const NSF_AS_ON = data.asOn;
export const NSF_DECISIONS: NsfDecision[] = (data.decisions as [NsfStatus, number, string, string][]).map(([status, no, name, date]) => ({ status, no, name, date }));

/** Letters and digits only: the PDF breaks words in odd places ("Palmitoylethan olamide"). */
const compact = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

interface Substance { name: string; re: RegExp; short?: RegExp }
/** `re` is tested on the compacted text; `short` on the text as written, for abbreviations. */
const s = (name: string, re: RegExp, short?: RegExp): Substance => ({ name, re, short });

export const NSF_SUBSTANCES: Substance[] = [
  s('Palmitoylethanolamide', /palm[ei]t(?:oyl|yol)ethanol|palmiticacidmonoethanol|levagen|palmiges/),
  s('S-Adenosyl-L-Methionine', /adenosyll?[il]?methionine/, /\bSAM-?e\b/),
  s('Nicotinamide mononucleotide', /nicotinamidemononuc/, /\bNMN\b/),
  s('5-Hydroxytryptophan', /hydroxyl?tryp/, /\b5-?HTP\b/),
  s('Magnesium threonate', /magnesiuml?threonate|magtein/),
  s('Magnesium glycinate', /magnesium(?:bis)?glycinate/),
  s('Magnesium acetyl taurate', /magnesiumacetyltaur/),
  s('D-Chiro-Inositol', /chiroinositol|chirositol/),
  s('L-Arginine alpha-ketoglutarate', /arginine(?:alpha)?ketoglutarate/, /\bAAKG\b/),
  s('Choline-stabilised orthosilicic acid', /orthosilicic|biosil/),
  s('Zinc carnosine', /zincl?carnosine/),
  s('Pyrroloquinoline quinone', /pyrr?(?:olo)?quinoline/, /\bPQQ\b/),
  s('Gamma-aminobutyric acid', /aminobutyric/, /GABA\b/),
  s('Theacrine', /theacrine/), s('Diindolylmethane', /diindolylmethane/), s('Urolithin A', /urolithin/),
  s('L-Ergothioneine', /ergothioneine/), s('Dihydromyricetin', /dihydromyricetin/), s('Homotaurine', /homotaurine/),
  s('Sulforaphane', /sulf?ph?oraphane|sulforaphane/), s('Phenylcapsaicin', /phenylcapsaicin/), s('Calcifediol', /calcifediol/),
  s('Cannabidiol (CBD)', /cannabidiol/, /\bCBD\b/), s('Kratom', /kratom|mitragyna/), s('Kava extract', /kavaextract|kavakava|pipermethysticum/),
  s('Damiana', /damiana/), s('Valerian', /valerian/), s('Rhodiola rosea', /rhodiola/),
  s('Tongkat ali', /tongkatali|eury\w*longifolia/), s('Saw palmetto', /sawpalmetto|serenoarepens/), s('Yohimbine', /yohimb/),
  s('Irvingia gabonensis', /irvingia/), s('Shilajit', /shilajit/), s('Fulvic acid', /fulvicacid/), s('Ashitaba', /ashitaba/),
  s('Eucommia ulmoides', /eucommia/), s('Cordyceps', /cordyceps/), s('Reishi mushroom (Ganoderma lucidum)', /reishi|ganoder/),
  s("Lion's mane mushroom", /lionsmane|hericium/), s('Turkey tail mushroom', /turkeytail|trametesversicolor/), s('Chaga', /chaga/),
  s("Devil's claw (Harpagophytum procumbens)", /devilsclaw|harpagophytum/), s('Maca', /macaroot|macapowder|macaextract|lepidiummey/, /\bmaca\b/i),
  s('Maqui berry', /maqui|aristoteliachilensis/), s('Acai berry', /acai(?:berry|juice|sorbet|premium)|edibleacai/, /\ba[cç]a[ií]\b/i),
  s('Pelargonium sidoides', /pelargonium/), s('Passiflora incarnata', /passifloraincarnata/), s('Sophora japonica', /sophorajaponica/),
  s('Pine bark extract', /pinebark|pinusradiat|pinuspinaster|pycnogenol|enzogenol/), s('Caralluma fimbriata', /caralluma/),
  s('Chitosan', /chitosan/), s('Eggshell membrane', /eggshellmembrane/), s('Gynostemma pentaphyllum', /gynostemma/),
  s('Sceletium tortuosum', /sceletium/), s('Hydrolysed keratin', /keratin/), s('Adenosine triphosphate (ATP)', /adenosine5?triphosphate/),
  s('Allulose', /allulose/), s('Monk fruit', /monkfruit|luohanguo/), s('Calcium fructoborate', /fructoborate/), s('Nitrosigine', /nitrosig/),
  s('Bergamot polyphenolic fraction', /bergamot/), s('Yerba mate', /yerbamate|greenmate|ilexparaguar/), s('Feverfew', /feverfew/),
  s('Red clover', /redclover|trifoliumpratense/), s('Panax notoginseng', /notoginseng/), s('Succinic acid', /succinicacid/),
  s('Sodium butyrate', /sodiumbutyrate/), s('Tributyrin', /tributyr/), s('Beta-hydroxybutyrate', /betahydroxybutyrate|hydroxybutyrateglyceride/),
  s('Fucoidan', /fucoidan/), s('Kiwi fruit extract', /kiwi(?:fruit|seed)/), s('Avocado soy unsaponifiables', /avocado\w*soy\w*sap/),
  s('Tetraselmis chuii', /tetraselmis/), s('Calanus oil', /calanus/), s('Rooster comb extract', /roostercomb|mobilee/),
  s('Sodium copper chlorophyllin', /chlorophyllin/), s('Galega officinalis', /galega/), s('Butea superba', /buteasuperba/),
  s('Guarana', /guarana|paullinia/), s('Black ginger (Kaempferia parviflora)', /blackginger|kaempferiaparviflora/),
  s('Gamma-glutamylcysteine', /glutamylcysteine/), s('L-Carnitine fumarate', /carnitinefumarate/), s("2'-Fucosyllactose", /fucosyllactose/),
  s('Sodium metavanadate', /metavanadate/), s('Sodium fluoride', /sodiumfluoride/), s('Monolaurin', /monolaurin/), s('Melilot', /melilot/),
  s('Opuntia ficus-indica', /opuntia/), s('Dalbergia sissoo', /dalbergia/), s('Green lipped mussel', /greenlippedmussel/),
  s('Baobab', /baobab/), s('Rooibos', /rooibos/), s('Truffle', /truffle/),
  s('Lactobacillus crispatus', /lactobacilluscrispatus/), s('Lactobacillus jensenii', /lactobacillusjensenii/),
  s('Streptococcus salivarius', /streptococcussalivarius/), s('Pediococcus pentosaceus', /pediococcuspentosaceus/),
  s('Enterococcus faecium', /enterococcusfaecium/), s('Bacillus licheniformis', /bacilluslicheniformis/),
  s('Bacillus megaterium', /bacillusmegaterium/), s('Bacillus indicus', /bacillusindicus/),
];

export interface NsfHit { substance: string; rows: NsfDecision[] }

/** The decisions on the substance a line names, or null when it names none in the list. */
export function decisionsFor(text: string): NsfHit | null {
  const has = (x: Substance, t: string) => x.re.test(compact(t)) || !!x.short?.test(t);
  const hit = NSF_SUBSTANCES.find((x) => has(x, text));
  if (!hit) return null;
  const rows = NSF_DECISIONS.filter((d) => has(hit, d.name));
  return rows.length ? { substance: hit.name, rows } : null;
}

const iso = (d: string) => d.split('.').reverse().join('');

export function nsfCheck(text: string): CheckResult | null {
  const hit = decisionsFor(text);
  if (!hit) return null;
  const say = (status: NsfStatus, verb: string) => {
    const dates = hit.rows.filter((r) => r.status === status).map((r) => r.date).sort((a, b) => iso(a).localeCompare(iso(b)));
    if (!dates.length) return null;
    const last = dates[dates.length - 1];
    return dates.length === 1 ? `${verb} once (${last})` : `${verb} ${dates.length} times (latest ${last})`;
  };
  const approved = say('approved', 'approved');
  const pending = hit.rows.filter((r) => r.status === 'pending').length;
  const parts = [approved, say('rejected', 'rejected'), say('revoked', 'an approval revoked'), pending ? `${pending} still under process` : null].filter(Boolean);
  const advice = approved
    ? 'An approval covers only the company, product and conditions named in its letter. Check that you or your supplier hold one that covers this use.'
    : 'Do not use it unless you hold a later approval.';
  return { rule: 'nsf', status: 'review', message: `FSSAI decisions on applications naming ${hit.substance}: ${parts.join('; ')}. ${advice} (FSSAI list of non-specified food applications as on ${NSF_AS_ON}.)` };
}
