// 侧边栏与工具栏弹窗共享各看板的控制和数据。
(()=>{
  if(!document.body.classList.contains('side')||chrome.extension.inIncognitoContext)return;
  const storage=chrome.storage.local,byId=id=>document.getElementById(id);
  const root=document.createElement('main'),tools=document.createElement('div');
  const labels={controls:'全局设置',signals:'共振面板',watch:'贴身盯防',rules:'强提醒设置',status:'钱包与名单'};
  const defaults=Object.keys(labels),parts={},heads={},contents={},counts={},popped={signals:false,watch:false};
  const icons={
    dots:'M8 5h.01M8 12h.01M8 19h.01M16 5h.01M16 12h.01M16 19h.01',
    signals:'M2 12h5l3-8 4 16 3-8h5',watch:'M2 10Q12 -2 22 10Q12 22 2 10Z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M4 19q2-2 5 0t5 0t5 0',
    gear:'M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    out:'M15 5h5v15H5v-5M10 3H3v7M3 3l11 11',recall:'M4 12h16m-7-7 7 7-7 7',
    back:'M4 9h11a6 6 0 0 1 0 12H9M9 4 4 9l5 5',
    plus:'M12 5v14M5 12h14',fold:'M6 9l6 6 6-6'
  };
  function glyph(kind){
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[kind]}"/></svg>`;
  }
  function button(parent,name,title,fn){
    const b=document.createElement('button');b.type='button';b.className='action '+name;b.title=title;
    b.setAttribute('aria-label',title);b.innerHTML=glyph(name);b.onclick=fn;parent.append(b);return b;
  }
  function grip(name){
    const g=document.createElement('div');g.dataset.grip='';g.tabIndex=0;g.className='handle';
    g.title='拖动排序 · Alt + ↑ / ↓';g.setAttribute('aria-label',name+'，拖动排序');
    g.innerHTML=glyph('dots');return g;
  }
  const mini=document.body.classList.contains('mini');
  root.id='stack';tools.className='sideTools';
  document.querySelector('.top').after(tools,root);
  let cfg={},watchRender=null,rows=0,network='',source=null,connected=false,watchOn=false,watchReady=false;
  let current=null,port=null,received=0,scanning=false;
  let watchOps={},signalOps={};
  const popButtons={},returns={},folds={},settings={};
  let undo;
  const popKeys={signals:'resonancePopped',watch:'pvePopped'};
  async function pop(id,on){
    if(on&&(!connected||(id==='signals'?!source:!watchReady))){
      toast(id==='signals'?'请在当前标签打开 GMGN 钱包追踪':'请先打开 GMGN 页面并开启贴身盯防',false,2600);return;
    }
    try{await storage.set({[popKeys[id]]:on})}
    catch{toast('面板位置保存失败，请重试',false,2600)}
  }
  for(const id of defaults){
    const part=document.createElement('section');part.className='part';part.dataset.part=id;part.dataset.sortItem='';
    parts[id]=part;root.append(part);
    const h=document.createElement('div');heads[id]=h;h.className='partHead';part.append(h);
    const g=grip(labels[id]);h.append(g);
    if(id==='controls'){
      h.append(document.querySelector('.ctl'));continue;
    }
    const board=id==='signals'||id==='watch';
    if(board){
      g.insertAdjacentHTML('beforeend',`<span class="boardIcon">${glyph(id)}</span><b>${labels[id]}</b><small></small>`);
      counts[id]=g.querySelector('small');
    }
    const content=document.createElement('div');contents[id]=content;content.className='inside';part.append(content);
    if(board){
      const signals=id==='signals';
      if(signals)undo=button(h,'back','恢复隐藏的共振卡片',()=>signalOps.undo?.());
      else button(h,'plus','添加重点钱包',()=>watchOps.add?.());
      settings[id]=button(h,'gear',signals?'共振设置':'管理 / API',()=>signals?signalOps.gear?.():chrome.runtime.openOptionsPage());
      popButtons[id]=button(h,'out','弹出到 GMGN 页面',()=>pop(id,true));
      popButtons[id].insertAdjacentHTML('beforeend','<span>弹出</span>');
      folds[id]=button(h,'fold','折叠或展开',()=>signals?signalOps.fold?.():watchOps.fold?.());
      const control=byId(signals?'resonance':'pveEnable');
      control.setAttribute('aria-label','启用'+labels[id]);control.parentElement.title=signals?'共振面板开关 · 关闭后仍缓存成交':'贴身盯防开关 · 只控制重点钱包监测';
      h.append(control.parentElement);
      const back=button(tools,'recall','收回'+labels[id],()=>pop(id,false));
      back.append('收回'+labels[id]);returns[id]=back;back.hidden=true;
    }else if(id==='rules'){
      const add=byId('add');add.title='添加提醒组';add.setAttribute('aria-label',add.title);h.append(add);
      content.append(byId('cards'));
    }else{
      byId('st').prepend(g);
      h.remove();
      content.append(byId('walletStatus'));
    }
  }
  contents.watch.id='pveMount';
  document.querySelector('.master').hidden=true;
  const ruleBox=byId('cards');
  function rules(){
    const list=[...ruleBox.querySelectorAll('.card')];
    if(byId('ruleTotal'))byId('ruleTotal').textContent=list.length;
    byId('add').title='添加提醒组（已有 '+list.length+' 组）';
    list.forEach((card,i)=>{
      card.dataset.sortItem='';card.style.order=i;
      const hd=card.querySelector('.hd');
      if(!hd.querySelector('.handle'))hd.prepend(grip('提醒组'));
    });
  }
  rules();new MutationObserver(rules).observe(ruleBox,{childList:true});
  WtpSort.attach(ruleBox,{items:()=>[...ruleBox.querySelectorAll('.card')],key:n=>n.dataset.id,save:ids=>{
    const priorities=new Map(ids.map((id,i)=>[id,i]));
    S.rules.sort((a,b)=>priorities.get(a.id)-priorities.get(b.id));
    GP.save(S);render();
  }});
  const cards=new Map();
  let logos=new Map();
  const money=v=>'$'+Number(v).toLocaleString('en-US',{notation:Math.abs(v)>1e5?'compact':'standard',maximumFractionDigits:2});
  // Route ordinary clicks through the same GMGN tab that supplied the cards.
  let sequence=0,pending=null;
  async function navigateToken(url){
    const link=port;
    const failed={ok:false,reason:'unavailable'};
    if(!connected||!link)return failed;
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true}).catch(()=>[]);
    if(!tab||tab.id!==current||link!==port||document.hidden)return failed;
    pending?.finish({ok:false,reason:'superseded'});
    return new Promise(resolve=>{
      const id=++sequence;
      const timer=setTimeout(()=>finish(failed),9500);
      function finish(result){
        clearTimeout(timer);
        if(pending?.id===id)pending=null;
        resolve(result);
      }
      pending={id,finish};
      try{link.postMessage({op:'token',id,url})}catch{finish(failed)}
    });
  }
  const api={
    cfg:()=>cfg,layout:()=>GP.panelLayout(cfg.resonanceLayout),
    groups:()=>source?.groups||[],stats:()=>source?.stats||'等待 GMGN 追踪页',
    chainLabel:WtpResonance.chainLabel,
    async navigateToken(url){
      const r=await navigateToken(url);
      if(!r.ok&&r.reason!=='superseded')toast('请在当前标签页打开 GMGN，或按住 ⌘ / Ctrl 点击另开',false,2600);
      return r;
    },
    async save(value,appearance){
      await storage.set({resonanceOptions:value,resonanceLayout:GP.panelLayout(appearance)});
    }
  };
  function badge(id,n,folded){
    counts[id].textContent=n||'';
    folds[id].classList.toggle('closed',folded);
    folds[id].setAttribute('aria-expanded',String(!folded));
  }
  globalThis.WtpSide={
    navigateToken,network:()=>network,
    logo:(net,ca)=>WtpMonitor.imageURL(logos.get(net+':'+ca))||WtpMonitor.imageURL(cards.get(net+':'+ca)?.logoSrc),
    signalActions(o){signalOps=o},
    signalStatus(n,folded,hidden,prefs){
      badge('signals',n,folded);
      undo.hidden=!hidden||prefs;folds.signals.hidden=prefs;
      settings.signals.classList.toggle('selected',prefs);
      settings.signals.setAttribute('aria-expanded',String(prefs));
      parts.signals.classList.toggle('editing',prefs);
    },
    watchActions(o){watchOps=o},
    watchStatus(n,folded){badge('watch',n,folded)},
    watchVisible:()=>watchOn&&!popped.watch&&globalThis.Tide?.page()==='watch',
    setWatch(fn){watchRender=fn},
    showWatch(on){watchOn=on;draw();refresh()}
  };
  globalThis.TideBoards={parts,heads,contents,popped,returns,draw:()=>draw(),gear:()=>signalOps.gear?.(),collapse:()=>watchOps.collapse?.(),refreshWatch:()=>watchOps.refresh?.()};
  const ui=WtpMonitor.createUI(api,money,contents.signals);
  function draw(){
    const active=cfg.enabled!==false;
    for(const id of ['signals','watch']){
      const on=id==='signals'?cfg.resonance===true:watchOn;
      popped[id]=!mini&&active&&on&&cfg[popKeys[id]]===true;
      parts[id].classList.toggle('outside',popped[id]);returns[id].hidden=!popped[id];
      contents[id].hidden=!on;
      heads[id].classList.toggle('off',!on);
      popButtons[id].hidden=mini||!on||!active;
      parts[id].classList.toggle('disabledBoard',!on);
    }
    if(cfg.resonance&&!popped.signals){
      const msg=!active?'总开关已暂停':source?.msg||'请在当前标签页打开 GMGN 钱包追踪';
      ui.render(active?[...cards.values()]:[],document.documentElement.dataset.theme,msg);
    }
    watchRender?.(rows);
  }
  function receive(data){
    received=Date.now();source=data?.view||null;rows=data?.rows||0;network=data?.network||'';
    watchReady=!!data?.watchReady;logos=new Map(data?.logos||[]);
    const previous=new Map(cards);cards.clear();
    for(const item of source?.cards||[]){
      const old=previous.get(item.key)||{};
      const wallets=new Map(item.wallets);
      if(!wallets.has(item.latest))continue;
      for(const key of ['logo','badgeIcon']){
        const field=key+'Src',src=item[field]||'';
        if(old[field]!==src){
          old[key]=WtpMonitor.sideImage(src,key==='logo'?item.symbol:'');
          if(old.view)old.view.stamp=null;
        }
      }
      Object.assign(old,item,{wallets});cards.set(item.key,old);
    }
    draw();
  }
  function disconnect(){
    pending?.finish({ok:false,reason:'unavailable'});
    const prev=port;port=null;current=null;connected=false;
    try{prev?.disconnect()}catch{}
    receive(null);
  }
  function send(){
    try{port?.postMessage({op:'refresh',signals:cfg.resonance===true,watch:watchOn})}
    catch{disconnect()}
  }
  async function refresh(){
    if(scanning||document.hidden)return;
    scanning=true;
    try{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if(document.hidden)return;
      if(!tab?.id||cfg.enabled===false||(!cfg.resonance&&!watchOn)){if(port)disconnect();return}
      if(port&&(tab.id!==current||Date.now()-received>4300))disconnect();
      if(!port){
        current=tab.id;received=Date.now();
        const link=chrome.tabs.connect(current,{name:'wtp-side',frameId:0});
        port=link;
        link.onMessage.addListener(data=>{
          if(port!==link)return;
          if(data?.tokenReply!=null){
            if(data.tokenReply===pending?.id)pending.finish({ok:data.ok,reason:data.reason});
            return;
          }
          connected=true;receive(data);
        });
        link.onDisconnect.addListener(()=>{
          void chrome.runtime.lastError;
          if(port===link)disconnect()
        });
      }
      send();
    }catch{disconnect()}
    finally{scanning=false}
  }
  const keys=['resonance','enabled','resonanceLayout','resonanceOptions','volume',...Object.values(popKeys)];
  let readId=0;
  async function read(){
    const id=++readId,next=await storage.get(keys);
    if(id!==readId)return;
    const watchWasOut=popped.watch;
    cfg=next;
    if(cfg.resonance==null)cfg.resonance=true;
    if(!cfg.resonance||cfg.enabled===false)cards.clear();
    draw();refresh();
    if(watchWasOut!==popped.watch)watchOps.refresh?.();
  }
  chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&keys.some(k=>c[k]))read()});
  chrome.tabs.onActivated?.addListener(refresh);
  new MutationObserver(draw).observe(document.documentElement,{attributeFilter:['data-theme']});
  document.addEventListener('visibilitychange',()=>document.hidden?disconnect():refresh());
  window.addEventListener('pagehide',disconnect);
  read();setInterval(refresh,1200);
})();
