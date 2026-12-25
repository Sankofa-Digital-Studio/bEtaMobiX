import type { WizardAnswers } from "./data/questionBank";

export interface SummaryKpi {
  id: string;
  label: string;
  before: number;
  after: number;
  unit: string;
  evidence: string;
}

export interface PersonaCritique {
  id: string;
  name: string;
  subtitle: string;
  beforeScore: number;
  afterScore: number;
  attack: string;
  rebuttal: string;
  resolution: string[];
}

export interface GrowthPillar {
  pillar: string;
  secret: string;
  execution: string;
  guardrail: string;
}

export interface UatCriterion {
  id: string;
  audience: string;
  dimension: string;
  devices: string;
  testFile: string;
  criteria: string;
}

export interface RoutePreset {
  id: string;
  label: string;
  path: string;
}

export interface QuickRouteChip {
  label: string;
  path: string;
}

export interface AppCapabilities {
  multiFaceDisguise: boolean;
  customCypressCompiler: boolean;
  stealthManifestCheck: boolean;
}

export interface AppSummary {
  id: string;
  name: string;
  version: string;
  client: string;
  status: string;
  auditState: "AUDITED" | "STAGED";
  category: string;
  liveUrl: string;
  url: string;
  localPreviewUrl: string | null;
  evidencePreviewUrl?: string;
  routes: RoutePreset[];
  quickRoutes: QuickRouteChip[];
  suites: string[];
  capabilities: AppCapabilities;
}

export type StagedApp = AppSummary;

export interface AuditPayload {
  appId: string;
  appName: string;
  version: string;
  client: string;
  auditState: "AUDITED" | "STAGED";
  liveUrl: string;
  localPreviewUrl: string | null;
  repoPath: string | null;
  webPath: string | null;
  branch: string | null;
  routes: RoutePreset[];
  quickRoutes: QuickRouteChip[];
  suites: string[];
  capabilities: AppCapabilities;
  summaryKpis: SummaryKpi[];
  personas: PersonaCritique[];
  growthMatrix: GrowthPillar[];
  uatMatrix: UatCriterion[];
  stagedApps: AppSummary[];
}

export interface TargetContext {
  appId: string;
  targetSource: "local" | "live";
  routePath: string;
  targetUrl: string;
  deviceProfile: string;
  scenario: string;
}

export interface CustomTestRecord {
  id: string;
  appId: string;
  slug: string;
  title: string;
  userText: string;
  answers: WizardAnswers;
  scopePrompt: string;
  mappedVitestSuites: string[];
  executionMode: string;
  targetEnvironment: string;
  deviceProfiles: string[];
  faces: string[];
  cypressCode: string;
  createdAt: string;
}

export interface SuiteResult {
  suite: string;
  status: "PASSED" | "FAILED";
  passed: number | null;
  failed: number | null;
  durationMs: number;
}

export interface EvidenceItem {
  id: string;
  blockId: string;
  device: "android" | "ios" | string;
  deviceLabel: string;
  name: string;
  component: string;
  beforeDescription: string;
  afterDescription: string;
  beforeUrl: string | null;
  afterUrl: string | null;
  beforeHash: string | null;
  afterHash: string | null;
  verdict: "PASS" | "FAIL" | "FALSE_POSITIVE";
  recommendation: string;
}

export interface PhysicalSnapshotResult {
  ok: boolean;
  url?: string;
  bytes?: number;
  tool?: string;
  error?: string;
}

export interface PhysicalSnapshots {
  capturedAt: string;
  android: PhysicalSnapshotResult;
  ios: PhysicalSnapshotResult;
}

export interface RunComment {
  id: string;
  author: string;
  actionType: "comment" | "pause-note" | "a11y-flag" | "bug" | string;
  step: string;
  text: string;
  createdAt: string;
}

export interface TestRun {
  id: string;
  appId: string;
  suites: string[];
  testMode?: boolean;
  interactivePause?: boolean;
  paused?: boolean;
  deviceProfile: string;
  targetMode: string;
  targetUrl: string;
  deviceSerial?: string;
  scenario: string;
  triggeredFrom?: string;
  status: "QUEUED" | "RUNNING" | "PAUSED" | "PASSED" | "FAILED";
  startedAt: string;
  finishedAt: string | null;
  results: SuiteResult[];
  logs: string[];
  comments?: RunComment[];
  evidenceGallery?: EvidenceItem[];
  physicalSnapshots?: PhysicalSnapshots | null;
}

export interface StudioInfo {
  runtimeMode?: "local-host" | "vercel-cloud";
  studioName: string;
  version: string;
  port: number;
  previewPort: number;
  localUrl: string;
  localDistPreviewUrl: string;
  lanUrls: string[];
  primaryShareUrl: string;
  remoteExposureCommands: {
    cloudflareTunnel: string;
    tailscaleFunnel: string;
    ngrok: string;
  };
  apps?: AppSummary[];
  stagedApps: AppSummary[];
}

export interface DeviceScanPayload {
  adb: {
    available: boolean;
    binary: string;
    devices: {
      serial: string;
      state: string;
      model: string;
      product: string;
      transport: string;
    }[];
  };
  ios: {
    available: boolean;
    tool: string | null;
    devices: {
      udid: string;
      model?: string;
      transport: string;
      state: string;
    }[];
    safariInspectorGuide: string;
  };
}

export interface RemoteUsbDevice {
  id: string;
  serial: string;
  model: string;
  product: string;
  ownerLabel: string;
  origin: string;
  connectedAt: string;
  transport: string;
}
