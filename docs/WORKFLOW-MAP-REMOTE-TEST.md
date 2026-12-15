# bEtaMobiX workflow map remote test

## Scope and current status

Verify the interactive workflow map on real Android Chrome first. Defer iPhone Safari and iPad Safari until requested. Record each platform separately. Desktop browser resizing and an Android emulator are useful regression checks, but a real-device result requires a session on the named device and browser.

## Set up the test build

1. Record the Git revision for the workflow evidence, any local changes reflected in it, and the SHA-256 of the exact visualization HTML. The map is currently an inline Visualize file outside the repository build. An existing app deployment does not automatically include it.
2. For a private device lab with an existing entitlement, serve the map with the Visualize local renderer on loopback. Route that single test page through the lab's authenticated local-testing connection, then open it in a real Android Chrome session. For an authorized tester on the same private network, a temporary local preview is also an option. Use a map-only preview and close access after the run. [BrowserStack Live](https://www.browserstack.com/docs/live) · [Local Testing](https://www.browserstack.com/docs/local-testing/overview)
3. If a Vercel preview is approved, use the Vercel account identified by the project owner. Check that the `betamobix` project's **Settings → Git** shows `Sankofa-Digital-Studio/bEtaMobiX`, confirm the production branch, and use a dedicated preview branch from a clean revision. Include a standalone render at a test-only path. Confirm the exact preview URL is protected and that the tester can sign in before opening a paid device session. Use the immutable deployment URL and record its commit. [Vercel Git settings](https://vercel.com/docs/project-configuration/git-settings) · [Deployment Protection](https://vercel.com/docs/deployment-protection)

## Run the touch checks

Start with a clean browser session at default zoom. Record the device model, OS, browser version, viewport size, orientation, preview URL and map hash. Confirm the initial detail heading is **Vercel probes**. Tap the stages in the following order so the initial selection is exercised by changing away from it first.

| # | Tap | Expected detail heading |
| --- | --- | --- |
| 1 | Choose app | Choose app |
| 2 | Audit & UAT | Executive Audit & UAT |
| 3 | Test setup | Test setup |
| 4 | Preview | Emulator Workbench |
| 5 | Vercel probes | Vercel probes |
| 6 | Local runner | Local runner |
| 7 | Cloud history | Cloud run history |
| 8 | Device Lab & evidence | Device Lab & capture |
| 9 | Export reports | Export reports |
| 10 | CI checks | CI checks |

For each tap, confirm the expected heading, one visibly selected stage, and the matching gap or review note, verification text and repository evidence. Tap near the edge of a narrow stage button and confirm its neighbour stays unchanged. Tap a connector and swipe across the map to check that neither gesture changes the selection accidentally. Rotate the phone, repeat the ten taps in landscape and check that the state survives rotation. Check portrait and landscape for clipped labels, horizontal scrolling, overlapping controls and details that cannot be reached. If the intended test surface is the inline chat map, repeat the checks there and record it as a separate surface.

## Record and close

Record pass, fail or blocked for each stage and orientation. For failures, retain a screenshot or short clip and include the stage, viewport, expected result, actual result and reproduction steps. Retest any fix on the failing device and repeat all ten taps. Sign off Android Chrome after all stages pass in both orientations and layout checks pass. Keep Apple devices marked deferred. Stop the tunnel or retire the temporary preview after evidence is recorded.
