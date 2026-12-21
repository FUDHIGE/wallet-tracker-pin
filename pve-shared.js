// 仅按实际网络识别。同一 EVM 地址可以分别关注。
const Pv = (()=>{
  const chains=['sol','bsc','base','eth'];
  function addr(net,a){
    if(!chains.includes(net)||typeof a!=='string')return '';
    a=a.trim();
    if(net!=='sol')return /^0x[\da-f]{40}$/i.test(a)?a.toLowerCase():'';
    if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a))return '';
    let n=0n;
    for(const c of a)n=n*58n+BigInt('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(c));
    return a.match(/^1*/)[0].length+(n?Math.ceil(n.toString(2).length/8):0)===32?a:'';
  }
  const clean=(v,l=32)=>typeof v==='string'?v.replace(/[\x00-\x09\x0b-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,l):'';
  const num=v=> (typeof v==='number'||(typeof v==='string'&&v.trim()))&&Number.isFinite(+v)?+v:null;
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const short=a=>a.slice(0,5)+'…'+a.slice(-4);
  const call=async(op,params={})=>{
    const r=await chrome.runtime.sendMessage({...params,pve:op});
    if(!r?.ok)throw new Error(r?.message||'请刷新页面后重试');
    return r.data;
  };
  return {addr,chains,clean,num,short,esc,call};
})();
