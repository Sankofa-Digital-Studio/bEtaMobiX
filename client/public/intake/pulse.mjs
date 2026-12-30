import {ingest} from './ingest.mjs';
const endpoint='https://edxuogshtvgvyyypqnug.supabase.co/rest/v1/rpc/pulse_bx_claim';
export async function claim(code,request=fetch){
 const parts=/^RP1\.(sb_publishable_[A-Za-z0-9_-]{12,160})\.([0-9a-f]{64})$/.exec(code.trim());
 if(!parts)throw Error('Bad code');
 const response=await request(endpoint,{method:'POST',headers:{apikey:parts[1],'Content-Type':'application/json'},
   body:JSON.stringify({ticket:parts[2]}),redirect:'error',cache:'no-store',credentials:'omit',
   referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('Denied');
 const data=await response.json();
 if(!/^[\w-]+\/[\w.-]+$/.test(data.project)||!Array.isArray(data.tests)||!data.tests.length||
   data.tests.length>10000||Object.keys(data).some(k=>!['project','revision','tests'].includes(k)))throw Error('Invalid response');
 // Ignore pass claims from every imported scan. Do not execute uploaded code.
 const tests=[];const warnings=[];
 for(let i=0;i<data.tests.length;i+=100){
   const rows=data.tests.slice(i,i+100).map(({title,source,type,framework,expected,steps},n)=>({
    title,source,type,framework,expected,steps,status:'pending',id:'pulse-'+(i+n)
   }));
   const subset=await ingest([new File([JSON.stringify({tests:rows})],'pulse.json')]);
   if(subset.tests.length!==rows.length||subset.warnings.length)throw Error('Incomplete transfer');
   tests.push(...subset.tests);
 }
 return {tests,warnings,project:data.project};
}
