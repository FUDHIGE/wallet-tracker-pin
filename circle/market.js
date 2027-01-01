'use strict'
const quotes=new Map(),badLogos=new Set(),retryAfter=new Map()
let lastContext=null,pageStatus='waiting',updating=false,quoteEpoch=0,priceTick
// The device may be minutes ahead of or behind the service. Keep receipt
// anchors local to the response objects, outside messages and saved history.
const quoteTicks=new WeakMap(),securityTicks=new WeakMap(),poolTaxTicks=new WeakMap()
let lastWallOffset,sleptMs=0
function quoteTick(){
 const mono=performance.now(),offset=Date.now()-mono
 // Some platforms stop their monotonic clock during sleep. Count forward
 // gaps conservatively. A backwards wall-clock correction never rewinds age.
 if(lastWallOffset!==undefined&&offset>lastWallOffset+1000)sleptMs+=offset-lastWallOffset
 lastWallOffset=offset
 return mono+sleptMs
}
const quoteStamp=at=>Number.isSafeInteger(at)&&at>0
function anchorQuotes(start,batch,rows){
 if(!quoteStamp(batch.serverNow))return
 const end=quoteTick()
 const spent=Number.isSafeInteger(batch.serviceMs)&&batch.serviceMs>0?batch.serviceMs:0
 // Count the unaccounted round trip as transit time, but do not double
 // charge the upstream wait already included in serverNow - updatedAt.
 const sent=Math.min(start+spent,end)
 for(const row of rows){
   if(quoteStamp(row?.updatedAt)&&row.updatedAt<=batch.serverNow)
     quoteTicks.set(row,sent-(batch.serverNow-row.updatedAt))
   if(quoteStamp(row?.securityAt)&&row.securityAt<=batch.serverNow)
     securityTicks.set(row,sent-(batch.serverNow-row.securityAt))
   if(quoteStamp(row?.poolTaxAt)&&row.poolTaxAt<=batch.serverNow)
     poolTaxTicks.set(row,sent-(batch.serverNow-row.poolTaxAt))
 }
}
function preserveQuoteAge(row,prev){
 if(prev?.updatedAt!==row.updatedAt||!quoteTicks.has(prev)||!quoteTicks.has(row))return
 // Concurrent lookups and cache hits cannot restart a sample's lifetime.
 quoteTicks.set(row,Math.min(quoteTicks.get(row),quoteTicks.get(prev)))
}
const quoteDeadline=(row,ttl)=>(quoteTicks.get(row)??-Infinity)+ttl
// A cooldown, a single-token error, or a stalled request must not leave the
// last success looking live. This deadline only paints the amount; it never
// requests a quote, changes a Call snapshot or touches the draft.
const capWarnMs=15000,capHideMs=60000
let capTimer,capDue=Infinity
function stopCapClock(){
 clearTimeout(capTimer)
 capDue=Infinity
}
function planCapCheck(due){
 if(!panelActive||document.hidden||!(due<capDue))return
 stopCapClock()
 capDue=due
 capTimer=setTimeout(()=>refreshCaps(),Math.max(1,Math.ceil(due-quoteTick())))
}
function capDisplay(t){
 const at=t?.updatedAt,now=quoteTick()
 if(!Number.isFinite(t?.marketCap)||!quoteStamp(at))
   return {state:'empty',value:'—',stamp:''}
 const state=now>=quoteDeadline(t,capHideMs)?'expired':now>=quoteDeadline(t,capWarnMs)?'late':'fresh'
 if(state!=='expired')planCapCheck(quoteDeadline(t,state==='fresh'?capWarnMs:capHideMs))
 return {state,value:state==='expired'?'—':money(t.marketCap),stamp:state==='fresh'?'':'上次 '+toTime(at)}
}
function capMarkup(k,t=quotes.get(k)){
 const {state,value,stamp}=capDisplay(t)
 return '<span class="liveCap" data-cap-key="'+esc(k)+'" data-age="'+state+'">'+
   '<small>市值</small>'+(stamp?'<span class="capStamp" title="GMGN 市值 · '+stamp+' 更新">'+stamp+'</span>':'')+
   '<b>'+value+'</b></span>'
}
function capSource(t,state){
 if(!t)return !session?.marketReady?circleMarketStatus():'行情待核'
 if(!quoteStamp(t.updatedAt))return 'GMGN · 行情时间待核'
 const tick=quoteTicks.get(t)
 const days=tick==null?0:dateKey(t.updatedAt+quoteTick()-tick)-dateKey(t.updatedAt)
 const when=(days>1?days+'天前 ':days===1?'昨天 ':'')+toTime(t.updatedAt)
 if(tick==null)return 'GMGN · 行情时间待核'+(state==='expired'?' · 上次市值 '+money(t.marketCap):'')
 return 'GMGN · '+when+(state==='expired'?' · 上次市值 '+money(t.marketCap):state==='late'?' · 行情延迟':' 更新')
}
function refreshCaps(changed){
 if(!changed)stopCapClock()
 if(!panelActive||document.hidden)return
 for(const el of $$('[data-cap-key]')){
   const k=el.dataset.capKey
   if(changed&&!changed.has(k))continue
   // Manual lookup previews have no permanent key until the user accepts.
   const t=k?quotes.get(k):el.closest('form')?.lookup?.quote
   const {state,value,stamp}=capDisplay(t)
   const source=el.closest('.assetFull')?.querySelector('.capSource')
   if(source)source.textContent=capSource(t,state)
   if(el.dataset.age!==state||stamp!==(el.querySelector('.capStamp')?.textContent||'')){
     el.outerHTML=capMarkup(k,t)
   }else{
     const b=el.querySelector('b')
     if(b.textContent!==value)b.textContent=value
   }
 }
 refreshOriginValues(changed)
}
// Local to the room and member. Keep one observation per chain + complete
// contract. A cached pair never becomes a live value or enters a message.
const taxHistory=new Map(), taxLimit=256
function taxStamp(entry){
 return 'GMGN 上次读取 · '+new Date(entry.at).toLocaleString('zh-CN',{hour12:false})
}
function cachedTax(k){
 const value=insidePanel&&customTokens[k]&&taxHistory.get(formatKey(net(k),full(k)))
 return value&&plausibleTotal(k,value.pair)?value:null
}
function restoreTaxHistory(){
 taxHistory.clear()
 if(!insidePanel)return
 try{
   const rows=JSON.parse(localStorage.getItem(storageKey()+'.tax.v1')||'[]')
   for(const [key,entry] of rows.slice(-taxLimit)){
     if(typeof key!=='string'||!entry||!Number.isSafeInteger(entry.at)||entry.at<=0||entry.at>Date.now())continue
     const [chain,ca]=key.split('/')
     if(!ca||!validAddress(chain,ca)||key!==formatKey(chain,ca))continue
     if(Array.isArray(entry.pair)&&entry.pair.length===2&&entry.pair.every(v=>Number.isFinite(v)&&v>=0&&v<=100))
       taxHistory.set(key,{at:entry.at,pair:entry.pair,parts:entry.parts})
   }
 }catch{} // A missing or damaged cache must not affect login or drafts.
}
function saveTaxHistory(){
 try{localStorage.setItem(storageKey()+'.tax.v1',JSON.stringify([...taxHistory]))}catch{}
}
function rememberTax(k){
 const pair=totalFor(k)
 if(!pair||!ready||!activeId||!lastContext.observedAt)return
 const key=formatKey(net(k),full(k)),at=lastContext.observedAt
 const entry={at,pair:[...pair],parts:taxParts(pair,quotes.get(k))}
 // A price-only refresh cannot improve a breakdown saved for the very
 // same GMGN page observation. Never copy it to a different observation.
 const saved=taxHistory.get(key)
 if(quotes.get(k)?.securityPending&&saved?.at===at&&saved.pair.every((v,i)=>v===pair[i]))return
 if(JSON.stringify(taxHistory.get(key))===JSON.stringify(entry))return
 taxHistory.delete(key)
 taxHistory.set(key,entry)
 if(taxHistory.size>taxLimit)taxHistory.delete(taxHistory.keys().next().value)
 saveTaxHistory()
}
const tickerOk=s=>typeof s==='string'&&/^[\p{L}\p{M}\p{N}\p{Extended_Pictographic} ._$-]{1,32}$/u.test(s)
function resetPrices(){
  stopCapClock();stopPriceTimer();priceStarts.clear();pricePauseUntil=slowLevel=healthyBatches=0
  quoteEpoch++;quotes.clear();taxHistory.clear();retryAfter.clear();badLogos.clear();updating=false
  for(const k of keys){delete pads[k];delete longNames[k]}
}
function updateBadge(){
  postHost('badge',{unread:ready&&(unreads.size>0||alertCount()>0)})
}
function market(){updateBadge()}
function updateMarketCount(){updateBadge()}
globalThis.circleNotify=()=>updateBadge()
// While typing or sharing, normal paints can be deferred. Only replace tax
// fragments so that a change of tab never leaves taxes on the wrong card.
function refreshTaxViews(){
 for(const el of $$('[data-tax-key]')){
   const k=el.dataset.taxKey
   if(!customTokens[k]||(k!==current&&!el.classList.contains('totalTax')))continue
   const detail=el.closest('.marketTaxDetails')
   if(detail)detail.outerHTML=marketTaxDetails(k)
   else el.outerHTML=marketTags(k)
 }
}
function changeMarket(k,mode='auto'){
  if(!keys.includes(k))return
  const netId=networks.slug(net(k)),ca=full(k)
  if(insidePanel)postHost('navigate',{net:netId,address:ca,mode})
  else window.open('https://gmgn.ai/'+netId+'/token/'+ca,'_blank','noopener,noreferrer')
}
function syncContext(){
  if(!ready||!can()||!insidePanel||!panelActive)return
  const c=lastContext
  const k=c&&supportsDiscussion(c.chain)&&validAddress(c.chain,c.address)?tokenKey({...c,symbol:c.address.slice(0,5)+'..'+c.address.slice(-4)}):''
  if(k===current){if(k)rememberTax(k);updateChoices();return}
  const d=drafts.all
  // A draft started away from GMGN must also keep its original (empty)
  // association when a market link brings a contract into the foreground.
  if(d&&cfg.auto){
    if(d.reply!=null&&d.before==null)d.before=current
    if(d.reply==null&&d.manual===null&&hasContent(d)){
      d.manual=current;d.switched=true
    }
  }
  current=k;if(k)rememberTax(k);persist()
  updateChoices()
  schedulePaint()
  requestPricesSoon()
}
window.addEventListener('message',e=>{
  if(!insidePanel||e.source!==parent||e.origin!==location.origin)return
  if(e.data?.circle==='failed'){
    if(e.data.reason==='inactive')return toast('请等 GMGN 页面打开后再切币')
    return toast('GMGN 未能切换代币，请稍后重试')
  }
  // startup requests a fresh context as soon as all deferred scripts are ready.
  if(e.data?.circle!=='context'||typeof applyLight!=='function')return
  applyLight(!!e.data.light)
  if(isGate)return
  const showing=!panelActive&&e.data.visible
  panelActive=!!e.data.visible
  if(!panelActive){stopCapClock();stopPriceTimer();lastContext=null;refreshTaxViews();persist();return}
  if(showing)refreshCaps()
  pageStatus=e.data.status||'other'
  walletShare.page(e.data.pageChain)
  const prev=lastContext
  lastContext=e.data.context
  syncContext()
  if(ready&&can()&&(showing||prev?.totalTax||lastContext?.totalTax))refreshTaxViews()
  if(!showing&&prev&&lastContext&&prev.chain===lastContext.chain&&prev.address===lastContext.address&&
      String(prev.totalTax)!==String(lastContext.totalTax)){if(place==='story')requestPricesSoon();return}
  refreshPrices()
  if(showing&&ready){
    if(!live)sync()
    schedulePaint()
    clearTimeout(readTimer);readTimer=setTimeout(updateRead,1000)
  }
})
document.addEventListener('error',e=>{
 const img=e.target
 if(img.tagName==='IMG'&&img.closest('.tokenArt')){badLogos.add(img.src);img.hidden=true}
},true)
function installQuote(k,t){
 if(!t || t.error || t.chain!==net(k)||t.address!==full(k))return
 const prev=quotes.get(k)
 if(quoteTicks.has(prev)&&(!quoteTicks.has(t)||prev.updatedAt>t.updatedAt))return
 preserveQuoteAge(t,prev)
 // Price and security have separate clocks. A price-only reply can reuse
 // this contract's security values only until their original expiry.
 if(prev&&prev.chain===t.chain&&prev.address===t.address&&securityTicks.has(prev)){
   const tick=securityTicks.get(prev)
   const now=quoteTick()
   if(t.securityPending&&quoteTicks.has(t)&&now-tick<300000){
     t.buyTax=prev.buyTax
     t.sellTax=prev.sellTax
     t.securityAt=prev.securityAt
     securityTicks.set(t,tick)
     if(poolTaxTicks.has(prev)&&now-poolTaxTicks.get(prev)<15000&&
         t.quote===prev.quote&&t.poolExchange===prev.poolExchange&&t.poolFee===prev.poolFee){
       t.poolTaxAt=prev.poolTaxAt
       t.poolTaxBuy=prev.poolTaxBuy
       t.poolTaxSell=prev.poolTaxSell
       poolTaxTicks.set(t,poolTaxTicks.get(prev))
     }
   }else if(t.securityAt===prev.securityAt&&securityTicks.has(t)){
     securityTicks.set(t,Math.min(tick,securityTicks.get(t)))
   }
   if(t.poolTaxAt===prev.poolTaxAt&&poolTaxTicks.has(prev)&&poolTaxTicks.has(t))
     poolTaxTicks.set(t,Math.min(poolTaxTicks.get(prev),poolTaxTicks.get(t)))
 }
 quotes.set(k,t)
 if(tickerOk(t.symbol)){
   tok[k][0]=customTokens[k].symbol=t.symbol
   tok[k][4]='<text fill="white" x="12" y="16" font-size="11" font-weight="600" text-anchor="middle">'+esc([...t.symbol][0])+'</text>'
 }
 longNames[k]=t.name||name(k)
 const p=t.launchpad||''
 pads[k]=/four[._ -]?meme/i.test(p)?'Four.meme':/flap/i.test(p)?'Flap':p
 meta[k]=[t.quote||'待核',t.buyTax,t.sellTax]
 const key=formatKey(t.chain,t.address)
 if(taxHistory.has(key)&&!cachedTax(k)){
   taxHistory.delete(key)
   saveTaxHistory()
 }
 if(k===current)rememberTax(k)
 stats[k]=[t.marketCap,null,null,t.holders,null]
}
// Reconcile both directions separately. The market snapshot is a subtotal,
// never a replacement for a verified page total. No fixed platform fee.
function taxParts(total,quote){
 if(!quote)return
 const token=[quote.buyTax,quote.sellTax],base=[quote.poolTaxBuy,quote.poolTaxSell]
 const fits=(a,b)=>a.every((n,i)=>Number.isFinite(n)&&n>=0&&n<=b[i]+1e-8)
 if(!fits(token,total))return
 const minus=(a,b)=>a.map((n,i)=>+(n-b[i]).toFixed(6))
 const fees=minus(total,token)
 const fee=quote.poolFee
 const hasFee=Number.isFinite(fee)&&fee>0
 const direct=hasFee&&fits([fee,fee],fees)
 const subtotal=fits(base,total)&&fits(token,base)
 if(hasFee&&!direct)return {token,fees}
 if(!direct&&!subtotal)return {token,fees}
 const main=direct?[fee,fee]:minus(base,token)
 if(!main.every(n=>n>0)||subtotal&&direct&&main.some((n,i)=>Math.abs(base[i]-token[i]-n)>0.005))return {token,fees}
 const exchange=quote.poolExchange
 const venue=exchange==='pancake_v2'?'Pancake V2':exchange==='pancake_v3'?'Pancake V3':''
 return {token,main,extra:minus(fees,main),venue}
}
function marketTaxDetails(k){
 const live=totalFor(k),cached=!live&&cachedTax(k)
 const tags=marketTags(k)
 if(!live&&!cached)return chunk(tags+chunk(mut('打开该合约的 GMGN 页面核实总税。'),'taxNote'),'marketTaxDetails')
 const parts=live?taxParts(live,quotes.get(k)):cached.parts
 const row=(label,pair,cls,subtitle='')=>{
   if(!Array.isArray(pair)||pair.length!==2||!pair.every(n=>Number.isFinite(n)&&n>=0&&n<=100))return ''
   return chunk('<span>'+label+(subtitle?' '+mut(esc(subtitle)):'')+'</span>'+pair.map(n=>'<b>'+n+'%</b>').join(''),'taxLine '+cls)
 }
 const header=chunk('<span>税费明细</span><span>买入</span><span>卖出</span>','taxLine taxHead')
 let rows='',note=''
 if(parts){
   rows=row('代币税',parts.token,'tokenTax')
   if(parts.main){
     rows+=row('主池费',parts.main,'poolFee',parts.venue)
     rows+=row('中转等费用',parts.extra,'routeFee')
     note='池费按 GMGN 数据差额推算，已含在总税内。'
   }else{
     rows+=row('池费合计',parts.fees,'combinedFees')
     note='池费为总税减去代币税，暂无法单独核实各池费率。'
   }
 }else note='已取得页面总税，分项暂不可用。'
 if(cached)note=taxStamp(cached)+'。'+note
 return chunk(header+tags+rows+chunk(mut(note),'taxNote'),'marketTaxDetails')
}
function marketDetails(k){
 const v=quotes.get(k),links=[]
 if(v?.twitter)links.push('<a rel="noopener noreferrer" target="_blank" href="https://x.com/'+encodeURIComponent(v.twitter)+'">@'+esc(v.twitter)+'</a>')
 if(v?.website?.startsWith('https://'))links.push('<a rel="noopener noreferrer" target="_blank" href="'+esc(v.website)+'">项目官网 ↗</a>')
 const status=capSource(v,capDisplay(v).state)
 return chunk('<small class="capSource">'+esc(status)+'</small>'+flex+link('token:'+k,'打开 GMGN ↗'),'row')+
 (v?.holders!=null?chunk(mut('持有人')+'<b>'+Number(v.holders).toLocaleString()+'</b>','between'):'')+chunk(links.join('　'),'row wrap')+
 originLinks(k,callByCoin.get(k)?.first,'story')
}
// One timer per panel. Intervals are measured between request starts so
// response latency, user interaction and SSE notifications don't shift them.
const pollPlans=[
 {focused:3000,visible:5000},
 {focused:5000,visible:10000},
 {focused:10000,visible:20000}
]
const priceStarts=new Map()
let priceDue=Infinity,slowLevel=0,healthyBatches=0,pricePauseUntil=0
function pricesActive(){
 return ready&&panelActive&&!document.hidden&&!memberView&&session?.marketReady
}
function stopPriceTimer(){
 clearTimeout(priceTick)
 priceDue=Infinity
}
function planPrices(delay){
 if(!pricesActive()||updating||!Number.isFinite(delay))return
 const now=performance.now(),at=Math.max(now+delay,pricePauseUntil)
 if(at>=priceDue)return
 stopPriceTimer()
 priceDue=at
 priceTick=setTimeout(refreshPrices,Math.max(0,Math.ceil(at-now)))
}
function requestPricesSoon(){planPrices(120)}

// Clip against the nested scroller as well as the iframe. A partly visible
// card still counts when only the bottom of the card is on screen.
function visiblePriceKeys(surface){
 const ids=new Set(),clips=new Map(),seen=new Set()
 const screen={top:0,left:0,right:innerWidth,bottom:innerHeight}
 function clipOf(el){
   if(!el||el===document.body)return screen
   if(clips.has(el))return clips.get(el)
   const parent=clipOf(el.parentElement)
   const style=getComputedStyle(el)
   const x=style.overflowX!=='visible',y=style.overflowY!=='visible'
   let clip=parent
   if(x||y){
     const r=el.getBoundingClientRect()
     clip={left:x?Math.max(parent.left,r.left):parent.left,right:x?Math.min(parent.right,r.right):parent.right,
       top:y?Math.max(parent.top,r.top):parent.top,bottom:y?Math.min(parent.bottom,r.bottom):parent.bottom}
   }
   clips.set(el,clip)
   return clip
 }
 for(const el of surface.querySelectorAll('[data-market-key],[data-do^="token:"],[data-do^="story:"]')){
   const key=el.dataset.marketKey||el.dataset.do.split(':')[1]
   if(!customTokens[key]||ids.has(key))continue
   const card=el.closest('.coinCard,.assetFull')||el
   if(seen.has(card))continue
   seen.add(card)
   const r=card.getBoundingClientRect()
   if(!r.width||!r.height||r.bottom<=0||r.top>=innerHeight)continue
   const c=clipOf(card.parentElement)
   if(Math.min(c.right,r.right)>Math.max(c.left,r.left)&&Math.min(c.bottom,r.bottom)>Math.max(c.top,r.top)
      &&getComputedStyle(card).visibility==='visible')ids.add(key)
 }
 return ids
}
function adaptPrices(batch,elapsed,error){
 const rows=batch?.tokens||[]
 const limited=error?.status===429||rows.some(t=>t.status===429)
 const retry=Number(batch?.retryAfterMs??error?.retryAfterMs)
 const pause=Number.isFinite(retry)&&retry>0?retry:limited?(error?60000:30000):0
 const busy=rows.some(t=>t.status===503)
 const pressure=Math.max(batch?.slowLevel===2?2:batch?.slowLevel===1?1:0,
   pause||elapsed>=4000?2:elapsed>=2000||busy?1:0,
   error?Math.min(2,slowLevel+1):0)
 if(pressure>=slowLevel){
   slowLevel=pressure;healthyBatches=0
 }else if(++healthyBatches>=2||
    (batch?.adaptive===true&&pressure===0&&elapsed<1500&&rows.length>0&&rows.every(t=>!t.error))){
   // A healthy reply from an adaptive server can clear one transient
   // pressure level immediately. Older servers keep the two-batch rule.
   slowLevel--;healthyBatches=0
 }
 // Honor an upstream cooldown even when the user scrolls or changes tabs.
 const gap=pause|| (error?pollPlans[slowLevel].focused:0)
 if(gap)pricePauseUntil=Math.max(pricePauseUntil,performance.now()+gap)
}
function paintPrices(changed,redraw){
 if(!pricesActive())return
 if(changed.size&&(place==='ranks'||place==='detail'))redraw=true
 if(redraw){
   if(menu)for(const node of $$('#overlay [data-market-key]')){
     const k=node.dataset.marketKey
     if(changed.has(k))node.outerHTML=tokenPair(k)
   }
   updateChoices();paintQuotePage()
   if(deferredPaint)refreshTaxViews()
 }
 // A price tick alone must not recreate the list, move focus, or interrupt
 // typing. Labels and card structure are still painted by the usual renderer.
 if(!redraw||menu||deferredPaint)refreshCaps(changed)
}
async function refreshPrices(){
 stopPriceTimer()
 if(!pricesActive()||updating)return
 const now=performance.now()
 if(now<pricePauseUntil){planPrices(pricePauseUntil-now);return}
 const focused=new Set([current,topic()].filter(k=>k&&customTokens[k]))
 const visible=visiblePriceKeys(menu?$('#overlay'):$('#page'))
 // Request pool tax components only for the active, independently matched
 // GMGN header. An API snapshot must not stand in for a verified page total.
 const detailChain=place==='story'&&arg===current&&customTokens[arg]?net(arg):''
 const detailSupported=detailChain==='BSC'||(['XLAYER','INK'].includes(detailChain)&&hasChainFeature(session,'discussion',detailChain))
 const detail=detailSupported&&totalFor(arg)?arg:''
 const plan=pollPlans[slowLevel]
 const candidates=[]
 let next=Infinity
 for(const k of new Set([...focused,...visible])){
   if(!supportsDiscussion(net(k)))continue
   const last=priceStarts.get(k)??-Infinity
   const interval=focused.has(k)?plan.focused:plan.visible
   const wantDetail=(k===detail&&quotes.has(k)&&!quotes.get(k).detailChecked)||
     (place==='story'&&arg===k&&quotes.get(k)?.securityPending)
   const due=Math.max(retryAfter.get(k)??0,wantDetail?0:last+interval)
   if(now>=due)candidates.push({key:k,focused:focused.has(k),due})
   else next=Math.min(next,due)
 }
 // Spread a burst of newly opened panels once. Use the regular timer so
 // visibility changes, scrolling and sign-out can cancel this first pass.
 const spread=!priceStarts.size&&!pricePauseUntil&&candidates.length>=4&&place!=='story'&&place!=='detail'
   ?1+Math.floor(Math.random()*350):0
 // Huge viewports already split into multiple batches. Start their first
 // page immediately and spread the tail instead.
 if(spread&&candidates.length<=12){
   pricePauseUntil=now+spread
   planPrices(0)
   return
 }
 // Reuse the same timer and quota for a few stale first mentions. Visible
 // and foreground tokens always take priority and are never duplicated.
 if(place==='ranks'&&!menu&&candidates.length<12&&typeof queueRankQuotes==='function')
   next=Math.min(next,queueRankQuotes(now,plan.visible,focused,visible,candidates))
 if(!candidates.length){planPrices(next-now);return}
 // Give the two foreground tokens first choice; rotate all other due rows.
 candidates.sort((a,b)=>Number(b.focused)-Number(a.focused)||a.due-b.due)
 const chosen=candidates.slice(0,12).map(t=>t.key)
 const epoch=quoteEpoch
 updating=true
 pricePauseUntil=now+[220,500,1000][slowLevel]+spread
 for(const k of chosen)priceStarts.set(k,now)
 try{
   const started=quoteTick()
   const batch=await api('/api/market',{
     fastCards:place==='story'||place==='detail'?undefined:true,
     tokens:chosen.map(k=>focused.has(k)?{...coinData(k),focused:true}:coinData(k)),
     detail:detail&&chosen.includes(detail)?coinData(detail):undefined
   })
   if(epoch!==quoteEpoch)return
   anchorQuotes(started,batch,batch.tokens)
   adaptPrices(batch,performance.now()-now)
   // When a burst queues a batch, the server may only start reading prices
   // seconds after we sent it. Keep visible cards together, but move their
   // next tick past the cache window of the newest real sample in this batch.
   // Do not touch quote age, fast foreground timers or retry deadlines.
   if(batch.adaptive===true&&batch.serviceMs>=700&&quoteStamp(batch.serverNow)){
     const at=performance.now()
     let anchor=now
     for(const row of batch.tokens){
       if(row.error||!quoteStamp(row.updatedAt)||row.updatedAt>batch.serverNow)continue
       const k=contracts.get(formatKey(row.chain,row.address))
       if(!chosen.includes(k)||focused.has(k))continue
       anchor=Math.max(anchor,at-(batch.serverNow-row.updatedAt)-400)
     }
     if(anchor>now)for(const k of chosen)if(!focused.has(k))priceStarts.set(k,anchor)
   }
   const changed=new Set()
   let redraw=false
   for(const t of batch.tokens){
     const k=contracts.get(formatKey(t.chain,t.address))
     if(!chosen.includes(k)||t.error)continue
     if(k===detail)t.detailChecked=true
     const prev=quotes.get(k)
     if(!prev||place==='story'&&k===arg||
       ['symbol','name','logo','quote','launchpad','buyTax','sellTax'].some(field=>prev[field]!==t[field]))redraw=true
     installQuote(k,t)
     changed.add(k)
   }
   for(const k of chosen){
     if(changed.has(k))retryAfter.delete(k)
     else retryAfter.set(k,performance.now()+10000)
   }
   if(changed.size)paintPrices(changed,redraw)
 }catch(e){
   if(epoch!==quoteEpoch)return
   adaptPrices(null,performance.now()-now,e)
   if(e.status===503)sync()
 }finally{
   if(epoch===quoteEpoch){
     updating=false
     // The viewport or current contract may have changed while in flight.
     planPrices(0)
   }
 }
}
document.addEventListener('scroll',requestPricesSoon,true)
document.addEventListener('click',requestPricesSoon)
// Clicking into an unfocused panel fires focus between pointerdown and click.
// Replacing the board mid-press detaches the target and loses that first click.
let boardPress=null,boardPaint=false
document.addEventListener('pointerdown',e=>{
 if(e.isPrimary&&place==='ranks'&&e.target.closest('#page'))boardPress=e.pointerId
},true)
function releaseBoard(e){
 if(boardPress===null||e.pointerId!=null&&boardPress!==e.pointerId)return
 boardPress=null
 if(!boardPaint)return
 boardPaint=false
 setTimeout(()=>{if(place==='ranks'&&pricesActive())paintQuotePage()},0)
}
document.addEventListener('pointerup',releaseBoard,true)
document.addEventListener('pointercancel',releaseBoard,true)
window.addEventListener('blur',releaseBoard)
function paintQuotePage(){
 if(place==='ranks'&&boardPress!==null)boardPaint=true
 else schedulePaint()
}
function resumeQuotes(){
 refreshCaps()
 if(pricesActive()&&(place==='ranks'||place==='detail'))paintQuotePage()
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){stopCapClock();stopPriceTimer()}
 else{resumeQuotes();planPrices(0)}
})
window.addEventListener('resize',requestPricesSoon)
window.addEventListener('focus',resumeQuotes)
window.addEventListener('pageshow',()=>{resumeQuotes();requestPricesSoon()})
window.addEventListener('pagehide',()=>{stopCapClock();stopPriceTimer()})
function customForm(action){
 const preferred=current?net(current):walletShare.currentNetwork()||'BSC'
 return '<form id="tokenForm" data-mode="'+action+'"><label for="tokenChain">网络</label><div class="field"><select id="tokenChain">'+
 tokenNets.filter(supportsDiscussion).map(c=>netOption(c,preferred)).join('')+'</select></div><label for="tokenAddress">完整合约地址</label>'+
 '<div class="field"><input id="tokenAddress" autocomplete="off" spellcheck="false" placeholder="粘贴合约地址或 GMGN 代币链接" maxlength="512" required></div>'+
 '<label for="tokenName">代币名</label><div class="field"><input id="tokenName" maxlength="32" placeholder="'+(session.marketReady?'自动识别，也可手动填写':'输入代币名')+'"></div>'+
 '<p id="tokenHint" class="note" role="status">'+(session.marketReady?'按链和完整合约归档，同名代币分开讨论。':esc(circleMarketStatus()))+'</p>'+
 '<p class="red" role="alert" id="tokenError"></p><button class="primary full" type="submit">确认添加</button></form>'
}
let lookupTimer
async function lookupToken(form){
 const chain=form.querySelector('select').value,address=form.querySelector('#tokenAddress').value.trim()
 if(!supportsDiscussion(chain)||!validAddress(chain,address)||!session.marketReady)return null
 const key=formatKey(chain,address)
 if(form.lookup?.key===key)return form.lookup.task
 const hint=form.querySelector('#tokenHint')
 hint.textContent='正在识别代币…'
 const started=quoteTick()
 const task=api('/api/market',{tokens:[{chain,address}]}).then(r=>{
   const t=r.tokens[0]
   if(!form.isConnected||form.lookup?.key!==key)return null
   if(!t||t.error)throw Error(t?.error||'未找到代币')
   if(t.chain!==chain||typeof t.address!=='string'||formatKey(t.chain,t.address)!==key)throw Error('返回的网络或合约不匹配')
   anchorQuotes(started,r,r.tokens)
   if(tickerOk(t.symbol))form.querySelector('#tokenName').value=t.symbol
   form.lookup.quote=t
   hint.innerHTML=pairMarkup(t.symbol||t.name,t.quote)+(t.marketCap!=null?' · '+capMarkup('',t):'')
   return t
 }).catch(e=>{if(form.lookup?.key===key)hint.textContent=e.message+'，可手动输入代币名。';return null})
 form.lookup={key,task}
 return task
}
function onChangeToken(el){
 const form=el.closest('#tokenForm')
 if(!form||!['tokenAddress','tokenChain'].includes(el.id))return
 const a=$('#tokenAddress'),chain=$('#tokenChain')
 const input=a.value.trim()
 let link
 if(/^https?:\/\//i.test(input))try{link=tokenLinks.parse(new URL(input))}catch{}
 if(link?.kind==='token'&&supportsDiscussion(link.chain)){chain.value=link.chain;a.value=link.address}
 else if(el===a&&networks.native(input))chain.value=networks.native(input)
 else if(el===a&&networks.sensitive(chain.value)&&validAddress('BSC',input))chain.value='BSC'
 form.lookup=null;$('#tokenName').value='';$('#tokenError').textContent=''
 $('#tokenHint').textContent=session.marketReady?'按链和完整合约归档，同名代币分开讨论。':circleMarketStatus()
 clearTimeout(lookupTimer);lookupTimer=setTimeout(()=>{if(form.isConnected)lookupToken(form)},300)
}
document.addEventListener('input',e=>onChangeToken(e.target))
async function submitCustom(action){
 const form=$('#tokenForm')
 if(!form||form.dataset.busy)return
 const chain=$('#tokenChain').value,address=$('#tokenAddress').value.trim(),error=$('#tokenError')
 if(!supportsDiscussion(chain)||!validAddress(chain,address)){error.textContent='请输入与所选网络匹配的完整合约地址';return}
 const button=form.querySelector('button[type=submit]')
 form.dataset.busy='1';button.disabled=true
 try{
   const t=await lookupToken(form)
   if(!form.isConnected||chain!==$('#tokenChain').value||address!==$('#tokenAddress').value.trim())return
   const symbol=$('#tokenName').value.trim()
   if(!tickerOk(symbol)){error.textContent='请输入 1 到 32 个字的代币名称，去掉特殊标记';return}
   const k=tokenKey({chain,address,symbol})
   if(t)installQuote(k,t)
   dispatch(action+':'+k)
 }finally{delete form.dataset.busy;button.disabled=false}
}
function copyText(s){let f=document.createElement('textarea');f.value=s;f.style.position='fixed';f.style.left='-9999px';document.body.append(f);f.select();let done=false;try{done=document.execCommand('copy')}catch{}f.remove();if(done)return toast('已复制');navigator.clipboard?.writeText(s).then(()=>toast('已复制')).catch(()=>toast('复制失败，请手动选择'))}
