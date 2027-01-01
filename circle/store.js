'use strict';
// Never use a display symbol as the discussion key.
const customTokens=Object.create(null), initialKeys=[...keys], memberIds=[],replyCounts=new Map()
const firstByContract=new Map(), indices=new Map(), contracts=new Map()
let session=null, roomMembers=[], memberView='', activeId=null, cursor=0, ready=false
let sending=false, query='', recMode='', stream=null, syncTask=null, resync=false
let live=false, composing=false, deferredPaint=false, suppressDraft=false
const owner=()=>session?.me?.role==='owner'
const can=()=>session?.me?.status==='active'
const dateKey=ms=>Math.floor((ms+28800000)/86400000)
function callAge(m){return Math.max(0,(Date.now()-m.createdAt)/60000)}
function ageStamp(m){
  const age=dateKey(Date.now())-dateKey(m.createdAt)
  return age>1?age+'天前':age===1?'昨天':m.t
}
function postTime(m){const day=ageStamp(m);return day===m.t?m.t:day+' '+m.t}
const toTime=ms=>clock(Math.floor(ms/60000)+480)
const formatKey=(chain,address)=>chain+'/'+networks.normalize(chain,address)
for(const k of initialKeys)contracts.set(formatKey(net(k),full(k)),k)

const validAddress=networks.valid
function tokenKey(c,authoritative=false){
  if(!c)return ''
  const {chain,symbol}=c, address=networks.normalize(chain,c.address)
  if(!validAddress(chain,address)||!symbol||/[<>"'&`]/.test(symbol)) throw new Error('请检查代币名称和完整合约地址')
  const ref=formatKey(chain,address), known=contracts.get(ref)
  if(known)return known
  const k='c'+chain+address
  customTokens[k]={chain,address,symbol}
  contracts.set(ref,k)
  keys.push(k)
  tok[k]=[symbol,chain,address.slice(0,4)+'…'+address.slice(-4),chain==='SOL'?'#7558ce':'#237762',
    '<text fill="white" x="12" y="16" font-size="11" font-weight="600" text-anchor="middle">'+esc([...symbol][0])+'</text>']
  meta[k]=['待核',null,null]
  stats[k]=[null,null,null,null,null]
  return k
}
const coinData=k=>k?{chain:net(k),address:full(k),symbol:name(k)}:null
const storageKey=()=> groupStoragePrefix+'night.v1.'+session.roomId+'.'+activeId+'.'+session.me.username+
  (session.historyAfter>0?'.from.'+session.historyAfter:'')
let lastLocal=null
const sameDraft=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function draftSnapshot(){
  const pin=(k,d)=>{
    const v={...d}
    if(k==='all'&&hasContent(d)&&d.manual===null&&d.reply==null)v.manual=cfg.auto?current:''
    return v
  }
  const items=Object.fromEntries(Object.entries(drafts)
    .filter(([,d])=>hasContent(d)||d.manual!=null||d.discussOnly)
    .map(([k,d])=>[k,pin(k,d)]))
  const queue=Object.fromEntries(Object.entries(spareDrafts).filter(([,ds])=>ds.length)
    .map(([k,ds])=>[k,ds.map(d=>pin(k,d))]))
  chatOutbox.protect(items,queue,pin)
  return {items,queue,current,stars:[...stars],saved:[...saved],auto:cfg.auto,sound:cfg.sound}
}
// A hidden, unedited window must never clear another window's text. Compare
// each conversation against this document's own snapshot, not the last writer.
function mergeDrafts(prev,now,disk){
  const items={...disk.items},queue={...disk.queue}
  const keys=new Set([...Object.keys(prev.items),...Object.keys(now.items),
    ...Object.keys(prev.queue),...Object.keys(now.queue)])
  for(const k of keys){
    const old=prev.items[k], next=now.items[k], other=items[k]
    const before=prev.queue[k]||[], mine=now.queue[k]||[]
    if(sameDraft(old,next)&&sameDraft(before,mine))continue
    const pending=[...mine]
    const add=d=>{
      if(hasContent(d)&&!sameDraft(d,next)&&!pending.some(x=>sameDraft(x,d)))pending.push(d)
    }
    for(const draft of queue[k]||[])if(!before.some(x=>sameDraft(x,draft)))add(draft)
    if(!sameDraft(other,old))add(other)
    const chosen=next??pending.shift()
    if(chosen)items[k]=chosen
    else delete items[k]
    if(pending.length)queue[k]=pending
    else delete queue[k]
  }
  const prefs={}
  for(const key of ['current','auto','sound','stars','saved']){
    prefs[key]=sameDraft(now[key],prev[key])?(disk[key]??now[key]):now[key]
  }
  const needed=new Set([...Object.keys(items),...Object.keys(queue),prefs.current,...prefs.stars])
  for(const d of [...Object.values(items),...Object.values(queue).flat()]){needed.add(d.manual);needed.add(d.before)}
  const extra=new Map((disk.custom||[]).map(c=>['c'+c.chain+c.address,c]))
  const custom=[...needed].map(k=>customTokens[k]||extra.get(k)).filter(Boolean)
  return {items,queue,custom,...prefs}
}
function persist(){
  if(!activeId||!ready||suppressDraft||session?.me?.id!==activeId||!lastLocal)return
  try{
    const next=draftSnapshot()
    if(sameDraft(lastLocal,next))return
    const key=storageKey(),disk=JSON.parse(localStorage.getItem(key)||'{}')
    const value=mergeDrafts(lastLocal,next,disk)
    localStorage.setItem(key,JSON.stringify(value))
    lastLocal=next
  }catch(e){if(!suppressDraft){toast('浏览器无法保存草稿，请检查本地存储空间');suppressDraft=true}}
}
function restore(){
  restoreTaxHistory()
  try{
    const p=JSON.parse(localStorage.getItem(storageKey())||'{}')
    for(const token of p.custom||[])tokenKey(token)
    const unpack=d=>({...d,manual:keys.includes(d.manual)||d.manual===''?d.manual:null,reply:Number.isSafeInteger(d.reply)?d.reply:null})
    for(const [k,v] of Object.entries(p.items||{}))if(k==='all'||keys.includes(k))drafts[k]=unpack(v)
    for(const [k,arr] of Object.entries(p.queue||{}))if(k==='all'||keys.includes(k))spareDrafts[k]=arr.map(unpack)
    saved=new Set((p.saved||[]).filter(Number.isSafeInteger))
    stars=new Set((p.stars||[]).filter(k=>keys.includes(k)))
    if(!insidePanel && keys.includes(p.current))current=p.current
    cfg.auto=p.auto!==false;cfg.sound=p.sound!==false
  }catch{toast('旧草稿无法读取，历史消息仍保存在服务端')}
  lastLocal=draftSnapshot()
}

// Display only. History, follow preferences and authorization all retain their
// original IDs, even after an X rename or switching to a private profile.
const xProfiles=[]
function memberNumber(u){
  let n=memberIds.indexOf(u.id)
  if(n===-1){n=memberIds.length;memberIds.push(u.id)}
  const handle=validXHandle(u.xHandle)?u.xHandle:''
  xProfiles[n]={handle,avatar:handle?u.xAvatar:null,owner:u.role==='owner',isAdmin:!!u.isAdmin}
  names[n]=u.name
  handles[n]=handle||(/^m_[a-f0-9]{16}$/i.test(u.username)?'':u.username||'')
  return n
}
// Stable server ids keep drafts, replies and deep links valid when older
// pages are prepended, even with gaps in the ids between groups.
const coinHistory=new Map()
function addBatch(rows,older=false){
  const page=[],byCoin=new Map()
  for(const row of rows){
    // Hidden messages keep their timeline position. Never hydrate an old
    // attachment, reply or contract, even if a cache row contains extra keys.
    const m=row.hidden?{id:row.id,userId:row.userId,createdAt:row.createdAt,hidden:true,text:'此消息已被群管理隐藏'}:row
    const id=m.id,reply=m.replyTo??null
    chatOutbox.received(row)
    if(indices.has(id))continue
    if(reply!=null)replyCounts.set(reply,(replyCounts.get(reply)||0)+1)
    const n=memberIds.indexOf(m.userId), k=tokenKey(m.coin,true)
    if(k&&!m.earlierMention&&!firstByContract.has(k))firstByContract.set(k,id)
    const wallet=m.wallet&&walletShare.project(m.wallet)
    const msg=logs[id]={id,dbId:id,n:n<0?memberNumber({id:m.userId,name:'历史成员',username:'member_'+m.userId}):n,
      k,s:m.text||(wallet?'分享了'+walletShare.label(wallet):'分享了代币卡片'),...(wallet?{wallet}:{}),autoShare:(m.share||!!wallet)&&!m.text,t:toTime(m.createdAt),createdAt:m.createdAt,
      tag:m.tag,share:m.share,reply,clientId:m.clientId,...(m.hidden?{hidden:true}:{})}
    page.push(msg)
    if(k){
      if(!byCoin.has(k))byCoin.set(k,[])
      byCoin.get(k).push(msg)
    }
    indices.set(id,id)
    cursor=Math.max(cursor,id)
  }
  if(!page.length)return
  if(older)timeline=page.concat(timeline)
  else timeline.push(...page)
  for(const [k,newer] of byCoin){
    const existing=coinHistory.get(k)||[]
    if(older)coinHistory.set(k,newer.concat(existing))
    else{existing.push(...newer);coinHistory.set(k,existing)}
  }
  indexMessages(page,older)
}
function setLive(value){
  live=value
  if(!value)postHost('rtt',{ms:null})
  $('.circleLive')?.classList.toggle('lost',!value)
  const title=$('#page .title:has(.circleLive)')
  if(title){
    title.title='群组资料 · '+roomName+(value?'':' · 正在重连')
    title.setAttribute('aria-label',title.title)
  }
}
// The stream contains up to 50 messages, plus the unread divider, pagination
// and any optimistic rows. Keep unchanged rows mounted during history/Call
// sync so that a new message doesn't restart images or interrupt selection.
function patchChatStream(stream,next){
  const key=node=>node.id||(node.dataset.outgoing?'pending:'+node.dataset.outgoing:'')
  const prior=new Map()
  for(const node of stream.children)if(key(node))prior.set(key(node),node)
  const keep=new Set()
  const ordered=Array.from(next.children,node=>{
    const old=prior.get(key(node))
    if(!old||!old.isEqualNode(node))return node
    keep.add(old)
    return old
  })
  // Prune the old page first. Sliding the 50-row window forward by one
  // should only remove its first row and append the new one.
  for(const node of Array.from(stream.children))if(!keep.has(node))node.remove()
  let cursor=stream.firstElementChild
  for(const node of ordered){
    if(cursor===node)cursor=cursor.nextElementSibling
    else stream.insertBefore(node,cursor)
  }
}
function schedulePaint(){
  if(memberView||!ready)return
  if(composing||menu||sending||$('#mentionList')){deferredPaint=true;return}
  deferredPaint=false
  const el=document.activeElement,input=el&&['draft','query'].includes(el.id)?[el.id,el.selectionStart,el.selectionEnd]:null
  const sc=$('#stream'),pinned=sc&&sc.scrollTop+sc.clientHeight>=sc.scrollHeight-12
  const pos=pinned?1e9:scrollPos()
  if(sc&&!pinned&&!streamAnchor&&sc.querySelector('[data-do^="streamPage:"]')){
    const first=sc.querySelector('.msg')
    if(first)streamAnchor=Number(first.id.slice(1))
  }
  if(!isRoom()||!sc?.isConnected||!$('#draft'))render(pos)
  else {
    if(input?.[0]==='draft'){
      // A tab switch can add a matching contract. Keep the editor and IME.
      updateComposerToken()
      if(messageAddresses(draft().value).length)growInput()
    }else composer()
    const view=document.createElement('template')
    view.innerHTML=room()
    const newStream=view.content.querySelector('#stream')
    patchChatStream(sc,newStream)
    walletShare.hydrate()
    const top=$('#page .top'),trace=$('#page .threadStats')
    if(top)top.replaceWith(view.content.querySelector('.top'))
    if(trace)trace.replaceWith(view.content.querySelector('.threadStats'))
    const oldTrace=$('#page .traceBox')
    if(oldTrace)oldTrace.replaceWith(view.content.querySelector('.traceBox'))
    $('#page [data-do=more]')?.classList.toggle('hasCalls',!!alertCount())
    sc.scrollTop=pos
    clearTimeout(readTimer);readTimer=setTimeout(updateRead,1000)
  }
  if(input){const f=document.getElementById(input[0]);if(f&&f!==el){f.focus({preventScroll:true});f.setSelectionRange(input[1],input[2])}}
  updateMarketCount()
}
function flushPaint(){if(deferredPaint&&!composing&&!menu&&!sending) schedulePaint()}
function updateState(){
  const state=historyState
  if(!state)return
  if(!state.pending)state.pending=updateTimeline().finally(()=>{state.pending=null})
  return state.pending
}
async function updateTimeline(){
  const uid=activeId, before=cursor, prevUnread=[...unreads].join(),oldMembers=roomMembers
  if(!can()||!uid)return
  const first=!ready,s=historyState
  await fetchHistory()
  if(uid!==activeId||!currentHistory(s))return
  if(!ready){
    restore()
    ready=true;market();openTab('chat')
    returnToHistorySettings()
  }else if(cursor!==before||prevUnread!==[...unreads].join()||roomMembers.length!==oldMembers.length||
    roomMembers.some((u,i)=>['id','name','username','role','isAdmin','xHandle','xAvatar'].some(k=>u[k]!==oldMembers[i][k]))){
    schedulePaint()
    if(cursor>before&&timeline.at(-1)?.n&&cfg.sound&&!document.hidden&&panelActive)playChime()
  }
  if(first||historyState.retry)resumeHistory()
  await syncCalls()
  if(activeId===uid){
    updateBadge()
    syncContext()
    refreshPrices()
  }
}
function sync(){
  if(groupSwitching||isGate)return
  resync=true
  if(!syncTask)syncTask=(async()=>{
    while(resync){
      resync=false
      const syncing=historyState
      try{
        const next=await api('/api/me')
        if(groupSwitching)return
        if(syncing!==historyState)continue
        if(next.me&&session?.me&&(next.roomId!==session.roomId||next.me.id!==session.me.id||next.me.role!==session.me.role||
          next.historyAfter!==session.historyAfter||next.historyScope!==session.historyScope||localHistoryEpoch(next)!==localHistoryEpoch(session)||
          globalThis.moderationState?.rightsChanged(session.me,next.me)))return reloadGroup(next)
        if(next.me?.id!==session?.me?.id||next.me?.status!==session?.me?.status||next.needsSetup!==session?.needsSetup){
          await establish(next)
        }else {
          const walletsChanged=JSON.stringify(next.me?.wallets)!==JSON.stringify(session?.me?.wallets)
          const marketChanged=next.marketReady!==session?.marketReady || next.marketAuthFailed!==session?.marketAuthFailed||
            JSON.stringify(next.chainFeatures)!==JSON.stringify(session?.chainFeatures)
          const callSettingsChanged=next.callModeChosen!==session?.callModeChosen||next.autoCall!==session?.autoCall||next.minBuyUsd!==session?.minBuyUsd
          const previous=session
          session=next
          globalThis.moderationState?.update(previous)
          if((marketChanged||walletsChanged||callSettingsChanged)&&ready)schedulePaint()
          if(walletsChanged&&['auth','account'].includes(memberView))showMembers(memberView)
          connect()
          if(can())await updateState()
          if(['admin','account','auth','xAccount'].includes(memberView))window.membersUI.refresh?.(next)
        }
      }catch(e){if(syncing!==historyState)continue
        if(historyRejected(e))return
        setLive(false)}
    }
  })().finally(()=>{syncTask=null})
  return syncTask
}
async function markRead(localIds){
  if(!localIds.length)return
  const uid=activeId, ids=localIds.map(i=>logs[i]?.dbId).filter(Boolean)
  try{
    for(let i=0;i<ids.length;i+=500)await api('/api/read',{ids:ids.slice(i,i+500)})
    if(activeId===uid){
      let changed=false
      for(const i of localIds)if(unreads.delete(i))changed=true
      if(changed){
        updateBadge()
        const badge=$('#page [data-do="recap"]')
        if(badge)badge.outerHTML=roomRecap()
        if(!memberView&&place==='coins')schedulePaint()
      }
      sync()
    }
  }catch{toast('已读状态未同步，将在重连后更新')}
}
function updateRead(){
  if(!panelActive||!isRoom()||place==='context'||menu||document.hidden||memberView||!ready)return
  const sc=$('#stream');if(!sc)return
  const r=sc.getBoundingClientRect(),visible=[]
  for(const node of sc.querySelectorAll('.msg')){
    const i=Number(node.id.slice(1));if(!unreads.has(i))continue
    const v=node.getBoundingClientRect()
    if((v.top>=r.top-2&&v.bottom<=r.bottom+2)||(v.top<=r.top&&v.bottom>=r.bottom))visible.push(i)
  }
  if(visible.length)markRead(visible)
}
const makeId=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
async function send(mode='normal'){
  if(sending||!ready||!can()||!isRoom()||memberView)return
  if(globalThis.moderationState?.muted())return toast('禁言期间不能发送消息')
  const d=draft(), linked=coin(), raw=d.value.trim(), key=draftKey(), uid=activeId
  const picker=$('.composer .picker'), candidate=picker?.dataset.cardKey
  if(!picker&&!textAddress(d)&&ambiguousAddress(d)&&!onlyRemainingAddresses(d,linked,messageAddresses(d.value))&&!$('.composer .wsChoices')){
    showPicker=true;growInput()
    return toast('请选择合约网络，或仅发送文字')
  }
  if(picker&&(!candidate||directCardKey(d)!==candidate))return toast('请选择合约，或仅发送文字')
  const direct=candidate!==d.textCA?candidate:''
  const quick=mode==='normal'&&!picker&&walletShare.onSend(d)
  const k=quick?quick.k:direct||linked,share=!!direct||selectedCard(d)||mode==='share'
  // Strip only the matched address from the outgoing card. Keep the live
  // draft untouched for retries and edits made while the send is pending.
  const caption={value:raw}
  if(direct)consumeReferences(caption,p=>matchesAddress(k,[p.ref]))
  const text=quick?quick.text:caption.value.trim()
  const resolveToken=!quick&&mode==='normal'&&!picker&&walletShare.tokenOnSend(d)
  if(!quick&&!resolveToken&&walletShare.awaitingChoice(d))return toast('请先确认关联，或选择仅文字')
  if(d.reply!=null&&!logs[d.reply])return toast('引用的原文尚未载入，请稍后重试或取消引用')
  if(d.reply!=null&&logs[d.reply].hidden)return toast('原文已被隐藏，请先取消引用')
  if($('.composer .tokenSlot')?.dataset.coin!==linked){
    updateComposerToken()
    return toast('关联代币已变化，请核对后再发送')
  }
  if(d.wallet){
    if(!walletShare.valid(d.wallet))return toast('钱包地址有误，请重新选择')
    if(k&&full(k)===d.wallet.address)return toast('钱包和关联代币地址不能相同')
    if(k&&net(k)!==d.wallet.chain)return toast('钱包和关联代币需要在同一条链上')
    if(share)return toast('请先移除钱包卡片')
  }
  if(!text&&!share&&!d.wallet&&!quick)return toast('请先输入消息')
  if(share&&!k)return toast('请先选择代币')
  const autoCall=!!(!quick&&k===linked&&canAutoCall(k,d)&&!discussionOnly(k,d)&&$('.composer .callIntent [aria-pressed="false"]'))
  const payload={autoCall,coin:coinData(k),replyTo:logs[d.reply]?.dbId??null,text,tag:d.tag||'',share}
  if(quick)payload.wallet=quick.wallet
  else if(d.wallet)payload.wallet={chain:d.wallet.chain,address:d.wallet.address}
  const scope=historyState
  let echo
  sending=true
  const button=$('[data-do=send]')
  if(button){button.disabled=true;button.textContent=resolveToken?'识别中…':'发送中…'}
  try{
    if(resolveToken)Object.assign(payload,await resolveToken())
    if(activeId!==uid||scope!==historyState||groupSwitching)return
    if(globalThis.moderationState?.muted())return toast('已被禁言，草稿已保留')
    if([payload.wallet,payload.coin].some(item=>item&&!supportsDiscussion(item.chain)))
      return toast('当前群组服务暂不支持这条链，草稿已保留')
    const fingerprint=JSON.stringify(payload)
    if(d.fingerprint!==fingerprint){d.clientId=makeId();d.fingerprint=fingerprint}
    persist()
    const request={...payload,clientId:d.clientId,asUser:uid,expectedWallet:autoCall?walletForCall(k):undefined}
    echo=chatOutbox.begin(payload,d.clientId,k)
    const post=()=>{
      if(globalThis.moderationState?.muted())throw Error('已被禁言')
      return api('/api/messages',request)
    }
    const {message}=await (echo.detached?chatOutbox.submit(echo,post):post())
    if(activeId!==uid||scope!==historyState||groupSwitching)return
    chatOutbox.confirm(echo,message)
    if(drafts[key]===d && (quick?quick.unchanged():sameDraft(d.wallet,payload.wallet)) && d.value.trim()===raw && d.tag===payload.tag && (logs[d.reply]?.dbId??null)===payload.replyTo){
      const free=key==='all'&&!d.wallet&&!d.switched&&(d.reply==null?d.manual:d.before)===''
      const restored=restoreAt(key)
      if(free&&!restored)drafts[key]={manual:'',value:'',reply:null,tag:''}
      showPicker=!restored
    }
    persist()
    // Rendering must not wait for /me, history, IndexedDB and the Call board.
    if(!indices.has(message.id))void sync()
  }catch(e){
    if(activeId!==uid||scope!==historyState||groupSwitching)return
    if(echo?.delivered){
      chatOutbox.confirm(echo,echo.delivered)
      persist()
      return
    }
    chatOutbox.fail(echo)
    toast(e.message+' · 草稿已保留')
    if([401,403,409].includes(e.status))void sync()
  }finally{
    if(scope===historyState&&!groupSwitching&&!echo?.detached){
      sending=false
      if(activeId===uid&&!memberView&&isRoom()&&key===draftKey()&&!menu){
        const end=$('#draft')?.selectionEnd
        deferredPaint=false;highlight=-1;streamAnchor=0;render(1e9);updateMarketCount()
        const f=$('#draft')
        if(f){f.focus({preventScroll:true});if(f.value&&end)f.setSelectionRange(end,end)}
      }else flushPaint()
    }
  }
}
