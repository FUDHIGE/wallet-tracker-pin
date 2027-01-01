'use strict';
// Keep records keyed by database id. Message indexes and member numbers are per-session.
const callRows=new Map(), callByCoin=new Map(), callByMember=new Map()
// A mention and a verified Call can belong to the same message, but have
// different baselines. A mention never triggers a Call badge or a notification.
const mentionRows=new Map(), rankFilters=new Map()
let rankBoard='calls', mentionSupport=null
let expiredMentions=[], nextMentionBatch=0
const manualRequests=new Set(), manualPending=new Set()
let follows=new Map(), notices=[], alertTimer, favoriteKind='', callCache='', callUnavailable=false, callEpoch=0
function circleMarketStatus(){
  if(session?.marketAuthFailed)return session.platformAdmin?'GMGN 授权失败，请检查服务端 API 配置和访问权限。':'行情授权失败，请联系平台管理员。'
  if(!session?.marketReady)return session?.platformAdmin?'请先在群组服务端配置 GMGN API，配置完成后重新连接。':'平台管理员尚未配置行情服务，普通聊天不受影响。'
  return '群组行情已配置'
}
const callKeyName=()=>storageKey()+'.favorites'
const callOf=m=>callRows.get(m?.dbId)
const mentionOf=m=>mentionRows.get(m?.dbId)
const verifiedCall=m=>callOf(m)?.status==='verified'
const followed=n=>n>0&&follows.has(memberIds[n])
const followInfo=n=>follows.get(memberIds[n])
const alertCount=()=>notices.filter(a=>a.unread).length
const bellInfo=()=>alertCount()?' · '+alertCount()+' 未读':''
const callNumber=v=>Number.isFinite(v)&&v>=0
const callValue=v=>callNumber(v)?money(v):'—'
const callMultiple=(cap,base)=>Number.isFinite(base)&&base>0&&callNumber(cap)&&Number.isFinite(cap/base)?cap/base:null
const multipleText=(v,estimated=false)=>callNumber(v)?(estimated?'≈':'')+v.toFixed(2)+'×':'—'
const mult=(v,estimated=false)=>callNumber(v)?'<strong class="'+(v>=1?'green':'red')+'">'+multipleText(v,estimated)+'</strong>':'—'
const callTime=ms=>ms?postTime({createdAt:ms,t:toTime(ms)}):'—'
const callLabel=c=>c.status==='verified'?(c.first?(c.provisional?'暂列首 Call':'首 Call'):'实盘 Call'):({pending:'核验中',review:'待复核',rejected:'未通过'})[c.status]||'待核'
// Keep pending checks in the author's records without labelling ordinary chat.
const shownCall=m=>verifiedCall(m)||(!supportsAutoCall()&&!!callOf(m))
const callBadge=m=>shownCall(m)?B('detail:'+m.id,callLabel(callOf(m)),'badge call-'+callOf(m).status):''
const callMessage=c=>logs[indices.get(c?.id)]
const holdingLabel=c=>c.holding===true?'核验时持有':c.holding===false?'核验时清仓':'持仓待核'
const callQuoteTTL=120000
let quoteExpiryTimer
// A visible, previously stale Call can use the normal on-screen quote feed.
// Only the same chain and complete contract can contribute a new market cap.
function callQuote(c){
  const k=callMessage(c)?.k,q=k&&quotes.get(k)
  const latest=q&&quoteTicks.has(q)&&q.chain===net(k)&&q.address===full(k)&&q.updatedAt>c.updatedAt&&q.marketCap>0
  const cap=latest?q.marketCap:c.current??c.lastCurrent, updatedAt=latest?q.updatedAt:c.updatedAt
  const expires=quoteDeadline(latest?q:c,callQuoteTTL)
  const fresh=cap>0&&(latest||c.current!=null)&&quoteTick()<expires
  // Keep a foreground spike through the next tick, before the server's
  // periodic results arrive. A retracement should not lower a recorded high.
  if(latest&&c.peak!=null&&Number.isFinite(cap)&&cap>c.peak)c.peak=cap
  return {...c,updatedAt,expires,current:fresh?cap:null,lastCurrent:fresh?null:cap}
}
function watchCallQuotes(rows){
  clearTimeout(quoteExpiryTimer)
  const next=rows.reduce((ms,c)=>c.current==null?ms:Math.min(ms,c.expires),Infinity)
  if(!Number.isFinite(next))return
  quoteExpiryTimer=setTimeout(()=>{
    if(ready&&panelActive&&!document.hidden&&!memberView&&(place==='ranks'||place==='detail'))schedulePaint()
  },Math.max(1,next-quoteTick()+10))
}
function allowCallRetry(c,n){
  if(globalThis.moderationState?.muted())return false
  return n===0 ? (c.retryable||c.status==='review') : owner()&&!c.automatic&&c.status==='review'
}
function closeCallAlert(){clearTimeout(alertTimer);$('#specialAlert')?.remove()}
function resetCalls(){
  clearTimeout(quoteExpiryTimer)
  callEpoch++;callRows.clear();callByCoin.clear();callByMember.clear();follows.clear();notices=[]
  mentionRows.clear();rankFilters.clear();rankBoard='calls';mentionSupport=null
  expiredMentions=[];nextMentionBatch=0
  manualRequests.clear();manualPending.clear()
  closeCallAlert();callCache='';favoriteKind='';rankDays=1;rankMode='当前';callUnavailable=false
}
function restoreFavorites(){
  try{
    const data=JSON.parse(localStorage.getItem(callKeyName())||'{}')
    follows=new Map((data.follows||[]).filter(([id,v])=>id!==activeId&&['正指','反指'].includes(v?.kind)))
    notices=(data.notices||[]).filter(v=>Number.isSafeInteger(v.id)&&['正指','反指'].includes(v.kind))
  }catch{}
}
function saveFavorites(){
  try{localStorage.setItem(callKeyName(),JSON.stringify({follows:[...follows],notices}))}
  catch{toast('无法保存收藏与提醒，请检查本地存储空间')}
}
window.addEventListener('storage',e=>{
  if(ready&&activeId&&can()&&e.key===callKeyName()){restoreFavorites();schedulePaint()}
})
async function syncCalls(){
  const uid=activeId, epoch=callEpoch
  if(!uid||!can())return
  const started=quoteTick()
  let data
  try{data=await api('/api/calls')}
  catch(e){
    if(uid!==activeId||epoch!==callEpoch)return
    if([401,403].includes(e.status))throw e
    if(!callUnavailable){callUnavailable=true;schedulePaint()}
    return
  }
  if(uid!==activeId||epoch!==callEpoch)return
  historyState.missingCall=data.calls.some(c=>!indices.has(c.id))
  if(historyState.missingCall&&historyState.earlier&&!historyState.loading)resumeHistory(true)
  const rows=data.calls.filter(c=>callMessage(c)?.k).sort((a,b)=>a.id-b.id)
  // Resolve only messages actually loaded for this account and room. syncCalls
  // runs again after older history loads. Never fetch old chats in the background
  // solely for an inactive leaderboard.
  const mentions=Array.isArray(data.mentions)?data.mentions.filter(c=>{
    const m=callMessage(c)
    return m?.k&&firstByContract.get(m.k)===m.id
  }):null
  const stamp=JSON.stringify([session.marketReady,session.marketAuthFailed,quoteStamp(data.serverNow),rows,mentions])
  if(stamp===callCache&&!callUnavailable)return
  anchorQuotes(started,data,rows)
  for(const c of rows)preserveQuoteAge(c,callRows.get(c.id))
  mentionSupport=!!mentions
  if(mentions){
    anchorQuotes(started,data,mentions)
    for(const c of mentions)preserveQuoteAge(c,mentionRows.get(c.id))
  }
  mentionRows.clear()
  for(const c of mentions||[])mentionRows.set(c.id,c)
  if(!callCache)restoreFavorites()
  callCache=stamp;callUnavailable=false
  callRows.clear();callByCoin.clear();callByMember.clear();manualPending.clear()
  let latest
  const seen=new Set(notices.map(a=>a.id))
  for(const c of rows){
    const m=callMessage(c)
    callRows.set(c.id,c)
    if(!m.n&&!c.automatic){
      if(c.status==='pending')manualPending.add(m.k)
      else if(manualRequests.delete(m.clientId)){
        if(c.status==='rejected')toast('已作为普通消息发送，核验原因见「我的记录」')
        if(c.status==='review')toast('暂未确认买入，可在「我的记录」中复核')
      }
    }
    if(c.status!=='verified')continue
    if(!m.n&&m.clientId)globalThis.WtpUsage?.verified(m.clientId)
    let group=callByCoin.get(m.k)
    if(!group)callByCoin.set(m.k,group={first:null,members:new Map(),list:[]})
    if(c.first)group.first=m
    group.members.set(m.n,c.holding);group.list.push(m)
    callByMember.set(m.n,m)
    const f=followInfo(m.n)
    if(!f||f.off||c.id<=f.after||seen.has(c.id))continue
    notices.unshift({id:c.id,kind:f.kind,unread:true})
    seen.add(c.id);latest=m
  }
  if(latest){
    // Only keep the newest display rows. Raise the watermark past discarded rows.
    if(notices.length>300){
      notices.sort((a,b)=>b.id-a.id)
      const cut=notices.splice(300)[0].id
      for(const f of follows.values())f.after=Math.max(f.after,cut)
    }
    saveFavorites()
    if(!document.hidden&&!menu&&!memberView)showCallAlert(latest)
    globalThis.circleNotify?.({messageId:latest.dbId,text:names[latest.n]+' · '+pairText(latest.k)+' 实盘 Call'})
  }
  schedulePaint()
}
function circleCallStats(k){
  const g=callByCoin.get(k)
  const vals=[...(g?.members.values()||[])]
  return {first:g?.first,verified:vals.length,holding:vals.every(x=>typeof x==='boolean')?vals.filter(Boolean).length:'—'}
}
function kindTag(kind){return kind?'<span class="signal '+(kind==='反指'?'negative':'positive')+'">'+esc(kind)+'</span>':''}
const callMarket=(k,body)=>B('token:'+k,body,'marketIdentity','查看 '+esc(pairText(k))+' 行情')
const callToken=(k,editing=false)=>'<span class="callToken">'+(editing?logo(k)+tokenPair(k):callMarket(k,logo(k)+tokenPair(k)))+chain(k)+'</span>'
const recentCall=(m,right=I('ChevronRight',14))=>wrap('detail:'+m.id,I('Flag',17)+'最近 · '+callMarket(m.k,tokenPair(m.k))+flex+right,'line')
const callAvatar=n=>B('member:'+n,portrait(n),'','查看成员 '+esc(names[n]))
function personBtn(n){
  if(!n)return pill('我')
  const v=followInfo(n)?.kind
  return B('follow:'+n,v?kindTag(v):I('Star',15)+' 收藏此人','choosePerson '+(v?'chosen':''),(v?'更改'+v+'收藏':'收藏为正指或反指')+' · '+esc(names[n]))
}
function pickKind(n){
  const v=followInfo(n)?.kind
  const choices=['正指','反指'].map((kind,i)=>B('setkind:'+n+':'+kind,kindTag(kind)+'<span class="grow">'+(i?'作为反向观察对象':'重点关注此人的判断')+'</span>'+(kind===v?I('Check'):I('ChevronRight',14)),'kindChoice full')).join('')
  return chunk(portrait(n)+chunk('<b>'+esc(names[n])+'</b><br>'+memberLabel(n),'grow break')+kindTag(v),'row card')+gap+choices+gap+hint('正指、反指仅你可见。两类收藏都能收到核验通过的新实盘 Call 提醒。')+(v?row('unsetkind:'+n,'取消收藏并停止提醒','Star'):'')
}
function memberSheet(n){
  return chunk(portrait(n)+chunk('<b class="ell">'+esc(names[n])+'</b>'+memberLabel(n),'grow xMemberInfo')+personBtn(n),'row')+
    gap+row('userfind:'+n,'查找发言','Search')+
    (followed(n)?row('personbell:'+n,'实盘 Call 提醒','BellRing',sw(!followInfo(n).off)):'')+
    (callByMember.has(n)?recentCall(callByMember.get(n)):'')
}
function favorites(){
  const group=memberIds.map((_,n)=>n).filter(followed)
  const controls=chunk(['','正指','反指'].map(t=>B('favkind:'+t,(t||'全部')+' '+group.filter(n=>!t||followInfo(n).kind===t).length,'mini '+active(favoriteKind===t))).join(''),'filters')
  const cards=group.filter(n=>!favoriteKind||followInfo(n).kind===favoriteKind).map(n=>{
    const m=callByMember.get(n),on=!followInfo(n).off
    const bell=B('personbell:'+n,I(on?'BellRing':'Bell',14)+(on?'提醒开':'提醒关'),'callbell '+(on?'on':''),(on?'关闭':'开启')+esc(names[n])+' 的实盘 Call 提醒')
    return chunk(chunk(callAvatar(n)+chunk(B('member:'+n,'<b>'+esc(names[n])+'</b>')+'<br>'+memberLabel(n),'grow break')+bell+personBtn(n),'row')+
      (m?recentCall(m,mut(postTime(m)+' ›')):'')+link('userfind:'+n,'查看发言'),'card personcard')
  }).join('')
  const history=notices.filter(v=>(!favoriteKind||v.kind===favoriteKind)&&verifiedCall(callMessage(v))).map(v=>{
    const m=callMessage(v)
    return chunk(chunk((v.unread?'<i class="dot"></i>':'')+kindTag(v.kind)+callAvatar(m.n)+B('member:'+m.n,'<b class="ell">'+esc(names[m.n])+'</b>')+flex+callToken(m.k),'row noticePerson')+
     chunk(esc(m.s),'say')+chunk(mut(postTime(m))+flex+link('locate:'+m.id,'查看原文')+link('detail:'+m.id,'核验详情 ›'),'row'),'box callCard')
  }).join('')
  return pageHead('收藏成员',mut(group.length+' 人'))+controls+scroll(hint('仅在对方新发的实盘 Call 通过核验后提醒。收藏及提醒记录保存在此浏览器。')+gap+
    (cards||hint(favoriteKind?'还没有这类收藏。':'点成员头像，选择「收藏此人」。正指、反指仅自己可见。'))+
    gap+chunk('<b>实盘 Call 提醒</b>'+flex+(alertCount()?link('readAlerts','全部已读'):mut('最近 '+notices.length+' 条')),'row')+
    gap+(history||chunk('还没有提醒','small center')))+(!group.length?bottom(btn('tab:ranks','去 Call 榜')):'')
}
function showCallAlert(m){
  closeCallAlert()
  $('aside').insertAdjacentHTML('beforeend','<div id="specialAlert" role="status">'+
    chunk(I('BellRing',15)+kindTag(followInfo(m.n).kind)+' 实盘 Call '+flex+mut(m.t)+ic('hidealert','X','关闭提醒',14),'row noticeTop')+
    chunk(callAvatar(m.n)+B('member:'+m.n,'<b class="ell">'+esc(names[m.n])+'</b>')+flex+callToken(m.k),'row noticePerson')+
    chunk(esc(m.s),'say ell')+chunk(link('go:favorites','提醒记录'+bellInfo())+btn('detail:'+m.id,'核验详情 '+I('ArrowRight',13),'primary'),'between')+'</div>')
  alertTimer=setTimeout(closeCallAlert,10000)
}
const supportsAutoCall=()=>typeof session?.autoCall==='boolean'&&callNumber(session.minBuyUsd)
const supportsCallToken=k=>!!k&&supportsVerification(net(k))
const minimumCallText=()=>session.minBuyUsd>0?'本轮累计买入满 '+session.minBuyUsd+'U':'本轮有实际买入'
const noticeKey=()=>storageKey()+(supportsAutoCall()?'.autoCallNotice.v1':'.legacyCallNotice.v1')
let dismissedCallNotice=''
// The first decision is a preference, never a send action. A user can keep
// chatting while undecided. The server independently enforces that default.
let choosingMode=false
function modePicker(draw,minimum,busy=false){
  const threshold=minimum>0?'买满 '+minimum+' U':'已买入'
  return '<div class="modePicker"><b>带币发言时</b>'+
    '<div class="modeActions">'+draw('discuss','仅讨论',busy)+draw('auto','自动核验',busy)+'</div>'+
    '<small>自动核验时，'+threshold+' 且仍持有，核实后标记为群内 Call。粘贴合约默认只讨论。</small></div>'
}
async function chooseCallMode(choice){
  if(choosingMode||sending||session?.callModeChosen!==false||!['discuss','auto'].includes(choice))return
  const uid=activeId,room=session.roomId,enabled=choice==='auto'
  choosingMode=true
  updateComposerToken()
  try{
    const result=await api('/api/auto-call',{asUser:uid,enabled,firstChoice:true})
    if(activeId!==uid||session?.roomId!==room)return
    if(result.autoCall!==enabled)throw Error('未能保存发言模式')
    Object.assign(session,{autoCall:enabled,callModeChosen:true})
    toast(enabled?'已开启自动核验 · 可在我的账号修改':'默认只讨论 · 可手动点 Call')
  }catch(e){toast(e.message)}
  finally{
    choosingMode=false
    if(activeId===uid&&session?.roomId===room){updateComposerToken();sync()}
  }
}
const walletForCall=k=>session.me.wallets.find(w=>w.chain===type(k)&&w.status==='approved')?.address
function callNotice(){
  if(coin()&&!supportsCallToken(coin()))return ''
  if(!session.me.wallets.some(w=>w.status==='approved'))return ''
  if(session.callModeChosen===false)return modePicker((id,text,busy)=>btn('callMode:'+id,text,'modeChoice',busy),session.minBuyUsd,choosingMode)
  if(session.autoCall===false||session.callModeChosen===true)return ''
  const key=noticeKey()
  if(dismissedCallNotice===key)return ''
  try{if(localStorage.getItem(key)==='1')return ''}catch{}
  const message=supportsAutoCall()
    ?'输入合约地址默认只讨论。勾选「默认只讨论」后，本机记住你在本群的选择，直到你取消勾选。'+minimumCallText()+'且仍持有，核验通过后群内将显示实盘 Call。'+link('account','去设置')
    :'升级群组服务后可自动识别实盘 Call。当前可从「＋」手动发布。'
  return chunk('<span>'+message+'</span>'+ic('dismissAutoCall','X','关闭提示',13),'autoCallNotice')
}
function dismissAutoCall(){
  const el=$('.composer .autoCallNotice')
  if(!el)return
  dismissedCallNotice=noticeKey()
  try{localStorage.setItem(dismissedCallNotice,'1')}catch{}
  el.remove()
}
function canAutoCall(k,d=draft()){
  return !!(!d.wallet&&supportsAutoCall()&&session.autoCall&&session.marketReady&&supportsCallToken(k)&&
    d.reply==null&&d.tag!=='风险提示'&&!callByCoin.get(k)?.members.has(0)&&
    session.me.wallets.some(w=>w.chain===type(k)&&w.status==='approved'))
}
function canQuickCall(k){
  return !draft().wallet&&supportsAutoCall()&&session.callModeChosen!==false&&!session.autoCall&&supportsCallToken(k)&&
    draft().reply==null&&draft().tag!=='风险提示'&&!manualPending.has(k)&&!callByCoin.get(k)?.members.has(0)&&
    session.me.wallets.some(w=>w.chain===type(k)&&w.status==='approved')
}
function quickCallButton(k){
  // An unverified address is never sent as part of a conversation. Open the
  // separate consent/review flow only after an explicit click on Call.
  if(k&&supportsCallToken(k)&&session.platformLogin&&supportsAutoCall()&&!draft().wallet&&
      draft().reply==null&&draft().tag!=='风险提示'&&!walletForCall(k)&&!callByCoin.get(k)?.members.has(0)){
    const pending=session.me.wallets.some(w=>w.chain===type(k)&&w.status==='pending')
    return B('bindCall:'+type(k),I('Flag',13)+'Call','quickCall bindCall',
      pending?'钱包待审核，查看进度':'首次实盘 Call · 绑定 '+type(k)+' 钱包',sending)
  }
  if(!canQuickCall(k))return ''
  const title=session.marketReady?'发送实盘 Call · '+esc(pairText(k))+' · '+minimumCallText()+'且仍持有':circleMarketStatus()
  return B('quickCall:'+k,I('Flag',13)+'Call','quickCall',title,sending||!session.marketReady||!draft().value.trim())
}
// The previous version's manual dialog is retained for older local servers.
function callForm(k){
  const wallet=session.me.wallets.find(w=>w.chain===type(k)), approved=wallet?.status==='approved'
  const status=approved?pill('已审核'):mut(wallet?.status==='pending'?'待审核':wallet?'请重新提交':'未添加')
  const id=wallet?' · '+wallet.address.slice(0,5)+'…'+wallet.address.slice(-4):''
  const note=!session.marketReady?circleMarketStatus():'请使用已审核的钱包在发帖前买入，且发帖时仍持有。帖子将立即公开，核验通过后才计入实盘。'
  return chunk(chunk(callToken(k,true)+flex+addr(k),'row callAsset')+sep+
    chunk(type(k)+' 钱包 '+esc(id)+status,'between'),'card callCard')+gap+
    chunk('<textarea id="calltext" aria-label="实盘 Call 内容" maxlength="1200" placeholder="写下你的判断…">'+esc(draft().value)+'</textarea>','field')+
    gap+hint(note)+(!approved?row('account','管理 '+type(k)+' 钱包','Wallet'):gap)+
    btn('verifyCall:'+k,'发送并核验','primary full',!approved||!session.marketReady||!draft().value.trim()||sending)
}
function writeCall(el){
  if(menu!=='call')return
  const d=draft(),k=modalArg
  d.value=el.value
  if(!topic())d.manual=k
  if($('#draft'))$('#draft').value=d.value
  const b=$('[data-do^="verifyCall:"]')
  if(b)b.disabled=sending||!session.marketReady||!el.value.trim()||!session.me.wallets.some(w=>w.chain===type(k)&&w.status==='approved')
}
async function postCall(k,quick=false){
  if(!isRoom()||sending||!ready||!can()||memberView)return
  if(globalThis.moderationState?.muted())return toast('禁言期间不能发起实盘 Call')
  if(!supportsCallToken(k))return toast('该网络暂不支持实盘核验')
  if(quick){
    if(menu||!session.marketReady)return
    if($('.picker'))return toast('请先选择合约')
    if($('.composer .tokenSlot')?.dataset.coin!==k||coin()!==k){
      updateComposerToken()
      return toast('关联代币已变化，请核对后再发送')
    }
    if(!canQuickCall(k))return toast('当前无法发布实盘 Call，可普通发送')
  }else if(menu!=='call'||modalArg!==k||supportsAutoCall())return
  if(coin()!==k)return toast('当前代币已变更，请重新确认')
  const b=quick?$('.tools .quickCall'):$('[data-do^="verifyCall:"]'),input=$(quick?'#draft':'#calltext')
  if(!b||!input||b.disabled)return
  const d=draft(),text=input.value.trim(),key=draftKey(),user=activeId,epoch=callEpoch
  if(!text)return toast('请填写实盘 Call 内容')
  if(quick)$('[data-do=send]').disabled=true
  else writeCall(input)
  const token=coinData(k),tag=quick?d.tag||'':'',fingerprint=JSON.stringify(['call',token.chain,token.address,text,...(tag?[tag]:[])])
  if(d.callFingerprint!==fingerprint){d.callClientId=makeId();d.callFingerprint=fingerprint}
  const clientId=d.callClientId,manual=d.manual
  if(quick)manualRequests.add(clientId)
  b.disabled=input.disabled=sending=true;b.textContent=quick?'发送中':'发送中…';persist()
  let echo
  try{
    const payload={coin:token,text,tag,clientId,asUser:user,expectedWallet:walletForCall(k)}
    echo=chatOutbox.begin(payload,clientId,k,false)
    const result=await api('/api/calls',payload)
    if(user!==activeId||epoch!==callEpoch||groupSwitching)return
    chatOutbox.confirm(echo,result.message)
    if(drafts[key]===d&&d.value.trim()===text&&(!quick||((d.tag||'')===tag&&d.reply==null&&(d.manual===manual||d.manual===k))))restoreAt(key)
    if(menu==='call'&&modalArg===k)closeMenu()
    persist()
    if(!indices.has(result.message.id))void sync()
  }catch(e){
    if(user!==activeId||epoch!==callEpoch||groupSwitching)return
    if(echo?.delivered){
      chatOutbox.confirm(echo,echo.delivered)
      if(drafts[key]===d&&d.value.trim()===text)restoreAt(key)
      if(menu==='call'&&modalArg===k)closeMenu()
      persist()
      return
    }
    chatOutbox.fail(echo)
    manualRequests.delete(clientId)
    b.disabled=input.disabled=false;b.textContent=quick?'Call':'发送并核验'
    toast((e.status===401?'登录已过期，请重新登录':e.message)+' · 草稿已保留')
    if([401,403,409].includes(e.status))sync()
  }finally{
    if(epoch===callEpoch&&user===activeId){
      sending=false
      if(!memberView&&!menu&&isRoom()&&key===draftKey()){deferredPaint=false;highlight=-1;streamAnchor=0;render(1e9)}
      else flushPaint()
    }
  }
}
function callRules(){
  const intro=supportsAutoCall()?'<h3>如何发布？</h3><p class="note">未选模式前默认只讨论。选择「仅讨论」后，点输入框旁的 Call 才会核验。开启「自动核验」后，带币消息会核验已审核的钱包。勾选「默认只讨论」后，本机在本群持续跳过核验，直到你取消勾选。粘贴合约默认只讨论，回复和风险提示不核验。模式可在「我的账号与钱包」修改。核验确认地址的交易与持仓，钱包归属由群主人工核对。群内 Call 不会发布到 Pump。</p>':''
  const threshold=supportsAutoCall()?'须在发言前用已审核的钱包买入同链同合约的代币，发言时仍持有。当前要求'+minimumCallText()+'，上轮清仓前的买入不计。以收帖时的门槛为准，每人每币只记一次。':'已审核的钱包须在发帖前买入同链同合约的代币，发帖时仍有余额。'
  return intro+'<h3>怎样算有效？</h3><p class="note">'+threshold+'单纯转入、空投、先发后买和发帖前清仓均不计。证据不全时可在「我的记录」申请重新核验。</p>'+
    '<h3>谁获得榜位？</h3><p class="note">同圈、同链、同合约只取第一条有效 Call，按服务器收帖顺序判定。若更早的帖子仍在复核，首 Call 暂列。后续清仓不撤销记录。缺少可信首发市值时不排名。</p>'+
    '<h3>榜单如何计算？</h3>'+hint('当前倍数 = 最近市值 ÷ 首发市值<br>峰值倍数 = 发帖后已记录最高市值 ÷ 首发市值')+
    '<p class="note">市值按采样更新，可能错过短时波动。超过 2 分钟的报价不参与当前排名。24 小时和 7 天按发帖时间滚动筛选。倍数相同时先发在前。个人盈亏另外核算。</p>'
}
function mentionRules(){
  return '<h3>谁算首提？</h3><p class="note">本群内，同链同合约的第一条带币消息记为首提，按服务器收帖顺序判断。只讨论、分享代币卡片也可以上榜，无需买入。首提不代表实盘 Call。每个合约只记一次，时间筛选不会重新选人。</p>'+
    '<h3>如何计算？</h3>'+hint('当前倍数 = 最近市值 ÷ 首提市值<br>峰值倍数 = 首提后已记录的最高市值 ÷ 首提市值')+
    '<p class="note">≈ 表示按首提附近的历史 K 线和可用供应量估算，可能偏离发言当时的市值。缺少可靠基准时暂不排名。峰值来自已记录的行情，可能漏掉短时波动。</p>'+
    '<p class="note">报价超过 2 分钟就退出当前排名，已有峰值仍可查看。按首提时间筛选，倍数相同时先发者在前。倍数不代表个人盈亏。</p>'
}
function selectRankBoard(next){
  if(!['mentions','calls'].includes(next)||next===rankBoard)return
  rankFilters.set(rankBoard,{days:rankDays,mode:rankMode})
  rankBoard=next
  const saved=rankFilters.get(next)
  rankDays=saved?.days??(next==='mentions'?0:1)
  rankMode=saved?.mode??'当前'
}
function rankTabs(){
  const button=(key,title)=>B('rankboard:'+key,title,active(rankBoard===key))
    .replace('<button ','<button aria-pressed="'+(rankBoard===key)+'" ')
  return '<div class="rankTabs" role="group" aria-label="榜单类型">'+button('calls','实盘 Call')+button('mentions','首提榜')+'</div>'
}
// Recover missing current quotes for the active first-mention ranking only.
// Never create a background polling loop for all past mentions. Give older
// quotes first chance and leave the general scheduler in charge of backoff.
function queueRankQuotes(now,interval,focused,visible,candidates){
  if(rankBoard!=='mentions'||rankMode!=='当前'||!expiredMentions.length)return Infinity
  if(now<nextMentionBatch)return nextMentionBatch
  let due=Infinity,added=0
  for(const k of expiredMentions){
    if(!customTokens[k]||!supportsDiscussion(net(k))||focused.has(k)||visible.has(k))continue
    const retry=Math.max(retryAfter.get(k)??0,(priceStarts.get(k)??-Infinity)+30000)
    if(retry>now){due=Math.min(due,retry);continue}
    candidates.push({key:k,focused:false,due:now})
    if(++added===2||candidates.length===12)break
  }
  if(!added)return due
  return nextMentionBatch=now+interval
}
// Reserve enough room for both figures even in a 320px side panel.
// Keep the full formatted values in the tooltip when abbreviating.
function rankFigure(value,estimated,cap=false){
  if(!callNumber(value))return '—'
  const prefix=(estimated?'≈':'')+(cap?'$':'')
  const normal=cap?prefix+callValue(value).slice(1):multipleText(value,estimated)
  if(normal.length<=7)return normal
  const short=value.toLocaleString('en-US',{notation:'compact',maximumSignificantDigits:3})
  return prefix+short+(cap?'':'×')
}
function rankings(){
  const mentions=rankBoard==='mentions', label=mentions?'首提':'首 Call'
  const peak=rankMode==='峰值', value=c=>callMultiple(peak?c.peak:c.current,c.base)
  const source=mentions?[...mentionRows.values()]:[...callRows.values()].filter(c=>c.first&&c.status==='verified')
  const eligible=source.filter(c=>inHours(callMessage(c),rankDays*24))
  const all=eligible.filter(c=>Number.isFinite(c.base)&&c.base>0).map(callQuote)
  const missing=eligible.length-all.length
  expiredMentions=mentions&&!peak?all.filter(c=>c.current==null)
    .sort((a,b)=>(a.updatedAt||0)-(b.updatedAt||0)||a.id-b.id).map(c=>callMessage(c).k):[]
  if(expiredMentions.length)requestPricesSoon()
  watchCallQuotes(all)
  const rows=all.filter(c=>callNumber(value(c)))
    .sort((a,b)=>value(b)-value(a)||a.id-b.id)
  const target=m=>mentions?'story:'+m.k:'detail:'+m.id
  const items=rows.map((c,i)=>{
    const m=callMessage(c),{k,n}=m, other=callMultiple(peak?c.current:c.peak,c.base)
    const who=B('member:'+n,portrait(n)+'<span class="ell">'+esc(names[n])+'</span>','rankAuthor','查看成员 '+esc(names[n]))
    const issuer='<span class="issuer"><span class="rankName">'+callMarket(k,tokenPair(k))+chain(k)+padBadge(k)+'</span>'+
      '<small class="rankWho">'+who+'<span>· '+ageStamp(m)+' · '+tail(k)+'</span></small>'+xHandleLink(xProfiles[n]?.handle)+'</span>'
    const estimated=mentions&&c.estimated
    const note=mentions?(estimated?'历史估算':'首提快照'):(c.provisional?'暂列':holdingLabel(c))
    const secondary=other==null&&peak&&c.lastCurrent!=null?'已过期':rankFigure(other,estimated)
    const title='当前 '+multipleText(callMultiple(c.current,c.base),estimated)+' · 峰值 '+multipleText(callMultiple(c.peak,c.base),estimated)
    const primary='<strong class="'+(value(c)>=1?'green':'red')+'">'+rankFigure(value(c),estimated)+'</strong>'
    const right='<span class="right rankBase" title="'+(estimated?'≈':'')+callValue(c.base)+'">'+rankFigure(c.base,estimated,true)+'<small class="'+(c.provisional?'provisionalCall':'')+'">'+note+'</small></span>'+
      '<span class="right rankMultiples" title="'+title+'">'+primary+mut(secondary)+'</span>'
    const number=B(target(m),String(i+1).padStart(2,'0'),'rankNumber','查看 '+esc(pairText(k))+' 的'+label)
    const rank='<div class="rank" data-do="'+esc(target(m))+'">'+number+callMarket(k,logo(k))+issuer+right+'</div>'
    return chunk(chunk(rank,'rankLine'),'ranking'+cardSkin(k))
  }).join('')
  const filters=chunk([1,7,0].map(d=>B('days:'+d,d===1?'24 小时':d?'7 天':'全部','mini '+active(rankDays===d))).join('')+flex+B('rankmode',rankMode+'倍数 '+I('ChevronDown',12),'mini'),'filters')
  const actions=mentions?(rows.some(c=>c.estimated)?mut('≈ 历史估算'):''):
    B('go:favorites',I('Bell',13)+' 收藏成员'+(alertCount()?' · '+alertCount():''),'small')+link('go:mine','我的记录')
  const links=chunk(mut(rows.length+' 个'+label)+flex+actions+link('rules','榜单规则'),'row callLinks')
  const empty=callUnavailable?'榜单暂时无法同步。':mentions&&mentionSupport===false?'请更新群组服务以查看首提榜。':
    session.marketReady?'这段时间还没有可排名的'+label+'。':circleMarketStatus()
  const stale=peak?'':all.filter(c=>c.current==null).map(c=>{
    const m=callMessage(c)
    return chunk(callToken(m.k)+flex+link(target(m),c.lastCurrent==null?'等待行情 ›':'上次 '+callTime(c.updatedAt)+' ›'),'row callAsset staleQuote')
  }).join('')
  const missingHint=mentions&&missing?hint(missing+' 个首提缺少可靠的首提市值，暂不排名。'):''
  const headers=mentions?'<span>排名　代币 / 首提人</span><span>首提市值</span>':'<span>排名　代币 / 首发人</span><span>首发市值</span>'
  return head()+rankTabs()+filters+links+scroll((items&&(callUnavailable||!session.marketReady)?hint(callUnavailable?'暂时无法同步，当前显示上次记录。':circleMarketStatus()):'')+
    (mentions?historyHint():'')+
    chunk(headers+'<span>'+(peak?'峰值 / 当前':'当前 / 峰值')+'</span>','rankLabels')+
    (items||(!stale&&!missingHint?hint(empty)+row('tab:chat',mentions?'去聊天讨论代币':'去聊天发布实盘 Call','MessageCircleMore'):''))+
    (stale?gap+hint('以下报价待更新，暂不排名。'+(mentions?link('showpeaks','查看峰值'):''))+stale:'')+missingHint+
    (items?chunk(mut('市值倍数 · 自'+label+'起算')+mut('峰值为已记录值'),'between area'):''))
}
function myCalls(){
  const rows=[...callRows.values()].reverse().filter(c=>callMessage(c).n===0).map(c=>{
    const m=callMessage(c)
    return chunk(chunk(callToken(m.k)+flex+mut(postTime(m)),'row callAsset')+
      chunk(esc(m.s),'say')+(c.reason?hint(esc(c.reason)):'')+chunk(link('detail:'+m.id,callLabel(c)+' ›')+
      (verifiedCall(m)?link('pnl:'+m.id,'我的盈亏 ›'):allowCallRetry(c,m.n)?link('retryCall:'+m.id,'重新核验'):link('locate:'+m.id,'查看原文')),'between'),'card callCard')
  }).join('')
  return pageHead('我的记录',link('rules','榜单规则'))+scroll(hint('核验中、未通过的记录及个人盈亏仅你可见。复核沿用发言时间和原门槛。')+gap+(rows||hint(callUnavailable?'核验记录暂时无法同步。':'还没有实盘 Call 记录。')))
}
const callFact=(l,v)=>chunk(l+flex+'<b>'+v+'</b>','line callFact')
function callDetail(id){
  const m=logs[id]
  if(!m||!callOf(m))return pageHead('实盘 Call')+hint('暂无核验记录。')
  const c=callQuote(callOf(m))
  watchCallQuotes([c])
  const {k,n}=m,isVerified=verifiedCall(m)
  const author=chunk(chunk(callAvatar(n)+B('member:'+n,esc(names[n]),'authorName ell')+(n?personBtn(n):'')+flex+mut(postTime(m)),'authorHead')+
    '<p>'+esc(m.s)+'</p>'+(c.provisional?hint('更早的一条发言仍在核验，当前榜位暂列。'):''),'card callCard authorPost')
  const statsCard=isVerified?chunk(callFact('首发市值',callValue(c.base))+
    callFact(c.lastCurrent!=null?'上次市值 · 已过期':'最近市值',callValue(c.current??c.lastCurrent)+'　'+mult(callMultiple(c.current??c.lastCurrent,c.base)))+
    callFact('已记录峰值',callValue(c.peak)+'　'+mult(callMultiple(c.peak,c.base)))+
    mut(c.base?'行情更新于 '+callTime(c.updatedAt):'首发市值待核，不参与排名。'),'card callCard'):''
  const verification=chunk(chunk('<b>核验记录</b>'+flex+pill(callLabel(c)),'row')+
   (callNumber(c.minBuyUsd)?callFact('发言时买入门槛',c.minBuyUsd?c.minBuyUsd+'U':'不限金额'):'')+
   (isVerified?callFact('收帖时间',postTime(m))+callFact('持仓快照',holdingLabel(c))+mut('核验于 '+callTime(c.holdingAt)+'，后续买卖不自动更新。'):
     '<p class="note">'+esc(c.reason||(c.status==='pending'?'正在核对发帖前的买入和余额。':'暂无充分证据，不参与排名。'))+'</p>')+
    (allowCallRetry(c,n)?btn('retryCall:'+id,'重新核验','sub full'):'')+
    (isVerified&&!n?row('pnl:'+id,'我的盈亏','LockKeyhole',mut('仅自己可见 ›')):''),'card callCard')
  const others=(callByCoin.get(k)?.list||[]).filter(v=>v!==m).map(v=>row('detail:'+v.id,'同币 · '+esc(names[v.n]),'Flag',mut(callLabel(callOf(v))+' ›'))).join('')
  return pageHead(callLabel(c)+' 详情',link('rules','榜单规则'))+scroll(author+
    chunk(callToken(k)+addr(k)+flex+link('token:'+k,'行情 ↗'),'row callAsset')+gap+
    statsCard+verification+others)+bottom(btn('locate:'+id,'查看原文','btn')+btn('thread:'+k,'进入讨论','primary wide'))
}
async function personalPnl(m){
  if(!m||m.n||!verifiedCall(m))return
  const epoch=callEpoch
  sheet('pnl',String(m.id))
  const box=$('#myCallPnl')
  try{
    const data=await api('/api/calls/pnl',{id:m.dbId})
    if(epoch!==callEpoch||!box.isConnected)return
    const {cost,proceeds,value,profit,pct,at}=data
    const usd=n=>Number.isFinite(n)?(n<0?'−$':'$')+Math.abs(n).toFixed(2):'—'
    const result=usd(profit)+(Number.isFinite(pct)?' · '+pct.toFixed(2)+'%':'')
    const gross=data.feesKnown===false
    box.innerHTML=chunk(mut(gross?'本轮毛盈亏（未扣手续费）':'本轮总盈亏')+'<h2 class="'+(profit>=0?'green':'red')+'">'+result+'</h2>'+sep+
      callFact(gross?'成交买入金额':'累计买入成本',usd(cost))+callFact(gross?'成交卖出金额':'卖出净额',usd(proceeds))+callFact('剩余持仓估值',usd(value)),'card callCard')+
      (gross?gap+hint('费用明细不全，按成交金额估算，未扣手续费，仅供参考。'):'')+
      '<p class="note">仅自己可见。更新于 '+callTime(at)+'。</p>'
  }catch(e){
    if(epoch!==callEpoch||!box.isConnected)return
    if(e.status===401){toast('登录已过期，请重新登录');return sync()}
    box.innerHTML=hint(esc(e.message))+row('pnl:'+m.id,'重新查询','Wallet')
  }
}
async function retryCall(m){
  if(!m||!callOf(m)||!allowCallRetry(callOf(m),m.n))return
  const button=$('[data-do="retryCall:'+m.id+'"]'),epoch=callEpoch
  if(button)button.disabled=true
  try{await api('/api/calls/retry',{id:m.dbId});if(epoch===callEpoch)await sync()}
  catch(e){
    if(epoch!==callEpoch)return
    if(e.status===401){toast('登录已过期，请重新登录');return sync()}
    if(e.status===409)sync()
    throw e
  }
  finally{if(button)button.disabled=false}
}
function socialAction(op,n,kind){
  switch(op){
    case 'quickCall':return postCall(kind,true)
    case 'verifyCall':return postCall(kind)
    case 'makeCall':
      if(!isRoom()||sending||supportsAutoCall())return
      if(draft().reply!=null)return toast('发布实盘 Call 前请先取消引用')
      if(!coin()){recMode='makeCall';return sheet('choose')}
      if(!supportsCallToken(coin()))return toast(netLabel(net(coin()))+' 支持普通讨论和分享，暂不支持实盘核验')
      return sheet('call',coin())
    case 'rules':return sheet('rules')
    case 'detail':{
      const v=notices.find(a=>a.id===logs[n]?.dbId)
      if(v?.unread){v.unread=false;saveFavorites()}
      closeCallAlert();return go('detail',n,'push')
    }
    case 'retryCall':return retryCall(logs[n])
    case 'pnl':return personalPnl(logs[n])
    case 'hidealert':return closeCallAlert()
    case 'follow':if(n&&memberIds[n])return sheet('follow',String(n));return
    case 'setkind':
      if(!n||!memberIds[n]||!['正指','反指'].includes(kind))return
      follows.set(memberIds[n],{after:cursor,off:false,...followInfo(n),kind});break
    case 'unsetkind':follows.delete(memberIds[n]);break
    case 'personbell':{
      const f=followInfo(n)
      if(!f)return
      f.off=!f.off;f.after=cursor;break
    }
    case 'readAlerts':notices.forEach(v=>v.unread=false);break
    case 'favkind':favoriteKind=kind;return render()
  }
  saveFavorites();closeCallAlert();closeMenu();refresh()
}
