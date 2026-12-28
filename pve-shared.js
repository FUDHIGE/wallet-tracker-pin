// 仅按实际网络识别。同一 EVM 地址可以分别关注。
const Pv = (()=>{
  // Wallet Watch requires both portfolio holdings and activity. Search-only
  // networks may appear in chat but must never fall back to another EVM chain.
  const markets=new Map([
    ['sol','SOL'],['bsc','BSC'],['base','BASE'],['eth','ETH'],
    ['arbitrum','ARB'],['hyperevm','HyperEVM'],['robinhood','RBH'],
    ['arc','ARC'],['stable','STABLE'],['avalanche','AVAX'],['elysium','ELYSIUM']
  ]);
  const chains=Object.freeze([...markets.keys()]);
  const label=net=>markets.get(net)||'—';
  const names=new Map([['arbitrum','Arbitrum'],['robinhood','Robinhood'],['avalanche','Avalanche']]);
  const options=()=>chains.map(n=>'<option value="'+n+'">'+label(n)+(names.has(n)?' · '+names.get(n):'')+'</option>').join('');
  const aliases=new Map([['arb','arbitrum'],['rbh','robinhood'],['avax','avalanche'],
    ['hype','hyperevm'],['hyper','hyperevm'],['hyper-evm','hyperevm'],['hyper_evm','hyperevm'],
    ['1','eth'],['56','bsc'],['8453','base'],['101','sol'],['42161','arbitrum'],['43114','avalanche'],['999','hyperevm'],
    ['solana','sol'],['ethereum','eth'],['bnb','bsc']]);
  function network(value){
    const n=typeof value==='string'||Number.isSafeInteger(value)?String(value).toLowerCase():'';
    return aliases.get(n)||(markets.has(n)?n:'');
  }
  function walletLink(raw){
    const match=/^https:\/\/(?:www\.)?gmgn\.ai\/([a-z0-9_-]+)\/(?:address|wallet)\/(?:[a-z0-9-]{1,32}_)?([a-z0-9]+)\/?(?:[?#].*)?$/i.exec(raw);
    if(!match)return null;
    const net=network(match[1]);
    if(!net||new URL(raw).searchParams.getAll('chain').some(n=>network(n)!==net))return {unsupported:true};
    return {net,address:match[2]};
  }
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
  return {addr,chains,label,options,network,walletLink,clean,num,short,esc,call};
})();
