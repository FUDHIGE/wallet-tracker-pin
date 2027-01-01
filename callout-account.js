// Only the signed-in site's own portfolio link. Ignore profile links in the
// feed, the current URL, arbitrary avatars, wallet balances and page internals.
const CallAccount=(()=>{
  async function profile(){
    if(window!==top||location.origin!=='https://pump.fun')return '';
    const rendered=x=>x.isConnected&&x.getClientRects().length&&getComputedStyle(x).visibility==='visible';
    const links=[...document.querySelectorAll('header a[data-testid="topbar-wallet-positions-link"]')]
      .filter(a=>rendered(a)&&!a.closest('article,[role=row],dialog,[role=dialog]'));
    if(links.length!==1)return '';
    const a=links[0],bar=a.closest('header');
    const account=bar.querySelector('button[data-testid="topbar-account-menu-trigger"]');
    if(!account||account.disabled||!rendered(account)||a.origin!==location.origin)return '';
    if([...bar.querySelectorAll('button,a')].some(x=>rendered(x)&&
      /^(?:登录|登入|登錄|log\s?in|sign in|登录或注册|log in or sign up)$/i.test((x.getAttribute('aria-label')||x.textContent||'').trim())))return '';
    const path=a.pathname.match(/^\/profile\/([^/]+)\/?$/);
    if(!path)return '';
    const name=decodeURIComponent(path[1]);
    if(!/^[\p{L}\p{N}_.-]{1,96}$/u.test(name)||/^(me|self|undefined|null|settings)$/i.test(name))return '';
    const input=new TextEncoder().encode('pump.fun/profile/v1/'+name);
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',input)),n=>n.toString(16).padStart(2,'0')).join('');
  }
  async function read(tabId){
    try{
      const rows=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func:profile});
      const [r]=rows;
      return rows.length===1&&r?.frameId===0&&/^[a-f0-9]{64}$/.test(r.result)?r.result:'';
    }catch{return ''}
  }
  return {read};
})();
