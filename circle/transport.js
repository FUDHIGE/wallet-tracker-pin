'use strict'
const extensionPage=location.protocol==='chrome-extension:'
const insidePanel=extensionPage && parent!==window
// tools/member.ts replaces this complete block in a server-bound member build.
const serverOrigin="https://inn.gmgnclan.org"
const groupStoragePrefix=serverOrigin+'|'
const connectionHelp='请确认当前网络能访问 inn.gmgnclan.org，再点「重新连接」。'
const authPaths=['/api/login','/api/register']
const sessionName=groupStoragePrefix+'circleSessionV1'
const postHost=(circle,extras={})=>{if(insidePanel)parent.postMessage({circle,...extras},location.origin)}
let panelActive=!insidePanel, sessionToken=''
const canRememberCircle=extensionPage&&!chrome.extension?.inIncognitoContext
const circleLifetime=90*24*60*60*1000
const validTicket=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)

// Only extension pages use this origin's database. Neither the login password
// nor a plaintext ticket is stored here or in the plugin settings / exports.
function savedSession(action,record){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open(groupStoragePrefix+'circle-login',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('devices')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      try{
        const t=db.transaction('devices',action==='get'?'readonly':'readwrite')
        const store=t.objectStore('devices')
        const op=action==='put'?store.put(record,serverOrigin):store[action](serverOrigin)
        t.oncomplete=()=>resolve(op.result)
        t.onabort=()=>reject(t.error)
      }catch(e){reject(e)}
      finally{db.close()}
    }
  })
}
function envelope(iv,expiresAt){
  const additionalData=new TextEncoder().encode(serverOrigin+'|'+expiresAt)
  return {name:'AES-GCM',iv,additionalData}
}
async function rememberTicket(ticket){
  if(!canRememberCircle||!validTicket(ticket))throw Error('会话无效')
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const iv=crypto.getRandomValues(new Uint8Array(12)), expiresAt=Date.now()+circleLifetime
  const encrypted=await crypto.subtle.encrypt(envelope(iv,expiresAt),key,new TextEncoder().encode(ticket))
  await savedSession('put',{key,iv,expiresAt,encrypted})
}
async function restoreTicket(){
  if(!canRememberCircle)return ''
  const row=await savedSession('get')
  if(!row)return ''
  const {key,iv,expiresAt,encrypted}=row
  const left=expiresAt-Date.now()
  if(Number.isSafeInteger(expiresAt)&&left>0&&left<=circleLifetime){
    try{
      const plain=await crypto.subtle.decrypt(envelope(iv,expiresAt),key,encrypted)
      const ticket=new TextDecoder().decode(plain)
      if(validTicket(ticket))return ticket
    }catch{ /* Discard a corrupt or unreadable entry. */ }
  }
  await savedSession('delete')
  return ''
}

// Keep the live session in the original per-browser store. Serialize changes
// between side panels so a late response cannot evict a newer account.
const withCircleLock=fn=>navigator.locks.request(groupStoragePrefix+'circle-login-v1',fn)
async function activeTicket(){
  const data=await chrome.storage.session.get(sessionName)
  return validTicket(data[sessionName])?data[sessionName]:''
}
const sessionReady=extensionPage?withCircleLock(async()=>{
  sessionToken=await activeTicket()
  if(sessionToken)return
  sessionToken=await restoreTicket().catch(()=>'')
  if(sessionToken)await chrome.storage.session.set({[sessionName]:sessionToken})
}):Promise.resolve()
async function replaceTicket(previous,next,remember=false,clearHistory=false){
  return withCircleLock(async()=>{
    if(previous!==sessionToken||previous!==await activeTicket())return
    // The host reloads on ticket removal. Purge local history while we
    // still hold the old session lock, only for an explicit sign-out.
    if(clearHistory){
      try{await globalThis.historyCache?.purgeAll()}catch{}
    }
    if(canRememberCircle){
      try{
        if(next&&remember)await rememberTicket(next)
        else await savedSession('delete')
      }catch{
        // Do not reject an otherwise valid login if disk storage is unavailable.
        await savedSession('delete').catch(()=>{})
        if(next&&remember)toast('无法在此设备保持登录，本次仅临时登录')
      }
    }
    sessionToken=next
    if(next)await chrome.storage.session.set({[sessionName]:next})
    else await chrome.storage.session.remove(sessionName)
  })
}
if(extensionPage)chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='session'||!changes[sessionName])return
  const next=changes[sessionName].newValue||''
  if(next===sessionToken)return
  sessionToken=next
  // A second window replaced our ticket. Do not authorize an earlier
  // response, or retain an in-progress account prompt for a different user.
  if(insidePanel&&new URLSearchParams(location.search).get('global')==='1')return location.reload()
  if(typeof sync==='function'){stream?.close();stream=null;sync()}
})
async function requestCircle(path,init,{remember=false}={}){
  const scope=typeof session==='object'?session:null
  await sessionReady
  if(!path.startsWith('/api/'))throw Error('请求地址不正确')
  const token=sessionToken
  const headers=new Headers(init.headers)
  if(scope?.me){
    headers.set('X-Circle-Room',String(scope.roomId))
    headers.set('X-Circle-User',String(scope.me.id))
  }
  if(extensionPage){
    headers.set('X-Circle-Client','extension')
    if(token)headers.set('Authorization','Bearer '+token)
  }
  // Negotiate only message-bearing routes. Auth, settings, event stream
  // and all path-based checks below continue to use the original path.
  const view=path==='/api/me'||path==='/api/admin/stats'||/^\/api\/(?:history|state|messages|wallet-preview|calls|market)(?:\?|$)/.test(path)
  const target=view?path+(path.includes('?')?'&':'?')+'chainView=2':path
  // Chrome may omit Origin on a permitted GET. The server uses this
  // public extension ID only to choose the corresponding X redirect hint.
  const urlPath=extensionPage && path==='/api/me' ? target+'&extensionId='+chrome.runtime.id : target
  const res=await fetch(serverOrigin+urlPath,{...init,redirect:'error',cache:'no-store',credentials:extensionPage?'omit':'same-origin',headers})
  // A network sign-in page can return HTML even for a 200 or a 401. It
  // cannot establish, revoke or replace a member session.
  if(groupStoragePrefix && (path!=='/api/events'||!res.ok) &&
     !/^application\/json(?:\s*;|$)/i.test(res.headers.get('Content-Type')||'')){
    throw new Error(connectionHelp)
  }
  if(extensionPage&&token!==sessionToken&&path==='/api/me')throw Error('账号已变化，请重试。')
  if(!extensionPage||token!==sessionToken)return res
  const login=authPaths.includes(path)||path==='/api/x/finish'
  const next=res.headers.get('X-Circle-Session')
  if(login&&res.ok&&validTicket(next)){
    await replaceTicket(token,next,remember)
  }else if(token&&!login&&!path.startsWith('/api/x/')){
    // A 403 may mean a member is awaiting review. Only remove invalid sessions.
    const signedOut=(path==='/api/logout'&&res.ok)||
      (path==='/api/devices/revoke'&&res.ok&&(await res.clone().json()).signedOut===true)
    const rejected=res.status===401||signedOut||
      (path==='/api/me'&&res.ok&&(await res.clone().json()).me===null)
    if(rejected)await replaceTicket(token,'',false,signedOut)
  }
  return res
}
async function api(path,body,options){
  // Use the existing admin POST route so the HTTPS gateway and beta.48
  // clients need no changes. Legacy suspend requests retain their payload.
  if(path==='/api/admin/manage'){
    path='/api/admin/suspend'
    body={...body,management:true}
  }
  if(body && canRememberCircle && options?.remember===true && (authPaths.includes(path)||path==='/api/x/finish')){
    body={...body,remember:true}
  }
  const sample=insidePanel&&path==='/api/me'&&body===undefined&&typeof parent.postMessage==='function'&&typeof performance!=='undefined'
  if(sample)await sessionReady
  const start=sample?performance.now():0
  let response
  try{response=await requestCircle(path,{method:body===undefined?'GET':'POST',signal:AbortSignal.timeout(16000),
      ...(body!==undefined?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})},options)}
  catch{if(sample)postHost('rtt',{ms:null});throw new Error(connectionHelp)}
  const data=await response.json().catch(()=>{throw new Error(connectionHelp)})
  if(sample)postHost('rtt',{ms:response.ok&&data?.me?performance.now()-start:null})
  if(!data || typeof data!=='object')throw new Error(connectionHelp)
  if(!response.ok){
    if(response.status===409&&data.selectionChanged&&typeof reloadGroup==='function')reloadGroup()
    const err=Object.assign(new Error(data.error||'请求失败，请重试'),{status:response.status})
    if(data.historyChanged)err.historyChanged=true
    if(path==='/api/market'&&data.retryAfterMs>0)err.retryAfterMs=data.retryAfterMs
    throw err
  }
  if(path==='/api/rooms/leave'||(!extensionPage&&(path==='/api/logout'||(path==='/api/devices/revoke'&&data.signedOut))))await window.historyCache?.purge()
  return data
}
// Preserve SSE behavior without putting a session token in the URL.
function connect(){
 if(!session?.me||stream)return
 const controller=new AbortController()
 const peer=stream={close:()=>controller.abort()}
 ;(async()=>{
   const r=await requestCircle('/api/events',{signal:controller.signal})
   if(!r.ok||!r.body||!r.headers.get('Content-Type')?.startsWith('text/event-stream'))throw Error('事件流不可用')
   if(stream!==peer)return
   setLive(true)
   const reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
   let pending=''
   while(stream===peer){
     const {done,value}=await reader.read()
     if(done)break
     pending+=value
     const blocks=pending.split('\n\n');pending=blocks.pop()
     if(blocks.some(b=>b.includes('data:')))sync()
   }
 })().catch(()=>{}).finally(()=>{
   if(stream!==peer)return
   stream=null;setLive(false)
   if(!controller.signal.aborted)setTimeout(()=>{if(session?.me&&!stream)sync()},3000)
 })
}
