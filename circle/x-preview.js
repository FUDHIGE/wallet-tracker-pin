'use strict'
// The raw message stays searchable. An expanded card and permission to
// retrieve a URL are separate: website summaries stay local until requested.
const xPreview=(()=>{
  const {links,inline,external:target}=chatLinks
  const mark='<svg class="xMark" aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 2H22l-7.24 8.28L23.28 22h-6.67l-5.22-6.83L5.4 22H2.28l7.65-8.75L1.75 2h6.84l4.72 6.24ZM17.8 20h1.83L7.6 3.9H5.64Z"/></svg>'
  const localDemo=document.documentElement?.dataset?.preview==='offline'
  const kinds={
    post:{css:'xPost',name:'推文',jump:'在 X 查看原文'},
    profile:{css:'xProfileCard',name:'用户资料',jump:'在 X 查看主页'},
    web:{css:'webPost',name:'网页预览',jump:'打开原网页'}
  }
  // A clickable link is not permission to send its URL to the preview service.
  // Enforce the same gate at render time and just before making the request.
  function publicHttps(raw){
    if(typeof raw!=='string'||!/^https:\/\//i.test(raw))return
    const u=chatLinks.urlOf(raw)
    if(!u||u.protocol!=='https:'||u.port||u.hostname.length>253||
       u.hostname.split('.').some(label=>!/^[a-z0-9][a-z0-9-]{0,62}$/i.test(label))||
       /\.(?:alt|invalid|test|example|\d+)$/i.test(u.hostname))return
    return u
  }
  function webTarget(raw){
    const u=publicHttps(raw)
    if(!u||u.href.length>2048||/[?#]/.test(u.href))return
    // Do not forward embedded URLs, encoded queries or multiply encoded paths.
    let path
    try{path=decodeURIComponent(u.pathname)}catch{return}
    if(/[?#\\\u0000-\u001f\u007f]|%[a-f0-9]{2}|https?:|\/\//i.test(path))return
    return u
  }
  const previewable=r=>r.kind==='web'?!!webTarget(r.url):
    (r.kind==='post'||r.kind==='profile')&&!!publicHttps(r.url)
  const folded=new Set(),draftOpen=new Set(),entries=new Map(),cache=new Map(),pending=new Map(),draftIds=new WeakMap()
  const visible=new Set(),running=new Set()
  const expandedFor=key=>key.startsWith('m')?!folded.has(key):draftOpen.has(key)
  let seq=0,observer=null,scheduled=false
  function reset(){
    observer?.disconnect();observer=null;visible.clear();running.clear()
    folded.clear();draftOpen.clear();entries.clear();cache.clear();pending.clear()
  }
  const url=(id,handle)=>'https://x.com/'+(handle||'i')+'/status/'+id
  const identity=r=>r.kind==='post'?'p'+r.id:r.kind==='profile'?'u'+r.handle.toLowerCase():'w'+r.url
  const original=r=>r.kind==='post'?url(r.id,r.handle):r.kind==='profile'?'https://x.com/'+r.handle:r.url
  function authorLine(p){
    return '<a class="xAuthor" href="https://x.com/'+p.handle+'"'+target+' title="在 X 查看 @'+p.handle+'">'+
      (p.avatar?'<img alt="" loading="lazy" referrerpolicy="no-referrer" src="'+esc(p.avatar)+'">':'')+
      '<bdi class="ell">'+esc(p.name)+'</bdi><span class="ell">@'+p.handle+'</span></a>'
  }
  function postBody(p){
    const images=p.photos.map((item,i)=>'<a href="'+url(p.id,p.handle)+'/photo/'+(i+1)+'"'+target+' title="在 X 查看图片 '+(i+1)+'"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(item.url)+'" alt="'+esc(item.alt||'配图 '+(i+1))+'"></a>').join('')
    const date=Number.isSafeInteger(p.createdAt)&&p.createdAt>0?new Date(p.createdAt).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):''
    return authorLine(p)+(p.text?'<div dir="auto" class="xText">'+inline(p.text)+'</div>':'')+
      (images?'<div class="xPhotos" data-count="'+p.photos.length+'">'+images+'</div>':'')+
      '<div class="xInfo"><time>'+esc(date)+'</time>'+(p.more?'<a href="'+url(p.id,p.handle)+'"'+target+'>在 X 查看完整内容</a>':'')+'</div>'
  }
  function profileBody(p){
    const numbers=[['粉丝',p.followers],['关注',p.following],['推文',p.posts]]
      .filter(([,n])=>Number.isSafeInteger(n)&&n>=0)
      .map(([title,n])=>'<span title="'+title+' '+n.toLocaleString('zh-CN')+'"><b>'+n.toLocaleString('zh-CN',{notation:'compact',maximumFractionDigits:1})+'</b>'+title+'</span>')
    return authorLine(p)+(p.description?'<div dir="auto" class="xText">'+inline(p.description)+'</div>':'')+
      (numbers.length?'<div class="profileStats">'+numbers.join('')+'</div>':'')
  }
  function webBody(p,ref){
    const link=' href="'+esc(ref.url)+'"'+target
    const site=new URL(p.url).hostname
    return '<a class="webTitle"'+link+'>'+(p.icon?'<img alt="" width="17" height="17" src="'+p.icon+'">':'')+'<bdi>'+esc(p.title||site)+'</bdi></a>'+
      (site!==new URL(ref.url).hostname?'<small class="webVia">跳转至 '+esc(site)+'</small>':'')+
      (p.description&&p.description!==p.title?'<div class="webSummary" dir="auto">'+esc(p.description)+'</div>':'')+
      (p.image?'<a class="webCover"'+link+'><img decoding="async" alt="网页配图" src="'+p.image+'"></a>':'')
  }
  function details(entry,r){
    if(localDemo){
      const shown=new URL(original(r))
      return '<div class="xLocal"><a class="ell" href="'+esc(shown.href)+'"'+target+'><bdi>'+esc(shown.host+shown.pathname)+'</bdi></a></div><div class="xStatus">本机模拟 · 未连接外部预览服务</div>'
    }
    if(!entry||entry.error){
      // Never display an access query or fragment in the local summary.
      const url=new URL(original(r))
      let label=url.host+url.pathname
      try{label=decodeURI(label)}catch{}
      return '<div class="xLocal"><a class="ell" href="'+esc(url.href)+'"'+target+'><bdi>'+esc(label)+'</bdi></a>'+
        '<button type="button" class="xRetry" title="向群组服务请求预览">'+(entry?'重试':'加载预览')+'</button></div>'+
        (entry?'<div class="xStatus" role="status">'+esc(entry.error)+'</div>':'')
    }
    if(entry.loading)return '<div class="xStatus" role="status">正在加载'+kinds[r.kind].name+'…</div>'
    return r.kind==='web'?webBody(entry,r):r.kind==='profile'?profileBody(entry):postBody(entry)
  }
  function contents(key,r){
    const entry=entries.get(key),expanded=expandedFor(key),meta=kinds[r.kind]
    const web=r.kind==='web',profile=r.kind==='profile'
    const u=web?new URL(r.url):null
    const who=web?u.host:r.handle?'@'+r.handle:'推文'
    const title=web?u.href:who
    const op=(expanded?'收起':'展开')+meta.name
    const dest=entry?.handle&&r.kind==='post'?url(r.id,entry.handle):original(r)
    const icon=web?I('Globe',14):mark
    const suffix=web&&!expanded&&u.pathname!=='/'?'<span class="webPath ell">'+esc(u.pathname)+'</span>':''
    const label=profile?'<small class="profileLabel">主页</small>':''
    return '<div class="xRow"><button type="button" class="xToggle" aria-expanded="'+expanded+'" aria-label="'+op+' '+esc(who)+'" title="'+esc(op+' · '+title)+'">'+icon+
      '<span class="linkName"><bdi class="ell">'+esc(r.kind==='post'&&expanded?'推文':who)+'</bdi>'+suffix+label+'</span>'+
      '<span>'+(expanded?'收起':'展开')+'</span>'+I(expanded?'ChevronUp':'ChevronDown',14)+'</button>'+
      '<a class="xOriginal" href="'+esc(dest)+'"'+target+' aria-label="'+meta.jump+'" title="'+esc(meta.jump+(web?' · '+dest:''))+'">'+I('ArrowUpRight',16)+'</a></div>'+
      (expanded?'<div class="xBody">'+details(entry,r)+'</div>':'')
  }
  function cards(found,scope){
    const seen=new Set()
    return found.map((r,index)=>{
      const id=identity(r)
      if(seen.has(id))return ''
      seen.add(id)
      const key=scope+'-'+index
      // Only clean, already-sent X references may hydrate automatically.
      // The service receives an ID or handle, never a shared URL or tracking data.
      const auto=!localDemo&&scope.startsWith('m')&&(r.kind==='post'||r.kind==='profile')&&!/[?#]/.test(r.url)
      if(auto)scheduleWatch()
      const attrs=(r.kind==='post'?' data-x-id="'+r.id+'"':'')+(auto?' data-auto="x"':'')
      return '<section class="linkCard '+kinds[r.kind].css+'" data-key="'+key+'" data-kind="'+r.kind+'"'+attrs+
        ' data-handle="'+(r.handle||'')+'" data-url="'+esc(original(r))+'">'+contents(key,r)+'</section>'
    }).join('')
  }
  function message(s,id){
    const found=links(s).filter(previewable)
    // Preserve inline references when links are part of a sentence. For a
    // trailing group of links, display only the cards, never dangling separators.
    if(!found.length)return {html:inline(s),cards:''}
    const meaningful=t=>/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(t)
    const prose=found.some((r,i)=>meaningful(s.slice(r.end,found[i+1]?.start))&&
      (i+1<found.length||meaningful(s.slice(0,found[0].start))))
    let html='',start=0
    if(prose){
      for(const r of found){
        const label=r.kind==='web'?new URL(r.url).host:r.handle?'@'+r.handle:'X 推文'
        html+=inline(s.slice(start,r.start))+'<a class="chatUrl" href="'+esc(original(r))+'"'+target+'>'+esc(label)+'</a>'
        start=r.end
      }
      html+=inline(s.slice(start))
    }else{
      let caption=''
      for(const r of found){caption+=s.slice(start,r.start);start=r.end}
      caption=(caption+s.slice(start)).trim().replace(/[（(《【]\s*[）)》】]/gu,'').replace(/[，、；,;\s]+$/u,'').trim()
      if(!/^[。.,，；;、()（）《》【】\s]*$/u.test(caption))html=inline(caption)
    }
    return {html,cards:cards(found,'m'+id)}
  }
  function compose(d){
    const slot=$('.composer .xSlot')
    if(!slot)return
    const found=links(d.value).filter(previewable)
    let row=draftIds.get(d)
    if(!found.length&&!row&&!slot.childElementCount)return
    const stamp=JSON.stringify(found.map(original))
    if(row?.stamp!==stamp){
      row?.ids.forEach(key=>{entries.delete(key);draftOpen.delete(key)})
      const scope='d'+(++seq)
      row={stamp,scope,ids:found.map((_,i)=>scope+'-'+i)}
      draftIds.set(d,row)
    }
    if(slot.dataset.scope===row.scope)return
    slot.dataset.scope=row.scope
    slot.innerHTML=cards(found,row.scope)
  }
  // Only the service's size-limited raster payloads may supply website images.
  // No remote HTML, frames, trackers or arbitrary img URLs reach the browser.
  function raster(s){
    return typeof s==='string'&&s.length<=720000&&/^data:image\/(?:png|jpeg|gif|webp|x-icon);base64,[a-z0-9+/]+={0,2}$/i.test(s)?s:''
  }
  async function load(r){
    if(r.kind==='web'){
      const url=webTarget(r.url)
      if(!url)throw Error()
      const p=await api('/api/web-preview',{url:url.href})
      const final=publicHttps(p?.url)
      if(!final||typeof p.title!=='string'||typeof p.description!=='string')throw Error()
      // Only the final host is shown. Do not cache redirect paths or parameters.
      return {url:final.origin,title:p.title.slice(0,320),description:p.description.slice(0,800),icon:raster(p.icon),image:raster(p.image)}
    }
    if(!previewable(r))throw Error()
    const profile=r.kind==='profile'
    if(profile ? !validXHandle(r.handle) : !/^[1-9]\d{0,19}$/.test(r.id))throw Error()
    const p=await (profile?api('/api/profile-preview',{handle:r.handle}):api('/api/post-preview',{id:r.id}))
    if(!validXHandle(p.handle)||typeof p.name!=='string')throw Error()
    const avatar=/^https:\/\/pbs\.twimg\.com\/(?:profile_images\/\d+|sticky\/default_profile_images)\/[\w-][\w.-]*\.(?:png|jpe?g|webp|gif)$/i.test(p.avatar)?p.avatar:''
    const user={handle:p.handle,name:p.name,avatar}
    if(profile){
      if(p.handle.toLowerCase()!==r.handle.toLowerCase()||typeof p.description!=='string')throw Error()
      return {...user,description:p.description,followers:p.followers,following:p.following,posts:p.posts}
    }
    if(p.id!==r.id||typeof p.text!=='string'||!Array.isArray(p.photos))throw Error()
    return {...user,id:p.id,text:p.text,createdAt:p.createdAt,more:p.more===true,
      photos:p.photos.filter(v=>/^https:\/\/pbs\.twimg\.com\/media\/[\w-]+\.(?:png|jpe?g|webp)(?:\?name=(?:small|medium|large))?$/i.test(v?.url)).slice(0,4)}
  }
  function retrieve(r){
    const id=identity(r),cached=cache.get(id)
    if(cached?.until>Date.now())return cached.value
    if(pending.has(id))return pending.get(id)
    const job=load(r).then(value=>{
      if(pending.get(id)===job){
        cache.set(id,{value,until:Date.now()+180000})
        if(cache.size>32)cache.delete(cache.keys().next().value)
      }
      return value
    }).catch(e=>({error:e.status===429?'请求较多，请稍后再试':r.kind==='web'?'无法预览，可直接打开网页':r.kind==='profile'?'无法预览，可打开主页':'暂时无法预览，请查看原文'}))
      .finally(()=>{if(pending.get(id)===job)pending.delete(id)})
    pending.set(id,job)
    return job
  }
  // Redraw just this card, including after a chat refresh. Use only internal,
  // numeric keys in selectors and ignore late responses when a draft changes.
  function update(key,focus,manual=true){
    const node=document.querySelector('.linkCard[data-key="'+key+'"]')
    if(!node)return
    const {kind,xId:id,handle,url}=node.dataset
    const keep=focus||node.contains(document.activeElement)
    node.innerHTML=contents(key,{kind,id,handle,url})
    if(keep)node.querySelector('.xToggle').focus({preventScroll:true})
    const parent=node.closest('.xSlot,#stream')
    if(!manual||!parent||!expandedFor(key))return
    const box=node.getBoundingClientRect(),rect=parent.getBoundingClientRect()
    if(box.top>=rect.top-1&&box.top<rect.bottom&&box.bottom>rect.bottom)
      parent.scrollTop+=Math.min(box.top-rect.top,box.bottom-rect.bottom)
  }
  async function hydrate(root,manual){
    const {key,kind,xId:id,handle,url}=root.dataset
    if(!manual&&(kind==='web'||root.dataset.auto!=='x'||!key.startsWith('m')))return
    if(!expandedFor(key)||entries.get(key)?.loading)return
    const loading={loading:true}
    entries.set(key,loading)
    update(key,manual,manual)
    const item=await retrieve({kind,id,handle,url})
    if(entries.get(key)!==loading)return
    entries.set(key,item)
    // Bound retained media, independently of the disclosure state.
    for(const [old,value] of entries){
      if(entries.size<=32)break
      if(old!==key&&!value.loading)entries.delete(old)
    }
    update(key,false,manual)
  }
  function drain(){
    if(document.hidden||!panelActive)return
    for(const node of visible){
      if(running.size>=2)break
      visible.delete(node)
      const {key}=node.dataset
      if(!node.isConnected||!expandedFor(key)||entries.has(key))continue
      const stream=node.closest('#stream')
      if(!stream)continue
      const rect=node.getBoundingClientRect(),clip=stream.getBoundingClientRect()
      if(rect.height<=0||rect.bottom<=clip.top||rect.top>=clip.bottom)continue
      running.add(node)
      hydrate(node,false).finally(()=>{running.delete(node);drain()})
    }
  }
  // A chat render builds the entire transcript synchronously. Observe the
  // resulting rows once, never the temporary template or the draft slot.
  function scheduleWatch(){
    if(scheduled||typeof IntersectionObserver!=='function')return
    scheduled=true
    queueMicrotask(()=>{
      scheduled=false
      observer?.disconnect();visible.clear()
      observer=new IntersectionObserver((changes,current)=>{
        if(current!==observer)return
        for(const change of changes){
          if(change.isIntersecting)visible.add(change.target)
          else visible.delete(change.target)
        }
        drain()
      })
      for(const node of document.querySelectorAll('#stream .linkCard[data-auto="x"]')){
        const key=node.dataset.key
        if(expandedFor(key)&&!entries.has(key))observer.observe(node)
      }
    })
  }
  document.addEventListener('visibilitychange',drain)
  window.addEventListener('message',e=>{
    if(insidePanel&&e.source===parent&&e.origin===location.origin&&e.data?.circle==='context'&&e.data.visible)
      queueMicrotask(drain)
  })
  document.addEventListener('click',e=>{
    const button=e.target.closest('.xToggle,.xRetry')
    const root=button?.closest('.linkCard')
    if(!root)return
    const {key}=root.dataset
    if(button.matches('.xRetry'))return hydrate(root,true)
    const opening=!expandedFor(key)
    if(key.startsWith('m')){
      if(opening)folded.delete(key)
      else folded.add(key)
    }else if(opening)draftOpen.add(key)
    else draftOpen.delete(key)
    if(!opening){
      observer?.unobserve(root);visible.delete(root)
      if(entries.get(key)?.loading)entries.delete(key)
    }
    update(key,true)
    if(opening&&root.dataset.auto==='x'&&!entries.has(key))scheduleWatch()
  })
  document.addEventListener('error',e=>{
    const img=e.target
    if(img.matches?.('.xAuthor img,.webTitle img'))img.remove()
    if(img.matches?.('.webCover img'))img.parentElement.remove()
    if(img.matches?.('.xPhotos img'))img.parentElement.textContent='在 X 查看配图 ↗'
  },true)
  return {message,compose,reset}
})()
