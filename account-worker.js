// Single extension session. No tickets, user identifiers or consent markers go to GMGN.
;(()=>{
 'use strict'
 const {session}=chrome.storage, origin='https://inn.gmgnclan.org'
 const key=origin+'|circleSessionV1', stateKey='mnAccessV1', alarm='mn-auth-refresh'
 const lock=origin+'|circle-login-v1', fresh=15*60000, grace=60*60000
 const valid=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s)
 const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('')
 const get=async k=>(await session.get(k))[k]
 let revision=0, task, allowed=false, current='', eventID=0
 const listeners=new Set()
 const blocked={ok:false}
 // The device store and associated data are identical to circle/transport.js.
 async function readDevice(){
   const row=await new Promise((resolve,reject)=>{
     const q=indexedDB.open(origin+'|circle-login',1)
     q.onupgradeneeded=()=>q.result.createObjectStore('devices')
     q.onerror=()=>reject(q.error)
     q.onsuccess=()=>{
       const db=q.result
       try{
         const op=db.transaction('devices','readonly').objectStore('devices').get(origin)
         op.onsuccess=()=>resolve(op.result);op.onerror=()=>reject(op.error)
       }catch(e){reject(e)}finally{db.close()}
     }
   })
   if(!row)return ''
   const {iv,expiresAt,key:deviceKey,encrypted}=row, left=expiresAt-Date.now()
   if(!Number.isSafeInteger(expiresAt)||left<=0||left>90*86400000)return ''
   const additionalData=new TextEncoder().encode(origin+'|'+expiresAt)
   const value=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData},deviceKey,encrypted)
   return new TextDecoder().decode(value)
 }
 async function ticket(){
   const live=await get(key)
   if(valid(live))return live
   return navigator.locks.request(lock,async()=>{
     const previous=await get(key)
     if(valid(previous))return previous
     const saved=await readDevice().catch(()=>'')
     if(!valid(saved))return ''
     await session.set({[key]:saved})
     return saved
   })
 }
 function notify(next,proof=''){
   if(next===allowed&&proof===current)return
   current=proof;allowed=next
   const id=++eventID
   for(const listener of listeners)try{listener(next)}catch{}
   chrome.tabs.query({url:'https://gmgn.ai/*'}).then(tabs=>{
     for(const tab of tabs)if(id===eventID&&!tab.incognito&&tab.id)
       chrome.tabs.sendMessage(tab.id,{accountRefreshV1:true},{frameId:0}).catch(()=>{})
   }).catch(()=>{})
 }
 async function drop(){
   notify(false)
   await session.remove(stateKey)
   await chrome.alarms.clear(alarm)
   return blocked
 }
 async function validate(force){
   const token=await ticket()
   if(!token)return drop()
   const rev=revision, proof=await hash(token)
   const stable=async()=>rev===revision&&token===await get(key)
   const old=await get(stateKey)
   const age=Date.now()-(old?.checked||0)
   const cached=old?.proof===proof&&age>=0&&age<grace
   const confirm=async info=>{
     if(!await stable())return blocked
     const pref=await globalThis.WtpBindUsage?.({uid:info.uid,room:info.room,proof,platform:info.platform})
     if(!await stable())return blocked
     if(!pref?.decided){await drop();return blocked}
     if(old!==info)await session.set({[stateKey]:info})
     if(!await stable())return blocked
     if(!await chrome.alarms.get(alarm))await chrome.alarms.create(alarm,{periodInMinutes:15})
     notify(true,proof)
     return {ok:true,proof}
   }
   if(!force&&cached&&age<fresh){
     if(current===proof&&allowed)return {ok:true,proof}
     return confirm(old)
   }
   async function me(params){
     const res=await fetch(origin+'/api/me?'+params+'&extensionId='+chrome.runtime.id,{
       headers:{'X-Circle-Client':'extension',Authorization:'Bearer '+token},
       credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
       signal:AbortSignal.timeout(10000)})
     if(!/^application\/json(?:\s*;|$)/i.test(res.headers.get('Content-Type')||''))throw Error()
     if(res.status===401||res.status===403)return null
     if(!res.ok)throw Error()
     return res.json()
   }
   let info
   try{
     info=await me('view=settings&platform=1')
     // During a rolling deployment older servers only expose X status on the full route.
     if(info?.me&&!info.platformLogin)info=await me('chainView=2')
   }catch{
     if(!await stable())return blocked
     if(cached)return confirm(old)
     notify(false)
     if(old)await session.remove(stateKey)
     return {ok:false,offline:true}
   }
   if(!await stable())return blocked
   if(!info?.me||!(info.platformLogin===true?info.xBound===true:!!info.xLogin?.handle))return drop()
   return confirm({proof,checked:Date.now(),uid:info.me.id,room:info.roomId??0,platform:info.platformLogin===true})
 }
 function check(force=false){
   if(!force&&task)return task
   const job=(task||Promise.resolve()).then(()=>validate(force)).catch(()=>{notify(false);return blocked})
   task=job
   job.finally(()=>{if(task===job)task=null})
   return job
 }
 globalThis.WtpAccess=Object.freeze({
   ok:async()=>!!(await check()).ok, get open(){return allowed},
   on(fn){listeners.add(fn)}
 })
 chrome.storage.onChanged.addListener((c,area)=>{
   if(area!=='session')return
   if(c[key]){
     revision++
     if(c[key].oldValue){notify(false);void session.remove(stateKey)}
     if(!c[key].newValue)void chrome.alarms.clear(alarm)
   }
   if(c['https://inn.gmgnclan.org|usageStateV1']?.newValue?.proof&&!allowed&&!task)void check()
 })
 chrome.runtime.onMessage.addListener((m,s,respond)=>{
   if(!m?.accountCheckV1||s.id!==chrome.runtime.id||s.tab?.incognito)return
   const host=(s.url||'').split(/[?#]/)[0], internal=['popup.html','pve-settings.html','callout.html','chain/trace.html','hot/index.html'].some(name=>host===chrome.runtime.getURL(name))
   if(!internal&&!(s.origin==='https://gmgn.ai'&&s.tab&&s.frameId===0))return
   check(internal&&m.refresh===true).then(v=>respond(internal?v:{ok:v.ok}))
   return true
 })
 chrome.alarms.onAlarm.addListener(a=>{if(a.name===alarm)void check(true)})
 chrome.runtime.onStartup.addListener(()=>void check())
 chrome.runtime.onInstalled.addListener(()=>void check())
})()
