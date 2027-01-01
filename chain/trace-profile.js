// Shared by the finder and its read-only worker. Keep X identity evidence
// separate from cost/profit evidence and never retain raw search results.
(()=>{
  'use strict';
  const build=Number(globalThis.chrome?.runtime?.getManifest?.().version.split('.').pop()||26);
  const addr=value=>typeof value==='string'&&/^0x[a-f0-9]{40}$/i.test(value)&&!/^0x0{40}$/i.test(value)?value.toLowerCase():'';
  const chainOf=value=>globalThis.MnEvmNetworks.normalize(value);
  const blank=()=>({name:'',handle:'',avatar:''});
  const named=p=>!!(p?.handle||p?.name);
  const complete=p=>!!(p?.handle&&p?.name&&p?.avatar);
  const user=value=>{
    if(typeof value!=='string')return '';
    const s=value.trim().replace(/^@/,'');
    return /^[A-Za-z0-9_]{1,15}$/.test(s)&&!/^(?:undefined|null)$/i.test(s)?s:'';
  };
  function validAvatar(handle,url){
    return !!user(handle)&&typeof url==='string'&&
      /^https:\/\/(?:(?:gmgn\.ai|gmgnstatic\.com)\/defi\/images\/twitter\/|pbs\.twimg\.com\/profile_images\/[0-9]{1,32}\/)[A-Za-z0-9_-]{1,160}\.(?:jpe?g|png|gif|webp)$/i.test(url);
  }
  function clean(p){
    const handle=user(p?.handle);
    const name=typeof p?.name==='string'?Array.from(p.name.replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'').trim()).slice(0,50).join(''):'';
    return {name,handle,avatar:validAvatar(handle,p?.avatar)?p.avatar:''};
  }
  // Fill a missing field only when both records explicitly identify the
  // same handle. A shared display name is never evidence of identity.
  function merge(a,b){
    if(a?.conflict||b?.conflict)return {conflict:true};
    if(!named(a))return b;
    if(!named(b))return a;
    if(!a.handle||!b.handle)return b.handle?b:a;
    if(a.handle.toLowerCase()!==b.handle.toLowerCase())return {conflict:true};
    return {handle:a.handle,name:a.name||b.name,avatar:a.avatar||b.avatar};
  }
  function read(row){
    return merge(clean({name:row.twitter_name,handle:row.twitter_username,avatar:row.twitter_avatar||row.avatar}),
      clean({name:row.profile_twitter_name,handle:row.profile_twitter_username,avatar:row.profile_twitter_avatar}));
  }
  function matches(row,chain,wallet,explicit){
    if(!row||typeof row!=='object'||!chain||!wallet)return false;
    const ids=[row.chain,row.chain_id,row.chainId].filter(v=>v!=null&&v!=='');
    const accounts=[row.address,row.wallet_address,row.wallet].filter(v=>v!=null&&v!=='');
    return (!explicit||ids.length>0)&&ids.every(v=>chainOf(v)===chain)&&
      accounts.length>0&&accounts.every(v=>addr(v)===wallet);
  }
  // A search can contain a token, several unrelated wallets and the same
  // address on other chains. Accept exactly one matching wallet only.
  function search(data,network,address){
    const chain=chainOf(network),wallet=addr(address);
    if(!chain||!wallet||!Array.isArray(data?.wallets))return {};
    const hits=data.wallets.filter(row=>matches(row,chain,wallet,true));
    if(hits.length!==1)return {};
    const p=read(hits[0]);
    return named(p)?p:{};
  }
  // Called before token leaderboard deduplication. A later buy/sell board
  // may supply an X account the profit board did not carry.
  function collect(candidate,row,network){
    const chain=chainOf(network);
    if(!matches(row,chain,addr(candidate?.address),false))return;
    const p=read(row);
    if(!named(p)&&!p.conflict)return;
    candidate.profiles??={};
    candidate.profiles[chain]=merge(candidate.profiles[chain],p);
  }

  // Session changes whenever the worker changes API configuration. The
  // page cache is bounded and never rewrites the scan or saved bookmarks.
  const cache=new Map(),pending=new Map();
  let session='',epoch=0;
  function reset(){
    epoch++;
    session='';
    cache.clear();
    pending.clear();
  }
  const cacheKey=(chain,address)=>session+'/'+chain+'/'+address;
  function cached(key){
    const hit=cache.get(key);
    if(!hit)return null;
    const age=Date.now()-hit.at;
    if(age>=0&&age<(named(hit.profile)?12*3600000:600000))return hit.profile;
    cache.delete(key);
    return null;
  }
  function scope(wallet,chains){
    const keys=[...new Set((Array.isArray(chains)?chains:[]).map(chainOf).filter(Boolean))];
    const first=wallet?.items?.find?.(i=>i&&!i.reason&&keys.includes(chainOf(i.k||'bsc')));
    if(first){
      const k=chainOf(first.k||'bsc');
      keys.splice(keys.indexOf(k),1);keys.unshift(k);
    }
    return keys;
  }
  function assemble(wallet,keys,includeCache){
    const address=addr(wallet?.address);
    if(!address||!keys.length)return blank();
    let result=blank();
    for(const chain of keys){
      const raw=wallet.profiles?.[chain];
      let p=raw?.conflict?{conflict:true}:clean(raw);
      const fresh=includeCache&&cached(cacheKey(chain,address));
      if(named(fresh)){
        // A fresh exact match can replace a stale account, but none of
        // the former account's name or photo may follow the new one.
        const same=fresh.handle&&fresh.handle.toLowerCase()===p.handle?.toLowerCase();
        if(same)p=merge(fresh,p);
        else if(fresh.handle||!p.handle)p=fresh;
      }
      result=merge(result,p);
    }
    // beta.8 snapshots stored only a flat profile. Never project such an
    // unscoped profile onto a different handle returned by search.
    if(!wallet.profiles&&!result.conflict&&!named(result))return clean(wallet);
    return result;
  }
  function identity(wallet,chains){
    const p=assemble(wallet,scope(wallet,chains),true);
    return p.conflict?blank():p;
  }
  const send=(op,payload)=>chrome.runtime.sendMessage({mnHunt:1,op,payload});
  async function resolve(wallet,chains){
    const keys=scope(wallet,chains),address=addr(wallet?.address);
    const answer=(status,weight=0,requests=0)=>({profile:identity(wallet,keys),status,weight,requests});
    if(!address||!keys.length)return answer('unavailable');
    const known=assemble(wallet,keys,false);
    if(complete(known))return answer('complete');
    let generation=epoch;
    try{
      const state=await send('state',{metaOnly:true});
      if(generation!==epoch)return answer('stale');
      const meta=state?.meta;
      if(session&&session!==meta?.session){reset();generation=epoch}
      if(!state?.ok||meta?.build!==build||!meta.session||!meta.configured||!meta.permission||meta.paused||meta.blocked||meta.retryAt>Date.now())
        return answer('unavailable');
      session=meta.session;
      const chain=keys[0],key=cacheKey(chain,address);
      if(cached(key))return answer(assemble(wallet,keys,true).conflict?'conflict':'cached');
      let request=pending.get(key);
      const shared=!!request;
      if(!request){
        request=send('profile.search',{chain,wallet:address,session}).finally(()=>{
          if(pending.get(key)===request)pending.delete(key);
        });
        pending.set(key,request);
      }
      const reply=await request;
      if(epoch!==generation||reply?.meta?.build!==build||reply.meta.session!==session)return answer('stale');
      const weight=shared?0:reply.weight||0,requests=shared?0:reply.requests||0;
      if(!reply.ok)return answer('unavailable',weight,requests);
      const profile=clean(reply.profile);
      cache.set(key,{profile,at:Date.now()});
      if(cache.size>256)cache.delete(cache.keys().next().value);
      const status=assemble(wallet,keys,true).conflict?'conflict':named(profile)?'found':'empty';
      return answer(status,weight,requests);
    }catch{return answer(epoch===generation?'unavailable':'stale')}
  }
  globalThis.MnTraceProfile=Object.freeze({collect,search,identity,resolve,reset,validAvatar});
})();
