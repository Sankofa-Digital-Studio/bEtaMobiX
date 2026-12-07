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

export interface StagedApp {
  id: string;
  name: string;
  status: string;
  url: string;
  category: string;
}

export interface AuditPayload {
  appId: string;
  appName: string;
  version: string;
  client: string;
  liveUrl: string;
  localPreviewUrl: string;
  repoPath: string;
  webPath: string;
  branch: string;
  summaryKpis: SummaryKpi[];
  personas: PersonaCritique[];
  growthMatrix: GrowthPillar[];
  uatMatrix: UatCriterion[];
  stagedApps: StagedApp[];
}

export interface SuiteResult {
  suite: string;
  status: "PASSED" | "FAILED";
  passed: number | null;
  failed: number | null;
  durationMs: number;
}

export interface TestRun {
  id: string;
  appId: string;
  suites: string[];
  deviceProfile: string;
  targetMode: string;
  targetUrl: string;
  deviceSerial?: string;
  scenario: string;
  triggeredFrom?: string;
  status: "RUNNING" | "PASSED" | "FAILED";
  startedAt: string;
  finishedAt: string | null;
  results: SuiteResult[];
  logs: string[];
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
  stagedApps: StagedApp[];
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
