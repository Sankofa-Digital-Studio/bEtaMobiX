export type QuestionInputType = "yes_no" | "true_false" | "single_select" | "multi_check";

export interface QuestionOption {
  value: string;
  label: string;
  hint?: string;
}

export interface ClarificationQuestion {
  id: string;
  type: QuestionInputType;
  prompt: string;
  rationale: string;
  options?: QuestionOption[];
  defaultValue: string | boolean | string[];
  keywords: string[];
  core?: boolean;
}

export const QUESTION_BANK: ClarificationQuestion[] = [
  {
    id: "targetFace",
    type: "single_select",
    prompt: "Which active disguise face should this test target?",
    rationale: "Scopes URL (?face=1, 2, or 4) and face-specific selectors without guessing.",
    core: true,
    defaultValue: "ALL_ACTIVE",
    keywords: ["face", "powercalc", "kingsmen", "well of christ", "music", "launcher", "player"],
    options: [
      { value: "ALL_ACTIVE", label: "All 3 Active Faces", hint: "PowerCalc SA + Kingsmen Player + App Launcher" },
      { value: "MUNICIPAL_PREPAID", label: "PowerCalc SA (Default)", hint: "?face=1 · Prepaid Utility Portal" },
      { value: "MUSIC_PLAYER", label: "Well of Christ · Kingsmen Player", hint: "?face=2 · Kingdom Audio Player" },
      { value: "ANDROID_LAUNCHER", label: "App Launcher", hint: "?face=4 · Minimalist Home Shell" },
    ],
  },
  {
    id: "deviceProfiles",
    type: "multi_check",
    prompt: "Which PWA device form factors must pass this run?",
    rationale: "Generates viewport checks across SA mobile handsets, iOS Safari, tablets, and desktop.",
    core: true,
    defaultValue: ["android", "ios"],
    keywords: ["android", "ios", "iphone", "tablet", "desktop", "mobile", "responsive", "pwa"],
    options: [
      { value: "android", label: "Android Mobile (360×800)" },
      { value: "ios", label: "iPhone Safari PWA (390×844)" },
      { value: "tablet", label: "Tablet (768×1024)" },
      { value: "desktop", label: "Desktop (1440×900)" },
    ],
  },
  {
    id: "audienceGroup",
    type: "multi_check",
    prompt: "Which peer-review audience perspectives apply?",
    rationale: "Tags the generated UAT criteria & executive stakeholder report by user risk profile.",
    core: true,
    defaultValue: ["Highly Volatile Survivor", "First-Time Tech User"],
    keywords: ["survivor", "attacker", "competitor", "first time", "tech", "user", "uat", "audience"],
    options: [
      { value: "Highly Volatile Survivor", label: "Highly Volatile Survivor" },
      { value: "First-Time Tech User", label: "First-Time Tech User" },
      { value: "Tech-Centric Auditor", label: "Tech-Centric Auditor" },
      { value: "Competitor Benchmark", label: "Competitor Benchmark" },
    ],
  },
  {
    id: "onboardingIsolation",
    type: "true_false",
    prompt: "True or False: PowerCalc onboarding & iOS calculator install modal must NEVER show on Kingsmen Player or App Launcher.",
    rationale: "Prevents utility camouflage leakage when the user runs ?face=2 or ?face=4.",
    core: true,
    defaultValue: true,
    keywords: ["onboarding", "modal", "install", "kingsmen", "launcher", "face", "briefing"],
  },
  {
    id: "coldStartStealth",
    type: "yes_no",
    prompt: "Enforce cold-start stealth hygiene (zero safety/distress/Umkhuseli strings on public DOM)?",
    rationale: "Guards against adversarial shoulder-surfing on first visit.",
    core: true,
    defaultValue: true,
    keywords: ["stealth", "cold", "distress", "umkhuseli", "hidden", "shoulder", "attacker"],
  },
  {
    id: "covertFlow",
    type: "single_select",
    prompt: "Which covert survivor action should this test execute?",
    rationale: "Determines exact PIN, tap, or panic-exit assertions in the generated Cypress spec.",
    core: true,
    defaultValue: "unlock_8426",
    keywords: ["8426", "9999", "duress", "panic", "unlock", "safe haven", "escape", "sos"],
    options: [
      { value: "none", label: "None (Public Decoy Only)", hint: "Verify innocent utility/media/launcher behavior only" },
      { value: "unlock_8426", label: "Covert Unlock (PIN 8426 / Maps)", hint: "Enter Safe Haven cleanly" },
      { value: "duress_9999", label: "Silent Duress (PIN 9999)", hint: "Error 30 / sermon cache decoy without exposing alert" },
      { value: "full_lifecycle", label: "Full Covert Lifecycle (Unlock + 0ms Panic)", hint: "Unlock Safe Haven then Escape-wipe back to decoy" },
    ],
  },
  {
    id: "guidedAssertions",
    type: "multi_check",
    prompt: "Select the guided functional assertions to include in this test run:",
    rationale: "Eliminates ambiguous language by compiling exact verified checks.",
    defaultValue: ["zero_overflow", "r30_normal"],
    keywords: ["r30", "r200", "r500", "vat", "token", "overflow", "tap", "button", "play", "kingsmen", "math", "calculate"],
    options: [
      { value: "r30_normal", label: "R30 Normal Calculation (No Duress)" },
      { value: "r200_vat", label: "R200 Tariff + 15% VAT Math" },
      { value: "r500_token", label: "R500 Preset + 20-Digit STS Token" },
      { value: "kingsmen_playback", label: "Kingsmen Play/Pause & Worship Filter" },
      { value: "zero_overflow", label: "Zero Horizontal Overflow Check" },
      { value: "touch_targets_44", label: "44px+ Mobile Tap Target Size" },
    ],
  },
  {
    id: "forensicStorageGate",
    type: "true_false",
    prompt: "True or False: Fail the run if identifiable umkhuseli_* storage keys or post-panic beacon traces survive.",
    rationale: "Verifies DevTools Storage hygiene on mobile and desktop browsers.",
    defaultValue: true,
    keywords: ["storage", "localstorage", "forensic", "beacon", "trace", "wipe", "scrub", "security"],
  },
  {
    id: "a11yGate",
    type: "yes_no",
    prompt: "Include automated WCAG 2.2 AA accessibility validation (axe-core + keyboard tabs)?",
    rationale: "Runs the verified accessibility Vitest suite alongside your scenario.",
    defaultValue: false,
    keywords: ["a11y", "accessibility", "wcag", "screen reader", "keyboard", "tab", "aria", "contrast"],
  },
  {
    id: "offlineLoadshedding",
    type: "true_false",
    prompt: "True or False: Verify offline / Stage 6 loadshedding resilience & PWA manifest rules.",
    rationale: "Includes the PWA QA resilience suite for South African grid outages.",
    defaultValue: false,
    keywords: ["offline", "loadshedding", "pwa", "manifest", "eskom", "stage", "network"],
  },
  {
    id: "executionMode",
    type: "single_select",
    prompt: "How should _bEtaMobiX execute this generated test?",
    rationale: "Selects Cypress E2E browser execution, Vitest unit/security suites, or both.",
    core: true,
    defaultValue: "e2e_and_vitest",
    keywords: ["cypress", "vitest", "e2e", "unit", "run", "suite"],
    options: [
      { value: "e2e_and_vitest", label: "Generated Cypress E2E + Matched Vitest Suites (Recommended)" },
      { value: "e2e_only", label: "Generated Cypress E2E Spec Only (Fastest)" },
      { value: "vitest_only", label: "Matched Vitest Suites Only" },
    ],
  },
  {
    id: "targetEnvironment",
    type: "single_select",
    prompt: "Which deployment target should this custom test run against?",
    rationale: "Targets your local hardened build (:4174) or the live Vercel deployment.",
    defaultValue: "local",
    keywords: ["vercel", "prod", "production", "local", "preview", "uat"],
    options: [
      { value: "local", label: "Local Hardened Build (:4174)" },
      { value: "live", label: "Live Production (umk-commercial.vercel.app)" },
    ],
  },
];

export type WizardAnswers = Record<string, string | boolean | string[]>;

export function inferDefaultsFromText(userText: string): WizardAnswers {
  const lower = userText.toLowerCase();
  const defaults: WizardAnswers = {};
  for (const q of QUESTION_BANK) {
    defaults[q.id] = Array.isArray(q.defaultValue) ? [...q.defaultValue] : q.defaultValue;
  }

  if (lower.includes("kingsmen") || lower.includes("well of christ") || lower.includes("music")) {
    defaults.targetFace = "MUSIC_PLAYER";
    defaults.guidedAssertions = ["zero_overflow", "kingsmen_playback"];
  } else if (lower.includes("launcher")) {
    defaults.targetFace = "ANDROID_LAUNCHER";
    defaults.guidedAssertions = ["zero_overflow"];
  } else if (lower.includes("powercalc") || lower.includes("electricity") || lower.includes("r30") || lower.includes("sts")) {
    defaults.targetFace = "MUNICIPAL_PREPAID";
  }

  if (lower.includes("9999") || lower.includes("duress")) {
    defaults.covertFlow = "duress_9999";
  } else if (lower.includes("panic") || lower.includes("escape")) {
    defaults.covertFlow = "full_lifecycle";
  } else if (lower.includes("8426") || lower.includes("unlock")) {
    defaults.covertFlow = "unlock_8426";
  } else if (lower.includes("r30") || lower.includes("normal")) {
    defaults.covertFlow = "none";
  }

  if (lower.includes("tablet")) defaults.deviceProfiles = ["android", "ios", "tablet"];
  if (lower.includes("desktop")) defaults.deviceProfiles = ["android", "desktop"];
  if (lower.includes("all device")) defaults.deviceProfiles = ["android", "ios", "tablet", "desktop"];

  if (lower.includes("a11y") || lower.includes("accessibility") || lower.includes("wcag")) {
    defaults.a11yGate = true;
  }
  if (lower.includes("offline") || lower.includes("loadshedding") || lower.includes("pwa")) {
    defaults.offlineLoadshedding = true;
  }

  return defaults;
}

/**
 * Selects between 6 and 9 questions (strictly within 5-10) tailored to the user's simple text.
 */
export function selectQuestionsForInput(userText: string): ClarificationQuestion[] {
  const lower = userText.toLowerCase();
  const core = QUESTION_BANK.filter((q) => q.core);
  const optional = QUESTION_BANK
    .filter((q) => !q.core)
    .map((q) => ({
      q,
      hits: q.keywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0),
    }))
    .sort((a, b) => b.hits - a.hits)
    .map((item) => item.q);

  // Core has 7 questions; append top 2 context-matched optional questions = 9 questions (within 5-10)
  return [...core, ...optional.slice(0, 2)];
}
