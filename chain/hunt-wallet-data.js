// Only return the numeric fields used by Wallet Finder. Never pass through
// identities, funding metadata, or response contents from other addresses.
(()=>{
  'use strict';
  const invalid=()=>{throw MnHuntApi.fail('invalid')};
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const present=x=>x!=null&&x!=='';
  const addr=x=>typeof x==='string'&&/^0x[0-9a-f]{40}$/i.test(x)&&!/^0x0{40}$/i.test(x)?x.toLowerCase():'';
  const identities=row=>[row.wallet_address,row.wallet,row.address].filter(present).map(addr);
  const metric=x=>{
    if(Number.isFinite(x))return x;
    if(typeof x!=='string'||x.length>96||!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d{1,3})?$/i.test(x))return null;
    const n=Number(x);
    if(!Number.isFinite(n)||(!n&&/[1-9]/.test(x.split(/[eE]/)[0])))return null;
    return n;
  };
  const matches=(row,chain,period)=>
    [row.chain,row.chain_id,row.chainId].every(k=>!present(k)||MnEvmNetworks.normalize(k)===chain)&&
    (!present(row.period)||typeof row.period==='string'&&row.period.toLowerCase()===period);
  function stats(data,chain,wallet,period){
    const address=addr(wallet);
    if(!address||!object(data))invalid();
    const pnl=data.pnl_stat;
    for(const part of [data,pnl,data.common]){
      if(part!=null&&(!object(part)||!matches(part,chain,period)||identities(part).some(id=>id!==address)))invalid();
    }
    // Two documented shapes, including nested pnl_stat. Reject conflicting
    // aliases field-by-field without losing unrelated valid measurements.
    function read(...names){
      const values=names.flatMap(name=>[data[name],pnl?.[name]]).filter(present).map(metric);
      return values.length&&values.every(n=>n===values[0])?values[0]:null;
    }
    const count=(...names)=>{
      const n=read(...names);
      return Number.isSafeInteger(n)&&n>=0?n:null;
    };
    const win=read('winrate'),hold=read('avg_holding_period');
    const tokenCount=count('token_num');
    const bins=['pnl_lt_nd5_num','pnl_nd5_0x_num','pnl_0x_2x_num','pnl_2x_5x_num','pnl_gt_5x_num'].map(k=>count(k));
    const result={
      realized:read('realized_profit'),unrealized:read('unrealized_profit'),
      winrate:win!==null&&win>=0&&win<=1?win:null,tokenCount,
      buy:count('buy','buy_count'),sell:count('sell','sell_count'),
      holdSeconds:hold!==null&&hold>=0?hold:null,
      roi:read('realized_profit_pnl')??read('pnl'),
      bins:bins.includes(null)?null:bins
    };
    if(Object.values(result).every(x=>x===null))invalid();
    return result;
  }
  function profits(data,chain,wallets){
    const list=Array.isArray(data)?data:data?.list;
    if(!Array.isArray(list)||!Array.isArray(data)&&!matches(data,chain,'7d'))invalid();
    const requested=new Set(wallets),byWallet=new Map();
    for(const row of list){
      if(!object(row))continue;
      const ids=identities(row);
      // A partial, reordered or duplicate batch must never shift the remaining
      // values onto the wrong wallets. Keep even a valid zero, but no guesses.
      for(const address of new Set(ids)){
        if(!requested.has(address))continue;
        const valid=!byWallet.has(address)&&ids.every(id=>id===address)&&matches(row,chain,'7d');
        byWallet.set(address,valid?metric(row.realized_profit):null);
      }
    }
    const result=[];
    for(const [address,realized] of byWallet)if(realized!==null)result.push({address,realized});
    return result;
  }
  globalThis.MnHuntWalletData=Object.freeze({addr,stats,profits});
})();
