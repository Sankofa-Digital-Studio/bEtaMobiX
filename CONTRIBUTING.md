# Contributing to `_bEtaMobiX`

Thank you for contributing to `_bEtaMobiX` (**Sankofa Digital Multi-Device PWA QA Studio**).
This project exists to guarantee that South African PWAs meet strict usability, accessibility, stealth, and engineering standards across budget Android, iOS Safari, Tablet, and Desktop environments.

## Core Engineering Principle: NO AUTOPILOT

1. **Multiperspective Verification First:** Every UI or QA rule change should be evaluated against all four target personas:
   - Competitors (industry benchmarks & conversion polish)
   - Tech-Centric User (architecture, DevTools, WebSockets, edge headers)
   - First-Time Tech User (progressive disclosure, clear touch targets, low bandwidth)
   - Highly Volatile Survivor (zero-knowledge storage, onboarding isolation across faces, 0ms panic escape)
2. **Real Execution Only:** Never report checks or audits as passing unless you ran them directly after your final edit.

## Local Development Setup

```powershell
git clone https://github.com/Sankofa-Digital-Studio/bEtaMobiX.git
cd bEtaMobiX
npm install
npm run build
npm start
```

- **Studio Web Console:** `http://127.0.0.1:4170`
- **Vite Dev Server (optional hot reload):** `npm run dev` on port `5174` (proxies `/api` and `/ws` to `:4170`)
- **Serverless Syntax Check:** `node --check api/index.mjs` and `node --check server/index.mjs`

## Hybrid Runtime Architecture (Local vs. Vercel)

`_bEtaMobiX` runs in two complementary modes:

- **Local Host + ADB (`server/index.mjs`):** Spawns local `vitest` and `cypress` suites, connects to physical Android phones via USB/IP `adb`, hosts WebSocket telemetry streams, and proxies local dist builds (`:4174`).
- **Vercel Serverless Cloud (`api/index.mjs`):** Serves static SPA assets from `dist/`, runs real live HTTP/security header/PWA manifest/3-face probes, injects pre-mount face state into allowlisted HTTPS targets via `/api/emulator/proxy`, compiles Custom Test Scope Prompts deterministically, and renders downloadable HTML/MD/JSON reports statelessly via `POST /api/reports/render`.

Keep shared business logic inside `server/{auditData,customTestEngine,reportGenerator}.mjs` so both runtimes remain 100% consistent without duplicating code.

## Extending the Structured Question Bank

The **5–10 Question Clarification Carousel** (`client/src/data/questionBank.ts` and `client/src/components/TestScopeCarouselModal.tsx`) intentionally avoids free-form NLP preprocessing in favor of deterministic inputs:

- Allowed control types: `yes_no`, `true_false`, `single_select`, `multi_check`
- Fixed desktop frame dimensions (`680×560` / responsive mobile fallback) with `Cancel`, `Reset`, `Back`, `Next`, and `Generate Test Scope & Save` actions
- Draft persistence via `localStorage` (`betamobix_scope_wizard_draft_v1`)

When adding new questions, ensure `compileCustomTest` in `server/customTestEngine.mjs` handles the new key safely with sensible defaults.

## Pull Request Process

1. Create a feature branch from `main` (`feat/...`, `fix/...`, `docs/...`).
2. Run `npm run build`, `node --check api/index.mjs`, and `node --check server/index.mjs`.
3. Verify the **Device Emulator** (`?face=1`, `?face=2`, `?face=4`) and **Custom Test Studio** carousel locally.
4. Fill out [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md) completely.
5. Ensure CI checks pass before requesting review.
