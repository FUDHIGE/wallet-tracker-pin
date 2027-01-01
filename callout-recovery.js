// Keep the existing trading document. A Chrome update disconnects the previous
// isolated world, while the page and its MAIN-world reader can remain alive.
const CallRecovery=(()=>{
  const origin='https://gmgn.ai/', pending=new Map(),deferred=new Set();
  const valid=tab=>tab?.id>0&&!tab.incognito&&!tab.discarded&&tab.url?.startsWith(origin);
  const ping=id=>chrome.tabs.sendMessage(id,{callPing:1},{frameId:0}).catch(()=>false);
  async function enabled(){
    if(!WtpAccess.open)return false;
    const {enabled,callCfg:c}=await chrome.storage.local.get(['enabled','callCfg']);
    return WtpAccess.open&&enabled!==false&&c?.on!==false&&/^0x[\da-f]{40}$/.test(c?.wallet)&&!/^0x0+$/.test(c.wallet);
  }
  // Check reader support without touching any row or returning data.
  function inspect(){
    if(window!==top||location.origin!=='https://gmgn.ai'||!document.body||document.readyState!=='complete')return null;
    return {reader:!window.dispatchEvent(new Event('wtp:callout-row-v2',{cancelable:true}))};
  }
  async function connect(tab){
    if(!valid(tab))return;
    if(tab.status==='loading'||tab.pendingUrl||tab.frozen){
      deferred.add(tab.id);return;
    }
    if(await ping(tab.id))return;
    const tabId=tab.id;
    const [page]=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func:inspect});
    if(!page?.result||!page.documentId||!WtpAccess.open)return;
    // Pin every remaining step to this document, even if the tab navigates.
    const target={tabId,documentIds:[page.documentId]};
    if(!page.result.reader)await chrome.scripting.executeScript({target,world:'MAIN',files:['reader.js']});
    if(!WtpAccess.open||await ping(tabId))return;
    const files=['account-content.js','i18n/en.js','i18n/lang.js','density.js','callout-net.js','callout-ui.js','callout-feed.js'];
    await chrome.scripting.executeScript({target,files});
  }
  function ensure(tab){
    if(!valid(tab)||!WtpAccess.open)return Promise.resolve();
    const id=tab.id;
    if(!pending.has(id))pending.set(id,connect(tab).catch(()=>{}).finally(()=>pending.delete(id)));
    return pending.get(id);
  }
  // Finish only interrupted recoveries. Fresh navigations use the manifest.
  chrome.tabs.onRemoved.addListener(id=>deferred.delete(id));
  chrome.tabs.onUpdated.addListener((id,change,tab)=>{
    if(!deferred.has(id)||change.status!=='complete'&&change.frozen!==false)return;
    deferred.delete(id);
    if(valid(tab))enabled().then(ok=>ok&&ensure(tab)).catch(()=>{});
  });
  async function recover(){
    if(!await enabled())return;
    const tabs=await chrome.tabs.query({url:origin+'*'});
    await Promise.all(tabs.map(ensure));
  }
  // WtpAccess also signals a delayed sign-in after an update. Only run once per
  // extension session, not after every idle service-worker wake-up.
  async function start(){
    const {callRecoveryV1}=await chrome.storage.session.get('callRecoveryV1');
    if(callRecoveryV1||!WtpAccess.open)return;
    await Promise.all([CallPump.restore(),recover()]);
    if(WtpAccess.open)await chrome.storage.session.set({callRecoveryV1:true});
  }
  WtpAccess.on(ok=>{
    if(ok)start().catch(()=>{});
    else chrome.storage.session.remove('callRecoveryV1').catch(()=>{});
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&(changes.enabled||changes.callCfg))recover().catch(()=>{});
  });
  return {ensure};
})();
