// Local, read-only EVM scanner. All endpoints share one API key and rate queue.
(function(host){
'use strict';
const STEP=300000,DAY=86400000,OFFSET=8*3600000;
const plans={free:5,plus:20,pro:50};
const networks=host.MnEvmNetworks?.labels||{bsc:'BSC',xlayer:'X Layer',ink:'Ink'};
// Keep beta.5's BSC leader keys so an interrupted cohort stays resumable.
// Wallet addresses, unlike token identities, are shared across EVM chains.
const tokenKey=t=>t.k==='bsc'?t.ca:t.k+'/'+t.ca;
const skipCharts=c=>c.mode==='custom'&&(c.play==='general'||c.play==='high');
const routes={
 rank:['market/rank',3], leader:['market/token_top_traders',5],
 bars:['market/token_kline',2], flow:['user/wallet_activity',3]
};
const num=x=>Number.isFinite(+x)?+x:0;
const addr=x=>typeof x==='string'&&/^0x[0-9a-f]{40}$/i.test(x)&&!/^0x0{40}$/i.test(x)?x.toLowerCase():'';
const ms=x=>num(x)*(num(x)<1e11?1000:1);
const fail=code=>{throw Object.assign(new Error(code),{code})};
function sleep(ms,signal){
 if(signal?.aborted)fail('CANCEL');
 return new Promise((resolve,reject)=>{
  const cancel=()=>{clearTimeout(timer);reject(Object.assign(new Error('CANCEL'),{code:'CANCEL'}))};
  const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve()},ms);
  signal?.addEventListener('abort',cancel,{once:true});
 });
}
function check(data,status,q) {
 let x=data;
 for(let i=0;i<3;i++){
  if(status===200&&(x?.code===0||x?.code==='0')&&x.data!=null){
   if(!host.MnTraceClock.matchesAsset(x,q.chain,q.address||q.token_address))fail('FORMAT');
   x=x.data;if(x?.code==null)return x;
   continue;
  }
  const msg=[x?.code,x?.error?.code,x?.error?.message,x?.message,x?.msg].join(' ').slice(0,500);
  if(status===429||+x?.code===429||/too many|rate.?limit|频率/i.test(msg))fail('RATE');
  if(/whitelist|white.list|白名单|ip.{0,10}(denied|invalid)/i.test(msg))fail('IP');
  if(status===402||/quota|plan|subscription|premium|套餐|配额/i.test(msg))fail('PLAN');
  if([401,403].includes(status)||/api.?key|auth|signature/i.test(msg))fail('KEY');
  fail(status>=500?'NETWORK':'FORMAT');
 }
 fail('FORMAT');
}
function rows(data,names){
 if(Array.isArray(data))return data;
 for(const k of names)if(Array.isArray(data?.[k]))return data[k];
 fail('FORMAT');
}
function retryDelay(headers){
 const raw=headers.get('retry-after'),reset=num(headers.get('x-ratelimit-reset'));
 const retry=Number.isFinite(+raw)?num(raw)*1000:Date.parse(raw)-Date.now();
 const delay=reset<1e9?reset*1000:ms(reset)-Date.now();
 return Math.max(0,delay,retry||0)+150;
}
function flagged(r){
 const fields=['transfer_in','transfer_out','transfer_in_count','transfer_out_count','history_transfer_in_amount','history_transfer_out_amount',
  'current_transfer_in_amount','current_transfer_out_amount','is_lp','add_liquidity','remove_liquidity','add_liquidity_count','remove_liquidity_count'];
 return fields.some(k=>r[k]==='true'||num(r[k])>0)||
  ['token_transfer_in','token_transfer_out'].some(k=>r[k]?.tx_hash&&num(r[k]?.timestamp)>0)||
  /(^|[\s,|])(lp|add_liquidity|remove_liquidity|liquidity_provider|pool)([\s,|]|$)/i.test([r.tags,r.maker_token_tags,r.wallet_tags].flat().join(' '));
}

// Each scan shares one FIFO dispatcher. The front of the queue owns the
// rate decision, including retries. Wallets may wait for responses in parallel.
const recent=[];
let readyAt=0,backoff=0;
const cooldownStore='mnTrace.bsc.v1.cooldownUntil';
function cooldownUntil(){
 try{return Math.max(backoff,num(host.localStorage?.getItem(cooldownStore)))}catch{return backoff}
}
function cooldown(until){
 backoff=Math.max(cooldownUntil(),until);
 try{host.localStorage?.setItem(cooldownStore,String(backoff))}catch{}
}
function queue({key,plan,signal,progress,paused,result,charge}){
 let rate=plans[plan],remaining=Infinity,refresh=0,turn=Promise.resolve(),lastReply=0;
 let block=0;
 backoff=cooldownUntil();
 const guard=()=>{if(signal?.aborted)fail('CANCEL')};
 const gate=async()=>{
  guard();
  while(paused()){await sleep(125,signal);guard()}
 };
 function notify(stage,retryAt){
  result.rate=rate;
  return progress(stage,0,0,retryAt);
 }
 async function reserve(weight){
  for(;;){
   await gate();
   const now=Date.now();
   while(recent.length&&now-recent[0].time>=1000)recent.shift();
   const used=recent.reduce((n,v)=>n+v.weight,0);
   if(rate<weight)fail('PLAN');
   if(now>=refresh)remaining=Infinity;
   // One expensive order may occupy the full Free bucket. Pace the next
   // dispatch at 80% of the selected rate, also enforcing a rolling 1s limit.
   const until=Math.max(readyAt,backoff,block,remaining<weight?refresh:0,
     used+weight>rate?recent[0].time+1001:0);
   if(until<=now){
    guard();
    recent.push({time:now,weight});remaining-=weight;
    readyAt=now+Math.ceil(weight*1250/rate);
    return;
   }
   if(backoff>now)await notify('限流等待',backoff);
   await sleep(Math.max(1,Math.min(1000,until-Date.now())),signal);
  }
 }
 async function get(kind,q,parse=v=>v){
  if(typeof q.chain!=='string'||!Object.hasOwn(networks,q.chain))fail('CONFIG');
  const [path,weight]=routes[kind];
  for(let attempt=0;attempt<4;attempt++){
   const wait=turn.then(async()=>{
     await reserve(weight);
     if(host.MnReadQuota)await host.MnReadQuota.take(rate,weight,signal);
   });
   turn=wait.catch(()=>{});
   await wait;
   guard();
   const serial=++result.requests;result.spent+=weight;result.rate=rate;
   charge();
   const url=new URL('https://openapi.gmgn.ai/v1/'+path);
   url.search=new URLSearchParams({...q,timestamp:Math.floor(Date.now()/1000),client_id:crypto.randomUUID()});
   const controller=new AbortController(),cancel=()=>controller.abort();
   signal?.addEventListener('abort',cancel,{once:true});
   const timeout=setTimeout(cancel,18000);
   let response,json,issue;
   try{
    response=await fetch(url,{method:'GET',headers:{'X-APIKEY':key,Accept:'application/json'},
      signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
    const h=response.headers,reported=num(h.get('x-ratelimit-limit')),left=h.get('x-ratelimit-remaining');
    if(reported>0){rate=Math.min(rate,reported);result.rate=rate}
    if(response.status===429){
     cooldown(Date.now()+Math.max(2000*2**attempt,retryDelay(h)));
     await host.MnReadQuota?.block(backoff);
    }
    if(left!=null&&serial>=lastReply){
     lastReply=serial;
     remaining=Math.max(0,num(left));refresh=Date.now()+Math.max(1050,retryDelay(h));
    }
    const charged=num(h.get('x-ratelimit-weight')||h.get('x-request-weight'));
    if(charged>weight){result.spent+=charged-weight;charge();fail('WEIGHT')}
    const body=await response.text();
    if(key.length>=8&&body.includes(key))fail('SENSITIVE');
    try{json=JSON.parse(body)}catch{}
    guard();
    const data=check(json,response.status,q);
    if(!host.MnTraceClock.matchesAsset(data,q.chain,q.address||q.token_address))fail('FORMAT');
    return parse(data);
   }catch(e){
    guard();issue=e?.code&&typeof e.code==='string'?e.code:'NETWORK';
   }finally{clearTimeout(timeout);signal?.removeEventListener('abort',cancel)}
   if(issue==='RATE'||response?.status===429){
    const reset=Math.max(...[json,json?.error,json?.data,json?.data?.error].map(v=>ms(v?.reset_at)));
    cooldown(Math.max(Date.now()+Math.max(2000*2**attempt,retryDelay(response.headers)),reset+200));
    await notify('限流等待',backoff);
    if(attempt===3)fail('RATE');
   }else if((issue==='NETWORK'||issue==='FORMAT')&&attempt<2){
    block=Math.max(block,Date.now()+1500*2**attempt);
    await notify(issue==='NETWORK'?'网络重试':'响应异常重试',block);
   }else fail(issue);
  }
 }
 return {get,gate};
}

const label=v=>typeof v==='string'?v.replace(/[\u0000-\u001F\u202A-\u202E\u2066-\u2069]/g,'').trim().slice(0,48):'';
function metadata(x){
 const t=x.token||x;
 const creator=addr(x.creator)||addr(x.dev?.creator_address)||addr(t.creator)||addr(t.dev?.creator_address);
 const created=Math.trunc(ms(t.creation_timestamp??x.creation_timestamp??t.created_at??x.created));
 return {creator,created:created>0&&created<1e14?created:null};
}
function chartDiagnostic(t,excluded=false){
 const i=t.intervals, count=i.count;
 if(i.skipped===true)return null;
 const legacy=i.warmupGaps==null;
 const invalid=i.invalid||0, conflicts=Math.max(0,(i.conflicts||0)-invalid);
 const gaps=i.gaps||0, warmupGaps=i.warmupGaps||0, warmupConflicts=i.warmupConflicts||0;
 const details=[];
 if(!count)details.push('期内无有效收盘价');
 else if(count<14)details.push('期内仅 '+count+' 根有效 K 线');
 if(gaps)details.push('缺 '+gaps+' 根');
 if(conflicts)details.push(conflicts+' 根报价冲突');
 if(invalid)details.push(invalid+' 根收盘价无效');
 if(legacy&&(gaps||conflicts))details.push('旧任务统计含预热段');
 if(warmupGaps)details.push('预热段缺 '+warmupGaps+' 根');
 if(warmupConflicts)details.push('预热段 '+warmupConflicts+' 根异常');
 if(excluded&&count&&!i.conflicts)details.push('无法核对后续最高价');
 if(!details.length)return null;
 const incomplete=!!(excluded||!count||gaps||i.conflicts);
 if(excluded)details.push('自动选币已跳过');
 else if(count<14||i.conflicts)details.push('无法确认埋伏信号');
 else details.push('只用连续 K 线确认信号');
 return {k:t.k,ca:t.ca,symbol:t.symbol||'',count,gaps,conflicts,invalid,warmupGaps,warmupConflicts,
   excluded,incomplete,reason:details.join('，')};
}
// Derive counts from the same per-wallet commit as the verified result.
// A retry or a resumed partial scan cannot double-count an exclusion.
function diagnostics(state){
 const {result,units}=state,charts=[...(state.chartExclusions||[])],byToken=new Map();
 for(const t of result.tokens){
  byToken.set(tokenKey(t),t);
  const d=chartDiagnostic(t);if(d)charts.push(d);
 }
 const missing=new Map();
 for(const [address,u] of units){
  if(u.excluded!=='no_transfer_evidence'||!u.evidenceToken)continue;
  const k=u.evidenceToken,t=byToken.get(k);if(!t)continue;
  if(!missing.has(k))missing.set(k,{k:t.k,ca:t.ca,symbol:t.symbol||'',count:0,wallets:[]});
  const group=missing.get(k);group.count++;group.wallets.push(address);
 }
 const transfers=[...missing.values()];
 const transferCount=result.excluded.no_transfer_evidence||0;
 const legacyTransfers=Math.max(0,transferCount-transfers.reduce((n,d)=>n+d.count,0));
 return {charts,transfers,transferCount,legacyTransfers};
}
function report(state,stopped=false){
 const {result,units,notes}=state;
 const failures=[];
 for(const [address,u] of units)if(u.failure)failures.push({address,...u.failure});
 const detail=diagnostics(state);
 // Older checkpoints contain generic warnings. Rebuild their summaries
 // from saved counters without claiming to know an old wallet's token.
 const reasons=[...notes].filter(x=>x!=='部分 K 线缺失或冲突，缺口不补价'&&
  x!=='未上榜却有交易的币缺少转账核对依据，已排除对应钱包');
 const skipped=detail.charts.filter(d=>d.excluded).length;
 const gaps=detail.charts.filter(d=>!d.excluded&&(d.incomplete||state.config?.play==='timing')).length;
 if(skipped)reasons.push(skipped+' 个币缺少可靠行情，自动选币已跳过');
 if(gaps)reasons.push(gaps+' 个币的 5 分钟行情不完整，已实现盈亏仍按成交核算');
 if(detail.transferCount)reasons.push(detail.transferCount+' 个钱包有交易但缺少对应币的榜单佐证，已排除');
 if(failures.length)reasons.push(failures.length+' 个钱包接口异常，未计入结果，可单独重试');
 if(stopped)reasons.push('扫描暂停，仅列出已经完整核验的钱包');
 return {...result,partial:!!reasons.length,reason:reasons.join('；'),failures,diagnostics:detail,wallets:result.wallets.slice()};
}
function cleanConfig(c,selected){
 const data={};
 for(const k of ['mode','depth','period','play','minHits','profit','multiple','excludeBest','netPositive','floorProfit','soldMin','minHold','minLead','x','peak','volume','liq']){
  if(typeof c[k]==='boolean'||Number.isFinite(c[k])||c[k]===null)data[k]=c[k];
 }
 data.mode=c.mode||'auto';data.depth=c.depth||'quick';data.period=String(c.period??'24h');
 data.play=['general','repeat','high','timing'].includes(c.play)?c.play:'general';
 data.networks=selected.slice();
 const coins=new Map();
 if(Array.isArray(c.coins))for(const x of c.coins){
  const ca=addr(x?.ca),k=x?.k??(selected.length===1?selected[0]:null);
  if(!ca||!selected.includes(k))continue;
  const id=tokenKey({k,ca});
  if(!coins.has(id))coins.set(id,{k,ca,symbol:label(x.symbol||x.label),...metadata(x)});
 }
 data.coins=[...coins.values()];
 if(data.mode==='custom'&&data.coins.length>30)fail('CONFIG');
 return data;
}
async function run({apiKey:key,plan,config:c={},signal,store,resume,expected,only,seconds=()=>0,onState=()=>{},paused=()=>false,onProgress=()=>{},onCheckpoint=()=>{},onFailure=()=>{}}){
 if(typeof key!=='string'||!/^[!-~]{1,512}$/.test(key)||/^(?:-----|0x[a-f0-9]{64}$)/i.test(key))fail('KEY');
 plan=String(plan).toLowerCase();
 if(!Object.hasOwn(plans,plan))fail('PLAN');
 let prior=null;
 if(store)try{prior=await store.read()}catch{fail('STORAGE')}
 if(store&&(prior?.rev??null)!==(expected??null))fail('STALE');
 if(resume&&!prior)fail('STALE');
 if(resume)c=prior.config;
 const period=String(c.period??'24h'),custom=c.mode==='custom';
 const selected=c.networks===undefined?['bsc']:c.networks;
 if(!['today','24h','3','7','15'].includes(period)||
   !Array.isArray(selected)||!selected.length||selected.some(k=>typeof k!=='string'||!Object.hasOwn(networks,k))||
   new Set(selected).size!==selected.length||!['auto','custom'].includes(c.mode??'auto')||
   !['quick','deep'].includes(c.depth??'quick'))fail('CONFIG');
 const cutoff=resume?prior.result.to*1000:c.to==null?Date.now():ms(c.to);
 const end=Math.floor(cutoff/STEP)*STEP;
 const start=period==='today'?Math.floor((cutoff+OFFSET)/DAY)*DAY-OFFSET:end-(period==='24h'?1:Number(period))*DAY;
 if(start<=0||!Number.isFinite(start))fail('CONFIG');
 const coinNet=x=>x.k??(selected.length===1?selected[0]:null);
 if(custom&&(!Array.isArray(c.coins)||c.coins.some(x=>!addr(x?.ca)||!selected.includes(coinNet(x)))||
    selected.some(k=>!c.coins.some(x=>coinNet(x)===k))))fail('CONFIG');
 const result=resume?prior.result:{tokens:[],wallets:[],spent:0,requests:0,verified:0,found:0,skipped:0,partial:false,
   rate:plans[plan],from:start/1000,to:end/1000,excluded:{},ranked:0,charts:0,lists:0,pairs:0};
 const orders=c.depth==='deep'?['profit','buy_volume_cur','sell_volume_cur']:['profit'];
 const state=resume?prior:{schema:1,config:cleanConfig(c,selected),result,phase:'select',candidates:new Map(),units:new Map(),notes:new Set()};
 // Explicit play names only. Legacy callers without a play still request
 // signals. Keep already measured tokens if resuming a beta.9 selection.
 if(state.phase==='select'&&result.skipCharts==null){
  result.skipCharts=skipCharts(c)&&(!state.pool||result.charts<state.pool.length);
 }
 if(!resume&&host.MnTraceEvidence)state.proofOwner=await host.MnTraceEvidence.owner(key);
 if(resume&&state.proofOwner&&(!host.MnTraceEvidence||state.proofOwner!==await host.MnTraceEvidence.owner(key)))delete state.proofOwner;
 if(resume&&[...result.tokens,...(state.pool||[])].some(t=>!selected.includes(t.k)||!addr(t.ca)))fail('STALE');
 const {candidates,units,notes}=state;
 if(only&&(!resume||state.phase==='select'||state.phase==='collect'||(only!=='all'&&!units.get(only)?.failure)))fail('STALE');
 state.plan=plan;
 result.rate=plans[plan];
 let storageError=false;
 // Start a new dispatcher outside the last rolling one-second window when
 // ownership moves to a different tab. Honour longer shared 429 cooldowns.
 const last=num(prior?.lastSent);
 if(last&&last<=Date.now())readyAt=Math.max(readyAt,last+1250);
 const charge=()=>{
  if(!store?.charge)return;
  if(storageError)fail('STORAGE');
  state.lastSent=Date.now();
  store.charge(result,state.lastSent).catch(()=>{storageError=true});
 };
 async function save(changes){
  if(!store)return;
  if(storageError)fail('STORAGE');
  state.rev=crypto.randomUUID();state.savedAt=Date.now();state.seconds=seconds();
  try{await store.write(state,changes)}catch{storageError=true;fail('STORAGE')}
  onState(state);
 }
 const partial=note=>{result.partial=true;notes.add(note)};
 const progress=(stage,done=0,total=0,retryAt=0)=>onProgress({stage,done,total,retryAt:Math.max(retryAt,backoff>Date.now()?backoff:0),
   skipCharts:result.skipCharts===true,
   rate:result.rate,spent:result.spent,requests:result.requests,pairs:result.pairs,charts:result.charts,lists:result.lists,
   verified:result.verified,found:result.found,skipped:result.skipped,failed:result.failed||0,tokens:result.tokens.length});
 const {gate,get}=queue({key,plan,paused,signal,progress,result,charge});

 const clock=host.MnTraceClock;
 if(!clock?.analyze||!clock?.candles||!clock?.matchesAsset)fail('CONFIG');
 await gate();
 await save({reset:!resume});
 async function chart(t){
  // Read backwards from the last COMPLETE candle. Never use token creation
  // timestamps as a lower bound: some valid fills predate those timestamps.
  const lower=start-14*STEP;
  const part=state.chart??={raw:[],high:end};
  const raw=part.raw;
  // GMGN can cap the TIME RANGE at 100 intervals and return fewer than 100
  // candles for a sparse market. A short (even empty) page is not an end flag.
  for(let high=part.high;high>lower;){
   const low=Math.max(lower,high-100*STEP);
   await progress('回补 5 分钟 K 线',Math.ceil((end-high)/STEP),(end-lower)/STEP);
   const page=await get('bars',{chain:t.k,address:t.ca,resolution:'5m',from:low,to:high-1},data=>{
    const list=rows(data,['list','items']);
    if((data.address&&addr(data.address)!==t.ca)||list.some(b=>!clock.matchesAsset(b,t.k,t.ca)||
       (b.address&&addr(b.address)!==t.ca)||!(ms(b.time)>=low&&ms(b.time)<high&&ms(b.time)%STEP===0)))fail('FORMAT');
    return list.map(b=>({time:ms(b.time),close:num(b.close),high:num(b.high)}));
   });
   raw.push(...page);part.high=high=low;
   if(high>lower)await save();
  }
  state.chart=null;result.charts++;
  t.intervals=clock.candles(raw,start,end);
  const ordered=raw.filter(b=>ms(b.time)>=start&&+b.close>0).sort((a,b)=>a.time-b.time);
  const first=ordered[0];
  const top=ordered.reduce((v,b)=>b.time>first.time?Math.max(v,num(b.high)):v,0);
  t.x=top&&first?top/first.close:0;t.peak=top*num(t.supply);
  if(!custom&&(t.intervals.conflicts||!first||!top)){
   (state.chartExclusions??=[]).push(chartDiagnostic(t,true));return;
  }
  if(!custom&&(t.x<num(c.x)||t.peak<num(c.peak)))return;
  result.tokens.push(t);
 }
 async function discover(){
  const pool=new Map((state.pool||[]).map(t=>[tokenKey(t),t]));
  if(custom){
   for(const x of state.config.coins)pool.set(tokenKey(x),{k:x.k,ca:x.ca,symbol:x.symbol,...metadata(x)});
   state.pool=[...pool.values()];result.ranked=pool.size;
   await save();return;
  }
  // Save each ranked chain separately. A pause on Ink must not consume
  // BSC and X Layer ranking quota a second time when the task resumes.
  for(let i=state.rankedChains||0;i<selected.length;i++){
   const k=selected[i];
   await progress('筛选 '+networks[k]+' 成交榜',i,selected.length);
   const rank=await get('rank',{chain:k,interval:'24h',order_by:'volume',direction:'desc',limit:100},data=>rows(data,['rank','list']));
   for(const x of [...rank].sort((a,b)=>num(b?.price_change_percent)-num(a?.price_change_percent))){
    const ca=addr(x?.address),id=tokenKey({k,ca});
    if(!ca||pool.has(id)||!clock.matchesAsset(x,k,ca)||num(x.volume)<num(c.volume)||num(x.liquidity)<num(c.liq))continue;
    const supply=num(x.total_supply)||num(num(x.market_cap)/num(x.price));
    pool.set(id,{k,ca,symbol:label(x.symbol),supply,volume:num(x.volume),liq:num(x.liquidity),...metadata(x)});
   }
   result.ranked=pool.size;state.rankedChains=i+1;
   state.pool=[...pool.values()];
   await save();
  }
 }
 async function select(){
  if(!state.pool||(state.rankedChains??selected.length)<selected.length)await discover();
  if(result.skipCharts){
   // The profit inputs come entirely from the trader lists and fills.
   // Don't count unrequested prices as missing data or as metered charts.
   delete state.chart;
   for(const t of state.pool.slice(result.charts)){
    t.intervals={skipped:true,signals:[],p20:null,p80:null,count:0,gaps:0,conflicts:0,invalid:0,warmupGaps:0,warmupConflicts:0};
    result.tokens.push(t);
   }
  }else while(result.charts<state.pool.length){
   const t=state.pool[result.charts];
   if(!custom&&result.tokens.filter(v=>v.k===t.k).length>=6){
    state.pool=state.pool.filter((v,i)=>i<result.charts||v.k!==t.k);
    continue;
   }
   await chart(t);
   await save();
  }
  delete state.pool;delete state.rankedChains;state.phase='collect';await save();
 }
 async function collect(){
  while(result.lists<orders.length*result.tokens.length){
   const order_by=orders[Math.floor(result.lists/result.tokens.length)],t=result.tokens[result.lists%result.tokens.length];
   const changed=new Set();
   await progress('读取交易钱包榜',result.lists,orders.length*result.tokens.length);
   const list=await get('leader',{chain:t.k,address:t.ca,limit:100,order_by,direction:'desc'},data=>rows(data,['list','items']));
   const capturedAt=Date.now();
   // A ranking page may repeat a wallet. Bind the review to the newest
   // unambiguous evidence, not just the first occurrence in profit order.
   const proofs=new Map();
   if(order_by==='profit'&&state.proofOwner&&host.MnTraceEvidence){
    for(const row of list){
     const proof=host.MnTraceEvidence.pick(row,t.k,t.ca);
     if(!proof)continue;
     const raw=ms(row.update_timestamp??row.updated_at??row.as_of??proof.last_active_timestamp);
     const at=raw>0&&raw<=capturedAt?raw:0,old=proofs.get(proof.address);
     if(!old){proofs.set(proof.address,{at,proof});continue}
     if(!at||!old.at||at===old.at){
      if(JSON.stringify(old.proof)!==JSON.stringify(proof)){
       old.proof=null;old.at=0;
      }
     }else if(at>old.at)proofs.set(proof.address,{at,proof});
    }
   }
   result.lists++;
   for(const r of list){
    const address=addr(r?.address??r?.wallet_address);
    if(!address||address===t.ca||address===t.creator||+r.addr_type===2||!clock.matchesAsset(r,t.k,t.ca)||
       (r.wallet_address&&addr(r.wallet_address)!==address)||(r.wallet&&addr(r.wallet)!==address))continue;
    changed.add(address);
    if(!candidates.has(address))candidates.set(address,{address,leaders:new Map(),score:0});
    const w=candidates.get(address);
    if(flagged(r)){w.reject='transfer_or_lp';continue}
    host.MnTraceProfile?.collect(w,r,t.k);
    if(w.leaders.has(tokenKey(t)))continue;
    const record={};
    for(const k of ['history_bought_cost','history_sold_income','sell_tx_count_cur','buy_tx_count_cur']){
     if(r[k]!=null&&r[k]!==''&&Number.isFinite(+r[k]))record[k]=+r[k];
    }
    if(order_by==='profit'&&state.proofOwner&&host.MnTraceEvidence){
     record.proof=proofs.get(address)?.proof??null;
     record.at=capturedAt;
    }
    w.leaders.set(tokenKey(t),record);w.score+=num(r.realized_profit??r.profit);
   }
   result.found=candidates.size;
   await save({leaders:changed});
  }
  state.phase='verify';await save();
 }
 async function activity(w,t){
  const activities=[],seen=new Set(),pages=new Set();let cursor='',complete=false;
  // History must be complete. Stop only at an explicit end marker or on an
  // anomalous continuation, never just because a wallet needed a third page.
  for(;;){
   await progress('逐币核验钱包流水',result.verified+result.skipped+(result.failed||0),result.found);
   const data=await get('flow',{chain:t.k,wallet_address:w.address,token_address:t.ca,limit:50,...(cursor?{cursor}:{})},reply=>{
    if(reply.wallet_address&&addr(reply.wallet_address)!==w.address)fail('FORMAT');
    rows(reply,['activities','list']);return reply;
   });
   const list=rows(data,['activities','list']);
   if(list.some(x=>!clock.matchesAsset(x,t.k,t.ca)||addr(x.token?.address??x.token_address)!==t.ca||
      addr(x.wallet??x.wallet_address)!==w.address||x.wallet_address&&addr(x.wallet_address)!==w.address))return {ok:false,status:'identity'};
   activities.push(...list);
   const next=data.next??data.next_cursor;
   if(!next){
    complete=!data.has_more&&('next' in data||'next_cursor' in data||data.has_more===false);
    break;
   }
   if(typeof next!=='string'||!next.trim()||seen.has(next)||next.length>4096||!list.length)break;
   const fingerprint=JSON.stringify(list.map(x=>[x.tx_hash,x.timestamp,x.event_type,x.token_amount,x.cost_usd]));
   if(pages.has(fingerprint))break;
   pages.add(fingerprint);seen.add(next);cursor=next;
  }
  result.pairs++;
  const leader=w.leaders.get(tokenKey(t));
  const r=clock.analyze({wallet:w.address,token:t.ca,chain:t.k,from:start,to:end,intervals:t.intervals,leader,activities,complete});
  // Preserve explicit exclusions (transfers, shortfalls, duplicate pages,
  // missing costs). Never count a period trade without token-specific proof.
  // Clean histories entirely outside [start,end) contribute zero and
  // must not exclude the same EVM wallet's other fully evidenced trades.
  if(r.ok||r.status==='no_sales'){
   if(!t.symbol)t.symbol=label(activities[0]?.token?.symbol);
   if(!leader&&(r.ok||activities.some(x=>{
     const at=ms(x.timestamp);return at>=start&&at<end;
   })))return {ok:false,status:'no_transfer_evidence'};
   if(!activities.length&&leader&&(+leader.sell_tx_count_cur||+leader.buy_tx_count_cur))return {ok:false,status:'not_reconciled'};
   if(r.status==='no_sales')return {...r,profit:0,cost:0,multiple:null,proceeds:0};
  }
  return r;
 }
 function skip(status){
  result.skipped++;result.excluded[status]=(result.excluded[status]||0)+1;
  if(status==='more_pages')partial('部分流水分页重复或缺少结束标志，已排除对应钱包');
 }
 async function verify(){
  const sorted=[...candidates.values()].filter(w=>{
   const u=units.get(w.address);
   return only?u?.failure&&(only==='all'||w.address===only):!u?.done;
  }).sort((a,b)=>b.leaders.size-a.leaders.size||b.score-a.score||a.address.localeCompare(b.address));
  const width={free:1,plus:3,pro:6}[plan];
  let pos=0,problem=null,checkpointAt=0,streak=0;
  async function work(){
   while(!problem){
    await gate();
    if(problem||pos>=sorted.length)return;
    const w=sorted[pos++],address=w.address;
    const old=units.get(address);
    const records=old?.records?.slice()||[];
    let excluded=w.reject,failure=null;
    // Only commit a pair once all its pages reconcile. An interrupted pair
    // restarts at page one so stale continuation cursors cannot omit trades.
    while(!excluded&&records.length<result.tokens.length){
     if(problem)return;
     const t=result.tokens[records.length];
     let r;
     try{r=await activity(w,t)}
     catch(e){
      if(!['FORMAT','NETWORK'].includes(e.code))throw e;
      failure={k:t.k,ca:t.ca,code:e.code};break;
     }
     if(!r.ok&&r.status!=='no_sales'){excluded=r.status;break}
     records.push({k:t.k,ca:t.ca,...r});
     if(records.length<result.tokens.length){
      units.set(address,{...old,records:records.slice()});
      await save({wallet:address});
     }
    }
    if(problem)return;
    if(old?.failure)result.failed--;
    if(failure){
     result.failed=(result.failed||0)+1;streak++;
     units.set(address,{done:true,records,failure});
    }else if(excluded){
     if(!w.reject)streak=0;
     const unit={done:true,excluded};
     if(excluded==='no_transfer_evidence')unit.evidenceToken=tokenKey(result.tokens[records.length]);
     skip(excluded);units.set(address,unit);
    }else{
     streak=0;
     const wallet={address,name:w.name,handle:w.handle,avatar:w.avatar,profiles:w.profiles,records};
     result.wallets.push(wallet);result.verified++;
     units.set(address,{done:true,wallet});
    }
    const stop=streak>=3;
    await save({wallet:address});
    if(stop)fail('OUTAGE');
    if(Date.now()>=checkpointAt){
     checkpointAt=Date.now()+1250;
     onCheckpoint(report(state));
    }
    await progress('逐币核验钱包流水',result.verified+result.skipped+(result.failed||0),result.found);
   }
  }
  await Promise.all(Array.from({length:Math.min(width,sorted.length)},async()=>{
   try{await work()}catch(e){if(!problem){problem=e;onFailure()}}
  }));
  if(problem)throw problem;
 }
 try{
  if(end<=start)partial(result.skipCharts?'今日首个 5 分钟统计区间尚未结束':'今日尚无已收盘的 5 分钟 K 线');
  else{
   if(state.phase==='select')await select();
   if(state.phase==='collect')await collect();
   if(result.tokens.length)await verify();
  }
  await gate();
  if(!only||result.verified+result.skipped+(result.failed||0)===result.found)state.phase='done';
  await save();
 }catch(e){
  if(state.phase==='verify'&&result.found&&result.verified+result.skipped+(result.failed||0)===result.found)state.phase='done';
  if(!storageError)await save();
  onCheckpoint(report(state,state.phase!=='done'));
  throw e;
 }finally{
  await progress('本轮用量',result.verified+result.skipped+(result.failed||0),result.found);
 }
 return report(state,state.phase!=='done');
}
let busy=false;
async function scan(params){
 if(busy)fail('BUSY');
 busy=true;
 const stop=new AbortController(),abort=()=>stop.abort();
 const options={...params,signal:stop.signal,onFailure:abort};
 const execute=()=>run(options);
 try{
  if(params.signal?.aborted)fail('CANCEL');
  params.signal?.addEventListener('abort',abort,{once:true});
  if(host.navigator?.locks?.request){
   return await host.navigator.locks.request('mn-trace-scan',{ifAvailable:true},lock=>{if(!lock)fail('BUSY');return execute()});
  }
  return await execute();
 }catch(e){
  if(params.signal?.aborted)fail('CANCEL');
  throw e;
 }finally{
  params.signal?.removeEventListener('abort',abort);busy=false;
 }
}
host.MnTraceFetch=Object.freeze({scan,report,skipCharts});
})(globalThis);
