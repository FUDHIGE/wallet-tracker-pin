# 测试与验证

本次离线测试使用 Node 24.22.3、jsdom 27.4.0 和 fake-indexeddb 6.2.9。依赖安装在扩展目录之外，安装包不包含这些依赖。

将 NODE_PATH 指向依赖所在的 node_modules，在源码包根目录执行以下命令。

```sh
node --test test/*.test.cjs
node test/callout-checks.cjs
node test/callout-toolbar.cjs
node test/dom.cjs
node test/float.cjs
node test/follow-popup.cjs
node test/follow-refresh.cjs
node test/history-db.cjs
node test/isolated.cjs
node test/multichain.cjs
node test/navigation.cjs
node test/quote.cjs
node test/resonance-sol.cjs
node test/roster-panel.cjs
node test/roster-restart.cjs
node test/sidebar.cjs
node test/windows-roster.cjs
WTP_TEST_PLATFORM=Windows node test/roster-restart.cjs
WTP_TEST_PLATFORM=Windows node test/roster-panel.cjs
WTP_TEST_PLATFORM=Windows node test/resonance-sol.cjs
WTP_TEST_PLATFORM=Windows node test/follow-refresh.cjs
WTP_TEST_PLATFORM=Windows node test/follow-popup.cjs
```

## 验证范围

v2.8.1 的离线测试覆盖配置迁移、15 分钟默认共振、指定 60 秒窗口边界、钱包去重、切链、名单恢复和页面定位等。Windows 场景通过模拟平台标识运行。另有离线脚本检查侧边栏入口、代币图标、重复交易和翻译风格。AI 响应来自测试替身，所有示例使用虚构数据。

新增 `test/language.test.cjs`，覆盖新安装、旧配置、语言偏好优先级和本地变更。使用模拟 Chrome 接口检查四个面板的中英文和日夜模式。覆盖解压检查只验证文件，不代表浏览器接受降级或保留所有浏览器数据。

## 发布前实机检查

1. 在全局设置里切换 English、简体中文和跟随浏览器。重新打开后检查语言是否保留，核对备注和草稿。
2. 在桌面 Chrome 加载解压目录，刷新 GMGN。验证图标、侧边栏、日夜模式、弹出与收回。升级用户检查分组、共振时间窗口、音效和本机名单。
3. 在实际的 GMGN 追踪页测试共振卡片、链切换、回溯及钱包详情。核对转入转出标识、代币过滤和 API 限频时的提示。如使用真实凭证，应在自己的设备配置。
4. 检查 BSC 地址与 Pump 账号是否对应。测试到「预览喊单」即可，确认发布会真实发帖。验证同币更新、限流、未知状态及草稿恢复需另行安排授权测试。
5. 如启用 AI，核对所选服务商、测试费用和译文。不要把真实凭证用于测试样例或截图。

本版准备过程中未使用真实 GMGN 或 AI 凭证，也未进行真实 Pump 发帖，未覆盖 Chrome 实机加载与 Windows 实机测试。
