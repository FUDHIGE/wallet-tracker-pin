// Narrow, serializable snapshot used only for rows from the profit leaderboard.
// Bind omitted identifiers to the query and reject conflicting source identities.
(() => {
  'use strict';
  const ids={bsc:'bsc',56:'bsc',xlayer:'xlayer',196:'xlayer',ink:'ink',57073:'ink'};
  const chainOf=globalThis.MnEvmNetworks?.normalize||(x=>{
    const k=String(x).toLowerCase().replace(/[-_ ]/g,'');
    return Object.hasOwn(ids,k)?ids[k]:'';
  });
  const addr=x=>typeof x==='string'&&/^0x[0-9a-f]{40}$/i.test(x)&&!/^0x0{40}$/i.test(x)?x.toLowerCase():'';
  function agree(values,normalize){
    let first='';
    for(const value of values){
      if(value==null||value==='')continue;
      const id=normalize(value);
      if(!id||first&&first!==id)return null;
      first=id;
    }
    return first;
  }
  function pick(r,queryChain,queryToken){
    if(!r||typeof r!=='object'||Array.isArray(r))return null;
    const chain=agree([queryChain,r.chain,r.chain_id,r.chainId,r.token?.chain,r.token?.chain_id,r.token?.chainId],chainOf);
    const ca=agree([queryToken,r.token_address,r.token?.address,r.token?.token_address],addr);
    const wallet=agree([r.address,r.wallet,r.wallet_address],addr);
    if(!wallet||chain===null||ca===null||ca===wallet)return null;
    const proof={address:wallet};
    if(chain)proof.chain=chain;
    if(ca)proof.token_address=ca;
    for(const name of ['addr_type','buy_tx_count_cur','sell_tx_count_cur','transfer_in_count','history_transfer_in_amount','realized_profit']){
      const value=r[name];
      if(Number.isFinite(value)||typeof value==='string'&&value.length<=96&&/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d{1,3})?$/i.test(value)&&Number.isFinite(+value))
        proof[name]=value;
    }
    for(const name of ['transfer_in','is_suspicious'])if(typeof r[name]==='boolean')proof[name]=r[name];
    for(const name of ['tags','maker_token_tags']){
      const value=r[name];
      // Never truncate a list (the omitted portion could contain a risk flag).
      if(Array.isArray(value)&&value.length<=100&&value.every(x=>typeof x==='string'&&x.trim()&&x.length<=100))
        proof[name]=value.map(x=>x.trim());
    }
    const stamp=r.last_active_timestamp??r.last_active_at??r.last_active_time??r.last_transaction_timestamp??r.last_trade_timestamp;
    if((Number.isFinite(stamp)||typeof stamp==='string'&&/^\d{1,14}(?:\.\d{1,6})?$/.test(stamp))&&stamp>0&&stamp<1e14)
      proof.last_active_timestamp=+stamp;
    return proof;
  }
  // Match MnHuntDB.partition without exposing the API key in messages or storage.
  async function owner(key){
    if(!key)return '';
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('mn-hunt-v1\0'+key));
    return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');
  }
  globalThis.MnTraceEvidence=Object.freeze({pick,owner});
})();
