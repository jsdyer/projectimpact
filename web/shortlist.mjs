// Compare the complete notice list, even when the visitor filtered by month or region.
export const shortlistKey = 'coolcode:projectimpact:shortlist-v1';

export function loadShortlist(text) {
  if (text === null) return new Map();
  const rows=JSON.parse(text);
  const numeric=s=>typeof s==='string' && /^\d+$/.test(s);
  const day=s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if (!Array.isArray(rows) || !rows.every(row=>row && numeric(row.id) && typeof row.name==='string' &&
    typeof row.checked==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(row.checked) &&
    Number.isFinite(Date.parse(row.checked)) && Array.isArray(row.dates) &&
    row.dates.every(n=>n && numeric(n.document) && day(n.end)) &&
    new Set(row.dates.map(n=>n.document)).size===row.dates.length) ||
    new Set(rows.map(row=>row.id)).size!==rows.length) {
    throw new Error('Invalid shortlist');
  }
  return new Map(rows.map(row=>[row.id,row]));
}

export function snapshot({id,name,notices},checked) {
  return {id,name,checked,dates:notices.map(({document,end})=>({document,end}))};
}

export function compare(saved, rows, checked) {
  const row=rows.get(saved.id);
  if (Date.parse(checked)<Date.parse(saved.checked)) {
    return {next:saved,changes:[],stale:true};
  }
  const next=snapshot(row || {...saved,notices:[]},checked);
  const before=new Map(saved.dates.map(n=>[n.document,n.end]));
  const changes=[];
  for (const {document,end} of next.dates) {
    const old=before.get(document);
    if (!old) changes.push({type:'new',document,end});
    else if (old!==end) changes.push({type:'changed',document,old,end});
    before.delete(document);
  }
  for (const [document,old] of before) changes.push({type:'missing',document,old});
  return {next,changes,absent:!row,stale:false};
}
