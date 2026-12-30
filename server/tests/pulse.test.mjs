import {claim} from '../../client/public/intake/pulse.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const code='RP1.sb_publishable_'+'x'.repeat(22)+'.'+'a'.repeat(64);
test('one endpoint, cases only and no inherited pass claims',async()=>{
 const rows=Array.from({length:210},(_,i)=>({title:'Case '+i,status:'passed'}));
 const a=await claim(code,async(url,init)=>{
   assert.equal(new URL(url).hostname,'edxuogshtvgvyyypqnug.supabase.co');
   assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
   return Response.json({project:'team/app',tests:rows});
 });
 assert.equal(a.tests.length,210);assert.ok(a.tests.every(t=>t.status==='pending'));
});
test('reject mixed secrets, bad codes, replay denials and incomplete transfers',async()=>{
 await assert.rejects(claim('bad',()=>{throw Error('Network called')}),/Bad code/);
 await assert.rejects(claim(code,async()=>new Response('',{status:403})));
 for(const data of [{tests:[{title:'One'}],password:'example'},{tests:[{}]},{tests:[]}])
  await assert.rejects(claim(code,async()=>Response.json({project:'team/app',...data})));
});
