import test from 'node:test';
import assert from 'node:assert/strict';
import { ingest } from '../../client/public/intake/ingest.mjs';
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
