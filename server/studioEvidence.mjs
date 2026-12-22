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
    fs.writeFileSync(path.join(project, "cypress.config.cjs"), "module.exports = " + JSON.stringify(config));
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
