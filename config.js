// 设置的结构、默认值、旧版设置迁移。bridge.js（页面里）和 popup.js（弹窗 / 侧边栏）共用。
const GP = (() => {
  const PALETTE = [
    ['#ff7a00', '荧光橙'], ['#39ff14', '荧光绿'], ['#ff2fd6', '荧光粉'], ['#f5ff00', '荧光黄'],
    ['#00f0ff', '荧光青'], ['#b14bff', '荧光紫'], ['#ff2a4d', '荧光红'], ['#2e8bff', '荧光蓝']
  ];

  // 一个提醒组
  function newRule(i = 0, over = {}) {
    return {
      id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      on: true,
      src: 'gmgn',            // gmgn：GMGN 追踪分组；custom：自定义名单
      gid: '', gname: '',     // 选中的 GMGN 分组（id 优先，名字兜底）
      chain: '',              // 组里钱包所在的链（sol / bsc / evm / multi），只用来显示
      label: '',              // 自定义名单的名字
      list: '',               // 自定义名单：每行「地址 备注」
      color: PALETTE[i % PALETTE.length][0],
      sides: 'buy',           // buy / sell / both
      minUsd: 0,
      row: 'tint',            // 列表里这组钱包的成交：tint 染色 / dim 淡化 / none 不变
      pin: true, pinSec: 10,
      popup: 'bar',           // bar 顶部横幅 / toast 右上角卡片 / none 不弹出
      sound: 'chime',         // 提示音 id，none 为静音
      notify: true,           // 页面在后台时弹系统通知
      ...over
    };
  }

  function defaults() {
    return {
      v: 2, enabled: true, volume: 0.7, theme: 'auto',   // theme：auto 跟随 GMGN 页面 / 系统，light，dark
      rules: [
        newRule(0, { gname: '高手', color: '#ff7a00', sound: 'chime' }),
        newRule(1, { gname: '刮刀', color: '#39ff14', row: 'dim', pin: false, popup: 'none', sound: 'none', notify: false })
      ]
    };
  }

  // 把 v1（一行行文本输入的版本）的设置转成提醒组
  function migrate(raw) {
    if (raw && Array.isArray(raw.rules)) { const { groupCache, groupList, ...r } = raw; return { ...defaults(), ...r, v: 2 }; }   // groupCache 是弹窗记的各链分组，不属于设置
    if (!raw || raw.groups === undefined) return defaults();
    const names = (s) => String(s || '').split(/[,，\s]+/).filter(Boolean);
    const base = {
      pinSec: Number(raw.pinSeconds) || 10, popup: raw.banner === false ? 'none' : 'bar',
      sound: raw.sound === false ? 'none' : 'chime', notify: raw.notify !== false, minUsd: Number(raw.minUsd) || 0
    };
    const rules = [];
    const NOT_GREEN = [0, 2, 3, 4, 5, 6, 7];   // 荧光绿留给刮刀
    const pc = () => PALETTE[NOT_GREEN[rules.length % NOT_GREEN.length]][0];
    names(raw.groups).forEach((g) => rules.push(newRule(rules.length, { ...base, gname: g, color: pc() })));
    if (String(raw.manual || '').trim()) rules.push(newRule(rules.length, { ...base, src: 'custom', label: '手动名单', list: raw.manual, color: pc() }));
    if (raw.scraperMode !== 'off') names(raw.scraperGroups).forEach((g) => rules.push(newRule(rules.length, {
      gname: g, color: '#39ff14', row: raw.scraperMode === 'neon' ? 'tint' : 'dim', pin: false, popup: 'none', sound: 'none', notify: false
    })));
    return { v: 2, enabled: raw.enabled !== false, volume: 0.7, theme: 'auto', rules: rules.length ? rules : defaults().rules };
  }

  const OLD_KEYS = ['groups', 'scraperGroups', 'scraperMode', 'pinSeconds', 'banner', 'sound', 'notify', 'minUsd', 'manual', 'showButton', 'btnTop'];
  function load(cb) {
    chrome.storage.local.get(null, (raw) => {
      const s = migrate(raw);
      if (!Array.isArray(raw.rules)) chrome.storage.local.remove(OLD_KEYS, () => chrome.storage.local.set(s));   // 迁移后写回新格式
      cb(s);
    });
  }
  const save = (s, cb) => chrome.storage.local.set({ v: 2, enabled: s.enabled, volume: s.volume, theme: s.theme || 'auto', rules: s.rules }, cb);

  return { PALETTE, newRule, defaults, migrate, load, save };
})();
