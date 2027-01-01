// One live instance per panel. Moving nodes preserves listeners, the sort order and unsaved edits.
(()=>{
  if(!globalThis.TideBoards)return;
  const {parts,heads,contents,returns,draw,gear,collapse,refreshWatch}=TideBoards;
  const shell=$('tideShell'),rail=$('rail'),nav=$('routes'),view=$('viewport'),footer=$('signature');
  const paths={
    hotSearch:'M12 2c1 4 7.6 6 7.6 12a7.6 7.6 0 1 1-15.2 0c0-3 1.7-5.5 3.6-7 .1 2 1 3.2 2 3.6C12 8 12.5 5.2 12 2Z M12 13.5c1.3 2.1 3 3 3 5a3 3 0 0 1-6 0c0-1.9 1.8-3 3-5Z',
    circle:'M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4.2-1L3 21l1.5-4.6A9 9 0 1 1 21 11.5Z M8 11.5h.1m3.9 0h.1m3.9 0h.1',
    watch:'M2 11Q12 -3 22 11Q12 25 2 11Z M15 11a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M5 20h14',
    compose:'M3 9h5l12-5v16L8 15H3z M5 15l2 5h3l-2-5 M8 9v6',
    rules:'M4 17h16c-5-4 1-13-8-13S9 13 4 17ZM10 20q2 3 4 0M12 4V2',
    prefs:'M9 4l1-2h4l1 2 2 1 3 .2 2 3.5-1.6 2v2.6l1.6 2-2 3.5-3 .2-2 1-1 2h-4l-1-2-2-1-3-.2-2-3.5 1.6-2v-2.6L2 8.7l2-3.5L7 5zM16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
    right:'M9 6l6 6-6 6',left:'M15 6l-6 6 6 6',open:'M15 5h5v15H5v-5M10 3H3v7M3 3l11 11',
    sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
  };
  const icon=k=>paths[k]?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>':ic(k);
  function button(parent,title,k,fn){
    const b=document.createElement('button');b.title=title;b.setAttribute('aria-label',title);b.innerHTML=icon(k);b.onclick=fn;parent.append(b);return b;
  }
  const ids=['rules','signals','watch','compose','circle','chainTools','hotSearch'];
  const names=['强提醒设置','共振面板','贴身盯防','PUMP喊单助手','群组','链上工具','全网热搜'];
  const tabIcons={signals:'pulse',chainTools:'layers'};
  let current='',trail=[],restored=false;
  const tabs=ids.map((id,i)=>{
    const b=button(nav,names[i],tabIcons[id]||id,()=>show(id));
    b.id='tab-'+id;b.dataset.grip='';b.dataset.sortItem='';b.dataset.key=id;
    b.setAttribute('role','tab');b.setAttribute('aria-controls',id);
    const section=parts[id]||$(id);section.id=id;section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby',b.id);
    return b;
  });
  function order(keys=[]){
    if(!Array.isArray(keys))keys=[];
    const arr=[...new Set([...keys.filter(k=>ids.includes(k)),...ids])];
    tabs.forEach(b=>b.style.order=arr.indexOf(b.dataset.key));
  }
  order();
  chrome.storage.onChanged.addListener((c,area)=>{
    if(area==='local'&&c.tideTabs)order(c.tideTabs.newValue)
  });
  WtpSort.attach(nav,{items:()=>tabs,key:n=>n.dataset.key,save:keys=>{order(keys);chrome.storage.local.set({tideTabs:keys,tideOrder18:true})}});
  nav.onkeydown=e=>{
    if(e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    const list=tabs.slice().sort((a,b)=>a.style.order-b.style.order);
    const b=list[(list.indexOf(e.target)+(e.key==='ArrowUp'?list.length-1:1))%list.length];b.focus();b.click();
  };
  rail.prepend(document.querySelector('.logo'));$('logoImg').src='icon48.png';
  rail.append($('side'),$('theme'));$('side').setAttribute('aria-label','固定到侧边栏');
  const volume=button(rail,'提示音量','vol',()=>{
    const v=$('volumePopup');v.hidden=!v.hidden;
    if(v.hidden)$('volHere').append(document.querySelector('.vol'));
    else{v.append(document.querySelector('.vol'));$('volume').focus()}
  });
  const settings=button(rail,'全局设置','prefs',()=>current==='preferences'?back():show('preferences'));
  function hideVolume(){$('volumePopup').hidden=true;$('volHere').append(document.querySelector('.vol'))}
  document.addEventListener('pointerdown',e=>{if(!volume.contains(e.target)&&!$('volumePopup').contains(e.target)&&!$('volumePopup').hidden)hideVolume()});
  footer.querySelector('.credit').append($('buildInfo'));
  $('look').onchange=()=>setLook($('look').value);
  $('accessPage').onclick=()=>chrome.runtime.openOptionsPage();
  document.querySelectorAll('[data-page]').forEach(b=>{b.innerHTML+=icon('right');b.onclick=()=>show(b.dataset.page)});
  $('accessPage').innerHTML+=icon('open');
  $('composePrefs').innerHTML=icon('sliders');$('composePrefs').onclick=()=>show('pump');
  $('deskTab').innerHTML=icon('open');$('deskTab').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('callout.html')+(current==='ai'?'#ai':globalThis.CallDesk?.fragment?.()||'')});
  for(const b of document.querySelectorAll('.previous')){b.innerHTML=icon('left');b.onclick=back}
  view.prepend($('stack'));
  $('quickSwitch').parentElement.title='喊单助手开关 · 只控制快捷喊单';
  $('enabled').setAttribute('aria-label','全局监测总开关');footer.querySelector('.signatureRow').append($('enabled').parentElement);
  const setup=[...$('setup').children],ai=setup[2];
  const goAI=button($('setup'),'AI 翻译润色','right',()=>show('ai'));goAI.prepend('AI 翻译润色');goAI.className='morePrefs';
  for(const id of ['signals','watch']){
    const h=heads[id],handle=h.querySelector('.handle');
    handle.removeAttribute('data-grip');handle.removeAttribute('aria-label');handle.removeAttribute('tabindex');handle.removeAttribute('title');
    const line=document.createElement('div');line.className='subLine';h.after(line);
    if(id==='signals'){
      const cond=button(line,'设置共振条件','down',()=>gear());cond.id='conditions';cond.prepend($('resSummary'));line.prepend('共振条件');
    }else{
      const expand=button(line,'展开或收起持仓','down',collapse);expand.id='allCoins';expand.prepend('全部展开');expand.hidden=true;
      line.prepend('重点钱包');h.append(h.querySelector('.plus'));
    }
    const tip=document.createElement('div');tip.className='offNote';
    tip.textContent=id==='signals'?'共振面板已关闭。开启后可查看多个钱包同时买入的代币。':'开启贴身盯防，添加重点钱包，查看最近成交和持仓。';
    h.after(tip);
    const recall=returns[id];recall.className='returnBoard';h.after(recall);
  }
  heads.rules.querySelector('.handle').remove();
  heads.rules.insertAdjacentHTML('afterbegin','<b>强提醒设置</b><small id="ruleTotal">0</small>');
  $('ruleTotal').textContent=$('cards').children.length;
  $('add').innerHTML=ic('plus');
  contents.rules.prepend($('walletStatus'));$('st').querySelector('.handle')?.remove();
  hideVolume();parts.status.remove();parts.controls.remove();
  function status(){
    const on=$('enabled').checked;
    $('masterText').textContent=on?'全局监测':'全局暂停';
    footer.classList.toggle('paused',!on);
    $('enabled').parentElement.title=on?'全局总开关 · 暂停全部监测和快捷喊单':'全局已暂停 · 恢复各功能之前的开关状态';
    volume.innerHTML=ic(Number($('volume').value)?'vol':'mute');
  }
  $('enabled').addEventListener('change',status);$('volume').addEventListener('input',status);
  const mini=document.body.classList.contains('mini');
  const memory=mini?'tidePopup':'tideSide';
  // Consume the one-shot link before the callout editor reads contract hashes.
  const deepLink=location.search==='?side=1'&&['#chainTools','#hotSearch'].includes(location.hash)
    ?location.hash.slice(1):'';
  if(deepLink)history.replaceState(history.state,'',location.pathname+location.search);
  function show(id,goingBack=false){
    if(!ids.includes(id)&&!['preferences','pump','ai','backup'].includes(id))return;
    restored=true;
    if(id===current)return;
    if(!goingBack){
      if(ids.includes(id))trail=[];
      else if(current)trail.push(current);
    }
    if(current==='ai')for(const k of ['key','pass','unlockPass'])$(k).value='';
    if(current==='compose')globalThis.CallDesk?.leave();
    // The feed refreshes only while the board is mounted. Other panels
    // neither load its scripts nor keep an invisible refresh timer alive.
    if(current==='hotSearch')$('hotSearch').replaceChildren();
    const watchChanged=current==='watch'||id==='watch';
    current=id;hideVolume();
    footer.classList.toggle('settingsMode',!ids.includes(id));
    const selected=ids.includes(id)?id:trail.find(k=>ids.includes(k))||'rules';
    tabs.forEach(b=>{b.setAttribute('aria-selected',b.dataset.key===selected);$(b.dataset.key).hidden=b.dataset.key!==id});
    $('stack').hidden=!['signals','watch','rules'].includes(id);
    $('backup').hidden=id!=='backup';
    $('preferences').hidden=id!=='preferences';settings.classList.toggle('picked',id==='preferences');
    $('callSettings').hidden=!['pump','ai'].includes(id);
    $('prefTitle').textContent=id==='pump'?'喊单设置':'AI 翻译润色';
    setup.forEach(s=>s.hidden=(s===ai)!==(id==='ai'));goAI.hidden=id==='ai';
    if(id==='compose')globalThis.CallDesk?.reload().catch(()=>toast('请重新打开喊单面板'));
    if(id==='pump'||id==='ai')globalThis.refreshCallSettings?.(id);
    if(ids.includes(id)&&!goingBack)chrome.storage.local.set({[memory]:id});
    globalThis.CircleHost?.show(id==='circle');
    globalThis.ChainTools?.show(id==='chainTools');
    if(id==='hotSearch'){
      const frame=document.createElement('iframe');
      frame.title='全网热搜';
      frame.src=chrome.runtime.getURL('hot/index.html');
      $('hotSearch').append(frame);
    }
    view.scrollTop=0;draw();status();
    if(watchChanged)refreshWatch();
  }
  function back(){show(trail.pop()||'rules',true)}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('volumePopup').hidden)hideVolume();else if(e.key==='Escape'&&trail.length)back()});
  globalThis.Tide={show,status,page:()=>current};
  chrome.storage.local.get([memory,'tideTabs','tideOrder18']).then(v=>{
    const saved=v.tideTabs;
    if(Array.isArray(saved)&&saved[0]!=='rules'&&!v.tideOrder18){
      const next=['rules',...saved.filter(k=>k!=='rules')];order(next);
      chrome.storage.local.set({tideOrder18:true,tideTabs:next});
    }else order(saved||ids);
    if(!restored)show(deepLink||(ids.includes(v[memory])?v[memory]:'rules'));
    shell.hidden=false;applyTheme()
  });
})();
