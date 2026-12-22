#!/usr/bin/env python3
"""
Extract the product standards of FSS (Food Products Standards and Food Additives) Regulations, 2011,
Chapter 2, from the FSSAI compendium PDFs in data/fssai/fps-compendium/:

    python3 scripts/extract-product-standards.py           # needs pdftotext (poppler-utils)

Writes src/compliance/data/product-standards.json: one record per standard (2.3.27 Tomato Ketchup and
Tomato Sauce; for meat and fish, the numbered products inside 2.5.x / 2.6.1), with its text, the
requirement lines ("Not less than ...", "Not more than ..."), and the clauses a recipe can be checked
against, each with the sentence it comes from:
  - no-colour        "shall not contain any added colour" (with what it still allows, e.g. caramel)
  - no-preservative  "shall not contain any preservative"
  - no-sweetener     "shall not contain artificial sweetener"
  - additives        "may contain food additives permitted in ... Appendix A"

Chapter 2.11 (Other food products and ingredients) is not on FSSAI's compendium page (its link is
broken), so it is taken from the older consolidated text, data/fssai/fss-fpsfa-regulations-2011.pdf,
and marked as such.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'data' / 'fssai' / 'fps-compendium'
OLD = ROOT / 'data' / 'fssai' / 'fss-fpsfa-regulations-2011.pdf'
OUT = ROOT / 'src' / 'compliance' / 'data' / 'product-standards.json'

CHAPTERS = [
    ('2.1', 'Dairy products and analogues', 'ch2-01-dairy.pdf'),
    ('2.2', 'Fats, oils and fat emulsions', 'ch2-02-fats-oils.pdf'),
    ('2.3', 'Fruit and vegetable products', 'ch2-03-fruit-vegetable.pdf'),
    ('2.4', 'Cereals and cereal products', 'ch2-04-cereals.pdf'),
    ('2.5', 'Meat and meat products', 'ch2-05-meat.pdf'),
    ('2.6', 'Fish and fish products', 'ch2-06-fish.pdf'),
    ('2.7', 'Sweets and confectionery', 'ch2-07-sweets-confectionery.pdf'),
    ('2.8', 'Sweetening agents including honey', 'ch2-08-sweetening-agents-honey.pdf'),
    ('2.9', 'Salt, spices, condiments and related products', 'ch2-09-salt-spices-condiments.pdf'),
    ('2.10', 'Beverages, other than dairy and fruit and vegetable based', 'ch2-10-beverages.pdf'),
    ('2.11', 'Other food products and ingredients', None),
    ('2.12', 'Proprietary food', 'ch2-12-proprietary-food.pdf'),
    ('2.13', 'Radiation processing of food', 'ch2-13-radiation-processing.pdf'),
    ('2.14', 'Gluten free food', 'ch2-14-gluten-free.pdf'),
    ('2.15', 'Food specially processed to reduce gluten content (omitted)', 'ch2-15-omitted.pdf'),
    ('2.16', 'Hemp seeds and seed products', 'ch2-16-hemp-seeds.pdf'),
]
# Chapters whose products are numbered items ("1. Frozen shrimp:") inside one or a few sub-regulations.
ITEM_CHAPTERS = {'2.5', '2.6'}


def pages(pdf, first=None, last=None):
    args = ['pdftotext', '-layout']
    if first:
        args += ['-f', str(first)]
    if last:
        args += ['-l', str(last)]
    out = subprocess.run(args + [str(pdf), '-'], capture_output=True, text=True, check=True).stdout
    return out.split('\f')


FOOTER = re.compile(r'^\s*\d{0,3}\s*\|\s*V\s*e\s*r\s*s\s*i\s*o\s*n.*$|^\s*\d{1,3}\s*\|\s*Version.*$|^\s*Version\s*\d.*\(\d\d\.\d\d\.\d{4}\)\s*$', re.I)
AMEND = re.compile(r'^\s*\d{1,3}\s*$')  # amendment footnote numbers printed on their own line


def lines_of(pdf, first=None, last=None):
    """[(page, line)] without page footers and amendment numbers."""
    out = []
    for i, text in enumerate(pages(pdf, first, last)):
        for line in text.split('\n'):
            if FOOTER.match(line) or AMEND.match(line):
                continue
            out.append(((first or 1) + i, line.rstrip()))
    return out


def version_of(pdf):
    text = re.sub(r'\s+', '', ''.join(pages(pdf)))
    m = re.search(r'Version(\d)\((\d\d\.\d\d\.\d{4})\)', text)
    return f'Version {m.group(1)} ({m.group(2)})' if m else None


HEAD = re.compile(r'^\s{0,12}[\[“"]?\s*(2\.(\d{1,2})\.(\d{1,3})(?:\.(\d{1,2}))?)\.?\s*[:.\-–]*\s*(?:\d{1,3}\s*\[)?\s*(?:\(1\)\s*)?([A-Z\[“"(][^\n]*)$')


def key(no):
    return [int(x) for x in no.split('.')]


def title_of(rest):
    t = re.sub(r'[\[\]“”"]', '', rest).strip()
    t = re.sub(r'(?<=\s)\d{1,3}(?=[a-z])', '', t)  # an amendment number set against a word: "Interesterified 26vegetable"
    t = re.split(r'\s+means\b|\s+shall\b|\s*[:]\s|\s*\.\s*[-–]\s*|\s*[-–]\s*\(1\)|\s*\.-|\s+refers\s+to\b|\s+is\s+the\b|\s+is\s+(?:obtained|a|an|prepared|made|derived)\b', t)[0]
    return t.strip(' .:-–').strip()[:120]


def split_chapter(chapter, lines):
    """Sub-regulations 2.x.y[.z] of one chapter, in order; a reference such as "2.4.6(24) in its" is not a heading."""
    heads = []
    last = None
    for idx, (pg, line) in enumerate(lines):
        m = HEAD.match(line)
        if not m or f"2.{m.group(2)}" != chapter:
            continue
        no, rest = m.group(1), m.group(5)
        if re.match(r'^(to|and|above|of|in|shall|or)\b', rest) or rest.startswith('('):
            continue
        if re.match(r'^\[?\s*Omitted', rest, re.I):
            last = no
            continue
        if last and key(no) <= key(last):
            continue
        title = title_of(rest)
        if not re.search(r'[A-Za-z]{3}', title):
            continue
        title = wrapped_title(title, rest, lines, idx)
        heads.append((idx, no, title))
        last = no
    return heads


def wrapped_title(title, rest, lines, idx):
    """A heading that runs onto the next line: "2.1.14 Standard for Ice Cream, Kulfi, ...," + "Milk Ice, ..."."""
    if title != re.sub(r'[\[\]“”"]', '', rest).strip(' .:-–').strip() or idx + 1 >= len(lines):
        return title
    nxt = lines[idx + 1][1].strip()
    after = lines[idx + 2][1].strip() if idx + 2 < len(lines) else ''
    if not nxt or re.match(r'^[\d(\[]', nxt):
        return title
    if ':' in nxt and len(nxt.split(':')[0]) <= 30:
        return f"{title} {nxt.split(':')[0].strip()}"
    if len(nxt) <= 50 and (title.endswith((',', '/')) or not after or nxt.endswith(':')):
        return f"{title} {nxt.strip(' :')}"
    return title


ITEM = re.compile(r'^\s{0,8}\[?\s*(\d{1,2})\.\s+([A-Z][^\n]{2,})$')


def split_items(lines, start, end, parent):
    """Numbered products inside a sub-regulation ("1. Frozen shrimp:"), counting up."""
    items, last = [], 0
    for idx in range(start, end):
        m = ITEM.match(lines[idx][1])
        if not m:
            continue
        n = int(m.group(1))
        if not (last < n <= last + 3):
            continue
        title = title_of(m.group(2))
        if len(title) < 4 or re.match(r'^(The|It|In|Where|For|Smoked fishery products means)\b', title):
            continue
        items.append((idx, f'{parent}({n})', title))
        last = n
    return items


def clean_text(chunk):
    t = '\n'.join(l for _, l in chunk)
    t = re.sub(r'[ \t]+', ' ', t)
    t = re.sub(r'\n\s*\n+', '\n\n', t)
    return t.strip()


REQ = re.compile(r'(not\s+less\s+than|not\s+more\s+than|not\s+exceeding|shall\s+not\s+exceed|\bmax(imum)?\.?\b|\bmin(imum)?\.?\b|\bnil\b|\babsent\b)', re.I)


def requirements(chunk):
    out = []
    for _, line in chunk:
        l = re.sub(r'\s+', ' ', line).strip()
        if 6 <= len(l) <= 220 and REQ.search(l) and not re.match(r'^(provided|explanation)', l, re.I):
            out.append(l)
    return out[:80]


# ---- Numeric limits ---------------------------------------------------------------------------
# A requirement row is laid out in two columns, the parameter and the limit, either of which may wrap:
#     (v) Total ash on dry basis                  Not more than 9.5 percent by
#                                                 weight
#     (II) Total ash excluding salt (per cent. on                 1
#          dry mass basis ), Max
#     6.   Fat, minimum, %, (m/m)                                  4.0
# or is a row of a table whose columns are parameters (2.3.28):
#            Name of the Product   Total Soluble Solids          Acidity %
#                                  (Salt free basis) (m/m)       (as acetic acid)
#     (1)    Chilli Sauce          Not less than 8.0 percent     Not less than 1.0 percent

MARK = re.compile(r'^(\s*)\[?\s*(\((?:[ivxlIVXL]{1,6}|\d{1,2}|[a-zA-Z])\)|(?:[ivxlIVXL]{1,6}|\d{1,2}|[a-zA-Z])[.)])\s+')
CMP = re.compile(r'(not\s+less\s+than|not\s+more\s+than|not\s+exceeding|shall\s+not\s+exceed|minimum\s+of|maximum\s+of)\s*:?\s*([\d][\d,]*(?:\.\d+)?)', re.I)
NUM_TAIL = re.compile(r'^([\d][\d,]*(?:\.\d+)?)\s*(%|percent|per\s*cent\.?|mg/kg|ppm|mg/l(?:itre)?|g/l(?:itre)?|g/100\s*g|mg/100\s*g|µg/100\s*g|IU/g)?\s*\.?\]?$', re.I)
PROSE = re.compile(r'\b(shall|means|may|should|which|where|provided|label|declared?|permitted|containers?)\b', re.I)


def segments(line):
    """[(start, text)] of runs separated by two or more spaces."""
    return [(m.start(), m.group(0)) for m in re.finditer(r'\S+(?: \S+)*', line)]


def num(s):
    return float(s.replace(',', ''))


def unit_of(text):
    t = text.lower()
    if re.search(r'mg\s*/\s*kg|ppm|parts per million', t):
        return 'mg/kg'
    if re.search(r'mg\s*/\s*l(itre)?\b|mg per litre', t):
        return 'mg/l'
    if re.search(r'\bg\s*/\s*l(itre)?\b', t):
        return 'g/l'
    if re.search(r'mg\s*/\s*100\s*g|mg per 100 ?g', t):
        return 'mg/100 g'
    if re.search(r'(µg|mcg)\s*(/|per)\s*100\s*g', t):
        return 'µg/100 g'
    if re.search(r'iu\s*(/|per)\s*g', t):
        return 'IU/g'
    if re.search(r'%|per\s*cent|percent', t):
        return '%'
    return ''


def basis_of(text):
    t = text.lower()
    if re.search(r'salt[\s-]*free', t):
        return 'salt-free'
    if re.search(r'dry\s*(matter|mass|weight)?\s*basis|on\s+dry\s+(matter|mass|weight)|moisture[\s-]free|dry\s+basis', t):
        return 'dry'
    return ''


def clean_param(text):
    t = re.sub(r'\s+', ' ', text).strip()
    t = MARK.sub('', t)
    t = re.sub(r'^\[|\]$', '', t).strip()
    t = re.sub(r'\s*Amendment\b.*$', '', t, flags=re.I)
    t = re.sub(r'\(?\s*not\s+(more|less)\s+than\s*\)?', '', t, flags=re.I)
    t = re.sub(r'\b(max(imum)?|min(imum)?)\b\.?', '', t, flags=re.I)
    t = re.sub(r'\(\s*\)', '', t)
    t = re.sub(r'\s*,\s*(,\s*)+', ', ', t)
    t = re.sub(r'\s+', ' ', t)
    t = re.sub(r'\s+([,)])', r'\1', t).strip(' ,.;:-–*')
    return t


SUBHEAD = re.compile(r'^\s*\((?:I|II|III|IV|V|VI|VII|VIII)\)\s+([A-Z][A-Za-z ]{2,40}?)\s*(?:\.\s*[-–—]\s*)?$')
PROSE_LIMIT = re.compile(
    r'\bthe\s+((?:total\s+soluble\s+solids?|[a-z ]{2,30}?\s+(?:content|solids?))(?:\s+content)?)\s*,?\s*'
    r'(?:in\s+(?:the\s+case\s+of\s+)?([a-z ,]{3,60}?)\s+)?shall\s+(?:not\s+be|be\s+not)\s+(less|more)\s+than\s+'
    r'(\d+(?:\.\d+)?)\s*(per\s*cent\.?|percent|%)', re.I)


def prose_limits(text, page):
    """"The total soluble solid content, in the case of jams shall not be less than 65 Percent by mass"."""
    out = []
    flat = re.sub(r'\s+', ' ', text)
    for m in PROSE_LIMIT.finditer(flat):
        if re.search(r'\bexcept\b', flat[max(0, m.start() - 80):m.start()], re.I):
            continue  # an exception for named products ("except in strawberry ... jams")
        param = m.group(1).strip()
        rec = {'parameter': param[0].upper() + param[1:], 'unit': '%', 'basis': basis_of(m.group(0)), 'page': page, 'text': m.group(0)}
        if m.group(2):
            rec['variant'] = m.group(2).strip(' ,')
        rec['min' if m.group(3).lower() == 'less' else 'max'] = num(m.group(4))
        out.append(rec)
    return out


def build_rows(chunk):
    """Requirement rows: (first line index, [lines])."""
    rows, i = [], 0
    is_start = lambda l: bool(MARK.match(l)) or bool(CMP.search(l))
    while i < len(chunk):
        line = chunk[i][1]
        if not line.strip() or not is_start(line):
            i += 1
            continue
        block = [line]
        j = i + 1
        while j < len(chunk) and len(block) < 5:
            nxt = chunk[j][1]
            if not nxt.strip() or MARK.match(nxt) or (CMP.search(nxt) and CMP.search(' '.join(block))):
                break
            if not nxt.startswith(' ') and len(nxt) > 60:  # a prose line at the margin
                break
            if nxt.strip().endswith(':'):  # the heading of the next table
                break
            nsegs = segments(nxt)
            if len(nsegs) >= 2 and re.search(r'\d', nsegs[-1][1]) and re.search(r'[A-Za-z]{3}', nsegs[0][1]) \
                    and nsegs[0][0] <= len(block[0]) - len(block[0].lstrip()) + 12 and re.search(r'\d', ' '.join(block)):
                break  # the next parameter, with its own value
            block.append(nxt)
            j += 1
        rows.append((i, block))
        i = j
    return rows


def split_columns(block, x):
    """Parameter text left of column x, limit text right of it."""
    left, right = [], []
    for line in block:
        for start, seg in segments(line):
            (right if start >= x - 3 else left).append(seg)
    return ' '.join(left), ' '.join(right)


def header_columns(chunk, row_i, xs):
    """Column headings above a table row, one per value position in xs."""
    heads = ['' for _ in xs]
    k, seen = row_i - 1, 0
    while k >= 0 and seen < 6:
        line = chunk[k][1]
        if line.strip():
            if line.rstrip().endswith((':', ':-', ':—', '.-')) or (not line.startswith(' ') and len(line) > 60):
                break
            segs = segments(line)
            for start, seg in segs:
                for n, x in enumerate(xs):
                    nx = xs[n + 1] if n + 1 < len(xs) else 10 ** 6
                    if x - 6 <= start < nx - 6:
                        heads[n] = f'{seg} {heads[n]}'.strip()
            seen += 1
        k -= 1
    return heads


def limit_from(param, right, page, variant, raw):
    """One limit from parameter and limit text, or None."""
    both = f'{param} {right}'
    cmps = list(CMP.finditer(right))
    lo = hi = None
    if cmps:
        for m in cmps:
            v = num(m.group(2))
            if re.match(r'not\s+less|minimum', m.group(1), re.I):
                lo = v
            else:
                hi = v
        tail = right[cmps[-1].end():]
    else:
        m = NUM_TAIL.match(right.strip())
        word = re.search(r'(not\s+more\s+than|not\s+less\s+than|\bmax(imum)?\b|\bmin(imum)?\b)', param, re.I)
        if not m or not word:
            return None
        v = num(m.group(1))
        if re.match(r'not\s+more|max', word.group(1), re.I):
            hi = v
        else:
            lo = v
        tail = m.group(2) or ''
    p = clean_param(param)
    if not p or len(p) > 90 or PROSE.search(p) or not re.search(r'[A-Za-z]{2}', p):
        return None
    if p[0].islower() or not (p[0].isalnum() or p[0] in '([') or re.search(r'(?<![\w(.])\d+\.\d+(?![\w)])', p):
        return None  # a fragment ("dextrose)"), or a row of a table with one column per product ("12.0 12.0 12.0")
    if re.search(r'\[\s*omitted', raw, re.I):
        return None  # the limit was omitted by amendment
    if re.search(r'(?<![\w(.])\d+(\.\d+)?\s+\d+(\.\d+)?(?![\w)])', right.replace(',', '')) and not cmps:
        return None  # several values: one per product column
    unit = unit_of(tail.split(' and ')[0] if tail else '') or unit_of(right) or unit_of(param)
    rec = {'parameter': p, 'unit': unit, 'basis': basis_of(both), 'page': page, 'text': raw}
    if variant:
        rec['variant'] = variant
    if lo is not None:
        rec['min'] = lo
    if hi is not None:
        rec['max'] = hi
    return rec


def limits(chunk):
    """Numeric limits of a standard, and the requirement rows that are not read as one."""
    out, other = [], []
    # The product a row belongs to, in standards that cover several ("2. Cardamom (Chhoti Elaichi) seeds means ...").
    variant_at, current = {}, None
    for i, (_, line) in enumerate(chunk):
        sub = SUBHEAD.match(line)
        if sub:
            current = sub.group(1).strip()
        m = NAMED[0].match(line)
        if m:
            n = re.sub(r'\s+', ' ', m.group(1)).strip(' ,-')
            if not HEADING_WORDS.match(n) and not re.search(r'\b(may be|shall|following|specified)\b', n, re.I):
                current = n
        variant_at[i] = current
    for i, block in build_rows(chunk):
        page = chunk[i][0]
        raw = re.sub(r'\s+', ' ', ' '.join(block)).strip()
        first = block[0]
        cm = list(CMP.finditer(first))
        if len(cm) >= 2 and not re.search(r'\band\b', first[cm[0].end():cm[1].start()]):
            # A table row: one value per column heading.
            xs = [m.start() for m in cm]
            label = clean_param(first[:xs[0]])
            heads = header_columns(chunk, i, xs)
            for n, m in enumerate(cm):
                cell = first[m.start(): (xs[n + 1] if n + 1 < len(xs) else len(first))]
                h = heads[n]
                if not h:
                    continue
                rec = limit_from(h, cell, page, label or variant_at.get(i), raw)
                if rec:
                    out.append(rec)
            continue
        line_with = next((l for l in block if CMP.search(l)), None)
        if line_with is not None:
            x = CMP.search(line_with).start()
        else:
            x = None
            for l in block:
                segs = segments(l)
                if segs and segs[-1][0] >= 30 and NUM_TAIL.match(segs[-1][1]) and (len(segs) > 1 or l is not first):
                    x = segs[-1][0]
                    break
            if x is None:
                continue
        param, right = split_columns(block, x)
        if line_with is not None and not right:
            continue
        rec = limit_from(param, right, page, variant_at.get(i), raw)
        if rec:
            out.append(rec)
        elif CMP.search(raw) or re.search(r'\b(max|min)', raw, re.I):
            other.append(raw[:240])
    if not out:
        out = prose_limits(clean_text(chunk), chunk[0][0] if chunk else None)
    return out, other[:60]


def sentences(text):
    flat = re.sub(r'\s+', ' ', text)
    return [s.strip() for s in re.split(r'(?<=[.;])\s+(?=[A-Z(])', flat) if s.strip()]


RESTRICTIONS = [
    ('no-colour', re.compile(r'shall\s+not\s+contain\s+any\s+(other\s+)?(added\s+)?colou?r|free\s+from\s+(any\s+)?(added\s+)?colou?ring|no\s+(added\s+)?colou?rs?\s+(shall\s+be|is|are)\s+(added|permitted)|without\s+(any\s+)?added\s+colou?r|shall\s+not\s+be\s+colou?red|shall\s+not\s+contain\s+any\s+[a-z ,]{0,40}\bor\s+added\s+colou?r', re.I)),
    ('no-preservative', re.compile(r'shall\s+not\s+contain\s+any\s+(added\s+)?preservatives?|free\s+from\s+(any\s+)?(added\s+)?preservatives?|without\s+(any\s+)?(added\s+)?preservatives?|free\s+from\s+(any\s+)?(added\s+)?colou?ring\s+matter\s+and\s+preservatives?', re.I)),
    ('no-sweetener', re.compile(r'shall\s+not\s+contain\s+(any\s+)?(artificial|non[\s-]nutritive)\s+sweeten|free\s+from\s+(any\s+)?artificial\s+sweeten', re.I)),
    ('additives', re.compile(r'(may\s+contain|permitted\s+to\s+contain)\s+food\s+additives\s+(permitted|specified|as\s+per)', re.I)),
]


def restrictions(text):
    out = []
    for s in sentences(text):
        for kind, rx in RESTRICTIONS:
            if rx.search(s):
                r = {'kind': kind, 'quote': s[:400]}
                if kind == 'no-colour':
                    allows = re.findall(r'(caramel|natural\s+colou?r[a-z]*|annatto|turmeric|saffron|beta[\s-]carotene)', s, re.I)
                    if re.search(r'may\s+contain', s, re.I) and allows:
                        r['allows'] = sorted({a.lower() for a in allows})
                out.append(r)
    # One record per kind and quote.
    seen, uniq = set(), []
    for r in out:
        k = (r['kind'], r['quote'])
        if k not in seen:
            seen.add(k)
            uniq.append(r)
    return uniq


NAMED = [
    re.compile(r'^\s*\[?\s*\d{1,2}\.\s+([A-Z][A-Za-z ,/()\'’-]{2,50}?)\s*(?:\.\s*[-–]|:|\s+means\b|\s+is\s+the\b|\s+shall\b)'),
    re.compile(r'^\s*\(\d{1,2}\)\s+([A-Z][A-Za-z /]{2,40}?)\s{2,}\S'),
]


HEADING_WORDS = re.compile(r'^(The|It|In|For|Where|Provided|Definitions?|Requirements?|Description|Labelling|Note|Moisture|Total|Name of|Essential|Food additives|Food hygiene|Contaminants|Hygiene|Methods? of|Styles?|Types? of|Quality|Containers?|Can Exterior|Particle size|Other Permitted|Percentage|Fat in dry|Extraneous|Any|Standards?|Packaging|General Principles|Application|Addition|Use of|Optional|Composition|Colour|Odour|Taste|Defects?|Sampling|Labell?ing|Turbidity|Mineral oil|Surface active|Pesticide|Yeast|Salmonella|Blue tint|Electrical|Explanations?|Water$|Cannabi)\b', re.I)


def product_names(chunk):
    """Products named inside a standard: "1. Biscuit.- (1) ...", "3. Green Tea means ...", "(1) Chilli Sauce   Not less than"."""
    out = []
    for _, line in chunk:
        for rx in NAMED:
            m = rx.match(line)
            if m:
                n = re.sub(r'\s+', ' ', m.group(1)).strip(' ,-')
                if 3 <= len(n) <= 50 and n.lower() not in {x.lower() for x in out} and not HEADING_WORDS.match(n) and not re.search(r'\b(may be|shall|following|specified)\b', n, re.I):
                    out.append(n)
    return out[:40]


def records_for(chapter, title, lines, source, version):
    heads = split_chapter(chapter, lines)
    if not heads:
        # A chapter that is one standard (2.14 Gluten free food, 2.16 Hemp seeds).
        heads = [(0, chapter, title)]
    recs = []
    for i, (idx, no, t) in enumerate(heads):
        end = heads[i + 1][0] if i + 1 < len(heads) else len(lines)
        parts = [(idx, no, t)]
        if chapter in ITEM_CHAPTERS:
            items = split_items(lines, idx, end, no)
            if items:
                parts = [(idx, no, t)] + items if items[0][0] - idx > 3 else items
        for j, (s, n, tt) in enumerate(parts):
            e = parts[j + 1][0] if j + 1 < len(parts) else end
            chunk = lines[s:e]
            text = clean_text(chunk)
            if len(text) < 40:
                continue
            lim, other = limits(chunk)
            recs.append({
                'no': n,
                'title': tt,
                'chapter': chapter,
                'page': chunk[0][0] if chunk else None,
                'source': source,
                'version': version,
                'names': product_names(chunk),
                'requirements': requirements(chunk),
                'limits': lim,
                'otherRequirements': other,
                'restrictions': restrictions(text),
                'length': len(text),
                'text': text[:1500] + (' …' if len(text) > 1500 else ''),
            })
    return recs


def main():
    out = []
    for chapter, title, fname in CHAPTERS:
        if fname:
            pdf = SRC / fname
            recs = records_for(chapter, title, lines_of(pdf), f'data/fssai/fps-compendium/{fname}', version_of(pdf))
        else:
            # 2.11 from the 2016 consolidated text: the pages between "2.11 OTHER FOOD PRODUCT" and "2.12".
            all_lines = lines_of(OLD)
            start = next(i for i, (_, l) in enumerate(all_lines) if re.match(r'^\s*2\.11\s+OTHER FOOD PRODUCT', l))
            end = next(i for i, (_, l) in enumerate(all_lines) if i > start and re.match(r'^\s*\[?\s*2\.12\b', l))
            recs = records_for(chapter, title, all_lines[start:end], 'data/fssai/fss-fpsfa-regulations-2011.pdf',
                               'consolidated text of 2016 (FSSAI compendium link for chapter 2.11 is broken); check for later amendments')
        print(f'{chapter:5} {title[:45]:45} {len(recs):3} standards', file=sys.stderr)
        out.extend(recs)
    data = {
        'source': {
            'document': 'FSS (Food Products Standards and Food Additives) Regulations, 2011, Chapter 2: Food product standards, FSSAI compendium',
            'files': 'data/fssai/fps-compendium/',
        },
        'chapters': [{'no': c, 'title': t} for c, t, _ in CHAPTERS],
        'standards': out,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n')
    kinds = {}
    for r in out:
        for x in r['restrictions']:
            kinds[x['kind']] = kinds.get(x['kind'], 0) + 1
    print(f'{len(out)} standards -> {OUT.relative_to(ROOT)}; restriction clauses: {kinds}', file=sys.stderr)


if __name__ == '__main__':
    sys.exit(main())
