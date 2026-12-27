import {ingest} from './ingest.mjs';
const el=id=>document.getElementById(id);
const add=(parent,tag,text)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n};
let tests=[],visible=[],limit=40;
function render(){
 const query=el('q').value.toLowerCase(),fw=el('fw').value,status=el('status').value;
 visible=tests.filter(t=>(!fw||t.framework===fw)&&(!status||t.status===status)&&[t.title,t.source,t.originalId].join(' ').toLowerCase().includes(query));
 el('stats').textContent=visible.length+' of '+tests.length+' cases · '+visible.filter(t=>t.status==='pending').length+' pending';
 el('save').disabled=!visible.length;
 el('more').hidden=visible.length<=limit;
 const list=el('list');list.replaceChildren();
 for(const t of visible.slice(0,limit)){
  const d=add(list,'details',''),s=add(d,'summary',t.title);
  add(s,'small',[t.framework,t.type,t.status].join(' · '));
  add(d,'small',[t.originalId,t.source].filter(Boolean).join(' · '));
  const ol=add(d,'ol','');for(const step of t.steps)add(ol,'li',step);
  if(t.expected)add(d,'p','Expected — '+t.expected);
  if(t.framework.toLowerCase()==='manual'){
   const sel=add(d,'select','');sel.setAttribute('aria-label','Record outcome for '+t.title);
   for(const v of ['pending','passed','failed','skipped'])sel.add(new Option(v,v,false,t.status===v));
   sel.onchange=()=>{t.status=sel.value;render()};
  }
 }
}
function options(){
 el('fw').replaceChildren(new Option('All frameworks',''));
 for(const fw of new Set(tests.map(t=>t.framework)))el('fw').add(new Option(fw,fw));
}
el('files').onchange=async e=>{
 const field=e.target;field.disabled=true;
 try{
  const result=await ingest(field.files);tests=result.tests;
  el('warnings').textContent=result.warnings.join('\n');
  limit=40;el('q').value=el('status').value='';options();render();
 }finally{field.value='';field.disabled=false}
};
for(const id of ['q','fw','status'])el(id).oninput=()=>{limit=40;render()};
el('more').onclick=()=>{limit+=40;render()};
el('save').onclick=()=>{
 const data={tests:visible.map(t=>({...t,id:t.originalId||t.id}))};
 const a=document.createElement('a');a.download='bEtaMobiX-cases.json';
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
options();render();
