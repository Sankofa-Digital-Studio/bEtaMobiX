import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildEvidenceCaptureCypressSpec, collectTestModeEvidence } from "./evidenceEngine.mjs";

// Only Studio owns this runner. Isolate the spec and Cypress's automatic cleanup
// from every existing checkout, prior run and attached device.
export async function runStudioEvidence({ runId, appId, targetUrl, blocks, evidenceStoreDir, execute, log }) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "studio-capture-"));
  const cli = fileURLToPath(new URL("../node_modules/cypress/bin/cypress", import.meta.url));
  try {
    const spec = "cypress/e2e/evidence.cy.js";
    fs.mkdirSync(path.join(project, "cypress/e2e"), {recursive:true});
    const baseUrl = new URL(targetUrl).origin;
    const config = { e2e:{baseUrl,supportFile:false}, video:false, screenshotOnRunFailure:false };
    // Keep the Electron host window taller than either device. Its 720px
    // default silently clips the bottom of a 360×800 or 390×844 capture.
    fs.writeFileSync(path.join(project, "cypress.config.cjs"), `
      const config = ${JSON.stringify(config)};
      config.e2e.setupNodeEvents = (on) => {
        on("before:browser:launch", (browser, launch) => {
          if (browser.name === "electron" && browser.isHeadless) {
            launch.preferences.width = 1400;
            launch.preferences.height = 1200;
          }
          return launch;
        });
      };
      module.exports = config;
    `);
    fs.writeFileSync(path.join(project, spec), buildEvidenceCaptureCypressSpec({runId, appId, blocks}));
    const result = await execute(process.execPath, [cli, "run", "--spec", spec], project, log);
    const gallery = collectTestModeEvidence({
      runId, appId, webPath:project, evidenceStoreDir, cypressPassed:result.exitCode===0,
    });
    return {result,gallery};
  } finally {
    fs.rmSync(project,{recursive:true,force:true});
  }
}
