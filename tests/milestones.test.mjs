import test from 'node:test';
import assert from 'node:assert/strict';
import {days,filter,first,compare,evidence,quote} from '../web/milestones/model.mjs';
const p={name:'Contrecoeur',location:'Contrecœur',proponent:'Port',sector:'Ports',events:[['2025-09-11','referral'],['2025-10-01','preparation'],['2026-04-09','construction'],['2026','operation']]};
const base={sector:'',q:'Contrecœur',until:'2025-12',kind:''};
test('construction is independent of preparatory work and a coarse year',()=>{
 assert.equal(filter({p},base).length,1);
 assert.equal(filter({p},{...base,kind:'construction'}).length,0);
 assert.equal(first(evidence(p,'2026-04'),'construction'),'2026-04-09');
 assert.equal(first(evidence(p,'2026-11'),'operation'),'');
 assert.equal(first(evidence(p,'2026-12'),'operation'),'2026');
 assert.equal(days('2025-09-11','2026-04-09'),210);
 assert.equal(days('2026','2026-04-09'),null);
});
test('a changed forecast keeps its old version and a missing project is not a cancellation',()=>{
 const before={projects:{p,q:{name:'Northern pilot'}}},after={projects:{p:{...p,forecasts:[['2031','Phase one']]}}};
 const changes=compare(before,after);
 assert.match(changes[0],/forecast/);assert.match(changes[1],/absent/);
 assert(!before.projects.p.forecasts);
 assert.equal(quote('=sum'),'"\'=sum"');
});
