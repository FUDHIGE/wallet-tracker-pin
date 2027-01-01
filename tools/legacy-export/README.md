# 从 v2.8.1 导出本机设置

只适用于从文件夹加载的 v2.8.1 原版。已有「配置备份与恢复」的用户请直接用插件内的导出功能。首次安装请跳过本页。

**升级前请保留原扩展和原目录。** v2.8.1 的扩展 ID 取决于加载路径，新版使用固定 ID。复制旧目录可以保留程序文件，不能备份浏览器中的配置。先不要卸载、移动或覆盖旧版。

1. 在原 Chrome 配置里打开 `chrome://extensions`，开启「开发者模式」。找到猫宁古耐 v2.8.1，记下旧版卡片上的扩展 ID 和加载路径。
2. 关闭旧版侧栏。把新版源码内的 `tools/legacy-export` **整个子目录**复制到旧版文件夹中。正确位置是 `旧版目录/legacy-export/index.html`，旁边的 `旧版目录/manifest.json` 保持原样。请勿复制新版的其他文件。
3. 回到扩展管理页，重新加载旧版。在地址栏输入 `chrome-extension://旧版ID/legacy-export/index.html`，把「旧版ID」替换为第 1 步的 ID。请勿双击 HTML 或在网页控制台粘贴代码。
4. 点击「导出 JSON」，在下载记录里确认保存成功。文件中可能有明文地址和备注，请勿上传、转发或提交到仓库。导出失败时，请保留原版，先手动记录需要的设置。
5. **停用旧版，保留其安装记录**。解压新版安装包到另一个固定目录，选择「加载已解压的扩展程序」，选中包含新版 `manifest.json` 的目录。刷新已打开的 GMGN 页面。
6. 用 X 登录新版工具箱。在「全局设置 → 配置备份与恢复 → 从文件恢复」选择 JSON。核对预览，勾选要替换的配置，再确认。如果新版已有设置，请先导出一份，以免误覆盖。
7. 复核总开关、提醒组和监控范围。按需重新连接 GMGN API、AI 服务和 Pump 钱包、标签页。确认迁移完成后，可删除旧目录里新增的 `legacy-export` 子目录。

本工具按新版备份格式导出强提醒、共振条件与布局、贴身盯防名单、部分 PUMP 偏好、语言、外观、音量和标签顺序。只读取白名单设置，页面不联网、不写回设置。不搬迁各功能总开关、密钥、账号或钱包绑定、标签页授权、历史成交、缓存、草稿或聊天。单个备份上限为 4 MB。

## Export settings from v2.8.1

For the original unpacked v2.8.1 only. Skip this step for a fresh installation. If your version already has **Backup & restore**, use it instead.

**Keep the original extension installed in its original folder.** v2.8.1 uses a path-dependent ID. The new version has a fixed ID. A folder copy saves program files only. Do not uninstall, move or overwrite v2.8.1 before exporting.

1. In the same Chrome profile, open `chrome://extensions`. Turn on Developer mode and note the ID and folder of the v2.8.1 extension.
2. Close its side panel. From the new source package, copy only the `tools/legacy-export` directory next to the original `manifest.json`. The file should now be at `old-folder/legacy-export/index.html`. Keep the old manifest unchanged.
3. Reload v2.8.1. Enter `chrome-extension://OLD_ID/legacy-export/index.html` in the address bar, replacing `OLD_ID` with the ID from step 1. Do not double-click the HTML file or paste code into a console.
4. Select **Export JSON** and verify the download. Keep the file private. It may include plain-text addresses and notes. If export fails, keep v2.8.1 installed and record your preferences manually.
5. **Disable v2.8.1 without removing it.** Unzip the new extension into a separate permanent folder and use **Load unpacked** to select the folder with the new `manifest.json`. Refresh open GMGN tabs.
6. Sign in to the new toolbox with X. In **Settings → Backup & restore → Restore from file**, preview the JSON, choose categories and confirm. This replaces the selected settings. Export any existing settings in the new version first.
7. Review master switches, alerts and monitored groups. Reconnect GMGN API access, AI services, your Pump wallet and its tab as needed. Once verified, you may remove the added `legacy-export` folder from the old extension.

The tool exports alerts, Resonance filters and layout, the Wallet Watch list, selected Pump preferences, language, appearance, volume and tab order in the new backup format. The page reads only supported setting keys, makes no network requests and does not write to storage. The backup excludes master switches, credentials, account and wallet bindings, tab permissions, trades, caches, drafts and chat history. Maximum file size is 4 MB.
