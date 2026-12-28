// 设置的结构、默认值、旧版设置迁移。bridge.js（页面里）和 popup.js（弹窗 / 侧边栏）共用。
const GP = (() => {
  // 平台判断独立于名单功能，供 Windows 追踪选链与弹窗共用。
  const nav=globalThis.navigator;
  const windows=/^Win/i.test(nav?.userAgentData?.platform || nav?.platform || '') ||
    (!nav?.userAgentData?.platform && /Windows NT/i.test(nav?.userAgent || ''));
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
      chain: '',              // 组里钱包所在的链（sol / tron / evm / multi）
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

  // 浮窗只保存自己的偏好。普通弹窗保存分组时不回写该字段，避免覆盖同步过来的值。
  function options(raw={}) {
    const v=raw||{};
    const num=(n,min,max,fallback)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;
    return {
      windowSec:Math.round(num(v.windowSec,1,3600,900)),
      threshold:Math.round(num(v.threshold,2,50000,2)),
      minUsd:num(v.minUsd,0,1e12,0),holdSec:Math.round(num(v.holdSec,0,3600,300)),
      showClosed:v.showClosed!==false,
      groups:Array.isArray(v.groups)?[...new Set(v.groups.filter(x=>typeof x==='string'&&x.length<=180))]:null,
      audio:v.audio!==false,tone:/^[a-z]{1,24}$/.test(v.tone||'')?v.tone:'alert',
      more:v.more!==false,exit:v.exit!==false
    };
  }
  // 宽度与筛选条件分开保存，拖边不触发历史重算或改变钱包配置。
  const panelSize=Object.freeze({min:300,max:760,split:420,compact:332,normal:464});
  function panelLayout(value){
    const columns=[1,2].includes(value?.columns)?value.columns:0;
    const n=Number.isFinite(value?.width)?Math.round(value.width):panelSize.normal;
    const width=Math.max(columns===2?panelSize.split:panelSize.min,Math.min(panelSize.max,n));
    return {width,columns};
  }
  function walletColumns(mode,actualWidth){
    return mode===1 || actualWidth<panelSize.split ? 1 : 2;
  }
  const duration=n=>n===3600?'1 小时':n>=60&&n%60===0?(n/60)+' 分钟':n+' 秒';
  function defaults() {
    return {
      v: 2, enabled: true, resonance: true, resonanceOptions: options(), volume: 0.7, theme: 'auto',   // theme：auto 跟随 GMGN 页面 / 系统，light，dark
      rules: [newRule(0, { gname: '高手', color: '#ff7a00', sound: 'chime' })]
    };
  }

  // 把 v1（一行行文本输入的版本）的设置转成提醒组
  function migrate(raw) {
    if (raw && Array.isArray(raw.rules)) { const { groupCache, groupList, walletGroupList, ...r } = raw; return { ...defaults(), ...r, resonance: r.resonance === true, resonanceOptions:options(r.resonanceOptions), v: 2 }; }   // groupCache 是弹窗记的各链分组，不属于设置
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
    return { v: 2, resonance: false, resonanceOptions:options(), enabled: raw.enabled !== false, volume: 0.7, theme: 'auto', rules: rules.length ? rules : defaults().rules };
  }

  const OLD_KEYS = ['groups', 'scraperGroups', 'scraperMode', 'pinSeconds', 'banner', 'sound', 'notify', 'minUsd', 'manual', 'showButton', 'btnTop'];
  function load(cb) {
    chrome.storage.local.get(null, (raw) => {
      // 自动名单不属于通用设置，不参与设置迁移、回写或弹窗重绘。
      // 旧手动备用数据仅保留在存储中供旧版回退，不进入新版设置。
      const {rosterSol,rosterEvm,rosterEnabled,rosterCollapsed,solBackup,pveEnabled,pveWallets,pveLayout,pveSideOrder,...prefs}=raw;
      const s = migrate(prefs);
      if(Array.isArray(raw.rules)&&!raw.tideDefaults18){
        const patch={tideDefaults18:true},o=raw.resonanceOptions;
        if(o&&o.groups===null&&o.windowSec===60&&o.tone==='twin'&&o.more===false&&o.exit===false&&
          o.threshold===2&&o.minUsd===0&&o.holdSec===300&&o.showClosed===true&&o.audio===true){
          patch.resonanceOptions=s.resonanceOptions=options();
        }
        const old=[newRule(0,{gname:'高手'}),newRule(1,{gname:'刮刀',row:'dim',pin:false,popup:'none',sound:'none',notify:false})];
        if(raw.rules.length===2&&old.every((r,i)=>Object.keys(r).every(k=>k==='id'||raw.rules[i]?.[k]===r[k])&&
          Object.keys(raw.rules[i]).every(k=>Object.hasOwn(r,k))))patch.rules=s.rules=raw.rules.slice(0,1);
        chrome.storage.local.set(patch);
      }
      if (!Array.isArray(raw.rules)) chrome.storage.local.remove(OLD_KEYS, () => chrome.storage.local.set({...s,tideDefaults18:true}));   // 迁移后写回新格式
      cb(s);
    });
  }
  const save = (s, cb) => chrome.storage.local.set({ v: 2, enabled: s.enabled, resonance: s.resonance === true, volume: s.volume, theme: s.theme || 'auto', rules: s.rules }, cb);

  // 同 ID 分组在多链同时加载时会带网络后缀。设置页与提醒逻辑必须命中同一个组。
  function resolveGroup(groups, rule) {
    const id = String(rule.gid ?? '');
    const fixed = chain => ['sol','evm','tron'].includes(chain);
    const fits = g => !(fixed(rule.chain) && fixed(g.chain) && rule.chain !== g.chain);
    const exact = id && groups.find(g => g.id === id && fits(g));
    if (exact) return exact;
    if (!rule.gname) return null;
    const norm = s => String(s).replace(/\s+/g, '').toLowerCase();
    const hits = groups.filter(g => norm(g.name) === norm(rule.gname));
    // 同名默认组可能跨链。某条链暂未挂载时，不要用另一条链的同名组替代。
    if (hits.length === 1) return fits(hits[0]) ? hits[0] : null;
    const sameChain = hits.filter(g => rule.chain && g.chain === rule.chain);
    return sameChain.length === 1 ? sameChain[0] : null;
  }

  return { windows, options, duration, panelSize, panelLayout, walletColumns, PALETTE, newRule, defaults, migrate, load, save, resolveGroup };
})();
