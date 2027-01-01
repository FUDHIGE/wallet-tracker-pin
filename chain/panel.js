(() => {
  'use strict';
  const el=document.getElementById('chainTools');
  if(!el)return;
  const t=(zh,en)=>globalThis.WtpLang?.en?en:zh;
  const actions={
    go:'M5 19 19 5M6 5h13v13',
    key:'M2 22v-5l8.2-8.2a6 6 0 1 1 5 5L12 17H9v3H6v2zM16 7h.01',
    close:'M6 6l12 12M18 6 6 18',
    shield:'M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6ZM8 12l3 3 5-6'
  };
  const ico=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${actions[k]}"/></svg>`;
  let visible=false;
  const trace=window.MnTraceSettings;
  let openSettings=location.search==='?side=1' && location.hash==='#chainTools';
  // The footer is shared by all tabs. Own just this button, never the
  // global monitoring checkbox or its checked state.
  let footerButton;
  function showTools(){
    footerButton?.remove();
    const label=t('API 设置','API settings');
    el.innerHTML=`<div class="tHead"><b>${t('链上工具','On-chain tools')}</b></div>
      <a class="bhBox" id="traceLaunch" href="${chrome.runtime.getURL('chain/trace.html')}" target="_blank" rel="noopener noreferrer">
        <span class="traceHero">
          <span class="traceTitle"><strong>${t('高手寻踪','Wallet Finder')}</strong> <span class="traceCount">${t('12 条 EVM 链','12 EVM networks')}</span></span>
          <span class="traceSummary">${t('多链多币命中 · 按总利润榜找交集','Multi-chain, multi-token hits')}</span>
        </span>
        <span class="traceOpen"><span>${t('打开工具','Open tool')}</span>${ico('go')}</span>
      </a>
      <button type="button" data-verbatim id="traceEdit" aria-expanded="false" aria-controls="traceForm" disabled>${ico('key')}<span>${label}</span><i aria-hidden="true"></i></button>`;
    const edit=el.querySelector('#traceEdit');
    footerButton=edit;
    document.querySelector('#signature .signatureRow')?.append(edit);
    const initial=openSettings;
    openSettings=false;
    mountSettings(el,edit,initial);
  }
  function mountSettings(host,edit,initial){
    const label=t('API 设置','API settings');
    host.insertAdjacentHTML('beforeend',`<section id="traceConfig">
        <div class="bhBox" id="traceForm" hidden>
          <div class="bhRow"><strong>${ico('key')} GMGN ${label}</strong>
            <button type="button" id="traceClose" aria-label="${t('关闭 API 设置','Close API settings')}">${ico('close')}</button></div>
          <p id="tracePrivacy">${ico('shield')}<span>${t('与贴身盯防共用 Key 和套餐。贴身盯防查持仓另需 GMGN API 签名。Key 在本机加密保存，无需另输密码。查询直连 GMGN。','Wallet Watch shares this key and plan and also requires a GMGN API signature for holdings. The key is encrypted locally without an extra password. Requests go directly to GMGN.')}</span></p>
          <div class="bhRow"><label for="traceKey">API Key</label><small id="traceState"></small></div>
          <input type="password" id="traceKey" autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="tracePrivacy">
          <fieldset><legend>${t('API 套餐 · 必选','API plan · required')}</legend>
            <div>${Object.entries(trace.plans).map(([name,rate])=>`<label>
              <input type="radio" name="tracePlan" required value="${name}"><b>${name}</b>
              <small>${rate} ${t('权重/秒','wt/s')}</small></label>`).join('')}</div></fieldset>
          <p>${t('请按实际套餐选择，用于规划扫描速度。请勿填写签名私钥或助记词。','Select your plan to pace requests. Never enter a private key or seed phrase.')}</p>
          <div class="bhRow"><button type="button" id="traceDelete" hidden>${t('删除本机 Key','Delete local key')}</button>
          <button type="button" id="traceSave">${t('保存配置','Save settings')}</button></div>
        </div>
        <div id="traceNotice" role="status" hidden></div>
      </section>`);
    const get=name=>host.querySelector('#trace'+name);
    const form=get('Form'),save=get('Save'),remove=get('Delete'),close=get('Close');
    const input=get('Key'),note=get('Notice'),desc=get('State');
    const radios=[...form.querySelectorAll('input[type=radio]')];
    let plan='',busy=false;
    function status(msg='',bad=false){
      note.hidden=!msg;note.textContent=msg;note.classList.toggle('bad',bad);
      if(msg)note.scrollIntoView?.({block:'nearest'});
    }
    function storageError(){
      status(t('本机配置读写失败，请重新打开 API 设置。','Storage unavailable. Reopen API settings.'),true);
    }
    function configure(on){
      input.value='';
      form.hidden=!on;
      edit.setAttribute('aria-expanded',String(on));
      edit.setAttribute('aria-controls',form.id);
      edit.dataset.plan=plan;
      edit.title=label+' · '+desc.textContent;
      remove.hidden=!plan;
      input.placeholder=plan?t('留空沿用已保存的 Key','Blank keeps saved key'):t('粘贴只读 API Key','Paste a read-only API key');
      for(const radio of radios)radio.checked=radio.value===plan;
      if(on){
        input.focus({preventScroll:true});
        form.scrollIntoView?.({block:'nearest'});
      }
    }
    function lock(on){
      busy=on;
      for(const field of [input,save,remove,edit,close,...radios])field.disabled=on;
    }
    async function reload(open=false){
      const value=await trace.read();
      if(!form.isConnected||!edit.isConnected||(!open&&!busy&&!form.hidden))return;
      plan=value?.plan||'';
      desc.textContent=plan
        ?t(`已保存 · ${plan} · ${trace.plans[plan]} 权重/秒`,`Saved · ${plan} · ${trace.plans[plan]} wt/s`)
        :t('与贴身盯防共用','Shared with Wallet Watch');
      edit.disabled=false;
      configure(open);
    }
    edit.onclick=()=>{status();configure(form.hidden)};
    close.onclick=()=>{status();configure(false);edit.focus()};
    save.onclick=async()=>{
      const revision=configRevision;
      const newKey=input.value.trim(),next=radios.find(x=>x.checked)?.value;
      if((!plan||newKey)&&!trace.validKey(newKey)){
        input.focus();return status(t('请填写有效的 GMGN API Key。','Enter a valid GMGN API key.'),true);
      }
      if(!next){radios[0].focus();return status(t('请选择你的 API 套餐。','Choose your API plan.'),true)}
      lock(true);
      try{
        const granted=await chrome.permissions.request({origins:['https://openapi.gmgn.ai/*']}).catch(()=>false);
        if(!save.isConnected)return;
        if(!granted)return status(t('请允许访问 openapi.gmgn.ai 后重试。','Allow openapi.gmgn.ai and retry.'),true);
        const old=await trace.read(),apiKey=newKey||old?.apiKey;
        if(!save.isConnected)return;
        if(configRevision!==revision||(old?.plan||'')!==plan){
          await reload(true);return status(t('共用配置已更新，请核对后再保存。','Settings changed. Review them before saving.'),true);
        }
        if(!apiKey)return status(t('已保存的 Key 已被移除，请重新填写。','The saved key was removed. Enter it again.'),true);
        if(old&&newKey&&newKey!==old.apiKey&&!confirm(t('更换共用 Key？使用原 Key 的贴身盯防持仓查询将暂停。加密签名保留，新 Key 需匹配签名。独立凭证不受影响。','Replace the shared key in both tools? The previous signature is kept. Full holdings require a matching signature. Independent credentials are unaffected.')))return;
        if(old?.apiKey!==apiKey||old.plan!==next)await trace.write({apiKey,plan:next});
        await reload();
        status(t('已保存在本机，扫描时验证。','Saved locally. Verified when scanning.'));
      }catch{storageError()}finally{lock(false)}
    };
    remove.onclick=async()=>{
      if(!confirm(t('删除本机共用 Key 和套餐？链上工具和使用此 Key 的持仓查询将停用。钱包、签名和独立凭证会保留。此操作不会撤销 GMGN 官网的 Key。','Delete the shared key and plan? On-chain tools and holdings using this key will stop. Wallets, signatures and independent credentials are kept. The key is not revoked on GMGN.')))return;
      lock(true);
      try{
        await trace.clear();await reload();
        status(t('已删除本机配置。','Local settings deleted.'));
      }catch{storageError()}finally{lock(false)}
    };
    form.onkeydown=e=>{
      if(e.key==='Escape'){e.stopPropagation();if(!busy)close.click()}
      if(e.key==='Enter'&&!e.isComposing&&e.target===input){e.preventDefault();e.stopPropagation();save.click()}
    };
    reload(initial).catch(storageError);
    // Re-read after settings were changed in a separate extension tab.
    refreshTrace=(changed=false)=>{
      if(busy||edit.disabled||!changed&&!form.hidden)return;
      const open=!form.hidden;
      reload(open).then(()=>{
        if(changed)status(open?t('其他页面已更新共用配置，请核对。','Shared settings changed in another tab. Review the new settings.'):'');
      }).catch(storageError);
    };
  }
  let refreshTrace=null,configRevision=0;
  const updates=new BroadcastChannel('mn-trace-config-updated');
  updates.onmessage=()=>{configRevision++;refreshTrace?.(true)};
  window.addEventListener('focus',()=>refreshTrace?.());
  globalThis.WtpLang?.listen(()=>{
    if(visible){openSettings=!el.querySelector('#traceForm')?.hidden;showTools()}
  });
  globalThis.ChainTools={show(on){
    visible=on;
    if(on)showTools();
    else {refreshTrace=null;footerButton?.remove();footerButton=null;el.replaceChildren()}
  }};
})();
