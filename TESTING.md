# 候选版测试

本候选版的运行脚本、popup.html 与本地 2.5.6.21 dev 逐字节一致，仅 manifest 采用 2.6.1 / 2.6.1 rc.1，避免从 GitHub v2.6.0 发生版本倒退。已保留所有本地测试；版本界面的断言改为使用 manifest.version。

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

自动化验证范围：66 项单元测试与 19 组离线集成场景；其中 Windows 自动化场景使用 navigator 模拟。作者于 2026-12-19 另行确认 Windows 已完成实机验收；此项为作者确认，独立于上述自动化结果。

本地 2.5.6.21 导航模块曾在真实 Chrome / GMGN 上验证无原行、跨链、全局入口缺失时的备用入口、连续请求、硬导航拦截重试和前进后退，主框架重载次数为 0。候选版使用同一模块，但仍需候选安装后的端到端验收。

后续正式版发布前仍需检查最终安装包，在同一路径升级测试浏览器，核对设置和两链名单保留、会话重新核对及共振卡片跳转。不要同时启用两个版本。
