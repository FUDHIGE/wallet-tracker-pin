(()=>{
  const askConfirm=s=>confirm(globalThis.WtpLang?.text(s)??s);
  if(!globalThis.CallDesk)return;
  const {ask,reload}=CallDesk,$=id=>document.getElementById(id);
  const providers={
    deepseek:['deepseek-flash','https://platform.deepseek.com/api_keys','api.deepseek.com'],
    openai:['gpt-5.4-nano','https://platform.openai.com/api-keys','api.openai.com'],
    silicon:['deepseek-ai/DeepSeek-V4-Flash','https://cloud.siliconflow.cn/account/ak','api.siliconflow.cn'],
    router:['openai/gpt-5.4-nano','https://openrouter.ai/keys','openrouter.ai'],custom:['','','']
  };
  let saved;
  const defaultEN='Use natural, concise Crypto Twitter English. Keep memes, humor, uncertainty and the original tone. For a small test buy, try “dipped a toe in”. Preserve coin names, $Tickers, numbers and disclosures. Avoid forced slang, emojis or hype.';
  const defaultDisplay=()=>globalThis.WtpLang?.en?defaultEN:saved.defaultStyle;
  const displayPrompt=()=>saved.prompt?.trim()&&saved.prompt!==saved.defaultStyle?saved.prompt.trim():defaultDisplay();
  globalThis.WtpLang?.listen(()=>{
    if(!saved)return;
    if([saved.defaultStyle,defaultEN].includes($('prompt').value))$('prompt').value=defaultDisplay();
    if(saved.open)$('activeStyle').textContent=displayPrompt();
  });
  function action(id,status,fn){
    $(id).onclick=async e=>{
      if(!e.isTrusted)return;
      $(id).disabled=true;$(status).textContent='';
      try{$(status).textContent=await fn()||''}
      catch(e){$(status).textContent=e.message}
      finally{$(id).disabled=false}
    };
  }
  function configAi(){
    const [model,url]=providers[$('vendor').value];
    $('model').value=model;$('custom').hidden=!!url;$('base').value='';
    $('keys').hidden=!url;$('keys').href=url;$('key').value='';
  }
  $('base').oninput=()=>{$('key').value=''};
  $('vendor').onchange=configAi;
  $('styleReset').onclick=()=>{if(saved){$('prompt').value=defaultDisplay();$('prompt').focus()}};
  async function state(){
    const previous=saved;
    saved=await ask('aiStatus');
    if(saved.configured||previous?.configured||!$('prompt').value.trim())$('prompt').value=displayPrompt();
    $('styleInfo').hidden=!saved.open;
    $('activeStyle').textContent=saved.open?(displayPrompt()):'';
    $('styleEditor').open=true;
    $('aiState').textContent=saved.configured?saved.model+' · '+(saved.open?'已解锁':'已锁定'):'未配置';
    $('saved').hidden=!saved.configured;$('edit').hidden=saved.configured;
    $('lock').hidden=$('locked').hidden=true;
    if(saved.configured)$(saved.open?'lock':'locked').hidden=false;
    $('pass').value=$('key').value=$('unlockPass').value='';
    await reload();
  }
  const restartText={
    waiting:'已记住账号，等待可用的 Pump 页面',
    ambiguous:'有多个 Pump 页面，请选择要使用的标签页',
    mismatch:'Pump 账号已切换，已暂停绑定。请核对账号后重新选择',
    disabled:'已暂停自动恢复，请检查监测开关和 Pump 授权',
    unverified:'暂时无法核对 Pump 账号，请检查登录状态和页面是否加载完成'
  };
  let targetRevision=0;
  async function target(keepList=false){
    const rev=++targetRevision;
    const {target:t,restart:r}=await ask('state');
    if(rev!==targetRevision)return;
    $('targetInfo').textContent=t?'已绑定 Pump 标签页 '+t.id+' · '+(r?.status==='restored'?'重启后已恢复原账号':'账号已核对，重启后自动恢复'):
      (restartText[r?.status]||'尚未绑定');
    $('unbind').hidden=!t&&!r?.remembered;
    if(!keepList)$('tabsWrap').hidden=true;
    if(!keepList)await reload();
  }
  const names={bsc:'BSC',xlayer:'X Layer',hyperevm:'HyperEVM',megaeth:'MegaETH',pulsechain:'PulseChain'};
  $('callNetworkList').textContent=CallNet.chains.map(c=>{
    const n=CallNet.slug(c);return names[n]||n[0].toUpperCase()+n.slice(1);
  }).join(' · ');
  let refresh;
  chrome.storage.onChanged.addListener((d,area)=>{
    if(area==='session'&&(d.callBinding||d.callPumpStatusV1)||area==='local'&&(d.callCfg||d.enabled||d.callPumpAccountV1)){
      clearTimeout(refresh);refresh=setTimeout(()=>target(true).catch(()=>{}),120);
    }
  });
  action('save','cfgNote',async()=>{
    await ask('saveConfig',{on:$('on').checked,wallet:$('wallet').value.trim().toLowerCase(),auto:$('auto').checked,picture:$('picture').checked,seconds:parseInt($('seconds').value,10)});
    await reload();return '已保存。保持 GMGN 追踪页开启即可。';
  });
  action('scan','pumpNote',async()=>{
    if(!await chrome.permissions.request({origins:['https://pump.fun/*']}))throw Error('未授权，仍可复制文案并手动打开币页');
    const tabs=await ask('tabs');$('tabs').replaceChildren();
    $('tabsWrap').hidden=!tabs.length;
    for(const t of tabs)$('tabs').add(new Option(t.id+' · '+t.title,t.id));
    return tabs.length?'':'未找到已加载的 Pump 页面，请打开后刷新列表。';
  });
  action('bind','pumpNote',async()=>{
    $('scan').disabled=$('tabs').disabled=true;
    try{
      await ask('bind',{id:Number($('tabs').value)});await target();
      return '绑定成功。在预览中确认发布或更新后，将在此标签页填写并尝试提交。';
    }finally{$('scan').disabled=$('tabs').disabled=false}
  });
  action('unbind','pumpNote',async()=>{await ask('unbind');await target()});
  $('replace').onclick=()=>{
    $('edit').hidden=false;$('vendor').value=saved.provider;configAi();
    $('model').value=saved.model;$('base').value=saved.base;$('prompt').value=displayPrompt();$('styleEditor').open=true;$('styleInfo').hidden=true;
  };
  action('lock','aiNote',async()=>{await ask('aiLock');await state()});
  action('unlock','aiNote',async()=>{await ask('aiUnlock',{pass:$('unlockPass').value});await state();return '本次解锁最长 8 小时'});
  action('forget','aiNote',async()=>{
    if(!askConfirm('仅删除本机的喊单 AI 配置和密钥？不会撤销服务商的密钥。'))return;
    await ask('aiDelete');$('prompt').value='';configAi();await state();return '已删除本机 AI 配置';
  });
  for(const btn of ['test','saveAi'])action(btn,'aiNote',async()=>{
    const provider=$('vendor').value,host=providers[provider][2],test=btn==='test';
    const data={provider,base:$('base').value,model:$('model').value,key:$('key').value,prompt:$('prompt').value===defaultEN?saved.defaultStyle:$('prompt').value};
    if(!test)data.pass=$('pass').value;
    if(!data.key||!data.model)throw Error('请填写模型和密钥');
    if(host&&!await chrome.permissions.request({origins:['https://'+host+'/*']}))throw Error('未授予该服务商的访问权限');
    $('aiNote').textContent=test?'正在测试…':'正在加密…';
    await ask(test?'aiTest':'aiSave',data);
    if(!test)await state();
    return test?'测试成功，已收到译文。':'已加密保存，翻译可用。';
  });
  async function loadCallSettings(){
    const {callCfg:c}=await chrome.storage.local.get('callCfg');
    if(!c)return;
    for(const key of ['auto','picture','on'])$(key).checked=key==='on'?c.on!==false:!!c[key];
    $('seconds').value=([10,15,30,60].includes(c.seconds)?c.seconds:15)+' 秒';$('wallet').value=c.wallet||'';
  }
  CallDesk.loadCallSettings=loadCallSettings;
  async function init(){
    configAi();
    await loadCallSettings();
    await state();await target();
  }
  globalThis.refreshDesk=page=>page==='ai'?state():target();
  init().catch(e=>$('cfgNote').textContent=e.message);
})();
(()=>{
 if(!globalThis.CallDesk)return;
 const el=id=>document.getElementById(id);
 if(!globalThis.Tide){
   if(location.hash==='#ai')el('aiState').scrollIntoView();
   return;
 }
 const {ask,reload,loadCallSettings}=CallDesk;
 el('quickSwitch').onchange=async e=>{
   const on=e.target.checked;
   try{
     const {callCfg:c,enabled}=await chrome.storage.local.get(['callCfg','enabled']);
     if(!c?.wallet||enabled===false){
       e.target.checked=false;Tide.show('pump');await loadCallSettings();el('on').checked=on;
       if(enabled===false)toast('请先打开监测总开关');
       return;
     }
     await ask('saveConfig',{...c,on});el('on').checked=on;await reload();
   }catch(err){e.target.checked=!on;toast(err.message)}
 };
 globalThis.refreshCallSettings=async page=>{
   try{
     if(page==='pump')await loadCallSettings();
     await globalThis.refreshDesk(page);
   }catch(e){toast(e.message)}
 };
})();
