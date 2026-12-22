(()=>{
  const askConfirm=s=>confirm(globalThis.WtpLang?.text(s)??s);
  const $=id=>document.getElementById(id),local=chrome.storage.local,{call,esc:e}=Pv;
  if(chrome.extension.inIncognitoContext){document.body.textContent='贴身盯防仅在普通窗口使用。';return}
  let info={},mode='home',busy=false,serial=0;
  const btn=(op,t,c='')=>`<button type="button" class="${c}" data-op="${op}">${t}</button>`;
  const pass=(again=false,label='本地解锁密码')=>`<label>${label}<input id="pass" type="password" placeholder="${again?'至少 8 位，请单独设置':'输入你在本机设置的解锁密码'}" minlength="8" maxlength="512" autocomplete="off"></label>`+(again?'<label>确认本地解锁密码<input id="repeat" type="password" placeholder="再输入一次" autocomplete="off" maxlength="512"></label>':'');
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
  function flow(n){
    return '<ol class="flow" aria-label="开通进度">'+['设置密码','官网创建','验证连接'].map((t,i)=>
      `<li class="${i+1<n?'done':i+1===n?'active':''}" ${i+1===n?'aria-current="step"':''}><b>${i+1<n?'✓':i+1}</b>${t}</li>`
    ).join('')+'</ol>';
  }
  const actions=(back,next,label,prev='上一步')=>`<div class="tools">${btn(back,prev,'back')}${btn(next,label,'main')}</div>`;
  function start(){
    const pending=!!info.pub;
    return `<div class="paths">
      <button class="path" type="button" data-op="import"><b>已有 API，直接连接</b><small>导入 GMGN API Key 和配套的 GMGN API 签名私钥文件。</small></button>
      <button class="path" type="button" data-op="${pending?'bind':'new'}"><b>${pending?'继续上次的开通':'首次开通 GMGN API'}</b><small>${pending?'本机已保留公钥。继续到官网创建 API Key 或验证。':'设置本地密码，复制公钥到 GMGN，再回来验证。'}</small></button>
      </div>
      ${pending?btn('verify','已用本机公钥创建 API Key，直接验证','wide')+`<details id="advanced"><summary>管理待绑定的凭证</summary>
        <p>忘记密码时，请先在 GMGN 撤销对应的 API Key，再删除待绑定凭证并重新生成。</p>
        ${btn('discard','删除待绑定凭证','danger')}</details>`:''}
      ${info.configured?'<div class="tools">'+btn('home','返回已保存的凭证','back')+'</div>':''}`;
  }
  function generateStep(){
    return `${flow(1)}<h3>设置本地解锁密码</h3>
    <p>用它加密这台设备上的 GMGN API 凭证。请设置独立密码，避免使用 GMGN 登录密码。第 3 步还会用到。</p>
    ${pass(true)}
    <p class="sub">请记好密码。插件无法找回密码，忘记后需重新开通。</p>
    ${actions('start','generate','生成公钥，下一步','返回')}`;
  }
  function bindStep(){
    return `${flow(2)}<h3>在 GMGN 创建 API Key</h3>
      <p>保留本页，按顺序操作。公钥已生成，刷新后也可以继续。</p>
      <label>GMGN API 公钥<textarea rows="4" readonly id="public" spellcheck="false">${e(info.pub)}</textarea></label>
      <div class="copyLine">${btn('copy','复制公钥')}${official}</div>
      <ol class="guide">
        <li>点「复制公钥」，再打开上方官网并登录。<p>确认地址是 gmgn.ai/ai，官网会在新标签页打开。</p></li>
        <li>找到 API Key 管理入口，选择创建 API Key。<p>把公钥完整粘贴到公钥栏，保留首尾两行。若要填写名称，可用「贴身盯防」。如可选权限，优先选只读。</p></li>
        <li>确认创建，复制官网给出的 <b>API Key</b>。<p>复制后切回这个标签页，点下方按钮。请勿把 API Key 发给他人。</p></li>
      </ol>
      ${actions('start','verify','已拿到 API Key，下一步','稍后继续')}`;
  }
  const lookup=()=>globalThis.WtpLang?.en?String.raw`Check only whether the official GMGN CLI file ~/.config/gmgn/keypair.pem (Windows: %USERPROFILE%\.config\gmgn\keypair.pem) exists. If found, open its folder and report the location so I can select it myself. Report if missing or inaccessible. Do not read the file, reveal, copy or upload credentials, search for wallet keys or seed phrases, or create or change files.`:findPrompt;
  globalThis.WtpLang?.listen(()=>{if($('findText'))$('findText').value=lookup()});
  const findPrompt=String.raw`请在我这台电脑上检查 GMGN 官方 CLI 的默认文件 ~/.config/gmgn/keypair.pem（Windows 为 %USERPROFILE%\.config\gmgn\keypair.pem）是否存在。我需要在插件里自行选择 GMGN API 签名私钥文件。只检查这个路径的文件名，找到后请打开所在文件夹并告诉我位置，未找到或无法访问请直接说明。请勿打开或读取文件内容，不要展示、复制或上传任何凭证，不要搜索钱包私钥或助记词，不要创建或修改文件。`;
  function verifyStep(rows,importing){
    const intro=importing?`<h3>连接已有 GMGN API</h3>
      <p>选择与 GMGN API Key 配套的文件。用 GMGN 官方 CLI 创建过凭证的用户，可直接选择 <b>keypair.pem</b>，无需拆分。</p>
      <label>GMGN API 签名私钥文件<input type="file" id="file" accept=".pem,.key,.txt"></label>
      <p class="sub">也支持单独的 PKCS#8 PEM 文件（Ed25519 或 RSA）。请勿选择钱包私钥。</p>
      <div class="copyLine"><b>找不到文件？</b>${btn('findKey','复制 AI 查找指令')}</div>
      <p class="sub" id="findStatus" role="status">把指令发给能访问本机的 AI，只让它定位文件夹。请勿把文件或 API Key 发给 AI。</p>
      <div id="manualCopy" hidden><textarea id="findText" aria-label="AI 查找指令" readonly rows="5" spellcheck="false">${e(lookup())}</textarea></div>
      <p class="sub">仅凭 API Key 无法恢复 GMGN API 签名私钥。文件已丢失时，可返回「首次开通 GMGN API」创建新凭证。</p>`:
      `${flow(3)}<h3>粘贴 API Key，验证连接</h3><p>填写刚才从 GMGN 官网复制的 API Key。上一步由插件生成的公钥仅用于官网创建。</p>`;
    return `${intro}
      <label>GMGN API Key<input id="key" type="password" autocomplete="off" maxlength="1024" placeholder="粘贴 GMGN 官网生成的 API Key" spellcheck="false"></label>
      ${pass(importing,importing?'设置本地解锁密码':'第 1 步设置的本地解锁密码')}
      ${rows.length?'<label>验证用的重点钱包<select id="pick">'+rows.map(w=>'<option value="'+e(w.id)+'">'+e(Pv.short(w.address))+' · '+e(w.net.toUpperCase())+'</option>').join('')+'<option value="">手动填写其他公开地址</option></select></label><div id="selected" class="hint"></div>':''}
      <div id="manual" class="split" ${rows.length?'hidden':''}>
        <label>网络<select id="net">${Pv.chains.map(n=>'<option value="'+n+'">'+n.toUpperCase()+'</option>').join('')}</select></label>
        <label>公开钱包地址<input id="addr" placeholder="粘贴完整的公开地址" maxlength="64" autocomplete="off" spellcheck="false"></label>
      </div>
      <p class="sub" id="testHint"></p>
      <p>点验证后，如 Chrome 询问是否允许访问 openapi.gmgn.ai，请点「允许」。验证通过后会加密保存凭证，开启贴身盯防并查询重点钱包。</p>
      ${actions(importing?'start':'bind','connect','验证并连接',importing?'返回':'上一步')}`;
  }
  function testWallet(rows){
    const select=()=>{
      const w=rows.find(x=>x.id===$('pick')?.value);
      $('manual').hidden=!!w;
      if($('selected')){
        $('selected').hidden=!w;
        $('selected').textContent=w?w.address:'';
      }
      $('addr').value=w?.address||'';
      if(w)$('net').value=w.net;
      $('testHint').textContent=w?'已选好一个重点钱包，插件将向 GMGN 查询它的持仓。':'选好网络，粘贴一个想查询的钱包公开地址。仅用于验证，不会自动添加到名单。';
    };
    if($('pick'))$('pick').onchange=select;
    select();
  }
  function manage(r){
    const content=r.connected?`<div class="hint"><b>专业版已连接</b><br>${new Date(r.until).toLocaleString(globalThis.WtpLang?.locale||'zh-CN',{hour12:false})} 自动锁定</div><div class="tools">${btn('lock','立即锁定')}</div>`:
      `<p>本机已保存 GMGN API 凭证，输入解锁密码即可继续使用。</p>${pass()}<div class="tools">${btn('unlock','解锁 API','main')}</div>`;
    return content+`<div class="tools">${btn('import','导入已有 API')}${btn('replace',r.pub?'继续更换凭证':'更换凭证')}${btn('forget','断开并清除凭证','danger')}</div>`;
  }
  async function show(to='home'){
    const ticket=++serial;
    const [r,cfg]=await Promise.all([call('info'),local.get('pveWallets')]);
    if(ticket!==serial)return;
    info=r;
    if(to==='start')to=r.configured?'replace':'home';
    if((to==='bind'||to==='verify')&&!r.pub||to==='new'&&r.pub)to=r.configured?'replace':'home';
    mode=to;
    const rows=cfg.pveWallets||[];
    $('status').textContent=r.connected?'专业版 · 已连接':r.problem||(r.configured?'基础版 · API 已锁定':r.pub?'基础版 · 待完成':'基础版 · 未连接');
    $('status').dataset.on=String(r.connected);
    let ui='';
    if(to==='home'&&r.configured)ui=manage(r);
    else{
      if(r.configured)ui='<p class="hint">新凭证验证通过后，才会替换原有凭证。</p>';
      if(to==='home'||to==='replace')ui+=start();
      else if(to==='new')ui+=generateStep();
      else if(to==='bind')ui+=bindStep();
      else if(to==='verify'||to==='import')ui+=verifyStep(rows,to==='import');
    }
    $('steps').innerHTML=ui;
    if($('addr'))testWallet(rows);
  }
  $('join').onchange=async()=>{
    const {pveLayout:l}=await local.get('pveLayout');
    await local.set({pveLayout:{...l,join:$('join').checked}});
    message($('join').checked?'两个面板都开启时合并显示，未出现共振面板时仍可独立盯防。':'已恢复独立浮窗。',true);
  };
  $('reset').onclick=async()=>{await local.set({pveLayout:{join:$('join').checked}});message('已重置浮窗位置',true)};
  $('clearList').onclick=async()=>{
    const rows=(await local.get('pveWallets')).pveWallets||[];
    if(rows.length&&askConfirm('清除全部 '+rows.length+' 个重点钱包和看板快照？此操作无法撤销。')){
      await call('clearWallets');
      message('已清空重点钱包',true);
    }
  };
  function failAt(id,text){$(id).focus();throw Error(text)}
  function validate(){
    const file=$('file')?.files[0],api=$('key')?.value.trim();
    if(mode==='import'&&(!file||file.size>16384||!file.size))failAt('file','请选择配套的 GMGN API 签名私钥 PEM 文件');
    if($('key')){
      if(!api)failAt('key','请粘贴从 GMGN 官网复制的 API Key');
      if(/-----BEGIN|PUBLIC KEY|PRIVATE KEY/i.test(api))failAt('key','这里需要 GMGN 官网创建后给出的 API Key，请重新复制。');
      if(!/^[!-~]{6,1024}$/.test(api))failAt('key','请检查 GMGN API Key 是否复制完整，内容中不能包含空格。');
    }
    const pass=$('pass').value;
    if(pass.length<8||!pass.trim())failAt('pass','本地解锁密码至少 8 位');
    if($('repeat')&&pass!==$('repeat').value)failAt('repeat','两次本地解锁密码不一致');
    const net=$('net')?.value,address=$('addr')?.value.trim();
    if($('addr')&&!Pv.addr(net,address))failAt($('manual').hidden?'pick':'addr','请核对网络和公开钱包地址，输入完整的 '+net.toUpperCase()+' 地址');
    return {pass,file,api,net,address};
  }
  $('steps').addEventListener('click',async ev=>{
    const button=ev.target.closest('[data-op]');
    if(!button||busy||!ev.isTrusted)return;
    const op=button.dataset.op;
    busy=true;button.disabled=true;message('');
    const original=globalThis.WtpLang?.source(button.firstChild)??button.textContent;
    try{
      if(['home','start','new','import','bind','verify','replace'].includes(op)){
        await show(op);
        if($('access').getBoundingClientRect().top<0)$('access').scrollIntoView({block:'start'});
        return;
      }
      if(op==='findKey'){
        try{
          await navigator.clipboard.writeText(lookup());
          $('manualCopy').hidden=true;
          $('findStatus').textContent='✓ 指令已复制。请粘贴给能访问本机的 AI，找到后自行选择文件。请勿发送文件或 API Key。';
        }catch{
          $('manualCopy').hidden=false;
          $('findStatus').textContent='指令已选中，请按 Ctrl+C 或 ⌘C 复制。';
          $('findText').focus();$('findText').select();
        }
        return;
      }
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
        if(!askConfirm(op==='forget'?'断开 API 并删除本机凭证及待绑定密钥对？请另行在 GMGN 撤销 API Key。':'删除本机待绑定的 GMGN API 签名私钥？对应的 API 公钥将不能用于本机连接。'))return;
        await call(op);await show(op==='discard'?'start':'home');return;
      }
      if(op==='lock'){await call('lock');await show();return}
      const {pass,file,api,net,address}=validate();
      if(op==='generate'){
        button.textContent='正在本机生成公钥…';
        await call('generate',{pass});
        await show('bind');
      }else if(op==='connect'||op==='unlock'){
        button.textContent=op==='unlock'?'正在解锁…':'正在验证持仓…';
        if(!info.permitted&&!await permit())throw Error('尚未授权。请重试并允许访问 openapi.gmgn.ai，才能查询持仓。');
        if(op==='unlock')await call('unlock',{pass});
        else{
          await call('connect',{generated:mode==='verify',pub:mode==='verify'?info.pub:undefined,priv:file?await file.text():undefined,api,pass,net,address});
          await local.set({pveEnabled:true});
        }
        await show();
        message(op==='unlock'?'已解锁 API':(await local.get('pveWallets')).pveWallets?.length?'持仓验证通过，请在看板查看持仓。':'已连接。点看板的「＋」添加第一个重点钱包。',true);
      }
    }catch(err){message(err.message)}
    finally{
      if(op!=='copy'&&!button.childElementCount)button.textContent=original;
      button.disabled=false;busy=false;
    }
  });
  chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&(c.enabled||c.pveEnabled||c.pveLayout))sync()});
  sync();show().catch(err=>message(err.message));
  setInterval(async()=>{
    if(busy||mode!=='home'||document.hidden||$('pass')?.value)return;
    const ticket=serial;
    try{
      const x=await call('info');
      if(ticket===serial&&!busy&&!$('pass')?.value&&['connected','configured','problem','pub','permitted'].some(k=>x[k]!==info[k]))await show();
    }catch{/* 下次轮询重试 */}
  },3000);
})();
