// Only the active side panel subscribes to the route and the public tax header.
(()=>{
  if(window!==window.top||location.origin!=='https://gmgn.ai'||chrome.extension?.inIncognitoContext)return
  // Declarative document_start and a panel recovery can race. Check the
  // registration in this isolated runtime, not a marker on the site's DOM.
  const previousReader=globalThis.__wtpCircleReader
  if(previousReader&&chrome.runtime.onMessage.hasListener(previousReader))return
  const version=chrome.runtime.getManifest().version
  const nets=WtpCircleNetworks
  const token=()=>nets.token(location.pathname)
  // A route can change before its market header. Require an independent
  // same-chain contract link and an unambiguous buy/sell pair. No UI events.
  const explorers={BSC:'bscscan.com',ETH:'etherscan.io',BASE:'basescan.org',SOL:'solscan.io',RBH:'robinhoodchain.blockscout.com',
    ARBITRUM:'arbiscan.io',AVALANCHE:'snowtrace.io',MONAD:'monadscan.com',HYPEREVM:'hyperevmscan.io',MEGAETH:'mega.etherscan.io',INK:'explorer.inkonchain.com'}
  // GMGN renders its help and gift icons as private-use text inside the
  // label and the value. Decorative SVG titles can also contain words.
  function headerText(el){
    let raw=''
    for(const child of el.childNodes){
      if(child.nodeType===Node.TEXT_NODE)raw+=child.nodeValue
      else if(child.nodeType===Node.ELEMENT_NODE&&!child.matches('svg,script,style,[hidden],[aria-hidden="true"],[role="tooltip"]'))
        raw+=headerText(child)
    }
    return raw.replace(/[\uE000-\uF8FF\u200B-\u200F\u2060\uFEFF]/g,'').trim()
  }
  function readPair(title){
    // Stop before leaving the individual metric, even if its value is missing.
    let block=title
    for(let depth=0;depth<4;depth++){
      block=block.parentElement
      if(!block||block.querySelectorAll('.info-item-title').length!==1)return
      const values=block.querySelectorAll('.info-item-value')
      if(!values.length)continue
      if(values.length!==1||!values[0].getClientRects().length)return
      const text=headerText(values[0]).replace(/\s/g,'')
      const m=/^(\d{1,3}(?:\.\d{1,6})?)%\/(\d{1,3}(?:\.\d{1,6})?)%$/.exec(text)
      if(!m||+m[1]>100||+m[2]>100)return
      return [+m[1],+m[2]]
    }
  }
  function totals(c){
    if(!c||document.hidden)return
    const titles=[...document.querySelectorAll('.info-item-title')].filter(el=>
      /^(总税率|總稅率|TotalTax(?:Rate)?)$/i.test(headerText(el).replace(/\s/g,''))&&el.getClientRects().length&&
      !el.closest('[role="dialog"],[role="tooltip"],form,[aria-hidden="true"]'))
    if(!titles.length)return
    const pairs=titles.map(readPair)
    const pair=pairs[0]
    if(!pair||pairs.some(p=>!p||p[0]!==pair[0]||p[1]!==pair[1]))return
    const address=nets.normalize(c.chain,c.address)
    const paths=c.chain==='XLAYER'?['https://www.oklink.com/xlayer/token/']:
      explorers[c.chain]?['https://'+explorers[c.chain]+'/token/']:[]
    if(!paths.length)return
    if(c.chain==='BSC')paths.push('https://flap.sh/bnb/','https://four.meme/token/')
    const anchors=document.querySelectorAll(paths.map(path=>'a[href^="'+path+'"]').join(','))
    for(const link of anchors){
      if(link.closest('article,table,[role="dialog"],[role="tooltip"]')||!link.getClientRects().length)continue
      const href=link.href.split(/[?#]/)[0].replace(/\/$/,'')
      if(paths.some(path=>nets.normalize(c.chain,href)===path+address)){
        return pair
      }
    }
  }
  function readContext(){
    const c=token()
    if(!c)return null
    const totalTax=totals(c)
    return totalTax?{...c,totalTax}:c
  }
  // A real Chrome side panel need not provide the same sender.url as a normal tab.
  // Keep the original request available for panels already open during an update.
  function reader(msg,sender,reply){
    if(!chrome.runtime.id||sender.id!==chrome.runtime.id)return
    if(msg?.type==='circleReaderVersion')reply(version)
    if(msg?.type==='circleActiveCoin')reply(readContext())
  }
  chrome.runtime.onMessage.addListener(reader)
  globalThis.__wtpCircleReader=reader
  chrome.runtime.onConnect.addListener(port=>{
    if(port.name!=='circle-current-v3:'+version||port.sender?.id!==chrome.runtime.id)return
    let previous, timer
    function report(force=false){
      if(!chrome.runtime?.id)return stop()
      const context=readContext(),signature=JSON.stringify(context)
      if(force!==true&&signature===previous)return
      previous=signature
      try{port.postMessage({context})}catch{stop()}
    }
    function stop(){
      clearInterval(timer)
      window.navigation?.removeEventListener('currententrychange',report)
      window.removeEventListener('popstate',report)
      window.removeEventListener('pageshow',report)
      document.removeEventListener('visibilitychange',report)
    }
    port.onDisconnect.addListener(stop)
    port.onMessage.addListener(()=>report(true))
    window.navigation?.addEventListener('currententrychange',report)
    window.addEventListener('popstate',report)
    window.addEventListener('pageshow',report)
    document.addEventListener('visibilitychange',report)
    // A lazy header can update after SPA navigation. Reuse the existing timer.
    timer=setInterval(report,1000)
    report(true)
  })
})()
