// Across sessions we require a prior verified link and a browser startup event.
// A worker waking from idle or an extension update cannot start a search.
const CallRestart=(()=>{
  const {session:ses,local}=chrome.storage,home='https://pump.fun/';
  const key='callPumpAccountV1',boot='callPumpStartupV1',stateKey='callPumpStatusV1';
  const get=async(area,k)=>(await area.get(k))[k];
  const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)?v:'';
  const saved=async()=>digest(await get(local,key));
  const status=async value=>{
    if(await get(ses,stateKey)!==value)await ses.set({[stateKey]:value});
  };
  const confirmed=async()=>{
    if(await get(ses,stateKey)==='unverified')await status('ready');
  };
  const granted=()=>chrome.permissions.contains({origins:[home+'*']});
  const wallet=v=>/^0x[a-f0-9]{40}$/.test(v)&&!/^0x0+$/.test(v);
  async function enabled(){
    const {enabled,callCfg:c}=await local.get(['enabled','callCfg']);
    return enabled!==false&&c?.on!==false&&wallet(c?.wallet);
  }
  async function state(){
    const remembered=!!await saved();
    if(!remembered)return {remembered:false,status:'none'};
    if(!await enabled()||!await granted())return {remembered,status:'disabled'};
    const label=await get(ses,stateKey);
    if((label==='ready'||label==='restored')&&!await get(ses,'callBinding'))return {remembered,status:'waiting'};
    return {remembered,status:label||'waiting'};
  }
  async function read(id){
    let timeout;
    try{
      return digest(await Promise.race([CallAccount.read(id),
        new Promise(resolve=>{timeout=setTimeout(()=>resolve(''),4000)})]));
    }catch{return ''}finally{clearTimeout(timeout)}
  }
  let timer,epoch=0;
  const version=()=>epoch;
  const cancel=()=>{epoch++;clearTimeout(timer)};
  async function stop(){
    cancel();
    if((await get(ses,boot))?.pending)await ses.set({[boot]:{pending:false}});
  }
  // Give each explicitly selected Pump account its own draft/receipt namespace.
  // The panel sees only a random session id. The first account inherits any
  // draft made before linking. Switching back recovers an uncertain receipt.
  const scope=async()=> (await get(ses,'callPumpDeskV1'))?.current||'';
  async function selectDesk(value){
    const desk=await get(ses,'callPumpDeskV1')||{salt:crypto.randomUUID(),ids:{}};
    const bytes=new TextEncoder().encode(desk.salt+'|'+value);
    const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.');
    if(!Object.hasOwn(desk.ids,key))desk.ids[key]=Object.keys(desk.ids).length?crypto.randomUUID():'';
    desk.current=desk.ids[key];
    await ses.set({callPumpDeskV1:desk});
  }
  async function remember(value,mode){
    if(!digest(value))throw Error('请先登录 Pump 并核对账号');
    await selectDesk(value);
    if(await saved()!==value)await local.set({[key]:value});
    await stop();await status(mode);
  }
  async function forget(){
    await stop();await local.remove(key);await ses.remove(stateKey);
  }
  const active=async token=>token===epoch&&WtpAccess.open&&await enabled()&&await granted()&&
    !!await saved()&&!!(await get(ses,boot))?.pending&&token===epoch&&WtpAccess.open;
  const windows=async()=> (await chrome.windows.getAll({windowTypes:['normal']}))
    .filter(w=>w.type==='normal'&&!w.incognito&&w.id>0);
  async function list(wins){
    const all=await chrome.tabs.query({url:home+'*',windowType:'normal'});
    return all.filter(t=>!t.incognito&&wins.some(w=>w.id===t.windowId)&&
      (t.url?.startsWith(home)||t.pendingUrl?.startsWith(home)));
  }
  const ready=t=>t?.id>0&&t.status==='complete'&&!t.pendingUrl&&!t.discarded&&!t.frozen&&t.url?.startsWith(home);
  function sleepingPublicTab(t){
    if(!t?.id||!t.discarded||t.pendingUrl||t.frozen||!t.url?.startsWith(home))return false;
    if(t.url===home)return true;
    // A previous confirmed post can leave the linked tab on a coin page.
    const u=new URL(t.url);
    return !u.hash&&/^\/coin\/0x[a-f0-9]{40}\/?$/i.test(u.pathname)&&
      [...u.searchParams.keys()].length===1&&!!CallNet.normalize(u.searchParams.get('chain'));
  }
  async function unique(t,token){
    const tabs=await list(await windows());
    return tabs.length===1&&ready(tabs[0])&&tabs[0].id===t.id&&tabs[0].windowId===t.win&&await active(token);
  }
  async function find(){
    const token=epoch,run=await get(ses,boot);
    if(!run?.pending||!await active(token))return null;
    const age=Date.now()-run.at;
    if(age<0||age>120000){await stop();return null}
    const wins=await windows();
    if(!wins.length)return null; // Never create a new browser window.
    const tabs=await list(wins);
    if(!await active(token))return null;
    if(!tabs.length){
      // Chrome restores old windows asynchronously. Once any Pump tab was seen,
      // closing it is never grounds for creating a replacement.
      if(run.seen||age<5000)return null;
      const win=wins.find(w=>w.focused)||wins[0];
      await ses.set({[boot]:{...run,seen:true}});
      const current=await windows();
      if(current.some(w=>w.id===win.id)&&!(await list(current)).length&&await active(token))
        await chrome.tabs.create({windowId:win.id,url:home,active:false});
      return null;
    }
    if(!run.seen)await ses.set({[boot]:{...run,seen:true}});
    if(tabs.length!==1){await status('ambiguous');return null}
    // Wake a discarded home or canonical coin tab once. Never reload a live editor,
    // extra parameters, a merely frozen document, or a second candidate.
    if(age>=1800&&!run.awakened&&sleepingPublicTab(tabs[0])){
      await ses.set({[boot]:{...run,seen:true,awakened:true}});
      const again=await list(await windows());
      if(again.length===1&&sleepingPublicTab(again[0])&&again[0].id===tabs[0].id&&
          again[0].url===tabs[0].url&&again[0].windowId===tabs[0].windowId&&await active(token))await chrome.tabs.reload(again[0].id);
      return null;
    }
    if(age<1800||!ready(tabs[0])){await status('waiting');return null}
    return {id:tabs[0].id,win:tabs[0].windowId,token};
  }
  // Keep retries bounded and store the one-open guard in storage.session so
  // suspension in the middle of startup is harmless.
  let scanning=false;
  function schedule(ms=350){
    clearTimeout(timer);
    timer=setTimeout(()=>tick().catch(()=>{}),ms);
  }
  async function tick(){
    if(scanning)return;
    scanning=true;
    try{
      const run=await get(ses,boot);
      if(!run?.pending)return;
      if(Date.now()-run.at>120000){await stop();return}
      if(!WtpAccess.open&&!await WtpAccess.ok())return;
      await CallPump.restart();
    }finally{
      scanning=false;
      const run=await get(ses,boot);
      if(run?.pending&&WtpAccess.open)schedule(Date.now()-run.at<12000?1200:6000);
    }
  }
  async function start(){
    const token=epoch;
    if(await get(ses,boot)||!await saved()||epoch!==token)return;
    if(!await granted())return CallPump.unbind();
    if(!await enabled()||epoch!==token)return;
    await ses.set({[boot]:{at:Date.now(),pending:true,seen:false},[stateKey]:'waiting'});
    schedule();
  }
  const wake=()=>get(ses,boot).then(run=>{if(run?.pending)schedule()}).catch(()=>{});
  chrome.runtime.onStartup.addListener(()=>start().catch(()=>{}));
  // When an unpacked extension is loaded by Chrome's command line at each
  // process start, Chrome reports install instead of startup. A genuinely new
  // profile has no saved account. Never run this fallback for 'update'.
  chrome.runtime.onInstalled.addListener(event=>{
    if(event?.reason==='install')return start().catch(()=>{});
  });
  WtpAccess.on(ok=>{if(ok)wake()});
  chrome.tabs.onUpdated.addListener((id,change,tab)=>{
    if(tab.url?.startsWith(home)&&(change.status==='complete'||change.frozen===false||change.discarded===false))wake();
  });
  chrome.windows.onCreated?.addListener(w=>{if(w.type==='normal'&&!w.incognito)wake()});
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local'||!changes.enabled&&!changes.callCfg)return;
    const before=changes.callCfg?.oldValue,after=changes.callCfg?.newValue;
    if(wallet(before?.wallet)&&before.wallet!==after?.wallet)return CallPump.unbind().catch(()=>{});
    if(changes.enabled?.newValue===false||after?.on===false)stop().catch(()=>{});
  });
  return {scope,saved,remember,forget,enabled,read,state,status,confirmed,cancel,version,find,unique};
})();
