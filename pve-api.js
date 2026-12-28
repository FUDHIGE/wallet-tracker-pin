// 只允许官网的两项查询。不能传任意路径、请求体或签名原文。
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
  function checkScope(row,w){
    const wrongNet=[row?.chain,row?.token?.chain].some(n=>n!=null&&n!==''&&Pv.network(n)!==w.net);
    const wrongWallet=[row?.wallet_address,row?.wallet].some(a=>typeof a==='string'&&a&&Pv.addr(w.net,a)!==w.address);
    if(wrongNet||wrongWallet)error('data','不支持的网络或地址');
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
  async function query(cred,w,cursor,activity,signal){
    if(!Pv.addr(w.net,w.address))error('data','不支持的网络或地址');
    if(!await permitted())error('auth','请在 API 管理中授权访问 GMGN API');
    const path='/v1/user/'+(activity?'wallet_activity':'wallet_holdings');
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
    let r,j;
    try{
      r=await fetch(url,{headers,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal});
      j=await r.json().catch(()=>null);
    }catch{error('offline','连接失败，请检查网络、IPv4 和 GMGN API 访问权限')}
    const tag=String(j?.error||'');
    if(r.status===429||j?.code===429||tag.includes('RATE_LIMIT')){
      const reset=Number(j?.reset_at||r.headers.get('X-RateLimit-Reset'))*1000;
      const fallback=(Number(r.headers.get('retry-after'))|| (tag.includes('BANNED')?300:10))*1000;
      error('limit','GMGN 限频，等待恢复', (reset>Date.now()?reset:Date.now()+fallback)+1000);
    }
    if([401,403].includes(r.status)||[401,403].includes(j?.code)||/SIGNATURE|API_KEY|UNAUTHORIZED|AUTH_FAILED/i.test(tag))
      error('auth','认证失败，请检查 GMGN API 凭证、访问权限、IP 白名单和系统时间');
    if(!r.ok||j?.code!==0||!j?.data)error('data','GMGN 查询失败（'+(Number(j?.code)||r.status)+'），请核对网络和账号权限');
    const data=j.data;
    checkScope(data,w);
    if(activity){
      if(!Array.isArray(data.activities))error('data','交易格式异常');
      const list=data.activities.filter(t=>['buy','sell'].includes(t?.event_type??t?.type)).sort((a,b)=>b.timestamp-a.timestamp);
      const t=list[0];
      if(t)checkScope(t,w);
      return t&&{id:t.tx_hash,ts:t.timestamp,usd:t.cost_usd,side:t.event_type??t.type,ca:t.token?.address,symbol:t.token?.symbol};
    }
    if(!Array.isArray(data.list))error('data','持仓格式异常');
    const items=data.list.flatMap(x=>{
      checkScope(x,w);
      const ca=Pv.addr(w.net,x?.token?.token_address||x?.token?.address);
      const qty=Pv.num(x?.balance);
      if(qty===0)return [];
      if(!ca||qty===null||qty<0)error('data','部分持仓无法识别，未覆盖上次快照');
      const transfer=Pv.num(x.history_total_transfer_ins)>0&&Pv.num(x.history_total_buys)===0&&
        !(Pv.num(x.history_bought_cost)>0)&&!(Pv.num(x.accu_cost)>0);
      const flagged=[x.is_airdrop,x.is_abnormal].some(v=>v===true||v===1||v==='1');
      return [{ca,qty,transfer,flagged,logo:Pv.clean(x.token.logo||x.token.logo_url||'',512),symbol:Pv.clean(x.token.symbol,22)||Pv.short(ca),usd:Pv.num(x.usd_value),...positionStats(x)}];
    });
    return {items,next:data.next?String(data.next):''};
  }
  function summarize(rows,w={}){
    const all=[...new Map(rows.map(x=>[x.ca,x])).values()].sort((a,b)=>(b.usd??-1)-(a.usd??-1));
    const list=[],muted=[];
    for(const item of all){
      const why=w.hiddenTokens?.includes(item.ca)?'手动隐藏':w.filter===false?'':item.flagged?'空投或异常':item.transfer?'仅转入':'';
      if(why)muted.push({...item,why});else list.push(item);
    }
    const total=k=>list.some(x=>x[k]==null)?null:list.reduce((n,x)=>n+x[k],0);
    const usd=total('usd'),profit=total('profit');
    const cost=list.every(x=>x.cost>0)?total('cost'):null;
    const pct=cost>0&&profit!=null?profit/cost*100:null;
    return {list,muted,usd,profit,pct:Number.isFinite(pct)?pct:null,at:Date.now()};
  }
  return {query,permitted,summarize};
})();
