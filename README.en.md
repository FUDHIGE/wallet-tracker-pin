<p align="center"><a href="https://github.com/FUDHIGE/wallet-tracker-pin/releases/tag/v2.8.1"><img src="docs/banner.png" width="100%" alt="Morning Goodnight v2.8.1 · GMGN Extension Toolkit"></a></p>

# Morning Goodnight · GMGN Extension Toolkit v2.8.1

**[Download v2.8.1 for Chrome](https://github.com/FUDHIGE/wallet-tracker-pin/releases/download/v2.8.1/wallet-tracker-pin-v2.8.1.zip)** · [Release notes](https://github.com/FUDHIGE/wallet-tracker-pin/releases/tag/v2.8.1) · [English poster](https://github.com/FUDHIGE/wallet-tracker-pin/releases/download/v2.8.1/GMGN-v2.8.1-English.png) · [Quick start](QUICKSTART.en.txt) · [简体中文](README.md) · [X @H1G3GMGN](https://x.com/H1G3GMGN)

**New in v2.8.1 · Switch to English.** Click the gear in the lower-left corner of the side panel. In the first row, select **Language → English**. [See the setting](docs/language-en.png) · [Wallet Watch guide](Wallet-Watch.en.txt)

New installs follow Chrome. Auto selects Simplified Chinese for a Chinese browser and English otherwise. If you already have settings saved, the interface stays in Chinese until you choose a language. Look for **语言 Language**. Switching languages leaves wallet labels and drafts as written. In English, choose GM for light mode or GN for dark mode.

Use the **free BSC Pump callout assistant** to select a recent trade, preview your draft and confirm a public post or update. Optional AI translation may incur provider fees.

Spot several wallets buying the same token, track individual wallets and pin important trades in Chrome’s side panel. Basic monitoring needs no API. Viewing holdings requires GMGN API credentials.

This independent extension is unaffiliated with GMGN or Pump. It never places trades or requires a wallet private key or seed phrase.

<p align="center">
<a href="docs/pump-en.png"><img src="docs/pump-en.png" width="24%" alt="Pump editor"></a> <a href="docs/popup-light-en.png"><img src="docs/popup-light-en.png" width="24%" alt="Wallet watchlist"></a> <a href="docs/popup-dark-en.png"><img src="docs/popup-dark-en.png" width="24%" alt="Multi-wallet signals"></a> <a href="docs/alerts-en.png"><img src="docs/alerts-en.png" width="24%" alt="Group alerts"></a>
<br><sub>Click a screenshot to enlarge it. All four panels use sample data.</sub>
</p>

## Install or upgrade

Extract the installation ZIP. Open `chrome://extensions`, enable Developer mode and choose **Load unpacked**. Select the folder containing `manifest.json`. Keep it in place.

If upgrading, first back up the current folder. Replace files in that same folder, reload the existing extension and refresh GMGN. Avoid uninstalling or running both versions together. Check your alert rules and notification settings. Exact matches for the previous defaults may migrate to a 15-minute window and a single starter rule.

## Use the panel

Open [GMGN’s wallet tracker](https://gmgn.ai/follow), expand the relevant networks and groups, then click the extension icon. Check the saved wallet counts. Drag navigation icons to reorder them. The upper switch controls the current panel. The bottom switch pauses all monitoring and Pump callouts.

| Panel | What it does |
| --- | --- |
| Pump Callouts | Draft a BSC callout from recorded tokens. Preview, then explicitly confirm to submit a public post or update through the bound Pump tab. |
| Wallet Watch | Add a public address or GMGN wallet URL. Confirm the chain. Click the wallet name to view details. The basic view uses recent trades from the loaded feed. |
| Signals | By default, a second distinct wallet buying the same contract on the same chain within 15 minutes triggers a card. Repeat buys by one wallet count once. Recalculate from locally cached trades after changing filters. |
| Smart Alerts | Set group-specific trade direction, minimum value, highlighting, sound, pinning and desktop notifications. Drag rules to change priority. |

### Optional holdings

Use the GMGN API setup wizard or import a GMGN API Key and matching **GMGN API signing key**. Never enter your on-chain wallet private key or seed phrase. Prefer read-only credentials. The visible panel targets five-second refreshes. Throttling, pagination and browser sleep can increase delays. By default you see the three largest positions by USD value. Choose up to three tokens per wallet to see position value, profit and loss, and percentage return. Transfers may affect filtering, cost and returns.

### Optional Pump and AI features

Follow your own BSC trading wallet on GMGN. Enter its public address in settings and bind your signed-in Pump tab. The Pump home link in settings includes referral code `FUDHIGE`. You can also open [Pump directly](https://pump.fun/). Choose a token from the last 24 hours of recorded activity. You can use your own text without an AI key. Preview the text and image, then check the account, contract and disclosures before confirming. For an existing callout, the assistant posts an update. If the result is unclear, verify it on Pump before retrying. Rebind after closing the tab or restarting the browser.

AI translation is optional. Clicking translate sends the text and style to the provider you choose. Testing sends a sample. Both can incur charges. A custom endpoint must be trusted and allow cross-origin requests.

## Data and permissions

Core monitoring uses the loaded GMGN feed and needs no API credentials. Storage holds preferences, verified lists and watched addresses. Up to 50,000 trades from the past hour may be cached locally. Check saved lists after changing accounts. Alarms expire records, notifications handle background alerts and sidePanel hosts the UI.

Optional permissions cover GMGN OpenAPI, AI providers, and scripting on Pump. The API receives the queried address, network and authentication data. API and AI credentials are encrypted locally with separate unlock sessions of up to eight hours. The Pump integration can submit confirmed content using the current session. The browser session retains drafts.

The source archive includes offline tests and TESTING.md. [MIT license](LICENSE) · [Issues](https://github.com/FUDHIGE/wallet-tracker-pin/issues)
