// 名单管理不依赖当前页面，离开 GMGN 也可以清除。
const RosterUI=(()=>{
  if(chrome.extension?.inIncognitoContext)return;
  const el=id=>document.getElementById('roster'+id);
  const fields=['rosterSol','rosterEvm','rosterEnabled'];
  const foldKey='rosterCollapsed';
  function manage(show){
    reset();
    el('Panel').hidden=!show;
    el('Menu').setAttribute('aria-expanded',String(show));
    el('Menu').textContent=show?'完成':'管理';
  }
  function fold(collapsed){
    const diag=document.getElementById('diagBtn');
    if(collapsed){
      manage(false);
      document.getElementById('diag').classList.remove('on');
      diag.setAttribute('aria-expanded','false');
    }
    el('Fold').hidden=false;
    el('Fold').title=collapsed?'展开钱包提醒与本机名单':'收起钱包提醒与本机名单';
    el('Fold').setAttribute('aria-label',el('Fold').title);
    document.getElementById('stx').hidden=collapsed;
    diag.hidden=collapsed;
    el('Tracking').hidden=!collapsed;
    el('Details').hidden=collapsed;
    el('Brief').hidden=!collapsed;
    el('Menu').hidden=collapsed;
    el('Fold').setAttribute('aria-expanded',String(!collapsed));
    el('FoldLabel').textContent=collapsed?'展开':'收起';
  }
  el('Fold').onclick=async()=>{
    const collapsed=!el('Details').hidden;
    fold(collapsed);
    try{await chrome.storage.local.set({[foldKey]:collapsed});}
    catch{if(typeof toast==='function')toast('未能记住折叠状态');}
  };
  let on=false,busy=false,confirming=false,revision=0;
  function reset(){confirming=false;el('Clear').textContent='清除名单';el('Message').textContent='';}
  let page,ready=false,syncing=false,stored={},readError=false;
  const num=x=>Number.isSafeInteger(x)&&x>=0?x:0;
  let tabId,job=0,feedback,feedbackTimer,timeout,autoTimer;
  function announce(text,kind){
    clearTimeout(feedbackTimer);
    feedback={text,kind};
    if(typeof toast==='function')toast(text,kind==='ok',2800);
    if(kind==='ok')feedbackTimer=setTimeout(()=>{feedback=null;paint();},4500);
    paint();
  }
  function paint(){
    if(!ready)return;
    const d=page?.diag||{},follow=!!d.followPage,live=d.readCounts;
    const sol=stored.sol,evm=stored.evm,any=sol||evm;
    const paused=!on||page?.on===false;
    const count=(title,n)=>title+' '+(n||'未保存');
    const summary=any?count('SOL',sol)+'  /  '+count(stored.bsc?'BSC':'EVM',evm):'本机暂无名单';
    el('Summary').textContent=readError?'本机名单读取失败':(any?'本机  ':'')+summary;
    const savedCount=sol+evm;
    let result=any?{kind:'ok',text:'已保存到本机 · '+savedCount+' 个钱包'}:null;
    if(feedback)result=feedback;
    if(syncing)result={kind:'pending',text:'正在核对并保存…'};
    if(paused)result={kind:'paused',text:any?'已暂停 · 保留 '+savedCount+' 个钱包':'已暂停'};
    if(readError)result=null;
    const line=el('Result');
    line.hidden=!result;line.dataset.kind=result?.kind||'';
    const label=(result?.kind==='ok'?'✓ ':'')+(result?.text||'');
    if(line.textContent!==label)line.textContent=label;
    // 收起只改变展示。本机总数始终取自扩展存储，单链回执不能覆盖总数。
    const tracking=el('Tracking');
    const groups=Array.isArray(page?.groups)?page.groups.length:0;
    const text=page===null?'未连接 GMGN':page?.on===false?'提醒已暂停':
      !page?.on?'等待 GMGN':!page.rows&&!page.scanOk?'等待追踪列表':
      groups+' 个分组 · 提醒 '+num(page.total);
    if(tracking.textContent!==text)tracking.textContent=text;
    tracking.title=text+(page?.on&&page.scanOk?' 个钱包':'');
    const brief=el('Brief');
    const state=readError?'读取失败':paused?'已暂停':syncing?'保存中…':
      result?.kind==='fail'?'保存失败':result?.kind==='warn'?'待核对':any?'✓ 已保存':'未保存';
    const compact=state+(any&&!readError?' '+savedCount+' 个':'');
    if(brief.textContent!==compact)brief.textContent=compact;
    brief.dataset.kind=readError?'fail':result?.kind||'warn';
    brief.title=[label,el('Summary').textContent].filter(Boolean).join(' · ');
    el('Live').hidden=!live;
    if(live)el('Live').textContent='本页读到  SOL '+num(live.sol)+'  /  EVM '+num(live.evm)+(live.tron?'  /  TRON '+num(live.tron):'');
    const hints=[];
    const outdated=page?.on&&d.build&&d.build!==chrome.runtime.getManifest?.().version;
    if(readError)hints.push('请重新打开插件');
    else if(!on)hints.push('点「管理 → 启用保存」恢复核对');
    else if(page?.on===false)hints.push('请先打开插件总开关');
    else if(outdated)hints.push('请刷新 GMGN 页面，让新版生效');
    else if(page===null)hints.push('未连接 GMGN，若已打开请刷新页面');
    else if(page===undefined)hints.push('正在连接当前页面…');
    else if(!follow){
      if(d.restored?.length)hints.push(d.restored.join(' / ')+' 正在使用本机名单');
      else if(!any)hints.push('请在 GMGN 追踪页展开钱包分组');
      else hints.push('需更新时请到追踪页核对');
    }else if(syncing)hints.push('请保持追踪页在前台');
    else if(!live||!d.rosterCheck)hints.push('正在读取钱包分组…');
    else {
      for(const net of ['sol','evm']){
        const issue=d.rosterCheck[net];
        if(issue)hints.push(net.toUpperCase()+' · '+String(issue).slice(0,80));
      }
      if(stored.bsc&&evm&&num(live.evm)>evm&&!d.rosterCheck.evm)
        hints.push('另有 '+(live.evm-evm)+' 个 EVM 地址未保存');
      if(!any&&!hints.length)hints.push('尚无已核实的钱包，请展开左侧分组');
    }
    const retry=follow&&!paused&&!readError&&!outdated;
    const issue=!!(d.rosterCheck?.sol||d.rosterCheck?.evm);
    el('Hint').dataset.warning=String(!syncing&&(issue||readError||outdated||!any));
    el('Hint').textContent=hints.join('。')||(d?.restored?.length?'正在使用本机名单':'名单变更后会自动保存');
    el('Retry').textContent=syncing?'保存中…':'核对并保存';
    el('Toggle').disabled=syncing||busy;
    el('Clear').disabled=syncing||busy||!any;
    el('Retry').hidden=!retry;
    el('Retry').disabled=syncing;
    el('Open').hidden=follow||paused||outdated||readError||page===undefined;
    el('Follow').hidden=!hints.length&&!retry;

  }
  function endSave(id,result,raw){
    if(id!==job||!syncing)return;
    clearTimeout(timeout);
    syncing=false;
    const ok=['sol','evm'].filter(net=>{
      const v=raw?.[net==='sol'?'rosterSol':'rosterEvm'];
      return v?.records?.length&&Number.isSafeInteger(v.at)&&v.at===result?.written?.[net];
    });
    if(raw?.rosterEnabled===false){read();return;}
    if(Object.keys(result?.written||{}).length>ok.length){
      announce('名单已变化，未确认本次保存','warn');
    }else if(ok.length){
      const amount=ok.reduce((n,k)=>n+raw[k==='sol'?'rosterSol':'rosterEvm'].records.length,0);
      const title=ok.length===2?'':ok[0]==='sol'?'SOL ':raw.rosterEvm.source==='bsc'?'BSC ':'EVM ';
      announce(title+'保存成功 · '+amount+' 个钱包','ok');
    }else{
      const problem=Object.values(result?.issues||{}).filter(Boolean).join(' ');
      const failed=/存储|保存失败|空间/.test(problem);
      const msg=result?.error||(failed?'保存失败，请检查本机存储':problem?'未通过核对，本次未保存':'未确认保存，请重试');
      announce(msg,failed?'fail':'warn');
    }
    read();
    if(typeof status==='function')status();
  }
  el('Retry').onclick=()=>{
    if(syncing||busy||!Number.isInteger(tabId))return;
    const id=++job;
    clearTimeout(autoTimer);
    reset();feedback=null;syncing=true;paint();
    timeout=setTimeout(()=>endSave(id,{error:'保存结果未确认，请重新核对'}),12000);
    chrome.tabs.sendMessage(tabId,{type:'roster-save-now',reread:true},result=>{
      if(chrome.runtime.lastError||!result)return endSave(id,{error:'请刷新追踪页后重试'});
      if(result.error)return endSave(id,result);
      chrome.storage.local.get(fields,raw=>{
        if(chrome.runtime.lastError||!raw)return endSave(id,{error:'无法确认本机名单，请重试'});
        endSave(id,result,raw);
      });
    });
  };
  function read(){
    const id=++revision;
    chrome.storage.local.get([...fields,foldKey],raw=>{
      if(id!==revision)return;
      if(!ready)fold(raw?.[foldKey]===true);
      ready=true;
      document.getElementById('roster').hidden=false;
      readError=!raw||!!chrome.runtime.lastError;
      el('Menu').disabled=readError;
      if(readError){paint();return;}
      on=raw.rosterEnabled!==false;
      const dates=[];stored={bsc:raw.rosterEvm?.source==="bsc"};
      for(const [key,title] of [['rosterSol','SOL'],['rosterEvm','EVM']]){
        const value=raw[key],count=value?.records?.length||0;
        stored[title.toLowerCase()]=num(count);
        if(count)dates.push((title==='EVM'&&stored.bsc?'BSC':title)+' · '+new Date(value.at).toLocaleString(globalThis.WtpLang?.locale||'zh-CN',{hour12:false}));
      }
      paint();
      el('Times').replaceChildren(...dates.map(s=>{const d=document.createElement('div');d.textContent=s;return d;}));
      el('Toggle').textContent=on?'暂停使用':'启用保存';
      if(!on)feedback=null;
    });
  }
  async function act(op){
    if(busy)return;
    busy=true;paint();
    try{
      const result=await chrome.runtime.sendMessage({type:'wtp-roster',op,enabled:!on});
      if(!result?.ok)throw Error();
      reset();read();
      el('Message').textContent=op==='clear'?'已清除本机名单并暂停自动保存':'已更新';
    }catch{el('Message').textContent='操作失败，请重新打开插件重试';}
    finally{busy=false;paint();}
  }
  el('Menu').onclick=()=>manage(el('Panel').hidden);
  el('Toggle').onclick=()=>act('toggle');
  el('Clear').onclick=()=>{
    if(confirming)return act('clear');
    confirming=true;el('Clear').textContent='确认清除';
    el('Message').textContent='将清除 SOL 和 EVM 的本机名单、分组和备注。再次点击确认。';
  };
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(Object.hasOwn(changes,foldKey)&&'newValue' in changes[foldKey])fold(changes[foldKey].newValue===true);
    if(!fields.some(k=>Object.hasOwn(changes,k)))return;
    reset();read();
    if(!syncing&&fields.slice(0,2).some(k=>changes[k]&&!changes[k].newValue))feedback=null;
    if(changes.rosterEnabled){clearTimeout(autoTimer);feedback=null;return;}
    // 自动保存只提示首次写入或成员、分组实际发生变化，定期刷新时间不打扰用户。
    if(syncing||busy||!ready)return;
    const changed=fields.slice(0,2).some(k=>{
      const v=changes[k]?.newValue,old=changes[k]?.oldValue;
      return v?.records?.length&&(!old||old.source!==v.source||
        JSON.stringify(old.records)!==JSON.stringify(v.records)||JSON.stringify(old.groups)!==JSON.stringify(v.groups));
    });
    if(!changed)return;
    clearTimeout(autoTimer);
    autoTimer=setTimeout(()=>{
      if(on&&!readError&&!syncing&&!busy&&(stored.sol||stored.evm))
        announce('自动保存成功 · 本机共 '+(stored.sol+stored.evm)+' 个钱包','ok');
    },350);
  });
  read();
  return {status(value,id){
    if(tabId!==id){job++;clearTimeout(timeout);syncing=false;feedback=null;}
    tabId=id;page=value;paint();
  }};
})();
