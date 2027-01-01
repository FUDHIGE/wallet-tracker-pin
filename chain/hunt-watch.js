/* Browser worker only. No transport, secrets, tabs, or system notifications here.
 * Only opted-in early-discovery wallets are polled. Old co-buy records remain
 * read-only in this API profile for the existing retention and export period. */
(() => {
'use strict';
const MIN=60000, DAY=1440*MIN, KEEP=45*DAY, RANK=5*MIN, HOLE=7*MIN, LATE=2*MIN, END=360*MIN;
const BASE='evm-watch-v1', DEFAULT={minutes:10,usd:100,groups:2,cooldown:30};
const evm=globalThis.MnEvmNetworks;
const identities=new Map([['bsc','bsc'],['56','bsc'],['xlayer','xlayer'],['196','xlayer'],['ink','ink'],['57073','ink']]);
function belongs(row,chain,token){
  if(!row||typeof row!=='object'||Array.isArray(row))return false;
  for(const x of [row.chain,row.chain_id,row.chainId,row.token?.chain,row.token?.chain_id,row.token?.chainId]){
    if(x!=null&&x!==''&&(evm?evm.normalize(x):identities.get(String(x).toLowerCase().replace(/[-_ ]/g,'')))!==chain)return false;
  }
  return !token||[row.token_address,row.token?.address,row.token?.token_address].every(x=>x==null||ca(x)===token);
}
const network=x=>evm?evm.has(x):['bsc','xlayer','ink'].includes(x);
const lower=x=>typeof x==='string'?x.toLowerCase():'';
const ca=x=>typeof x==='string'&&/^0x[0-9a-f]{40}$/i.test(x)&&!/^0x0{40}$/i.test(x)?lower(x):'';
const text=(x,n=64)=>typeof x==='string'?x.trim().slice(0,n):'';
const ms=x=>{if(typeof x!=='number'&&typeof x!=='string')return 0;const t=Number(x);return !Number.isSafeInteger(t)||t<=0?0:t<1e11?t*1000:t};
const active=m=>['baseline','live','gap'].includes(m.status);
const rule=w=>w.revision?BASE+'.'+w.revision:BASE;
const fault=e=>({auth:'请检查 API 权限',rate:'达到限流，等待恢复',quota:'套餐额度不足',timeout:'请求超时',network:'网络中断',unsupported:'该链暂不支持',identity:'链或地址不符',cursor:'流水分页断档或游标循环'})[e?.code]||'接口数据不完整';
function invalid(code){throw Object.assign(Error('流水不完整'),{code})}
function init(ctx) {
  const w=ctx.state.watch;
  if(!w.rule_version)Object.assign(w,{rule_version:BASE,revision:0,settings:{...DEFAULT},members:[],history:[],ranks:{},snapshots:[],gaps:[],samples:[],alerts:[],events:[],mutes:{},seq:0});
  return w;
}
function status(ctx) {
  const w=init(ctx);
  return {active:w.members.some(active),unread:0};
}
function view(ctx) {
  const w=init(ctx);
  return {...status(ctx),settings:w.settings,rule_version:rule(w),
    members:w.members.map(({staging,checkpoint,seeds,...m})=>m),
    ranks:Object.fromEntries(Object.entries(w.ranks).map(([c,{index,top,...r}])=>[c,r])),
    gaps:w.gaps.slice(-100).reverse(),hints:[],samples:w.samples.slice().reverse(),alerts:w.alerts.slice().reverse()};
}
function startGap(w,m,now,reason) {
  const prior=w.gaps.find(g=>!g.to&&g.chain===m.chain&&g.wallet===m.wallet);
  if(!prior)w.gaps.push({chain:m.chain,wallet:m.wallet,from:m.lastAt||m.at||now,reason,rule_version:rule(w)});
  m.error=reason;
  if(m.wallet)m.status='gap';
}
function closeGap(w,m,at) {
  const g=w.gaps.find(g=>!g.to&&g.chain===m.chain&&g.wallet===m.wallet);
  if(g)g.to=at;
  m.error='';
}
const member=(w,c,a)=>w.members.find(m=>m.chain===c&&m.wallet===ca(a));
const optionsFor=({chain,wallet,group,seeds=[]})=>{
  if(!network(chain)||!ca(wallet)||!Array.isArray(seeds)||seeds.some(t=>!ca(t)))throw Error('请检查链、钱包与合约地址');
  return {chain,wallet:ca(wallet),group:text(group,32),seeds:[...new Set(seeds.map(ca))]};
};
function enter(w,m,at) {
  Object.assign(m,{status:'baseline',addedAt:at,lastAt:null,lastTry:null,delayMs:null,error:'',checkpoint:[],session:++w.seq,rule_version:rule(w)});
  delete m.staging;
}
async function action(ctx,op,payload={}) {
  const w=init(ctx), at=ctx.now(), {chain,wallet}=payload;
  function history(m) {
    const {chain,wallet,session,status,group,seeds}=m;
    w.history.push({chain,wallet,session,status,group,seeds,at,op,rule_version:rule(w)});
  }
  if(['watch.settings','watch.group','watch.read','watch.mute'].includes(op))
    throw Error('共买预警已停用，历史记录仅供查阅');
  if(op==='watch.add'){
    if(!Array.isArray(payload.items)||!payload.items.length)throw Error('请先勾选地址');
    const items=payload.items.map(optionsFor);
    if(items.some(i=>member(w,i.chain,i.wallet)?.status==='ignored'))throw Error('请先将忽略的地址移出忽略名单');
    for(const i of items){
      let m=member(w,i.chain,i.wallet);
      if(m&&active(m))continue;
      if(!m){m=i;w.members.push(m)}
      else m.seeds=[...new Set(m.seeds.concat(i.seeds))];
      enter(w,m,at);history(m);
    }
  }else {
    let m=member(w,chain,wallet);
    if(!m&&op==='watch.ignore'){m=optionsFor(payload);enter(w,m,at);w.members.push(m)}
    if(!m)throw Error('地址已移除');
    if(op==='watch.resume'){if(!active(m))enter(w,m,at)}
    else if(['watch.ignore','watch.remove','watch.pause'].includes(op)){
      closeGap(w,m,at); delete m.staging;
      m.status=op==='watch.pause'?'paused':op==='watch.ignore'?'ignored':'removed';
      if(m.status==='removed')w.members.splice(w.members.indexOf(m),1);
    }else throw Error('未知操作');
    history(m);
  }
  if(['watch.ignore','watch.remove','watch.pause'].includes(op)&&!w.members.some(m=>m.chain===chain&&active(m))){
    settle(w,chain,at,'本链监控已停止');
  }
  await ctx.save();
}
// A snapshot is valid only when all 30 distinct addresses were returned by one request.
// A coverage break permanently invalidates outstanding measurements, never historical hits.
function settle(w,chain,at,reason='') {
  const r=w.ranks[chain];
  for(const s of w.samples){
    if(s.chain!==chain||s.status!=='pending')continue;
    const end=s.seen+END;
    if(at<s.seen){s.status='unknown';s.reason='时钟异常'}
    else if(at>end&&r.at>=end-HOLE){s.status='miss';s.reason='6 小时未观测上榜'}
    else if(reason||at-r.at>HOLE){s.status='unknown';s.reason=reason||'榜单空档超过 7 分钟'}
    else if(r.index[s.token]&&r.index[s.token]<=end){
      s.rankAt=r.index[s.token];s.leadMs=s.rankAt-s.seen;
      s.status=s.leadMs>0?'hit':'ranked';
      s.reason=s.status==='ranked'?'已上榜':s.leadMs<RANK?'时间接近':'早于首次观测上榜';
    }else if(at>=end){s.status='miss';s.reason='6 小时未观测上榜'}
    if(s.status!=='pending')s.updatedAt=at;
  }
}
function rankFailure(w,r,at,reason) {
  r.lastTry=at;
  settle(w,r.chain,at,reason);startGap(w,r,at,reason);
}
function recordRank(ctx,chain,rows,at) {
  if(!network(chain)||!Number.isSafeInteger(at))return;
  const w=init(ctx),r=w.ranks[chain]??={chain,index:{},top:[],at:null};
  const entries=new Map();
  for(const row of Array.isArray(rows)?rows:[]){
    const t=ca(row?.address);
    if(!t||!belongs(row,chain,t))continue;
    if(!entries.has(t))entries.set(t,{address:t,symbol:text(row.symbol),volume:usd(row.volume),creator:ca(row.creator)||null,creation_timestamp:ms(row.creation_timestamp)||null,liquidity:usd(row.liquidity)});
    if(entries.size===30)break;
  }
  r.count=entries.size;
  if(entries.size!==30)return rankFailure(w,r,at,'Top 30 快照缺页');
  if(r.at>at)return rankFailure(w,r,at,'榜单时间异常');
  if(r.at&&at-r.at>HOLE)rankFailure(w,r,at,'榜单空档超过 7 分钟');
  if(r.error||!r.at){r.coverageStart=at;r.index={}}
  closeGap(w,r,at);
  r.lastTry=r.at=at;r.top=[...entries.keys()];
  for(const token of r.top)r.index[token]??=at;
  w.snapshots.push({chain,at,top:[...entries.values()],rule_version:rule(w)});
  settle(w,chain,at);
}
function observe(w,m,e,reason) {
  // Pausing, resuming, deleting or re-adding a wallet cannot restart a failed
  // 45-day sample. Wallet cursors remain scoped to the individual session.
  if(e.side!=='buy'||w.samples.some(s=>s.chain===e.chain&&s.wallet===e.wallet&&s.token===e.token&&s.seen>=e.seen-KEEP))return;
  const {chain,token,wallet,symbol,seen,hash}=e,r=w.ranks[chain];
  const rankAt=r?.index[token]||null, delayMs=seen-e.at;
  let status='pending';
  if(m.seeds.includes(token))reason='发现钱包的种子币';
  if(reason)status='excluded';
  else if(delayMs<0||!r?.at||r.error||r.at>seen||seen-r.at>HOLE||r.coverageStart>=seen||e.uncertain){
    status='unknown';reason=delayMs<0?'链上时间异常':e.uncertain?'流水重复待核':'榜单基线缺失或中断';
  }else if(rankAt){status='ranked';reason='已上榜'}
  w.samples.push({chain,token,wallet,symbol,seen,hash,session:m.session,trade:e.at,rankAt,delayMs,leadMs:null,
    updatedAt:seen,status,reason,coverageStart:r?.coverageStart,rule_version:rule(w),changes:{m15:null,h1:null,h6:null}});
}
// Preserve exact units in event identities across existing checkpoints.
function units(raw) {
  if(typeof raw!=='string'&&typeof raw!=='number')return null;
  const m=String(raw).match(/^[+-]?(\d{1,40})(?:\.(\d{0,40}))?(?:e([+-]?\d{1,2}))?$/i);
  if(!m)return null;
  const n=BigInt(m[1]+(m[2]||'')), power=30+Number(m[3]||0)-(m[2]?.length||0);
  if(power>=0)return n*10n**BigInt(power);
  const by=10n**BigInt(-power);
  return n%by===0n?n/by:null;
}
function normalize(m,row,seen) {
  if(!belongs(row,m.chain)||ca(row.wallet??row.wallet_address)!==m.wallet||
    [row.wallet,row.wallet_address].some(v=>v!=null&&ca(v)!==m.wallet))invalid('identity');
  const {chain,wallet,session}=m;
  const side=lower(row.event_type??row.type),at=ms(row.timestamp),hash=lower(row.tx_hash);
  if(!at||!side)invalid('invalid');
  if(side!=='buy'&&side!=='sell')return {at,id:[hash,side,at].join('|')};
  const token=ca(row.token?.address??row.token_address);
  if(!token||!belongs(row,m.chain,token)||
     !/^0x[0-9a-f]{64}$/.test(hash)||row.type!=null&&lower(row.type)!==side)invalid('identity');
  const seq=row.event_index??row.log_index??row.event_id??row.event_seq;
  if(seq!=null&&!/^[a-zA-Z0-9:.#_-]{1,128}$/.test(String(seq)))invalid('invalid');
  const numbered=seq!=null&&String(seq)!=='';
  const amount=units(row.cost_usd);
  const number=x=>units(x)==null?null:String(x);
  const detail=[at,String(units(row.token_amount)),String(amount)].join('|');
  const id=[chain,wallet,token,hash,side,numbered?'#'+String(seq):detail].join('|');
  return {chain,wallet,session,token,symbol:text(row.token?.symbol??row.symbol),side,at,hash,amount:amount?.toString()??null,
    raw:{cost_usd:number(row.cost_usd),token_amount:number(row.token_amount),gas_usd:number(row.gas_usd),price_usd:number(row.price_usd),seq:seq==null?null:String(seq)},
    id,numbered,seen,updatedAt:seen,rule_version:m.rule_version};
}
function commit(w,m,stage,now) {
  const baseline=!m.lastAt,replay=baseline||m.status==='gap'||now-m.lastAt>LATE;
  const old=new Map(w.events.filter(e=>e.session===m.session).map(e=>[e.id,e]));
  let latest;
  const rows=stage.rows.sort((a,b)=>a.seen-b.seen||a.at-b.at);
  for(const e of rows){
    if(!e.side)continue;
    const prev=old.get(e.id);
    if(prev){
      if(prev.amount!==e.amount||prev.at!==e.at||e.uncertain)prev.uncertain=true;
      prev.updatedAt=now;continue;
    }
    // Overlap pages and rows before the baseline never gain a new reception time.
    if(!baseline&&e.at<now-DAY)continue;
    const reason=baseline?'基线历史':e.at<=m.addedAt?'监控前成交':replay?'中断回补':e.seen-e.at>LATE?'延迟回补':'';
    e.live=!reason&&e.seen>=e.at&&now-e.at<=LATE;
    e.reason=reason;e.rule_version=rule(w);
    w.events.push(e);old.set(e.id,e);
    observe(w,m,e,reason);
    if(e.live&&(!latest||latest.at<e.at))latest=e;
  }
  if(replay)m.liveFrom=now;
  m.checkpoint=stage.head;
  m.lastAt=now;m.status='live';delete m.staging;
  if(latest)m.delayMs=latest.seen-latest.at;
  closeGap(w,m,now);
}
async function poll(ctx,w,m) {
  const {chain,wallet,session}=m, now=ctx.now();
  if(m.lastAt&&(now-m.lastAt>LATE||now<m.lastAt))startGap(w,m,now,now<m.lastAt?'时钟异常':'浏览器休眠或流水中断');
  m.lastTry=now;
  const stage=m.staging??={rows:[],cursors:[],cursor:'',head:[],overlap:false};
  try{
    const page=await ctx.request('user/wallet_activity',{chain,wallet_address:wallet,limit:50,...(stage.cursor?{cursor:stage.cursor}:{})});
    if(!active(m)||session!==m.session)return;
    const seen=ctx.now();
    const list=page?.activities??page?.list;
    if(!Array.isArray(list)||!belongs(page,chain)||
       [page.wallet_address,page.wallet].some(v=>v!=null&&ca(v)!==wallet))invalid('identity');
    const rows=list.map(x=>normalize(m,x,seen));
    const cursor=page.next??page.next_cursor;
    const next=Number.isSafeInteger(cursor)&&cursor>0?String(cursor):cursor;
    if(next&&(typeof next!=='string'||next.length>4096||!next.trim()||!rows.length||stage.cursors.includes(next)))invalid('cursor');
    if(!next&&(page.has_more||!('next' in page||'next_cursor' in page||page.has_more===false||rows.length<50)))invalid('cursor');
    if(!stage.cursor)stage.head=rows.map(e=>e.id);
    const saved=new Map(stage.rows.map(e=>[e.id,e]));
    const current=new Set();
    for(const e of rows){
      if(m.checkpoint.includes(e.id))stage.overlap=true;
      const prev=saved.get(e.id);
      if(prev){
        if((current.has(e.id)&&!e.numbered)||prev.amount!==e.amount||prev.at!==e.at)prev.uncertain=true;
      }else{stage.rows.push(e);saved.set(e.id,e)}
      current.add(e.id);
    }
    // Fetch into an overlap interval, not merely until the first matching hash.
    // A fresh baseline needs only its first page. Every earlier event is excluded.
    const oldEnough=rows.some(e=>e.at<m.lastAt-LATE);
    const complete=!m.lastAt||!next||oldEnough&&(stage.overlap||!m.checkpoint.length);
    if(!complete){
      stage.cursor=next;stage.cursors.push(next);
      if(stage.cursors.length>=3)startGap(w,m,seen,'流水翻页补录中');
      return;
    }
    if(m.checkpoint.length&&!stage.overlap&&m.lastAt){
      startGap(w,m,seen,'未接上上次流水，重建基线');
      if(!stage.rows.length)invalid('cursor');
    }
    commit(w,m,stage,seen);
  }catch(e){
    if(!active(m)||session!==m.session)return;
    if(['identity','invalid','cursor'].includes(e?.code))delete m.staging;
    startGap(w,m,ctx.now(),fault(e));
    if(stop(e))throw e;
  }
}
const stop=e=>['rate','quota','auth','stopped'].includes(e?.code);
const usd=x=>units(x)!==null&&Number.isFinite(+x)&&+x>=0?+x:null;
const periods={m15:15,h1:60,h6:360};
function priceDue(a,now) {
  const at=a.seen??a.at;
  if(a.status==='excluded'||a.priceRetry>now)return [];
  return Object.keys(periods).filter(k=>!a.prices?.[k]&&now>=at+periods[k]*MIN);
}
async function price(ctx,a,due,prices){
  const at=a.seen??a.at,{chain,token:address}=a;
  // Only the candle strictly after reception can supply the baseline. Use the
  // last fully closed minute by each target, never the candle containing it.
  const start=Math.floor(at/MIN)*MIN, first=start+MIN;
  const to=start+periods[due.at(-1)]*MIN;
  try{
    // Different wallets may see the same token in the same minute. Reuse
    // only identical closed-bar requests in this worker tick and API profile.
    const k=[chain,address,first,to].join('|');
    if(!prices.has(k)){
      if(prices.size>=2)return false;
      prices.set(k,ctx.request('market/token_kline',{chain,address,resolution:'1m',from:first/1000,to:to/1000-1}));
    }
    const data=await prices.get(k);
    const list=data?.list??data?.kline??data;
    if(!Array.isArray(list))invalid('invalid');
    const bars=new Map();
    for(const row of list) {
      const t=ms(row?.time??row?.timestamp);
      if(!belongs(row,chain,address)||row.address&&ca(row.address)!==address)invalid('identity');
      if(!t||t%MIN||t<first||t>=to)continue;
      const old=bars.get(t);
      if(old&&(old.open!==row.open||old.close!==row.close))invalid('invalid');
      bars.set(t,row);
    }
    const value=(bar,k)=>bar&&(bar.volume==null||usd(bar.volume)>0)&&bar.is_paused!==true?usd(bar[k]):null;
    const open=value(bars.get(first),'open');
    a.prices??={};
    for(const k of due){
      const end=start+(periods[k]-1)*MIN,close=value(bars.get(end),'close');
      a.prices[k]={first,end,open,close,at:ctx.now()};
      if(open&&close&&Number.isFinite((close/open-1)*100))a.changes[k]=(close/open-1)*100;
    }
    a.priceErrors=0;
  }catch(e){
    if(stop(e))throw e;
    a.priceErrors=(a.priceErrors||0)+1;
    a.priceRetry=ctx.now()+RANK;
    if(a.priceErrors>=3||e?.code==='unsupported'){
      a.prices??={};
      for(const k of due)a.prices[k]={at:ctx.now(),error:fault(e)};
      a.priceErrors=0;
    }
  }
  return true;
}
async function maintain(ctx,w,at) {
  if(w.lastClean&&at-w.lastClean<60*MIN)return;
  if(ctx.archive?.put) {
    for(const type of ['snapshots','events']){
      const batches=new Map(),hold=[];
      for(const item of w[type]){
        const time=item.seen??item.at;
        if(time>=at-DAY)hold.push(item);
        else if(time>=at-KEEP){
          const bucket=Math.floor(time/(60*MIN));
          if(!batches.has(bucket))batches.set(bucket,[]);
          batches.get(bucket).push(item);
        }
      }
      for(const [bucket,rows] of batches)await ctx.archive.put('watch.'+type+'.'+bucket+'.'+at,rows);
      w[type]=hold;
    }
  }
  for(const name of ['samples','alerts','history','events','snapshots','gaps'])
    w[name]=w[name].filter(v=>(v.seen??v.at??v.to??at)>=at-KEEP);
  w.lastClean=at;
}
const dueWallet=(m,t)=>active(m)&&(m.staging&&!m.error||m.staging&&m.error==='流水翻页补录中'||!m.lastTry||t-m.lastTry>=28000||t<m.lastTry);
async function tick(ctx) {
  const w=init(ctx), now=ctx.now();
  const members=w.members.filter(active);
  const chains=[...new Set(members.map(m=>m.chain))];
  await maintain(ctx,w,now);
  if(!members.length){
    for(const chain of Object.keys(w.ranks))settle(w,chain,now);
    return false;
  }
  let remaining=8;
  const startCount=w.samples.length;
  try{
    for(const chain of chains){
      const r=w.ranks[chain]??={chain,index:{},top:[],at:null};
      const at=ctx.now();
      if(r.lastTry&&at>=r.lastTry&&at-r.lastTry<(r.error?MIN:RANK-2000))continue;
      remaining--;
      try{
        const result=await ctx.request('market/rank',{chain,interval:'1h',order_by:'volume',direction:'desc',limit:30});
        // The transport forwards valid responses from both the scanner and here.
        if(!r.lastTry||r.lastTry<at)recordRank(ctx,chain,result?.rank??result,ctx.now());
      }catch(e){
        rankFailure(w,r,ctx.now(),fault(e));
        if(stop(e))throw e;
      }
    }
    for(const m of members.sort((a,b)=>(a.lastTry||0)-(b.lastTry||0))){
      if(!dueWallet(m,ctx.now()))continue;
      if(remaining--<=0)break;
      await poll(ctx,w,m);
    }
  }finally{
    // Do not settle a miss before ingesting a snapshot received exactly at
    // the inclusive six-hour boundary.
    for(const chain of Object.keys(w.ranks))settle(w,chain,ctx.now());
    // Preserve newly observed buys before any supplementary K-line requests.
    if(w.samples.length>startCount)await ctx.save();
  }
  if(members.some(m=>dueWallet(m,ctx.now())))return true;
  const prices=new Map();
  let queued=false;
  for(const item of w.samples){
    const due=priceDue(item,ctx.now());
    if(due.length&&!await price(ctx,item,due,prices))queued=true;
  }
  return queued;
}
// An explicit browser restart, profile switch, or global pause is a real
// interruption even if it lasted less than the 120-second late-event cutoff.
// Ordinary service-worker suspension between alarms never calls this hook.
function interrupt(ctx) {
  const w=init(ctx),at=ctx.now();
  for(const m of w.members.filter(active)){
    if(m.lastAt)startGap(w,m,at,'监控中断，等待补录');
    m.lastTry=null;
    delete m.staging;
  }
}
globalThis.MnHuntWatch=Object.freeze({action,view,status,tick,recordRank,interrupt});
})();
