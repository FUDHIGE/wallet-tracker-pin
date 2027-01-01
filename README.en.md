<img src="docs/v291/brand.png" alt="Morning Goodnight · Independent GMGN toolkit" width="100%">

# Morning Goodnight · GMGN Toolkit V2.9.1

**[Download for Chrome](https://github.com/FUDHIGE/Morning-Goodnight/releases/download/v2.9.1/Morning-Goodnight-v2.9.1.zip)** · [Upgrade guide](#keeping-your-settings) · [Release notes](https://github.com/FUDHIGE/Morning-Goodnight/releases/tag/v2.9.1) · [简体中文](README.md) · [X @H1G3GMGN](https://x.com/H1G3GMGN)

Which wallets show up on several token profit leaderboards? Once you follow them, which ones buy the same token within minutes of each other? Morning Goodnight brings wallet research, trade alerts and group conversations into the Chrome side panel alongside GMGN.

> **This version requires X sign-in.** You can use the personal tools without an invitation or wallet. Enter an invite code to join a group. Wallet verification comes later, for your first verified Call. **Existing members keep their membership** when they use the same linked X account. Optional usage analytics are off by default.

## Wallet Finder · Find wallets that keep showing up

Suppose you pick three tokens on BSC and three on X Layer. You want wallets that made at least $200 each on three or more of those tokens.

1. Open **On-chain tools → API settings**. Save your GMGN API key and select your actual Free, Plus or Pro plan.
2. Open **Wallet Finder**. Choose tokens from the trending list or paste contracts by network. Set the minimum hit count (至少命中) to **3**, the per-token profit floor (单币利润) to **200**, then select **查找交集**.
3. Compare wallets in the summary. Switch to the token matrix (逐币矩阵) to see which tokens contributed. Filter by per-token multiple or seven-day realized wallet P&L. Select a row for details.
4. Compare results with your GMGN list (核对 GMGN) to skip addresses you already follow or have labeled. Preview and copy new entries for manual import, bookmark wallets or export CSV. The extension never edits your follow list automatically.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/v291/wallet-finder-dark.png">
  <img src="docs/v291/wallet-finder-light.png" alt="Wallet Finder sample with three BSC tokens and three X Layer tokens, hit counts and seven-day realized P and L" width="100%">
</picture>

**How can the last wallet hit 3/6 and still lose $386 over seven days?** The $1,530 column adds up profit on just the three qualifying tokens, including unrealized gains. The seven-day column includes all realized P&L for that wallet on the networks it hit, including losses on other trades. Multiples include principal. All figures shown are examples.

- Compare 2–100 tokens across 12 EVM networks. Contracts count separately by network. The same wallet can have hits across networks. Each lookup covers up to the top 100 addresses on GMGN’s total profit leaderboard for a token. A missing address may still have traded.
- The tool filters addresses explicitly tagged as bots. Requests queue according to your plan. Each completed board is saved locally so you can resume unfinished work. Additional lookups, retries and pagination use quota.

## What did those wallets buy next?

<table>
<tr>
<td width="50%" valign="top"><img src="docs/v291/en/01-signals.png" alt="Signals groups buyers by network and token" width="100%"></td>
<td width="50%" valign="top"><img src="docs/v291/en/02-wallet-watch.png" alt="Wallet Watch shows combined holdings or a single network" width="100%"></td>
</tr>
<tr>
<td valign="top"><strong>Smart Alerts and Signals</strong><br>Set buy or sell filters, amounts, sounds and pinned alerts by wallet or group. Signals defaults to at least two different wallets buying the same contract on the same network within 15 minutes. Repeat buys from one wallet count once. Click the token to open its GMGN chart.</td>
<td valign="top"><strong>Wallet Watch</strong><br>See trades across several networks on one card for an EVM address. Connect the holdings API for position values, total P&amp;L, returns and transfers. A failed network is flagged separately and can be retried on its own. Solana wallets have separate cards.</td>
</tr>
<tr>
<td valign="top"><img src="docs/v291/en/03-groups.png" alt="Token cards and discussion inside an example group" width="100%"></td>
<td valign="top"><img src="docs/v291/en/04-trends.png" alt="Weibo and Douyin trend lists" width="100%"></td>
</tr>
<tr>
<td valign="top"><strong>Groups</strong><br>Paste a contract, public wallet or X link, check the card, then send it. Click a token to view the chart or open its thread. The token view groups conversations by network and contract, keeping unrelated tokens with the same ticker separate.</td>
<td valign="top"><strong>Trends</strong><br>Follow Weibo trending searches and Douyin hot topics and challenges. Watch or mute keywords, set alerts for new entries and rank jumps, or listen in the background with Chrome running and a local Mandarin voice installed.</td>
</tr>
</table>

**For live monitoring**, stay signed in, enable global monitoring and the features you need, and keep [GMGN wallet tracking](https://gmgn.ai/follow) open with trades loading. Signals and Wallet Watch can float, dock or share a panel. Monitoring continues when the sidebar closes. Sleep, network interruptions and unloaded trades can leave gaps.

**Pump Callouts** recognizes trades on 23 EVM networks. Follow your own public trading address on GMGN, enter it in Callout settings and link a signed-in [Pump.fun](https://pump.fun/) tab. Pick a recognized purchase, write a post and optionally add an image or use AI translation. Review the account, network, token and text. After confirmation, the extension tries to post publicly or update your existing Callout. Availability depends on Pump eligibility and the page controls. Check Pump before retrying an uncertain submission.

## First mentions and verified Calls

| Leaderboard | Question | Qualification |
| --- | --- | --- |
| First mentions | Who spotted this token first? | The first message in this group linked to that network and contract. Discussion-only messages count. |
| Verified Calls | Who had already bought when they posted? | An approved wallet bought the same contract on that network before the post, met the group’s minimum purchase amount for the current position and still held it when the message was sent. The first verified Call gets the first Call credit. |

Current and peak multiples compare token market cap with its value at the time of the post. Individual returns depend on actual trades. Discussion-only messages skip wallet checks.

Each account can join one group at a time. Check the group name and available history before accepting an invitation. You can hide your X profile from other members. The owner and authorized moderators can still review it. Select the group name for invitations and member management. Enable local chat history in group settings for faster searches.

## First installation

1. Use desktop Chrome 116 or later. Download **Morning-Goodnight-v2.9.1.zip** and extract it to a permanent location.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the **Morning-Goodnight** folder containing `manifest.json`.
3. Click the eye icon and sign in on X’s official authorization page. New users can then create an extension account. Choosing **Not now** on the analytics prompt leaves the tools available.
4. Refresh existing GMGN tabs, open wallet tracking and check the loaded groups. You can start with Smart Alerts and Signals without a personal API key.

Settings offers English and Simplified Chinese, light and dark themes, and display density. Auto density uses Comfortable on Windows and Compact on Mac. Parts of Groups, Wallet Finder and Trends are in Chinese.

## Keeping your settings

**Already on GitHub V2.9.1?** Keep the installed copy and its folder name. This packaging update changes the repository name, filenames and guides. Your extension ID and sign-in stay the same.

**Updating from GitHub V2.9.0? Keep the extension installed.** Both releases use `fibbihcnlliabnnfkgbgnnoembgkbemc`.

1. Export a JSON file from **Settings → Backup & restore**. Save drafts and scan results, make a separate copy of the old folder and close active extension tool pages.
2. Copy the contents of the extracted `Morning-Goodnight` folder into the existing extension folder and replace matching files. Check that `manifest.json` is still at the same path, with no extra folder level.
3. In the same Chrome profile, open `chrome://extensions` and click **Reload on the original extension card**. Restarting the browser alone can leave the old background worker running. Reopen the sidebar and refresh GMGN.
4. Check **V2.9.1** (Chrome build `2.9.1.47`), your rules, watchlist and switches. Grant site access or unlock local credentials again if prompted.

| Situation | What to do |
| --- | --- |
| Already in a group | Valid sessions can continue. If prompted, use your original linked X account to keep your group, history access, wallet approvals and roles. If you unexpectedly see “Create account”, go back and check your X identity. |
| Original membership has no X link | Choose **Link an existing account without X**. Verify your old username and password before linking your own X account. |
| Upgrading from v2.8.1 | **Keep the old directory intact.** Follow the [legacy export guide](tools/legacy-export/README.md) before loading this release. |
| Changing computers, Chrome profiles or distribution channels | The GitHub and store editions have separate IDs. Back up local settings and disable the old copy to prevent duplicate alerts. Sign in with the same account, restore settings and reconfigure APIs as needed. |

Keep the backup private. It can contain plain-text addresses and notes. It excludes credentials, login sessions, conversations, drafts and account permissions.

## Data and costs

- **Basic monitoring** reads data loaded in GMGN. Wallet Finder requires a personal GMGN API key. Holdings and P&L in Wallet Watch also require a matching API signature. With the key alone, Wallet Watch only shows trades read from the tracking page.
- **Personal credentials** are encrypted locally. Both tools share the key and plan and query GMGN directly. Use separate Chrome profiles on shared devices. Never enter a wallet private key, seed phrase or trading password. Third-party APIs and optional AI services may charge fees.
- **Sign-in and Groups** use a service in Hong Kong. Preparing a card can trigger a lookup of the public address or contract before sending. Eligible HTTPS pages require a click to load a preview. Public X links in sent messages can preview automatically. Keep private links and credentials out of chat.
- **Usage analytics** can be disabled in Settings. Account and group operations are summarized separately. Read the [privacy policy](https://inn.gmgnclan.org/privacy#en).

Morning Goodnight is an independent project with no official affiliation to GMGN, Pump or X. It does not place trades. Examples illustrate the interface. Past performance does not guarantee future results.

[Full guide](QUICKSTART.en.txt) · [Wallet Watch and API setup](Wallet-Watch.en.txt) · [Testing](TESTING.md) · [Report an issue](https://github.com/FUDHIGE/Morning-Goodnight/issues) · [MIT license](LICENSE)
