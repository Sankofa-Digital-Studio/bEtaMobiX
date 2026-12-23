const el = id => document.getElementById(id);
const show = (id, visible) => { el(id).hidden = !visible; };
const status = text => { el('status').textContent = text; };
const fragment = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, '', location.pathname);
let operatorKey = "";
let session, command, timer, operator = false, busy = false, generation = 0;
const groups = ['setup','incoming','sharing','operator','decision','result','resume','revoke'];
function clear() {
  generation++;
  clearTimeout(timer);
  session = command = null;
  el('clock').textContent = '';
  groups.forEach(id => show(id, false));
  for (const id of ['launch','invite']) el(id).removeAttribute('href');
  el('qr').removeAttribute('src');
  el('target').textContent = '';
  status('Session ended. Access has stopped.');
  if (operator) show('setup',true);
}
async function api(operation, fields = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const previous = session;
    const res = await fetch('/api/browser-relay', { method:'POST', cache:'no-store',
      keepalive:operation === 'opened', signal:controller.signal, headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ operation, ...session, ...fields }) });
    const value = await res.json();
    if (res.status === 410) { if (session === previous) clear(); throw Error('Session expired or ended.'); }
    if (!res.ok) throw Error(value.error || 'Request failed.');
    return value;
  } finally { clearTimeout(timeout); }
}
function render(state) {
  command = state.command;
  const remaining = Math.max(0, Math.ceil((state.expires - Date.now()) / 1000));
  el('clock').textContent = 'Time left · ' + Math.floor(remaining/60) + 'm ' + remaining%60 + 's';
  el('pass').disabled = !command?.linkTapped;
  const stage = command?.state;
  show('sharing', operator && !state.paired);
  if (state.paired) {
    el('invite').removeAttribute('href');
    el('qr').removeAttribute('src');
  }
  show('operator', operator && state.paired && !['pending','running'].includes(stage));
  show('decision', !operator && stage === 'pending');
  show('result', !operator && stage === 'running');
  show('revoke', true);
  show('resume', false);
  el('target').textContent = command ? command.url : '';
  if (!operator && stage === 'running') el('launch').href = command.url;
  else el('launch').removeAttribute('href');
  status(({pending:operator?'Waiting for approval…':'New test request',running:operator?(command?.linkTapped?'App link tapped. Waiting for the result.':'Approved. Waiting for the app link.'):'Approved. Open the app below.',
    declined:'Request declined.',expired:'Request expired.',done:command?.ok?'Passed · reported by phone':'Failed · reported by phone'})[stage]
    || (!state.paired?'Waiting for a phone…':operator?'Phone paired. Choose an app.':'Paired. Waiting for a test…'));
}
async function poll() {
  const current = ++generation;
  clearTimeout(timer);
  try {
    const state = await api('poll');
    if (current !== generation) return;
    render(state);
    timer = setTimeout(poll, 2200);
  } catch (error) {
    if (current !== generation || !session) return;
    status('Connection interrupted. ' + error.message);
    for (const id of ['decision','result','operator']) show(id,false);
    show('resume',true);
  }
}
function action(id, work) {
  el(id).onclick = async () => {
    if (busy) return;
    generation++;
    clearTimeout(timer);
    busy = true;
    const buttons = document.querySelectorAll('button');
    buttons.forEach(b => b.disabled = true);
    el('error').textContent = '';
    status('Working…');
    try { await work(); }
    catch (error) {
      el('error').textContent = error.message;
      if (!session) status('Request stopped.');
    } finally {
      buttons.forEach(b => b.disabled = false);
      el('pass').disabled = !command?.linkTapped;
      busy = false;
      if (session) await poll();
    }
  };
}
action('create', async () => {
  const admission = operatorKey || el('admission').value;
  const value = await api('create',{admission});
  operatorKey = admission;
  el('admission').parentElement.hidden = true;
  el('hint').textContent = 'This tab can create another invitation. Closing or refreshing it clears the key.';
  show('forget',true);
  el('admission').value = '';
  operator = true;
  el('copy').textContent = 'Copy invitation';
  session = {id:value.id, secret:value.operator};
  el('invite').href = location.origin + location.pathname + '#id=' + value.id + '&invite=' + value.invite;
  show('setup',false);
  if (value.qr) {
    el('qr').src = value.qr;
    show('qr',true);
  }
});
el('forget').onclick = () => {
  operatorKey = '';
  location.reload();
};
el('launch').addEventListener('click', async () => {
  if (!session || !command || command.linkTapped || busy) return;
  const current = command;
  try {
    await api('opened', {commandId:current.id});
    if (session && command?.id === current.id) await poll();
  } catch (error) { el('error').textContent = error.message; }
});
action('join', async () => {
  const id = fragment.get('id');
  const {owner} = await api('pair',{id,secret:fragment.get('invite')});
  session = {id,secret:owner};
  show('incoming',false);
});
action('request',()=>api('request',{appId:el('app').value,action:'launch'}));
for (const id of ['approve','decline']) action(id,()=>api('claim',{commandId:command.id,approve:id==='approve'}));
for (const id of ['pass','fail']) action(id,()=>api('finish',{commandId:command.id,ok:id==='pass'}));
action('revoke', async () => { await api('revoke'); clear(); });
action('resume',async()=>{});
el('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(el('invite').href); el('copy').textContent='Copied'; }
  catch { el('copy').textContent='Hold the link above to copy'; }
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden && session && !busy) void poll();});
try {
  const response = await fetch('/api/browser-relay/status',{cache:'no-store'});
  if (!(await response.json()).available) throw Error('Wireless testing is unavailable on this host.');
  const joining = fragment.has('invite');
  show(joining?'incoming':'setup',true);
  status(joining?'You have a private invitation.':'Start a private session.');
  el('heading').textContent = joining?'Join a phone test':'Connect a phone';
} catch(error) { status(error.message); }
