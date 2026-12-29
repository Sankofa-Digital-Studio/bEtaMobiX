import React, { useEffect, useRef, useState } from "react";
import { AuditPayload } from "../types";
import { loadData } from "../interaction";

const UAT = "https://b-eta-mobi-x-git-preview-sanfoka-digital.vercel.app";
export function wirelessHref(id: string) {
  const local = ["localhost", "127.0.0.1", "::1"].includes(location.hostname);
  return (local || location.origin === UAT ? "" : UAT) + "/?view=wireless&app=" + encodeURIComponent(id);
}

const tasks: Record<string, {title:string; step:string; expected:string}> = {
  "sankofa-computelab": {
    title: "Find your next lesson in ComputeLab",
    step: "On the overview, choose Continue learning.",
    expected: "Mastery pathway opens and you can see the next learning activity."
  },
  "senatla-ops-qa": {
    title: "Find the Senatla Ops sign-in form",
    step: "Open the app in a signed-out browser. Tap the first sign-in field. Do not enter credentials.",
    expected: "The form loads, the field accepts focus and you can reach the sign-in button."
  },
  "bridge5": {
    title: "Find where to start in Bridge5",
    step: "Open the welcome page and look for the learner sign-in or start action. Stop before entering personal details.",
    expected: "You can identify how a learner would start without help."
  },
  "umk-commercial": {
    title: "Find the PowerCalc amount controls",
    step: "Open the calculator and locate the amount options. Do not submit a transaction or enable location.",
    expected: "The calculator and amount controls are readable and easy to reach."
  },
  "sankofa-aplus-mastery": {
    title: "Open the A+ Mastery study site",
    step: "Open the start page and locate the main study or documentation navigation. Stop before signing in.",
    expected: "The page loads cleanly and study navigation is readable on mobile without horizontal scrolling."
  },
  "sankofa-water-pwa": {
    title: "Open the Matjhabeng Water PWA home",
    step: "Open the start page and locate water monitoring or incident response actions. Do not submit a live report.",
    expected: "The home screen loads cleanly with readable controls on mobile."
  },
  "well-of-christ": {
    title: "Open the Well of Christ Reading Room",
    step: "Open the start page and check the devotional reading navigation. Do not open protected leadership controls.",
    expected: "The reading room loads cleanly and is easy to browse on mobile."
  },
  "repo-pulse": {
    title: "Check the Repo Pulse RC6 sample",
    step: "Choose Open sample board. Search for Verify offline recovery. Keep private repositories closed.",
    expected: "One matching task appears. Record widget results separately."
  },
  "career-bud": {
    title: "Open Career Bud home",
    step: "Open the start page and inspect the main navigation and commitments view. Do not submit personal details.",
    expected: "The home page loads cleanly and is readable on mobile without horizontal scrolling."
  }
};
export const taskFor = (id:string) => tasks[id] ?? {title:"Check the start page",step:"Open the app.",expected:"The start page is readable."};

type Session = {id:string; secret:string};
type Snapshot = {paired:boolean; expires:number; command?:{
  id:string; url:string; appId:string; state:string; linkTapped?:boolean; ok?:boolean
}};
const primary = "block w-full text-center rounded-xl py-3 px-3 bg-cyan-300 text-slate-950 font-bold";
const secondary = "w-full rounded-xl px-3 border border-slate-600 text-slate-100";
const panel = "space-y-3 rounded-2xl bg-slate-900 border border-slate-700 p-4 sm:p-6";

export function WirelessTest({audit,lock,home}:{audit:AuditPayload;lock:(value:boolean)=>void;home:()=>void}) {
  const appId = audit.appId;
  const task = taskFor(appId);
  const [invitation] = useState(() => new URLSearchParams(location.hash.slice(1)));
  const tester = invitation.has("invite") || invitation.has("id");
  const [session,setSession] = useState<Session|null>(null);
  const [snapshot,setSnapshot] = useState<Snapshot|null>(null);
  const [invite,setInvite] = useState<{href:string;qr:string}|null>(null);
  const [ended,setEnded] = useState(false);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState("");
  const [copied,setCopied] = useState(false);
  const [key,setKey] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const [refresh,setRefresh] = useState(0);
  const cmd = snapshot?.command;
  const state = cmd?.state;
  const pending = state === "pending";
  const running = state === "running";
  const active = Boolean(session);
  const remaining = snapshot && Math.max(0,Math.ceil((snapshot.expires-Date.now())/60000));
  const external = wirelessHref(appId).startsWith("https:");
  useEffect(() => {
    if (tester) history.replaceState(history.state,"",location.pathname+location.search);
  },[tester]);
  useEffect(() => {
    lock(active || (tester && !ended));
    return () => lock(false);
  },[active, tester, ended,lock]);

  function close() {
    setSession(null);
    setSnapshot(null);
    setInvite(null);
    setEnded(true);
  }
  async function call(operation:string, fields:Record<string, unknown> = {}, signal?:AbortSignal) {
    const res = await loadData(operation==="poll"?"sync":"relay","/api/browser-relay",{
      method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
      keepalive:operation==="opened",signal:signal ?? AbortSignal.timeout(15000),
      body:JSON.stringify({operation,...session,...fields})
    });
    const data = await res.json();
    if (res.status===410 && !signal?.aborted) {close();throw Error("The session has ended.");}
    if (!res.ok) throw Error(data.error || "The request could not be completed.");
    return data;
  }

  useEffect(() => {
    if (!session || busy) return;
    const controller = new AbortController();
    let timer:number;
    async function poll() {
      try {
        const next:Snapshot = await call("poll",{},AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]));
        if (controller.signal.aborted) return;
        if (next.command && next.command.appId !== appId) throw Error("The app does not match your invitation.");
        if (next.paired) setInvite(null);
        setSnapshot(next);
        timer = window.setTimeout(poll,2500);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error?err.message:"Connection interrupted.");
      }
    }
    void poll();
    return () => { controller.abort();window.clearTimeout(timer); };
  },[session,busy,refresh,appId]);

  async function act(operation:string, fields:Record<string,unknown> = {}) {
    if (sending.current) return;
    sending.current=true;
    setBusy(operation);setError("");
    try {
      const data = await call(operation,fields);
      if (operation==="create") {
        setKey(String(fields.admission));
        setSession({id:data.id,secret:data.operator});
        setInvite({href:location.origin+wirelessHref(appId)+"#id="+data.id+"&invite="+data.invite,qr:data.qr});
        setCopied(false); setEnded(false);
      } else if (operation==="pair") {
        setSession({id:String(fields.id),secret:data.owner});
      } else if (operation==="revoke") close();
      else setSnapshot(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Check your connection."); }
    finally {sending.current=false;setBusy("");setRefresh(x=>x+1);}
  }
  const message = ended ? "Session ended. No more requests can be sent." :
    !active ? (tester ? "You’re invited to test this app." : "You’re organising this test.") :
    !snapshot ? "Checking session…" : !snapshot.paired ? "Waiting for the tester to join…" :
    pending ? (tester?"A request is ready. You decide whether to open the app.":"Waiting for the tester’s decision…") :
    running ? (tester?"Approved. Try the task below.":cmd?.linkTapped?"The tester tapped the app link. Waiting for a result…":"Approved. Waiting for the tester to open the app…") :
    state==="done" ? (cmd?.ok?"Passed · The tester confirmed the expected result.":"Needs attention · The tester couldn’t complete the task.") :
    state==="declined" ? "The tester declined. The app was not opened." :
    state==="expired" ? "The request timed out. No result was recorded." :
    tester?"Connected. Wait here for the organiser to send the task.":"Tester connected. Send the task when ready.";

  if (external) return <a className={primary} href={wirelessHref(appId)}>Continue in UAT with {audit.appName}</a>;
  return <article className="mx-auto max-w-2xl space-y-5 text-sm leading-relaxed">
    <div>
      <p className="font-semibold text-cyan-300">Wireless testing · {tester?"Tester":"Organiser"}</p>
      <h1 className="mt-2 text-2xl font-bold text-white">{task.title}</h1>
      <p className="mt-2 text-slate-300">{audit.appName} · {new URL(audit.liveUrl).hostname}</p>
    </div>
    <section className={panel}>
      <h2 className="text-base font-bold">What to try</h2>
      <p>{task.step}</p>
      <p className="text-emerald-200"><strong>Expected result</strong><br/>{task.expected}</p>
      <p className="text-slate-300">The app opens in a new tab. Return to Studio to report what happened. Only your decision, link tap and result are shared. No screen access.</p>
    </section>
    <section className={panel}>
      <h2 role="status" className="text-base font-semibold">{busy?"Working…":message}</h2>
      {remaining != null && <p className="text-slate-300">About {remaining} min left · Keep this tab open.</p>}
      {error && <p role="alert" className="text-amber-200">{error}</p>}
      {error && active && <button className={secondary} onClick={()=>{setError("");setRefresh(x=>x+1)}}>Check connection</button>}
      {!active && !tester && <>
        <p>Invite one person on another phone or computer. They have 30 minutes to test this app. They don’t need your operator key.</p>
        {!key ? <label className="block">Operator key
          <input ref={input} type="password" autoComplete="off" className="mt-2 block min-h-12 w-full rounded-xl border border-slate-600 bg-slate-950 px-3"/>
          <span className="text-slate-400">Use the private key provided by your Studio administrator. If you’re testing, open the invitation you received instead.</span>
        </label> : <p>This tab remembers your key until you refresh or close it.</p>}
        <button className={primary} disabled={!!busy} onClick={()=>act("create",{appId,admission:key || input.current?.value.trim()})}>Create invitation</button>
        {key && <button className={secondary} onClick={()=>setKey("")}>Forget key</button>}
      </>}
      {tester && !active && !ended && <>
        <p>Joining starts a private test session. You can decline the request or leave at any time.</p>
        <button className={primary} disabled={!!busy} onClick={()=>act("pair",{appId,id:invitation.get("id"),secret:invitation.get("invite")})}>Join test</button>
      </>}
      {invite && <>
        <p>Send this private link to the tester or let them scan the code. It works once. They may need to sign in to UAT.</p>
        <button className={primary} onClick={async()=>{try{await navigator.clipboard.writeText(invite.href);setCopied(true)}catch{setError("Use the invitation link below.")}}}>{copied?"Invitation copied":"Copy invitation"}</button>
        <img className="mx-auto w-48 max-w-full rounded-xl" alt="Scan to join this test" src={invite.qr}/>
        <a href={invite.href} className="block text-center text-cyan-200 underline">Private invitation link</a>
      </>}
      {!tester && snapshot?.paired && !pending && !running &&
        <button className={primary} disabled={!!busy} onClick={()=>act("request",{appId,action:"launch"})}>{state?"Send another request":"Send test request"}</button>}
      {tester && pending && <div className="grid grid-cols-2 gap-3">
        <button className={primary} disabled={!!busy} onClick={()=>act("claim",{commandId:cmd?.id,approve:true})}>Approve</button>
        <button className={secondary} disabled={!!busy} onClick={()=>act("claim",{commandId:cmd?.id,approve:false})}>Decline</button>
      </div>}
      {tester && running && cmd && <>
        <a className={primary} href={cmd.url} target="_blank" rel="noopener noreferrer" onClick={()=>{if(!cmd.linkTapped) void act("opened",{commandId:cmd.id})}}>Open {audit.appName}</a>
        <p>Did you see the expected result?</p>
        <div className="grid grid-cols-2 gap-3">
          <button className={secondary} disabled={!!busy || !cmd.linkTapped} onClick={()=>act("finish",{commandId:cmd.id,ok:true})}>Yes, it worked</button>
          <button className={secondary} disabled={!!busy} onClick={()=>act("finish",{commandId:cmd.id,ok:false})}>No, I got stuck</button>
        </div>
      </>}
      {active && <button className={secondary} disabled={!!busy} onClick={()=>act("revoke")}>End session</button>}
      {!active && (!tester || ended) && <button className={secondary} onClick={home}>Back to Studio</button>}
    </section>
  </article>;
}
