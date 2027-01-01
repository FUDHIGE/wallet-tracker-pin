// The gate runs in a dedicated extension frame. It never reads group
// messages, writes read receipts or opens a market feed.
'use strict'
const isGate=insidePanel && new URLSearchParams(location.search).get('global')==='1'
const platformGate=(()=>{
  let en=false,version=0,grant=null,consent=null
  const tr=(zh,english)=>en?english:zh
  function locale(mode){
    en=mode==='en'||mode!=='zh-CN'&&!/^zh\b/i.test(chrome.i18n?.getUILanguage?.()||navigator.language)
    document.documentElement.lang=en?'en':'zh-CN'
  }
  const langReady=isGate ? chrome.storage.local.get('wtpLanguage').then(v=>locale(v.wtpLanguage)).catch(()=>locale()) : Promise.resolve()
  async function publish(){
    const ok=grant
    if(!ok||sessionToken!==ok.token||ok.token!==await activeTicket()||grant!==ok)return
    postHost('global-ready',{uid:ok.uid,proof:ok.proof})
  }
  function ask(info,offer){
    const page=$('#page')
    const title=tr('帮助我们改进猫宁古耐','Help improve Morning Goodnight')
    const feature=tr('向香港服务发送操作和提醒次数、启用状态、插件版本和系统类型。平台管理员只看汇总。','Our Hong Kong service receives feature and alert counts, enabled features, extension version and OS family. Admins see totals only.')
    const excluded=tr('钱包地址、交易金额、聊天和 AI 内容、浏览网址、API Key。','Wallet addresses, amounts, chat and AI content, browsing URLs or API keys.')
    page.innerHTML='<div class="authChoice scroll" id="usageNotice" aria-labelledby="usageTitle">'+
      '<div class="authBadge">'+I('ShieldCheck',17)+tr('使用数据与隐私','Usage & privacy')+'</div>'+
      '<h2 id="usageTitle">'+title+'</h2>'+
      '<p>'+tr('是否同意分享功能使用情况？两种选择都可以继续使用插件。','Share how you use this extension? Both choices let you continue.')+'</p>'+
      '<div class="card"><b>'+I('ChartLine',16)+tr('平台能看到什么？','What is reported?')+'</b><p>'+feature+'</p></div>'+
      '<div class="card"><b>'+I('LockKeyhole',16)+tr('统计不包含哪些信息？','Excluded from analytics')+'</b><p>'+excluded+'</p></div>'+
      '<details><summary>'+tr('查看详情与保存期限','Data & retention')+'</summary><p>'+
      tr('开启后，约每 15 分钟向香港服务器发送功能使用和提醒次数、启用状态、系统类型及版本。按账号代号去重，日计数保存 62 天，另存首次活跃日用于留存分析。','If enabled, feature and alert counts, enabled states, OS type and version are sent to Hong Kong about every 15 minutes. Daily counts use a pseudonymous account code and are kept for 62 days. The first active date is stored separately for retention analysis.')+
      '</p><p>'+tr('在全局设置可随时关闭，届时会清除待发送的统计，已上报的数据按原期限保存。平台仍按现有登录和群组记录汇总运营数据。','Opt out in Settings at any time. Unsent counts will be cleared. Prior reports keep their retention period. Account and group operations are still summarized from service records.')+'</p></details>'+
      '<div class="unActions"><button type="button" id="usageAccept">'+tr('同意并开启','Agree & enable')+'</button>'+
      '<button type="button" id="usageDecline">'+tr('暂不开启','Not now')+'</button></div></div>'
    const card=$('#usageNotice')
    let busy=false
    card.addEventListener('click',async e=>{
      const b=e.target.closest('button')
      if(!e.isTrusted||!b||busy||!consent||!card.isConnected)return
      const own=consent
      busy=true
      for(const item of card.querySelectorAll('button'))item.disabled=true
      const enabled=b.id==='usageAccept'
      const result=await WtpUsage.answer(info.me.id,info.roomId,offer,enabled).catch(()=>null)
      if(own!==consent||!card.isConnected)return
      if(result?.available)return own.finish()
      // An expired offer never opts the user in. Access stays independent.
      if(!enabled)return own.finish()
      toast(tr('未能保存，暂不开启。稍后可在设置中重试。','Could not save. Analytics stays off. Retry in settings.'))
      return own.finish()
    })
  }
  async function start(info){
    const rev=++version
    grant=consent=null
    await langReady
    if(rev!==version)return
    if(!info.me||!info.xLogin?.handle||!sessionToken){
      if(!info.me&&sessionToken)return location.reload()
      return showMembers('global')
    }
    const uid=info.me.id,token=sessionToken
    const proof=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),v=>v.toString(16).padStart(2,'0')).join('')
    const current=()=>rev===version&&token===sessionToken&&session===info
    async function finish(){
      if(!current())return
      consent=null
      grant={uid,token,proof}
      $('#page').innerHTML=hint(tr('已登录，正在打开工具箱…','Signed in. Opening the toolbox…')+gap+btn('retry',tr('重试','Retry')))
      await publish()
    }
    const state=await globalThis.WtpUsage?.bind(info,token)?.catch(()=>null)
    if(!current())return
    if(!state?.available||state.enabled||state.decided)return finish()
    const ticket=await WtpUsage.offer(uid,info.roomId).catch(()=>null)
    if(!current())return
    if(!ticket?.offer)return finish()
    consent={info,token,finish,offer:ticket.offer}
    ask(info,ticket.offer)
  }
  if(isGate){
    document.documentElement.classList.add('authGate')
    window.addEventListener('message',e=>{
      if(e.origin===location.origin&&e.source===parent&&e.data?.circle==='context'&&grant)void publish()
    })
    chrome.storage.onChanged.addListener(async(changes,area)=>{
      if(area!=='local')return
      const current=consent
      if(changes.wtpLanguage){
        locale(changes.wtpLanguage.newValue)
        if(current)ask(current.info,current.offer)
        else if(!grant&&document.querySelector('[data-member=xStart]')&&document.querySelector('#globalWelcome'))showMembers('global')
      }
      if(current&&changes.tideUsageDecisionsV2){
        const state=await WtpUsage.bind(current.info,current.token).catch(()=>null)
        if(consent===current&&state?.decided)await current.finish()
      }
    })
  }
  return {tr,start}
})()
