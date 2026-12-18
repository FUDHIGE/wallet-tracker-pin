# 测试与验证

依赖在扩展目录之外安装：Node 22.24.0、jsdom 27.4.0、fake-indexeddb 6。依赖不打入安装包。

在包根目录设置 NODE_PATH 指向依赖的 node_modules 后执行：

```sh
node --test test/*.test.cjs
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

自动化测试包括 66 项单元测试和 19 组离线集成场景。Windows 自动化场景通过 navigator 模拟。维护者另行完成了 Windows 实机验收。

在 macOS Chrome 的 GMGN 页面已验证同一导航模块的跨链切换、原成交行消失、备用路由、连续点击、重试和前进后退。所测场景中主框架重载次数为 0。

## 手动检查

从原路径升级后，核对设置和提醒组。展开 SOL 与 BSC 分组并保存，检查各链人数和时间。重启后打开历史共振卡片，确认原成交行消失后仍能切换代币，并检查强提醒、组合键与返回操作。

源码目录中的 `test/resonance.html` 提供离线演示。点击「模拟买入」和「模拟清仓」可检查卡片内容，使用「保存并回溯」验证静音回溯。演示只使用虚构成交，安装包不包含这些测试文件。
