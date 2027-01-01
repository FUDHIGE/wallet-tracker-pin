(() => {
'use strict'
const $=id=>document.getElementById(id)
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const svg=(d,other='')=>`<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${d}"/>${other}</svg>`
const x=svg('M6 6l12 12M6 18 18 6'),eye=svg('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z','<circle cx="12" cy="12" r="3"/>')
const external=svg('M13 4h7v7M20 4l-9 9M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5')
const themeDay=svg('M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4','<circle cx="12" cy="12" r="4.1"/>')
const themeNight=svg('M20 14.3A8.6 8.6 0 0 1 9.7 4a8.7 8.7 0 1 0 10.3 10.3Z')
const note=svg('M10 16V3h4a6.4 6.4 0 0 0 6 6v4a10.8 10.8 0 0 1-6-2v5a6 6 0 1 1-7-5.9V14a2.1 2.1 0 1 0 3 2Z')
const weibo=svg('M14 8c3-1.2 5-.7 4.4 1.8 2.6.7 3.3 2.6 2.2 4.9-1.8 4-8.3 6-13.5 4.7C2 18.2 1 15 3.8 11c2.6-3.9 8.3-8.5 8.6-4l-.2 1.6L14 8Zm2-5a6.2 6.2 0 0 1 6 5m-6-2a3 3 0 0 1 3 2','<ellipse cx="10.4" cy="14.4" rx="4.1" ry="2.9" transform="rotate(-15 10 14)"/>')
const channels=[['微博','实时热搜','coral',weibo],['抖音','热点榜','cyan',note],['抖音','挑战榜','rose',note]]
const full=i=>channels[i][0]+channels[i][1]
const isPop=location.hash==='#window'
$('exit').innerHTML=$('feedClose').innerHTML=$('boardDialog').querySelector('.modhead button').innerHTML=x
$('feedContact').insertAdjacentHTML('beforeend',external)
for(const btn of document.querySelectorAll('header button[aria-controls]')){
 const target=$(btn.getAttribute('aria-controls'))
 const syncOpen=()=>btn.setAttribute('aria-expanded',String(target.open))
 new MutationObserver(syncOpen).observe(target,{attributeFilter:['open']})
 syncOpen()
}
$('pop').innerHTML=isPop?x:external
if(isPop){$('pop').title='关闭独立窗口';$('pop').setAttribute('aria-label','关闭独立窗口')}
const key='mn.hot.top50.words.v1'
let mode=0, popwin
const expanded=new Set()
const day=86400000
const state0=()=>({watch:[],block:[],hidden:[],read:{},left:{},theme:'dark',updated:0})
function load(){
 try{
 const r=JSON.parse(localStorage.getItem(key))
 if(r&&['watch','block','hidden'].every(k=>Array.isArray(r[k])&&r[k].every(v=>typeof v==='string')))return {...state0(),...r}
 }catch{}
 return state0()
}
let state=load()
const terms=(s,words)=>words.find(w=>s.toLowerCase().includes(w.toLowerCase()))
const under=s=>String(s).trim().toLowerCase()
const match=e=>terms(e.title,state.watch)
const permitted=e=>!state.hidden.includes(e.id)&&!terms(e.title,state.block)
function highlight(title){
 const all=state.watch.map(w=>w.toLowerCase()).sort((a,b)=>b.length-a.length)
 const lower=title.toLowerCase()
 let out=''
 for(let j=0;j<title.length;){
 const w=all.find(t=>t&&lower.startsWith(t,j))
 if(w){out+='<mark>'+esc(title.slice(j,j+w.length))+'</mark>';j+=w.length}
 else{out+=esc(title[j]);j++}
 }
 return out
}
function save(){
 state.updated=Math.max(Date.now(),state.updated+1)
 try{localStorage.setItem(key,JSON.stringify(state))}catch{$('note').textContent='当前浏览器限制本地保存，设置仅本次生效。'}
}
function sync(next){
 if(!next||next.updated<=state.updated)return
 state=next;render()
 if($('dlg').open)updatePane()
}
window.addEventListener('storage',e=>{if(e.key===key)sync(load())})

const ids=['weibo','hot','challenge']
const shownBoard=k=>window.HotAlerts.selected(ids[k])
const enabledBoards=()=>ids.map((_,i)=>i).filter(shownBoard)
window.addEventListener('mn-boards-changed',()=>{
 expanded.clear()
 jumpIndex.clear()
 render(true)
})
const wide=matchMedia('(min-width:900px)')
const minutes=60000
const hasTime=t=>Number.isFinite(t)&&t>0&&t<8640000000000000
const iso=t=>new Date(t+8*3600000).toISOString()
const hm=t=>iso(t).slice(11,16)
const hms=t=>iso(t).slice(11,19)
const stamp=t=>iso(t).slice(0,19).replace('T',' ')
let payload=null,latency=null,received=0,serial=0,loading=false,offline=false,lastRequest=0,error=''
const powerKey='mnHotEnabledV1', power=$('hotEnabled')
const nativeStore=location.protocol==='chrome-extension:'?globalThis.chrome?.storage?.local:null
let running=null, refreshTimer, requests
let lists=ids.map(()=>[])
const getBoard=i=>payload?.boards?.[ids[i]]
// Fallback rows are only ever used to draw the list. They never enter the live packet.
const lastGood=new Map()
function displayBoard(k){
 const b=getBoard(k)
 if(b?.status==='ok'||b?.status==='partial')return b
 const old=lastGood.get(k)
 return old&&old.observed<payload?.at&&payload.now-old.observed<=86400000?old:b
}
function rememberDisplay(){
 ids.forEach((id,k)=>{
  const b=getBoard(k),good=b?.status==='ok'?b:b?.lastGood
  if(good?.status==='ok'&&good.observed<=payload.now+5000&&(!lastGood.has(k)||lastGood.get(k).observed<good.observed))lastGood.set(k,good)
 })
}
const feed=watchHotFeed()
const stale=i=>{
 const b=getBoard(i)
 return !b||b.status!=='ok'||!hasTime(b.observed)||b.observed>payload.now+5000||feed.late(i)
}
const defaultLink=(i,title)=>(i===0?'https://s.weibo.com/weibo?q=':'https://www.douyin.com/search/')+encodeURIComponent(title)
function safeLink(i,item){
 try{
  const u=new URL(item.url)
  const good=i===0?['s.weibo.com','m.weibo.cn','weibo.com','www.weibo.com']:['www.douyin.com','douyin.com','so.douyin.com']
  if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&good.includes(u.hostname))return u.href
 }catch{}
 return defaultLink(i,item.title)
}
function readEntries(i){
 const rows=displayBoard(i)?.items
 if(!Array.isArray(rows))return []
 return rows.filter(r=>r&&typeof r.title==='string'&&r.title.trim()&&Number.isInteger(r.rank)&&r.rank>0&&r.rank<=50&&Number.isFinite(r.heat)&&r.heat>=0)
 .map(r=>({id:i+'|'+r.title,source:i,title:r.title,rank:r.rank,heat:r.heat,url:safeLink(i,r)}))
 .sort((a,b)=>a.rank-b.rank)
}
function getTheme(){
 if(window.parent!==window){
  try{return parent.document.documentElement.dataset.theme||state.theme}catch{}
 }
 return state.theme
}
function applyTheme(){
 const dark=getTheme()!=='light'
 document.documentElement.dataset.theme=dark?'dark':'light'
 $('theme').innerHTML=dark?themeDay:themeNight
 $('theme').title=dark?'白天模式':'夜间模式'
 $('theme').setAttribute('aria-label',$('theme').title)
}
if(parent!==window){
 document.body.classList.add('frame')
 // Use the outer sidebar's actual metrics, including its density preferences.
 // The iframe's own width differs by the width of the navigation rail.
 function syncHeader(){
  try{
   const doc=parent.document, head=doc.querySelector('#compose .tHead')
   if(!head)return
   document.documentElement.dataset.density=doc.documentElement.dataset.density||'compact'
   const css=el=>parent.getComputedStyle(el)
   const h=css(head), title=css(head.querySelector('b')), tag=css(head.querySelector('.chainTag'))
   const hit=css(head.querySelector('button')), icon=head.querySelector('button svg')
   const metrics={inset:css(doc.getElementById('viewport')).getPropertyValue('--space'),
    height:h.minHeight,family:title.fontFamily,size:title.fontSize,line:title.lineHeight,
    gap:title.columnGap,hit:hit.height,icon:icon?css(icon).width:'15px',
    label:h.getPropertyValue('--dp-label')||'12.5px',meta:tag.fontSize,tag:tag.lineHeight}
   for(const [k,v] of Object.entries(metrics))document.documentElement.style.setProperty('--head-'+k,v)
  }catch{}
 }
 syncHeader()
 window.addEventListener('resize',syncHeader)
 try{new MutationObserver(()=>{applyTheme();syncHeader()}).observe(parent.document.documentElement,{attributeFilter:['data-theme','data-density']})}catch{}
}
$('theme').onclick=()=>{state.theme=state.theme==='dark'?'light':'dark';save();applyTheme()}
$('pop').onclick=()=>{
 if(isPop){window.close();return}
 if(popwin&&!popwin.closed){popwin.focus();return}
 const url=new URL(location.href)
 url.searchParams.delete('at')
 url.searchParams.delete('view')
 url.hash='window'
 popwin=window.open(url.href,'mn_hot_top50','popup=yes,width=1160,height=820,resizable=yes,scrollbars=yes')
 if(!popwin)$('note').textContent='浏览器未打开独立窗口，请允许弹出窗口后再试。'
}
$('refresh').innerHTML=svg('M20 10a8 8 0 1 0-1.8 7M20 4v6h-6')
// Local filters never alter archived positions or suppress observations at the data source.
function updateReads(){
 if(offline||!payload)return
 const now=Date.now(),here=new Set(lists.flat().map(e=>e.id))
 let changed=false
 for(const id of Object.keys(state.read)){
  const k=Number(id.split('|',1)[0])
  if(stale(k))continue
  if(state.left[id]&&now-state.left[id]>=day){
   delete state.left[id];delete state.read[id];changed=true
  }else if(!here.has(id)&&!state.left[id]){
   state.left[id]=now;changed=true
  }else if(here.has(id)&&state.left[id]){
   delete state.left[id];changed=true
  }
 }
 if(changed)save()
}
function anchor(e,className,content){
 return '<a class="'+className+'" href="'+esc(e.url)+'" target="_blank" rel="noopener noreferrer" title="'+esc(e.title)+'">'+content+'</a>'
}
function drawPins(){
 const active=offline?[]:lists.flat().filter(e=>shownBoard(e.source)&&!stale(e.source)&&match(e)&&permitted(e)&&!state.read[e.id])
 const box=$('pin'),y=box.querySelector('.queue')?.scrollTop||0
 box.hidden=!active.length
 if(!active.length){box.replaceChildren();return}
 box.innerHTML='<div class="top between"><span class="row">'+svg('m14 3 7 7-3 1-5 5-1 4-8-8 4-1 5-5 1-3ZM3 21l5-5')+'关注命中　'+active.length+'</span>'+
  (active.length>1?'<button id="readAll">一键知道了</button>':'')+'</div><div class="queue">'+active.map(e=>
   '<div class="alert"><span class="id">'+['微博','抖音热点','抖音挑战'][e.source]+' #'+e.rank+'</span>'+
   anchor(e,'name',highlight(e.title))+'<button data-read="'+esc(e.id)+'">知道了</button></div>').join('')+'</div>'
 box.querySelector('.queue').scrollTop=y
 box.onclick=ev=>{
  const b=ev.target.closest('button');if(!b)return
  const chosen=b.id==='readAll'?active.map(x=>x.id):[b.dataset.read]
  for(const id of chosen)state.read[id]=Date.now()
  save();drawPins()
 }
}
function makeRow(e){
 const val=e.heat>=10000?(e.heat/10000).toFixed(1)+'w':String(e.heat)
 const fields=anchor(e,'topicLink','<span class="name">'+highlight(e.title)+'</span>')+'<span class="heat" title="热度 '+e.heat.toLocaleString('zh-CN')+'">'+val+'</span>'
 return '<div class="rank r'+e.rank+'" role="listitem" data-board="'+ids[e.source]+'" data-rank="'+e.rank+'">'+
  '<button title="隐藏本条" aria-label="隐藏'+esc(e.title)+'" class="hide-row" data-hide="'+esc(e.id)+'"><span>'+e.rank+'</span>'+eye+'</button>'+
  fields+'</div>'
}
// The official lead is unranked. Keep it out of the numbered rows and alert queues.
function officialPin(k,board){
 if(board?.status!=='ok'&&board?.status!=='partial')return ''
 const title=board.featured?.title
 if(typeof title!=='string'||!title.trim()||title.length>1000)return ''
 const e={title,id:k+'|'+title}
 if(!permitted(e))return ''
 e.url=defaultLink(k,title)
 return '<div class="officialPin">'+
  '<button class="hide-row" title="隐藏本条" aria-label="隐藏'+esc(title)+'" data-hide="'+esc(e.id)+'">'+
  svg('M5 4h14M12 20V8m-6 6 6-6 6 6')+eye+'</button>'+
  anchor(e,'topicLink','<span class="name">'+highlight(title)+'</span><span class="lab">官方置顶</span>')+'</div>'
}
function boardMarkup(k){
 const [name,tag,color,icon]=channels[k],current=displayBoard(k)
 const shown=lists[k].filter(permitted),open=expanded.has(k)&&shown.length>0
 const time=hasTime(current?.observed)?current.observed:0
 const old=offline||stale(k)
 const hint=[time?'采样 '+stamp(time):'',hasTime(current?.active)?'平台更新 '+stamp(current.active):''].filter(Boolean).join('　')
 const label=time?(old&&(offline||current?.status!=='partial')?'上次 ':'')+hm(time):''
 let blank='暂时没有榜单数据'
 if(loading&&!payload)blank='正在读取榜单…'
 else if(current?.status==='guard')blank='本轮为保护服务器跳过采集'
 else if(offline)blank='未连接到榜单服务'
 if(lists[k].length)blank='词条已过滤<button data-filter="1">管理热搜词</button>'
 const expand=shown.length?'<button aria-expanded="'+open+'" class="expand" data-expand="'+k+'">'+(open?'收起':'展开全部 '+shown.length+' 条')+svg(open?'m6 15 6-6 6 6':'m6 9 6 6 6-6')+'</button>':''
 return '<section data-source="'+k+'" class="board'+(open?' expanded':'')+'" style="--source:var(--'+color+')" aria-label="'+full(k)+'">'+
  '<div class="section-bar" title="'+hint+'"><h2>'+icon+'<strong>'+name+'</strong><span>'+tag+'</span></h2>'+
  '<time class="observed'+(old?' late':'')+'">'+label+'</time>'+expand+'</div>'+
  officialPin(k,current)+
  '<div class="pinDock" role="list" aria-label="新热点和飙升" aria-live="polite"></div>'+
  '<div class="rankings" role="list" tabindex="0" aria-label="'+full(k)+'排行">'+
  (shown.map(makeRow).join('')||'<p class="empty" role="listitem">'+blank+'</p>')+'</div></section>'
}
function fitRow(el){
 // Pinned and ordinary rows occupy the same grid, even in a short panel.
 const board=el.parentElement
 const available=board.clientHeight-board.querySelector('.section-bar').offsetHeight-8
 if(available<24)return
 const count=Math.max(1,Math.floor(available/(wide.matches?31:24.5)))
 const h=Math.min(wide.matches?39:36,available/count)
 board.style.setProperty('--fit',h+'px')
 const slots=count-(board.querySelector('.officialPin')?1:0)
 board.style.setProperty('--pin-slots',String(Math.max(1,Math.min(5,Math.floor(slots/2)))))
}
const fit=new ResizeObserver(e=>e.forEach(({target})=>fitRow(target)))
function toolbar(){
 if(!running)return
 const chosen=enabledBoards()
 const names=['微博','抖音热点','抖音挑战']
 const old=payload?chosen.filter(stale):[]
 const warn=offline||old.length>0
 const times=chosen.map(i=>getBoard(i)?.observed).filter(hasTime)
 const newest=times.length?Math.max(...times):0
 const status=$('stamp')
 status.className=warn?'warn':payload?'live':''
 status.textContent=offline?'已离线':old.length?'更新延迟':payload?'实时更新':'连接中'
 status.title=warn?'当前数据可能不是最新榜单':'每分钟自动刷新'
 $('refresh').disabled=loading
 $('sample').textContent=newest?hms(newest):''
 $('sample').title=newest?'最近采样 '+stamp(newest)+'（北京时间）':''
 const ms=offline?null:latency
 $('range').dataset.quality=ms===null?'none':ms<=400?'fast':ms<=1000?'fair':'slow'
 $('latency').textContent=ms===null?'—':ms+' ms'
 $('range').title=ms===null?'等待实时榜单连接':'最近一次实时榜单请求的往返耗时（含下载）'
 const notes=[],unavailable=[]
 for(const i of old){
  const b=getBoard(i)
  if(b?.status==='partial'){
   const ranks=new Set(b.items.map(r=>r.rank))
   const missing=Array.from({length:50},(_,j)=>j+1).filter(n=>!ranks.has(n))
   notes.push(names[i]+(missing.length<=3
    ?'本轮缺第 '+missing.join('、')+' 名，保留其余名次。'
    :'本轮数据不完整，保留 '+ranks.size+' 条原始排名。'))
  }else if(displayBoard(i)!==b){
   notes.push(names[i]+'暂未更新，显示上次有效榜单。')
  }else unavailable.push(names[i])
 }
 if(unavailable.length)notes.push((unavailable.length===3?'三榜':unavailable.join('、'))+'暂未更新，请留意采样时间。')
 $('note').textContent=error||notes.join('')
 feed.display(loading)
}
// History decorates the existing live rows. It never changes rank, re-renders the
// list or goes through the new-entry/voice detector.
const tip=$('riseTip')
let shownBadge=null
const jumpIndex=new Map()
function closeRise(){
 if(!shownBadge)return
 shownBadge.title=shownBadge.getAttribute('aria-label')
 shownBadge=null
 tip.hidden=true
}
function showRise(btn,record){
 if(shownBadge===btn)return
 closeRise()
 shownBadge=btn
 btn.removeAttribute('title')
 const {fast,path,lift,heats}=record
 const h=heats[0],now=heats.at(-1)
 const pct=h?(now-h)/h*100:null
 const change=pct===null?'':pct===0?'持平':(pct>0?'+':'−')+(Math.abs(pct)<.05?'<0.1':Math.abs(pct).toFixed(1))+'%'
 tip.className=fast?'rapid':'steady'
 tip.innerHTML='<div><strong>'+(fast?'急速飙升':'渐进飙升')+' · ↑'+lift+' 名</strong><span>近 3 分钟</span></div>'+
  '<div><span>排名</span><b>'+path.join(' → ')+'</b></div>'+
  '<div><span>热度</span><b>'+h.toLocaleString('zh-CN')+' → '+now.toLocaleString('zh-CN')+'</b></div>'+
  (change?'<div><span>热度变化</span><b>'+change+'</b></div>':'')
 tip.hidden=false
 const box=btn.getBoundingClientRect()
 const left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-5,box.right+12-tip.offsetWidth))
 const top=box.top>tip.offsetHeight+12?box.top-tip.offsetHeight-6:box.bottom+6
 tip.style.left=left+'px'
 tip.style.top=Math.max(5,Math.min(top,innerHeight-tip.offsetHeight-5))+'px'
}
function makeBadge(record){
 const {lift,path,fast,heats}=record
 const btn=document.createElement('button')
 btn.type='button'
 btn.className='riseBadge '+(fast?'rapid':'steady')
 btn.dataset.lift=lift
 btn.innerHTML='<span class="riseTag">'+(fast?'急升':'飙升')+'</span>↑'+lift
 btn.title=(fast?'急速飙升':'渐进飙升')+'，近 3 分钟排名 '+path.join(' → ')+'，净升 '+lift+' 名，热度 '+heats[0]+' → '+heats.at(-1)
 btn.setAttribute('aria-label',btn.title)
 btn.onpointerenter=e=>{if(e.pointerType!=='touch')showRise(btn,record)}
 btn.onpointerleave=e=>{if(e.pointerType!=='touch'&&shownBadge===btn)closeRise()}
 btn.onfocus=()=>showRise(btn,record)
 btn.onclick=()=>showRise(btn,record)
 btn.onblur=()=>{if(shownBadge===btn)closeRise()}
 return btn
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeRise()})
document.addEventListener('pointerdown',e=>{if(e.target!==shownBadge)closeRise()},true)
document.addEventListener('scroll',closeRise,true)
window.addEventListener('blur',closeRise)
window.addEventListener('resize',closeRise)

function paintRises(){
 closeRise()
 const flow=$('boards')
 for(const el of flow.querySelectorAll('.riseBadge,.riseJump'))el.remove()
 if(!payload||offline)return
 const signals={}
 for(const board of flow.children){
  const k=Number(board.dataset.source)
  if(stale(k))continue
  const results=window.HotData.compare(ids[k],payload.at)
  signals[ids[k]]=results
  if(!results?.length)continue
  const rows=new Map([...board.querySelectorAll('.rank')].map(el=>[Number(el.dataset.rank),el]))
  const visible=[]
  for(const result of results){
   const row=rows.get(result.rank)
   if(!row)continue
   row.querySelector('.heat').before(makeBadge(result))
   visible.push(row)
  }
  if(!visible.length)continue
  // One compact shortcut per board. Jump in descending order of lift without
  // changing the order of the platform list or its filters.
  const jump=document.createElement('button')
  jump.className='riseJump'
  jump.type='button'
  jump.textContent='飙升 '+visible.length
  jump.title='近 3 分钟净升 5–9 名为橙色，10 名及以上为红色。点击按升幅逐条定位。'
  jump.setAttribute('aria-label',full(k)+'有 '+visible.length+' 条飙升，点击逐条定位')
  jump.onclick=()=>{
   const i=(jumpIndex.get(k)||0)%visible.length
   const row=visible[i]
   jumpIndex.set(k,i+1)
   const list=row.parentElement
   if(list.classList.contains('pinDock')||!board.classList.contains('expanded')){
    const rect=row.getBoundingClientRect(), area=list.getBoundingClientRect()
    list.scrollTop+=rect.top-area.top-(area.height-rect.height)/2
   }else row.scrollIntoView({block:'center',inline:'nearest'})
   board.querySelector('.located')?.classList.remove('located')
   row.classList.add('located')
   setTimeout(()=>row.classList.remove('located'),1500)
  }
  board.querySelector('.expand').before(jump)
 }
 return signals
}
async function fillWindow(){
 const at=payload?.at
 if(!at||offline||enabledBoards().every(k=>stale(k)))return
 if(await window.HotData.fill(at,requests.signal)&&running&&payload?.at===at&&!offline){
  // Late history establishes the baseline only, never a second notification.
  window.HotAlerts?.rises(payload,paintRises())
 }
}

function render(reset=false){
 applyTheme()
 if(!running)return
 toolbar()
 const flow=$('boards'),y=reset?0:flow.scrollTop
 const scroll=reset?[]:Array.from(flow.querySelectorAll('.rankings'),el=>el.scrollTop)
 fit.disconnect()
 drawPins()
 flow.innerHTML=enabledBoards().map(boardMarkup).join('')
 flow.scrollTop=y
 flow.querySelectorAll('.rankings').forEach((el,i)=>{
  if(!el.closest('.expanded')){fitRow(el);fit.observe(el)}
  el.scrollTop=scroll[i]||0
 })
 const signals=paintRises()
 try{
  const clear=offline||!payload
  // Exclude stale boards even if a cached response advances the packet minute.
  const usable=clear?null:{...payload,boards:Object.fromEntries(ids.map((id,i)=>[id,stale(i)?null:getBoard(i)]))}
  window.HotAlerts?.update(usable,clear,signals)
 }catch{}
}
$('boards').onclick=e=>{
 const btn=e.target.closest('button');if(!btn)return
 if(btn.dataset.filter){showWords(1);return}
 if(btn.dataset.expand!==undefined){
  const k=Number(btn.dataset.expand),flow=$('boards')
  if(expanded.has(k))expanded.delete(k)
  else{if(wide.matches)expanded.clear();expanded.add(k)}
  render()
  const target=flow.querySelector('[data-source="'+k+'"]')
  if(!wide.matches&&expanded.size)flow.scrollTop+=target.getBoundingClientRect().top-flow.getBoundingClientRect().top
  else flow.scrollTop=0
  target.querySelector('.rankings').scrollTop=0
  target.querySelector('.expand')?.focus({preventScroll:true})
 }
 if(btn.dataset.hide){
  state.hidden.push(btn.dataset.hide)
  save();render()
 }
}
const dialog=$('dlg')
function showWords(n=0){mode=n;$('kw').value='';$('find').value='';$('feedback').textContent='';updatePane();if(!dialog.open)dialog.showModal();if(mode<2&&innerWidth>540)$('kw').focus()}
$('keywords').onclick=()=>showWords(0)
$('exit').onclick=()=>dialog.close()
dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}})
$('settingsTabs').onclick=e=>{const btn=e.target.closest('button');if(btn)showWords([...$('settingsTabs').children].indexOf(btn))}
function updatePane(){
 $('hiddenCount').hidden=!state.hidden.length
 $('hiddenCount').textContent=state.hidden.length>99?'99+':String(state.hidden.length)
 $('hiddenCount').title='已隐藏 '+state.hidden.length+' 条'
 $('watchAudio').hidden=mode!==0
 ;[...$('settingsTabs').children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===mode)))
 $('removed').hidden=mode!==2;$('words').hidden=mode===2
 if(mode===2){
 $('hiddenHint').hidden=!state.hidden.length
 $('restoreList').innerHTML=channels.map((_,i)=>{
   const rows=state.hidden.filter(id=>id.startsWith(i+'|'))
   if(!rows.length)return ''
   return `<h3>${full(i)}　<span class="sm">${rows.length}</span></h3>`+rows.map(id=>
    `<div class="between item"><span>${esc(id.slice(2))}</span><button type="button" data-restore="${esc(id)}" aria-label="恢复${esc(id.slice(2))}" title="恢复显示">恢复</button></div>`
   ).join('')
 }).join('')||'<div class="empty">暂无已隐藏词条</div>'
 return
 }
 const blocking=mode===1
 $('helper').textContent=blocking?'三个榜单通用，屏蔽优先于关注。多个词可用逗号分隔。':'实时命中的标题会高亮并置顶。「知道了」可暂时收起，离榜满 24 小时后再次出现会重新提示。'
 $('kw').placeholder=blocking?'输入屏蔽词，用逗号分隔':'输入关注词，单字也可以'
 $('files').hidden=$('find').hidden=!blocking
 showTags()
}
function showTags(){
 const arr=mode===0?state.watch:state.block,q=mode===1?under($('find').value):''
 $('total').innerHTML=`${mode===0?'关注词':'屏蔽词'}　<span>${arr.length} / ${mode===0?100:200}</span>`
 $('tags').innerHTML=arr.map((w,i)=>under(w).includes(q)?`<button class="tag ${mode===1?'block':''}" title="移除${esc(w)}" data-index="${i}">${esc(w)}${x}</button>`:'').join('')||`<div class="empty">${q?'没有匹配的屏蔽词':mode===0?'暂无关注词':'暂无屏蔽词'}</div>`
 $('export').disabled=!state.block.length
}
$('find').oninput=showTags
$('tags').onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 ;(mode===0?state.watch:state.block).splice(Number(b.dataset.index),1)
 $('feedback').textContent='';save();render();showTags()
}
$('restoreList').onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 state.hidden=state.hidden.filter(id=>id!==b.dataset.restore)
 save();render();updatePane()
}
function addWords(items,target){
 const arr=target===0?state.watch:state.block,limit=target===0?100:200
 const existed=new Set(arr.map(under));let added=0,full=0,dup=0,oversize=0
 for(const item of items){
 const w=item.trim();if(!w)continue
 if(w.length>128){oversize++;continue}
 if(existed.has(under(w))){dup++;continue}
 if(arr.length>=limit){full++;continue}
 arr.push(w);existed.add(under(w));added++
 }
 if(added){save();render()}
 $('feedback').textContent=[oversize?'已跳过 '+oversize+' 个超过 128 字符的词':'',added?'已添加 '+added+' 个词':'',dup?'忽略 '+dup+' 个重复词':'',full?'已达到 '+limit+' 个上限，另有 '+full+' 个未添加':''].filter(Boolean).join('，')||'请输入有效关键词。'
 if(target===mode){$('find').value='';showTags()}
}
const splitWords=s=>s.split(/[,，\n\r]+/)
$('form').onsubmit=e=>{e.preventDefault();const q=$('kw').value;addWords(splitWords(q),mode);$('kw').value='';$('kw').focus()}
$('import').onclick=()=>$('upload').click()
$('upload').onchange=async()=>{
 const file=$('upload').files[0];if(!file)return
 try{
 if(file.size>256000)throw Error()
 const content=(await file.text()).replace(/^\uFEFF/,'')
 let words
 if(/\.json$/i.test(file.name)){
 const obj=JSON.parse(content)
 words=Array.isArray(obj)?obj:obj.keywords||obj.blockedKeywords||obj.block
 if(!Array.isArray(words)||!words.every(x=>typeof x==='string'))throw Error()
 }else if(/\.txt$/i.test(file.name))words=splitWords(content)
 else throw Error()
 addWords(words,1)
 }catch{$('feedback').textContent='导入失败。请使用 TXT 词表或包含字符串数组的 JSON 文件。'}
 $('upload').value=''
}
$('export').onclick=()=>{
 const fmt=$('format').value
 const blob=new Blob([fmt==='json'?JSON.stringify(state.block,null,2):state.block.join('\n')],{type:fmt==='json'?'application/json':'text/plain;charset=utf-8'})
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='热搜屏蔽词.'+fmt;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}


// Observe only the existing live GET. History, keywords, rank movements and
// platform publishing times tell us nothing about collector availability.
function watchHotFeed(){
  const limit=5*minutes, delayed=130000, key='mn.hot.health.v1'
  const dialog=$('feedDialog'), retry=$('feedRetry'), result=$('feedResult')
  const details=document.createElement('button')
  details.type='button'
  details.textContent='查看详情'
  details.setAttribute('aria-haspopup','dialog')
  details.setAttribute('aria-controls',dialog.id)
  let sample=null, timer=0, memory=null, retrying=false
  function load(){
    try{
      const d=JSON.parse(localStorage.getItem(key))
      if(d && Number.isFinite(d.checked) && d.checked<=Date.now() && Array.isArray(d.rows)
        && d.rows.length===ids.length && d.rows.every(r=>Number.isFinite(r?.base)&&r.base<=d.checked&&Number.isSafeInteger(r.observed)&&r.observed>=0&&r.observed<8640000000000000))return d
    }catch{}
    return memory
  }
  function save(d){
    memory=d
    try{localStorage.setItem(key,JSON.stringify(d))}catch{}
  }
  // Translate server-relative ages to the browser clock. Replaying a frozen
  // HTTP 200 (including a frozen server clock) never restarts the countdown.
  function record(packet){
    if(!navigator.onLine)return
    const now=Date.now(), prev=load()
    const rows=ids.map((id,i)=>{
      const b=packet?.boards[id], prior=prev?.rows[i]
      const valid=b?.status==='ok' && b.observed>0 && b.observed<8640000000000000 && b.observed<=packet.now+5000
      const observed=valid?b.observed:Math.max(prior?.observed||0,b?.lastGood?.observed||0)
      // A single connection failure on reopening after a long absence does
      // not imply that the collector has been failing throughout that gap.
      const tracked=prior && (prior.failed||now-prev.checked<=delayed)
      let base=valid?now-Math.max(0,packet.now-observed):tracked?prior.base:now
      if(prior && valid && observed===prior.observed)base=Math.min(base,prior.base)
      if(!valid && tracked && packet && prior.server){
        // A missing board can coexist with a healthy server clock.
        const elapsed=Math.max(now-prev.checked,packet.now-prior.server)
        base=now-(prev.checked-prior.base)-elapsed
      }
      const failed=!valid||now-base>delayed
      return {observed,base,failed,server:packet?.now||0,notified:failed&&!!prior?.notified}
    })
    sample={rows,checked:now}
    save(sample)
    clearTimeout(timer)
    const next=rows.map(r=>limit-(now-r.base)).filter(t=>t>0)
    if(next.length)timer=setTimeout(()=>{
      if(!document.hidden && Date.now()-sample.checked<=delayed)toolbar()
    },Math.min(...next))
  }
  const late=i=>sample && Date.now()-sample.rows[i].base>delayed
  const affected=()=>!sample||!navigator.onLine?[]:
    enabledBoards().filter(i=>Date.now()-sample.rows[i].base>=limit)
  function describe(indices){
    $('feedBoards').replaceChildren(...indices.map(i=>{
      const row=document.createElement('li'), clock=document.createElement('span')
      const t=sample.rows[i].observed
      row.dataset.source=i
      row.append(full(i),clock)
      clock.textContent=t?'上次 '+stamp(t).slice(5,16):'暂无有效采样'
      if(t)clock.title='最近有效采样 '+stamp(t)+'（北京时间）'
      return row
    }))
  }
  function show(manual=false){
    if(!sample||dialog.open||document.hidden||document.querySelector('dialog[open]')||retry.disabled)return
    const indices=affected(), latest=load()
    if(!indices.length)return
    if(!manual && latest?.checked>sample.checked && !indices.some(i=>latest.rows[i].failed))return
    // Remember notification per affected feed. An unrelated disabled feed
    // must never suppress a later incident on a board the user follows.
    const seen=indices.some(i=>sample.rows[i].notified||latest?.rows[i].notified)
    if(manual||!seen){
      describe(indices)
      result.textContent=''
      dialog.showModal()
    }
    for(const i of indices){
      sample.rows[i].notified=true
      if(latest && latest.rows[i].failed)latest.rows[i].notified=true
    }
    save(latest||sample)
  }
  function display(loading){
    retry.disabled=loading
    retry.textContent=loading?'获取中…':'重新获取'
    const indices=affected()
    if(!indices.length){
      if(dialog.open)dialog.close()
      return
    }
    const all=indices.length===enabledBoards().length
    $('stamp').className='warn'
    $('stamp').textContent=all?'更新中断':'部分延迟'
    $('stamp').title=indices.map(full).join('、')+'已连续 5 分钟未更新'
    $('note').replaceChildren((all?'所选榜单':indices.map(full).join('、'))+'已连续 5 分钟未更新。',details)
    if(dialog.open){
      describe(indices)
      if(indices.some(i=>!sample.rows[i].notified)){
        for(const i of indices)sample.rows[i].notified=true
        save(sample)
      }
      return
    }
    if(loading||document.hidden||indices.every(i=>sample.rows[i].notified))return
    if(navigator.locks)navigator.locks.request(key,()=>show()).catch(()=>show())
    else show()
  }
  $('feedClose').onclick=()=>dialog.close()
  details.onclick=()=>show(true)
  retry.onclick=async()=>{
    if(retrying)return
    retrying=true
    result.textContent=''
    try{
      await read()
      if(dialog.open)result.textContent='暂未恢复，插件会每分钟自动重试。'
    }finally{retrying=false}
  }
  document.addEventListener('close',e=>{
    if(e.target!==dialog && affected().length)toolbar()
  },true)
  function stop(){
    clearTimeout(timer)
    sample=memory=null
    if(dialog.open)dialog.close()
    try{localStorage.removeItem(key)}catch{}
  }
  return {record,late,display,stop}
}

async function read(reset=false){
 if(!running||loading)return
 const token=++serial
 lastRequest=Date.now()
 loading=true
 if(!payload)render(true)
 else toolbar()
 const sent=performance.now()
 try{
  const result=await window.HotData.get(undefined,requests.signal)
  if(token!==serial)return
  received=performance.now()
  latency=Math.max(1,Math.round(received-sent))
  if(payload?.at!==result.at)jumpIndex.clear()
  payload=result
  feed.record(result)
  offline=false;error=''
  window.HotData.remember(result)
  rememberDisplay()
  lists=ids.map((_,i)=>readEntries(i))
  updateReads()
 }catch(reason){
  if(token!==serial)return
  offline=true
  feed.record(null)
  error=payload?'更新失败，当前显示上次采样。':'未连接到热搜服务，请检查网络后刷新。'
  if(reason?.status===429)error='请求较频繁，请稍后刷新。'+(payload?'当前显示上次采样。':'')
 }finally{
  if(token===serial){
   loading=false
   render(reset)
   void fillWindow()
  }
 }
}
$('refresh').onclick=()=>read()
function schedule(){
 if(!running)return
 // Public snapshots are collected around :22. Leave time for the slowest board to arrive.
 const remaining=(minutes+33000-Date.now()%minutes)%minutes
 refreshTimer=setTimeout(()=>{
  if(!loading)read()
  schedule()
 },remaining||minutes)
}
document.addEventListener('visibilitychange',()=>{
 if(!running||document.hidden||loading)return
 if(Date.now()-lastRequest>=minutes)read()
 else toolbar()
})
window.addEventListener('online',()=>read())
window.addEventListener('offline',()=>{
 if(!running)return
 serial++;loading=false;offline=true
 error=payload?'网络离线，当前显示上次采样。':'网络离线，请检查连接后刷新。'
 render()
})
if(location.protocol==='chrome-extension:'){
 chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(running&&m?.type==='mn-hot-latest'&&sender.id===chrome.runtime.id&&!sender.tab&&
     (!sender.url||sender.url===chrome.runtime.getURL('callout-entry.js'))&&!offline&&payload)
    reply(m.history?{...payload,history:HotData.history(payload.at)}:payload)
 })
}
// This switch belongs only to the hot boards. Retain board selection, local
// word filters and all sound preferences while the panel is off.
function setRunning(on){
 power.checked=on
 if(running===on)return
 running=on
 $('hotControl').title=on?'关闭热搜更新和前后台提醒':'开启热搜更新，按原设置恢复提醒'
 $('hotOff').hidden=on
 $('clock').hidden=$('boards').hidden=!on
 window.HotAlerts.setRunning(on)
 if(on){
  requests=new AbortController()
  read(true)
  schedule()
  return
 }
 serial++
 clearTimeout(refreshTimer)
 requests?.abort()
 feed.stop()
 fit.disconnect()
 closeRise()
 jumpIndex.clear()
 window.HotData.reset()
 lastGood.clear()
 payload=latency=null
 loading=offline=false
 error=''
 lists=ids.map(()=>[])
 $('boards').replaceChildren()
 $('pin').replaceChildren()
 $('pin').hidden=true
 $('refresh').disabled=true
 $('note').textContent=''
 $('stamp').className=''
 $('stamp').textContent='已关闭'
 $('stamp').title='热搜更新和提醒已暂停'
 applyTheme()
}
let revision=0
function syncPower(on){
 revision++
 setRunning(on)
}
if(nativeStore){
 chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&changes[powerKey])syncPower(changes[powerKey].newValue!==false)
 })
}else{
 window.addEventListener('storage',e=>{
  if(e.key===powerKey||e.key===null)syncPower(localStorage.getItem(powerKey)!=='false')
 })
}
power.onchange=async()=>{
 const next=power.checked, before=revision
 power.disabled=true
 try{
  if(nativeStore)await nativeStore.set({[powerKey]:next})
  else localStorage.setItem(powerKey,String(next))
  if(before===revision)setRunning(next)
 }catch{
  power.checked=!!running
  $('note').textContent='热搜开关保存失败，请重试。'
 }finally{power.disabled=false}
}
async function initPower(){
 try{
  const on=nativeStore?(await nativeStore.get(powerKey))[powerKey]!==false:localStorage.getItem(powerKey)!=='false'
  if(!revision)setRunning(on)
 }catch{
  if(!revision)setRunning(false)
  $('note').textContent='无法读取热搜开关，请检查浏览器存储权限。'
 }finally{power.disabled=false}
}
void initPower()
})()
