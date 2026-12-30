import test from 'node:test';
import assert from 'node:assert/strict';
import { ingest, exportCases } from '../../client/public/intake/ingest.mjs';
const f=(name,s)=>new File([s],name);
test('multiple source frameworks, suite scoping and duplicate checks',async()=>{
 const a=f('a.spec.ts',`import {test} from '@playwright/test';test.describe("login",()=>{test("one",()=>{});test.skip("two",()=>{})})`);
 const {tests,warnings}=await ingest([a,a,f('view.cy.ts',"it('click',()=>cy.visit('/'))"), f('kit.component.test.tsx',"import 'vitest'; it('renders',()=>{});"),f('unit.js',"import 'jest';test.only('smoke',()=>{})"),f('spec.karma.js',"it('starts',()=>{})"),f('jasmine.js',"it('starts',()=>{})")]);
 assert.deepEqual(tests.map(t=>t.framework),['Playwright','Playwright','Cypress','Vitest','Jest','Karma','Jasmine']);
 assert.deepEqual(tests.slice(0,5).map(t=>t.type),['e2e','e2e','e2e','component','unit']);
 assert.equal(tests[0].title,'login › one');
 assert.match(warnings[0],/duplicate/);
});
test('never executes source or discovers quoted declarations and comments',async()=>{
 const {tests,warnings}=await ingest([f('t.js',`globalThis.unsafe=true; /*it("bad")*/ //test("bad")
 "test('bad')"; test(variable,()=>{}); it('safe',()=>{});`)]);
 assert.equal(globalThis.unsafe,undefined);assert.equal(tests.length,1);assert.equal(tests[0].title,'safe');assert.equal(warnings.length,1);
});
test('JSON manifest and mixed language fallback',async()=>{
 const {tests,warnings}=await ingest([f('tests.json',JSON.stringify({framework:'custom',tests:[{title:'a',source:'s',type:'integration'},null]})),f('a.feature','Scenario: Open'),f('t.py','def test_hello():'),f('z.java','@Test public void check() {}'),f('z.go','func TestHello() {}')]);
 assert.deepEqual(tests.map(t=>t.title),['a','Open','test_hello','check','TestHello']);assert.equal(tests[0].type,'integration');assert.equal(warnings.length,1);
});
test('invalid files stay isolated',async()=>{
 const {warnings,tests}=await ingest([f('bad.json','{'),f('bad.xml','<!DOCTYPE foo>'),f('big.js','a'.repeat(1048577)),f('file.zip','x'),f('ok.json','["yes"]')]);
 assert.equal(warnings.length,4);assert.equal(tests.length,1);
});
test('caps large manifests',async()=>{
 const {warnings,tests}=await ingest([f('big.json',JSON.stringify(Array.from({length:5001},(_,i)=>'test '+i)))]);
 assert.equal(tests.length,5000);assert.equal(warnings.length,1);
});
test('keeps validated steps, expectations and status only',async()=>{
 const {tests}=await ingest([f('m.json',JSON.stringify({tests:[{title:'run',steps:['step one',null,{},'step two'],expected:'works',status:'failed'},{title:'bad',steps:42,expected:[],status:'not a status'}]}))]);
 assert.deepEqual(tests[0].steps,['step one','step two']);assert.equal(tests[0].expected,'works');assert.equal(tests[0].status,'failed');assert.equal(tests[1].status,'pending');assert.equal(tests[1].expected,'');assert.deepEqual(tests[1].steps,[]);
});

const sample={source:'demo',id:'A',title:'Open',status:'passed'};
const readRows=tests=>ingest([f('synthetic.json',JSON.stringify({tests}))]);
test('S1 source-scoped IDs survive identical descriptions and repeats',async()=>{
 const {tests}=await readRows([sample,{...sample,id:'B'},sample,{...sample,source:'other'}]);
 assert.deepEqual(tests.map(t=>t.originalId),['A','B','A']);
});
test('S2 conflicting reports retain both claims through export',async()=>{
 const failed={...sample,status:'failed'};
 const {tests,warnings}=await readRows([sample,failed,failed]);
 assert.equal(tests.length,1);
 assert.equal(tests[0].status,'pending');
 assert.match(warnings.join(' '),/conflict/i);
 assert.deepEqual(tests[0].conflicts.map(v=>v.status).sort(),['failed','passed']);
 assert.deepEqual((await readRows(exportCases(tests).tests)).tests,tests);
});
test('S3 changed content for the same ID requires review',async()=>{
 const {tests}=await readRows([sample,{...sample,title:'Close',steps:['Exit']}]);
 assert.equal(tests.length,1);
 assert.equal(tests[0].status,'pending');
 assert.deepEqual(tests[0].conflicts.find(v=>v.title==='Close').steps,['Exit']);
});
test('S4 numeric, long, absent and textual IDs round trip independently',async()=>{
 const prefix='a'.repeat(100);
 const rows=[0,1,'1',prefix+'A',prefix+'B',undefined].map(id=>({...sample,id}));
 const {tests}=await readRows([...rows,{...rows.at(-1),status:'failed'}]);
 assert.equal(tests.length,6);
 assert.equal(tests.at(-1).status,'pending');
 assert.deepEqual((await readRows(exportCases(tests).tests)).tests,tests);
});
test('S5 invalid identities produce a bounded summary',async()=>{
 const {tests,warnings}=await readRows([...Array(10000).fill({id:false}),sample]);
 assert.equal(tests.length,1);
 assert.equal(warnings.length,1);
 assert.match(warnings[0],/10000 unsupported/);
});
const manifest=(rows)=>f('manifest.json',JSON.stringify({tests:rows}));
const A={id:'EMUI-01',title:'Widget refresh',source:'synthetic/rc6',framework:'Manual',type:'e2e',steps:['Synthetic only'],expected:'Fixture',status:'passed'};
const B={...A,id:'EMUI-02',status:'pending'};
function outcomes(result){return result.tests.map(t=>[t.originalId,t.status]).sort()}
const exportRows=tests=>tests.map(t=>({...t,id:t.originalId||t.id}));
test('distinct explicit IDs survive identical labels in both orders and export/reimport',async()=>{
 for(const order of [[A,B],[B,A]]){
  const imported=await ingest([manifest(order)]);
  assert.deepEqual(outcomes(imported),[['EMUI-01','passed'],['EMUI-02','pending']]);
  const reopened=await ingest([manifest(exportRows(imported.tests))]);
  assert.deepEqual(outcomes(reopened),outcomes(imported));
  assert.equal(reopened.warnings.length,0);
 }
});
test('exact repeat dedupes but independent explicit IDs from different sources remain distinct',async()=>{
 const same=await ingest([manifest([A,A])]);
 assert.equal(same.tests.length,1);assert.match(same.warnings[0],/duplicate/);
 const scoped=await ingest([manifest([A,{...A,source:'synthetic/other',status:'pending'}])]);
 assert.equal(scoped.tests.length,2);assert.equal(scoped.warnings.length,0);
});
test('same identity with conflicting status is pending in either order and preserves claim variants',async()=>{
 const dissent={...A,status:'failed'};
 for(const order of [[A,dissent],[dissent,A]]){
  const x=await ingest([manifest(order)]);
  assert.equal(x.tests.length,1);assert.equal(x.tests[0].status,'pending');
  assert.deepEqual(x.tests[0].conflicts.map(v=>v.status).sort(),['failed','passed']);
  assert.match(x.warnings.join(' '),/EMUI-01.*Acceptance pending/);
  const y=await ingest([manifest(exportRows(x.tests))]);
  assert.equal(y.tests[0].status,'pending');
  assert.deepEqual(y.tests[0].conflicts,x.tests[0].conflicts);
 }
});
test('same ID with changed expected behaviour also blocks acceptance',async()=>{
 const x=await ingest([manifest([A,{...A,expected:'Other expectation'}])]);
 assert.equal(x.tests[0].status,'pending');assert.equal(x.tests[0].conflicts.length,2);
});
test('legacy no-ID declaration deduplicates as before',async()=>{
 const row={title:'Legacy',source:'spec.ts',type:'unit',framework:'Vitest'};
 const x=await ingest([manifest([row,row])]);
 assert.equal(x.tests.length,1);assert.match(x.warnings[0],/duplicate/);
});
test('reject malformed conflict envelopes before admitting any claim',async()=>{
 for (const conflicts of [[sample],[sample,{status:'failed'}],null]) {
  const result=await readRows([{...sample,conflicts}]);
  assert.equal(result.tests.length,0);
  assert.match(result.warnings.join(),/malformed/);
 }
});
test('report limit cannot split an explicit conflict into a pass',async()=>{
 const fill=Array.from({length:4999},(_,i)=>String(i));
 const dissent={...sample,status:'failed'};
 for (const rows of [[...fill,{...sample,conflicts:[sample,dissent]}],[sample,...fill,dissent]]) {
  const result=await readRows(rows);
  assert.ok(!result.tests.some(t=>t.originalId==='A'));
  assert.match(result.warnings.join(),/Incomplete/);
 }
});
test('dissent beyond truncation cannot leave an exportable pass',async()=>{
 const {tests}=await readRows([sample,...Array.from({length:5000},(_,i)=>String(i)),{...sample,status:'failed'}]);
 assert.equal(tests[0].status,'pending');
 assert.ok(tests[0].incomplete);
 assert.throws(()=>exportCases(tests),/Incomplete/);
});
