import {labels,first,days,filter,fold,compare,quote} from './model.mjs';
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const link=(href,text)=>{const a=make('a',text);a.href=href;return a};
const params=new URLSearchParams(location.hash.slice(1));
const get=async file=>{
 const r=await fetch('../data/milestones/'+file);
 if(!r.ok)throw Error('Download failed');
 return r.json();
};
let index,edition,data,selected=params.get('project'),cancel=0;
function news(){
 const q=fold($('newsFind').value), rows=data.news.filter(([date,title])=>fold(date+title).includes(q));
 $('news').replaceChildren(...rows.map(([date,title,url])=>{
  const p=make('p',date+' · ');p.append(link(url,title));return p;
 }));
 if(!rows.length)$('news').textContent='No matching announcements.';
}
function csv(row,events){
 const rows=[['Project','Registry','Date','Kind','Evidence','Source','Capture UTC']];
 for(const [d,kind,text,url] of events)rows.push([row.name,row.registry?.id||'',d,labels[kind],text,url,edition.captured]);
 const blob=new Blob([rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});
 const a=link(URL.createObjectURL(blob),'');a.download=selected+'-events.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function detail({key,row,events}){
 selected=key;
 $('location').textContent=row.sector+' · '+row.location;
 $('name').textContent=row.name;
 $('proponent').textContent='Proponent · '+row.proponent;
 $('source').href=row.source;
 $('review').className=row.review?'alert':'';
 $('review').textContent=(row.review?'New or changed MPO source. Awaiting milestone review. ':'')+'Profile dated '+row.modified+(row.verified?' · milestones reviewed '+row.verified:'');
 const referred=first(events,'referral'), built=first(events,'construction');
 let title='Construction unconfirmed',summary='No dated construction evidence in this selection. Other work may be underway.';
 if(built){
  const gap=days(referred,built);
  title=gap!=null&&gap>=0?gap.toLocaleString('en-CA')+' days from referral':'Construction documented';
  summary='First reviewed construction evidence here · '+built+'. The actual start may be earlier.';
 }
 $('highlights').replaceChildren(make('strong',title),make('span',summary));
 $('events').replaceChildren(...events.map(([date,kind,text,url])=>{
   const li=make('li','',kind),time=make('time',date+' · ');time.dateTime=date;
   li.append(time,make('b',labels[kind]),make('p',text),link(url,'View evidence ↗'));return li;
 }));
 if(!events.length)$('events').textContent='No reviewed dates yet.';
 $('planned').hidden=!row.forecasts?.length;
 $('planned').replaceChildren(make('h3','Targets in this edition'),make('p','These projections do not count as completed events.'));
 for(const [date,label,url]of row.forecasts||[]){
  const p=make('p');p.append(make('b',date+' · '),label,' ',link(url,'Source ↗'));$('planned').append(p);
 }
 const r=row.registry;
 $('registry').replaceChildren(make('h3','Federal assessment file'));
 if(r){
  $('registry').append(make('p',r.name),make('p',r.status+' · registry update '+r.updated),link('../?id='+r.id,'Open file '+r.id+' in Project Impact →'));
  if(row.scope)$('registry').append(make('p',row.scope));
 }else $('registry').append(make('p','No reviewed inventory link in this edition. This does not establish whether an assessment exists.'));
 $('csv').onclick=()=>csv(row,events);
 const state=new URLSearchParams({project:key,until:$('until').value,edition:edition.file});
 history.replaceState(null,'','#'+state);
}
function render(focus=false){
 $('message').textContent='';
 const end=$('until'),limit=edition.captured.slice(0,7);
 if(!end.value||end.value>limit)end.value=limit;
 const rows=filter(data.projects,{q:$('q').value,sector:$('sector').value,kind:$('kind').value,until:end.value});
 const pick=rows.find(x=>x.key===selected)||rows[0];
 $('score').replaceChildren();
 for(const [kind,label] of [['referral','Referred'],['investment','Final investment decisions'],['construction','Construction']]){
  const card=make('div');
  card.append(make('strong',rows.filter(x=>first(x.events,kind)).length),label);
  $('score').append(card);
 }
 $('readout').textContent=rows.length+' of '+edition.count+' projects · events through '+end.value+'. Counts reflect the filters. An empty result means no entries match.';
 $('matrix').replaceChildren();$('share').disabled=!pick;
 $('detail').hidden=!pick;
 if(!pick){$('matrix').append(make('p','Try a different month, search or evidence type.'));return;}
 detail(pick);
 for(const {key,row,events} of rows){
  const btn=make('button','','grid');
  btn.setAttribute('aria-pressed',String(key===selected));btn.dataset.key=key;
  const name=make('strong',row.name);
  name.append(make('small',first(events,'referral')||'Awaiting review'));btn.append(name);
  for(const kind of ['referral','investment','construction','operation']){
   const d=first(events,kind),cell=make('span',d?'✓':'–',d?'on':'');
   cell.title=labels[kind]+' · '+(d||'not confirmed here');cell.setAttribute('aria-label',cell.title);btn.append(cell);
  }
  btn.onclick=()=>{selected=key;render(true)};
  $('matrix').append(btn);
 }
 if(focus){
  $('detail').focus({preventScroll:true});
  $('detail').scrollIntoView({block:'start'});
 }
}
function clear(){
 $('sector').value='';$('kind').value='';$('q').value='';$('until').value=edition.captured.slice(0,7);
}
async function display(firstOpen=false){
 const id=++cancel;
 $('app').hidden=true;$('loading').hidden=false;
 const i=Number($('edition').value),ed=index.editions[i];
 const [curr,prior]=await Promise.all([get(ed.file),i?get(index.editions[i-1].file):null]);
 if(id!==cancel)return;
 if(Object.keys(curr.projects).length!==ed.count)throw Error('Truncated data');
 data=curr;edition=ed;
 const dates=Object.values(data.projects).flatMap(r=>r.events.map(ev=>ev[0].slice(0,7))).sort();
 $('until').min=dates.find(d=>d.length===7)||'';$('until').max=ed.captured.slice(0,7);
 const sectors=Array.from(new Set(Object.values(data.projects).map(r=>r.sector))).sort();
 $('sector').replaceChildren(new Option('All sectors',''),...sectors.map(s=>new Option(s,s)));
 clear();
 if(firstOpen&&/^\d{4}-\d\d$/.test(params.get('until'))&&params.get('until')<=$('until').max)$('until').value=params.get('until');
 for(const button of document.querySelectorAll('[data-pick]')){
  button.hidden=!Object.hasOwn(data.projects,button.dataset.pick);
  button.onclick=()=>{selected=button.dataset.pick;clear();render(true)};
 }
 $('newsTitle').textContent=data.news.length+' official announcements and backgrounders';
 $('newsFind').value='';news();
 const changed=prior?compare(prior,data):[];
 $('historyLabel').textContent='Edition history · '+index.editions.length+' saved';
 $('history').replaceChildren(make('p',prior?'Compared with '+index.editions[i-1].captured+' · '+changed.length+' project records changed.':'First saved edition. The next verified change will appear here.'));
 if(prior){
  const diff=data.news.filter(r=>!prior.news.some(old=>old[2]===r[2]));
  $('history').append(make('p',diff.length+' additional official news links.'),...changed.map(line=>make('p',line)));
 }
 $('saved').textContent='Selected edition captured '+ed.captured+'. Latest successful source check '+index.checked_at+'.';
 $('app').hidden=false;$('loading').hidden=true;
 const before=selected;render();
 if(firstOpen&&params.has('edition')&&params.get('edition')!==ed.file)$('message').textContent='Edition unavailable. Showing the latest capture.';
 else if(before!==selected)$('message').textContent='That project is absent from this selection. Showing a matching row.';
}
const fail=()=>{$('loading').textContent='Unable to load the archive. Please retry or use the federal directory above.';$('loading').hidden=false};
async function run(){
 index=await get('status.json');
 selected=selected||index.default;
 $('edition').replaceChildren(...index.editions.map((r,i)=>new Option(r.captured.replace('T',' ').replace('Z',' UTC'),i)).reverse());
 const idx=index.editions.findLastIndex(r=>r.file===params.get('edition'));
 if(idx>=0)$('edition').value=idx;
 $('edition').onchange=()=>display().catch(fail);
 for(const id of ['q','kind','sector','until'])$(id).oninput=()=>render();
 $('clear').onclick=()=>{clear();render()};
 $('now').onclick=()=>{$('until').value=edition.captured.slice(0,7);render()};
 $('newsFind').oninput=news;
 $('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('message').textContent='Link copied.'}catch{$('message').textContent='Copy this page address to share.'}};
 await display(true);
}
run().catch(fail);
