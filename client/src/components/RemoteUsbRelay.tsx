import { loadData } from "../interaction";
import { StatusBadge } from "./library/StatusBadge";
import { RequestConsent } from "./RequestConsent";
import { useEffect, useRef, useState } from "react";
import {
  capturePngBase64OnWebUsbAdb,
  connectBrowserWebUsbAdb,
  isWebUsbSupported,
  launchUrlOnWebUsbAdb,
  type WebUsbConnectedDevice,
} from "../utils/webUsbAdb";

type Session = { id: string; secret: string; role: "owner" | "operator"; code?: string };
type Command = { id: string; action: "launch" | "capture"; state: string; url?: string; image?: string; ok?: boolean };
type Snapshot = { paired: boolean; expires: number; command?: Command };

class RelayError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function relay<T>(operation: string, data: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const res = await loadData(operation === "poll" ? "sync" : "relay", "/api/usb-relay", {
    method: "POST", cache: "no-store", signal: signal ?? AbortSignal.timeout(7000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation, ...data }),
  });
  const json = await res.json();
  if (!res.ok) throw new RelayError(json.error || "Relay request failed.", res.status);
  return json as T;
}

export function RemoteUsbRelay({ appId }: { appId: string }) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [admission, setAdmission] = useState("");
  const [code, setCode] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [handledCommandId, setHandledCommandId] = useState<string | null>(null);
  const device = useRef<WebUsbConnectedDevice | null>(null);
  const currentSession = useRef<Session | null>(null);
  const alive = useRef(true);
  const keyRef = useRef(false);
  const retired = useRef(new Set<string>());

  async function end(target: Session, reason: string, notify = true) {
    if (currentSession.current === target) {
      currentSession.current = null;
      const previous = device.current;
      device.current = null;
      setSession(null);
      setSnapshot(null);
      setHandledCommandId(null);
      setMessage(reason);
      void previous?.close();
    }
    if (notify && !retired.current.has(target.id)) {
      retired.current.add(target.id);
      try {
        await relay("revoke", target);
      } catch (error) {
        if (error instanceof RelayError && error.status === 410) return;
        if (alive.current) setMessage(reason + " The server did not confirm revocation. The local handset is disconnected and the session will expire.");
      }
    }
  }

  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    loadData("relay", "/api/usb-relay/status", { signal: controller.signal, cache: "no-store" })
      .then(res => res.ok ? res.json() : { available: false })
      .then(value => { if (!controller.signal.aborted) setAvailable(value.available === true); })
      .catch(() => { if (!controller.signal.aborted) setAvailable(false); });
    function disconnect() {
      const target = currentSession.current;
      if (device.current && target) void end(target, "USB disconnected. Sharing stopped.");
    }
    const usb = (navigator as Navigator & { usb?: EventTarget }).usb;
    usb?.addEventListener("disconnect", disconnect);
    return () => {
      alive.current = false;
      controller.abort();
      usb?.removeEventListener("disconnect", disconnect);
      const target = currentSession.current;
      currentSession.current = null;
      void device.current?.close();
      device.current = null;
      if (target) void relay("revoke", target).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      try {
        const value = await relay<Snapshot>("poll", session!, AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]));
        if (!controller.signal.aborted && !retired.current.has(session!.id)) {
          setSnapshot(value);
          setMessage(previous => previous === "Relay connection interrupted. Waiting to reconnect." ? "" : previous);
        }
      } catch (error) {
        if (!controller.signal.aborted && error instanceof RelayError && [403, 410].includes(error.status)) {
          await end(session!, "Session ended. Sharing stopped.", false);
          return;
        }
        if (!controller.signal.aborted) {
          setSnapshot(null);
          setMessage("Relay connection interrupted. Waiting to reconnect.");
        }
      }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 1900);
    }
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [session]);

  async function act(work: () => Promise<void>) {
    if (keyRef.current) return;
    keyRef.current = true;
    setBusy(true);
    setMessage("");
    try { await work(); }
    catch (error) { if (alive.current) setMessage(error instanceof Error ? error.message : "Action failed."); }
    finally { keyRef.current = false; if (alive.current) setBusy(false); }
  }

  async function share() {
    if (!admission.trim()) throw Error("Enter the team-issued admission key.");
    // The chooser is called from the click handler before the first awaited network request.
    const connected = await connectBrowserWebUsbAdb((message) => {
      if (alive.current) setMessage(message);
    });
    try {
      if (!alive.current) { await connected.close(); return; }
      device.current = connected;
      setMessage("Android authorized. Creating the relay pairing session�");
      const created = await relay<{ id: string; owner: string; invite: string }>("create", { admission }).catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : "The relay did not respond.";
        throw new Error("Android authorized, but the relay could not create a pairing session. " + reason);
      });
      setAdmission("");
      const value: Session = { id: created.id, role: "owner", secret: created.owner, code: created.id + "." + created.invite };
      if (!alive.current) { void relay("revoke", value).catch(() => {}); await connected.close(); return; }
      currentSession.current = value;
      setSession(value);
      setMessage("Share this one-time code privately with your operator.");
    } catch (error) {
      device.current = null;
      await connected.close();
      throw error;
    }
  }

  async function pair() {
    const [id, secret, extra] = code.trim().split(".");
    if (!id || !secret || extra) throw Error("Enter the complete pairing code.");
    const operator = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
    await relay("pair", { id, secret, operator });
    const value: Session = { id, secret: operator, role: "operator" };
    if (!alive.current) { void relay("revoke", value).catch(() => {}); return; }
    currentSession.current = value;
    setSession(value);
    setCode("");
    setMessage("Paired. The handset owner approves each request.");
  }

  async function respond(target: Session, command: Command, approve: boolean) {
    await relay("claim", { ...target, commandId: command.id, approve });
    if (currentSession.current !== target) return;
    setHandledCommandId(command.id);
    if (!approve) { setMessage("Request declined."); return; }
    const connected = device.current;
    let image: string | undefined;
    let ok = false;
    try {
      if (!connected || currentSession.current !== target) throw Error("Handset disconnected.");
      if (command.action === "launch" && command.url) {
        await launchUrlOnWebUsbAdb(connected.adb, command.url);
      } else if (command.action === "capture") {
        image = (await capturePngBase64OnWebUsbAdb(connected.adb)).base64;
        if (image.length > 900_000) throw Error("Screenshot exceeded the private relay limit.");
      } else throw Error("Unsupported action.");
      ok = true;
    } finally {
      if (currentSession.current === target) {
        await relay("finish", { ...target, commandId: command.id, ok, image: ok ? image : undefined });
      }
    }
    setMessage(ok ? "Action completed." : "The handset could not complete the request.");
  }

  const button = "min-h-11 rounded-lg border border-cyan-500 px-3 text-sm font-semibold text-cyan-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 disabled:opacity-50";
  const input = "mt-1 block w-full rounded-lg border border-slate-500 bg-slate-950 p-2 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200";
  const command = snapshot?.command;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-600 bg-slate-900 p-5 text-slate-100" aria-labelledby="usb-relay-heading">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="usb-relay-heading" className="text-base font-bold">Remote Android USB</h2>
        <StatusBadge status={available === null ? "Checking" : available ? "Available" : "Unavailable"}
          tone={available === null ? "info" : available ? "success" : "neutral"} />
      </div>
      {available !== true ? <p>{available === null ? "Checking relay availability…" : "Remote pairing is unavailable here. Use the emulator or the local ADB bridge."}</p> : !session ? <>
        <p>Share a handset from Chrome or Edge over HTTPS. A paired operator can request a launch or a screenshot. The handset owner approves each request.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label>Team admission key<input className={input} type="password" autoComplete="off" maxLength={150} value={admission} onChange={e => setAdmission(e.target.value)} /></label>
            <button type="button" className={button} disabled={busy || !isWebUsbSupported()} onClick={() => void act(share)}>Pair my USB handset</button>
            {!isWebUsbSupported() && <p>This browser cannot share a WebUSB handset. You can join as the operator.</p>}
          </div>
          <div className="space-y-2">
            <label>One-time pairing code<input className={input} autoComplete="off" maxLength={120} value={code} onChange={e => setCode(e.target.value)} /></label>
            <button type="button" className={button} disabled={busy || !code.trim()} onClick={() => void act(pair)}>Join as operator</button>
          </div>
        </div>
      </> : <>
        <p>{snapshot ? snapshot.paired ? "Operator paired." : "Waiting for operator." : "Checking session…"}</p>
        {session.code && !snapshot?.paired && <label>Private pairing code<input readOnly className={input} value={session.code} onFocus={e => e.target.select()} /></label>}
        {session.role === "operator" && snapshot?.paired && <>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy || command?.state === "pending" || command?.state === "running"} onClick={() => void act(async () => { await relay("request", { ...session, action: "launch", appId }); setMessage("Launch requested."); })}>Request app launch</button>
            <button type="button" className={button} disabled={busy || command?.state === "pending" || command?.state === "running"} onClick={() => void act(async () => { await relay("request", { ...session, action: "capture" }); setMessage("Screenshot requested."); })}>Request screenshot</button>
          </div>
          {command && <p role="status">{command.state === "expired" ? "The request timed out. You can try again." : "Request " + command.state + (command.state === "done" ? command.ok ? " successfully." : " with an error." : ".")}</p>}
          {command?.image && <img className="max-h-80 max-w-full" alt="Screenshot approved by the Android handset owner" src={"data:image/png;base64," + command.image} />}
        </>}
        {session.role === "owner" && command?.state === "pending" && handledCommandId !== command.id && (
          <RequestConsent
            description={command.action === "launch"
              ? "Operator requests to open " + command.url
              : "Operator requests a screenshot of the current handset screen."}
            approveLabel={command.action === "launch" ? "Approve launch" : "Approve capture"}
            busy={busy}
            actionClassName={button}
            onApprove={() => void act(() => respond(session, command, true))}
            onDecline={() => void act(() => respond(session, command, false))}
          />
        )}
        <button type="button" className={button} onClick={() => void end(session, "Session closed. Sharing stopped.")}>Revoke session</button>
      </>}
      <p role="status">{busy && !message ? "Working…" : message}</p>
    </section>
  );
}

