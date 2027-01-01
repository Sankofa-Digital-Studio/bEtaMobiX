# Security Policy

## Supported Versions

| Version | Supported | Runtime Modes |
| :--- | :--- | :--- |
| `1.4.0-rc.1` | Candidate for testing only | Local Host + Vercel Serverless Cloud |
| `1.3.x` | Deployed baseline, support policy pending | Local Host + ADB & Vercel Serverless Cloud |
| `1.2.x` | Yes | Local Host + ADB & Vercel Serverless Cloud |
| `1.1.x` | Security fixes only | Local Host + ADB |
| `< 1.1.0` | No | Unsupported |

## Built-In Security & Survivor-Safety Guardrails

`_bEtaMobiX` audits safety-critical South African PWAs (such as `Umk-Commercial` / *PowerCalc SA*). Accordingly, the studio itself enforces strict guardrails:

1. **Strict Proxy Allowlist (Anti-SSRF):**
   - `/api/emulator/proxy` in `api/index.mjs` only allows HTTPS requests to explicitly allowlisted Sankofa production domains (`umk-commercial.vercel.app`, `senatla-ops-uat.vercel.app`, `nated-computelab.vercel.app`, `sankofa-aplus-mastery.vercel.app`). Localhost/RFC1918 targets are blocked on Vercel serverless functions.
   - `server/index.mjs` allows `localhost`/`127.0.0.1` alongside the allowlisted Sankofa domains strictly for local QA verification.
2. **WebSocket Origin Validation (`server/index.mjs`):**
   - Upgrade handshakes validate `req.headers.origin` against `localhost`, `127.0.0.1`, RFC1918 LAN CIDRs, `.ts.net`, `.trycloudflare.com`, `.ngrok-free.app`, or `BETAMOBIX_PUBLIC_ORIGIN`. Untrusted origins receive HTTP `403`.
3. **Forensic Stealth & Onboarding Isolation:**
   - Candidate manifest verification rejects any leak of sensitive distress terminology (`covert_sos`, `distress_hotline`, `umkhuseli`, `gbv`, `panic_button`).
   - Emulator face switching ensures non-PowerCalc faces (`?face=2` Well of Christ Kingsmen Player and `?face=4` App Launcher) suppress PowerCalc onboarding modals.
4. **Hardened Response Headers:**
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: no-referrer`
   - `X-Frame-Options: SAMEORIGIN` (applied to all routes except `/api/emulator/proxy` which renders inside the studio's device iframe).

## Reporting a Vulnerability

**Do not open a public GitHub issue for security, survivor-safety, or stealth-bypass vulnerabilities.**

Please report vulnerabilities privately via GitHub Security Advisories:

- `https://github.com/Sankofa-Digital-Studio/bEtaMobiX/security/advisories/new`

Include:

- Affected runtime (`Vercel Cloud` or `Local Host`)
- Reproduction steps or proof-of-concept request/payload
- Impact assessment (e.g., SSRF, XSS, WS origin bypass, forensic storage leak)

We acknowledge security reports within 48 hours and aim to ship mitigations within 7 days for critical/high findings.
