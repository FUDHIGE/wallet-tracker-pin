(()=>{
'use strict';
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const icon=name=>`<svg aria-hidden="true"><use href="#i${name}"></use></svg>`;
all('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
const dataKey='mnTrace.bsc.v1.';
let volatile={};
function load(k,defaultValue){try{return JSON.parse(localStorage.getItem(dataKey+k)??'null')??defaultValue}catch{return volatile[k]??defaultValue}}
function save(k,v){volatile[k]=v;try{localStorage.setItem(dataKey+k,JSON.stringify(v));return true}catch{return false}}
function theme(value){
 const isDark=value!=='light';document.documentElement.dataset.theme=isDark?'dark':'light';
 all('[data-act=theme]').forEach(b=>{b.innerHTML=icon(isDark?'Sun':'Moon');b.title=isDark?'切换到白天模式':'切换到夜间模式';b.setAttribute('aria-label',b.title)});
}
$('#heroNetworks').textContent=MnEvmNetworks.ids.length+' 条 EVM 链';
// Follow the sidebar when opening the finder. Its own theme switch stays local.
const systemLight=matchMedia('(prefers-color-scheme: light)');
let followSystem=false,lookRevision=0;
const tabThemeKey='mnFinder.tabTheme';
let tabTheme='';
try{tabTheme=sessionStorage.getItem(tabThemeKey)}catch{}
function syncLook(mode){
 ++lookRevision;
 try{sessionStorage.removeItem(tabThemeKey)}catch{}
 followSystem=mode==='auto';
 theme(followSystem?(systemLight.matches?'light':'dark'):mode);
}
if(tabTheme==='dark'||tabTheme==='light'){theme(tabTheme);++lookRevision}
else theme(load('theme','dark'));
chrome.storage.local.get('theme').then(({theme:mode})=>{
 if(!lookRevision)syncLook(mode||'auto');
}).catch(()=>{});
chrome.storage.onChanged.addListener((updates,area)=>{
 if(area==='local'&&updates.theme)syncLook(updates.theme.newValue||'auto');
});
systemLight.addEventListener('change',()=>{if(followSystem)syncLook('auto')});
const networks=[
 ['bsc','BSC','#f5bd05','<path fill="#211907" d="M12 2 18 8 15.8 10.2 12 6.4 8.2 10.2 6 8ZM2 12l2.4-2.4L6.8 12l-2.4 2.4ZM9 12l3-3 3 3-3 3ZM17.2 12l2.4-2.4L22 12l-2.4 2.4ZM6 16l2.2-2.2 3.8 3.8 3.8-3.8L18 16l-6 6Z"/>'],
 ['xlayer','X Layer','#121416','<path fill="#fff" d="M4 4h5l3 4 3-4h5l-6 8 6 8h-5l-3-4-3 4H4l6-8Z"/>'],
 ['ink','Ink','#7132f5','<path fill="#fff" d="M9 4h6v4H9zm0 6h6v10H9z"/>']
];
const networkTitles={eth:'Ethereum',base:'Base',robinhood:'Robinhood',arbitrum:'Arbitrum',hyperevm:'HyperEVM',avalanche:'Avalanche',stable:'Stable',arc:'Arc',elysium:'Elysium'};
const glyphs={
 eth:'<path fill="#fff" d="M12 2 5.7 12.1 12 15.6l6.3-3.5Zm0 15-6.2-3.6L12 22l6.2-8.6Z"/>',
 base:'<path fill="#fff" d="M4 4h16v16H4Z"/>',
 avalanche:'<path fill="#fff" d="M11 3 2 19h8l5-9Zm6 9-4 7h8Z"/>'
};
for(const k of MnEvmNetworks.ids)if(!networks.some(n=>n[0]===k)){
 const label=MnEvmNetworks.labels[k],g=glyphs[k]||`<text x="12" y="17" font-size="14" font-weight="800" fill="white" text-anchor="middle">${label.slice(0,1)}</text>`;
 const bg=({base:'#1353ff',eth:'#637de8',robinhood:'#327c14',avalanche:'#d93737'})[k]||MnEvmNetworks.shades[k][1];
 networks.push([k,label,bg,g]);
}
const ids=networks.map(a=>a[0]),net=k=>networks.find(t=>t[0]===k);
// Results and bookmarks saved before multi-chain support only contained BSC.
const chainOf=x=>x.k??'bsc',chainName=k=>net(k)?.[1]||'未知网络';
const coinKey=x=>chainOf(x)+':'+x.ca.toLowerCase();
const scopeChains=c=>ids.filter(k=>(c.networks??['bsc']).includes(k));
const activeCoins=c=>c.coins.filter(x=>scopeChains(c).includes(chainOf(x)));
const chainList=keys=>keys.map(chainName).join(' / ');
const hitChains=w=>{
 const hits=new Set();
 for(const i of w.items)if(!i.reason)hits.add(chainOf(i));
 return ids.filter(k=>hits.has(k));
};
const chainClass=k=>'net-'+k;
const tag=k=>`<span class="chainTag ${chainClass(k)}">${chainName(k)}</span>`;
function logo(k){const [,name,bg,s]=net(k);return `<i class="net" aria-hidden="true" title="${networkTitles[k]||name}" style="background:${bg}"><svg viewBox="0 0 24 24">${s}</svg></i>`}
const button=(action,i,title,extra='')=>`<button type="button" title="${title}" aria-label="${title}" class="iconBtn ${extra}" data-act="${action}">${icon(i)}</button>`;
function toast(msg){
 const node=$('#toast'), host=$('dialog[open]')||document.body;
 host.append(node);node.hidden=false;node.textContent=msg;
 clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.hidden=true,2300);
}
const scales={K:3,M:6,B:9,T:12,万:4,亿:8};
const grouped=new Intl.NumberFormat('en-US',{maximumSignificantDigits:21});
const plain=new Intl.NumberFormat('en-US',{maximumSignificantDigits:21,useGrouping:false});
function compactMoney(n){
 if(n<1000)return plain.format(n);
 const u=n>=1e12?'T':n>=1e9?'B':n>=1e6?'M':'K';
 const coefficient=plain.format(Number(n+'e-'+scales[u]));
 return Number(coefficient+'e'+scales[u])===n?coefficient+u:grouped.format(n);
}
function parseMoney(input){
 if(!input.required&&!input.value.trim())return {value:null};
 const s=input.value.normalize('NFKC').trim().replace(/^\$\s*/,'').toUpperCase();
 if(!s)return {error:'请填写金额'};
 const m=s.match(/^((?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+))\s*([KMBT万亿]?)$/);
 if(!m)return {error:'格式错误，例 500K'};
 const figure=m[1].replaceAll(',',''),unit=m[2];
 const value=Number(figure+'e'+(scales[unit]||0));
 if(!Number.isFinite(value)||value>Number(input.max))return {error:'最大 $'+compactMoney(Number(input.max))};
 if(value===0&&/[1-9]/.test(figure))return {error:'金额太小'};
 return {value,unit};
}
const plays={
 general:{name:'综合筛选',icon:'SlidersHorizontal',desc:'找有多个盈利币的钱包',sort:'rate',minHits:2,profit:0,multiple:1},
 repeat:{name:'多链多币命中',icon:'Layers',desc:'按总利润榜找交集',sort:'afterBest',minHits:3,profit:100,multiple:1,excludeBest:true},
 high:{name:'高倍盈利',icon:'Rocket',desc:'按单币卖出倍数筛选',sort:'bestX',minHits:1,profit:100,multiple:5},
 timing:{name:'埋伏高手',icon:'ArrowRightLeft',desc:'低位建仓，高位卖出',sort:'bestX',minHits:1,profit:100,multiple:3}
};
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const $id=id=>document.getElementById(id);
const short=a=>a.slice(0,6)+'…'+a.slice(-4);
const coinName=t=>t.symbol||short(t.ca);
const isCA=v=>/^0x[0-9a-f]{40}$/i.test(v||'')&&!/^0x0{40}$/i.test(v);
const price=v=>v>0?'$'+Number(v.toPrecision(5)):'—';
const duration=v=>{
 if(v==null||!Number.isFinite(v))return '—';
 const s=Math.round(v),h=Math.floor(s/3600),m=Math.floor(s/60)%60;
 return (h?h+'时':'')+(m?m+'分':'')+((s%60||!s)?s%60+'秒':'')
};
const time=(n,secs=false)=>n?new Date((n+28800)*1000).toISOString().slice(5,secs?19:16).replace('T',' '):'—';
const currency=new Intl.NumberFormat('en-US',{maximumFractionDigits:2,notation:'compact'});
const usd=n=>Number.isFinite(n)?(n<0?'−':n>0?'+':'')+'$'+currency.format(Math.abs(n)):'—';
const ratio=n=>Number.isFinite(n)?n.toFixed(2)+'×':'—';
const color=n=>n<0?'loss':n>0?'usd':'';
const pad=n=>String(n).padStart(2,'0');
let plan='',sample=null;
const filterIds=['profit','multiple','minHits','excludeBest','netPositive','floorProfit','minHold','minLead','soldMin'];
const preset=k=>({play:k,minHits:plays[k].minHits,profit:plays[k].profit,multiple:plays[k].multiple,excludeBest:!!plays[k].excludeBest,netPositive:false,floorProfit:0,soldMin:50,minHold:2,minLead:30});
let saved=load('book',[]);
if(!Array.isArray(saved))saved=[];
saved=saved.filter(w=>w&&isCA(w.address)&&Array.isArray(w.items)&&w.items.every(i=>i&&isCA(i.ca)&&net(chainOf(i)))&&w.filter&&Object.hasOwn(plays,w.filter.play));
const configured=async()=>{
 const c=await MnTraceSettings.read();
 return c&&await chrome.permissions.contains({origins:['https://openapi.gmgn.ai/*']})?c:null
};
async function refreshPlan(){
 try{plan=(await configured())?.plan||''}catch{plan=''}
 cross.setPlan(plan);
 const shortcut=$('#linkApi');
 shortcut.title=plan?'打开 API 设置 · '+plan:'打开 API 设置';
 shortcut.setAttribute('aria-label',shortcut.title);
 shortcut.querySelector('span').textContent=plan?'API · '+plan:'API 设置';
}
function source(c){
 return JSON.stringify([scopeChains(c),c.mode,c.period,c.mode==='auto'?[c.x,c.peak,c.volume,c.liq]:activeCoins(c).map(coinKey).sort()])
}
// A flow-only sample can be filtered again for profit, but cannot disprove a timing signal.
const needsSignalScan=c=>c.play==='timing'&&sample?.skipCharts===true&&source(c)===source(sample.config);
function decide(r,t,c){
 if(!r.ok)return '期间未卖出';
 if(r.profit<=0||r.profit<c.profit)return '盈利未达标';
 if(r.multiple<c.multiple)return '倍数未达标';
 if(c.play!=='timing')return '';
 const b=r.signalRound,m=r.marked,i=t.intervals;
 if(!i||i.count<14||i.conflicts)return 'K 线不完整';
 if(!m||!b||r.ambushSec==null)return '无可归因信号';
 if(r.ambushSec<c.minLead*60)return '建仓偏晚';
 if(m.holdSec<c.minHold*3600)return '持仓不足';
 if(m.soldRatio+1e-9<c.soldMin/100)return '信号后卖出不足';
 if(!(m.multiple>=c.multiple&&m.profit>0&&m.profit>=c.profit))return '对应批次收益不足';
 if(b.multiple<c.multiple||b.proceeds-b.cost<c.profit)return '该轮收益不足';
 if(!(m.entry<=i.p20&&m.exit>=i.p80))return '未满足低买高卖';
 return '';
}
function compute(c){
 if(!sample||!sample.tokens.length||source(c)!==source(sample.config)||needsSignalScan(c))return [];
 const byCA=new Map(sample.tokens.map(t=>[coinKey(t),t])),list=[];
 if(byCA.size!==sample.tokens.length||sample.tokens.some(t=>!scopeChains(c).includes(chainOf(t))||!isCA(t.ca)))return [];
 const filter=Object.fromEntries(['play',...filterIds].map(k=>[k,c[k]]));
 for(const w of sample.wallets){
  if(!isCA(w.address)||w.records.length!==byCA.size||new Set(w.records.map(coinKey)).size!==byCA.size||w.records.some(r=>!byCA.has(coinKey(r))))continue;
  const items=w.records.map(r=>{
   const t=byCA.get(coinKey(r));
   return {k:chainOf(t),ca:t.ca,symbol:coinName(t),skipped:t.intervals?.skipped===true,p20:t.intervals?.p20,p80:t.intervals?.p80,gaps:t.intervals?.gaps,reason:decide(r,t,c),profit:r.profit,cost:r.cost,proceeds:r.proceeds,multiple:r.multiple,
    holdSec:r.holdSec,ambushSec:r.ambushSec,mainSec:r.mainSec,confirmSec:r.confirmSec,
    entry:r.marked?.entry,exit:r.marked?.exit,lotSec:r.marked?.holdSec,roundX:r.signalRound?.multiple,sold:r.marked?.soldRatio,lotX:r.marked?.multiple,lotProfit:r.marked?.profit}
  }).sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||b.multiple-a.multiple);
  const hits=items.filter(i=>!i.reason),count=hits.length,total=items.length;
  if(count<c.minHits||!count)continue;
  const profit=items.reduce((n,i)=>n+i.profit,0),cost=items.reduce((n,i)=>n+i.cost,0);
  const afterBest=profit-Math.max(...items.map(i=>i.profit));
  if(c.excludeBest&&!(afterBest>c.floorProfit)||c.netPositive&&!(profit>0))continue;
  list.push({profiles:w.profiles,address:w.address,name:w.name,handle:w.handle,avatar:w.avatar,items,count,total,profit,cost,afterBest,filter,from:sample.from,to:sample.to,
    multiple:cost>0?1+profit/cost:null,rate:count/total,bestX:hits[0].multiple,lead:hits[0].ambushSec});
 }
 return list;
}
function avatar(w){
 let squares='';
 const bytes=w.address.slice(2),h=parseInt(bytes.slice(-4),16)%360;
 for(let y=0;y<5;y++)for(let x=0;x<3;x++)if(parseInt(bytes[y*3+x],16)>6)for(const dx of new Set([x,4-x]))squares+=`<rect x="${dx+1}" y="${y+1}" width="1" height="1" fill="hsl(${h} 72% 72%)"/>`;
 const art=`<svg class="avatar" viewBox="0 0 7 7" aria-hidden="true" shape-rendering="crispEdges"><rect width="7" height="7" fill="hsl(${h} 35% 24%)"/>${squares}</svg>`;
 const img=MnTraceProfile.validAvatar(w.handle,w.avatar)?`<img class="xPortrait" alt="" referrerpolicy="no-referrer" src="${esc(w.avatar)}">`:'';
 return `<span class="portraitFrame">${art}${img}</span>`;
}
const notes=MnWalletNotes.create({esc,changed(){
 $('#mnManual')?.remove();cross.refreshNotes();
 if(drawer.open&&detailWallet){
   const slot=drawer.querySelector('.person');
   if(slot)slot.outerHTML=person(detailWallet,true);
 }
 if(modal.open&&modal.dataset.kind==='library')library(mode,libPage);
}});
function person(w,full=false){
 w={...w,...MnTraceProfile.identity(w,hitChains(w))};
 const info=notes.lookup(w.address),name=info.name||w.name||w.handle,chip=notes.badge(info),addr=`<div class="address"><span title="${w.address}">${short(w.address)}</span><button title="复制地址" aria-label="复制地址" class="copy" data-act="copy">${icon('Copy')}</button></div>`;
 const hits=hitChains(w),badges=`<span class="badgeChains" title="命中链 · ${chainList(hits)}" aria-label="命中链 · ${chainList(hits)}">${hits.map(logo).join('')}</span>`;
 const title=esc([info.name,info.group,w.name,w.handle].filter(Boolean).join(' · '));
 const identity=name?`<div class="xLine" title="${title}"><bdi>${esc(name)}</bdi>${chip}${badges}</div>`:'';
 const network=name?'':`<div class="network">${chip}${badges} ${chip?'':chainList(hits)}</div>`;
 const extra=full?(notes.details(w,info)||(!notes.active&&w.handle&&w.name&&w.name!=='@'+w.handle?`<small>@${esc(w.handle)}</small>`:'')):'';
 return `<div class="person ${name?'hasX':''}">${avatar(w)}<div class="idBlock">${identity}${addr}${network}${extra}</div></div>`;
}
document.addEventListener('error',e=>{if(e.target?.classList?.contains('xPortrait'))e.target.remove()},true);
const keep=w=>saved.some(v=>v.address===w.address);
const errLabels={STORAGE:'无法读写本机进度，请检查可用空间后重新打开页面。',STALE:'其他页面已更新本轮进度，已重新读取，请核对后再操作。',SENSITIVE:'接口返回异常，已停止。请检查 API 配置。',OUTAGE:'连续 3 个钱包重试后仍异常，已暂停以节省权重。稍后可续扫或只重试异常地址。',KEY:'Key 无效或未开通对应接口，请检查 API 配置。',PLAN:'套餐额度或接口权限不足，请核对套餐。',IP:'GMGN 限制了当前出口 IP，请检查白名单。',NETWORK:'网络请求未完成，请检查网络与 GMGN 访问权限。',FORMAT:'重复请求后仍无法核对榜单或 K 线，已暂停。',RATE:'多次冷却后仍被限流，任务已停止。请检查是否有其他程序共用该 Key。',WEIGHT:'服务返回的权重高于预期，已停止。',CONFIG:'请检查合约和回看周期。',BUSY:'另一个窗口正在扫描，请先结束它。',CANCEL:'已停止，已发出的请求仍计入用量。'};
const modal=$('#modal'),drawer=$('#detail');
if(!('closedBy' in drawer)){
 const outside=e=>{const r=drawer.getBoundingClientRect();return e.target===drawer&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)};
 let start=false;
 drawer.addEventListener('pointerdown',e=>{start=e.isPrimary&&e.button===0&&outside(e)});
 for(const event of ['pointercancel','close'])drawer.addEventListener(event,()=>{start=false});
 drawer.addEventListener('click',e=>{
  const dismiss=start&&outside(e);start=false;
  if(dismiss&&drawer.open){e.preventDefault();e.stopPropagation();drawer.close()}
 });
}
let detailWallet=null;
drawer.addEventListener('close',()=>{detailWallet=null});
async function fillIdentity(w){
 detailWallet=w;
 const slot=drawer.querySelector('.person');
 const r=await MnTraceProfile.resolve(w,hitChains(w));
 if(!slot?.isConnected||!drawer.open||detailWallet!==w||r.status==='stale')return;
 if(r.status!=='complete'){
   slot.outerHTML=person(w,true);
   for(const el of all('#finderPane [data-id="'+w.address+'"] .person')){
     if(!el.closest('[hidden]'))el.outerHTML=person(w);
   }
 }
 const msg=drawer.querySelector('.identityHint');
 if(!msg)return;
 const note=r.status==='conflict'?'不同来源的 X 资料不一致':r.status==='unavailable'?'X 资料暂时无法核对':!r.profile.handle&&!r.profile.name?'未返回绑定的 X 资料':'';
 msg.textContent=[note,r.weight?'X 资料查询 · '+r.weight+' 权重':''].filter(Boolean).join(' · ');
 msg.hidden=!msg.textContent;
}
function dialog(kind,title,body,host=modal){
 const toastEl=$('#toast');toastEl.hidden=true;document.body.append(toastEl);
 host.dataset.kind=kind;
 host.innerHTML=`<div class="traceTitle"><h2>${title}</h2>${button('close','X','关闭')}</div><div class="traceBody">${body}</div>`;
 if(!host.open)host.showModal();host.scrollTop=0;
}
function detail(w){
 if(w.cross){cross.detail(w);fillIdentity(w);return}
 const pairs=(...cells)=>'<div class="breakdown">'+cells.filter(Boolean).map(([l,v])=>`<div><small>${esc(l)}</small><strong>${esc(v)}</strong></div>`).join('')+'</div>';
 const block=r=>`<section class="metric"><div class="metricHead"><a href="https://gmgn.ai/${chainOf(r)}/token/${r.ca}" target="_blank" rel="noopener noreferrer" title="${r.ca}">${tag(chainOf(r))}<bdi>${esc(r.symbol)}</bdi> ${icon('ArrowUpRight')}</a><b class="${r.reason?'':'usd'}">${esc(r.reason||'命中')}</b></div>
 ${r.holdSec!=null?pairs(['已实现盈亏',usd(r.profit)],['卖出倍数',ratio(r.multiple)],['已售持仓',duration(r.holdSec)],!r.skipped&&['提前建仓',duration(r.ambushSec)],...(r.confirmSec?[['主要建仓',time(r.mainSec,true)],['拉升确认',time(r.confirmSec,true)],['匹配持仓',duration(r.lotSec)],['确认后卖出',(100*r.sold).toFixed(1)+'%'],['匹配批次盈亏',usd(r.lotProfit)],['匹配批次倍数',ratio(r.lotX)],['匹配买价 / 低 20% 分位',price(r.entry)+' / '+price(r.p20)],['匹配卖价 / 高 20% 分位',price(r.exit)+' / '+price(r.p80)]]:[])):'<p>本期没有可计入的卖出。</p>'}
 ${r.holdSec!=null&&!r.skipped&&!r.confirmSec?'<p>未识别到能与这笔持仓对应的完整拉升信号。</p>':''}
 ${r.gaps?'<p>期内 K 线有缺口。信号只在连续区间确认，分位按已有收盘价估算。</p>':''}</section>`;
 const scope=ids.filter(k=>w.items.some(i=>chainOf(i)===k));
 dialog('detail','钱包明细',`<div data-id="${w.address}" class="idTop">${person(w,true)}<div class="walletLinks">${scope.map(k=>`<a class="flat ${chainClass(k)}" title="打开 GMGN · ${chainName(k)} 钱包" target="_blank" rel="noreferrer noopener" href="https://gmgn.ai/${k}/address/${w.address}">${scope.length===1?'GMGN':chainName(k)} ${icon('ArrowUpRight')}</a>`).join('')}</div></div>
 <small class="identityHint" hidden></small><p>${plays[w.filter.play].name} · ${time(w.from)} 至 ${time(w.to)} (UTC+8)</p>
 ${pairs(['命中',w.count+'/'+w.total],['合计倍数',ratio(w.multiple)],['合计盈亏',usd(w.profit)],['剔除最赚一币后',usd(w.afterBest)])}
 ${w.items.map(block).join('')}<small>${w.items.some(i=>i.skipped)?'持仓时间按已售批次加权。跳过 K 线的代币不计算提前建仓时间。':'时间按已售批次加权，提前建仓仅表示早于信号的时间差。'}</small>`,drawer);
 fillIdentity(w);
}
const labelFields={day:'日期',index:'编号',hit:'命中数',multiple:'合计倍数',pnl:'合计盈亏',chain:'链',coins:'命中币',suffix:'地址尾号'};
let keys=load('labels',['day','hit','multiple','pnl']);
if(!Array.isArray(keys))keys=['day','hit','multiple','pnl'];
function names(){
 const selected=all('#labelPicks input:checked').map(x=>x.value);
 const entries=exportRows.map((w,i)=>{
  const hits=w.items.filter(r=>!r.reason);
  const chains=w.review?[w.network]:hitChains(w);
  const tags={day:time(w.to).slice(0,5).replace('-',''),index:pad(i+1),hit:w.count+'/'+w.total,multiple:ratio(w.multiple),pnl:w.review?'30d'+usd(w.profit):usd(w.profit),chain:chains.map(chainName).join('/'),coins:hits.map(t=>(chains.length>1?chainName(chainOf(t))+':':'')+(t.symbol||short(t.ca)).replace(/[|<>]/g,'')).join('/'),suffix:w.address.slice(-4)};
  return {address:w.address,name:selected.map(k=>tags[k]).join('|'),emoji:'🐊'};
 });
 $('#previewList').innerHTML=entries.slice(0,6).map(w=>`<div class="nameItem"><small>${short(w.address)}</small><span>${esc(w.name)}</span></div>`).join('');
 $('#doCopy').disabled=!selected.length||notes.busy||!exportRows.length;
 return {entries,selected}
}
let exportRows=[],previewRevision=-1;
async function preview(items){
 if(notes.busy||!items.length)return;
 const source=items.slice(),wasOpen=modal.open;
 if(!notes.active){
   if(!await notes.sync())return toast(notes.error||'名单待核对，未复制');
   if(drawer.open||modal.open&&modal.dataset.kind!=='library'||wasOpen&&!modal.open)return;
 }
 const {list,counts}=notes.batch(source);
 if(!list.length)return toast('已跳过已追踪、已有备注或待核对的钱包，没有新增地址');
 exportRows=list;previewRevision=notes.revision;
 const fromReview=!!items[0]?.review;
 const fields=fromReview?{day:'复核日期',index:'编号',hit:'合格币数',pnl:'30 天已实现',chain:'链',coins:'合格币',suffix:'地址尾号'}:labelFields;
 const preferred=fromReview?load('reviewLabels',['day','hit','pnl']):keys;
 dialog('labels','复制新增到 GMGN',`<p id="mnProtected" role="status">已跳过追踪 ${counts.tracked} 个、仅备注 ${counts.note} 个、待核对 ${counts.pending} 个。只为其余 ${list.length} 个生成新名称。</p><p>${fromReview?'复核结果单链导入。合格币数按本批核验范围计算，30 天收益未知时显示 —。':'选中的字段用竖线连接。日期为快照的月日，编号跟随列表排序。'}</p><div id="labelPicks">${Object.entries(fields).map(([k,n])=>`<label><input type="checkbox" value="${k}" ${preferred.includes(k)?'checked':''}>${n}</label>`).join('')}</div>
 <div id="previewList"></div><p>共 <span id="mnCopyTotal">${exportRows.length}</span> 个地址 · ${chainList(ids.filter(k=>exportRows.some(w=>w.review?w.network===k:hitChains(w).includes(k))))}。同一地址只复制一次，请在 GMGN 选择对应网络导入。</p><button class="cta" id="doCopy" data-act="doCopy">${icon('Copy')}核对并复制新增</button>`);
 $('#labelPicks').onchange=()=>{$('#mnManual')?.remove();names()};names();
}
async function copyAdded(button){
 if(notes.busy||button!==$('#doCopy')||!modal.open)return;
 const old=exportRows,caption=button.innerHTML;
 const requireConfirm=!notes.active||previewRevision!==notes.revision;
 $('#mnManual')?.remove();
 button.disabled=true;button.textContent='正在复核 GMGN…';
 const ok=await notes.sync(true);
 if(button!==$('#doCopy')||!modal.open||old!==exportRows)return;
 button.innerHTML=caption;
 const feedback=$('#mnProtected');
 if(!ok){
   feedback.textContent=(notes.error||'名单有变，请重试')+' 未复制任何地址。';
   button.disabled=false;return;
 }
 // Recheck only the exact preview, never silently add other addresses.
 const next=notes.batch(old).list;
 previewRevision=notes.revision;
 if(next.length!==old.length||requireConfirm){
   exportRows=next;names();
   feedback.textContent=(next.length===old.length?'已重新核对两份名单。':'名单已变化，另外跳过 '+(old.length-next.length)+' 个钱包。')+(next.length?'请确认剩余 '+next.length+' 个后再复制。':'没有新增地址。');
   $('#mnCopyTotal').textContent=next.length;
   return;
 }
 const n=names();
 if(!n.selected.length||!n.entries.length)return;
 const payload=JSON.stringify(n.entries);
 if(await copy(payload,'新增名单')){
   keys=n.selected;save('labels',keys);
   feedback.textContent='已复制 '+n.entries.length+' 个新增地址。仅写入剪贴板，请在 GMGN 导入。';
 }else if(button===$('#doCopy')&&modal.open&&notes.active&&notes.revision===previewRevision){
   const manual=document.createElement('textarea');
   manual.id='mnManual';manual.readOnly=true;manual.value=payload;manual.setAttribute('aria-label','已核对的新增名单');
   feedback.textContent='未取得剪贴板权限，已选中新名单。按 Ctrl+C 或 ⌘C 复制。';
   button.after(manual);manual.focus();manual.select();
   setTimeout(()=>manual.remove(),30000);
 }
}
async function copy(text,what){
 try{await navigator.clipboard.writeText(text);toast(what+'已复制');return true}
 catch{toast('复制失败，请检查浏览器剪贴板权限');return false}
}
function side(){
 const url=chrome.runtime.getURL('popup.html?side=1#chainTools');
 window.open(url,'_blank','noopener,noreferrer')
}

// Keep the last historical flow scan separate from the profit-board search.
// This path only reads its checkpoint. There is no polling or resume trigger.
let archive=[],libraryRows=[],libPage=0,mode='saved',legacyError=false;
let pendingArchive=null;
function readArchive(){
 return pendingArchive??=MnTraceResume.read().then(t=>{
 if(!t)return;
 sample={...t.result,config:t.config};
 const c=t.config;
 for(const k of new Set([c.play,'general','high','timing'])){
   if(!Object.hasOwn(plays,k)||k==='timing'&&sample.skipCharts)continue;
   const cfg=k===c.play?c:{...c,...preset(k)};
   const list=compute(cfg).sort((a,b)=>b.count-a.count||b.profit-a.profit);
   if(list.length||k===c.play)archive.push({key:k,label:plays[k].name,list});
 }
 }).catch(()=>{legacyError=true});
}
function savedCount(){$('#savedCount').textContent=saved.length||''}
function library(next='saved',page=0){
 mode=next;libPage=page;
 libraryRows=mode==='saved'?saved:archive.find(x=>x.key===mode)?.list||[];
 const pages=Math.max(1,Math.ceil(libraryRows.length/20));
 libPage=Math.max(0,Math.min(pages-1,libPage));
 const start=libPage*20;
 const list=libraryRows.slice(start,start+20).map((w,i)=>`<div class="libRow" data-id="${w.address}" data-at="${start+i}" role="button" tabindex="0">
 ${person(w)}<div><strong>${w.count}/${w.total} 命中</strong><small>${time(w.to)}</small></div><div class="libProfit"><strong class="${color(w.profit)}">${usd(w.profit)}</strong><small>${w.cross?'总利润':'已实现'}</small></div>
 ${button('bookmark',keep(w)?'BookmarkCheck':'Bookmark',keep(w)?'取消收集':'收集地址',keep(w)?'marked':'')}</div>`).join('');
 const opts=archive.map(r=>`<option value="${r.key}" ${mode===r.key?'selected':''}>${r.label} · ${r.list.length}</option>`).join('');
 dialog('library','本地记录',`<div class="cxBar"><select aria-label="选择记录" id="libMode"><option value="saved">已收集 · ${saved.length}</option>${opts?' <optgroup label="上次扫描 · 只读">'+opts+'</optgroup>':''}</select>
 ${libraryRows.length?'<button class="flat" data-act="libCopy">'+icon('Copy')+'复制新增到 GMGN</button>':''}</div>
 ${legacyError?'<p>本机上次扫描暂时无法读取，原记录仍保留。</p>':''}
 ${mode!=='saved'?'<p>上次扫描的本地快照 · '+time(sample.to)+'，仅查看已完成核对的钱包。</p>':''}
 ${list||'<p class="libEmpty">'+(mode==='saved'?'在结果中点击书签，将钱包保存在这里。':'上次扫描没有符合条件的记录。')+'</p>'}
 ${pages>1?' <div class="cxBar libNav"><button class="flat" data-act="libPrev" '+(libPage?'':'disabled')+'>上一页</button>'+ (libPage+1)+' / '+pages+'<button class="flat" data-act="libNext" '+(libPage+1>=pages?'disabled':'')+'>下一页</button></div>':''}`);
 $('#libMode').onchange=e=>library(e.target.value);
}
function bookmark(w){
 const copy=w.cross?{...w,items:w.items.map(({proof,profiles,address,...item})=>item)}:w;
 const next=keep(w)?saved.filter(v=>v.address!==w.address):[copy,...saved];
 if(!save('book',next))return toast('本地空间不足，未保存本次修改');
 saved=next;savedCount();cross.bookmarks();
 if(modal.open&&modal.dataset.kind==='library')library(mode,libPage);
 toast(keep(w)?'已收集在本机':'已取消收集');
}
const cross=MnTraceCrossUI({$,all,esc,icon,tag,logo,chainName,networkTitles,coinName,coinKey,isCA,short,usd,ratio,time,toast,configured,hitChains,person,button,keep,notes,preview,detail,dialog,drawer,modal,errLabels,parseMoney,compactMoney,load,save});
savedCount();
void cross.init();
document.addEventListener('keydown',e=>{
 if(e.target.matches?.('.libRow')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button'),entry=e.target.closest('.libRow'),key=e.target.closest('[data-id]')?.dataset.id;
 const w=entry?libraryRows[+entry.dataset.at]:key&&(e.target.closest('#detail')?detailWallet:cross.wallet(key));
 if(!b){if(w&&entry)detail(w);return}
 if(b.disabled)return;
 switch(b.dataset.act){
  case 'theme':{++lookRevision;followSystem=false;const next=document.documentElement.dataset.theme==='light'?'dark':'light';theme(next);save('theme',next);try{sessionStorage.setItem(tabThemeKey,next)}catch{}break}
  case 'side':side();break;
  case 'close':b.closest('dialog').close();break;
  case 'library':{
   b.disabled=true;
   try{await readArchive();if(b.isConnected&&!modal.open&&!drawer.open&&!cross.busy)library()}finally{b.disabled=false}
   break;
  }
  case 'libPrev':library(mode,libPage-1);break;
  case 'libNext':library(mode,libPage+1);break;
  case 'libCopy':preview(libraryRows);break;
  case 'copy':if(w)await copy(w.address,'钱包地址');break;
  case 'bookmark':if(w)bookmark(w);break;
  case 'doCopy':await copyAdded(b);break;
 }
});
window.addEventListener('focus',refreshPlan);
window.addEventListener('beforeunload',e=>{if(cross.busy){e.preventDefault();e.returnValue=''}});
chrome.permissions.onRemoved.addListener(p=>{if(p.origins?.some(o=>o.includes('openapi.gmgn.ai'))){cross.stop();MnTraceProfile.reset()}refreshPlan()});
 const changes=new BroadcastChannel('mn-trace-config-updated');
 changes.onmessage=()=>{cross.stop();MnTraceProfile.reset();refreshPlan()};
refreshPlan();
})();
