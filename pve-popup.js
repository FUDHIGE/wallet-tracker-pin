(() => {
  const $=id=>document.getElementById(id);
  if(chrome.extension.inIncognitoContext){$('pveCtl').remove();return}
  async function read(){
    const x=await chrome.storage.local.get(['pveEnabled','pveWallets','enabled']);
    $('pveEnable').checked=!!x.pveEnabled;
    $('pveCount').textContent=(x.pveWallets?.length||0)+' 个钱包 · '+(x.enabled===false?'总开关已暂停':x.pveEnabled?(document.body.classList.contains('side')?'侧边栏显示':'已开启'):'可免 API 使用');
  }
  $('pveEnable').onchange=async e=>{
    const on=e.target.checked;
    await chrome.storage.local.set({pveEnabled:on});
    if(on)toast('已开启贴身盯防，点「＋」添加钱包',true);
  };
  $('pvePage').onclick=()=>chrome.runtime.openOptionsPage();
  chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&(c.pveEnabled||c.pveWallets||c.enabled))read()});
  read();
})();
