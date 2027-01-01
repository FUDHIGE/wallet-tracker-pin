// 隔离脚本。按真实网络与合约分桶，所有时钟由调用方传入，便于离线回放。
const WtpResonance = (() => {
  const TTL = 3600000, LIMIT = 50000;
  const aliases = new Map(Object.entries({
    '1':'eth', ethereum:'eth','56':'bsc',bnb:'bsc',bnbchain:'bsc',binance:'bsc',
    '8453':'base',solana:'sol','101':'sol','42161':'arbitrum',arb:'arbitrum',
    '10':'optimism',op:'optimism','137':'polygon',matic:'polygon',
    '43114':'avalanche',avax:'avalanche','143':'monad','196':'xlayer','57073':'ink','999':'hyperevm',
    mon:'monad',ely:'elysium',robinhoodchain:'robinhood',rbh:'robinhood','robinhood-chain':'robinhood',robinhood_chain:'robinhood',
    'x-layer':'xlayer',x_layer:'xlayer','x layer':'xlayer',trx:'tron',
    hype:'hyperevm',hyper:'hyperevm','hyper-evm':'hyperevm',hyper_evm:'hyperevm',
    mega:'megaeth','mega-eth':'megaeth',mega_eth:'megaeth',
    '59144':'linea','324':'zksync','534352':'scroll','250':'fantom','5000':'mantle',
    '81457':'blast','130':'unichain','146':'sonic'
  }));
  // Panel and popup must show the same label for each GMGN route.
  const labels=new Map(Object.entries({sol:'SOL',bsc:'BSC',base:'BASE',eth:'ETH',robinhood:'RBH',xlayer:'X Layer',ink:'Ink',
    arbitrum:'ARB',hyperevm:'HYPE',arc:'ARC',stable:'STABLE',avalanche:'AVAX',elysium:'ELY',
    megaeth:'MEGA',monad:'MON',tron:'TRON',optimism:'OP',polygon:'POL'}));
  const shades=new Map(Object.entries({
    bsc:['#ffd24c','#805800'],eth:['#b5bcff','#4a4cb5'],sol:['#62efd0','#006a59'],base:['#79b9ff','#1458bd'],
    robinhood:['#acf966','#346e08'],xlayer:['#d7deec','#39435b'],ink:['#c6a7ff','#5726a6'],arbitrum:['#6dbdfa','#08649d'],
    hyperevm:['#50e3c2','#00674f'],arc:['#9ab5ff','#294da7'],stable:['#62dfc5','#036859'],
    avalanche:['#ff8b8c','#b42932'],elysium:['#d9a1ff','#7933aa'],megaeth:['#99deff','#176989'],
    monad:['#bba5ff','#6030bd'],tron:['#ff8a90','#b82531']
  }));
  const chainLabel=net=>labels.get(net)||(/^[a-z][a-z0-9_-]{0,17}$/.test(net)?net.toUpperCase():'未知链');
  const isTron=address=>typeof address==='string'&&/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address);
  const family=address=>address.startsWith('0x')?'evm':isTron(address)?'tron':'sol';
  function network(raw) {
    if (typeof raw !== 'string' && typeof raw !== 'number') return '';
    let key = String(raw).toLowerCase().trim();
    if (/^0x[\da-f]+$/.test(key)) key = String(Number(key));
    return aliases.get(key) || (/^[a-z][a-z0-9_-]{1,17}$/.test(key) &&
      !['evm','all','multi','unknown','none','undefined','null','auto','false','true'].includes(key) ? key : '');
  }
  // 只取选中的具体链，不从读到的分组反推。null 表示没有足够的选链信息。
  function selection(raw) {
    let explicit = false, unscoped = false;
    const set = new Set();
    const walk = (v, depth=0) => {
      if (v == null || depth > 5) return;
      const next = x => walk(x,depth+1);
      if (Array.isArray(v)) {
        if (!v.length) explicit = true;
        v.slice(0,100).forEach(next); return;
      }
      if (typeof v === 'object') {
        if (v.enabled === false || v.selected === false || v.checked === false) { explicit = true; return; }
        const field = ['chain','chain_id','chainId','chainName','network','value','key','id','name'].find(k =>
          Object.hasOwn(v,k) && v[k] != null && typeof v[k] !== 'boolean');
        if (field) { next(v[field]); return; }
        for (const [k,x] of Object.entries(v).slice(0,100)) {
          if (/^(chains|list|selected|networks|selected_?chains)$/i.test(k)) next(x);
          else if (x === true || x === 1 || x?.selected || x?.enabled || x?.checked) next(k);
          else if (x === false || x === 0 || x?.selected === false || x?.enabled === false) explicit = true;
        }
        return;
      }
      if (!['string','number'].includes(typeof v)) return;
      const s = String(v).trim();
      if (/^["\[{]/.test(s)) { try { next(JSON.parse(s)); } catch {} return; }
      for (const part of s.replace(/\bx layer\b/ig,'xlayer').split(/[,，|+\s;/]+/)) {
        if (/^(evm|all|multi)$/i.test(part)) unscoped = true;
        const chain = network(part);
        if (chain) set.add(chain);
      }
    };
    walk(raw);
    return !unscoped && (set.size || explicit) ? set : null;
  }
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const mints=new Map();
  function validMint(s){
    if(!mints.has(s)){
      if(mints.size>=512)mints.delete(mints.keys().next().value);
      mints.set(s,decodeMint(s));
    }
    return mints.get(s);
  }
  function decodeMint(s,tron=false) {
    if (s.length < 32 || s.length > 44) return false;
    let value = 0n;
    for (const ch of s) {
      const index = alphabet.indexOf(ch);
      if (index === -1) return false;
      value = value*58n + BigInt(index);
    }
    if (tron) return (value >> 192n) === 65n;
    let bytes = s.match(/^1*/)[0].length;
    while (value) { bytes++; value >>= 8n; }
    return bytes === 32;
  }
  function asset(chain, candidates) {
    chain=network(chain);
    if (!chain || !Array.isArray(candidates)) return '';
    for (const a of candidates.slice(0,3)) {
      if (typeof a !== 'string') continue;
      if (chain === 'sol' && validMint(a)) return a;
      if (chain === 'tron' && isTron(a) && decodeMint(a,true)) return a;
      if (chain !== 'sol' && chain !== 'tron' && /^0x[a-f0-9]{40}$/i.test(a)) return a.toLowerCase();
    }
    return '';
  }
  // 链和 CA 取自同一张卡，不借用当前页面的链，也不拼接页面来源的任意网址。
  function tokenUrl(chain,ca){
    const net=network(chain);
    if(!net)return '';
    const address=asset(net,[ca]);
    return address?'https://gmgn.ai/'+net+'/token/'+address:'';
  }
  const identity=e=>JSON.stringify([e.chain,e.ca,e.maker,e.id,e.side]);
  const byTime=(a,b)=>a.ts-b.ts || (a.ord||0)-(b.ord||0) || a.k.localeCompare(b.k);
  // 以最早成交为堆顶。正常新单只触碰自己的币，过期时不用逐条扫描一小时的所有成交。
  function create(options={},resolve=e=>e){
    const records=new Map(), bins=new Map(), tokens=new Map(), dirty=new Set(), heap=[];
    const schedule=new Map();
    let settings=options, limitedUntil=0, serial=0;
    function configure(o,lookup=resolve){
      const hidden=new Set([...tokens.values()].filter(c=>c.hidden).map(c=>c.key));
      settings=o;resolve=lookup;tokens.clear();schedule.clear();
      for (const [key,bin] of bins){bin.hidden=hidden.has(key);dirty.add(key);}
    }
    function clear(){records.clear();bins.clear();tokens.clear();dirty.clear();schedule.clear();heap.length=0;limitedUntil=0;}
    function pop(){
      const top=heap[0],tail=heap.pop();
      if(heap.length){
        let i=0;
        while(2*i+1<heap.length){
          let child=2*i+1;
          if(child+1<heap.length && byTime(heap[child+1],heap[child])<0)child++;
          if(byTime(tail,heap[child])<=0)break;
          heap[i]=heap[child];i=child;
        }
        heap[i]=tail;
      }
      const key=top.chain+':'+top.ca,bin=bins.get(key);
      records.delete(top.k);
      if(bin){
        bin.items.delete(top.k);
        if(!bin.items.size){bins.delete(key);tokens.delete(key);schedule.delete(key);dirty.delete(key);}
        else dirty.add(key);
      }
    }
    function prune(now){
      while(heap.length && (heap[0].ts*1000<=now-TTL||heap.length>LIMIT)){
        if(heap.length>LIMIT)limitedUntil=Math.max(limitedUntil,heap[0].ts*1000+TTL);
        pop();
      }
    }
    function push(raw,now){
      if(!raw.chain||!raw.ca||!raw.maker||!raw.id||!Number.isFinite(raw.ts)||raw.ts*1000<=now-TTL||
         raw.ts*1000>now+1000||!['buy','sell'].includes(raw.side))return;
      const k=identity(raw);
      if(records.has(k))return;
      const e={...raw,k,ord:raw.ord??++serial};
      const key=e.chain+':'+e.ca;
      if(!bins.has(key))bins.set(key,{items:new Map()});
      bins.get(key).items.set(k,e);dirty.add(key);
      records.set(k,e);
      let idx=heap.length;
      while(idx>0 && byTime(e,heap[(idx-1)>>1])<0){
        heap[idx]=heap[(idx-1)>>1];idx=(idx-1)>>1;
      }
      heap[idx]=e;
      prune(now);
      return records.get(k);
    }
    function update(key,now){
      const bin=bins.get(key);
      if(!bin)return;
      const windowMs=1000*(settings.windowSec??900), min=settings.threshold??2;
      const hold=1000*(settings.holdSec??300), old=tokens.get(key);
      const slots=new Map();
      // 按地址选出有效的最后一次买入和此后的最后一次卖出，容忍延迟到达和虚拟行复用。
      const since=now-windowMs;
      let pad='',conflict=false;
      for(const e of bin.items.values()){
        if(e.ts*1000<=since && !old?.wallets.has(e.maker))continue;
        const who=resolve(e);
        if(!who || (e.side==='buy' && e.usd<(settings.minUsd||0)))continue;
        if(e.pad){if(pad&&pad!==e.pad)conflict=true;pad=e.pad;}
        let slot=slots.get(e.maker);
        if(!slot)slots.set(e.maker,slot={});
        if(!slot[e.side]||byTime(slot[e.side],e)<0){slot[e.side]=e;slot.who=who;}
      }
      const wallets=new Map(), recent=new Map();
      let latest=null, latestLive=null, due=Infinity;
      for(const [maker,{buy,sell,who}] of slots){
        if(!buy)continue;
        const when=buy.ts*1000;
        const e=sell&&byTime(sell,buy)>=0?sell:buy;
        const wallet={maker,buy:when,name:who.name||e.name||maker.slice(0,4)+'…'+maker.slice(-4),
          color:who.color||e.color,act:e.act,usd:e.usd,ts:e.ts,id:e.id};
        wallets.set(maker,wallet);
        if(!latest || byTime(e,latest)>0)latest=e;
        if(when>since) {
          recent.set(maker,wallet);
          due=Math.min(due,when+windowMs);
          if(!latestLive||byTime(e,latestLive)>0)latestLive=e;
        }
      }
      const live=recent.size>=min;
      // 只有本次会话已显示的共振才会进入回看；改条件后不复活窗口以外的旧信号。
      const lastEvent=live?latestLive:latest;
      if(!lastEvent||(!live&&(!old||now-lastEvent.ts*1000>=hold))){
        tokens.delete(key);schedule.delete(key);return;
      }
      const c=old||{key,hidden:!!bin.hidden,revision:0,chain:lastEvent.chain,ca:lastEvent.ca};
      bin.hidden=false;
      const visible=live?recent:wallets;
      const closed=[...visible.values()].filter(w=>w.act==='清仓').length;
      if(c.id!==lastEvent.id || c.latest!==lastEvent.maker || c.badgeLabel!==lastEvent.badgeLabel)c.badgeIcon=null;
      Object.assign(c,{buyers:recent.size,closed,live,shown:true,wallets:visible,last:lastEvent.ts*1000,
        ts:lastEvent.ts,id:lastEvent.id,side:lastEvent.side,latest:lastEvent.maker,symbol:lastEvent.symbol||'?',
        cap:lastEvent.cap||'',badgeId:lastEvent.id,badgeLabel:lastEvent.badgeLabel,pad:conflict?'':pad,padConflict:conflict,
        revision:c.revision+1});
      tokens.set(key,c);
      schedule.set(key,live?due:Math.min(due,c.last+hold));
    }
    function list(now){
      prune(now);
      for(const [key,t] of schedule)if(t<=now)dirty.add(key);
      for(const key of dirty)update(key,now);
      dirty.clear();
      return [...tokens.values()].sort((a,b)=>Number(b.live)-Number(a.live)||b.ts-a.ts||b.last-a.last);
    }
    function removeWhere(predicate){
      const kept=[...records.values()].filter(e=>!predicate(e));
      clear();
      for(const e of kept)push(e,e.ts*1000);
    }
    function stats(now){
      return {size:records.size,age:heap.length?Math.min(3600,Math.max(0,Math.floor(now/1000-heap[0].ts))):0,limited:limitedUntil>now};
    }
    return {push,configure,touch:e=>dirty.add(e.chain+':'+e.ca),clear,removeWhere,list,records,tokens,stats};
  }
  return {network,selection,asset,tokenUrl,chainLabel,family,shades:net=>shades.get(net)||['#c5cedc','#435068'],knownNetwork:net=>labels.has(net),create,identity,TTL,LIMIT};
})();
