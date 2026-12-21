// 侧边栏只接收页面已计算的共振和跟踪状态。收回指令走同一个窗口的连接。
(()=>{
  if(window!==window.top||chrome.extension.inIncognitoContext)return;
  const clients=new Map();
  function apply(){
    const active=[...clients.values()];
    WtpMonitor.hideOnPage(active.some(c=>c.signals),active.some(c=>c.outSignals));
    globalThis.WtpPve?.sidebar(active.some(c=>c.watch),active.some(c=>c.outWatch),active.length>0);
  }
  globalThis.WtpSideHost={recall(id){
    for(const port of clients.keys())try{port.postMessage({recall:id})}catch{}
  }};
  chrome.runtime.onConnect.addListener(port=>{
    if(port.name!=='wtp-side'||port.sender?.id!==chrome.runtime.id)return;
    let timer;
    function release(){clearTimeout(timer);clients.delete(port);apply()}
    port.onDisconnect.addListener(release);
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
      const outSignals=!!(view&&request.out?.signals),outWatch=!!(request.watch&&watchReady&&request.out?.watch);
      try{
        port.postMessage({view,watchReady,logos:request.watch&&watchReady?WtpPve.sideLogos():[],rows:globalThis.WtpPve?.rowCount()||0,network:WtpMonitor.pageNetwork()});
        if(request.preview)return;
        clients.set(port,{outWatch,outSignals,signals:!!(request.ready&&view&&!outSignals),watch:!!(request.ready&&request.watch&&!outWatch)});
        apply();clearTimeout(timer);timer=setTimeout(release,5000);
      }catch{release()}
    });
  });
})();
