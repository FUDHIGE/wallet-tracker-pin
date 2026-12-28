'use strict'
// Parse only complete first-party routes. Never infer a contract from a
// tracker, a redirect parameter, a pool ID, or an arbitrary explorer URL.
const tokenLinks=(()=>{
  function parse(url){
    if(!/^https?:$/.test(url.protocol)||url.port||url.username||url.password)return null
    const host=url.hostname.replace(/^www\./,'')
    const hints=url.searchParams.getAll('chain').map(networks.code)
    let kind='token',chain,address
    switch(host){
      case 'gmgn.ai':{
        const r=networks.route(url.pathname)
        return r&&hints.every(v=>v===r.chain)?r:null
      }
      case 'pump.fun':
        address=/^\/coin\/([a-z0-9]+)\/?$/i.exec(url.pathname)?.[1]
        // A Solana mint identifies its own network. EVM addresses do not.
        chain=hints.length?hints[0]:'SOL'
        if(!['SOL','BSC','ETH','BASE','RBH','XLAYER'].includes(chain))return null
        break
      case 'four.meme':
        address=/^\/token\/(0x[a-f0-9]{40})\/?$/i.exec(url.pathname)?.[1]
        chain='BSC'
        break
      case 'flap.sh':
        address=/^\/bnb\/(0x[a-f0-9]{40})\/?$/i.exec(url.pathname)?.[1]
        chain='BSC'
        break
      default:return null
    }
    if(!address||hints.some(v=>v!==chain)||!(kind==='wallet'?walletNets:tokenNets).includes(chain))return null
    address=networks.normalize(chain,address)
    return validAddress(chain,address)?{kind,chain,address}:null
  }
  return {parse}
})()
