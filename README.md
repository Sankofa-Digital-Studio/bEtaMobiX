# _bEtaMobiX — Sankofa Digital Multi-Device PWA QA Studio

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)
[![CI Build](https://github.com/Sankofa-Digital-Studio/bEtaMobiX/actions/workflows/ci.yml/badge.svg)](https://github.com/Sankofa-Digital-Studio/bEtaMobiX/actions/workflows/ci.yml)
[![Vercel Production](https://img.shields.io/badge/Vercel-Live%20Studio-000000?logo=vercel)](https://b-eta-mobi-x.vercel.app)
[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](CODE_OF_CONDUCT.md)

`_bEtaMobiX` is a full-stack mobile, tablet, desktop, and PWA testing & executive audit studio built for **Sankofa Digital**. It combines multiperspective UX/security auditing, a 3-face stealth device emulator, a structured Custom Test Studio + Prompt Generator carousel, remote test execution, downloadable HTML/Markdown/JSON audit reports, and physical Android ADB + Apple iOS device bridging.

> **Live Cloud Deployment:** [bEtaMobiX Studio](https://b-eta-mobi-x.vercel.app/)

## Wireless acceptance testing

Start in [Studio](https://b-eta-mobi-x.vercel.app/). Choose an app and select **Start wireless testing**. Studio carries the app and task into [protected UAT](https://b-eta-mobi-x-git-preview-sanfoka-digital.vercel.app/). The protected UAT address follows `preview`. Use [Nova 10 on one phone](/nova10/index.html) for RC6 without an operator. The checklist verifies the supplied test APK hash locally, keeps synthetic results on the phone and exports manual JSON. Only the paired workflow uses the server relay. Production has no wireless session storage.

- **Organiser** · Read the expected result, enter the private operator key and create one invitation per tester. Keep the tab open. After the tester joins, send the request.
- **Tester** · Open the private invitation on a phone or computer. You may need UAT sign-in. Check the app and task before joining. Approve or decline, try the app in a new tab and return to report the outcome. You never need the operator key.
- **Finish** · End the session on either device. Invitations are single-use, sessions last 30 minutes and requests expire after three minutes. A link tap records intent to open the app. A pass is the tester’s report.

Keep invitations and operator keys out of public tickets. Use synthetic data. No screen sharing, device control or USB is required.

Remote Android USB is pending authenticated relay and physical-device acceptance. See [release readiness](docs/REMOTE-WEBUSB-READINESS.md).

---

## Core Workspaces

1. **Executive Audit & Multiperspective Critic Loop:**
   Before/after KPI dashboard measuring Cold-Start Stealth, Zero-Knowledge Hygiene, First-Time Utility Conversion, Duress & 0ms Panic Coherency, WCAG 2.2 AA Accessibility, and QA Coverage across four critical personas (**Competitors**, **Tech-Centric User**, **First-Time Tech User**, and **Highly Volatile Survivor**).
2. **Device Emulator & 3-Face Workbench:**
   Interactive Android (`360×800`), iPhone Safari (`390×844`), Tablet (`768×1024`), and Desktop (`1280×800`) frames with portrait/landscape toggle and controlled pre-mount switching across active candidate faces:
   - **Face 1 (`?face=1`):** PowerCalc SA (Default utility calculator + onboarding)
   - **Face 2 (`?face=2`):** Well of Christ · Kingsmen Player (PowerCalc onboarding isolated/suppressed)
   - **Face 4 (`?face=4`):** App Launcher (SA-contextualized design staged)
3. **Custom Test Studio & 5–10 Question Clarification Carousel:**
   Accepts simple user test descriptions, launches a fixed-dimension structured clarification carousel (`Yes/No`, `True/False`, `Single Select`, `Checkboxes` with Cancel/Reset/Next + `localStorage` draft resume), and deterministically compiles an actionable **Test Scope Prompt** plus executable Cypress & Vitest coverage.
4. **Automated Test Runner (Hybrid Cloud Probe + Local Vitest/Cypress):**
   - **On Vercel Cloud (`api/index.mjs`):** Executes real live HTTP probes verifying homepage viewport/meta, edge security headers, PWA manifest forensic stealth hygiene, and `?face=1/2/4` routing, and renders downloadable HTML/Markdown/JSON reports via `POST /api/reports/render`.
   - **On Local Host (`server/index.mjs`):** Executes full Vitest (`unit`, `api`, `routing`, `a11y`, `security`, `qa`) and multi-device Cypress E2E (`e2e`) suites with WebSocket log streaming.
5. **USB & IP Device Lab (Android ADB + Apple iOS Bridge):**
   Detects USB/Wi-Fi `adb` devices, supports `adb connect <ip>:5555` and `adb reverse tcp:4170 tcp:4170`, guides iOS Safari Web Inspector setup, and generates a scannable QR code for testing from any phone worldwide.
6. **UAT Criteria Matrix:**
   Persona-indexed acceptance matrix mapped directly to automated Vitest & Cypress test files.

---

## Quick Start

### Option A: Use the Live Cloud Studio on Vercel
Open the Vercel deployment directly in any desktop or mobile browser to inspect the Executive Audit, switch faces inside the Device Emulator, build Custom Tests via the Question Carousel, run Cloud Live Probes, and download HTML/Markdown/JSON stakeholder reports.

### Option B: Run Locally (Full Hardware ADB, Vitest & Cypress Runner)

```powershell
git clone https://github.com/Sankofa-Digital-Studio/bEtaMobiX.git
cd bEtaMobiX
npm install
npm run build
npm start
```

Open `http://127.0.0.1:4170` locally or scan the LAN / tunnel QR code shown under **USB / IP ADB & iOS Lab** (supports Tailscale Funnel, Cloudflare Quick Tunnel, or ngrok).

---

## Reproduce the Studio evidence checks

Use Node 22 in an isolated checkout with no phones attached. Use the current lockfile. In the first terminal run

```sh
npm ci
npx cypress install
npm test
npm run build
npm start
```

Wait for http://127.0.0.1:4170 then run the following from the same directory in a second terminal.

```sh
npx cypress run --e2e
npx cypress run --component
node scripts/check-evidence-runner.mjs
```

Stop at the first nonzero exit and retain the failing spec, viewport, timestamp and commit. Stop the local server with Ctrl+C when finished. No Cypress Cloud key or recording flag is needed.

- [Node checks](server/tests) cover the evidence rules, including stale, malformed, missing and ambiguous captures. A failed runner cannot pass on screenshots alone.
- [Studio checks](.github/workflows/cypress.yml) exercise navigation with a stubbed target and component states including consent. They do not establish a hosted learner outcome.
- [The isolated runner](scripts/check-evidence-runner.mjs) uses synthetic loopback content and checks eight captures across 360×800 and 390×844. These are simulated viewports. Record physical Android and iPhone results separately with OS, browser, build, interruption and recovery evidence.

For a review, link both Actions runs for the same commit and record pass, fail or untested for each group. [Issue #6](https://github.com/Sankofa-Digital-Studio/bEtaMobiX/issues/6) tracks the workflow.

## Governance & Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Contributing Guidelines](CONTRIBUTING.md)
- [Security Policy & Responsible Disclosure](SECURITY.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Support & Troubleshooting](SUPPORT.md)
- [Changelog](CHANGELOG.md)
- [MIT License](LICENSE)

## Run the 1.4 review build independently

Use Node 22 and the checked-in lockfile. Run `npm ci`, `npm test`, `npm run build` and `npm start`. Bind HOST to 127.0.0.1 for loopback-only use. GET /api/studio/info should return the manifest version and local-host or vercel-cloud. Verify the cloud build separately on the preview.

Local ComputeLab source tests require a trusted checkout. Set COMPUTELAB_ROOT to its absolute directory before starting Studio and install that checkout's dependencies separately. Without that setting, local checkout tests are unavailable. The synthetic evidence runner and hosted practice handoff work independently. Do not set a workstation path on Vercel.

Keep local server/data backups private. The hosted adapter uses temporary memory and browser storage. Neither Git nor deployments provide a backup of browser profiles. Use the report export controls before clearing site data. The offline shell requires connectivity to restore app data. Reconnect and select Retry.

The review build includes PR #7's evidence checks and main's wireless QA work. For a release, require passing build and Cypress jobs on the same commit, verify the preview version, preserve prior notices and obtain separate approval for production and tagging.
