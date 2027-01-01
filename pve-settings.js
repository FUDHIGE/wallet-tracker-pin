(()=>{
  const askConfirm=s=>confirm(globalThis.WtpLang?.text(s)??s);
  const $=id=>document.getElementById(id),local=chrome.storage.local,{call,esc:e}=Pv;
  if(chrome.extension.inIncognitoContext){document.body.textContent='贴身盯防仅在普通窗口使用。';return}
  let info={},mode='home',busy=false,serial=0;
  const t=(zh,en)=>globalThis.WtpLang?.en?en:zh, trace=globalThis.MnTraceSettings;
  let sharedBusy=false,sharedRevision=0,formRevision=0;
  function notice(msg='',bad=false){
    $('sharedMessage').textContent=msg;
    $('sharedMessage').classList.toggle('bad',bad);
  }

  function sharedForm(r,visible){
    const plan=r.sharedPlan||'',saved=!!plan;
    $('sharedForm').hidden=!visible;
    if(!visible){$('sharedForm').replaceChildren();return}
    $('sharedForm').dataset.plan=plan;
    $('sharedForm').innerHTML=`<p class="privacy" id="sharedPrivacy"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6ZM8 12l3 3 5-6"/></svg><span>${t('贴身盯防与链上工具共用 Key 和套餐。Key 在本机加密保存，无需另输密码。查询直连 GMGN。','Wallet Watch and On-chain tools share the key and plan. Encrypted locally without an extra password. Requests go directly to GMGN.')}</span></p>
      <div class="keyRow"><label for="sharedKey">API Key</label><small id="keyState" data-on="${saved}">${saved?t(`已保存 · ${plan} · ${trace.plans[plan]} 权重/秒`,`Saved · ${plan} · ${trace.plans[plan]} wt/s`):t('未配置','Not configured')}</small></div>
      <input id="sharedKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="sharedPrivacy" placeholder="${saved?t('留空沿用已保存的 Key','Leave blank to keep the saved key'):t('粘贴只读 API Key','Paste a read-only API key')}">
      <fieldset><legend>${t('API 套餐 · 必选','API plan · required')}</legend>
        <div class="plans">${Object.entries(trace.plans).map(([name,rate])=>`<label><input type="radio" name="sharedPlan" required value="${name}" ${name===plan?'checked':''}><b>${name}</b><small>${rate} ${t('权重/秒','wt/s')}</small></label>`).join('')}</div>
      </fieldset>
      <p class="sub" id="sharedMode">${t("按实际套餐选择查询速度。请勿填写签名私钥或助记词。","Use your current plan. Never enter a signing key or seed phrase.")}</p>
      <div class="tools">${saved&&mode!=='enroll'?`<button type="button" id="deleteShared" class="danger">${t('删除本机 Key','Delete local key')}</button>`:''}
      <button type="button" class="main" id="saveShared">${(mode==='edit'?t('保存配置','Save settings'):t('保存并继续','Save and continue'))}</button></div>`;
    $('saveShared').onclick=()=>editShared(false);
    if($('deleteShared'))$('deleteShared').onclick=()=>editShared(true);
    $('sharedKey').onkeydown=ev=>{if(ev.key==='Enter'&&!ev.isComposing){ev.preventDefault();editShared(false)}};
    $('sharedForm').oninput=()=>notice();
  }
  const sharedPlan=()=>$('sharedForm').querySelector('input[name=sharedPlan]:checked')?.value||'';
  const editing=()=>$('sharedKey')&&($('sharedKey').value||sharedPlan()!==$('sharedForm').dataset.plan);
  const changedText=()=>t('其他页面已更新共用配置，请核对后再操作。','The shared settings changed in another tab. Review them before continuing.');
  async function editShared(remove){
    if(busy||sharedBusy||$('sharedForm').hidden)return;
    const key=$('sharedKey').value.trim(),plan=sharedPlan(),rev=sharedRevision;
    if(!remove){
      if((!info.sharedPlan||key)&&(!trace.validKey(key)||key.length<6)){
        $('sharedKey').focus();return notice(t('请填写有效的 GMGN API Key。请勿输入钱包私钥或助记词。','Enter a valid GMGN API key. Never enter a wallet private key or seed phrase.'),true);
      }
      if(!plan){$('sharedForm').querySelector('input[type=radio]').focus();return notice(t('请选择你的 API 套餐。','Choose your API plan.'),true)}
    }else if(!confirm(t('删除本机共用 Key 和套餐？链上工具和使用此 Key 的持仓查询将停用。保留钱包名单、独立凭证和加密的签名。此操作不会撤销 GMGN 官网的 Key。','Delete this shared key and plan? On-chain tools and holdings using this key will stop. Wallets, separate credentials and encrypted signatures are kept. The key is not revoked on GMGN.')))return;
    sharedBusy=true;
    const controls=$('sharedForm').querySelectorAll('input,button');
    for(const field of controls)field.disabled=true;
    notice();
    try{
      if(!remove&&!await permit().catch(()=>false))return notice(t('请允许访问 openapi.gmgn.ai 后重试。','Allow openapi.gmgn.ai and retry.'),true);
      const old=await trace.read();
      if(sharedRevision!==rev||(old?.plan||'')!==(info.sharedPlan||'')){
        await refreshShared();notice(changedText(),true);return;
      }
      if(remove)await trace.clear();
      else{
        if(old&&key&&key!==old.apiKey&&!confirm(t('更换共用 Key？两个板块都将使用新 Key。原签名保留，完整持仓需要匹配新签名。独立凭证不受影响。','Replace the shared key for both tools? The previous signature is kept. Full holdings require a matching signature. Independent credentials are unaffected.')))return;
        const apiKey=key||old?.apiKey;
        if(!old||apiKey!==old.apiKey||plan!==old.plan)await trace.write({apiKey,plan});
      }
      $('sharedForm').replaceChildren();
      const next=!remove&&mode==='enroll'?'verify':'home';
      await show(next);
      if(remove||next==='home'&&info.configured&&!info.mismatch)notice(remove?t('已删除共用 Key 和套餐。','Shared key and plan deleted.'):t('共用配置已保存。','Shared settings saved.'));
    }catch{notice(t('共用配置读写失败，请重新打开设置。','Cannot access shared settings. Reopen this page.'),true)}
    finally{
      for(const field of controls)field.disabled=false;
      sharedBusy=false;
      if(sharedRevision!==formRevision)await refreshShared().catch(()=>notice(changedText(),true));
    }
  }

  const btn=(op,t,c='')=>`<button type="button" class="${c}" data-op="${op}">${t}</button>`;
  const passwordInputs=(again=false,label='本地解锁密码')=>`<label>${label}<input id="pass" type="password" placeholder="${again?'至少 8 位，请单独设置':'输入你在本机设置的解锁密码'}" minlength="8" maxlength="512" autocomplete="off"></label>`+(again?'<label>确认本地解锁密码<input id="repeat" type="password" placeholder="再输入一次" autocomplete="off" maxlength="512"></label>':'');
  const permit=()=>chrome.permissions.request({origins:['https://openapi.gmgn.ai/*']});
  const official='<a href="https://gmgn.ai/ai" target="_blank" rel="noopener noreferrer">打开 GMGN 官网 ↗</a>';
  function message(t,ok=false){
    $('ok').textContent=ok?t:'';$('error').textContent=ok?'':t;
    if(t&&!ok)$('error').scrollIntoView({block:'nearest'});
  }
  function sync(){
    return local.get(['pveEnabled','enabled','pveLayout']).then(s=>{
      $('join').checked=!!s.pveLayout?.join;
      $('pause').textContent=s.enabled===false?'插件已暂停。请在插件弹窗打开总开关，恢复自动查询。':'';
    });
  }

  const shield='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6ZM8 12l3 3 5-6"/></svg>';
  const fileIcon='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h5"/></svg>';
  const link=(op,title)=>btn(op,title,'link');
  const tools=(...buttons)=>`<div class="tools">${buttons.join('')}</div>`;
  const line=(op,title)=>`<div class="under">${link(op,title)}</div>`;
  const back=()=>btn('home',t('返回','Back'),'back');
  function progress(n,create=false){
    const labels=create?[t('本机生成','Generate'),t('官网创建','Create key'),t('连接','Connect')]:
      ['API Key',t('签名文件','Signing file'),t('验证连接','Verify')];
    return '<ol class="flow" aria-label="'+t('连接进度','Setup progress')+'">'+labels.map((label,i)=>
      `<li class="${i+1<n?'done':i+1===n?'active':''}" ${i+1===n?'aria-current="step"':''}><b>${i+1<n?'✓':i+1}</b>${label}</li>`
    ).join('')+'</ol>';
  }
  const savedBand=()=>`<div class="band">${shield}<span>${t('已沿用链上工具的 Key','Using the key from On-chain tools')} · ${e(info.sharedPlan)}</span>${link('edit',t('修改','Edit'))}</div>`;
  const newLabel=()=>info.pub?t('继续上次开通','Resume setup'):t('首次开通 GMGN API','Create a GMGN API key');
  const nextNew=()=>info.pub?'bind':'new';
  function generateStep(){
    return `<h3>${t('设置本地解锁密码','Set a local password')}</h3>
      <p>${t('插件会在本机生成签名密钥，用这个密码加密保存私钥。下一步只需把公钥复制到 GMGN。','The extension generates a signing key pair and encrypts the private key locally. Only the public key goes to GMGN.')}</p>
      ${passwordInputs(true)}
      <p class="sub">${t('请记好密码。最后验证时还会用到。','Keep this password for the final verification step.')}</p>
      ${tools(back(),btn('generate',t('生成公钥','Generate public key'),'main'))}`;
  }
  function bindStep(){
    return `<h3>${t('到 GMGN 创建 API Key','Create your API key on GMGN')}</h3>
      <p>${t('只复制下面的公钥，保留首尾两行。','Copy only this public key, including the first and last lines.')}</p>
      <textarea rows="3" readonly id="public" aria-label="${t('GMGN API 公钥','GMGN API public key')}" spellcheck="false">${e(info.pub)}</textarea>
      <div class="copyLine">${btn('copy','复制公钥')}${official}</div>
      <ol class="guide">
        <li>${t('打开上方官网，登录后选择创建 API Key。','Open the official site above, sign in and create an API key.')}</li>
        <li>${t('粘贴公钥。如可选权限，优先选只读。','Paste the public key. Choose read-only access if available.')}</li>
        <li>${t('复制官网生成的 API Key，再回到这里。','Copy the API key from GMGN and return here.')}</li>
      </ol>
      ${tools(btn('home',t('稍后继续','Finish later'),'back'),btn('enroll',t('已拿到 Key，继续','I have the key'),'main'))}
      <details class="secondaryActions"><summary>${t('管理待绑定的公钥','Manage pending key')}</summary>
        <p>${t('本机已保留这对密钥。删除后，用此公钥开通的 Key 将无法在这里签名。','This key pair is saved locally. Deleting it prevents signing with keys created using this public key.')}</p>
        ${btn('discard','删除待绑定凭证','danger')}</details>`;
  }
  function fileHelp(){
    const win=String.raw`%USERPROFILE%\.config\gmgn`;
    return `<details class="find"><summary>${t('在哪找签名文件？','Where can I find the file?')}</summary>
      <p>${t('用 GMGN 官方 CLI 开通过的用户，可在以下目录找 keypair.pem。','If you used the GMGN CLI, look for keypair.pem in the following folder.')}</p>
      <small>${t('Mac 访达按 ⇧⌘G，粘贴目录','Mac · Press ⇧⌘G in Finder and paste')}</small>
      <code>~/.config/gmgn</code>
      <small>${t('Windows 文件资源管理器地址栏','Windows · File Explorer address bar')}</small>
      <code>${win}</code>
      <p>${t('自行生成过密钥的，请选当时保留的 PKCS#8 私钥文件，支持 Ed25519 和 RSA。已丢失的文件无法通过 Key 找回。','For your own key pair, select your original PKCS#8 file (Ed25519 or RSA). An API key cannot recover a lost file.')}</p>
    </details>`;
  }

  function verifyFields(rows,generated){
    const wallet=rows.length?`<label class="test"><span>${t('验证钱包','Test wallet')}</span><select id="pick">${rows.map(w=>`<option value="${e(w.id)}">${e(Pv.short(w.address))} · ${e(Pv.label(w.net))}</option>`).join('')}<option value="">${t('其他公开地址','Other public address')}</option></select></label>`:'';
    return `<div id="verifyBody" ${generated?'':'hidden'}>
      ${generated?'':`<div class="filename">${fileIcon}<b id="filename" data-verbatim></b>${link('reselect',t('重选','Change'))}</div>`}
      ${generated?passwordInputs(false,t('第 1 步设置的本地解锁密码','Local password from step 1')):`<div class="passwords">${passwordInputs(true,t('设置本地解锁密码','Set local password'))}</div>`}
      <p class="sub">${t('密码用于在本机加密签名私钥。重启浏览器或满 8 小时后需再次解锁。','Your password protects the signing key locally. Unlock again after 8 hours or a browser restart.')}</p>
      ${wallet}
      <div id="manual" class="split" ${rows.length?'hidden':''}>
        <label>网络<select id="net">${Pv.options()}</select></label>
        <label>公开钱包地址<input id="addr" placeholder="粘贴完整的公开地址" maxlength="64" autocomplete="off" spellcheck="false"></label>
      </div>
      <p class="mutedRow" id="testHint"></p>
      ${info.permitted?'':`<p class="mutedRow">${t('如 Chrome 询问，请允许访问 openapi.gmgn.ai。','If Chrome asks, allow access to openapi.gmgn.ai.')}</p>`}
      ${tools(generated?btn('bind',t('上一步','Back'),'back'):'',btn('connect',t('验证并连接','Verify and connect'),'main'))}
    </div>`;
  }
  function importStep(rows){
    return `<div id="fileStep">
      <h3>${t('选择 GMGN API 签名文件','Choose your GMGN API signing file')}</h3>
      <p>${t('使用创建这个 Key 时保存的 keypair.pem 或签名私钥 PEM 文件。请勿选择钱包私钥。','Choose the matching keypair.pem or private PEM file for this API key. Never use a wallet private key.')}</p>
      <label class="chooseFile">${fileIcon}${t('选择签名文件','Select signing file')}<input id="file" type="file" accept=".pem,.key,.txt"></label>
      ${fileHelp()}
      ${line(nextNew(),info.pub?newLabel():t('没有配套文件？重新开通','No matching file? Create a new key'))}
      ${info.configured||info.pub?line('home',t('返回','Back')):''}
    </div>${verifyFields(rows,false)}`;
  }
  function selectFile(selected){
    message('');
    const input=$('file'),file=selected&&input.files?.[0];
    const valid=file&&file.size>0&&file.size<=16384;
    if(!valid){
      input.value='';
      for(const field of $('verifyBody').querySelectorAll('input[type=password]'))field.value='';
    }
    $('fileStep').hidden=!!valid;
    $('verifyBody').hidden=!valid;
    $('filename').textContent=valid?file.name:'';
    $('stepsHeader').querySelector('.flow').outerHTML=progress(valid?3:2);
    if(selected&&!valid)message(t('请选择非空的 GMGN API 签名文件，最大 16 KB。','Select a nonempty GMGN API signing file up to 16 KB.'));
    (valid?$('pass'):input).focus();
  }
  function testWallet(rows){
    if($('file'))$('file').onchange=()=>selectFile(true);
    const select=()=>{
      const w=rows.find(x=>x.id===$('pick')?.value);
      $('manual').hidden=!!w;$('addr').value=w?.address||'';
      if(w)$('net').value=w.net;
      $('testHint').textContent=w?t('验证时向 GMGN 查询一次该地址的持仓。通过后开启贴身盯防。','Check this address on GMGN once, then enable Wallet Watch.'):t('填一个公开地址验证，验证通过后开启贴身盯防，不会将地址加入名单。','Test with a public address to enable Wallet Watch. It will not be added to your list.');
    };
    if($('pick'))$('pick').onchange=select;
    select();
  }
  function manage(r){
    const controls=r.mismatch?tools(btn(r.sharedPlan?'import':'edit',r.sharedPlan?t('匹配新签名','Link signing file'):t('恢复共用 Key','Restore shared key'),'main')):
      r.connected?`<div class="tools session"><small>${new Date(r.until).toLocaleString(globalThis.WtpLang?.locale||'zh-CN',{hour12:false})} ${t('自动锁定','auto-lock')}</small>${btn('lock','立即锁定')}</div>`:
      `${passwordInputs()}${tools(btn('unlock',t('解锁持仓','Unlock holdings'),'main'))}`;
    return controls+(r.pub?line('bind',newLabel()):'')+`<details class="secondaryActions"><summary>${t('管理 Key 与签名','Manage key and signature')}</summary>
      ${btn('edit',t('修改共用 Key 和套餐','Edit shared key and plan'))}
      ${r.sharedPlan&&!r.mismatch?btn('import',t('更换签名文件','Replace signing file')):''}
      ${r.pub?'':btn('new',t('重新开通','Create a new key'))}
      ${btn('forget',t('清除持仓凭证','Clear holdings credentials'),'danger')}</details>`;
  }
  function status(r){
    $('apiTitle').textContent=t('GMGN API 设置','GMGN API settings');
    $('status').textContent=r.mismatch?t('签名待匹配','Signature required'):r.connected?t('已连接','Connected'):r.configured?t('签名已锁定','Signature locked'):r.pub?t('待完成开通','Setup pending'):r.sharedPlan?t('待验证签名','Signature pending'):t('未配置','Not configured');
    $('status').dataset.on=String(r.connected&&!r.mismatch);
    const hint=$('signHint');
    hint.textContent=r.mismatch?t('共用 Key 已变更，持仓查询已暂停。已保留原签名，可恢复原 Key 或匹配新签名。','The shared key changed. Holdings are paused. Your signature is kept. Restore your previous key or link a new signing file.'):
      r.configured&&!r.shared?t('当前使用独立加密凭证。更改共用 Key 不影响此连接。','Using separate encrypted credentials. Changing the shared key does not affect this connection.'):
      r.connected?t('已连接完整持仓和盈亏。重启浏览器后需要再次解锁。','Holdings and P&L connected. Unlock again after restarting the browser.'):
      r.configured?t('输入本机密码恢复查询，无需再选签名文件。','Enter the local password. No need to select your signing file again.'):'';
    hint.classList.toggle('warn',!!r.mismatch);
    hint.hidden=mode!=='home'||!hint.textContent;
  }
  async function show(to='home'){
    const ticket=++serial,revision=sharedRevision;
    const [r,cfg]=await Promise.all([call('info'),local.get('pveWallets')]);
    if(ticket!==serial)return;
    if(revision!==sharedRevision)return show(to);
    formRevision=revision;info=r;
    if(['bind','verify','enroll'].includes(to)&&!r.pub)to='home';
    if(to==='new'&&r.pub)to='bind';
    if(to==='verify'&&!r.sharedPlan)to='enroll';
    if(to==='import'&&!r.sharedPlan)to='edit';
    if(to==='home'&&!r.configured&&!r.pub)to=r.sharedPlan?'import':'key';
    mode=to;
    notice();message('');
    const rows=(cfg.pveWallets||[]).filter(w=>w?.id&&Pv.addr(w.net,w.address));
    $('access').dataset.step=to;
    $('access').dataset.connected=String(!!r.connected&&to==='home');
    sharedForm(r,['key','edit','enroll'].includes(to));
    status(r);
    let top='',ui='';
    if(to==='home'&&r.configured){
      if(r.sharedPlan)top=r.shared?savedBand():`<p class="mutedRow">${t('链上工具套餐','On-chain tools plan')} · ${e(r.sharedPlan)}</p>`;
      ui=manage(r);
    }else if(to==='home'&&r.pub){
      top=progress(2,true);
      ui=`<h3>${t('本机公钥已生成','Public key ready')}</h3><p>${t('可继续到 GMGN 创建 Key，或使用已经绑定该公钥的 Key 验证。','Continue creating a key on GMGN or verify with the key created using this public key.')}</p>`+
        tools(btn('bind',newLabel(),'main'))+line(r.sharedPlan?'verify':'enroll',t('已拿到 Key，去验证','I have the key'))+
        (r.sharedPlan?line('import',t('改用已有签名文件','Use a signing file instead')):line('edit',t('使用已有 Key 和签名文件','Use an existing key and file')));
    }else if(to==='key'||to==='edit'||to==='enroll'){
      if(to==='enroll')top=progress(3,true)+`<p class="warn">${t('请填写用刚才的公钥创建的 API Key。保存后链上工具也会使用此 Key。','Enter the key created with this public key. Saving also applies it to On-chain tools.')}</p>`;
      if(to==='key')top=progress(1);
      ui=to==='key'?line(nextNew(),newLabel()):line(to==='enroll'?'bind':'home',t('返回','Back'));
    }else if(to==='new'){top=progress(1,true);ui=generateStep()}
    else if(to==='bind'){top=progress(2,true);ui=bindStep()}
    else if(to==='verify'){top=progress(3,true)+savedBand();ui=verifyFields(rows,true)}
    else if(to==='import'){top=progress(2)+savedBand();ui=importStep(rows)}
    if(r.configured&&(to==='import'||to==='verify'))top+=`<p class="warn">${t('验证成功后才替换原签名。','Your current signature is kept until verification succeeds.')}</p>`;
    $('stepsHeader').innerHTML=top;
    $('steps').innerHTML=(r.problem&&!r.mismatch&&mode==='home'?`<p class="warn">${e(r.problem)}</p>`:'')+ui;
    if($('addr'))testWallet(rows);
    if(to==='enroll'&&$('sharedKey')&&r.sharedPlan)$('sharedKey').placeholder=t('填入新 Key，留空使用已保存的 Key','Paste the new key, or leave blank for the saved key');
  }
  $('join').onchange=async()=>{
    const {pveLayout:l}=await local.get('pveLayout');
    await local.set({pveLayout:{...l,join:$('join').checked}});
    message($('join').checked?'两个面板都开启时合并显示，未出现共振面板时仍可独立盯防。':'已恢复独立浮窗。',true);
  };
  $('reset').onclick=async()=>{await local.set({pveLayout:{join:$('join').checked}});message('已重置浮窗位置',true)};
  $('clearList').onclick=async()=>{
    const rows=(await local.get('pveWallets')).pveWallets||[];
    const count=new Set(rows.map(w=>Pv.addr(w.net,w.address))).size;
    if(count&&askConfirm('清除全部 '+count+' 个重点钱包和看板快照？此操作无法撤销。')){
      await call('clearWallets');
      message('已清空重点钱包',true);
    }
  };


  function failAt(id,text){$(id).focus();throw Error(text)}
  function validate(){
    const file=$('file')?.files?.[0];
    if(mode==='import'&&(!file||file.size>16384||!file.size))failAt('file','请选择配套的 GMGN API 签名私钥 PEM 文件');
    const pass=$('pass').value;
    if(pass.length<8||!pass.trim())failAt('pass','本地解锁密码至少 8 位');
    if($('repeat')&&pass!==$('repeat').value)failAt('repeat','两次本地解锁密码不一致');
    const net=$('net')?.value,address=$('addr')?.value.trim();
    if($('addr')&&!Pv.addr(net,address))failAt($('manual').hidden?'pick':'addr','请核对网络和公开钱包地址，输入完整的 '+Pv.label(net)+' 地址');
    return {pass,file,api:'',shared:true,net,address};
  }
  $('access').addEventListener('keydown',ev=>{
    if(ev.isComposing||ev.key!=='Enter'||!['repeat','pass','addr'].includes(ev.target.id))return;
    if(ev.target.id==='pass'&&$('repeat')){ev.preventDefault();$('repeat').focus();return}
    const target=$('steps').querySelector('[data-op=generate],[data-op=connect],[data-op=unlock]');
    if(target&&!target.closest('[hidden]')){ev.preventDefault();target.focus()}
  });
  $('access').addEventListener('click',async ev=>{
    const button=ev.target.closest('[data-op]');
    if(!button||busy||sharedBusy||!ev.isTrusted||button.closest('[hidden]'))return;
    const op=button.dataset.op;
    if(editing()&&!confirm(t('放弃未保存的共用配置？','Discard unsaved shared settings?')))return;
    busy=true;button.disabled=true;message('');
    const original=globalThis.WtpLang?.source(button.firstChild)??button.textContent;
    try{
      if(['home','edit','new','import','bind','verify','enroll'].includes(op)){
        await show(op);
        if($('access').getBoundingClientRect().top<0)$('access').scrollIntoView({block:'start'});
        return;
      }
      if(op==='reselect'){selectFile(false);return}
      if(op==='copy'){
        try{
          await navigator.clipboard.writeText(info.pub);
          button.textContent='✓ 公钥已复制';button.classList.add('copied');
        }catch{
          $('public').focus();$('public').select();
          message('公钥已选中。请用 Ctrl+C 或 ⌘C 手动复制。');
        }
        return;
      }

      if(op==='forget'||op==='discard'){
        if(!askConfirm(op==='forget'?t('删除本机持仓凭证和待绑定密钥对？共用 Key 和套餐将保留。如需撤销 API Key，请前往 GMGN 官网。','Delete holdings credentials and pending key pairs? The shared key and plan will remain. Revoke API keys on GMGN separately.'):'删除本机待绑定的 GMGN API 签名私钥？对应的 API 公钥将不能用于本机连接。'))return;
        await call(op);await show();return;
      }
      if(op==='lock'){await call('lock');await show();return}
      const {pass,file,api,shared,net,address}=validate();
      if(op==='generate'){
        button.textContent='正在本机生成公钥…';
        await call('generate',{pass});
        await show('bind');
      }else if(op==='connect'||op==='unlock'){
        button.textContent=op==='unlock'?'正在解锁…':'正在验证持仓…';
        const rev=formRevision;
        if(!info.permitted&&!await permit().catch(()=>false))throw Error('尚未授权。请重试并允许访问 openapi.gmgn.ai，才能查询持仓。');
        if(op==='unlock')await call('unlock',{pass});
        else{
          let priv;
          if(rev!==sharedRevision){await show();throw Error(changedText())}
          if(file){
            try{priv=await file.text()}catch{throw Error(t('文件读取失败，请重新选择签名文件。','Cannot read the signing file. Select it again.'))}
          }
          if(rev!==sharedRevision){await show();throw Error(changedText())}
          await call('connect',{generated:mode==='verify',pub:mode==='verify'?info.pub:undefined,priv,shared,api,pass,net,address});
          await local.set({pveEnabled:true});
        }
        await show();
        message(op==='unlock'?'已解锁 API':(await local.get('pveWallets')).pveWallets?.length?'持仓验证通过，请在看板查看持仓。':'已连接。点看板的「＋」添加第一个重点钱包。',true);
      }
    }catch(err){
      const detail=err.message||t('未能连接，请重试。','Connection failed. Try again.');
      const mismatch=/签名不匹配|认证失败|SIGNATURE/.test(detail);
      message(mismatch?t('验证失败。请确认签名文件与 API Key 配套，再检查权限、IP 白名单和系统时间。','Verification failed. Match your key with its signing file and check permissions, the IP allowlist and system time.'):detail);
      if(mismatch&&$('verifyBody')){
        const change=$('steps').querySelector('[data-op="reselect"]');
        if(change)change.focus();
      }
    }
    finally{
      if(op!=='copy'&&!button.childElementCount)button.textContent=original;
      button.disabled=false;busy=false;
      if(formRevision!==sharedRevision)await refreshShared().catch(()=>notice(changedText(),true));
    }
  });
  chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&(c.enabled||c.pveEnabled||c.pveLayout))sync()});

  const dirty=()=>!!(editing()||$('pass')?.value||$('repeat')?.value||$('file')?.files?.length||$('addr')&&!$('manual').hidden&&$('addr').value);
  async function refreshShared(){
    const changed=dirty()||mode==='verify';
    await show();
    if(changed)notice(changedText(),true);
  }
  const changes=new BroadcastChannel('mn-trace-config-updated');
  changes.onmessage=()=>{
    sharedRevision++;
    if(!busy&&!sharedBusy)refreshShared().catch(err=>message(err.message));
  };
  sync();Promise.resolve(globalThis.WtpLang?.ready).then(()=>show()).catch(err=>message(err.message));
  globalThis.WtpLang?.listen(()=>{
    if(!serial||busy||sharedBusy||dirty())return;
    show(mode).catch(err=>message(err.message));
  });
  setInterval(async()=>{
    if(busy||sharedBusy||!['home','key','import'].includes(mode)||document.hidden||dirty())return;
    const ticket=serial;
    try{
      const x=await call('info');
      if(ticket===serial&&!busy&&!sharedBusy&&!dirty()&&['sharedPlan','shared','mismatch','connected','configured','problem','pub','permitted'].some(k=>x[k]!==info[k]))await show();
    }catch{/* 下次轮询重试 */}
  },3000);

})();
