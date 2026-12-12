import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { getAppById } from "./appsRegistry.mjs";

const TTL = 600;
const APPROVAL_MS = 60_000;
const EXECUTION_MS = 25_000;
const activeCommand = (c, now) => c && ["pending", "running"].includes(c.state) && c.deadline > now;
const MAX_PNG = 900_000;
const PNG_PREFIX = "iVBORw0KGgo";
const allowed = new Set(["pair", "poll", "request", "claim", "finish", "revoke"]);
const token = (bytes) => randomBytes(bytes).toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const same = (a, b) => typeof a === "string" && typeof b === "string" &&
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
const credential = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{24,80}$/.test(value);

export function registerUsbRelay(app, options = {}) {
  const settings = options.settings || process.env;
  const call = options.fetch || fetch;
  const now = options.now || Date.now;
  const approvedOrigin = settings.BETAMOBIX_USB_ORIGIN || (settings.VERCEL_ENV === "preview" && settings.VERCEL_URL ? "https://" + settings.VERCEL_URL : undefined);
  const ready = () => Boolean(approvedOrigin && settings.BETAMOBIX_USB_ADMISSION &&
    settings.KV_REST_API_URL?.startsWith("https://") && settings.KV_REST_API_TOKEN);

  async function redis(...command) {
    const response = await call(settings.KV_REST_API_URL, {
      method: "POST",
      headers: { authorization: "Bearer " + settings.KV_REST_API_TOKEN, "content-type": "application/json" },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(4000),
    });
    const value = await response.json();
    if (!response.ok || value.error) throw Error("Relay storage unavailable");
    return value.result;
  }

  const compareAndUpdate = `
    if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
    if ARGV[2] == '' then redis.call('DEL', KEYS[1])
    else redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL') end
    return 1`;

  app.get("/api/usb-relay/status", (_req, res) => res.set("Cache-Control", "no-store").json({ available: ready() }));
  app.post("/api/usb-relay", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!ready()) return res.status(503).json({ error: "Remote Android pairing is unavailable." });
    if (req.get("Origin") !== approvedOrigin || !req.is("application/json")) {
      return res.status(403).json({ error: "Open the approved Studio URL." });
    }
    const body = req.body || {};
    const fail = (status, error) => res.status(status).json({ error });
    try {
      if (body.operation === "create") {
        if (!same(body.admission, settings.BETAMOBIX_USB_ADMISSION)) return fail(403, "Pairing admission denied.");
        const id = token(18), owner = token(32), invite = token(24);
        const second = Math.floor(Date.now() / (TTL * 1000));
        const quota = await redis("INCR", "betamobix:usb:quota:" + second);
        if (quota === 1) await redis("EXPIRE", "betamobix:usb:quota:" + second, TTL * 2);
        if (quota > 20) return fail(429, "Too many sessions. Wait and try again.");
        await redis("SET", "betamobix:usb:" + id, JSON.stringify({ owner: digest(owner), invite: digest(invite),
          paired: null, expires: Date.now() + TTL * 1000, command: null }), "EX", TTL);
        return res.status(201).json({ id, owner, invite, seconds: TTL });
      }
      if (!allowed.has(body.operation) || !credential(body.id) || !credential(body.secret)) return fail(400, "Invalid relay request.");
      const key = "betamobix:usb:" + body.id;
      const raw = await redis("GET", key);
      if (!raw) return fail(410, "Session ended or expired.");
      const state = JSON.parse(raw);
      if (state.expires <= now()) return fail(410, "Session ended or expired.");
      const secret = digest(body.secret);
      const owner = same(secret, state.owner);
      const operator = same(secret, state.paired);
      const commit = (newState) => redis("EVAL", compareAndUpdate, 1, key, raw, newState ? JSON.stringify(newState) : "");
      if (body.operation === "pair") {
        if (state.paired || !same(secret, state.invite) || !credential(body.operator)) return fail(403, "Pairing code unavailable.");
        state.paired = digest(body.operator);
        state.invite = null;
      } else {
        if (!owner && !operator) return fail(403, "Session access denied.");
        if (body.operation === "poll") {
          const c = state.command;
          const command = c && {
            id: c.id, action: c.action,
            state: ["pending", "running"].includes(c.state) && !activeCommand(c, now()) ? "expired" : c.state,
            url: owner ? c.url : undefined,
            image: operator && c.state === "done" ? c.image : undefined,
            ok: c.ok,
          };
          return res.json({ paired: Boolean(state.paired), expires: state.expires, command });
        }
        if (body.operation === "revoke") {
          if (!await commit(null)) return fail(409, "Session changed. Try again.");
          return res.json({ ok: true });
        }
        if (body.operation === "request") {
          if (!operator || !state.paired) return fail(403, "Operator role required.");
          if (activeCommand(state.command, now())) return fail(409, "A request is already pending.");
          let url;
          if (body.action === "launch") {
            const target = typeof body.appId === "string" ? getAppById(body.appId)?.liveUrl : undefined;
            if (!target || !target.startsWith("https://")) return fail(400, "Select a registered HTTPS app.");
            url = new URL(target).href;
          } else if (body.action !== "capture") return fail(400, "Unknown action.");
          state.command = { id: token(18), action: body.action, url, state: "pending", deadline: now() + APPROVAL_MS };
        } else {
          if (!owner) return fail(403, "Handset owner role required.");
          const c = state.command;
          if (!c || c.id !== body.commandId) return fail(409, "Request is no longer current.");
          if (!activeCommand(c, now())) return fail(409, "Request expired or has already finished.");
          if (body.operation === "claim") {
            if (c.state !== "pending") return fail(409, "Request is no longer pending.");
            c.state = body.approve === true ? "running" : "declined";
            if (c.state === "running") c.deadline = now() + EXECUTION_MS;
          } else if (body.operation === "finish") {
            if (c.state !== "running") return fail(409, "Request is no longer running.");
            const image = body.image;
            if (body.ok === true && c.action === "capture" &&
              (typeof image !== "string" || image.length > MAX_PNG || !image.startsWith(PNG_PREFIX) ||
              !/^[A-Za-z0-9+/]+={0,2}$/.test(image))) return fail(400, "Invalid or oversized screenshot.");
            c.state = "done";
            c.ok = body.ok === true;
            if (c.ok && c.action === "capture") c.image = image;
          }
        }
      }
      if (!await commit(state)) return fail(409, "Session changed. Try again.");
      return res.json({ ok: true });
    } catch {
      return fail(503, "Relay storage unavailable. Try again later.");
    }
  });
}
