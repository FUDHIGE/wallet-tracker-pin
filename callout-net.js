// Shared by the worker, GMGN content scripts, the standalone desk and the side panel.
// Only verified Pump networks may enter the callout workflow. An EVM address
// alone never identifies a chain.
;(()=>{
  'use strict';
  const networks=[
    // GMGN key, display label, EIP-155 chain ID, Pump query value, aliases
    ['bsc','BSC',56,'bsc',['bnb','bnbchain','bnb chain','bnb smart chain','binance','binance smart chain']],
    ['elysium','ELY',99901,'elysium',['ely']],
    ['xlayer','X Layer',196,'xlayer',['x-layer','x_layer','x layer']],
    ['robinhood','RBH',4663,'robinhood',['rbh','robinhoodchain','robinhood-chain','robinhood_chain','robinhood chain']],
    ['base','BASE',8453,'base',[]],
    ['ink','Ink',57073,'ink',[]],
    ['eth','ETH',1,'ethereum',[]],
    ['polygon','POL',137,'polygon',['matic','pol']],
    ['arc','ARC',5042,'arc',[]],
    ['arbitrum','ARB',42161,'arbitrum',['arb','arbitrum one']],
    ['hyperevm','HYPE',999,'hyperevm',['hyper','hype','hyper-evm','hyper_evm','hyper evm']],
    ['avalanche','AVAX',43114,'avalanche',['avax','avalanche c-chain']],
    ['cronos','Cronos',25,'cronos',[]],
    ['monad','MON',143,'monad',['mon']],
    ['optimism','OP',10,'optimism',['op','op mainnet']],
    ['pulsechain','PulseChain',369,'pulsechain',['pulse-chain','pulse_chain','pulse chain']],
    ['mantle','Mantle',5000,'mantle',[]],
    ['plasma','Plasma',9745,'plasma',[]],
    ['sonic','Sonic',146,'sonic',[]],
    ['berachain','Berachain',80094,'berachain',['bera']],
    ['unichain','Unichain',130,'unichain',[]],
    ['megaeth','MEGA',4326,'megaeth',['mega','mega-eth','mega_eth','mega eth']],
    ['sei','Sei',1329,'sei',['sei evm','sei-evm','sei_evm']]
  ];
  const lookup=new Map(),info=new Map();
  for(const [chain,label,id,slug,other] of networks){
    const numbers=id?[String(id),'0x'+id.toString(16),'eip155:'+id]:[];
    const names=Object.freeze([...new Set([chain,slug,...numbers,...other])]);
    info.set(chain,{label,id,slug,names});
    for(const alias of names){
      if(lookup.has(alias)&&lookup.get(alias)!==chain)throw Error('Ambiguous Pump network');
      lookup.set(alias,chain);
    }
  }
  const chains=Object.freeze([...info.keys()]);
  const normalize=value=>{
    const raw=typeof value==='string'?value.trim().toLowerCase():Number.isSafeInteger(value)?String(value):'';
    return lookup.get(raw)||'';
  };
  const label=raw=>info.get(normalize(raw))?.label||'';
  const id=raw=>info.get(normalize(raw))?.id||null;
  const aliases=raw=>info.get(normalize(raw))?.names||Object.freeze([]);
  const slug=raw=>info.get(normalize(raw))?.slug||'';
  const address=value=>typeof value==='string'&&/^0x[\da-f]{40}$/i.test(value)&&!/^0x0+$/i.test(value)?value.toLowerCase():'';
  function key(raw,ca){
    const chain=normalize(raw),token=address(ca);
    return chain&&token?chain+':'+token:'';
  }
  function url(raw,ca){
    const chain=normalize(raw),token=address(ca);
    return chain&&token?'https://pump.fun/coin/'+token+'?chain='+info.get(chain).slug:'';
  }
  function storageKey(wallet,ca,raw){
    const chain=normalize(raw),owner=address(wallet),token=address(ca);
    if(!chain||!owner||!token)throw Error('不支持或未指定喊单网络');
    // Keep pre-multichain BSC drafts and publishing receipts readable in place.
    return owner+'.'+(chain==='bsc'?'':chain+'.')+token;
  }
  globalThis.CallNet=Object.freeze({chains,normalize,label,id,aliases,slug,address,key,url,storageKey});
})();
