import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot, compare, loadShortlist} from '../web/shortlist.mjs';

const t1='2026-12-01T16:00:00Z', t2='2026-12-12T12:30:00Z';
const row={id:'32458',name:'Halifax project',notices:[
  {document:'100',end:'2026-12-16',label:'Review 1'},
  {document:'101',end:'2026-12-16',label:'Review 2'},
  {document:'102',end:'2026-12-17',label:'Another review'},
]};
const saved=snapshot(row,t1);

test('new and removed documents with equal dates are distinct from revised deadlines',()=>{
  const current={...row,notices:[row.notices[2],{document:'101',end:'2026-12-24'},{document:'257',end:'2026-12-16'}]};
  const grouped=new Map([[current.id,current]]);
  const {next,changes}=compare(saved,grouped,t2);
  assert.deepEqual(changes,[
    {type:'changed',document:'101',old:'2026-12-16',end:'2026-12-24'},
    {type:'new',document:'257',end:'2026-12-16'},
    {type:'missing',document:'100',old:'2026-12-16'}
  ]);
  assert.deepEqual(compare(next,grouped,t2).changes,[]);
  assert.equal(next.checked,t2);
  assert.deepEqual(Object.keys(next.dates[0]),['document','end']);
});

test('unlisted projects remain saved and can return with new notices',()=>{
  const {next,absent,changes}=compare(saved,new Map(),t2);
  assert.equal(absent,true);
  assert.equal(next.name,row.name);
  assert.equal(changes.length,3);
  assert.deepEqual(next.dates,[]);
  assert.equal(compare(next,new Map([[row.id,row]]),t2).changes[0].type,'new');
});

test('older cached snapshots cannot replace newer checks or raise a false disappearance',()=>{
  const result=compare(saved,new Map(),'2026-11-30T00:00:00Z');
  assert.equal(result.stale,true);
  assert.equal(result.next,saved);
  assert.deepEqual(result.changes,[]);
});

test('stored shortlist is empty by default and malformed records cannot become links',()=>{
  assert.equal(loadShortlist(null).size,0);
  assert.deepEqual(loadShortlist(JSON.stringify([saved])).get(saved.id),saved);
  assert.throws(()=>loadShortlist(JSON.stringify([saved,saved])));
  for (const invalid of [{id:'1?x=1'},{checked:'fake'},{dates:[{document:'1',end:'2026-02-30'}]},
                         {dates:[{document:'../',end:'2026-02-28'}]}]) {
    assert.throws(()=>loadShortlist(JSON.stringify([{...saved,...invalid}])));
  }
});
