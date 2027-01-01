// Trusted extension documents only. A counter name is the largest unit of
// information passed to the worker. Never read a label, href, field or text.
(()=>{
  'use strict'
  if(location.protocol!=='chrome-extension:'||chrome.extension?.inIncognitoContext)return
  const key='tideUsageGateV1', group=location.pathname==='/circle/index.html'
  const portal=location.pathname==='/circle/portal.html'
  const empty={available:false,enabled:false}
  let nonce='', proof='', seq=0, revision=0
  const outstanding=new Set()
  function permit(next){
    if(nonce!==next)outstanding.clear()
    nonce=next||''
  }
  async function read(){
    const rev=++revision
    try{
      const result=await chrome.storage.local.get(key)
      if(rev===revision)permit(result[key])
    }catch{if(rev===revision)permit('')}
  }
  async function ask(op,body){
    try{return await chrome.runtime.sendMessage({usageV1:1,op,...body})||empty}
    catch{return empty}
  }
  async function bind(info,token){
    if(!group&&!portal)return empty
    const now=++seq
    if(!token){proof='';outstanding.clear();return empty}
    try{
      const next=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),v=>v.toString(16).padStart(2,'0')).join('')
      if(now!==seq)return empty
      if(proof!==next)outstanding.clear()
      proof=next
      const active=info?.me?.status==='active'||!!info?.xLogin?.handle||info?.xBound===true
      const state=await ask('bind',{proof,uid:active?info.me.id:null,room:active?(info.roomId??0):null,platform:info?.platformLogin===true})
      if(now===seq)await read()
      return state
    }catch{return empty}
  }
  function record(...names){
    if(!nonce||portal||group&&!proof)return
    const counts=Object.fromEntries(names.map(n=>[n,1]))
    void ask('count',{gate:nonce,counts,...(group?{proof}:{})})
  }
  chrome.storage.onChanged.addListener((c,area)=>{
    if(area==='local'&&c[key]){revision++;permit(c[key].newValue)}
  })
  void read()
  globalThis.WtpUsage=Object.freeze({
    bind, record,
    offer:(uid,room)=>group&&proof?ask('offer',{uid,room,proof}):empty,
    answer:(uid,room,offer,enabled)=>group&&proof?ask('answer',{uid,room,proof,offer,enabled}):empty,
    status:(uid,room)=>ask('status',{uid,room}),
    async set(uid,room,enabled){
      if(enabled===false)permit('')
      const result=await ask('set',{uid,room,enabled})
      await read()
      return result
    },
    // Keep a local marker only until a submitted Call is verified. A sync of
    // historical messages or a second window must not count it a second time.
    sent(share,wallet,call,clientId){
      if(!nonce||!group||!proof)return
      if(call&&clientId){
        outstanding.add(clientId)
        if(outstanding.size>500)outstanding.delete(outstanding.values().next().value)
      }
      record('chat_send',...(share?['chat_token']:[]),...(wallet?['chat_wallet']:[]))
    },
    verified(clientId){
      if(outstanding.delete(clientId))record('call_ok')
    },
    marker:()=>nonce,
  })
  if(portal)return
  document.addEventListener('click',e=>{
    if(!nonce||!e.isTrusted||document.hidden)return
    const button=e.target.closest?.('button,a,[role="button"],[role="tab"],input[type="checkbox"]')
    if(!button||button.disabled||button.id==='privacyEntry'||button.id==='privacyConfirm')return
    let kind=''
    if(group){
      if(button.matches('[data-do="tab:coins"]'))kind='coins_view'
      if(button.matches('[data-do="tab:ranks"]'))kind='rank_view'
      if(button.closest('.cmTopic')&&button.matches('.cmSymbol,.cmTitle,.cmDetails,.cmOpen'))kind='coins_open'
    }else{
      if(button.id==='add'&&location.pathname==='/popup.html')kind='alert_rule'
      if(button.id==='tab-hotSearch')kind='hot_view'
      if(button.id==='tab-watch')kind='watch_view'
      if(button.id==='tab-compose')kind='pump_open'
    }
    record('active',...(kind?[kind]:[]))
  },{capture:true,passive:true})
  if(group)document.addEventListener('keydown',e=>{
    if(nonce&&e.isTrusted&&!document.hidden&&!e.repeat&&!e.isComposing&&!e.shiftKey&&e.key==='Enter'&&e.target.id==='draft')record('active')
  },{capture:true,passive:true})
})()
