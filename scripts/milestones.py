"""Retain federal project profiles and news links. Stage labels require reviewed evidence."""
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
CFG = json.loads((ROOT/'milestones.json').read_text())
OUT = ROOT/'web/data/milestones'
KINDS = {'assessment','referral','listing','approval','agreement','investment','funding',
         'preparation','construction','operation','production','planning'}
sha = lambda b: hashlib.sha256(b).hexdigest()
pack = lambda x: (json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n').encode()


def fetch(url):
    if not url.startswith('https://www.canada.ca/en/privy-council/major-projects-office/'):
        raise ValueError('Review source host')
    return subprocess.check_output(['curl','-fsSL','--max-time','55','--retry','2','--retry-delay','2',
                                    '--max-filesize','4500000','--proto','=https',url], timeout=180)


def document(body):
    from bs4 import BeautifulSoup
    doc=BeautifulSoup(body.decode('utf-8-sig'),'html.parser').main
    if not doc or not doc.h1:raise ValueError('Expected main content')
    return doc


def text(element):
    return ' '.join(element.get_text(' ',strip=True).split())


def discover(doc, cfg):
    projects={}
    for a in doc.select('h2 a[href]'):
        url=urljoin(cfg['directory'],a['href'])
        if '/projects/national/' not in url:continue
        key=url.split('/')[-1].removesuffix('.html')
        if not re.fullmatch('[a-z0-9-]+',key) or not url.endswith('/'+key+'.html'):
            raise ValueError('Unrecognized profile URL')
        if key in projects and projects[key]!=url: raise ValueError('Conflicting profile links')
        projects[key]=url
    if len(projects)<cfg['minimum']:raise ValueError('Unexpected drop in listed projects')
    return projects


def announcements(doc, source):
    rows=[]
    for h in doc.select('h2'):
        try:day=dt.datetime.strptime(text(h),'%B %d, %Y').date().isoformat()
        except ValueError:continue
        items=h.find_next_sibling()
        if not items or items.name!='ul': raise ValueError('News format changed')
        for link in items.select('a[href]'):
            url=urljoin(source,link['href'])
            if not url.startswith('https://') or not text(link):raise ValueError('Review announcement URL')
            rec=[day,text(link),url]
            if rec not in rows:rows.append(rec)
    if len(rows)<10:raise ValueError('Insufficient news records')
    return sorted(rows,reverse=True)


def details(doc, url):
    def value(label):
        h=next(tag for tag in doc.select('h2,h3') if text(tag)==label)
        val=text(h.find_next_sibling())
        if not val or len(val)>500:raise ValueError('Check '+label+' on '+url)
        return val
    full=text(doc)
    if 'Latest updates' not in full:raise ValueError('Missing updates section on '+url)
    stamp=re.search(r'Date modified:\s*(\d{4}-\d\d-\d\d)',full)
    if not stamp:raise ValueError('No modification date')
    main=full.split('Page details')[0].split(text(doc.h1),1)[-1]
    # Dates can refer to a market forecast or an agreement, not a start.
    # Keep years and dates as review signals, never create milestones from them.
    dates=set()
    for d in re.findall(r'(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2},\s*20\d\d',main):
        dates.add(dt.datetime.strptime(d.replace(', ',','),'%B %d,%Y').date().isoformat())
    return dict(name=text(doc.h1),source=url,sector=value('Sector'),location=value('Location'),
                proponent=value('Proponent'),modified=stamp[1],fingerprint=sha(main.encode()),
                mentions=sorted(dates),years=sorted(set(re.findall(r'\b20\d\d\b',main))))


def events(record, rules, registry, previous):
    record['events']=[]
    if not rules:
        record['review']=True
        return record
    revised=rules['verified']
    seen=previous.get('reviewed_hash') if previous.get('verified')==revised else None
    record.update(verified=revised, reviewed_hash=seen or record['fingerprint'])
    record['review']=record['fingerprint']!=record['reviewed_hash']
    record['events'].append([rules['referral'],'referral','Referred to the Major Projects Office.',record['source']])
    for date,kind,detail,*extra in rules['events']:
        record['events'].append([date,kind,detail,extra[0] if extra else record['source']])
    for year,detail,*extra in rules.get('forecasts',[]):
        record.setdefault('forecasts',[]).append([year,detail,extra[0] if extra else record['source']])
    if 'registry' in rules:
        r=registry[rules['registry']]
        record['registry']={k:r[k]for k in ('id','name','updated','status','start')}
        record['scope']=rules.get('scope','')
        record['events'].append([r['start'],'assessment','The Registry records the start of this assessment file.',
                                 'https://iaac-aeic.gc.ca/050/evaluations/proj/'+r['id']+'?culture=en-CA'])
    record['events'].sort()
    validate(record)
    return record


def validate(record):
    if 'registry' in record and not re.fullmatch(r'\d+',record['registry']['id']):raise ValueError('Bad registry ID')
    for date,kind,label,url in record['events']:
        if not re.fullmatch(r'\d{4}(?:-\d\d(?:-\d\d)?)?',date):raise ValueError('Invalid date precision')
        dt.date.fromisoformat((date+'-01-01')[:10])
        if not label or kind not in KINDS or urlsplit(url).scheme!='https':raise ValueError('Invalid milestone')
    for year,label,url in record.get('forecasts',[]):
        if not re.fullmatch(r'20\d\d', year) or not label or not url.startswith('https://'):
            raise ValueError('Check forecast')


def check(out=OUT):
    idx=json.loads((out/'status.json').read_text())
    for item in idx['editions']:
        if not re.fullmatch(r'[a-f0-9]{20}\.json',item['file']):raise ValueError('Unsafe path')
        data=(out/item['file']).read_bytes()
        if sha(data)!=item['sha256']:raise ValueError('Snapshot mismatch')
        files=json.loads(data)
        if len(files['projects'])!=item['count']:raise ValueError('Incomplete date')
        for r in files['projects'].values():validate(r)
    if idx['count']!=idx['editions'][-1]['count']:raise ValueError('Count mismatch')
    return idx


def archive(out, files, now, cfg):
    out.mkdir(parents=True,exist_ok=True)
    status=out/'status.json'
    idx=check(out) if status.exists() else {'editions':[]}
    projects=files['projects']
    body=pack(files)
    digest=sha(body)
    if not idx['editions'] or idx['editions'][-1]['sha256']!=digest:
        name=digest[:20]+'.json'
        p=out/name
        if p.exists() and p.read_bytes()!=body:raise ValueError('Archive conflict')
        p.write_bytes(body)
        idx['editions'].append(dict(file=name,sha256=digest,count=len(projects),captured=now))
    pending=[k for k,r in projects.items() if r['review']]
    idx.update(checked_at=now,count=len(projects),announcements=len(files['news']),
               pending=pending,default=cfg['default'],events=sum(len(r['events']) for r in projects.values()))
    status.write_bytes(pack(idx))
    check(out)
    if pending:print('::notice::Recheck changed MPO profiles:',','.join(pending))
    print(now,idx['count'],'projects',idx['events'],'milestones',idx['announcements'],'announcement links')


def collect(out=OUT,cfg=CFG,download=fetch):
    previous={}
    if (out/'status.json').exists():
        last=check(out)['editions'][-1]
        previous=json.loads((out/last['file']).read_text())['projects']
    registry={r['id']:r for r in json.loads((ROOT/'web/data/projects.json').read_text())}
    links=discover(document(download(cfg['directory'])),cfg)
    news=announcements(document(download(cfg['announcements'])),cfg['announcements'])
    def load(key):
        basic=details(document(download(links[key])),links[key])
        return key,events(basic,cfg['projects'].get(key),registry,previous.get(key,{}))
    with ThreadPoolExecutor(max_workers=3) as pool:
        projects=dict(pool.map(load,links))
    removed=set(previous)-set(projects)
    if removed:print('::notice::Check former directory entries:',','.join(sorted(removed)))
    files=dict(projects=projects,news=news,directory=cfg['directory'],announcements=cfg['announcements'])
    archive(out,files,dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),cfg)


if __name__=='__main__':collect()
