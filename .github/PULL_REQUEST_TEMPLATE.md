## Summary

<!-- Describe what this PR changes and why. Link any related issues (e.g. Closes #12). -->

## Multiperspective & QA Checklist

- [ ] **Build & Syntax Gate:** `npm run build`, `node --check api/index.mjs`, and `node --check server/index.mjs` pass cleanly.
- [ ] **Hybrid Compatibility:** Changes work in both **Vercel Cloud** (`api/index.mjs`) and **Local Host + ADB** (`server/index.mjs`) modes without duplicating shared domain logic.
- [ ] **3-Face Stealth & Onboarding Isolation:** Verified `?face=1` (PowerCalc SA), `?face=2` (Well of Christ · Kingsmen Player), and `?face=4` (App Launcher) remain isolated.
- [ ] **Multi-Device Coverage:** Verified layouts across Android (`360×800`), iOS Safari (`390×844`), Tablet (`768×1024`), and Desktop (`1280×800`).
- [ ] **Security Guardrails:** Proxy host allowlists, security headers, and WebSocket origin checks remain intact.
- [ ] **Documentation Updated:** Updated `README.md`, `CHANGELOG.md`, or `docs/` if user-facing behavior changed.
