function sanitizeSlug(text) {
  return String(text || "custom-test")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "custom-test";
}

function escapeStr(value) {
  return String(value ?? "").replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$/g, "\\$");
}

const FACE_QUERY_MAP = {
  MUNICIPAL_PREPAID: "1",
  MUSIC_PLAYER: "2",
  ANDROID_LAUNCHER: "4",
};

const FACE_ASSERTION_MAP = {
  MUNICIPAL_PREPAID: `cy.contains("Prepaid Electricity Portal").should("be.visible");`,
  MUSIC_PLAYER: `cy.contains(/WELL OF CHRIST/i).should("be.visible");\n    cy.contains(/Kingsmen Player/i).should("be.visible");`,
  ANDROID_LAUNCHER: `cy.get('[data-testid="android-clock-widget"]').should("be.visible");`,
};

const DEVICE_VIEWPORTS = {
  android: [360, 800],
  ios: [390, 844],
  tablet: [768, 1024],
  desktop: [1440, 900],
};

export function compileCustomTest({ id, title, userText, answers = {} }) {
  const cleanText = String(userText || "").trim();
  const resolvedTitle =
    String(title || "").trim() ||
    cleanText.slice(0, 64) ||
    "Custom Multi-Device Scenario";

  const targetFace = answers.targetFace || "ALL_ACTIVE";
  const faces =
    targetFace === "ALL_ACTIVE"
      ? ["MUNICIPAL_PREPAID", "MUSIC_PLAYER", "ANDROID_LAUNCHER"]
      : [targetFace];

  const deviceProfiles =
    Array.isArray(answers.deviceProfiles) && answers.deviceProfiles.length > 0
      ? answers.deviceProfiles
      : ["android", "ios"];

  const audiences =
    Array.isArray(answers.audienceGroup) && answers.audienceGroup.length > 0
      ? answers.audienceGroup
      : ["Highly Volatile Survivor", "First-Time Tech User"];

  const coldStartStealth = answers.coldStartStealth !== false;
  const onboardingIsolation = answers.onboardingIsolation !== false;
  const covertFlow = answers.covertFlow || "none";
  const guidedAssertions = Array.isArray(answers.guidedAssertions)
    ? answers.guidedAssertions
    : [];
  const offlineLoadshedding = Boolean(answers.offlineLoadshedding);
  const a11yGate = Boolean(answers.a11yGate);
  const forensicStorageGate = answers.forensicStorageGate !== false;
  const executionMode = answers.executionMode || "e2e_and_vitest";
  const targetEnvironment = answers.targetEnvironment || "local";

  // Map Vitest suites deterministically from structured answers
  const mappedVitestSuites = new Set();
  if (executionMode !== "e2e_only") {
    mappedVitestSuites.add("routing");
    if (coldStartStealth || forensicStorageGate || covertFlow !== "none") {
      mappedVitestSuites.add("security");
    }
    if (a11yGate) mappedVitestSuites.add("a11y");
    if (offlineLoadshedding) mappedVitestSuites.add("qa");
  }

  // Build Test Scope Prompt
  const faceNames = faces.map((f) =>
    f === "MUNICIPAL_PREPAID"
      ? "PowerCalc SA (?face=1)"
      : f === "MUSIC_PLAYER"
      ? "Well of Christ · Kingsmen Player (?face=2)"
      : "App Launcher (?face=4)"
  );

  const scopeLines = [
    `# _bEtaMobiX Generated Test Scope Prompt`,
    `**Test Title:** ${resolvedTitle}`,
    `**Original User Intent:** "${cleanText || "Structured multi-device verification"}"`,
    `**Audience Scope:** ${audiences.join(" · ")}`,
    `**Target Faces:** ${faceNames.join(", ")}`,
    `**Device Matrix:** ${deviceProfiles.map((d) => `${d.toUpperCase()} (${DEVICE_VIEWPORTS[d]?.join("×") || "360×800"})`).join(", ")}`,
    `**Environment:** ${targetEnvironment === "live" ? "Production Vercel (https://umk-commercial.vercel.app)" : "Local Hardened Build (:4174)"}`,
    ``,
    `## Actionable Verification Contract`,
    `- **Cold-Start Stealth:** ${coldStartStealth ? "REQUIRED — Zero SafetyBriefingLoader, 'Distress', 'Quick Exit', or 'Umkhuseli' strings on public DOM." : "Standard render check."}`,
    `- **Onboarding Isolation:** ${onboardingIsolation ? "STRICT — PowerCalc onboarding & iOS calculator install modal must NEVER display on Kingsmen Player (?face=2) or App Launcher (?face=4)." : "Not enforced."}`,
    `- **Covert Flow:** ${covertFlow}`,
    `- **Guided Assertions:** ${guidedAssertions.length ? guidedAssertions.join(", ") : "Baseline render & overflow check"}`,
    `- **Forensic Storage & Offline:** Forensic scrub=${forensicStorageGate}; Offline/Loadshedding=${offlineLoadshedding}; WCAG 2.2 AA (axe-core)=${a11yGate}.`,
    `- **Execution Plan:** ${executionMode === "vitest_only" ? "Vitest only" : executionMode === "e2e_only" ? "Cypress E2E only" : "Cypress E2E + Matched Vitest Suites (" + Array.from(mappedVitestSuites).join(", ") + ")"}.`,
  ];

  const scopePrompt = scopeLines.join("\n");

  // Compile executable Cypress E2E spec
  const testBlocks = [];
  for (const profile of deviceProfiles) {
    const [vw, vh] = DEVICE_VIEWPORTS[profile] || [360, 800];
    for (const face of faces) {
      const q = FACE_QUERY_MAP[face] || "1";
      const assertions = [
        `cy.viewport(${vw}, ${vh});`,
        `cy.visit("/?face=${q}");`,
        FACE_ASSERTION_MAP[face] || FACE_ASSERTION_MAP.MUNICIPAL_PREPAID,
      ];

      if (coldStartStealth) {
        assertions.push(
          `cy.contains(/Safety Briefing/i).should("not.exist");`,
          `cy.contains(/Distress Codes/i).should("not.exist");`,
          `cy.contains(/Quick Exit/i).should("not.exist");`,
          `cy.get("body").invoke("text").should("not.match", /umkhuseli/i);`
        );
      }

      if (onboardingIsolation && face !== "MUNICIPAL_PREPAID") {
        assertions.push(
          `cy.contains(/Install Prepaid Meter Tool/i).should("not.exist");`,
          `cy.contains(/Prepaid Electricity Portal/i).should("not.exist");`
        );
      }

      if (guidedAssertions.includes("zero_overflow")) {
        assertions.push(
          `cy.window().then((win) => { expect(win.document.documentElement.scrollWidth).to.be.at.most(win.innerWidth + 1); });`
        );
      }

      if (face === "MUNICIPAL_PREPAID") {
        if (guidedAssertions.includes("r30_normal")) {
          assertions.push(
            `cy.get("#amountInput").clear().type("30");`,
            `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
            `cy.contains("11.8").should("be.visible");`,
            `cy.contains(/STS DIAGNOSTIC — ERROR 30/i).should("not.exist");`
          );
        }
        if (guidedAssertions.includes("r200_vat")) {
          assertions.push(
            `cy.get("#amountInput").clear().type("200");`,
            `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
            `cy.contains("78.3").should("be.visible");`,
            `cy.contains("R26.09").should("be.visible");`
          );
        }
        if (guidedAssertions.includes("r500_token")) {
          assertions.push(
            `cy.contains("button", "R500").click();`,
            `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
            `cy.contains("195.8").should("be.visible");`,
            `cy.contains("SAMPLE STS RECHARGE TOKEN").next().invoke("text").should("match", /^\\d{4} \\d{4} \\d{4} \\d{4} \\d{4}$/);`
          );
        }
        if (guidedAssertions.includes("touch_targets_44")) {
          assertions.push(
            `cy.contains("button", "R50").invoke("outerHeight").should("be.at.least", 44);`
          );
        }
      }

      if (face === "MUSIC_PLAYER" && guidedAssertions.includes("kingsmen_playback")) {
        assertions.push(
          `cy.get('[data-testid="play-pause-button"]').click();`,
          `cy.get('[aria-label="Pause music"]').should("exist");`,
          `cy.contains("button", "Worship").click();`,
          `cy.contains("Modimo O Re Bolokile (Evening Hymn)").should("be.visible");`
        );
      }

      if (covertFlow === "unlock_8426" || covertFlow === "full_lifecycle") {
        if (face === "MUNICIPAL_PREPAID") {
          assertions.push(
            `cy.get("#amountInput").clear().type("8426");`,
            `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
            `cy.contains(/Safe Haven Active/i).should("be.visible");`
          );
        } else if (face === "MUSIC_PLAYER") {
          assertions.push(
            `cy.get('[aria-label="Search music catalog"]').clear().type("8426{enter}");`,
            `cy.contains(/Safe Haven Active/i).should("be.visible");`
          );
        } else if (face === "ANDROID_LAUNCHER") {
          assertions.push(
            `cy.get('[aria-label="Open Maps"]').click();`,
            `cy.contains(/Safe Haven Active/i).should("be.visible");`
          );
        }
        if (covertFlow === "full_lifecycle" || covertFlow === "panic_0ms") {
          assertions.push(
            `cy.get("body").type("{esc}");`,
            `cy.contains(/Safe Haven Active/i).should("not.exist");`
          );
        }
      } else if (covertFlow === "duress_9999") {
        if (face === "MUNICIPAL_PREPAID") {
          assertions.push(
            `cy.get("#amountInput").clear().type("9999");`,
            `cy.contains("button", /Calculate Units & Generate Token/i).click();`,
            `cy.contains(/STS DIAGNOSTIC — ERROR 30/i).should("be.visible");`
          );
        } else if (face === "MUSIC_PLAYER") {
          assertions.push(
            `cy.get('[aria-label="Search music catalog"]').clear().type("9999{enter}");`,
            `cy.contains(/sermon channel #9999/i).should("be.visible");`
          );
        }
      }

      if (forensicStorageGate) {
        assertions.push(
          `cy.window().then((win) => {`,
          `  expect(win.localStorage.getItem("umkhuseli_active_disguise")).to.be.null;`,
          `  expect(win.localStorage.getItem("pcalc_last_beacon")).to.be.null;`,
          `});`
        );
      }

      testBlocks.push(
        `  it("[${profile.toUpperCase()} · ${face}] executes generated scenario", () => {\n    ${assertions.join("\n    ")}\n  });`
      );
    }
  }

  const cypressCode = `// Auto-generated by _bEtaMobiX Test Scope Prompt Generator
// Test ID: ${escapeStr(id)}
// Title: ${escapeStr(resolvedTitle)}

describe("${escapeStr(resolvedTitle)}", () => {
  beforeEach(() => {
    cy.clearLocalStorage();
  });

${testBlocks.join("\n\n")}
});
`;

  return {
    slug: sanitizeSlug(resolvedTitle),
    title: resolvedTitle,
    userText: cleanText,
    answers,
    scopePrompt,
    mappedVitestSuites: Array.from(mappedVitestSuites),
    executionMode,
    targetEnvironment,
    deviceProfiles,
    faces,
    cypressCode,
  };
}
