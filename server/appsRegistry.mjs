import { resolve } from "node:path";
import { SANKOFA_COMPUTELAB_AUDIT, SENATLA_OPS_QA_AUDIT, UMK_COMMERCIAL_AUDIT } from "./auditData.mjs";

export const DEFAULT_APP_ID = "umk-commercial";

const computeLabRoot = process.env.COMPUTELAB_ROOT?.trim() ? resolve(process.env.COMPUTELAB_ROOT.trim()) : null;

const UMK_MANIFEST_FORBIDDEN_TOKENS = [
  "covert_sos",
  "distress_hotline",
  "umkhuseli",
  "gbv",
  "panic_button",
];

/**
 * Single declarative registry for all Sankofa Digital PWAs managed in _bEtaMobiX.
 * Proxy/probe host allowlists, routes, suites, and capability flags derive strictly from this array.
 */
export const APPS_REGISTRY = [
  {
    id: "umk-commercial",
    name: "Umk-Commercial (PowerCalc SA)",
    version: UMK_COMMERCIAL_AUDIT.version,
    client: UMK_COMMERCIAL_AUDIT.client,
    status: "INGESTED_AUDITED",
    auditState: "AUDITED",
    category: "Covert Safety PWA",
    liveUrl: "https://umk-commercial.vercel.app/",
    localPreviewUrl: "http://127.0.0.1:4173/",
    repoPath: UMK_COMMERCIAL_AUDIT.repoPath,
    webPath: UMK_COMMERCIAL_AUDIT.webPath,
    branch: UMK_COMMERCIAL_AUDIT.branch,
    routes: [
      { id: "face-1", label: "Face 1 · PowerCalc SA (Default) — ?face=1", path: "/?face=1" },
      { id: "face-2", label: "Face 2 · Well of Christ · Kingsmen Player — ?face=2", path: "/?face=2" },
      { id: "face-4", label: "Face 4 · App Launcher (SA Redesign Staged) — ?face=4", path: "/?face=4" },
    ],
    quickRoutes: [
      { label: "Support Shortcut", path: "/?diag=support-desk" },
      { label: "Invalid Beacon", path: "/?track=invalid-token" },
    ],
    suites: ["security", "a11y", "api", "routing", "qa", "unit", "e2e"],
    capabilities: {
      multiFaceDisguise: true,
      customCypressCompiler: true,
      stealthManifestCheck: true,
    },
    manifestForbiddenTokens: UMK_MANIFEST_FORBIDDEN_TOKENS,
    proxyBootstrap: "umk-faces",
    audit: UMK_COMMERCIAL_AUDIT,
  },
  {
    id: "senatla-ops-qa",
    name: "SenatlaOps QA",
    version: SENATLA_OPS_QA_AUDIT.version,
    client: SENATLA_OPS_QA_AUDIT.client,
    status: "INGESTED_AUDITED",
    auditState: "AUDITED",
    category: "Operations PWA",
    liveUrl: "https://senatla-ops-uat.vercel.app/",
    localPreviewUrl: null,
    repoPath: "C:\\Users\\thoso\\Sankofa_mvp\\senatla-ops-internal-automation-solution",
    webPath: "C:\\Users\\thoso\\Sankofa_mvp\\senatla-ops-internal-automation-solution",
    branch: "main",
    routes: [
      { id: "home", label: "Operations Home — /", path: "/" },
      { id: "landing", label: "Operations Landing — /landing", path: "/landing" },
    ],
    quickRoutes: [
      { label: "Web Manifest", path: "/manifest.webmanifest" },
      { label: "Service Worker", path: "/sw.js" },
    ],
    suites: ["security", "a11y", "api", "routing", "qa", "e2e"],
    capabilities: {
      multiFaceDisguise: false,
      customCypressCompiler: false,
      stealthManifestCheck: false,
    },
    manifestForbiddenTokens: [],
    proxyBootstrap: null,
    audit: SENATLA_OPS_QA_AUDIT,
  },
  {
    id: "sankofa-computelab",
    name: "Sankofa ComputeLab",
    version: SANKOFA_COMPUTELAB_AUDIT.version,
    client: SANKOFA_COMPUTELAB_AUDIT.client,
    status: "INGESTED_AUDITED",
    auditState: "AUDITED",
    category: "EdTech PWA",
    liveUrl: "https://nated-compu-lab.vercel.app/",
    evidencePreviewUrl: "https://nated-compu-lab-git-fix-learner-recovery-1222-sanfoka-digital.vercel.app/",
    previewUrls: [
      "https://nated-compu-lab-git-preview-sanfoka-digital.vercel.app/",
      "https://nated-compu-lab-git-fix-cl-01-pilot-claims-sanfoka-digital.vercel.app/",
      "https://sankofa-computelab-git-fix-cl-01-4261a1-ohhttooexcivs-projects.vercel.app/",
    ],
    localPreviewUrl: null,
    repoPath: computeLabRoot,
    webPath: computeLabRoot,
    branch: "main",
    routes: [
      { id: "overview", label: "Overview", path: "/#overview" },
      { id: "learning", label: "Mastery Pathway", path: "/#learning" },
      { id: "practice", label: "Practice Hub", path: "/#practice" },
      { id: "progress", label: "My Progress", path: "/#progress" },
      { id: "assignments", label: "Assignments", path: "/#assignments" },
      { id: "feedback", label: "Feedback", path: "/#feedback" },
      { id: "notices", label: "College Notices", path: "/#notices" },
      { id: "n5-gate", label: "N5 Assessment Gate", path: "/#n5-gate" },
    ],
    quickRoutes: [
      { label: "Web Manifest", path: "/manifest.webmanifest" },
      { label: "Service Worker", path: "/sw.js" },
      { label: "Health Check", path: "/api/health" },
    ],
    uatMatrix: [
      {
        id: "CL27-A1",
        audience: "Learner",
        dimension: "Disclosures and quiz",
        devices: "Android Chrome, iPhone Safari",
        testFile: "Manual synthetic acceptance",
        criteria: "Open the six approved disclosures. Both coverage and evidence lead to Mastery Pathway. Resume a six-item N6 quiz after refresh, submit for 6/6, and verify one result in My Progress.",
      },
      {
        id: "CL27-A2",
        audience: "Learner",
        dimension: "Evidence and export",
        devices: "Android Chrome, iPhone Safari",
        testFile: "Manual synthetic acceptance",
        criteria: "Attach a synthetic file and download it after browser restart. Compare SHA-256 hashes. Verify the Mastery review export contains progress and omits raw answers, filenames and attachment bytes.",
      },
      {
        id: "CL27-A3",
        audience: "Learner and lecturer",
        dimension: "Feedback and moderation",
        devices: "Separate browser profiles",
        testFile: "Manual synthetic acceptance",
        criteria: "Verify same-profile note persistence. In an approved isolated cohort, track one synthetic ticket through lecturer reply or hold and learner reload. Check profile isolation and duplicate prevention.",
      },
      {
        id: "CL27-A4",
        audience: "Learner",
        dimension: "Device notifications",
        devices: "Android Chrome, iPhone Safari",
        testFile: "Manual synthetic acceptance",
        criteria: "Check permission denial and capture the OS notification after permission is granted. Verify live broadcasts only with a separately approved isolated service and a recipient control.",
      },
      {
        id: "CL27-A5",
        audience: "Learner",
        dimension: "N5 assessment gates",
        devices: "Android Chrome, iPhone Safari",
        testFile: "Manual synthetic acceptance",
        criteria: "Use synthetic learners. Check deadline and answer resume, answer reveal timing, the 100% zero-leak bypass, required recovery and reassessment when leaks exist, and one final receipt.",
      },
      {
        id: "CL27-A6",
        audience: "Reviewer",
        dimension: "Point-of-use claims",
        devices: "Android Chrome, iPhone Safari, desktop",
        testFile: "Manual synthetic acceptance",
        criteria: "Record an owner, exact wording and working demonstration for each retained claim. Use existing free capacity. Mark unavailable or chargeable checks blocked.",
      },
    ],
    suites: ["security", "a11y", "api", "routing", "qa"],
    capabilities: {
      multiFaceDisguise: false,
      customCypressCompiler: false,
      stealthManifestCheck: false,
    },
    manifestForbiddenTokens: [],
    proxyBootstrap: null,
    audit: SANKOFA_COMPUTELAB_AUDIT,
  },
  {
    id: "bridge5",
    name: "Bridge5 / NQF System Pilot",
    version: "staged",
    client: "Sankofa Digital",
    status: "STAGED_IN_PILOT_STORE",
    auditState: "STAGED",
    category: "EdTech PWA",
    liveUrl: "https://nqf-system-pilot.vercel.app/",
    localPreviewUrl: null,
    repoPath: null,
    webPath: null,
    branch: "main",
    routes: [
      { id: "home", label: "Bridge5 home", path: "/" },
    ],
    quickRoutes: [
      { label: "API Health", path: "/api/health" },
    ],
    suites: ["security", "a11y", "api", "routing", "qa"],
    capabilities: {
      multiFaceDisguise: false,
      customCypressCompiler: false,
      stealthManifestCheck: false,
    },
    manifestForbiddenTokens: [],
    proxyBootstrap: null,
    audit: null,
  },
  {
    id: "sankofa-aplus-mastery",
    name: "Sankofa A+ Mastery",
    version: "staged",
    client: "Sankofa Digital",
    status: "STAGED_IN_PILOT_STORE",
    auditState: "STAGED",
    category: "EdTech PWA",
    liveUrl: "https://sankofa-aplus-mastery.vercel.app/",
    localPreviewUrl: null,
    repoPath: null,
    webPath: null,
    branch: "main",
    routes: [
      { id: "home", label: "A+ Mastery Home — /", path: "/" },
    ],
    quickRoutes: [
      { label: "Web Manifest", path: "/manifest.webmanifest" },
      { label: "Service Worker", path: "/sw.js" },
    ],
    suites: ["security", "a11y", "api", "routing", "qa"],
    capabilities: {
      multiFaceDisguise: false,
      customCypressCompiler: false,
      stealthManifestCheck: false,
    },
    manifestForbiddenTokens: [],
    proxyBootstrap: null,
    audit: null,
  },
  {
    id: "sankofa-water-pwa",
    name: "Sankofa Water PWA (Matjhabeng)",
    version: "staged",
    client: "Sankofa Digital",
    status: "STAGED_IN_PILOT_STORE",
    auditState: "STAGED",
    category: "CivicTech PWA",
    liveUrl: "https://sankofa-water-pwa-omega.vercel.app/",
    localPreviewUrl: null,
    repoPath: null,
    webPath: null,
    branch: "main",
    routes: [
      { id: "home", label: "Water PWA Home — /", path: "/" },
    ],
    quickRoutes: [
      { label: "Web Manifest", path: "/manifest.webmanifest" },
      { label: "Service Worker", path: "/sw.js" },
    ],
    suites: ["security", "a11y", "api", "routing", "qa"],
    capabilities: {
      multiFaceDisguise: false,
      customCypressCompiler: false,
      stealthManifestCheck: false,
    },
    manifestForbiddenTokens: [],
    proxyBootstrap: null,
    audit: null,
  },
  {
    id: "well-of-christ",
    name: "Well of Christ (Reading Room)",
    version: "staged",
    client: "Sankofa Digital",
    status: "STAGED_IN_PILOT_STORE",
    auditState: "STAGED",
    category: "Community PWA",
    liveUrl: "https://well-of-christ.vercel.app/",
    localPreviewUrl: null,
    repoPath: null,
    webPath: null,
    branch: "main",
    routes: [
      { id: "home", label: "Reading Room Home — /", path: "/" },
    ],
    quickRoutes: [
      { label: "Web Manifest", path: "/manifest.webmanifest" },
      { label: "Service Worker", path: "/sw.js" },
    ],
    suites: ["security", "a11y", "api", "routing", "qa"],
    capabilities: {
      multiFaceDisguise: false,
      customCypressCompiler: false,
      stealthManifestCheck: false,
    },
    manifestForbiddenTokens: [],
    proxyBootstrap: null,
    audit: null,
  },
  {
    id: "career-bud",
    name: "Career Bud",
    version: "staged",
    client: "Sankofa Digital",
    status: "STAGED_IN_PILOT_STORE",
    auditState: "STAGED",
    category: "CivicTech PWA",
    liveUrl: "https://career-bud.vercel.app/",
    localPreviewUrl: null,
    repoPath: null,
    webPath: null,
    branch: "main",
    routes: [
      { id: "home", label: "Career Bud Home — /", path: "/" },
    ],
    quickRoutes: [
      { label: "Web Manifest", path: "/manifest.webmanifest" },
      { label: "Service Worker", path: "/sw.js" },
    ],
    suites: ["security", "a11y", "api", "routing", "qa"],
    capabilities: {
      multiFaceDisguise: false,
      customCypressCompiler: false,
      stealthManifestCheck: false,
    },
    manifestForbiddenTokens: [],
    proxyBootstrap: null,
    audit: null,
  },
  {
    id: "repo-pulse",
    name: "Repo Pulse RC6",
    version: "2.1.0-rc.6",
    client: "Sankofa Digital",
    status: "STAGED_IN_PILOT_STORE",
    auditState: "STAGED",
    category: "Developer tools",
    liveUrl: "https://sankofa-repo-pulse-pf0vp1qp1-ohhttooexcivs-projects.vercel.app/",
    localPreviewUrl: null, repoPath: null, webPath: null, branch: "preview",
    routes: [{id:"home", label:"Synthetic board", path:"/"}],
    quickRoutes: [], suites: ["a11y","routing","qa"],
    capabilities: {multiFaceDisguise:false,customCypressCompiler:false,stealthManifestCheck:false},
    manifestForbiddenTokens: [], proxyBootstrap: null, audit: null,
  },
];

const APP_MAP = new Map(APPS_REGISTRY.map((app) => [app.id, app]));
const HOST_APP_MAP = new Map(
  APPS_REGISTRY.flatMap((app) =>
    [app.liveUrl, app.evidencePreviewUrl, ...(app.previewUrls ?? [])].filter(Boolean).map((url) => [new URL(url).hostname.toLowerCase(), app])
  )
);

export function getAppById(appId) {
  const key = String(appId || "").trim().toLowerCase();
  return APP_MAP.get(key) || null;
}

export function findAppByHostname(hostname) {
  const host = String(hostname || "").trim().toLowerCase();
  return HOST_APP_MAP.get(host) || null;
}

export function listAppSummaries() {
  return APPS_REGISTRY.map((app) => ({
    id: app.id,
    name: app.name,
    version: app.version,
    client: app.client,
    status: app.status,
    auditState: app.auditState,
    category: app.category,
    liveUrl: app.liveUrl,
    url: app.liveUrl,
    localPreviewUrl: app.localPreviewUrl,
    evidencePreviewUrl: app.evidencePreviewUrl,
    routes: app.routes,
    quickRoutes: app.quickRoutes,
    suites: app.suites,
    capabilities: app.capabilities,
  }));
}

export function getAllowedCloudHosts() {
  return new Set(HOST_APP_MAP.keys());
}

export function getAllowedProxyHosts(runtimeMode = "vercel-cloud") {
  const hosts = getAllowedCloudHosts();
  if (runtimeMode === "local-host") {
    hosts.add("127.0.0.1");
    hosts.add("localhost");
  }
  return hosts;
}

export function validateTargetUrl(rawUrl, runtimeMode = "vercel-cloud") {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) {
    return { ok: false, status: 400, error: "Target URL is required." };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, status: 400, error: `Invalid target URL: "${trimmed}"` };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, status: 403, error: "Target URLs containing credentials are rejected." };
  }

  if (runtimeMode === "vercel-cloud") {
    if (parsed.protocol !== "https:") {
      return { ok: false, status: 403, error: "Cloud runtime allows HTTPS targets only." };
    }
    if (parsed.port && parsed.port !== "443") {
      return { ok: false, status: 403, error: "Custom ports are blocked in cloud runtime." };
    }
  } else if (!["http:", "https:"].includes(parsed.protocol)) {
    return { ok: false, status: 403, error: "Only HTTP and HTTPS protocols are supported." };
  }

  const host = parsed.hostname.toLowerCase();
  const allowedHosts = getAllowedProxyHosts(runtimeMode);
  if (!allowedHosts.has(host)) {
    return {
      ok: false,
      status: 403,
      error: `Target host "${host}" is not in the _bEtaMobiX registry allowlist.`,
    };
  }

  return {
    ok: true,
    url: parsed,
    app: findAppByHostname(host),
  };
}

export function resolveDefaultTargetUrl(appProfile, runtimeMode = "vercel-cloud") {
  if (!appProfile) return null;
  if (runtimeMode === "local-host" && appProfile.localPreviewUrl) {
    return appProfile.localPreviewUrl;
  }
  return appProfile.liveUrl;
}

export function resolveAppAuditPayload(appId) {
  const app = getAppById(appId);
  if (!app) return null;

  const stagedApps = listAppSummaries();
  if (app.audit) {
    return {
      ...app.audit,
      appId: app.id,
      appName: app.name,
      auditState: app.auditState,
      routes: app.routes,
      quickRoutes: app.quickRoutes,
      suites: app.suites,
      capabilities: app.capabilities,
      stagedApps,
    };
  }

  return {
    appId: app.id,
    appName: app.name,
    version: app.version,
    client: app.client,
    auditState: app.auditState,
    liveUrl: app.liveUrl,
    localPreviewUrl: app.localPreviewUrl || app.liveUrl,
    repoPath: app.repoPath,
    webPath: app.webPath,
    branch: app.branch,
    routes: app.routes,
    quickRoutes: app.quickRoutes,
    suites: app.suites,
    capabilities: app.capabilities,
    summaryKpis: [],
    personas: [],
    growthMatrix: [],
    uatMatrix: app.uatMatrix ?? [],
    stagedApps,
  };
}
