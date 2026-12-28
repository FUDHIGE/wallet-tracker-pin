// Only the foreground GMGN tab in the side panel's own window may supply the token.
(()=>{
  const root=document.getElementById('circle')
  // Share the existing /me round trip. No extra heartbeat, API quota or foreground work.
  const latency=document.createElement('div')
  latency.id='circleLatency'
  latency.dataset.verbatim=''
  latency.setAttribute('role','img')
  latency.innerHTML='<span class="rttBars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="rttValue"></span>'
  document.querySelector('#rail > .stretch')?.after(latency)
  let latencyMs=null,latencyTimer
  function paintLatency(){
    const en=globalThis.WtpLang?.en,ms=latencyMs
    const text=(ms===null?'—':ms<1?'<1':ms>9999?'9999+':String(ms))+' ms'
    const tip=en?'Group latency · latest session request round trip, including server processing':'群组延迟 · 最近一次会话请求的往返时间，含服务处理'
    latency.dataset.quality=ms===null?'unknown':ms<100?'fast':ms<250?'normal':ms<500?'slow':'poor'
    latency.querySelector('.rttValue').textContent=text
    latency.title=ms===null?(en?'Group latency · waiting for connection':'群组延迟 · 等待连接'):tip+' · '+text
    latency.setAttribute('aria-label',(en?'Group latency ':'群组延迟 ')+text)
  }
  function reportLatency(value){
    clearTimeout(latencyTimer)
    latencyMs=Number.isFinite(value)&&value>=0?Math.round(value):null
    paintLatency()
    if(latencyMs!==null)latencyTimer=setTimeout(()=>reportLatency(null),35000)
  }
  paintLatency()
  globalThis.WtpLang?.listen?.(paintLatency)
  window.addEventListener('offline',()=>reportLatency(null))
  const version=chrome.runtime.getManifest().version
  const gmgn=tab=>Number.isInteger(tab?.id)&&tab.active&&!tab.incognito&&!tab.pendingUrl&&
    tab.url?.startsWith('https://gmgn.ai/')
  let panel=null,visible=false,seq=0,windowId=null,tabId=null,link=null,context=null,status='waiting',retry,tick
  let pageChain=''
  const nets=WtpCircleNetworks
  function chainAt(tab){
    const url=new URL(tab.url)
    const [,path,kind]=url.pathname.toLowerCase().split('/',3)
    const chain=nets.code(path)
    if(chain||['token','address','wallet'].includes(kind))return chain
    const hints=url.searchParams.getAll('chain')
    return hints.length===1?nets.code(hints[0]):''
  }
  let repair=null,routeRepair=null,routing=null,navigation=0
  async function foreground(){
    const win=await chrome.windows?.getCurrent?.()
    const [tab]=await chrome.tabs.query(Number.isInteger(win?.id)?{active:true,windowId:win.id}:{active:true,currentWindow:true})
    return tab
  }
  function deliver(){
    panel?.contentWindow?.postMessage({circle:'context',visible,context,status,pageChain,
      light:document.documentElement.dataset.theme==='light'},location.origin)
  }
  function drop(){
    clearTimeout(retry)
    const old=link
    link=null;tabId=null
    try{old?.disconnect()}catch{}
  }
  function accept(c,missing='other'){
    if(c&&nets.valid(c.chain,c.address)){
      context={chain:c.chain,address:c.address};status='token'
      if(Array.isArray(c.totalTax)&&c.totalTax.length===2&&c.totalTax.every(v=>Number.isFinite(v)&&v>=0&&v<=100)){
        context.totalTax=c.totalTax
        context.observedAt=Date.now()
      }
    }else{context=null;status=missing}
    deliver()
  }
  // Updated extensions do not automatically attach new content scripts to
  // existing documents. Restore only the small read-only reader, on demand.
  async function ensureReader(tab,valid){
    const installed=await chrome.tabs.sendMessage(tab.id,{type:'circleReaderVersion'},{frameId:0}).catch(()=>null)
    if(installed===version)return true
    if(!valid()||!chrome.scripting?.executeScript)return false
    const now=await chrome.tabs.get(tab.id).catch(()=>null)
    if(!valid()||!gmgn(now)||now.windowId!==tab.windowId||now.url!==tab.url)return false
    if(repair?.id===tab.id&&repair.url===tab.url)return repair.task
    const job={id:tab.id,url:tab.url}
    repair=job
    job.task=chrome.scripting.executeScript({
      target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',files:['circle/networks.js','circle-context.js'],injectImmediately:true
    }).then(()=>true,()=>false).finally(()=>{if(repair===job)repair=null})
    return job.task
  }
  async function scan(){
    if(!visible||!panel)return
    const n=++seq
    let tab
    try{tab=await foreground()}catch{}
    if(!visible||seq!==n)return
    if(!gmgn(tab)){
      pageChain='';drop();accept(null,'unavailable');return
    }
    pageChain=chainAt(tab)
    windowId=tab.windowId
    if(link&&tabId===tab.id){
      try{link.postMessage({refresh:true});return}catch{drop()}
    }
    if(tabId!==tab.id){drop();accept(null,'waiting')}
    tabId=tab.id
    const valid=()=>visible&&seq===n&&tabId===tab.id
    // If site access is limited or a navigation interrupted the connection,
    // use only the current URL. No tax data survives a disconnected reader.
    const fallback=async()=>{
      const now=await chrome.tabs.get(tab.id).catch(()=>null)
      if(!visible||tabId!==tab.id||link)return
      if(!gmgn(now)||now.windowId!==windowId){pageChain='';return accept(null,'unavailable')}
      pageChain=chainAt(now)
      accept(nets.token(new URL(now.url).pathname),'unavailable')
    }
    try{
      const available=await ensureReader(tab,valid)
      if(!valid()||link)return
      if(!available)return fallback()
      const port=chrome.tabs.connect(tab.id,{name:'circle-current-v3:'+version,frameId:0})
      let connected=false
      link=port
      port.onMessage.addListener(msg=>{
        if(!visible||link!==port||!msg||!('context' in msg))return
        connected=true
        clearTimeout(retry);accept(msg.context)
      })
      port.onDisconnect.addListener(()=>{
        void chrome.runtime.lastError
        if(link!==port)return
        link=null;clearTimeout(retry)
        if(!visible)return
        fallback()
        // A failed first connection waits for the next real navigation,
        // activation or manual rescan. Do not loop on permission failures.
        if(connected)refresh()
      })
      retry=setTimeout(()=>{
        if(link!==port)return
        link=null;try{port.disconnect()}catch{}
        fallback()
      },850)
    }catch{if(valid()&&!link)fallback()}
  }
  function refresh(){if(visible){clearTimeout(tick);tick=setTimeout(scan,50)}}
  // Runs only on a deliberate click, in the top frame's isolated world.
  // The site's SPA router can outlive the old extension's monitoring port.
  function routeInTab(url,source){
    if(window!==top||document.hidden||location.origin!=='https://gmgn.ai'||location.href!==source)return 'inactive'
    const event='wtp:token-navigation',reply=event+':result',id=crypto.randomUUID()
    const send=(id,url)=>document.dispatchEvent(new CustomEvent(event,{detail:JSON.stringify({id,url})}))
    // Even pre-update routers synchronously reject a null path, before
    // touching their pending job. Detect them without installing a duplicate.
    let installed=false
    const check=e=>{
      if(typeof e.detail!=='string'||e.detail.length>600)return
      try{const v=JSON.parse(e.detail);if(v.id===id+'-check'&&v.reason==='invalid')installed=true}catch{}
    }
    window.addEventListener(reply,check,true)
    try{send(id+'-check',null)}finally{window.removeEventListener(reply,check,true)}
    if(!installed)return 'missing'
    return new Promise(resolve=>{
      function finish(result){
        clearTimeout(timer);window.removeEventListener(reply,receive,true);resolve(result)
      }
      function receive(e){
        if(typeof e.detail!=='string'||e.detail.length>600)return
        try{
          const v=JSON.parse(e.detail)
          if(v.id!==id)return
          if(v.reason==='superseded')return finish('superseded')
          finish(v.ok===true&&location.pathname===new URL(url).pathname?'ok':'route')
        }catch{}
      }
      const timer=setTimeout(()=>finish('route'),8000)
      window.addEventListener(reply,receive,true)
      send(id,url)
    })
  }
  // Ignore tracking parameters and fragments, never the network or mint case.
  function marketUrl(raw){
    try{
      const u=new URL(raw)
      if(u.origin!=='https://gmgn.ai')return ''
      const t=nets.token(u.pathname)
      return t?WtpResonance.tokenUrl(nets.slug(t.chain),t.address):''
    }catch{return ''}
  }
  async function navigate(url,mode){
    const n=++navigation
    const live=()=>visible&&n===navigation
    let reason='route'
    try{
      const tab=await foreground()
      if(!live())return
      if(!Number.isInteger(tab?.windowId)||!tab.active||tab.incognito)throw Error('inactive')
      const open=()=>chrome.tabs.create({windowId:tab.windowId,url,active:mode!=='background'})
      const source=gmgn(tab)?marketUrl(tab.url):''
      // The page router may still be waiting for hydration. Supersede its
      // queued request with the exact current path before leaving that tab.
      if(source&&routing?.id===tab.id&&mode==='auto'){
        const current=new URL(tab.url)
        await chrome.scripting.executeScript({
          target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:routeInTab,
          args:[current.origin+current.pathname,tab.url],injectImmediately:true
        })
        if(!live())return
      }
      if(mode!=='auto'){await open();return}
      if(source===url||marketUrl(tab.pendingUrl)===url)return
      // A tracker, a list or another site always stays intact. Search only
      // this window, including tabs still loading the requested contract.
      const tabs=await chrome.tabs.query({windowId:tab.windowId,url:'https://gmgn.ai/*'})
      if(!live())return
      const matches=t=>t&&t.id!==tab.id&&t.windowId===tab.windowId&&!t.incognito&&
        marketUrl(t.pendingUrl||t.url)===url
      const found=tabs.find(matches)
      if(found){
        const now=await chrome.tabs.get(found.id).catch(()=>null)
        if(!live())return
        if(matches(now)){await chrome.tabs.update(now.id,{active:true});return}
      }
      if(!source){await open();return}
      routing={id:tab.id,n}
      try{
        const run=async target=>(await chrome.scripting.executeScript({
          target,world:'ISOLATED',func:routeInTab,args:[url,tab.url],injectImmediately:true
        }))[0]
        const first=await run({tabId:tab.id,frameIds:[0]})
        reason=first?.result
        if(live()&&reason==='missing'&&first.documentId){
          // Documents open before installation may lack the SPA bridge.
          // Scope recovery to that exact document, never the trading scripts.
          const target={tabId:tab.id,documentIds:[first.documentId]}
          if(routeRepair?.id!==first.documentId){
            const job={id:first.documentId}
            job.task=chrome.scripting.executeScript({target,world:'MAIN',files:['token-navigation.js'],injectImmediately:true})
              .finally(()=>{if(routeRepair===job)routeRepair=null})
            routeRepair=job
          }
          await routeRepair.task
          const now=await chrome.tabs.get(tab.id)
          if(!live()||!gmgn(now)||now.windowId!==tab.windowId)return
          reason=(await run(target))?.result
        }
      }finally{if(routing?.n===n)routing=null}
    }catch{reason='route'}
    if(!live())return
    if(reason!=='ok'&&reason!=='superseded')panel.contentWindow?.postMessage({circle:'failed',reason},location.origin)
    refresh()
  }
  // Use the actual sidebar metrics. The sidebar and iframe have different
  // widths, so mirroring media queries in both would disagree at breakpoints.
  function syncHeader(){
    const doc=panel?.contentDocument
    if(!visible||!doc?.documentElement)return
    const header=document.querySelector('#compose .tHead')
    const tab=document.getElementById('tab-circle')
    const title=getComputedStyle(header.querySelector('b'))
    const vars={
      inset:getComputedStyle(document.getElementById('viewport')).getPropertyValue('--space'),
      height:getComputedStyle(header).minHeight,
      family:title.fontFamily,size:title.fontSize,weight:title.fontWeight,
      line:title.lineHeight,spacing:title.letterSpacing,gap:title.columnGap,
      icon:getComputedStyle(tab.querySelector('svg')).width,
      button:getComputedStyle(tab).width
    }
    for(const [key,value] of Object.entries(vars))doc.documentElement.style.setProperty('--room-'+key,value)
  }
  window.addEventListener('resize',syncHeader)
  globalThis.WtpDensity?.listen(()=>requestAnimationFrame(syncHeader))
  // Local lists and private notes stay on the extension side. The chat frame
  // receives only its own picker labels and membership flags for this address.
  const editable=r=>r?.src==='custom'&&typeof r.id==='string'&&r.id
  // Custom alert lists store public addresses. Wallet Watch has a separate
  // set of supported networks and cannot fall back to a different EVM chain.
  const alertAddress=(net,value)=>{
    const chain=nets.code(net)
    if(!chain||net!==nets.slug(chain)||!nets.valid(chain,value))return ''
    return Pv.chains.includes(net)?Pv.addr(net,value):nets.normalize(chain,value)
  }
  const contains=(rule,net,address)=>String(rule.list||'').split('\n').some(line=>
    alertAddress(net,line.trim().split(/[\s,，]+/,1)[0])===address)
  let readingLists
  async function walletAction(source,op,net,value,groupId){
    if(!visible||!panel||source!==panel.contentWindow||chrome.extension.inIncognitoContext)
      throw Error('请从普通窗口的群组侧边栏操作')
    const address=alertAddress(net,value)
    if(!address)throw Error('请检查钱包网络和完整地址')
    const canWatch=Pv.chains.includes(net)
    const local=chrome.storage.local
    if(op==='status'){
      // Share one storage read across the cards rendered together.
      readingLists??=local.get(['rules','pveWallets']).finally(()=>{readingLists=null})
      const {rules=[],pveWallets=[]}=await readingLists
      const groups=rules.filter(editable).map(r=>({
        id:r.id,name:(r.label||'自定义名单')+(r.on?'':'（已停用）'),added:contains(r,net,address)
      }))
      if(!groups.length)groups.push({id:'new-shared',name:'新建「群组分享」本机名单',added:false})
      return {groups,watched:canWatch&&pveWallets.some(w=>w.id===net+':'+address),canWatch}
    }
    if(op==='watch'){
      if(!canWatch)throw Error('贴身盯防暂不支持该网络')
      const result=await Pv.call('add',{net,address})
      const {enabled,pveEnabled}=await local.get(['enabled','pveEnabled'])
      return {added:!result?.duplicate,enabled:enabled!==false&&!!pveEnabled}
    }
    if(op!=='alert'||typeof groupId!=='string')throw Error('请重新选择提醒组')
    return navigator.locks.request('circle-wallet-alert',async()=>{
      const {rules,enabled}=await local.get(['rules','enabled'])
      if(!Array.isArray(rules))throw Error('强提醒设置尚未加载，请稍后重试')
      // Synced GMGN groups are read-only. Never switch their source or write
      // to the user's GMGN account when a local list has not been set up.
      let rule=rules.find(r=>editable(r)&&r.id===groupId)
      if(groupId==='new-shared'&&!rules.some(editable)){
        rule=GP.newRule(rules.length,{src:'custom',label:'群组分享'})
        rules.push(rule)
      }
      if(!rule)throw Error('提醒组已变更，请重新选择')
      const active=enabled!==false&&!!rule.on
      if(contains(rule,net,address))return {added:false,enabled:active}
      const old=String(rule.list||'')
      rule.list=old+(old&&!old.endsWith('\n')?'\n':'')+address
      await local.set({rules})
      return {added:true,enabled:active}
    })
  }
  globalThis.CircleHost={
    walletAction,
    show(on){
      // The master switch stays in the footer, hidden for the whole Groups tab.
      visible=on
      latency.classList.toggle('shown',!!on)
      if(!on){
        ++navigation;++seq;clearTimeout(tick);drop();context=null;pageChain='';status='waiting';deliver();return
      }
      if(!panel){
        panel=document.createElement('iframe')
        panel.title='群组'
        panel.src=chrome.runtime.getURL('circle/index.html')
        panel.onload=()=>{syncHeader();deliver();refresh()}
        root.append(panel)
      }else syncHeader()
      deliver();refresh()
    }
  }
  window.addEventListener('message',async e=>{
    if(!panel||e.origin!==location.origin||e.source!==panel.contentWindow)return
    const m=e.data
    if(m?.circle==='rtt'){reportLatency(m.ms);return}
    if(m?.circle==='badge'){
      document.getElementById('tab-circle')?.classList.toggle('has-unread',!!m.unread)
      return
    }
    if(!visible)return
    if(m?.circle==='theme')return document.getElementById('theme').click()
    if(m?.circle==='ready'){reportLatency(null);deliver();refresh();return}
    if(m?.circle==='rescan'){refresh();return}
    if(m?.circle!=='navigate'||!m.net||nets.slug(nets.code(m.net))!==m.net)return
    const url=WtpResonance.tokenUrl(m.net,m.address)
    if(!url)return
    const mode=m.mode??'auto'
    if(['auto','new','background'].includes(mode))await navigate(url,mode)
  })
  chrome.tabs.onActivated?.addListener(info=>{
    if(!visible)return
    if(tabId!==info.tabId&&info.windowId===windowId){++navigation;++seq;pageChain='';drop();accept(null,'waiting')}
    refresh()
  })
  chrome.tabs.onUpdated?.addListener((id,changed,tab)=>{if(tab.active&&(changed.url||changed.status))refresh()})
  chrome.runtime.onMessage?.addListener((m,s)=>{if(s.id===chrome.runtime.id&&s.tab?.active&&m?.type==='circleRouteChanged')refresh()})
  window.addEventListener('focus',refresh)
  window.addEventListener('pagehide',()=>{visible=false;++seq;drop()})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
  new MutationObserver(deliver).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
})()
