// This script lives only in GMGN's isolated world. It receives a Boolean, never the session.
;(()=>{
 if(globalThis.WtpContentAccess)return
 let open=false,rev=0
 const listeners=new Set()
 globalThis.WtpContentAccess=Object.freeze({get open(){return open},on(fn){listeners.add(fn)}})
 async function refresh(){
   const n=++rev
   let yes=false
   try{yes=(await chrome.runtime.sendMessage({accountCheckV1:true}))?.ok===true}catch{}
   if(!chrome.runtime?.id||n!==rev||open===yes)return
   open=yes
   for(const fn of listeners)try{fn()}catch{}
 }
 chrome.runtime.onMessage.addListener((m,s)=>{if(s.id===chrome.runtime.id&&m?.accountRefreshV1===true)void refresh()})
 window.addEventListener('pageshow',()=>void refresh())
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh()})
 void refresh()
})()
