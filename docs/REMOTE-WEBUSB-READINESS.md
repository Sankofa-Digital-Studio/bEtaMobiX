# bEtaMobiX remote WebUSB release readiness

10 December 2026 · Release hold

## Verified state

| Check | Result |
| --- | --- |
| GitHub branches | Only dev, preview and main exist. Main is cc998d1684d832a8dc2e9f8968c4d7f1d8d1218a. Dev and preview are both 0bff5873470e578a5c8d725e208a3cb5f4db6d73. No feature branches are available to merge or prune. |
| Checkout | Remote WebUSB and additional reporting and app registry changes are uncommitted. Existing work must be reviewed by scope before it enters a release. |
| Hosted application | The owner supplied Vercel project prj_BmqyKMQA1qyk8zaxSq4eSZYjsDhw and dashboard vercel.com/sankofa-digital/b-eta-mobi-x. The corrected production hostname b-eta-mobi-x.vercel.app returned HTTP 200 for /, /api/studio/info and /api/apps. Studio reports vercel-cloud. GET /api/remote-devices returned 404 and GET /ws returned the HTML app shell. The earlier checks targeted the legacy hostname. |
| Tests | The current checkout passed three Node tests, TypeScript checking and the production Vite build. Existing tests cover registry, report output and shared app routes. They do not pair a physical device or verify remote command authorization. |
| Browser evidence | A physical USB pairing and disconnect test was unavailable. No production WebUSB acceptance or accessibility conformance is claimed. |

## Three-pass review

1. **Feature path.** Device Lab offers a browser-mediated Android USB connection. The current client opens the WebSocket only in the local runtime. The Vercel adapter has no relay dispatcher and the site rewrite lacks a socket endpoint. Therefore a remote user cannot complete the hosted register → launch → capture sequence with this configuration.
2. **Adversarial review.** An approved USB browser chooser authenticates a local hardware connection. Operator authorization is a separate step. The current local relay lacks server-side operator checks on remote list and command routes, does not verify that command results come from the owning socket, and exposes evidence through a shared route. Origin matching alone is insufficient. A connection can also be shown as successful without relay acknowledgement.
3. **Release decision.** Use an authenticated, explicitly paired handset and operator session with expiration and revocation. Bind handles, results and evidence to that session. Use a gateway that routes both parties to authenticated shared state and handles reconnects. A socket upgrade or HTTP 200 alone does not establish readiness.

## Priority repairs and acceptance

| Priority | Repair | Acceptance evidence |
| --- | --- | --- |
| Blocker | Make authorized handset pairing and operator permission separate. Require explicit user consent for remote sharing and restrict commands and evidence access to the paired session. Keep hardware identifiers out of broad device listings. | Unpaired and expired sessions are denied. A different session cannot attach, control, unregister or see results. The handset owner can revoke access immediately. |
| Blocker | Choose the authorized HTTPS host and connect the browser to its supported WebSocket endpoint. Plan for disconnected clients, different instances and function duration. | Verified upgrade, independent handset/operator browsers, connection re-establishment, one session after reconnect and no stale results. |
| High | Surface unavailable, waiting for USB consent, waiting for registration, ready and disconnected. Give each state one primary action, a text status and a keyboard-visible focus state. On browsers without WebUSB give a clear fallback. | Keyboard-only path, text feedback independent of colour, announced connection changes, and no enabled remote command before relay acknowledgement. |
| High | Reject stale and oversized results, apply bounded cancellation and command timeouts, and store screenshots only under authorized short-lived access. Keep action and output provenance attached to the run. | Unplug during operation, stale acknowledgement, failed launch, oversized image and expired evidence. Each remains a failure or pending result in the run record. |
| High | Split server build health from feature readiness. Run permission regressions in CI for all existing release branches and a hosted smoke check before moving them. | GitHub checks and preview are green, production root and API probes respond, and a consenting operator completes launch, capture and revoke on a supported Android handset. |

## Release order

1. Review scope and preserve existing uncommitted work. Separate unrelated candidate changes from relay fixes.
2. Verify the current Vercel owner and project. Confirm the app health probe and a hosted test of pairing and revocation.
3. Advance only existing branches with fast-forward updates once the candidate and preview checks pass. Confirm dev, preview and main resolve to the same full SHA. Preserve the previous production deployment as rollback.
4. Verify the production alias and deployment revision. Exercise the handset flow again and record date, browser, runtime and the expected failures. Delete only merged feature refs if any are present at that point.

## Platform references

- [Chrome WebUSB permissions and user gesture](https://developer.chrome.com/docs/capabilities/usb)
- [MDN on WebUSB availability](https://developer.mozilla.org/en-US/docs/Web/API/WebUSB_API)
- [Vercel Functions WebSocket support and instance lifetime](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections)

## Replacement relay candidate

The Device Lab uses two browser sessions over HTTPS. The handset owner enters a team-issued admission key, authorizes WebUSB in Chrome or Edge and shares an expiring one-time pairing code privately. The operator uses the code once. The owner approves each app launch or screenshot and can revoke the session from the same screen. Launch requests accept registered HTTPS app IDs. Screenshots are limited in size and returned only to the paired operator. Browser session credentials stay in memory. Session and screenshot state expire after ten minutes.

Set BETAMOBIX_USB_ORIGIN to the exact approved Studio origin for each deployment environment. Supply BETAMOBIX_USB_ADMISSION as a high-entropy team secret, and KV_REST_API_URL and KV_REST_API_TOKEN from the team's approved Redis REST store. The relay fails closed when these values are absent. The status endpoint reports configuration availability. A successful status check does not prove Redis connectivity or handset readiness.

### Acceptance sequence

1. From an approved preview origin, open Device Lab in two separate browser profiles. Connect a consented Android handset with USB debugging and accept its Android RSA prompt. Start sharing and join as the operator. Verify that the invitation cannot be reused.
2. Request a launch of the selected registered app. Verify that the phone stays on its current screen until the owner approves, the intended app URL opens, and the operator sees success.
3. Request a screenshot while the handset shows synthetic test data. Verify pre-approval there is no screenshot, and after approval the intended screenshot appears only to the operator.
4. Revoke from the handset browser. Verify that subsequent requests fail and any operator screenshot is removed from the app view. Then repeat the test with USB unplugged while a request is pending. A screenshot already viewed or saved by an operator cannot be recalled.
5. Verify cloud root, Studio API, app registry, configured relay and GitHub Actions before advancing all existing release refs. After release, repeat the checks against the enrolled production origin and verify its deployment revision.

The local regression uses an in-process store double. ADB listed an authorized Android handset. That is device detection only. The production account currently visible to the CLI does not include the sankofa-digital team. Live WebUSB authorization, approved storage and production acceptance are still pending.


### Software-only verification

The automated check uses two independent relay HTTP servers backed by the same in-process storage double. It uses the registered Umk Commercial app ID as the launch target and a synthetic PNG as capture evidence. It verifies one-time pairing, role separation, one winning concurrent command, rejection of completion after a decline, screenshot access limited to the operator, and rejection of pending and new work after revocation. This check is suitable for software acceptance without a personal handset. Browser USB enumeration, Android authorization and driver compatibility still require a dedicated bench device or equivalent hardware lab.

Promote the verified software to a private preview once project access and approved storage are available. Use the preview to repeat the relay checks before deciding on production exposure. Keep the physical compatibility result visible as a separate release criterion.

