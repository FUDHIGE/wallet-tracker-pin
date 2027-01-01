(() => {
  'use strict';
  // This scanner has no connection to Circle or the trading / portfolio credentials.
  const DAY=86400000, TZ=8*3600000, BAR=900000;
  const MAX_CHARTS=60, MAX_TRADERS=20, MAX_PAIRS=100, MAX_PAGES=4;
  const BSC=/^0x[0-9a-f]{40}$/;
  const addr=s=>typeof s==='string' && BSC.test(s.toLowerCase()) && !/^0x0{40}$/i.test(s) ? s.toLowerCase() : '';
  const num=v=>Number.isFinite(Number(v)) ? Number(v) : 0;
  const yes=v=>/^(1|true|yes)$/i.test(String(v));
  const stamp=v=>num(v)*(num(v)<1e11?1000:1);
  const date=t=>new Date(t+TZ).toISOString().slice(0,10);
  const fail=code=>{throw Object.assign(new Error(code),{code})};
  function config(input){
    const c=input||{};
    const param=(v,d,min,max)=>num(v)>=min && num(v)<=max?num(v):d;
    return {period:num(c.period)===7?7:1, multiple:param(c.multiple,5,1.1,1000),
      peak:param(c.peak,500000,1,1e12),volume:param(c.volume,300000,1,1e12),
      liquidity:param(c.liquidity,30000,1,1e12)};
  }

  function wait(ms,signal){
    if(signal?.aborted) fail('CANCEL');
    if(ms<=0) return;
    return new Promise((resolve,reject)=>{
      const cancel=()=>{clearTimeout(t);reject({code:'CANCEL'})};
      const t=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve()},ms);
      signal?.addEventListener('abort',cancel,{once:true});
    });
  }

  function check(response,j){
    const tag=[j?.error?.code,j?.error?.message,j?.message,j?.msg,j?.error].join(' ').slice(0,1000);
    const status=response.ok?Number(j?.code):response.status;
    if(response.ok && (j?.code===0||j?.code==='0') && j.data) return j.data;
    if(status===429 || /rate.limit|too many|频率/i.test(tag)) fail('RATE');
    if(/ip.{0,30}(white|allow|valid|denied|limit)|whitelist|白名单/i.test(tag)) fail('IP');
    if(/plan|tier|subscri|premium|quota|套餐|配额/i.test(tag)||status===402) fail('PLAN');
    if([401,403].includes(status)||/api.?key|unauthor|auth.failed|signature/i.test(tag)) fail('KEY');
    if(response.status>=500) fail('NETWORK');
    fail('FORMAT');
  }

  // Evaluate daily highs only AFTER a closed, non-zero quarter-hour reference.
  function peaks(token,list,days,at,cfg){
    const bars=list.map(b=>({t:stamp(b?.time??b?.timestamp),c:num(b?.close),h:num(b?.high)}))
      .filter(b=>b.t>0&&b.t<=at&&b.c>0&&b.h>=b.c).sort((a,b)=>a.t-b.t);
    if(list.length && !bars.length) fail('FORMAT');
    for(const day of days){
      const first=day.start;
      const slice=bars.filter(b=>b.t>=first && b.t<first+DAY);
      if(slice.length<2||slice[0].t+BAR>at) continue;
      // A capped response may only contain the end of the first day.
      if(slice[0].t>Math.max(first,token.open)+BAR && token.open>0){
        day.chartGaps++;
        continue;
      }
      const ref=slice[0], top=slice.slice(1).reduce((a,b)=>a?.h>=b.h?a:b,null);
      if(!top||top.t<ref.t+BAR) continue;
      const x=top.h/ref.c, peak=top.h*token.supply;
      if(!Number.isFinite(x+peak)||x<cfg.multiple||peak<cfg.peak) continue;
      day.coins.push({address:token.address,symbol:token.symbol,x,peak,highAt:top.t});
    }
  }
  function eligible(t,token){
    const address=addr(t?.address??t?.wallet_address);
    if((t?.chain&&String(t.chain).toLowerCase()!=='bsc')||!address||address===token.address||address===token.creator||Number(t.addr_type)===2 ||
      yes(t.is_suspicious)||yes(t.transfer_in)||num(t.transfer_in_count)>0||
      num(t.history_transfer_in_amount)>0||num(t.current_transfer_in_amount)>0) return '';
    const tags=[t.tags,t.maker_token_tags,t.wallet_tags,t.tag].flat().join(' ');
    return /(?:^|[\s,|])(dev|rat_trader|bundler|sniper|dex_bot|bot|exchange|pool|wash_trader)(?:$|[\s,|])/i.test(tags)?'':address;
  }

  async function scan({key,config:options,signal,progress=async()=>{}}){
    if(typeof key!=='string'||!/^[\x21-\x7e]{1,512}$/.test(key)) fail('KEY');
    const cfg=config(options),at=Date.now(),today=Math.floor((at+TZ)/DAY)*DAY-TZ;
    const days=Array.from({length:cfg.period},(_,i)=>({date:date(today-i*DAY),start:today-i*DAY,
      coins:[],candidates:0,examined:0,incomplete:0,winners:[],chartGaps:0,omitted:0}));
    const result={at,config:cfg,requests:0,weight:0,ranked:0,scanned:0,missing:0,truncated:false,days};
    const ensure=()=>{if(signal?.aborted)fail('CANCEL')};
    const update=async(stage,done,total)=>{
      ensure();
      await progress({stage,done,total,requests:result.requests,weight:result.weight});
    };
    // A single queue, at most five weight units across any one-second window.
    const recent=[];
    async function get(path,params,weight){
      ensure();
      const now=Date.now();
      while(recent.length && now-recent[0].time>=1100) recent.shift();
      let spent=recent.reduce((v,s)=>v+s.weight,0),until=0;
      while(spent+weight>5 && recent.length){
        const s=recent.shift(); spent-=s.weight; until=s.time+1100;
      }
      await wait(until-now,signal);
      ensure();
      recent.push({time:Date.now(),weight});
      const url=new URL('https://openapi.gmgn.ai/v1/'+path);
      url.search=new URLSearchParams({chain:'bsc',...params,timestamp:Math.floor(Date.now()/1000),client_id:crypto.randomUUID()});
      const ctrl=new AbortController(),abort=()=>ctrl.abort();
      signal?.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(abort,15000);
      result.requests++;result.weight+=weight;
      try{
        const resp=await fetch(url.href,{method:'GET',headers:{'X-APIKEY':key,Accept:'application/json'},
          credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:ctrl.signal});
        const j=await resp.json().catch(()=>null);
        ensure();
        const data=check(resp,j);
        // Reject a response for another chain, contract, or wallet.
        if(data.chain && String(data.chain).toLowerCase()!=='bsc')fail('FORMAT');
        if(params.address && [data.token_address,data.address,data.token?.address].some(a=>a&&addr(a)!==params.address))fail('FORMAT');
        if(params.wallet_address && [data.wallet_address,data.wallet].some(a=>typeof a==='string'&&a&&addr(a)!==params.wallet_address))fail('FORMAT');
        if(params.token_address && data.token_address && addr(data.token_address)!==params.token_address)fail('FORMAT');
        return data;
      } catch(e){
        ensure();
        if(['KEY','RATE','PLAN','IP','FORMAT','NETWORK'].includes(e?.code)) throw e;
        fail('NETWORK');
      } finally{
        clearTimeout(timer);signal?.removeEventListener('abort',abort);
      }
    }

    const tokens=new Map(), seen=new Set();
    const ranks=[{order_by:'change1h'},{order_by:'volume',max_created:'7d'},{order_by:'swaps'}];
    for(const [index,sort] of ranks.entries()){
      await update('rank',index,ranks.length);
      const {rank}=await get('market/rank',{...sort,interval:'24h',limit:100,direction:'desc',
        min_liquidity:cfg.liquidity,min_volume:cfg.volume},3);
      if(!Array.isArray(rank)) fail('FORMAT');
      for(const item of rank){
        const address=addr(item?.address);
        if(!address || (item.chain && String(item.chain).toLowerCase()!=='bsc'))continue;
        if(seen.has(address)) continue;
        seen.add(address);
        const symbol=String(item.symbol||'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,28).trim()||address.slice(0,8);
        if(/^(W?BNB|ETH|WETH|BTCB|USDC|USD1|BUSD|USDT|DAI|FDUSD|USDE)$/i.test(symbol)||
          yes(item.is_honeypot)||yes(item.is_wash_trading)||num(item.rug_ratio)>.3)continue;
        const supply=num(item.total_supply)>0?num(item.total_supply):num(item.market_cap)/num(item.price);
        if(!Number.isFinite(supply)||supply<=0||item.liquidity==null||(item.volume??item.volume_24h)==null){result.missing++;continue}
        if(num(item.liquidity)<cfg.liquidity||num(item.volume??item.volume_24h)<cfg.volume)continue;
        tokens.set(address,{address,symbol,supply,creator:addr(item.creator),open:stamp(item.open_timestamp||item.creation_timestamp),
          score:num(item.price_change_percent),volume:num(item.volume??item.volume_24h)});
      }
      if(rank.length && !rank.some(x=>addr(x?.address))) fail('FORMAT');
    }
    if(result.missing && !tokens.size && result.missing===seen.size) fail('FORMAT');
    result.ranked=seen.size;
    // Limit cost before requesting charts. Newly moving tokens are considered first.
    const charts=[...tokens.values()].sort((a,b)=>b.score-a.score||b.volume-a.volume).slice(0,MAX_CHARTS);
    result.truncated=charts.length<tokens.size;
    for(const [i,token] of charts.entries()){
      await update('chart',i,charts.length);
      const {list}=await get('market/token_kline',{address:token.address,resolution:'15m',from:days.at(-1).start,to:at},2);
      if(!Array.isArray(list)||list.some(b=>(b?.chain&&String(b.chain).toLowerCase()!=='bsc')||
         (b?.token_address&&addr(b.token_address)!==token.address))) fail('FORMAT');
      if(!list.length)result.missing++;
      peaks(token,list,days,at,cfg);
      result.scanned++;
    }
    const needed=new Set();
    for(const day of days){
      day.coins.sort((a,b)=>b.x-a.x);
      if(day.coins.length>=2)for(const coin of day.coins)needed.add(coin.address);
    }
    const targets=[...needed].slice(0,MAX_TRADERS),holders=new Map();
    if(needed.size>targets.length) result.truncated=true;
    for(const [i,address] of targets.entries()){
      await update('traders',i,targets.length);
      const {list}=await get('market/token_top_traders',{address,limit:100,order_by:'profit',direction:'desc'},5);
      if(!Array.isArray(list)||list.length&&!list.some(r=>addr(r?.address??r?.wallet_address)))fail('FORMAT');
      holders.set(address,new Set(list.slice(0,100).map(t=>eligible(t,tokens.get(address))).filter(Boolean)));
    }

    const jobs=[],pairs=new Map();
    for(const day of days){
      const byWallet=new Map();
      for(const coin of day.coins){
        if(!holders.has(coin.address)&&day.coins.length>=2)day.omitted++;
        for(const wallet of holders.get(coin.address)||[]){
          if(!byWallet.has(wallet))byWallet.set(wallet,[]);
          byWallet.get(wallet).push(coin);
        }
      }
      for(const [wallet,coins] of [...byWallet].sort((a,b)=>b[1].length-a[1].length)){
        if(coins.length<2)continue;
        day.candidates++;
        const keys=coins.map(c=>wallet+'|'+c.address);
        if(pairs.size+keys.filter(k=>!pairs.has(k)).length>MAX_PAIRS){day.incomplete++;result.truncated=true;continue}
        for(const [i,k] of keys.entries())if(!pairs.has(k))pairs.set(k,{wallet,token:coins[i].address});
        jobs.push({day,wallet,coins,keys});
      }
    }
    let done=0;
    for(const pair of pairs.values()){
      let cursor='',complete=false;
      const visited=new Set(),activities=[];
      for(let i=0;i<MAX_PAGES;i++){
        await update('ledger',done,pairs.size);
        const data=await get('user/wallet_activity',{wallet_address:pair.wallet,token_address:pair.token,
          limit:50,...(cursor?{cursor}:{})},3);
        if(!Array.isArray(data.activities))fail('FORMAT');
        activities.push(...data.activities);
        cursor=String(data.next??'');
        if(!cursor||cursor==='0'){
          complete=data.has_more!==true;
          break;
        }
        if(visited.has(cursor)||cursor.length>2000||!data.activities.length)break;
        visited.add(cursor);
      }
      pair.activities=activities;pair.complete=complete;done++;
    }
    for(const {day,wallet,coins,keys} of jobs){
      ensure();
      const hits=[];
      let unresolved=false;
      for(const [i,k] of keys.entries()){
        const r=globalThis.BscLedger.ledger({...pairs.get(k),start:day.start,end:day.start+DAY,cutoff:at});
        if(!r.ok){unresolved=true;continue}
        if(r.hit)hits.push({address:coins[i].address,symbol:coins[i].symbol,cost:r.cost,realized:r.realized,
          roi:r.roi,buyAt:r.buyAt,sellAt:r.sellAt,estimated:!r.feeComplete||!!r.priceEstimated});
      }
      if(unresolved){day.incomplete++;continue}
      day.examined++;
      if(hits.length>=2)day.winners.push({address:wallet,profit:hits.reduce((v,h)=>v+h.realized,0),hits});
    }
    for(const day of days){
      day.winners.sort((a,b)=>b.hits.length-a.hits.length||b.profit-a.profit||a.address.localeCompare(b.address));
      delete day.start;
    }
    await update('done',1,1);
    return result;
  }
  globalThis.BscHunter=Object.freeze({config,scan});
})();
