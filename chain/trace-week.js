// The selected-token profit snapshot and the rolling wallet window have
// different time ranges. Never write live statistics into a scan or bookmark.
globalThis.MnTraceWeek=function(ctx){
 'use strict';
 const {hitChains,chainName}=ctx;
 const ttl=600000,build=Number(chrome.runtime.getManifest().version.split('.').pop());
 const details=new Map(),pending=new Map(),profits=new Map();
 const key=(chain,address)=>chain+':'+address.toLowerCase();
 const send=(op,payload)=>chrome.runtime.sendMessage({mnHunt:1,op,payload});
 const error=(code='stopped',message='配置已变更，请重新查询')=>({ok:false,code,error:message,weight:0});
 const fresh=(record,now)=>record&&now>=record.at&&now-record.at<ttl;
 // Up to 100 unique wallets on each of 100 selected leaderboards.
 const maxQuotes=10000;
 const cacheKey='mnTrace.walletWeek.1';
 let epoch=0,session='',sequence=0;
 function clear(){
   epoch++;session='';profits.clear();details.clear();pending.clear();
   try{sessionStorage.removeItem(cacheKey)}catch{}
 }
 // Short-lived, same tab only. The worker nonce rotates on a settings change.
 function persist(){
   if(!session)return;
   try{sessionStorage.setItem(cacheKey,JSON.stringify([session,[...profits].slice(-maxQuotes)]))}catch{}
 }
 async function status(){
   const mark=epoch;
   try{
     const r=await send('state',{metaOnly:true}),m=r?.meta;
     if(mark!==epoch)return error();
     if(!r?.ok||m?.build!==build||!m.session)return error('unavailable','请重新打开高手寻踪');
     if(!m.configured||!m.permission||m.paused)return error('auth','请检查 API 设置、权限和全局监测开关');
     if(session!==m.session){
       // Suspension rotates the request nonce. Keep this tab's public quotes:
       // account, permission and configuration changes invalidate the entire
       // tab cache separately, including when a reply is still in flight.
       session=m.session;
       pending.clear();
     }
     return {ok:true,session,mark};
   }catch{return error('unavailable','请重新打开高手寻踪')}
 }
 async function restore(){
   let saved;
   try{saved=JSON.parse(sessionStorage.getItem(cacheKey)||'null')}catch{}
   if(!Array.isArray(saved)||!Array.isArray(saved[1]))return;
   const env=await status();
   if(!env.ok||env.session!==saved[0]){
     try{sessionStorage.removeItem(cacheKey)}catch{}
     return;
   }
   const now=Date.now();
   for(const entry of saved[1]){
     if(!Array.isArray(entry))continue;
     const [id,v]=entry;
     if(typeof id==='string'&&Number.isFinite(v?.value)&&Number.isFinite(v.at)&&fresh(v,now))profits.set(id,{at:v.at,value:v.value,seq:0});
   }
 }
 async function query(env,op,payload){
   if(!env.ok)return env;
   if(epoch!==env.mark||session!==env.session)return error();
   try{
     const r=await send(op,{...payload,session:env.session});
     if(epoch!==env.mark||session!==env.session||r?.meta?.session!==session||r.meta.build!==build)return error();
     return r;
   }catch{return error('network','连接中断，请稍后重试')}
 }
 // Order requests at dispatch, not arrival. Late batches must never roll a
 // wallet back after a newer detail result, even within one clock tick.
 function storeQuote(id,value,at,seq){
   if(!Number.isFinite(value)||!Number.isFinite(at)||!fresh({at},Date.now()))return false;
   const prev=profits.get(id);
   if(prev&&(prev.seq>seq||prev.at>at))return false;
   profits.delete(id);profits.set(id,{value,at,seq});
   while(profits.size>maxQuotes)profits.delete(profits.keys().next().value);
   return true;
 }
 async function stats(address,chain,period,force=false){
   const id=key(chain,address)+':'+period,prev=details.get(id);
   if(!force&&fresh(prev,Date.now()))return {...prev,cached:true,weight:0,requests:0};
   const env=await status();
   if(!env.ok)return env;
   if(pending.has(id))return pending.get(id);
   const seq=++sequence;
   const task=query(env,'wallet.stats',{chain,period,wallet:address}).then(r=>{
     if(r.ok&&r.stats&&env.mark===epoch&&session===env.session){
       details.set(id,r);
       if(details.size>256)details.delete(details.keys().next().value);
       if(period==='7d'&&storeQuote(key(chain,address),r.stats.realized,r.at,seq)){
         persist();
         ctx.onProfit?.(address,chain);
       }
     }
     return r;
   }).finally(()=>{if(pending.get(id)===task)pending.delete(id)});
   pending.set(id,task);return task;
 }
 // Group each (chain, address) exactly once. Never use a chain with only
 // non-qualifying trades, or treat an absent chain as zero dollars.
 function snapshot(wallets,now=Date.now()){
   const byChain=new Map(),byAddress=new Map();
   let known=0,oldest=Infinity;
   for(const w of wallets){
     const chains=hitChains(w);
     let total=0,count=0,at=Infinity;
     for(const chain of chains){
       const v=profits.get(key(chain,w.address));
       if(fresh(v,now)){
         // Keep the active scan's hits when the same tab has run other searches.
         const id=key(chain,w.address);profits.delete(id);profits.set(id,v);
         count++;total+=v.value;at=Math.min(at,v.at);
       }else{
         if(!byChain.has(chain))byChain.set(chain,new Set());
         byChain.get(chain).add(w.address.toLowerCase());
       }
     }
     const ok=count>0&&count===chains.length&&Number.isFinite(total);
     if(ok){known++;oldest=Math.min(oldest,at)}
     byAddress.set(w.address,{chains,count,value:ok?Number(total.toPrecision(15)):null,at:ok?at:null});
   }
   const jobs=[];
   for(const [chain,set] of byChain){
     const list=[...set];
     for(let j=0;j<list.length;j+=100)jobs.push({chain,wallets:list.slice(j,j+100)});
   }
   return {known,oldest:known?oldest:null,jobs,byAddress};
 }
 function pause(ms,signal){
   return new Promise(resolve=>{
     function stop(){clearTimeout(timer);signal.removeEventListener('abort',stop);resolve()}
     const timer=setTimeout(stop,ms);
     signal.addEventListener('abort',stop,{once:true});
     if(signal.aborted)stop();
   });
 }
 async function batch(jobs,signal,progress){
   let weight=0,done=0,message='';
   const env=await status(),unsupported=new Set();
   if(!env.ok)return {weight,message:env.error};
   for(const job of jobs){
     if(signal.aborted||env.mark!==epoch)break;
     if(unsupported.has(job.chain)){done++;continue}
     // A stats drawer may have filled a queued wallet while another batch
     // was in flight, or during cooldown. Re-plan just before each dispatch.
     let seq;
     async function dispatch(){
       const chain=job.chain;
       const waiting=job.wallets.map(a=>pending.get(key(chain,a)+':7d')).filter(Boolean);
       if(waiting.length)await Promise.allSettled(waiting);
       if(signal.aborted||env.mark!==epoch||env.session!==session)return error();
       const now=Date.now();
       const wallets=job.wallets.filter(a=>!fresh(profits.get(key(chain,a)),now));
       if(!wallets.length)return {ok:true,profits:[],weight:0};
       seq=++sequence;
       return query(env,'wallet.profits',{chain,wallets});
     }
     let r=await dispatch();
     weight+=r.weight||0;
     // A short server cooldown is recoverable. Never replay permanent or long blocks.
     if(!r.ok&&r.code==='rate'&&!r.manual&&!signal.aborted&&env.mark===epoch){
       const ms=Math.max(2000,r.retryAt-Date.now()+20);
       if(ms<=60000){
         progress(done,jobs.length,weight,Math.ceil(ms/1000));
         await pause(ms,signal);
         if(signal.aborted||env.mark!==epoch)break;
         r=await dispatch();
         weight+=r.weight||0;
       }
     }
     if(signal.aborted||env.mark!==epoch)break;
     if(!r.ok){
       message=r.error||'部分数据未返回';
       if(r.code!=='unsupported')break;
       unsupported.add(job.chain);
     }else{
       for(const p of r.profits){
         storeQuote(key(job.chain,p.address),p.realized,r.at,seq);
       }
     }
     progress(++done,jobs.length,weight);
   }
   if(epoch===env.mark&&session===env.session)persist();
   if(unsupported.size&&!message.includes('限流'))message=[...unsupported].map(chainName).join(' / ')+' 暂不支持';
   return {weight,message};
 }
 return {stats,batch,clear,restore,snapshot,ttl};
};
