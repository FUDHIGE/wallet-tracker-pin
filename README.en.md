<p align="center">
  <img src="icon128.png" width="96" alt="猫宁古耐 · GMGN扩展工具箱">
</p>

<h1 align="center">猫宁古耐 · GMGN扩展工具箱</h1>

<p align="center">
  <b>Per-group wallet trade alerts</b> for GMGN's wallet tracker · Chrome extension<br>
  <sub>⚠️ Unofficial. Not affiliated with or endorsed by GMGN.</sub>
</p>

<p align="center">
  <a href="README.md">简体中文</a> | <b>English</b>
</p>

<p align="center">
  <a href="../../releases/latest"><img src="https://img.shields.io/github/v/release/FUDHIGE/wallet-tracker-pin?label=download&color=2ea043" alt="Download"></a>
  <img src="https://img.shields.io/badge/Chrome-MV3-4285F4?logo=googlechrome&logoColor=white" alt="Chrome MV3">
  <img src="https://img.shields.io/badge/macOS%20%7C%20Windows-supported-555" alt="macOS | Windows">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT"></a>
</p>

---

**v2.6.1-rc.1 (pre-release)** · Formerly WALLET TRACKER PIN · [Quick start](QUICKSTART.en.txt)

Upgrading from v2.5.6? Back up the existing folder and copy the new files into the same location. Reload the extension, refresh GMGN and manually turn on 共振面板. Fresh installs enable it by default.

This candidate syncs the tested local 2.5.6.21 dev build: verified local rosters and in-app resonance-card navigation, with the Windows manual SOL backup removed. See [CHANGELOG](CHANGELOG.md).

On GMGN's **Wallet Tracking** page, get alerts for wallet trades based on the **groups** you've built. Each group has its own neon colour, sound, pinning, popup style and background notification. Your top traders jump out the moment they buy, and noisy groups fade into the background.

<p align="center">
  <img src="docs/alerts.png" width="900" alt="On-page alerts: top banner, top-right panel and pinned rows">
</p>

> **Runs entirely locally.** No network requests, no API key, no private keys, no wallet access. It only reads what the GMGN page already shows.

> **Note:** the extension's interface is currently in **Chinese only**. This README gives the Chinese label next to each English description (e.g. **Source（来源）**) so you can find every setting.

## Contents

- [Features](#features)
- [Download](#download)
- [Install](#install)
- [Quick start](#quick-start)
- [Settings panel](#settings-panel)
- [How alerts work](#how-alerts-work)
- [Updating](#updating)
- [FAQ](#faq)
- [Privacy & permissions](#privacy--permissions)
- [For developers](#for-developers)
- [License](#license)

## Features

| | |
|---|---|
| 🎯 **Group-based alerts** | Pick a tracking group you already created on GMGN, or paste your own address list |
| 🌈 **Per-group styling** | 8 neon colours, 14 sounds, pinning, popup position, duration, minimum USD and background notifications, all set per group |
| 📌 **Pinning** | Copies important trades to the top of the list with a coloured border and group tag, so new trades don't push them away |
| 🧩 **Message merging** | When a group fires many trades at once, trades on the same token merge into one line; up to 3 lines show and the rest fold |
| 🔔 **Multi-buyer alerts** | Group distinct buyers by chain and contract. Adjust the time window, minimum amount, sound and buyer count. |
| ⛓️ **EVM / SOL tags** | Groups are tagged EVM or SOL from their wallet addresses, so they're easy to tell apart with multiple chains selected |
| 🏷️ **Shows your remarks** | Wallet names in popups and notifications use the remarks you wrote on GMGN (SOL and EVM); the short address appears only when there is none |
| 🔀 **Overlap handling** | A wallet in several groups alerts only once, by priority, and the overlap is shown |
| 🌗 **Light / dark** | Both the settings panel and the on-page popups; can follow the GMGN page automatically |
| 🗂️ **Side panel** | Pin the settings to Chrome's side panel and adjust while you trade |

## Download

Download this candidate from the **[v2.6.1-rc.1 pre-release page](../../releases/tag/v2.6.1-rc.1)**. The latest-release link below continues to point to the stable release.

Go to the **[Releases page](../../releases/latest)** and download the latest `wallet-tracker-pin-vX.Y.Z.zip`.

> Don't use the green **Code → Download ZIP** button on the repo page. That's the source archive with test and tool files; it works, but the Releases zip is cleaner.

## Install

Works with Chrome 116+ on **macOS and Windows**. Other Chromium browsers (Edge, Brave) should work too but haven't each been tested.

1. **Unzip** the download to get a `wallet-tracker-pin` folder. Keep it somewhere permanent, such as Documents.
   > ⚠️ Don't delete or move the folder afterwards: Chrome runs the extension directly from it.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `wallet-tracker-pin` folder.
5. Click the puzzle icon 🧩 in the toolbar and pin 📌 猫宁古耐 · GMGN扩展工具箱 so the crocodile-eye icon stays visible.

**About "Unpacked extension" and the developer-mode warning:** Chrome labels every extension installed this way as unpacked, and may show a "Disable developer mode extensions" prompt at startup. Just dismiss it. **Don't** turn developer mode off, or the extension will be disabled.

## Quick start

1. **Create groups on GMGN:** open Track → Wallet Tracking and add wallets to groups, for example "Pros" and "Scrapers".
2. **Open the tracking page** and click the crocodile-eye icon. When the status bar shows "N 个分组 · 提醒 N 个钱包" (N groups · alerting N wallets), the groups have been read.
3. **Set up alert groups.** Two come preset:
   - **高手 (Pros):** neon orange, buys only, pinned, top banner, chime sound, background notifications.
   - **刮刀 (Scrapers):** neon green, faded in the list, no popup, no sound, no pinning.

   In each group, choose the matching GMGN group under **Source（来源）**. If you don't have groups with those names, pick your own or delete them.
4. **Click the page once:** Chrome only allows sound after you've interacted with the page, so click anywhere on the tracking page after opening it.
5. Every change **takes effect immediately**; no reload needed.

## Settings panel

<p align="center">
  <img src="docs/popup-dark.png" width="320" alt="Settings panel, dark">
  &nbsp;&nbsp;
  <img src="docs/popup-light.png" width="320" alt="Settings panel, light">
</p>

### Header

| Control | What it does |
|---|---|
| **Theme（夜间 / 白天 / 跟随）** | Dark / light / auto. In auto, on-page popups match the GMGN page's brightness |
| **Side panel（侧边栏）** | Pins the settings panel to Chrome's side panel |
| **Enable（启用）** | Master switch; turning it off pauses every alert |
| **Volume（音量）** | One volume for all sounds |
| **Status bar** | Shows the chains selected on GMGN (EVM / SOL), how many groups were read and how many wallets are being alerted |
| **Diagnostics（诊断）** | Details for when groups can't be read; include a screenshot when reporting a problem |

### Alert groups (set per group)

Click **＋ Add alert group（添加提醒组）** to create as many as you like. Click a group's header to expand or collapse it. Hovering the header shows ▲ ▼ (reorder) and delete; delete needs two clicks to confirm.

| Setting | Description |
|---|---|
| **Source（来源）** | The dropdown lists the GMGN groups on the page with their wallet counts, split into EVM and SOL. Or choose **Custom list（自定义名单）** and paste addresses, one per line, optionally followed by a label, e.g. `0xabc...123 Alice` |
| **Colour（颜色）** | 8 neon colours: orange, green, pink, yellow, cyan, purple, red, blue |
| **Trigger（触发）** | Buys only / sells only / both |
| **List row（列表行）** | In GMGN's list, this group's trades are **tinted（染色）** (group-colour background and left border), **faded（淡化）** (greyed out, good for scrapers) or left unchanged |
| **Popup（弹出）** | **Top（顶部）**: a banner panel at the top centre; **Top-right（右上）**: a panel in the top-right corner; **None（不弹）** |
| **Pin（置顶）** | Copies the trade to the top of the list with a coloured border and group tag |
| **Duration（持续）** | How long pins and popups stay, 1–60 seconds; hovering a panel pauses the timer |
| **Minimum USD（最低金额）** | Trades below this USD value don't alert |
| **Sound（提示音）** | 14 synthesised sounds, ▶ to preview (ding, rising two-tone, chime, water drop, wood block, coin, marimba, glass, sweep, radar, harp, bubble, tick, urgent triple), or mute |
| **Background notification（后台通知）** | Shows a macOS / Windows system notification when the GMGN tab isn't in front |

A collapsed group shows a one-line summary under its name, e.g. "买卖 · 右上弹出 · 置顶 15 秒 · 金币 · 后台通知" (both sides · top-right popup · pinned 15 s · coin · background notification).

## How alerts work

### Merging within a group

Each group has **one** popup panel:

- Trades on the same token merge into one line: wallet names stack, USD amounts add up and a people count is shown.
- Different tokens get their own lines; up to 3 lines show and the rest fold into "+N".
- The panel header shows the group's running alert count.
- Each line expires on its own timer; hovering the panel pauses all of them.
- A group plays at most one sound per 0.7 seconds; background notifications within 1.5 seconds are combined into one.
- Pins work the same way: only the newest pin is kept per group, token and side.

### Multi-buyer alerts

Open [GMGN Wallet Tracking](https://gmgn.ai/follow) and load the trade feed. By default, two distinct wallets buying the same contract on the same chain within one minute trigger a card. Each wallet counts once, even across groups. A buyer who has since closed still counts within the window. Each row shows the latest trade amount.

Use the gear to adjust the filters and sound. 保存并回溯 recalculates cards from available local trades without replaying sounds. Ordinary card clicks use GMGN in-app routing without requiring an original trade row. A RouterContext fallback and readiness queue handle unavailable global entries. Modifier and middle clicks keep browser behavior. Windows chain selection remains available in Diagnostics.

### Opening / closing a position

The popup shows the trade direction. Hover over the row to see whether GMGN marked the latest trade as 建仓 (open) or 清仓 (close).

### Wallet alerts and local lists

Click 收起 to show group count, wallets matched by enabled alert rules and wallets saved locally in one row. Click 展开 for sources, diagnostics and management. The popup and side panel remember the same layout. Alerts, resonance and automatic saving keep running while collapsed.

Visit 追踪 and expand your SOL and BSC groups. The panel lists live and saved counts separately. The green check shows how many wallets are stored locally. Click 核对并保存 to check and save again. The panel reads back the write timestamps before showing success. If only one list is saved, the confirmation names it. When only BSC can be verified, the panel labels the BSC list separately and shows any unverified EVM count. A BSC-only snapshot cannot replace a full EVM list. By default the active tracker page saves verified SOL and EVM lists separately in extension-local storage, including addresses, group IDs and names, available labels and timestamps. Open 本机钱包名单 → 管理 to check the counts and times. Lists survive restarts under the same extension ID. Pausing retains them. Clearing removes both and disables automatic saving. Incognito windows skip this feature.

When a whole list is absent and live group IDs match, the extension can use saved members for alerts and resonance. Partial live lists are never merged with old members. Revisit the tracker after edits. Group IDs cannot prove account identity. Before switching accounts, pause the extension and clear both local lists. Keep the GMGN tracker feed loaded for live trades.

### SOL session roster

When the token page has no SOL members, a verified roster from the same browser session can be reused if the group scope matches. After 15 minutes the extension keeps matching and prompts you to recheck. Click 重新核对 SOL after edits to avoid stale alerts. Pause the extension before switching accounts.

### EVM / SOL tags

The chain is inferred from the wallet addresses in each group: addresses starting with `0x` are tagged **EVM** (BSC, ETH, Base, etc.), others **SOL**, and groups with both are tagged **EVM+SOL**.

- The Source dropdown is split into EVM and SOL sections, and each group card shows its tag.
- Tags for the chain type not currently selected on GMGN are greyed out.

> Logged-in GMGN users can select several chains at once, but the URL only carries one, so the extension goes by wallet addresses rather than the URL.

### Where wallet names come from

Names in popups, pinned rows and system notifications are taken from the first of these that has one:

1. The name after the address in a Custom list;
2. Your GMGN **remark** (备注) — there is one remark table for SOL and one for EVM, and the extension reads both whole while scanning the page;
3. The name shown on the trade row;
4. A name carried in the trade data (e.g. a Twitter name);
5. The name in the group data;
6. Otherwise, the short address.

### A wallet in more than one group

- It alerts by the group **higher in the list**, so there are no duplicate popups or sounds. Reorder groups with ▲ ▼.
- Lower groups show "**N 个重叠**" (N overlapping); hover it to see which wallets and which group they went to. The expanded card explains it too.
- The wallet count on each card only includes wallets that actually alert through that group.

### Guarding against false alerts

- Trades older than **30 seconds** don't alert.
- For the first **2.5 seconds** after the page opens, trades are only recorded, so a reload doesn't fire alerts for everything already in the list.
- When you change group members on GMGN, the list updates automatically; reload the page if it doesn't.

## Updating

1. Download the new zip from [Releases](../../releases/latest).
2. Back up your folder, unzip the download and **overwrite** your existing `wallet-tracker-pin` folder.
3. On `chrome://extensions`, click the reload ↻ button on the extension's card.
4. Reload the GMGN page.

Your settings and alert groups are kept. When upgrading from very old versions, the old "pros group / scrapers group / manual list" settings are converted to alert groups automatically.

## FAQ

<details>
<summary><b>My groups don't appear in the Source dropdown</b></summary>

Open GMGN's Track → Wallet Tracking page first; the extension can only read groups there. If they still don't appear, reload the page. If that doesn't help, open **Diagnostics（诊断）** and include a screenshot when reporting.
</details>

<details>
<summary><b>No sound</b></summary>

- Chrome only allows sound after you interact with the page: click anywhere on the GMGN page.
- Check the **Volume（音量）** slider and that the group's sound isn't set to mute（静音）.
- Check your system volume and that the Chrome tab isn't muted (right-click the tab).
</details>

<details>
<summary><b>No system notifications</b></summary>

- Background notifications only appear when the GMGN tab is **not in front**.
- **macOS:** System Settings → Notifications → Google Chrome → allow notifications.
- **Windows:** Settings → System → Notifications → allow Google Chrome, and check that Focus Assist / Do Not Disturb is off.
</details>

<details>
<summary><b>The EVM / SOL tag on a group is wrong</b></summary>

Tags are inferred from the wallet addresses in the group. Empty groups have no tag. Opening the GMGN tracking page corrects tags automatically.
</details>

<details>
<summary><b>It stopped working after a GMGN update</b></summary>

The extension reads GMGN's internal page data, so a major GMGN redesign may require an update. When it breaks, it simply stops alerting; the GMGN page itself is unaffected. Please report it in [Issues](../../issues), ideally with a Diagnostics screenshot.
</details>

<details>
<summary><b>Popups show an address instead of my remark</b></summary>

- Check you are on the latest version (the version on the card in `chrome://extensions`), then reload the GMGN page.
- Open **Diagnostics（诊断）** and look at "读到备注 N 条" (remarks read) and "备注表 N 张 / N 条" (remark tables / entries). Zero usually means no trade rows are on the page yet; they are read once a trade appears.
- The "最近一条提醒" (last alert) line says where that name came from (remark / trade row / group / address). Include a screenshot when reporting.
</details>

<details>
<summary><b>Does it work on Windows?</b></summary>

Yes, with the same install steps as on Mac. Chrome on Windows may show the developer-mode prompt more often; just dismiss it.
</details>

## Privacy & permissions

The extension runs **entirely locally**. It sends no data to any server and contains no analytics or tracking.

| Permission | Why |
|---|---|
| `storage` | Saves settings, session data and verified local SOL/EVM rosters |
| `alarms` | Schedules cleanup of expired trades and temporary display names |
| `notifications` | Shows system notifications when the page is in the background |
| `sidePanel` | Lets the settings panel live in Chrome's side panel |
| Access to `gmgn.ai` | Reads the trades and groups shown on the tracking page and adds pins, popups and colours |

It never reads private keys, seed phrases or cookies, never makes transactions, and doesn't need a GMGN API key.

Up to 50,000 trades from the last hour, including wallet and token addresses, can be cached locally across tabs in one browser profile. Hiding the panel may still allow recording. Pause the extension to stop capture. Verified SOL/EVM local rosters persist in extension-local storage. Clear these rosters before changing accounts. Old manual backups are retained only for rollback and are not used by this version.

## For developers

<details>
<summary>File layout</summary>

| File | Purpose |
|---|---|
| `manifest.json` | Chrome MV3 manifest |
| `config.js` | Settings format, defaults and migration from old versions |
| `roster.js` / `roster-worker.js` / `roster-ui.js` | Verified local rosters and management |
| `token-navigation.js` | In-app resonance navigation and readiness queue |
| `reader.js` | Reads page groups and trades |
| `bridge.js` / `pin.js` | Matches wallets and handles alerts and status in the isolated world |
| `resonance.js` / `monitor.js` / `resonance-settings.js` | Buyer aggregation, cards and panel preferences |
| `win-tracking.js` | Windows tracking selection and same-path tab detection |
| `history-db.js` / `remark-session.js` | Local history and temporary display names |
| `sounds.js` | 14 WebAudio-synthesised sounds |
| `background.js` | Sends system notifications |
| `popup.html` / `popup.js` | Settings panel (also used as the side panel) |
| `tools/find-remark.js` | Troubleshooting: run it in the Console on a GMGN page to find where a wallet's data (such as its remark) is stored |
| `tools/make-icons.py` | Generates every icon size from one image: `python3 tools/make-icons.py path/to/image` |
| `test/harness.html` | Offline fixtures and integration tests; see TESTING.md. |

</details>

After changing code, click reload ↻ on the extension's card in `chrome://extensions`, then reload the GMGN page. Issues and pull requests are welcome.

## License

[MIT](LICENSE) © FUDHIGE

This extension is not affiliated with GMGN. It is provided as is; use at your own risk. It only provides alerts and is not investment advice.
