'use strict'
// Shared by the isolated GMGN reader, the panel host and the chat frame.
// Only this list may become a GMGN destination. Never derive a route from
// an arbitrary option or infer an EVM network from an address prefix.
;(()=>{
  const labels=Object.freeze({
    BSC:'BSC',SOL:'SOL',ETH:'ETH',BASE:'BASE',RBH:'RBH',XLAYER:'X Layer',
    ARBITRUM:'ARB',HYPEREVM:'HYPE',ARC:'ARC',STABLE:'STABLE',AVALANCHE:'AVAX',
    ELYSIUM:'ELY',MEGAETH:'MEGA',MONAD:'MON',TRON:'TRON',INK:'Ink'
  })
  const fullNames={SOL:'Solana',ETH:'Ethereum',BASE:'Base',RBH:'Robinhood',ARBITRUM:'Arbitrum',
    HYPEREVM:'HyperEVM',AVALANCHE:'Avalanche',ELYSIUM:'Elysium',MEGAETH:'MegaETH',MONAD:'Monad'}
  const all=Object.freeze(Object.keys(labels))
  // Services predating feature negotiation support the original 11 networks.
  const legacyWallet=Object.freeze(['SOL','BSC','BASE','ETH','ARBITRUM','HYPEREVM','RBH','ARC','STABLE','AVALANCHE','ELYSIUM'])
  const portfolio=Object.freeze([...legacyWallet,'XLAYER','INK'])
  const verification=Object.freeze([...legacyWallet,'XLAYER','INK'])
  const aliases=new Map(Object.entries({
    SOLANA:'SOL',BNB:'BSC',BNBCHAIN:'BSC',ETHEREUM:'ETH',ROBINHOOD:'RBH',ROBINHOODCHAIN:'RBH',
    ARB:'ARBITRUM',AVAX:'AVALANCHE',HYPER:'HYPEREVM',HYPE:'HYPEREVM',MEGA:'MEGAETH',
    MON:'MONAD',ELY:'ELYSIUM',TRX:'TRON','196':'XLAYER','57073':'INK'
  }))
  function code(value){
    const raw=typeof value==='string'?value.trim().toUpperCase():Number.isSafeInteger(value)?String(value):''
    const key=/^(?:X[ _-]LAYER|HYPER[ _-]EVM|MEGA[ _-]ETH|(?:ROBINHOOD|BNB)[ _-]CHAIN)$/.test(raw)
      ?raw.replace(/[ _-]/g,''):raw
    return aliases.get(key)||(Object.hasOwn(labels,key)?key:'')
  }
  const slug=chain=>chain==='RBH'?'robinhood':all.includes(chain)?chain.toLowerCase():''
  const label=chain=>labels[chain]||chain
  const title=chain=>fullNames[chain]||label(chain)
  const sensitive=chain=>chain==='SOL'||chain==='TRON'
  const normalize=(chain,value)=>typeof value!=='string'?'':sensitive(chain)?value:value.toLowerCase()
  function valid(chain,value){
    if(typeof value!=='string'||!all.includes(chain))return false
    if(!sensitive(chain))return /^0x[a-fA-F0-9]{40}$/.test(value)
    if(chain==='TRON'?!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value):!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value))return false
    let n=0n
    for(const ch of value)n=58n*n+BigInt('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(ch))
    // Reject non-TRON network bytes. The server checks Base58Check before lookup or storage.
    if(chain==='TRON')return (n>>192n)===65n
    return value.match(/^1*/)[0].length+(n?Math.ceil(n.toString(16).length/2):0)===32
  }
  const native=value=>valid('TRON',value)?'TRON':valid('SOL',value)?'SOL':''
  function route(path){
    const match=/^\/([a-z0-9_-]+)\/(token|address|wallet)\/(?:[a-z0-9-]{1,32}_)?([a-z0-9]+)\/?$/i.exec(path)
    if(!match)return null
    const chain=code(match[1])
    if(!valid(chain,match[3]))return null
    return {chain,address:normalize(chain,match[3]),kind:match[2].toLowerCase()==='token'?'token':'wallet'}
  }
  const token=path=>{
    const r=route(path)
    return r?.kind==='token'?{chain:r.chain,address:r.address}:null
  }
  globalThis.WtpCircleNetworks=Object.freeze({all,legacyWallet,portfolio,verification,code,slug,label,title,sensitive,normalize,valid,native,route,token})
})()
