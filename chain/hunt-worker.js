// On-demand lookups only. Keep review / discovery archives readable, but
// never start a poll, advance an old checkpoint or modify saved evidence.
(()=>{
  'use strict';
  if(typeof importScripts==='function'&&!globalThis.MnTraceProfile)importScripts('chain/trace-profile.js');
  if(typeof importScripts==='function'&&!globalThis.MnTraceBrand)importScripts('chain/trace-brand.js');
  if(typeof importScripts==='function'&&!globalThis.MnHuntWalletData)importScripts('chain/hunt-wallet-data.js');
  const {runtime,alarms,storage,permissions}=chrome,db=MnHuntDB;
  const ORIGIN='https://openapi.gmgn.ai/*',ALARM='mn.hunt.poll.1',VERSION='evm-watch-v1';
  const broadcast=typeof BroadcastChannel==='function'?new BroadcastChannel('mn-trace-config-updated'):null;
  const idle=()=>({scan:{},watch:{},rule_version:VERSION,budget:{requests:0,weight:0,updatedAt:0,
    rate:0,costs:{},retryAt:0,blocked:'',error:''}});
  let serial=Promise.resolve(),controller=null,cache=null,transfer=null;
  let epoch=0,session=null;
  function sessionOf(id){
    if(session?.owner!==id)session={owner:id,token:crypto.randomUUID()};
    return session.token;
  }
  function checkSession(id,payload){
    if(payload.session!=null&&payload.session!==sessionOf(id))throw Error('配置或工作会话已更新，请刷新后再试');
  }
  function exclusive(fn){
    const work=serial.then(fn);
    serial=work.catch(()=>{});
    return work;
  }
  const safe=(e,key)=>e?.name==='QuotaExceededError'?'本机空间不足，请先导出记录再清理。':
    typeof e?.message==='string'&&/[\u4e00-\u9fff]/.test(e.message)&&!(key&&e.message.includes(key))
      ?e.message.slice(0,160):'任务未完成，请检查本机存储或重新打开工具。';
  const scope=async()=>{
    const [cfg,allowed,flags]=await Promise.all([MnTraceSettings.read(),permissions.contains({origins:[ORIGIN]}),storage.local.get('enabled')]);
    return {cfg,id:await db.partition(cfg?.apiKey),allowed,paused:flags.enabled===false};
  };
  const readable=env=>!!(env.cfg&&env.allowed&&!env.paused);
  const watch=globalThis.MnHuntWatch,scan=globalThis.MnHuntScan;
  // Clear only the retired research alarm. A pending alarm dispatched during
  // an upgrade must also be harmless before the asynchronous clear finishes.
  async function retire(){
    try{await alarms.clear(ALARM)}catch{}
    try{
      if((await storage.session.get('mnHuntUnread')).mnHuntUnread)
        await storage.session.set({mnHuntUnread:0});
    }catch{}
  }
  function revision(){return crypto.randomUUID()}
  function snapshot(env,state){
    const ctx={state,now:Date.now};
    const view={scan:scan.view(ctx),watch:watch.view(ctx)};
    cache={id:env.id,revision:revision(),state:structuredClone(view),budget:{...state.budget}};
    return cache;
  }
  const load=async env=>(env.id&&await db.read(env.id))||idle();
  function metaOnly(env){
    // Old review budgets are historical. MnReadQuota applies current cooldowns.
    return {build:Number(runtime.getManifest?.().version.split('.').pop()||26),session:sessionOf(env.id),configured:!!env.cfg,plan:env.cfg?.plan||'',permission:env.allowed,paused:env.paused,
      blocked:false,retryAt:0};
  }
  function result(env,snap,refresh){
    const b=snap.budget;
    const meta={...metaOnly(env),
      revision:snap.revision,updatedAt:b.updatedAt,requests:b.requests,weight:b.weight,
      error:'',rule_version:VERSION,busy:false};
    return refresh===snap.revision?{ok:true,meta,unchanged:true}:{ok:true,meta,state:snap.state};
  }
  async function getView(env,rev){
    if(cache?.id===env.id)return result(env,cache,rev);
    const data=await load(env);
    return result(env,cache?.id===env.id?cache:snapshot(env,data),rev);
  }
  function pickTokens(chain,data,excluded,at){
    const rows=Array.isArray(data)?data:data?.rank;
    if(!Array.isArray(rows))throw MnHuntApi.fail('invalid');
    const addr=a=>typeof a==='string'&&/^0x[0-9a-f]{40}$/i.test(a)&&!/^0x0{40}$/i.test(a)?a.toLowerCase():'';
    const number=n=>Number.isFinite(n)?n:typeof n==='string'&&n.length<=96&&/^[+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(n)&&Number.isFinite(+n)?+n:null;
    const metric=value=>{const n=number(value);return n!==null&&n>=0?n:null};
    const count=value=>{const n=metric(value);return Number.isSafeInteger(n)?n:null};
    const blocked=new Set(Array.isArray(excluded)?excluded.map(addr):[]),byCA=new Map();
    for(const r of rows){
      const t=r?.token,address=addr(r?.address??r?.token_address??t?.address);
      if(!address||[r.token_address,t?.address,t?.token_address].some(v=>v!=null&&v!==''&&addr(v)!==address))continue;
      const volume=metric(r.volume??t?.volume);
      if(byCA.has(address)&&(byCA.get(address).volume??-1)>=(volume??-1))continue;
      const raw=t?.symbol||r.symbol;
      const symbol=typeof raw==='string'?raw.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,48):'';
      const birth=number(t?.creation_timestamp??r.creation_timestamp??t?.created_at??r.created_at);
      const ms=birth>0?Math.floor(birth*(birth<1e11?1000:1)):null;
      const created=ms>0&&ms<=at?ms:null;
      const cap=metric(r.market_cap??t?.market_cap),peak=metric(r.history_highest_market_cap??t?.history_highest_market_cap);
      const holders=count(r.holder_count??t?.holder_count),smart=count(r.smart_degen_count??t?.smart_degen_count);
      // GMGN returns a ratio. Keep a missing value distinct from a known 0%,
      // and avoid excluding exact thresholds such as 7% via 0.07 * 100.
      const rate=metric(r.bot_degen_rate??t?.bot_degen_rate);
      const bot=rate!==null&&rate<=1?Number((rate*100).toPrecision(15)):null;
      byCA.set(address,{chain,address,symbol,volume,created,cap,peak,holders,smart,bot,excluded:blocked.has(address),...MnTraceBrand.meta(r)});
    }
    if(rows.length&&!byCA.size)throw MnHuntApi.fail('invalid');
    return [...byCA.values()].sort((a,b)=>(b.volume??-1)-(a.volume??-1)).slice(0,100);
  }
  // All queries use the shared quota and session guard. A rank request
  // deliberately omits the legacy rank callback (no archive or watch write).
  async function lookup(op,p){
    const cycle=epoch,env=await scope(),meta=metaOnly(env);
    if(!p.session||p.session!==meta.session||epoch!==cycle)throw MnHuntApi.fail('stopped');
    if(!readable(env))return {ok:false,meta,weight:0,requests:0,error:'请检查 API 配置、访问权限及全局监测状态'};
    const budget=idle().budget;
    const localController=new AbortController(),signal=localController.signal;
    controller=localController;
    const check=async()=>{
      const current=await scope();
      if(signal.aborted||cycle!==epoch||!readable(current)||current.id!==env.id||current.cfg.plan!==env.cfg.plan)
        throw MnHuntApi.fail('stopped');
    };
    const result=fields=>({...fields,meta,weight:budget.weight,requests:budget.requests});
    try{
      const send=MnHuntApi.client({cfg:env.cfg,budget,signal,check,now:Date.now});
      if(op==='pick.rank'){
        if(!MnEvmNetworks.has(p.chain))throw MnHuntApi.fail('invalid');
        const excluded=cache?.id===env.id?cache.state.scan.exclusions?.[p.chain]:(await load(env)).scan?.exclusions?.[p.chain];
        const interval=p.interval??'1h';
        const data=await send('market/rank',{chain:p.chain,interval,limit:100}),at=Date.now();
        await check();
        return result({ok:true,at,interval,tokens:pickTokens(p.chain,data,excluded,at)});
      }
      if(op==='wallet.stats'){
        const {chain,period}=p,wallet=MnHuntWalletData.addr(p.wallet);
        const data=await send('user/wallet_stats',{chain,period,wallet_address:wallet});
        await check();
        return result({ok:true,at:Date.now(),stats:MnHuntWalletData.stats(data,chain,wallet,period)});
      }
      if(op==='wallet.profits'){
        const {chain,wallets,period='7d'}=p;
        if(period!=='7d'||!Array.isArray(wallets)||!wallets.length||wallets.length>100)throw MnHuntApi.fail('invalid');
        const addresses=[...new Set(wallets.map(MnHuntWalletData.addr))];
        const data=await send('user/wallet_profits',{chain,period,wallet_addresses:addresses});
        await check();
        return result({ok:true,at:Date.now(),profits:MnHuntWalletData.profits(data,chain,addresses)});
      }
      const data=await send('market/search',{chain:p.chain,q:p.wallet});
      await check();
      return result({ok:true,profile:MnTraceProfile.search(data,p.chain,p.wallet)});
    }catch(e){
      return result({ok:false,error:safe(e,env.cfg.apiKey),
        code:['rate','auth','quota','stopped','unsupported'].includes(e?.code)?e.code:'',
        retryAt:budget.retryAt||0,manual:e?.manual===true});
    }finally{controller=null}
  }
  // Each export is scoped to the opening tab and API profile. Large archives
  // are fetched one at a time and never placed in a single runtime message.
  async function exporting(op,p,tab){
    const env=await scope(),id=env.id;
    if(!id)throw Error('请先配置链上工具');
    checkSession(id,p);
    if(op==='export')return {ok:true,result:await load(env)};
    if(op==='export.begin'){
      const keys=await db.keys(id);
      transfer={id:revision(),owner:id,tab,keys,index:0,json:JSON.stringify(await load(env))};
      return {ok:true,result:{id:transfer.id,keys}};
    }
    const t=transfer;
    if(!t||t.id!==p.id||t.owner!==id||t.tab!==tab)throw Error('导出已中断，请重新导出');
    if(op==='export.end'){transfer=null;return {ok:true}}
    if(!Number.isInteger(p.index)||p.index<0||p.index>t.keys.length||!Number.isSafeInteger(p.offset)||p.offset<0)throw Error('导出参数不正确');
    if(p.index!==t.index){
      const data=await db.archive(id,t.keys[p.index-1]);
      if(data==null)throw Error('归档已更新，请重新导出');
      t.index=p.index;t.json=JSON.stringify(data);
    }
    let end=p.offset+512*1024;
    if(/[\uD800-\uDBFF]/.test(t.json.charAt(end-1)))end--;
    return {ok:true,result:{text:t.json.slice(p.offset,end),done:end>=t.json.length}};
  }
  runtime.onMessage.addListener((m,s,send)=>{
    if(m?.mnHunt!==1||s?.id!==runtime.id||s.frameId>0||s.tab?.incognito||
      (s.url||'').split(/[?#]/)[0]!==runtime.getURL('chain/trace.html')||typeof m.op!=='string')return;
    const {op,payload:p={}}=m;
    (async()=>{
      if(globalThis.WtpAccess&&!await WtpAccess.ok())throw Error('请先登录 X');
      if(!p||typeof p!=='object'||Array.isArray(p)||JSON.stringify(p).length>512*1024)throw Error('请求格式不正确');
      if(op==='state'){
        const env=await scope();
        return p.metaOnly===true?{ok:true,meta:metaOnly(env)}:getView(env,p.revision);
      }
      if(['profile.search','pick.rank','wallet.stats','wallet.profits'].includes(op))return exclusive(()=>lookup(op,p));
      if(['export','export.begin','export.next','export.end'].includes(op))return exclusive(()=>exporting(op,p,s.tab?.id));
      throw Error('此功能已暂停，已保存的结果仍保留在本机');
    })().then(send,e=>send({ok:false,error:safe(e)}));
    return true;
  });
  function invalidate(){
    epoch++;session=null;controller?.abort();cache=null;transfer=null;
  }
  globalThis.WtpAccess?.on(invalidate);
  if(broadcast)broadcast.onmessage=invalidate;
  storage.onChanged.addListener((c,a)=>{if(a==='local'&&c.enabled)invalidate()});
  for(const evt of [permissions.onAdded,permissions.onRemoved])evt?.addListener(p=>{if(p.origins?.includes(ORIGIN))invalidate()});
  alarms.onAlarm.addListener(a=>{if(a.name===ALARM)void retire()});
  runtime.onStartup?.addListener(retire);
  runtime.onInstalled?.addListener(retire);
  void retire();
})();
