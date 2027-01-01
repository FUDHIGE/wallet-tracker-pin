// On-demand, read-only comparison. No GMGN credentials, page internals or clipboard access.
// This function is serialized into a disposable /follow tab in the extension's isolated world.
async function mnReadWalletLists(){
 'use strict';
 const shown=e=>!!e?.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
 const visible=(q,root=document)=>[...root.querySelectorAll(q)].filter(shown);
 const only=els=>els.length===1?els[0]:null;
 const clean=e=>e?.innerText?.trim().replace(/\s+/g,' ')||'';
 const count=(node,pattern)=>{
   const m=clean(node).replace(/,/g,'').match(pattern);
   return m?Number(m[1]):-1;
 };
 const stop=code=>{throw new Error(code)};
 const taken=new AbortController();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)taken.abort()},{signal:taken.signal});
 const userAction=e=>{if(e.isTrusted)taken.abort()};
 for(const k of ['pointerdown','keydown','wheel'])window.addEventListener(k,userAction,{capture:true,signal:taken.signal});
 const check=()=>{
   if(location.origin!=='https://gmgn.ai'||location.pathname!=='/follow'||window!==top||taken.signal.aborted)stop('context');
 };
 // DOM mutations wake the reader even when timers are throttled in background tabs.
 const wait=(locate,code)=>new Promise((resolve,reject)=>{
   const observer=new MutationObserver(probe);
   const timer=setTimeout(()=>end(null,Error(code)),7500);
   function end(v,err){observer.disconnect();clearTimeout(timer);err?reject(err):resolve(v)}
   function probe(){try{check();const v=locate();if(v)end(v)}catch(e){end(null,e)}}
   observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-selected','class','data-active','disabled']});
   probe();
 });
 function tabs(){
   const wallet=only(visible('[role="tab"][id$="-tab-wallet"]'));
   const remarks=only(visible('[role="tab"][id$="-tab-remarks"]'));
   const host=wallet?.closest('[role="tablist"]');
   if(!host||host!==remarks?.closest('[role="tablist"]'))return;
   const w=count(wallet,/^(?:钱包|Wallets?)\s*\(?(\d+)\)?$/i),r=count(remarks,/^(?:备注|Remarks?|Notes?|Labels?)\s*\(?(\d+)\)?$/i);
   if(w>0&&r>0&&w<=20000&&r<=20000)return {wallet,remarks,w,r};
 }
 const drawer=()=>visible('.pi-drawer-open .pi-drawer-body');
 async function take(key,counts){
   const expected=key==='wallet'?counts.w:counts.r;
   const target=await wait(tabs,'counts');
   check();if(drawer().length)stop('occupied');
   if(target[key].getAttribute('aria-selected')!=='true')target[key].click();
   const open=await wait(()=>{
     const t=tabs();
     if(t?.[key].getAttribute('aria-selected')!=='true'||t.w!==counts.w||t.r!==counts.r)return;
     return only(visible('button').filter(b=>!b.disabled&&!b.closest('[role="dialog"]')&&/^(导出|Export)$/i.test(clean(b))));
   },'export');
   check();open.click();
   const box=await wait(()=>{
     const root=only(drawer());
     if(!root?.querySelector('[data-testid="filter-tag-Export"][data-active="true"]'))return;
     const field=only(visible('textarea[readonly]',root));
     const button=only(visible('button',root).filter(b=>count(b,/^(?:复制|Copy)\s*[(（]\s*(\d+)\s*[)）]$/i)===expected));
     if(button&&field?.value.trim().startsWith('['))return {field,root};
   },'list');
   const t=tabs();
   if(t?.[key].getAttribute('aria-selected')!=='true'||t.w!==counts.w||t.r!==counts.r||box.field.value.length>12000000)stop('changed');
   let data;
   try{data=JSON.parse(box.field.value)}catch{stop('format')}
   if(!Array.isArray(data)||data.length!==expected)stop('counts');
   const seen=new Set(),out=[];
   for(const row of data){
     if(typeof row?.address!=='string'||!/^0x[a-f0-9]{40}$/i.test(row.address))stop('network');
     const address=row.address.toLowerCase(),prop=key==='wallet'?'name':'rename';
     if(seen.has(address)||!Object.hasOwn(row,prop)||row[prop]!==null&&typeof row[prop]!=='string')stop('format');
     seen.add(address);
     // Even an empty name or an emoji-only entry must prevent renaming.
     out.push([address,(row[prop]||'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,120)]);
   }
   const close=only(visible('[data-testid="drawer-close-icon"]',box.root));
   if(!close)stop('drawer');
   check();close.click();
   await wait(()=>!drawer().length,'drawer');
   return out;
 }
 try{
   const first=await wait(tabs,'counts');
   const remarks=await take('remarks',first),wallets=await take('wallet',first);
   check();
   const end=tabs();
   if(!end||end.w!==first.w||end.r!==first.r)stop('changed');
   return {wallets,remarks};
 }catch(e){return {error:e.message}}finally{taken.abort()}
}

globalThis.MnWalletNotes=(()=>{
 'use strict';
 const address=/^0x[0-9a-f]{40}$/i;
 const key=a=>typeof a==='string'?a.toLowerCase():'';
 const statuses={tracked:'已追踪',note:'仅备注',new:'未备注未追踪',pending:'待核对'};
 const ttl=5*60*1000;
 function makeIndex(data){
   function index(rows){
     if(!Array.isArray(rows)||!rows.length||rows.length>20000)throw Error('counts');
     const map=new Map();
     for(const r of rows){
       if(!Array.isArray(r)||r.length!==2||!address.test(r[0])||typeof r[1]!=='string'||map.has(key(r[0])))throw Error('format');
       map.set(key(r[0]),r[1]);
     }
     return map;
   }
   const wallets=index(data.wallets),remarks=index(data.remarks);
   return {wallets,remarks,at:Date.now()};
 }
 async function read(){
   const url='https://gmgn.ai/follow';
   // Never change the user's own tabs, switch their chain, or click the site's copy/import actions.
   const tab=await chrome.tabs.create({url,active:false});
   let activated=tab.active,timeout;
   const takeOver=info=>{if(info.tabId===tab.id)activated=true};
   chrome.tabs.onActivated.addListener(takeOver);
   async function get(){
     for(let i=0;i<65;i++){
       const t=await chrome.tabs.get(tab.id);
       if(activated||t.active||t.incognito)throw Error('context');
       if(t.url&&t.url!=='about:blank'&&!/^https:\/\/gmgn\.ai\/follow(?:[?#]|$)/.test(t.url))throw Error('context');
       if(t.status==='complete'&&t.url?.startsWith(url))break;
       if(i===64)throw Error('load');
       await new Promise(r=>setTimeout(r,180));
     }
     if(activated)throw Error('context');
     const [frame]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:mnReadWalletLists});
     if(activated||!frame?.result)throw Error('context');
     if(frame.result.error)throw Error(frame.result.error);
     return makeIndex(frame.result);
   }
   try{
     return await Promise.race([get(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('load')),30000)})]);
   }finally{
     clearTimeout(timeout);
     try{
       const t=await chrome.tabs.get(tab.id);
       if(!activated&&!t.active&&!t.pinned&&/^https:\/\/gmgn\.ai\/follow(?:[?#]|$)/.test(t.url||t.pendingUrl))await chrome.tabs.remove(tab.id);
     }catch{}
     chrome.tabs.onActivated.removeListener(takeOver);
   }
 }
 const errors={
   network:'请先在 GMGN 追踪页切换到 BSC 等 EVM 链，再重新核对。',
   counts:'未读到两份完整的 EVM 名单，请检查 GMGN 登录状态、链和名单数量。',
   context:'核对页被切换或关闭，请重试并保持在高手寻踪。',
   export:'未找到唯一的 GMGN 导出入口。请检查追踪页是否加载完成。',
   list:'GMGN 导出数量与列表不符或加载超时，请清除钱包页筛选后重试。',
   format:'导出数据格式异常或有重复地址，已暂停生成备注。',
   changed:'核对过程中 GMGN 名单发生变化，请重新核对。'
 };
 // Only this page holds the result. Do not merge private labels into scan/bookmark objects.
 function create({changed,esc}){
   let snapshot=null,local=null,cached=new Map(),groupMap=new Map(),timer,version=0,task=null,error='',localVersion=0;
   function current(){return snapshot&&Date.now()>=snapshot.at&&Date.now()-snapshot.at<ttl?snapshot:null}
   function reset(){
     version++;clearTimeout(timer);snapshot=null;groupMap.clear();
   }
   function groups(){
     groupMap=new Map();
     if(!local||local.source==='bsc'||!snapshot||local.records.length!==snapshot.wallets.size)return;
     if(!local.records.every(([a])=>snapshot.wallets.has(a)))return;
     const names=new Map(local.groups.map(g=>[g.id,g.name]));
     for(const [a,ids] of local.records)groupMap.set(a,ids.map(i=>names.get(i)).filter(Boolean).join('、'));
   }
   async function restore(){
     const n=++localVersion;
     try{
       const {rosterEvm:r,rosterEnabled}=await chrome.storage.local.get(['rosterEvm','rosterEnabled']);
       if(n!==localVersion)return;
       local=rosterEnabled!==false&&WtpRoster.valid(r,'evm')&&Date.now()>=r.at&&Date.now()-r.at<86400000?r:null;
     }catch{if(n===localVersion)local=null}
     if(n===localVersion){
       cached=new Map();
       for(const [a,ids,name] of local?.records||[]){
         if(ids.length&&name)cached.set(a,name);
       }
       groups();
     }
   }
   function lookup(addr){
     const a=key(addr),s=current();
     if(!s||!address.test(a)){
       const name=!error&&local&&Date.now()-local.at<86400000&&cached.get(a)||'';
       return {kind:'pending',name,group:'',cached:!!name};
     }
     const tracked=s.wallets.has(a),note=s.remarks.get(a),label=s.wallets.get(a);
     const kind=tracked?'tracked':s.remarks.has(a)?'note':'new';
     return {kind,name:note||label||'',note,label,group:groupMap.get(a)||''};
   }
   function batch(rows){
     const unique=new Map();
     for(const row of rows)if(!unique.has(key(row.address)))unique.set(key(row.address),row);
     const list=[],counts={tracked:0,note:0,new:0,pending:0};
     for(const row of unique.values()){
       const kind=lookup(row.address).kind;counts[kind]++;
       if(kind==='new')list.push(row);
     }
     return {list,counts,total:unique.size};
   }
   function sync(recheck=false){
     if(task)return task;
     const previous=recheck?current():null;
     error='';clearTimeout(timer);const v=++version;
     task=(async()=>{
       try{
         const result=await read();
         if(v!==version)return false;
         // A switched GMGN profile should require a new preview, even if the old candidates are still unknown.
         if(previous&&[previous.wallets,previous.remarks].some((old,i)=>{
           const next=i?result.remarks:result.wallets;
           return [...old.keys()].some(a=>!next.has(a));
         }))throw Error('changed');
         snapshot=result;
         await restore();
         if(v!==version)return false;
         timer=setTimeout(()=>{reset();error='名单已过期，请重新核对。';changed()},ttl);
         return true;
       }catch(e){
         if(v===version){
           reset();error=Object.hasOwn(errors,e.message)?errors[e.message]:'未完成核对，请检查 GMGN 追踪页后重试。';
         }
         return false;
       }
     })().finally(()=>{task=null;changed()});
     changed();return task;
   }
   function badge(info){
     const k=info.kind;
     if(info.cached)return '<span class="mnNoteTag" title="本机追踪快照，需核对 GMGN">本机记录</span>';
     if(k==='pending'&&!error)return '';
     return '<span class="mnNoteTag" data-status="'+k+'">'+(k==='new'?'未匹配':statuses[k])+'</span>';
   }
   function details(w,info){
     if(info.kind==='pending')return '';
     const fields=[info.note&&'备注 '+info.note,info.label&&info.label!==info.note&&'追踪名 '+info.label,info.group&&'本机分组 '+info.group,
       w.name&&'X '+w.name,w.handle&&'@'+w.handle.replace(/^@/,'')].filter(Boolean);
     return fields.length?'<div class="mnNoteDetail">'+fields.map(esc).join(' · ')+'</div>':'';
   }
   chrome.storage.onChanged.addListener((c,area)=>{
     if(area!=='local'||(!c.rosterEvm&&!c.rosterEnabled))return;
     const different=c.rosterEvm?.oldValue?.scope?.evm!==c.rosterEvm?.newValue?.scope?.evm;
     if(c.rosterEnabled?.newValue===false||c.rosterEvm&&!c.rosterEvm.newValue||different&&(snapshot||local)){
       reset();error='本机名单发生变化，请重新核对。';changed();
     }
     void restore().then(()=>{if(!snapshot&&!task)changed()});
   });
   return {lookup,sync,batch,restore,badge,details,statuses,
     get revision(){return version},get active(){return !!current()},get busy(){return !!task},get error(){return error},
     get stamp(){const s=current();return s?new Date(s.at).toTimeString().slice(0,5)+' 核对 · 追踪 '+s.wallets.size+' · 备注 '+s.remarks.size:''}
   };
 }
 return {create,makeIndex};
})();
