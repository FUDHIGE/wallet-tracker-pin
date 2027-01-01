// Mount the account portal on demand. The authenticated frame
// never forwards session tickets or group records to the parent.
;(()=>{
  'use strict'
  const $=id=>document.getElementById(id)
  const prefs=$('preferences')
  if(!prefs)return
  const en=()=>!!globalThis.WtpLang?.en
  const tr=(zh,english)=>en()?english:zh
  const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>'
  const item=(id,svg)=>'<button type="button" class="platformItem" id="'+id+'"><svg viewBox="0 0 24 24" aria-hidden="true">'+svg+'</svg><span></span>'+arrow+'</button>'
  const box=document.createElement('div')
  box.dataset.verbatim=''
  box.innerHTML='<div class="sheet"><button type="button" class="platformItem" id="privacyEntry" aria-expanded="false" aria-controls="privacyBody"><span></span><small></small>'+arrow+'</button>'+
    '<div id="privacyBody" hidden><p></p><p></p><p></p><p></p><div id="privacyActions"><span id="privacyStatus" role="status"></span><button type="button" id="privacyConfirm" hidden></button></div></div></div>'+
    '<section id="platformControls" hidden><h3><span></span><small>ADMIN</small></h3><div class="sheet">'+
    item('productEntry','<path d="M3 4v16h18M8 15v-3m5 3V6m5 9V9"/>')+
    item('platformEntry','<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14q4 1 4 6"/>')+
    item('opsEntry','<path d="M2 12h5l3-8 4 16 3-8h5"/>')+'</div></section>'
  const end=document.createElement('div')
  end.className='sheet'
  end.innerHTML='<a id="mnPrivacy" class="platformItem" target="_blank" rel="noopener noreferrer" href="privacy.html"></a><button class="platformItem" id="mnLogout" type="button"></button>'
  box.append(end)
  prefs.append(box)
  $('mnLogout').onclick=()=>{
    if(!frame||!info)return init()
    if(!confirm(tr('退出后，各功能和后台提醒会暂停。本机聊天缓存会清除，设置和云端记录保留。确定退出？','Sign out and pause all tools and background alerts? Local chat cache will be cleared. Your settings and server history will stay.')))return
    $('mnLogout').disabled=true
    send('logout')
  }
  const privacy=$('privacyEntry'),body=$('privacyBody'),action=$('privacyConfirm'),admin=$('platformControls')
  let frame=null,info=null,enabled=false,busy=false,mode='loading',epoch=0,trigger=null,failTimer,feedback=''
  const send=(action,fields={})=>frame?.contentWindow?.postMessage({circle:'settings',action,...fields},location.origin)
  function render(){
    $('mnPrivacy').href=en()?'privacy.html#en':'privacy.html#zh'
    $('mnPrivacy').textContent=tr('隐私政策与数据说明 ↗','Privacy & data use ↗')
    $('mnLogout').textContent=tr('退出当前账号','Sign out')
    $('mnLogout').disabled=mode==='loading'
    const can=!!info?.available
    privacy.querySelector('span').textContent=tr('使用数据与隐私','Usage & privacy')
    privacy.querySelector('small').textContent=mode==='loading'?'':enabled?tr('已开启','On'):tr('已关闭','Off')
    const p=body.querySelectorAll('p')
    p[0].textContent=tr('平台按账号代号保留最近登录活动日 30 天，并从已有入群、发言和分享等记录汇总运营数据。下面的选择仅控制本机插件统计。','Platform reports use the most recent sign-in activity day per pseudonymous account for 30 days, plus membership, message and sharing records. This choice controls optional extension reports only.')
    p[1].textContent=tr('插件统计默认关闭。开启后，本机约每 15 分钟将功能操作和提醒次数、启用状态、插件版本及系统类型汇总发送到香港服务器，用于改进插件。','Off by default. To improve the extension, we can send feature counts, alerts, enabled features, extension version and OS family to the Morning Goodnight server in Hong Kong about every 15 minutes.')
    p[2].textContent=tr('统计不含地址、交易金额、聊天或 AI 内容、网址和密钥。服务端用账号代号去重，平台管理员只看汇总。','Usage reports exclude addresses, transaction amounts, chat and AI content, browsing URLs and keys. Account pseudonyms prevent double counting. Only platform admins can view the totals.')
    p[3].textContent=tr('每日汇总保留 62 天，首次活跃日期保留用于计算留存。关闭会停止统计并清除本机未发数据，不影响任何功能或已提交的记录。','Daily counts are kept for 62 days. The first active date is retained for retention metrics. Turning this off stops collection and clears unsent counts without affecting features or previous reports.')
    $('privacyStatus').textContent=feedback||(mode==='loading'?tr('正在核对登录状态…','Checking account…'):
      can?enabled?tr('当前账号 · 本机已开启','On for this account here'):tr('仅对当前账号和本机生效','This account and device only'):
      enabled?tr('无法确认账号。可关闭此 Chrome 配置下所有账号的插件统计。','Account unavailable. You can turn off reports for every account in this Chrome profile.'):
      mode==='error'?tr('暂时无法连接，请重试','Connection unavailable'):
      tr('登录 X 后可开启','Available after X sign-in'))
    action.hidden=!can&&!enabled&&mode!=='error'
    action.disabled=busy
    action.dataset.enabled=String(enabled)
    action.textContent=enabled?!info?tr('全部关闭','Turn off all'):tr('关闭统计','Turn off'):can?tr('同意并开启','Agree & enable'):tr('重试','Retry')
    admin.hidden=!info?.admin
    admin.querySelector('h3 span').textContent=tr('平台管理','Platform admin')
    ;[['product','产品数据','Product analytics'],['platform','群组管理','Manage groups'],['ops','服务器运行状态','Server status']].forEach(([k,a,b])=>{
      $(k+'Entry').querySelector('span').textContent=tr(a,b)
    })
  }
  function leave(){
    if(!frame)return
    frame.hidden=true
    if(trigger&&!prefs.hidden)trigger.focus({preventScroll:true})
    trigger=null
  }
  function destroy(){
    clearTimeout(failTimer)
    frame?.remove()
    frame=info=trigger=null
    enabled=busy=false;mode='loading';feedback='';++epoch
    body.hidden=true
    privacy.setAttribute('aria-expanded','false')
    render()
  }
  async function unavailable(state){
    const id=++epoch
    clearTimeout(failTimer)
    leave();info=null;busy=false
    const local=await globalThis.WtpUsage?.status()
    if(id!==epoch)return
    mode=state;enabled=!!local?.enabled;render()
  }
  function init(){
    destroy()
    if(prefs.hidden)return
    if(chrome.extension.inIncognitoContext)return void unavailable('signedOut')
    frame=document.createElement('iframe')
    frame.id='platformFrame'
    frame.hidden=true
    frame.title=tr('平台管理','Platform admin')
    frame.src=chrome.runtime.getURL('circle/portal.html')
    $('dashboard').append(frame)
    failTimer=setTimeout(()=>void unavailable('error'),18000)
  }
  window.addEventListener('message',e=>{
    if(!frame||prefs.hidden||e.source!==frame.contentWindow||e.origin!==location.origin||e.data?.circle!=='settings')return
    const msg=e.data
    if(msg.action==='logoutFailed'){render();alert(tr('无法退出，请检查网络后重试','Could not sign out. Check your connection and retry.'));return}
    if(msg.action==='back'){
      leave();info=null;enabled=false;busy=false;feedback='';mode='loading';++epoch;render();return
    }
    if(msg.action==='signedOut'||msg.action==='unavailable')return void unavailable(msg.action==='signedOut'?'signedOut':'error')
    if(msg.action!=='status')return
    clearTimeout(failTimer)
    ++epoch;mode='ready';info=msg;enabled=!!msg.enabled;busy=false;feedback='';render()
  })
  for(const k of ['product','platform','ops']){
    $(k+'Entry').addEventListener('click',e=>{
      if(!info?.admin||!frame||!frame.hidden)return
      trigger=e.currentTarget
      frame.hidden=false
      frame.focus()
      send(k)
    })
  }
  privacy.addEventListener('click',()=>{
    body.hidden=!body.hidden;privacy.setAttribute('aria-expanded',String(!body.hidden))
    if(!body.hidden)body.scrollIntoView({block:'nearest'})
  })
  action.addEventListener('click',async e=>{
    if(!e.isTrusted||busy||body.hidden||action.hidden)return
    if(!info?.available&&!enabled){init();privacy.click();return}
    const id=epoch,next=!enabled
    busy=true;feedback='';render()
    try{
      const outcome=await WtpUsage.set(info?.uid??null,info?.room??null,next)
      if(id!==epoch)return
      const state=await WtpUsage.status(info?.uid??null,info?.room??null)
      if(id!==epoch)return
      if(outcome?.enabled!==next||state?.enabled!==next||info?.available&&!state?.available)throw Error()
      enabled=next
    }catch{
      if(id===epoch)feedback=tr('保存失败，请重新打开设置','Reopen settings and try again')
    }finally{if(id===epoch){busy=false;render()}}
  })
  new MutationObserver(init).observe(prefs,{attributes:true,attributeFilter:['hidden']})
  new MutationObserver(()=>send('theme',{light:document.documentElement.dataset.theme==='light'})).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(!frame||!frame.hidden||prefs.hidden||busy||mode==='loading'||area!=='local'||!changes.tideUsageDecisionsV2)return
    const id=epoch
    WtpUsage.status(info?.uid??null,info?.room??null).then(state=>{
      if(id===epoch&&!busy&&state){enabled=!!state.enabled;render()}
    })
  })
  globalThis.WtpLang?.listen(render)
  if(!prefs.hidden&&globalThis.Tide?.page()==='preferences')init()
  else render()
  // On browser restart the session gate is gone. For a previous opt-in only,
  // let the original login transport restore the matching account once. No
  // telemetry is buffered until that check completes. Close the frame immediately.
  let restore
  async function resume(){
    if(frame||restore||chrome.extension.inIncognitoContext)return
    const saved=await WtpUsage.status()
    if(!saved.enabled||saved.available)return
    if(frame||restore)return
    const f=restore=document.createElement('iframe')
    f.hidden=true
    f.title=tr('核对使用统计授权','Check usage consent')
    f.src=chrome.runtime.getURL('circle/portal.html')
    function end(){
      clearTimeout(timer)
      window.removeEventListener('message',received)
      f.remove()
      restore=null
    }
    function received(e){
      if(e.source===f.contentWindow&&e.origin===location.origin&&e.data?.circle==='settings'&&
        ['signedOut','status','unavailable'].includes(e.data.action))end()
    }
    const timer=setTimeout(end,18000)
    window.addEventListener('message',received)
    document.body.append(f)
  }
  resume().catch(()=>{})
})()
