// Reuse the authenticated transport in an isolated settings document. No chat
// startup, market requests, SSE connections or changes to read receipts.
'use strict'
let session=null,memberView='portal',roomMembers=[]
;(()=>{
  if(!insidePanel||chrome.extension.inIncognitoContext)return
  let generation=0,view=''
  const send=(action,info={})=>postHost('settings',{action,...info})
  function reset(){
    ++generation
    window.closeProductDashboard()
    menu='';view='';session=null
    $('#page').inert=false
    $('#overlay').replaceChildren()
    $('output').className=''
  }
  function back(){
    reset()
    send('back')
    void status()
  }
  async function status(){
    const id=++generation
    try{
      await sessionReady
      if(id!==generation)return
      if(!sessionToken){send('signedOut');return}
      const ticket=sessionToken
      const info=await api('/api/me?view=settings&platform=1')
      if(id!==generation||ticket!==sessionToken)return
      if(!info?.me){await replaceTicket(ticket,'');send('signedOut');return}
      session=info
      const permitted=await globalThis.WtpUsage?.bind(info,ticket)
      if(id!==generation||ticket!==sessionToken)return
      send('status',{admin:info.platformAdmin===true,uid:info.me.id,room:info.roomId,
        available:!!permitted?.available,enabled:!!permitted?.enabled})
    }catch{
      if(generation===id)send('unavailable')
    }
  }
  const applyTheme=light=>document.documentElement.classList.toggle('light',!!light)
  applyTheme(parent.document.documentElement.dataset.theme==='light')
  window.addEventListener('message',async e=>{
    if(e.source!==parent||e.origin!==location.origin||e.data?.circle!=='settings')return
    const {action,light}=e.data
    if(action==='theme'){applyTheme(light);return}
    if(action==='logout'){
      const ticket=sessionToken
      try{
        await sessionReady
        if(!ticket||ticket!==sessionToken)return status()
        await api('/api/logout',{})
        if(!sessionToken){reset();send('signedOut')}
      }catch{send('logoutFailed')}
      return
    }
    if(action==='refresh'&&!view){reset();void status();return}
    if(action==='back'){back();return}
    if(!session?.me||session.platformAdmin!==true||view||!['product','platform','ops'].includes(action))return
    view=action
    if(action==='product'){
      if(!window.openProductDashboard({close:back}))back()
    }else openGroups(action,back)
  })
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='session'&&changes[sessionName])back()
  })
  window.addEventListener('pagehide',reset)
  void status()
})()
