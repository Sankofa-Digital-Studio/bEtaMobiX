'use strict';
const hash='2a6832f8385a204755fdcb20b9722a89d7edb0d4efb962e1766773aadfb33600';
const cases=[
 ['Pin the widget','Pinch Home, open Widgets, add Repo Pulse RC6 UAT and choose Explore demo.','The widget shows Demo, two repositories, one blocker and one quick win. No native app icon appears.'],
 ['Switch repositories','Browse repositories → workboard → Blocked → #2. Go back and open component library → Shipped. Repeat at both sizes.','The excerpt reads Synthetic demo evidence. Only #4 Correct the empty state is shipped in component library. No browser opens.'],
 ['Test both sizes','Resize 4×2 → 2×2 → 4×2. Record the actual grids. Try larger text and TalkBack. In compact mode open Browse repositories to find settings. Restore prior settings.','Back, settings, statuses and task details stay reachable and legible. Mark unsupported sizes or unavailable speech testing blocked.'],
 ['Restart offline','Set two demo widgets to different repositories. Export this log. Disable data and Wi-Fi, restart and unlock. Check both widgets before launching the PWA. Remove just the second test widget.','The selections and times survive independently. The first widget still works. Reopen this checklist in the same browser.'],
 ['Reject a bad import','Offline, open Quick wins → #1. Open widget settings and import reject.json. Read the message, tap Done and reconnect.','Invalid scan is reported. Review keyboard navigation remains present once. Use notes for protected screens.'],
 ['Open the PWA twice','Open the preview online first. Wait for offline readiness and install the PWA if offered. Import A.json through Work without signing in. Reload offline, then reimport and reconnect. Close the PWA. From the widget open workboard externally and import A.json if prompted. Search for Check offline recovery. Without closing it, open component library from the widget.','Offline reload restores the shell only. Reimport gives four tasks. Cold opens workboard with three tasks. Warm clears search and shows only #4. Record browser fallback separately. A new tab cannot prove a warm switch.'],
 ['Observe automatic refresh','Only with a separately approved disposable board and independent operator. Pause recording. In the isolated PWA create a separate test grant. Enter its code in widget setup, tap Connect, then clear the clipboard and confirm only that board appears. Keep a separate control grant. Keep the PWA closed while the operator saves a newer synthetic board. Wait through a 30-minute job interval and note any delay.','A newer timestamp and known counts appear without touching Refresh. Manual refresh cannot pass this case. Without an operator mark blocked.'],
 ['Revoke access','On the approved isolated board only, disconnect the phone and have the operator revoke just its test grant. Reconnect and refresh. After confirmed denial, restart and unlock. Check that the control grant still works, then revoke it too.','Cached data may persist until denial. After denial the tasks stay absent through reboot. Local clearing or a network error cannot prove revocation.']
];
const $=id=>document.getElementById(id);
const key='bm-nova-1-'+hash;
const choices=['Pending','Pass','Fail','Blocked'];
const now=()=>new Date().toISOString();
const fresh=()=>({run:crypto.randomUUID(),device:'',verifiedAt:'',rows:cases.map(()=>({state:'Pending',note:'',time:''}))});
let data=fresh(),writable=true;
try{
 const old=JSON.parse(localStorage.getItem(key));
 if(old){
  if(!/^[a-f0-9-]{36}$/.test(old.run)||typeof old.device!=='string'||typeof old.verifiedAt!=='string'||!Array.isArray(old.rows)||old.rows.length!==8||!old.rows.every(r=>choices.includes(r.state)&&typeof r.note==='string'&&typeof r.time==='string'))throw Error();
  data=old;
 }
}catch{writable=false}
const add=(p,t,s)=>{const e=document.createElement(t);e.textContent=s;p.append(e);return e};
const refs=[];
$('device').value=data.device;
$('hash').textContent=hash;
let confirmed=false,attempt=0;
function showCheck(){
 $('match').className=confirmed?'good':'warn';
 $('match').textContent=confirmed?'Exact RC6 UAT file matched.':data.verifiedAt?'Earlier verification saved. Reselect the APK to confirm this session.':'Waiting for the RC6 UAT file.';
 $('install').hidden=!confirmed;
}
async function verify(){
 const seq=++attempt, file=$('apk').files[0];confirmed=false;showCheck();refresh();
 if(!file)return;
 try{
  if(file.size!==58269)throw Error();
  const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  if(seq!==attempt)return;
  if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error();
  confirmed=true;data.verifiedAt=now();showCheck();save();
 }catch{
  if(seq!==attempt)return;
  $('match').textContent='Stop. The file differs or cannot be verified. Do not install.';
  refresh();
 }
}
$('apk').onchange=verify;
function status(i){
 const r=data.rows[i];
 if(r.state==='Fail')return 'failed';
 if(r.state!=='Pass'||!r.note.trim()||!r.time||!confirmed||!$('real').checked||!data.device.trim())return 'pending';
 if(i>=6&&(!$('isolated').checked||!$('paired').checked))return 'pending';
 return 'passed';
}
function refresh(){
 let pass=0,fail=0;
 refs.forEach((v,i)=>{
  const outcome=status(i);
  if(outcome==='passed')pass++;
  if(outcome==='failed')fail++;
  v.tag.textContent='RP-EMUI-0'+(i+1)+' · '+(data.rows[i].state==='Blocked'?'Blocked':outcome);
  v.msg.textContent=data.rows[i].state==='Pass'&&outcome!=='passed'?'Pending. Verify this APK, confirm the phone and enter device details and an observation. Feed checks also require isolation and pairing confirmation.':'';
 });
 $('bar').value=pass;$('totals').textContent=pass+' of 8 passed · '+fail+' failed · '+(8-pass-fail)+' pending';
}
function save(){
 data.device=$('device').value;
 refresh();
 if(!writable){$('saved').textContent='Local storage unavailable or unreadable. Export before leaving.';return}
 try{
  const prior=JSON.parse(localStorage.getItem(key));
  if(prior && (prior.run!==data.run||prior.rev!==data.rev))throw Error();
  data.rev=(data.rev||0)+1;localStorage.setItem(key,JSON.stringify(data));
  $('saved').textContent='Saved on this device · '+data.run.slice(0,8);
 }catch{writable=false;$('saved').textContent='Save interrupted or another tab changed the log. Export now.'}
}
function render(){
 $('list').replaceChildren();refs.length=0;
 cases.forEach(([name,step,expected],i)=>{
  if(i===6){
   const s=add($('list'),'section','');
   add(s,'b','Separate approval required');
   add(s,'p','These last two cases require an isolated live feed. The web sample cannot supply it.');
   for(const [id,txt] of [['isolated','Approved synthetic workspace confirmed'],['paired','A test grant was successfully paired']]){
    const label=add(s,'label',''),input=add(label,'input','');input.type='checkbox';input.id=id;label.append(' '+txt);input.onchange=refresh;add(s,'br','');
   }
  }
  const d=add($('list'),'details',''),h=add(d,'summary',name),tag=add(h,'small','');
  add(d,'p',step);add(d,'b',expected);
  const l=add(d,'label','Outcome'),select=add(l,'select','');
  choices.forEach(c=>select.add(new Option(c,c)));select.value=data.rows[i].state;
  const note=add(add(d,'label','Observed result, time and evidence reference'),'textarea','');
  note.rows=3;note.maxLength=380;note.value=data.rows[i].note;
  const msg=add(d,'small','');msg.className='warn';refs.push({tag,msg});
  select.onchange=note.oninput=()=>{data.rows[i]={note:note.value,state:select.value,time:now()};save()};
 });
}
function download(name,obj){
 const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));
 const a=add(document.body,'a','');a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
$('device').oninput=save;$('real').onchange=refresh;
$('scan').onclick=()=>{
 const scannedAt=now(),names=['sample/workboard','sample/component-library'];
 const items=['Review keyboard navigation','Check offline recovery','Plan release checks','Correct the empty state'].map((title,i)=>({
  title,repo:names[Number(i===3)],number:i+1,updatedAt:scannedAt,kind:i===3?'merged':'issue',
  signal:['none','blocked','planned','none'][i],quickWin:i===0?'Bounded UI check':'',detail:'Synthetic demo evidence'
 }));
 download('A.json',{scannedAt,repositories:names.map(name=>({name})),items});
};
$('bad').onclick=()=>download('reject.json',{invalid:true});
$('export').onclick=()=>{
 const snapshot=crypto.randomUUID(),name='RC6-'+data.run.slice(0,8)+'-'+snapshot.slice(0,8)+'.json';
 const tests=cases.map(([title,step,expected],i)=>({id:'RP-EMUI-0'+(i+1),title,steps:[step],expected,framework:'manual',type:'e2e',
  source:'repo-pulse/rc6/'+data.run+'/'+snapshot,status:status(i),reported:data.rows[i]}));
 download(name,{project:'repo-pulse',version:'2.1.0-rc.6',apkSha256:hash,package:'za.sankofa.repopulse.widget.rc6uat',runId:data.run,
  snapshot,device:data.device,physicalAttestation:$('real').checked,matchedThisSession:confirmed,verifiedAt:data.verifiedAt,
  isolated:$('isolated').checked,paired:$('paired').checked,createdAt:now(),tests});
 $('file').textContent='Check Downloads for '+name+'. Keep the full record before starting again.';
};
$('clear').onclick=()=>{
 if(!confirm('Start a new run? Export first. This clears this phone’s current checklist.'))return;
 try{const prior=JSON.parse(localStorage.getItem(key));if(prior&&(prior.run!==data.run||prior.rev!==data.rev))throw Error();localStorage.removeItem(key)}catch{$('saved').textContent='Cannot safely clear. Export and reopen.';return}
 location.reload();
};
render();showCheck();save();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready)
 .then(()=>{$('offline').textContent='Guide ready offline. After reopening, reconfirm your phone and file.'})
 .catch(()=>{$('offline').textContent='Offline guide unavailable. Export before going offline.'});
