# Support & Troubleshooting

Welcome to `_bEtaMobiX` (**Sankofa Digital Multi-Device PWA QA Studio**).

## Quick Help

- **Report a Bug:** Use the [Bug Report template](https://github.com/Sankofa-Digital-Studio/bEtaMobiX/issues/new?template=bug_report.yml).
- **Request a Feature or New Candidate App:** Use the [Feature Request template](https://github.com/Sankofa-Digital-Studio/bEtaMobiX/issues/new?template=feature_request.yml).
- **Report a Security or Stealth Vulnerability:** Follow [SECURITY.md](SECURITY.md) privately — do not post exploits in public issues.

## Common Troubleshooting

### 1. Android USB / Wireless ADB Not Detected on Vercel Cloud
Browsers and serverless Vercel functions cannot directly access your computer's USB ports. Run the studio locally when testing physical hardware:

```powershell
git clone https://github.com/Sankofa-Digital-Studio/bEtaMobiX.git
cd bEtaMobiX
npm install
npm run build
npm start
```

Then open **USB / IP ADB & iOS Lab**:
- Enable **Developer Options → USB Debugging** on Android.
- Connect via USB or run Wireless ADB (`IP:5555`).
- Click **adb reverse** to forward device `tcp:4170` to the studio.

### 2. Apple iOS / iPadOS PWA Testing
On iPhone or iPad Safari:
- Open the QR code shown in **USB / IP ADB & iOS Lab** (works directly with the Vercel URL or LAN IP/Tailscale Funnel URL).
- On the iOS device: **Settings → Safari → Advanced → Web Inspector** to inspect DOM, storage, and service worker caches.

### 3. Global Remote Access to Your Local ADB Runner
To trigger local Cypress/Vitest/ADB runs from anywhere on the internet, bind your local studio behind a zero-trust tunnel:

```powershell
# Tailscale Funnel
tailscale funnel 4170

# Or Cloudflare Quick Tunnel
cloudflared tunnel --url http://127.0.0.1:4170

# Or ngrok
ngrok http 4170
```
