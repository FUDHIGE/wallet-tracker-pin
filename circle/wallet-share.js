'use strict'
// A shared address is a message attachment. It has no relationship to the
// account's verified wallets and never carries a private label or alert list.
const walletShare=(()=>{
  const nets=walletNets
  const valid=w=>!!w&&nets.includes(w.chain)&&typeof w.address==='string'&&validAddress(w.chain,w.address)
  const shortAddr=a=>a.slice(0,6)+'…'+a.slice(-4)
  const label=w=>netLabel(w.chain)+' 钱包 '+shortAddr(w.address)
  const identity=w=>({chain:w.chain,address:w.address})
  const same=(a,b)=>a?.address===b?.address&&a?.chain===b?.chain
  const value=n=>typeof n==='number'&&Number.isFinite(n)
  const time=ms=>new Date(ms+28800000).toISOString().slice(5,16).replace('T',' ')
  const stamp=ms=>Number.isSafeInteger(ms)&&ms>0&&ms<=8640000000000000-28800000?time(ms):''
  const compactTime=ms=>dateKey(ms)===dateKey(Date.now())?toTime(ms):stamp(ms)
  const badge=w=>'<span class="net '+w.chain.toLowerCase()+'">'+netLabel(w.chain)+'</span>'
  const text=v=>typeof v==='string'?v.slice(0,45):''
  function asset(chain,t){
    if(!t||typeof t.address!=='string'||!validAddress(chain,t.address)||(t.chain&&t.chain!==chain))return
    const item={address:networks.normalize(chain,t.address),symbol:text(t.symbol),quote:text(t.quote)}
    for(const key of ['usd','balance','boughtUsd','pnl','returnRate'])
      if(value(t[key]))item[key]=t[key]
    if(typeof t.logo==='string'&&t.logo.length<=1024&&/^https:\/\/(?:[a-z0-9-]+\.)*gmgn\.ai\//i.test(t.logo))item.logo=t.logo
    return item
  }
  const avatarUrl=url=>typeof url==='string'&&/^https:\/\/(?:gmgnstatic\.com\/defi\/images\/twitter\/|pbs\.twimg\.com\/profile_images\/[0-9]{1,32}\/)[A-Za-z0-9_-]{1,160}\.(?:jpe?g|png|gif|webp)$/.test(url)
  // A historical card can reuse a photo from a newer snapshot or an explicit
  // detail refresh, but only for the very same network, address and X handle.
  const photos=new Map(),failedPhotos=new Map()
  const photoKey=w=>formatKey(w.chain,w.address)+'/'+w.xHandle.toLowerCase()
  function rememberPhoto(w){
    const key=photoKey(w)
    if(!photos.has(key)&&photos.size>=512)photos.delete(photos.keys().next().value)
    if(!photos.has(key)||photos.get(key).at<=w.at)photos.set(key,{at:w.at,url:w.xAvatar})
  }
  document.addEventListener('error',e=>{
    const img=e.target
    if(!img.matches?.('img.wsXAvatar'))return
    if(failedPhotos.size>=128)failedPhotos.delete(failedPhotos.keys().next().value)
    failedPhotos.set(img.src,Date.now()+300000)
    img.remove()
  },true)
  function project(raw){
    if(!valid(raw)||!stamp(raw.at))return null
    const w={...identity(raw),at:raw.at}
    if(raw.unavailable)w.unavailable=true
    for(const key of ['pnl7d','winRate7d','return7d','trades7d','assets'])
      if(value(raw[key]))w[key]=raw[key]
    if(Array.isArray(raw.tags))w.tags=raw.tags.filter(tag=>['聪明钱','KOL','开发者'].includes(tag)).slice(0,3)
    if(validXHandle(raw.xHandle)){
      w.xHandle=raw.xHandle
      if(avatarUrl(raw.xAvatar))w.xAvatar=raw.xAvatar
    }
    if(typeof raw.xName==='string'&&raw.xName.trim())w.xName=[...raw.xName.trim()].slice(0,50).join('')
    // Market search can identify a wallet, but it cannot attest holdings.
    if(!supportsPortfolio(w.chain))return w
    const position=asset(w.chain,raw.position)
    if(position)w.position=position
    if(Array.isArray(raw.holdings)){
      const seen=new Set([w.address,position?.address])
      w.holdings=[]
      for(const h of raw.holdings){
        const item=asset(w.chain,h)
        if(!item||seen.has(item.address)||!(item.usd>0)||item.balance===0)continue
        seen.add(item.address)
        w.holdings.push(item)
        if(w.holdings.length===(position?2:3))break
      }
    }else if(!position){
      // Old messages carry the last trade in place of a holdings list.
      const t=raw.latest,item=asset(w.chain,t)
      if(item&&['buy','sell'].includes(t.side)&&stamp(t.at))w.latest={...item,side:t.side,at:t.at}
    }
    return w
  }
  function social(w,summary=false){
    if(!w?.xName&&!w?.xHandle)return ''
    const handle=validXHandle(w.xHandle)?'@'+w.xHandle:''
    const title=esc((handle?'在 X 查看 ':'GMGN 关联的 X 名称 · ')+[w.xName,handle].filter(Boolean).join(' '))
    const icon='<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 2H22l-7.24 8.28L23.28 22h-6.67l-5.22-6.83L5.4 22H2.28l7.65-8.75L1.75 2h6.84l4.72 6.24ZM17.8 20h1.83L7.6 3.9H5.64Z"/></svg>'
    if(handle&&avatarUrl(w.xAvatar))rememberPhoto(w)
    const url=handle&&(w.xAvatar||photos.get(photoKey(w))?.url)
    const img=avatarUrl(url)&&!(failedPhotos.get(url)>Date.now())?
      '<img class="wsXAvatar" width="18" height="18" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(url)+'">':''
    const content='<span class="wsFace">'+img+icon+'</span><bdi class="ell">'+esc(w.xName||handle)+'</bdi>'
    if(summary)return '<span class="foldIdentity" title="'+title+'">'+content+'</span>'
    const attrs=' class="wsSocial" title="'+title+'"'
    return handle?'<a'+attrs+' href="https://x.com/'+w.xHandle+'" target="_blank" rel="noopener noreferrer" aria-label="'+title+'">'+content+'</a>':
      '<span'+attrs+'>'+content+'</span>'
  }
  // Keep small, nonzero holdings and P&L distinct from an actual zero.
  const tiny=n=>n>0&&n<.01
  const usd=n=>tiny(n)?'$'+Number(n.toPrecision(2)):money(n)
  function signed(n,percent=false){
    const prefix=n>0?'+':n<0?'−':''
    const amount=Math.abs(n)*(percent?100:1)
    const label=percent?Number(tiny(amount)?amount.toPrecision(2):amount.toFixed(2))+'%':usd(amount)
    return '<b class="'+(n>0?'up':n<0?'dn':'')+'">'+prefix+label+'</b>'
  }
  function folded(w){
    const who=social(w,true)||I('Wallet',16)+'<span class="ell">'+esc(shortAddr(w.address))+'</span>'
    const stat=value(w.pnl7d)?'<span class="foldStat" title="7 日已实现盈亏 · 分享时快照"><small>7D</small>'+signed(w.pnl7d)+'</span>':''
    return who+badge(w)+stat
  }
  function metrics(w,more=false){
    const cells=[]
    function metric(name,content){cells.push('<span><small>'+name+'</small>'+content+'</span>')}
    if(value(w.pnl7d))metric('7D 已实现盈亏',signed(w.pnl7d))
    if(value(w.winRate7d))metric('7D 胜率','<b>'+Number((100*w.winRate7d).toFixed(1))+'%</b>')
    if(value(w.assets))metric('总资产','<b>'+money(w.assets)+'</b>')
    if((more||cells.length<3)&&value(w.trades7d))metric('7D 交易','<b>'+w.trades7d+' 笔</b>')
    if((more||cells.length<3)&&value(w.return7d))metric('7D 收益率',signed(w.return7d,true))
    return cells.length?chunk(cells.join(''),'wsFigures'):''
  }
  function tokenArt(t){
    return t.logo&&!badLogos.has(t.logo)?'<span class="tokenArt">'+I('Coins',15)+'<img alt="" loading="lazy" referrerpolicy="no-referrer" src="'+esc(t.logo)+'"></span>':''
  }
  function linkedPosition(w,k){
    if(!supportsPortfolio(w.chain))return chunk(logoSz(k,16)+tokenPair(k)+'<span class="mut">暂不支持持仓</span>','wsTrade')
    const p=w.position?.address===full(k)?w.position:null
    const status=!p?'暂无持仓数据':p.balance===0?'未持有':value(p.usd)?'持仓 '+usd(p.usd):p.balance>0?'持有中':'暂无持仓数据'
    const pair=pairMarkup(p?.symbol||name(k),p?.quote||quotes.get(k)?.quote)
    const head=logoSz(k,16)+pair+'<span>'+status+'</span>'
    const pnl=value(p?.pnl)?signed(p.pnl):'—'
    const rate=value(p?.returnRate)&&value(p.returnRate*100)?signed(p.returnRate,true):''
    const line='<div class="wsPnl" title="关联代币总盈亏，含已实现和未实现盈亏"><small>总盈亏</small>'+pnl+rate+'</div>'
    return chunk(chunk(head,'wsTrade')+line,'wsLinked')
  }
  function positions(w,k){
    const rows=w.holdings.filter(t=>!k||t.address!==full(k)).slice(0,k?2:3)
    if(!rows.length)return k?'':mut('暂无符合条件的持仓')
    const withPnl=rows.some(t=>value(t.pnl))
    const head='<small>'+(k?'其他持仓':'主要持仓')+'</small><small>持仓价值</small>'+(withPnl?'<small>总盈亏</small>':'')
    return chunk(head+rows.map(t=>{
      const key=contracts.get(formatKey(w.chain,t.address)),known=key&&quotes.get(key)
      const pair=pairMarkup(t.symbol||known?.symbol||shortAddr(t.address),t.quote||known?.quote)
      const identity='<span class="wsAsset" title="'+esc(t.address)+'">'+tokenArt(t.logo?t:known||t)+pair+'</span>'
      return identity+'<b>'+usd(t.usd)+'</b>'+(withPnl?(value(t.pnl)?signed(t.pnl):'<b>—</b>'):'')
    }).join(''),'wsPositions'+(withPnl?' wsWithPnl':''))
  }
  function related(w,k){
    const linked=k&&net(k)===w.chain?k:''
    const current=linked?linkedPosition(w,linked):''
    if(w.holdings)return current+positions(w,linked)
    if(linked)return current
    const t=w.latest
    if(!t)return ''
    return chunk('<span class="'+(t.side==='buy'?'up':'dn')+'">最近'+(t.side==='buy'?'买入':'卖出')+'</span>'+tokenArt(t)+
      pairMarkup(t.symbol||shortAddr(t.address),t.quote)+flex+(value(t.usd)?'<b>'+money(t.usd)+'</b>':'')+
      '<small title="'+stamp(t.at)+' UTC+8">'+compactTime(t.at)+'</small>','wsTrade')
  }
  const statusKey=w=>formatKey(w.chain,w.address)
  const localStatus=new Map(),refreshed=new Map()
  const available=()=>insidePanel&&typeof walletActions!=='undefined'
  function watchLabel(w){
    return localStatus.get(statusKey(w))?.watched?'已盯防':'盯防'
  }
  const copyButton=(w,id,size=13)=>B('wsCopy:'+id,I('Copy',size),'wsCopy','复制钱包地址 '+esc(w.address))
  const addressButton=(w,id,body,style='wsAddress')=>B('wsOpen:'+id,body,style,'打开 GMGN 钱包页 · '+esc(w.address))
  const openButton=id=>B('wsOpen:'+id,'GMGN'+I('ArrowUpRight',14),'wsOpen','打开 GMGN 钱包页')
  function footer(w,id,detail=false){
    const key=id||''
    const monitor=available()?B('wsGroups:'+key,I('Bell',14)+'强提醒','','添加到本机强提醒名单')+
      (!supportsPortfolio(w.chain)?'':B('wsWatch:'+key,I('Eye',14)+watchLabel(w),'wsWatch','加入贴身盯防')):''
    const label=detail&&refreshed.get(id)?.wallet===w?'查询于':'快照'
    const at=stamp(w.at)
    const when='<small class="wsStamp" title="'+label+' '+at+' · 北京时间，仅代表采样时刻">'+
      '<span>'+label+' </span>'+at+'</small>'
    return chunk(monitor+flex+when+(detail?openButton(key):
      B('wsDetail:'+key,'详情'+I('ChevronRight',14),'','查看钱包详情')),'wsFoot')
  }
  function card(w,id,k='',detail=false){
    const x=social(w)
    const short='<span><span class="wsLead">'+esc(w.address.slice(0,4))+'<span class="wsExtra">'+esc(w.address.slice(4,6))+'</span></span>…'+esc(w.address.slice(-4))+'</span>'
    const address=addressButton(w,id,short)+copyButton(w,id)
    const head=chunk((x||'<span class="wsIcon">'+I('Wallet',15)+'</span>')+address+flex+badge(w),'wsHead')
    const summary=metrics(w,detail)+related(w,k)
    const tags=detail&&w.tags?.length?chunk(w.tags.map(t=>'<span>'+esc(t)+'</span>').join(''),'wsTime'):''
    const content=detail?summary:B('wsDetail:'+id,summary||mut('暂无公开交易数据'),'wsBody','查看 '+label(w)+' 详情')
    return '<section class="wsCard marketSkin '+w.chain.toLowerCase()+'" aria-label="钱包卡片">'+
      head+tags+content+footer(w,id,detail)+'</section>'
  }
  function detail(id){
    const m=logs[id]
    if(!m?.wallet)return pageHead('钱包详情')+hint('原消息尚未载入')
    const old=m.wallet,entry=refreshed.get(id),w=entry?.wallet||old
    const records=timeline.filter(x=>same(x.wallet,old))
    const posts=new Set(records.map(r=>r.id))
    const linked=timeline.filter(x=>posts.has(x.id)||posts.has(x.reply))
    const top=pageHead('钱包详情',ic('wsRefresh:'+id,'RefreshCw','刷新钱包数据'))
    const status=entry?.error?'暂时无法更新，显示原快照':entry?.pending?'正在更新…':entry?.wallet?'最近查询 · 可能有 30 秒缓存':'分享时快照'
    return top+scroll(chunk(chunk(addressButton(w,id,'<span>'+esc(w.address)+'</span>','wsFullAddress')+copyButton(w,id,14),'wsFull')+
      chunk(mut(status)+B('wsSave:'+id,I('Bookmark',13)+(saved.has(id)?'已收藏':'收藏消息'),'link'),'between')+
      card(w,id,m.k,true)+(entry?.wallet?chunk(mut('原快照 · '+stamp(old.at))+link('wsOriginal:'+id,'查看原快照'),'between wsSource'):'')+
      '<h3>群内记录</h3>'+chunk(mut('已加载范围内 · '+records.length+' 次分享 · '+(linked.length-records.length)+' 条回复'),'wsSource')+
      (records.length?row('locate:'+records[0].id,'最早分享 · '+esc(names[records[0].n]),'History',mut(postTime(records[0]))):'')+
      linked.slice(-8).reverse().map(preview).join('')+
      B('wsFind:'+id,'搜索此钱包的全部群消息 '+I('Search',14),'line full'),'wsDetail'))
  }

  // Keep suggestions in memory. Only a confirmed chain and address are saved
  // with the draft. Repainting the message list never fetches old snapshots.
  const states=new WeakMap()
  let pageChain='',groups=null,revision=0
  function reset(){revision++;groups=null;localStatus.clear();refreshed.clear();photos.clear();failedPhotos.clear()}
  function page(chain){pageChain=nets.includes(chain)?chain:''}
  const currentNetwork=()=>pageChain
  const context=d=>topic()||(d.reply!=null?logs[d.reply]?.k||'':d.manual??(cfg.auto?current:''))
  const preferred=d=>context(d)?net(context(d)):pageChain||'BSC'
  function parsed(d){
    const parts=addressParts(d.value)
    if(!parts.length||parts.some(p=>p.ref!==parts[0].ref||p.kind!==parts[0].kind))return
    const p=parts[0],[hint,address]=p.ref.split('/')
    const fallback=preferred(d)
    const chain=hint||networks.native(address)||(nets.includes(fallback)&&!networks.sensitive(fallback)?fallback:'BSC')
    if(!supportsDiscussion(chain)||!validAddress(chain,address))return
    return {chain,address,kind:p.kind,ref:p.ref}
  }
  // A bare CA may belong to a different network from the open chart.
  // Let the token picker handle all known matches, including collisions.
  function knownToken(p){return contractMatches([p.ref]).length>0}
  function known(d,p){
    return p&&p.kind!=='wallet'&&!topic()&&d.reply==null&&knownToken(p)
  }
  function ignore(d){
    states.set(d,{ignore:parsed(d)?.ref})
  }
  function suggesting(d){
    if(d.wallet||!showPicker||!d.value)return false
    const p=parsed(d)
    return p&&states.get(d)?.ignore!==p.ref&&!known(d,p)
  }
  function alternative(d){
    const p=parsed(d)
    if(!p||p.kind==='token'||d.wallet)return ''
    return B('wsInstead',I('Wallet',13)+'作为钱包分享','link wsInstead')+' '
  }
  function selector(w,id='wsPickChain'){
    if(networks.sensitive(w.chain)||!nets.includes(w.chain))return badge(w)
    return '<label class="wsChain"><select id="'+id+'" aria-label="选择钱包网络" title="'+networks.title(w.chain)+'">'+
      nets.filter(c=>supportsDiscussion(c)&&!networks.sensitive(c)).map(c=>netOption(c,w.chain,true)).join('')+
      '</select>'+I('ChevronDown',11)+'</label>'
  }
  function input(){
    const p=parsed(draft())
    const chain=p?.chain||preferred(draft())
    return '<label for="wsAddress">钱包公开地址</label><div class="field"><input autocomplete="off" id="wsAddress" maxlength="512" spellcheck="false" placeholder="钱包地址或 GMGN 钱包链接" value="'+esc(p?.address||'')+'"></div>'+
      '<div class="field"><select id="wsNetwork" aria-label="钱包网络">'+nets.filter(supportsDiscussion).map(c=>netOption(c,chain)).join('')+'</select></div>'+
      '<p class="note">只分享公开地址和行情快照。个人备注、提醒名单不会发到群里。</p>'+btn('wsFromForm','预览钱包','primary full')
  }
  function formChange(el){
    if(el.id!=='wsAddress')return
    const val=el.value.trim(),p=parsed({value:val,reply:null,manual:''})
    if(!p||p.kind==='token'||addressParts(val)[0].end!==val.length||addressParts(val)[0].start!==0)return
    el.value=p.address
    const select=$('#wsNetwork')
    if(p.kind||networks.sensitive(p.chain)||networks.sensitive(select.value))select.value=p.chain
  }
  function request(w,k,identify=false){
    if(!supportsDiscussion(w.chain))throw Error('当前群组服务暂不支持这条链')
    return api('/api/wallet-preview',{...identity(w),...(k&&net(k)===w.chain?{tokenAddress:full(k)}:{}),identify})
  }
  function plan(d,p,kind,attached=false){
    const chosen=context(d),k=chosen&&net(chosen)===p.chain&&full(chosen)!==p.address?chosen:''
    const s={...p,kind,k,attached,chosen,waiting:kind!=='token',epoch:revision}
    states.set(d,s)
    paint(d,s)
    if(!s.waiting)return
    const stillCurrent=()=>revision===s.epoch&&states.get(d)===s&&drafts[draftKey()]===d&&ready&&isRoom()&&!memberView
    const run=async()=>{
      if(!stillCurrent()){if(states.get(d)===s)states.delete(d);return}
      try{
        const result=await request(s,k,!kind)
        if(states.get(d)!==s)return
        if(result.kind==='wallet'&&same(result.wallet,s))s.data=project(result.wallet)
        s.kind=s.data?'wallet':result.kind==='token'?'token':kind||'unknown'
      }catch{ s.kind=kind||'unknown' }
      s.waiting=false
      if(stillCurrent())paint(d,s)
    }
    if(attached||kind==='wallet')void run()
    else {
      // Debounce typing only. An explicit Send can use this same lookup now.
      s.identifying=new Promise(resolve=>{
        const timer=setTimeout(resolve,350)
        s.identifyNow=()=>{clearTimeout(timer);resolve()}
      }).then(run)
    }
  }
  // Only the current, identified wallet is eligible for the normal Send action.
  // A syntactically valid wallet link alone is not evidence of a wallet snapshot.
  function readyToSend(d,s=states.get(d)){
    if(!s||s.epoch!==revision||s.attached||s.fromForm||s.fromCA||s.manual||s.source==='token'||
       s.waiting||s.kind!=='wallet'||d.wallet||!showPicker||topic()||d.reply!=null||context(d)!==s.chosen)return false
    const w=s.data
    if(!w||w.unavailable||!same(w,s)||!(w.xHandle||w.xName||w.position||w.latest||w.holdings?.length||
       [w.pnl7d,w.winRate7d,w.return7d,w.assets,w.trades7d].some(value)))return false
    if(s.chosen&&net(s.chosen)===s.chain&&full(s.chosen)===s.address)return false
    const p=parsed(d)
    return !!p&&p.ref===s.ref&&p.kind===s.source&&(s.picked||p.chain===s.chain)&&!known(d,p)
  }
  function stripWallet(d,s){
    consumeReferences(d,p=>p.ref===s.ref||p.ref==='/'+s.address||p.ref===statusKey(s),true)
  }
  function onSend(d){
    const s=states.get(d)
    if(!readyToSend(d,s)||!$('.composer .wsReady')||$('#draft')?.value!==d.value)return
    const caption={value:d.value}
    stripWallet(caption,s)
    return {wallet:identity(s),k:s.k,text:caption.value.trim(),unchanged:()=>states.get(d)===s&&!d.wallet}
  }
  // Share a newly identified contract without opening the manual token form.
  // Wait for the *same* debounced lookup when Send beats identification.
  function tokenOnSend(d){
    const s=states.get(d)
    if(!s||s.attached||s.fromForm||s.source==='wallet'||d.wallet||!showPicker||topic()||d.reply!=null||
      !(s.kind==='token'||s.waiting&&s.identifying))return
    const value=d.value,tag=d.tag,uid=activeId,room=session.roomId
    const unchanged=()=>{
      const p=parsed(d)
      if(revision!==s.epoch||states.get(d)!==s||drafts[draftKey()]!==d||activeId!==uid||session?.roomId!==room||
        !ready||!isRoom()||memberView||menu||topic()||!showPicker||d.wallet||d.reply!=null||context(d)!==s.chosen||
        !p||p.ref!==s.ref||p.kind!==s.source||!s.picked&&p.chain!==s.chain||known(d,p)||
        d.tag!==tag||d.value!==value||$('#draft')?.value!==value)throw Error('地址或草稿已变化，请检查后再发送')
    }
    return async()=>{
      if(s.waiting){s.identifyNow?.();await s.identifying}
      unchanged()
      if(s.kind==='wallet')throw Error(readyToSend(d,s)?'钱包已识别，请核对后点「发送钱包」':'请先确认关联，或选择仅文字')
      if(s.kind!=='token')return
      if(!session.marketReady)throw Error(circleMarketStatus())
      const token=identity(s),key=statusKey(token)
      if(s.source==='token'&&s.ref!==key)throw Error('合约链接与所选网络不匹配')
      if(!supportsDiscussion(token.chain))throw Error('当前群组服务暂不支持这条链')
      const data=await api('/api/market',{tokens:[token]})
      unchanged()
      const t=data.tokens?.[0]
      if(!t||t.error||t.chain!==s.chain||typeof t.address!=='string'||statusKey(t)!==key||
        !tickerOk(t.symbol)||!t.symbol.trim())throw Error('暂未确认代币名称或合约，请重试或手动关联')
      const caption={value}
      consumeReferences(caption,p=>p.ref===s.ref&&p.kind===s.source)
      return {coin:{...token,symbol:t.symbol.trim()},text:caption.value.trim(),share:true,autoCall:false}
    }
  }
  function paint(d,s){
    const slot=$('.composer .walletSlot')
    if(!slot)return
    const w=s.data
    const title=s.attached?'钱包':s.kind==='token'?(topic()||d.reply!=null?'代币合约':'发送代币卡片'):s.kind==='wallet'?'钱包预览':s.waiting?'识别中…':'选择地址类型'
    const wallet=s.kind==='wallet'||s.attached
    const addr=wallet?B('wsPreviewOpen',shortAddr(s.address),'wsShort','打开 GMGN 钱包页 · '+esc(s.address)):
      '<span class="wsShort" title="'+esc(s.address)+'">'+shortAddr(s.address)+'</span>'
    const top=chunk((social(w)||I(s.kind==='token'?'Coins':'Wallet',14)+'<b>'+title+'</b>')+addr+
      flex+(s.attached?badge(s):selector(s))+ic(s.attached?'wsRemove':'wsText','X',s.attached?'移除钱包卡片':'仅保留原文',14),'wsHead')
    const figures=w?metrics(w)+related(w,s.k):''
    let info=figures
    if(!figures&&(s.kind==='wallet'||s.attached))info=mut(s.waiting?'读取公开数据…':'暂无可用数据，可仅分享地址')
    const quick=readyToSend(d,s)
    let controls=''
    if(quick){
      controls=chunk(B('wsToken','作为代币分享','btn')+B('wsText','仅发送文字','link'),'wsChoices')
    }else if(!s.attached){
      controls=s.fromForm?chunk(B('wsAttach','关联钱包','primary')+B('wsText','取消','btn'),'wsChoices'):chunk((nets.includes(s.chain)?B(wallet?'wsAttach':'wsWallet',wallet?'关联钱包':'钱包地址',s.kind==='token'?'btn':'primary'):'')+
        B('wsToken',s.kind==='token'?'关联代币':'代币合约',s.kind==='token'?'primary':'btn')+
        B('wsText','仅文字','link'),'wsChoices')
    }
    slot.innerHTML=chunk(top+info+controls,'wsSuggest'+(s.attached?' wsAttached':quick?' wsReady':''))
    const send=$('.tools [data-do="send"]')
    if(send&&!sending)send.innerHTML=sendCaption(coin())
  }
  function compose(d){
    const slot=$('.composer .walletSlot')
    if(!slot)return false
    const s=states.get(d)
    if(valid(d.wallet)){
      if(!s?.attached||!same(s,d.wallet)||context(d)!==s.chosen)plan(d,d.wallet,'wallet',true)
      else paint(d,s)
      return true
    }
    slot.innerHTML=''
    const p=parsed(d)
    // Never let an automatic preview survive a newly resolved CA. An
    // explicit request to share a wallet still goes through its own form.
    const token=p&&p.kind!=='wallet'&&knownToken(p)
    if(token&&!s?.manual&&!s?.fromForm){states.delete(d);return false}
    if(s&&!s.attached&&s.epoch===revision&&s.chosen===context(d)&&
      (s.fromForm||p&&showPicker&&s.ref===p.ref&&s.source===p.kind&&(s.picked||s.chain===p.chain))){
      paint(d,s);return true
    }
    if(s&&!s.ignore)states.delete(d)
    if(s?.ignore&&s.ignore===p?.ref&&!known(d,p))return true
    if(!p||!showPicker||onlyRemainingAddresses(d,coin(),[p.ref])){
      if(!p)states.delete(d)
      return false
    }
    if(token)return false
    plan(d,{...p,source:p.kind},p.kind)
    return true
  }
  document.addEventListener('change',e=>{
    if(e.target.id!=='wsPickChain'||!isRoom())return
    const d=draft(),s=states.get(d),chain=e.target.value
    if(!s||s.attached||!valid({chain,address:s.address}))return
    plan(d,{chain,address:s.address,ref:s.ref,source:s.source,fromForm:s.fromForm,fromCA:s.fromCA,manual:s.manual,picked:true},s.kind==='wallet'?'wallet':'')
  })
  // Actions use the immutable message id, never an address supplied by HTML.
  async function statusFor(w){
    const epoch=revision,local=await walletActions.status(w.chain,w.address)
    if(epoch!==revision)return
    localStatus.set(statusKey(w),{watched:local.watched})
    for(const el of $$('.wsWatch')){
      const other=logs[Number(el.dataset.do.split(':')[1])]?.wallet
      if(same(other,w)){
        el.innerHTML=I('Eye',14)+watchLabel(w)
        el.disabled=!local.canWatch||local.watched
        el.title=local.watched?'已加入贴身盯防':'加入贴身盯防'
      }
    }
    return local
  }
  function hydrate(){
    if(!available()||!panelActive)return
    const ws=new Map()
    for(const el of $$('.wsWatch')){
      const w=logs[Number(el.dataset.do.split(':')[1])]?.wallet
      if(w)ws.set(statusKey(w),w)
    }
    for(const w of ws.values())statusFor(w).catch(()=>{})
  }
  if(insidePanel)chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes.pveWallets)hydrate()
  })
  function groupRows(id){
    if(groups?.id!==id)return ''
    return hint('只添加到本机自定义名单，不改动 GMGN 分组。')+gap+
      groups.rows.map((g,i)=>row('wsAdd:'+id+':'+i,esc(g.name),'Bell',g.added?mut('已添加'):I('Plus',15))).join('')
  }
  // Older messages did not store a photo. Reuse the user-initiated detail
  // read without fetching wallets while browsing history. Only fill the
  // missing image in an existing, opted-in local copy of this exact card.
  async function saveOldPhoto(m,fresh){
    const old=m.wallet,s=historyState
    if(old.xAvatar||!old.xHandle||!fresh?.xAvatar||!fresh.xHandle||photoKey(old)!==photoKey(fresh))return
    rememberPhoto(fresh)
    if(!s?.info?.enabled||!currentHistory(s))return
    const version=s.info.revision
    const [row]=await historyCache.read({before:m.id+1,limit:1})
    if(!currentHistory(s)||s.info.revision!==version||logs[m.id]!==m||
       row?.id!==m.id||row.clientId!==m.clientId||row.wallet?.at!==old.at||
       row.wallet.xAvatar||!row.wallet.xHandle||photoKey(row.wallet)!==photoKey(old))return
    row.wallet.xAvatar=fresh.xAvatar
    await historyCache.append([row],{head:0,revision:version})
  }
  async function refreshDetail(id){
    const m=logs[id],w=m.wallet
    if(refreshed.get(id)?.pending)return
    const requestState={pending:true}
    refreshed.set(id,requestState)
    refresh()
    let data
    try{
      const r=await request(w,m.k)
      if(same(r.wallet,w)&&!r.wallet.unavailable)data=project(r.wallet)
    }catch{}
    if(logs[id]!==m||refreshed.get(id)!==requestState)return
    if(data)void saveOldPhoto(m,data).catch(()=>{})
    refreshed.set(id,data?{wallet:data}:{error:true})
    if(place==='wallet'&&+arg===id)refresh()
  }
  function attach(d,s){
    if(!s||!valid(s)||s.attached||s.kind!=='wallet')return
    if(!s.fromForm){
      const p=parsed(d)
      if(!p||p.ref!==s.ref||(!s.picked&&p.chain!==s.chain))return toast('地址或网络已变化，请重新预览')
    }
    // “作为钱包分享” replaces the detected token. plan() already leaves s.k
    // empty when the open chart has that exact same contract address.
    if(!s.fromCA&&s.chosen&&net(s.chosen)===s.chain&&full(s.chosen)===s.address)return toast('钱包和关联代币地址不能相同，请先取消关联代币')
    if((topic()||d.reply!=null)&&s.chosen&&!s.k)return toast('此讨论的代币与钱包不同链，请回到群聊分享')
    if(context(d)!==s.chosen)return toast('当前代币已变化，请重新预览')
    if(d.reply==null&&!topic())d.manual=s.k
    d.wallet=identity(s)
    delete d.cardCA;delete d.textRef
    addressOptIn.delete(d)
    d.switched=false
    stripWallet(d,s)
    s.attached=true
    recMode='';showPicker=false
    composer(true)
  }
  function asToken(d,s){
    if(!s||s.attached||d.wallet)return
    if(s.fromForm)return
    const key=contracts.get(statusKey(s))
    if(key)return act('use:'+key)
    recMode=''
    sheet('custom','use')
    $('#tokenChain').value=s.chain
    $('#tokenAddress').value=s.address
    onChangeToken($('#tokenAddress'))
    $('#tokenName').focus()
  }
  async function action(op,a,b){
    const d=draft(),s=states.get(d),id=+a,m=logs[id],w=m?.wallet
    if(op==='wsForm'){recMode='';return sheet('walletInput')}
    if(op==='wsFromForm'&&menu==='walletInput'){
      const chain=$('#wsNetwork').value,value=$('#wsAddress').value.trim()
      const address=networks.normalize(chain,value)
      if(!valid({chain,address}))return toast('请填写与网络匹配的完整钱包地址')
      const p=parsed(d)
      closeMenu()
      $('.picker')?.remove()
      plan(d,{chain,address,ref:p?.address===address?p.ref:'',fromForm:true},'wallet')
      return
    }
    if(op==='wsText'){
      if(s?.fromForm){states.delete(d);return composer(true)}
      if(s?.fromCA)d.textCA=directCardKey(d)
      if(ambiguousAddress(d))d.textRef=messageAddresses(d.value)[0]
      ignore(d)
      showPicker=false
      if(!topic()&&d.reply==null){d.manual='';d.switched=false;delete d.caCoin}
      return composer(true)
    }
    if(op==='wsInstead'||op==='wsWallet'){
      const p=op==='wsInstead'?parsed(d):s
      if(!p||p.attached)return
      $('.picker')?.remove()
      plan(d,{...identity(p),ref:p.ref,source:p.source??p.kind,fromForm:p.fromForm,fromCA:op==='wsInstead'||p.fromCA,manual:true,picked:p.picked},'wallet')
      return
    }
    if(op==='wsPreviewOpen'&&valid(s)&&(s.kind==='wallet'||s.attached))return walletActions.open(s.chain,s.address)
    if(op==='wsAttach'&&!sending)return attach(d,s)
    if(op==='wsToken')return asToken(d,s)
    if(op==='wsRemove'&&!sending){
      closeMenu()
      delete d.wallet
      states.delete(d)
      showPicker=false
      return composer(true)
    }
    if(!w)return
    const epoch=revision
    switch(op){
      case 'wsCopy':return copyText(w.address)
      case 'wsOpen':return walletActions.open(w.chain,w.address)
      case 'wsDetail':
        go('wallet',a,'push')
        return refreshDetail(id)
      case 'wsRefresh':return refreshDetail(id)
      case 'wsOriginal':refreshed.delete(id);return refresh()
      case 'wsSave':return act('save:'+id)
      case 'wsFind':
        authorSearch=null;resultPage=searchDays=0;filter='全部'
        walletSearch=!networks.legacyWallet.includes(w.chain)||timeline.some(m=>m.wallet?.address===w.address&&m.wallet.chain!==w.chain)?identity(w):null
        query=walletSearch?netLabel(w.chain)+' '+w.address:w.address
        return go('find','','push')
      case 'wsGroups':{
        const result=await statusFor(w)
        if(!result||epoch!==revision||logs[id]!==m||menu||memberView||!panelActive)return
        if(!result.groups.length)return toast('请在普通窗口的群组侧边栏添加')
        groups={id,rows:result.groups}
        return sheet('walletOptions',a)
      }
      case 'wsAdd':{
        if(menu!=='walletOptions'||groups?.id!==id||modalArg!==a)return
        const g=groups.rows[+b]
        if(!g||g.added)return toast('该钱包已在名单里')
        closeMenu()
        const r=await walletActions.alert(w.chain,w.address,g.id)
        if(r.added&&g.id==='new-shared')globalThis.WtpUsage?.record('alert_rule')
        if(epoch===revision)toast(!r.added?'该钱包已在名单里':r.enabled?'已添加到强提醒':'已加入名单，提醒处于暂停状态')
        return
      }
      case 'wsWatch':{
        if(!supportsPortfolio(w.chain))return toast('当前群组服务暂不支持该网络的持仓查询')
        const r=await walletActions.watch(w.chain,w.address)
        if(epoch!==revision)return
        toast(!r.added?'该钱包已在盯防列表':r.enabled?'已加入贴身盯防':'已加入名单，盯防处于暂停状态')
        return statusFor(w)
      }
    }
  }
  function awaitingChoice(d){
    const s=states.get(d)
    return !d.wallet&&s&&!s.attached&&(s.kind==='wallet'||s.kind==='token')&&!!$('.wsChoices')
  }
  return {valid,project,label,card,folded,detail,awaitingChoice,readyToSend,onSend,tokenOnSend,suggesting,alternative,input,formChange,compose,action,page,currentNetwork,reset,groupRows,hydrate}
})()
