'use strict';
const accountActions=()=> (groupModeration.allowed(session?.me)?row('admin',owner()?'群主管理':'群组管理','KeyRound'):'')+row('account','我的账号与钱包','Wallet')+row('xAccount','X 账号','AtSign',mut(session?.xLogin?.handle?'已绑定 @'+esc(session.xLogin.handle):'绑定'))
const switchRow=(id,t,i)=>row('toggle:'+id,t,i,sw(cfg[id]))
const choiceAction=()=>menu==='switcher'?'market':'use'
function pageChoice(pick){
 if(!insidePanel)return ''
 if(!current){
   const hint=pageStatus==='waiting'?'正在识别当前代币…':pageStatus==='other'?'请在左侧打开 GMGN 代币页':'请选择已打开的 GMGN 代币页'
   return chunk(mut(hint)+B('rescanPage','重新识别','link'),'pageHint between')
 }
 const k=current
 const detail='<span class="pageIdentity"><span class="row">'+tokenPair(k)+chain(k)+'</span>'+mut(short(k))+'</span>'
 return B(pick+':'+k,logoSz(k,26)+detail+'<span class="pageMark">当前页面</span>'+I('ChevronRight',14),'pageToken','当前页面 · '+esc(pairText(k))+' · '+net(k)+' · '+short(k))
}
function coinRows(pick,query=''){
 return keys.filter(k=>k!==current&&supportsDiscussion(net(k))&&tokenMatch(k,query)).map(k=>
   B(pick+':'+k,logoSz(k,20)+'<span class="row grow choiceIdentity">'+tokenPair(k)+chain(k)+'</span>'+mut(short(k)),
     'line',esc(pairText(k))+' · '+net(k)+' · '+short(k))).join('')
}
function updateChoices(){
 if(!['choose','switcher'].includes(menu))return
 const pick=choiceAction(),slot=$('#currentChoice'),list=$('#overlay .choices')
 const currentHTML=pageChoice(pick),restHTML=coinRows(pick,$('#pickq')?.value||'')
 if(slot&&slot.innerHTML!==currentHTML)slot.innerHTML=currentHTML
 if(list&&list.innerHTML!==restHTML)list.innerHTML=restHTML
}

const preview=m=>wrap('locate:'+m.id,chunk(portrait(m.n)+'<b class="ell">'+esc(names[m.n])+'</b>'+(m.k?chip(m.k):'')+mut(postTime(m)),'row')+chunk((m.tag?'<small class="gold">'+esc(m.tag)+' · </small>':'')+esc(m.s)+(m.wallet&&!m.autoShare?chunk(esc(walletShare.label(m.wallet)),'small'):'') ,'say'),'box messagePreview')
function story(k){
  const rows=byKey(k)
  return pageHead('代币详情',ic('star:'+k,'Star',stars.has(k)?'取消关注':'关注合约'))+
    scroll(chunk(chunk(B('token:'+k,logo(k)+tokenPair(k),'marketIdentity','查看 '+esc(pairText(k))+' 行情')+chain(k)+padBadge(k),'row assetIdentity')+
    '<p class="small break assetAddress">'+B('copy:'+k,'<span>'+full(k)+'</span>'+I('Copy',13),'','复制合约')+'</p>'+attrs(k)+
    marketDetails(k),'card assetFull')+
    '<h3>最近讨论</h3>'+(rows.slice(-10).reverse().map(preview).join('')||hint('还没有人讨论这份合约。')))+bottom(btn('thread:'+k,'进入 '+tokenPair(k)+' 讨论','primary enterThread'))
}
function launchTopic(){
  if(!current||!keys.includes(current))return ''
  return circleDiscussionCard(current,{selected:true})
}
function firstTopics(toolbar){
  return head()+toolbar+scroll(launchTopic()+
    chunk('<b>还没有代币讨论</b><p>在群聊中关联代币并发言，讨论就会按链和合约显示在这里。</p>'+
    btn('tab:chat','进入群聊','primary full'),'card startCard'))
}
function emptyChat(k){
  return chunk(I('MessageCircleMore',22)+'<h3>'+(k?'聊聊 '+tokenPair(k):'欢迎来到'+esc(roomName))+'</h3>'+
   '<p>'+(k?'发言会同时出现在群聊和这份合约的讨论里。':'点输入框内的币标可以切换合约，点 × 可发送不带币标的消息。')+'</p>','emptyChat')
}
function body(){
  if(isRoom())return room()
  if(place==='coins')return coinCards()
  if(place==='story')return story(arg)
  if(place==='wallet')return walletShare.detail(+arg)
  if(place==='recap')return recapPage()
  if(place==='ranks')return rankings()
  if(place==='detail')return callDetail(+arg)
  if(place==='mine')return myCalls()
  if(place==='favorites')return favorites()
  if(place==='settings'||place==='prefs')return pageHead(esc(roomName),pill(session.marketReady?'行情已配置':session.marketAuthFailed?'行情授权失败':'行情未配置'))+
   scroll(chunk(accountActions()+row('members','群内成员','Users',mut(roomMembers.length+' 人'))+row('go:favorites','收藏成员','BellRing',mut(follows.size+' 人'+bellInfo()))+row('go:mine','我的实盘 Call','Flag')+row('saved','收藏消息','Bookmark',mut(saved.size+' 条'))+row('following','关注的发言','Star'),'card')+
    '<h3>本机偏好</h3>'+chunk(row('theme','显示模式','Sun',mut(theme?'猫宁':'古耐'))+switchRow('sound','新消息提示音','Volume2')+switchRow('auto','聊天跟随当前币','Coins'),'card')+historySettings()+
    gap+hint('草稿和收藏仅保存在此浏览器。聊天记录和已读状态按账号同步。首提榜记录首次讨论，实盘榜只计核验通过的首 Call。')+row('logout','退出登录','LogOut'))
if(place==='find')return pageHead('搜索群内消息')+chunk(I('Search')+'<input id="query" placeholder="搜索发言、成员、代币或钱包地址" value="'+esc(query)+'">'+ic('clearquery','X','清空'),'field')+chunk(['全部','实盘 Call','风险提示','已收藏','仅关注'].map(t=>B('filter:'+t,t,'mini '+active(filter===t))).join(''),'filters callSearch')+searchScope()+scroll(chunk(matches(),'results'));
if(place==='replies')return pageHead('查看回复')+scroll(replyPage())+bottom(btn('reply:'+arg,'回复这条消息'));
return coinCards()
}
function scrollPos(){return $('#page .scroll')?.scrollTop||0}
function here(){return {place,arg,y:scrollPos(),highlight,streamAnchor,reviewPage}}
function go(p,a='',mode='',y=null,focus=-1,previous=null){
if(mode==='push')past.push(here());if(mode==='reset')past=[];
if(['chat','coins','ranks'].includes(place))positions[place]=scrollPos();
streamAnchor=previous?.streamAnchor??(p==='context'?+a:0)
reviewPage=previous?.reviewPage??0
place=p;arg=a;highlight=focus;closeMenu();render(y)
}
function back(){if(past.length){let h=past.pop();go(h.place,h.arg,'',h.y,h.highlight,h)}else home()}

function home(){openTab(tab)}
function openTab(p){if(insidePanel&&['chat','coins'].includes(p))postHost('rescan');tab=p;go(p,'','reset',positions[p]??null)}
function render(y=null){
clearTimeout(readTimer);rail();$('#page').innerHTML=body();$('#page [data-do=more]')?.classList.toggle('hasCalls',!!alertCount());let sc=$('#page .scroll');if(isRoom())composer();
if(sc){if(y!=null)sc.scrollTop=y;else if(highlight>=0&&$('#m'+highlight))sc.scrollTop=$('#m'+highlight).offsetTop-sc.offsetTop-sc.clientHeight*.35;else if(isRoom()){let edge=$('.unread');sc.scrollTop=edge?edge.offsetTop-sc.offsetTop-85:sc.scrollHeight}
if(isRoom()){let start=sc.scrollTop;sc.onscroll=()=>{if(Math.abs(sc.scrollTop-start)<1)return;start=sc.scrollTop;clearTimeout(readTimer);readTimer=setTimeout(updateRead,750)};if(place!=='context')readTimer=setTimeout(updateRead,1200)}}
walletShare.hydrate()
if(place==='find'&&y==null)$('#query')?.focus()
}
function refresh(){render(scrollPos())}
function closeMenu(){if(menu==='call'&&isRoom()&&$('.composer')&&!sending)composer();if(menu&&isRoom()){clearTimeout(readTimer);readTimer=setTimeout(updateRead,1200)}menu='';$('#overlay').innerHTML='';$('#page').inert=false}
function sheet(id,a='',fromCA=false){
menu=id;modalArg=a;let title='',html='',k=coin()||current,m=logs[+a],d=draft();
const renderSheet=(t,b)=>{title=t;html=b}
switch(id){
case 'walletOptions':renderSheet('添加强提醒',walletShare.groupRows(+a));break;
case 'walletInput':renderSheet('分享钱包',walletShare.input());break;
case 'draftConflict':renderSheet('目标会话已有草稿',movePrompt(draftKey(),a,fromCA));break;
case 'draftList':renderSheet('已暂存的草稿',draftList());break;

case 'more':renderSheet(esc(roomName),row('groups','群组资料','Users')+accountActions()+row('members','群内成员','Users')+row('go:favorites','收藏成员','BellRing',mut(follows.size+' 人'+bellInfo()))+row('go:mine','我的实盘 Call','Flag')+row('saved','收藏消息','Bookmark')+row('settings','群组设置','Settings')+row('logout','退出登录','LogOut'));break
case 'historyConfirm':renderSheet('清空本机聊天记录？',hint('将关闭本机保存并删除本机聊天副本。群内原文、草稿和收藏不受影响。')+bottom(btn('close','取消','btn')+btn('historyConfirm','清空并关闭')));break
case 'logout':renderSheet('退出当前账号',hint('退出后插件功能和后台提醒将暂停。本机聊天缓存会清除，云端记录和本机草稿保留。')+bottom(btn('close','取消','btn')+btn('exit','确认退出')));break
case 'custom':renderSheet('添加代币',customForm(a));break
case 'switcher':case 'choose':{
 const pick=choiceAction()
 if(insidePanel)postHost('rescan')
 renderSheet('选择代币',
   '<div id="currentChoice">'+pageChoice(pick)+'</div>'+
   chunk(I('Search')+'<input id="pickq" placeholder="搜索币名、链或合约地址">','field')+
   row('custom:'+pick,'添加新合约','Plus')+chunk(coinRows(pick),'choices') + row(id==='switcher'?'market:':'untag',id==='switcher'?'返回行情列表':'不关联代币','X'));break}
case 'call':renderSheet('实盘 Call',callForm(a));break
case 'rules':
 if(place==='ranks'&&rankBoard==='mentions')renderSheet('首提榜规则',mentionRules())
 else renderSheet('实盘 Call 榜规则',callRules())
 break
case 'member':renderSheet('群内成员',memberSheet(+a)+groupModeration.shortcut(+a));break
case 'follow':renderSheet('收藏成员',pickKind(+a));break
case 'pnl':renderSheet('我的盈亏','<div id="myCallPnl">'+hint('正在核算本轮成交…')+'</div>');break
case 'members':renderSheet('群内成员 · '+roomMembers.length,roomMembers.map(u=>row('member:'+memberIds.indexOf(u.id),portrait(memberIds.indexOf(u.id))+'　'+esc(u.name)+(u.isAdmin?' '+groupModeration.tag:''),'',memberLabel(memberIds.indexOf(u.id),false))).join(''));break
case 'plus':renderSheet('发送到'+esc(roomName),(d.wallet||supportsAutoCall()||coin()&&!supportsCallToken(coin())?'':row('makeCall','实盘 Call','Flag',mut('发送并核验 ›')))+row('choose','选择代币','Coins')+(d.wallet?row('wsRemove','移除钱包卡片','X'):row('wsForm','分享钱包','Wallet')+row('share','分享代币卡片','MessageSquareText',mut('预览 ›')))+row('tag:补来源','补来源','Link2')+row('tag:风险提示','风险提示','TriangleAlert'));break;
case 'previewShare':{
 const desc=d.value.trim(),reply=!logs[d.reply]?'':chunk('回复 '+esc(names[logs[d.reply].n])+' · '+quotedMessage(logs[d.reply]),'small ell');
 renderSheet('预览代币卡片',chunk(I('MessageCircleMore',15)+' '+esc(roomName)+flex+link('sharePick','更换代币'),'row recipient')+
 reply+(desc||d.tag?chunk((d.tag?'<span class="type">'+esc(d.tag)+' · </span>':'')+esc(desc),'sendCaption'):'')+
 '<div class="sendSnapshot">'+quoteCard(a,null,true)+'</div>'+
 chunk(callIntent(a),'intentSlot')+
 chunk(btn('close','取消','btn')+btn('shareOK:'+a,sendCaption(a,true),'primary'),'shareActions'));break}

case 'msg':renderSheet(names[m.n]+' · '+m.t,hint(quotedMessage(m))+(shownCall(m)?row('detail:'+a,'查看核验详情','Flag'):'')+(window.moderationState?.muted()?'':row('reply:'+a,'引用回复','Reply'))+row('copymsg:'+a,'复制文字','Copy')+row('save:'+a,saved.has(m.id)?'取消收藏':'收藏消息','Bookmark')+(m.k?row('story:'+m.k,'代币档案','Coins'):'')+groupModeration.shortcut(m.n,m));break;

case 'scopes':{
let f=editingFilter;
const opt=(op,t,cls,on,c=false)=>B(op,(c?check(on):'')+t,'toneBtn '+cls+' '+active(on)).replace('<button ','<button aria-pressed="'+!!on+'" ');
renderSheet('筛选代币', '<h3>讨论时间</h3>'+chunk([1,24,168,0].map(h=>opt('picktime:'+h,h===0?'全部':h===168?'7 天':h+' 小时','any',h===f.hours)).join(''),'scopebar')+mut('只显示这段时间内有相关讨论的代币。')+'<h3>按链</h3>'+chunk(opt('chainpick:','全部链','any',!f.chain)+tokenNets.filter(supportsDiscussion).map(c=>opt('chainpick:'+c,netLabel(c),c.toLowerCase(),f.chain===c).replace('<button ','<button title="'+networks.title(c)+'" ')).join(''),'scopebar networks')+'<h3>BSC 发射平台　'+mut('可多选')+'</h3>'+chunk(['Four.meme','Flap'].map((p,i)=>opt('padpick:'+p,p,i?'flap':'four',f.pads.has(p),true)).join(''),'scopebar')+mut('任一勾选平台均可显示。都不勾选时不限平台。')+gap+bottom(btn('resetfilter','重置','btn')+btn('applyfilter','应用筛选','primary wide')));break}
case 'sort':renderSheet('按币排序',['最新发言','讨论人数'].map(t=>row('order:'+t,t,t==='讨论人数'?'Users':'Clock',t===sortBy?I('Check'):'')).join(''));break;
case 'coinsearch':renderSheet('搜索代币',chunk(I('Search')+'<input id="findcoin" placeholder="币名或合约地址" value="'+esc(search)+'">','field')+gap+btn('searchCoin','查看讨论','primary full'));break;
case 'rankmode':renderSheet('榜单排序',['当前','峰值'].map(t=>row('rank:'+t,t+'倍数','TrendingUp',rankMode===t?I('Check'):'')).join(''));break;

default:return}
$('#page').inert=true;$('#overlay').innerHTML=`<div class="sheet" role="dialog" tabindex="-1" aria-modal="true" aria-label="${esc(title)}"><div class="top"><b class="mid">${esc(title)}</b>${flex}${ic('close','X','关闭')}</div>${html}</div>`;
if(id==='previewShare')$('.sheet').focus({preventScroll:true});else $('#pickq,#findcoin,#calltext')?.focus()
}

function act(action,mode='auto'){
 $('output').className=''
 let [op,a='',b='']=action.split(':'),n=+a,prev=menu
 if(op==='rescanPage'){
   pageStatus='waiting';updateChoices();postHost('rescan')
   return
 }
 if(op==='groups')return sending?toast('正在发送，请稍后查看群组资料'):openGroups()
 if(op==='theme')return changeTheme()
 if(op==='sync'){sync();return toast(live?'已连接群组服务':'正在重新连接')}
 if(op==='retry')return boot()
 if(op==='info')return toast(circleMarketStatus())
 if(menu==='call'&&sending)return
 if(!ready||!can()||memberView){
   if(op==='backToRoom'&&can())return closeMembers()
   return
 }
 let d=draft()
 if(op.startsWith('ws'))return walletShare.action(op,a,b)
 if(d.wallet&&['verifyCall','quickCall','makeCall','share','shareOK','sharePick'].includes(op))return toast('请先移除钱包卡片')
 if(op.startsWith('history'))return historyAction(op,n)
 if(op==='discussOnly'){
   if(sending||!isRoom())return
   toggleDiscussion(coin(),d)
   refreshIntent()
   if(!menu)$('#draft')?.focus({preventScroll:true})
   else $('#overlay [data-do=discussOnly]')?.focus({preventScroll:true})
   return
 }
 if(op==='bindCall'){
   if(sending||!coin()||!supportsCallToken(coin())||type(coin())!==a||d.wallet)return
   positions[place]=scrollPos()
   closeMenu()
   return showMembers('account',{wallet:a})
 }
 if(op==='callMode')return chooseCallMode(a)
 if(op==='dismissAutoCall')return dismissAutoCall()
 if(op==='verifyCall'||op==='quickCall'||op==='favkind')return socialAction(op,n,a)
 if(['makeCall','rules','detail','retryCall','pnl','hidealert','follow','setkind','unsetkind','personbell','readAlerts'].includes(op))return socialAction(op,n,b)
 if(op==='go'&&a==='favorites')closeCallAlert()
 if((op==='custom'||op==='confirmCustom')&&!['use','market'].includes(a))return
 if(op==='confirmCustom')return submitCustom(a)
 if(op==='custom'){const value=$('#pickq')?.value||'';sheet(op,a);const field=$('#tokenAddress');if(field){field.value=value;if(value)onChangeToken(field);field.focus()}return}
 if(menu==='choose'&&!['use','custom'].includes(op))recMode=''
 if(['reply','msg','copymsg','save'].includes(op)&&(!logs[n]||logs[n].hidden))return toast('消息已不可用')
 if(op==='reply'&&window.moderationState?.muted())return toast('禁言期间无法回复')
 if(op==='moderate'&&groupModeration.allowed(session.me)){
   positions[place]=scrollPos()
   return showMembers('admin',{userId:n,messageId:Number(b)||null})
 }
 if(op==='admin'||op==='account'||op==='xAccount'){
   if(op==='xAccount')positions[place]=scrollPos()
   closeMenu();return showMembers(op)
 }
 if(op==='token')return changeMarket(a,mode)
 if(op==='exit'){closeMenu();return logout()}
 if(op==='toggle'){
   if(a==='auto'&&drafts.all&&hasContent(drafts.all)&&drafts.all.manual===null)drafts.all.manual=cfg.auto?current:''
   cfg[a]=!cfg[a];closeMenu();return refresh()
 }
 if(['more','switcher','choose','plus','msg','member','members','sort','rankmode','logout'].includes(op))return sheet(op,a)
if(op==='scopes'||op==='resetfilter'){editingFilter=op==='scopes'?{chain:coinChain,pads:new Set(coinPads),hours:coinHours}:{chain:'',pads:new Set(),hours:24};return sheet('scopes')}
if(['chainpick','padpick','picktime'].includes(op)){
const f=editingFilter;
if(op==='chainpick'){f.chain=a;if(a!=='BSC')f.pads.clear()}
if(op==='padpick'){f.chain='BSC';if(f.pads.has(a))f.pads.delete(a);else f.pads.add(a)}
if(op==='picktime')f.hours=n;
return sheet('scopes')}
if(op==='search'&&place==='coins')return sheet('coinsearch');
if(op==='searchCoin')search=$('#findcoin').value.trim();
if(op==='shareOK'){
 if(prev!=='previewShare'||a!==modalArg||!isRoom()||!keys.includes(a))return;
 if(coin()!==a){closeMenu();return act('share')}
 closeMenu();return send('share')
}
const fromCA=op==='use'&&keys.includes(a)&&(prev==='custom'||
 matchesAddress(a,messageAddresses($('#pickq')?.value))||matchesAddress(a,messageAddresses(d.value)))
closeMenu();
switch(op){
case 'discuss':if(can()&&keys.includes(a))return go('thread',a,'push');return;
case 'close':if(prev==='custom'||prev==='choose')recMode='';if(prev==='previewShare')$('#draft')?.focus();return;

case 'back':return back();
case 'home':return home();
case 'tab':
 if(a==='ranks'&&place==='favorites')selectRankBoard('calls')
 return openTab(a);
case 'go':return go(a,'','push');
case 'settings':return go('settings','','push');
case 'thread':if(!can())return home();if(!a||!keys.includes(a))return toast('请先选择代币');if(topic()===a)return;return go('thread',a,'push');
case 'story':case 'replies':return go(op,a,'push');
case 'locate':case 'context':return go('context',a,'push',null,n);
case 'recap':if([...unreads].some(i=>!logs[i])){if(historyState.retry)resumeHistory();return toast('正在补齐未读记录，请稍后打开回顾')}recap=[...unreads].filter(id=>logs[id]).sort((a,b)=>a-b);if(recap.length)return go('recap','','push');return;

case 'readAll':{const ids=[...recap];return markRead(ids).then(()=>{if(place==='recap')back()})}
case 'search':case 'saved':case 'following':case 'userfind':resultPage=searchDays=0;walletSearch=null;filter=op==='saved'?'已收藏':op==='following'?'仅关注':'全部';authorSearch=op==='userfind'?n:null;query=op==='userfind'?(handles[n]?'@'+handles[n]:names[n]):'';return go('find','','push');
case 'clearquery':resultPage=0;authorSearch=walletSearch=null;query='';return render();
case 'searchDays':resultPage=0;searchDays=n;return render();
case 'resultPage':resultPage=n;return refreshMatches(true);
case 'reviewPage':reviewPage=n;return render(0);
case 'streamPage':streamAnchor=n;highlight=-1;return render(n?0:1e9);
case 'filter':resultPage=0;filter=a;return render();
case 'sort':return sheet('sort');
case 'order':sortBy=a;return render();
case 'unread':justUnread=a==='only';return render();
case 'clearsearch':search='';return render();
case 'searchCoin':return render();
case 'applyfilter':coinHours=editingFilter.hours;if(!coinHours&&historyState.earlier)resumeHistory(true);coinChain=editingFilter.chain;coinPads=new Set(editingFilter.pads);return render();
case 'clearcoins':coinChain=search='';coinPads.clear();coinHours=0;justUnread=false;return render();

case 'rankboard':
 if(a!==rankBoard){selectRankBoard(a);render(0)}
 return
case 'days':rankDays=n;return render();
case 'showpeaks':rankMode='峰值';return render();
case 'rank':rankMode=a;return render();
case 'market':return changeMarket(a,mode);
case 'copy':return copyText(full(a));
case 'copymsg':return copyText(logs[n].wallet?(logs[n].autoShare?'':logs[n].s+' ')+logs[n].wallet.address:logs[n].autoShare?'分享了 '+pairText(logs[n].k)+' 的代币卡片':logs[n].s);
case 'save':if(saved.has(n))saved.delete(n);else saved.add(n);toast(saved.has(n)?'已加入收藏':'已取消收藏');return refresh();
case 'star':if(stars.has(a))stars.delete(a);else stars.add(a);toast(stars.has(a)?'已特别关注':'已取消关注');return refresh();
case 'mention':return toggleAt();
case 'at':return insertAt(n);
case 'tag':d.tag=a;return composer(true);
case 'reply':if(d.wallet&&logs[n]?.k&&d.wallet.chain!==net(logs[n].k))return toast('请先移除钱包卡片，再回复其他链的消息');if(place==='replies')back();if(!isRoom()||topic()&&logs[n].k!==topic())go('context',a,'push',null,n);d=draft();if(d.reply===null)d.before=d.manual;d.reply=n;d.manual=null;return composer(true);
case 'unreply':d.reply=null;d.manual=d.before??null;return composer(true);
case 'hidePick':showPicker=false;return composer(true);
case 'untag':{
 if(d.reply!=null&&logs[d.reply]?.k)return toast('请先取消引用，再去掉币标')
 recMode=''
 if(topic())return moveComposer('all')
 // Keep an explicit text choice while the user edits the accompanying caption.
 const direct=$('.composer .picker')?.dataset.cardKey
 if(direct)d.textCA=direct
 if(ambiguousAddress(d))d.textRef=messageAddresses(d.value)[0]
 delete d.cardCA
 d.manual='';delete d.caCoin;addressOptIn.delete(d);d.switched=false;showPicker=false;return composer(true)
}
case 'use':if(!a||!keys.includes(a))return toast('请先选择代币');if(d.reply!=null&&logs[d.reply]?.k!==a)return toast('切换合约前请先取消引用');return draftChooser(a,fromCA);
case 'draftTake':if(prev==='draftConflict')return moveComposer(a,'take',b==='ca');return;
case 'draftStay':if(prev==='draftConflict')return moveComposer(a,'stay');return;
case 'draftList':return sheet('draftList');
case 'draftOpen':if(prev==='draftList')return swapDraft(n);return;

case 'share':if(!coin()){recMode='share';return sheet('choose')}return sheet('previewShare',coin());
case 'sharePick':recMode='share';return sheet('choose');
case 'send':return send();
}
}

function dispatch(action,mode){
 try{const v=act(action,mode);if(v?.catch)v.catch(e=>toast(e.message))}
 finally{persist();queueMicrotask(flushPaint)}
}
document.addEventListener('click',e=>{
 if(e.target.closest('a'))return
 if(!e.isTrusted&&e.target.closest('[data-do^=ws]'))return
 if(e.target===$('#overlay')){if(menu==='call'&&sending)return;recMode='';closeMenu();flushPaint();return}
 const b=e.target.closest('[data-do]');if(b&&!b.disabled)dispatch(b.dataset.do,e.metaKey||e.ctrlKey?'new':'auto')
})
// Only market links support the middle button. Leave the composer, copy,
// reply, member and discussion actions untouched, even in a clickable row.
function middleMarket(e){
 if(e.button!==1||e.target.closest('a'))return
 const b=e.target.closest('[data-do]')
 if(!b||b.disabled||!/^(token|market):.+/.test(b.dataset.do))return
 e.preventDefault()
 if(e.type==='auxclick')dispatch(b.dataset.do,'background')
}
document.addEventListener('mousedown',middleMarket)
document.addEventListener('auxclick',middleMarket)
document.addEventListener('input',e=>{
 if(memberView||!ready)return
const el=e.target,s=el.value;
if(el.id==='wsAddress'||el.id==='wsNetwork')walletShare.formChange(el)
if(el.id==='calltext')writeCall(el)
if(el.id==='draft'){let d=draft();d.value=s;if(!s&&!d.wallet&&d.switched){d.switched=false;d.manual=null;persist();return composer(true)}showPicker=true;growInput();if(!e.isComposing)atOptions()}
if(el.id==='query')inputQuery(s,e.isComposing)
if(el.id==='pickq'){$('.choices').innerHTML=coinRows(choiceAction(),s);requestPricesSoon()}
persist()
})
document.addEventListener('keydown',e=>{
if(!ready||memberView)return
if(e.isComposing||e.keyCode===229)return;
if($('#mentionList')&&e.target.id==='draft'){
let items=$$('#mentionList button'),index=items.findIndex(b=>b.classList.contains('pointed'));
if(e.key==='Escape'){e.preventDefault();return cancelAt()}
if(['ArrowDown','ArrowUp'].includes(e.key)&&items.length){
e.preventDefault();items.forEach(i=>i.classList.remove('pointed'));let active=items[(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length];active.classList.add('pointed');active.scrollIntoView({block:'nearest'});return}
if(e.key==='Enter'&&!e.shiftKey&&items.length){e.preventDefault();return items[Math.max(0,index)].click()}
}
if(e.key==='Escape'){if(menu==='call'&&sending)return;if(menu){recMode='';closeMenu();if(isRoom())composer()}else if(isRoom()&&draft().reply!=null)act('unreply');else if(past.length)back()}
if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role="button"][data-do]')){e.preventDefault();return e.target.click()}
if(e.key==='Enter'&&!e.shiftKey){let a=({draft:'send',findcoin:'searchCoin',code:'submit'})[e.target.id];if(a){e.preventDefault();dispatch(a)}else if(e.target.getAttribute('role')==='button')e.target.click()}
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&isRoom()){clearTimeout(readTimer);readTimer=setTimeout(updateRead,950)}})
