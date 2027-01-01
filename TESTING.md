# 猫宁古耐 V2.9.1 · 回归测试

## 离线运行

使用 GitHub 源码包，安装包不含开发测试。验证环境为 Node.js 22.24.0、jsdom 27.4.0 和 fake-indexeddb 6.2.9。将依赖装到独立目录，将 `NODE_PATH` 指向该目录的 `node_modules`，在源码根目录运行以下命令。

测试使用模拟的浏览器接口、会话和网络响应，无需提供账号、私钥、邀请码或 API Key。下方最后五条命令使用类 Unix 的环境变量语法。PowerShell 可以先执行 `$env:WTP_TEST_PLATFORM = "Windows"`，然后单独运行每条命令的 `node` 部分，结束后执行 `Remove-Item Env:WTP_TEST_PLATFORM`。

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

| 模块 | 验证内容 |
| --- | --- |
| 升级与登录 | `upgrade.test.cjs` 从清单公钥校验 V2.9.0 的固定扩展 ID，模拟新旧账号响应、已有群组和无群账号。检查拒绝可选统计后的访问，以及 GMGN 端只能得到布尔状态。 |
| 设置与隐私 | 分类恢复、旧版五栏顺序补齐新工具、敏感字段排除、语言偏好、统计选择与撤回、重放和断网处理。 |
| 选币与热搜 | 同地址跨链计数、盈利门槛、机器人标签、缺失数据、榜单来源与请求隐私。 |
| 网页预览 | 普通网页用户触发、公开 X 链接、图片和网址限制、消息与草稿的区别。 |
| 强提醒与共振 | 名单匹配、名单恢复、跨链去重、共振窗口、弹窗、无痕限制、站内导航和取消。 |
| PUMP 喊单助手 | 多链同地址隔离、旧版 BSC 草稿键、重复成交、图标来源校验、翻译风格和工具栏入口。 |
| 界面 | 脚本加载、侧栏状态、模拟 Windows 环境下的分组读取和跨页面恢复。 |

## 发布前实机检查建议

1. 在独立 Chrome 配置中导出测试配置，保留旧版目录副本，在原目录更新文件，重新加载并刷新 GMGN。确认扩展 ID 不变，界面显示 V2.9.1，检查提醒分组、钱包名单、共振窗口和标签顺序。从 v2.8.1 迁移的用户应先看[仅导出工具](tools/legacy-export/README.md)。
2. 分别检查已加入群组和未入群账号。已有成员应保留原群和身份，新账号登录后可直接使用工具，首次入群需要邀请码。检查日夜主题、语言和显示密度。
3. 核对 GMGN 追踪页的链切换、交易行、共振卡片和代币跳转。按需验证贴身盯防、高手寻踪的额度提示和暂停恢复，以及全网热搜的开关和后台播音。
4. 仅在有权测试的账号中核对 Pump 目标网络、代币和草稿。停在预览即可，确认发布会真实发帖。启用 API 或 AI 前先检查服务商的费用。

离线用例不验证真实 X 授权、线上群权限、实时行情、服务商费用或公开发帖。模拟平台标识不能代替 Windows 实机检查。
