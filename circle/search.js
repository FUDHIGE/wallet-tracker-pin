'use strict'
// Pages can arrive at either end of the timeline. Their postings never move.
// Hash collisions only add candidates; the literal check below decides matches.
const searchPages=[]
let authorSearch=null,walletSearch=null,resultPage=0,searchDays=0,searchTimer,streamAnchor=0,reviewPage=0
const pairCode=(s,i)=>(s.charCodeAt(i)*257+s.charCodeAt(i+1))&65535
function indexMessages(page,older){
  const pairs=new Map()
  for(const m of page){
    if(m.hidden)continue
    const s=m.searchText=(m.s+' '+(m.tag||'')+(m.wallet?' 钱包 '+m.wallet.chain+' '+m.wallet.address:'')).toLowerCase()
    for(let i=0;i<s.length-1;i++){
      const code=pairCode(s,i)
      let hits=pairs.get(code)
      if(!hits){hits=[];pairs.set(code,hits)}
      if(hits[hits.length-1]!==m)hits.push(m)
    }
  }
  const block={page,pairs}
  if(older)searchPages.push(block)
  else searchPages.unshift(block)
}
function clearSearch(){
  authorSearch=walletSearch=null
  searchPages.length=0
  resultPage=searchDays=streamAnchor=reviewPage=0
  clearTimeout(searchTimer)
}
function searchScope(){
  return chunk([0,1,7,30,90].map(d=>B('searchDays:'+d,!d?'不限时间':d===1?'今天':'近 '+d+' 天','mini '+active(d===searchDays))).join(''),'filters historyDates')
}
function matchingRows(){
  // A wallet-card shortcut matches only the same attachment on the same
  // network. Typing into the query field returns to ordinary full-text search.
  const raw=query.trim(),q=walletSearch?(walletSearch.chain+' '+walletSearch.address).toLowerCase():raw.toLowerCase()
  const nativeChain=networks.native(raw),evm=/^0x[a-f0-9]{40}$/.test(q)
  const coins=new Set(),people=new Set(),rows=[]
  const since=searchDays===1?dateKey(Date.now())*86400000-28800000:searchDays?Date.now()-86400000*searchDays:0
  // A profile shortcut follows that member, even if another member has the same name.
  if(authorSearch!==null)people.add(authorSearch)
  else if(q&&!walletSearch){
    for(const k of coinHistory.keys()){
      if(nativeChain?net(k)===nativeChain&&full(k)===raw:evm?full(k).toLowerCase()===q:
        [whole(k),net(k),netLabel(net(k)),networks.title(net(k)),full(k),short(k),pairText(k)].join(' ').toLowerCase().includes(q))coins.add(k)
    }
    if(!nativeChain&&!evm)names.forEach((t,n)=>{if((t+' @'+handles[n]).toLowerCase().includes(q))people.add(n)})
  }
  const byText=q.length>1&&!coins.size&&!people.size
  let skip=resultPage*30
  for(const {page,pairs} of searchPages){
    let list=page
    if(byText){
      for(let i=0;i<q.length-1;i++){
        const hits=pairs.get(pairCode(q,i))
        if(!hits){list=[];break}
        if(hits.length<list.length)list=hits
      }
    }
    for(let i=list.length-1;i>=0;i--){
      const m=list[i]
      if(m.hidden)continue
      if(m.createdAt<since||authorSearch!==null&&m.n!==authorSearch)continue
      if(walletSearch&&(m.wallet?.chain!==walletSearch.chain||m.wallet.address!==walletSearch.address))continue
      if(q&&!coins.has(m.k)&&!people.has(m.n)&&!(nativeChain?(m.s.includes(raw)||m.wallet?.address===raw):m.searchText.includes(q)))continue
      if(filter==='已收藏'&&!saved.has(m.id)||filter==='仅关注'&&!stars.has(m.k)&&!followed(m.n)||
        filter==='实盘 Call'&&!verifiedCall(m)||filter==='风险提示'&&m.tag!=='风险提示')continue
      if(skip>0){skip--;continue}
      rows.push(m)
      if(rows.length>30)return rows
    }
  }
  return rows
}
function pageControls(op,page,more){
  return !more&&!page?'':chunk(B(op+':'+(page-1),'上一页','mini','',!page)+mut('第 '+(page+1)+' 页')+
    B(op+':'+(page+1),'下一页','mini','',!more),'historyPager')
}
function matches(){
  const rows=matchingRows(),status=historyHint()
  return status+(rows.slice(0,30).map(preview).join('')||hint(historyState.loading?'已加载的消息中暂无匹配。':'没有匹配的消息。'))+
    pageControls('resultPage',resultPage,rows.length>30)
}
function refreshMatches(reset=false){
  const results=$('.results')
  if(!results||place!=='find')return
  results.innerHTML=matches()
  if(reset)results.parentNode.scrollTop=0
}
function inputQuery(value,composing){
  authorSearch=walletSearch=null;query=value;resultPage=0;clearTimeout(searchTimer)
  if(!composing)searchTimer=setTimeout(()=>refreshMatches(true),55)
}
// Bound the number of message nodes, including when opening an old search hit.
function streamPage(rows){
  let start=Math.max(0,rows.length-50)
  if(streamAnchor){
    let lo=0,hi=rows.length
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(rows[mid].id<streamAnchor)lo=mid+1
      else hi=mid
    }
    start=Math.min(start,Math.max(0,lo-(streamAnchor===highlight?24:0)))
  }
  const page=rows.slice(start,start+50)
  const top=start?B('streamPage:'+rows[Math.max(0,start-50)].id,'查看更早消息','historyStep'):historyHint()
  const bottom=rows.length>start+50?chunk(link('streamPage:'+rows[Math.min(rows.length-50,start+50)].id,'查看较新消息')+
    link('streamPage:0','回到最新'),'historyPager'):''
  return {page,top,bottom}
}
function replyPage(){
  const rows=timeline.filter(x=>x.reply==arg),start=reviewPage*50
  return preview(logs[arg])+gap+rows.slice(start,start+50).map(preview).join('')+pageControls('reviewPage',reviewPage,rows.length>start+50)
}
