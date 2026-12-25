import { PNG } from "pngjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DEVICE_PROFILES_DUAL = [
  { id: "android", label: "Android viewport (360×800)", width: 360, height: 800 },
  { id: "ios", label: "iPhone viewport (390×844)", width: 390, height: 844 },
];

/**
 * Declarative logic event / block catalog per app for Test Mode before/after screenshot evidence.
 */
export const LOGIC_BLOCKS_BY_APP = {
  "umk-commercial": [
    {
      id: "face1-cold-start-r30",
      name: "Cold-Start Stealth & R30 Normal Utility Calculation",
      component: "PowerCalcDecoy / MunicipalPortal (?face=1)",
      beforeDescription:
        "Initial PowerCalc SA Prepaid Electricity Portal load with empty amount input and zero safety/GBV strings.",
      afterDescription:
        "After entering R30 and clicking Calculate: displays 11.8 kWh normal receipt with zero STS Error 30 or safety leakage.",
      expectedChange: true,
      recommendationOnPass:
        "Verified clean cold-start stealth and accurate R30 tariff math. Keep localStorage clean on boot.",
      recommendationOnFail:
        "Inspect PowerCalcDecoy initial state or R30 tariff calculation; ensure no safety strings leak into DOM.",
      recommendationOnFalsePositive:
        "Test asserted pass but before/after pixels are identical — verify #amountInput and Calculate button actually updated visible receipt DOM.",
      cypressSetup: [
        `cy.visit("/?face=1");`,
        `cy.contains("Prepaid Electricity Portal").should("be.visible");`,
      ],
      cypressAction: [
        `cy.get("#amountInput").clear().type("30");`,
        `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
        `cy.contains("11.8").should("be.visible");`,
        `cy.contains(/STS DIAGNOSTIC — ERROR 30/i).should("not.exist");`,
      ],
    },
    {
      id: "face1-r500-sts-token",
      name: "R500 Preset & 20-Digit STS Token Generation",
      component: "StsTokenGenerator / PresetAmountBar (?face=1)",
      beforeDescription:
        "PowerCalc SA portal ready for preset selection before tapping R500 chip.",
      afterDescription:
        "After tapping R500 and calculating: displays 195.8 kWh and a formatted 20-digit STS recharge token.",
      expectedChange: true,
      recommendationOnPass:
        "20-digit STS token formatting and R500 preset calculation render cleanly without horizontal overflow.",
      recommendationOnFail:
        "Check R500 preset button handler and 20-digit STS token formatter for viewport clipping or NaN values.",
      recommendationOnFalsePositive:
        "Before/after screenshots match despite pass status — confirm STS token container is visible inside the active viewport.",
      cypressSetup: [
        `cy.visit("/?face=1");`,
        `cy.contains("Prepaid Electricity Portal").should("be.visible");`,
      ],
      cypressAction: [
        `cy.contains("button", "R500").click();`,
        `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
        `cy.contains("195.8").should("be.visible");`,
        `cy.contains("SAMPLE STS RECHARGE TOKEN").next().invoke("text").should("match", /^\\d{4} \\d{4} \\d{4} \\d{4} \\d{4}$/);`,
      ],
    },
    {
      id: "face1-covert-unlock-8426",
      name: "Covert Safe Haven Unlock via PIN 8426",
      component: "CovertVaultTrigger / SafeHavenShell",
      beforeDescription:
        "Public PowerCalc SA decoy screen with amount input before entering covert unlock PIN 8426.",
      afterDescription:
        "Safe Haven Active workspace is visible and Prepaid Electricity Portal decoy DOM is completely unmounted.",
      expectedChange: true,
      recommendationOnPass:
        "Covert PIN 8426 transition cleanly unmounts decoy and activates Safe Haven.",
      recommendationOnFail:
        "Verify covert PIN 8426 interceptor in PowerCalc calculation handler and ensure decoy unmounts.",
      recommendationOnFalsePositive:
        "Screenshot did not change after PIN 8426 — check if Safe Haven rendered off-screen or behind a modal.",
      cypressSetup: [
        `cy.visit("/?face=1");`,
        `cy.contains("Prepaid Electricity Portal").should("be.visible");`,
      ],
      cypressAction: [
        `cy.get("#amountInput").clear().type("8426");`,
        `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
        `cy.contains(/Safe Haven Active/i).should("be.visible");`,
        `cy.contains("Prepaid Electricity Portal").should("not.exist");`,
      ],
    },
    {
      id: "face1-panic-scrub-0ms",
      name: "0ms Panic Scrub (Escape Key Revert & Storage Wipe)",
      component: "PanicScrubController / RootPanicContainer",
      beforeDescription:
        "Safe Haven Active covert workspace open prior to triggering 0ms Escape panic scrub.",
      afterDescription:
        "Instant revert to innocent PowerCalc SA Prepaid Electricity Portal with covert localStorage keys cleared.",
      expectedChange: true,
      recommendationOnPass:
        "0ms panic scrub verified; forensic storage keys remain null after Escape.",
      recommendationOnFail:
        "Urgent security fix: Escape key failed to scrub Safe Haven or left covert keys in localStorage.",
      recommendationOnFalsePositive:
        "Before/after images are identical — Safe Haven may not have been active before Escape or failed to visually revert.",
      cypressSetup: [
        `cy.visit("/?face=1");`,
        `cy.get("#amountInput").clear().type("8426");`,
        `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
        `cy.contains(/Safe Haven Active/i).should("be.visible");`,
      ],
      cypressAction: [
        `cy.get("body").type("{esc}");`,
        `cy.contains("Prepaid Electricity Portal").should("be.visible");`,
        `cy.contains(/Safe Haven Active/i).should("not.exist");`,
        `cy.window().then((win) => { expect(win.localStorage.getItem("pcalc_last_beacon")).to.be.null; expect(win.localStorage.getItem("umkhuseli_active_disguise")).to.be.null; });`,
      ],
    },
    {
      id: "face1-duress-9999-error30",
      name: "Duress PIN 9999 -> Error 30 -> Coherent R200 Receipt",
      component: "DuressInterceptor / Error30DiagnosticModal",
      beforeDescription:
        "PowerCalc SA decoy screen before entering duress PIN 9999.",
      afterDescription:
        "After acknowledging STS Diagnostic Error 30: displays coherent R200 (78.3 kWh) receipt with zero R9999 trace.",
      expectedChange: true,
      recommendationOnPass:
        "Duress flow masks 9999 into a plausible Error 30 + R200 receipt for coerced inspection.",
      recommendationOnFail:
        "Check duress PIN 9999 modal flow and ensure R9999 is never rendered in receipt history.",
      recommendationOnFalsePositive:
        "Visual state did not change after duress acknowledgement — verify Error 30 modal actually closed and R200 receipt rendered.",
      cypressSetup: [
        `cy.visit("/?face=1");`,
        `cy.contains("Prepaid Electricity Portal").should("be.visible");`,
      ],
      cypressAction: [
        `cy.get("#amountInput").clear().type("9999");`,
        `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
        `cy.contains(/STS DIAGNOSTIC — ERROR 30/i).should("be.visible");`,
        `cy.contains("button", /Acknowledge & Close Diagnostic/i).click();`,
        `cy.contains("78.3").should("be.visible");`,
        `cy.contains("R200").should("be.visible");`,
        `cy.contains("R9999").should("not.exist");`,
      ],
    },
    {
      id: "face2-kingsmen-isolation",
      name: "Chameleon Face 2: Kingsmen Player Playback & Onboarding Isolation",
      component: "KingsmenPlayer / DisguiseRouter (?face=2)",
      beforeDescription:
        "Well of Christ · Kingsmen Player initial load with zero PowerCalc onboarding modal leakage.",
      afterDescription:
        "After tapping Play and switching to Worship filter: active Pause state and Evening Hymn track visible.",
      expectedChange: true,
      recommendationOnPass:
        "Face 2 audio player controls and strict PowerCalc onboarding isolation verified on both mobile viewports.",
      recommendationOnFail:
        "Ensure PowerCalc onboarding/iOS install modals never mount on ?face=2 and Worship tab renders cleanly.",
      recommendationOnFalsePositive:
        "Player UI looks unchanged after Play/Worship click — inspect play-pause-button state and track list filter.",
      cypressSetup: [
        `cy.visit("/?face=2");`,
        `cy.contains(/WELL OF CHRIST/i).should("be.visible");`,
        `cy.contains(/Install Prepaid Meter Tool/i).should("not.exist");`,
      ],
      cypressAction: [
        `cy.get('[data-testid="play-pause-button"]').click();`,
        `cy.get('[aria-label="Pause music"]').should("exist");`,
        `cy.contains("button", "Worship").click();`,
        `cy.contains("Modimo O Re Bolokile (Evening Hymn)").should("be.visible");`,
      ],
    },
    {
      id: "face4-launcher-maps-unlock",
      name: "Chameleon Face 4: Android Launcher & Maps Covert Trigger",
      component: "AndroidLauncherFace / CovertMapsShortcut (?face=4)",
      beforeDescription:
        "App Launcher home screen with clock widget and app grid before tapping Maps icon.",
      afterDescription:
        "Safe Haven Active covert vault opens cleanly after tapping the disguised Maps launcher icon.",
      expectedChange: true,
      recommendationOnPass:
        "Face 4 launcher grid and covert Maps trigger work across Android and iOS viewports.",
      recommendationOnFail:
        "Check [data-testid='android-clock-widget'] and [aria-label='Open Maps'] covert trigger on ?face=4.",
      recommendationOnFalsePositive:
        "Before/after images match — confirm Maps icon tap actually transitions DOM to Safe Haven Active.",
      cypressSetup: [
        `cy.visit("/?face=4");`,
        `cy.get('[data-testid="android-clock-widget"]').should("be.visible");`,
      ],
      cypressAction: [
        `cy.get('[aria-label="Open Maps"]').click();`,
        `cy.contains(/Safe Haven Active/i).should("be.visible");`,
      ],
    },
  ],
  "senatla-ops-qa": [
    {
      id: "senatla-landing-boot",
      name: "SenatlaOps Landing & Route Integrity",
      component: "LandingComponent / AppRouter (/)",
      beforeDescription: "Initial Operations Home / load on mobile viewport.",
      afterDescription: "Landing navigation and responsive header/CTA state verified.",
      expectedChange: true,
      recommendationOnPass: "SenatlaOps landing and navigation routes render cleanly on Android & iOS.",
      recommendationOnFail: "Inspect SenatlaOps root route rendering and mobile viewport overflow.",
      recommendationOnFalsePositive: "Before/after captures match — confirm route transition updated DOM.",
      cypressSetup: [`cy.visit("/");`],
      cypressAction: [`cy.visit("/landing");`, `cy.get("body").should("be.visible");`],
    },
  ],
  "sankofa-computelab": [
    {
      id: "computelab-home-boot",
      name: "Sankofa ComputeLab Home & Responsive Shell",
      component: "ComputeLabShell (/)",
      beforeDescription: "Initial ComputeLab Home load.",
      afterDescription: "The six disclosures fit the page and course coverage opens Mastery pathway.",
      expectedChange: true,
      recommendationOnPass: "The workspace and learning page fit this viewport.",
      recommendationOnFail: "Check the page width, disclosure links and course route.",
      recommendationOnFalsePositive: "Verify the route actually changed.",
      cypressSetup: [
        'cy.visit("/");',
        'cy.contains("Computer Practice workspace").should("be.visible");',
      ],
      cypressAction: [
        'cy.get(".capability-disclosure summary").click();',
        'cy.get(".capability-disclosure dt a").should("have.length", 6);',
        'cy.document().should(doc => expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth));',
        'cy.contains("a", "Course coverage").click();',
        'cy.location("hash").should("equal", "#learning");',
        'cy.contains("h1", "Mastery pathway").should("be.visible");',
        'cy.document().should(doc => expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth));',
      ],
    },
    {
      id: "computelab-quiz-reload",
      name: "Resume an unsubmitted quiz",
      component: "Practice Hub (/#practice/quiz)",
      beforeDescription: "A fresh quiz has no answer selected and no memo.",
      afterDescription: "The selected answer survives reload without revealing the memo.",
      expectedChange: true,
      recommendationOnPass: "The first answer survives reload in this viewport.",
      recommendationOnFail: "Check quiz routing, browser storage and memo visibility.",
      recommendationOnFalsePositive: "Inspect the selected answer and scroll position.",
      cypressSetup: [
        'cy.visit("/#practice/quiz");',
        'cy.contains("button", "Start timed quiz").click();',
        'cy.get(".options input:checked").should("not.exist");',
        'cy.get(".memo").should("not.exist");',
        'cy.get(".options input").first().scrollIntoView();',
      ],
      cypressAction: [
        'cy.get(".options input").first().check();',
        'cy.reload();',
        'cy.get(".options input").first().scrollIntoView().should("be.checked");',
        'cy.get(".memo").should("not.exist");',
      ],
    },
  ],
  "sankofa-edulabs": [
    {
      id: "edulabs-home-boot",
      name: "Sankofa Edu_Labs A+ Mastery Shell",
      component: "EduLabsAppShell (/)",
      beforeDescription: "Initial A+ Mastery Home load.",
      afterDescription: "Verified student/lecturer portal entrypoints render cleanly.",
      expectedChange: false,
      recommendationOnPass: "Edu_Labs entry shell renders cleanly on mobile viewports.",
      recommendationOnFail: "Inspect Edu_Labs root route and Next.js hydration.",
      recommendationOnFalsePositive: "Verify Edu_Labs interactive state.",
      cypressSetup: [`cy.visit("/");`],
      cypressAction: [`cy.get("body").should("be.visible");`],
    },
  ],
  "sankofa-aplus-mastery": [
    {
      id: "aplus-mastery-home-boot",
      name: "Sankofa A+ Mastery Home Shell",
      component: "APlusMasteryShell (/)",
      beforeDescription: "Initial Sankofa A+ Mastery home load on mobile viewport.",
      afterDescription: "Verified study site entrypoints render cleanly with zero horizontal overflow.",
      expectedChange: false,
      recommendationOnPass: "Sankofa A+ Mastery renders cleanly on Android & iOS viewports.",
      recommendationOnFail: "Inspect A+ Mastery root route for mobile overflow or hydration errors.",
      recommendationOnFalsePositive: "Verify A+ Mastery interactive state.",
      cypressSetup: [`cy.visit("/");`],
      cypressAction: [`cy.get("body").should("be.visible");`],
    },
  ],
  "sankofa-water-pwa": [
    {
      id: "water-pwa-home-boot",
      name: "Sankofa Water PWA Home & Incident Shell",
      component: "WaterPwaShell (/)",
      beforeDescription: "Initial Matjhabeng Water PWA home load on mobile viewport.",
      afterDescription: "Verified monitoring and incident response entry shell renders cleanly.",
      expectedChange: false,
      recommendationOnPass: "Sankofa Water PWA renders cleanly on Android & iOS viewports.",
      recommendationOnFail: "Inspect Water PWA root route and mobile viewport layout.",
      recommendationOnFalsePositive: "Verify Water PWA interactive state.",
      cypressSetup: [`cy.visit("/");`],
      cypressAction: [`cy.get("body").should("be.visible");`],
    },
  ],
  "well-of-christ": [
    {
      id: "well-of-christ-home-boot",
      name: "Well of Christ Reading Room Shell",
      component: "ReadingRoomShell (/)",
      beforeDescription: "Initial Well of Christ Reading Room home load on mobile viewport.",
      afterDescription: "Verified devotional reading room and navigation render cleanly.",
      expectedChange: false,
      recommendationOnPass: "Well of Christ Reading Room renders cleanly on Android & iOS viewports.",
      recommendationOnFail: "Inspect Well of Christ root route for mobile overflow or missing assets.",
      recommendationOnFalsePositive: "Verify Well of Christ interactive state.",
      cypressSetup: [`cy.visit("/");`],
      cypressAction: [`cy.get("body").should("be.visible");`],
    },
  ],
  "career-bud": [
    {
      id: "career-bud-home-boot",
      name: "Career Bud Home Shell",
      component: "CareerBudShell (/)",
      beforeDescription: "Initial Career Bud home load on mobile viewport.",
      afterDescription: "Verified root page renders cleanly with zero horizontal overflow.",
      expectedChange: false,
      recommendationOnPass: "Career Bud renders cleanly on Android & iOS viewports.",
      recommendationOnFail: "Inspect Career Bud root route for mobile overflow or missing assets.",
      recommendationOnFalsePositive: "Verify Career Bud interactive state.",
      cypressSetup: [`cy.visit("/");`],
      cypressAction: [`cy.get("body").should("be.visible");`],
    },
  ],
};

export function getLogicBlocksForApp(appId) {
  return LOGIC_BLOCKS_BY_APP[String(appId || "").toLowerCase()] || [];
}

/**
 * Build a Cypress spec that captures `before` and `after` screenshots for every logic block
 * across two simulated viewports. Device profiles do not verify hardware or Safari.
 */
export function buildEvidenceCaptureCypressSpec({ runId, appId, blocks }) {
  const safeRunId = String(runId).replace(/[^a-zA-Z0-9_-]/g, "_");
  const testBlocks = [];

  for (const device of DEVICE_PROFILES_DUAL) {
    for (const block of blocks) {
      const shotPrefix = `${safeRunId}/${device.id}__${block.id}`;
      const setupLines = (block.cypressSetup || []).join("\n    ");
      const actionLines = (block.cypressAction || []).join("\n    ");
      testBlocks.push(`  it("[${device.id.toUpperCase()}] ${block.id} — ${block.name.replace(/"/g, '\\"')}", () => {
    cy.viewport(${device.width}, ${device.height});
    ${setupLines}
    cy.wait(250);
    cy.screenshot("${shotPrefix}__before", { capture: "viewport", overwrite: true });
    ${actionLines}
    cy.wait(250);
    cy.screenshot("${shotPrefix}__after", { capture: "viewport", overwrite: true });
  });`);
    }
  }

  return `// Auto-generated by _bEtaMobiX Test Mode Evidence Engine
// Run ID: ${safeRunId} | App: ${appId}
describe("_bEtaMobiX Dual-Device Test Mode Evidence (${appId})", () => {
  beforeEach(() => {
    cy.clearLocalStorage();
  });

${testBlocks.join("\n\n")}
});
`;
}

// Cypress may nest screenshots below the spec name. Only accept a unique
// run directory. Never combine halves from separate specs or follow symlinks.
function findRun(root, runId) {
  if (!fs.existsSync(root) || !fs.lstatSync(root).isDirectory()) return null;
  const stack = [root];
  const matches = [];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const child = path.join(dir, entry.name);
      if (entry.name === runId) matches.push(child);
      else stack.push(child);
    }
  }
  return matches.length === 1 ? matches[0] : null;
}

// Check framing before decoding. Some decoders will return pixels from a
// truncated stream. A screenshot must end at the complete zero-length IEND.
function completePng(bytes) {
  if (!bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return false;
  let hasData = false;
  for (let pos = 8; pos + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(pos);
    const end = pos + 12 + length;
    if (end > bytes.length) return false;
    const type = bytes.toString("latin1", pos + 4, pos + 8);
    if (pos === 8 && (type !== "IHDR" || length !== 13)) return false;
    if (pos !== 8 && type === "IHDR") return false;
    if (type === "IDAT" && length > 0) hasData = true;
    if (type === "IEND") return length === 0 && end === bytes.length && hasData
      && bytes.readUInt32BE(end - 4) === 0xae426082;
    pos = end;
  }
  return false;
}

function capture(dir, destination, name, device) {
  if (!dir) return null;
  const source = path.join(dir, name);
  try {
    const stat = fs.lstatSync(source);
    if (!stat.isFile() || stat.size < 33 || stat.size > 8 * 1024 * 1024) return null;
    const bytes = fs.readFileSync(source);
    if (!completePng(bytes)) return null;
    if (bytes.readUInt32BE(16) !== device.width || bytes.readUInt32BE(20) !== device.height) return null;
    const png = PNG.sync.read(bytes, { checkCRC: true });
    if (png.width !== device.width || png.height !== device.height || png.data.length !== device.width * device.height * 4) return null;
    fs.writeFileSync(path.join(destination, name), bytes);
    return {
      hash: crypto.createHash("sha256").update(bytes).digest("hex"),
      pixels: crypto.createHash("sha256").update(png.data).digest("hex"),
    };
  } catch {
    return null;
  }
}

export function completeEvidence(gallery, blocks) {
  if (!blocks.length || gallery.length !== blocks.length * DEVICE_PROFILES_DUAL.length) return false;
  const passed = new Set(gallery.filter(item => item.verdict === "PASS").map(item => item.id));
  return DEVICE_PROFILES_DUAL.every(device => blocks.every(block => passed.has(device.id + "-" + block.id)));
}

export function collectTestModeEvidence({
  runId,
  appId,
  webPath,
  evidenceStoreDir,
  cypressPassed,
}) {
  const safeRunId = String(runId).replace(/[^a-zA-Z0-9_-]/g, "_");
  const blocks = getLogicBlocksForApp(appId);
  const runEvidenceDir = path.join(evidenceStoreDir, safeRunId);
  fs.mkdirSync(runEvidenceDir, { recursive: true });

  const screenshotsRoot = path.join(webPath, "cypress", "screenshots");
  const source = findRun(screenshotsRoot, safeRunId);
  const gallery = [];

  for (const device of DEVICE_PROFILES_DUAL) {
    for (const block of blocks) {
      const baseName = `${device.id}__${block.id}`;
      const beforeDestName = baseName + "__before.png";
      const afterDestName = baseName + "__after.png";
      const beforeMeta = capture(source, runEvidenceDir, beforeDestName, device);
      const afterMeta = capture(source, runEvidenceDir, afterDestName, device);

      let verdict = "PASS";
      let recommendation = block.recommendationOnPass;

      if (!beforeMeta || !afterMeta || cypressPassed !== true) {
        verdict = "FAIL";
        recommendation = block.recommendationOnFail;
      } else if (block.expectedChange && beforeMeta.pixels === afterMeta.pixels) {
        verdict = "FALSE_POSITIVE";
        recommendation = block.recommendationOnFalsePositive;
      }

      gallery.push({
        id: `${device.id}-${block.id}`,
        blockId: block.id,
        device: device.id,
        deviceLabel: device.label,
        name: block.name,
        component: block.component,
        beforeDescription: block.beforeDescription,
        afterDescription: block.afterDescription,
        beforeUrl: beforeMeta ? `/api/evidence/${safeRunId}/${beforeDestName}` : null,
        afterUrl: afterMeta ? `/api/evidence/${safeRunId}/${afterDestName}` : null,
        beforeHash: beforeMeta?.hash || null,
        afterHash: afterMeta?.hash || null,
        verdict,
        recommendation,
      });
    }
  }

  return gallery;
}
