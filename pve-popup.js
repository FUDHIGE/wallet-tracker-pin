(() => {
  const $=id=>document.getElementById(id);
  if(chrome.extension.inIncognitoContext){$('pveCtl').remove();return}
  const t=(zh,en)=>globalThis.WtpLang?.en?en:zh;
  async function read(){
    const x=await chrome.storage.local.get(['pveEnabled','pveWallets','enabled']);
    $('pveEnable').checked=!!x.pveEnabled;
    $('pveCount').textContent=new Set((x.pveWallets||[]).map(w=>w.address)).size+' 个钱包 · '+(x.enabled===false?'总开关已暂停':x.pveEnabled?(document.body.classList.contains('side')?'侧边栏显示':'已开启'):t('盯防已关闭','Wallet Watch off'));
  }
  $('pveEnable').onchange=async e=>{
    const on=e.target.checked;
    await chrome.storage.local.set({pveEnabled:on});
    if(on)toast('已开启贴身盯防，点「＋」添加钱包',true);
  };
  $('pvePage').onclick=()=>chrome.runtime.openOptionsPage();
  function buttonLabel(){
    $('pvePage').textContent=t('API 设置','API settings');
    $('pvePage').title=t('配置 GMGN API Key 和持仓签名','Set up your GMGN API key and holdings signature');
  }
  buttonLabel();
  globalThis.WtpLang?.listen(()=>{buttonLabel();read()});
  chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&(c.pveEnabled||c.pveWallets||c.enabled))read()});
  read();
})();
