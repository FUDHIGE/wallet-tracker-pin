// MAIN 只提取页面已有数据，不接收扩展设置或自定义名单。
(() => {
  const isAddr = (s) => typeof s === 'string' && s.length >= 30 && s.length <= 70 && /^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{30,50})$/.test(s);
  // TRON and SOL are both case-sensitive. A T-prefixed 34-character
  // address is a TRON candidate, never a 32-byte Solana public key.
  const addressFamily=a=>a.startsWith('0x')?'evm':/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)?'tron':'sol';
  const networkFamily=net=>net==='sol'||net==='tron'?net:'evm';
  const addressKey = a => a.startsWith('0x') ? a.toLowerCase() : a;
  const text = (v, n = 100) => typeof v === 'string' ? v.slice(0, n) : '';
  // 跟踪组件的状态里可能混有 iframe 的 WindowProxy。不要在它上面
  // 读取 React 标记或钱包字段，单个不可读对象不能中断同级名单。
  function isWindowRef(v) {
    if (!v || typeof v !== 'object') return false;
    try { return v === window || v.window === v; }
    catch { return true; }
  }
  function skipBranch(v) {
    try {
      return isWindowRef(v) || v.$$typeof || v.nodeType ||
        v.stateNode !== undefined || v.memoizedProps !== undefined;
    } catch { return true; }
  }
  // ---------- React fiber ----------
  const fiberOf = (el) => { for (const k in el) if (k.startsWith('__reactFiber')) return el[k]; return null; };
  function rootFiber() {
    const n = document.getElementById('__next') || document.getElementById('root');
    if (!n) return null;
    for (const k in n) if (k.startsWith('__reactContainer')) return n[k]?.stateNode?.current || n[k];
    return null;
  }

  // A previous extension may still own all the other MAIN-world events.
  // In that case register only the versioned Callouts event below.
  const upgrade=typeof window.dispatchEvent==='function'&&typeof Event==='function'&&
    window.dispatchEvent(new Event('wtp:callout-row',{cancelable:true}))===false;
  // Windows 只读取钱包追踪组件当前显示的选中值，不取全局开关或可选项。
  const nav=globalThis.navigator;
  if(!upgrade&&(/^Win/i.test(nav?.userAgentData?.platform||nav?.platform||'')||
     (!nav?.userAgentData?.platform&&/Windows NT/i.test(nav?.userAgent||'')))){
    function trackerSelection(el){
      let f=fiberOf(el);
      if(f?.alternate){
        const root=rootFiber();
        let top=f;
        for(let i=0;i<300&&top.return;i++)top=top.return;
        if(root&&top!==root&&top.alternate===root)f=f.alternate;
      }
      let values=null;
      for(let i=0;f&&i<45;i++,f=f.return){
        const p=f.memoizedProps;
        if(!p)continue;
        if(!values&&/^ChainMultiSelect(Bar)?$/.test(p['data-sentry-element'])&&
           Array.isArray(p.value)&&p.value.length<=50&&Array.isArray(p.allValues)&&
           p.value.every(s=>typeof s==='string'&&/^[a-z0-9_-]{1,18}$/i.test(s)))values=p.value;
        if(p.moduleId!=null)return p.moduleId==='walletTracking'?values:null;
      }
      return null;
    }
    window.addEventListener('wtp:tracking-chains',e=>{
      if(e.target!==document)return;
      e.stopImmediatePropagation();
      try{
        const controls=document.querySelectorAll('[data-testid="chain-multi-select-trigger"],[data-testid="chain-multi-select-bar"]');
        for(let i=0;i<controls.length&&i<30;i++){
          const el=controls[i];
          if(el.closest('[hidden],[aria-hidden="true"],.pi-tabs-tabpane-hidden')||!el.getClientRects().length)continue;
          const result=trackerSelection(el);
          if(!result)continue;
          window.dispatchEvent(new CustomEvent('wtp:tracking-chains:result',{detail:JSON.stringify(result)}));
          break;
        }
      }catch{}
    },true);
  }

  // 代币合约与钱包可使用相同地址格式，先判断数据来源，再解析成员。
  const ADDRESS = ['following_address', 'followingAddress', 'follow_address', 'followAddress', 'wallet_address', 'walletAddress', 'wallet'];
  const GROUP_KEYS = ['group_ids', 'groupIds', 'group_id_list', 'groupIdList', 'groups', 'group_list', 'groupList', 'group_id', 'groupId', 'group'];
  const walletKey = /wallet|following|follow_?(list|group|address)|address_book|^follows?$/i;
  const tokenKey = /token|favou?rite|watch_?list|collection|bookmark|coin_?group|mint|contract|代币|收藏夹|自选/i;
  const isToken = v => v && typeof v === 'object' && (
    isWindowRef(v) ||
    [v.type, v.group_type, v.groupType, v.category, v.source].some(t => typeof t === 'string' && tokenKey.test(t)) ||
    ['token_address','tokenAddress','base_address','base_token','mint','contract_address','contractAddress','favorite_id','token_ids'].some(k => v[k] != null) ||
    (!ADDRESS.some(k => isAddr(v[k])) && ['token','symbol','token_symbol','tokenSymbol','token_id','tokenId'].some(k => v[k] != null))
  );
  const groupId = x => {
    if (isWindowRef(x)) return '';
    const id = typeof x === 'object' && x ? x.group_id ?? x.groupId ?? x.id : x;
    return typeof id === 'string' || Number.isSafeInteger(id) ? String(id).trim().slice(0, 60) : '';
  };
  const aliases = new Map([
    ['1','eth'], ['ethereum','eth'], ['56','bsc'], ['bnb','bsc'], ['8453','base'], ['solana','sol'],
    ['101','sol'],['143','monad'],['196','xlayer'],['57073','ink'],['999','hyperevm'],['43114','avalanche'],['avax','avalanche'],
    ['x-layer','xlayer'],['x_layer','xlayer'],['trx','tron'],
    ['hype','hyperevm'],['hyper','hyperevm'],['hyper-evm','hyperevm'],['hyper_evm','hyperevm'],
    ['mega','megaeth'],['mega-eth','megaeth'],['mega_eth','megaeth'],
    ['mon','monad'],['ely','elysium'],['robinhoodchain','robinhood'],
    ['rbh','robinhood'], ['robinhood-chain','robinhood'], ['robinhood_chain','robinhood'],
    ['bnbchain','bsc'], ['binance','bsc'], ['42161','arbitrum'], ['arb','arbitrum'], ['10','optimism'], ['op','optimism'], ['137','polygon']
  ]);
  const chainKey = ch => {
    if (isWindowRef(ch)) return '';
    let key = String(ch?.name ?? ch?.id ?? (typeof ch === 'object' ? '' : ch ?? '')).trim().toLowerCase();
    if (/^0x[0-9a-f]{1,8}$/.test(key)) key = String(Number(key));
    if (key==='x layer')return 'xlayer';
    if (!/^[a-z0-9_-]{1,18}$/.test(key)) return '';
    return aliases.get(key) || key;
  };
  const network = v => {
    let fallback = '';
    for (const field of ['chain','chain_name','chainId','chain_id','network']) {
      const key = chainKey(v[field]);
      if (key && key !== 'evm') return key;
      if (key) fallback = key;
    }
    return fallback;
  };

  // GMGN 追踪页按链折叠。用钱包侧栏的真实组 ID 作锚点，避免把收藏夹和“全部”带进来。
  const sectionPrefix = 'follow-tracking-group-section-';
  const itemPrefix = 'follow-tracking-group-item-';
  const sectionHints = new WeakMap();
  const activeChain = () => document.querySelector?.('[data-testid="chain-switch-current"]')?.dataset.chain || '';
  const sidebarSelector = '[data-testid="follow-tracking-group-multichain-sidebar"],[data-testid="follow-tracking-group-sidebar"]';
  function sidebarGroups(totals) {
    const result = new Map();
    for (const bar of document.querySelectorAll?.(sidebarSelector) || []) {
      const sections = new Map();
      for (const el of bar.querySelectorAll('[data-testid^="follow-tracking-group-item-"]')) {
        const id = el.dataset.testid.slice(itemPrefix.length);
        if (!id || !/^[\w-]{1,60}$/.test(id)) continue;
        const section = el.closest('[data-testid^="follow-tracking-group-section-"]');
        const net = network({chain:section ? section.dataset.testid.slice(sectionPrefix.length) : activeChain()});
        // “全部”只提供当前链的总数，不能作为可选分组。收起后不沿用之前的总数。
        if (id === 'all_group') {
          const raw = el.lastElementChild?.textContent?.trim().replace(/,/g,'');
          if (section && (net==='sol'||net==='bsc'||net==='tron') && /^\d{1,5}$/.test(raw)) {
            totals[net] = totals[net]==null || totals[net]===Number(raw) ? Number(raw) : -1;
          }
          continue;
        }
        const label = el.firstElementChild?.lastElementChild;
        const name = text(label?.textContent, 120).trim();
        const raw = el.lastElementChild?.textContent?.trim().replace(/,/g,'');
        if (!name || !/^\d+$/.test(raw)) continue;
        const group = {id, name, net, expected:Number(raw), section: !!section};
        result.set(id, group);
        if (section) {
          if (!sections.has(section)) sections.set(section, []);
          sections.get(section).push(group);
        }
      }
      // 只保留挂载期间的分组元数据。折叠后仍要求本轮能查到成员，不能沿用旧地址。
      for (const section of bar.querySelectorAll('[data-testid^="follow-tracking-group-section-"]')) {
        if (sections.has(section)) sectionHints.set(section, sections.get(section));
        else if (section.querySelector('[data-testid="follow-tracking-group-embedded"]')) sectionHints.delete(section);
        else for (const g of sectionHints.get(section) || []) result.set(g.id, {...g, collapsed:true});
      }
    }
    return result;
  }

  // GMGN 在钱包标题里单独订阅数量。只核对已挂载的钱包组件当前使用的内存值。
  // 只接受明确的纯计数读取器，不能遍历或执行任意 atom，也不打开站点的磁盘库。
  const countReader = /^(?:\(?([\w$]+)\)?=>Object\.keys\(\1\([\w$]+\)\)\.length|function(?:[\w$]*)\(([\w$]+)\)\{returnObject\.keys\(\2\([\w$]+\)\)\.length;?\})$/;
  const solGroupId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  function followRoster(scanned, count, sidebar, status) {
    const readers = new Map(), dictionaries = new Set(), titles = new Map();
    let steps = 0;
    for (const f of scanned) {
      // 一个组件会同时订阅几条链。后面的链可能排在旧版每组件 60 个 hook 之后。
      let h = f.memoizedState;
      for (let i=0; h && i<320 && steps++<12000; i++, h=h.next) {
        const state = h.memoizedState;
        if (!Array.isArray(state) || state.length !== 3) continue;
        const [value, store, atom] = state;
        if (isWindowRef(value) || isWindowRef(store) || isWindowRef(atom)) continue;
        if (typeof store?.get !== 'function' || typeof atom?.read !== 'function') continue;
        if (value === count && !('init' in atom) && readers.size < 12) {
          const fn = Function.prototype.toString.call(atom.read);
          if (fn.length < 200 && countReader.test(fn.replace(/\s+/g,''))) readers.set(atom,store);
        } else if (Array.isArray(value) && value.length <= 500) {
          for (const g of value) {
            if (g && !isWindowRef(g) && network(g)==='sol' && solGroupId.test(g.group_id) && g.group_name &&
                Number.isSafeInteger(g.wallet_nums) && g.wallet_nums >= 0 && !isToken(g))
              titles.set(g.group_id,g);
          }
        } else if (value && typeof value === 'object' && dictionaries.size < 8) {
          // 只接受钱包地址为键的完整表。忽略令牌、备注和配置对象。
          for (const key in value) {
            if (isAddr(key) && addressFamily(key)==='sol' && Array.isArray(value[key]?.group_ids)) {
              try { if (store.get(atom) === value) dictionaries.add(value); } catch {}
            }
            break;
          }
        }
      }
    }
    status.readers=readers.size;
    const check = dict => {
      if (!dict || typeof dict !== 'object' || Array.isArray(dict) || dict.then) return null;
      const rows=[], totals=new Map();
      for (const a of Object.keys(dict)) {
        if (rows.length>=count || !isAddr(a) || addressFamily(a)!=='sol') return null;
        const v = dict[a];
        if (!v || typeof v!=='object' || !Array.isArray(v.group_ids) || v.group_ids.length>500 ||
            (v.following_address!=null && v.following_address!==a) || (v.address!=null && v.address!==a) ||
            (network(v) && network(v)!=='sol') || (v.following_address!==a &&
             (v.address!==a || network(v)!=='sol' || isToken(v) || typeof v.tg_alert_enabled!=='boolean'))) return null;
        const ids=[...new Set(v.group_ids.map(groupId))];
        if (ids.some(id=>!solGroupId.test(id) || (sidebar.get(id)?.net && sidebar.get(id).net!=='sol'))) return null;
        for(const id of ids) totals.set(id,(totals.get(id)||0)+1);
        rows.push({following_address:a, group_ids:ids, remark:text(v.remark || v.following_name)});
      }
      if(rows.length!==count || !totals.size)return null;
      for (const g of sidebar.values()) {
        if (g.net==='sol' && !g.collapsed && g.expected!==(totals.get(g.id)||0)) {
          status.rejected=true; return null;
        }
      }
      const names=[];
      for (const [id, n] of totals) {
        const g=titles.get(id);
        if (g && !sidebar.has(id)) {
          if (g.wallet_nums!==n) {status.rejected=true;return null;}
          names.push(g);
        }
      }
      return {rows,names};
    };
    for(const [atom,store] of readers) {
      try {
        let table, calls=0;
        if (store.get(atom)!==count) continue;
        const n=atom.read(dep=>{
          if (++calls!==1 || !dep || typeof dep.read!=='function') throw Error();
          return table=store.get(dep);
        });
        if(n!==count || calls!==1)continue;
        const verified=check(table);
        if(verified){status.source='counter';return verified;}
      } catch { /* 本轮未能核实就留给下一轮，不影响正常读取。 */ }
    }
    if (status.rejected) return null;
    for(const table of dictionaries){
      const verified=check(table);
      if(verified){status.source='table';return verified;}
    }
    return null;
  }

  function scanGroups() {
    const root = rootFiber();
    remarkN.clear();
    const totals = {}, sidebar = sidebarGroups(totals);
    const primary = network({chain:activeChain()});
    const typedSol = new Set(), solIds = new Set();
    function noteSol(row) {
      if (addressFamily(row.following_address)!=='sol') return;
      typedSol.add(row.following_address);
      for (const x of row.group_ids) {
        const id = groupId(x);
        if (!isToken(x) && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) solIds.add(id);
      }
    }
    const groups = new Map();        // 同一个 ID 可以在不同链上有不同名字
    const links = [];
    const resonanceOnly = new Set();
    const walletG = new Map();       // addressKey -> Set(group_id)
    const walletN = new Map();       // addressKey -> name
    let walletObjs = 0, sampleKeys = null, sampleG = null, n = 0, remarkMaps = 0;
    const markAtoms = [];                               // 这一轮看到的单钱包备注 atom（SOL / EVM 各自一张大表）
    let markStore = null;
    let remaining = 100000;
    const visited = new WeakSet(), walletVisited = new WeakSet();
    const register = (v, trusted, net, walletGroup = false) => {
      const id = groupId(v), ui = sidebar.get(id);
      const name = ui?.name || text(v.group_name ?? v.groupName ?? v.name, 120).trim();
      if (!id || /[:@]/.test(id) || !name) return;
      if (!groups.has(id)) groups.set(id, new Map());
      const names = groups.get(id);
      if (!names.has(name)) names.set(name, { name, trusted: false, nets: new Set() });
      const entry = names.get(name);
      entry.trusted ||= trusted;
      entry.walletGroup ||= !!ui || walletGroup || (trusted && (v.group_name != null || v.groupName != null));
      if (net) entry.nets.add(net);
    };
    for (const g of sidebar.values()) register(g, true, g.net);
    // 无父字段名的独立 hook 也可能是钱包表。暂存关联，等所有分组读完再校验。
    function link(addr, list, name, net, needsProof = false, sourceName = '') {
      const a = addressKey(addr);
      const ids = [];
      for (const x of list) {
        const id = groupId(x);
        if (isToken(x) || !id || /[:@]/.test(id)) continue;
        if (typeof x === 'object') register(x, !needsProof, network(x) || net);
        ids.push(id);
      }
      if (ids.length) links.push({a, ids, net, needsProof, sourceName, name: text(name)});
      return ids;
    }
    function readMemberList(list, id, trusted, net, sourceName) {
      const values = Array.isArray(list) ? list : list instanceof Set ? list.values() :
        list instanceof Map ? list.keys() : Object.keys(list);
      let i = 0;
      for (const x of values) {
        if (++i > 10000) break;
        if (!x || isToken(x)) continue;
        const explicit = ADDRESS.map(k => x[k]).find(isAddr);
        const addr = explicit || (typeof x === 'string' ? x : x.address ?? x.maker);
        if (!isAddr(addr)) continue;
        if (typeof x === 'string' && !Array.isArray(list) && !(list instanceof Set) &&
            (list instanceof Map ? list.get(x) : list[x]) === false) continue;
        link(addr, [id], x.remark || x.name, network(x) || net, !trusted && !explicit, sourceName);
      }
    }
    function visit(v, depth, trusted = false, mapAddr = '', net = '', groupList = false) {
      if (!v || typeof v !== 'object' || depth > (trusted ? 10 : 6)) return;
      if (skipBranch(v)) return;
      const seen = trusted ? walletVisited : visited;
      if (mapAddr && (Array.isArray(v) || v instanceof Set)) {
        link(mapAddr, Array.from(v).slice(0, 10000), '', net, !trusted);
        return;
      }
      if (seen.has(v) || remaining <= 0) return;
      remaining--;
      seen.add(v);
      if (Array.isArray(v)) {
        for (let i = 0; i < v.length && i < 10000; i++) visit(v[i], depth + 1, trusted, '', net, groupList);
        return;
      }
      if (v instanceof Map) {
        let count = 0;
        for (const [k, value] of v) {
          if (++count > 10000) break;
          follow(k, value, depth, trusted, net);
        }
        return;
      }
      const ui = sidebar.size ? sidebar.get(groupId(v)) : null;
      if (ui) { trusted = true; net = ui.net || net; }
      const assetList = v.tokens ?? v.token_list ?? v.tokenList;
      // GMGN 追踪记录同时可能带有持仓或代币字段，先认实名单结构。
      const trackingRow = isAddr(v.following_address) && Array.isArray(v.group_ids);
      if (trackingRow) noteSol(v);
      if (!trackingRow && (isToken(v) || (!ui && assetList != null && (v.group_id != null || v.groupId != null || groupList)
          && !ADDRESS.some(k => isAddr(v[k])) && !isAddr(v.address)))) {
        // 同一份状态可能同时保存 tokens 与 walletGroups，只沿明确的钱包字段继续。
        for (const k in v) if (walletKey.test(k) && !tokenKey.test(k)) follow(k, v[k], depth, trusted, net);
        return;
      }
      const explicit = ADDRESS.find(k => isAddr(v[k]));
      trusted ||= !!explicit || [v.group_type, v.groupType, v.type].some(t => typeof t === 'string' && walletKey.test(t));
      const ak = explicit || ['address','maker'].find(k => isAddr(v[k]));
      const addr = ak ? v[ak] : mapAddr;
      const isGroup = ui || groupList || v.group_name || v.groupName || v.wallets || v.members || v.addresses || v.group_type === 'wallet';
      const id = v.group_id ?? v.groupId ?? (trusted && isGroup ? v.id : null);
      const gk = addr && GROUP_KEYS.find(k => v[k] != null && v[k] !== '' && (!Array.isArray(v[k]) || v[k].length));
      if (gk || id != null || v.chain != null || v.chain_id != null || v.chainId != null || v.network != null) net = network(v) || net;
      if (!ak) {                                                                    // 「地址 → 备注」字典：{ 地址: '备注' } 或 { 地址: { remark } }
        let hits = 0, tried = 0;
        for (const key in v) {
          if (++tried > 60) break;
          if (!isAddr(key)) continue;
          const val = v[key];
          if (isWindowRef(val)) continue;
          const rm = typeof val === 'string' ? val : val && typeof val === 'object' && typeof (val.remark ?? val.mark) === 'string' ? (val.remark ?? val.mark) : '';
          if (rm && rm.trim() && rm.length <= 40) { hits++; remarkN.set(addressKey(key), rm.trim()); }
        }
        if (hits) remarkMaps++;
      }
      if (!addr && id != null && (ui || v.group_name || v.groupName || v.name)) {
        const sourceName = ui?.name || text(v.group_name ?? v.groupName ?? v.name, 120).trim();
        for (const [k, arr] of Object.entries(v)) {
          if (!arr || typeof arr !== 'object' || tokenKey.test(k) || isWindowRef(arr)) continue;
          const walletList = walletKey.test(k);
          const members = walletList || /^(members|addresses|address_list|addressList|list|items|accounts|users)$/i.test(k);
          if (walletList) trusted = true;
          if (members || (ui && Array.isArray(arr))) {
            readMemberList(arr, id, trusted, net, sourceName);
          } else if (Array.isArray(arr)) {
            for (const x of arr.slice(0,10000)) {
              if (!x || isToken(x)) continue;
              const a = ADDRESS.map(q => x[q]).find(isAddr);
              if (!a) continue;
              trusted = true;
              link(a, [id], x.remark || x.name, network(x) || net, false, sourceName);
            }
          }
        }
        register(v, trusted, net, (groupList && trusted) || v.group_type === 'wallet');
      }
      if (addr) {
        const rm = text(v.remark).trim();
        if (rm && rm.length <= 40) remarkN.set(addressKey(addr), rm);
        if(!gk && /^(following|follow)_?address$/i.test(ak||'') && !isToken(v))resonanceOnly.add(addressKey(addr));
        if (gk) {
          const walletEvidence = trusted || ak === 'maker' || !!v.following_name || !!v.wallet_remark ||
            ((ak === 'address' || mapAddr) && (gk === 'group_ids' || gk === 'groupIds'));
          const raw = v[gk];
          let values = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [raw];
          if (raw instanceof Set) values = [...raw];
          else if (raw instanceof Map) values = [...raw].filter(([,on]) => on).map(([id]) => id);
          else if (raw && typeof raw === 'object' && !Array.isArray(raw) && !groupId(raw))
            values = Object.keys(raw).filter(id => raw[id] && (trusted || sidebar.has(id)));
          const ids = link(addr, values, rm || v.name || v.following_name || v.nick_name, net, !walletEvidence);
          walletObjs++;
          if (!sampleKeys) { sampleKeys = Object.keys(v).slice(0, 25); sampleG = ids.slice(0, 5).join(',').slice(0, 80); }
        }
      }
      let c = 0;
      for (const k in v) {
        if (++c > (trusted || isAddr(k) ? 10000 : 500)) break;
        let child;
        try { child = v[k]; } catch { continue; }
        follow(k, child, depth, trusted, net);
      }
    }
    function follow(k, x, depth, trusted, net) {
      if (!x || typeof x !== 'object' || (typeof k !== 'string' && typeof k !== 'number')) return;
      if (!isAddr(k) && tokenKey.test(k)) return;
      const group = sidebar.size ? sidebar.get(String(k)) : null;
      if (group && !isWindowRef(x)) readMemberList(x, group.id, true, group.net, group.name);
      const childNet = /^(eth|ethereum|base|bsc|sol|solana|evm|rbh|robinhood|arb|arbitrum|polygon|optimism|monad|mon|x[-_ ]?layer|ink|hyper[-_]?evm|hype|hyper|arc|stable|avalanche|avax|elysium|ely|mega[-_]?eth|mega|tron|trx)$/i.test(k) ? network({chain:k}) : net;
      visit(x, depth + 1, trusted || walletKey.test(k), isAddr(k) ? k : '', childNet, /group/i.test(k));
    }
    // 先读实际挂载的追踪组件，再全页兜底。虚拟列表或其他模块不能先耗尽扫描预算。
    // 首页、战壕和代币页把钱包数量挂在浮窗标题，列表在独立的组件树中。
    const anchors = document.querySelectorAll?.(
      '[data-testid="follow-tracking-wallet-tab"],[data-testid="follow-tracking-float-drag"],' +
      '[data-testid="follow-tracking-tab"],' + sidebarSelector +
      ',[data-testid="follow-tracking-group-embedded"],[data-testid^="follow-tracking-group-section-header-"],' +
      '[data-sentry-component="WalletTable"],[data-sentry-component="WalletTrack"]') || [];
    const scanned = new Set();
    function currentFiber(el) {
      let f = fiberOf(el);
      // React 可能把 DOM 指针留在上一棵树。只沿当前树向上查，避免把已删成员带回来。
      if (f?.alternate && root) {
        let top = f;
        for (let d = 0; top.return && d < 300; d++) top = top.return;
        if (top !== root && top.alternate === root) f = f.alternate;
      }
      return f;
    }
    // 每条可见分组行的 item/group 可能只出现在局部 props，且没有重复携带组名。
    for (const el of document.querySelectorAll?.('[data-testid^="follow-tracking-group-item-"]') || []) {
      const ui = sidebar.get(el.dataset.testid.slice(itemPrefix.length));
      if (!ui || !el.closest(sidebarSelector)) continue;
      let f = currentFiber(el);
      for (let j = 0; f && j < 6; j++, f = f.return) {
        const props = f.memoizedProps;
        if (!props) continue;
        for (const value of [props, props.group, props.item, props.record, props.data]) {
          if (value && groupId(value) === ui.id) visit(value, 0, true, '', ui.net, true);
        }
      }
    }
    const floatHeader = document.querySelector?.('[data-testid="follow-tracking-wallet-tab"]');
    const walletCount = floatHeader?.textContent?.replace(/,/g,'').match(/\d+/)?.[0];
    for (const el of anchors) {
      let f = currentFiber(el);
      for (let i = 0; f && i < 18; i++, f = f.return) {
        if (scanned.has(f) || f.tag === 3) break;
        scanned.add(f);
        const p = f.memoizedProps;
        if (p && typeof p === 'object') {
          for (const k of Object.keys(p)) {
            if (/group|wallet|follow|address|^data$|^list$|^items$|^members$/i.test(k) && !tokenKey.test(k))
              follow(k, p[k], 0, walletKey.test(k), network(p));
          }
        }
        let h = f.memoizedState;
        for (let j = 0; h && j < 60; j++, h = h.next) {
          visit(h.memoizedState, 0);
          if (h.queue) visit(h.queue.lastRenderedState, 0);
        }
      }
    }
    // 仅从已加载的追踪组件中提取明确的名单字段，不把整个状态传给扩展。
    const inspected = new WeakSet();
    let budget = 30000;
    function findFollowing(v, depth = 0) {
      if (!v || typeof v !== 'object' || depth > 8 || budget-- <= 0 || inspected.has(v) ||
          skipBranch(v)) return;
      inspected.add(v);
      if (isAddr(v.following_address) && Array.isArray(v.group_ids)) {
        noteSol(v);
        if(!v.group_ids.length&&!isToken(v))resonanceOnly.add(addressKey(v.following_address));
        link(v.following_address, v.group_ids, v.remark || v.following_name, network(v));
        return;
      }
      if (Array.isArray(v) || v instanceof Map || v instanceof Set) {
        for (const obj of v.values()) {
          if (budget <= 0) break;
          findFollowing(obj, depth + 1);
        }
      } else {
        let n = 0;
        for (const k in v) {
          if (++n > 10000 || budget <= 0) break;
          if (!isAddr(k) && /secret|session|password|cookie|private|credential|auth|token|favou?rite/i.test(k)) continue;
          const child = Object.getOwnPropertyDescriptor(v,k)?.value;
          if (child && typeof child === 'object') findFollowing(child, depth + 1);
        }
      }
    }
    for (const f of scanned) {
      findFollowing(f.memoizedProps);
      let h = f.memoizedState;
      for (let i=0; h && i<60; i++, h=h.next) findFollowing(h.memoizedState);
    }
    const stack = root ? [root] : [];
    while (stack.length && n < 40000) {
      const f = stack.pop(); n++;
      // 部分链的钱包表只在列表组件 props 中。只读钱包相关字段，不遍历整棵 props 树。
      const props = f.memoizedProps;
      if (props && typeof props === 'object') {
        for (const k in props) if (walletKey.test(k) && !tokenKey.test(k)) follow(k, props[k], 0, true, '');
      }
      let h = f.memoizedState, i = 0;
      while (h && typeof h === 'object' && i++ < 60) {
        const hs = h.memoizedState;
        // GMGN 的备注存在 jotai store 里：成交行用 useAtomValue 读 [ {mark, emoji, color}, store, atom ]
        if (Array.isArray(hs) && hs.length === 3 && hs[0] && !isWindowRef(hs[0]) && typeof hs[0].mark === 'string' &&
            hs[1] && !isWindowRef(hs[1]) && typeof hs[1].get === 'function' && hs[2] && !isWindowRef(hs[2]) &&
            typeof hs[2].read === 'function' && markAtoms.length < 40) { markStore = hs[1]; markAtoms.push(hs[2]); }
        visit(hs, 0);
        if (h.queue && h.queue.lastRenderedState !== h.memoizedState) visit(h.queue.lastRenderedState, 0);
        h = h.next;
      }
      if (f.sibling) stack.push(f.sibling);
      if (f.child) stack.push(f.child);
    }

    const recovery={source:'',readers:0,rejected:false};
    // 只补追踪页完全未读到 SOL 的情况，不拼接部分名单，不向交易页复用本轮的候选表。
    if(typeof location!=='undefined' && location.pathname==='/follow' && primary==='sol' &&
       Number(walletCount)>0 && Number(walletCount)<=10000 && !typedSol.size && !links.some(x=>addressFamily(x.a)==='sol')){
      try {
        const current=followRoster(scanned,Number(walletCount),sidebar,recovery);
        if(current){
          for(const g of current.names)register(g,true,'sol',true);
          for(const row of current.rows){
            noteSol(row);
            if(row.group_ids.length)link(row.following_address,row.group_ids,row.remark,'sol');
            else resonanceOnly.add(row.following_address);
          }
        }
      } catch { recovery.source=''; }
    }
    readMarks(markStore, markAtoms);

    // 仅有名称的分组必须能由钱包记录佐证。链字段用于区分重名 ID，不覆盖实际地址类型。
    // 浮窗可能有真实跟踪记录和组 UUID，却没有组名。按原 ID 匹配规则，不猜默认组。
    for (const id of solIds) {
      if (!groups.has(id)) register({group_id:id, group_name:'SOL 分组 · ' + id.slice(0,8)}, false, 'sol');
    }
    const resolved = new Map();
    for (const [id, names] of groups) {
      const candidates = [...names.values()];
      const known = candidates.filter(g => g.trusted);
      const choices = known.length ? known : candidates;
      for (const g of choices) {
        const tag = [...g.nets].sort()[0];
        if (choices.length > 1 && (!tag || choices.some(x => x !== g && x.nets.has(tag)))) continue;
        g.id = choices.length === 1 ? id : id + '@' + tag;
        g.chains = new Set();
        g.count = 0;
        resolved.set(g.id, g);
      }
    }
    // 同 ID 跨链时，SOL 地址本身足以消除歧义。多个 EVM 组无法仅靠 0x 确定具体链。
    const byNet = new Map(), byFamily = new Map();
    function unique(map, key, g) {
      if (!map.has(key)) map.set(key, g);
      else if (map.get(key) !== g) map.set(key, null);
    }
    for (const [id, names] of groups) for (const g of names.values()) {
      if (!g.id || g.id === id) continue;
      for (const net of g.nets) {
        unique(byNet, id + '@' + net, g);
        unique(byFamily, id + '@' + networkFamily(net), g);
      }
    }
    for (const {a, ids, net, needsProof, sourceName, name} of links) for (const id of ids) {
      const family = addressFamily(a);
      const exact = net && networkFamily(net) === family ? byNet.get(id + '@' + net) : null;
      const ui = sidebar.get(id);
      if (ui?.net && networkFamily(ui.net)!==family) continue;
      const g = resolved.get(id) || exact || byFamily.get(id + '@' + family);
      if (!g || (needsProof && !g.trusted) || (sourceName && sourceName !== g.name)) continue;
      if (name && !walletN.has(a)) walletN.set(a, name);
      if (!walletG.has(a)) walletG.set(a, new Set());
      const set = walletG.get(a);
      if (set.has(g.id)) continue;
      set.add(g.id);
      g.count++;
      g.chains.add(family);
    }
    const pageGroups = [...resolved.values()].filter(g => g.count ||
      (g.walletGroup && !sidebar.get(g.id)?.collapsed && (sidebar.has(g.id) || g.name !== 'Popular' ||
        /^[a-f0-9-]{36}$/i.test(g.id)))).map(g => {
      const ui = sidebar.get(g.id);
      const chains = [...g.chains].sort();
      if (!chains.length && ui?.net) chains.push(networkFamily(ui.net));
      return { id: g.id, name: g.name, count: g.count, expected: ui?.expected, sidebarNet: ui?.section && !ui.collapsed ? ui.net : '', section: ui?.section === true && !ui.collapsed, chains, chain: chains.length > 1 ? 'multi' : chains[0] || '' };
    });

    // 不传整张备注表，只有当前分组里的成员和成交行需要展示名字。
    return {
      groups: pageGroups,
      resonanceOnly: [...resonanceOnly].filter(a=>!walletG.has(a)).map(a=>[a,text(remarkN.get(a))]),
      wallets: Array.from(walletG, ([addr, ids]) =>
        [addr, [...ids], text(walletN.get(addr)) || text(remarkN.get(addr))]),
      diag: {
        walletObjs, fibers: n, scoped: scanned.size, limitReached: remaining <= 0,
        recovery, primary, totals, walletCount: walletCount ? Number(walletCount) : null, typedSol: typedSol.size, sidebarSize:sidebar.size,
        solCandidates: new Set(links.filter(x => addressFamily(x.a)==='sol').map(x => x.a)).size, keys: sampleKeys ? sampleKeys.join(',') : '',
        g: sampleG || '', remarks: remarkN.size, remarkMaps, markDiag
      }
    };
  }

  // ---------- 行和成交数据 ----------
  const remarkN = new Map();          // addressKey -> GMGN 备注（扫描页面时收集）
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
          if (isAddr(k) && rm && rm.trim()) { remarkN.set(addressKey(k), rm.trim()); c++; }
        }
      }
      markDiag = `备注表 ${markMaps.size} 张 / ${c} 条`;
    } catch (e) { markStore = null; markMaps.clear(); markDiag = '读备注表出错'; }
  }
  const itemRemark = (it) => {
    const mi = it.maker_info || {};
    return [it.remark, it.maker_remark, it.wallet_remark, it.maker_name, mi.remark, mi.name, mi.twitter_name, mi.ens]
      .find((x) => typeof x === 'string' && x.trim()) || '';
  };

  function itemOf(row, f = mountedFiber(row)) {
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
  function assetOf(row, it) {
    // 同名币可以同时出现在浮窗。以这张卡片指向的代币详情链接为准。
    const link = row.origin === 'https://gmgn.ai' && /^\/([\w-]+)\/token\/(?:[a-z0-9-]{1,32}_)?([a-z0-9]+)\/?$/i.exec(row.pathname);
    if (link && isAddr(link[2])) {
      const chain = network({chain:link[1]});
      if (chain) return {chain, base_address:link[2]};
    }
    const address = [it.base_address, it.base_token?.address, it.token?.address,
      it.token_address, it.base_token_address, it.token_info?.address].find(isAddr);
    // 只用本笔成交的数据补链名，浮窗当前打开的详情页可能属于另一条链。
    const nets = [it, it.base_token, it.token, it.token_info].filter(Boolean).map(network).filter(Boolean);
    return {chain:nets.find(n => n !== 'evm') || nets[0] || '', base_address:address || ''};
  }
  const usdOf = (it) => Number(it.amount_usd || it.cost_usd || it.usd || 0);
  const tsOf = (it) => { const t = Number(it.timestamp || it.ts || 0); return t > 1e12 ? t / 1000 : t; };

  // 卡片没渲染 MC 时只取这笔成交明确提供的市值。复用中的行可能仍带着上一份代币数据。
  function tradeMarketCap(it, asset) {
    for (const info of [it, it.base_token, it.token, it.token_info]) {
      if (!info) continue;
      const raw = info.market_cap_usd ?? info.market_cap ?? info.marketCap;
      if (typeof raw !== 'number' && !(typeof raw === 'string' && /^\d{1,18}(?:\.\d+)?$/.test(raw.trim()))) continue;
      const address = info === it
        ? [it.base_address, it.base_token?.address, it.token?.address, it.token_address, it.base_token_address, it.token_info?.address].find(isAddr)
        : info.address;
      if (isAddr(address) && addressKey(address) !== addressKey(asset.base_address)) continue;
      const chain = network(info) || network(it);
      if (chain && chain !== 'evm' && asset.chain && asset.chain !== chain) continue;
      const cap = Number(raw);
      if (Number.isFinite(cap) && cap > 0) return cap;
    }
    return null;
  }

  // 仅接受发行平台字段。当前交易所、池地址、代币名和地址后缀均不代表发行来源。
  function padOf(it) {
    const pads = new Set();
    for (const obj of [it, it.base_token, it.token, it.token_info]) {
      if (!obj) continue;
      for (const raw of [obj.launchpad, obj.launchpad_name, obj.launchpad_platform, obj.launch_platform, obj.launchpad_type, obj.origin_launchpad]) {
        const name = typeof raw === 'object' ? raw?.name : raw;
        if (typeof name !== 'string') continue;
        if (/^flap(?:[._-]?sh)?$/i.test(name.trim())) pads.add('flap');
        if (/^four[. _-]?meme$/i.test(name.trim())) pads.add('four');
      }
    }
    return pads.size === 1 ? [...pads][0] : '';
  }
  const tokenLogo=it=>text(it.base_token?.logo||it.base_token?.logo_url||it.token?.logo||it.token?.logo_url||
    it.token_info?.logo||it.token_info?.logo_url||it.token_logo||it.base_token_logo,512);
  function trade(row) {
    const it = itemOf(row);
    if (!it || !isAddr(it.maker)) return null;
    const asset = assetOf(row, it);
    // Preserve the explicit chain signals of this transaction for Callouts.
    // The row link may briefly belong to a different trade during list recycling.
    const hints=new Set();
    let conflict=false;
    if(/^0x/i.test(it.maker)){
      const explicit=[it.base_address,it.base_token?.address,it.base_token_address,
        it.token?.address,it.token_address,it.token_info?.address].find(isAddr);
      conflict=!!explicit&&addressKey(explicit)!==addressKey(asset.base_address);
      for(const info of [it,it.base_token,it.token,it.token_info]){
        if(!info||typeof info!=='object'||isWindowRef(info))continue;
        for(const key of ['chain','chain_name','chainId','chain_id','network']){
          const v=info[key];
          if(!v||isWindowRef(v))continue;
          for(const raw of typeof v==='object'?[v.name,v.id]:[v]){
            const text=typeof raw==='string'?raw.trim().toLowerCase():'';
            const n=/^(?:eip155:\d{1,12}|[a-z0-9][a-z0-9 _-]{0,27})$/.test(text)?text:chainKey(raw);
            if(n&&n!=='evm'&&n!==asset.chain)hints.add(n);
          }
        }
      }
    }
    return {
      ...(conflict?{calloutAddressConflict:true}:{}),
      ...(hints.size?{calloutNetworks:[...hints]}:{}),
      id: text(idOf(it), 220), maker: it.maker, side: text(it.side, 8),
      symbol: text(symOf(it), 256), ...asset, pad: padOf(it), market_cap: tradeMarketCap(it, asset),
      logo: tokenLogo(it),
      amount_usd: usdOf(it), timestamp: tsOf(it), is_open_or_close: Number(it.is_open_or_close),
      remark: text(itemRemark(it)), mark: text(remarkN.get(addressKey(it.maker)))
    };
  }

  // A pre-update bridge may still consume wtp:trade:result before the new
  // isolated world can see it. Reply on this exact row, synchronously. The
  // caller attaches its listener for one read only, so reloads cannot stack it.
  window.addEventListener('wtp:callout-row-v2',e=>{
    if(e.target===window){e.preventDefault();return}
    const row=e.target;
    if(!(row instanceof HTMLAnchorElement))return;
    e.stopImmediatePropagation();
    const value=trade(row);
    if(value)row.dispatchEvent(new CustomEvent('wtp:callout-row-v2:result',{detail:JSON.stringify(value)}));
  },true);

  if(upgrade)return;
  // A DOM node can still point at the previous React tree after a list update.
  function mountedFiber(el) {
    const f=fiberOf(el);
    if(!f?.alternate)return f;
    let head=f;
    for(let i=0;i<300&&head.return;i++)head=head.return;
    const current=rootFiber();
    return current&&head.alternate===current?f.alternate:f;
  }
  // The token's own Following / Activity table is independent of the wallet
  // ticker. Only use already loaded rows for this exact chain and contract.
  function tokenHistory(){
    const match=/^\/([a-z][a-z0-9_-]{1,17})\/token\/(?:[a-z0-9-]{1,32}_)?([a-zA-Z0-9]+)\/?$/.exec(location.pathname);
    if(!match||!isAddr(match[2]))return [];
    const chain=chainKey(match[1]),ca=addressKey(match[2]);
    if(!chain||networkFamily(chain)!==addressFamily(ca))return [];
    const table=document.querySelector('[role="tabpanel"][id$="-panel-following"] .g-table-recycler-scroll');
    if(!table||table.closest('[hidden],[aria-hidden="true"],.pi-tabs-tabpane-hidden'))return [];
    const symbolEl=document.querySelector('[data-testid="token-detail-symbol"]');
    let symbol='',f=symbolEl&&mountedFiber(symbolEl);
    // A route change can commit before the table or header. Don't reuse the old symbol.
    for(let i=0;i<40&&f;i++,f=f.return){
      const v=f.memoizedProps?.value;
      if(!v||!isAddr(v.address)||!network(v))continue;
      if(network(v)!==chain||addressKey(v.address)!==ca)return [];
      symbol=text(symbolEl.textContent?.trim(),256);
      break;
    }
    f=mountedFiber(table);
    let rows;
    for(let i=0;i<32&&f;i++,f=f.return){
      const data=f.memoizedProps?.dataSource;
      if(Array.isArray(data)){rows=data;break;}
    }
    if(!rows?.length)return [];
    const out=[],now=Date.now()/1000;
    for(const it of rows.slice(0,3000)){
      if(!it||!isAddr(it.maker)||addressFamily(it.maker)!==networkFamily(chain)||
         !isAddr(it.token_address)||addressKey(it.token_address)!==ca)continue;
      const side=it.event||it.side,ts=tsOf(it),usd=Number(it.amount_usd);
      if(!['buy','sell'].includes(side)||(it.side&&it.side!==side)||
         !(ts>now-3600&&ts<=now)||it.amount_usd==null||it.amount_usd===''||!Number.isFinite(usd)||usd<0)continue;
      if(['chain','chain_name','chainId','chain_id','network'].some(k=>it[k]!=null&&chainKey(it[k])!==chain))continue;
      if(!it.id&&!it.tx_hash&&!it.transaction_hash)continue;
      out.push({chain,base_address:ca,id:text(idOf(it),220),maker:it.maker,side,
        symbol:symbol||text(symOf(it),256),timestamp:ts,amount_usd:usd,
        is_open_or_close:Number(it.is_open_or_close),remark:text(itemRemark(it)),mark:text(remarkN.get(addressKey(it.maker)))});
    }
    return out;
  }
  window.addEventListener('wtp:token-history',e=>{
    if(e.target!==document)return;
    e.stopImmediatePropagation();
    let batch=[];
    try{batch=tokenHistory();}catch{}
    window.dispatchEvent(new CustomEvent('wtp:token-history:result',{detail:JSON.stringify(batch)}));
  },true);
  // 同步回应，不写入 HTML 属性，不返回 React 对象。
  // 只读同一条实际追踪行所属的列表数组，必须能在数组中找到该行。不滚动、不请求历史。
  window.addEventListener('wtp:history',e=>{
    const row=e.target;
    if(!(row instanceof HTMLAnchorElement))return;
    e.stopImmediatePropagation();
    let f=mountedFiber(row), trades=[];
    const current=itemOf(row,f);
    if(!current)return;
    for(let depth=0;f&&depth<16;f=f.return,depth++){
      const p=f.memoizedProps;
      if(!p)continue;
      for(const field of ['items','list','records','data','dataSource','trades','transactions','rows','itemData']){
        const arr=p[field];
        if(!Array.isArray(arr)||arr.length<=trades.length)continue;
        const list=arr.slice(0,3000);
        if(!list.some(x=>x===current || (x && current.id && x.id===current.id &&
          x.maker===current.maker && x.side===current.side && tsOf(x)===tsOf(current))))continue;
        trades=list;
      }
    }
    const now=Date.now()/1000, batch=[];
    for(const it of trades){
      if(!it||!['buy','sell'].includes(it.side)||!(tsOf(it)>now-3600&&tsOf(it)<=now))continue;
      if(!isAddr(it.maker))continue;
      // 非当前行只能使用成交自己的链与合约，不能沿用当前行的代币链接。
      const asset=assetOf({},it);
      batch.push({id:text(idOf(it),220),maker:it.maker,side:it.side,...asset,
        symbol:text(symOf(it),256),logo:tokenLogo(it),timestamp:tsOf(it),amount_usd:usdOf(it),
        mark:text(remarkN.get(addressKey(it.maker))),remark:text(itemRemark(it)),
        market_cap:tradeMarketCap(it,asset),is_open_or_close:Number(it.is_open_or_close),pad:padOf(it)});
    }
    window.dispatchEvent(new CustomEvent('wtp:history:result',{detail:JSON.stringify(batch)}));
  },true);
  window.addEventListener('wtp:groups', (e) => {
    if (e.target !== document) return;
    e.stopImmediatePropagation();
    window.dispatchEvent(new CustomEvent('wtp:groups:result', { detail: JSON.stringify(scanGroups()) }));
  }, true);
  window.addEventListener('wtp:trade', (e) => {
    const row = e.target;
    if (!(row instanceof HTMLAnchorElement)) return;
    e.stopImmediatePropagation();
    const value = trade(row);
    if (value) window.dispatchEvent(new CustomEvent('wtp:trade:result', { detail: JSON.stringify(value) }));
  }, true);
})();
