// ISOLATED：设置、名单匹配和诊断状态留在扩展中。页面可见渲染出来的提醒。
(() => {
  if (window.__gmgnPin) return;
  window.__gmgnPin = true;

  const MAX_AGE = 30;          // 成交超过 30 秒不处理（刷新页面时不把旧单弹出来）
  const WARMUP_MS = 2500;      // 列表第一次出现后的预热期，只记录不提醒
  const MAX_PINS = 6;
  const MERGE_MS = 60000;      // 同一个币 60 秒内多个被提醒的钱包买入 = 共振

  const html = document.documentElement;
  const seen = new Set();
  let rowTrades = new WeakMap();
  let listSeenAt = 0, nextRefresh = 0;
  let cfg = { enabled: false, rules: [] };
  let member = new Map();      // 地址(EVM 小写) -> { rule, name }（按组的先后顺序，靠前的优先）
  let ruleCount = {};          // ruleId -> 钱包数
  let ruleLost = {};           // ruleId -> winnerId -> { n, names }
  let pageGroups = [];         // 页面上读到的 GMGN 分组 [{id,name,count}]
  let lastScan = 0, scanOk = false, scanInfo = '', diag = {};
  const recent = new Map();    // token -> [{maker,name,t}]

  const ruleName = (r) => (r.src === 'custom' ? r.label || '自定义名单' : r.gname || '未选分组');

  const isAddr = (s) => typeof s === 'string' && s.length >= 30 && s.length <= 70 && /^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{30,50})$/.test(s);
  const addressKey = a => a.startsWith('0x') ? a.toLowerCase() : a;
  const addressFamily = WtpResonance.family;
  const text = (v, n = 100) => typeof v === 'string' ? v.slice(0, n) : '';
  // 兼容 GMGN 多选记录、对象数组、布尔映射和旧版字符串。未知值不能默认归到 SOL。
  const evmChains = new Set(('evm eth ethereum bsc bnb bnbchain binance base arb arbitrum avalanche avax op optimism polygon matic ' +
    'monad robinhood rbh robinhood-chain robinhood_chain xlayer ink hyperevm megaeth stable elysium arc blast linea scroll zksync fantom sonic mantle unichain ' +
    '1 10 56 130 137 143 196 250 324 999 5000 8453 42161 43114 59144 81457 534352').split(' '));
  function families(value) {
    const out = new Set();
    function parse(v, depth = 0) {
      if (v == null || depth > 5) return;
      const next = x => parse(x, depth + 1);
      if (Array.isArray(v)) { v.slice(0, 100).forEach(next); return; }
      if (typeof v === 'object') {
        if (v.enabled === false || v.selected === false || v.checked === false) return;
        for (const [key, val] of Object.entries(v).slice(0, 100)) {
          if (/^(chain(s|_?id|_?name)?|network|value|id|name|key|selected|list)$/i.test(key)) next(val);
          else if (val === true || val === 1 || val?.selected || val?.enabled) next(key);
        }
        return;
      }
      if (typeof v !== 'string' && typeof v !== 'number') return;
      const raw = String(v).trim();
      if (/^["\[{]/.test(raw)) { try { next(JSON.parse(raw)); } catch {} return; }
      for (let key of raw.toLowerCase().replace(/\bx layer\b/g,'xlayer').split(/[,，|+\s;/]+/)) {
        if (/^0x[\da-f]+$/.test(key)) key = String(Number(key));
        const net = WtpResonance.network(key);
        if (net === 'sol' || net === 'tron') out.add(net);
        else if (evmChains.has(net) || evmChains.has(key)) out.add('evm');
      }
    }
    parse(value);
    return [...out].sort();
  }
  function selChains() {
    if(winScope)return winScope.chains?families([...winScope.chains]):[];
    try {
      const j = JSON.parse(localStorage.getItem('chain-multi-select') || '{}');
      const state = j?.state ?? j;
      const sel = state?.selections ?? state;
      for (const entry of [sel?.walletTracking, sel?.wallet_tracking, sel?.global, sel]) {
        const cs = families(entry);
        if (cs.length) return cs;
      }
    } catch {}
    const query = families(new URLSearchParams(location.search).getAll('chain'));
    if (query.length) return query;
    try { return families(localStorage.getItem('selected_chain')); } catch { return []; }
  }

  // 本地验收页只显示 GMGN 自身的汇总数字。绝不向页面输出扩展规则、备注或自定义名单。
  let checkPanel;
  function showCoverage() {
    if (location.hash !== '#wtp-check' || !cfg.enabled) {
      checkPanel?.remove();
      checkPanel = null;
      return;
    }
    if (!checkPanel) {
      checkPanel = document.createElement('aside');globalThis.WtpLang?.watch(checkPanel);
      checkPanel.setAttribute('aria-label','钱包追踪读取核对');
      checkPanel.style.cssText = 'position:fixed;z-index:2147483647;bottom:42px;left:12px;padding:12px;color:white;background:#142322;border-radius:10px;font:13px/1.6 sans-serif;pointer-events:none;white-space:pre-line';
      document.body.appendChild(checkPanel);
    }
    const groups = pageGroups.filter(g=>g.chain==='sol');
    const summary = groups.map(g=>g.count+'/'+(g.expected ?? '—')).join('  ');
    const label = [
      '猫宁古耐 ' + build + ' · 名单核对 · 主链 ' + (diag.primary || '—'),
      'SOL ' + (diag.walletCounts?.sol || 0) + ' · EVM ' + (diag.walletCounts?.evm || 0) + (diag.walletCounts?.tron ? ' · TRON '+diag.walletCounts.tron : '') + ' · 侧栏 ' + diag.sidebarSize,
      'SOL 已读 / 分组人数  ' + (summary || '未显示'),
      '钱包标签 ' + (diag.walletCount ?? '—') + ' · ' + (diag.restored?.includes('SOL') ? '本机保存' : diag.synced ? (diag.solReview ? '追踪页同步 · 待核对' : '追踪页同步') : '本页读取'),
      '追踪记录 ' + diag.typedSol + ' · 候选 ' + diag.solCandidates + (diag.retained ? ' · 已保留折叠名单' : '')
    ].join('\n');
    if (checkPanel.textContent !== label) checkPanel.textContent = label;
  }
  const build = typeof chrome !== 'undefined' ? chrome.runtime?.getManifest?.().version || '' : '';
  const solSectionSelector = '[data-testid="follow-tracking-group-multichain-sidebar"] [data-testid="follow-tracking-group-section-sol"]';
  const solHeaderSelector = '[data-testid="follow-tracking-group-section-header-sol"]';
  const solBodySelector = '[data-testid="follow-tracking-group-embedded"],[data-testid^="follow-tracking-group-item-"]';
  // 收起时 GMGN 会卸载整份 SOL 名单。只在当前标签、同一侧栏节点内保留人数已核实的成员。
  // 重新展开以新数据为准，不合并已移出分组的钱包。暂停或离开追踪页后清空。
  let solSnapshot = null;
  let openedSections = new WeakSet();
  function reconcileSol(groups, walletG, walletN) {
    const section = location.pathname === '/follow' && document.querySelector(solSectionSelector);
    if (!section || solSnapshot?.section !== section) solSnapshot = null;
    if (!section) return false;
    if (section.querySelector(solBodySelector)) {
      openedSections.add(section);
      const visible = pageGroups.filter(g => g.section && g.chain === 'sol');
      solSnapshot = verifiedSol(visible, walletG, walletN);
      if (solSnapshot) solSnapshot.section = section;
      return false;
    }
    if (!solSnapshot) {
      // 首次进入时，若 SOL 原本折叠，仅展开一次。点击其他区域、选择分组及交易操作不在此处触发。
      if (!openedSections.has(section)) {
        openedSections.add(section);
        setTimeout(() => {
          if (!cfg.enabled || location.pathname !== '/follow' || section !== document.querySelector(solSectionSelector) ||
              section.querySelector(solBodySelector) || diag.walletCounts?.sol) return;
          const header = section.querySelector(solHeaderSelector);
          if (header?.tagName === 'DIV' && header.parentElement === section &&
              /^SOL\s*\(/i.test(header.textContent.trim()) && !header.closest('a,button,form,[role="button"]')) {
            header.click();
          }
        }, 900);
      }
      return false;
    }
    // 收起后若仍有新的权威成员表（例如切回主链），优先采用实时结果。
    if (pageGroups.some(g => g.chain === 'sol' && g.count > 0)) {
      solSnapshot = null;
      return false;
    }
    useRoster(solSnapshot, groups, walletG, walletN);
    return true;
  }
  function verifiedSol(visible, walletG, walletN) {
    const ids = new Set(visible.map(g => g.id));
    const records = [], counts = new Map();
    for (const [a, memberships] of walletG) {
      if (addressFamily(a)!=='sol') continue;
      const matched = [...memberships].filter(id => ids.has(id));
      for (const id of matched) counts.set(id, (counts.get(id) || 0) + 1);
      if (matched.length) records.push([a, matched, walletN.get(a)]);
    }
    const complete = visible.length && records.length &&
      visible.every(g => g.expected === g.count && (counts.get(g.id) || 0) === g.count);
    return complete ? { groups: visible, records } : null;
  }
  function useRoster(snapshot, groups, walletG, walletN) {
    for (const g of snapshot.groups) {
      if (!groups.has(g.id)) pageGroups.push(g);
      else Object.assign(pageGroups.find(x => x.id === g.id), g);
      groups.set(g.id, g.name);
    }
    for (const [a, memberships, name] of snapshot.records) {
      if (!walletG.has(a)) walletG.set(a, new Set());
      for (const id of memberships) walletG.get(a).add(id);
      if (name && !walletN.has(a)) walletN.set(a, name);
    }
  }

  // 浮窗有时只有 EVM 成员。只在当前页完全缺少 SOL 时复用追踪页核对过的实际成员。
  // 15 分钟只提示重新核对。读缓存不更新核对时间，名单随扩展会话清空。
  const SOL_REVIEW_MS = 15 * 60 * 1000;
  const needsSolReview = snapshot => !!snapshot && Date.now() - snapshot.verifiedAt >= SOL_REVIEW_MS;
  let syncedSol = null, requestScope = '', requestedAt = 0, requestId = 0;
  let lastPublish = '', publishedAt = 0;
  const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  function syncSol(data, groups, walletG, walletN, retained) {
    const scope = pageGroups.filter(g => g.chain === 'evm' && g.count && uuid.test(g.id)).map(g=>g.id).sort();
    const key = scope.join(',');
    if (requestScope !== key) {
      requestScope = key;
      requestId++;
      syncedSol = null;
      requestedAt = 0;
    }
    if (!key || !cfg.enabled || !TrackerBridge.solSession) return false;
    const visible = pageGroups.filter(g=>g.chain === 'sol' && g.expected != null);
    if (location.pathname === '/follow' && !retained && visible.length && visible.every(g=>uuid.test(g.id))) {
      const snapshot = verifiedSol(visible, walletG, walletN);
      if (snapshot || visible.every(g=>g.expected === 0 && g.count === 0)) {
        const message = {type:'publishSol', scope,
          groups:visible.map(({id,name,count})=>({id,name,count})),
          records:(snapshot?.records || []).map(([a,ids])=>[a,ids])};
        const fingerprint = JSON.stringify(message);
        if (fingerprint !== lastPublish || Date.now() - publishedAt > 60000) {
          lastPublish = fingerprint;
          publishedAt = Date.now();
          TrackerBridge.solSession(message).then(ok => { if (!ok && lastPublish === fingerprint) lastPublish = ''; });
        }
      }
    }
    // 不以缓存填补部分名单，避免把刚移除的钱包补回去。
    if (location.pathname === '/follow' || visible.length || data.diag?.typedSol ||
        [...walletG.keys()].some(a => addressFamily(a)==='sol')) {
      syncedSol = null;
      requestedAt = 0;
      requestId++;
      return false;
    }
    if (Date.now() - requestedAt >= 4000) {
      const id = ++requestId;
      requestedAt = Date.now();
      TrackerBridge.solSession({type:'readSol',scope}).then(value => {
        if (id !== requestId || !cfg.enabled) return;
        const next = value?.scope === key && Number.isSafeInteger(value.verifiedAt) && value.verifiedAt > 0 && value.verifiedAt <= Date.now() && value.records?.length ? value : null;
        if (next?.verifiedAt === syncedSol?.verifiedAt) return;
        syncedSol = next;
        lastScan = 0;
        run();
      });
    }
    if (!syncedSol || syncedSol.verifiedAt > Date.now()) return false;
    if (data.diag?.primary === 'sol' && data.diag.walletCount != null &&
        data.diag.walletCount !== syncedSol.records.length) return false;
    if (syncedSol.groups.some(g => groups.has(g.id) && pageGroups.some(x => x.id === g.id && x.count))) return false;
    return true;
  }
  const count = (v) => Number.isSafeInteger(v) && v >= 0 ? v : 0;
  // F5 后只要 SOL 标签已有数量但还没有名单，短时主动重读。EVM 先到不代表两链都就绪。
  let solMissingAt=0;
  let screen='',winScope=null;
  let automatic = null;
  function scanGroups(manual=false) {
    const data = TrackerBridge.readGroups();
    const groups = new Map(), walletG = new Map(), walletN = new Map();
    pageGroups = [];
    if (Array.isArray(data?.groups)) for (const g of data.groups) {
      const id = text(g?.id, 80), name = text(g?.name, 120);
      if (!id || !name || groups.has(id)) continue;
      groups.set(id, name);
      pageGroups.push({ id, name, count: count(g.count), section: g.section === true,
        expected: Number.isSafeInteger(g.expected) && g.expected >= 0 ? g.expected : null, chain: ['evm', 'sol', 'tron', 'multi'].includes(g.chain) ? g.chain : '' });
    }
    if (Array.isArray(data?.wallets)) for (const entry of data.wallets) {
      if (!Array.isArray(entry)) continue;
      const [addr, ids, name] = entry;
      if (!isAddr(addr) || !Array.isArray(ids)) continue;
      const key = addressKey(addr);
      walletG.set(key, new Set(ids.filter((id) => groups.has(id))));
      if (text(name)) walletN.set(key, text(name));
    }

    // 必须先冻结当前页的分组证据，禁止用补回的 EVM 组证明 SOL 名单属于当前账号，反之亦然。
    const sidebarNets=new Map();
    if(Array.isArray(data?.groups))for(const g of data.groups){
      if(g?.section===true&&['sol','bsc'].includes(g.sidebarNet))sidebarNets.set(g.id,g.sidebarNet);
    }
    const liveGroups=pageGroups.map(g=>({...g,sidebarNet:sidebarNets.get(g.id)||''}));
    const readCounts={sol:0,evm:0,tron:0};
    for(const a of walletG.keys())readCounts[addressFamily(a)]++;
    const restored=[],rosterStatus=[];
    let receipt;
    if(automatic&&data&&cfg.enabled){
      try { receipt=automatic.save(data,liveGroups,manual); } catch { rosterStatus.push('页面数据未通过校验'); }
    }
    const retained = data ? reconcileSol(groups, walletG, walletN) : false;

    const candidate = data && syncSol(data, groups, walletG, walletN, retained) ? syncedSol : null;
    const review = needsSolReview(candidate);
    const synced = !!candidate;
    if (synced) {
      useRoster({groups:candidate.groups.map(g=>({...g,chain:'sol',section:false,expected:null})),
        records:candidate.records}, groups, walletG, walletN);
    }
    if(automatic&&data&&cfg.enabled){
      for(const net of WtpRoster.families){
        const title=net.toUpperCase(), saved=automatic.saved[net];
        if(automatic.errors[net])rosterStatus.push(title+' '+automatic.errors[net]);
        if(!saved)continue;
        if(net==='sol'&&retained)continue;
        const state=WtpRoster.match(saved,net,data,liveGroups);
        if(!state)continue;
        if(state!=='active'){rosterStatus.push(title+' '+state);continue;}
        if(net==='sol'&&synced){
          // 会话名单优先。仅给同一分组内仍存在的地址补上已保存备注。
          for(const [a,ids,n] of saved.records){
            if(n&&!walletN.has(a)&&ids.some(id=>walletG.get(a)?.has(id)))walletN.set(a,n);
          }
          continue;
        }
        const cachedGroups=saved.groups.map(g=>({...g,section:false,expected:null}));
        useRoster({groups:cachedGroups,records:saved.records},groups,walletG,walletN);
        restored.push(title);
        rosterStatus.push(title+' 本机名单 '+saved.records.length+' 个 · '+new Date(saved.at).toLocaleString(globalThis.WtpLang?.locale||'zh-CN',{hour12:false}));
      }
    }
    // 按组的先后顺序分配：一个钱包只归第一个命中的组
    const m = new Map(), rc = {}, lost = {};   // rc：真正按这个组提醒的钱包数；lost：被上面的组占走的 {ruleId: {winnerId: {n, names}}}
    for (const r of cfg.rules || []) {
      rc[r.id] = 0;
      if (!r.on) continue;
      const mine = new Set();
      const add = (a, name) => {
        const k = addressKey(a);
        if (mine.has(k)) return;
        mine.add(k);
        const nm = name || (r.src === 'custom' ? '' : walletN.get(k)) || '';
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
        const gid = GP.resolveGroup(pageGroups, r)?.id;
        if (gid) for (const [a, gs] of walletG) if (gs.has(gid)) add(a);
      }
    }
    member = m; ruleCount = rc; ruleLost = lost;
    // 名单由原版完成折叠保留、会话同步和优先级匹配后，共振仅消费结果。
    feed('roster',pageGroups,walletG,walletN,cfg.rules,data?.resonanceOnly);
    const walletCounts = {sol: 0, evm: 0, tron: 0};
    for (const key of walletG.keys()) walletCounts[addressFamily(key)]++;
    scanOk = walletG.size > 0 || m.size > 0;
    scanInfo = groups.size ? `读到 ${groups.size} 个分组 / ${walletG.size} 个钱包` : '没读到 GMGN 分组（请打开「追踪」页面）';
    diag = {
      ...(GP.windows?{screen}:{}),
      readCounts,restored,rosterStatus:rosterStatus.join(' · '),
      ...(synced ? {solVerifiedAt:candidate.verifiedAt,solReview:review} : {}),
      groups: [...groups].map(([id, nm]) => nm + '#' + id).slice(0, 20).join('，'),
      primary: /^[a-z0-9_-]{1,18}$/.test(data?.diag?.primary || '') ? data.diag.primary : '',
      walletCount: Number.isSafeInteger(data?.diag?.walletCount) ? count(data.diag.walletCount) : null,
      typedSol: count(data?.diag?.typedSol), sidebarSize:count(data?.diag?.sidebarSize), retained, synced, build,
      scoped: count(data?.diag?.scoped), limitReached: data?.diag?.limitReached === true,
      solCandidates: count(data?.diag?.solCandidates), walletCounts, wallets: walletG.size, withGroup: [...walletG.values()].filter((s) => s.size).length,
      walletObjs: count(data?.diag?.walletObjs), fibers: count(data?.diag?.fibers),
      keys: text(data?.diag?.keys, 500), g: text(data?.diag?.g),
      remarks: count(data?.diag?.remarks), remarkMaps: count(data?.diag?.remarkMaps),
      markDiag: text(data?.diag?.markDiag), lastName: lastNameDiag
    };
    if (!data) scanInfo = '未收到分组数据，请刷新追踪页';
    const recovery=data?.diag?.recovery;
    diag.followPage=location.pathname==='/follow';
    diag.solSource=['counter','table'].includes(recovery?.source)?recovery.source:'';
    diag.solCounters=Math.min(count(recovery?.readers),12);
    diag.solConflict=recovery?.rejected===true;
    diag.solWaiting=diag.followPage && !restored.includes('SOL') && !synced && !retained &&
      ((diag.primary==='sol' && diag.walletCount>0 && !walletCounts.sol) ||
       pageGroups.some(g=>g.chain==='sol' && g.expected>g.count));
    lastScan = Date.now();
    solMissingAt=diag.solWaiting?(solMissingAt||lastScan):0;
    showCoverage();
    return receipt;
  }

  let lastNameDiag = '';              // 诊断用：最近一条提醒的名字从哪来

  const quoteSelector = '[data-testid="quote-token-tag"]';
  // 读成交行上 GMGN 实际显示的钱包名（就是列表里看到的备注 / 昵称）
  function rowName(row, it) {
    const mk = String(it.maker || '').toLowerCase();
    if (!row || !mk) return '';
    const sym = String(symOf(it) || '').toLowerCase();
    const bad = (t) => !t || /^(?:mc(?:ap)?|market\s*cap|市值)\s*[:：$]/i.test(t) || t.length > 24 || /^[\d$.,%+\-\s]+$/.test(t) || /^\d+(\.\d+)?[smhdMKB]$/.test(t) || /\.{2,}|…/.test(t) || mk.startsWith(t.toLowerCase()) || t.toLowerCase() === sym ||
      /^(?:🟢|🔴)?\s*(买入|卖出|建仓|清仓|加仓|减仓|买(?=\s)|卖(?=\s)|buy|sell)/i.test(t);
    // 1) 指向这个钱包地址的链接里的文字
    for (const a of row.querySelectorAll('a[href]')) {
      if (a.closest(quoteSelector) || !(mk.startsWith('0x') ? a.getAttribute('href').toLowerCase().includes(mk) : a.getAttribute('href').includes(it.maker))) continue;
      const t = a.textContent.trim();
      if (!bad(t)) return t;
    }
    // 2) 头像图片后面的第一段文字（GMGN 行的布局：头像 → 名字 → 动作）
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      // 底池图标及文字不能作为头像和钱包备注的候选。
      acceptNode: n => n.nodeType === 1 && n.matches(quoteSelector) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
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

  function rows() {
    const set = new Set(document.querySelectorAll('a[data-sentry-component="TrackerListItem"]'));
    document.querySelectorAll('[data-testid="follow-tracking-row-side"]').forEach((e) => { const a = e.closest('a'); if (a) set.add(a); });
    return [...set].filter((r) => !r.closest('#gmgnpin-box'));
  }
  function itemOf(row) {
    const it = TrackerBridge.readTrade(row);
    if (!isAddr(it?.maker) || !text(it.id) || !['buy', 'sell'].includes(it.side) ||
        !Number.isFinite(it.timestamp) || !Number.isFinite(it.amount_usd)) return null;
    const chain = WtpResonance.network(it.chain) || text(it.chain, 18);
    if (WtpResonance.knownNetwork(chain)) {
      const family = chain === 'tron' || chain === 'sol' ? chain : 'evm';
      if (addressFamily(it.maker) !== family || (isAddr(it.base_address) && addressFamily(it.base_address) !== family)) return null;
    }
    return {
      maker: it.maker, id: text(it.id, 220), side: it.side, symbol: text(it.symbol, 256) || '?',
      base_address: isAddr(it.base_address) ? it.base_address : '', timestamp: it.timestamp, amount_usd: it.amount_usd,
      chain, logo: text(it.logo, 512),
      ...(it.calloutAddressConflict?{calloutAddressConflict:true}:{}),
      ...(Array.isArray(it.calloutNetworks)?{calloutNetworks:it.calloutNetworks.slice(0,40)}:{}),
      pad: it.pad==='flap'||it.pad==='four'?it.pad:'',
      market_cap: Number.isFinite(it.market_cap) && it.market_cap > 0 ? it.market_cap : null,
      is_open_or_close: it.is_open_or_close === 1, remark: text(it.remark), mark: text(it.mark)
    };
  }
  // 单笔成交链和钱包所属的地址类型分开显示。
  const chainLabel = WtpResonance.chainLabel;
  const symOf = (it) => it.symbol;
  // 同一交易可涉及多个钱包和方向。reader 在没有 ID 和哈希时只返回 ":钱包"，
  // 此时用成交时间和金额区分后续交易，不修改传给其他模块的原始 ID。
  function tradeOf(it) {
    const maker = addressKey(it.maker);
    const suffix = ':' + it.maker;
    const id = it.id.endsWith(suffix) ? it.id.slice(0, -suffix.length) : it.id;
    return maker + ':' + it.side + ':' + (id ? 'id:' + id : 'time:' + it.timestamp + ':' + it.amount_usd);
  }
  // 只按链和合约聚合。身份不完整的记录按笔分开，不拿币名当合约。
  const assetKey = it => it.chain && it.base_address ? it.chain + ':' + addressKey(it.base_address) : '';
  const idOf = (it, trade = tradeOf(it)) => (assetKey(it) || 'trade:' + it.chain) + ':' + trade;
  const tokenOf = it => assetKey(it) || idOf(it);
  const usdOf = (it) => it.amount_usd;
  const tsOf = (it) => it.timestamp;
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
#gmgnpin-alerts{position:fixed;inset:10px 0 auto;z-index:2147483646;display:grid;grid-template-columns:minmax(0,1fr);pointer-events:none}
#gmgnpin-top,#gmgnpin-side{display:flex;flex-direction:column;grid-area:1/1;align-self:start;max-width:calc(100vw - 24px)}
#gmgnpin-top{justify-self:center;width:464px;gap:6px}
#gmgnpin-side{justify-self:end;width:410px;gap:8px;margin:54px 16px 0 0}
@media(max-width:1336px){
  #gmgnpin-alerts:has(#gmgnpin-top:not(:empty)) #gmgnpin-side{grid-row:2;margin-top:8px}
}
.gp-panel{--bg:rgba(27,34,33,.96);--fg:#f2f5f4;--mut:#a2b0ab;--ln:rgba(255,255,255,.06);
  pointer-events:auto;background:var(--bg);-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);color:var(--fg);
  border:1px solid color-mix(in srgb,var(--gp-c) 45%,transparent);border-radius:12px;overflow:hidden;
  box-shadow:0 10px 30px rgba(0,0,0,.38),0 0 22px color-mix(in srgb,var(--gp-c) 28%,transparent);
  font:12.5px/1.35 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Segoe UI",sans-serif;animation:gpIn .22s ease-out;transition:opacity .25s,transform .25s}
[data-theme=light] .gp-panel{--bg:rgba(255,255,255,.96);--fg:#151d1c;--mut:#62706b;--ln:rgba(0,0,0,.06);
  border-color:color-mix(in srgb,var(--gp-c) 70%,#000 0%);box-shadow:0 10px 30px rgba(20,30,50,.16),0 0 14px color-mix(in srgb,var(--gp-c) 35%,transparent)}
.gp-panel.out{opacity:0;transform:translateY(-6px)}
.gp-hd{display:flex;align-items:center;gap:7px;height:26px;padding:0 6px 0 10px;background:linear-gradient(90deg,color-mix(in srgb,var(--gp-c) 20%,transparent),transparent 75%)}
.gp-dot{width:7px;height:7px;border-radius:50%;background:var(--gp-c);box-shadow:0 0 8px var(--gp-c);flex:none}
.gp-name{font-weight:700;font-size:11.5px;letter-spacing:.2px}
.gp-n{font:700 10px/16px ui-monospace,Menlo,Consolas,monospace;color:#000;background:var(--gp-c);border-radius:8px;padding:0 5px;min-width:16px;text-align:center}
.gp-n:empty{display:none}
.gp-x{margin-left:auto;background:none;border:0;color:var(--mut);font-size:15px;line-height:1;cursor:pointer;padding:2px 5px;border-radius:5px;opacity:0;transition:opacity .15s}
.gp-panel:hover .gp-x{opacity:1}.gp-x:hover{background:var(--ln);color:var(--fg)}
.gp-line{--asset-gap:6px;display:flex;align-items:center;gap:8px;box-sizing:border-box;padding:5px 10px;border-top:1px solid var(--ln);cursor:pointer;white-space:nowrap;transition:background .15s,opacity .25s}
.gp-line:hover{background:color-mix(in srgb,var(--gp-c) 10%,transparent)}
.gp-line.hit{animation:gpHit 1s ease-out}
.gp-line.out{opacity:0}
#gmgnpin-top .gp-line{min-height:40px}
#gmgnpin-side .gp-line{--asset-gap:5px;min-height:36px}
.gp-line.buy{--trade:#34da99}
.gp-line.sell{--trade:#ff7086}
[data-theme=light] .gp-line.buy{--trade:#00764d}
[data-theme=light] .gp-line.sell{--trade:#c62743}
.gp-meta,.gp-token,.gp-details,.gp-who{display:flex;align-items:center;min-width:0;gap:3px var(--asset-gap)}
.gp-line .gp-meta{flex:1 1 0;flex-wrap:wrap}
/* 优先给底池和市值留出完整宽度。连短币名都放不下时，整组数据移到下一行。 */
.gp-meta .gp-token{flex:1 1 116px;max-width:max-content}
.gp-meta .gp-details{flex:none;max-width:100%;flex-wrap:wrap}
.gp-details:empty{display:none}
.gp-meta .gp-mc{flex:none;max-width:86px;overflow:hidden;text-overflow:ellipsis;font-size:11.5px;font-weight:500;color:var(--fg);font-variant-numeric:tabular-nums}
.gp-mc::before{content:"MC ";color:var(--mut);font-size:10.5px;font-weight:500}
.gp-line .gp-who{flex:none;max-width:46%;margin-left:auto;justify-content:flex-end;gap:4px}
.gp-chain{--ink:#c5cedc;--day:#435068;flex:none;max-width:62px;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;padding:0 4px;border-radius:4px;
  font:700 10px/16px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:.15px;color:var(--ink);background:color-mix(in srgb,currentColor 13%,transparent)}
[data-theme=light] .gp-chain{color:var(--day);background:color-mix(in srgb,currentColor 10%,transparent)}
.gp-meta .gp-sym{min-width:0;overflow:hidden;text-overflow:ellipsis}
.gp-meta .gp-pool{display:inline-flex;flex:none;max-width:100%;box-sizing:border-box;align-items:center;gap:3px;padding:1px 4px;border-radius:4px;background:rgba(82,167,255,.13);color:#69b6ff;font:500 11px/14px system-ui,sans-serif;min-width:0}
[data-theme=light] .gp-pool{color:#1266af;background:rgba(18,102,175,.1)}
.gp-pool span{min-width:0;white-space:normal;overflow-wrap:anywhere}
.gp-pool canvas{flex:none;width:11px;height:11px;border-radius:50%}
.gp-logo{display:grid;place-items:center;width:22px;height:22px;flex:none;border-radius:50%;overflow:hidden;background:var(--ln);color:var(--mut);font-weight:700}
.gp-logo canvas{width:100%;height:100%;display:block}
.gp-sym{font-weight:800;font-size:13px;letter-spacing:.2px}
.multi .gp-sym{color:var(--gp-c);text-shadow:0 0 8px color-mix(in srgb,var(--gp-c) 60%,transparent)}
[data-theme=light] .multi .gp-sym{color:var(--fg);text-shadow:none;box-shadow:inset 0 -6px 0 color-mix(in srgb,var(--gp-c) 55%,transparent)}
.gp-remark{color:#ffe481;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[data-theme=light] .gp-remark{color:#944400}
.gp-act,.gp-usd{flex:none;color:var(--trade)}
.gp-act{font-weight:600;padding-left:9px;margin-left:3px;border-left:1px solid color-mix(in srgb,var(--mut) 36%,transparent)}
.gp-chip{display:inline-flex;align-items:center;gap:2px;font:700 10px/16px ui-monospace,Menlo,Consolas,monospace;color:#000;background:var(--gp-c);border-radius:8px;padding:0 6px 0 4px;flex:none}
.gp-chip svg{width:10px;height:10px}
.gp-usd{font-weight:650;font-variant-numeric:tabular-nums;text-align:right}
@media(max-width:430px){
  #gmgnpin-alerts .gp-line{--asset-gap:4px;gap:6px;padding-inline:6px}
  .gp-meta .gp-token{flex-basis:98px}
  #gmgnpin-side{margin-right:12px}
  .gp-line .gp-logo{width:18px;height:18px}
  .gp-line .gp-meta:has(.gp-mc) .gp-sym{font-size:12px}
  .gp-line .gp-act{margin-left:0;padding-left:0;border:none}
  .gp-line .gp-mc{font-size:10.5px}
  .gp-line .gp-mc::before{font-size:9px}
  .gp-line .gp-pool canvas,.gp-line .gp-chip svg{display:none}
  .gp-line .gp-chip{padding:0 4px;font-size:9px}
}
.gp-more{font:600 10.5px/18px ui-monospace,Menlo,Consolas,monospace;color:var(--mut);text-align:center;border-top:1px solid var(--ln)}
.gp-more:empty{display:none}
/* Restrict sizing to the extension's own panels and its small pinned tag.
   The cloned GMGN row keeps the original table metrics. */
#gmgnpin-box[data-density] .gmgnpin-tag{font-size:11px;line-height:16px}
#gmgnpin-box[data-density=large] .gmgnpin-tag{font-size:12px;line-height:18px}
#gmgnpin-alerts[data-density] .gp-panel{--gp-main:14px;--gp-note:12px;font-size:var(--gp-main);container-type:inline-size}
#gmgnpin-alerts[data-density=large] .gp-panel{--gp-main:16px;--gp-note:14px}
#gmgnpin-alerts[data-density] .gp-hd{height:calc(var(--gp-main) + 16px)}
#gmgnpin-alerts[data-density] .gp-name{font-size:calc(var(--gp-main) - 1px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#gmgnpin-alerts[data-density] :is(.gp-n,.gp-chain,.gp-chip,.gp-more,.gp-pool){font-size:var(--gp-note);line-height:1.45}
#gmgnpin-alerts[data-density] .gp-x{font-size:20px;min-width:28px;min-height:28px}
#gmgnpin-alerts[data-density] .gp-sym{font-size:calc(var(--gp-main) + 1px)}
#gmgnpin-alerts[data-density] .gp-line{min-height:44px;padding-block:6px}
#gmgnpin-alerts[data-density] .gp-logo{width:calc(var(--gp-main) + 10px);height:calc(var(--gp-main) + 10px)}
#gmgnpin-alerts[data-density] .gp-pool canvas{width:var(--gp-note);height:var(--gp-note)}
#gmgnpin-alerts[data-density] .gp-chip svg{width:var(--gp-note);height:var(--gp-note)}
#gmgnpin-alerts[data-density] .gp-mc{font-size:calc(var(--gp-main) - 1px);max-width:100%}
#gmgnpin-alerts[data-density] .gp-mc::before{font-size:var(--gp-note)}
#gmgnpin-alerts[data-density] .gp-token{max-width:100%}
#gmgnpin-alerts[data-density] .gp-who{max-width:50%}
@container(max-width:390px){
  #gmgnpin-alerts[data-density] .gp-line{flex-wrap:wrap;row-gap:3px}
  #gmgnpin-alerts[data-density] .gp-meta{flex-basis:100%}
  #gmgnpin-alerts[data-density] .gp-who{flex:1;max-width:100%}
  #gmgnpin-alerts[data-density] .gp-remark{margin-right:auto}
}
@keyframes gpIn{from{opacity:0;transform:translateY(-8px)}}
@keyframes gpHit{0%{background:color-mix(in srgb,var(--gp-c) 38%,transparent)}100%{background:transparent}}
`;
  (document.head || html).appendChild(css);
  function sizeAlerts(node,mode=globalThis.WtpDensity?.current()){
    if(!node)return;
    if(mode==='comfort'||mode==='large')node.dataset.density=mode;
    else delete node.dataset.density;
  }
  globalThis.WtpDensity?.listen(mode=>{
    sizeAlerts(document.getElementById('gmgnpin-alerts'),mode);
    sizeAlerts(document.getElementById('gmgnpin-box'),mode);
  });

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

  const pinKeys = new WeakMap();
  function pinRow(row, it, rule, multi, label) {
    const list = row.closest('.g-table-recycler-scroll') || row.parentElement;
    if (!list || !list.parentElement) return;
    let box = document.getElementById('gmgnpin-box');
    if (!box || box.nextElementSibling !== list) {
      box && box.remove();
      box = document.createElement('div');
      box.id = 'gmgnpin-box';
      sizeAlerts(box);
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
    if(multi||!rule.label&&!rule.gid&&(!rule.gname||rule.gname==='高手'))globalThis.WtpLang?.watch(tag);
    tag.textContent = multi ? `${multi} 个钱包` : label;
    c.appendChild(tag);
    const key = rule.id + ':' + (it.side || '') + ':' + tokenOf(it);
    pinKeys.set(c, key);
    box.querySelectorAll('.gmgnpin-row').forEach((x) => { if (pinKeys.get(x) === key) x.remove(); });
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
    ppl: '<svg viewBox="0 0 12 12" fill="currentColor"><circle cx="4.3" cy="4" r="2"/><circle cx="8.6" cy="4.6" r="1.6"/><path d="M.6 10.5c.3-2 1.8-3.3 3.7-3.3s3.4 1.3 3.7 3.3zM8.4 7.4c1.6 0 2.8 1.1 3 3.1H9c-.1-1.2-.5-2.3-1.2-3 .2 0 .4-.1.6-.1z"/></svg>'
  };
  function themeOf(followPage = false) {
    const t = followPage === true ? 'auto' : cfg.theme || 'auto';
    if (t === 'light' || t === 'dark') return t;
    const m = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    if (m.length < 3 || m[3] === 0) return 'dark';
    return m[0] * 0.299 + m[1] * 0.587 + m[2] * 0.114 > 140 ? 'light' : 'dark';
  }
  function host(pos) {
    const id = pos === 'bar' ? 'gmgnpin-top' : 'gmgnpin-side';
    let h = document.getElementById(id);
    if (!h) {
      let alerts = document.getElementById('gmgnpin-alerts');
      if (!alerts) {
        alerts = document.createElement('div');
        alerts.id = 'gmgnpin-alerts';globalThis.WtpLang?.watch(alerts);
        sizeAlerts(alerts);
        document.body.appendChild(alerts);
      }
      h = document.createElement('div');
      h.id = id;
      alerts.appendChild(h);
    }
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
    p.el.querySelector('.gp-name').toggleAttribute('data-user-name',!!(rule.label||rule.gid||rule.gname&&rule.gname!=='高手'));
    p.el.querySelector('.gp-name').textContent = label;
    return p;
  }
  // 只复用原成交行已经在加载的代币图。不复制 URL 到新图片，也不读取像素。
  function paintLogo(slot, row, it) {
    const draw = () => {
      if (!slot.isConnected || !row.isConnected) return;
      const current = itemOf(row);
      if (!current || idOf(current) !== idOf(it) || tokenOf(current) !== tokenOf(it)) return;
      const img = [...row.querySelectorAll('img')].find(x => {
        const src = x.currentSrc || x.src;
        if (!src || x.closest('[data-testid="quote-token-tag"],[data-testid*="wallet" i],[data-testid*="chain" i],[data-testid*="maker" i]')) return false;
        if (it.logo && (src === it.logo || x.getAttribute('src') === it.logo)) return true;
        if (isAddr(it.base_address) && it.base_address.startsWith('0x') && src.toLowerCase().includes(it.base_address.toLowerCase())) return true;
        if (isAddr(it.base_address) && src.includes(it.base_address)) return true;
        return (it.symbol !== '?' && x.alt.trim().toLowerCase() === it.symbol.toLowerCase()) ||
          x.matches('[data-testid*="token-logo" i],[data-testid*="token-image" i],[data-sentry-component="TokenLogo"]');
      });
      if (!img) return;
      if (!img.complete) {
        const loaded = () => { clearTimeout(timer); requestAnimationFrame(draw); };
        const timer = setTimeout(() => img.removeEventListener('load', loaded), 4000);
        img.addEventListener('load', loaded, {once:true});
        return;
      }
      if (!img.naturalWidth) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 44;
        canvas.getContext('2d').drawImage(img, 0, 0, 44, 44);
        slot.replaceChildren(canvas);
      } catch { /* 不可绘制时保留代币首字 */ }
    };
    // 先让文字与金额绘制一帧，再做图片匹配与绘制。
    requestAnimationFrame(() => requestAnimationFrame(draw));
  }
  // 只在对应成交行找带标签的市值，不把交易额、底池币种或 FDV 当市值。
  const capLabel = /^(?:MC(?:AP)?|market\s*cap|市值)(?=[:：\s$]|$)\s*[:：]?\s*/i;
  const capNumber = /^\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*([KMBT万亿]?)\s*(?:USD)?$/i;
  function cardMarketCap(row) {
    if (!/(?:mc|market\s*cap|市值)/i.test(row.textContent)) return '';
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(), count = 0; n && count++ < 150; n = walker.nextNode()) {
      const label = n.textContent.trim();
      if (!capLabel.test(label)) continue;
      const el = n.parentElement;
      if (el.closest(quoteSelector + ',[hidden],[aria-hidden="true"],[data-testid*="wallet" i],[data-testid*="symbol" i]')) continue;
      // 兼容 MC:$3.6K、分开的标签与金额，以及多层 span。
      let value = label;
      // 冒号、美元符号、数字和单位可能是独立节点。已有数字时只追加单位。
      let next = n.nextSibling || (el.textContent.trim() === label && el.nextSibling);
      for (let i = 0; next && i < 6; i++, next = next.nextSibling) {
        if (next.nodeType === 8) continue;
        const part = next.textContent.trim();
        if (!part) continue;
        if (/\d/.test(value) && (!/\d$/.test(value) || !/^[KMBT万亿]$/i.test(part))) break;
        if (next.nodeType === 1 && (next.matches('[hidden],[aria-hidden="true"]') ||
            (next.checkVisibility && !next.checkVisibility({visibilityProperty:true,opacityProperty:true})))) break;
        value += part;
        if (/[KMBT万亿]$/i.test(value)) break;
      }
      const match = capNumber.exec(value.replace(capLabel, ''));
      if (!match || match[1].length > 18 || !(Number(match[1].replaceAll(',', '')) > 0)) continue;
      if (el.checkVisibility && !el.checkVisibility({visibilityProperty:true,opacityProperty:true})) continue;
      if (match[1].length > 8 && !match[2]) return formatCap(Number(match[1].replaceAll(',', '')));
      return '$' + match[1] + match[2].toUpperCase();
    }
    return '';
  }
  const compactCap = new Intl.NumberFormat('en-US', {notation:'compact',maximumSignificantDigits:3});
  function formatCap(v) {
    return v && v <= 1e15 ? '$' + compactCap.format(v) : '';
  }
  function syncAsset(line, row, it) {
    syncQuote(line, row);
    const value = cardMarketCap(row) || formatCap(it.market_cap);
    if (!value) {
      line.cap?.remove();
      line.cap = null;
      return;
    }
    if (!line.cap) {
      line.cap = document.createElement('span');
      line.cap.className = 'gp-mc';
      line.details.append(line.cap);
    }
    if (line.cap.textContent !== value) {
      line.cap.textContent = value;
      line.cap.title = '市值 ' + value;
    }
  }
  // 底池跟随这一笔监控卡片上的报价币标签。只取文字和已加载图标，不复制网页 HTML。
  function syncQuote(line, row) {
    const details = line.details;
    if (!details || !row) return;
    const tag = row.querySelector(quoteSelector);
    const visible = tag && !tag.closest('[hidden],[aria-hidden="true"]') &&
      (tag.checkVisibility ? tag.checkVisibility({visibilityProperty:true,opacityProperty:true}) :
        getComputedStyle(tag).display !== 'none' && getComputedStyle(tag).visibility !== 'hidden');
    const label = visible ? (tag.innerText ?? tag.textContent).trim().slice(0,64) : '';
    if (!label) {
      line.badge?.remove();
      line.badge = null;
      return;
    }
    if (!line.badge || line.badge.textContent !== label) {
      line.badge?.remove();
      const badge = document.createElement('span');
      badge.className = 'gp-pool';
      badge.title = '底池 ' + label;
      const name = document.createElement('span');
      name.textContent = label;
      badge.append(name);
      details.insertBefore(badge, line.cap);
      line.badge = badge;
    }
    const img = tag.querySelector('img');
    if (!img?.complete || !img.naturalWidth || line.badge.querySelector('canvas')) return;
    try {
      const icon = document.createElement('canvas');
      icon.width = icon.height = 22;
      icon.setAttribute('aria-hidden','true');
      icon.getContext('2d').drawImage(img,0,0,22,22);
      line.badge.prepend(icon);
    } catch { /* 图标不可用时只显示币种 */ }
  }
  // 备注只用于展示。重名时补地址，连缩写也相同则显示完整地址。
  function walletLabels(wallets) {
    if (wallets.size === 1) return [...wallets.values()];
    const names = new Map(), hints = new Map();
    for (const [maker, name] of wallets) {
      names.set(name, (names.get(name) || 0) + 1);
      const hint = short(maker);
      hints.set(hint, (hints.get(hint) || 0) + 1);
    }
    return Array.from(wallets, ([maker, name]) => {
      if (names.get(name) === 1) return name;
      const hint = short(maker);
      if (name === hint) return maker;
      return name + ' ' + (hints.get(hint) > 1 ? maker : hint);
    });
  }
  function renderLine(l, ev) {
    const e = l.el;
    e.textContent = '';
    const mk = (cls, txt, html, parent = e) => { const x = document.createElement('span'); x.className = cls; if (html) x.innerHTML = html; if (txt) x.append(txt); parent.appendChild(x); return x; };
    const names = walletLabels(l.wallets);
    const multi = l.wallets.size > 1;
    const meta = l.meta = mk('gp-meta');
    const asset = mk('gp-token', null, null, meta);
    const net = ev.it.chain;
    const chain = mk('gp-chain', chainLabel(net), null, asset);
    chain.dataset.net = net;
    const [ink, day] = WtpResonance.shades(net);
    chain.style.setProperty('--ink',ink);
    chain.style.setProperty('--day',day);
    chain.title = net === 'robinhood' ? 'Robinhood (RBH)' : chain.textContent;
    const slot = mk('gp-logo', Array.from(l.sym)[0], null, asset);
    slot.setAttribute('aria-hidden', 'true');
    paintLogo(slot, ev.row, ev.it);
    mk('gp-sym', l.sym, null, asset).title = l.sym;
    l.details = mk('gp-details', null, null, meta);
    l.badge = l.cap = null;
    syncAsset(l, ev.row, ev.it);

    const who = mk('gp-who');
    const remark = mk('gp-remark', names.slice(0, 2).join('、') + (names.length > 2 ? ' 等' : ''), null, who);
    remark.title = names.join('、');
    if (multi) mk('gp-chip', String(l.wallets.size), SVG.ppl, who);
    mk('gp-act', l.side === 'buy' ? '买入' : '卖出', null, who);
    mk('gp-usd', fmtUsd(l.usd), null, who);
    e.classList.toggle('multi', multi);
    l.summary = `[${chain.textContent}] ${l.sym} · ${names.join('、')} · 最近${l.act}（${l.n} 笔，合计 ${fmtUsd(l.usd)}）`;
    e.title = l.summary;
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
      l = { key, side: ev.side, sym: ev.sym, wallets: new Map(), usd: 0, n: 0, el: document.createElement('div') };
      l.el.className = 'gp-line ' + ev.side;
      l.el.addEventListener('click', () => clickOrig(l.id));
      l.el.addEventListener('mouseenter', () => { l.el.title = l.summary + ' · ' + agoOf(l.t); });
      p.lines.set(key, l);
    }
    l.wallets.set(addressKey(ev.it.maker), ev.name);
    Object.assign(l, { usd: l.usd + ev.usd, n: l.n + 1, act: ev.act, id: ev.id, t: Date.now(), until: Date.now() + secOf(rule) * 1000 });
    p.total++;
    renderLine(l, ev);
    layout(p);
    l.el.classList.remove('hit'); void l.el.offsetWidth; l.el.classList.add('hit');
  }
  setInterval(() => {
    const now = Date.now();
    for (const [id, p] of panels) {
      if (!p.hover) for (const [k, l] of p.lines) if (now > l.until) {
        p.lines.delete(k); l.el.classList.add('out'); setTimeout(() => { l.el.remove(); layout(p); }, 260);
      }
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
  function notifyLater(rule, label, line) {
    let b = nbuf.get(rule.id);
    if (!b) {
      b = { count: 0, lines: [] };
      nbuf.set(rule.id, b);
      b.timer = setTimeout(() => {
        nbuf.delete(rule.id);
        if (!document.hidden || !cfg.enabled || !cfg.rules.some(r => r.id === rule.id && r.on && r.notify)) return;
        TrackerBridge.notify(rule.id, globalThis.WtpLang?.en&&!rule.label&&!rule.gid&&(!rule.gname||rule.gname==='高手')?WtpLang.text(label):label, b.count, b.lines.join('\n') +
          (b.count > 3 ? globalThis.WtpLang?.en?'\n…'+(b.count-3)+' more':'\n…还有 ' + (b.count - 3) + ' 条' : ''));
      }, 1500);
    }
    b.count++;
    if (b.lines.length < 3) b.lines.push(line.slice(0, 200));
  }


  // 共振独立于强提醒，使用原版的链标、市值和钱包名称读取逻辑。
  function resonanceName(row,it){
    // 地址缩写只在最后显示时生成，不能把它作为备注挡住随后到达的真名。
    return it.mark||rowName(row,it)||it.remark||'';
  }
  function resonanceLogo(row,it){
      return [...row.querySelectorAll('img')].find(x => {
        const src = x.currentSrc || x.src;
        if (!src || x.closest('[data-testid="quote-token-tag"],[data-testid*="wallet" i],[data-testid*="chain" i],[data-testid*="maker" i]')) return false;
        if (it.logo && (src === it.logo || x.getAttribute('src') === it.logo)) return true;
        if (isAddr(it.base_address) && it.base_address.startsWith('0x') && src.toLowerCase().includes(it.base_address.toLowerCase())) return true;
        if (isAddr(it.base_address) && src.includes(it.base_address)) return true;
        return (it.symbol !== '?' && x.alt.trim().toLowerCase() === it.symbol.toLowerCase()) ||
          x.matches('[data-testid*="token-logo" i],[data-testid*="token-image" i],[data-sentry-component="TokenLogo"]');
      });

  }
  let monitor, monitorFailed=false;
  try{
    if(typeof WtpMonitor!=='undefined')monitor=WtpMonitor.create({
      fmtUsd,navigateToken:url=>TrackerBridge.navigateToken(url),findLogo:resonanceLogo,themeOf,displayName:resonanceName,chainLabel,cardMarketCap,formatCap
    });
  }catch{monitorFailed=true;}
  function feed(method,...args){
    if(!monitor||monitorFailed)return;
    try{return monitor[method](...args);}
    catch{
      monitorFailed=true;
      try{monitor.reset();}catch{}
      console.warn('共振面板暂停，请刷新追踪页');
    }
  }
  function replayTrades(list,token){
    if(!Array.isArray(list))return;
    for(const item of list.slice(0,3000)){
      if(!isAddr(item?.maker)||!text(item.id)||!isAddr(item.base_address)||!['buy','sell'].includes(item.side)||
        !Number.isFinite(item.timestamp)||!Number.isFinite(item.amount_usd)||item.amount_usd<0)continue;
      if(token&&(WtpResonance.network(item.chain)!==token.chain||addressKey(item.base_address)!==token.ca))continue;
      // Backfill only the resonance book. Never replay a trade as a fresh
      // wallet alert, sound, notification or callout.
      feed('observe',null,{maker:item.maker,id:text(item.id,220),side:item.side,base_address:item.base_address,
        symbol:text(item.symbol,256)||'?',chain:text(item.chain,18),logo:text(item.logo,512),timestamp:item.timestamp,amount_usd:item.amount_usd,
        mark:text(item.mark),remark:text(item.remark),
        market_cap:Number.isFinite(item.market_cap)&&item.market_cap>0?item.market_cap:null,
        pad:['flap','four'].includes(item.pad)?item.pad:'',is_open_or_close:item.is_open_or_close===1},false);
    }
  }
  function detailToken(){
    const m=/^\/([a-z][a-z0-9_-]{1,17})\/token\/(?:[a-z0-9-]{1,32}_)?([a-zA-Z0-9]+)\/?$/.exec(location.pathname);
    if(!m||!TrackerBridge.readTokenHistory)return null;
    const panel=document.querySelector('[role="tabpanel"][id$="-panel-following"] .g-table-recycler-scroll');
    if(!panel||panel.closest('[hidden],[aria-hidden="true"],.pi-tabs-tabpane-hidden'))return null;
    const chain=WtpResonance.network(m[1]),ca=WtpResonance.asset(chain,[m[2]]);
    return ca?{chain,ca,panel}:null;
  }
  let lastDetail=null,nextDetail=0;
  function replayLoaded(rs,warm,detail){
    const rescan=feed('needHistory',warm,rs.length>0);
    if(rs.length&&rescan&&TrackerBridge.readHistory){
      // During a virtual-list update the first row may lack a mounted record.
      for(const row of rs.slice(0,3)){
        const list=TrackerBridge.readHistory(row);
        if(list?.length){replayTrades(list);break;}
      }
    }
    if(!detail){lastDetail=null;return;}
    if(!rescan&&lastDetail===detail.panel&&Date.now()<nextDetail)return;
    lastDetail=detail.panel;
    nextDetail=Date.now()+(document.hidden?12000:3000);
    replayTrades(TrackerBridge.readTokenHistory(),detail);
  }

  // ---------- 主循环 ----------
  let lastWalletLabel = '', lastPath = '';
  function tick() {
    if (!cfg.enabled) return;
    if (solSnapshot && (location.pathname !== '/follow' || !solSnapshot.section.isConnected)) {
      solSnapshot = null;
      lastScan = 0;
      member.clear();
      pageGroups = [];
    }
    if (diag.synced && (!syncedSol || diag.solReview !== needsSolReview(syncedSol))) lastScan = 0;
    const primaryNow = document.querySelector('[data-testid="chain-switch-current"]')?.dataset.chain;
    if (lastScan && primaryNow && primaryNow !== diag.primary && Date.now() - lastScan > 1000) lastScan = 0;
    if (checkPanel && location.hash !== '#wtp-check') showCoverage();
    // 浮窗切换到钱包列表时没有成交行，仍需读取名单。标题人数变化会触发补扫。
    const walletTab = document.querySelector('[data-testid="follow-tracking-wallet-tab"]');
    const walletLabel = walletTab?.textContent?.trim() || '';
    if (walletLabel !== lastWalletLabel || location.pathname !== lastPath) {
      solMissingAt=0;
      lastDetail=null;
      lastPath = location.pathname;
      lastWalletLabel = walletLabel;
      lastScan = 0;
    }
    if(solMissingAt && location.pathname==='/follow' && !document.hidden){
      const age=Date.now()-solMissingAt;
      const delay=age<9000?1200:age<30000?2800:10000;
      if(Date.now()-lastScan>=delay)lastScan=0;
    }
    const rs = rows();
    rowCount = rs.length;
    globalThis.WtpPve?.tracking(rowCount,themeOf);
    let winItems=null;
    if(typeof WtpWinTracking!=='undefined'&&WtpWinTracking){
      try{
        const result=WtpWinTracking.scan(rs,itemOf,winScope);
        if(result.scope.signature!==winScope?.signature)lastScan=0;
        winScope=result.scope;
        winItems=result.items;
      }catch{winScope=null;}
      const next=WtpWinTracking.view(location.pathname,document,rowCount);
      if(next!==screen){screen=next;lastScan=0;solMissingAt=0;}
    }
    const detail=detailToken();
    const tracking=!!(walletTab||detail);
    feed('begin',cfg,rowCount,tracking,winScope);
    if (!rs.length) {
      listSeenAt = 0;
      // 列表还没出来时，追踪页上也慢慢扫，让设置面板的分组下拉框有东西可选
      if (!tracking && location.pathname !== '/follow' && location.hash !== '#wtp-check' && (!lastScan || pageGroups.length)) {
        pageGroups = []; member.clear(); ruleLost = {}; ruleCount = {}; diag = {}; scanOk = false;
        lastScan = Date.now();
        requestId++; requestScope = ''; syncedSol = null; requestedAt = 0;
        scanInfo = '请打开追踪浮窗或钱包追踪页';
      }
      if ((tracking || location.pathname === '/follow' || location.hash === '#wtp-check') && (!lastScan || Date.now() - lastScan > 10000)) {
        scanGroups();
      }
      if(detail)replayLoaded(rs,true,detail);
      feed('end',0);
      return;
    }
    if (!listSeenAt) { listSeenAt = Date.now(); nextRefresh = WARMUP_MS; lastScan = 0; }
    const elapsed = Date.now() - listSeenAt;
    // 各条链的名单会分批到达。预热结束、列表出现 8 秒后各补扫一次。
    if (elapsed >= nextRefresh) {
      lastScan = 0;
      nextRefresh = elapsed < 8000 ? 8000 : Infinity;
    }
    // 另一条链先加载成功时，不能让它把尚未到达的 SOL 名单也缓存一分钟。
    const age = Date.now() - lastScan;
    if (!lastScan || age > (diag.restored?.length ? 5000 : diag.synced ? 15000 : scanOk ? 60000 : 5000) ||
        (age > 10000 && (pageGroups.some(g => g.expected > g.count) ||
          (!diag.walletCounts?.sol && diag.primary === 'sol' && walletTab) ||
          (!diag.walletCounts?.sol && document.querySelector('[data-testid="follow-tracking-group-section-sol"]'))))) scanGroups();

    const warm = elapsed < WARMUP_MS;
    const queuedSounds=[];
    const now = Date.now() / 1000;
    for (const [token, entries] of recent) {
      if (Date.now() - entries.at(-1).t >= MERGE_MS) recent.delete(token);
    }
    for (const r of rs) {
      const it = winItems ? winItems.get(r) : itemOf(r);
      if (!it) continue;
      const maker = addressKey(it.maker);
      const hit = member.get(maker);
      // 列表行样式（虚拟列表复用 DOM，每次都重新判断）
      const style = hit ? hit.rule.row : 'none';
      r.classList.toggle('gmgnpin-dim', style === 'dim');
      r.classList.toggle('gmgnpin-tint', style === 'tint');
      if (style === 'tint') r.style.setProperty('--gp-c', hit.rule.color); else r.style.removeProperty('--gp-c');

      const trade = tradeOf(it);
      const id = idOf(it, trade);
      // 虚拟列表可能先换合约再换成交数据。同一行的同一笔成交不重放。
      const rowId = it.chain + ':' + trade + ':' + it.timestamp;
      const prev = rowTrades.get(r);
      if(prev?.rowId!==rowId || prev.id===id || prev.id.startsWith('trade:')){
        feed('observe',r,it,!seen.has(id));
        globalThis.WtpPve?.observe(it);
        globalThis.WtpCallout?.observe(it,()=>resonanceLogo(r,it));
      }
      if (prev?.rowId === rowId && prev.id !== id) continue;
      if (prev?.rowId !== rowId) rowTrades.set(r, {rowId, id});
      if (seen.has(id)) {
        // 仅更新仍对应原始成交的标签，避免延迟加载或虚拟列表复用造成串币。
        if (hit && panels.size) {
          const line = panels.get(hit.rule.id)?.lines.get(it.side + ':' + tokenOf(it));
          if (line?.id === id && line.meta?.isConnected) syncAsset(line, r, it);
        }
        continue;
      }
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
      const cands = [['名单', rule.src === 'custom' && hit.name], ['备注', it.mark], ['行', rowName(r, it)], ['成交', it.remark], ['分组', hit.name]];
      const pick = cands.find((c) => c[1]);
      const name = pick ? pick[1] : short(it.maker);
      lastNameDiag = '名称来源：' + (pick ? pick[0] : '地址');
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
      const message = globalThis.WtpLang?.en ? (multi ? multi+' wallets bought '+sym+' ('+recent.get(tok).map(x=>x.name).join(', ')+')' : name+' · '+WtpLang.text(act)+' '+sym+' '+fmtUsd(usdOf(it))) : multi ? `${multi} 个钱包买入 ${sym}（${recent.get(tok).map((x) => x.name).join('、')}）` : `${name} ${act} ${sym} ${fmtUsd(usdOf(it))}`;

      if(rule.pin||['bar','toast'].includes(rule.popup)||rule.sound&&rule.sound!=='none'||rule.notify&&document.hidden)
        globalThis.WtpUsage?.record('alert_hit');
      if (rule.pin) pinRow(r, it, rule, multi, label);
      if (rule.popup === 'bar' || rule.popup === 'toast') popup(rule, label, { side, tok, sym, name, usd: usdOf(it), act, id, it, row: r });
      // 同笔成交优先播放用户选定的共振音。面板关闭时保持原版声音行为。
      if(cfg.resonance && monitor && !monitorFailed)queuedSounds.push({rule,it,multi});
      else sound(rule, multi);
      if (rule.notify && document.hidden) notifyLater(rule, label, message);
    }
    replayLoaded(rs,warm,detail);
    const sounded=feed('end',rowCount);
    for(const {rule,it,multi} of queuedSounds)if(it!==sounded)sound(rule,multi);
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
    const header = t.closest(solHeaderSelector);
    if (header?.closest(solSectionSelector)) openedSections.add(header.closest(solSectionSelector));
    if (!t.closest('[data-testid="follow-tracking-wallet-tab"], [data-testid="follow-tracking-tab"], [data-testid^="follow-tracking-group-"], button, [role="button"], [role="menuitem"], [role="menuitemcheckbox"], [role="option"], [role="checkbox"], [role="switch"], [role="tab"], input, label, li')) return;
    rescanTimers.forEach(clearTimeout);
    rescanTimers = [600, 2000, 5000].map((d) => setTimeout(() => { lastScan = 0; run(); }, d));
  }, true);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && cfg.enabled) { requestedAt = 0; lastScan = 0; run(); }
  });
  window.addEventListener('hashchange', () => { lastScan = 0; run(); });
  let rowCount = 0;
  if(typeof WtpRoster!=='undefined'){
    automatic=WtpRoster.watch(()=>{lastScan=0;run();});
  }
  TrackerBridge.connect((settings) => {
    cfg = settings;
    if(!cfg.enabled){winScope=null;feed('reset');}
    // 仅修改金额、声音、持续时间时也要更新 member 引用。
    lastScan = 0;
    for (const [id, b] of nbuf) {
      if (cfg.enabled && cfg.rules.some(r => r.id === id && r.on && r.notify)) continue;
      clearTimeout(b.timer);
      nbuf.delete(id);
    }
    if (!cfg.enabled) {
      solMissingAt=0;
      solSnapshot = null;
      openedSections = new WeakSet();
      requestId++; requestScope = ''; syncedSol = null; requestedAt = 0; lastPublish = '';
      recent.clear(); member.clear(); seen.clear(); rowTrades = new WeakMap(); listSeenAt = 0;
      panels.forEach(p => p.el.remove()); panels.clear();
      document.getElementById('gmgnpin-box')?.remove();
      for (const r of rows()) {
        r.classList.remove('gmgnpin-dim', 'gmgnpin-tint');
        r.style.removeProperty('--gp-c');
      }
      showCoverage();
      diag = {}; lastNameDiag = ''; ruleLost = {}; ruleCount = {};
      pageGroups = []; scanOk = false; scanInfo = ''; rowCount = 0;
    }
    run();
  }, (reread=false) => {
    if (!cfg.enabled) return { on: false };
    if (reread===true && location.pathname==='/follow') {
      solMissingAt=lastScan=0;
      run();
    }
    if (requestScope && lastScan && location.pathname !== '/follow' && (!diag.walletCounts?.sol || diag.synced) &&
        Date.now() - lastScan > 4000) { lastScan = 0; run(); }
    const selected = selChains();
    const detected = new Set();
    for (const g of pageGroups) {
      if (g.chain === 'multi') {
        for (const family of ['evm','sol','tron']) if (diag.walletCounts?.[family]) detected.add(family);
      }
      else if (g.chain) detected.add(g.chain);
    }
    for (const a of member.keys()) detected.add(addressFamily(a));
    return {
      chains: [...new Set([...selected, ...detected])].sort(), selected,
      on: true, scanOk, info: scanInfo, rows: rowCount, groups: pageGroups.slice(0, 500),
      counts: ruleCount, lost: ruleLost, total: member.size, diag:{...diag,rosterCheck:automatic?.check(),resonance:monitorFailed?'请刷新追踪页':feed('info')}
    };
  }, async () => {
    if(!automatic)return {error:'当前窗口无法保存'};
    await automatic.idle();
    if(!cfg.enabled)return {error:'请启用插件'};
    if(location.pathname!=='/follow'||document.hidden)return {error:'请保持追踪页在前台'};
    return (await scanGroups(true))||{error:'本次未保存，请展开钱包分组后重试'};
  });

  // 真实侧栏用 div 展开，数据也会在没有点击的情况下分批挂载。
  const sidebarSelector = '[data-testid="follow-tracking-group-multichain-sidebar"],[data-testid="follow-tracking-group-sidebar"]';
  let sidebarTimer;
  new MutationObserver(changes => {
    if (cfg.enabled && changes.some(c => c.target.closest?.(sidebarSelector) ||
        [...c.addedNodes].some(el => el.matches?.(sidebarSelector)))) {
      if (!sidebarTimer) sidebarTimer = setTimeout(() => {
        sidebarTimer = null; lastScan = 0; run();
      }, 200);
    }
    run();
  }).observe(document.body, { childList: true, subtree: true });
  setInterval(run, 1500);
  run();
})();
