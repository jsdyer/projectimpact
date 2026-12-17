"""Reconcile the IAAC inventory and Registry's separate public notice list."""
from collections import Counter
from datetime import date, datetime, timezone
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import tempfile
from time import sleep
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'web' / 'data'
CONFIG = json.loads(Path(__file__).with_name('coverage.json').read_text())
PREFIX = '/050/evaluations/'
STATES = [layer['status'] for layer in CONFIG['layers']]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def get(url):
    for attempt in range(3):
        try:
            req = Request(url, headers={'User-Agent': 'CoolCode-ProjectImpact/1 (+https://coolcode.ca/projectimpact/)'})
            with urlopen(req, timeout=65) as response:
                size = 48 * 1024 * 1024
                payload = response.read(size + 1)
                require(0 < len(payload) <= size, f'Unexpected response size from {url}')
                return payload
        except OSError:
            if attempt == 2:
                raise
            sleep(2 ** (attempt + 1))


def normalized(value):
    return ' '.join(value.split())


def clean_layer(definition, ids, records):
    """OBJECTID only checks completeness within this fetch, never across refreshes."""
    name = definition['status']
    require(not records.get('exceededTransferLimit') and not ids.get('exceededTransferLimit'),
            f'{name} exceeded transfer limit')
    expected = ids['objectIds']
    rows = [feature['attributes'] for feature in records['features']]
    require(len(rows) == len(set(expected)) == len(expected) >= definition['minimum']
            and set(expected) == {a['OBJECTID'] for a in rows},
            f'{name} returned a partial, duplicated or unexpectedly small set')
    for a in rows:
        pid = a['project_id']
        require(a['project_state_en'] == name, f'Unexpected layer for {pid}')
        url = a['project_url_en'].replace('https://www.', 'https://')
        require(url == f'https://iaac-aeic.gc.ca{PREFIX}proj/{pid}?culture=en-CA',
                f'Unexpected Registry link for {pid}')
        yield dict(id=pid, name=normalized(a['project_name_en']), region=a['province_codes'].split(';'),
                   place=normalized(a['location_en'] or ''), sector=normalized(a['project_cat_en']),
                   proponent=normalized(a['proponent_en']), authority=normalized(a['responsible_authority_en']),
                   status=name, start=a['start_date'], updated=a['updated_at'])


class Panels(HTMLParser):
    """Read advertised per-region totals plus full project and notice links."""
    def __init__(self):
        super().__init__()
        self.totals, self.groups = {}, {}
        self.section = self.item = self.label = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'a' and a.get('data-target', '').startswith('panel-'):
            self.label = a['data-target']
            self.text = []
        if tag == 'section' and a.get('id', '').startswith('panel-'):
            self.section = a['id']
            require(self.section not in self.groups, 'Duplicate region panel')
            self.groups[self.section] = []
        if self.section and tag == 'a':
            match = re.fullmatch(PREFIX + r'(proj|document)/(\d+)(?:\?culture=en-CA)?', a.get('href',''))
            if match:
                self.item = dict(kind=match[1], id=match[2], text=[], after=[])
                self.groups[self.section].append(self.item)
                self.capture = 'text'

    def handle_data(self, data):
        if self.label:
            self.text.append(data)
        if self.item:
            self.item[self.capture].append(data)

    def handle_endtag(self, tag):
        if tag == 'a' and self.label:
            match = re.fullmatch(r'(.+?)\s*([\d,]+)', normalized(' '.join(self.text)))
            require(match and self.label not in self.totals, 'Unreadable regional totals')
            self.totals[self.label] = match[1], int(match[2].replace(',', ''))
            self.label = None
        if tag == 'a' and self.item:
            self.capture = 'after'
        if tag == 'section':
            self.section = self.item = None


def parse_notices(html):
    page = Panels()
    page.feed(html)
    page.close()
    require(page.totals and page.totals.keys() == page.groups.keys(), 'Missing comment panels')
    all_docs, regions = {}, {}
    codes = {v:k for k,v in CONFIG['regions'].items()}
    codes['Outside of Canada'] = 'OC'
    for panel, (region, advertised) in page.totals.items():
        documents = {}
        project = None
        for item in page.groups[panel]:
            key, title = item['id'], normalized(' '.join(item['text']))
            if item['kind'] == 'proj':
                require(title.endswith(' - ' + key), 'Project link and heading disagree')
                project = (key, title.removesuffix(' - ' + key))
                continue
            deadline = re.search(r'Ends on\s+([A-Za-z]+ \d{1,2}, \d{4})', normalized(' '.join(item['after'])))
            require(project and deadline and key not in documents, f'Unpaired or duplicate notice {key}')
            end = datetime.strptime(deadline[1], '%B %d, %Y').date().isoformat()
            documents[key] = dict(document=key, id=project[0], name=project[1], label=title, end=end)
        require(len(documents) == advertised, f'Unexpected notice total for {region}')
        if region == 'All':
            all_docs = documents
        else:
            regions[codes[region]] = documents
    require(all_docs and set(all_docs) == {key for docs in regions.values() for key in docs},
            'All notices and regional listings disagree')
    for area, docs in regions.items():
        for key, doc in docs.items():
            require(doc == all_docs[key], f'Inconsistent project or deadline for {area} notice {key}')
    for key, doc in all_docs.items():
        doc['region'] = sorted(area for area, docs in regions.items() if key in docs)
    return sorted(all_docs.values(), key=lambda d: (d['end'], d['document']))


def iso(day):
    return date.fromisoformat(day).isoformat() == day


def validate(meta, raw, previous=None):
    require(sha256(raw).hexdigest() == meta['sha256'], 'Inventory digest mismatch')
    projects = json.loads(raw)
    require(len(meta['sources']) == 2*len(CONFIG['layers']) + 1
            and all(k.startswith('https://') and re.fullmatch('[0-9a-f]{64}',v)
                    for k,v in meta['sources'].items()), 'Incomplete source hashes')
    ids = {p['id'] for p in projects}
    require(meta['count'] == len(projects) == len(ids), 'Missing or duplicate Registry ID')
    counts = Counter(p['status'] for p in projects)
    require(counts == meta['counts'] and set(counts) == set(STATES)
            and all(counts[layer['status']] >= layer['minimum'] for layer in CONFIG['layers']),
            'Inventory totals disagree')
    stamp = datetime.fromisoformat(meta['checked_at'].replace('Z', '+00:00'))
    require(stamp.tzinfo and stamp <= datetime.now(timezone.utc), 'Invalid check time')
    require(max(p['updated'] for p in projects) == meta['latest_update'] <= stamp.date().isoformat(),
            'Unexpected inventory date')
    missing = sum(not p['place'] for p in projects)
    require(meta['missing_place'] == missing <= len(projects) * CONFIG['maximum_missing_location_fraction'],
            'Location coverage changed')
    notices = meta['notices']
    require(0 < len(notices) == len({n['document'] for n in notices}) == meta['notice_count'],
            'Missing or duplicate notices')
    require(meta['regions'] == CONFIG['regions'], 'Region coverage mismatch')
    for p in projects + notices:
        require(re.fullmatch(r'\d+', p['id']) and p['name'].strip() and p['region']
                and len(set(p['region'])) == len(p['region']) and set(p['region']) <= meta['regions'].keys(),
                f"Invalid record {p['id']}")
    for n in notices:
        require(re.fullmatch(r'\d+', n['document']) and n['label'].strip() and iso(n['end']), 'Invalid notice')
    for p in projects:
        require(iso(p['start']) and iso(p['updated']) and p['start'] <= p['updated']
                and all(p[k].strip() for k in ('proponent','authority','sector')), f"Invalid assessment {p['id']}")
    if previous:
        old, old_raw = previous
        validate(old, old_raw)
        require(old['latest_update'] <= meta['latest_update'] and old['checked_at'] <= meta['checked_at'],
                'Capture or source date moved backwards')
        prior = {p['id']:p for p in json.loads(old_raw)}
        require(len(ids & prior.keys()) >= len(prior) * CONFIG['minimum_retained_fraction'],
                'Too many Registry IDs disappeared')
        require(all(p['id'] not in prior or prior[p['id']]['updated'] <= p['updated'] for p in projects),
                'A project update regressed')


def read_data(folder=DATA):
    return json.loads((folder / 'index.json').read_bytes()), (folder / 'projects.json').read_bytes()


def refresh(folder=DATA, fetch=get):
    hashes, projects = {}, []
    def source(url):
        raw = fetch(url)
        hashes[url] = sha256(raw).hexdigest()
        return raw

    for layer in CONFIG['layers']:
        uri = f"{CONFIG['service']}/{layer['number']}/query?where=1%3D1&"
        ids = json.loads(source(uri + 'returnIdsOnly=true&f=json'))
        rows = json.loads(source(uri + 'outFields=%2A&returnGeometry=false&f=json'))
        projects.extend(clean_layer(layer, ids, rows))
    notices = parse_notices(source(CONFIG['comments']).decode('utf-8-sig'))
    projects.sort(key=lambda p: (p['updated'], p['id']), reverse=True)
    raw = ('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in projects)
           + '\n]\n').encode()
    meta = dict(checked_at=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                count=len(projects), counts=Counter(p['status'] for p in projects),
                latest_update=projects[0]['updated'], missing_place=sum(not p['place'] for p in projects),
                sha256=sha256(raw).hexdigest(), sources=hashes, regions=CONFIG['regions'],
                notices=notices, notice_count=len(notices))
    previous = read_data(folder) if (folder / 'index.json').exists() else None
    validate(meta, raw, previous)
    folder.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder) as name:
        tmp = Path(name)
        (tmp/'index.json').write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n',encoding='utf-8')
        (tmp/'projects.json').write_bytes(raw)
        validate(*read_data(tmp))
        for filename in ('projects.json','index.json'):
            (tmp/filename).replace(folder/filename)
    print(len(projects), 'assessments, latest inventory update', meta['latest_update'], 'and',
          len(notices), 'public notices on', meta['checked_at'])


if __name__ == '__main__':
    refresh()
