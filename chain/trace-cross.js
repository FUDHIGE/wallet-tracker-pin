// EVM profit-board intersection. Never call the trade-history or price scanner.
// Keep a separate checkpoint and a pointer to the last completed good scan.
(function(host){
 'use strict';
 const meta=t=>host.MnTraceBrand?.meta(t)||{};
 const NET=host.MnEvmNetworks;
 const maxCoins=100,maxRateRetries=2;
 const fail=code=>{throw Object.assign(new Error(code),{code})};
 const address=x=>typeof x==='string'&&/^0x[0-9a-f]{40}$/i.test(x)&&!/^0x0{40}$/i.test(x)?x.toLowerCase():'';
 const text=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,48):'';
 const number=x=>(typeof x==='number'||typeof x==='string'&&x.length<97&&/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d{1,3})?$/i.test(x))&&Number.isFinite(+x)?+x:null;
 const safe=n=>Number.isFinite(n)?n:null;
 const key=t=>t.k+':'+t.ca;
 const completed=t=>t.status==='ok'||t.status==='empty';
 const names={quota:'套餐或额度不足',auth:'请检查 API Key、IP 或接口权限',unsupported:'该网络暂不支持此接口',network:'连接中断',timeout:'请求超时',rate:'触发限流，稍后可重试',invalid:'榜单格式或归属异常',api:'读取榜单失败'};
 function configFor(c){
   if(!c||!Array.isArray(c.networks)||!c.networks.length||!c.networks.every(k=>NET.has(k))||
      !['auto','custom'].includes(c.mode))fail('CONFIG');
   const networks=[...new Set(c.networks)],perChain=number(c.perChain??6);
   if(!Number.isInteger(perChain)||perChain<1||perChain>10)fail('CONFIG');
   const coins=new Map();
   if(c.mode==='custom'){
     if(!Array.isArray(c.coins))fail('CONFIG');
     for(const t of c.coins){
       const k=t?.k??(networks.length===1?networks[0]:null),ca=address(t?.ca);
       if(!ca||!networks.includes(k))fail('CONFIG');
       const entry={k,ca,symbol:text(t.symbol||t.label),...meta(t)};
       if(!coins.has(key(entry)))coins.set(key(entry),entry);
     }
     if(coins.size<2||coins.size>maxCoins)fail('CONFIG');
   }
   return {mode:c.mode,networks,perChain,coins:[...coins.values()]};
 }
 function token(x){
   return {...x,status:'pending',rows:[],at:null};
 }
 function sameAsset(r,k,ca){
   return r&&typeof r==='object'&&!Array.isArray(r)&&
    [r.chain,r.chain_id,r.chainId,r.token?.chain,r.token?.chain_id,r.token?.chainId].every(x=>x==null||x===''||NET.normalize(x)===k)&&
    [r.token_address,r.token?.token_address,r.token?.address].every(x=>x==null||x===''||address(x)===ca);
 }
 function array(o,name){
   const list=Array.isArray(o)?o:o?.[name];
   if(!Array.isArray(list))fail('invalid');
   return list;
 }
 function ranked(data,k,n){
   const list=array(data,'rank');
   const map=new Map();
   for(const r of list){
     const ca=address(r?.address??r?.token_address??r?.token?.address);
     if(!ca||!sameAsset(r,k,ca))continue;
     const t=r.token||r,volume=number(r.volume??t.volume);
     if(map.has(ca)&&!(volume>map.get(ca).volume))continue;
     const created=number(t.creation_timestamp??r.creation_timestamp??t.created_at);
     const creator=address(r.creator)||address(r.dev?.creator_address)||address(t.creator)||address(t.dev?.creator_address);
     map.set(ca,token({k,ca,volume,symbol:text(t.symbol||r.symbol),creator,
       created:created>0&&created<1e14?Math.floor(created<1e11?created*1000:created):null}));
   }
   if(list.length&&!map.size)fail('invalid');
   return [...map.values()].sort((a,b)=>(b.volume??-1)-(a.volume??-1)).slice(0,n);
 }
 // Only explicit wallet/behavior tags count. dex_bot describes a trading
 // tool, and names, trade counts, sniper and bundler tags are not evidence.
 const botTags=new Set(['bot','bot_degen','mev_bot','sandwich_bot','机器人']);
 const taggedBot=r=>[r?.tags,r?.maker_token_tags].some(tags=>Array.isArray(tags)&&
   tags.some(v=>typeof v==='string'&&v.length<=100&&botTags.has(v.trim().toLowerCase().replace(/[ -]+/g,'_'))));
 function board(data,t,at){
   const raw=array(data,'list');
   if(raw.length>100)fail('invalid');
   const byAddress=new Map(),pools=new Set();
   let valid=0;
   for(const [i,r] of raw.entries()){
     if(!sameAsset(r,t.k,t.ca))continue;
     const a=address(r.address??r.wallet_address??r.wallet);
     if(!a||![r.wallet,r.wallet_address,r.address].every(x=>x==null||x===''||address(x)===a))continue;
     valid++;
     if(a===t.ca||number(r.addr_type)===2||r.is_pool===true||r.is_liquidity_pool===true){
       pools.add(a);byAddress.delete(a);continue;
     }
     if(pools.has(a))continue;
     const prior=byAddress.get(a);
     const proof=host.MnTraceEvidence.pick(r,t.k,t.ca);
     if(prior){
       // Keep the original rank and economic row, but a later entry may
       // fill in X metadata. A conflict must not become review evidence.
       // Preserve a confirmed tag even if the duplicate invalidates proof.
       if(taggedBot(r))prior.botTagged=true;
       if(JSON.stringify(proof)!==JSON.stringify(prior.proof))prior.proof=null;
       host.MnTraceProfile?.collect(prior,r,t.k);
       continue;
     }
     const profit=number(r.profit),realized=number(r.realized_profit),unrealized=number(r.unrealized_profit);
     const cost=number(r.total_cost),change=number(r.profit_change);
     const multiple=change!==null?safe(1+change):profit!==null&&cost>0?safe(1+profit/cost):null;
     const row={address:a,rank:i+1,profit,realized,unrealized,cost:cost>0?cost:null,change,multiple,at,proof};
     if(taggedBot(r))row.botTagged=true;
     host.MnTraceProfile?.collect(row,r,t.k);
     byAddress.set(a,row);
   }
   if(raw.length&&!valid)fail('invalid');
   return {rows:[...byAddress.values()],rawCount:raw.length};
 }

 // Separate board records keep each checkpoint proportional to one response.
 // Writes of results, budget and progress share a transaction. A superseded
 // run is discarded only once neither the live nor the success slot uses it.
 let connection=null;
 function open(){
   if(!connection)connection=new Promise((resolve,reject)=>{
     const req=indexedDB.open('mn-trace-cross-v1',1);
     req.onupgradeneeded=()=>req.result.createObjectStore('boards');
     req.onblocked=req.onerror=()=>reject(Error());
     req.onsuccess=()=>{
       const db=req.result;
       db.onversionchange=()=>{db.close();connection=null};
       db.onclose=()=>{connection=null};
       resolve(db);
     };
   }).catch(()=>{connection=null;fail('STORAGE')});
   return connection;
 }
 const boardKey=(s,t)=>s.id+'/'+key(t);
 const read=(slot='latest')=>load(slot,true);
 async function load(slot,includeBoards){
   if(!['latest','success'].includes(slot))fail('CONFIG');
   const db=await open();
   try{
     return await new Promise((resolve,reject)=>{
       const tx=db.transaction('boards'),os=tx.objectStore('boards'),req=os.get(slot);
       let out=null;
       tx.onabort=()=>reject(Error());
       tx.oncomplete=()=>resolve(out);
       req.onsuccess=()=>{
         out=req.result??null;
         if(!out)return;
         if(out.schema!==1||!out.rev||!Array.isArray(out.tokens)||!Array.isArray(out.ranks)){tx.abort();return}
         // A fresh scan only needs the previous revision for the write guard.
         if(!includeBoards)return;
         for(const t of out.tokens){
           t.rows=[];
           if(t.status==='ok'){
             const r=os.get(boardKey(out,t));
             r.onsuccess=()=>{
               if(!Array.isArray(r.result)){tx.abort();return}
               t.rows=r.result;
             };
           }
         }
       };
     });
   }catch{fail('STORAGE')}
 }
 async function save(s,previous,changed){
   const db=await open();
   const head={...s,tokens:s.tokens.map(({rows,...t})=>t)};
   const good=s.phase==='done'&&!s.partial&&s.tokens.some(t=>t.status==='ok');
   try{
     await new Promise((resolve,reject)=>{
       const tx=db.transaction('boards','readwrite'),os=tx.objectStore('boards');
       let stale=false;
       tx.onabort=()=>reject(Error(stale?'STALE':'STORAGE'));
       tx.oncomplete=()=>resolve();
       const latest=os.get('latest'),success=os.get('success');
       success.onsuccess=()=>{
         if((latest.result?.rev??null)!==previous){stale=true;tx.abort();return}
         const keep=new Set([s.id,good?s.id:success.result?.id]);
         for(const old of [latest.result,success.result]){
           if(old&&!keep.has(old.id))for(const t of old.tokens)os.delete(boardKey(old,t));
         }
         if(changed?.status==='ok')os.put(changed.rows,boardKey(s,changed));
         os.put(head,'latest');
         if(good)os.put(head,'success');
       };
     });
   }catch(e){fail(e.message==='STALE'?'STALE':'STORAGE')}
 }
 function report(s,budget,stage,found){
   const all=[...s.ranks,...s.tokens],finished=all.filter(t=>t.status!=='pending');
   const failures=all.filter(t=>t.status==='error').map(t=>({k:t.k,ca:t.ca||'',symbol:t.symbol||'',code:t.code,reason:t.reason}));
   const empty=s.tokens.filter(t=>t.status==='empty').length;
   return {...s,stage,at:Date.now(),spent:budget.weight,requests:budget.requests,retryAt:budget.retryAt||0,
     done:finished.length,total:all.length+s.ranks.filter(r=>r.status==='pending').length*s.config.perChain,
     failures,partial:!!failures.length||finished.length<all.length,empty,found};
 }
 function retryable(t){return !completed(t)}
 async function run({config,apiKey,plan,signal=new AbortController().signal,onProgress=()=>{},resume=null,expected}){
   const settings=host.MnTraceSettings;
   if(!settings.validKey(apiKey))fail('KEY');
   const tier=Object.keys(settings.plans).find(p=>p.toLowerCase()===String(plan).toLowerCase());
   if(!tier)fail('CONFIG');
   if(signal.aborted)fail('CANCEL');
   const prior=await load('latest',!!resume),owner=await host.MnTraceEvidence.owner(apiKey);
   if(expected!==undefined&&(prior?.rev??null)!==expected)fail('STALE');
   let s;
   if(resume){
     if(!prior||prior.rev!==resume.rev||prior.proofOwner!==owner)fail('STALE');
     if(!prior.partial)return prior;
     s=prior;
     for(const t of [...s.ranks,...s.tokens])if(retryable(t)){
       t.status='pending';delete t.code;delete t.reason;
     }
   }else{
     const c=configFor(config);
     if(apiKey.length>=8&&c.coins.some(t=>t.symbol.includes(apiKey)))fail('CONFIG');
     s={schema:1,id:crypto.randomUUID(),proofOwner:owner,config:c,startedAt:Date.now(),requests:0,spent:0,
       ranks:c.mode==='auto'?c.networks.map(k=>({k,status:'pending'})):[],tokens:c.coins.map(token)};
   }
   s.plan=tier;
   let previous=prior?.rev??null;
   const seen=new Set();
   for(const t of s.tokens)for(const row of t.rows)seen.add(row.address);
   const budget={requests:s.requests,weight:s.spent,costs:{},retryAt:s.retryAt||0};
   const send=host.MnHuntApi.client({cfg:{apiKey,plan:tier},budget,signal,now:Date.now,rank:()=>{},
     check:async()=>{if(signal.aborted)fail('stopped')}});
   async function request(route,params){
     // Queue waits do not consume a retry. Persist any actual rejection
     // before sleeping so closing the tab keeps both cost and cooldown.
     let retries=0;
     for(;;){
       const before=budget.requests;
       try{return await send(route,params)}
       catch(e){
         if(e.code!=='rate'||e.manual||signal.aborted)throw e;
         const rejected=budget.requests!==before;
         if(rejected){
           if(retries>=maxRateRetries)throw e;
           budget.retryAt=Math.max(budget.retryAt||0,Date.now()+2000*2**retries);
           retries++;
         }
         const until=budget.retryAt;
         if(!Number.isFinite(until)||until<=0)throw e;
         if(rejected){
           const seconds=Math.ceil((until-Date.now())/1000);
           await checkpoint('触发限流，等待 '+seconds+' 秒后重试 '+retries+'/'+maxRateRetries);
         }else if(until-Date.now()>1500)notify(report(s,budget,'按套餐排队，等待额度恢复',seen.size));
         await new Promise(resolve=>{
           function wake(){clearTimeout(timer);signal.removeEventListener('abort',wake);resolve()}
           const timer=setTimeout(wake,Math.max(10,until-Date.now()+5));
           signal.addEventListener('abort',wake,{once:true});
           if(signal.aborted)wake();
         });
         if(signal.aborted)fail('stopped');
       }
     }
   }
   function notify(snap){
     onProgress({...snap,tokens:snap.tokens.map(t=>({...t})),ranks:snap.ranks.map(t=>({...t}))});
   }
   async function checkpoint(stage,changed){
     if(changed?.status==='ok'&&changed.rows)for(const row of changed.rows)seen.add(row.address);
     const snap=report(s,budget,stage,seen.size);
     snap.rev=crypto.randomUUID();
     await save(snap,previous,changed);
     previous=snap.rev;
     s=snap;
     // Avoid sharing mutable progress headers with previously delivered events.
     notify(s);
   }
   function nextStage(){
     const r=s.ranks.find(t=>t.status==='pending');
     if(r){s.phase='rank';return '读取 '+NET.labels[r.k]+' 24h 成交榜'}
     const t=s.tokens.find(t=>t.status==='pending');
     if(t){s.phase='leaders';return '读取 '+NET.labels[t.k]+' '+(t.symbol||t.ca.slice(0,6)+'…'+t.ca.slice(-4))+' 盈利榜'}
     return '';
   }
   let stage=nextStage();
   await checkpoint(stage);
   for(;;){
     const rank=s.ranks.find(t=>t.status==='pending');
     const target=rank||s.tokens.find(t=>t.status==='pending');
     if(!target||signal.aborted)break;
     const k=target.k;
     let stop=false;
     try{
       if(rank){
         const data=await request('market/rank',{chain:k,interval:'24h',order_by:'volume',direction:'desc',limit:30});
         if(signal.aborted)break;
         const batch=ranked(data,k,s.config.perChain);
         rank.status=batch.length?'ok':'empty';rank.at=Date.now();rank.count=batch.length;
         s.tokens.push(...batch);
         s.tokens.sort((a,b)=>s.config.networks.indexOf(a.k)-s.config.networks.indexOf(b.k));
       }else{
         const data=await request('market/token_top_traders',{chain:k,address:target.ca,order_by:'profit',direction:'desc',limit:100});
         if(signal.aborted)break;
         const at=Date.now(),out=board(data,target,at);
         Object.assign(target,out,{status:out.rawCount?'ok':'empty',at});
       }
     }catch(e){
       if(signal.aborted||e.code==='stopped')break;
       if(e.code==='STALE'||e.code==='STORAGE')throw e;
       const code=Object.hasOwn(names,e.code)?e.code:'api';
       Object.assign(target,{status:'error',code,reason:names[code],at:Date.now()});
       stop=['auth','quota','rate'].includes(code);
     }
     stage=nextStage();
     if(!stage||stop){
       s.phase=stage?'stopped':'done';
       await checkpoint(stop?target.reason:s.failures.length||target.status==='error'?'已查完 · 有失败项':'已查完',target);
       return s;
     }
     await checkpoint(stage,target);
   }
   s.phase='stopped';
   await checkpoint('已停止 · 保留已获取榜单');
   return s;
 }
 let busy=false;
 async function scan(opts){
   if(busy)fail('BUSY');
   busy=true;
   try{
     if(!host.navigator?.locks?.request)return await run(opts);
     return await host.navigator.locks.request('mn-trace-cross-scan',{ifAvailable:true},lock=>{
       if(!lock)fail('BUSY');
       return run(opts);
     });
   }finally{busy=false}
 }

 const missingVerdict={pending:'未查询',error:'读取失败',empty:'空榜',missing:'未上榜'};
 const selectedKeys=selected=>selected==null?null:new Set(Array.from(selected,v=>typeof v==='string'?v.toLowerCase():key(v).toLowerCase()));
 function botAddresses(s,{selected}={}){
   const chosen=selectedKeys(selected),seen=chosen?new Set():null,bots=new Set();
   // A wallet matched on one board stays excluded across this snapshot,
   // even when that coin is unprofitable or removed from the view. Count
   // only addresses actually present on at least one selected board.
   for(const t of s?.tokens||[]){
     if(t.status!=='ok')continue;
     const include=chosen?.has(key(t));
     for(const row of t.rows){
       const a=address(row.address);
       if(!a)continue;
       if(include)seen.add(a);
       const p=row.proof;
       if(row.botTagged===true||taggedBot(p)&&address(p.address)===a&&sameAsset(p,t.k,t.ca))bots.add(a);
     }
   }
   if(seen)for(const a of bots)if(!seen.has(a))bots.delete(a);
   return bots;
 }
 function compute(s,filters={}){
   if(!s?.tokens?.length)return [];
   const chosen=selectedKeys(filters.selected);
   const tokens=s.tokens.filter(t=>!chosen||chosen.has(key(t)));
   const minHits=number(filters.minHits??2),profit=number(filters.profit??0),multiple=number(filters.multiple??0);
   if(!Number.isInteger(minHits)||minHits<2||minHits>tokens.length||!(profit>=0)||profit===null||multiple===null||multiple<0)return [];
   const filter={play:'repeat',minHits,profit,multiple};
   const map=new Map(),bots=botAddresses(s);
   const assets=tokens.map(t=>({k:t.k,ca:t.ca,symbol:t.symbol,...meta(t)}));
   for(const [index,t] of tokens.entries()){
     if(t.status!=='ok')continue;
     for(const row of t.rows){
       if(bots.size&&bots.has(address(row.address)))continue;
       let w=map.get(row.address);
       if(!w)map.set(row.address,w={address:row.address,byToken:new Map(),count:0,profit:0,cost:0,bestX:null,profiles:{}});
       if(w.byToken.has(index))continue;
       const reason=row.profit===null?'总利润缺失':row.profit<=0||row.profit<profit?'总利润未达标':
         multiple>0&&row.multiple===null?'倍数缺失':multiple>0&&row.multiple<multiple?'倍数未达标':'';
       const ok=!reason;
       w.byToken.set(index,{...row,...assets[index],status:ok?'hit':'filtered',reason,ok});
       if(row.profiles?.[t.k]){
         const p=row.profiles[t.k],old=w.profiles[t.k];
         if(!old)w.profiles[t.k]={...p};
         else if(p.conflict||old.conflict||old.handle&&p.handle&&old.handle.toLowerCase()!==p.handle.toLowerCase())w.profiles[t.k]={conflict:true};
         else if(!old.handle&&p.handle)w.profiles[t.k]={...p};
         else if(old.handle&&p.handle){old.name||=p.name;old.avatar||=p.avatar}
       }
       if(!ok)continue;
       w.count++;w.profit+=row.profit;
       w.cost=w.cost!==null&&row.cost>0?safe(w.cost+row.cost):null;
       if(row.multiple!==null&&(w.bestX===null||row.multiple>w.bestX))w.bestX=row.multiple;
     }
   }
   const out=[];
   const placeholders=tokens.map((t,index)=>{
     const status=t.status==='ok'?'missing':t.status;
     return Object.freeze({...assets[index],status,ok:false,reason:missingVerdict[status],
       rank:null,profit:null,cost:null,multiple:null,realized:null,unrealized:null,proof:null,at:t.at});
   });
   const chains=[...new Set(tokens.map(t=>t.k))];
   for(const w of map.values()){
     if(w.count<minHits)continue;
     const items=placeholders.slice();
     for(const [index,item] of w.byToken)items[index]=item;
     delete w.byToken;
     w.profit=safe(w.profit);
     const identity=host.MnTraceProfile?.identity(w,chains);
     out.push({...w,...identity,items,filter,total:items.length,rate:w.count/items.length,
       multiple:w.cost>0&&w.profit!==null?safe(1+w.profit/w.cost):null});
   }
   return out.sort((a,b)=>b.count-a.count||b.profit-a.profit||a.address.localeCompare(b.address));
 }
 host.MnTraceCross=Object.freeze({read,scan,compute,botAddresses,maxCoins});
})(globalThis);
