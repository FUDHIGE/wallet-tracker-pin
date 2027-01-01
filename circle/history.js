'use strict'
// The group service is authoritative. Device history is never opened before
// /me confirms membership, and every request carries its scope and epoch.
// Older builds receive a text-only fallback for Ink. Do not reuse those
// cached rows as full cards, or expose structured Ink rows to older builds.
// Keep the server scope, retention and remote epoch intact.
const localHistoryEpoch=data=>data?.historyEpoch&&hasChainFeature(data,'discussion','INK')
  ?data.historyEpoch+':ink-v2':data?.historyEpoch
let historyState
function resetHistory(){
  clearSearch()
  historyState={info:{enabled:false,days:90},loading:true,remote:false,local:false,busy:false,retry:false}
  $('#panel').dataset.history='loading'
}
function currentHistory(s){
  return s===historyState&&can()&&!groupSwitching
}
function historyRejected(e){
  if(e.obsoleteHistory)return true
  if(e.historyChanged||e.status===401||e.status===403){
    $('#page').replaceChildren()
    $('#overlay').replaceChildren()
    reloadGroup()
    return true
  }
  return false
}
async function historyPage(s,mode,range={}){
  const params=new URLSearchParams({scope:s.scope,epoch:s.epoch,mode,...range})
  const batch=await api('/api/history?'+params)
  if(!currentHistory(s))throw Object.assign(Error('旧的同步任务已取消'),{obsoleteHistory:true})
  if(batch.scope!==s.scope||batch.epoch!==s.epoch)
    throw Object.assign(Error('群组记录已变化'),{historyChanged:true})
  return batch
}
function readMembers(batch){
  roomMembers=batch.members.filter(u=>u.active!==false)
  for(const u of batch.members)memberNumber(u)
  unreads=new Set(batch.unread)
}
function beyondRetention(s,rows){
  return !!(s.info.enabled&&s.info.days&&rows.length&&rows[0].createdAt<Date.now()-86400000*s.info.days)
}
async function commitHistory(s,rows,complete=false){
  if(!s.info.enabled||!currentHistory(s))return
  const next=await historyCache.append(rows,{head:cursor,complete,revision:s.info.revision})
  if(!currentHistory(s))return
  if(next.stale)return reloadGroup()
  s.info=next
  if(next.unavailable)toast('本机保存暂停，仍可从群组服务读取消息')
}
async function fetchHistory(){
  const s=historyState
  if(!session.historyScope){
    // Older local services support only the original paged state endpoint.
    if(!ready)await historyCache.purgeAll()
    let batch
    do{
      batch=await api('/api/state?after='+cursor)
      if(!currentHistory(s))return
      readMembers(batch);addBatch(batch.messages)
    }while(batch.more)
    return
  }
  if(!ready){
    s.scope=session.historyScope;s.epoch=session.historyEpoch;s.localEpoch=localHistoryEpoch(session)
    s.info=await historyCache.enter(s.scope,s.localEpoch)
    if(!currentHistory(s))return
    if(s.info.enabled&&s.info.count){
      // Other windows can advance the shared cursor between enter and read.
      const tail=await historyCache.read({before:s.info.head+1,limit:50})
      if(!currentHistory(s))return
      if(tail.length&&tail.at(-1).id===s.info.head){
        const batch=await historyPage(s,'delta',{after:s.info.head})
        if(batch.head>=s.info.head){
          readMembers(batch);addBatch(tail)
          s.local=tail.length<s.info.count
          s.remote=!s.info.complete
          s.earlier=s.info.hasEarlier
          return applyDelta(s,batch)
        }
      }
      // A missing head can follow a database restore. Do not bridge the gap.
      const latest=await historyCache.info()
      if(!currentHistory(s))return
      if(latest.unavailable)s.info=latest
      else{
        if(latest.stale||latest.revision!==s.info.revision||latest.head!==s.info.head)return reloadGroup()
        const cleared=await historyCache.clear()
        if(!currentHistory(s))return
        if(cleared.stale)return reloadGroup()
        s.info=await historyCache.configure(true,latest.days)
        if(!currentHistory(s))return
      }
    }
    const batch=await historyPage(s,'latest')
    readMembers(batch);addBatch(batch.messages)
    s.earlier=batch.more&&beyondRetention(s,batch.messages)
    s.remote=batch.more&&!s.earlier
    await commitHistory(s,batch.messages,!s.remote)
    return
  }
  const batch=await historyPage(s,'delta',{after:cursor})
  await applyDelta(s,batch)
}
async function applyDelta(s,batch){
  while(currentHistory(s)){
    if(batch.head<cursor)return reloadGroup()
    readMembers(batch);addBatch(batch.messages)
    await commitHistory(s,batch.messages)
    if(!batch.more||!currentHistory(s))break
    batch=await historyPage(s,'delta',{after:cursor})
  }
  paintHistorySettings()
}
function historyHint(){
  const s=historyState
  if(s.retry)return B('historyRetry','历史同步中断 · 点击重试','historyStep')
  if(s.loading)return chunk('正在同步更早的消息…','historyStep')
  return s.earlier?B('historyOlder',place==='find'?'载入更早的群消息并搜索':'从群组服务载入更早消息','historyStep'):''
}
function needsOlder(){
  const pending=d=>d.reply!=null&&!logs[d.reply]
  return historyState.missingCall||[...unreads].some(i=>!logs[i])||Object.values(drafts).some(pending)||
    Object.values(spareDrafts).some(ds=>ds.some(pending))
}
function resumeHistory(force=false){
  const s=historyState
  if(!currentHistory(s)||s.task)return
  if(force){s.manual=true;s.earlier=false;s.remote=true}
  s.retry=false;s.loading=true
  $('#panel').dataset.history='loading'
  s.task=(async()=>{
    let changed=false
    while(currentHistory(s)&&(s.local||s.remote)){
      const before=timeline[0]?.id
      if(!before)break
      let page
      if(s.local){
        page=await historyCache.read({before,limit:1000})
        if(!currentHistory(s))return
        s.local=!!page.length&&page[0].id>s.info.oldest
        if(!page.length){
          s.info=await historyCache.info()
          if(!currentHistory(s))return
          if(s.info.stale)return reloadGroup()
          s.remote=true
          continue
        }
      }else{
        const batch=await historyPage(s,'older',{before})
        page=batch.messages
        s.remote=batch.more
        if(!s.manual&&beyondRetention(s,page)){
          s.earlier=true;s.remote=false
        }
        if(!s.manual){
          await commitHistory(s,page,!s.remote)
          if(s.earlier&&s.info.enabled)page=page.filter(m=>m.createdAt>=Date.now()-86400000*s.info.days)
        }
        if(!currentHistory(s))return
      }
      addBatch(page,true)
      changed=true
      if(!page.length)break
      if(Date.now()-(s.paintAt||0)>250){
        s.paintAt=Date.now()
        paintHistorySettings();refreshMatches()
      }
      // Let keyboard events and paint proceed during large initial imports.
      if(globalThis.scheduler?.yield)await scheduler.yield()
      else await new Promise(resolve=>setTimeout(resolve,0))
    }
    if(!currentHistory(s))return
    if(changed)await syncCalls()
    if(!currentHistory(s))return
    s.loading=false
    if(s.earlier&&needsOlder()){s.task=null;return resumeHistory(true)}
    $('#panel').dataset.history='ready'
    schedulePaint()
  })().catch(e=>{
    if(!currentHistory(s)||historyRejected(e))return
    s.loading=false;s.retry=true
    $('#panel').dataset.history='failed'
    schedulePaint()
  }).finally(()=>{if(!s.loading)s.task=null})
}
const historySize=bytes=>bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':bytes>=1024?Math.ceil(bytes/1024)+' KB':bytes+' B'
function historySettings(){
  if(!session?.historyScope)return hint('本机聊天记录需要 beta.23 或更新的群组服务。')
  const s=historyState,m=s.info
  const toggle=B('historyToggle',I('MessageCircleMore',17)+'<span class="grow ell">在本机保存聊天记录</span>'+sw(m.enabled),'line','在本机保存聊天记录',s.busy)
    .replace('<button ','<button role="switch" aria-checked="'+m.enabled+'" ')
  const note=m.unavailable?(m.error==='quota'?'本机空间不足':'本机存储不可用')+'，消息仍可在线读取。':
    m.enabled?'仅保存本账号在当前群可见的消息。退出登录、退群或关闭保存时清除本机副本。':
    '开启后可在此浏览器快速搜索历史消息。共用设备建议保持关闭。'
  const status=s.retry?link('historyRetry','同步中断 · 重试'):s.loading?'正在同步…':m.syncedAt?'已同步 '+toTime(m.syncedAt):'等待同步'
  const options=m.enabled?chunk([7,30,90,180,0].map(n=>B('historyDays:'+n,n?n+' 天':'全部','mini '+active(n===m.days),'',s.busy)).join(''),'historyDays')+
    chunk('<span>'+m.count.toLocaleString('zh-CN')+' 条 · 约 '+historySize(m.bytes)+'</span><span>'+status+'</span>','between small')+
    chunk(mut('仅清除本机副本')+B('historyClear','清空并关闭','link','',s.busy),'between'):''
  return '<section id="historySettings"><h3>聊天记录</h3>'+chunk(toggle+chunk(note,'small historyNote')+options,'card')+'</section>'
}
function paintHistorySettings(){
  const el=$('#historySettings')
  if(el&&!menu&&ready)el.outerHTML=historySettings()
}
function returnToHistorySettings(){
  try{
    const k=groupStoragePrefix+'group.history.settings'
    const state=JSON.parse(sessionStorage.getItem(k)||'null')
    sessionStorage.removeItem(k)
    if(state?.scope===session.historyScope)go('settings','','push',state.y)
  }catch{}
}
async function historyAction(op,n){
  const s=historyState
  if(!currentHistory(s)||s.busy||!session.historyScope)return
  if(op==='historyRetry'||op==='historyOlder'){
    resumeHistory(op==='historyOlder')
    schedulePaint()
    return
  }
  if(op==='historyClear'||op==='historyToggle'&&s.info.enabled){
    return sheet('historyConfirm')
  }
  if(op==='historyDays'&&n===s.info.days)return
  if(!['historyConfirm','historyToggle','historyDays'].includes(op))return
  if(op==='historyConfirm'&&menu!=='historyConfirm')return
  closeMenu()
  s.busy=true
  $('#panel').dataset.history='loading'
  paintHistorySettings()
  if(s.info.unavailable)s.info=await historyCache.enter(s.scope,s.localEpoch)
  if(!currentHistory(s))return
  const info=op==='historyConfirm'?await historyCache.clear():
    await historyCache.configure(true,op==='historyDays'?n:s.info.days)
  if(!currentHistory(s))return
  if(info.stale)return reloadGroup()
  s.info=info;s.busy=false
  if((!timeline.length||!info.enabled&&!s.earlier)&&!s.loading||info.unavailable){
    $('#panel').dataset.history=s.loading?'loading':'ready'
    paintHistorySettings()
    if(info.unavailable)toast('无法在本机保存，请检查浏览器存储空间')
    return
  }
  // Reopen the group document to discard in-flight pages from the previous
  // retention period. Drafts and the parent extension stay mounted.
  try{sessionStorage.setItem(groupStoragePrefix+'group.history.settings',JSON.stringify({scope:s.scope,y:scrollPos()}))}catch{}
  reloadGroup()
}
window.addEventListener('historycachechange',async()=>{
  const s=historyState
  if(!ready||!s?.scope||!currentHistory(s)||s.busy)return
  const m=await historyCache.info()
  if(currentHistory(s)&&(m.stale||m.revision!==s.info.revision))reloadGroup()
})
