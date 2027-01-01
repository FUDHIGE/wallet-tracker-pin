// Only for existing GMGN documents missed by Chrome's static content scripts.
// Use the normal trade parser and callout hook. Do not start a second alerts engine.
;(()=>{
  if(window!==top||location.origin!=='https://gmgn.ai'||chrome.extension.inIncognitoContext)return;
  const hook=globalThis.WtpCallout;
  if(!hook||hook.recovered||!hook.monitoring)return;
  hook.recovered=true;
  // Old versions left their closed Shadow DOM in place. Match only the
  // floating composer, never a trading form. Do not import any DOM draft.
  for(const host of document.querySelectorAll('body > div[style*="2147483646"]')){
    const style=host.style;
    if(style.position!=='fixed'||style.top!=='78px'||style.right!=='18px'||style.zIndex!=='2147483646')continue;
    const root=chrome.dom?.openOrClosedShadowRoot?.(host);
    const box=root?.querySelector('#composeBox textarea'),notice=root?.getElementById('receipt');
    if(!box||!notice||!root.querySelector('#chooser #review')||!root.querySelector('#check #send')||
       !root.querySelector('#writing #symbol')||!root.querySelector('#confirmPicture'))continue;
    if(!box.value&&notice.hidden){host.remove();continue}
    // Keep a visible old draft available for copying, separate from the new
    // editor. Never carry a preview, account choice or submit into this one.
    if(style.display==='none')continue;
    style.setProperty('left','18px','important');
    style.setProperty('right','auto','important');
    if(notice.hidden&&box.value){
      root.getElementById('check').hidden=true;
      root.getElementById('writing').hidden=false;
    }
    box.readOnly=true;
    for(const b of root.querySelectorAll('button:not(#copy,#close,#dismiss)'))b.disabled=true;
    const label=root.querySelector('#result');
    if(label)label.textContent=WtpLang.text('插件已更新。请复制旧文案，在新版中重新核对。');
  }
  let timer, next=0;
  const observer=new MutationObserver(schedule);
  function stop(){
    observer.disconnect();
    clearTimeout(timer);clearInterval(tick);
    document.removeEventListener('visibilitychange',scan);
  }
  function readTrade(row){
    let raw;
    const receive=e=>{
      if(e.target===row&&typeof e.detail==='string'&&e.detail.length<=4096)raw=e.detail;
    };
    row.addEventListener('wtp:callout-row-v2:result',receive);
    try{
      row.dispatchEvent(new Event('wtp:callout-row-v2',{bubbles:true}));
      return raw?JSON.parse(raw):null;
    }catch{return null}
    finally{row.removeEventListener('wtp:callout-row-v2:result',receive)}
  }
  function schedule(){
    if(!timer)timer=setTimeout(scan,Math.max(0,next-Date.now()));
  }
  function scan(){
    clearTimeout(timer);timer=null;next=Date.now()+200;
    if(!hook.connected()||globalThis.WtpCallout!==hook){stop();return}
    if(!hook.monitoring())return;
    const rows=new Set(document.querySelectorAll('a[data-sentry-component="TrackerListItem"]'));
    for(const node of document.querySelectorAll('[data-testid="follow-tracking-row-side"]')){
      const row=node.closest('a');if(row)rows.add(row);
    }
    for(const row of rows){
      if(row.closest('#gmgnpin-box'))continue;
      const t=readTrade(row);
      if(!t||!['buy','sell'].includes(t.side)||typeof t.id!=='string'||!t.id||!Number.isFinite(t.amount_usd)||
        typeof t.symbol!=='string'||typeof t.base_address!=='string')continue;
      hook.observe(t,()=>[...row.querySelectorAll('img')].find(img=>
        !img.closest('[data-testid="quote-token-tag"],[data-testid*="wallet" i],[data-testid*="chain" i],[data-testid*="maker" i]')&&
        ((img.currentSrc||img.src).toLowerCase().includes(t.base_address.toLowerCase())||
        t.symbol!=='?'&&img.alt.trim().toLowerCase()===t.symbol.toLowerCase()||
        img.matches('[data-testid*="token-logo" i],[data-testid*="token-image" i],[data-sentry-component="TokenLogo"]'))));
    }
  }
  const tick=setInterval(scan,1500);
  observer.observe(document.body,{childList:true,subtree:true});
  document.addEventListener('visibilitychange',scan);
  schedule();
})();
