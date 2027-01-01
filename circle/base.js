'use strict';
let roomName='中途客栈'
const networks=WtpCircleNetworks
const tokenNets=networks.all,walletNets=tokenNets,netLabel=networks.label
// The original service knows X Layer addresses but cannot supply holdings.
const hasChainFeature=(data,feature,chain)=>{
  const chains=data?.chainFeatures?.[feature]
  return Array.isArray(chains)&&chains.includes(chain)
}
const discussionAvailable=(chain,data)=>tokenNets.includes(chain)&&(chain!=='INK'||hasChainFeature(data,'discussion',chain))
const supportsDiscussion=chain=>discussionAvailable(chain,session)
const supportsPortfolio=chain=>networks.legacyWallet.includes(chain)||
  (networks.portfolio.includes(chain)&&supportsDiscussion(chain)&&hasChainFeature(session,'portfolio',chain))
// Portfolio availability never opts a wallet into verification.
const supportsVerification=(chain,data=session)=>networks.legacyWallet.includes(chain)||
  (networks.verification.includes(chain)&&discussionAvailable(chain,data)&&hasChainFeature(data,'verification',chain))
const netOption=(c,selected,compact=false)=>'<option value="'+c+'"'+(selected===c?' selected':'')+'>'+(compact?netLabel(c):networks.title(c))+'</option>'
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s)),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),I=(n,w=16)=>'<svg class="i" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" aria-hidden="true">'+icons[n]+'</svg>',B=(a,t,c='',title='',disabled=false)=>'<button type="button" data-do="'+a+'" class="'+c+'" '+(title?'title="'+title+'" aria-label="'+title+'"':'')+(disabled?' disabled':'')+'>'+t+'</button>',ic=(a,i,title,w=16)=>B(a,I(i,w),'icon',title),link=(a,t)=>B(a,t,'link'),btn=(a,t,c='primary',d=false)=>B(a,t,c,'',d),row=(a,t,i='',right=I('ChevronRight',14))=>B(a,(i?I(i,17):'')+'<span class="grow ell">'+t+'</span>'+right,'line'),wrap=(a,body,c='card')=>'<div data-do="'+a+'" role="button" tabindex="0" class="'+c+'">'+body+'</div>',chunk=(t,c='')=>'<div class="'+c+'">'+t+'</div>',scroll=t=>chunk(t,'scroll area'),bottom=t=>chunk(t,'bottom'),flex='<div class="grow"></div>',gap=chunk('','gap'),sep=chunk('','sep'),pill=t=>'<span class="badge">'+t+'</span>',mut=t=>'<small>'+t+'</small>',hint=t=>chunk(t,'hint'),sw=v=>'<i class="switch '+(v?'on':'')+'"></i>',check=v=>'<i class="check '+(v?'on':'')+'">'+(v?I('Check',13):'')+'</i>',active=v=>v?'active':'';
const keys=[],names=[],handles=[],name=k=>tok[k][0],net=k=>tok[k][1],short=k=>tok[k][2],tail=k=>short(k).slice(-4),type=k=>networks.sensitive(net(k))?net(k):'EVM',full=k=>customTokens[k].address,logoSz=(k,s)=>'<span style="--size:'+s+'px">'+logo(k)+'</span>',addr=k=>B('copy:'+k,short(k)+I('Copy',12),'small',customTokens[k]?'复制合约':'复制示例合约'),color=k=>net(k)==='INK'?'var(--chain-ink)':'var(--'+net(k).toLowerCase()+')',chain=k=>'<span class="net '+net(k).toLowerCase()+'">'+netLabel(net(k))+'</span>', pairText=k=>[name(k),quotes.get(k)?.quote].filter(Boolean).join(' ');
function pairMarkup(symbol,pool,k=''){
 const label=[symbol,pool].filter(Boolean).join(' ')
 return '<span class="tickerPair"'+(k?' data-market-key="'+esc(k)+'"':'')+' title="'+esc(label)+'"><span class="chatSymbol">'+esc(symbol)+'</span>'+(pool?' <small class="chatPool">'+esc(pool)+'</small>':'')+'</span>'
}
function tokenPair(k){return pairMarkup(name(k),quotes.get(k)?.quote,k)}
function chip(k,edit=false){
const labelText=esc(pairText(k)+' · '+netLabel(net(k))+' '+short(k))
const pair=tokenPair(k)
if(edit)return '<span class="chip" style="--tone:'+color(k)+'">'+B('choose',logo(k)+pair,'','切换代币 · '+labelText)+B('untag',I('X',13),'','去掉币标，切到闲聊')+'</span>';
return '<span class="coinPair">'+B('token:'+k,logo(k)+pair,'tokenLink','查看行情 · '+labelText)+B('discuss:'+k,'<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11c0 4.7-4 8.2-9 8.2-1.1 0-2.2-.15-3.2-.5L4 21l1.2-4.5A7.6 7.6 0 0 1 3 11c0-4.6 4-8.2 9-8.2S21 6.4 21 11Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><g fill="currentColor"><circle cx="8" cy="11" r="1.15"/><circle cx="12" cy="11" r="1.15"/><circle cx="16" cy="11" r="1.15"/></g></svg>','talkLink','💬 只看 '+labelText+' 的讨论')+'</span>'
};
let coinChain='',coinPads=new Set(),coinHours=24,editingFilter;
const whole=k=>longNames[k]||name(k);
function cardSkin(k){
return ' marketSkin '+net(k).toLowerCase()+(net(k)!=='BSC'?'':keyPad(k)==='Four.meme'?' four':keyPad(k)==='Flap'?' flap':'')
}
// A live reading must be from the matching GMGN token in this window.
function totalFor(k){
 const c=lastContext
 if(!insidePanel||!panelActive||!c?.totalTax||k!==current||formatKey(c.chain,c.address)!==formatKey(net(k),full(k)))return null
 return plausibleTotal(k,c.totalTax)?c.totalTax:null
}
function plausibleTotal(k,pair){
 // The token tax response can arrive after the page header.
 const taxes=meta[k].slice(1)
 return pair.every((v,i)=>taxes[i]==null||v+0.005>=taxes[i])
}
// Only cache a verified GMGN header. The API's total_* snapshot can omit
// intermediate pools. Never substitute it or combine fees across sources.
function marketTags(k){
 const total=totalFor(k),cached=!total&&cachedTax(k)
 const key=' data-tax-key="'+esc(k)+'"'
 if(!total&&!cached)return '<div class="marketTags taxUnavailable"'+key+'><small class="taxKind" title="尚未核实总税，请在 GMGN 打开该合约">总税 —</small></div>'
 const [buy,sell]=total||cached.pair
 const source=cached?taxStamp(cached):'当前 GMGN 页面总税率，已包含页面计入的池费'
 const tag=(side,n)=>'<span class="qtag" title="'+esc(side+'方总税 · '+n+'% · '+source)+'"><span>'+side+'</span><b class="tagValue">'+esc(n)+'%</b></span>'
 const kind='<small class="taxKind" title="'+esc(source)+'">'+(cached?'上次总税':'总税')+'</small>'
 return '<div class="marketTags '+(cached?'cachedTax':'totalTax')+'"'+key+'>'+kind+tag('买',buy)+tag('卖',sell)+'</div>'
}
function attrs(k){return chunk(capMarkup(k),'between fullCap')+marketTaxDetails(k)}
const periodText=h=>h===0?'全部周期':h===168?'近 7 天':'近 '+h+' 小时',timeLabel=h=>h===0?'全部':h===168?'7 天':h+'h';
function inHours(m,hours){const age=callAge(m);return age>=0&&(!hours||age<=hours*60)}
function inWindow(m){return inHours(m,coinHours)}
function recent(k){return byKey(k).filter(inWindow)}
const money=x=>x==null?'—':'$'+Number(x).toLocaleString('en-US',{notation:Math.abs(x)>=1000?'compact':'standard',maximumFractionDigits:2}),pct=v=>(v>=0?'+':'')+Number(v.toFixed(2))+'%',trend=v=>v==null?'—':'<span class="'+(v>=0?'up':'dn')+'">'+pct(v)+'</span>',clock=t=>('0'+Math.floor(t/60)%24).slice(-2)+':'+('0'+t%60).slice(-2);
let logs=Object.create(null),timeline=[],minute=0,unreads=new Set();
let cfg={sound:true,ma:true,candles:true,auto:true},theme=false,place='coins',arg='',past=[],positions={},tab='coins',current='',period=1,feed='trades',menu='',modalArg='',timer,highlight=-1,recap=[],readTimer,search='',filter='全部',sortBy='最新发言',justUnread=false,rankMode='当前',rankDays=1,stars=new Set(),saved=new Set(),drafts={},showPicker=true;
const byKey=k=>coinHistory.get(k)||[],unreadFor=k=>byKey(k).filter(x=>unreads.has(x.id)),isRoom=()=>['chat','thread','context'].includes(place),topic=()=>place==='thread'?arg:'',draftKey=()=>topic()||'all',draft=()=>drafts[draftKey()]??={value:'',reply:null,manual:null,tag:''},coin=()=>composerCoin(draft());
function toast(t){clearTimeout(timer);$('output').textContent=t;$('output').className='show';timer=setTimeout(()=>$('output').className='',2450)}
const pageHead=(t,extra='')=>`<div class="top">${B('back',I('ChevronLeft')+t,'back')}${flex}${extra}</div>`;
function roomRecap(){
  const count=unreads.size
  return count?B('recap',count>99?'99+':String(count),'badge','未读回顾 · '+count+' 条'):''
}
function head(){
  const tabs=[['chat','聊天','MessageCircleMore'],['coins','按币观看','CircleDollarSign'],['ranks','排行榜','Trophy']]
  const nav=tabs.map(([p,label,icon])=>
    '<button type="button" data-do="tab:'+p+'" class="'+active(place===p)+'" aria-pressed="'+(place===p)+'" aria-label="'+label+'">'+I(icon,16)+'</button>'
  ).join('')
  const title=B('groups','<i class="circleLive '+(live?'':'lost')+'"></i><span class="roomLabel">'+esc(roomName)+'</span>'+I('ChevronDown',13),'title','群组资料 · '+esc(roomName)+(live?'':' · 正在重连'))
  const members='<span class="pill" title="'+roomMembers.length+' 人">'+roomMembers.length+'</span>'
  const action=(op,icon,label)=>'<button type="button" class="icon" data-do="'+op+'" aria-label="'+label+'">'+I(icon,16)+'</button>'
  const actions=action('search','Search',place==='coins'?'搜索币名或合约':'搜索消息、成员、合约')+action('more','Ellipsis','更多')
  return '<div class="top roomHead">'+title+members+roomRecap()+
    '<div class="tabs" role="group" aria-label="群组导航">'+nav+'</div><div class="roomActions">'+actions+'</div></div>'
}
