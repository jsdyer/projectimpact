export const labels={referral:'Referral',assessment:'Assessment',planning:'Planning',investment:'Final investment decision',approval:'Regulatory decision',listing:'National interest listing',agreement:'Agreement',funding:'Financing',preparation:'Preparatory work',construction:'Construction',operation:'Commercial operation',production:'Initial production'};
export const fold=v=>v.normalize('NFKD').replace(/œ/gi,'oe').replace(/\p{M}/gu,'').toLowerCase().replace(/[\p{P}\s]/gu,'');
export const stamp=d=>d.length===4?d+'-12':d.slice(0,7);
export const evidence=(project,month)=>project.events.filter(r=>stamp(r[0])<=month);
export const first=(events,stage)=>events.find(r=>r[1]===stage)?.[0]||'';
export function days(a,b){
 if(a.length!==10||b.length!==10)return null;
 return (Date.parse(b)-Date.parse(a))/86400000;
}
export function filter(projects,{q,kind,sector,until}){
 return Object.entries(projects).map(([key,row])=>({key,row,events:evidence(row,until)})).filter(({row,events})=>{
  if(sector&&row.sector!==sector)return false;
  if(!first(events,'referral')&&!row.review)return false;
  if(!fold([row.name,row.location,row.registry?.id,row.proponent].join(' ')).includes(fold(q)))return false;
  if(kind==='registry')return !!row.registry;
  if(kind==='forecast')return !!row.forecasts?.length;
  if(kind==='review')return row.review;
  return !kind||!!first(events,kind);
 }).sort((a,b)=>a.row.name.localeCompare(b.row.name,'en'));
}
export function compare(previous,current){
 const prior=previous?.projects||{},next=current.projects;
 return [...new Set([...Object.keys(prior),...Object.keys(next)])].flatMap(k=>{
  const a=prior[k],b=next[k];
  if(!a)return [b.name+' · added to this edition'];
  if(!b)return [a.name+' · absent from this edition'];
  const changed=[];
  if(a.fingerprint!==b.fingerprint)changed.push('profile text');
  if(JSON.stringify(a.forecasts)!==JSON.stringify(b.forecasts))changed.push('forecast');
  if(JSON.stringify(a.events)!==JSON.stringify(b.events))changed.push('milestones');
  if(JSON.stringify(a.registry)!==JSON.stringify(b.registry))changed.push('assessment file');
  return changed.length?[b.name+' · changed '+changed.join(', ')]:[];
 });
}
export const quote=v=>'"'+(/^[\s]*[=+-@]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
