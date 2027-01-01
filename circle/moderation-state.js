'use strict'
// Restrictions come from /me. The local clock only draws a countdown. Access
// resumes after the service confirms expiry or the owner's decision.
;(()=>{
  let until=0, deadline=0, requested=0, timer
  const muted=()=>!!(can()&&session.me.mute)
  const rightsChanged=(a,b)=>groupModeration.signature(a)!==groupModeration.signature(b)
  function remaining(){
    const total=Math.max(0,Math.ceil((deadline-performance.now())/1000))
    if(!total)return '正在确认状态…'
    const days=Math.floor(total/86400),pad=n=>String(n).padStart(2,'0')
    return (days?days+' 天 ':'')+[Math.floor(total/3600)%24,Math.floor(total/60)%60,total%60].map(pad).join(':')
  }
  const countdown=()=>'<span class="mnRestrictionClock" role="timer">'+remaining()+'</span>'
  function tick(){
    clearTimeout(timer)
    if(!until||groupSwitching)return
    const left=deadline-performance.now()
    const value=remaining()
    for(const el of $$('.mnRestrictionClock'))el.textContent=value
    if(left<=0){
      if(!document.hidden&&requested!==until){requested=until;void sync()}
      return
    }
    if(!document.hidden)timer=setTimeout(tick,Math.min(1000,Math.ceil(left)))
  }
  function muteNotice(){
    const info=session.me.mute
    return '<div class="mnMute" role="status">'+
      '<div class="mnRestrictionHead">'+I('Clock',15)+'<strong>禁言中</strong>'+countdown()+'</div>'+
      '<div class="mnReason">'+esc(info.reason)+'</div>'+
      '<div class="mnHint">可以继续阅读，禁言结束后自动恢复发言。</div></div>'
  }
  function ban(s){
    if(!s?.me?.ban)return ''
    return '<span class="mnBlocked"><span class="mnReason">'+esc(s.me.ban.reason)+'</span>'+
      '剩余 '+countdown()+'<br>期满自动恢复，期间仍保留群内名额。</span>'
  }
  function departure(s){
    const d=s?.me?.departure
    if(!d)return ''
    const room=d.roomName?'「'+esc(d.roomName)+'」':'原群组'
    return '<span class="mnBlocked">'+
      (d.kind==='kick'?'已被移出'+room+(s.platformLogin?'。重新加入需要新的邀请码。':'。重新加入需要新的邀请码和审核。'):
       '已被'+room+'永久封禁。群主解除封禁后可以重新申请。')+
      '<span class="mnReason">'+esc(d.reason)+'</span></span>'
  }
  // A warning stays visible until acknowledged, including after a reload.
  // The timestamp binds the acknowledgement to this exact warning.
  function warning(notice){
    const old=$('#mnWarning')
    if(old&&notice&&old.dataset.at===String(notice.at))return
    old?.remove()
    if(!notice)return
    const el=document.createElement('section')
    el.id='mnWarning'
    el.setAttribute('role','alert')
    el.dataset.at=String(notice.at)
    el.innerHTML='<div class="mnRestrictionHead">'+I('TriangleAlert',16)+
      '<strong>群管理警告</strong>'+flex+'<button type="button">我知道了</button></div>'+
      '<div class="mnReason">'+esc(notice.reason)+'</div>'
    const button=el.querySelector('button')
    button.addEventListener('click',async()=>{
      if(!el.isConnected||button.disabled||notice.at!==session?.me?.warning?.at)return
      button.disabled=true
      try{
        await api('/api/admin/manage',{action:'ack',at:notice.at})
        el.remove()
      }catch(e){
        if(el.isConnected){button.disabled=false;toast(e.message)}
      }finally{void sync()}
    })
    $('#panel').prepend(el)
  }
  function update(previous){
    const me=session?.me
    const restriction=me?.ban||me?.mute
    until=restriction?.until||0
    deadline=performance.now()+until-(session?.serverNow??Date.now())
    tick()
    warning(can()&&me.warning)
    if(!previous)return
    if(JSON.stringify(previous.me?.mute)!==JSON.stringify(me?.mute)&&ready){
      // A composition event cannot complete after the editor is detached.
      // Keep its existing draft and do not reopen a pending send dialog.
      if(muted()){
        if(['call','previewShare','plus','choose','walletInput','draftList'].includes(menu))closeMenu()
        composing=false
      }
      if(!memberView&&isRoom())composer()
      schedulePaint()
    }
    if(memberView==='auth'&&(JSON.stringify(previous.me?.ban)!==JSON.stringify(me?.ban)||
        JSON.stringify(previous.me?.departure)!==JSON.stringify(me?.departure)))showMembers('auth')
  }
  function reset(){
    clearTimeout(timer)
    until=deadline=requested=0
    warning(null)
  }
  globalThis.moderationState=Object.freeze({update,reset,rightsChanged,muted,composer:muteNotice,ban,departure})
})()
