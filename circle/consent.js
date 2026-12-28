// A one-time, optional notice in the admitted member's chat. The worker
// serializes claims across windows. No claim is made in a settings iframe.
'use strict'
;(()=>{
  if(!extensionPage||!globalThis.WtpUsage||chrome.extension?.inIncognitoContext)return
  const panel=document.getElementById('panel'),page=document.getElementById('page')
  const language=mode=>mode==='en'||mode!=='zh-CN'&&!/^zh\b/i.test(chrome.i18n?.getUILanguage?.()||navigator.language)
  const markup='<div class="unBody"><div class="unHead">'+
    '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c5-2.5 8-7 8-12V5l-8-3-8 3v5c0 5 3 9.5 8 12Z"/><path d="m8.5 11.5 2.5 2.5 4.5-5"/></svg>'+
    '<strong id="usageTitle"></strong></div><p id="usagePurpose"></p>'+
    '<details><summary></summary><p></p><p></p></details></div>'+
    '<div class="unActions"><button type="button" id="usageDecline"></button>'+
    '<button type="button" id="usageAccept"></button></div>'
  function keepScroll(fn){
    const stream=page.querySelector(':scope > #stream')
    const bottom=stream&&stream.scrollHeight-stream.clientHeight-stream.scrollTop<2
    fn()
    if(bottom)stream.scrollTop=stream.scrollHeight
  }
  function translate(card,en){
    const tr=(z,e)=>en?e:z
    card.lang=en?'en':'zh-CN'
    card.querySelector('strong').textContent=tr('帮助我们改进猫宁古耐','Help improve the extension')
    const p=card.querySelectorAll('p')
    p[0].textContent=tr('是否向香港服务器分享功能使用和提醒次数、启用状态、插件版本及系统类型？按账号代号去重，不含钱包地址和聊天内容。可随时关闭。','Share usage and alert counts, feature states, OS and version with our Hong Kong server? We use account codes, no wallets or chats. Opt out anytime.')
    card.querySelector('summary').textContent=tr('使用数据与隐私','Usage & privacy')
    p[1].textContent=tr('仅对本机当前账号生效。约每 15 分钟汇总一次，不含地址、交易金额、聊天或 AI 内容、网址和密钥。每日统计保留 62 天，另存首次活跃日期以计算留存。','Only for this account in this Chrome profile. Reports every 15 minutes exclude addresses, amounts, chat and AI content, URLs and keys. Daily counts are kept for 62 days. We retain the first active date to measure returns.')
    p[2].textContent=tr('在「全局设置 → 使用数据与隐私」更改选择。关闭后清除未发统计，不影响已提交的数据或任何功能。无论是否参与，平台均从已有的入群、发言和分享等记录汇总群组运营数据。','Change this in Settings → Usage & privacy. Turning it off clears unsent counts without affecting prior reports or any features. Platform totals always summarize existing membership, message and sharing records.')
    card.querySelector('#usageDecline').textContent=tr('暂不开启','Not now')
    card.querySelector('#usageAccept').textContent=tr('同意并开启','Agree & enable')
  }
  let revoke
  const stop=()=>revoke?.()
  async function start(info,binding){
    stop()
    const token=sessionToken,uid=info.me.id,room=info.roomId
    if(!token||!uid||!room)return
    let ended=false,pending=false,card,offer,busy=false,en
    const controller=new AbortController(),opts={signal:controller.signal}
    const observer=new MutationObserver(check)
    const valid=()=>!ended&&can()&&session.me.id===uid&&session.roomId===room&&sessionToken===token&&!groupSwitching
    function stopHere(){
      if(ended)return
      ended=true;controller.abort();observer.disconnect()
      chrome.storage.onChanged.removeListener(changed)
      card?.remove()
      if(revoke===stopHere)revoke=null
    }
    revoke=stopHere
    function changed(changes,area){
      if(area==='session'){
        const state=changes[groupStoragePrefix+'usageStateV1']
        if(changes[sessionName]||state&&offer&&state.newValue?.offer!==offer)stopHere()
      }
      if(area==='local'&&changes.wtpLanguage){
        en=language(changes.wtpLanguage.newValue)
        if(card)keepScroll(()=>translate(card,en))
      }
    }
    function visible(){
      return ready&&!memberView&&place==='chat'&&panelActive&&!document.hidden&&!page.inert&&
        !document.getElementById('mnWarning')&&!!page.querySelector(':scope > .roomHead')?.getClientRects().length
    }
    function add(){
      // A chat refresh can replace its header. Preserve the original notice,
      // editor and scroll position. Never pull a reader out of history.
      const stream=page.querySelector(':scope > #stream')
      if(!stream||card.isConnected)return
      keepScroll(()=>stream.before(card))
    }
    function check(){
      if(!valid())return stopHere()
      if(card){
        if(!card.isConnected){
          if(visible())add()
          else stopHere()
        }
        return
      }
      if(!pending&&visible())void show().catch(stopHere)
    }
    async function show(){
      pending=true
      const result=await WtpUsage.offer(uid,room)
      if(!result?.offer||!valid()||!visible())return stopHere()
      offer=result.offer
      card=document.createElement('section')
      card.id='usageNotice'
      card.setAttribute('aria-labelledby','usageTitle')
      card.setAttribute('aria-describedby','usagePurpose')
      card.innerHTML=markup
      translate(card,en)
      card.querySelector('details').addEventListener('toggle',e=>{
        if(e.target.open){
          // Keep the disclosure heading available when the long text scrolls.
          const pane=card.querySelector('.unBody')
          if(pane.scrollHeight>pane.clientHeight)pane.scrollTop+=e.target.getBoundingClientRect().top-pane.getBoundingClientRect().top
        }else card.querySelector('.unBody').scrollTop=0
      })
      card.addEventListener('click',async e=>{
        const b=e.target.closest('button')
        if(!b||!e.isTrusted||busy||!valid()||!visible()||!card.isConnected)return
        busy=true
        for(const el of card.querySelectorAll('button'))el.disabled=true
        const on=b.id==='usageAccept'
        const result=await WtpUsage.answer(uid,room,offer,on)
        if(!ended&&valid()&&!result?.available)toast(en?'Check your choice in Settings → Usage & privacy.':'请在全局设置的「使用数据与隐私」确认选择')
        stopHere()
      })
      add()
    }
    try{
      const state=await binding
      if(!valid()||!state?.available||state.enabled)return stopHere()
      chrome.storage.onChanged.addListener(changed)
      const pref=await chrome.storage.local.get('wtpLanguage')
      if(!valid())return stopHere()
      en??=language(pref.wtpLanguage)
      window.addEventListener('message',e=>{
        if(e.origin===location.origin&&e.source===parent&&e.data?.circle==='context')check()
      },opts)
      document.addEventListener('visibilitychange',check,opts)
      observer.observe(page,{childList:true,attributes:true,attributeFilter:['inert']})
      observer.observe(panel,{childList:true})
      check()
    }catch{stopHere()}
  }
  globalThis.usageNotice=Object.freeze({start,stop})
})()
