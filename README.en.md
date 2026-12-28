<picture>
  <source media="(prefers-color-scheme: dark)" srcset="circle/inn-night.png">
  <img src="circle/inn-day.png" width="100%" alt="A traveler approaches a lantern-lit inn in the rain">
</picture>

# Morning Goodnight · GMGN Extension Toolkit V2.9.0

**Keep the chart open while your group talks.** When someone drops a contract address into chat, see the token beside GMGN, open its chart and follow the discussion. Check who spotted it first and who had already bought when they posted.

**[Download for Chrome](https://github.com/FUDHIGE/wallet-tracker-pin/releases/download/v2.9.0/wallet-tracker-pin-v2.9.0.zip)** · [Release notes](https://github.com/FUDHIGE/wallet-tracker-pin/releases/tag/v2.9.0) · [简体中文](README.md) · [X @H1G3GMGN](https://x.com/H1G3GMGN)

> **Upgrading from v2.8.1? [Export your settings first](tools/legacy-export/README.md).** The extension ID changes. Leave your old installation and folder intact until you have exported your alerts and watchlist.

## Groups · From a pasted address to a live discussion

A contract posted in WeChat or Telegram often means waiting for a bot or copying the address into another tab. In Groups, the message itself opens the right market. The screenshots use sample data in a group called 中途客栈. Many group controls are in Chinese, so the steps below include their on-screen labels.

<table>
<tr>
<td width="50%" valign="top">
<h3>01　Which token is this?</h3>
<p>Paste a contract address (CA), check the network and preview, then press Enter. The card shows the ticker, quote asset, chain and market cap. Select the token name to open GMGN or 讨论 to join the conversation.</p>
<img src="docs/inn-chat.png" width="100%" alt="七号 shares a token. Two minutes later Blue posts the first verified Call.">
</td>
<td width="50%" valign="top">
<h3>02　Catch up on just one token</h3>
<p>Choose the coin icon (按币观看). Messages are grouped by chain and contract, keeping tokens with the same ticker separate. Filter for unread threads and click the latest message at the bottom of a card to read the discussion.</p>
<img src="docs/inn-token.png" width="100%" alt="A single token showing two starting points and two sets of multiples">
<p>Click 首提 for the original mention, 首 Call for verification details, or the arrow beside market cap for token details.</p>
</td>
</tr>
</table>

**Share more than contracts.**

- **Public wallet addresses.** Any supported wallet can be shared. A snapshot can show recent performance, top holdings and P&L, with the relevant position highlighted when a token is attached. Click the address to open GMGN. If a public X profile is linked, its name and avatar open X.
- **X posts.** Paste a link to preview the post. Expand it for available text and images, or open the original on X.
- **Multiple networks.** An address starting with `0x` can exist on several chains. Check the chain and type when prompted. Sharing a wallet makes its address and available public snapshot visible to group members.

<details>
<summary>Which of the 15 networks support holdings and verified Calls?</summary>

| Available features | Networks |
|---|---|
| Sharing, holdings and Call verification | BSC, Solana, Ethereum, Base, Robinhood, Arbitrum, HyperEVM, Arc, Stable, Avalanche, Elysium |
| Sharing and links to public information | X Layer, MegaETH, Monad, TRON |

Available details depend on the data source. Focused tokens target three-second refreshes, other visible cards five seconds. Ordinary cards pause offscreen. Busy periods and rate limits can slow updates. A previous tax snapshot is labeled separately. Missing totals appear as “—”.

</details>

## Who spotted it first? Who had already bought?

<table>
<tr>
<td width="49%" valign="top">
<img src="docs/inn-call.png" width="100%" alt="Blue's first verified Call at a market cap of $125K, with a holding snapshot">
</td>
<td valign="top">
<p><strong>Verified Calls (实盘 Call)</strong> credit the earliest qualifying post received for that network and contract in the group. An approved wallet must have bought before the post, met the group's cumulative minimum since the last full exit and still held the token when posted. The owner can change the default US$5 minimum. Transfers, airdrops or buying only after posting do not qualify.</p>
<p><strong>First Mentions (首提榜)</strong> credit the first tagged message, even if the author only wanted to discuss it. Use the trophy to switch boards, filter by time and sort by current or peak multiple.</p>
</td>
</tr>
</table>

In the example above, 七号 shared the token at a $100K market cap. Blue posted the first verified Call at $125K. The latest market cap is $135K and the highest recorded since both posts is $150K.

| Record | Starting market cap | Current | Peak |
|---|---:|---:|---:|
| 七号 · First mention | $100K | 1.35× | 1.50× |
| Blue · First verified Call | $125K | 1.08× | 1.20× |

Each multiple measures market cap relative to the corresponding post. Personal returns depend on the actual trades. Sampling can miss short spikes. “≈” marks an estimate and “—” a missing baseline. Quotes older than two minutes are excluded from current rankings. Wallet attribution is reviewed manually. Verification reflects a point in time, and a later sale leaves the record intact.

**Posting a contract defaults to discussion.** Choose Call for a check, or opt into automatic verification under 我的账号与钱包 (Account & wallets). The device remembers 默认只讨论 (Discussion only) for your group. A group Call stays in the group and never posts to Pump.

**Follow a member privately.** Select their avatar and choose 收藏此人. Mark them as a positive (正指) or contrarian (反指) signal. Both options notify you of new verified Calls from that member. Only you can see the label.

## Install and join a group

1. For a fresh install, extract `wallet-tracker-pin-v2.9.0.zip`. Open `chrome://extensions` in desktop Chrome, enable **Developer mode** and choose **Load unpacked**. Select the `wallet-tracker-pin` folder containing `manifest.json`. Keep it in place.
2. Click the crocodile-eye icon to open the side panel. You can use the four original monitoring and posting tools without joining a group. Open [GMGN’s wallet tracker](https://gmgn.ai/follow) and expand the relevant chains and groups.
3. To join a chat, open **Groups**. Each account can belong to one group at a time. Installing the extension does not grant access to the group shown here.

<table>
<tr>
<td width="42%" valign="top"><img src="docs/inn-join.png" width="100%" alt="Join screen with invitation, X sign-in and public wallet steps"></td>
<td valign="top">
<h3>New member</h3>
<p>Get a code from an owner or moderator. Enter it under 邀请码, confirm the group name, sign in with X and enter your <strong>public trading wallet address</strong>. Review the disclosure, submit and wait for approval. Checking a code alone does not use it. Never provide a wallet private key or seed phrase.</p>
<h3>Already a member or awaiting review?</h3>
<p>Choose 直接登录 (Sign in) with your linked X account or original login. Group quotes require no personal GMGN API key. Avoid staying signed in on a shared device.</p>
<h3>Group owners</h3>
<p>Click the group name, then 邀请成员 to create invitations in batches. Under 群主管理, delegate application reviews, mutes and temporary bans. Removing a member requires a separate grant. Only owners can issue permanent bans.</p>
</td>
</tr>
</table>

### Keep your settings when upgrading

- **v2.8.1** · Get the [source ZIP](https://github.com/FUDHIGE/wallet-tracker-pin/releases/download/v2.9.0/wallet-tracker-pin-v2.9.0-source.zip). Follow the [migration guide](tools/legacy-export/README.md) to copy only the export tool into the old folder. Save the JSON first. Disable the old extension without removing it. Load the new installation ZIP from a separate permanent folder, then preview and restore the JSON under **Settings → Backup & restore**.
- **beta.51 with the same extension ID** · Export settings and back up your folder. Replace the program files in place, reload the existing extension and refresh GMGN. Check the panel for **V2.9.0** and review your rules. The internal build is `2.9.0.52`.
- **Keep backups private.** JSON may include plain-text wallet addresses and notes. It excludes credentials, chats, wallet bindings, drafts and privileges. Review master switches after migration and reconnect GMGN API, AI and Pump if needed. Keep only one copy enabled.

Open [Settings → Language](docs/language-en.png) to choose English, Simplified Chinese or Auto for the four original tools and primary settings. In English, GM selects light mode and GN selects dark mode. Auto density uses Comfortable on Windows and Compact on Mac. Large is available on either platform.

## Four tools you can use without Groups

<p align="center">
<a href="docs/pump-en.png"><img src="docs/pump-en.png" width="24%" alt="Pump editor"></a> <a href="docs/popup-light-en.png"><img src="docs/popup-light-en.png" width="24%" alt="Wallet watchlist"></a> <a href="docs/popup-dark-en.png"><img src="docs/popup-dark-en.png" width="24%" alt="Multi-wallet signals"></a> <a href="docs/alerts-en.png"><img src="docs/alerts-en.png" width="24%" alt="Group alerts"></a>
<br><sub>Click a screenshot to enlarge it. All four panels use sample data.</sub>
</p>

Drag the navigation icons to reorder them. The global monitoring switch is hidden in Groups. Signals and Wallet Watch each remember whether you last docked them or opened them on GMGN.

| Panel | What it does |
| --- | --- |
| Pump Callouts | Draft a BSC callout from recorded tokens. Preview, then explicitly confirm to submit a public post or update through the bound Pump tab. |
| Wallet Watch | Add a public address or GMGN wallet URL. Confirm the chain. Click the wallet name to view details. The basic view uses recent trades from the loaded feed. |
| Signals | By default, a second distinct wallet buying the same contract on the same chain within 15 minutes triggers a card. Repeat buys by one wallet count once. Recalculate from locally cached trades after changing filters. |
| Smart Alerts | Set group-specific trade direction, minimum value, highlighting, sound, pinning and desktop notifications. Drag rules to change priority. |

<details>
<summary>Set up holdings, Pump and AI</summary>

### Optional holdings

Use the GMGN API setup wizard or import a GMGN API Key and matching **GMGN API signing key**. Never enter your on-chain wallet private key or seed phrase. Prefer read-only credentials. The visible panel targets five-second refreshes. Throttling, pagination and browser sleep can increase delays. By default you see the three largest positions by USD value. Choose up to three tokens per wallet to see position value, profit and loss, and percentage return. Transfers may affect filtering, cost and returns.

### Optional Pump and AI features

Follow your own BSC trading wallet on GMGN. Enter its public address in settings and bind your signed-in Pump tab. The Pump home link in settings includes referral code `FUDHIGE`. You can also open [Pump directly](https://pump.fun/). Choose a token from the last 24 hours of recorded activity. You can use your own text without an AI key. Preview the text and image, then check the account, contract and disclosures before confirming. For an existing callout, the assistant posts an update. If the result is unclear, verify it on Pump before retrying. Rebind after closing the tab or restarting the browser.

AI translation is optional. Clicking translate sends the text and style to the provider you choose. Testing sends a sample. Both can incur charges. A custom endpoint must be trusted and allow cross-origin requests.

</details>

## Data, privacy and permissions

- **Local monitoring.** The extension processes the loaded GMGN feed locally. The Signals cache holds up to 50,000 trades from the past hour. Monitoring can continue with the side panel closed. Check saved lists when switching accounts.
- **Groups.** Sign-in details, applications, linked public addresses, messages and verification records are processed by the group service at `inn.gmgnclan.org` in Hong Kong over HTTPS. Optionally keep 7, 30, 90 or 180 days of visible messages or all available history locally for incremental sync and search. Signing out, leaving the group or disabling local history clears that local copy. Server records remain.
- **Optional extension analytics.** The group service summarizes its existing registration, membership and posting records separately. Extension analytics start off for new users. You can decline or change **Settings → Usage & privacy** without losing features. When enabled, counts, feature states, OS and version are sent about every 15 minutes, deduplicated by account code. Reports exclude addresses, amounts, messages, AI content, URLs and secrets. Daily counts are retained for 62 days. The first active date is stored separately. Opting out clears pending counts and leaves earlier reports in place.
- **Optional integrations.** Wallet Watch holdings require personal GMGN API credentials. GMGN API and AI credentials are encrypted locally. A configured provider may charge for AI requests. The extension never places trades.

<details>
<summary>Why Chrome asks for these permissions</summary>

| Permission | Purpose |
|---|---|
| `storage`, `alarms` | Save preferences, sessions and watchlists, and expire records |
| `notifications`, `sidePanel` | Show system alerts and the side panel |
| `scripting`, `gmgn.ai` | Read displayed trades, attach panels and reconnect to existing GMGN tabs |
| `identity`, `inn.gmgnclan.org` | Handle the X sign-in callback, group requests and opt-in analytics |
| Optional Pump, GMGN OpenAPI and AI hosts | Submit confirmed posts in a bound tab, query positions or access the selected provider |

</details>

## Help and development

For missing alerts, check the global switch, panel switch, filters and whether new trades are loading on GMGN. For missing holdings, check the API unlock status, rate limits and filters. Redact personal details, addresses and credentials before filing an issue.

The source archive includes the Manifest V3 extension, documentation, migration tool and offline tests. The hosted group backend and its data are separate. The client needs no build step. This independent project is unaffiliated with GMGN or Pump.

[Quick start](QUICKSTART.en.txt) · [Wallet Watch](Wallet-Watch.en.txt) · [Testing](TESTING.md) · [Issues](https://github.com/FUDHIGE/wallet-tracker-pin/issues) · [MIT license](LICENSE)
