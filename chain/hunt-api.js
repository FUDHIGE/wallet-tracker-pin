// Fixed read endpoints only. Do not forward API messages, URLs or headers to views.
(()=>{
  'use strict';
  if(typeof importScripts==='function'&&!globalThis.MnEvmNetworks)importScripts('chain/evm-networks.js');
  const evm=globalThis.MnEvmNetworks;
  const routes=Object.freeze({
    'market/search':1,'market/rank':3,'market/token_top_traders':5,'market/token_kline':2,
    'user/wallet_activity':3,'user/wallet_stats':3,'user/wallet_profits':3,
    'token/info':1,'token/security':1,'token/pool_info':1
  });
  const text={auth:'请检查 GMGN Key、IP 白名单或接口权限',rate:'已限流，按接口重置时间等待',
    unsupported:'当前链暂不支持该接口',network:'GMGN 连接中断',timeout:'GMGN 请求超时',
    invalid:'返回数据不完整或与目标不一致',quota:'当前套餐或额度不足',api:'GMGN 接口返回错误',
    stopped:'配置已变更或监控已暂停'};
  const fail=(code,until=0)=>Object.assign(Error(text[code]),{code,until});
  const address=s=>typeof s==='string'&&/^0x[0-9a-f]{40}$/i.test(s)&&!/^0x0{40}$/i.test(s);
  const toMs=t=>Number.isFinite(+t)&&+t>0?(+t<1e11?+t*1000:+t):0;
  const pause=t=>new Promise(resolve=>setTimeout(resolve,t));
  function query(route,p){
    const bad=()=>{throw fail('invalid')};
    const chain=p?.chain;
    if(typeof route!=='string'||!Object.hasOwn(routes,route)||!(evm?evm.has(chain):['bsc','xlayer','ink'].includes(chain)))bad();
    if(route==='market/search'){
      if(!address(p.q))bad();
      return {chain,q:p.q.toLowerCase()};
    }
    if(route==='market/rank'){
      // Only the explicit 100-row picker query gets the extra windows.
      // Legacy discovery and its 1h observation history keep their Top 30.
      const limit=p.limit===100?100:30;
      const windows=limit===100?['5m','1h','6h','24h']:['1h','24h'];
      if(p.interval!=null&&!windows.includes(p.interval))bad();
      return {chain,interval:p.interval||'1h',order_by:'volume',direction:'desc',limit};
    }
    if(route==='user/wallet_profits'){
      if(!Array.isArray(p.wallet_addresses)||!p.wallet_addresses.length||p.wallet_addresses.length>100||
        !p.wallet_addresses.every(address)||!['7d','30d'].includes(p.period))bad();
      return {chain,wallet_addresses:p.wallet_addresses,period:p.period};
    }
    if(route.startsWith('user/')){
      if(!address(p.wallet_address))bad();
      const out={chain,wallet_address:p.wallet_address};
      if(route==='user/wallet_stats'){
        if(!['7d','30d'].includes(p.period))bad();
        return {...out,period:p.period};
      }
      if(p.token_address!=null){if(!address(p.token_address))bad();out.token_address=p.token_address}
      if(p.cursor!=null&&p.cursor!==''){
        if(!['number','string'].includes(typeof p.cursor)||String(p.cursor).length>4096)bad();
        out.cursor=p.cursor;
      }
      return {...out,limit:50};
    }
    if(!address(p.address))bad();
    const out={chain,address:p.address};
    if(route==='market/token_top_traders')return {...out,order_by:'profit',direction:'desc',limit:100};
    if(route==='market/token_kline'){
      const from=toMs(p.from),to=toMs(p.to);
      if(!Number.isSafeInteger(from)||from<=0||!Number.isSafeInteger(to)||to<=from)bad();
      return {...out,resolution:'1m',from,to};
    }
    return out;
  }
  function decode(json,status,h,params,now){
    let data=json;
    for(let i=0;i<3;i++){
      if(status===200&&(data?.code===0||data?.code==='0')&&data.data&&typeof data.data==='object'){
        verify(data,params);
        data=data.data;
        verify(data,params);
        if(data.code==null)return data;
        continue;
      }
      const msg=[data?.code,data?.error,data?.error?.code,data?.error?.message,data?.message,data?.msg].join(' ').slice(0,800);
      // This 403 may itself mention a rate limit. Waiting cannot unlock it.
      if(/PLAN_UPGRADE_REQUIRED/i.test(msg))throw fail('quota');
      if(status===429||+data?.code===429||/rate.?limit|too many|限流/i.test(msg)){
        const header=h.get('retry-after');
        const after=header?(Number.isFinite(+header)?now+Number(header)*1000:Date.parse(header)):0;
        const reset=Number(h.get('x-ratelimit-reset'));
        const until=Math.max(now+2000,after||0,reset<1e9?now+reset*1000:toMs(reset),
          ...[data,data?.error,data?.data,data?.data?.error].map(row=>toMs(row?.reset_at)));
        const err=fail('rate',Math.min(now+86400000,until+200));
        if(/RATE_LIMIT_BANNED_MAX/i.test(msg))err.manual=true;
        throw err;
      }
      if(status===401||status===403||[401,403].includes(+data?.code)||/white.?list|api.?key|signature|auth|白名单/i.test(msg))throw fail('auth');
      if(status===402||/quota|subscription|plan|套餐|配额/i.test(msg))throw fail('quota');
      if(/unsupported.*(chain|network)|chain.*(not support|unsupported|invalid)|invalid chain|不支持.*链/i.test(msg))throw fail('unsupported');
      throw fail(status>=500?'network':!data||+data?.code===0?'invalid':'api');
    }
    throw fail('invalid');
  }
  const chains={bsc:'bsc',56:'bsc',xlayer:'xlayer',196:'xlayer',ink:'ink',57073:'ink'};
  function verify(row,q){
    // Check echoed identities on every API envelope, before unwrapping data.
    if(q.period){
      if(row?.period!=null&&row.period!==''&&String(row.period).toLowerCase()!==q.period)throw fail('invalid');
      if(q.wallet_address)for(const a of [row?.wallet_address,row?.wallet,row?.address]){
        if(a!=null&&a!==''&&(!address(a)||a.toLowerCase()!==q.wallet_address.toLowerCase()))throw fail('invalid');
      }
    }
    for(const c of [row?.chain,row?.chain_id,row?.chainId,row?.token?.chain,row?.token?.chain_id,row?.token?.chainId]){
      if(c!=null&&c!==''&&(evm?evm.normalize(c):chains[String(c).toLowerCase().replace(/[-_ ]/g,'')])!==q.chain)throw fail('invalid');
    }
    const ca=q.token_address||q.address;
    if(ca)for(const a of [row?.token_address,row?.token?.address,row?.token?.token_address]){
      if(a!=null&&String(a).toLowerCase()!==ca.toLowerCase())throw fail('invalid');
    }
  }
  function client({cfg,budget,signal,check,now,rank}){
    let rate=Math.min(budget.rate||Infinity,MnTraceSettings.plans[cfg.plan]);
    async function send(route,params,weight){
      if(budget.blocked)throw fail(budget.blocked);
      if(budget.retryAt>now())throw fail('rate',budget.retryAt);
      try{await MnReadQuota.take(rate,weight,signal,true)}
      catch(e){throw fail(signal.aborted?'stopped':e.code==='RATE'?'rate':e.code==='PLAN'?'quota':'invalid',e.until)}
      await check();
      if(signal.aborted)throw fail('stopped');
      const post=route==='user/wallet_profits',url=new URL('https://openapi.gmgn.ai/v1/'+route);
      url.search=new URLSearchParams({...(post?{}:params),timestamp:Math.floor(now()/1000),client_id:crypto.randomUUID()});
      const headers={'X-APIKEY':cfg.apiKey,Accept:'application/json'};
      if(post)headers['Content-Type']='application/json';
      const controller=new AbortController(),cancel=()=>controller.abort();
      signal.addEventListener('abort',cancel,{once:true});
      const timer=setTimeout(cancel,12000);
      budget.requests++;budget.weight+=weight;
      try{
        const r=await fetch(url,{method:post?'POST':'GET',headers,body:post?JSON.stringify(params):undefined,
          signal:controller.signal,cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
        const h=r.headers,limit=+h.get('x-ratelimit-limit'),charge=+(h.get('x-ratelimit-weight')||h.get('x-request-weight'));
        if(Number.isSafeInteger(limit)&&limit>0&&limit<rate)budget.rate=rate=limit;
        const remaining=h.get('x-ratelimit-remaining');
        if(limit>0||remaining!=null)await MnReadQuota.observe?.(limit,remaining==null?null:Number(remaining));
        if(charge>weight&&Number.isSafeInteger(charge)){
          budget.weight+=charge-weight;
          budget.costs[route]=charge;
          await MnReadQuota.block(now()+1000);
        }
        const body=await r.text();
        if(signal.aborted)throw fail('stopped');
        if(body.length>12582912||cfg.apiKey.length>=8&&body.includes(cfg.apiKey))throw fail('invalid');
        let data;
        try{data=JSON.parse(body,(k,v)=>{
          if(/^(?:__proto__|constructor|prototype|api_?key|x-api-key|authorization|private_?key|secret|access_token)$/i.test(k))return;
          if(typeof v==='string'&&(v===cfg.apiKey||cfg.apiKey.length>=8&&v.includes(cfg.apiKey)))throw Error();
          return v;
        })}catch{}
        const out=decode(data,r.status,h,params,now());
        if(route==='token/info'&&out.address!=null&&String(out.address).toLowerCase()!==params.address.toLowerCase())throw fail('invalid');
        if(route==='market/rank'){
          const list=Array.isArray(out)?out:out.rank;
          if(!Array.isArray(list))throw fail('invalid');
          for(const row of list)verify(row,params);
          if(params.interval==='1h'&&params.limit===30)rank?.(params.chain,list,now());
        }
        if(remaining!=null&&Number(remaining)<=0){
          await MnReadQuota.block(Math.max(now()+1000,toMs(h.get('x-ratelimit-reset'))));
        }
        budget.updatedAt=now();budget.retryAt=0;
        return out;
      }catch(e){
        if(signal.aborted)throw fail('stopped');
        if(Object.hasOwn(text,e?.code))throw e;
        throw fail(controller.signal.aborted?'timeout':'network');
      }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
    }
    return async(route,p)=>{
      const params=query(route,p);
      for(let attempt=0;;attempt++){
        try{return await send(route,params,budget.costs[route]||routes[route])}
        catch(e){
          if(e.code==='rate'){
            budget.retryAt=Math.max(e.until||now()+2000,budget.retryAt||0);
            await MnReadQuota.block(budget.retryAt);
          }else if(['auth','quota'].includes(e.code))budget.blocked=e.code;
          else if(route!=='market/search'&&['network','timeout'].includes(e.code)&&attempt<2&&!signal.aborted){
            await pause(450*2**attempt);continue;
          }
          if(e.code!=='stopped')budget.error=text[e.code]||text.api;
          throw e;
        }
      }
    };
  }
  globalThis.MnHuntApi=Object.freeze({client,routes,query,fail});
})();
