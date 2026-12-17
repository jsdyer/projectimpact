export const registry = 'https://iaac-aeic.gc.ca/050/evaluations/';
export const projectURL = id => registry + 'proj/' + id + '?culture=en-CA';
export const noticeURL = doc => registry + 'document/' + doc + '?culture=en-CA';
export const pipeline = q => 'https://coolcode.ca/consultationwatch/?' +
  new URLSearchParams({scope:'all', q}).toString().replaceAll('+','%20') + '#status';
export const fold = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();

export function localDay(now = new Date()) {
  const two = n => String(n).padStart(2, '0');
  return [now.getFullYear(), two(now.getMonth()+1), two(now.getDate())].join('-');
}

export function prepare(meta, projects) {
  const byId = new Map(projects.map(p => [p.id,p]));
  const byProject = new Map();
  if (projects.length !== meta.count || byId.size !== projects.length ||
      meta.notices.length !== meta.notice_count ||
      new Set(meta.notices.map(n => n.document)).size !== meta.notice_count) {
    throw new Error('Snapshot totals disagree');
  }
  function index(row) {
    row.key = fold([row.name, row.id, row.place, row.sector, row.authority, row.proponent,
      ...row.region, ...row.region.map(r => meta.regions[r]), ...row.notices.flatMap(n => [n.name,n.label])].join(' '));
    return row;
  }
  for (const n of meta.notices) {
    if (!byProject.has(n.id)) byProject.set(n.id, []);
    byProject.get(n.id).push(n);
  }
  const comments = Array.from(byProject, ([id, notices]) => {
    notices.sort((a,b) => a.end.localeCompare(b.end));
    const region = [...new Set(notices.flatMap(n => n.region))];
    return index({id, name: notices[0].name, region, notices});
  });
  const inventory = projects.map(p => index({...p, notices:byProject.get(p.id) || []}));
  return {inventory, comments, byId};
}

// Search both sources by their shared fields. Never assume a comment-only
// record satisfies an assessment status, start year or sector filter.
export function otherMatches(data, {q='',region,comments}) {
  if (!fold(q)) return [];
  const rows=comments?data.inventory:data.comments;
  const matches=select(rows,{q,region,comments:!comments});
  return comments ? matches : matches.filter(row=>!data.byId.has(row.id));
}

export function select(rows, filters) {
  const {q='', region, sector, state, year, sort, month, comments} = filters;
  const tokens = fold(q).split(' ');
  const lookup = q.trim().replace(/^#/,'');
  const exact = /^\d{5,}$/.test(lookup);
  const found = rows.filter(row => (exact ? row.id === lookup : tokens.every(token => row.key.includes(token)))
    && (!region || row.region.includes(region)) && (comments ?
      !month || row.notices.some(n => n.end.startsWith(month) && (!region || n.region.includes(region))) :
      (!sector || row.sector === sector) && (!state || row.status === state) && (!year || row.start.startsWith(year))));
  if (comments) {
    // Filter individual notices, never carry a date from a different region or month.
    return found.map(row => ({...row, notices: row.notices.filter(n =>
      (!month || n.end.startsWith(month)) && (!region || n.region.includes(region)))
    })).sort((a,b) => a.notices[0].end.localeCompare(b.notices[0].end));
  }
  const compare = {
    name: (a,b) => a.name.localeCompare(b.name, 'en-CA'),
    oldest: (a,b) => a.start.localeCompare(b.start),
    start: (a,b) => b.start.localeCompare(a.start),
    updated: (a,b) => b.updated.localeCompare(a.updated)
  };
  return found.sort(compare[sort] || compare.updated);
}

export function calendar(notice, stamp) {
  const date = notice.end.replaceAll('-', '');
  // A reminder to read a notice. It must never imply a midnight submission deadline.
  const title = ('Check comment notice - '+notice.name).replaceAll('\\','\\\\')
    .replaceAll(';','\\;').replaceAll(',','\\,').replace(/[\r\n]+/g,' ');
  const fields = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CoolCode//Project Impact//EN',
    'BEGIN:VEVENT','UID:notice-'+notice.document+'@coolcode.ca',
    'DTSTAMP:'+stamp.replace(/[-:]/g,''),'DTSTART;VALUE=DATE:'+date,
    'SUMMARY:'+title,'DESCRIPTION:Check the official cutoff and any changes. '+noticeURL(notice.document),
    'URL:'+noticeURL(notice.document),'TRANSP:TRANSPARENT','END:VEVENT','END:VCALENDAR'];
  const encoder = new TextEncoder();
  return fields.map(field => {
    let result = '', bytes=0;
    for (const c of field) {
      const size=encoder.encode(c).length;
      if (bytes+size>75) { result+='\r\n '; bytes=1; }
      bytes+=size;
      result+=c;
    }
    return result;
  }).join('\r\n')+'\r\n';
}
