import { test } from 'node:test'
import assert from 'node:assert/strict'
import { brianChecks, evaluateBrian } from '../brian.mjs'
import { resolveAppAuditPayload } from '../appsRegistry.mjs'

test('Studio registers exactly BR01 to BR15 only on Senatla',()=>{
  const ids = app => resolveAppAuditPayload(app).uatMatrix.filter(r=>/^BR\d+$/.test(r.id)).map(r=>r.id)
  assert.equal(brianChecks.length,15)
  assert.deepEqual(ids('senatla-ops-qa'),brianChecks.map(c=>c.id))
  assert.deepEqual(ids('umk-commercial'),[])
})
test('missing evidence holds every check',()=>{
  assert.deepEqual([...new Set(Object.values(evaluateBrian({})))],['hold'])
})
const accepted={synthetic:true,separateSession:true,backend:'supabase',actor:'qa',site:'test',day:'today',officeRole:true,officeCount:1,officeAccepted:true,officeSite:'test',officeDay:'today',reloadVerified:true,receipt:{site:'test',day:'today',actor:'qa',count:1,attempts:1,accepted:true,rows:5,days:1}}
test('matched office and authoritative receipt pass',()=>assert.equal(evaluateBrian(accepted).BR15,'pass'))
for(const [name,delta] of Object.entries({sameTab:{separateSession:false},local:{backend:'local'},wrongActor:{actor:'other'},wrongDay:{officeDay:'yesterday'},wrongSite:{officeSite:'other'},duplicate:{receipt:{...accepted.receipt,count:2}},incomplete:{receipt:{...accepted.receipt,rows:4}}})){
 test(name+' cannot certify delivery',()=>assert.equal(evaluateBrian({...accepted,...delta}).BR15,'hold'))
}
test('file input and mocked location never certify native behavior',()=>{
 const result=evaluateBrian({attached:true,retry:true,errorVisible:true,locationVerified:true})
 assert.equal(result.BR05,'hold')
 assert.equal(result.BR08,'hold')
})