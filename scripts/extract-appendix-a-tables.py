#!/usr/bin/env python3
"""
Extract the food category system and Tables 1-15 ("Use of food additives in food products") from
FSS (FPS&FA) Regulations 2011, Appendix A, Version 3 (01.08.2025):

    python3 scripts/extract-appendix-a-tables.py            # needs: pip install pdfplumber

Writes src/compliance/data/food-additive-tables.json:
    categories: [{no, name}]                          Part I, the food category system
    provisions: [{category, table, page, name, insNo, maxLevel, notes, raw}]
    noAdditives: [category]                           categories marked "No additives permitted"
    notes: {noteNo: text}                             "Notes to the food additive provisions"

The tables are read from the cell borders in the PDF, not from the text layout, so wrapped cells
stay in their column. Pages without a header row reuse the previous page's columns. Amendment
markers such as "52[700 mg/kg]" keep the amended text; rows marked [Omitted] are dropped.
Run it again when FSSAI publishes a new version, and review the diff.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import pdfplumber

ROOT = Path(__file__).resolve().parent.parent
PDF = ROOT / 'data' / 'fssai' / 'fpsfa-appendix-a-v3-2025-08-01.pdf'
OUT = ROOT / 'src' / 'compliance' / 'data' / 'food-additive-tables.json'

CAT_RE = re.compile(r'^\[?\s*(\d{1,2}\.\d{1,2}(?:\.\d{1,2}){0,3})\]?\s*$')
CAT_LINE_RE = re.compile(r'^\s*\[?\s*(\d{1,2}\.\d{1,2}(?:\.\d{1,2}){0,3})\s+(\S.*)$')
COLS = ['cat', 'catName', 'name', 'ins', 'level', 'note']


def clean(text):
    """Cell text on one line; amendment markers removed ("52[700 mg/kg]" -> "700 mg/kg")."""
    t = (text or '').replace('\u2013', '-').replace('\u2014', '-')
    t = re.sub(r'-\n(?=[a-z])', '', t)  # hyphenated word break
    t = re.sub(r'\s*\n\s*', ' ', t)
    t = re.sub(r'(?<![\w(,])\d{1,3}\s*\[', '', t)  # footnote number before an amendment bracket
    t = t.replace('[', '').replace(']', '')
    return re.sub(r'\s+', ' ', t).strip()


def categories_from_part_one():
    """Part I: "1.1.1 Milk and buttermilk (plain)", with wrapped names, up to "II. FOOD CATEGORY DESCRIPTIONS"."""
    text = subprocess.run(['pdftotext', '-layout', '-l', '20', str(PDF), '-'], capture_output=True, text=True, check=True).stdout
    lines = text.split('\n')
    end = next(i for i, l in enumerate(lines) if re.match(r'^\s*II\.\s*FOOD CATEGORY DESCRIPTIONS', l))
    cats, cur = [], None
    for line in lines[:end]:
        line = re.sub(r'(\d)\s+\.(\d)', r'\1.\2', line)  # "5.2 .1 Hard candy"
        if re.search(r'Version\s*3|^\s*\d{1,3}\s*$', line) or not line.strip():
            if not line.strip():
                cur = None
            continue
        m = CAT_LINE_RE.match(line)
        if m and re.match(r'^(and\b|or\b|-|,|to\b)', m.group(2)):
            m = None  # "6.8.4.1 and 6.8.4.2": the end of the previous name
        if m:
            cur = {'no': m.group(1), 'name': m.group(2)}
            cats.append(cur)
        elif cur is not None and not re.match(r'^\s*\(?[a-z]\)', line):
            cur['name'] += ' ' + line.strip()
    # Two categories printed on one line: "11.4 Other sugars and syrups 11.5 Honey".
    split = []
    for c in cats:
        m = re.search(r'\s(\d{1,2}\.\d{1,2}(?:\.\d{1,2}){0,3})\s+([A-Z][a-z].*)$', c['name'])
        if m and not re.search(r'categor', c['name'][max(0, m.start() - 30):m.start()], re.I):
            split.append({'no': c['no'], 'name': c['name'][:m.start()]})
            split.append({'no': m.group(1), 'name': m.group(2)})
        else:
            split.append(c)
    cats = split
    for c in cats:
        c['name'] = clean(c['name']).rstrip(']').strip()
    return cats


def header_grid(page):
    """Left edges of the six columns, from the header words "Categor(y)", "Name", "Food Additive", "INS", "Recommen", "Note"."""
    words = [w for w in page.extract_words() if w['top'] < 230]
    def first(*texts):
        for w in words:
            if w['text'] in texts:
                return w
        return None
    ins, rec, note = first('INS'), first('Recommen', 'Recommend', 'Recommended'), first('Note')
    additive = first('Additive')
    cat = first('Categor', 'Category')
    name = first('Name')
    if not (ins and rec and note and additive):
        return None
    food = [w for w in words if w['text'] == 'Food' and abs(w['top'] - additive['top']) < 3 and w['x0'] < additive['x0']]
    additive_x = max(food, key=lambda w: w['x0'])['x0'] if food else additive['x0']
    return [cat['x0'] if cat else 50, name['x0'] if name else 115, additive_x, ins['x0'], rec['x0'], note['x0']]


def snap(x, grid, word=False):
    """Column index for a left edge x. Cell edges sit about 6 pt left of the words in them."""
    off = 0 if word else 6
    return min(range(len(grid)), key=lambda i: abs(grid[i] - off - x))


def refine(grid, cell_edges):
    """On a page without a header, move each inherited column to the cell edge closest to it."""
    g = list(grid)
    for i, x in enumerate(grid):
        near = [e + 6 for e in cell_edges if abs(e + 6 - x) <= 15]
        if near:
            g[i] = min(near, key=lambda e: abs(e - x))
    return g


class Band:
    """A row with no detected cells: only the words in its band are read."""
    def __init__(self, bbox, cells=()):
        self.bbox = bbox
        self.cells = list(cells)


LEVEL_START = re.compile(r'^(\d|GMP\b)')


def split_merged(row, words, grid):
    """A detected row holding two table lines (no border between them, e.g. "TBHQ 319 200 mg/kg" and
    "Acesulfame potassium 950 1,000 mg/kg"): split it where a second level starts in the level
    column, unless the first level runs on ("2,000 mg/kg singly or" / "3,000 mg/kg in combination")."""
    x0, top, x1, bottom = row.bbox
    level_col = 4
    level_cells = [c for c in row.cells if c and snap(c[0], grid) == level_col]
    if not level_cells:
        return [row]
    lc = level_cells[0]
    lw = [w for w in words if inside(w, lc)]
    lines = []
    for w in sorted(lw, key=lambda w: (w['top'], w['x0'])):
        if lines and abs(w['top'] - lines[-1][0]) <= 3:
            lines[-1][1].append(w['text'])
        else:
            lines.append([w['top'], [w['text']]])
    cuts = []
    for i, (t, ws) in enumerate(lines):
        text = ' '.join(ws)
        prev = ' '.join(lines[i - 1][1]) if i else ''
        if i and LEVEL_START.match(text) and not re.search(r'(\bor|\band|singly|,)\s*$', prev):
            # Cut in the widest gap between word lines since the previous level line: a wrapped
            # additive name may start a line or two above its level.
            above = sorted({round(w['top']) for w in words if lines[i - 1][0] - 1 <= w['top'] <= t + 1
                            and snap(w['x0'], grid, word=True) >= 2 and x0 - 2 <= w['x0'] <= x1})
            gaps = [(above[j + 1] - above[j], above[j + 1]) for j in range(len(above) - 1)]
            cut = max(gaps)[1] if gaps else t
            cuts.append(min(cut, t) - 1)
    if not cuts:
        return [row]
    edges = [top] + cuts + [bottom]
    out = []
    for i in range(len(edges) - 1):
        a, b = edges[i], edges[i + 1] - 0.01
        cells = [(c[0], max(c[1], a), c[2], min(c[3], b)) for c in row.cells if c and min(c[3], b) - max(c[1], a) > 1]
        out.append(Band((x0, a, x1, b), cells))
    return out


def inside(w, bbox):
    cx, cy = (w['x0'] + w['x1']) / 2, (w['top'] + w['bottom']) / 2
    return bbox[0] <= cx <= bbox[2] and bbox[1] <= cy <= bbox[3]


def table_rows(pdf, first_page, last_page, gaps):
    """Rows of every table, as {column: text}. Words outside any detected cell (unbordered category
    cells) are added to the row whose band they fall in, by their position."""
    grid = None
    for pn in range(first_page, last_page + 1):
        page = pdf.pages[pn - 1]
        tables = page.find_tables()
        edges = sorted({round(c[0]) for t in tables for r in t.rows for c in r.cells if c})
        header = header_grid(page)
        grid = header or (refine(grid, edges) if grid else None)
        if grid is None:
            continue
        words = page.extract_words()
        rows = [r for t in tables for r in t.rows]
        # The band between the header (or page top) and the first detected row: a row the table
        # finder missed, typically the rest of a row broken across pages.
        header_bottom = 200 if header else 60
        if rows:
            first_top = min(r.bbox[1] for r in rows)
            if first_top - header_bottom > 8:
                rows.append(Band((0, header_bottom, page.width, first_top - 0.5)))
        rows = [b for r in rows for b in split_merged(r, words, grid)]
        cells_all = [c for r in rows for c in r.cells if c]
        orphans = [w for w in words if not any(inside(w, c) for c in cells_all)]
        # Each stray word goes to the shortest row whose band holds it.
        home = {}
        for i, w in enumerate(orphans):
            mid = (w['top'] + w['bottom']) / 2
            fits = [k for k, r in enumerate(rows) if r.bbox[1] - 1 <= mid <= r.bbox[3] + 1]
            if fits:
                home[i] = min(fits, key=lambda k: rows[k].bbox[3] - rows[k].bbox[1])
        used = set()
        for k_row, r in sorted(enumerate(rows), key=lambda kr: kr[1].bbox[1]):
            cells = {}
            for bbox in r.cells:
                if not bbox:
                    continue
                text = page.crop(bbox).extract_text() or ''
                if text.strip():
                    col = COLS[snap(bbox[0], grid)]
                    cells[col] = (cells.get(col, '') + '\n' + text).strip()
            top, bottom = r.bbox[1], r.bbox[3]
            extra = {}
            for i, w in enumerate(orphans):
                if i in used or home.get(i) != k_row:
                    continue
                used.add(i)
                extra.setdefault(COLS[snap(w['x0'], grid, word=True)], []).append(w)
            for col, ws in extra.items():
                ws.sort(key=lambda w: (round(w['top']), w['x0']))
                lines, last_top = [], None
                for w in ws:
                    if last_top is None or abs(w['top'] - last_top) > 3:
                        lines.append([])
                        last_top = w['top']
                    lines[-1].append(w['text'])
                text = '\n'.join(' '.join(l) for l in lines)
                cells[col] = (text + '\n' + cells[col]).strip() if col in cells else text
            if cells:
                yield pn, cells
        # Words below the header that no row picked up: report them.
        lost = [w['text'] for i, w in enumerate(orphans) if i not in used and header_bottom < w['top'] < 745]
        lost = [t for t in lost if not re.fullmatch(r'Table|\d{1,2}', t)]
        if lost:
            gaps.append({'page': pn, 'words': ' '.join(lost)[:300]})


LEVEL_WITH_INS = re.compile(r'^((?:\d{3,4}\s?[a-z]?(?:\s?\(\s*[ivx ]+\s*\))?)|-)\s+(GMP|\d.*)$', re.I)


def provisions(pdf):
    out, no_additives, problems, gaps, referrals, remarks = [], [], [], [], {}, {}
    pending_level = ''
    cat_no, cat_name, last = None, '', None
    for pn, c in table_rows(pdf, 71, 329, gaps):
        # A number broken at the end of a line inside the INS or Note cell: "301,1 / 23" is 301, 123.
        for k in ('ins', 'note'):
            if k in c:
                c[k] = re.sub(r'(?<=[,(])\s*(\d{1,2})\n(\d{1,3})\b', r'\1\2', c[k])
        raw = {k: clean(v) for k, v in c.items()}
        if re.match(r'^Food\s*Categor', raw.get('cat', '')) or 'Recommen' in raw.get('level', '') or raw.get('name', '').startswith('Food Additive'):
            continue  # repeated header
        if len(raw) == 1 and 'cat' in raw and not CAT_RE.match(raw['cat'].split(' ')[0]):
            continue  # table title row
        # A category number in the name column ("5.0 Confectionery" in one cell).
        if not raw.get('cat') and re.match(r'^\[?\s*\d{1,2}\.\d{1,2}(?:\.\d{1,2}){0,3}\]?(\s|$)', raw.get('catName', '')):
            raw['cat'], _, raw['catName'] = raw['catName'].partition(' ')
        # A category number, possibly with its name run into the same cell.
        m = re.match(r'^\[?\s*(\d{1,2}\.\d{1,2}(?:\.\d{1,2}){0,3})\]?\s*(.*)$', raw.get('cat', ''))
        if m and CAT_RE.match(m.group(1)):
            cat_no = m.group(1)
            cat_name = ((m.group(2) + ' ') if m.group(2) else '') + raw.get('catName', '')
        elif raw.get('catName'):
            cat_name = (cat_name + ' ' + raw['catName']).strip()  # name continued
        new_category = bool(m and CAT_RE.match(m.group(1)))
        name, ins, level, note = raw.get('name', ''), raw.get('ins', ''), raw.get('level', ''), raw.get('note', '')
        if not ins:
            lm = LEVEL_WITH_INS.match(level)
            if lm:
                ins, level = lm.group(1), lm.group(2)
        if pending_level and level:
            level, pending_level = pending_level + ' ' + level, ''
        if level and not name and not ins and re.search(r'(\band|\bor|,)$', level):
            pending_level = level  # "100 mg/kg and" / "SULFITES 40 mg/kg (for murabba)"
            continue
        if last is not None and re.match(r'^(mg|g)/(kg|l)\b', level) and re.fullmatch(r'[\d,. ]+', last['maxLevel']):
            last['maxLevel'] += ' ' + level  # "50,000" | page break | "mg/kg"
            if name:
                last['name'] = (last['name'] + ' ' + name).strip()
            continue
        if level and not re.search(r'\d|GMP', level, re.I) and not re.search(r'\d', ins):
            # A remark spread over the cells ("No | colours permitted | in iced | tea and iced tea mixes.").
            remarks.setdefault(cat_no, []).append(' '.join(raw[k] for k in ('name', 'ins', 'level', 'note') if raw.get(k)))
            last = None
            continue
        if re.search(r'Food additive provisions for the products under these', name, re.I):
            referrals[cat_no] = re.sub(r'^.*?(Food additive provisions)', r'\1', name)
            continue
        if re.search(r'no additives permitted', ' '.join(raw.values()), re.I):
            no_additives.append(cat_no)
            continue
        if re.search(r'omitted|^omit', name + ' ' + level, re.I) and not re.sub(r'omitted|omit', '', level, flags=re.I).strip(' .'):
            continue
        if level:
            last = {'category': cat_no, 'categoryName': cat_name, 'table': int(cat_no.split('.')[0]) if cat_no else None, 'page': pn, 'name': name, 'insNo': ins, 'maxLevel': level, 'notes': note}
            out.append(last)
        elif name and not ins and (new_category or re.match(r'^\*|.*\b(permitted|following|only)\b', name, re.I)) and len(name) > 25:
            # A remark spanning the row ("No colours permitted in iced tea and iced tea mixes.").
            remarks.setdefault(cat_no, []).append(name)
            last = None
        elif last is not None and last['page'] in (pn, pn - 1) and (name or ins or note):
            if name:
                last['name'] = (last['name'] + ' ' + name).strip()
            if ins:
                last['insNo'] = (last['insNo'] + ' ' + ins).strip()
            if note:
                last['notes'] = (last['notes'] + ' ' + note).strip()
        elif name or ins:
            problems.append({'page': pn, 'cells': raw})
    for p in out:
        p['categoryName'] = clean(p['categoryName'])
    return out, sorted(set(n for n in no_additives if n)), problems, gaps, referrals, remarks


def vocabulary(provs):
    """Words known to be whole: from the INS list, the Annex-1 groups and the GMP Table, plus words
    the tables themselves print unsplit."""
    import collections
    words = collections.Counter()
    data = ROOT / 'src' / 'compliance' / 'data'
    texts = [e['name'] for e in json.loads((data / 'ins-list.json').read_text())['entries']]
    app = json.loads((data / 'appendix-a.json').read_text())
    texts += [g['name'] for g in app['groups']] + [m['name'] for g in app['groups'] for m in g['members']]
    texts += [r['name'] for r in app['gmpTable']['rows']]
    for t in texts:
        words.update(w.lower() for w in re.findall(r'[A-Za-z]+', t))
    ref = set(words)
    table = collections.Counter()
    for p in provs:
        table.update(w.lower() for w in re.findall(r'[A-Za-z]+', p['name']))
    return (table, ref), app['groups']


def rejoin(text, vocab):
    """"POLYSORBA TES" -> "POLYSORBATES", "butylhydroquin one" -> "butylhydroquinone": join two
    pieces when the joined word is known and at least one piece is not a word on its own."""
    toks = text.split(' ')
    out = []
    i = 0
    while i < len(toks):
        cur = toks[i]
        while i + 1 < len(toks):
            nxt = toks[i + 1]
            a, b = re.sub(r'[^A-Za-z]', '', cur).lower(), re.sub(r'[^A-Za-z]', '', nxt).lower()
            joined = (cur + nxt)
            j = re.sub(r'[^A-Za-z]', '', joined).lower()
            table, ref = vocab
            # Joined form printed whole in the tables or in the reference lists; not two real words
            # ("Allura red" stays: the INS list's own "Allurared" is a typo).
            if a and b and re.match(r'^[A-Za-z]', nxt) and (a not in ref or b not in ref or len(b) <= 2) and (table[j] > 0 or j in ref) and not (
                b in ref and len(b) >= 3 and table[j] == 0):
                cur = joined
                i += 1
            else:
                break
        out.append(cur)
        i += 1
    return ' '.join(out)


def letters(s):
    return re.sub(r'[^a-z]', '', s.lower())


def close(a, b):
    """Equal, or one letter added, dropped, swapped or changed (PHOPHATES, ACSCORBYL ESTERS)."""
    if a == b:
        return True
    if abs(len(a) - len(b)) > 1:
        return False
    import difflib
    return difflib.SequenceMatcher(None, a, b).ratio() >= 0.93


def tidy(provs, cats):
    vocab, groups = vocabulary(provs)
    cat_names = {c['no']: c['name'] for c in cats}
    for p in provs:
        p.pop('categoryName', None)
        p['categoryName'] = cat_names.get(p['category'], '')
        # Name fragments that fell into the INS cell ("alginate 401").
        m = re.match(r'^([A-Za-z][A-Za-z ,-]*?)\s+(\d.*)$', p['insNo'])
        if m and not re.match(r'^(and|or)$', m.group(1)):
            p['name'] = p['name'] + ' ' + m.group(1)
            p['insNo'] = m.group(2)
        m = re.match(r'^(\d[A-Z])\s+(\d{3}.*)$', p['insNo'])  # "Ponceau" | "4R 124"
        if m:
            p['name'] += ' ' + m.group(1)
            p['insNo'] = m.group(2)
        m = re.match(r'^(\d{3,4}[a-z]?(?:\([ivx, ]+\))?)\s+([A-Za-z ]+)$', p['insNo'])  # "150d ammonia", "473a and"
        if m:
            if m.group(2).strip() not in ('and', 'or'):
                p['name'] += ' ' + m.group(2).strip()
            p['insNo'] = m.group(1)
        if re.fullmatch(r'\d{1,2}', p['insNo']):  # a note number in the INS column
            p['notes'] = (p['insNo'] + ', ' + p['notes']).strip(', ')
            p['insNo'] = ''
        p['insNo'] = re.sub(r'(\d{3})\(([a-h])\)', r'\1\2', p['insNo'])  # 160(b) -> 160b
        m = re.match(r'^((?:mg|g)/(?:kg|l))\b\s*(.*)$', p['notes'])  # "1,000" | "mg/kg 13"
        if m and re.fullmatch(r'[\d,. ]+', p['maxLevel']):
            p['maxLevel'] += ' ' + m.group(1)
            p['notes'] = m.group(2)
        p['maxLevel'] = re.sub(r'(\d),\s+(\d{3})\b', r'\1,\2', p['maxLevel']).replace('mg.kg', 'mg/kg').rstrip('.')
        p['name'] = rejoin(p['name'], vocab)
        p['insNo'] = re.sub(r'\(\s*([ivx]+)\s*([ivx]*)\s*\)', lambda m: '(' + m.group(1) + m.group(2) + ')', p['insNo'])
        p['insNo'] = re.sub(r'(\d)\s+([a-z])\b', r'\1\2', p['insNo'])
        p['insNo'] = re.sub(r'\s+\(', '(', p['insNo']).strip(' ,')
        p['maxLevel'] = re.sub(r'(\d)(mg|g)/', r'\1 \2/', p['maxLevel'].replace('mg/Kg', 'mg/kg').replace('mg /kg', 'mg/kg'))
        p['notes'] = rejoin(p['notes'], vocab)
        # Group provisions (capitals, no INS number): the Annex-1 group they name.
        if not re.search(r'\d', p['insNo']) and re.sub(r'[^A-Za-z]', '', p['name']).isupper():
            key = letters(p['name'])
            hit = next((g['name'] for g in groups if close(key, letters(g['name'])) or close(key.rstrip('s'), letters(g['name']).rstrip('s'))), None)
            if not hit:
                hit = next((g['name'] for g in groups if key.startswith(letters(g['name'])[:12]) and len(letters(g['name'])) >= 12), None)
            if hit:
                p['group'] = hit
    return provs


def notes(pdf):
    """Notes to the food additive provisions (pp. 333-348), from the text layout: a line starting with
    the note number ("33", "XS98", "FS04a", amended as "31[FS04a" or "69, 83[408") then its text;
    indented lines continue it."""
    text = subprocess.run(['pdftotext', '-layout', '-f', '333', '-l', '348', str(PDF), '-'], capture_output=True, text=True, check=True).stdout
    body = text[text.index('Notes to'):] if 'Notes to' in text else text
    out, cur = {}, None
    for line in body.split('\n'):
        if re.search(r'Version\s*3', line) or not line.strip():
            continue
        m = re.match(r'^\s{0,3}(?:[\d, ]*\[)?((?:X[ST]|FS)?\d{1,3}[a-z]?)(?:\s{2,}|\s+(?=[A-Z]))(\S.*)$', line)
        if m:
            cur = m.group(1)
            out[cur] = m.group(2)
        elif cur and re.match(r'^\s{3,}\S', line):
            out[cur] += ' ' + line.strip()
        else:
            cur = None
    return {k: clean(v) for k, v in out.items()}


def dump(data):
    """JSON with one list item per line, so a new FSSAI version gives a readable diff."""
    one = lambda v: json.dumps(v, ensure_ascii=False, separators=(', ', ': '))
    parts = []
    for k, v in data.items():
        if isinstance(v, list) and v:
            body = ',\n'.join('  ' + one(x) for x in v)
            parts.append(f' {one(k)}: [\n{body}\n ]')
        elif isinstance(v, dict) and v and k != 'source':
            body = ',\n'.join(f'  {one(a)}: {one(b)}' for a, b in v.items())
            parts.append(f' {one(k)}: {{\n{body}\n }}')
        else:
            parts.append(f' {one(k)}: {json.dumps(v, ensure_ascii=False, indent=2)}')
    return '{\n' + ',\n'.join(parts) + '\n}\n'


def main():
    pdf = pdfplumber.open(str(PDF))
    cats = categories_from_part_one()
    provs, none_permitted, problems, gaps, referrals, remarks = provisions(pdf)
    provs = tidy(provs, cats)
    # Pages 328-329 end Table 15 with an explanation and a proviso for table-top sweeteners (11.6),
    # printed outside the table.
    text = subprocess.run(['pdftotext', '-f', '328', '-l', '329', str(PDF), '-'], capture_output=True, text=True, check=True).stdout
    expl = clean(text[text.index('Explanation I'):]) if 'Explanation I' in text else ''
    expl = re.sub(r'\s*\d+\s*\|\s*V\s*e\s*r\s*s\s*i\s*o\s*n.*?\)\s*', ' ', expl)
    if expl:
        remarks.setdefault('11.6', []).append(expl.strip())
        gaps = [g for g in gaps if g['page'] not in (328, 329)]
    data = {
        'source': {
            'document': 'FSS (Food Products Standards and Food Additives) Regulations, 2011, Appendix A, Version 3 (01.08.2025), FSSAI compendium',
            'file': 'data/fssai/fpsfa-appendix-a-v3-2025-08-01.pdf',
            'part': 'I. Food category system; IV. Use of food additives in food products, Tables 1-15; Notes to the food additive provisions',
        },
        'categories': cats,
        'noAdditives': none_permitted,
        'referrals': referrals,
        'remarks': remarks,
        'provisions': provs,
        'notes': notes(pdf),
        'unplaced': problems,
        'missedWords': gaps,
    }
    for p in data['provisions']:
        p.pop('categoryName', None)  # from categories
        p.pop('table', None)  # the first part of the category number
    OUT.write_text(dump(data))
    print(f'{len(cats)} categories, {len(provs)} provisions, {len(none_permitted)} "no additives" categories, {len(data["notes"])} notes, {len(problems)} unplaced rows, {len(gaps)} pages with missed words -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    sys.exit(main())
