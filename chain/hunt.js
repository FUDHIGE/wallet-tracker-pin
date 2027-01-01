/* The worker owns credentials, scheduling and durable evidence. This view only asks
   for snapshots and explicit actions. Polling this tab never starts monitoring. */
(() => {
'use strict';
const host=document.querySelector('#research'),root=host.shadowRoot;
const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
const evm=globalThis.MnEvmNetworks;
const networks=evm?.labels||{bsc:'BSC',xlayer:'X Layer',ink:'Ink'};
const tones=c=>evm?.has(c)?`style="--network-night:${evm.shades[c][0]};--network-day:${evm.shades[c][1]}"`:'';
const pages=['review','early'];
const paths={
 scan:'M3 7V3h4m10 0h4v4M3 17v4h4m10 0h4v-4M2 12h20M9 9h6m-6 6h6',
 library:'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12q0 2 2 2h15V8M20 12h-5v4h5',
 early:'M3 11a9 9 0 1 0 9-8M12 7v5l4 2M2 5h6M1 8h4',
 alerts:'M5 11q0-8 7-8t7 8v3l2 3H3l2-3ZM10 20q2 3 4 0',
 copy:'M9 9h11v11H9ZM5 15H3V3h12v2',data:'M3 6h18v14H3zM8 6V3h8v3M7 11h10m-10 4h7',
 sun:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 moon:'M20 15A9 9 0 0 1 9 3a9.3 9.3 0 1 0 11 12Z',down:'m6 9 6 6 6-6',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 close:'m5 5 14 14M5 19 19 5',refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',check:'m4 13 5 5L20 6'
};
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let en=false, page='review';
let scan={},watch={},meta={},chains=new Set(['bsc']),mode='auto',picked=new Set(),chosen=new Set(),previewAt,batchId;
let manual='',manualPending=null,repeat=false,query='',level='',reason='',period=7,who='',previewPage=0,resultPage=0,collapsed=false;
let currentEvidence='',dirty=false,pending=false,requestNo=0,dialogAction=null,detail='',onlineError='',rendered=false;
const t=(zh,eng)=>en?eng:zh;
const selected=b=>b?' selected':'',disabled=b=>b?' disabled':'',checked=b=>b?' checked':'';
const btn=(a,label,cls='',val='',off=false)=>`<button type="button" data-do="${a}" data-value="${esc(val)}" class="${cls}"${disabled(off)}>${label}</button>`;
const square=(a,i,label)=>`<button type="button" class="sq" data-do="${a}" aria-label="${label}" title="${label}">${svg(i)}</button>`;
const option=(v,label,current)=>`<option value="${esc(v)}"${selected(String(v)===String(current))}>${esc(label)}</option>`;
const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const head=(icon,title,extra='')=>`<div class="head"><h2>${svg(icon)}${title}</h2><div class="grow"></div>${extra}</div>`;
const empty=(icon,title,body='',action='')=>`<div class="empty">${svg(icon)}<h3>${title}</h3><p class="hint">${body}</p>${action}</div>`;
const metric=(label,value,cls='')=>`<div><small>${label}</small><strong class="${cls}">${value}</strong></div>`;
const chip=(text,cls='')=>`<span class="chip ${cls}" title="${esc(text)}"><span>${esc(text)}</span></span>`;
const key=x=>x.chain+':'+String(x.wallet??x.address).toLowerCase(), net=c=>`<span class="chain ${Object.hasOwn(networks,c)?c:''}" ${tones(c)}>${esc(networks[c])}</span>`;
const scope=xs=>(xs||[]).filter(x=>chains.has(x.chain)),members=()=>watch.members||[],active=m=>['baseline','live','gap'].includes(m.status);
const size=a=>a.length>14?a.slice(0,7)+'…'+a.slice(-5):a;
const copy=a=>typeof a==='string'&&a?`<button class="addr" type="button" data-do="copy" data-value="${esc(a)}" title="${t('复制','Copy')} ${esc(a)}">${esc(size(a))}${svg('copy')}</button>`:'—';
const num=x=>x!==null&&x!==''&&x!==undefined&&Number.isFinite(+x);
const money=(x,compact=false)=>!num(x)?'—':(x<0?'−':'')+'$'+Math.abs(x).toLocaleString('en-US',{maximumFractionDigits:compact?2:6,notation:compact?'compact':'standard'});
const ratio=x=>num(x)?(+x*100).toFixed(1)+'%':'—';
const color=x=>!num(x)||+x===0?'':x>0?'good':'bad';
const pnl=x=>`<span class="${color(x)}">${money(x)}</span>`;
const stamp=x=>{if(!num(x)||x<=0)return '—';const d=new Date(+x);return Number.isNaN(d.getTime())?'—':d.toLocaleString('sv-SE').slice(5)};
const duration=ms=>{if(!num(ms)||ms<0)return '—';const s=Math.floor(ms/1000);return (s>=86400?Math.floor(s/86400)+'d ':'')+(s>=3600?Math.floor(s/3600)%24+'h ':'')+(s>=60?Math.floor(s/60)%60+'m ':'')+(s<3600?s%60+'s':'')};
const rule=()=>esc((['early','alerts'].includes(page)&&watch.rule_version)||meta.rule_version||'evm-watch-v1');
const byKey=(a,k)=>a.find(x=>key(x)===k);
const rowBy=k=>byKey(scan.batch?.rows||[],k);
const available=()=>meta.configured&&meta.permission!==false&&!meta.paused&&!meta.blocked;
const toastNode=$('#toast'),dialog=$('#modal');
// Only a wallet detail can be dismissed via the backdrop. Reusing a modal
// for confirmations or forms must not make those dismissible by accident.
if(!('closedBy' in dialog)){
 const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)};
 let start=false;
 dialog.addEventListener('pointerdown',e=>{start=!!detail&&e.isPrimary&&e.button===0&&outside(e)});
 for(const event of ['pointercancel','close'])dialog.addEventListener(event,()=>{start=false});
 dialog.addEventListener('click',e=>{
  const dismiss=start&&detail&&outside(e);start=false;
  if(dismiss&&dialog.open){e.preventDefault();e.stopPropagation();dialog.close()}
 });
}
function toast(message){
  (dialog.open?dialog:root).append(toastNode);
  toastNode.hidden=false;toastNode.textContent=message;
  clearTimeout(toast.timer);toast.timer=setTimeout(()=>toastNode.hidden=true,3500);
}
function modal(title,body,confirm,callback,danger=false){
  detail='';dialogAction=callback;dialog.className='';dialog.removeAttribute('closedby');
  dialog.innerHTML=`<form id="action"><div class="row space"><h2>${title}</h2>${square('close','close',t('关闭','Close'))}</div>${body}${confirm?`<div class="row"><div class="grow"></div>${btn('close',t('取消','Cancel'))}<button class="${danger?'danger':'primary'}" type="submit">${confirm}</button></div>`:''}</form>`;
  if(!dialog.open)dialog.showModal();
}
function renderStatus(){
 const gaps=scope(watch.gaps),missing=scope(members()).some(x=>x.status==='gap')||Object.keys(watch.ranks||{}).some(c=>chains.has(c)&&watch.ranks[c]?.error);
 const last=Math.max(0,scan.lastSuccess||0,...scope(members()).map(x=>x.lastAt||0),...[...chains].map(c=>watch.ranks?.[c]?.at||0));
 const alerts=[onlineError,meta.error,scan.error,meta.retryAt>Date.now()?t('降频至 ','Retry after ')+stamp(meta.retryAt):'',meta.paused?t('全局监测已暂停','Global monitoring is off'):''].filter(Boolean);
 $('#scope').innerHTML='<div class="reviewChains">'+Object.keys(networks).map(c=>`<button class="scope ${c}" ${tones(c)} data-do="chain" data-value="${c}" aria-pressed="${chains.has(c)}"><i class="dot"></i>${networks[c]}</button>`).join('')+'</div>'+
  `<div class="grow"></div><div class="row status">${meta.busy||pending?chip(t('处理中','Working'),'good'):''}${missing||gaps.length?btn('gaps',t('数据缺口','Data gaps')+' · '+gaps.length,'small warn'):''}
   ${t('最近采集','Last sample')} ${stamp(last)} <span>·</span> ${esc(meta.plan||'GMGN')} · ${t('复核与观察累计','Review & watch total')} ${esc(meta.weight??0)} ${t('权重','weight')}</div>${btn('data',svg('data')+t('本地记录','Records'))}${square('refresh','refresh',t('刷新视图','Refresh view'))}`;
 $('#notice').innerHTML=(!onlineError&&(!meta.configured||meta.permission===false||meta.blocked)?`<div class="row notice"><strong>${t('请先在「链上工具」配置 GMGN API 并授权访问。','Set up GMGN API access in On-chain tools.')}</strong> <div class="grow"></div>${btn('settings',t('前往配置','Set up'),'primary')}${meta.configured&&!meta.permission?btn('permission',t('授权 GMGN','Allow GMGN')):''}${meta.blocked?btn('recover',t('重试连接','Reconnect')):''}</div>`:'')+
   (alerts.length?`<div class="notice warning">${esc([...new Set(alerts)].join(' · '))}</div>`:'');
 $('#foot').innerHTML=`<div class="row space"><span>${t('仅浏览器运行时监控 · 只读查询 · 数据保存在本机','Monitors only while the browser runs · Read-only · Local storage')}</span><span>${t('采集结果受接口覆盖范围限制，历史表现不保证未来收益。','API coverage varies. Past performance does not guarantee future returns.')}</span></div>`;
}
function pageBar(id,count,index,n){
 if(count<=n)return '';
 return `<div class="row tight">${btn(id,'‹','small',index-1,index<=0)}<small>${index+1} / ${Math.ceil(count/n)}</small>${btn(id,'›','small',index+1,(index+1)*n>=count)}</div>`;
}
// The rank response already contains normalized creation times. Use its clock
// for both labels and filtering so a token cannot vanish while being selected.
const hour=3600000, pageSize=12;
const bands=[['24','24 小时内','24h'],['72','3 天内','3d'],['168','7 天内','7d'],['720','30 天内','30d'],['any','不限','Any'],['custom','自定义','Custom']];
const initialAge=()=>({band:'168',minAge:'6',maxAge:'48',unit:'1',editing:false,error:''});
let ageFilter=initialAge();
const overrides=new Map();
function tokenAge(x){
 const clock=scan.preview?.at;
 return Number.isFinite(x.created)&&x.created>0&&Number.isFinite(clock)&&x.created<=clock?clock-x.created:null;
}
function inBand(x,band=ageFilter.band){
 if(band==='any')return true;
 const age=tokenAge(x);
 return age!==null&&(band==='custom'?age>=ageFilter.low&&age<=ageFilter.high:age<=Number(band)*hour);
}
function ageLabel(x){
 const n=tokenAge(x);
 if(n===null)return `<span class="dim" title="${t('没有有效的创建时间','Creation time unavailable')}">${t('未知','Unknown')}</span>`;
 const h=Math.floor(n/hour),m=Math.floor(n/60000)%60;
 const text=h<1?m+t(' 分钟','m'):h<24?h+t(' 小时','h')+(m?' '+m+t(' 分','m'):''):
  Math.floor(h/24)+t(' 天','d')+(h<720&&h%24?' '+h%24+t(' 时','h'):'');
 return `<span class="${n<=168*hour?'ageCol':'dim'}" title="${t('创建于 ','Created ')}${stamp(x.created)}">${text}</span>`;
}
// Overrides are scoped to one rank snapshot. They survive narrowing the
// range but the shared selection below can never export a hidden contract.
function ranked(list){
 return list.filter(x=>inBand(x)).sort((a,b)=>(b.volume||0)-(a.volume||0));
}
function resetPicked(){
 const p=scan.preview;if(!p||p.loading)return;
 const fresh=previewAt!==p.at;
 if(fresh){
  // An in-flight manual lookup must not validate edits made after submission.
  dirty=p.mode==='manual'&&manualPending!==null&&(manualPending.text!==manual||manualPending.chain!==[...chains][0]);
  manualPending=null;previewAt=p.at;previewPage=0;collapsed=!rendered&&!!scan.batch;overrides.clear();
  picked=new Set((p.tokens||[]).filter(x=>x.selected&&!x.excluded).map(key));
 }
 for(const x of p.tokens||[])if(x.excluded){picked.delete(key(x));overrides.delete(key(x))}
 if(p.mode!=='auto')return;
 const perChain=new Map();
 picked.clear();
 for(const x of ranked(p.tokens||[])){
  if(x.excluded)continue;
  const n=(perChain.get(x.chain)||0)+1;
  perChain.set(x.chain,n);
  if(overrides.get(key(x))??(n<=12))picked.add(key(x));
 }
}
const tokens=()=>scan.preview?.mode==='auto'?ranked(scope(scan.preview.tokens)):scope(scan.preview?.tokens);
const selectedTokens=()=>tokens().filter(x=>!x.excluded&&picked.has(key(x)));
const selection=()=>selectedTokens().map(({chain,address})=>({chain,address}));
const previewRows=items=>items.slice(previewPage*pageSize,(previewPage+1)*pageSize);
function markTokens(items,on){
 for(const x of items)if(!x.excluded){
  const id=key(x);
  if(scan.preview?.mode==='auto')overrides.set(id,on);
  if(on)picked.add(id);else picked.delete(id);
 }
}
function setAge(band){
 ageFilter.band=band;ageFilter.editing=false;ageFilter.error='';previewPage=0;resetPicked();
}
function applyAge(){
 const a=$('#minAge').valueAsNumber,b=$('#maxAge').valueAsNumber,u=+$('#unit').value,unitMs=u*hour;
 if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||a>=b||![1,24].includes(u)||!Number.isFinite(b*unitMs)){
  ageFilter.error=t('请填写有效区间，结束值应大于起始值。','Enter a valid range with the end greater than the start.');
  $('#ageWarning').textContent=ageFilter.error;return false;
 }
 Object.assign(ageFilter,{low:a*unitMs,high:b*unitMs,caption:a+'–'+b+(u===1?t(' 小时','h'):t(' 天','d')),minAge:String(a),maxAge:String(b),unit:String(u)});
 setAge('custom');return true;
}
function ageControls(raw,n){
 const s=ageFilter;
 const buttons=bands.map(([id,zh,eng])=>{
  const custom=id==='custom',active=s.band===id;
  const caption=custom&&active?s.caption:t(zh,eng);
  return `<button type="button" data-do="age" data-value="${id}" data-age="${id}" aria-pressed="${active}" ${custom?'aria-expanded="'+s.editing+'"':''}>
   <span title="${esc(caption)}">${esc(caption)}</span>${custom?svg('down'):raw?`<small>${raw.filter(x=>inBand(x,id)).length}</small>`:''}</button>`;
 }).join('');
 return `<div class="row criteria"><b class="icon">${svg('early')}${t('币龄','Age')}</b>
 <div class="seg" id="agePick" role="group" aria-label="${t('币龄筛选','Filter by age')}">${buttons}</div>
 <small id="ageCounts" aria-live="polite">${raw?t('符合 ','Matching ')+n+' / '+raw.length+t(' 个',''):''}</small></div>
 ${s.editing?`<div class="row" id="rangeBox">
 <label for="minAge">${t('从','From')}</label><input type="number" min="0" step="any" id="minAge" aria-label="${t('最小币龄','Minimum age')}" value="${esc(s.minAge)}">
 <label for="maxAge">${t('到','to')}</label><input type="number" min="0" step="any" id="maxAge" aria-label="${t('最大币龄','Maximum age')}" value="${esc(s.maxAge)}">
 <select id="unit" aria-label="${t('时间单位','Unit')}">${option(1,t('小时','hours'),s.unit)}${option(24,t('天','days'),s.unit)}</select>
 <button type="button" class="primary" id="apply" data-do="ageApply">${t('应用区间','Apply range')}</button><span id="ageWarning" class="bad" role="alert">${esc(s.error)}</span></div>`:''}`;
}
function preview(){
 const p=scan.preview,raw=scope(p?.tokens),items=tokens(),sel=selection();
 // A second tab may have replaced the preview with a different source.
 const loaded=!!p&&!p.loading&&!dirty&&(mode===p.mode||mode==='auto'&&p.mode==='group');
 const group=loaded&&p.mode==='group',hot=mode==='auto'&&!group;
 const counts=[...chains].map(c=>sel.filter(x=>x.chain===c).length),limit=repeat?12:30;
 const invalid=[...chains].filter((c,i)=>counts[i]<2||counts[i]>limit);
 const ready=!invalid.length&&loaded&&!scan.busy&&available()&&!scan.paused;
 const excluded=[...chains].flatMap(c=>scan.exclusions?.[c]||[]);
 const groups=scan.groups||[];
 const errors=(p?.errors||[]).map(s=>`<p class="warn">${esc(s)}</p>`).join('');
 const switches=['auto','manual'].map((m,i)=>`<button data-do="mode" data-value="${m}" aria-pressed="${!group&&mode===m}">${i?t('手动输入','Manual'):t('热门榜','Trending')}</button>`).join('');
 const source=`<div class="body"><div class="row"><div class="seg">${switches}</div>
 ${hot?`<small>${t('每链按近 1 小时成交额取前 30 个，再筛币龄','Rank each chain by 1h volume, then filter the top 30 by age.')}</small>`:''}<div class="grow"></div>
 ${hot?`<small class="good">${t('本地筛选 · 0 权重','Local filter · 0 weight')}</small>`:''}
 ${groups.length?`<select id="groups" aria-label="${t('已保存币组','Saved sets')}"><option value="">${t('载入币组','Load set')}</option>${groups.map(g=>option(g.id,g.name)).join('')}</select>`:''}
 ${excluded.length||groups.length?btn('manage',t('管理币组与排除名单','Manage sets & exclusions')):''}</div>
 ${mode==='manual'?`<textarea id="manual" rows="4" aria-label="${t('同链合约','Contracts')}" placeholder="${t('粘贴 2–30 个同链合约，换行或逗号分隔','Paste 2–30 same-chain contracts, separated by commas or newlines')}">${esc(manual)}</textarea>`:''}
 ${hot?ageControls(loaded&&p.mode==='auto'?raw:null,items.length):''}
 <div class="row space"><small class="ageHint">${hot?t('按榜单快照计算币龄。每链默认勾选符合条件的前 12 个，未知币龄仅在「不限」显示。','Age at snapshot. The first 12 matches per chain are selected by default. Unknown ages appear only under Any.'):group?t('已保存的币组保留全部币龄。','Saved sets keep all ages.'):t('每次解析一条链，自动去重并排除零地址，保留所有币龄。','One chain at a time. Duplicate and zero addresses are discarded. All ages included.')}</small>
 ${btn('preview',svg('scan')+(p?.loading?t('正在读取','Loading'):mode==='auto'?t('获取热门榜','Get top 30'):t('解析合约','Resolve contracts')),raw.length?'':'primary','',!available()||p?.loading||scan.busy||scan.paused)}</div>
 ${errors}</div>`;
 const title=head('scan',t('按币直接复核','Review by token'),raw.length&&loaded?btn('collapse',collapsed?t('编辑选币','Edit selection'):t('收起','Collapse'),'small'):'');
 if(!raw.length||!loaded)return `<section class="block">${title}${source}</section>`;
 if(collapsed)return `<section class="block">${title}<div class="bar">${t('上次预览','Last preview')} · ${stamp(p.at)} · ${sel.length} ${t('个合约','contracts')}</div></section>`;
 previewPage=Math.max(0,Math.min(previewPage,Math.floor((items.length-1)/pageSize)));
 const pageItems=previewRows(items),eligible=pageItems.filter(x=>!x.excluded),none=!items.some(x=>!x.excluded);
 const rows=pageItems.map(x=>{
  const age=hot?ageLabel(x):'';
  return `<tr><td><input type="checkbox" data-token="${esc(key(x))}" aria-label="${esc(x.symbol||x.address)}"${checked(picked.has(key(x)))}${disabled(x.excluded)}></td>
 <td>${net(x.chain)}</td><td><b class="clip" title="${esc(x.name)}">${esc(x.symbol||x.name||'—')}</b>${hot?`<small class="ageInline">${age}</small>`:''} ${copy(x.address)}</td><td>${copy(x.creator)}</td>
 <td>${hot?age:x.created?duration(Date.now()-x.created):'—'}</td><td>${money(x.liquidity,true)}</td><td>${money(x.volume,true)}</td>
 <td>${btn('exclude',x.excluded?t('恢复','Restore'):t('排除','Exclude'),'small',key(x))}</td></tr>`;
 });
 const pageCheck=hot?`<input type="checkbox" id="pageCheck" aria-label="${t('全选本页','Select this page')}"${checked(eligible.length&&eligible.every(x=>picked.has(key(x))))}${disabled(!eligible.length)}>`:'';
 const unknown=raw.filter(x=>tokenAge(x)===null).length;
 const skip=hot&&ageFilter.band!=='any'?`<small>${t('隐藏 ','Hidden ')}${raw.length-items.length}${t(' 个','')}${unknown?t('（含 '+unknown+' 个币龄未知）',' (including '+unknown+' unknown)'):''}</small>`:'';
 const previewTable=items.length?table([pageCheck,t('链','Chain'),t('代币 / 合约','Token / contract'),t('创建者','Creator'),t('币龄','Age'),t('流动性','Liquidity'),hot?t('1h 成交额 ↓','1h volume ↓'):t('成交额','Volume'),''],rows):
   empty('scan',t('这一档暂时没有符合条件的代币','No tokens match this age range'),t('试试更宽的币龄范围，或选择其他网络。','Try a wider age range or another network.'),btn('broaden',t('查看全部币龄','Show all ages')));
 const estimate=invalid.length?`<span class="warn">${invalid.map(c=>networks[c]).join(t('、',', '))} ${t('每链需选 2–','Select 2–')}${limit}${t(' 个币',' tokens per chain')}</span>`:
  `<b>${t('已选 ','Selected ')}${sel.length}${t(' 个','')}</b> · ${t('首轮交易者榜约 ','Initial trader lists ≈ ')}${sel.length*5} ${t('权重','weight')}${repeat?t(' · 每日约 '+sel.length*96+' 次请求',' · ≈ '+sel.length*96+' requests/day'):''}${t('，后续核验、分页及重试另计。',' plus checks, pagination and retries.')}`;
 return `<section class="block${hot?' agePreview':''}">${title}${source}<div class="bar"><b>${t('预览','Preview')}</b> <small>${stamp(p.at)} · ${p.mode==='auto'?t('热门榜','Trending'):p.mode==='manual'?t('手动输入','Manual'):t('币组','Saved set')}</small>
 ${[...chains].map((c,i)=>chip(networks[c]+' '+counts[i]+'/'+items.filter(x=>x.chain===c&&!x.excluded).length,invalid.includes(c)?'warn':'good')).join('')}${skip}<div class="grow"></div>
 ${hot?btn('pickDefault',t('默认勾选','Reset picks'),'small','',none):''}${btn('pickAll',hot?t('全选筛选结果','Select all matches'):t('全选','Select all'),'small','',none)}${btn('pickNone',t('取消全选','Clear selection'),'small','',none)}${pageBar('previewPage',items.length,previewPage,pageSize)}</div>
 ${previewTable}
 <div class="bar"><label><input id="repeat" type="checkbox"${checked(repeat)}>${t('定时复查','Repeat')}</label><small id="estimate" aria-live="polite">${estimate}</small>
 <div class="grow"></div>${btn('saveGroup',t('保存币组','Save set'),'','',counts.some(n=>n<2))}${btn('toFinder',t('带入找钱包','Use in finder'),'','',!sel.length||sel.length>30||dirty||p.loading)}${btn('start',t('开始复核','Review tokens')+' · '+sel.length,'primary','',!ready)}</div></section>`;
}
function batchPanel(){
 const b=scan.batch;
 if(!b)return '';
 const options=(scan.history||[]).map(h=>option(h.id,stamp(h.at)+' · '+h.count,scan.historical?b.id:'')).join('');
 const toolbar=`<select id="history" aria-label="${t('批次','Batch')}">${option('',t('最新批次','Latest batch'),scan.historical?b.id:'')}${options}</select>`;
 const state={waiting:t('等待','Queued'),done:t('已获取','Loaded'),empty:t('无记录','No records'),error:t('失败','Failed')};
 const rows=scope(b.tokens).map(v=>`<tr><td>${net(v.chain)} ${esc(v.symbol)} ${copy(v.address)}</td><td>${esc(state[v.status])} ${v.count??'—'}</td><td class="warn">${esc(v.error)}</td><td>${stamp(v.at)}</td></tr>`);
 return `<section class="block">${head('scan',(b.source==='trace'?t('寻踪复核','From Finder'):t('按币复核','By token'))+' · '+stamp(b.at)+' · '+esc(b.phase),toolbar+(!scan.historical?
   ((!b.finished||scan.paused)?btn('pause',scan.paused?t('继续','Resume'):t('暂停','Pause')):'')+
   (b.finished&&b.failures?btn('retry',t('只重试失败项','Retry failed')+' · '+b.failures,'','',!available()):'')+
   (b.source==='trace'?'':btn('repeatBatch',scan.autoRefresh?t('关闭定时复查','Stop repeats'):t('开启定时复查','Enable repeats'),'','',!scan.autoRefresh&&!available())):''))}
 <div class="body"><div class="row"><b>${b.done} / ${b.total}</b><progress max="${Math.max(b.total,1)}" value="${b.done}"></progress>
 ${b.partial||!b.finished?chip(t('临时结果','Provisional'),'warn'):chip(t('复核完成','Complete'),'good')}
 ${scan.historical?chip(t('历史批次','Historical')):''}<small>${esc(b.rule_version)}</small></div>
 <details data-keep="contracts"><summary>${t('逐币状态','Contracts')} · ${rows.length} ${b.source==='trace'?t('个合约 · 只复用所选地址的盈利榜记录','contracts · Selected profit rows only'):t('个合约。交易者榜每币最多取 100 条，1h 仅用于选币。','contracts. Up to 100 traders each. 1h applies only to token selection.')}</summary>
 ${table([t('代币','Token'),t('状态 / 实际条数','Status / rows'),t('原因','Reason'),t('采集时间','Received')],rows)}</details></div></section>`;
}
const levelNames={'优先观察':'Priority','新币复核':'New tokens','观察':'Observe','候选':'Candidate','高频':'High frequency','待核验':'Pending','其他':'Other'};
const tier=l=>chip(en&&levelNames[l]||l,['观察','新币复核','优先观察'].includes(l)?'good':l==='待核验'?'warn':'');
const stateName=s=>({live:t('监控中','Live'),baseline:t('同步基线','Syncing'),gap:t('补录中','Recovering'),paused:t('已暂停','Paused'),ignored:t('已忽略','Ignored')})[s]||s;
const stateBadge=m=>chip(stateName(m.status),m.status==='live'?'good':m.status==='gap'?'warn':'');
const reasons=r=>[...new Set([...(r.reasons||[]),...(r.coins||[]).flatMap(c=>c.reasons||[])])];
function filtered(){
 const q=query.trim().toLowerCase();
 return scope(scan.batch?.rows).filter(r=>(!q||[r.wallet,...r.coins.flatMap(c=>[c.symbol,c.address])].some(x=>x?.toLowerCase().includes(q)))&&(!level||level===r.level)&&(!reason||reasons(r).includes(reason)));
}
const chosenRows=()=>filtered().filter(r=>chosen.has(key(r)));
const candidates=()=>chosenRows().filter(r=>!byKey(members(),key(r)));
function results(){
 const b=scan.batch;if(!b)return '';
 const all=scope(b.rows),data=filtered(),selectedCount=candidates().length;
 const filters=`<input id="query" type="search" aria-label="${t('搜索','Search')}" value="${esc(query)}" placeholder="${t('钱包、代币或合约','Wallet, ticker or contract')}">
 <select id="level" aria-label="${t('等级','Level')}">${option('',t('所有等级','All levels'),level)}${Object.entries(levelNames).map(([k,l])=>option(k,(en?l:k)+' · '+all.filter(r=>r.level===k).length,level)).join('')}</select>
 <select id="reason" aria-label="${t('过滤原因','Filter reason')}">${option('',t('全部原因','All reasons'),reason)}${[...new Set([...all.flatMap(reasons),reason])].filter(Boolean).map(r=>option(r,r,reason)).join('')}</select>
 ${btn('matrix',t('命中矩阵','Matrix'),'','',!data.length)}${btn('csv',svg('download')+'CSV','','',!data.length)}`;
 const pagesize=25;resultPage=Math.min(resultPage,Math.max(0,Math.ceil(data.length/pagesize)-1));
 const rows=data.slice(resultPage*pagesize,(resultPage+1)*pagesize).map(r=>{
   const k=key(r),m=byKey(members(),k),marks=r.coins.map(c=>chip(c.symbol||size(c.address),c.valid?'good':'')).join('');
   return `<tr><td><input type="checkbox" data-wallet="${esc(k)}" aria-label="${esc(r.wallet)}"${checked(chosen.has(k))}></td>
   <td>${net(r.chain)} ${copy(r.wallet)}${r.crossChain?chip(t('跨链同址','Same address')):''}${m?'<br>'+stateBadge(m):''}</td>
   <td>${tier(r.level)}</td><td><strong>${r.rawHits}</strong> / <b class="good">${r.hits}</b> / ${r.creators}</td>
   <td class="wrapText">${marks}</td><td>${pnl(r.p7?.realized)}<br>${pnl(r.p30?.realized)}</td>
   <td>${stamp(r.lastActive)}</td><td class="wrapText dim">${esc(r.reasons?.join(' · ')||'—')}</td><td>${btn('detail',t('查看证据','Evidence'),'small',k)}</td></tr>`;
 });
 const display=rows.length?table(['',t('链 / 钱包','Chain / wallet'),t('分层','Level'),t('原始 / 合格 / 创建者','Raw / valid / creators'),t('命中矩阵','Token hits'),t('已实现 7d / 30d','Realized 7d / 30d'),t('最近活动','Last active'),t('原因','Reasons'),''],rows):
  empty('library',all.length?t('未找到匹配项','No matches'):t('暂未发现交集','No overlap yet'),t('同链至少两个不同合约重复上榜才会入选。','A wallet needs to appear for two different contracts on one chain.'));
 return `<section class="block">${head('library',t('候选钱包','Candidates')+' · '+data.length,filters)}
 <div class="body"><div class="row">
 ${btn('selectFiltered',data.length&&data.every(r=>chosen.has(key(r)))?t('取消全选','Deselect all'):t('全选结果','Select all'),'small','',!data.length)}
 <small>${t('已选','Selected')} ${chosenRows().length}</small><div class="grow"></div>
 ${btn('copyList',svg('copy')+t('复制 GMGN 名单','Copy GMGN list'),'primary','',!chosenRows().length)}
 ${btn('add',t('加入提前发现','Track early buys')+' · '+selectedCount,'','',!available()||!selectedCount)}</div>${criteria()}</div>
 ${display}<div class="bar">${pageBar('resultPage',data.length,resultPage,pagesize)}<small>${t('按链复制名单后，在 GMGN 钱包追踪中导入并分组，即可在共振面板选择该组。','Copy the list by network. Import it as a group in GMGN, then select the group in Resonance.')}</small></div></section>`;
}
function matrix(index=0){
 const b=scan.batch;
 if(!b)return;
 const all=filtered(),rows=all.slice(index*40,index*40+40);
 const html=[...chains].map(c=>{
   const tokens=b.tokens.filter(x=>x.chain===c),local=rows.filter(r=>r.chain===c);
   if(!tokens.length||!local.length)return '';
   const heads=[net(c)+' '+t('钱包','Wallet'),...tokens.map(x=>`<b class="clip">${esc(x.symbol||'—')}</b><br>${copy(x.address)}`)];
   return table(heads,local.map(r=>{
     const cells=new Map(r.coins.map(x=>[key(x),x]));
     return `<tr><td>${copy(r.wallet)} ${tier(r.level)}</td>${tokens.map(x=>{
       const coin=cells.get(key(x));
       if(!coin)return `<td>${x.status==='error'||x.status==='waiting'?chip(t('未知','Unknown'),'warn'):'—'}</td>`;
       const verdict=coin.valid?t('合格','Valid'):t('未通过','Filtered');
       return `<td><button class="small ${coin.valid?'good':'dim'}" data-do="detail" data-value="${esc(key(r))}" title="${esc(coin.reasons?.join(' · ')||verdict)}">${verdict} · ${money(coin.realized,true)}</button></td>`;
     }).join('')}</tr>`;
   }));
 }).join('');
 modal(t('命中矩阵','Hit matrix'),`<div class="row space"><small>${t('筛选结果','Filtered')} · ${all.length}</small>${pageBar('matrixPage',all.length,index,40)}</div><p class="hint">${t('显示当前筛选内全部地址，每列一个合约。单元格为逐币结论和已实现盈亏，点击查看证据。— 表示本批没有这个地址与合约的记录。','One contract per column. Cells show verdicts and realized PnL. Click for evidence. — means this pair was not in the batch.')}</p>${html}`);
 dialog.className='matrix';
}
function criteria(){
 return `<details data-keep="checks"><summary>${t('入选门槛与核验口径','Selection and verification criteria')}</summary>
 <p class="hint">${t('合格币需有实际买卖和正的已实现盈亏，同时排除转入、异常标签及缺失字段。至少两币、两位不同创建者，7 天和 30 天已实现均为正，7 天交易不超过 700 笔，进入观察。','A valid token requires buys, sells and positive realized PnL, without inflows, risk tags or incomplete fields. Observation requires two tokens and creators, positive 7d and 30d PnL and at most 700 trades in 7d.')}</p>
 <p class="hint">${t('优先观察还需较早 23 天估算盈利超过 $0.01，至少两位创建者的新币在扫描时创建不超过 7 天，首卖间隔 ≥ 60 秒并通过流水复核。','Priority also requires estimated prior 23d PnL above $0.01 and verified tokens from two creators, launched within 7d, with at least 60s before the first sale.')}</p></details>`;
}
function evidence(k){
 const r=rowBy(k);if(!r){if(dialog.open)dialog.close();return}
 const m=byKey(members(),k),d=r.dependency,s=r.stats;
 const vals=[r.p7,r.p30].map((v,i)=>`<tr><td>${i?30:7}d</td><td>${pnl(v?.realized)}</td><td>${pnl(v?.unrealized)}</td><td>${v?.buy??'—'} / ${v?.sell??'—'}</td><td>${stamp(v?.at)}</td></tr>`);
 const flags=v=>v===true?t('是','Yes'):v===false?t('否','No'):'—';
 const coins=r.coins.map(c=>`<tr><td>${esc(c.symbol)} ${copy(c.address)}<br>${c.valid?chip(t('通过','Passed'),'good'):chip(t('已过滤','Filtered'),'warn')}</td>
 <td>${copy(c.creator)}<br><small>${stamp(c.created)}</small></td><td>${c.buys??'—'} / ${c.sells??'—'}<br>${esc(c.realized??'—')}</td>
 <td>${flags(c.inbound)} · ${c.transferCount??'—'} / ${esc(c.transferAmount??'—')}</td><td class="wrapText">${esc(c.tags?.join(', ')||'—')}<br>${esc(c.reasons?.join(' · '))}</td>
 <td>${stamp(c.firstBuy)} ${c.firstBuyHash?copy(c.firstBuyHash):''}<br>${stamp(c.firstSell)} ${c.firstSellHash?copy(c.firstSellHash):''}</td><td class="wrapText">${num(c.interval)?c.interval+'s':'—'} ${esc(c.review)}</td><td>${stamp(c.at)}</td></tr>`);
 const dep=d?`<div class="metrics compact">${metric(t('可核合计','Verified'),pnl(d.total))}${metric(t('最大贡献','Top gain'),pnl(d.max))}${metric(t('扣除后','Remaining'),num(d.rest)?pnl(d.rest):t('待核验','Unknown'))}${metric(t('卖出 / 缺成本','Sells / missing'),(d.sells??'—')+' / '+(d.missing??'—'))}${metric(t('覆盖率','Coverage'),ratio(d.coverage))}${metric(t('与 P30 差额','vs P30'),pnl(d.diff))}</div><div class="row">${copy(d.token)}<small>${esc(d.reason)}</small></div>`:`<p class="hint">${t('暂无完整的 30 天全币种流水。','30-day all-token activity unavailable.')}</p>`;
 const html=`<div class="head">${net(r.chain)}${copy(r.wallet)}${tier(r.level)}${m?stateBadge(m):''}<div class="grow"></div>
 ${!m?btn('ignore',t('忽略','Ignore'),'',k)+btn('addOne',t('加入提前发现','Track early buys'),'primary',k,!available()):''}${square('close','close',t('关闭','Close'))}</div>
 <div class="body"><p>${esc(r.reasons?.join(' · '))} ${r.previous?`<small>${t('上次有效','Previous')} ${tier(r.previous.level)} ${stamp(r.previous.at)}</small>`:''}</p>
 <h3>${t('逐币审查','Token evidence')} · ${r.rawHits} / ${r.hits} / ${r.creators} ${t('原始 / 合格 / 创建者','raw / valid / creators')}</h3>
 ${table([t('代币','Token'),t('创建者 / 创建时间','Creator / launch'),t('买 / 卖 · 已实现 USD','Buys / sells · USD'),t('转入 · 笔数 / 数量','Inflow · count / amount'),t('标签 / 原因','Tags / reasons'),t('首次买入 / 首卖','First buy / sell'),t('间隔 / 复核','Gap / review'),t('采集时间','Received')],coins)}
 <p class="hint">${t('优先观察要求至少两个不同创建者的合格新币，首卖间隔均 ≥ 60 秒。首卖仅表示首次减仓。','Priority requires new tokens from at least two creators with ≥ 60s to first sale. A sale may be partial.')}</p>
 <h3>${t('分期盈亏','Period PnL')} · ${t('较早 23 天估算','Previous 23 days, estimated')} ${pnl(r.prior)}</h3>
 ${table([t('周期','Period'),t('已实现','Realized'),t('未实现','Unrealized'),t('买 / 卖','Buys / sells'),t('采集时间','Received')],vals)}
 <div class="row"><small>${t('30 天代币数','30d tokens')} ${s?.token_num??'—'} · ${t('胜率','Win rate')} ${ratio(s?.winrate)} · ${esc(s?.tags?.join(' · ')||'—')} ${esc(s?.error)} ${stamp(s?.at)}</small>${!scan.historical?btn('stats',t('查询 30 天统计','Fetch 30d stats'),'small',k,!available()):''}</div>
 <h3>${t('剔除最大盈利币后的收益','PnL excluding the top winner')}</h3>${dep}
 <small>${t('合计包含亏损币。转入、成本不全或无法对账时不推算剩余收益。','Losses are included. Estimates are withheld when costs, inflows or reconciliation are uncertain.')}</small></div>`;
 if(currentEvidence!==html||detail!==k||!dialog.open){currentEvidence=html;const y=dialog.scrollTop,x=[...dialog.querySelectorAll('.scroll')].map(s=>s.scrollLeft);dialog.innerHTML=html;dialog.scrollTop=y;dialog.querySelectorAll('.scroll').forEach((s,i)=>s.scrollLeft=x[i]||0)}
 detail=k;dialogAction=null;dialog.className='wide';dialog.setAttribute('closedby','any');if(!dialog.open)dialog.showModal();
}
function library(){
 const list=scope(members()),alive=list.filter(active),n=new Set(alive.map(m=>m.chain)).size;
 const rows=list.map(m=>{
  const k=key(m);
  return `<tr><td>${net(m.chain)} ${copy(m.wallet)}</td><td>${stateBadge(m)} <small>${esc(m.error)}</small></td>
<td>${stamp(m.addedAt)}</td><td>${stamp(m.lastAt)} · ${duration(m.delayMs)}</td>
  <td>${active(m)?btn('pauseWatch',t('暂停','Pause'),'small',k):btn('resumeWatch',t('恢复监控','Resume'),'small',k,!available())}
  ${m.status!=='ignored'?btn('ignore',t('忽略','Ignore'),'small',k):''} ${btn('remove',t('移除','Remove'),'small bad',k)}</td></tr>`;
 });
 const info=`<div class="body"><p class="hint">${t('先同步历史基线，再采集新买入。每个钱包目标 30 秒一次，每链每 5 分钟采集 Top 30。','New purchases count after baseline sync. Target intervals are 30s per wallet and 5m per chain for the top 30.')}</p>
 <small>${t('所选链每日基础请求约 ','Estimated daily requests on selected chains ')}${(alive.length*2880+n*288).toLocaleString()} · ${t('补录、复查及价格另计','Additional requests for backfills, checks and prices')}</small></div>`;
 return `<section class="block">${head('library',t('观察名单','Watchlist')+' · '+alive.length+'/'+list.length)}
 ${rows.length?table([t('钱包','Wallet'),t('状态','Status'),t('加入时间','Added'),t('最近同步 / 延迟','Last sync / lag'),t('操作','Actions')],rows):empty('library',t('还没有监控地址','No monitored wallets'),t('从扫描结果中勾选，建议先加入 5 个地址。','Select wallets in scan results. Start with five.'),btn('nav',t('去盈利复核','Review wallets'),'primary','review'))}${info}</section>`;
}
const statusText=()=>({hit:t('提前命中','Hit'),miss:t('未命中','Miss'),pending:t('待结算','Pending'),unknown:t('未知','Unknown'),ranked:t('已上榜','Ranked'),excluded:t('排除','Excluded')});
const changes=v=>['m15','h1','h6'].map(k=>num(v?.[k])?`<span class="${color(v[k])}">${v[k]>0?'+':''}${Number(v[k]).toFixed(2)}%</span>`:'—').join(' / ');
function early(){
 const candidates=new Map(scope(members()).map(m=>[key(m),m]));
 const samples=scope(watch.samples);
 for(const x of samples)candidates.set(key(x),x);
 if(!candidates.has(who))who='';
 const filters=`<select id="who" aria-label="${t('监控地址','Wallet')}">${option('',t('全部地址','All wallets'),who)}${[...candidates].map(([k,v])=>option(k,networks[v.chain]+' · '+size(v.wallet),who)).join('')}</select>
 <select id="period" aria-label="${t('统计周期','Period')}">${[1,7,14,30,45].map(n=>option(n,t('近 ','Last ')+n+t(' 天',' days'),period)).join('')}</select>`;
 const since=Date.now()-period*86400000;
 const list=samples.filter(s=>s.seen>=since&&(!who||key(s)===who));
 const labels=statusText(),count=k=>list.filter(s=>s.status===k).length;
 const hit=count('hit'),valid=hit+count('miss'),blank=t('暂无样本','No sample');
 const times=list.filter(x=>x.status==='hit'&&num(x.leadMs)).map(x=>x.leadMs).sort((a,b)=>a-b);
 const lags=list.filter(x=>x.status!=='excluded'&&num(x.delayMs)&&x.delayMs>=0).map(x=>x.delayMs).sort((a,b)=>a-b);
 const median=times.length?(times[(times.length-1)>>1]+times[times.length>>1])/2:null,p95=lags[Math.ceil(lags.length*.95)-1];
 const prices=list.filter(x=>x.status!=='excluded');
 const coverage=[['m15',15],['h1',60],['h6',360]].map(([k,min])=>{
   const due=prices.filter(x=>x.seen+min*60000<=Date.now());
   return due.length?ratio(due.filter(x=>num(x.changes?.[k])).length/due.length):'—';
 }).join(' / ');
 const ranks=[...chains].filter(c=>watch.ranks?.[c]||members().some(m=>m.chain===c&&active(m))).map(c=>{const r=watch.ranks?.[c];return `<div class="row">${net(c)} <span class="hint">Top 30 · ${stamp(r?.at)} · ${t('连续观测始于','Coverage from')} ${stamp(r?.coverageStart)}</span> <small class="warn">${esc(r?.error)}</small></div>`}).join('');
 const rows=list.slice(0,10).map(s=>`<tr><td>${net(s.chain)} ${copy(s.wallet)}<br><b>${esc(s.symbol)}</b> ${copy(s.token)}</td><td>${chip(labels[s.status],s.status==='hit'?'good':s.status==='unknown'?'warn':'')}<br><small>${esc(s.reason)}</small></td><td>${stamp(s.trade)}<br>${stamp(s.seen)}</td>
 <td>${stamp(s.rankAt)}<br><b class="good">${duration(s.leadMs)}</b></td><td>${duration(s.delayMs)}</td>
 <td>${changes(s.changes)}</td><td>${copy(s.hash)}</td></tr>`);
 return `<section class="block">${head('early',t('提前发现','Early discovery'),filters)}<div class="body">
 <div class="metrics">${metric(t('6h 进榜率','6h hit rate'),valid?ratio(hit/valid):blank,'good')}${metric(t('有效样本','Resolved'),valid)}${metric(t('提前量中位数','Median lead'),duration(median))}${metric(t('采集延迟 P95','P95 lag'),duration(p95))}${metric(t('首次买入','First buys'),list.length)}</div>
 <div class="row">${Object.entries(labels).map(([k,l])=>chip(l+' '+count(k),k==='hit'?'good':k==='unknown'?'warn':'')).join('')}</div>
 <p class="hint">${t('从首次收到买入到首次观测进入该链 1h 成交额 Top 30，最多观察 6 小时。进榜率只统计命中和未命中。采样间隔 5 分钟，更短的提前量标记为时间接近。','We measure from receipt to first observation in the chain’s 1h volume top 30, for up to 6h. Only hits and misses enter the rate. Sampling is every 5m, so shorter leads are approximate.')}</p>
 ${ranks}</div></section>
 <section class="block">${head('early',t('最近 10 条记录','Latest 10 events'),`<small>${t('观察价格覆盖率','Price coverage')} · 15m / 1h / 6h · ${coverage}</small>`)}
 ${rows.length?table([t('钱包 / 代币','Wallet / token'),t('结论','Result'),t('成交 / 首次收到','Trade / received'),t('首次观测上榜 / 提前量','First rank / lead'),t('延迟','Lag'),t('观察价格变化','Observed changes')+' · 15m / 1h / 6h',t('交易哈希','Tx hash')],rows):
 empty('early',t('暂无首次买入记录','No first buys'),t('添加地址并同步基线后，等待新买入。','Waiting for new purchases after initial sync.'))}
 <div class="bar"><small>${t('观察价格基于收到后的下一根完整 1 分钟 K 线开盘价和对应时点收盘价，不代表可成交收益。缺价、停池或尚未到期显示 —。','Changes use the next full 1m candle open after receipt and each horizon’s close. They do not represent executable returns. Missing or pending prices show —.')}</small></div></section>`;
}
function exportCSV(){
 const b=scan.batch,rows=filtered();if(!b||!rows.length)return;
 const lines=[['batch','collected_at_ms','rule_version','thresholds','partial','chain','wallet','raw_hits','valid_hits','creator_count','level','reasons','last_active_ms','p7','p30','earlier_23d','dependency','token','symbol','creator','buy_count','sell_count','realized_usd','inbound','transfer_count','transfer_amount','tags','valid','token_reasons','first_buy_ms','first_sell_ms','interval_seconds','review','evidence_at_ms','first_buy_hash','first_sell_hash','source_tags','maker_tags','suspicious','transfer_flag','addr_type','stats','wallet_checked_at_ms','first_sell_checked_at_ms','cross_chain']];
 for(const r of rows)for(const c of r.coins)lines.push([b.id,b.at,b.rule_version,b.thresholds,!b.finished||b.partial,r.chain,r.wallet,r.rawHits,r.hits,r.creators,r.level,r.reasons,r.lastActive,r.p7,r.p30,r.prior,r.dependency,c.address,c.symbol,c.creator,c.buys,c.sells,c.realized,c.inbound,c.transferCount,c.transferAmount,c.tags,c.valid,c.reasons,c.firstBuy,c.firstSell,c.interval,c.review,c.at,c.firstBuyHash,c.firstSellHash,c.sourceTags,c.makerTags,c.suspicious,c.transferFlag,c.kind,r.stats,r.at,c.reviewedAt,r.crossChain]);
 const field=x=>{
  let v=typeof x==='object'&&x!==null?JSON.stringify(x):String(x??'');
  if(typeof x==='string'&&(/^[\t\n\r]/.test(v)||/^[\s\u0000-\u001f\ufeff]*[=+@＝＋＠\-－]/u.test(v)))v="'"+v;
  return '"'+v.replaceAll('"','""')+'"';
 };
 const link=document.createElement('a');link.download='wallet-scan-'+b.at+'.csv';link.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(line=>line.map(field).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function showGaps(){
 const rows=scope(watch.gaps).map(g=>`<tr><td>${net(g.chain)} ${g.wallet?copy(g.wallet):'Top 30'}</td><td>${stamp(g.from)}</td><td>${g.to?stamp(g.to):t('待恢复','Ongoing')}</td><td>${esc(g.reason)}</td></tr>`);
 modal(t('数据缺口','Data gaps'),table([t('来源','Source'),t('中断','Start'),t('恢复','End'),t('原因','Reason')],rows)+`<p class="hint">${t('补录只用于历史核对。','Backfills are for reconciliation only.')}</p>`);dialog.className='wide';
}
function manage(){
 const excluded=[...chains].flatMap(c=>(scan.exclusions?.[c]||[]).map(a=>`<div class="row tight">${net(c)}${copy(a)}${btn('restore',t('恢复','Restore'),'small',c+':'+a)}</div>`));
 const groups=(scan.groups||[]).map(g=>`<div class="row"><b class="clip">${esc(g.name)}</b><div class="grow"></div>${btn('load',t('载入','Load'),'small',g.id)}${btn('deleteGroup',t('移除','Remove'),'small bad',g.id)}</div>`);
 modal(t('币组与排除名单','Sets and exclusions'),`<h3>${t('已保存币组','Saved sets')}</h3>${groups.join('')||'—'}<h3>${t('所选链已排除','Excluded on selected chains')}</h3>${excluded.join('')||'—'}`);
}
let showSource=false,oldSet=[];
function render(){
 const content=$('#content'),focus=root.activeElement,inMain=content.contains(focus),start=focus?.selectionStart,end=focus?.selectionEnd;
 const open=new Set($$('details[open]').map(x=>x.dataset.keep)),scroll=$$('#content .scroll').map(x=>x.scrollLeft);
 const sourceNotice=oldSet.length?`<div class="row box"><span class="hint">${t('按链选取本轮已扫描的合约，然后点解析合约。确认前不会重新查榜。','Choose a chain to fill its contracts. No re-scan before confirmation.')}</span>
 ${Object.keys(networks).map(c=>{const n=oldSet.filter(t=>t.k===c).length;return n?btn('oldSet',networks[c]+' · '+n,'small',c,n<2):''}).join('')}</div>`:'';
 const entry=scan.batch&&!showSource&&!scan.preview?.loading?
   `<div class="row box reviewSource"><b>${t('盈利复核','Profit review')}</b><span class="hint">${t('复用找钱包的命中记录，或按币单独核验。','Use Finder hits or check a separate token set.')}</span><div class="grow"></div>${btn('useHits',t('选取命中地址','Select hits'))}${btn('showSource',t('按币复核','By token'))}</div>`:
   `<div class="row box reviewSource"><div><h2>${t('复核已命中的钱包','Review matching wallets')}</h2><p class="hint">${t('复用盈利榜，逐链核对真实买卖、代币来源和 7 / 30 天盈亏。','Reuse profit boards. Check trades, token creators and 7d / 30d PnL per chain.')}</p></div><div class="grow"></div>${btn('useHits',t('选取命中地址','Select hits'),'primary')}${scan.batch?btn('hideSource',t('收起选币','Hide token selection')):''}</div>`+sourceNotice+preview();
 const html=page==='early'?library()+early():entry+batchPanel()+results();
 content.innerHTML=html;
 const pageCheck=$('#pageCheck');
 if(pageCheck&&!pageCheck.checked)pageCheck.indeterminate=!!$('#content [data-token]:checked');
 $$('#content details').forEach(x=>x.open=open.has(x.dataset.keep));
 $$('#content .scroll').forEach((x,i)=>x.scrollLeft=scroll[i]||0);

 if(inMain){
   const replacement=$$('#content input,#content textarea,#content select,#content button').find(n=>
    (focus.id&&n.id===focus.id)||(focus.name&&n.name===focus.name)||(focus.dataset.wallet&&n.dataset.wallet===focus.dataset.wallet)||(focus.dataset.token&&n.dataset.token===focus.dataset.token)||(focus.dataset.do&&focus.dataset.do===n.dataset.do&&n.dataset.value===focus.dataset.value));
   if(replacement){replacement.focus({preventScroll:true});if(start!=null)replacement.setSelectionRange(start,end)}
 }
 renderStatus();
 if(detail&&dialog.open)evidence(detail);
 rendered=true;
}
function update(result){
 const prev=meta.session;
 if(result.meta)meta=result.meta;
 if(prev&&meta.session&&prev!==meta.session){
   if(dialog.open)dialog.close();
   oldSet=[];chosen.clear();picked.clear();previewAt=null;manualPending=null;overrides.clear();ageFilter=initialAge();query=manual=who=reason=level='';dirty=repeat=false;currentEvidence='';
 }
 if(result.unchanged&&rendered){renderStatus();return}
 scan=result.state?.scan||{};watch=result.state?.watch||{};
 if(batchId!==scan.batch?.id){if(dialog.open&&dialog.classList.contains('matrix'))dialog.close();chosen.clear();resultPage=0;batchId=scan.batch?.id;reason='';if(detail&&dialog.open)dialog.close()}

 if(!rendered&&page==='review'&&scan.batch)chains=new Set(scan.batch.tokens.map(t=>t.chain));
 if(!rendered&&page==='review'&&!scan.batch&&scan.preview?.mode==='manual'){
  mode='manual';chains=new Set(scan.preview.chains);manual=(scan.preview.tokens||[]).map(x=>x.address).join('\n');
 }
 resetPicked();
 render();
}
async function call(op='state',payload={}){
 const reading=op==='state';
 if(pending){if(!reading)toast(t('前一次操作仍在处理，请稍后重试。','Wait for the previous action to finish, then retry.'));return false;}
 if(!reading){pending=true;renderStatus()}
 const id=++requestNo;
 try{
  const request=chrome.runtime.sendMessage({mnHunt:1,op,payload:reading?{revision:meta.revision}:{...payload,session:meta.session}});
  let timer,answer;
  try{
    answer=reading?await Promise.race([request,new Promise(resolve=>{timer=setTimeout(resolve,2000)})]):await request;
  }catch(e){if(!reading)throw e}
  finally{if(timer)clearTimeout(timer)}
  if(!answer||answer.meta?.build!=null&&answer.meta.build!==10)
    throw Error(t('暂未连上插件后台，请重新打开高手寻踪。如果问题持续，请保存工作后重启 Chrome，无需卸载。','Reopen Wallet Finder to reconnect. If the problem persists, save your work and restart Chrome. Keep the extension installed.'));
  if(id!==requestNo)return false;
  if(!answer?.ok)throw Error(answer?.error||t('无法连接采集服务，请重新打开页面。','Worker unavailable. Reopen this page.'));
  onlineError='';update(answer);return true;
 }catch(e){
  if(id===requestNo){
   const msg=e?.message||t('请重试','Try again');
   if(reading){onlineError=msg;if(!rendered)render();else renderStatus()}else toast(msg);
  }
  return false;
 }finally{if(id===requestNo){pending=false;renderStatus()}}
}
function nav(p){if(pages.includes(p))globalThis.MnFinderUI.show(p)}
function item(r){
 // A trace review can contain disjoint hit sets for different wallets.
 const source=scan.batch?.source==='trace'?(r.coins||[]):(scan.batch?.tokens||[]);
 const seeds=source.filter(x=>x.chain===r.chain).map(x=>x.address);
 return {chain:r.chain,wallet:r.wallet,seeds};
}
function watchConfirm(list,resume=false){
 const all=[...members().filter(active),...list],n=all.length,requests=n*2880+new Set(all.map(x=>x.chain)).size*288;
 const items=list.map(item);
 modal(t('开启提前发现','Enable early discovery'),`<p>${t('本次启用','Enabling')} <b>${list.length}</b> ${t('个地址，合计','wallets, total')} <b>${n}</b> · ${t('每日基础请求约 ','Estimated daily requests ')}<b>${requests.toLocaleString()}</b></p>
 <div class="row">${list.map(r=>`<span>${net(r.chain)} ${copy(r.wallet)}</span>`).join('')}</div>
 <p class="hint">${t('仅在浏览器运行时监控。每个地址目标 30 秒一次，每条链 5 分钟一次。分页、价格和重试另计。同步基线后只记录新买入，关闭工具页后仍会采集，可在提前发现里暂停。','Runs only while the browser is open. Target 30s per wallet, 5m per chain. Paging, prices and retries are extra. Continues after closing the page. Pause in Early discovery.')}</p>
 ${n>5?`<p class="warn">${t('建议先监控 5 个地址，地址过多可能增加延迟。','Start with five addresses. More may increase lag.')}</p>`:''}`,
 t('开启提前发现','Enable'),async()=>{
   if(await call(resume?'watch.resume':'watch.add',resume?items[0]:{items})){
    for(const i of items)chosen.delete(key(i));dialog.close();nav('early');
   }
 });
}
function dataDialog(){
 modal(t('本地数据','Local data'),`<p>${t('导出当前配置的复核记录、提前发现样本和旧版预警，不含 API Key。文件包含你的观察名单，请妥善保管。','Export this profile’s wallet evidence and alerts. No API key is included. Keep the file private because it contains your watchlist.')}</p>
 <p class="hint">${esc(meta.plan)} · ${meta.requests??0} ${t('次请求','requests')} · ${meta.weight??0} ${t('累计权重','weight')} · ${rule()}</p>
 <div class="row space">${btn('clear',t('清空复核和观察记录','Clear wallet tool'),'bad','',!meta.configured)}${btn('json',svg('download')+t('导出 JSON','Export JSON'),'primary','',!meta.configured)}</div>`);
}
function promptName(title,field,value,max,done){
 modal(title,`<label class="stack">${field}<input name="name" maxlength="${max}" value="${esc(value)}" autocomplete="off" autofocus></label>`,t('保存','Save'),async form=>{
   if(await done(form.get('name').trim()))dialog.close();
 });
}
async function loadGroup(id){
 const g=(scan.groups||[]).find(x=>x.id===id);if(!g)return;
 if(await call('scan.load',{id})){collapsed=false;showSource=true;chains=new Set(g.tokens.map(x=>x.chain));mode='auto';dialog.close();render()}
}
function fillSet(c){
 const addresses=oldSet.filter(t=>t.k===c).map(t=>t.ca);
 if(addresses.length<2)return;
 mode='manual';manual=addresses.join('\n');chains=new Set([c]);dirty=true;collapsed=false;showSource=true;
}
async function click(a,v){
 const r=rowBy(v),m=byKey(members(),v),ca=byKey(tokens(),v),addr=m&&{chain:m.chain,wallet:m.wallet};
 switch(a){
  case 'copy':await navigator.clipboard.writeText(v);return toast(t('已复制完整值','Copied'));
  case 'close':return dialog.close();
  case 'oldSet':fillSet(v);break;
  case 'useHits':return globalThis.MnFinderUI.choose();
  case 'showSource':showSource=true;collapsed=false;break;
  case 'hideSource':showSource=false;break;
  case 'selectFiltered':{
   const list=filtered(), remove=list.every(r=>chosen.has(key(r)));
   for(const r of list)if(remove)chosen.delete(key(r));else chosen.add(key(r));
   break;
  }
  case 'copyList':return globalThis.MnFinderUI.list(chosenRows(),scan.batch);
  case 'toFinder':return globalThis.MnFinderUI.tokens(selectedTokens());
  case 'nav':return nav(v);
  case 'refresh':return call();
  case 'recover':return call('retry');
  case 'settings':return window.open(chrome.runtime.getURL('popup.html?side=1#chainTools'),'_blank','noopener,noreferrer');
  case 'permission':if(await chrome.permissions.request({origins:['https://openapi.gmgn.ai/*']}))await call();return;
  case 'chain':
   if(mode==='manual'&&page==='review'){if(!chains.has(v))dirty=true;chains=new Set([v])}
   else if(chains.has(v)){if(chains.size===1)return;chains.delete(v)}else chains.add(v);
   who='';previewPage=resultPage=0;break;
  case 'mode':dirty=v!==scan.preview?.mode||v==='manual'&&dirty;mode=v;collapsed=false;if(v==='manual')chains=new Set([[...chains][0]]);break;
  case 'preview':
   if(!pending)manualPending=mode==='manual'?{text:manual,chain:[...chains][0]}:null;
   return call('scan.preview',{chains:[...chains],mode,text:mode==='manual'?manual:''});
  case 'collapse':collapsed=!collapsed;break;
  case 'age':
   if(v==='custom'){
    ageFilter.editing=!ageFilter.editing;ageFilter.error='';render();
    if(ageFilter.editing)$('#minAge')?.focus({preventScroll:true});return;
   }
   setAge(v);break;
  case 'ageApply':if(!applyAge())return;break;
  case 'broaden':setAge('any');break;
  case 'pickDefault':for(const x of tokens())overrides.delete(key(x));resetPicked();break;
  case 'pickAll':markTokens(tokens(),true);break;
  case 'pickNone':markTokens(tokens(),false);break;
  case 'previewPage':previewPage=+v;break;
  case 'resultPage':resultPage=+v;break;

  case 'exclude':if(ca)await call('scan.exclude',{chain:ca.chain,address:ca.address,excluded:!ca.excluded});return;
  case 'manage':return manage();
  case 'restore':{const [chain,address]=v.split(':');if(await call('scan.exclude',{chain,address,excluded:false}))manage();return}
  case 'load':return loadGroup(v);
  case 'deleteGroup':if(await call('scan.removeGroup',{id:v}))manage();return;
  case 'saveGroup':{const selected=selection();return promptName(t('保存币组','Save set'),t('币组名称','Name'),'',50,name=>call('scan.group',{name,selected}))}
  case 'start':
   if(scan.autoRefresh&&!confirm(t('开始新批次将替换当前定时复查的币组及设置，继续吗？','This replaces the existing scheduled token set and settings. Continue?')))return;
   if(await call('scan.start',{selected:selection(),autoRefresh:repeat})){showSource=false;collapsed=true;query=level=reason='';render()}return;
  case 'pause':return call('scan.pause',{paused:!scan.paused});
  case 'retry':return call('scan.retry');
  case 'repeatBatch':{
   if(scan.autoRefresh)return call('scan.refresh',{enabled:false});
   return modal(t('开启定时复查','Enable scheduled checks'),`<p>${t('每 15 分钟复查当前币组的交易者榜，每 6 小时复核周期盈亏。每日预计交易者请求 ','This token set will refresh every 15m. Period PnL refreshes every 6h. Daily trader requests ≈ ')}${scan.batch.tokens.length*96}${t(' 次，另计其他复核。',' plus additional checks.')}</p>`,t('开启','Enable'),async()=>{if(await call('scan.refresh',{enabled:true}))dialog.close()});
  }
  case 'detail':return evidence(v);
  case 'matrix':return matrix();
  case 'matrixPage':return matrix(+v);
  case 'stats':if(r&&await call('scan.stats',{chain:r.chain,wallet:r.wallet}))toast(t('已加入查询队列','Queued'));return;
  case 'csv':return exportCSV();
  case 'add':return watchConfirm(candidates());
  case 'addOne':if(r)watchConfirm([r]);return;
  case 'pauseWatch':return call('watch.pause',addr);
  case 'resumeWatch':if(m)watchConfirm([m],true);return;
  case 'ignore':if(r||m)if(await call('watch.ignore',m?addr:item(r))){dialog.close();toast(t('已忽略','Ignored'))}return;
  case 'remove':return modal(t('移除地址','Remove wallet'),`<p>${net(m.chain)} ${copy(m.wallet)}</p><p>${t('停止后续采集，保留已记录的证据。','Stop future collection. Existing evidence is retained.')}</p>`,t('移除','Remove'),async()=>{if(await call('watch.remove',addr))dialog.close()},true);
  case 'gaps':return showGaps();
  case 'data':return dataDialog();
  case 'json':await globalThis.MnHuntDownload(meta.session);return toast(t('已导出','Exported'));
  case 'clear':return modal(t('确认清空？','Clear data?'),`<p>${t('当前 API 配置的复核任务、币组、记录、提前发现样本和历史预警将被永久删除。找钱包的进度、收藏和 API 配置保留。','Permanently delete wallet scans, sets, monitoring and alerts in this API profile. Other tools and API settings are unaffected.')}</p>`,t('确认永久删除','Delete permanently'),async()=>{
    if(await call('clear')){dialog.close();manual=who=query=level=reason='';picked.clear();chosen.clear();repeat=false;nav('review')}
  },true);
 }
 render();
}
root.addEventListener('click',event=>{
 const b=event.target.closest('button[data-do]');if(!b||b.disabled)return;
 click(b.dataset.do,b.dataset.value).catch(e=>{if(e?.name!=='AbortError')toast(t('操作未完成，请重试。','Action failed. Please retry.'))});
});
root.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.isComposing&&['minAge','maxAge'].includes(e.target.id)){e.preventDefault();$('#apply')?.click()}
});
root.addEventListener('input',e=>{
 const x=e.target;
 if(['minAge','maxAge','unit'].includes(x.id)){
  ageFilter[x.id]=x.value;ageFilter.error='';$('#ageWarning').textContent='';return;
 }
 if(x.id==='manual'){manual=x.value;if(!dirty&&scan.preview){dirty=true;render()}}
 if(x.id==='query'){query=x.value;resultPage=0;render()}

});
root.addEventListener('change',event=>{
 const x=event.target;
 if(x.id==='unit'){ageFilter.unit=x.value;return}
 if(x.dataset.token)markTokens(tokens().filter(t=>key(t)===x.dataset.token),x.checked);
 else if(x.id==='pageCheck')markTokens(previewRows(tokens()),x.checked);
 else if(x.dataset.wallet)x.checked?chosen.add(x.dataset.wallet):chosen.delete(x.dataset.wallet);
 else if(x.id==='repeat')repeat=x.checked;
 else if(x.id==='groups'&&x.value)return void loadGroup(x.value);
 else if(x.id==='history'){
  call('scan.history',{id:x.value}).then(ok=>{
   if(ok&&scan.batch){chains=new Set(scan.batch.tokens.map(t=>t.chain));query=level=reason='';render()}
  });return;
 }
 else if(x.id==='level'){level=x.value;resultPage=0}
 else if(x.id==='reason'){reason=x.value;resultPage=0}
 else if(x.id==='period')period=+x.value;
 else if(x.id==='who')who=x.value;
 else return;
 render();
});
root.addEventListener('submit',async e=>{
 e.preventDefault();
 if(pending)return;
 const form=new FormData(e.target);
 if(e.target.id==='action'&&dialogAction)await dialogAction(form);
});
dialog.addEventListener('close',()=>{detail='';dialogAction=null;toastNode.hidden=true;root.append(toastNode)});
// A single document owns the scanner and both optional research views.
// Never issue external requests or start watches just by switching a tab.
let opened=false,reviewChains=null;
const ready=(async()=>{
 try{
   const prefs=await chrome.storage.local.get(['wtpLanguage']);
   en=prefs.wtpLanguage==='en'||(prefs.wtpLanguage==='auto'&&/^en/.test(chrome.i18n.getUILanguage()));
 }catch{}
})();
const poll=()=>{if(opened&&!host.hidden&&!document.hidden&&!pending&&(meta.busy||scan.busy||scan.preview?.loading||scan.autoRefresh||members().some(active)||onlineError))call()};
document.addEventListener('visibilitychange',()=>{if(opened&&!host.hidden&&!document.hidden)call()});
const refresh=()=>{if(opened&&!host.hidden&&!pending)call()};
const channel=new BroadcastChannel('mn-trace-config-updated');
channel.onmessage=refresh;
chrome.storage.onChanged.addListener((c,area)=>{if(area==='local'&&c.enabled)refresh()});
window.addEventListener('focus',refresh);
setInterval(poll,3000);
globalThis.MnResearch=Object.freeze({
 async open(next,opts={}){
  await ready;
  if(host.hidden||!pages.includes(next))return;
  const first=!opened;
  if(page==='review'&&next==='early')reviewChains=[...chains];
  if(next==='review'&&page==='early'&&!opts.chains)opts.chains=reviewChains||scan.batch?.tokens.map(t=>t.chain)||['bsc'];
  opened=true;page=next;
  if(opts.chains?.length||first||page==='early')chains=new Set(opts.chains?.length?opts.chains:page==='early'?Object.keys(networks):['bsc']);
  if(opts.hot){oldSet=[];showSource=true;mode='auto';collapsed=false;dirty=!!scan.preview&&scan.preview.mode!=='auto'}
  if(page==='review'&&mode==='manual'&&chains.size>1)mode='auto';
  if(rendered)render();
  await call();
  if(opts.sample&&!host.hidden){
   oldSet=opts.sample.slice();
   const k=Object.keys(networks).find(c=>oldSet.filter(t=>t.k===c).length>=2);
   if(k){fillSet(k);render()}
  }
  if(opts.hot&&!host.hidden){if(opts.chains)chains=new Set(opts.chains);mode='auto';showSource=true;collapsed=false;dirty=!!scan.preview&&scan.preview.mode!=='auto';render()}
  if(opts.archive&&!host.hidden&&!dialog.open)dataDialog();
 },
 async review(items,owner){
  await ready;
  if(pending){toast(t('请等待上一操作完成','Please wait for the previous action'));return false}
  if((onlineError||!meta.session)&&!await call())return false;
  if(!await call('scan.review',{items,owner}))return false;
  chains=new Set(items.map(t=>t.chain));query=reason=level='';resultPage=0;showSource=false;collapsed=true;render();
  return true;
 }
});
})();
