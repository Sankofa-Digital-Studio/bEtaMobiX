# bEtaMobiX acceptance through bEtaMobiX

Track remaining work in [issue #9](https://github.com/Sankofa-Digital-Studio/bEtaMobiX/issues/9). The input to this integration is [PR #8](https://github.com/Sankofa-Digital-Studio/bEtaMobiX/pull/8) at `8959a35d966292af7f0d81e6014353a07bb3f99f`. Record the exact deployed integration revision separately before testing.

Integration combines the current main branch’s wireless pairing, registry and audit functionality with the case intake in #8. Keep #7 and the separate Studio 1.4 release candidate under review.

## Verification

Run npm test and npm run build. Verify consent, expiry and mobile handoff. Import two equally titled cases with different IDs. Confirm both survive. Import opposing reports on one ID and verify that editing is blocked and both variants survive export.

## Evidence and status

Open bEtaMobiX Custom Test Studio and use Import test cases at `/intake/index.html`. Use a current, repository-qualified manifest. Keep CI reports and the 24-case acceptance plan in separate sessions. The project runners execute automated checks. Studio imports their reports locally.

Use an authorized wireless Studio session on the phone. Record case ID, source, tested SHA, route, device model, browser and OS version, UTC time, outcome and redacted evidence. Never include secrets or private records. Leave unperformed checks pending. Export with filters cleared before switching sessions or closing the browser.

Physical acceptance remains open. A passing build does not establish release readiness.
