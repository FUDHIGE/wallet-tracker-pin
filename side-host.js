// 浮窗位置只由用户的选择决定。侧栏连接仅传递数据，不控制页面的显示或监测。
(()=>{
  if(window!==window.top||chrome.extension.inIncognitoContext)return;
  const keys=['enabled','resonance','resonancePopped','pvePopped'];
  let prefs={},revision=0;
  function apply(){
    const active=globalThis.WtpContentAccess?.open!==false&&prefs.enabled!==false;
    const signals=active&&prefs.resonance!==false&&prefs.resonancePopped===true;
    const watch=active&&prefs.pvePopped===true;
    WtpMonitor.hideOnPage(!signals,signals);
    globalThis.WtpPve?.placement(watch,signals);
  }
  async function read(){
    const id=++revision,next=await chrome.storage.local.get(keys);
    if(id!==revision)return;
    prefs=next;apply();
  }
  globalThis.WtpSideHost={apply,recall(id){
    const key=id==='signals'?'resonancePopped':id==='watch'?'pvePopped':null;
    if(key)chrome.storage.local.set({[key]:false});
  }};
  chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&keys.some(k=>c[k]))read()});
  globalThis.WtpContentAccess?.on(apply);
  read();
  chrome.runtime.onConnect.addListener(port=>{
    if(port.name!=='wtp-side'||port.sender?.id!==chrome.runtime.id)return;
    port.onMessage.addListener(request=>{
      if(request?.op==='token'){
        const {url,id}=request;
        if(!Number.isSafeInteger(id))return;
        const reply=result=>{try{port.postMessage({tokenReply:id,ok:!!result?.ok,reason:result?.reason||''})}catch{}};
        const path=typeof url==='string'&&url.length<300&&/^https:\/\/gmgn\.ai\/([a-z0-9_-]+)\/token\/([a-zA-Z0-9]+)$/.exec(url);
        if(!path||document.hidden||WtpResonance.tokenUrl(path[1],path[2])!==url)return reply({reason:'unavailable'});
        TrackerBridge.navigateToken(url).then(reply,()=>reply({reason:'unavailable'}));
        return;
      }
      if(request?.op!=='refresh')return;
      const view=request.signals?WtpMonitor.sideSnapshot():null;
      const watchReady=!!globalThis.WtpPve?.enabled();
      try{
        port.postMessage({view,watchReady,logos:request.watch&&watchReady?WtpPve.sideLogos():[],rows:globalThis.WtpPve?.rowCount()||0,network:WtpMonitor.pageNetwork()});
      }catch{}
    });
  });
})();
