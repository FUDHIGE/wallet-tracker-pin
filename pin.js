// WALLET TRACKER PIN（非 GMGN 官方）—— MAIN world，只读页面上已经显示的数据，不联网、不碰钱包。
// 设置由 bridge.js 写在 <html data-gmgn-pin>；提示音来自同环境先加载的 sounds.js（window.__gmgnSounds）。
(() => {
  if (window.__gmgnPin) return;
  window.__gmgnPin = true;

  const MAX_AGE = 30;          // 成交超过 30 秒不处理（刷新页面时不把旧单弹出来）
  const WARMUP_MS = 2500;      // 列表第一次出现后的预热期，只记录不提醒
  const MAX_PINS = 6;
  const MERGE_MS = 60000;      // 同一个币 60 秒内多个被提醒的钱包买入 = 共振

  const html = document.documentElement;
  const seen = new Set();
  let listSeenAt = 0;
  let cfgRaw = '', cfg = { enabled: true, volume: 0.7, rules: [] };
  let rulesKey = '';
  let member = new Map();      // 地址(小写) -> { rule, name }（按组的先后顺序，靠前的优先）
  let ruleCount = {};          // ruleId -> 钱包数
  let ruleLost = {};           // ruleId -> {被哪个组占走: [名字]}
  let pageGroups = [];         // 页面上读到的 GMGN 分组 [{id,name,count}]
  let lastScan = 0, scanOk = false, scanInfo = '', diag = {};
  const recent = new Map();    // token -> [{maker,name,t}]

  // ---------- 设置 ----------
  function readCfg() {
    const raw = html.dataset.gmgnPin || '';
    if (raw === cfgRaw) return;
    cfgRaw = raw;
    try { cfg = JSON.parse(raw); } catch { cfg = {}; }
    if (!Array.isArray(cfg.rules)) cfg.rules = [];
    const k = JSON.stringify(cfg.rules.map((r) => [r.id, r.on, r.src, r.gid, r.gname, r.list]));
    if (k !== rulesKey) { rulesKey = k; lastScan = 0; }
  }
  const ruleName = (r) => (r.src === 'custom' ? r.label || '自定义名单' : r.gname || '未选分组');

  // ---------- React fiber ----------
  const fiberOf = (el) => { for (const k in el) if (k.startsWith('__reactFiber')) return el[k]; return null; };
  function rootFiber() {
    const n = document.getElementById('__next') || document.getElementById('root');
    if (!n) return null;
    for (const k in n) if (k.startsWith('__reactContainer')) return n[k];
    return null;
  }

  // 兼容几种格式：钱包上带 group_ids / group_id / groups；或者分组对象里直接带地址列表。所有出现的地方合并。
  const ADDR_KEYS = ['following_address', 'wallet_address', 'address', 'wallet', 'maker'];
  const GROUP_KEYS = ['group_ids', 'group_id', 'groups', 'group_list', 'groupIds', 'group'];
  const isAddr = (s) => typeof s === 'string' && s.length >= 30 && s.length <= 70 && /^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{30,50})$/.test(s);
  const gidList = (v) => {
    if (v == null) return [];
    if (Array.isArray(v)) return v.flatMap((x) => (x && typeof x === 'object') ? [x.group_id ?? x.id] : [x]).filter((x) => x != null).map(String);
    if (typeof v === 'object') return [String(v.group_id ?? v.id)];
    return String(v).split(',').filter(Boolean);
  };
  const norm = (s) => String(s).replace(/\s+/g, '').toLowerCase();
  // GMGN 登录后可以同时选多条链，网址里的 chain= 只是其中一条，分组也是多链共用的。
  // 所以分组属于哪条链，按组里钱包来判断：钱包数据带链字段就用它；否则按地址格式，0x 开头是 EVM（只选了一条 EVM 链时就是那条），否则是 SOL。
  const EVM = ['bsc', 'eth', 'base', 'arbitrum', 'avalanche', 'monad', 'robinhood', 'xlayer', 'hyperevm', 'megaeth', 'stable', 'elysium', 'arc', 'blast'];
  function selChains() {           // 用户在 GMGN 上选中的链
    let arr = [];
    try {
      const j = JSON.parse(localStorage.getItem('chain-multi-select') || '{}');
      const sel = j.selections || {};
      arr = sel.walletTracking || sel.global || [];
    } catch { /* 没有就算了 */ }
    const q = new URLSearchParams(location.search).get('chain');
    if (!arr.length && q) arr = [q];
    if (!arr.length) { try { const s = localStorage.getItem('selected_chain'); if (s) arr = [s]; } catch { /* 读不到 */ } }
    return [...new Set(arr.map((x) => String(x).toLowerCase()))];
  }

  function scanGroups() {
    const root = rootFiber();
    const groups = new Map();        // group_id -> name
    const gChain = new Map();        // group_id -> chain（分组对象自带链字段时）
    const walletC = new Map();       // addr(lower) -> chain（钱包对象自带链字段时）
    const walletG = new Map();       // addr(lower) -> Set(group_id)
    const walletN = new Map();       // addr(lower) -> name
    let walletObjs = 0, sampleKeys = null, sampleG = null, n = 0, remarkMaps = 0;
    const markAtoms = [];                               // 这一轮看到的单钱包备注 atom（SOL / EVM 各自一张大表）
    let markStore = null;
    const visited = new WeakSet();
    const addWallet = (addr, gids, name) => {
      const k = addr.toLowerCase();
      if (!walletG.has(k)) walletG.set(k, new Set());
      gids.forEach((g) => walletG.get(k).add(g));
      if (name && !walletN.get(k)) walletN.set(k, name);
    };
    const visit = (v, depth) => {
      if (!v || typeof v !== 'object' || depth > 4 || visited.has(v)) return;
      if (v.$$typeof || v.nodeType || v.stateNode !== undefined || v.memoizedProps !== undefined) return;
      visited.add(v);
      if (Array.isArray(v)) { for (let i = 0; i < v.length && i < 3000; i++) visit(v[i], depth + 1); return; }
      const ak = ADDR_KEYS.find((k) => isAddr(v[k]));
      if (!ak) {                                                                    // 「地址 → 备注」字典：{ 地址: '备注' } 或 { 地址: { remark } }
        let hits = 0, tried = 0;
        for (const key in v) {
          if (++tried > 60) break;
          if (!isAddr(key)) continue;
          const val = v[key];
          const rm = typeof val === 'string' ? val : val && typeof val === 'object' && typeof (val.remark ?? val.mark) === 'string' ? (val.remark ?? val.mark) : '';
          if (rm && rm.trim() && rm.length <= 40) { hits++; remarkN.set(key.toLowerCase(), rm.trim()); }
        }
        if (hits) remarkMaps++;
      }
      if (!ak && 'group_id' in v && ('group_name' in v || 'name' in v)) {          // 分组对象
        const gid = String(v.group_id), gname = String(v.group_name ?? v.name).trim();
        groups.set(gid, gname);
        const ch = v.chain || v.chain_name || v.network;
        if (typeof ch === 'string' && ch) gChain.set(gid, ch.toLowerCase());
        for (const k in v) {
          const arr = v[k];
          if (Array.isArray(arr)) for (const x of arr.slice(0, 3000)) {
            const a = typeof x === 'string' ? x : x && ADDR_KEYS.map((q) => x[q]).find(isAddr);
            if (isAddr(a)) addWallet(a, [gid], x && (x.remark || x.name));
          }
        }
      }
      if (ak) {                                                                     // 钱包对象
        const gk = GROUP_KEYS.find((k) => k in v);
        const rm = typeof v.remark === 'string' ? v.remark.trim() : '';
        if (rm && rm.length <= 40) remarkN.set(v[ak].toLowerCase(), rm);           // GMGN「备注」里的名字，不一定在分组数据里
        if (gk) {
          walletObjs++;
          if (!sampleKeys) { sampleKeys = Object.keys(v).slice(0, 25); sampleG = JSON.stringify(v[gk]).slice(0, 80); }
          addWallet(v[ak], gidList(v[gk]), v.remark || v.name || v.following_name || v.nick_name || '');
          const wc = v.chain || v.chain_name || v.network;
          if (typeof wc === 'string' && wc) walletC.set(v[ak].toLowerCase(), wc.toLowerCase());
        }
      }
      let c = 0;
      for (const k in v) { if (c++ > 400) break; const x = v[k]; if (x && typeof x === 'object') visit(x, depth + 1); }
    };
    const stack = root ? [root] : [];
    while (stack.length && n < 40000) {
      const f = stack.pop(); n++;
      let h = f.memoizedState, i = 0;
      while (h && typeof h === 'object' && i++ < 60) {
        const hs = h.memoizedState;
        // GMGN 的备注存在 jotai store 里：成交行用 useAtomValue 读 [ {mark, emoji, color}, store, atom ]
        if (Array.isArray(hs) && hs.length === 3 && hs[0] && typeof hs[0].mark === 'string' && hs[1] && typeof hs[1].get === 'function' && hs[2] && typeof hs[2].read === 'function' && markAtoms.length < 40) { markStore = hs[1]; markAtoms.push(hs[2]); }
        visit(hs, 0);
        if (h.queue && h.queue.lastRenderedState !== h.memoizedState) visit(h.queue.lastRenderedState, 0);
        h = h.next;
      }
      if (f.sibling) stack.push(f.sibling);
      if (f.child) stack.push(f.child);
    }

    readMarks(markStore, markAtoms);

    // 每个分组有几个钱包（给设置面板的下拉框用）
    const cnt = new Map();
    for (const gs of walletG.values()) for (const g of gs) cnt.set(g, (cnt.get(g) || 0) + 1);
    // 只分 EVM 和 SOL：0x 地址是 EVM，其余是 SOL；钱包 / 分组自带链字段时按字段归类
    const fam = (c) => (EVM.includes(c) || c === 'evm' ? 'evm' : 'sol');
    const chainOf = (a) => (walletC.has(a) ? fam(walletC.get(a)) : a.startsWith('0x') ? 'evm' : 'sol');
    const gc = new Map();            // group_id -> Set(evm/sol)
    for (const [a, gs] of walletG) for (const g of gs) { if (!gc.has(g)) gc.set(g, new Set()); gc.get(g).add(chainOf(a)); }
    pageGroups = [...groups].map(([id, name]) => {
      const cs = gChain.has(id) ? [fam(gChain.get(id))] : [...(gc.get(id) || [])].sort();
      return { id, name, count: cnt.get(id) || 0, chains: cs, chain: cs.length === 1 ? cs[0] : cs.length ? 'multi' : '' };
    });
    const gChainOf = new Map(pageGroups.map((g) => [g.id, g.chain]));

    // 按组的先后顺序分配：一个钱包只归第一个命中的组
    const m = new Map(), rc = {}, lost = {};   // rc：真正按这个组提醒的钱包数；lost：被上面的组占走的 {ruleId: {winnerId: {n, names}}}
    for (const r of cfg.rules || []) {
      rc[r.id] = 0;
      if (!r.on) continue;
      const mine = new Set();
      const add = (a, name) => {
        const k = a.toLowerCase();
        if (mine.has(k)) return;
        mine.add(k);
        const nm = name || walletN.get(k) || remarkN.get(k) || '';
        const cur = m.get(k);
        if (!cur) { m.set(k, { rule: r, name: nm }); rc[r.id]++; return; }
        const w = cur.rule.id;
        const slot = ((lost[r.id] = lost[r.id] || {})[w] = lost[r.id][w] || { n: 0, names: [] });
        slot.n++;
        if (slot.names.length < 8) slot.names.push(nm || cur.name || short(a));
      };
      if (r.src === 'custom') {
        for (const line of String(r.list || '').split('\n')) {
          const [a, ...rest] = line.trim().split(/[\s,，]+/);
          if (isAddr(a)) add(a, rest.join(' '));
        }
      } else {
        let gid = r.gid && groups.has(String(r.gid)) ? String(r.gid) : null;
        if (!gid && r.gname) {
          // 名字兜底：多条链有同名分组时，优先同链的
          const hits = [...groups].filter(([, nm]) => norm(nm) === norm(r.gname));
          const hit = hits.find(([id]) => !r.chain || gChainOf.get(id) === r.chain) || (hits.length === 1 ? hits[0] : null);
          if (hit) gid = hit[0];
        }
        if (gid) for (const [a, gs] of walletG) if (gs.has(gid)) add(a);
      }
    }
    member = m; ruleCount = rc; ruleLost = lost;
    scanOk = groups.size > 0 || m.size > 0;
    scanInfo = groups.size ? `读到 ${groups.size} 个分组 / ${walletG.size} 个钱包` : '没读到 GMGN 分组（请打开「追踪」页面）';
    diag = {
      groups: [...groups].map(([id, nm]) => nm + '#' + id).slice(0, 20).join('，'),
      wallets: walletG.size, withGroup: [...walletG.values()].filter((s) => s.size).length, walletObjs, fibers: n,
      keys: sampleKeys ? sampleKeys.join(',') : '', g: sampleG || '',
      remarks: remarkN.size, remarkMaps, markDiag, lastName: lastNameDiag
    };
    lastScan = Date.now();
  }

  // ---------- 行和成交数据 ----------
  const remarkN = new Map();          // addr(lower) -> GMGN 备注（扫描页面时收集）
  // GMGN 备注表：单个钱包的备注 atom 是从一张「地址 → {mark}」的大表派生出来的。
  // 用一个记录依赖的 get 跑一遍这个 atom 的 read，就能找到那张大表，整表读出来。
  let markStore = null, markDiag = '';
  const markMaps = new Set();         // 找到的「地址 → {mark}」大表 atom
  function readMarks(store, atoms) {
    try {
      if (store && store !== markStore) { markStore = store; markMaps.clear(); }
      if (!markStore) { markDiag = '没找到备注 store（等有成交行出现）'; return; }
      for (const atom of atoms) {
        markStore && atom.read((a) => {
          const v = markStore.get(a);
          if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).slice(0, 5).some(isAddr)) markMaps.add(a);
          return v;
        }, { setSelf() {}, signal: new AbortController().signal });
      }
      let c = 0;
      for (const mAtom of markMaps) {
        const m = markStore.get(mAtom) || {};
        for (const k in m) {
          const v = m[k], rm = typeof v === 'string' ? v : v && typeof v.mark === 'string' ? v.mark : '';
          if (isAddr(k) && rm && rm.trim()) { remarkN.set(k.toLowerCase(), rm.trim()); c++; }
        }
      }
      markDiag = `备注表 ${markMaps.size} 张 / ${c} 条`;
    } catch (e) { markStore = null; markMaps.clear(); markDiag = '读备注表出错：' + e.message; }
  }
  let lastNameDiag = '';              // 诊断用：最近一条提醒的名字从哪来

  // 读成交行上 GMGN 实际显示的钱包名（就是列表里看到的备注 / 昵称）
  function rowName(row, it) {
    const mk = String(it.maker || '').toLowerCase();
    if (!row || !mk) return '';
    const sym = String(symOf(it) || '').toLowerCase();
    const bad = (t) => !t || t.length > 24 || /^[\d$.,%+\-\s]+$/.test(t) || /^\d+(\.\d+)?[smhdMKB]$/.test(t) || /\.{2,}|…/.test(t) || mk.startsWith(t.toLowerCase()) || t.toLowerCase() === sym || /^(买入|卖出|建仓|清仓|加仓|减仓|buy|sell)/i.test(t);
    // 1) 指向这个钱包地址的链接里的文字
    for (const a of row.querySelectorAll('a[href]')) {
      if (!a.getAttribute('href').toLowerCase().includes(mk)) continue;
      const t = a.textContent.trim();
      if (!bad(t)) return t;
    }
    // 2) 头像图片后面的第一段文字（GMGN 行的布局：头像 → 名字 → 动作）
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let pastImg = false, steps = 0;
    for (let n = walker.nextNode(); n && steps < 200; n = walker.nextNode(), steps++) {
      if (n.nodeType === 1) { if (n.tagName === 'IMG' || n.tagName === 'svg' && !pastImg && n.closest('[class*="avatar" i]')) pastImg = true; continue; }
      if (!pastImg) continue;
      const t = n.textContent.trim();
      if (!t) continue;
      return bad(t) ? '' : t;
    }
    return '';
  }
  const itemRemark = (it) => {
    const mi = it.maker_info || {};
    return [it.remark, it.maker_remark, it.wallet_remark, it.maker_name, mi.remark, mi.name, mi.twitter_name, mi.ens]
      .find((x) => typeof x === 'string' && x.trim()) || '';
  };

  function rows() {
    const set = new Set(document.querySelectorAll('a[data-sentry-component="TrackerListItem"]'));
    document.querySelectorAll('[data-testid="follow-tracking-row-side"]').forEach((e) => { const a = e.closest('a'); if (a) set.add(a); });
    return [...set].filter((r) => !r.closest('#gmgnpin-box'));
  }
  function itemOf(row) {
    let f = fiberOf(row);
    for (let i = 0; i < 8 && f; i++, f = f.return) {
      const p = f.memoizedProps;
      if (p) for (const k of ['item', 'record', 'data', 'trade']) {
        const v = p[k];
        if (v && typeof v === 'object' && v.maker && v.side) return v;
      }
    }
    return null;
  }
  const idOf = (it) => String(it.id || ((it.transaction_hash || it.tx_hash || '') + ':' + it.maker));
  const symOf = (it) => (it.base_token && it.base_token.symbol) || (it.token && it.token.symbol) || it.symbol || it.base_symbol || '?';
  const tokenOf = (it) => it.base_address || (it.base_token && it.base_token.address) || (it.token && it.token.address) || symOf(it);
  const usdOf = (it) => Number(it.amount_usd || it.cost_usd || it.usd || 0);
  const tsOf = (it) => { const t = Number(it.timestamp || it.ts || 0); return t > 1e12 ? t / 1000 : t; };
  const short = (a) => a.slice(0, 4) + '…' + a.slice(-4);
  const fmtUsd = (v) => (v >= 1000 ? '$' + (v / 1000).toFixed(1) + 'K' : '$' + Math.round(v));
  const secOf = (r) => Math.min(60, Math.max(1, Number(r.pinSec) || 10));

  // ---------- 样式 ----------
  const css = document.createElement('style');
  css.textContent = `
#gmgnpin-box{display:flex;flex-direction:column;gap:2px;margin:2px 0;flex:none}
.gmgnpin-row{position:relative !important;background:color-mix(in srgb,var(--gp-c) 14%,transparent) !important;border-radius:6px;
  box-shadow:inset 0 0 0 1.5px var(--gp-c),0 0 10px color-mix(in srgb,var(--gp-c) 45%,transparent) !important;transition:opacity .6s}
.gmgnpin-row.multi{box-shadow:inset 0 0 0 2px var(--gp-c),0 0 16px var(--gp-c) !important}
.gmgnpin-row.out{opacity:0}
.gmgnpin-tag{position:absolute;top:0;right:0;z-index:5;font:800 10px/14px -apple-system,"Microsoft YaHei","Segoe UI",sans-serif;color:#000;background:var(--gp-c);padding:0 6px;border-radius:0 6px 0 6px;pointer-events:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gmgnpin-dim{opacity:.3 !important}
.gmgnpin-tint{box-shadow:inset 3px 0 0 var(--gp-c) !important;background:color-mix(in srgb,var(--gp-c) 9%,transparent) !important}
#gmgnpin-top{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483646;display:flex;flex-direction:column;gap:6px;width:min(440px,calc(100vw - 24px));pointer-events:none}
#gmgnpin-side{position:fixed;top:64px;right:16px;z-index:2147483646;display:flex;flex-direction:column;gap:8px;width:300px;max-width:calc(100vw - 24px);pointer-events:none}
.gp-panel{--bg:rgba(14,16,20,.9);--fg:#e9edf2;--mut:#8b95a3;--ln:rgba(255,255,255,.06);
  pointer-events:auto;background:var(--bg);-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);color:var(--fg);
  border:1px solid color-mix(in srgb,var(--gp-c) 45%,transparent);border-radius:12px;overflow:hidden;
  box-shadow:0 10px 30px rgba(0,0,0,.38),0 0 22px color-mix(in srgb,var(--gp-c) 28%,transparent);
  font:12.5px/1.35 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Segoe UI",sans-serif;animation:gpIn .22s ease-out;transition:opacity .25s,transform .25s}
[data-theme=light] .gp-panel{--bg:rgba(255,255,255,.94);--fg:#14171c;--mut:#6b7380;--ln:rgba(0,0,0,.06);
  border-color:color-mix(in srgb,var(--gp-c) 70%,#000 0%);box-shadow:0 10px 30px rgba(20,30,50,.16),0 0 14px color-mix(in srgb,var(--gp-c) 35%,transparent)}
.gp-panel.out{opacity:0;transform:translateY(-6px)}
.gp-hd{display:flex;align-items:center;gap:7px;height:26px;padding:0 6px 0 10px;background:linear-gradient(90deg,color-mix(in srgb,var(--gp-c) 20%,transparent),transparent 75%)}
.gp-dot{width:7px;height:7px;border-radius:50%;background:var(--gp-c);box-shadow:0 0 8px var(--gp-c);flex:none}
.gp-name{font-weight:700;font-size:11.5px;letter-spacing:.2px}
.gp-n{font:700 10px/16px ui-monospace,Menlo,Consolas,monospace;color:#000;background:var(--gp-c);border-radius:8px;padding:0 5px;min-width:16px;text-align:center}
.gp-n:empty{display:none}
.gp-x{margin-left:auto;background:none;border:0;color:var(--mut);font-size:15px;line-height:1;cursor:pointer;padding:2px 5px;border-radius:5px;opacity:0;transition:opacity .15s}
.gp-panel:hover .gp-x{opacity:1}.gp-x:hover{background:var(--ln);color:var(--fg)}
.gp-line{display:flex;align-items:center;gap:7px;height:30px;padding:0 10px;border-top:1px solid var(--ln);cursor:pointer;white-space:nowrap;transition:background .15s,opacity .25s}
.gp-line:hover{background:color-mix(in srgb,var(--gp-c) 10%,transparent)}
.gp-line.hit{animation:gpHit 1s ease-out}
.gp-line.out{opacity:0}
.gp-ic{width:16px;height:16px;display:grid;place-items:center;border-radius:5px;flex:none}
.gp-ic svg{width:11px;height:11px}
.buy .gp-ic{color:#16c784;background:rgba(22,199,132,.16)}.sell .gp-ic{color:#ff4d6a;background:rgba(255,77,106,.16)}
.gp-sym{font-weight:800;font-size:13px;letter-spacing:.2px}
.multi .gp-sym{color:var(--gp-c);text-shadow:0 0 8px color-mix(in srgb,var(--gp-c) 60%,transparent)}
[data-theme=light] .multi .gp-sym{color:var(--fg);text-shadow:none;box-shadow:inset 0 -6px 0 color-mix(in srgb,var(--gp-c) 55%,transparent)}
.gp-who{color:var(--mut);overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
.gp-chip{display:inline-flex;align-items:center;gap:2px;font:700 10px/16px ui-monospace,Menlo,Consolas,monospace;color:#000;background:var(--gp-c);border-radius:8px;padding:0 6px 0 4px;flex:none}
.gp-chip svg{width:10px;height:10px}
.gp-usd{font:600 12px ui-monospace,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums;flex:none}
.gp-ago{font:11px ui-monospace,Menlo,Consolas,monospace;color:var(--mut);width:26px;text-align:right;flex:none}
.gp-more{font:600 10.5px/18px ui-monospace,Menlo,Consolas,monospace;color:var(--mut);text-align:center;border-top:1px solid var(--ln)}
.gp-more:empty{display:none}
@keyframes gpIn{from{opacity:0;transform:translateY(-8px)}}
@keyframes gpHit{0%{background:color-mix(in srgb,var(--gp-c) 38%,transparent)}100%{background:transparent}}
`;
  (document.head || html).appendChild(css);

  // ---------- 置顶 ----------
  // 置顶行的高度按「实际内容」定：量出所有可见文字 / 图片的上下范围，加上原来的上下内边距。
  // 这样不管原行的高度是写在外层容器上（复制后会塌掉），还是原行本身比内容高（复制后会多出空白），都能贴合内容、上下居中。
  function fitHeight(c, cs, origH) {
    const box = c.getBoundingClientRect();
    let top = Infinity, bot = -Infinity, n = 0;
    const walk = (el) => {
      for (const k of el.children) {
        if (++n > 400 || k.classList.contains('gmgnpin-tag')) continue;
        const b = k.getBoundingClientRect();
        if (!b.width || !b.height || getComputedStyle(k).visibility === 'hidden') continue;
        const leaf = !k.children.length || /^(IMG|SVG|svg|CANVAS|VIDEO)$/.test(k.tagName);
        if (leaf) { top = Math.min(top, b.top); bot = Math.max(bot, b.bottom); } else walk(k);
      }
    };
    walk(c);
    if (!isFinite(top)) { if (box.height < 8 && origH > 0) c.style.height = origH + 'px'; return; }
    const pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    const want = Math.ceil(bot - top + Math.max(pt, 6) + Math.max(pb, 6));
    if (Math.abs(box.height - want) <= 2) return;
    c.style.height = want + 'px'; c.style.minHeight = '0';
    c.style.paddingTop = Math.max(pt, 6) + 'px'; c.style.paddingBottom = Math.max(pb, 6) + 'px';
    // 内容不在中间时（比如原来靠上），改成竖向居中
    const b2 = c.getBoundingClientRect();
    let t2 = Infinity, d2 = -Infinity; n = 0;
    top = Infinity; bot = -Infinity; walk(c); t2 = top; d2 = bot;
    const gapTop = t2 - b2.top, gapBot = b2.bottom - d2;
    if (Math.abs(gapTop - gapBot) > 4) {
      const kids = [...c.children].filter((k) => !k.classList.contains('gmgnpin-tag'));
      if (kids.length === 1 && getComputedStyle(c).display.includes('flex') === false) {
        c.style.display = 'flex'; c.style.flexDirection = 'column'; c.style.justifyContent = 'center';
      } else c.style.alignItems = 'center';
      kids.forEach((k) => { if (getComputedStyle(k).height === b2.height + 'px') k.style.height = 'auto'; });
    }
  }

  function pinRow(row, it, rule, multi, label) {
    const list = row.closest('.g-table-recycler-scroll') || row.parentElement;
    if (!list || !list.parentElement) return;
    let box = document.getElementById('gmgnpin-box');
    if (!box || box.nextElementSibling !== list) {
      box && box.remove();
      box = document.createElement('div');
      box.id = 'gmgnpin-box';
      list.parentElement.insertBefore(box, list);
    }
    const c = row.cloneNode(true);
    // 虚拟列表的行高写在外层容器上，行本身是「撑满 + 上下居中」；单独复制出来会丢掉外层，所以把实际算出的高度和排版抄过来
    const cs = getComputedStyle(row), rect = row.getBoundingClientRect();
    ['display', 'flex-direction', 'flex-wrap', 'align-items', 'justify-content', 'align-content', 'gap', 'padding', 'box-sizing', 'font-size', 'line-height', 'color', 'text-decoration', 'font-family']
      .forEach((p) => c.style.setProperty(p, cs.getPropertyValue(p)));
    c.style.height = ''; c.style.minHeight = ''; c.style.maxHeight = '';
    c.style.width = '100%'; c.style.maxWidth = '100%';
    c.classList.add('gmgnpin-row');
    c.classList.remove('gmgnpin-dim', 'gmgnpin-tint');
    if (multi) c.classList.add('multi');
    c.style.setProperty('--gp-c', rule.color);
    c.style.transform = ''; c.style.top = ''; c.style.left = ''; c.style.right = ''; c.style.bottom = '';
    const tag = document.createElement('div');
    tag.className = 'gmgnpin-tag';
    tag.textContent = multi ? `${multi} 个钱包` : label;
    c.appendChild(tag);
    const key = rule.id + ':' + (it.side || '') + ':' + tokenOf(it);
    c.dataset.gpKey = key;
    box.querySelectorAll('.gmgnpin-row').forEach((x) => { if (x.dataset.gpKey === key) x.remove(); });
    const id = idOf(it);
    c.addEventListener('click', (e) => {
      const inner = e.target.closest('a');
      if (inner && inner !== c) return;
      const orig = rows().find((r) => { const x = itemOf(r); return x && idOf(x) === id; });
      if (orig) { e.preventDefault(); orig.click(); }
    });
    box.prepend(c);
    fitHeight(c, cs, rect.height);
    while (box.children.length > MAX_PINS) box.lastElementChild.remove();
    setTimeout(() => { c.classList.add('out'); setTimeout(() => c.remove(), 650); }, secOf(rule) * 1000);
  }

  // ---------- 弹出：每组一个面板，同一个币合并成一行 ----------
  // 同组连续来很多条时：同币的成交合并（钱包名叠加、金额累加），不同币各占一行，最多显示 3 行，其余折叠成「+N」。
  // 每行到时间各自消失；鼠标停在面板上时暂停消失。
  const MAX_LINES = 3;
  const panels = new Map();            // ruleId -> {el, lines: Map(key -> line), hover, total}
  const SVG = {
    buy: '<svg viewBox="0 0 12 12"><path d="M6 2.5 10 8H2z" fill="currentColor"/></svg>',
    sell: '<svg viewBox="0 0 12 12"><path d="M6 9.5 2 4h8z" fill="currentColor"/></svg>',
    ppl: '<svg viewBox="0 0 12 12" fill="currentColor"><circle cx="4.3" cy="4" r="2"/><circle cx="8.6" cy="4.6" r="1.6"/><path d="M.6 10.5c.3-2 1.8-3.3 3.7-3.3s3.4 1.3 3.7 3.3zM8.4 7.4c1.6 0 2.8 1.1 3 3.1H9c-.1-1.2-.5-2.3-1.2-3 .2 0 .4-.1.6-.1z"/></svg>'
  };
  function themeOf() {
    const t = cfg.theme || 'auto';
    if (t === 'light' || t === 'dark') return t;
    const m = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    if (m.length < 3 || m[3] === 0) return 'dark';
    return m[0] * 0.299 + m[1] * 0.587 + m[2] * 0.114 > 140 ? 'light' : 'dark';
  }
  function host(pos) {
    const id = pos === 'bar' ? 'gmgnpin-top' : 'gmgnpin-side';
    let h = document.getElementById(id);
    if (!h) { h = document.createElement('div'); h.id = id; document.body.appendChild(h); }
    h.dataset.theme = themeOf();
    return h;
  }
  const agoOf = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? s + 's' : Math.floor(s / 60) + 'm'; };
  const clickOrig = (id) => { const o = rows().find((r) => { const x = itemOf(r); return x && idOf(x) === id; }); if (o) o.click(); };

  function closePanel(id) {
    const p = panels.get(id); if (!p) return;
    panels.delete(id); p.el.classList.add('out'); setTimeout(() => p.el.remove(), 300);
  }
  function panelOf(rule, label) {
    const h = host(rule.popup);
    let p = panels.get(rule.id);
    if (p && p.el.parentElement !== h) { p.el.remove(); panels.delete(rule.id); p = null; }
    if (!p) {
      const el = document.createElement('div');
      el.className = 'gp-panel';
      el.innerHTML = '<div class="gp-hd"><i class="gp-dot"></i><span class="gp-name"></span><span class="gp-n"></span><button class="gp-x" title="关闭">×</button></div><div class="gp-lines"></div><div class="gp-more"></div>';
      p = { el, lines: new Map(), hover: false, total: 0 };
      const pp = p;
      el.addEventListener('mouseenter', () => { pp.hover = true; });
      el.addEventListener('mouseleave', () => { pp.hover = false; const t = Date.now() + 2500; pp.lines.forEach((l) => { l.until = Math.max(l.until, t); }); });
      el.querySelector('.gp-x').addEventListener('click', (e) => { e.stopPropagation(); closePanel(rule.id); });
      h.appendChild(el);
      panels.set(rule.id, p);
    }
    p.el.style.setProperty('--gp-c', rule.color);
    p.el.querySelector('.gp-name').textContent = label;
    return p;
  }
  function renderLine(l) {
    const e = l.el;
    e.textContent = '';
    const mk = (cls, txt, html) => { const x = document.createElement('span'); x.className = cls; if (html) x.innerHTML = html; if (txt) x.append(txt); e.appendChild(x); return x; };
    const multi = l.names.length > 1;
    mk('gp-ic', '', SVG[l.side]);
    mk('gp-sym', l.sym);
    mk('gp-who', multi ? (l.names.slice(0, 2).join('、') + (l.names.length > 2 ? ' 等' : '')) : `${l.names[0]} · ${l.act}`);
    if (multi) mk('gp-chip', String(l.names.length), SVG.ppl);
    mk('gp-usd', fmtUsd(l.usd));
    l.agoEl = mk('gp-ago', agoOf(l.t));
    e.classList.toggle('multi', multi);
    e.title = `${l.sym}：${l.names.join('、')}（${l.n} 笔，合计 ${fmtUsd(l.usd)}）`;
  }
  function layout(p) {
    const arr = [...p.lines.values()].sort((a, b) => b.t - a.t);
    const box = p.el.querySelector('.gp-lines');
    arr.slice(0, MAX_LINES).forEach((l, i) => { if (box.children[i] !== l.el) box.insertBefore(l.el, box.children[i] || null); });
    arr.slice(MAX_LINES).forEach((l) => l.el.remove());
    const more = arr.length - MAX_LINES;
    p.el.querySelector('.gp-more').textContent = more > 0 ? `+${more}` : '';
    p.el.querySelector('.gp-n').textContent = p.total > 1 ? String(p.total) : '';
  }
  function popup(rule, label, ev) {
    const p = panelOf(rule, label);
    const key = ev.side + ':' + ev.tok;
    let l = p.lines.get(key);
    if (!l) {
      l = { key, side: ev.side, sym: ev.sym, names: [], usd: 0, n: 0, el: document.createElement('div') };
      l.el.className = 'gp-line ' + ev.side;
      l.el.addEventListener('click', () => clickOrig(l.id));
      p.lines.set(key, l);
    }
    if (!l.names.includes(ev.name)) l.names.push(ev.name);
    Object.assign(l, { usd: l.usd + ev.usd, n: l.n + 1, act: ev.act, id: ev.id, t: Date.now(), until: Date.now() + secOf(rule) * 1000 });
    p.total++;
    renderLine(l);
    layout(p);
    l.el.classList.remove('hit'); void l.el.offsetWidth; l.el.classList.add('hit');
  }
  setInterval(() => {
    const now = Date.now();
    for (const [id, p] of panels) {
      if (!p.hover) for (const [k, l] of p.lines) if (now > l.until) {
        p.lines.delete(k); l.el.classList.add('out'); setTimeout(() => { l.el.remove(); layout(p); }, 260);
      }
      p.lines.forEach((l) => { if (l.agoEl) l.agoEl.textContent = agoOf(l.t); });
      if (!p.lines.size) setTimeout(() => { if (!p.lines.size) closePanel(id); }, 280);
    }
  }, 500);

  // ---------- 声音节流、系统通知合并 ----------
  const lastSnd = {};
  function sound(rule, multi) {
    if (!rule.sound || rule.sound === 'none' || !window.__gmgnSounds) return;
    const now = Date.now();
    if (!multi && now - (lastSnd[rule.id] || 0) < 700) return;      // 同组 0.7 秒内只响一次，共振除外
    lastSnd[rule.id] = now;
    window.__gmgnSounds.play(rule.sound, cfg.volume ?? 0.7, !!multi);
  }
  const nbuf = new Map();
  function notifyLater(rule, label, text) {
    let b = nbuf.get(rule.id);
    if (!b) {
      b = { items: [] }; nbuf.set(rule.id, b);
      setTimeout(() => {
        nbuf.delete(rule.id);
        const n = b.items.length;
        window.postMessage({ src: 'gmgn-pin', type: 'notify', title: n > 1 ? `${label} · ${n} 条` : label,
          body: b.items.slice(0, 3).join('\n') + (n > 3 ? `\n…还有 ${n - 3} 条` : '') }, location.origin);
      }, 1500);
    }
    b.items.push(text);
  }

  // ---------- 主循环 ----------
  function tick() {
    readCfg();
    const st = { chains: [...new Set(selChains().map((c) => (EVM.includes(c) ? 'evm' : 'sol')))], on: cfg.enabled !== false, scanOk, info: scanInfo, rows: 0, groups: pageGroups, counts: ruleCount, lost: ruleLost, total: member.size, diag };
    if (cfg.enabled === false) { html.dataset.gmgnPinStatus = JSON.stringify(st); return; }
    const rs = rows();
    st.rows = rs.length;
    if (!rs.length) {
      listSeenAt = 0;
      // 列表还没出来时，追踪页上也慢慢扫，让设置面板的分组下拉框有东西可选
      if (/follow/.test(location.pathname) && (!lastScan || Date.now() - lastScan > 10000)) {
        scanGroups();
        Object.assign(st, { scanOk, info: scanInfo, groups: pageGroups, counts: ruleCount, lost: ruleLost, total: member.size, diag });
      }
      html.dataset.gmgnPinStatus = JSON.stringify(st);
      return;
    }
    if (!listSeenAt) listSeenAt = Date.now();
    if (!lastScan || Date.now() - lastScan > (scanOk ? 60000 : 5000)) scanGroups();
    Object.assign(st, { scanOk, info: scanInfo, groups: pageGroups, counts: ruleCount, lost: ruleLost, total: member.size, diag });
    html.dataset.gmgnPinStatus = JSON.stringify(st);

    const warm = Date.now() - listSeenAt < WARMUP_MS;
    const now = Date.now() / 1000;
    for (const r of rs) {
      const it = itemOf(r);
      if (!it) continue;
      const maker = String(it.maker).toLowerCase();
      const hit = member.get(maker);
      // 列表行样式（虚拟列表复用 DOM，每次都重新判断）
      const style = hit ? hit.rule.row : 'none';
      r.classList.toggle('gmgnpin-dim', style === 'dim');
      r.classList.toggle('gmgnpin-tint', style === 'tint');
      if (style === 'tint') r.style.setProperty('--gp-c', hit.rule.color); else r.style.removeProperty('--gp-c');

      const id = idOf(it);
      if (seen.has(id)) continue;
      seen.add(id);
      if (seen.size > 5000) seen.delete(seen.values().next().value);
      if (warm || !hit) continue;
      const rule = hit.rule;
      const side = it.side === 'buy' ? 'buy' : it.side === 'sell' ? 'sell' : '';
      if (!side || (rule.sides !== 'both' && rule.sides !== side)) continue;
      if (now - tsOf(it) > MAX_AGE) continue;
      if (usdOf(it) < (Number(rule.minUsd) || 0)) continue;

      const label = ruleName(rule);
      // 名字优先级：自定义名单里写的 > GMGN 备注 > 成交行上显示的名字 > 成交数据里的名字 > 分组数据里的名字 > 缩写地址
      const mkl = String(it.maker || '').toLowerCase();
      const cands = [['名单', rule.src === 'custom' && hit.name], ['备注', remarkN.get(mkl)], ['行', rowName(r, it)], ['成交', itemRemark(it)], ['分组', hit.name]];
      const pick = cands.find((c) => c[1]);
      const name = pick ? pick[1] : short(it.maker);
      lastNameDiag = `${short(it.maker)} → ${name}（来源：${pick ? pick[0] : '地址'}）；行文字：${(r.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60)}`;
      diag.lastName = lastNameDiag;
      const tok = tokenOf(it), sym = symOf(it);
      let multi = 0;
      if (side === 'buy') {
        const lst = (recent.get(tok) || []).filter((x) => Date.now() - x.t < MERGE_MS && x.maker !== maker);
        lst.push({ maker, name, t: Date.now() });
        recent.set(tok, lst);
        multi = lst.length >= 2 ? lst.length : 0;
      }
      const act = side === 'buy' ? (Number(it.is_open_or_close) === 1 ? '建仓' : '买入') : (Number(it.is_open_or_close) === 1 ? '清仓' : '卖出');
      const text = multi ? `${multi} 个钱包买入 ${sym}（${recent.get(tok).map((x) => x.name).join('、')}）` : `${name} ${act} ${sym} ${fmtUsd(usdOf(it))}`;

      if (rule.pin) pinRow(r, it, rule, multi, label);
      if (rule.popup === 'bar' || rule.popup === 'toast') popup(rule, label, { side, tok, sym, name, usd: usdOf(it), act, id });
      sound(rule, multi);
      if (rule.notify && document.hidden) notifyLater(rule, label, text);
    }
  }

  let pending = false, last = 0;
  const run = () => {
    if (pending) return;
    const wait = Math.max(0, 250 - (Date.now() - last));
    pending = true;
    setTimeout(() => { pending = false; last = Date.now(); try { tick(); } catch (e) { /* 页面结构变了时安静失败 */ } }, wait);
  };

  // 点了按钮 / 菜单 / 勾选框（比如把钱包加进分组）后马上重扫名单；GMGN 要等接口返回才更新，所以分三次扫
  let rescanTimers = [];
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.closest('#gmgnpin-box, #gmgnpin-top, #gmgnpin-side')) return;
    if (!t.closest('button, [role="button"], [role="menuitem"], [role="menuitemcheckbox"], [role="option"], [role="checkbox"], [role="switch"], [role="tab"], input, label, li')) return;
    rescanTimers.forEach(clearTimeout);
    rescanTimers = [600, 2000, 5000].map((d) => setTimeout(() => { lastScan = 0; run(); }, d));
  }, true);

  new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
  setInterval(run, 1500);
  run();
})();
