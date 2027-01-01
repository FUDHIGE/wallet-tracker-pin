// A draft belongs to one conversation, including its explicitly chosen contract.
// Moving text never erases an existing draft at the destination.
let spareDrafts=Object.create(null);
function hasContent(x){return !!(x&&(x.value.trim()||x.wallet||x.cardCA||x.reply!=null||x.tag))}
function pendingAt(key){return spareDrafts[key]?.length||0}
function restoreAt(key){
 const saved=spareDrafts[key]?.shift()
 if(saved){drafts[key]=saved;return true}
 delete drafts[key];return false
}
// Shared cards without a caption need their identity when quoted on their own.
function quotedMessage(m){return m.hidden?'此消息已被群管理隐藏':m.wallet?esc(walletShare.label(m.wallet)+(m.autoShare?'':' · '+m.s)):m.autoShare?tokenPair(m.k)+' · '+esc(m.s):esc(m.s)}
function savedLine(){
 const count=pendingAt(draftKey())
 if(!count)return ''
 return chunk(mut(I('History',13)+' 已暂存 '+count+' 份草稿')+link('draftList','切换草稿'),'between savedDrafts')
}
function holdDraft(key,d){
 if(!hasContent(d))return;
 const copy={...d}
 if(key==='all'&&copy.manual===null&&copy.reply===null)copy.manual=cfg.auto?current:''
 ;(spareDrafts[key]??=[]).unshift(copy)
}
function showDraft(d,key){
 const k=key!=='all'?key:(d.manual??(d.reply!=null?logs[d.reply]?.k||'':(cfg.auto?current:'')));
 return chunk((k?logoSz(k,16)+tokenPair(k):'不带币标')+(d.tag?pill(d.tag):'')+(logs[d.reply]?mut('回复 '+esc(names[logs[d.reply].n])):''),'row draftLabel')+
 chunk((d.wallet?esc(walletShare.label(d.wallet))+' ':'')+esc(d.value)||'（没有文字）','draftExcerpt')
}
function movePrompt(from,to,fromCA=false){
 return chunk(mut('原草稿 · '+(to==='all'?'群聊':'按币讨论'))+showDraft(drafts[to],to),'card')+
 chunk(mut('正在编辑 · '+(from==='all'?'群聊':'按币讨论'))+showDraft(drafts[from],from),'card')+
 '<p class="note">带入后，原草稿会暂存。发送后自动恢复，也可以在输入框里切换。'+(draft().reply!=null?' 移动文字时会解除引用。':'')+'</p>'+
 btn('draftTake:'+to+(fromCA?':ca':''),'带入当前内容，暂存原草稿','primary full')+gap+
 btn('draftStay:'+to,'各自保留，打开原草稿','btn full')
}
function moveComposer(to,choice='',fromCA=false){
 const from=draftKey(),now=draft(),has=hasContent(now),dest=drafts[to]
 if(to!=='all'&&now.wallet&&keys.includes(to)&&net(to)!==now.wallet.chain&&choice!=='stay')return toast('请先移除钱包卡片，再切换到其他链')
 if(!topic()||from===to||!(to==='all'||keys.includes(to)))return;
 if(!choice&&has&&hasContent(dest))return sheet('draftConflict',to,fromCA)
 if(choice!=='stay'){
   if(has){
     holdDraft(to,dest);
     drafts[to]={...now,manual:to==='all'?'':to,reply:null,before:null,switched:false}
     restoreAt(from)
   } else if(!hasContent(dest)){
     drafts[to]={value:'',manual:to==='all'?'':to,reply:null,tag:''}
   }
 }
 if(fromCA&&choice!=='stay'&&drafts[to])bindDraftAddress(drafts[to],to)
 if(to==='all')openTab('chat');else go('thread',to,'push')
 showPicker=false
 composer(true)
 if(choice==='stay')toast('两份草稿已分别保留')
 else if(has&&now.reply!=null)toast('已移动文字，引用已解除')
}
function draftList(){
 const key=draftKey()
 return hint('切换后会保留正在编辑的内容。')+gap+(spareDrafts[key]||[]).map((d,i)=>B('draftOpen:'+i,chunk(showDraft(d,key),'grow')+I('ChevronRight',16),'draftOption card full')).join('')
}
function swapDraft(i){
 const key=draftKey(),chosen=spareDrafts[key]?.splice(i,1)[0];if(!chosen)return;
 holdDraft(key,draft());drafts[key]=chosen;showPicker=false;composer(true)
}
function draftChooser(a,fromCA=false){
 const d=draft()
 if(d.wallet&&a&&net(a)!==d.wallet.chain)return toast('请选择与钱包同链的代币')
 if(topic()&&topic()!==a){
   if(!a)return moveComposer('all')
   return moveComposer(a,'',fromCA)
 }
 // An explicit network selection resolves a multi-chain paste. Keep the
 // card sendable even when removing the CA leaves an empty caption.
 const choosing=fromCA&&ambiguousAddress(d)&&matchesAddress(a,messageAddresses(d.value))
 delete d.cardCA
 if(fromCA)bindDraftAddress(d,a)
 else {addressOptIn.delete(d);delete d.caCoin;delete d.caRemaining}
 if(choosing)d.cardCA=a
 d.switched=false;d.manual=a;showPicker=false
 if(recMode){const op=recMode;recMode='';composer();return act(op)}
 composer(true)
}
function clearDraft(){const restored=restoreAt(draftKey());showPicker=!restored;return restored}
// First mention follows the full contract history, even outside the list filter.
// A first Call comes from the verification results and may be a different user.
function originValues(row){
 const q=row?.base>0?callQuote(row):null
 if(q?.current!=null)planCapCheck(q.expires)
 const ratio=cap=>{
   const value=q?callMultiple(cap,q.base):null
   return value==null?'<strong class="mut">—</strong>':mult(value,q.estimated)
 }
 return '<span class="originCurrent">当前 '+ratio(q?.current)+'</span>'+
   '<span class="originPeak">峰值 '+ratio(q?.peak)+'</span>'
}
// A tick updates only the numbers. Keep focus, the message anchor and any
// draft in the thread. Never derive a basis from today's visible cap.
function refreshOriginValues(changed){
 for(const el of $$('[data-origin]')){
   const m=logs[el.dataset.do.split(':')[1]]
   if(!m||m.k!==el.dataset.originKey||changed&&!changed.has(m.k))continue
   const c=el.dataset.origin==='call'?callOf(m):mentionOf(m)
   const values=el.querySelector('.originValues'),html=originValues(c)
   if(values.innerHTML!==html)values.innerHTML=html
 }
}
function originLinks(k,firstCall,view='thread'){
 const mention=logs[firstByContract.get(k)]
 const details=view==='story',compact=view==='list'
 const links=[]
 let estimated=false
 const add=(m,kind,label,row)=>{
   const call=kind==='call'
   const who=esc(names[m.n])
   const approx=!!row?.estimated
   estimated ||= approx
   const stamp=details?new Date(m.createdAt+28800000).toISOString().slice(0,19).replace('T',' '):esc(postTime(m))
   const base=row?.base>0?(approx?'≈':'')+esc(callValue(row.base)):'—'
   const title=who+' '+label+' · '+stamp+' · 基准市值 '+base+(approx?'（历史估算）':'')
   const cls=(compact?'cmFirst':'traceLink')+(call?' firstCall':'')
   const by='<span class="originActor">'+portrait(m.n)+'<b>'+who+'</b><span>'+label+'</span></span>'
   const op=call?'detail':'context'
   const numbers='<span class="originValues">'+originValues(row)+'</span>'
   const meta=details?'<small class="originBasis"><time>'+stamp+'</time><span>基准市值 '+base+'</span></small>':''
   links.push('<button type="button" class="'+cls+'" data-do="'+op+':'+m.id+'" data-origin="'+kind+
     '" data-origin-key="'+esc(k)+'" data-origin-estimated="'+approx+'" title="'+title+'">'+by+numbers+meta+'</button>')
 }
 const entry=mention&&mentionOf(mention)
 if(mention)add(mention,'mention','首提',entry)
 if(firstCall)add(firstCall,'call',callOf(firstCall)?.provisional?'暂列首 Call':'首 Call',callOf(firstCall))
 if(!links.length)return ''
 if(details){
   const source=estimated?'≈ 按首提附近的历史 K 线与可用供应量估算。':
     !entry?'':entry.base>0?'首提基准取自发帖时的市值快照。':'缺少可信的首提市值，暂不计算首提倍数。'
   links.push('<small class="originNote">'+source+'峰值为发帖后的已记录值。</small>')
 }
 return chunk(links.join(''),compact?'cmOrigins':'traceLinks')
}
function threadTop(k){
 const ms=byKey(k)
 const focusRow=originLinks(k,callByCoin.get(k)?.first)
 const who=new Set(ms.map(m=>m.n)).size
 return pageHead('按币讨论',link('tab:chat','全部聊天')+link('tab:coins','按币列表'))+
 chunk(chunk(B('token:'+k,logo(k),'','查看 '+esc(pairText(k))+' 行情')+
 chunk(chunk(B('token:'+k,tokenPair(k),'mid bold ell','查看 '+esc(pairText(k))+' 行情')+chain(k)+padBadge(k),'row threadName')+
 chunk(addr(k)+capMarkup(k),'row factline'),'grow')+link('story:'+k,'详情'+I('ChevronRight',13)),'row traceHead')+focusRow,'box traceBox')+
 chunk(mut(who+' 人讨论 · '+ms.length+' 条消息')+link('story:'+k,'查看合约 '+I('ChevronRight',12)),'between threadStats')
}

function circleDiscussionCard(k,{m,n,count,selected}){
 const {first,verified,holding}=circleCallStats(k);
 const labelText=esc(pairText(k)+' · '+netLabel(net(k))+' '+short(k));
 const title='查看 '+labelText+' 行情';
 const titleRow=B('token:'+k,tokenPair(k),'cmTitle',title)+chain(k);
 const details=B('story:'+k,capMarkup(k)+I('ChevronRight',12),'cmValue cmDetails','代币详情 · '+labelText);
 const header='<div class="cmTop">'+B('token:'+k,logo(k),'cmSymbol',title)
   +'<div class="cmLine">'+titleRow+'</div>'+details+'</div>'
   +'<div class="cmSecondary">'+addr(k)+padBadge(k)+marketTags(k)+'</div>';
 const leader=originLinks(k,first,'list')
 if(!m){
   const launch=B('thread:'+k,'<span class="discussionLine">'+I('MessageCircleMore',14)+'<b>讨论当前代币</b>'+flex+I('ChevronRight',13)+'</span>','cmOpen','发起 '+labelText+' 讨论')
   return '<article class="coinCard tokenData cmTopic viewingCoin cmCurrent'+cardSkin(k)+'">'+header+(leader?chunk(leader,'cmMeta'):'')+launch+'</article>'
 }
 const data=leader?'<div class="cmMeta">'+leader+'</div>':''
 const total=(icon,label,value)=>'<span class="cmCounts" title="'+label+'" aria-label="'+label+' '+value+'">'+I(icon,13)+'<b>'+value+'</b></span>'
 const speakers=total('MessageCircleMore','所选时间内的讨论人数',count)
 const checks=total('CircleCheck','历史核验通过人数',verified)+total('Wallet','最近一次核验时仍持有的人数',holding)
 const risk=m.tag==='风险提示';
 const subtitle=speakers+(risk?'<span class="cmRisk">风险</span>':'')+'<span class="cmExcerpt"><b>'+esc(names[m.n])+'</b><span class="cmDot"> · </span>'+esc(m.s)+'</span>'+checks+'<time>'+esc(ageStamp(m))+'</time>'+(n?'<span class="newnum">'+n+'</span>':'');
 const jump=B('thread:'+k,'<span class="discussionLine">'+subtitle+'</span>','cmOpen','进入 '+labelText+' 讨论'+(n?' · '+n+' 条未读':'')+' · '+esc(names[m.n]+' '+m.s));
 return '<article class="coinCard tokenData cmTopic'+cardSkin(k)+(selected?' viewingCoin':'')+'">'+header+data+jump+'</article>';
}
function quoteCard(k,info=null,preview=false){
 if(info)return circleDiscussionCard(k,info);
 const cls='coinCard quoteCard sharedQuote'+cardSkin(k);
 const title=esc(pairText(k)+' · '+short(k));
 const quote=preview
  ?'<span class="circleCoin">'+logo(k)+'</span><span class="assetName">'+tokenPair(k)+'</span>'
  :B('token:'+k,logo(k),'circleCoin','打开 '+title+' 行情')+B('token:'+k,tokenPair(k),'assetName','打开 '+title+' 行情');
 const address=preview?'<span class="small">'+esc(short(k))+'</span>':addr(k);
 const head='<div class="quoteHead">'+quote+chain(k)+'<div class="cap">'+capMarkup(k)+'</div></div>';
 const sub='<div class="quoteSub">'+address+padBadge(k)+marketTags(k)+'</div>';
 const actions=preview?'':'<div class="quoteFoot">'+link('discuss:'+k,I('MessageCircleMore',14)+' 讨论')+flex+B('story:'+k,'详情'+I('ChevronRight',13),'small','查看 '+title+' 详情')+'</div>';
 return chunk(head+sub+actions,cls)
}

function message(m,prev){
if(m.hidden)return '<article class="msg gmHidden" id="m'+m.id+'">'+I('EyeOff',14)+'<span>此消息已被群管理隐藏</span><time>'+esc(postTime(m))+'</time></article>'
let {id,n,k,s,t,reply,tag}=m,has=reply!=null?logs[reply]:null,compact=place==='thread',ct=verifiedCall(m),replyNum=(replyCounts.get(id)||0);
const ownerTag=xProfiles[n]?.owner?'<span class="xOwner">群主</span>':groupModeration.badge(n)
const token=k&&!compact&&!m.share&&!ct?chip(k):''
const preview=xPreview.message(m.autoShare?'':s,id)
const text=(tag?'<span class="type">'+tag+' · </span>':'')+preview.html
const stamp=postTime(m)
const when=token&&stamp!==m.t?'<time title="'+esc(stamp)+'"><span>'+esc(ageStamp(m))+' </span>'+esc(m.t)+'</time>':'<time>'+esc(stamp)+'</time>'
const body='<div class="say" data-do="msg:'+id+'">'+text+'</div>'
return `<article class="msg ${compact?'compactMsg':''} ${prev&&prev.n!==n?'speakerChange':''} ${id==highlight?'focus':''}" id="m${id}">${B('member:'+n,portrait(n),'','查看成员 '+esc(names[n]))}<div class="grow"><div class="by">${B('member:'+n,esc(names[n]),'name '+(!n?'green':''),esc(names[n]))+ownerTag}${token}${callBadge(m)}${when}${compact?B('context:'+id,I('MessageSquareText',13)+'上下文','contextLink','回到群聊看上下文'):''}</div>${has?B('locate:'+reply,esc(names[has.n])+'　'+quotedMessage(has),'quote'):''}${body}${preview.cards}

${chatAttachments.render(m,ct)}
<div class="between">${replyNum?link('replies:'+id,replyNum+' 条回复'):''}</div></div><div class="actions">${ic('reply:'+id,'Reply','回复',14)}${ic('msg:'+id,'Ellipsis','消息操作',15)}</div></article>`}
function room(){
let k=topic(),{page:arr,top:earlier,bottom:later}=streamPage(k?byKey(k):timeline),first=arr.find(x=>unreads.has(x.id)),hdr=k?threadTop(k):place==='context'?pageHead('返回'+(past.at(-1)?.place==='thread'?' '+tokenPair(past.at(-1).arg):'上一页'),link('tab:chat','回到全部')):head();
return hdr+`<div id="stream" class="scroll area">${earlier}${!arr.length&&!chatOutbox.html(k)?emptyChat(k):''}${arr.map((m,i)=>(m===first?'<div class="unread">以下是未读消息</div>':'')+message(m,m===first?null:arr[i-1])).join('')}${later||chatOutbox.html(k)}</div><div class="composer"></div>`
}
// A pasted contract identifies a discussion, not a request for wallet verification.
// Keep a chain hint when a GMGN link specifies one. SOL addresses are case-sensitive.
function messageAddresses(text){
 return [...new Set(addressParts(text).map(p=>p.ref))]
}
function addressParts(text){
 const links=chatLinks.links(text)
 const parts=[]
 for(const {kind,chain,address,start,end} of links){
   if(kind==='token'||kind==='wallet')parts.push({ref:formatKey(chain,address),start,end,kind})
 }
 // Never interpret a URL's path, query or fragment as a bare CA. Keep an
 // extra guard for unsupported schemes and URLs rejected by the link parser.
 for(const m of (text||'').matchAll(/(?<![a-z0-9])(?:0x[a-f0-9]{40}|[1-9a-z]{32,44})(?![a-z0-9])/gi)){
   const start=m.index,end=start+m[0].length
   if(links.some(p=>start<p.end&&end>p.start)||/\/\/[^\s<>，。！？；、：（）【】]*$/.test(text.slice(0,start)))continue
   const evm=validAddress('ETH',m[0].toLowerCase())
   if(!evm&&!networks.native(m[0]))continue
   parts.push({ref:'/'+(evm?m[0].toLowerCase():m[0]),start,end,kind:''})
 }
 return parts.sort((a,b)=>a.start-b.start)
}
function matchesAddress(k,refs){
 return !!k&&(refs.includes('/'+full(k))||refs.includes(formatKey(net(k),full(k))))
}
// Resolve against the room-local chain/address index, never by ticker or
// address suffix. Explicit links constrain the lookup to their own chain.
// A bare address needs at most one local Map.get per network, no API fan-out.
function contractMatches(refs){
 const matches=new Set()
 for(const ref of refs){
   const [hint,address]=ref.split('/')
   for(const chain of hint?[hint]:tokenNets){
     if(!supportsDiscussion(chain))continue
     const k=contracts.get(chain+'/'+address)
     if(k)matches.add(k)
   }
 }
 return [...matches]
}
function ambiguousAddress(d,refs=messageAddresses(d.value)){
 return !topic()&&d.reply==null&&!d.wallet&&refs.length===1&&refs[0].startsWith('/0x')&&contractMatches(refs).length>1
}
function textAddress(d,refs=messageAddresses(d.value)){
 return !!d.textRef&&refs.length===1&&refs[0]===d.textRef&&d.manual===''
}
function selectedCard(d){
 return !!(d.cardCA&&d.cardCA===d.caCoin&&d.manual===d.cardCA&&!d.wallet&&d.reply==null&&!topic())
}
// A single known CA can be sent directly from the suggestion. A ticker
// search, wallet URL or ambiguous network still requires an explicit choice.
function directCardKey(d,choices){
 if(!showPicker||topic()||d.reply!=null||d.wallet)return ''
 const parts=addressParts(d.value)
 if(!parts.length||parts.some(p=>p.kind==='wallet'))return ''
 const refs=parts.map(p=>p.ref)
 const matches=choices||contractMatches(refs)
 return matches.length===1&&refs.every(ref=>matchesAddress(matches[0],[ref]))?matches[0]:''
}
// Consume only the confirmed selection, never a suggestion, repaint or cancelled move.
function bindDraftAddress(d,k){
 addressOptIn.delete(d)
 delete d.textCA;delete d.textRef
 d.caCoin=k
 delete d.caRemaining
 consumeReferences(d,p=>matchesAddress(k,[p.ref]))
}
function consumeReferences(d,accept,wallet=false){
 let text=d.value
 for(const p of addressParts(text).reverse()){
   if(!accept(p))continue
   const {start,end}=p
   let left=text.slice(0,start),right=text.slice(end)
   // A separator between two links is not a caption on its own.
   if(!right.trim()&&/[，；、]$/.test(left)&&chatLinks.links(left).at(-1)?.end===left.length-1)left=left.slice(0,-1)
   left=left.replace(wallet?/(?<!\S)(?:wallet|钱包(?:地址)?)[ \t]*[:：][ \t]*$/i:/(?<!\S)ca[ \t]*[:：][ \t]*$/i,'')
   const first=/(?:^|\n)[ \t]*$/.test(left),last=/^[ \t]*(?:\n|$)/.test(right)
   if(first||last){
     left=left.replace(/[ \t]+$/,'')
     right=right.replace(/^[ \t]+/,'')
     if(first&&last){
       if(right)right=right.slice(1)
       else left=left.replace(/\n$/,'')
     }
   }else if(/[ \t]$/.test(left))right=right.replace(/^[ \t]+/,'')
   text=left+right
 }
 if(text===d.value)return
 d.value=text.trim()?text:''
 const rest=messageAddresses(text)
 if(rest.length)d.caRemaining=rest
}
function onlyRemainingAddresses(d,k,refs){
 return d.manual===k&&d.caCoin===k&&refs.every(ref=>d.caRemaining?.includes(ref))
}
function composerCoin(d){
 if(topic())return topic()
 if(d.reply!=null)return d.manual??(logs[d.reply]?.k||'')
 const k=d.manual??(cfg.auto?current:'')
 if(d.wallet)return k
 const refs=messageAddresses(d.value)
 // References the user deliberately left as part of a caption must not
 // take over the contract they selected.
 if(!refs.length||onlyRemainingAddresses(d,k,refs))return k
 if(ambiguousAddress(d,refs)||textAddress(d,refs))return ''
 const direct=directCardKey(d)
 if(direct)return direct===d.textCA?'':direct
 // Never tag an unfamiliar address with an unrelated open GMGN page.
 if(!k)return ''
 return matchesAddress(k,refs)&&(refs.length===1||d.manual===k)?k:''
}
// An explicit override is valid only in this live draft for this exact selection.
// Restoring a draft must not silently restore permission to verify a pasted CA.
let addressOptIn=new WeakMap()
function addressIntent(k,d){
 if(!k)return ''
 const refs=messageAddresses(d.value)
 return (refs.length||d.caCoin===k)?k+'|'+refs.join('|'):''
}
// Only a deliberate click changes the default. Draft restoration and automatic
// CA protection must never opt the account in or out of wallet verification.
const discussionPreferenceKey=()=>storageKey()+'.discussionOnly.v1'
// A local backup only targets the active membership in this extension frame.
window.currentDiscussionPreferenceKey=()=>ready&&activeId&&can()?discussionPreferenceKey():''
const temporaryDiscussionPrefs=new Map()
function prefersDiscussion(){
 const key=discussionPreferenceKey()
 if(temporaryDiscussionPrefs.has(key))return temporaryDiscussionPrefs.get(key)
 try{return localStorage.getItem(key)==='1'}catch{return true}
}
function discussionOnly(k,d=draft(),preferred=prefersDiscussion()){
 const ca=addressIntent(k,d)
 return preferred||!!d.discussOnly||!!ca&&addressOptIn.get(d)!==ca
}
function toggleDiscussion(k,d){
 const only=!discussionOnly(k,d),ca=addressIntent(k,d),key=discussionPreferenceKey()
 delete d.discussOnly // beta.38 saved this on individual drafts.
 if(only)addressOptIn=new WeakMap()
 else if(ca)addressOptIn.set(d,ca)
 else addressOptIn.delete(d)
 try{
   if(only)localStorage.setItem(key,'1')
   else localStorage.removeItem(key)
   temporaryDiscussionPrefs.delete(key)
 }catch{
   temporaryDiscussionPrefs.set(key,only)
   toast('无法保存偏好，本次选择仅在当前窗口生效')
 }
}
window.addEventListener('storage',e=>{
 if(!ready||!activeId||!can()||e.key!==discussionPreferenceKey())return
 temporaryDiscussionPrefs.delete(e.key)
 if(e.newValue==='1')addressOptIn=new WeakMap()
 if(isRoom()&&!memberView)refreshIntent()
})
function tokenTools(){
 const d=draft(),k=coin()
 if(k)return chip(k,true)
 return B('choose','选择代币'+I('ChevronDown',12),'link chooseToken')
}
function switchHint(){
 const d=draft(),k=coin()
 if(d.wallet||walletShare.suggesting(d))return ''
 if(topic()||d.reply!=null||!current||k===current)return ''
 if(ambiguousAddress(d)&&!textAddress(d))return ''
 if(!k&&messageAddresses(d.value).length)return chunk(mut('未关联代币 · 仅发送文字'),'pageSwitch')
 const text=k?(d.value?'草稿仍带 ':'已选 ')+tokenPair(k):'未关联代币'
 return chunk(mut(text)+link('use:'+current,'用当前页 · '+tokenPair(current)),'between pageSwitch')
}
function callIntent(k){
 if(!canAutoCall(k))return ''
 const preferred=prefersDiscussion(),only=discussionOnly(k,draft(),preferred)
 const once=only&&!preferred
 const hint=once?'本条默认不核验，取消勾选可以核验本条':'本机记住你在本群的选择，取消勾选可恢复自动核验。粘贴合约仍默认只讨论。'
 return '<div class="callIntent"><span>'+(only?'保留币标，不查钱包':'实盘 Call · '+(session.minBuyUsd>0?'满 '+session.minBuyUsd+'U':'买入')+' 且持有')+'</span>'+
   '<button type="button" data-do="discussOnly" aria-pressed="'+only+'" title="'+hint+'">'+check(only)+(once?'本条只讨论':'默认只讨论')+'</button></div>'
}
function sendCaption(k,share=false){
 if(!share&&walletShare.readyToSend(draft()))return '发送钱包'+I('Send',13)
 if(draft().wallet)return '发送'+I('Send',13)
 if(canAutoCall(k)&&!discussionOnly(k))return '发送并核验'
 return (share?'确认发送 ':'发送')+I('Send',13)
}
function refreshIntent(){
 const k=coin()
 const slot=$('.composer .intentSlot'),button=$('.tools [data-do="send"]')
 if(slot)slot.innerHTML=callIntent(k)
 if(button&&!sending)button.innerHTML=sendCaption(k)
 if(menu==='previewShare'){
   const preview=$('#overlay .intentSlot')
   if(preview)preview.innerHTML=callIntent(modalArg)
   const submit=$('#overlay [data-do^="shareOK:"]')
   if(submit)submit.innerHTML=sendCaption(modalArg,true)
 }
}
function updateComposerToken(){
 const slot=$('.composer .tokenSlot')
 if(!slot||!isRoom())return
 slot.dataset.coin=coin()
 slot.innerHTML=tokenTools()
 refreshIntent()
 const callSlot=$('.composer .quickCallSlot'),notice=$('.composer .callNoticeSlot')
 if(callSlot)callSlot.innerHTML=quickCallButton(coin())
 if(notice)notice.innerHTML=callNotice()
 const hint=$('.composer .switchHint')
 if(hint)hint.innerHTML=switchHint()
 const input=$('#draft')
 if(input)input.placeholder=draftPlaceholder(draft(),coin())
}
function draftPlaceholder(d,k){
 return d.wallet?'补充说明（可选）':selectedCard(d)?'发送代币卡片，可补充说明':k?'发消息…':'聊点什么…'
}
function composer(focus=false){
let d=draft(),k=coin(),f=$('.composer');if(!f)return;
if(window.moderationState?.muted()){f.innerHTML=window.moderationState.composer();return}
let h=d.reply!=null?chunk((logs[d.reply]?B('locate:'+d.reply,'回复 '+esc(names[logs[d.reply].n])+'　'+quotedMessage(logs[d.reply]),'quote'):mut('正在查找引用原文…'))+ic('unreply','X','取消回复',14),'row'):'';
f.innerHTML=`<div class="callNoticeSlot">${callNotice()}</div><div class="write">${savedLine()}${h}<div class="xSlot"></div><div class="walletSlot"></div><div class="switchHint">${switchHint()}</div>${d.tag?B('tag:',d.tag+I('X',12),'badge'):''}<div class="intentSlot">${callIntent(k)}</div><textarea id="draft" aria-label="聊天消息" placeholder="${draftPlaceholder(d,k)}" rows="2" maxlength="1200">${esc(d.value)}</textarea><div class="tools">${ic('plus','Plus',supportsAutoCall()?'更多':'更多 · 实盘 Call',18)}${ic('mention','AtSign','提及成员',15)}<span class="tokenSlot" data-coin="${k}">${tokenTools()}</span>${flex}<span class="quickCallSlot">${quickCallButton(k)}</span>${btn('send',sendCaption(k),'primary',sending||(!d.wallet&&!selectedCard(d)&&!d.value.trim()))}</div></div>`;
if(focus){$('#draft').focus();$('#draft').selectionStart=$('#draft').selectionEnd=d.value.length}growInput()
}
let atButton=null;
function cancelAt(){
let el=$('#draft');
if(el&&atButton?.el===el&&atButton.inserted===el.value){
el.value=atButton.before;draft().value=el.value;el.setSelectionRange(atButton.pos,atButton.pos);growInput()
}
atButton=null;dismissAt()
}
function dismissAt(){$('#mentionList')?.remove();$('#draft')?.removeAttribute('aria-controls')}
function currentAt(){
const el=$('#draft');if(!el)return null;
const prefix=el.value.slice(0,el.selectionStart),m=prefix.match(/(?:^|[^A-Za-z0-9_@])@([^\s@，。？！,!?]*)$/u);
return m?{from:prefix.lastIndexOf('@'),to:el.selectionEnd,q:m[1].toLowerCase()}:null
}
function toggleAt(){
const el=$('#draft');if(!el)return;
el.focus();if($('#mentionList'))return cancelAt();
if(!currentAt()){
const start=el.selectionStart,sp=/[a-zA-Z0-9_@]$/.test(el.value.slice(0,start))?' ':'';
if(el.value.length+sp.length+1>el.maxLength)return toast('消息已达到长度上限');
const before=el.value;el.setRangeText(sp+'@',start,el.selectionEnd,'end');atButton={el,before,pos:start,inserted:el.value};draft().value=el.value;growInput()
}
atOptions()
}
function atOptions(){
dismissAt();const at=currentAt(),el=$('#draft');if(!at||!el||menu)return;
const list=names.map((x,i)=>i).filter(i=>i&&roomMembers.some(u=>u.id===memberIds[i])&&(names[i]+' '+handles[i]).toLowerCase().includes(at.q));
const rows=list.map((i,j)=>B('at:'+i,portrait(i)+'<b class="ell">'+esc(names[i])+'</b>'+memberLabel(i,false)+flex,'memberOpt'+(j?'':' pointed'))).join('');
el.setAttribute('aria-controls','mentionList');
const stream=$('#stream'),pinned=stream&&stream.scrollHeight-stream.scrollTop-stream.clientHeight<8;
$('.composer').insertAdjacentHTML('afterbegin',`<div id="mentionList" role="group" aria-label="提及成员"><div class="atTop">提及成员 · ${list.length}${flex}${mut('↑ ↓ 选择　↵ 确定')}</div><div class="atScroll">${rows||'<div class="atEmpty">没有匹配的成员</div>'}</div></div>`)
if(pinned)stream.scrollTop=stream.scrollHeight;
}
function insertAt(i){
let el=$('#draft'),at=currentAt();if(!el||!at||!names[i])return;
const mention=xProfiles[i]?.handle||names[i]
if(el.value.length-(at.to-at.from)+mention.length+2>el.maxLength)return toast('消息已达到长度上限');
atButton=null;el.setRangeText('@'+mention+' ',at.from,at.to,'end');draft().value=el.value;dismissAt();growInput();el.focus()
}
document.addEventListener('pointerdown',e=>{if($('#mentionList')&&!e.target.closest('#mentionList,#draft,[data-do="mention"]'))cancelAt()})
document.addEventListener('mousedown',e=>{if(e.target.closest('#mentionList button'))e.preventDefault()})
document.addEventListener('compositionend',e=>{if(e.target.id==='draft')atOptions()})
document.addEventListener('click',e=>{if(e.target.id==='draft')atOptions()})
document.addEventListener('keyup',e=>{if(e.target.id==='draft'&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key))atOptions()})

function growInput(){if(window.moderationState?.muted())return;let el=$('#draft');if(!el)return;el.style.height='auto';el.style.height=Math.min(88,Math.max(44,el.scrollHeight))+'px';$('[data-do="send"]').disabled=sending||(!draft().wallet&&!selectedCard(draft())&&!el.value.trim());$('.picker')?.remove();
const quick=$('.tools .quickCall');if(quick)quick.disabled=sending||(!quick.classList.contains('bindCall')&&(!session.marketReady||!el.value.trim()));
const d=draft(),refs=messageAddresses(el.value)
if(d.textRef&&!textAddress(d,refs))delete d.textRef
if(d.cardCA&&(refs.length||d.manual!==d.cardCA||d.wallet))delete d.cardCA
if(d.textCA&&(!keys.includes(d.textCA)||!matchesAddress(d.textCA,refs)))delete d.textCA
if(d.caRemaining)d.caRemaining=d.caRemaining.filter(ref=>refs.includes(ref))
const k=coin()
if(addressOptIn.has(d)&&addressOptIn.get(d)!==addressIntent(k,d))addressOptIn.delete(d)
const hasCA=String(!!refs.length)
if($('.composer .tokenSlot')?.dataset.coin!==k||(!k&&el.dataset.hasCA!==hasCA&&current))updateComposerToken()
else if(canAutoCall(k)&&$('.composer [data-do="discussOnly"]')?.getAttribute('aria-pressed')!==String(discussionOnly(k,d)))refreshIntent()
el.dataset.hasCA=hasCA
xPreview.compose(d)
const hadWallet=!!$('.composer .wsReady'),handled=walletShare.compose(d)
if(hadWallet&&!$('.composer .wsReady'))refreshIntent()
if(handled||textAddress(d,refs))return
const match=el.value.match(/(?:^|\s)\$([^\s$]*)$/)
if((match||refs.length)&&showPicker&&!topic()&&d.reply==null){
if(refs.length&&onlyRemainingAddresses(d,k,refs))return
const result=refs.length?contractMatches(refs):keys.filter(key=>tokenMatch(key,match[1]));
if(!result.length)return
const direct=refs.length?directCardKey(d,result):''
const ambiguous=ambiguousAddress(d,refs)
const header=chunk(mut(ambiguous?'同一地址有多个网络，请选择':!direct?'选择要关联的合约':d.textCA===direct?'已选仅发送文字':'发送时分享代币卡片')+ic('hidePick','X','关闭'),'between')
const rows=(ambiguous?result:result.slice(0,4)).map(k=>row('use:'+k,logoSz(k,18)+' '+tokenPair(k),'',mut(netLabel(net(k))+' · '+short(k)))).join('')
const actions=refs.length?chunk(walletShare.alternative(d)+B('untag','仅发送文字','link','仅发送文字，不关联代币'),'caChoices'):link('untag','仅发送文字，不关联代币')
$('.composer').insertAdjacentHTML('afterbegin','<div class="picker"'+(direct?' data-card-key="'+esc(direct)+'"':'')+'>'+header+rows+actions+'</div>')
}}
function tokenMatch(k,raw){
 const q=raw.trim()
 if(!q)return true
 if(networks.native(q))return net(k)===networks.native(q)&&full(k)===q
 return [pairText(k),whole(k),net(k),netLabel(net(k)),networks.title(net(k)),keyPad(k),keyPad(k).replace('.',''),full(k),short(k)].join(' ').toLowerCase().includes(q.toLowerCase().replace(/^x[ -]layer$/,'xlayer'))
}
function coinCards(){
const match=k=>(!coinChain||net(k)===coinChain)&&(!coinPads.size||coinPads.has(keyPad(k)))&&(!search||tokenMatch(k,search));
// One pass over the loaded history, even when every post has a different contract.
const board=new Map()
for(const entry of timeline){
 if(!entry.k||!inWindow(entry))continue
 if(!board.has(entry.k))board.set(entry.k,{speakers:new Set(),unread:0})
 const group=board.get(entry.k)
 group.speakers.add(entry.n)
 if(unreads.has(entry.id))group.unread++
 group.last=entry
}
const source=[...board.keys()].filter(match),unseen=k=>board.get(k).unread
const list=source.filter(k=>!justUnread||unseen(k)),speakers=k=>board.get(k).speakers.size,last=k=>board.get(k).last
list.sort((a,b)=>(sortBy==='讨论人数'?speakers(b)-speakers(a):0)||last(b).id-last(a).id)
let selection=coinPads.size===2?'双平台':coinPads.size?[...coinPads][0]:netLabel(coinChain),unreadTokens=source.filter(unseen).length;
const toolbar=chunk(B('unread:all','全部 '+source.length,'mini '+active(!justUnread))+B('unread:only','未读 '+unreadTokens,'mini '+active(justUnread))+flex+B('scopes',I('SlidersHorizontal',13)+timeLabel(coinHours)+(selection?' · '+selection:''),'mini filterTime '+active(!!selection||coinHours!==24),'讨论范围 · '+periodText(coinHours)+' · 筛选链和平台')+B('sort',sortBy+I('ChevronDown',11),'mini','排序方式'),'filters coinFilters');
if(!source.length&&!search&&!coinChain&&!coinPads.size&&coinHours===24&&!justUnread&&!timeline.some(m=>m.k))return firstTopics(toolbar);
const showPage=!search&&!coinChain&&!coinPads.size&&!justUnread
if(showPage&&list.includes(current))list.unshift(...list.splice(list.indexOf(current),1))
return head()+toolbar+(search?B('clearsearch','搜索　'+esc(search)+I('X',12),'badge ell'):'')+scroll((showPage&&!list.includes(current)?launchTopic():'')+(list.map(k=>{
let m=last(k),n=unseen(k),selected=k===current;
return quoteCard(k,{m,n,selected,count:speakers(k)})
}).join('')||hint('此范围内没有匹配的讨论。'+link('clearcoins','清空筛选'))))}
function recapPage(){let list=recap.slice(reviewPage*50,reviewPage*50+50).map(id=>logs[id]),group=[...new Set(list.map(m=>m.k))];
return pageHead('未读回顾',mut(recap.length+' 条'))+scroll(hint('按合约整理这次离开期间的消息。点任意一条，回到群聊原文。')+gap+group.map(k=>{let arr=list.filter(x=>x.k===k);return chunk(`<div class="row" style="--size:24px">${k?logo(k)+B('thread:'+k,tokenPair(k),'bold')+chain(k):'<b>其他聊天</b>'}${flex}${pill(arr.length+' 条')}</div>${arr.map(m=>row('locate:'+m.id,`<span class="mut">${esc(names[m.n])}</span>　${m.tag||m.source?'<span class="gold">'+(m.tag||'来源')+' · </span>':''}${esc(m.s)}`,'',mut(postTime(m)))).join('')}`,'card')}).join('')+pageControls('reviewPage',reviewPage,recap.length>(reviewPage+1)*50))+bottom(btn('locate:'+recap[0],'从头读起','btn')+btn('readAll','标记这 '+recap.length+' 条已读','primary wide'))}

// Pending messages belong to this document only. A POST receipt does not mean
// we have the messages that preceded it. Only the ordered history feed can
// advance cursor, update unread counters, index text or publish Call badges.
const chatOutbox=(()=>{
  const rows=new Map()
  let lane=Promise.resolve()
  function row(item){
    const {payload:p,k}=item
    const n=memberIds.indexOf(item.user)
    const tag=p.tag?'<span class="type">'+esc(p.tag)+' · </span>':''
    const text=p.text?'<div class="say">'+tag+esc(p.text)+'</div>':''
    const ref=p.replyTo!=null&&logs[p.replyTo]
    const quote=ref?'<div class="quote">'+esc(names[ref.n])+'　'+quotedMessage(ref)+'</div>':''
    const label=p.wallet?walletShare.label(p.wallet):p.coin?.symbol
    const token=k&&!(p.share&&!p.wallet)?tokenPair(k):''
    const preview=p.wallet||p.share&&!k?'<div class="outgoingCard">'+esc(label||'')+'</div>':
      p.share&&k?quoteCard(k,null,true):''
    const owner=xProfiles[n]?.owner?'<span class="xOwner">群主</span>':groupModeration.badge(n)
    return '<article class="msg outgoing" data-outgoing="'+esc(item.id)+'">'+portrait(n)+
      '<div class="grow"><div class="by"><span class="name green">'+esc(names[n])+'</span>'+owner+token+
      '<time>'+esc(toTime(item.ack?.createdAt||item.at))+'</time></div>'+quote+text+preview+
      '<span class="sendProgress"'+(item.ack?' hidden':'')+'>发送中…</span></div></article>'
  }
  function html(k){
    let result=''
    for(const item of rows.values())if(!item.delivered&&(!k||k===item.k))result+=row(item)
    return result
  }
  function begin(payload,id,k,detach=true){
    const key=draftKey(),d=drafts[key]
    const item={payload,id,k,key,user:activeId,at:Date.now(),scope:historyState}
    item.usageMarker=globalThis.WtpUsage?.marker?.()
    item.usageCall=!detach||!!payload.autoCall
    if(item.usageCall)globalThis.WtpUsage?.record('call_try')
    rows.set(id,item)
    if(detach&&d&&!menu&&isRoom()&&!memberView){
      item.submitted=d
      // The submitted draft stays recoverable until the server confirms it.
      const free=key==='all'&&!d.wallet&&!d.switched&&(d.reply==null?d.manual:d.before)===''
      drafts[key]={value:'',reply:null,tag:'',manual:free?'':null}
      item.detached=true
      showPicker=true
      sending=false
    }
    if(!isRoom()||memberView||menu)return item
    const sc=$('#stream')
    if(!sc)return item
    const oldPage=streamAnchor||!timeline.length
    streamAnchor=0;highlight=-1
    if(oldPage)render(1e9)
    else{
      if(item.detached){
        const input=$('#draft')
        // Keep the same textarea and its input method for consecutive messages.
        // Rebuild the tools when removing an attachment, reply or changed coin.
        if(input&&input===document.activeElement&&!d.wallet&&!d.tag&&!d.switched&&d.reply==null&&
            !payload.wallet&&!payload.share&&!d.cardCA&&coin()===k){
          input.value=''
          updateComposerToken()
          growInput()
        }else composer(true)
      }
      sc.insertAdjacentHTML('beforeend',row(item))
      sc.scrollTop=sc.scrollHeight
    }
    if(item.detached)$('#draft')?.focus({preventScroll:true})
    return item
  }
  function protect(items,queue,pin){
    // Include in-flight drafts in the normal saved draft, without exposing
    // them to a second Send click or overwriting a newer message being typed.
    for(const item of rows.values()){
      if(!item.submitted||item.delivered||item.ack)continue
      const k=item.key, saved=pin(k,item.submitted)
      if(items[k]) (queue[k]??=[]).push(saved)
      else items[k]=saved
    }
  }
  function received(m){
    const item=rows.get(m.clientId)
    if(!item||item.user!==m.userId||item.scope!==historyState)return
    item.delivered=m
    rows.delete(item.id)
  }
  function confirm(item,message){
    if(!item||item.scope!==historyState)return
    if(!item.ack&&item.usageMarker&&item.usageMarker===globalThis.WtpUsage?.marker?.()){
      globalThis.WtpUsage?.sent(!!item.payload.share,!!item.payload.wallet,item.usageCall,item.id)
      if(typeof callRows!=='undefined'&&callRows.get(message.id)?.status==='verified')globalThis.WtpUsage?.verified(item.id)
    }
    item.ack=message
    item.submitted=null
    if(indices.has(message.id))rows.delete(item.id)
    const status=$('[data-outgoing="'+CSS.escape(item.id)+'"] .sendProgress')
    if(status)status.hidden=true
    // Only restore a saved draft into a pristine composer.
    if(item.detached&&pendingAt(item.key)&&!hasContent(drafts[item.key])&&drafts[item.key]?.manual==null){
      restoreAt(item.key)
      if(isRoom()&&!memberView&&!menu&&item.key===draftKey()&&!composing)composer(true)
    }
  }
  function fail(item){
    if(!item||item.scope!==historyState)return
    rows.delete(item.id)
    if(!item.submitted||item.delivered)return
    const hasNext=hasContent(drafts[item.key])||composing
    if(hasNext)holdDraft(item.key,item.submitted)
    else drafts[item.key]=item.submitted
    persist()
    if(!memberView&&isRoom()&&item.key===draftKey()){
      if(!menu&&!composing){
        if(hasNext){
          const el=$('#draft'),pos=el?[el.selectionStart,el.selectionEnd]:null
          composer(true)
          if(pos)$('#draft')?.setSelectionRange(...pos)
        }else composer(true)
      }
      schedulePaint()
    }
  }
  function submit(item,request){
    // Preserve ordering when pressing Enter several times before the first
    // reply. Never replay a queued send in a different room or session.
    const next=lane.then(()=>{
      if(!currentHistory(item.scope)||item.user!==activeId)throw Error('群组已切换')
      return request()
    })
    lane=next.catch(()=>{})
    return next
  }
  return {begin,html,protect,received,confirm,fail,submit,reset(){rows.clear();lane=Promise.resolve()}}
})()
