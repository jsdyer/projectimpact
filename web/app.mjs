import {shortlistKey,loadShortlist,snapshot,compare} from './shortlist.mjs';
import {prepare, select, otherMatches, projectURL, noticeURL, registry, pipeline, localDay, calendar} from './model.mjs';

const $ = id => document.getElementById(id);
const number = n => n.toLocaleString('en-CA');
const format = new Intl.DateTimeFormat('en-CA', {month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const month = new Intl.DateTimeFormat('en-CA', {month:'long', year:'numeric', timeZone:'UTC'});
const date = day => format.format(new Date(day));
const pageSize = 10;
const controls = ['q','region','sector','state','sort','year','month'];
const milestones = new Map();
const params = new URLSearchParams(location.search);
let comments = params.get('view') === 'comments';
let page=0, meta, data;

function element(tag, text, cls) {
  const node=document.createElement(tag);
  if (text) node.textContent=text;
  if (cls) node.className=cls;
  return node;
}
function link(text, href, cls) {
  const node=element('a',text,cls);
  node.href=href;
  return node;
}
function options(id, values, label=val=>val) {
  for (const value of new Set(values)) $(id).add(new Option(label(value),value));
}
const regionName = codes => codes.map(r=>meta.regions[r]).join(' · ');

// Keep this visit's changes visible while the visitor searches or reopens the panel.
let saved=new Map(), fullRows, storageText=null, unavailable=false;
const checks=new Map();

function setupShortlist() {
  fullRows=new Map([...data.comments,...data.inventory].map(row=>[row.id,row]));
  try {
    storageText=localStorage.getItem(shortlistKey);
    saved=loadShortlist(storageText);
  } catch {
    unavailable=true;
    $('shelfStatus').textContent='Cannot read the saved list. New selections will last only in this tab.';
  }
  for (const [id,previous] of saved) {
    checks.set(id,{...compare(previous,fullRows,meta.checked_at),previous:previous.checked});
  }
  $('shortlist').ontoggle=()=>{
    if (!$('shortlist').open) return;
    const next=new Map([...checks].map(([id,{next}])=>[id,next]));
    if (JSON.stringify([...next.values()])!==JSON.stringify([...saved.values()])) store(next);
  };
  showShortlist();
}

function store(next) {
  saved=next;
  if (!unavailable) {
    try {
      // Never replace a newer shortlist from another tab with an older comparison.
      if (localStorage.getItem(shortlistKey)!==storageText) {
        unavailable=true;
        $('shelfStatus').textContent='Your shortlist changed in another tab. Reload to see it. Edits here will only last in this tab.';
        return;
      }
      const text=next.size ? JSON.stringify([...next.values()]) : null;
      if (text===null) localStorage.removeItem(shortlistKey);
      else localStorage.setItem(shortlistKey,text);
      storageText=text;
    } catch {
      unavailable=true;
    }
  }
  if (unavailable) $('shelfStatus').textContent='Storage unavailable or changed. Edits last only in this tab. Existing saved entries are untouched.';
}

function toggleSaved(id) {
  const next=new Map(saved);
  if (next.has(id)) {
    next.delete(id);
    checks.delete(id);
  } else {
    const row=snapshot(fullRows.get(id),meta.checked_at);
    next.set(id,row);
    checks.set(id,compare(row,fullRows,meta.checked_at));
  }
  store(next);
  showShortlist();
  for (const button of document.querySelectorAll('.bookmark')) labelButton(button);
}

function labelButton(button) {
  const selected=saved.has(button.dataset.id);
  button.textContent=selected?'Remove from shortlist':'Save to shortlist';
  button.setAttribute('aria-label',button.textContent+' · #'+button.dataset.id);
  button.classList.toggle('selected',selected);
  const parent=button.closest('.entry');
  if (parent) {
    parent.querySelector('.pin').hidden=!selected;
    parent.querySelector('.shelf .hint').textContent=unavailable?'This tab only':'Only in this browser';
  }
}

function showShortlist() {
  const projects=[...checks.values()].sort((a,b)=>b.changes.length-a.changes.length ||
    (a.next.dates[0]?.end||'z').localeCompare(b.next.dates[0]?.end||'z'));
  $('savedCount').textContent=number(saved.size);
  const changes=projects.reduce((n,p)=>n+p.changes.length,0);
  $('changeCount').textContent=changes ? changes+(changes===1?' notice change':' notice changes') : '';
  $('comparison').textContent='All regions and months · Registry checked '+date(meta.checked_at)+' UTC.';
  const list=$('savedRows');
  list.replaceChildren();
  for (const {next,changes,stale,absent,previous} of projects) {
    const card=element('article','','savedCard');
    const title=element('h3');
    const href=fullRows.has(next.id)?'?id='+next.id:projectURL(next.id);
    title.append(link(next.name+' · #'+next.id,href));
    card.append(title);
    if (stale) card.append(element('p','The saved check is newer. Keeping dates from '+date(next.checked)+' UTC.','change'));
    if (absent) card.append(element('p','Missing from both collections. The link above opens the official file.'));
    if (changes.length) {
      const then=previous;
      card.append(element('p','Changes since the '+date(then)+' '+then.slice(11,16)+' UTC snapshot','hint'));
    }
    const byDoc=new Map(changes.map(change=>[change.document,change]));
    for (const {document:doc,end} of next.dates) {
      const item=byDoc.get(doc);
      const line=element('p','',item?'change':'');
      if (item) line.append(element('b',item.type==='new'?'New notice · ':'Date changed from '+date(item.old)+' to '));
      line.append(date(end)+(end<localDay()?' (passed)':''),' · ',link('Notice #'+doc,noticeURL(doc)));
      card.append(line);
    }
    for (const item of changes.filter(c=>c.type==='missing')) {
      const line=element('p','','change');
      line.append(link('Notice #'+item.document,noticeURL(item.document)),' no longer listed. Previous end '+date(item.old)+'. Check the Registry for its status.');
      card.append(line);
    }
    if (!next.dates.length && !absent) card.append(element('p','No listed comment date in this snapshot.','hint'));
    const remove=element('button','Remove');
    remove.type='button';
    remove.setAttribute('aria-label','Remove #'+next.id+' from shortlist');
    remove.onclick=()=>{
      toggleSaved(next.id);
      $('shortlist').querySelector('summary').focus();
    };
    card.append(remove);
    list.append(card);
  }
}

function entry(row) {
  const details=element('details','','entry');
  const summary=element('summary');
  const top=element('span','','top');
  const label=comments ? row.notices.length+' notice'+(row.notices.length>1?'s':'') : row.status;
  top.append(element('span',label,comments?'badge comment':'badge '+row.status.split(' ')[0]),
    element('span',regionName(row.region)),element('span','#'+row.id,'serial'));
  const pin=element('span','Saved','badge pin');
  pin.hidden=!saved.has(row.id);
  top.append(pin);
  summary.append(top,element('strong',row.name),
    element('span',comments
      ? 'Listed end '+[...new Set(row.notices.map(n=>date(n.end)))].join(' · ')
      : row.sector+' · Updated '+date(row.updated),'sub'));
  details.append(summary);
  const body=element('div','','body');
  const project = data.byId.get(row.id);
  const shelf=element('div','','shelf');
  const bookmark=element('button','','bookmark');
  bookmark.type='button';
  bookmark.dataset.id=row.id;
  labelButton(bookmark);
  bookmark.onclick=()=>toggleSaved(row.id);
  shelf.append(bookmark,element('span',unavailable?'This tab only':'Only in this browser','hint'));
  body.append(shelf);
  if (comments && !project) {
    body.append(element('p','This proposal appears on the comment list only. Its assessment details are in the Registry.'));
  }
  if (!comments && project) {
    const fields=element('dl');
    for (const [key,value] of [['Location',project.place||'Location not specified'],
        ['Proposed by',project.proponent],['Responsible authority',project.authority],
        ['Assessment started',date(project.start)],['Record updated',date(project.updated)]]) {
      fields.append(element('dt',key),element('dd',value));
    }
    body.append(fields);
    if (project.status === 'Completed') body.append(element('p','A completed assessment does not establish that construction was approved.'));
    if (project.status === 'Terminated') body.append(element('p','The assessment ended early. The Registry file may explain why.'));
  }
  if (row.notices.length) {
    if (!comments) body.append(element('h3','Public comment notices'));
    if (row.notices.length>1) body.append(element('p','Check each official notice for extensions or separate reviews.'));
    for (const n of row.notices) {
      const unit=element('div','','document');
      unit.append(element('strong',n.label));
      const past=n.end<localDay();
      unit.append(element('p',(past?'Listed date passed · ':'Listed end · ')+date(n.end)));
      unit.append(link('Read notice →', noticeURL(n.document), 'primary'));
      if (!past) {
        const add=link('Save date (.ics)','data:text/calendar;charset=utf-8,'+
          encodeURIComponent(calendar(n,meta.checked_at)),'save');
        add.download='check-notice-'+n.document+'.ics';
        add.setAttribute('aria-label','Save listed date for notice '+n.document+' as a calendar reminder');
        unit.append(add);
      }
      body.append(unit);
    }
    body.append(element('p','Calendar reminders mark the listed day only. Confirm the cutoff time and how to submit in the notice.','hint'));
  }
  const actions=element('div','','actions');
  actions.append(link('Registry file →', projectURL(row.id),comments?'secondary':'primary'));
  const projectKey=milestones.get(row.id);
  if (projectKey) actions.append(link('See MPO milestones →','./milestones/#project='+projectKey,'secondary'));
  const deep = new URL('./', location.href);
  deep.searchParams.set('id',row.id);
  if (comments) deep.searchParams.set('view','comments');
  const copy=element('button','Copy project link');
  copy.type='button';
  copy.onclick=async()=>{
    try {await navigator.clipboard.writeText(deep.href); copy.textContent='Link copied';}
    catch {
      const fallback=element('input');
      fallback.readOnly=true;
      fallback.setAttribute('aria-label','Project link to copy');
      fallback.value=deep.href;
      copy.replaceWith(fallback);
      fallback.select();
    }
  };
  actions.append(copy);
  if (!comments) {
    actions.append(link('All official notices →',registry+'participation/comment?culture=en-CA','secondary'));
  } else if (project) {
    actions.append(link('See inventory record','?id='+row.id,'secondary'));
  }
  body.append(actions);
  details.append(body);
  return details;
}

function render() {
  const rows=comments?data.comments:data.inventory;
  const filters=Object.fromEntries(controls.map(key=>[key,$(key).value]));
  const found=select(rows,{...filters,comments});
  const start=page*pageSize;
  const checked=date(meta.checked_at.slice(0,10));
  $('comments').setAttribute('aria-pressed',String(comments));
  $('projects').setAttribute('aria-pressed',String(!comments));
  $('extra').hidden=$('sortLabel').hidden=comments;
  $('monthLabel').hidden=!comments;
  $('searchLabel').textContent=comments?'Project, notice or Registry ID':'Project, place, organization or Registry ID';
  $('q').placeholder=comments?'Try bridge or water':'Try Halifax, mining or 80496';
  $('scope').textContent=comments
    ? 'Comment notices checked '+checked+' UTC. A project can have several notices. Verify extensions before submitting.'
    : 'Newest record update '+date(meta.latest_update)+'. The inventory can lag behind. Check Comment dates for newer proposals.';
  $('status').textContent=number(found.length)+(found.length===1?' project':' projects')+(comments?' with notices':'');
  $('results').replaceChildren();
  $('notice').replaceChildren();
  const other=comments && found.length ? [] : otherMatches(data,{...filters,comments});
  if (other.length) {
    const help=element('div','','also');
    const title=other.length===1 ? other[0].name+' · #'+other[0].id : number(other.length)+' projects';
    help.append(element('strong',title));
    help.append(element('p',comments
      ? 'Found in the assessment inventory. Check the Registry file for opportunities to participate.'
      : 'Found only in the separate comment list. The assessment inventory may lag behind.'));
    if (filters.year || filters.sector || filters.state || filters.month) {
      help.append(element('p','This match uses only your search and region. Switching clears the other filters.'));
    }
    const swap=element('button',comments?'View matching assessments':'View comment dates and notices');
    swap.type='button';
    swap.onclick=()=>{
      switchTo(!comments);
      $('status').focus();
    };
    help.append(swap);
    $('notice').append(help);
  } else if (!found.length) {
    const help=element('p','No matches here. Try a broader search or ');
    const swap=element('button',comments?'search all assessments':'search comment notices');
    swap.onclick=()=>switchTo(!comments);
    help.append(swap,'.');
    if (/^#?\d+$/.test(filters.q.trim())) {
      help.append(' ',link('Look up this ID in the Registry →',projectURL(filters.q.replace(/\D/g,''))));
    }
    $('notice').append(help);
  }
  for (const row of found.slice(start,start+pageSize)) $('results').append(entry(row));
  const first=$('results').firstElementChild;
  if (first) first.open=true;
  $('paging').hidden=found.length<=pageSize;
  $('prev').disabled=!page;
  $('next').disabled=start+pageSize>=found.length;
  $('position').textContent=(start+1)+'–'+Math.min(start+pageSize,found.length)+' of '+number(found.length);
  const topic=filters.q.trim() && !/^#?\d+$/.test(filters.q.trim()) ? filters.q.trim() : 'impact assessment';
  $('pipe').textContent='Search “'+topic+'” in Consultation Watch →';
  $('pipe').href=pipeline(topic);
}
function restart() {
  page=0;
  if (location.search) history.replaceState(null,'',location.pathname);
  render();
}
function switchTo(mode) {
  if (comments!==mode) {
    comments=mode;
    for (const key of ['year','month','sort','state','sector']) $(key).selectedIndex=0;
    restart();
  }
}
async function load() {
  const result=await fetch('./data/index.json');
  if (!result.ok) throw new Error('Index unavailable');
  meta=await result.json();
  const response=await fetch('./data/projects.json?v='+meta.sha256);
  if (!response.ok) throw new Error('Inventory unavailable');
  const raw=await response.arrayBuffer();
  if (globalThis.crypto?.subtle) {
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
    if (Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')!==meta.sha256) {
      throw new Error('Inconsistent snapshot files');
    }
  }
  data=prepare(meta, JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)));
  setupShortlist();
  $('capture').textContent='Both sources checked '+date(meta.checked_at)+' at '+meta.checked_at.slice(11,16)+' UTC. '+
    number(meta.count)+' projects in the inventory, including '+meta.missing_place+' without a location description. '+
    meta.notice_count+' notices across '+data.comments.length+' projects on the separate comment list.';
  $('total').textContent=number(meta.count);
  $('noticeTotal').textContent=number(meta.notice_count);
  const codes = [...new Set([...data.inventory,...data.comments].flatMap(p=>p.region))];
  options('region', codes.sort((a,b)=>meta.regions[a].localeCompare(meta.regions[b])), code=>meta.regions[code]);
  options('state',Object.keys(meta.counts));
  options('sector',data.inventory.map(r=>r.sector).sort());
  options('year',data.inventory.map(r=>r.start.slice(0,4)).sort().reverse());
  options('month',meta.notices.map(n=>n.end.slice(0,7)).sort(),key=>month.format(new Date(key+'-01')));
  for (const id of controls) {
    const value=params.get(id);
    if (id==='q') $(id).value=(params.get('id') || value || '').slice(0,150);
    else if ([...$(id).options].some(item=>item.value===value)) $(id).value=value;
    $(id).addEventListener(id==='q'?'input':'change',restart);
  }
  const id=params.get('id');
  if (id && !data.byId.has(id) && data.comments.some(n=>n.id===id)) comments=true;
  if (id && data.byId.has(id) && !data.comments.some(n=>n.id===id)) comments=false;
  $('comments').onclick=()=>switchTo(true);
  $('projects').onclick=()=>switchTo(false);
  $('reset').onclick=()=>{
    for (const id of controls) {
      if (id==='q') $(id).value=''; else $(id).selectedIndex=0;
    }
    restart();
    $('q').focus();
  };
  for (const [id,by] of [['prev',-1],['next',1]]) {
    $(id).onclick=()=>{page+=by;render();$('status').focus();$('status').scrollIntoView({block:'start'});};
  }
  render();
  $('loading').hidden=true;
  $('explore').hidden=false;
}
load().catch(error=>{
  console.error(error);
  $('loading').textContent='The saved records could not be verified. Reload this page or use the official links below.';
});
