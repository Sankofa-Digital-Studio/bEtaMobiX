# bEtaMobiX Studio User Manual

This guide takes you from choosing an app to reading your first check result. It also shows where Android and Cypress fit when you are ready to use the host computer’s testing tools.

[Open the local practice session](http://192.168.18.32:4172/?app=senatla-ops-qa&view=home)

## Contents

1. Choose an app
2. Open the preview
3. Inspect a manifest
4. Run checks and read the result
5. Understand an Android setup problem
6. Open Cypress on the host computer

## Choose an app

Open the practice link on the same Wi-Fi as the host computer. Under Choose an app, select SenatlaOps QA and choose Open preview.

![Studio screenshot showing how to choose an app](studio-manual-images/01-choose.png)

**What to look for**

Go straight to checks skips the preview. Use Open preview on your first walkthrough.

## Open the preview

Use Page to preview to pick Operations Home or another registered web page. You can change Screen size to see how the page fits. Choose Continue to checks when you’re ready.

![Studio screenshot showing how to open the preview](studio-manual-images/02-preview.png)

**What to look for**

The preview is the webpage shown inside Studio. Screen size changes the preview. Published website checks use web requests and do not exercise a physical phone.

## Inspect a manifest

Choose Web Manifest if you want to inspect the app’s installation information. If you choose Run checks on the selected page, Studio sends the web page selected in the dropdown to the checks screen.

![Studio screenshot showing how to inspect a manifest](studio-manual-images/03-manifest.png)

**What to look for**

A manifest is an app information file. Check the Page to check address before starting. The address should show the web page you chose.

## Run checks and read the result

Use the suggested settings and choose Run selected checks. Then choose Read the check result or return to the Check result panel above.

![Studio screenshot showing how to run checks and read the result](studio-manual-images/04-result.png)

**What to look for**

Passed means the checks listed for that run passed. Needs attention means something in that check did not meet expectations. Run log gives more detail. Past runs and reports contains earlier attempts. This practice session uses sample website responses.

## Understand an Android setup problem

Android via host ADB is under Advanced check settings. It is intended for a host with the app’s test scripts and tools installed and an authorized Android device connected.

![Studio screenshot showing how to understand an android setup problem](studio-manual-images/05-adb.png)

**What to look for**

Checks couldn’t start means the attempt stopped before a test ran. Read the reason below the heading. Return to Automatic checks (suggested) to try the practice website checks.

## Open Cypress on the host computer

Expand Cypress on the host computer and choose Open Cypress on host. When available, Cypress opens a separate window on the computer running Studio. Choose the browser and the test in that window, then read the result there.

![Studio screenshot showing how to open cypress on the host computer](studio-manual-images/06-cypress.png)

**What to look for**

If Studio says Cypress couldn’t start, read the setup message. Studio’s Check result panel belongs to automated Studio runs. Opening Cypress does not create an automated Studio result.
