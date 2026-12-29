import QRCode from "qrcode";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { getAppById } from "./appsRegistry.mjs";

const lifetime = 1800;
const token = () => randomBytes(32).toString("base64url");
const valid = value => typeof value === "string" && /^[\w-]{43}$/.test(value);
const digest = value => createHash("sha256").update(value).digest("hex");
const equals = (a, b) => typeof a === "string" && typeof b === "string" &&
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
const prefix = "betamobix:browser:";

function memoryStore(now) {
  const sessions = new Map();
  return {
    create(key, value) {
      for (const [id, item] of sessions) if (item.expires <= now()) sessions.delete(id);
      if (sessions.size >= 20) return false;
      sessions.set(key, { value, expires: now() + lifetime * 1000 });
      return true;
    },
    read(key) {
      const item = sessions.get(key);
      if (item && item.expires <= now()) sessions.delete(key);
      return sessions.get(key)?.value;
    },
    update(key, before, after) {
      if (this.read(key) !== before) return false;
      if (after) sessions.get(key).value = after;
      else sessions.delete(key);
      return true;
    },
  };
}

function redisStore(settings, call, now) {
  async function redis(...args) {
    const response = await call(settings.KV_REST_API_URL, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { authorization: "Bearer " + settings.KV_REST_API_TOKEN, "content-type": "application/json" },
      body: JSON.stringify(args),
    });
    const data = await response.json();
    if (!response.ok || data.error) throw Error("Storage unavailable");
    return data.result;
  }
  return {
    async create(key, value) {
      const quota = prefix + "quota:" + Math.floor(now() / (lifetime * 1000));
      if (await redis("INCR", quota) > 20) return false;
      await redis("EXPIRE", quota, lifetime * 2);
      if (await redis("SET", key, value, "EX", lifetime, "NX") !== "OK") throw Error("Session not created");
      return true;
    },
    read: key => redis("GET", key),
    update: (key, before, after) => redis("EVAL", `
      if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
      if ARGV[2] == '' then redis.call('DEL', KEYS[1])
      else redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL') end
      return 1`, 1, key, before, after),
  };
}

export function registerBrowserRelay(app, options = {}) {
  const settings = options.settings || process.env;
  const now = options.now || Date.now;
  const origin = settings.BETAMOBIX_BROWSER_ORIGIN ||
    (settings.VERCEL_ENV === "preview" && settings.VERCEL_GIT_COMMIT_REF === "preview" ? "https://b-eta-mobi-x-git-preview-sanfoka-digital.vercel.app" : "") ||
    (settings.VERCEL_ENV === "preview" && settings.VERCEL_URL ? "https://" + settings.VERCEL_URL : "");
  const admission = settings.BETAMOBIX_BROWSER_ADMISSION;
  const local = !settings.VERCEL && settings.BETAMOBIX_BROWSER_MEMORY === "1";
  const store = local ? memoryStore(now) : redisStore(settings, options.fetch || fetch, now);
  const available = Boolean(admission && origin && URL.canParse(origin) &&
    new URL(origin).origin === origin &&
    (local ? /^https?:/.test(origin) :
      origin.startsWith("https://") && settings.KV_REST_API_URL?.startsWith("https://") && settings.KV_REST_API_TOKEN));

  app.get("/api/browser-relay/status", (_, res) => res.set("Cache-Control", "no-store").json({ available }));
  app.post("/api/browser-relay", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const fail = (status, error) => res.status(status).json({ error });
    if (!available) return fail(503, "Wireless sessions are unavailable.");
    if (req.get("Origin") !== origin || !req.is("application/json")) return fail(403, "Open the approved Studio address.");
    const body = req.body || {};
    const { operation, id, secret } = body;
    try {
      if (operation === "create") {
        if (!equals(admission, body.admission)) return fail(403, "Admission denied.");
        const appId = body.appId ?? "sankofa-computelab";
        if (typeof appId !== "string" || getAppById(appId)?.id !== appId) return fail(400, "Choose an app in Studio.");
        const id = token(), operator = token(), invite = token();
        const state = { appId, operator: digest(operator), invite: digest(invite), owner: null,
          expires: now() + lifetime * 1000, command: null };
        if (!await store.create(prefix + id, JSON.stringify(state))) return fail(429, "Session limit reached.");
        const qr = await QRCode.toDataURL(origin + "/?view=wireless&app=" + appId + "#id=" + id + "&invite=" + invite, { width: 280 });
        return res.status(201).json({ id, operator, invite, qr, seconds: lifetime });
      }
      if (!valid(id) || !valid(secret)) return fail(400, "Invalid session credentials.");
      const key = prefix + id;
      const raw = await store.read(key);
      const state = raw && JSON.parse(raw);
      if (!state || state.expires <= now()) return fail(410, "Session ended or expired.");
      const commit = async (result = { ok: true }) => {
        const saved = await store.update(key, raw, operation === "revoke" ? "" : JSON.stringify(state));
        return saved ? res.json(result) : fail(409, "Session changed. Check its status.");
      };
      const hash = digest(secret);
      if (operation === "pair") {
        if (body.appId !== state.appId) return fail(409, "This invitation is for another app. Open the original link.");
        if (state.owner || !equals(hash, state.invite)) return fail(403, "Invitation unavailable.");
        const owner = token();
        state.owner = digest(owner);
        state.invite = null;
        return await commit({ owner });
      }
      const operator = equals(hash, state.operator);
      const owner = equals(hash, state.owner);
      if (!operator && !owner) return fail(403, "Access denied.");
      if (operation === "revoke") return await commit();
      const command = state.command;
      if (command?.state === "pending" && command.deadline <= now()) command.state = "expired";
      if (operation === "poll") return res.json({ paired: Boolean(state.owner), expires: state.expires, command });
      if (operation === "request") {
        if (!operator || !state.owner) return fail(403, "A paired operator is required.");
        if (["pending", "running"].includes(command?.state)) return fail(409, "A test is already open.");
        if (body.appId !== state.appId) return fail(400, "The test must match the invitation.");
        const target = typeof body.appId === "string" && getAppById(body.appId);
        if (body.action !== "launch" || !target?.liveUrl?.startsWith("https://") || body.url !== undefined)
          return fail(400, "Select a registered HTTPS app.");
        state.command = { id: token(), action: "launch", appId: body.appId, url: new URL(target.liveUrl).href,
          state: "pending", deadline: Math.min(state.expires, now() + 180000) };
        return await commit();
      }
      if (!owner) return fail(403, "Phone owner approval required.");
      if (!command || command.id !== body.commandId) return fail(409, "This request is no longer active.");
      if (operation === "claim" && command.state === "pending" && typeof body.approve === "boolean") {
        command.state = body.approve ? "running" : "declined";
        command.deadline = state.expires;
      } else if (operation === "opened" && command.state === "running" && !command.linkTapped) {
        command.linkTapped = true;
      } else if (operation === "finish" && command.state === "running" && typeof body.ok === "boolean" && (!body.ok || command.linkTapped)) {
        command.state = "done";
        command.ok = body.ok;
      } else return fail(409, "This action is unavailable.");
      return await commit();
    } catch {
      return fail(503, "Session storage unavailable.");
    }
  });
}
