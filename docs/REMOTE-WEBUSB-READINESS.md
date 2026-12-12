# Remote Android USB preview readiness

The protected simulator preview passed Playwright checks for one-time pairing, invite replay denial, owner-approved launch, declined capture, a decoded synthetic screenshot visible only to the operator, and revocation. The operator view removed the screenshot and a subsequent command returned HTTP 410. The owner used a desktop viewport and the operator used a 390 × 844 touch viewport.

The capture fix dismisses a handled approval immediately so it cannot be reused while the next request is loading. The handset screenshot read has a deadline, and expired relay commands cannot complete or block a new request.

Use [the Vercel QA deployment record](https://vercel.com/sanfoka-digital/b-eta-mobi-x/2cfBLna31PLqJAHM733k7fDK3eXT) for this simulator result. Physical Android enumeration, debugging authorization, native screenshot capture, and production acceptance are pending.

## Preview setup

Use a protected preview and a synthetic handset fixture only for QA. The relay needs the approved Redis REST endpoint and token as KV_REST_API_URL and KV_REST_API_TOKEN plus a temporary BETAMOBIX_USB_ADMISSION secret. Set BETAMOBIX_USB_ORIGIN to the exact approved origin if it differs from the deployment URL. Keep secrets and captured device data out of Git. Run npm test for the relay authorization and expiry regression.
