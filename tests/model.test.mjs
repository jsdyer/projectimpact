import test from 'node:test';
import assert from 'node:assert/strict';
import {calendar,prepare,select,otherMatches,projectURL,noticeURL,pipeline,localDay} from '../web/model.mjs';

const item={id:'99001',name:'Rebuilding L’étang bridge',place:'Québec',region:['QC','ON'],
  proponent:'Harbour Board',authority:'Transport Canada',start:'2024-09-14',updated:'2025-09-24',
  sector:'Transport',status:'Completed'};
const extra={...item,id:'99002',place:'Vancouver',region:['BC'],name:'Wind farm',start:'2025-01-14',
  sector:'Energy',status:'In progress',updated:'2025-01-14'};
const notice={id:'99001',document:'5001',name:'Bridge',label:'Notice of intent',region:['ON'],end:'2025-04-19'};
const notices=[{...notice,document:'5002',end:'2025-05-11',label:'Extended'},notice,
  {...notice,id:'99003',document:'5003',name:'New work',region:['QC']}];
const meta={regions:{QC:'Quebec',ON:'Ontario',BC:'British Columbia'},count:2,notice_count:3,notices};
const {inventory,comments}=prepare(meta,[item,extra]);

test('multi-region projects count once and accents do not matter',()=>{
  for (const region of ['QC','ON']) {
    assert.deepEqual(select(inventory,{q:'letang quebec harbour',region,year:'2024'}).map(p=>p.id),['99001']);
  }
  assert.equal(select(inventory,{q:'ONTARIO',state:'Completed'}).length,1);
  assert.equal(select(inventory,{q:'wind',sector:'Energy',region:'BC'}).length,1);
  assert.equal(select(inventory,{q:'wind',sector:'Energy',region:'ON'}).length,0);
});
test('a project link matches its exact Registry ID even when another title contains it',()=>{
  const rows=prepare(meta,[item,{...extra,name:'99001 road works'}]).inventory;
  assert.deepEqual(select(rows,{q:'#99001'}).map(p=>p.id),['99001']);
});

test('start order differs from record updates',()=>{
  assert.equal(select(inventory,{sort:'start'})[0].id,'99002');
  assert.equal(select(inventory,{sort:'oldest'})[0].id,'99001');
  assert.equal(select(inventory,{sort:'updated'})[0].id,'99001');
});
test('notices can precede inventory and preserve multiple deadlines on the same project',()=>{
  assert.equal(comments.length,2);
  assert.equal(inventory[0].notices.length,2);
  assert.equal(inventory[1].notices.length,0);
  const filtered=select(comments,{comments:true,month:'2025-05',region:'ON'});
  assert.deepEqual(filtered[0].notices.map(n=>n.document),['5002']);
  assert.equal(select(comments,{comments:true,q:'99003'})[0].name,'New work');
  assert.equal(select(comments,{comments:true,region:'QC',month:'2025-05'}).length,0);
});
test('bad client counts or duplicate keys stop display',()=>{
  assert.throws(()=>prepare(meta,[item,item]),/totals/);
  assert.throws(()=>prepare({...meta,notice_count:2},[item,extra]),/totals/);
});
test('links preserve IDs and search terms',()=>{
  assert.match(projectURL('99001'),/proj\/99001\?culture=en-CA$/);
  assert.match(noticeURL('5001'),/document\/5001\?culture=en-CA$/);
  const url=new URL(pipeline('land & water#coast'));
  assert.equal(url.searchParams.get('q'),'land & water#coast');
  assert.equal(url.searchParams.get('scope'),'all');
});
test('calendar day is unchanged by user timezone, lines fold by byte, titles cannot inject actions',()=>{
  const value=calendar({...notice,name:'A,B;\r\nBEGIN:ALARM'+'é'.repeat(75)},'2025-01-01T15:00:00Z');
  assert.match(value,/DTSTART;VALUE=DATE:20250419/);
  assert.match(value,/A\\,B\\; BEGIN:ALARM/);
  assert.doesNotMatch(value,/\nBEGIN:ALARM/);
  assert.ok(value.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
  assert.equal(localDay(new Date(2025,1,1,23,59)),'2025-02-01');
});
test('a second source can resolve an empty search without inflating the inventory',()=>{
  const data=prepare(meta,[item,extra]);
  assert.equal(select(data.inventory,{q:'#99003'}).length,0);
  assert.deepEqual(otherMatches(data,{q:'#99003',year:'2024'}).map(r=>r.id),['99003']);
  assert.deepEqual(otherMatches(data,{q:'New work',region:'QC'}).map(r=>r.id),['99003']);
  assert.equal(otherMatches(data,{q:'New work',region:'ON'}).length,0);
  assert.equal(otherMatches(data,{q:'bridge'}).length,0);
  assert.equal(otherMatches(data,{q:'  '}).length,0);
  assert.deepEqual(otherMatches(data,{q:'wind',comments:true}).map(r=>r.id),['99002']);
  assert.equal(data.inventory.length,2);
});
test('renamed comment-only proposals remain searchable by their other notice title',()=>{
  const merged=prepare({...meta,notices:[...notices,{...notices[2],document:'5555',name:'Earlier name'}],notice_count:4},[item,extra]);
  const [hit]=otherMatches(merged,{q:'Earlier name'});
  assert.equal(hit.id,'99003');
  assert.equal(hit.notices.length,2);
});
