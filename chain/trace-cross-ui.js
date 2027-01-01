// One entry point. Selection, thresholds and saved snapshots stay local.
globalThis.MnTraceCrossUI=function(ctx){
 'use strict';
 const {$,all,esc,icon,tag,logo,chainName,networkTitles,coinName,coinKey,isCA,short,usd,ratio,time,toast,configured,hitChains,person,button,keep,notes,preview,detail,dialog,drawer,modal,errLabels,parseMoney,compactMoney,load,save}=ctx;
 const brand=MnTraceBrand,cap=MnTraceCross.maxCoins;
 const pane=$('#crossPane'),boards=MnTraceCross,ids=MnEvmNetworks.ids;
 const pageSizes=[15,50,100,0],sizePref='crossPageSize.1';
 const preferredSize=load(sizePref,50);
 let size=pageSizes.includes(preferredSize)?preferredSize:50;
 let latest=null,previous=null,data=null,chosen=[],rows=[],selected=new Set(),page=1,sort='count',order=-1,controller=null;
 let filter={minHits:2,profit:0,multiple:0},lastNet='bsc',expanded=false;
 const act=(k,label,cl='flat',extra='')=>`<button type="button" class="${cl}" data-cross="${k}" ${extra}>${label}</button>`;
 const sym=t=>esc(coinName(t));
 const clean=list=>[...new Map((Array.isArray(list)?list:[]).filter(t=>t&&isCA(t.ca)&&ids.includes(t.k||'bsc')).map(t=>[coinKey(t),{k:t.k||'bsc',ca:t.ca.toLowerCase(),symbol:String(t.symbol||'').slice(0,48),...brand.meta(t)}])).values()];
 const src=s=>clean(s?.tokens?.length?s.tokens:s?.config?.coins);
 const match=()=>data&&chosen.length>=2&&chosen.every(t=>data.tokens.some(x=>coinKey(t)===coinKey(x)));
 const week=MnTraceWeek({hitChains,chainName,onProfit});
 let weekFilter=null,weekMin=true,weekRun=null,weekNote='',weekSpent=0,weekSet=null,eligible=[],weekTimer;
 let view='summary',planName='',noteFilter='all';
 const draftKey='crossSelection.1';
 async function recover(){
  latest=await boards.read();previous=latest&&(latest.partial||!latest.found)?await boards.read('success'):null;
  data=latest;
 }
 async function init(){
  let error='';
  try{await Promise.all([recover(),week.restore(),notes.restore()])}catch{error=errLabels.STORAGE}
  const draft=load(draftKey,null);
  chosen=src(latest);
  if(draft&&draft.rev===(latest?.rev??null)&&Array.isArray(draft.coins)&&draft.coins.length<=cap){
    chosen=clean(draft.coins);
    if(Number.isInteger(draft.minHits))filter.minHits=Math.min(Math.max(2,draft.minHits),Math.max(2,chosen.length));
    for(const k of ['profit','multiple'])if(Number.isFinite(draft[k])&&draft[k]>=0)filter[k]=draft[k];
  }
  lastNet=chosen[0]?.k||ids[0];
  pane.innerHTML=`<div class="cxCard cxSetup">
   <div class="cxBar cxTitle"><h2>多链多币命中${act('fold','','cxFold','aria-controls="cxSource" aria-expanded="true"')}${act('info',icon('CircleHelp'),'cxHelp','aria-label="命中怎么算" title="命中怎么算"')}</h2>
    <div class="cxFlex"><span id="cxMore" hidden></span>${act('hot',icon('Flame')+'热门榜挑币','text')}${act('clear','清空','text')}</div></div>
   <div id="cxSource"></div>
   <div class="cxBar cxGo">
    <div class="cxFlex cxCriteria" role="group" aria-label="筛选命中钱包">
     <div class="cxCond"><label for="cxHits">至少命中</label>
      <div class="cxStep cxField">${act('less',icon('Minus'),'','aria-label="减少命中数"')}<input id="cxHits" type="number" inputmode="numeric" min="2" max="${cap}" step="1">${act('more',icon('Plus'),'','aria-label="增加命中数"')}</div></div>
     <div class="cxCond"><label for="cxProfit">单币利润 ≥</label>
      <div class="cxField"><span>$</span><input id="cxProfit" aria-label="最低单币总利润（美元）" type="text" autocomplete="off" max="1000000000000" maxlength="24" placeholder="不限" title="单币总利润必须为正，支持 500、2K、1.5M"></div></div>
     <div class="cxCond"><label for="cxMultiple" title="含本金倍数">单币倍数 ≥</label>
      <div class="cxField"><input id="cxMultiple" type="text" inputmode="decimal" autocomplete="off" maxlength="18" placeholder="不限" aria-label="最低单币倍数（含本金）"><span>×</span></div></div>
     <div class="cxCond cxWeekField"><label for="cxWeek">7 天已实现</label>
       <div class="cxField">${act('weekSign','≥','cxCompare','title="切换为不高于" aria-label="7 天已实现盈亏至少，点击切换为至多"')}<span>$</span><input id="cxWeek" type="text" maxlength="24" autocomplete="off" placeholder="不限" aria-label="7 天已实现盈亏（美元）" title="按命中链的全钱包已实现盈亏筛选，支持负数、0、2K、1.5M"></div></div>
     ${act('relax',icon('RotateCcw')+'重置','cxReset','title="恢复默认筛选" aria-label="恢复默认筛选"')}
    </div>
    <div class="cxFlex cxRun"><small id="cxBudget"></small>${act('start','查找交集','cxPrimary')}</div>
   </div><div id="cxFilterError" role="alert" hidden></div><div id="cxMessage" role="alert" hidden></div></div>
   <section class="cxCard cxData" hidden>
    <div class="cxBar cxTools"><div class="cxFlex"><h2>命中钱包 <span id="cxCount"></span></h2>${act('bots',icon('ShieldCheck')+'<span></span>','cxBotNote','id="cxBots" title="查看机器人地址剔除规则"')}</div>
     <div class="cxFlex cxExports"><div id="cxViews" role="group" aria-label="结果视图">
      ${act('summary','钱包汇总','','aria-pressed="true"')}${act('matrix','逐币矩阵','','aria-pressed="false"')}
     </div><small id="cxStamp"></small>${act('csv',icon('Download'),'iconBtn','aria-label="导出 CSV" title="导出 CSV"')}${act('copy',icon('Copy')+'复制新增','flat','title="只为未追踪且未备注的钱包生成新名称" aria-label="复制新增到 GMGN"')}</div></div>
    <div id="cxNotes" hidden><div id="cxNoteChips" role="group" aria-label="按 GMGN 名单筛选"></div>
    <small id="cxNoteStatus" role="status"></small>${act('checkNotes',icon('RefreshCw')+'核对 GMGN','text','title="临时打开 GMGN 追踪页，只读核对 EVM 追踪与备注。不会修改名单或使用你的 API 权重。"')}</div>
    <div id="cxStatus" role="status"></div><div id="cxWeekLine" hidden><small id="cxWeekInfo" role="status"></small>${act('weekLoad','','text','id="cxWeekLoad"')}</div><div id="cxBody"><div id="cxGrid"></div><div class="cxBar" id="cxFoot"></div></div>
   </section>`;
  for(const input of all('.cxCriteria input')){
   input.oninput=()=>filterInput(input,false);
   input.onblur=()=>filterInput(input,true);
   input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)input.blur()};
  }
  new ResizeObserver(fitCoins).observe($('#cxSource'));
  document.fonts.ready.then(fitCoins);
  // Update the grid only after the dialog or tab has a measurable width.
  setup();display();message(error);
 }
 function message(v=''){const el=$('#cxMessage');el.hidden=!v;el.textContent=v}
 function remember(){
   if(chosen.length<=cap)save(draftKey,{coins:chosen,rev:latest?.rev??null,...filter});
 }
 const maxHits=()=>Math.max(2,chosen.length);
 function controls(){
   $('#cxHits').max=maxHits();
   $('#cxHits').disabled=!!controller||chosen.length<=2;
   $('[data-cross=less]').disabled=!!controller||filter.minHits<=2;
   $('[data-cross=more]').disabled=!!controller||filter.minHits>=maxHits();
 }
 function syncFilters(){
   const vals={cxHits:filter.minHits,cxProfit:filter.profit?compactMoney(filter.profit):'',cxMultiple:filter.multiple||'',cxWeek:weekFilter===null?'':signed(weekFilter)};
   for(const input of all('.cxCriteria input')){
    input.value=vals[input.id];input.disabled=!!controller;input.removeAttribute('aria-invalid');
   }
   $('#cxFilterError').hidden=true;controls();
 }
 const signed=v=>(v<0?'-':'')+compactMoney(Math.abs(v));
 function comparison(){
   const b=$('[data-cross=weekSign]');
   b.textContent=weekMin?'≥':'≤';
   b.title=weekMin?'切换为不高于':'切换为不低于';
   b.setAttribute('aria-label','7 天已实现盈亏'+(weekMin?'至少，点击切换为至多':'至多，点击切换为至少'));
 }
 function parseWeek(input){
   const value=input.value.normalize('NFKC').trim().replace(/^−/,'-');
   if(!value)return {value:null};
   const raw=value.replace(/^[+-]/,'').trim();
   if(!raw||/^[+-]/.test(raw))return {error:'请填写 7 天已实现盈亏，例如 -500 或 2K。'};
   const parsed=parseMoney({required:true,value:raw,max:'1000000000000'});
   return parsed.error?parsed:{value:(value.startsWith('-')?-1:1)*parsed.value};
 }
 function filterInput(input,blur){
   if(controller)return;
   const hits=$('#cxHits'),profit=$('#cxProfit'),mult=$('#cxMultiple');
   if(blur&&input===hits){
    const v=hits.valueAsNumber;
    hits.value=Number.isInteger(v)?Math.min(maxHits(),Math.max(2,v)):filter.minHits;
   }
   const n=hits.valueAsNumber,p=parseMoney(profit),str=mult.value.trim().normalize('NFKC').replace(/[xX×]$/,'');
   const m=Number(str),weekInput=$('#cxWeek'),wv=parseWeek(weekInput);
   const errors=[!Number.isInteger(n)||n<2||n>maxHits()?'命中数应为 2 到 '+maxHits()+' 之间的整数。':'',
    p.error||'',mult.value.trim()&&(!/^(?:\d+\.?\d*|\.\d+)$/.test(str)||!Number.isFinite(m))?'请填写非负倍数。':'',wv.error||''];
   const err=errors.find(Boolean);
   [hits,profit,mult,weekInput].forEach((el,i)=>el.setAttribute('aria-invalid',!!errors[i]));
   const line=$('#cxFilterError');line.hidden=!err;line.textContent=err?err+' 仍显示上一次有效结果。':'';
   $('[data-cross=start]').disabled=!!err||chosen.length<2||chosen.length>cap;
   if(err)return;
   const amount=p.value||0;
   if(blur&&input===profit)profit.value=amount?compactMoney(amount):'';
   if(blur&&input===mult)mult.value=mult.value.trim()?str:'';
   // No second redraw on blur: the click following a threshold edit must still land.
   if(blur&&input===weekInput)weekInput.value=wv.value===null?'':signed(wv.value);
   if(n===filter.minHits&&filter.profit===amount&&filter.multiple===m&&weekFilter===wv.value)return;
   weekFilter=wv.value;
   filter={minHits:n,profit:amount,multiple:m};page=1;controls();remember();display();
 }
 function fitCoins(){
   const grid=$('#cxSource');
   if(!grid?.clientWidth||grid.hidden||!chosen.length)return;
   const tracks=getComputedStyle(grid).gridTemplateColumns.split(' '),width=parseFloat(tracks[0]);
   const pills=all('#cxSource .cxPill');
   // The invisible intrinsic width is independent of the current span.
   const spans=pills.map(el=>{
     const inner=el.querySelector('.cxInner'),range=document.createRange();
     range.selectNodeContents(inner.querySelector('bdi'));
     const nameWidth=range.getBoundingClientRect().width;
     const required=nameWidth+inner.querySelector('.cxMeta').offsetWidth+inner.querySelector('.tbToken').offsetWidth+
       2*parseFloat(getComputedStyle(inner).columnGap)+el.querySelector('.cxRemove').offsetWidth;
     const css=getComputedStyle(el);
     return tracks.length>1&&required+parseFloat(css.paddingLeft)+parseFloat(css.paddingRight)+parseFloat(css.columnGap)+2>width;
   });
   pills.forEach((el,i)=>el.classList.toggle('wide',spans[i]));
   const top=grid.getBoundingClientRect().top;
   const limit=2*pills[0].getBoundingClientRect().height+parseFloat(getComputedStyle(grid).rowGap);
   const outside=pills.map(el=>el.getBoundingClientRect().top-top>=limit-0.5);
   const extra=outside.filter(Boolean).length,clip=extra>0&&!expanded;
   // Clip by actual row geometry, including dense packing. Clipped buttons must not take focus.
   grid.style.maxHeight=clip?limit+'px':'';
   pills.forEach((el,i)=>{el.inert=clip&&outside[i]});
   const b=$('[data-cross=fold]');
   const label=clip?'展开剩余 '+extra+' 个代币':extra?'收起至两行':'已选 '+pills.length+' 个代币';
   b.disabled=!extra||!!controller;
   b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-expanded',!clip);
   const signature=[pills.length,extra,clip].join(':');
   if(b.dataset.fold!==signature){
    b.dataset.fold=signature;
    b.innerHTML=pills.length+(extra?(clip?' · 展开余下 '+extra:' · 收起')+icon(clip?'ChevronDown':'ChevronUp'):'');
   }
 }
 function fold(){
   const grid=$('#cxSource');
   $('[data-cross=fold]').hidden=!chosen.length;
   if(!chosen.length)grid.style.maxHeight='';
   else fitCoins();
 }
 function budget(){
   const n=chosen.length,rate=MnTraceSettings.plans[planName],line=$('#cxBudget');
   const hint=rate&&n>=2?' · '+planName:'';
   line.textContent=n>cap?'历史榜单超过 '+cap+' 个币，请先精简':n<2?'还需 '+(2-n)+' 个代币':n+' 币 · 榜单 '+(n*5)+' 权重，盈亏另计'+hint;
   line.title=(rate?planName+' 每秒最多 '+rate+' 权重，按套餐排队。':'')+'总利润榜每币 5 权重。查完按命中链自动补充 7 天盈亏，每链每 100 个地址另计约 3 权重。';
 }
 function setup(){
   const n=chosen.length;
   selected=new Set(chosen.map(coinKey));
   const add=act('edit',icon('Plus')+(n?'添加合约':'粘贴代币合约'),'cxAdd');
   $('#cxMore').hidden=!n;
   $('#cxMore').innerHTML=n?add:'';
   $('#cxSource').innerHTML=chosen.map((t,i)=>{
     const content=`<span class="cxInner">${brand.token(t)}<bdi>${sym(t)}</bdi><span class="cxMeta">${brand.badge(t)}${tag(t.k)}</span></span>`;
     const title=esc([coinName(t),t.pool,t.platform,chainName(t.k),t.ca,'编辑'].filter(Boolean).join(' · '));
     return `<span class="cxPill" style="${brand.tint(t)}">${act('edit',content,'cxCoin',`data-cxnet="${t.k}" title="${title}"`)}${act('remove',icon('X'),'cxRemove',`data-cxi="${i}" aria-label="移除 ${sym(t)}"`)}</span>`;
   }).join('')+(!n?add+'<small>按链添加 2–'+cap+' 个代币，支持跨链查找</small>':'');
   $('[data-cross=clear]').hidden=!n;
   budget();
   for(const b of all('.cxSetup button'))b.disabled=!!controller;
   fold();
   const start=$('[data-cross=start]');
   start.disabled=!controller&&(n<2||n>cap);
   start.innerHTML=controller?'保存并停止':match()?icon('RefreshCw')+'刷新榜单':icon('Layers')+'查找交集';
   syncFilters();message();
 }
 function setHits(n){
   filter.minHits=Number.isInteger(n)?Math.min(maxHits(),Math.max(2,n)):filter.minHits;
   page=1;syncFilters();remember();display();
 }
 function setCoins(arr,keepOpen=false){
   stopWeek();weekNote='';weekSpent=0;expanded=keepOpen&&expanded;chosen=clean(arr);
   filter.minHits=Math.min(maxHits(),filter.minHits);
   page=1;setup();remember();display();
 }
 function edit(k=lastNet,append=false){
   dialog('cxEdit','添加代币合约',`<div id="cxChain" role="group" aria-label="合约所在网络">${MnTracePick.tiles()}</div><small>切换链后可继续粘贴，保留已填内容</small>
    ${ids.map(x=>`<textarea data-cxinput="${x}" aria-label="${chainName(x)} 合约" spellcheck="false" placeholder="每行一个 CA，地址后可加币名" hidden>${esc(chosen.filter(t=>t.k===x).map(t=>[t.ca,t.symbol].filter(Boolean).join(' ')).join('\n'))}</textarea>`).join('')}
    <div id="cxDraft"></div><p id="cxInvalid" role="alert"></p>${act('commit','确认选择','cxPrimary')}`);
   $('#cxChain').onclick=e=>{const b=e.target.closest('[data-net]');if(b)switchEdit(b.dataset.net)};
   all('[data-cxinput]').forEach(a=>a.oninput=countDraft);
   if(append)for(const a of all('[data-cxinput]'))if(a.value)a.value+='\n';
   switchEdit(k);countDraft();
 }
 const lines=a=>a.value.split(/[\r\n,，;；]+|\s+(?=0x[a-f0-9]{40}\b)/i).map(l=>l.trim()).filter(Boolean);
 function countDraft(){
   $('#cxInvalid').textContent='';
   const counts=all('[data-cxinput]').map(a=>[a.dataset.cxinput,new Set(lines(a).map(s=>s.split(/\s/)[0].toLowerCase())).size]).filter(([,n])=>n);
   const total=counts.reduce((sum,[,n])=>sum+n,0);
   $('#cxDraft').innerHTML=counts.length?'<small>已选 '+total+' / '+cap+'</small>'+counts.map(([k,n])=>act('editNet',tag(k)+n,'text','data-cxnet="'+k+'"')).join(''):`<small>支持 ${ids.length} 条 EVM 链，最多 ${cap} 个，同链合约自动去重。</small>`;
 }
 function switchEdit(k){
   $('#cxChain').dataset.current=k;
   for(const b of all('#cxChain [data-net]'))b.setAttribute('aria-pressed',b.dataset.net===k);
   for(const a of all('[data-cxinput]')){a.hidden=a.dataset.cxinput!==k;if(!a.hidden){a.focus();a.setSelectionRange(a.value.length,a.value.length);a.scrollTop=a.scrollHeight}}
 }
 function commit(){
   const out=new Map();
   for(const a of all('[data-cxinput]')){
     const k=a.dataset.cxinput;
     for(const line of lines(a)){
       const [address,...label]=line.split(/\s+/),ca=address.toLowerCase();
       if(!isCA(ca)||label.some(x=>/^0x/i.test(x))){switchEdit(k);$('#cxInvalid').textContent=chainName(k)+' 有无效合约，请检查。';return}
       out.set(k+':'+ca,{k,ca,symbol:label.join(' ').slice(0,48),...brand.meta(chosen.find(t=>t.k===k&&t.ca===ca))});
     }
   }
   if(!out.size||out.size>cap){$('#cxInvalid').textContent='一次可添加 1–'+cap+' 个合约。';return}
   lastNet=$('#cxChain').dataset.current;modal.close();setCoins([...out.values()]);
 }
 function progress(s){
   $('#cxCount').textContent='';$('#cxStamp').textContent='';
   $('.cxTools').hidden=true;$('#cxNotes').hidden=true;
   const plan=s.plan||planName,rate=MnTraceSettings.plans[plan];
   const queue=rate?plan+' · '+rate+' 权重/秒上限 · ':'';
   $('#cxStatus').innerHTML=`<div class="cxBar"><b>${esc(s.stage)} · ${s.done}/${s.total}</b><small>${esc(queue)}已用 ${s.spent} 权重 · ${s.requests} 次请求</small></div><progress value="${s.done}" max="${s.total||1}"></progress><small>请保持此页打开。每完成一个榜单自动保存，可随时停止后续查。</small>`;
 }
 async function run(resume){
   if(controller){controller.abort();return}
   if(!resume){
     if(chosen.length<2||chosen.length>cap)return message('请选择 2–'+cap+' 个合约。');
     if(latest?.partial&&!confirm('查询新的榜单会替换上次未完成的交集进度。继续吗？'))return;
   }
   stopWeek();weekNote='';weekSpent=0;$('#cxWeekLine').hidden=true;
   controller=new AbortController();setup();
   $('.cxData').hidden=false;$('#cxBody').hidden=true;
   for(const b of all('.cxTools button'))b.disabled=true;
   progress({stage:'准备读取总利润榜',done:0,total:chosen.length,spent:0,requests:0});
   let err='';
   try{
     const settings=await configured();
     if(!settings){err='请在链上工具右下角的「API 设置」中保存 Key 并授权直连 GMGN。';return}
     const config={mode:'custom',networks:[...new Set(chosen.map(t=>t.k))],coins:chosen};
     const permit=globalThis.WtpUsage?.marker()
     if(permit)WtpUsage.record('active','hunt_start')
     latest=await boards.scan({config,apiKey:settings.apiKey,plan:settings.plan,signal:controller.signal,
       resume:resume?latest:null,expected:latest?.rev??null,onProgress:progress});
     if(permit&&permit===WtpUsage.marker()&&!latest.partial)WtpUsage.record('hunt_ok')
     data=latest;
     previous=data.partial||!data.found?await boards.read('success'):null;
     if(resume){chosen=src(data);filter.minHits=Math.min(maxHits(),filter.minHits)}
     remember();
   }catch(e){
     err=e?.code==='STALE'?'本机进度或 API 配置有变化，请核对后再试。':errLabels[e?.code]||'查询中断，请检查网络后再试。';
     try{await recover()}catch{err=errLabels.STORAGE}
   }finally{
     const complete=!err&&!controller.signal.aborted&&data===latest&&data?.phase==='done'&&!data.partial;
     controller=null;page=1;setup();display();message(err);
     if(complete&&eligible.length)void loadWeek();
   }
 }

 function refreshNotes(){
   if(!controller&&$('#cxGrid')){
     const grid=$('#cxGrid'),top=grid.scrollTop;
     display();grid.scrollTop=top;
   }
 }
 function renderNotes(){
   const wrap=$('#cxNotes'),sync=$('[data-cross=checkNotes]'),status=$('#cxNoteStatus');
   const {counts}=notes.batch(rows),verified=notes.active;
   const options={all:'全部',tracked:'已追踪',note:'仅备注',new:'仅显示未备注未追踪'};
   if(!verified&&!notes.busy)noteFilter='all';
   wrap.hidden=!eligible.length;
   sync.disabled=notes.busy;
   sync.innerHTML=icon('RefreshCw')+(notes.busy?'核对中…':verified?'重新核对':'核对 GMGN');
   status.textContent=notes.busy?'正在核对两份名单，请保持在本页':notes.error||notes.stamp||'核对追踪和备注，保护已有名称';
   status.classList.toggle('mnWarn',!!notes.error);
   $('#cxNoteChips').innerHTML=Object.entries(options).filter(([k])=>verified||k==='new').map(([k,label])=>{
     const n=k==='all'?rows.length:counts[k];
     return act('noteFilter',label+(verified?' <span>'+n+'</span>':''),'mnChip',
       'data-note="'+k+'" aria-pressed="'+(noteFilter===k)+'" '+(notes.busy?'disabled':''));
   }).join('');
   if(verified&&noteFilter!=='all')rows=rows.filter(w=>notes.lookup(w.address).kind===noteFilter);
   if(notes.busy)$('[data-cross=csv]').disabled=true;
   const copy=$('[data-cross=copy]');
   copy.disabled=notes.busy||!rows.length||verified&&(!counts.new||!['all','new'].includes(noteFilter));
   copy.innerHTML=icon('Copy')+'复制新增到 GMGN'+(verified?' · '+(noteFilter==='tracked'||noteFilter==='note'?0:counts.new):'');
   copy.title=verified?'跳过已追踪 '+counts.tracked+' 个、仅备注 '+counts.note+' 个。复制前再次核对。':'先核对 GMGN，再预览新增名单。';
 }
 function display(){
   const status=$('#cxStatus'),s=data,old=s!==latest;
   $('#cxWeekLine').hidden=true;$('#cxNotes').hidden=true;eligible=[];
   status.innerHTML='';$('#cxStamp').textContent='';$('#cxCount').textContent='';
   $('#cxGrid').onscroll=null;$('#cxFoot').innerHTML='';rows=[];
   $('.cxData').hidden=!s;
   if(!s){$('#cxGrid').replaceChildren();return}
   const same=match();
   $('#cxBody').hidden=!same;
   $('.cxTools').hidden=!same;
   if(!same){
     $('#cxGrid').replaceChildren();
     status.innerHTML=`<div class="cxBar"><small>${old?'上次完整榜单':'最近一次查询'} · ${time(s.at/1000)} · ${s.tokens.length} 个币${s.partial?' · 未完成':''}</small>
      ${act('restore','恢复上次选择','text')}${!old&&s.partial?act('resume','续查未完成项'):''}</div>`;
     return;
   }
   const errors=[...s.failures.filter(x=>!x.ca||selected.has(coinKey(x))).map(x=>chainName(x.k)+' '+(x.ca?coinName(x):'成交榜')+' · '+x.reason),
     ...s.ranks.filter(x=>x.status==='empty').map(x=>chainName(x.k)+' 成交榜为空')];
   const usable=s.tokens.filter(t=>selected.has(coinKey(t))&&t.status==='ok').length;
   const more=previous&&previous.id!==latest.id?act('switch',old?'回到最近进度':'上次完整榜单','text'):'';
   const retry=!old&&s.partial?act('resume',icon('RefreshCw')+'只查未完成项'):'';
   $('#cxStamp').textContent=(old?'上次完整榜单 · ':'')+time(s.at/1000)+' · '+s.spent+' 权重';
   if(more||retry||errors.length||usable<selected.size){
     status.innerHTML=`<div class="cxBar"><small>${usable} / ${selected.size} 个榜有数据${s.partial?' · 部分结果':''}</small><div class="cxFlex">${more}${retry}</div></div>${errors.length?' <p class="cxWarn">'+esc(errors.join('　'))+'</p>':''}`;
   }
   const removed=boards.botAddresses(s,{selected}).size;
   $('#cxBots span').textContent='已剔除 '+removed+' 个机器人地址';
   eligible=boards.compute(s,{...filter,selected});
   for(const w of eligible){w.cross=true;w.to=Math.floor(s.at/1000)}
   renderWallets(usable);
 }
 // Reuse the current hit set. A late reply can update the same wallet in
 // another selection, but must never reopen a drawer or reset the filters.
 function onProfit(address,chain){
   if(controller||!eligible.length||!weekSet?.byAddress.get(address)?.chains.includes(chain))return;
   const grid=$('#cxGrid'),top=grid.scrollTop;
   renderWallets();
   grid.scrollTop=top;
 }
 function renderWallets(usable=0){
   weekSet=week.snapshot(eligible);
   renderWeek();
   $('#cxGrid').onscroll=null;$('#cxFoot').replaceChildren();
   rows=weekFilter===null?eligible.slice():eligible.filter(w=>{
     const amount=weekly(w);
     return Number.isFinite(amount)&&(weekMin?amount>=weekFilter:amount<=weekFilter);
   });

   $('#cxBots').disabled=false;
   for(const el of all('#cxViews button'))el.disabled=false;
   for(const el of all('.cxExports button'))el.disabled=!rows.length||exporting&&el.dataset.cross==='csv';
   const beforeNotes=rows.length;
   renderNotes();
   $('#cxCount').textContent=rows.length;
   $('#cxViews').hidden=!rows.length;
   if(!rows.length){
     if(beforeNotes){
       $('#cxGrid').innerHTML='<div class="cxEmpty">没有符合当前名单筛选的钱包。 '+act('noteFilter','显示全部','text','data-note="all"')+'</div>';
       return;
     }
     if(eligible.length){
       $('#cxGrid').innerHTML='<div class="cxEmpty">'+(weekRun?'正在查询 7 天已实现盈亏…':weekSet.known===0?'还没有完整的 7 天数据。':'没有钱包符合 7 天盈亏条件。')+' '+act('clearWeek','清除盈亏条件','text')+'</div>';
       return;
     }
     const enough=usable>=filter.minHits;
     const relax=filter.minHits>2||filter.profit||filter.multiple;
     $('#cxGrid').innerHTML=`<div class="cxEmpty">${!enough?'有效榜单少于命中门槛，请检查空榜或失败项。':relax?'没有钱包符合这些条件。':'这组利润榜里没有重复盈利的钱包，试试换一个代币。'} ${relax?act('resetEmpty','恢复默认条件','text'):''}</div>`;
     return;
   }
   matrix();
 }
 function stopWeek(){
   weekRun?.abort();weekRun=null;
 }
 function resetWeek(){
   stopWeek();week.clear();weekSpent=0;weekNote='';
   if(drawer.dataset.kind==='cxWallet'&&drawer.open)drawer.close();
   if(!controller&&$('#cxWeekLine'))display();
 }
 const weekly=w=>weekSet?.byAddress.get(w.address)?.value??null;
 function renderWeek(progress=''){
   clearTimeout(weekTimer);
   const box=$('#cxWeekLine'),button=$('#cxWeekLoad');
   box.hidden=!eligible.length;
   if(box.hidden)return;
   const {known,oldest,jobs}=weekSet;
   const info=$('#cxWeekInfo');
   const stamp=oldest?time(oldest/1000).slice(-5):'';
   const note=weekRun?progress||'查询中':!jobs.length?'':weekNote;
   // Old values remain a dated snapshot until an explicit action refreshes it.
   // Time alone never consumes quota, reorders rows or discards a selection.
   if(oldest&&!weekRun){
     weekTimer=setTimeout(()=>{
       if(controller||weekRun||box.hidden)return;
       const missing=week.snapshot(eligible).jobs.length;
       if(!missing)return;
       button.hidden=false;
       button.textContent='更新 7 天盈亏 · 约 '+missing*3+' 权重';
     },Math.max(1,oldest+week.ttl-Date.now()+20));
   }
   info.textContent=['7 天已实现',known+'/'+eligible.length+' 个钱包',stamp&&stamp+' 更新',weekSpent?weekSpent+' 权重':'',note].filter(Boolean).join(' · ');
   info.title='按命中链统计整个钱包的已实现盈亏，每条链只计一次。数据不全显示 —，不参与盈亏筛选。更新时间取最早一笔快照，UTC+8。';
   button.hidden=!jobs.length&&!weekRun;
   button.textContent=weekRun?'停止补查':'补查'+(known?'缺失':'7 天盈亏')+' · 约 '+jobs.length*3+' 权重';
   button.title=weekRun?'停止后续批次，保留已查数据':'只查缺失或已过期的链和钱包，每链每批最多 100 个地址';
 }
 async function loadWeek(){
   if(weekRun||controller||!eligible.length)return;
   const plan=week.snapshot(eligible);
   if(!plan.jobs.length)return;
   const active=new AbortController();weekRun=active;weekNote='';weekSpent=0;
   const update=(n,total,spent,wait)=>{
     if(active!==weekRun)return;
     weekSpent=spent;renderWeek('第 '+Math.min(n+1,total)+' / '+total+' 批'+(wait?' · 等待 '+wait+' 秒后重试':''));
   };
   display();update(0,plan.jobs.length,0);
   try{
     const result=await week.batch(plan.jobs,active.signal,update);
     if(active!==weekRun)return;
     weekSpent=result.weight;weekNote=result.message;
   }catch{if(active===weekRun)weekNote='暂时无法读取，可重试'}
   finally{
     if(active===weekRun){
       weekRun=null;
       if(!weekNote&&week.snapshot(eligible).jobs.length)weekNote='部分数据缺失';
       const grid=$('#cxGrid'),top=grid.scrollTop;
       display();grid.scrollTop=top;
     }
   }
 }
 function weekCell(w){
   const v=weekSet.byAddress.get(w.address),valid=Number.isFinite(v.value);
   const names=v.chains.map(chainName).join(' / ');
   const caption=valid?(v.chains.length===1?names:v.chains.length+' 条命中链'):v.count?v.count+'/'+v.chains.length+' 条链':weekRun?'查询中':'暂无数据';
   const title=names+' · '+(valid?cash(v.value)+' · '+time(v.at/1000,true)+' UTC+8':'缺少完整的 7 天数据');
   return `<td class="cxWeekly ${!valid?'cxMuted':v.value>0?'cxGain':v.value<0?'cxLoss':''}" title="${esc(title)}"><b>${esc(amount(v.value))}</b><small>${esc(caption)}</small></td>`;
 }
 const meter=w=>`<span class="cxMeter" aria-hidden="true"><i style="width:${100*w.rate}%"></i></span>`;
 const fmt=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const cash=n=>!Number.isFinite(n)?'—':n&&Math.abs(n)<.01?(n<0?'−':'+')+'< $0.01':(n<0?'−':n>0?'+':'')+'$'+fmt.format(Math.abs(n));
 const amount=n=>Number.isFinite(n)&&Math.abs(n)>=1e6?usd(n):cash(n);
 const factor=n=>Number.isFinite(n)&&Math.abs(n)>=1e5?new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(n)+'×':ratio(n);
 function head(k,text){
   const active=sort===k,asc=active&&order===1;
   const state=active?(asc?'ascending':'descending'):'none';
   const attrs=`data-cxkey="${k}" title="按${text}${active&&!asc?'从低到高':'从高到低'}排序"`;
   return `<th scope="col" data-sort="${k}" aria-sort="${state}">${act('sort',text+icon(active?(asc?'ArrowUp':'ArrowDown'):'ChevronsUpDown'),'cxSorter',attrs)}</th>`;
 }
 function quote(t){
   if(!t.rank)return `<td class="cxMuted" title="${esc(t.reason)}">${t.status==='missing'?'—':esc(t.reason)}</td>`;
   const cls=t.ok?'cxGain':t.profit<0?'cxLoss':'cxMuted';
   return `<td class="${cls}" title="榜内 #${t.rank} · ${esc(cash(t.profit))} · ${esc(t.reason||'命中')}"><b>${esc(usd(t.profit))}</b><small>${factor(t.multiple)}</small></td>`;
 }
 // A fully expanded 100-token matrix can contain over 500,000 cells.
 // Keep the table header and intersecting rows mounted when scrolling.
 function virtualRows(grid,tbody,columns,drawRow){
   const height=49,over=9;
   const spacer=()=>{
     const tr=tbody.insertRow();
     tr.className='cxSpace';tr.setAttribute('aria-hidden','true');
     const td=tr.insertCell();td.colSpan=columns;
     return td;
   };
   const before=spacer(),after=spacer();
   const list=rows;
   let start=-1,end=-1;
   function paint(){
     const first=Math.max(0,Math.floor(grid.scrollTop/height));
     const last=Math.min(list.length,first+Math.ceil(grid.clientHeight/height)+1);
     if((start===0||first>=start+3)&&(end===list.length||last<=end-3))return;
     const a=Math.max(0,first-over),b=Math.min(list.length,last+over);
     if(start===a&&end===b)return;
     const overlap=start>=0&&a<end&&b>start;
     // Diff only the two edges to retain row buttons, avatars and focus.
     while(start>=0&&start<end&&(!overlap||start<a)){
       before.parentNode.nextElementSibling.remove();start++;
     }
     while(start<end&&end>b){
       after.parentNode.previousElementSibling.remove();end--;
     }
     const segment=(lo,hi)=>list.slice(lo,hi).map((w,i)=>drawRow(w,lo+i)).join('');
     if(overlap&&a<start)before.parentNode.insertAdjacentHTML('afterend',segment(a,start));
     if(!overlap||b>end)after.parentNode.insertAdjacentHTML('beforebegin',segment(overlap?end:a,b));
     before.style.height=(a*height)+'px';
     after.style.height=((list.length-b)*height)+'px';
     start=a;end=b;
   }
   after.style.height=list.length*height+'px';
   grid.onscroll=paint;
   paint();
 }
 function matrix(){
   const grid=$('#cxGrid'),full=view==='matrix',pos=grid.dataset.view===view?grid.scrollLeft:0;
   grid.dataset.view=view;
   for(const b of all('#cxViews button'))b.setAttribute('aria-pressed',b.dataset.cross===view);
   const list=full?data.tokens.filter(t=>selected.has(coinKey(t))):[];
   const pages=size?Math.max(1,Math.ceil(rows.length/size)):1;page=Math.min(pages,Math.max(1,page));
   const from=(page-1)*size;
   // Sort the whole filtered list before pagination. Copy and CSV use this same order.
   rows.sort((a,b)=>{
    const left=sort==='week'?weekly(a):a[sort],right=sort==='week'?weekly(b):b[sort];
    if(Number.isFinite(left)!==Number.isFinite(right))return Number.isFinite(left)?-1:1;
    return (left-right)*order||b.count-a.count||b.profit-a.profit||a.address.localeCompare(b.address);
   });
   const widths=list.map(t=>{
    const w=Array.from(coinName(t)).reduce((sum,c)=>sum+(c.charCodeAt(0)>127?13:9),t.k==='xlayer'?100:86);
    return `<col style="width:max(var(--assetWidth),${Math.min(w,226)}px)">`;
   });
   grid.onscroll=null;
   const drawRow=(w,index)=>`<tr aria-rowindex="${index+2}" tabindex="0" data-id="${w.address}" data-count="${w.count}" data-profit="${w.profit??''}" aria-label="查看 ${short(w.address)} 的钱包明细">
    <td><div class="cxWho">${person(w)}${book(w)}</div></td>
    <td><b>${w.count}<em> / ${w.total}</em></b>${meter(w)}</td>
    <td class="cxGain" title="${esc(cash(w.profit))} · ${ratio(w.multiple)}"><b>${esc(amount(w.profit))}</b></td>
    ${weekCell(w)}<td class="cxFactor" title="命中代币合并计算，含本金"><b>${factor(w.multiple)}</b></td>${full?w.items.map(quote).join(''):''}</tr>`;
   const virtual=!size&&rows.length>100;
   const visible=virtual?'':rows.slice(from,size?from+size:undefined).map(drawRow).join('');
   grid.innerHTML=`<table aria-label="多链多币命中" aria-rowcount="${size?Math.min(size,rows.length-from)+1:rows.length+1}"><colgroup><col><col><col><col class="cxWeekly"><col class="cxFactor">${widths.join('')}</colgroup>
    <thead><tr><th scope="col">钱包</th>${head('count','命中')}${head('profit','命中利润合计')}${head('week','7 天已实现')}${head('multiple','综合倍数')}${list.map(t=>`<th scope="col" class="cxAsset" style="${brand.tint(t)}" title="${sym(t)} · ${chainName(t.k)} · ${esc(t.ca)}"><span class="cxAssetName">${brand.token(t)}<bdi>${sym(t)}</bdi>${tag(t.k)}</span></th>`).join('')}</tr></thead><tbody>${visible}</tbody></table>`;
   grid.scrollTop=0;grid.scrollLeft=pos;
   if(virtual)virtualRows(grid,grid.querySelector('tbody'),5+list.length,drawRow);
   const pager=pages>5?'<input id="cxPage" type="text" inputmode="numeric" maxlength="5" title="输入页码后回车" aria-label="跳转页码" value="'+page+'">':page;
   const range=size&&pages>1?(from+1)+'–'+Math.min(from+size,rows.length)+' / ':'';
   const picker=`<label class="cxPageLabel">每页<select id="cxPageSize" aria-label="每页显示钱包数量">${pageSizes.map(n=>'<option value="'+n+'"'+(size===n?' selected':'')+'>'+(n||'全部')+'</option>').join('')}</select></label>`;
   $('#cxFoot').innerHTML=`<small>${range}${rows.length} 个钱包<span> · 点击行查看明细</span></small><div class="cxFlex">${picker}${pages>1?act('prev',icon('ChevronLeft'),'iconBtn','aria-label="上一页" '+(page===1?'disabled':''))+' '+pager+' / '+pages+' '+act('next',icon('ChevronRight'),'iconBtn','aria-label="下一页" '+(page===pages?'disabled':'')):''}</div>`;
 }
 function book(w){return button('bookmark',keep(w)?'BookmarkCheck':'Bookmark',keep(w)?'取消收集':'收集地址',keep(w)?'marked':'')}
 function wallet(key){return rows.find(w=>w.address===key)}

 function bookmarks(){
   const active=drawer.querySelector('.traceTitle[data-id] [data-act=bookmark]');
   if(active)active.outerHTML=book({address:active.closest('[data-id]').dataset.id});
   for(const b of all('#cxGrid [data-act=bookmark]')){
    const w=wallet(b.closest('[data-id]').dataset.id);if(w)b.outerHTML=book(w);
   }
 }
 function profitCard(t){
   const roi=Number.isFinite(t.multiple)?(t.multiple>1?'+':'')+((t.multiple-1)*100).toFixed(2)+'%':'—';
   const url=`https://gmgn.ai/${t.k}/token/${t.ca}`;
   return `<details class="profitCard" style="${brand.tint(t)}" data-profit="${t.profit}">
    <summary title="展开已实现与未实现盈亏">
     <span class="cxTicker" title="${sym(t)} · ${t.ca}">${brand.token(t)}<bdi>${sym(t)}</bdi><span class="cxMeta">${brand.badge(t)}${tag(t.k)}</span></span>
     <b class="cxGain" title="${esc(cash(t.profit))}">${esc(amount(t.profit))}</b>${icon('ChevronDown')}
     <small class="cxRank">总利润榜 #${t.rank??'—'}</small>
     <small class="cxRoi" title="收益率 · 含本倍数">${roi}<b>${factor(t.multiple)}</b></small>
    </summary>
    <div class="cxExpansion">
     <span><small>已实现</small><b>${esc(cash(t.realized))}</b></span>
     <span><small>未实现</small><b>${esc(cash(t.unrealized))}</b></span>
     <div class="cxTokenId">${sym(t)} · ${chainName(t.k)} · ${esc(t.ca)}</div>
     <div class="cxBar"><small>${time(t.at/1000,true)} UTC+8</small>
      <a href="${url}" target="_blank" rel="noreferrer noopener" title="在 GMGN 打开 ${sym(t)}">打开 GMGN ${icon('ArrowUpRight')}</a></div>
    </div></details>`;
 }
 function openDetail(w){
   const profitable=w.items.filter(t=>Number.isFinite(t.profit)&&t.profit>0).sort((a,b)=>b.profit-a.profit);
   const hit=profitable.filter(t=>!t.reason&&t.ok!==false);
   const more=profitable.filter(t=>t.reason||t.ok===false);
   const group=(items,title,caption)=>items.length?`<div class="cxGroup"><strong>${title}</strong>${items.length}<span>${caption}</span></div>${items.map(profitCard).join('')}`:'';
   dialog('cxWallet','钱包明细',`<section class="cxWalletHead"><div class="idTop" data-id="${w.address}">${person(w,true)}
    <div class="walletLinks">${hitChains(w).map(k=>`<a class="flat" target="_blank" title="打开 GMGN · ${chainName(k)} 钱包" rel="noreferrer noopener" href="https://gmgn.ai/${k}/address/${w.address}">${chainName(k)} ${icon('ArrowUpRight')}</a>`).join('')}</div></div>
    <small class="identityHint" hidden></small>
    <div class="cxSummary"><div><small>命中</small><b>${w.count}<em> / ${w.total}</em></b></div>
     <div><small>含本倍数</small><b title="${ratio(w.multiple)}">${factor(w.multiple)}</b></div>
     <div><small>命中利润合计</small><b class="cxGain" title="${esc(cash(w.profit))}">${esc(amount(w.profit))}</b></div></div></section>
    <div class="cxProfits">${group(hit,'盈利代币','利润从高到低')}${group(more,'其他盈利','未达门槛，不计入合计')}
    <p>${time(w.to)} · 总利润含浮动盈亏，倍数含本金。</p></div>`,drawer);
   MnWalletPerformance.mount({drawer,w,hit,chains:hitChains(w),chainName,
     fetchStats:(chain,period,force)=>week.stats(w.address,chain,period,force)});
   const title=drawer.querySelector('.traceTitle');
   title.dataset.id=w.address;
   title.querySelector('h2').insertAdjacentHTML('afterend',book(w));
 }
 let exporting=false;
 async function csv(){
   if(exporting||notes.busy||!rows.length)return;
   const list=rows.slice(),stats=weekSet.byAddress,trigger=$('[data-cross=csv]');
   exporting=true;trigger.disabled=true;
   try{await buildCsv(list,stats,trigger)}
   catch{toast('导出失败，请重试或缩小筛选范围')}
   finally{
     exporting=false;trigger.disabled=!!controller||notes.busy||!rows.length;
     trigger.innerHTML=icon('Download');trigger.title='导出 CSV';
   }
 }
 async function buildCsv(list,stats,trigger){
   const line=values=>values.map(v=>'"'+(typeof v==='string'&&/^[\s]*[=+@-]/.test(v)?"'":'')+String(v??'').replaceAll('"','""')+'"').join(',');
   const parts=['\ufeff'],lines=[line(['钱包','命中数','选币数','命中利润合计','链','合约','币名','榜内排名','总利润','收益率(%)','含本金倍数','状态','快照(UTC+8)','钱包7天已实现盈亏(USD)','盈亏统计链','盈亏更新时间(UTC+8)','综合倍数'])];
   let done=0,stamp=performance.now();
   for(const w of list){
     const chains=hitChains(w).map(chainName).join('/'),entry=stats.get(w.address);
     done++;
     const tail=[entry.value,chains,entry.at?time(entry.at/1000,true):'',w.multiple];
     for(const t of w.items)lines.push(line([w.address,w.count,w.total,w.profit,chainName(t.k),t.ca,t.symbol,t.rank,t.profit,t.multiple==null?null:(t.multiple-1)*100,t.multiple,t.reason||'命中',t.at?time(t.at/1000,true):'',...tail]));
     if(lines.length>=2000){parts.push(new Blob([lines.join('\r\n')+'\r\n']));lines.length=0}
     if(performance.now()-stamp>30){
       trigger.title='导出中 '+done+' / '+list.length;
       trigger.innerHTML='<small>'+Math.floor(done/list.length*100)+'%</small>';
       // Yield during large exports. Order and values come from the click-time snapshot.
       await new Promise(resolve=>setTimeout(resolve,0));stamp=performance.now();
     }
   }
   if(lines.length)parts.push(lines.join('\r\n'));
   const a=document.createElement('a');a.download='多链多币命中-总利润榜.csv';a.href=URL.createObjectURL(new Blob(parts,{type:'text/csv;charset=utf-8'}));a.click();globalThis.WtpUsage?.record('active','hunt_export');setTimeout(()=>URL.revokeObjectURL(a.href),1500);
 }

 document.addEventListener('click',e=>{
   const target=e.target.closest('button');
   if(!target){const tr=e.target.closest('#cxGrid tr[data-id]');if(tr&&!controller)detail(wallet(tr.dataset.id));return}
   const {cross:k,cxnet:net,cxi,cxkey}=target.dataset;
   if(!k||target.disabled)return;
   if(k==='start')return run(false);
   if(controller)return;
   switch(k){
     case 'checkNotes':return notes.sync();
     case 'noteFilter':{
       const desired=target.dataset.note;
       if(!notes.active&&desired!=='all'){
         void notes.sync().then(ok=>{if(ok&&!controller){noteFilter=desired;page=1;display()}});
         return;
       }
       noteFilter=desired;page=1;return display();
     }
     case 'resume':return run(true);
     case 'info':return dialog('logic','命中怎么算',`<p>取每个币在 GMGN 总利润榜的前 100 个地址。排除已标注的池子及明确标记的机器人地址后，钱包在某个币上总利润为正并达到你设置的门槛，就算命中一次。</p>
      <p>同一个钱包跨 EVM 链合并，代币按链与合约区分。命中 3/4 表示挑选的 4 个币中有 3 个达标。</p>
      <p>合计只计命中的币，包含浮动盈亏。综合倍数按命中币的总投入计算，含本金。投入 $100、总利润 $200 记为 3×。未上榜无法判断是否交易或亏损。</p>
      <p>7 天已实现盈亏按钱包的命中链汇总，包含这些链的所有代币。任一命中链缺数据就显示 —，排序置底，启用盈亏筛选时跳过。点击 ≥ 可切换为 ≤。</p>
      <p>查榜每币 5 权重。完整查询后自动查 7 天盈亏，每条命中链每 100 个地址约 3 权重。旧榜单可单独补查，修改筛选不发请求。</p>
      <p>明细按链查询胜率、交易币数等完整战绩，每次约 3 权重。7 天已实现盈亏同步到总表，10 分钟内补查跳过已获取的地址和链。30 天战绩单独计算。缺失的 X 资料另查约 1 权重，重试另计。</p>`);
     case 'bots':return dialog('cxBots','机器人地址过滤',`<p>在当前选择的代币榜单中，按地址去重。若本次榜单快照中有明确的机器人标签，整个地址都从多币结果、复制和 CSV 导出中剔除。</p><p>不靠钱包名或交易频率推测。仅使用交易工具不视为机器人，缺少标签时保留地址。历史快照和已收集名单不会被删除。</p>`);
     case 'fold':expanded=!expanded;return fold();
     case 'summary':case 'matrix':{
       if(view===k||!rows.length)return;
       const grid=$('#cxGrid'),y=grid.scrollTop;
       view=k;matrix();grid.scrollTop=y;return;
     }
     case 'hot':
       return MnTracePick.open({coins:chosen.map(t=>({...t})),chain:lastNet,onAdd:(items,{replace=false}={})=>{
         if(!items.length)return;
         const next=clean(replace?items:[...chosen,...items]);
         if(next.length>cap)return message('最多选择 '+cap+' 个代币。');
         lastNet=items[0].k;setCoins(next);
       }});
     case 'less':case 'more':return setHits(filter.minHits+(k==='more'?1:-1));
     case 'weekLoad':
       if(weekRun){stopWeek();weekNote='已停止';return display()}
       return loadWeek();
     case 'weekSign':weekMin=!weekMin;comparison();if(weekFilter!==null){page=1;display()}return;
     case 'clearWeek':$('#cxWeek').value='';return filterInput($('#cxWeek'),true);
     case 'resetEmpty':case 'relax':noteFilter='all';weekFilter=null;weekMin=true;comparison();filter={minHits:2,profit:0,multiple:0};return setHits(2);
     case 'edit':return edit(net,!net);
     case 'editNet':return switchEdit(net);
     case 'commit':return commit();
     case 'remove':return setCoins(chosen.filter((x,i)=>i!==+cxi),true);
     case 'clear':return setCoins([]);
     case 'restore':return setCoins(src(data));
     case 'switch':data=data===latest?previous:latest;return setCoins(src(data));
     case 'sort':order=cxkey===sort?-order:-1;sort=cxkey;page=1;matrix();
       $('#cxGrid th[data-sort="'+sort+'"] button')?.focus({preventScroll:true});return;
     case 'prev':case 'next':page+=k==='prev'?-1:1;return matrix();
     case 'copy':return preview(rows);
     case 'csv':return csv();
   }
 });
 pane.addEventListener('change',e=>{
   if(e.target.id!=='cxPageSize'||controller)return;
   const next=Number(e.target.value);
   if(!pageSizes.includes(next)||next===size)return;
   size=next;page=1;save(sizePref,size);matrix();
   $('#cxPageSize')?.focus({preventScroll:true});
 });
 pane.addEventListener('keydown',e=>{
   if(e.target.id!=='cxPage'||e.isComposing||controller)return;
   if(e.key==='Escape'){e.target.value=page;return}
   if(e.key!=='Enter')return;
   const n=Number(e.target.value);
   if(!size||!Number.isInteger(n)||n<1||n>Math.ceil(rows.length/size)){e.target.value=page;return}
   page=n;matrix();$('#cxPage')?.select();
 });
 pane.addEventListener('focusout',e=>{if(e.target.id==='cxPage')e.target.value=page});
 pane.addEventListener('keydown',e=>{if(e.target.matches('tr[data-id]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}});
 chrome.storage.onChanged.addListener((c,area)=>{
   // A first visit to /follow may materialize the implicit default enabled=true.
   const toggled=c.enabled&&(c.enabled.oldValue!==false)!==(c.enabled.newValue!==false);
   if(area==='local'&&toggled||area==='session'&&(c.mnAccessV1&&!c.mnAccessV1.newValue||Object.keys(c).some(k=>k.endsWith('|circleSessionV1'))))resetWeek();
 });
 return {init,refreshNotes,wallet,detail:openDetail,bookmarks,setPlan(plan){planName=plan;if($('#cxBudget'))budget()},stop:()=>{controller?.abort();resetWeek()},get busy(){return !!controller}};
};
