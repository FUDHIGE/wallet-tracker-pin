// Explicit batches of read-only volume rankings. Each dialog owns its selection
// and its snapshots. The worker retains the existing permission and quota guards.
(()=>{
 'use strict';
 const net=MnEvmNetworks,brand=MnTraceBrand,H=3600000,limit=globalThis.MnTraceCross?.maxCoins||100;
 const bands=[['24','24 小时'],['72','3 天'],['168','7 天'],['720','30 天'],['any','不限'],['custom','自定义']];
 const names={bsc:'BNB Smart Chain',xlayer:'X Layer',ink:'Ink',eth:'Ethereum',base:'Base',robinhood:'Robinhood',arbitrum:'Arbitrum',hyperevm:'HyperEVM',avalanche:'Avalanche',stable:'Stable',arc:'Arc',elysium:'Elysium'};
 const esc=s=>String(s??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
 const icon=k=>`<svg aria-hidden="true"><use href="#i${k}"></use></svg>`;
 const short=ca=>ca.slice(0,6)+'…'+ca.slice(-4);
 const key=t=>t.k+':'+t.ca.toLowerCase();
 const money=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
 const ageText=h=>{
  if(h===null)return '未知';
  if(h<1)return Math.floor(h*60)+' 分钟';
  if(h<24)return Math.floor(h)+' 小时';
  const hours=Math.floor(h)%24;
  return Math.floor(h/24)+' 天'+(hours&&h<720?' '+hours+' 时':'');
 };
 const send=(op,payload)=>chrome.runtime.sendMessage({mnHunt:1,op,payload});
 const build=Number(chrome.runtime.getManifest().version.split('.').pop());
 const tiles=()=>net.ids.map(k=>`<button type="button" class="tpChain" style="${brand.style(k)}" data-net="${k}" aria-pressed="false" title="${names[k]||net.labels[k]}">${brand.net(k)}<span>${net.labels[k]}</span><i>${icon('Check')}</i></button>`).join('');
 function open({coins=[],onAdd,chain}){
  if(document.querySelector('#tracePick[open]'))return;
  const prior=new Set(coins.map(key)),picked=new Map(),snapshots=new Map(),failed=new Map();
  // The saved selection is untouched until explicit confirmation. Identity
  // includes the network, so the same CA on two chains remains selectable.
  let append=false,capacity=limit;
  const retained=id=>append&&prior.has(id);
  const topSizes=[5,10,30,50,100];
  const active=new Set(coins.map(c=>c.k).filter(net.has));
  if(!active.size)active.add(net.has(chain)?chain:net.ids[0]);
  let band='168',low=0,high=168,loading=false,weight=0,epoch=0,sort='volume',order=-1,only=false;
  let progress='',warning='',waitId=0,finishWait=null;
  const d=document.createElement('dialog'),$=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
  d.id='tracePick';d.setAttribute('aria-labelledby','pickTitle');d.setAttribute('closedby','any');
  d.innerHTML=`<div class="tpHead"><h2 id="pickTitle">${icon('Flame')}热门榜挑币</h2><small>按成交额取榜 · 每链最多 100 个候选</small>
   <button type="button" class="iconBtn" data-act="theme" id="hotTheme"></button>
   <button type="button" class="iconBtn" id="pickClose" aria-label="关闭" title="关闭">${icon('X')}</button></div>
   <div class="tpSettings">
    <div class="tpLine tpLabel"><b>选择网络</b><span id="netCount"></span><button id="pickAll">全选网络</button><i></i><button id="pickNone">清空网络</button></div>
    <div id="pickNets" role="group" aria-label="多选 EVM 网络">${tiles()}</div>
    <div class="tpLine tpFilters"><strong>币龄</strong><div id="pickBands" role="group" aria-label="币龄筛选">
     ${bands.map(([v,l])=>`<button type="button" data-age="${v}">${l}</button>`).join('')}
    </div><span id="pickCost"></span><button type="button" id="pickLoad"></button></div>
    <form id="pickRange" hidden>
     <input type="number" id="pickMin" aria-label="最小币龄" min="0" value="6" step="any" required> 至
     <input type="number" id="pickMax" aria-label="最大币龄" min="0" value="48" step="any" required>
     <select id="pickUnit" aria-label="币龄单位"><option value="1">小时</option><option value="24">天</option></select>
     <button class="flat">应用</button>
    </form>
    <section id="rankFilters">
     <div class="caps">
      <label class="clockHot">榜单周期<select id="periodHot" title="已加载榜单后，切换周期会重新请求所选网络"><option>5m</option><option selected>1h</option><option>6h</option><option>24h</option></select></label>
      <div class="capHot" role="group" aria-label="当前市值">当前市值<div class="values"><input aria-label="最低市值" id="minCap" placeholder="最低" maxlength="24" autocomplete="off"><i>–</i><input aria-label="最高市值" id="maxCap" placeholder="最高" maxlength="24" autocomplete="off"></div></div>
      <label>历史最高市值 ≥<input id="minPeak" placeholder="如 1M" maxlength="24" autocomplete="off"></label>
      <label>成交额 ≥<input id="minVol" placeholder="如 100K" maxlength="24" autocomplete="off"></label>
      <button type="button" id="moreHot" aria-expanded="false" aria-controls="foldHot">更多筛选 <span></span>${icon("ChevronDown")}</button>
      <button type="button" id="zeroHot">重置</button>
     </div>
     <div id="foldHot" hidden>
      <label>发射平台<select id="issuer"><option value="">全部平台</option></select></label>
      <label>持有人 ≥<input id="peopleHot" placeholder="不限" maxlength="9"></label>
      <label title="当前持有该币的聪明钱地址数">聪明钱持有 ≥<input id="smartHot" placeholder="不限" maxlength="6"></label>
      <label title="GMGN 标注的 Bot Degen 钱包占比，按代币筛选">机器人占比 ≤<input id="botHot" placeholder="不限 (%)" maxlength="6"></label>
      <label title="（历史最高市值 − 当前市值）÷ 历史最高市值">市值回撤 ≥<input id="dipHot" placeholder="不限 (%)" maxlength="6"></label>
      <p>金额单位为美元，支持 K、M。筛选只看本次榜单，启用的条件缺少数据时跳过该币。</p>
     </div>
    </section>
    <p id="pickAlert" role="alert"></p>
   </div>
   <div class="tpLine tpMeta">
    <button id="pickBatch" aria-expanded="false" aria-controls="pickMenu">${icon('ListFilter')}多选${icon('ChevronDown')}</button>
    <div id="pickMenu" role="group" aria-label="批量选币" hidden>
     <div id="pickHint"></div>
     ${topSizes.map(n=>`<button data-batch="${n}">前 ${n} 个</button>`).join('')}
     <button data-batch="each">每条链前 3 个</button><button data-batch="max"></button>
     <button data-batch="clear">清空已选</button>
    </div>
    <div class="tpQuick">${topSizes.map(n=>`<button data-batch="${n}">前 ${n}</button>`).join('')}<button data-batch="each">每链前 3</button></div>
    <span id="pickInfo" role="status"></span>
   </div>
   <div id="pickList">
    <div class="tpRow tpLabels"><input type="checkbox" id="pickSelectAll" aria-label="全选可用代币"><span title="按住 Shift 点击另一行，可连续选择一段">代币 / 合约</span><span>网络</span><button data-sort="age"></button><button class="priceCol" data-sort="cap"></button><button class="priceCol" data-sort="peak"></button><button data-sort="volume"></button></div>
    <div id="pickRows"></div>
   </div>
   <div class="tpFoot">
    <div class="tpSelection">
     <div id="pickMode" role="group" aria-label="如何更新自选" ${prior.size?'':'hidden'}>
      <button type="button" data-pick-mode="replace" title="确认后用本次选择替换原有自选">重新选择</button>
      <button type="button" data-pick-mode="append" title="${prior.size>=limit?'已选满，请重新选择或先移除部分代币':'保留原有自选，只添加本次新增代币'}">追加选择</button>
     </div>
     <div id="pickSummary" role="status"></div>
    </div>
    <button id="pickReset" hidden>清空已选</button><button id="pickOnly" aria-pressed="false">只看已选</button>
    <button id="pickCancel" class="flat">取消</button><button type="button" class="cxPrimary" id="pickAdd">加入自选</button>
   </div>`;
  document.body.append(d);
  const period=$('#periodHot'),issuer=$('#issuer'),more=$('#moreHot'),extra=$('#foldHot');
  const fields=['minCap','maxCap','minPeak','minVol','peopleHot','smartHot','botHot','dipHot'].map(id=>$('#'+id));
  const amount=v=>Number.isFinite(v)?'$'+money.format(v):'—';
  const percent=v=>Number.isFinite(v)?Number(v.toFixed(2))+'%':'—';

  let interval=period.value,limits={},filterError='',typing=null;
  const theme=$('#hotTheme'),light=document.documentElement.dataset.theme==='light';
  theme.innerHTML=icon(light?'Moon':'Sun');
  theme.title=light?'切换到夜间模式':'切换到白天模式';
  theme.setAttribute('aria-label',theme.title);
  const ageOK=t=>band==='any'||(t.age!=null&&t.age>=low&&t.age<=high);
  const ge=(v,min)=>min==null||(Number.isFinite(v)&&v>=min);
  const le=(v,max)=>max==null||(Number.isFinite(v)&&v<=max);
  function inBand(t){
   return ageOK(t)&&(!limits.issuer||t.platform?.toLowerCase()===limits.issuer)&&
    ge(t.cap,limits.minCap)&&le(t.cap,limits.maxCap)&&ge(t.peak,limits.minPeak)&&
    ge(t.volume,limits.minVol)&&ge(t.holders,limits.peopleHot)&&ge(t.smart,limits.smartHot)&&
    le(t.bot,limits.botHot)&&ge(t.dd,limits.dipHot);
  }
  function updateIssuers(){
   // Only trusted, normalised launchpad metadata. Exchange and quote symbols are not launchpads.
   const names=new Map();
   for(const k of active)for(const t of snapshots.get(k)?.tokens||[]){
    if(t.platform)names.set(t.platform.toLowerCase(),t.platform);
   }
   const current=issuer.value,caption=issuer.selectedOptions[0]?.text;
   if(current&&!names.has(current))names.set(current,caption);
   if(issuer.options.length===names.size+1&&[...issuer.options].slice(1).every(o=>names.get(o.value)===o.text))return;
   issuer.replaceChildren(new Option('全部平台',''));
   for(const [value,label] of [...names].sort((a,b)=>a[0].localeCompare(b[0])))issuer.add(new Option(label,value));
   issuer.value=current;
  }
  const scales={K:3,M:6,B:9,T:12,万:4,亿:8};
  function parseBound(el){
   const raw=el.value.trim().normalize('NFKC').toUpperCase();
   if(!raw)return null;
   if(el.id==='smartHot'||el.id==='peopleHot')return /^\d+$/.test(raw)?Number(raw):NaN;
   if(el.id==='botHot'||el.id==='dipHot'){
    const n=/^(?:\d+\.?\d*|\.\d+)%?$/.test(raw)?parseFloat(raw):NaN;
    return n<=100?n:NaN;
   }
   const m=raw.match(/^\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)\s*([KMBT万亿]?)$/);
   const n=m&&Number(m[1].replaceAll(',','')+'e'+(scales[m[2]]||0));
   return Number.isFinite(n)&&n<=Number.MAX_SAFE_INTEGER?n:NaN;
  }
  function formatBound(el){
   const n=parseBound(el);
   if(!Number.isFinite(n))return;
   if(el.id==='botHot'||el.id==='dipHot'){el.value=n+'%';return}
   if(el.id==='smartHot'||el.id==='peopleHot'){el.value=String(n);return}
   for(const unit of ['T','B','M','K']){
    const size=10**scales[unit],v=n/size;
    if(n>=size&&String(v).length<=7&&Number(v+'e'+scales[unit])===n){el.value=v+unit;return}
   }
   el.value=n>=1e-6||n===0?String(n):el.value;
  }
  function changeBounds(){
   const next={issuer:issuer.value};
   filterError='';
   for(const el of fields){
    const v=parseBound(el);
    el.setAttribute('aria-invalid',Number.isNaN(v));
    if(Number.isNaN(v))filterError=el.dataset.hint;
    next[el.id]=v;
   }
   if(next.maxCap!=null&&next.minCap>next.maxCap){
    filterError='最低市值不能高于最高市值';
    $('#minCap').setAttribute('aria-invalid','true');$('#maxCap').setAttribute('aria-invalid','true');
   }
   if(filterError){
    warning='';notice();summary();return;
   }
   limits=next;
   const n=fields.slice(4).filter(el=>next[el.id]!=null).length+Number(Boolean(next.issuer));
   $('#moreHot span').textContent=n||'';
   // While typing e.g. 500K into the upper bound, "5" is only an intermediate value.
   // Re-evaluate from the selection before the edit until the field loses focus.
   if(typing){picked.clear();for(const [id,t] of typing)picked.set(id,t)}
   update();
  }
  for(const [i,el] of fields.entries()){
   el.dataset.hint=i<4?'请填写有效金额，例如 500K':i<6?'请填写非负整数':'百分比范围为 0 到 100';
   el.onfocus=()=>{typing=new Map(picked)};
   el.oninput=changeBounds;
   el.onblur=()=>{typing=null;formatBound(el)};
   el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el.blur()}};
  }
  issuer.onchange=changeBounds;
  more.onclick=()=>{
   extra.hidden=!extra.hidden;more.setAttribute('aria-expanded',String(!extra.hidden));
   if(!extra.hidden)extra.scrollIntoView({block:'nearest'});
  };
  $('#zeroHot').onclick=()=>{
   for(const el of fields)el.value='';
   issuer.value='';typing=null;only=false;
   band='168';low=0;high=168;$('#pickRange').hidden=true;
   changeBounds();
  };
  period.onchange=()=>{
   if(loading||period.value===interval)return;
   const loaded=[...active].some(k=>snapshots.has(k));
   interval=period.value;
   snapshots.clear();failed.clear();typing=null;only=false;
   if(loaded)$('#pickLoad').click();
   else update();
  };

  const pending=()=>[...active].filter(k=>!snapshots.has(k));
  const current=run=>d.open&&run===epoch;
  function notice(){
   const grouped=new Map();
   for(const k of active)if(failed.has(k)){
    const why=failed.get(k);
    if(!grouped.has(why))grouped.set(why,[]);
    grouped.get(why).push(net.labels[k]);
   }
   $('#pickAlert').textContent=[filterError?filterError+'，仍显示上次有效的筛选结果。':'',warning,...[...grouped].map(([reason,labels])=>labels.join('、')+' · '+reason)].filter(Boolean).join('　');
  }
  // Batch actions use only currently sorted, eligible rows. All identities
  // include chain + contract. Changing the local selection costs no API calls.
  const menu=$('#pickMenu'),trigger=$('#pickBatch'),master=$('#pickSelectAll');
  let visible=[],available=[],anchor=null;
  const remaining=()=>capacity-picked.size;
  function targets(mode){
   if(mode!=='each')return available.slice(0,mode==='max'?capacity:Number(mode));
   const counts=new Map();
   return available.filter(t=>{
    const n=counts.get(t.k)||0;
    counts.set(t.k,n+1);
    return n<3;
   });
  }
  // Make the largest quick pick useful with a partially filled watchlist:
  // a saved list of six gets “选满 94” when appending, never a dead “前 100”.
  const batchMode=b=>b.dataset.batch==='100'&&!menu.contains(b)?'max':b.dataset.batch;
  function batchState(){
   const n=picked.size,disabled=loading||!available.length||!capacity;
   const full=n>0&&(n===capacity||n===available.length),over=available.length>capacity;
   master.checked=full;master.indeterminate=!!n&&!full;
   master.disabled=disabled;
   master.title=full?'清空已选':over?'按当前排序选满 '+capacity+' 个':'全选可用代币';
   master.setAttribute('aria-label',master.title);
   trigger.disabled=disabled;
   $('#pickReset').hidden=!n;
   $('#pickReset').disabled=loading;
   $('#pickHint').textContent=only?'当前仅显示已选代币':'按当前排序 · 还可选 '+remaining()+' 个';
   for(const b of all('[data-batch]')){
    const mode=batchMode(b);
    if(mode==='clear'){b.disabled=!n||loading;continue}
    const total=targets(mode).filter(t=>!picked.has(key(t))).length;
    const count=Math.min(remaining(),total),tooMany=mode!=='max'&&total>count;
    const label=mode==='max'?(over?'按顺序选满 '+capacity+' 个':'全选筛选结果'):mode==='each'?'每链前 3 个':'前 '+mode+' 个';
    if(mode==='max'&&!menu.contains(b)){
     b.textContent=!available.length||!append&&available.length>=capacity&&!n?'前 100':over?'选满 '+capacity:'全选 '+available.length;
    }
    if(menu.contains(b)){
     const hint=tooMany?'超出上限':count?'+'+count:total?'已满':available.length?'已选':'';
     b.innerHTML=`<span>${label}</span><small>${hint}</small>`;
    }
    b.title=only?'请先关闭「只看已选」':tooMany?'超过剩余可选数量，先取消部分选择':!count&&n?'已选中或已满':label+'，跳过已添加或已排除的代币';
    b.disabled=disabled||only||!count||tooMany;
   }
  }
  function hideBatch(){
   menu.hidden=true;trigger.setAttribute('aria-expanded','false');
  }
  trigger.onclick=()=>{
   if(!menu.hidden)return hideBatch();
   trigger.setAttribute('aria-expanded','true');menu.hidden=false;
   const btn=trigger.getBoundingClientRect(),rect=d.getBoundingClientRect();
   const top=btn.top-rect.top-d.clientTop,bottom=top+btn.height;
   const avail=d.clientHeight-bottom;
   menu.style.maxHeight=Math.max(0,Math.max(avail,top)-9)+'px';
   menu.style.top=(avail>=menu.offsetHeight+5||avail>=top?bottom+4:top-menu.offsetHeight-4)+d.scrollTop+'px';
  };
  for(const event of ['pointerdown','focusin'])d.addEventListener(event,e=>{
   if(!e.target.closest('#pickMenu,#pickBatch'))hideBatch();
  });
  d.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!menu.hidden){e.preventDefault();hideBatch();trigger.focus()}
  });
  window.addEventListener('resize',hideBatch);
  function applyBatch(mode){
   if(loading)return;
   const fromMenu=!menu.hidden;
   hideBatch();anchor=null;warning='';
   if(mode==='clear'){picked.clear();only=false;render(false)}
   else{
    for(const t of targets(mode)){
     if(!remaining())break;
     picked.set(key(t),t);
    }
    notice();summary();
   }
   if(fromMenu)trigger.focus({preventScroll:true});
  }
  for(const b of all('[data-batch]'))b.onclick=()=>applyBatch(batchMode(b));
  master.onchange=()=>applyBatch(master.checked?'max':'clear');
  $('#pickReset').onclick=()=>applyBatch('clear');
  function summary(){
   batchState();
   const full=!remaining();
   const total=limit-remaining(),verb=append?'追加自选':prior.size?'替换自选':'加入自选';
   $('#pickAdd').disabled=loading||!!filterError||!picked.size||total>limit;
   $('#pickAdd').textContent=verb+(picked.size?' · '+picked.size:'');
   const hint=append?'已有 '+prior.size+' · 新增 '+picked.size:prior.size?'确认后替换原有 '+prior.size+' 个':'';
   $('#pickSummary').innerHTML=`${append?'合计':'已选'} <b>${total}</b> <span>/ ${limit}</span><small>${hint?hint+' · ':''}还可选 ${remaining()} 个</small>`;
   for(const button of all('[data-pick-mode]')){
    const add=button.dataset.pickMode==='append';
    button.setAttribute('aria-pressed',append===add);
    button.disabled=loading||add&&prior.size>=limit;
   }
   $('#pickOnly').disabled=loading||!picked.size&&!only;
   $('#pickOnly').setAttribute('aria-pressed',only);
   for(const box of all('input[data-token]:not([data-locked])')){
    const checked=picked.has(box.dataset.token),disabled=loading||full&&!checked;
    if(box.checked!==checked)box.checked=checked;
    if(box.disabled!==disabled)box.disabled=disabled;
   }
  }
  function controls(){
   const missing=pending(),ready=active.size-missing.length,count=missing.length||active.size;
   const cost=count*MnHuntApi.routes['market/rank'];
   $('#netCount').textContent=active.size?'已选 '+active.size+' 条链':'可多选';
   for(const b of all('[data-net]')){
    b.setAttribute('aria-pressed',active.has(b.dataset.net));b.disabled=loading;
   }
   $('#pickAll').disabled=loading||active.size===net.ids.length;
   $('#pickNone').disabled=loading||!active.size;
   for(const b of all('[data-age]'))b.setAttribute('aria-pressed',b.dataset.age===band);
   period.disabled=loading;
   period.title=ready?'切换周期将重查 '+active.size+' 条链，预计 '+active.size*MnHuntApi.routes['market/rank']+' 权重':'先选周期，再加载榜单';
   issuer.disabled=loading||issuer.options.length===1;
   issuer.title=issuer.options.length>1?'按发射平台筛选':ready?'当前榜单没有可识别的发射平台':'加载榜单后可选';
   for(const el of [...fields,$('#zeroHot'),...all('[data-age],#pickRange button')])el.disabled=loading;
   const l=$('#pickLoad');l.disabled=loading||!active.size;
   const action=!missing.length&&active.size?'刷新榜单':missing.length&&missing.every(k=>failed.has(k))?'重试 '+count+' 条链':ready?'加载 '+count+' 条链':'加载榜单';
   l.innerHTML=loading?icon('Clock3')+'加载中…':icon(missing.length?'Download':'RefreshCw')+action;
   l.title=missing.length?'只请求未加载的网络，已加载的结果保留':'重新请求所有已选网络';
   $('#pickCost').textContent=[weight?'已用 '+weight+' 权重':'',!loading&&cost?action.slice(0,2)+'约 '+cost+' 权重':''].filter(Boolean).join(' · ');
   $('#pickCost').title='本窗口已用权重含重试，预计用量按每条链 3 权重计算';
   const total=[...active].reduce((n,k)=>n+(snapshots.get(k)?.tokens.length||0),0);
   $('#pickInfo').textContent=loading?progress:!active.size?'未选择网络':!ready?'待加载 '+missing.length+' 条链':(only?'已选 ':'符合 ')+visible.length+' / '+total+' 个'+(missing.length?' · 待加载 '+missing.length+' 条链':'');
   $('#pickInfo').title=[...active].filter(k=>snapshots.has(k)).map(k=>net.labels[k]+' · '+new Date(snapshots.get(k).at).toLocaleTimeString('zh-CN',{hour12:false})).join('\n');
   notice();
  }
  function compare(a,b){
   const x=a[sort],y=b[sort];
   return x==null?(y==null?0:1):y==null?-1:(x-y)*order;
  }
  // A rank row stays immutable for the lifetime of its snapshot. Keep its
  // DOM node (including the image) while sorting and typing local bounds.
  const labels=new WeakMap();
  function rowHTML(t){
    const id=key(t),added=retained(id),locked=added?'已添加':t.excluded?'已排除':'';
    return `<label class="tpRow" style="${brand.tint(t)}" title="${esc(t.symbol)} · ${net.labels[t.k]} · ${t.ca} · 市值 ${amount(t.cap)} · 历史最高 ${amount(t.peak)} · 回撤 ${percent(t.dd)} · 持有人 ${t.holders??"—"} · 聪明钱 ${t.smart??"—"} · 机器人占比 ${percent(t.bot)}">
     <input type="checkbox" data-token="${id}" aria-label="${net.labels[t.k]} ${esc(t.symbol||short(t.ca))}" ${locked?'disabled data-locked':''} ${added?'checked':''}>
     <span class="tpName">${brand.token(t)}<bdi>${esc(t.symbol||'—')}</bdi>${brand.badge(t)}<small>${short(t.ca)}</small></span>
     <span class="tpTag">${net.labels[t.k]}</span>
     <span class="tpAge">${ageText(t.age)}</span>
     <span class="priceCol">${amount(t.cap)}</span><span class="priceCol">${amount(t.peak)}</span>
     <span class="tpValue">${locked?'<small>'+locked+'</small>':Number.isFinite(t.volume)?'$'+money.format(t.volume):'—'}</span></label>`;
  }
  function drawRows(empty){
   const root=$('#pickRows');
   if(!visible.length){
    root.innerHTML=`<div class="tpEmpty">${icon('Layers')}${esc(empty)}</div>`;
    return;
   }
   const fresh=visible.filter(t=>!labels.has(t));
   if(fresh.length){
    const template=document.createElement('template');
    template.innerHTML=fresh.map(rowHTML).join('');
    let child=template.content.firstElementChild;
    for(const t of fresh){labels.set(t,child);child=child.nextElementSibling}
   }
   const wanted=new Set(visible.map(t=>labels.get(t)));
   for(const row of Array.from(root.children))if(!wanted.has(row))row.remove();
   let cursor=root.firstElementChild;
   for(const node of wanted){
    if(cursor===node)cursor=node.nextElementSibling;
    else root.insertBefore(node,cursor);
   }
  }
  function render(reset=true){
   hideBatch();anchor=null;
   const list=$('#pickList'),offset=list.scrollTop;
   updateIssuers();
   visible=[...active].flatMap(k=>snapshots.get(k)?.tokens||[]).filter(t=>inBand(t)&&(!only||picked.has(key(t)))).sort(compare);
   available=visible.filter(t=>!retained(key(t))&&!t.excluded);
   controls();
   const captions={cap:'当前市值',peak:'历史最高市值',volume:interval+' 成交额',age:'币龄'};
   for(const b of all('[data-sort]')){
    const here=b.dataset.sort===sort;
    b.classList.toggle('sorted',here);
    b.title='按'+captions[b.dataset.sort]+(here?order>0?'降序':'升序':b.dataset.sort==='age'?'升序':'降序')+'排列';
    b.innerHTML=captions[b.dataset.sort]+icon(here?(order<0?'ArrowDown':'ArrowUp'):'ChevronsUpDown');
   }
   const empty=loading?progress:!active.size?'请选择一条或多条链':pending().length===active.size?'选好网络后，点击「加载榜单」':only?'还没有选中代币':[...active].some(k=>snapshots.get(k)?.tokens.length)?'没有符合条件的代币，可重置筛选或切换网络':'所选网络暂无热门代币';
   drawRows(empty);
   if(offset)list.scrollTop=reset?0:offset;
   summary();
  }
  function prune(){
   let n=0;
   for(const [id,old] of picked){
    const t=active.has(old.k)&&snapshots.get(old.k)?.tokens.find(v=>key(v)===id);
    if(!t||t.excluded||!inBand(t)){picked.delete(id);n++}else picked.set(id,t);
   }
   if(n)warning+=(warning?'　':'')+'已移除 '+n+' 个不在当前范围的待选币。';
   if(!picked.size)only=false;
  }
  function update(){warning='';prune();render()}
  $('#pickMode').onclick=e=>{
   const button=e.target.closest('[data-pick-mode]');
   if(!button||button.disabled||loading||!prior.size)return;
   const next=button.dataset.pickMode==='append';
   if(next===append||next&&prior.size>=limit)return;
   append=next;capacity=append?limit-prior.size:limit;
   // Keep the user's draft in current sort order. Existing coins cannot be
   // appended twice. Never let a mode change silently exceed the final cap.
   const kept=visible.filter(t=>picked.has(key(t))&&!retained(key(t)));
   const extra=kept.length-capacity;
   picked.clear();
   for(const t of kept.slice(0,capacity))picked.set(key(t),t);
   warning=extra>0?'已保留原有自选，按当前排序选取前 '+capacity+' 个新增代币。':'';
   typing=null;only=only&&!!picked.size;
   for(const {tokens} of snapshots.values())for(const t of tokens)if(prior.has(key(t)))labels.delete(t);
   render(false);
  };
  $('#pickNets').onclick=e=>{
   const b=e.target.closest('button[data-net]');if(!b||loading)return;
   const k=b.dataset.net;
   if(active.has(k))active.delete(k);else active.add(k);
   update();
  };
  $('#pickAll').onclick=()=>{net.ids.forEach(k=>active.add(k));update()};
  $('#pickNone').onclick=()=>{active.clear();update()};
  function range(v,a=0,b=Number(v)){
   band=v;low=a;high=b;
   $('#pickRange').hidden=true;update();
  }
  $('#pickBands').onclick=e=>{
   const v=e.target.closest('[data-age]')?.dataset.age;if(!v)return;
   if(v!=='custom')return range(v);
   $('#pickRange').hidden=!$('#pickRange').hidden;
   if(!$('#pickRange').hidden)$('#pickMin').focus();
  };
  $('#pickRange').onsubmit=e=>{
   e.preventDefault();
   if(loading)return;
   const u=Number($('#pickUnit').value),a=$('#pickMin').valueAsNumber,b=$('#pickMax').valueAsNumber;
   if(!Number.isFinite(a)||a<0||!Number.isFinite(b*u)||a>=b){warning='结束值应大于起始值。';notice();return}
   $('[data-age="custom"]').title=a+'–'+b+(u===1?' 小时':' 天');
   range('custom',a*u,b*u);
  };
  $('#pickOnly').onclick=()=>{only=!only;render()};
  for(const b of all('[data-sort]'))b.onclick=()=>{
   const k=b.dataset.sort;order=sort===k?-order:k==='age'?1:-1;sort=k;render();
  };
  // A label forwards its click to the input. Handle only that second event
  // to support Shift selection without toggling twice.
  $('#pickRows').onclick=e=>{
   const box=e.target,id=box.dataset.token;
   if(!id||loading||box.disabled)return;
   const end=available.findIndex(t=>key(t)===id);
   if(end<0)return;
   const start=e.shiftKey?available.findIndex(t=>key(t)===anchor):-1;
   const items=start<0?[available[end]]:available.slice(Math.min(start,end),Math.max(start,end)+1);
   if(start>end)items.reverse();
   anchor=id;warning='';
   for(const t of items){
    const k=key(t);
    if(!box.checked)picked.delete(k);
    else if(remaining()||picked.has(k))picked.set(k,t);
    else{warning='本次最多选 '+capacity+' 个代币。';break}
   }
   notice();
   if(only){only=!!picked.size;render(false)}else summary();
  };
  async function meta(){
   const state=await send('state',{metaOnly:true});
   if(state?.ok&&state.meta?.session&&state.meta.build===build)return state.meta;
   throw Error('WORKER');
  }
  const channel=new BroadcastChannel('mn-trace-config-updated');
  const stop=()=>{epoch++;clearTimeout(waitId);finishWait?.();finishWait=null;loading=false};
  function invalidate(){
   stop();snapshots.clear();picked.clear();failed.clear();typing=null;only=false;weight=0;
   if(d.open){warning='配置已改变，请重新加载榜单。';render()}
  }
  channel.onmessage=invalidate;
  // Shared quota handles normal pacing. Wait in the dialog for a temporary
  // cooldown so dismissal or a profile change can cancel the next attempt.
  async function request(k,session,run){
   const step=progress;
   let retried=false;
   for(;;){
    const r=await send('pick.rank',{chain:k,session,interval});
    if(!current(run)||r?.meta?.session!==session||r.meta.build!==build)return r;
    if(Number.isSafeInteger(r.weight)&&r.weight>0)weight+=r.weight;
    if(r.code!=='rate')return r;
    const delay=r.retryAt-Date.now();
    if(r.manual||!Number.isFinite(delay)||delay<=0||delay>60000||retried&&r.requests){
     return {...r,error:'接口限流，请稍后手动重试'};
    }
    if(r.requests)retried=true;
    progress=net.labels[k]+' · 等待 '+Math.ceil(delay/1000)+' 秒后继续，关闭可停止';
    controls();
    await new Promise(ok=>{finishWait=ok;waitId=setTimeout(ok,delay+10)});
    if(!current(run))return r;
    finishWait=null;
    progress=step;controls();
   }
  }
  $('#pickLoad').onclick=async()=>{
   if(loading||!active.size)return;
   const run=++epoch,missing=pending(),batch=missing.length?missing:[...active];
   loading=true;only=false;warning='';progress='正在检查配置';render();
   try{
    const m=await meta();
    if(!current(run))return;
    if(!m.configured||!m.permission){warning='请先打开链上工具侧栏右下角的「API 设置」，配置并授权 GMGN API。';return}
    if(m.paused){warning='全局监控已暂停，请开启后再加载。';return}
    if(m.retryAt>Date.now()){warning='接口限流，请稍后再加载。';return}
    for(const [i,k] of batch.entries()){
     if(!current(run))break;
     progress='读取 '+net.labels[k]+' · '+(i+1)+' / '+batch.length;
     controls();
     const r=await request(k,m.session,run);
     if(!current(run))return;
     if(!r?.meta||r.meta.session!==m.session||r.meta.build!==build){invalidate();return}
     if(!r.ok||r.interval!==interval||!Array.isArray(r.tokens)||!Number.isFinite(r.at)){
      snapshots.delete(k);failed.set(k,r.error||'加载失败，请重试');
      if(['auth','quota','rate','stopped'].includes(r.code))break;
      continue;
     }
     const tokens=r.tokens.filter(t=>t.chain===k&&/^0x[0-9a-f]{40}$/.test(t.address)).map(t=>({
      k,ca:t.address,symbol:t.symbol,volume:t.volume,excluded:t.excluded,...brand.meta(t),
      cap:t.cap,peak:t.peak,holders:t.holders,smart:t.smart,bot:t.bot,
      dd:Number.isFinite(t.peak)&&t.peak>0&&Number.isFinite(t.cap)&&t.cap>=0&&t.cap<=t.peak?Number(((t.peak-t.cap)/t.peak*100).toFixed(10)):null,
      age:Number.isFinite(t.created)&&t.created>0&&t.created<=r.at?(r.at-t.created)/H:null
     }));
     failed.delete(k);snapshots.set(k,{tokens,at:r.at});
    }
   }catch{if(current(run))warning='无法读取榜单，请检查插件是否已加载最新版本和 API 配置。'}
   finally{if(current(run)){loading=false;prune();render()}}
  };
  $('#pickAdd').onclick=()=>{
   if(!picked.size||remaining()<0||loading||filterError||!d.open)return;
   const additions=[...picked.values()].map(t=>({k:t.k,ca:t.ca,symbol:t.symbol,...brand.meta(t)}));
   d.close();onAdd(additions,{replace:!append});
  };
  $('#pickCancel').onclick=$('#pickClose').onclick=()=>d.close();
  d.onclose=()=>{window.removeEventListener('resize',hideBatch);stop();channel.close();d.remove()};
  if(!('closedBy' in d)){
   const outside=e=>{
    const r=d.getBoundingClientRect();
    return e.target===d&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);
   };
   let backdrop=false;
   d.onpointerdown=e=>{backdrop=outside(e)};
   d.onclick=e=>{if(backdrop&&outside(e))d.close();backdrop=false};
  }
  d.showModal();render();
 }
 globalThis.MnTracePick=Object.freeze({open,tiles});
})();
