'use strict'
function rail(){updateBadge()}
function changeTheme(){
 if(insidePanel)return postHost('theme')
 applyLight(!theme)
 try{localStorage.setItem('night.light',theme?'1':'0')}catch{}
}
function applyLight(on){
 if(theme===on)return
 theme=on;document.documentElement.classList.toggle('light',on)
 if(!memberView&&ready&&place==='settings')refresh()
}
let chimes
document.addEventListener('pointerdown',()=>{
 if(window.AudioContext&&cfg.sound&&!chimes)try{chimes=new AudioContext()}catch{}
},{passive:true})
function playChime(){
 if(!chimes||chimes.state!=='running')return
 const osc=chimes.createOscillator(),gain=chimes.createGain(),t=chimes.currentTime
 osc.frequency.value=790;gain.gain.setValueAtTime(.045,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.18)
 osc.connect(gain).connect(chimes.destination);osc.start(t);osc.stop(t+.18)
}
document.addEventListener('submit',e=>{
 if(e.target.id==='tokenForm'){e.preventDefault();submitCustom(e.target.dataset.mode)}
})
function showMembers(view,initialPage){
 persist()
 closeMenu()
 memberView=view
 clearTimeout(readTimer)
 window.membersUI.destroy()
 const root=$('#page')
 root.replaceChildren()
 window.membersUI.mount({root,session,api,onChange:isGate?boot:async()=>establish(await api('/api/me')),onClose:closeMembers,view,initialPage})
 rail();market()
}
function closeMembers(){
 if(!ready||!can())return
 window.membersUI.destroy()
 memberView='';market();render(positions[place]??null);sync()
}
function resetRoom(){
 globalThis.moderationState?.reset()
 xPreview.reset()
 chatAttachments.reset()
 chatOutbox.reset()
 walletShare.reset()
 resetCalls();resetPrices()
 window.membersUI.destroy()
 closeMenu();clearTimeout(readTimer)
 ready=false;activeId=null;memberView='';cursor=0
 stream?.close();stream=null;live=false
 roomMembers=[];memberIds.length=names.length=handles.length=xProfiles.length=0
 failedPortraits.clear()
 indices.clear();replyCounts.clear();firstByContract.clear()
 resetHistory();coinHistory.clear();logs=Object.create(null);timeline=[];unreads.clear();stars.clear();saved.clear();recap=[];drafts={};spareDrafts=Object.create(null)
 for(const k of Object.keys(customTokens)){
   contracts.delete(formatKey(net(k),full(k)))
   delete customTokens[k];delete tok[k];delete stats[k];delete meta[k]
 }
 keys.splice(initialKeys.length)
 current='';tab=place='coins';past=[];positions={};menu=search=query=arg=recMode=coinChain=''
 coinPads.clear();coinHours=24;justUnread=false;filter='全部';sortBy='最新发言';feed='trades'
 deferredPaint=sending=composing=suppressDraft=false;showPicker=true
 $('#page').innerHTML=hint('正在连接群组…')
}
// A fresh group document also discards in-flight price, search, Call and
// wallet results. The parent side panel and the GMGN tab stay mounted.
let groupSwitching=false,groupReloading=false
async function reloadGroup(next){
 if(groupReloading)return
 persist()
 groupReloading=groupSwitching=true
 clearTimeout(readTimer)
 stream?.close();stream=null
 $('#panel').inert=true
 if(next?.me){
   // Reject late history pages before changing the local cache. No stale
   // search result, quote or privileged screen should remain visible.
   $('#panel').hidden=true
   $('#panel').style.display='none'
   closeCallAlert()
   clearSearch()
   try{
     if(next.me.ban)await historyCache.pause()
     else if(next.me.status!=='active')await historyCache.purge()
     else if(session.historyScope===next.historyScope&&localHistoryEpoch(next)!==localHistoryEpoch(session))
       await historyCache.enter(next.historyScope,localHistoryEpoch(next))
   }catch{} // The new document validates access and cache identity again.
 }
 location.reload()
}
async function establish(next){
 persist()
 resetRoom()
 session=next
 if(isGate)return platformGate.start(next)
 if(insidePanel&&(!sessionToken||!session?.xLogin?.handle)){
   $('#page').innerHTML=hint('请先在插件首页登录 X')
   return
 }
 globalThis.WtpUsage?.bind(next,sessionToken)?.catch(()=>{})
 globalThis.moderationState?.update()
 roomName=next.roomName||(next.me?'群组':'中途客栈')
 document.title=next.me&&next.roomId?roomName+' · 群组':'猫宁古耐 · 群组'
 if(!can()){
    if(session.me?.ban)await historyCache.pause()
    else await historyCache.purgeAll()
    showMembers('auth');connect()
    return
 }
 activeId=session.me.id
 memberNumber(session.me)
 rail();market()
 await updateState()
 connect()
}
async function logout(){
 persist()
 await api('/api/logout',{})
 await establish(await api('/api/me'))
}
async function boot(){
 try{theme=insidePanel?parent.document.documentElement.dataset.theme==='light':localStorage.getItem('night.light')==='1'}catch{}
 document.documentElement.classList.toggle('light',theme)
 minute=Math.floor(Date.now()/60000)+480
 try{await establish(await api('/api/me'))}
 catch(e){
   if(!isGate&&historyRejected(e))return
   setLive(false)
   $('#page').innerHTML=chunk((isGate?platformGate.tr('暂时无法验证登录状态','Sign-in is temporarily unavailable'):'暂时无法连接群组')+gap+esc(e.message)+gap+btn('retry',isGate?platformGate.tr('重新连接','Reconnect'):'重新连接'),'card')
 }
}
document.addEventListener('compositionstart',e=>{if(e.target.id==='draft')composing=true})
document.addEventListener('compositionend',()=>{composing=false;queueMicrotask(flushPaint)})
document.addEventListener('visibilitychange',()=>document.hidden?persist():sync())
window.addEventListener('pagehide',()=>{persist();stream?.close();stream=null})
window.addEventListener('pageshow',e=>{if(e.persisted)sync()})
window.addEventListener('online',sync)
window.addEventListener('offline',()=>setLive(false))
setInterval(()=>{minute=Math.floor(Date.now()/60000)+480;if(session?.me&&!document.hidden)sync()},15000)
postHost('ready')
boot()
