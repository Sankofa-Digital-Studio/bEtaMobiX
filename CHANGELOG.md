# Changelog

All notable changes to `_bEtaMobiX` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.4.0-rc.1] - Candidate for review

### Changed
- Validate screenshot pairs for the current run and reject failed runs, malformed images and missing or ambiguous captures.
- Restrict screenshot evidence to the local emulated runner. Unsupported cloud and hardware requests return HTTP 422.
- Exercise ComputeLab handoffs in simulated viewports and test consent and status components.
- Read the Studio version from package.json in both the local and cloud adapters.

## [1.3.0] - 2026-12-24

Deployment record (SAST) for [170a1964](https://github.com/Sankofa-Digital-Studio/bEtaMobiX/commit/170a1964a7ba1d73cea328a6f17ec05aa15e683f).
The deployed code reports 1.3.0. No corresponding Git tag or GitHub Release was found on 24 December 2026.

### Added
- Guided wireless tests with app-specific instructions, private invitations and a protected UAT workspace.

### Changed
- Studio now guides users to previews and results, shows request progress and limits repeated submissions. The mobile menu opens on the right and the floating return button fades after two seconds.
- Added 15 Senatla acceptance criteria and supporting checks.
- App review now explains the before and after averages and lets readers expand individual findings.
- Mobile report buttons have more space between them. Each Studio page includes a Back to top button.

## [1.2.0] - 2026-12-07

### Added
- **Vercel Serverless API (`api/index.mjs` & `vercel.json`):** Added full hybrid serverless backend executing real Cloud Live Probes (HTML/viewport checks, edge security headers, PWA manifest forensic stealth verification, and 3-face routing checks) with stateless report rendering (`POST /api/reports/render`).
- **Cloud Persistence & Fallback:** Updated `App.tsx`, `CustomTestStudioView.tsx`, `TestRunnerView.tsx`, `EmulatorWorkbenchView.tsx`, and `DeviceLabView.tsx` to detect `runtimeMode === "vercel-cloud"`, persist custom tests and runs in `localStorage`, and export HTML/MD/JSON reports across cold starts.
- **GitHub Community Standards & CI:** Added MIT `LICENSE`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, `SUPPORT.md`, structured YAML issue forms, PR template, architecture docs, and GitHub Actions build CI.

## [1.1.0] - 2026-12-07

### Added
- **Custom Test Studio & Scope Prompt Generator:** Deterministic compiler (`server/customTestEngine.mjs`) converting plain-English QA goals into actionable verification contracts and executable Cypress/Vitest specs.
- **5–10 Question Clarification Carousel (`TestScopeCarouselModal.tsx`):** Fixed-dimension (`680×560`) structured wizard (`Yes/No`, `True/False`, `Single Select`, `Checkboxes`) with Cancel, Reset, Back, Next, and `localStorage` draft resume.
- **3-Face Emulator Isolation:** Fixed `?face=1` (PowerCalc SA), `?face=2` (Well of Christ · Kingsmen Player), and `?face=4` (App Launcher) switching with PowerCalc onboarding strictly isolated to `?face=1`.

## [1.0.0] - 2026-12-07

### Added
- Initial release of `_bEtaMobiX` Studio with Executive Audit & Multiperspective Critic Loop, Multi-Device Emulator Workbench, Remote Automated Test Runner (`vitest` + `cypress` with WebSocket telemetry), HTML/Markdown/JSON audit report exports, and USB/IP Android ADB + Apple iOS Lab.
