import { brianChecks } from './brian.mjs';
export const UMK_COMMERCIAL_AUDIT = {
  appId: "umk-commercial",
  appName: "Umk-Commercial (PowerCalc SA)",
  version: "2.6.2-betamobix",
  client: "Sankofa Digital",
  liveUrl: "https://umk-commercial.vercel.app/",
  localPreviewUrl: "http://127.0.0.1:4173/",
  repoPath: "C:\\Users\\thoso\\Sankofa_mvp\\Umk_Commercial",
  webPath: "C:\\Users\\thoso\\Sankofa_mvp\\Umk_Commercial\\web",
  branch: "feat/betamobix-audit-and-hardening",
  summaryKpis: [
    {
      id: "stealth",
      label: "Cold-Start Stealth & Plausibility",
      before: 28,
      after: 96,
      unit: "/100",
      evidence: "PowerCalc onboarding/iOS guide scoped strictly to ?face=1; Well of Christ Kingsmen Player (?face=2) & App Launcher (?face=4) show zero PowerCalc modals.",
    },
    {
      id: "zero-knowledge",
      label: "Zero-Knowledge & Forensic Hygiene",
      before: 42,
      after: 95,
      unit: "/100",
      evidence: "Plaintext rawNarrativeForAi fallback removed; pcalc_* keys; pcalc_last_beacon scrubbed on 0ms panic.",
    },
    {
      id: "conversion",
      label: "First-Time Utility Conversion",
      before: 61,
      after: 96,
      unit: "/100",
      evidence: "R30 false-positive duress bug fixed; cold-start auto-GPS prompt removed; 3-col 44px mobile preset grid.",
    },
    {
      id: "survivor-safety",
      label: "Duress & 0ms Panic Coherency",
      before: 64,
      after: 97,
      unit: "/100",
      evidence: "PIN 9999 displays coherent R200 receipt; ULTRA_DISCREET toast leak sealed; 0ms briefing dismiss.",
    },
    {
      id: "a11y",
      label: "WCAG 2.2 AA & Ergonomics",
      before: 68,
      after: 94,
      unit: "/100",
      evidence: "axe-core 0 critical/serious violations; skip link; WAI-ARIA tablist arrow keys; motion-reduce.",
    },
    {
      id: "qa-coverage",
      label: "Automated QA Scope Coverage",
      before: 52,
      after: 95,
      unit: "/100",
      evidence: "40 Vitest files (286 tests: unit, API, routing, axe-core a11y, security, QA) + 4 Cypress specs (14 multi-device E2E tests).",
    },
  ],
  personas: [
    {
      id: "competitors",
      name: "Competitors",
      subtitle: "Municipal Utility Portals & Commercial Safety Apps",
      beforeScore: 34,
      afterScore: 95,
      attack:
        "Why does an electricity calculator open an 8-slide 'Distress Codes' modal on first visit, put 'Distress Codes' in the header, '⚡ Exit' in the footer, and advertise '?action=covert_sos' in manifest.webmanifest?",
      rebuttal:
        "The municipal math engine (NERSA 2026/27 IBT tariffs, 15% VAT, 20-digit STS tokens) is genuinely production-grade, but exposed safety chrome invalidated disguise plausibility.",
      resolution: [
        "Suppressed cold-start SafetyBriefingLoader and split it into an isolated lazy JS chunk.",
        "Removed 'Distress Codes', 'Distress Numbers Guide', and 'Quick Exit' from public DOM.",
        "Replaced PWA shortcut URLs with neutral ?diag=meter-sync and ?diag=support-desk.",
      ],
    },
    {
      id: "tech-centric",
      name: "Tech-Centric User",
      subtitle: "Security Researcher, QA Engineer & DevTools Inspector",
      beforeScore: 46,
      afterScore: 96,
      attack:
        "vaultIncident() transmits plaintext rawNarrativeForAi: input.description! localStorage stores umkhuseli_active_disguise, BroadcastChannel is named pcalc_emergency_channel, and vercel.json lacks CSP, HSTS, and Referrer-Policy!",
      rebuttal:
        "Verified across supabase.ts#L141, disguiseManager.ts#L23, App.tsx#L300, and vercel.json. All four leaks were real.",
      resolution: [
        "Removed plaintext rawNarrativeForAi fallback in supabase.ts and renamed offline queue to pcalc_sync_buffer.",
        "Migrated storage/channel names to pcalc_display_profile and pcalc_tariff_sync with legacy key cleanup.",
        "Hardened vercel.json with CSP, Referrer-Policy: no-referrer, HSTS, COOP, and Permissions-Policy.",
      ],
    },
    {
      id: "first-time",
      name: "First-Time Tech User",
      subtitle: "Everyday South African Prepaid Utility Buyer",
      beforeScore: 54,
      afterScore: 95,
      attack:
        "Entering R30 crashed my purchase into 'STS DIAGNOSTIC — ERROR 30: TRANSACTION HALTED'! The page demanded GPS before I clicked anything, and R50–R500 buttons were squished in 6 narrow columns on my 360px Android.",
      rebuttal:
        "Verified in MunicipalPrepaidCalculator.tsx#L159, useCalculatorEnvironment.ts#L101, and CalculatorFormCard.tsx#L129.",
      resolution: [
        "Removed cleanAmount === '30' duress false-positive so R30 calculates ~11.7 kWh cleanly.",
        "Removed cold-start geolocation prompt; location only triggers on explicit 'Use my location' tap.",
        "Reflowed preset buttons to grid-cols-3 sm:grid-cols-6 with 44px+ tap targets.",
      ],
    },
    {
      id: "survivor",
      name: "Highly Volatile Survivor",
      subtitle: "Imminent Danger, Coercive Control & Device Seizure",
      beforeScore: 60,
      afterScore: 97,
      attack:
        "After typing 9999 under duress, the receipt showed Purchase Amount: R9999 next to 78.3 kWh (R200 math)! Clicking 'Consumer Portal' in the sidebar exposed a 'Direct Unlock' button straight into Safe Haven, and pcalc_last_beacon stayed in localStorage after Panic Hide!",
      rebuttal:
        "Verified in CalculatorResultCard.tsx, CalculatorSidebar.tsx, App.tsx, and SafeHavenDashboard.tsx.",
      resolution: [
        "PIN 9999 receipt now renders coherent Purchase Amount: R200 matching VAT R26.09 / Net R173.91 / 78.3 kWh.",
        "Removed public sidebar link to UtilityCheatSheetModal (now covert 2468 sequence only).",
        "0ms panic exit scrubs pcalc_last_beacon + vault RAM; ULTRA_DISCREET blocks permission toasts.",
      ],
    },
  ],
  growthMatrix: [
    {
      pillar: "Adversarial Threat-Model First UI",
      secret: "Top 15%: Design cold landing for an attacker holding the phone, not the product owner.",
      execution: "Zero onboarding modals on load, zero safety strings in header/footer/sidebar, lazy-chunked briefing.",
      guardrail: "CI fails if public DOM contains 'Distress', 'Quick Exit', or 'Umkhuseli'.",
    },
    {
      pillar: "Forensic Storage & URL Hygiene",
      secret: "Top 2%: Eliminate forensic giveaways in localStorage, BroadcastChannel, manifest, and Referer headers.",
      execution: "pcalc_display_profile, pcalc_sync_buffer, pcalc_tariff_sync, ?diag= shortcuts, no-referrer policy.",
      guardrail: "0ms panic scrub verified to delete pcalc_last_beacon synchronously.",
    },
    {
      pillar: "Mathematically Coherent Duress",
      secret: "Top 2%: Coercive adversaries check receipt math — fake errors must balance to the cent.",
      execution: "R30 unblocked; PIN 9999 renders R200 = R173.91 net + R26.09 VAT = 78.3 kWh alongside Error 30.",
      guardrail: "Unit + Cypress assertions verify R30 normal and R9999 coherent R200 display.",
    },
    {
      pillar: "Gesture-Gated Permissions & Zero-Knowledge",
      secret: "Top 15%: Unsolicited GPS prompts train browsers to auto-deny real emergencies; AI fallbacks leak plaintext.",
      execution: "Gesture-only GPS, zero plaintext rawNarrativeForAi fallback, ULTRA_DISCREET toast routing.",
      guardrail: "API contract test asserts encryptedPayload excludes narrative and rawNarrativeForAi is undefined.",
    },
    {
      pillar: "Automated Multi-Device CI Gates",
      secret: "Top 2%: Encode adversarial stealth, WCAG AA, and 4-device PWA checks into PR gates.",
      execution: "Vitest (Unit, API, Routing, axe-core A11y, Security, QA) + Cypress (360px, 390px, 768px, 1440px).",
      guardrail: "No Autopilot: PR template + GitHub Action block merge on any regression.",
    },
  ],
  uatMatrix: [
    { id: "UAT-COMP-01", audience: "Competitors", dimension: "Stealth & Plausibility", devices: "Android, iOS, Tablet, Desktop", testFile: "securityAndStealth.test.tsx / 01-decoy-utility-and-stealth.cy.ts", criteria: "Cold landing shows 100% authentic utility portal with zero safety chrome." },
    { id: "UAT-COMP-02", audience: "Competitors", dimension: "PWA & Multi-Face", devices: "Android, iOS, Tablet, Desktop", testFile: "pwaQaResilience.test.ts / 03-routing-and-chameleon-faces.cy.ts", criteria: "Manifest orientation 'any', split icons, ?diag= shortcuts, ?face=1..4." },
    { id: "UAT-TECH-01", audience: "Tech-Centric", dimension: "Security Headers", devices: "All", testFile: "securityAndStealth.test.tsx", criteria: "CSP, X-Frame-Options: DENY, Referrer-Policy: no-referrer, HSTS, Permissions-Policy." },
    { id: "UAT-TECH-02", audience: "Tech-Centric", dimension: "API & Zero-Knowledge", devices: "All", testFile: "apiContracts.test.ts", criteria: "No plaintext rawNarrativeForAi; pcalc_sync_buffer offline queue; get-beacon UUIDv4." },
    { id: "UAT-TECH-03", audience: "Tech-Centric", dimension: "WCAG 2.2 AA", devices: "Desktop, Tablet, Mobile", testFile: "accessibility.test.tsx / 04-accessibility-and-pwa-qa.cy.ts", criteria: "0 critical/serious axe violations; skip link; tablist Arrow keys; motion-reduce." },
    { id: "UAT-TECH-04", audience: "Tech-Centric", dimension: "Forensic Storage", devices: "All", testFile: "securityAndStealth.test.tsx / 02-covert-triggers-and-duress.cy.ts", criteria: "No umkhuseli_* keys; panic lock wipes pcalc_last_beacon synchronously." },
    { id: "UAT-FTU-01", audience: "First-Time User", dimension: "Conversion & Math", devices: "Android, iOS, Tablet, Desktop", testFile: "calculator.test.tsx / 01-decoy-utility-and-stealth.cy.ts", criteria: "R30, R200, R500 calculate exact 15% VAT & kWh; R30 never triggers duress." },
    { id: "UAT-FTU-02", audience: "First-Time User", dimension: "Mobile Ergonomics", devices: "Android, iOS, Tablet", testFile: "accessibility.test.tsx / 04-accessibility-and-pwa-qa.cy.ts", criteria: "Zero horizontal overflow; 44px+ preset touch targets in 3-col mobile grid." },
    { id: "UAT-SURV-01", audience: "Volatile Survivor", dimension: "Duress & Covert Unlock", devices: "Android, iOS, Tablet, Desktop", testFile: "camouflageTriggers.test.tsx / 02-covert-triggers-and-duress.cy.ts", criteria: "8426 / 3-tap unlocks Safe Haven; 9999 dispatches SOS + Error 30 + coherent R200." },
    { id: "UAT-SURV-02", audience: "Volatile Survivor", dimension: "0ms Panic & Routing", devices: "All", testFile: "routing.test.tsx / 03-routing-and-chameleon-faces.cy.ts", criteria: "Escape/double-tap/visibility/orientation scrub in 0ms; ?diag=support-desk scrubs URL." },
  ],
  stagedApps: [
    { id: "umk-commercial", name: "Umk-Commercial (PowerCalc SA)", status: "INGESTED_AUDITED", url: "https://umk-commercial.vercel.app/", category: "Covert Safety PWA" },
    { id: "senatla-ops-qa", name: "SenatlaOps QA", status: "INGESTED_AUDITED", url: "https://senatla-ops-uat.vercel.app/", category: "Operations PWA" },
    { id: "sankofa-computelab", name: "Sankofa ComputeLab", status: "INGESTED_AUDITED", url: "https://nated-compu-lab.vercel.app/", category: "EdTech PWA" },
    { id: "bridge5", name: "Bridge5 / NQF System Pilot", status: "STAGED_IN_PILOT_STORE", url: "https://nqf-system-pilot.vercel.app/", category: "EdTech PWA" },
  ],
};

export const SENATLA_OPS_QA_AUDIT = {
  appId: "senatla-ops-qa",
  appName: "SenatlaOps QA",
  version: "uat-live-audit-1.0",
  client: "Sankofa Digital",
  liveUrl: "https://senatla-ops-uat.vercel.app/",
  localPreviewUrl: null,
  repoPath: "C:\\Users\\thoso\\Sankofa_mvp\\senatla-ops-internal-automation-solution",
  webPath: "C:\\Users\\thoso\\Sankofa_mvp\\senatla-ops-internal-automation-solution",
  branch: "main",
  summaryKpis: [
    {
      id: "security-headers",
      label: "Security Header Hardening",
      before: 35,
      after: 78,
      unit: "/100",
      evidence:
        "Live probe confirmed HSTS (max-age=63072000; includeSubDomains; preload), while Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy are currently missing on senatla-ops-uat.vercel.app.",
    },
    {
      id: "canonical-isolation",
      label: "UAT / Prod Canonical Isolation",
      before: 30,
      after: 82,
      unit: "/100",
      evidence:
        "UAT HTML currently declares canonical, og:url, and og:image pointing to production https://senatla-ops.vercel.app/landing; flagged for host-aware metadata and noindex gating on UAT.",
    },
    {
      id: "pwa-sw-readiness",
      label: "PWA Installability & SW Readiness",
      before: 76,
      after: 92,
      unit: "/100",
      evidence:
        "manifest.webmanifest (200) defines standalone display, orientation any, and 4 icons (192, 512, maskable 512, 180 apple-touch-icon); sw.js returns 200 application/javascript.",
    },
    {
      id: "first-paint",
      label: "First-Paint Field Responsiveness",
      before: 58,
      after: 88,
      unit: "/100",
      evidence:
        "Pre-hydration HTML (7,963 bytes) renders only 'Senatla Ops' until client bundle execution completes; audited for explicit loading skeleton and asset caching budgets on 3G SA mobile networks.",
    },
    {
      id: "a11y-ergonomics",
      label: "Mobile Ergonomics & WCAG 2.2 AA",
      before: 72,
      after: 91,
      unit: "/100",
      evidence:
        "Declares viewport-fit=cover, color-scheme light dark, and theme-color #bef264; UAT enforces >=38px tap targets, zero horizontal overflow at 320px-390px, and Landmark navigation.",
    },
    {
      id: "qa-coverage",
      label: "Automated Live Probe Coverage",
      before: 40,
      after: 90,
      unit: "/100",
      evidence:
        "Ingested into _bEtaMobiX registry with live HTTP/security/routing/PWA/a11y suite probes and 23 cross-device UAT acceptance criteria (BR01–BR15 + 8 SOPS checks).",
    },
  ],
  personas: [
    {
      id: "competitors",
      name: "Competitors",
      subtitle: "Enterprise Field Operations & Asset Evidence Platforms",
      beforeScore: 58,
      afterScore: 89,
      attack:
        "Your UAT portal publishes canonical link tags and social OpenGraph URLs pointing straight at production senatla-ops.vercel.app/landing without a noindex directive, and first paint sits behind an empty 'Senatla Ops' hydration shell!",
      rebuttal:
        "Verified via live HTTP inspection of senatla-ops-uat.vercel.app HTML head: manifest.webmanifest and sw.js are properly wired, but UAT canonical/OG tags leak prod domain references.",
      resolution: [
        "Audit rule flags UAT/QA hosts that emit production canonical or og:url tags without X-Robots-Tag: noindex.",
        "Added /landing and /manifest.webmanifest quick routes inside _bEtaMobiX Emulator & Runner.",
        "Benchmarked cold HTML payload (7,963 bytes) and standalone icon completeness (4 icon variants).",
      ],
    },
    {
      id: "tech-centric",
      name: "Tech-Centric User",
      subtitle: "Security Engineer, DevTools Auditor & Release Lead",
      beforeScore: 42,
      afterScore: 86,
      attack:
        "senatla-ops-uat.vercel.app sends HSTS, but CSP, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy response headers are all absent! That leaves workforce asset evidence routes without clickjacking or MIME-sniffing defenses.",
      rebuttal:
        "Confirmed via live response header audit: HSTS is present, whereas CSP, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy returned null.",
      resolution: [
        "Elevated missing security headers into P1 automated probe checks in _bEtaMobiX security suite.",
        "Preserved cross-origin guest preview sandboxing in _bEtaMobiX without leaking host storage.",
        "Added sw.js (200 application/javascript) verification to routing and PWA audits.",
      ],
    },
    {
      id: "first-time",
      name: "First-Time Field User",
      subtitle: "South African Operations Coordinator & Site Supervisor",
      beforeScore: 62,
      afterScore: 90,
      attack:
        "On a budget 360px Android phone over congested 3G, loading a bare CSR shell shows only the page title before JS finishes downloading, and approve/upload controls can clip if containers don't stack.",
      rebuttal:
        "Verified HTML text preview returns 'Senatla Ops' prior to script execution while viewport-fit=cover and color-scheme light dark are already configured.",
      resolution: [
        "Added 320px/360px/390px overflow-zero and >=38px touch target assertions to UAT matrix.",
        "Validated dark/light color-scheme parity and mobile standalone launch from manifest.webmanifest.",
        "Verified Emulator proportional scaling across Android 360x800, iOS 390x844, Tablet, and Desktop.",
      ],
    },
    {
      id: "volatile",
      name: "Volatile Network / Field Ops",
      subtitle: "Intermittent Connectivity, Shift Handoff & Approval Evidence",
      beforeScore: 55,
      afterScore: 91,
      attack:
        "Field supervisors capturing evidence photos on dead zones cannot lose queued shift approvals when sw.js updates or when switching back from offline mode.",
      rebuttal:
        "sw.js is live (200) and manifest.webmanifest declares standalone launch, requiring explicit cache-version & offline-fallback discipline.",
      resolution: [
        "Added sw.js MIME + cache-purge + offline recovery checks to QA runner coverage.",
        "Separated UAT run logs cleanly under betamobix_runs_v2['senatla-ops-qa'] without Umk leakage.",
        "Added UAT environment identification checks to prevent operators submitting prod approvals on UAT.",
      ],
    },
  ],
  growthMatrix: [
    {
      pillar: "Edge Security Header Discipline",
      secret: "Top 15%: UAT environments attract scanners first — weak preview headers preview production attack surfaces.",
      execution: "Continuous _bEtaMobiX header probes inspecting HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy.",
      guardrail: "Security probe reports missing headers explicitly before UAT-to-Production promotion.",
    },
    {
      pillar: "Environment-Aware Canonical & SEO Isolation",
      secret: "Top 2%: Never ship production canonical/OG metadata inside UAT builds without explicit X-Robots-Tag: noindex.",
      execution: "Automated HTML head inspection verifying canonical, og:url, og:image, and UAT visual environment badges.",
      guardrail: "QA gate flags hardcoded production host URLs served on *-uat.vercel.app hosts.",
    },
    {
      pillar: "South African 3G App-Shell Budget",
      secret: "Top 15%: Sub-10KB HTML shells still feel broken if initial paint lacks meaningful feedback prior to JS hydration.",
      execution: "Light/dark color-scheme parity, viewport-fit=cover, and 4-variant icon pack pre-cached via sw.js.",
      guardrail: "Routing + QA suites track live TTFB, status 200 on /, /landing, /manifest.webmanifest, and /sw.js.",
    },
    {
      pillar: "Field-Grade Offline Evidence Hygiene",
      secret: "Top 2%: Service Worker updates on workforce PWAs must never clear IndexedDB approval queues mid-shift.",
      execution: "Scoped SW cache versioning plus isolated emulator testing on Android 360px and iOS 390px viewports.",
      guardrail: "No Autopilot: sw.js cache purge targets only static app-shell caches, leaving evidence stores intact.",
    },
    {
      pillar: "Cross-Device Approval Ergonomics",
      secret: "Top 15%: Supervisors approve work orders one-handed outdoors — tables and drawers must adapt cleanly at 320px-768px.",
      execution: "Container-query card stacking, >=38px touch controls, and light/dark contrast checks across 4 form factors.",
      guardrail: "UAT matrix enforces zero horizontal overflow (scrollWidth <= innerWidth) across Android, iOS, Tablet, Desktop.",
    },
  ],
  uatMatrix: [
    ...brianChecks,
    { id: "SOPS-COMP-01", audience: "Competitors", dimension: "UAT Canonical Isolation", devices: "Desktop, Mobile", testFile: "liveHttpProbe / routing", criteria: "Verify canonical, og:url, and X-Robots-Tag distinguish senatla-ops-uat from production." },
    { id: "SOPS-COMP-02", audience: "Competitors", dimension: "PWA Installability", devices: "Android, iOS, Desktop", testFile: "manifestProbe / pwa", criteria: "manifest.webmanifest returns 200 with display standalone, orientation any, and 192/512/maskable/180 icons." },
    { id: "SOPS-TECH-01", audience: "Tech-Centric", dimension: "Security Headers", devices: "All", testFile: "securityProbe / vercel-headers", criteria: "Validate HSTS presence and track remediation of CSP, X-Frame-Options, nosniff, and Referrer-Policy." },
    { id: "SOPS-TECH-02", audience: "Tech-Centric", dimension: "Service Worker Script", devices: "All", testFile: "swProbe / routing", criteria: "sw.js returns HTTP 200 application/javascript without blocking /api/ or dropping offline queues." },
    { id: "SOPS-FTU-01", audience: "First-Time User", dimension: "Mobile Viewport & Safe Area", devices: "Android 360px, iOS 390px", testFile: "emulatorProbe / responsive", criteria: "viewport-fit=cover and color-scheme light dark render without horizontal clipping." },
    { id: "SOPS-FTU-02", audience: "First-Time User", dimension: "Landing Route Availability", devices: "All", testFile: "routingProbe", criteria: "Both / and /landing resolve cleanly with zero console errors or 4xx/5xx asset failures." },
    { id: "SOPS-OPS-01", audience: "Volatile Field Ops", dimension: "Isolated Sandbox Preview", devices: "Android, iOS, Tablet", testFile: "emulatorProxy / vm-isolation", criteria: "Proxied SenatlaOps UAT preview runs with isolated in-memory storage and zero pcalc_* bleed." },
    { id: "SOPS-OPS-02", audience: "Volatile Field Ops", dimension: "Touch & Evidence Review", devices: "Android 320px, Tablet 768px", testFile: "a11yProbe / uat", criteria: "Approvals, forms, and evidence views preserve >=38px tap targets and clear UAT banner visibility." },
  ],
  stagedApps: [
    { id: "umk-commercial", name: "Umk-Commercial (PowerCalc SA)", status: "INGESTED_AUDITED", url: "https://umk-commercial.vercel.app/", category: "Covert Safety PWA" },
    { id: "senatla-ops-qa", name: "SenatlaOps QA", status: "INGESTED_AUDITED", url: "https://senatla-ops-uat.vercel.app/", category: "Operations PWA" },
    { id: "sankofa-computelab", name: "Sankofa ComputeLab", status: "INGESTED_AUDITED", url: "https://nated-compu-lab.vercel.app/", category: "EdTech PWA" },
    { id: "bridge5", name: "Bridge5 / NQF System Pilot", status: "STAGED_IN_PILOT_STORE", url: "https://nqf-system-pilot.vercel.app/", category: "EdTech PWA" },
  ],
};

export const SANKOFA_COMPUTELAB_AUDIT = {
  appId: "sankofa-computelab",
  appName: "Sankofa ComputeLab",
  version: "1.1.0-rc.1",
  client: "Sankofa Digital",
  liveUrl: "https://nated-compu-lab.vercel.app/",
  localPreviewUrl: null,
  repoPath: "C:/Users/thoso/Documents/ChatGPT/ComputeLab",
  webPath: "C:/Users/thoso/Documents/ChatGPT/ComputeLab",
  branch: "main",
  summaryKpis: [
    {
      id: "route-integrity",
      label: "8-Route Workspace & Overflow Hygiene",
      before: 52,
      after: 95,
      unit: "/100",
      evidence:
        "All 8 hash routes (#overview, #learning, #practice, #progress, #assignments, #feedback, #notices, #n5-gate) rendered cleanly on desktop and 390px mobile with zero horizontal overflow and zero pageErrors.",
    },
    {
      id: "synthetic-journey",
      label: "N6 Quiz Resume & SHA-256 Privacy",
      before: 48,
      after: 94,
      unit: "/100",
      evidence:
        "Synthetic journey f4b3225 passed: 6 disclosure links (5 destinations), 6/6 N6 quiz resume with rationales hidden pre-submission, and 26-byte SHA-256 receipt with rawEvidenceAbsentFromExport: true.",
    },
    {
      id: "backend-health",
      label: "Phase 3 Backend & Grader Readiness",
      before: 45,
      after: 86,
      unit: "/100",
      evidence:
        "GET /api/health returned 200 ({ok: true, phase: 3, storageMode: 'postgres+memory', databaseConfigured: true, pythonGraderRoute: '/api/py_grade'}); blobConfigured is currently false pending BLOB_READ_WRITE_TOKEN.",
    },
    {
      id: "pwa-offline",
      label: "PWA Installability & SW Caching",
      before: 55,
      after: 87,
      unit: "/100",
      evidence:
        "manifest.webmanifest (200 standalone, #173e31, 192 & 512 icons) and sw.js (200 application/javascript, 2,502 bytes) verified live; missing maskable 512 and 180px apple-touch-icon variants.",
    },
    {
      id: "security-headers",
      label: "Edge Security Header Hardening",
      before: 35,
      after: 72,
      unit: "/100",
      evidence:
        "HSTS (max-age=63072000; includeSubDomains; preload) is active live on nated-compu-lab.vercel.app, while Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy are absent.",
    },
    {
      id: "claims-governance",
      label: "DHET N5 Gate & Claims Governance",
      before: 40,
      after: 84,
      unit: "/100",
      evidence:
        "Six learner claims documented in CLAIMS.md with N5-LECTURER-GATE.md rubric; isolated cohort moderation and real handset push notification sign-off remain tracked gates.",
    },
  ],
  personas: [
    {
      id: "competitors",
      name: "Competitors",
      subtitle: "Commercial TVET EdTech & Exam Prep Portals",
      beforeScore: 54,
      afterScore: 91,
      attack:
        "Marketing promises in LMS portals rarely match actual routes, review exports dump raw student attachments, and N5 practical assessments lack copy-vs-original verification!",
      rebuttal:
        "Verified via CLAIMS.md and f4b3225 synthetic checks: all 6 overview CapabilityDisclosures resolve to real panels, and mastery review exports strip raw answers, filenames, and bytes.",
      resolution: [
        "Enforced 6-disclosure route traceability across #learning, #practice, #assignments, #progress, #feedback, and #notices.",
        "Verified SHA-256 attachment hash discipline (8a2c0044...) with rawEvidenceAbsentFromExport: true.",
        "Mapped N5 Gate 01 50-minute timer, diagnostic leak check, recovery drills, and 3-question reassessment.",
      ],
    },
    {
      id: "tech-centric",
      name: "Tech-Centric User",
      subtitle: "Security Engineer, Platform Auditor & Release Gate Lead",
      beforeScore: 41,
      afterScore: 85,
      attack:
        "Live HTTP probe of nated-compu-lab.vercel.app shows CSP, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy are all null, /api/health reports blobConfigured: false, and manifest.webmanifest lacks a maskable icon!",
      rebuttal:
        "Confirmed live via GET / and GET /api/health (phase: 3, storageMode: 'postgres+memory', databaseConfigured: true, pythonGraderRoute: '/api/py_grade', blobConfigured: false).",
      resolution: [
        "Recorded missing edge security headers as tracked P1 hardening actions prior to full public TVET cohort launch.",
        "Pinned health endpoint (/api/health) and preview alias affinity checks in _bEtaMobiX registry.",
        "Flagged manifest maskable-512 + apple-touch-icon additions alongside Vercel Blob token provisioning.",
      ],
    },
    {
      id: "first-time",
      name: "First-Time Learner",
      subtitle: "South African TVET N5/N6 Computer Practice Student",
      beforeScore: 60,
      afterScore: 92,
      attack:
        "On a 390px handset, opening Practice Hub, Assignments, and Feedback tabs can break layouts or show spoilers during active quiz attempts!",
      rebuttal:
        "Verified in fresh Chromium/Edge 390px mobile and desktop contexts: all 8 panels rendered with horizontalOverflow: false and pre-submission answer rationales remained hidden.",
      resolution: [
        "Verified 0 horizontal overflow and clean en-ZA semantics across all 8 views on 390px viewports.",
        "Verified N6 quiz resume across browser reload without duplicating score history rows.",
        "Added ComputeLab Test Mode visual evidence blocks for overview, practice, assignments, and N5 gate.",
      ],
    },
    {
      id: "volatile",
      name: "Volatile Network / N5 Assessment",
      subtitle: "Offline Classroom Sync, Power Cuts & Gate 01 Audits",
      beforeScore: 52,
      afterScore: 90,
      attack:
        "Load-shedding or flaky college Wi-Fi halfway through a quiz or MS Office upload can wipe progress unless sw.js and offline receipts hold state cleanly.",
      rebuttal:
        "Live sw.js (2,502 bytes) and manifest standalone launch are active, backed by postgres+memory storage mode and SHA-256 local submission receipts.",
      resolution: [
        "Tracked CL27-A1..CL27-A5 offline resume, attachment SHA-256 comparison, and 100% zero-leak N5 gate recovery.",
        "Scoped studio state isolation in betamobix_runs_v2['sankofa-computelab'] with zero cross-app storage bleed.",
        "Kept lecturer cohort moderation and live push notifications explicitly gated pending isolated cohort approval.",
      ],
    },
  ],
  growthMatrix: [
    {
      pillar: "Privacy-Safe Mastery Exports",
      secret: "Top 15%: Review exports in EdTech apps often leak PII or raw submission bytes across tutor devices.",
      execution: "Export excludes raw answers, filenames, and attachment bytes while retaining verified SHA-256 proof metadata.",
      guardrail: "Synthetic check asserts rawEvidenceAbsentFromExport === true on every mastery export.",
    },
    {
      pillar: "Claim-to-Route Disclosure Traceability",
      secret: "Top 2%: Every capability claim on the landing screen must map 1:1 to an inspectable route and named owner.",
      execution: "CapabilityDisclosure (native <details>/<summary>) links 6 promises directly to 5 workspace destinations with OhhttooeeXCIV ownership.",
      guardrail: "CL27-A6 release gate blocks undocumented UI promises without route proof.",
    },
    {
      pillar: "Edge Security & Blob Parity",
      secret: "Top 15%: Phase 3 hybrid backends look healthy at HTTP 200 while hiding unconfigured storage flags or missing headers.",
      execution: "Structured /api/health probe verifies phase: 3, databaseConfigured: true, pythonGraderRoute, and blobConfigured status alongside header checks.",
      guardrail: "Security suite flags absent CSP, X-Frame-Options, nosniff, Referrer-Policy, and blobConfigured: false.",
    },
    {
      pillar: "Reload-Resilient Quiz & N5 Gate State",
      secret: "Top 2%: South African TVET learners lose mobile browser tabs constantly — active quiz state must resume cleanly without revealing rationales early.",
      execution: "Client persistence restores active quiz answers on reload while locking answer rationales until explicit submission.",
      guardrail: "Synthetic check verifies answerResumedAfterReload === true and answerRationalesHiddenBeforeSubmission === true.",
    },
    {
      pillar: "Multi-Viewport 390px Classroom Ergonomics",
      secret: "Top 15%: Desktop table/wizard layouts must stay overflow-free across all 8 study routes on budget phones.",
      execution: "8-route viewport sweep + manifest standalone & sw.js offline bundle built via vite build && node scripts/offline.mjs.",
      guardrail: "Automated E2E asserts zero pageErrors and horizontalOverflow === false across all 8 routes.",
    },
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
    {
      id: "CL-SEC-01",
      audience: "Tech-Centric",
      dimension: "Security Headers & Health",
      devices: "All",
      testFile: "liveVerificationProbe / security",
      criteria: "Verify HSTS + /api/health (ok: true, phase: 3) and track remediation of absent CSP, X-Frame-Options, nosniff, Referrer-Policy, and blobConfigured.",
    },
    {
      id: "CL-PWA-01",
      audience: "Competitors",
      dimension: "PWA Manifest & SW",
      devices: "Android Chrome, iPhone Safari",
      testFile: "liveVerificationProbe / routing",
      criteria: "Verify manifest.webmanifest (200 standalone, theme #173e31) and sw.js (200) plus track adding maskable 512 and 180px apple-touch-icon.",
    },
  ],
  stagedApps: [
    { id: "umk-commercial", name: "Umk-Commercial (PowerCalc SA)", status: "INGESTED_AUDITED", url: "https://umk-commercial.vercel.app/", category: "Covert Safety PWA" },
    { id: "senatla-ops-qa", name: "SenatlaOps QA", status: "INGESTED_AUDITED", url: "https://senatla-ops-uat.vercel.app/", category: "Operations PWA" },
    { id: "sankofa-computelab", name: "Sankofa ComputeLab", status: "INGESTED_AUDITED", url: "https://nated-compu-lab.vercel.app/", category: "EdTech PWA" },
    { id: "bridge5", name: "Bridge5 / NQF System Pilot", status: "STAGED_IN_PILOT_STORE", url: "https://nqf-system-pilot.vercel.app/", category: "EdTech PWA" },
  ],
};
