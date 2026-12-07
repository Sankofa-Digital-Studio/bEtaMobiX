# `_bEtaMobiX` System Architecture

## Overview

`_bEtaMobiX` uses a **Hybrid Static + Serverless / Local Host Bridge** architecture so stakeholders can access the studio from any browser worldwide on Vercel while engineering teams can still execute hardware Android ADB, Apple Safari Web Inspector, Vitest, and headless Cypress locally.

```text
+-------------------------------------------------------------------+
|                   React 18 + Vite + Tailwind UI                   |
|  Audit | 3-Face Emulator | Custom Test Studio | Runner | DeviceLab|
+---------------------------------+---------------------------------+
                                  |
             +--------------------+--------------------+
             |                                         |
             v                                         v
+-------------------------+               +-------------------------+
|   Vercel Cloud Mode     |               |    Local Host Mode      |
|     (api/index.mjs)     |               |   (server/index.mjs)    |
+-------------------------+               +-------------------------+
| - Live HTTP & Security  |               | - Spawns Vitest Suites  |
|   Header Probes         |               | - Spawns Cypress E2E    |
| - Manifest Stealth Gate |               | - WebSocket Log Stream  |
| - 3-Face Allowlist Proxy|               | - Android ADB USB/TCP   |
| - Stateless Report POST |               | - Preview Server :4174  |
+------------+------------+               +------------+------------+
             |                                         |
             +--------------------+--------------------+
                                  |
                                  v
            Shared Core Engines (`server/*.mjs`)
   auditData.mjs | customTestEngine.mjs | reportGenerator.mjs
```

## Key Subsystems

1. **Shared Core Engines (`server/`):**
   - `auditData.mjs`: Holds multiperspective KPI baselines, persona critiques, top-2% growth matrix pillars, and UAT matrix criteria.
   - `customTestEngine.mjs`: Deterministically compiles plain-English QA goals + structured carousel answers (`Yes/No`, `True/False`, `Single Select`, `Checkboxes`) into human-readable Scope Prompts and executable Cypress/Vitest plans.
   - `reportGenerator.mjs`: Generates self-contained HTML, Markdown, and JSON executive audit reports.
2. **3-Face Controlled Emulator Proxy (`/api/emulator/proxy`):**
   - Injects `<base href="..." />` and pre-mount face bootstrap state (`?face=1` → `MUNICIPAL_PREPAID`, `?face=2` → `MUSIC_PLAYER`, `?face=4` → `ANDROID_LAUNCHER`) while suppressing PowerCalc onboarding on non-PowerCalc faces.
   - Enforces a strict HTTPS host allowlist in Vercel Cloud mode (`ALLOWED_CLOUD_HOSTS`) to prevent SSRF.
3. **Resilient Cloud State Persistence:**
   - Because Vercel serverless invocations are ephemeral across cold starts, the React client mirrors `customTests` and completed `TestRun` records in `localStorage` and sends the payload on execution (`customTest`) and report rendering (`POST /api/reports/render`).
