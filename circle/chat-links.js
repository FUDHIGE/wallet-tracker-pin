'use strict'
// Parse once per text pass. A CA in a query string is not a wallet and a
// redirect containing an X URL must never be labelled as that X account.
const chatLinks=(()=>{
  const candidate=/(?:^|(?<=[\s([{"'<“‘《【（，。！？；、：\u3400-\u9fff]))(?:https?:\/\/|(?=(?:[\da-z](?:[\da-z-]{0,61}[\da-z])?\.)+[a-z]{2,24}(?=[/?#\s,.;:!?)\]}"'<>，。！？；、：）】》]|$)))[^\s\u0000-\u001f\u007f<>“”"'‘’《》【】（），。！？；、：]+/gi
  const xHost=/^(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com$/
  const reserved=new Set('home i login logout signup sign_in settings search explore notifications messages about privacy tos compose intent share hashtags hashtag jobs download help premium communities lists bookmarks grok followers following account oauth sessions who_to_follow widgets'.split(' '))
  const external=' target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"'
  function urlOf(raw){
    if(!raw||raw.length>4096||/[\\\u0000-\u0020\u007f\u202a-\u202e\u2066-\u2069]/.test(raw))return
    try{
      const u=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw)
      if(!/^https?:$/.test(u.protocol)||u.username||u.password||!u.hostname.includes('.')||u.hostname.includes('..'))return
      if(/(?:^|\.)(?:local(host)?|lan|internal|onion|home|arpa)$/i.test(u.hostname)||/^(?:0|10|127|169\.254|172\.(?:1[6-9]|2\d|3[01])|192\.168)\./.test(u.hostname))return
      return u
    }catch{return}
  }
  function classify(u){
    // Cleartext links remain part of the message. Never rewrite them as X
    // previews or extract a wallet or contract for a background lookup.
    if(u.protocol!=='https:')return {kind:'plain'}
    if(xHost.test(u.hostname)&&!u.port){
      const post=/^\/(i\/web|[a-z0-9_]{1,15})\/status(?:es)?\/([1-9]\d{0,19})(?:\/(?:photo|video)\/\d+)?\/?$/i.exec(u.pathname)
      if(post)return {kind:'post',handle:/^i(?:\/web)?$/i.test(post[1])?'':post[1],id:post[2]}
      const handle=/^\/([a-z0-9_]{1,15})\/?$/i.exec(u.pathname)?.[1]
      if(handle&&!reserved.has(handle.toLowerCase()))return {kind:'profile',handle}
    }
    const link=tokenLinks.parse(u)
    return link&&supportsDiscussion(link.chain)?link:{kind:'web'}
  }
  function trim(raw){
    let end=raw.length
    // Keep balanced parentheses in real paths, e.g. Wikipedia articles.
    const pairs={')':'(',']':'[','}':'{'}
    const extra={}
    for(const end of Object.keys(pairs))extra[end]=raw.split(end).length-raw.split(pairs[end]).length
    while(end){
      const last=raw[end-1]
      if(/[.,;:!?]/.test(last)){end--;continue}
      if(!pairs[last]||extra[last]--<=0)break
      end--
    }
    return raw.slice(0,end)
  }
  function links(text){
    if(!text||!text.includes('.'))return []
    const result=[]
    for(const match of text.matchAll(candidate)){
      const start=match.index
      let raw=trim(match[0])
      // Social share URLs use ASCII handles, addresses and encoded queries.
      // Keep an adjacent Chinese caption outside those URLs.
      if(/^(?:https?:\/\/)?(?:(?:www|mobile|m)\.)?(?:x\.com|twitter\.com|pump\.fun|gmgn\.ai|flap\.sh|four\.meme)\//i.test(raw))
        raw=trim(raw.split(/[\u3400-\u9fff]/,1)[0])
      const u=urlOf(raw)
      if(!u)continue
      result.push({start,end:start+raw.length,url:u.href,...classify(u)})
    }
    return result
  }
  // Never turn provider HTML into a DOM. Linkify only recognized web ranges,
  // escaping both their labels and their normalized destinations.
  function inline(text){
    let html='',start=0
    for(const link of links(text)){
      html+=esc(text.slice(start,link.start))+'<a class="chatUrl" href="'+esc(link.url)+'"'+external+'>'+esc(text.slice(link.start,link.end))+'</a>'
      start=link.end
    }
    return html+esc(text.slice(start))
  }
  return {links,inline,external,urlOf}
})()
