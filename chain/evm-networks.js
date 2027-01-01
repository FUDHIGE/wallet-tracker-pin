// Canonical slugs shared by Wallet Finder, review and early discovery. Only
// explicitly supported EVM chains can become API parameters or GMGN links.
(()=>{
  'use strict';
  // slug, short label, EIP-155 ID, dark/light foreground, accepted response aliases
  const rows=[
    ['bsc',       'BSC',    56,   '#ffd24c','#805800','bnb','bnbchain','binance'],
    ['xlayer',    'X Layer',196,  '#d7deec','#39435b','x-layer','x_layer','x layer'],
    ['ink',       'Ink',    57073,'#c6a7ff','#5726a6'],
    ['eth',       'ETH',    1,    '#b5bcff','#4a4cb5','ethereum'],
    ['base',      'BASE',   8453, '#79b9ff','#1458bd'],
    ['robinhood', 'RBH',    4663, '#acf966','#346e08','rbh','robinhoodchain','robinhood-chain','robinhood_chain','robinhood chain'],
    ['arbitrum',  'ARB',    42161,'#6dbdfa','#08649d','arb'],
    ['hyperevm',  'HYPE',   999,  '#50e3c2','#00674f','hyper','hype','hyper-evm','hyper_evm','hyper evm'],
    ['avalanche', 'AVAX',   43114,'#ff8b8c','#b42932','avax'],
    ['stable',    'STABLE', 988,  '#62dfc5','#036859'],
    ['arc',       'ARC',    5042, '#9ab5ff','#294da7'],
    ['elysium',   'ELY',    99901,'#d9a1ff','#7933aa','ely']
  ];
  const ids=Object.freeze(rows.map(([slug])=>slug));
  const labels=Object.freeze(Object.fromEntries(rows.map(([slug,label])=>[slug,label])));
  const shades=Object.freeze(Object.fromEntries(rows.map(([slug,,,dark,light])=>[slug,Object.freeze([dark,light])])));
  const aliases=new Map();
  for(const [slug,,id,,, ...other] of rows){
    for(const key of [slug,String(id),...other])aliases.set(key,slug);
  }
  const has=k=>typeof k==='string'&&Object.hasOwn(labels,k);
  function normalize(value){
    let k=typeof value==='string'||Number.isSafeInteger(value)?String(value).trim().toLowerCase():'';
    if(/^0x[0-9a-f]{1,8}$/.test(k))k=String(Number(k));
    return aliases.get(k)||'';
  }
  const web=k=>has(k)?k:'';
  globalThis.MnEvmNetworks=Object.freeze({ids,labels,shades,normalize,has,web});
})();
