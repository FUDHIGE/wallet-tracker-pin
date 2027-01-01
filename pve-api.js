// 只允许固定的官方只读接口。不能传任意路径、请求体或签名原文。
const PveAPI=(()=>{
  const origin='https://openapi.gmgn.ai', enc=new TextEncoder();
  const permitted=()=>chrome.permissions.contains({origins:[origin+'/*']});
  const error=(kind,message,until)=>{throw Object.assign(new Error(message),{kind,public:true,until})};
  const count=value=>{
    const n=Pv.num(value);
    return Number.isSafeInteger(n)&&n>=0?n:null;
  };
  // A single EVM address can be watched on several networks. If GMGN
  // identifies a different wallet or chain, keep the previous snapshot.
  function checkScope(row,w,top=false){
    const wrongNet=[row,row?.token].some(part=>[part?.chain,part?.chain_id,part?.chainId]
      .some(n=>n!=null&&n!==''&&Pv.network(n)!==w.net));
    const wrongWallet=[row?.wallet_address,row?.wallet,top?row?.address:null]
      .some(a=>typeof a==='string'&&a&&Pv.addr(w.net,a)!==w.address);
    if(wrongNet||wrongWallet)error('data','不支持的网络或地址');
  }
  function contract(row,w){
    const fields=[row?.token?.token_address,row?.token?.address,row?.token_address].filter(a=>a!=null&&a!=='');
    const ca=Pv.addr(w.net,fields[0]);
    if(fields.some(a=>Pv.addr(w.net,a)!==ca))error('data','代币地址不正确');
    return ca;
  }
  function unwrap(r,response,w){
    let j=response;
    for(let depth=0;depth<3;depth++){
      const tag=String(j?.error?.code||j?.error||'');
      const code=Number(j?.code);
      if(r.status===429||code===429||tag.includes('RATE_LIMIT')){
        const n=Number(j?.reset_at||r.headers.get('X-RateLimit-Reset'));
        const reset=n<1e9?Date.now()+n*1000:n<1e11?n*1000:n;
        const fallback=(Number(r.headers.get('retry-after'))|| (tag.includes('BANNED')?300:10))*1000;
        error('limit','GMGN 限频，等待恢复', (reset>Date.now()?reset:Date.now()+fallback)+1000);
      }
      if(/UNSUPPORTED_CHAIN|CHAIN_NOT_SUPPORT|CHAIN_UNSUPPORTED/i.test(tag))error('data','不支持的网络或地址');
      if([401,403].includes(r.status)||[401,403].includes(code)||/SIGNATURE|API_KEY|UNAUTHORIZED|AUTH_FAILED/i.test(tag))
        error('auth','认证失败，请检查 GMGN API 凭证、访问权限、IP 白名单和系统时间');
      if(!r.ok||!(j?.code===0||j?.code==='0')||!j.data||typeof j.data!=='object'||Array.isArray(j.data))
        error('data','GMGN 查询失败（'+(code||r.status)+'），请核对网络和账号权限');
      j=j.data;
      checkScope(j,w,true);
      if(j.code===undefined)return j;
    }
    error('data','GMGN 查询失败');
  }
  function positionStats(x){
    const timestamp=Pv.num(x.start_holding_at);
    const ms=timestamp<1e11?timestamp*1000:timestamp;
    const opened=ms>0&&ms<=Date.now()+60000?ms:null;
    const cost=Pv.num(x.history_bought_cost);
    const realized=Pv.num(x.realized_profit),floating=Pv.num(x.unrealized_profit);
    const profit=Pv.num(x.total_profit)??(realized!=null&&floating!=null?realized+floating:null);
    // GMGN 返回的是比值。只有累计买入成本才可用于补算总收益率。
    const ratio=Pv.num(x.total_profit_pnl)??(cost>0&&profit!=null?profit/cost:null);
    const pct=ratio!=null&&Number.isFinite(ratio*100)?ratio*100:null;
    return {opened,cost,profit:Number.isFinite(profit)?profit:null,pct,
      buys:count(x.history_total_buys),sells:count(x.history_total_sells),
      ins:count(x.history_total_transfer_ins),outs:count(x.history_total_transfer_outs)};
  }
  // Reserve in the same rolling budget as Wallet Finder. Waiting may cross
  // a user edit or a lock, so check the binding again before sending.
  const costs={wallet_holdings:2,wallet_activity:3};
  async function reserve(rate,route,signal){
    const charge=costs[route];
    try{await MnReadQuota.take(rate,charge,signal,true)}
    catch(e){
      if(e.code==='RATE')error('limit','GMGN 限频，等待恢复',e.until);
      if(e.code==='PLAN')error('data','当前 API 额度不足，请检查套餐');
      error('data','持仓查询已中止，请稍后重试');
    }
    return charge;
  }
  async function observe(headers,route,weight){
    const limit=Number(headers.get('x-ratelimit-limit')),left=headers.get('x-ratelimit-remaining');
    const cost=Number(headers.get('x-ratelimit-weight')||headers.get('x-request-weight'));
    if(limit>0||left!=null)await MnReadQuota.observe(limit,left==null?null:Number(left));
    if(Number.isSafeInteger(cost)&&cost>weight){
      if(cost<=50)costs[route]=cost;
      await MnReadQuota.block(Date.now()+1000);
    }
  }
  async function query(cred,w,cursor,activity,signal,rate=0){
    // Holdings require a signature. The optional activity check may only
    // run with the same unlocked credential, never from a saved API key alone.
    if(!cred?.key||!cred.alg||typeof cred.api!=='string'||!cred.api.trim())error('auth','请先连接并解锁持仓签名');
    if(!Pv.addr(w.net,w.address))error('data','不支持的网络或地址');
    if(!await permitted())error('auth','请在 API 管理中授权访问 GMGN API');
    const route=activity?'wallet_activity':'wallet_holdings',path='/v1/user/'+route;
    const weight=rate?await reserve(rate,route,signal):0;
    if(signal?.aborted)error('data','持仓查询已中止，请稍后重试');
    const query={chain:w.net,wallet_address:w.address,limit:activity?20:50,
      timestamp:Math.floor(Date.now()/1000),client_id:crypto.randomUUID()};
    if(!activity)Object.assign(query,{hide_closed:true,hide_airdrop:w.filter!==false,hide_abnormal:w.filter!==false,order_by:'usd_value',direction:'desc'});
    if(cursor)query.cursor=cursor;
    const headers={'X-APIKEY':cred.api,'Content-Type':'application/json'};
    if(!activity){
      const qs=Object.keys(query).sort().map(k=>k+'='+encodeURIComponent(query[k])).join('&');
      const msg=path+':'+qs+'::'+query.timestamp;
      headers['X-Signature']=PveVault.b64(await crypto.subtle.sign(cred.alg,cred.key,enc.encode(msg)));
    }
    const url=origin+path+'?'+new URLSearchParams(query);
    if(cred.shared){
      const cfg=await MnTraceSettings.read();
      if(cfg?.apiKey!==cred.api)error('auth','共用 Key 已变更，请重新匹配持仓签名');
      if(MnTraceSettings.plans[cfg.plan]!==rate)error('data','API 套餐已变更，请稍后重试');
    }
    if(signal?.aborted||globalThis.WtpAccess?.open===false)error('data','持仓查询已中止，请稍后重试');
    let r,j;
    try{
      r=await fetch(url,{headers,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal});
      if(rate)await observe(r.headers,route,weight).catch(()=>{});
      const body=await r.text();
      if(body.length>12582912||cred.api.length>=8&&body.includes(cred.api))error('data','GMGN 返回数据异常');
      try{
        j=JSON.parse(body,(k,v)=>{
          if(typeof v==='string'&&(v===cred.api||cred.api.length>=8&&v.includes(cred.api)))error('data','GMGN 返回数据异常');
          return v;
        });
      }catch(e){if(e.public)throw e;j=null}
    }catch(e){if(e.public)throw e;error('offline','连接失败，请检查网络、IPv4 和 GMGN API 访问权限')}
    if(signal?.aborted||globalThis.WtpAccess?.open===false)error('data','持仓查询已中止，请稍后重试');
    let data;
    try{data=unwrap(r,j,w)}
    catch(e){
      if(rate&&e.kind==='limit')await MnReadQuota.block(e.until).catch(()=>{});
      throw e;
    }
    if(activity){
      if(!Array.isArray(data.activities))error('data','交易格式异常');
      const seconds=n=>Number(n)>1e11?Number(n)/1000:Number(n);
      const list=data.activities.slice(0,query.limit).filter(t=>['buy','sell'].includes(t?.event_type??t?.type));
      for(const t of list)checkScope(t,w);
      const t=list.sort((a,b)=>(seconds(b.timestamp)||0)-(seconds(a.timestamp)||0))[0];
      return t&&{id:t.tx_hash,ts:seconds(t.timestamp),usd:t.cost_usd,side:t.event_type??t.type,ca:contract(t,w),symbol:t.token?.symbol};
    }
    if(!Array.isArray(data.list))error('data','持仓格式异常');
    const items=data.list.flatMap(x=>{
      checkScope(x,w);
      const ca=contract(x,w);
      const qty=Pv.num(x?.balance);
      if(qty===0)return [];
      if(!ca||qty===null||qty<0)error('data','部分持仓无法识别，未覆盖上次快照');
      const transfer=Pv.num(x.history_total_transfer_ins)>0&&Pv.num(x.history_total_buys)===0&&
        !(Pv.num(x.history_bought_cost)>0)&&!(Pv.num(x.accu_cost)>0);
      const flagged=[x.is_airdrop,x.is_abnormal].some(v=>v===true||v===1||v==='1');
      return [{ca,qty,transfer,flagged,logo:Pv.clean(x.token?.logo||x.token?.logo_url||'',512),symbol:Pv.clean(x.token?.symbol,22)||Pv.short(ca),usd:Pv.num(x.usd_value),...positionStats(x)}];
    });
    const next=data.next||data.next_cursor||'';
    if(data.has_more===true&&!next)error('data','持仓分页异常或超过 100 页');
    return {items,next:String(next)};
  }
  function summarize(rows,w={}){
    const all=[...new Map(rows.map(x=>[x.ca,x])).values()].sort((a,b)=>(b.usd??-1)-(a.usd??-1));
    const list=[],muted=[];
    for(const item of all){
      const why=w.hiddenTokens?.includes(item.ca)?'手动隐藏':w.filter===false?'':item.flagged?'空投或异常':item.transfer?'仅转入':'';
      if(why)muted.push({...item,why});else list.push(item);
    }
    const total=k=>!list.length||list.some(x=>x[k]==null)?null:list.reduce((n,x)=>n+x[k],0);
    const usd=total('usd'),profit=total('profit');
    const cost=list.every(x=>x.cost>0)?total('cost'):null;
    const pct=cost>0&&profit!=null?profit/cost*100:null;
    return {list,muted,usd,profit,pct:Number.isFinite(pct)?pct:null,at:Date.now()};
  }
  return {query,permitted,summarize};
})();
