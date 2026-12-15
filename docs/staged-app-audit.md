# Staged App Audit and Cypress Results

12 December 2026 · bEtaMobiX Studio

## Cypress on Windows

Cypress 15.21.2 verified under the Windows host account using the existing binary. Studio returned HTTP 200 to its desktop launch request. A visible desktop window was not confirmed. The existing spec was run separately through the Cypress CLI.

SenatlaOps UAT — landing-navigation.cy.js reported 0 passed and 3 failed. Every case stopped at cy.visit('/landing') because the connection timed out before page assertions ran.

Local SenatlaOps Angular app — the same spec reported 0 passed and 3 failed. One case timed out waiting for the page load event. Two reached the selector assertion and could not find .cornerstone-loader. The binary ran the spec. The landing workflow remains unverified.

## Sankofa ComputeLab

Public browser audit completed. All eight registered views displayed the corresponding active panel in a fresh desktop Edge context. The overview had no horizontal overflow at 390 px and no page errors were recorded in the route sample.

Manifest, service worker and health endpoint each returned HTTP 200. The health response reported ok:true. The manifest declared standalone display and two icons.

The desktop overview response included HSTS. CSP, X-Content-Type-Options, Referrer-Policy and X-Frame-Options were absent on that sampled response. This is a header inventory.

Keep the release gate open for synthetic learner progress and resume, N5 assessment and recovery, attachment export, isolated lecturer feedback and actual handset notification checks.

## Bridge5 NQF System Pilot

Public and protected preview audit attempted. The public home timed out in Edge. A read-only request returned HTTP 200 for /manifest.json and /sw.js. The default /manifest.webmanifest path returned 404. The public /api/health check returned 404 in Edge and timed out in a separate host request.

Vercel reported production f9e4055 (dpl_2wSm4eA3yYno4meRd1Gr4Si93px4) and preview 85e2a0a (dpl_3yiRfmDp3oUHJijadHaWWVRHfhsQ) as READY. The preview health URL returned a redirect. Runtime health and authenticated learner progress still require an authorized synthetic learner session and a reachable preview database.

## Audit decision

Both staged apps were reviewed. ComputeLab completed public browser checks. Bridge5 remains blocked at hosted access and health verification. Keep both Studio registry entries staged pending the outstanding acceptance evidence.

## Evidence

[Browser evidence JSON](staged-app-audit-evidence.json)
