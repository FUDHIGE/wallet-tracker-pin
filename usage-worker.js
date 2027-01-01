// Aggregates are opt-in per installation/account. No identifiers from this
// storage, activity timestamps, URLs or event payloads go into the report.
(()=>{
  'use strict'
  if(!globalThis.chrome?.storage?.session || !chrome.alarms?.onAlarm) return
const usageOrigin="https://inn.gmgnclan.org"
const usagePrefix=usageOrigin+'|'
  const {local,session}=chrome.storage
  const ticket=usagePrefix+'circleSessionV1'
  const key=usagePrefix+'usageStateV1', choice='tideUsageChoiceV1', permit='tideUsageGateV1'
  const decisions='tideUsageDecisionsV2'
  const features=new Set(['active','hunt_start','hunt_ok','hunt_export','hot_view'])
  const alarm='wtp-usage-15m-v1', delay=15*60000
  const day=ms=>new Date(ms+8*3600000).toISOString().slice(0,10)
  const id=n=>Number.isSafeInteger(n)&&n>0
  const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('')
  const fingerprint=async (uid,salt)=>hash(usageOrigin+'|'+uid+'|'+salt)
  const popup=new Set(['hot_view','active','alert_rule','resonance_open','watch_view','pump_open'])
  const circle=new Set(['active','alert_rule','chat_send','chat_token','chat_wallet','call_try','call_ok','coins_view','coins_open','rank_view'])
  const inline=new Set(['active','resonance_open','watch_view','pump_open','alert_hit','resonance_hit'])
  const internal=new Set(['active','watch_add','pump_try','pump_ok','ai_ok'])
  const flags=['alert_enable','resonance_enable','watch_enable','ai_config']
  const valid=new Set([...popup,...circle,...inline,...internal,...flags,...features])
  const os=()=>{
    const platform=navigator.userAgentData?.platform||navigator.platform||''
    return /^win/i.test(platform)?'win':/^mac/i.test(platform)?'mac':/^linux/i.test(platform)?'linux':'other'
  }
  const done={available:false,enabled:false}
  let lane=Promise.resolve(), inflight=null, generation=0
  function run(f){
    const task=lane.then(f)
    lane=task.catch(()=>{})
    return task
  }
  const forget=async()=>{
    generation++
    inflight?.abort()
    await Promise.all([local.remove(permit),session.remove(key),chrome.alarms.clear(alarm)])
  }
  // One local decision per account and Chrome profile. The beta.50 store
  // held just one affirmative choice. Use its salt and tag as-is on upgrade.
  // Absence, an unread notice, or a damaged record never grants consent.
  async function choices(){
    const saved=await local.get([choice,decisions])
    const current=saved[decisions]
    if(current?.salt && current.entries && typeof current.entries==='object'&&!Array.isArray(current.entries))return current
    const old=saved[choice]
    if(!current&&old?.salt&&old?.tag)return {salt:old.salt,entries:{[old.tag]:'on'}}
    return {salt:crypto.randomUUID(),entries:{}}
  }
  const opted=async uid=>{
    const row=await choices()
    return row.entries[await fingerprint(uid,row.salt)]==='on'
  }
  async function saveChoices(row){
    await local.set({[decisions]:row})
    await local.remove(choice)
  }
  async function context(){
    const {[ticket]:token,[key]:ctx}=await session.get([ticket,key])
    if(!ctx)return
    if(!token||ctx.proof!==await hash(token)){
      await forget()
      return
    }
    return ctx
  }
  async function bind(m){
    const {[ticket]:token,[key]:prev}=await session.get([ticket,key])
    if(!token){await forget();return done}
    // An older panel may finish /me after an account switch. Never let it
    // claim the new ticket or invalidate the newly established scope.
    if(m.proof!==await hash(token))return done
    if(!id(m.uid)||!(id(m.room)||m.room===0)){await forget();return done}
    if(prev&&prev.proof===m.proof&&(prev.uid!==m.uid))return done
    const row=await choices(), choice=row.entries[await fingerprint(m.uid,row.salt)]
    const enabled=choice==='on',decided=choice==='on'||choice==='off'
    const same=prev&&prev.proof===m.proof&&prev.uid===m.uid&&!!prev.gate===enabled
    if(!same){
      await forget()
      const gate=enabled?crypto.randomUUID():''
      await session.set({[key]:{proof:m.proof,uid:m.uid,room:m.room,gate,platform:m.platform===true,counts:{}}})
      if(gate)await local.set({[permit]:gate})
    }
    if(same&&(prev.room!==m.room||m.platform===true&&!prev.platform))await session.set({[key]:{...prev,room:m.room,platform:!!prev.platform||m.platform===true}})
    return {available:true,enabled,decided}
  }
  globalThis.WtpBindUsage=m=>run(()=>bind(m))
  async function preferences(m){
    const ctx=await context()
    const generic=m.uid==null&&m.room==null
    if(generic){
      const row=await choices()
      if(m.op==='set'&&m.enabled===false){
        // Offline, no account can be proven. The settings button explicitly
        // offers to revoke ALL previously enabled choices on this device.
        for(const k of Object.keys(row.entries))if(row.entries[k]==='on')row.entries[k]='off'
        await saveChoices(row)
        await resetConsent(ctx)
        return done
      }
      return {available:!!ctx?.gate,enabled:Object.values(row.entries).includes('on')}
    }
    if(!ctx||ctx.uid!==m.uid||ctx.room!==m.room)return done
    if(m.op==='offer'||m.op==='answer'){
      if(m.proof!==ctx.proof||ctx.gate)return done
      if(m.op==='offer'){
        // Calls are serialized. A second panel cannot claim the same notice.
        const row=await choices(), tag=await fingerprint(ctx.uid,row.salt)
        if(['on','off'].includes(row.entries[tag]))return done
        if(ctx.offer&&row.entries[tag]==='seen')return {offer:ctx.offer}
        const offer=crypto.randomUUID()
        ctx.offer=offer
        await session.set({[key]:ctx})
        row.entries[tag]='seen'
        await saveChoices(row)
        return {offer}
      }
      if(!ctx.offer||m.offer!==ctx.offer||typeof m.enabled!=='boolean')return done
    }
    if((m.op==='set'||m.op==='answer')&&typeof m.enabled==='boolean'){
      const row=await choices(), tag=await fingerprint(ctx.uid,row.salt)
      if(m.op==='answer'&&row.entries[tag]!=='seen')return done
      row.entries[tag]=m.enabled?'on':'off'
      await saveChoices(row)
      if(!m.enabled)await resetConsent(ctx)
      else if(!ctx.gate){
        delete ctx.offer
        ctx.gate=crypto.randomUUID()
        await session.set({[key]:ctx})
        await local.set({[permit]:ctx.gate})
      }
    }
    return {available:true,enabled:!!ctx.gate&&await opted(ctx.uid)}
  }
  async function resetConsent(ctx){
    await forget()
    if(ctx){
      ctx.gate=''
      await session.set({[key]:{proof:ctx.proof,uid:ctx.uid,room:ctx.room,gate:'',platform:ctx.platform,counts:{}}})
    }
  }
  // Sample switches once per reporting day. Do not load AI credentials:
  // getBytesInUse only tells us whether the encrypted preferences exist.
  async function configured(counts){
    const cfg=await local.get(['enabled','resonance','pveEnabled','rules'])
    if(cfg.enabled!==false){
      if(cfg.rules?.some?.(rule=>rule?.on===true))counts.alert_enable=1
      if(cfg.resonance!==false)counts.resonance_enable=1
      if(cfg.pveEnabled===true)counts.watch_enable=1
    }
    if(await local.getBytesInUse('callAiBox')>0)counts.ai_config=1
  }
  function prune(ctx){
    const cutoff=day(Date.now()-2*86400000)
    for(const date of Object.keys(ctx.counts))if(date<cutoff)delete ctx.counts[date]
    if(ctx.batch?.day<cutoff)delete ctx.batch
  }
  async function schedule(ctx){
    const pending=ctx.batch||Object.keys(ctx.counts).length
    const first=pending&&!ctx.due
    if(first)ctx.due=Date.now()+delay
    if(!pending)delete ctx.due
    await session.set({[key]:ctx})
    if(first)await chrome.alarms.create(alarm,{when:ctx.due})
  }
  async function capture(gate,counts,allowed,proof){
    if(!gate||!counts||typeof counts!=='object'||Array.isArray(counts))return
    const entries=Object.entries(counts)
    if(!entries.length||entries.some(([k,v])=>!allowed.has(k)||!id(v)||v>(k==='alert_hit'||k==='resonance_hit'?10000:1)))return
    const ctx=await context()
    if(!ctx||gate!==ctx.gate||(allowed===circle&&ctx.proof!==proof))return
    const date=day(Date.now())
    prune(ctx)
    const counters=ctx.counts[date]??={}
    if(ctx.sampled!==date){
      await configured(counters)
      ctx.sampled=date
    }
    for(const [k,v] of entries)if(ctx.platform||!features.has(k)||k==='active')counters[k]=Math.min(10000,(counters[k]||0)+v)
    await schedule(ctx)
  }
  // Worker-side async actions retain only the consent generation present at
  // the time of the click, never an account, an address, or a server token.
  globalThis.WtpWorkerUsage=()=>{
    const gate=run(async()=>(await context())?.gate).catch(()=>null)
    return (...events)=>gate.then(nonce=>nonce&&run(()=>capture(nonce,Object.fromEntries(events.map(k=>[k,1])),internal))).catch(()=>{})
  }
  async function plan(){
    const ctx=await context()
    if(!ctx?.gate)return
    if(!await opted(ctx.uid)){await forget();return}
    prune(ctx)
    if(!ctx.batch){
      const date=Object.keys(ctx.counts).sort()[0]
      if(!date){delete ctx.due;await schedule(ctx);return}
      const counts=ctx.counts[date]
      delete ctx.counts[date]
      if(!Object.entries(counts).every(([k,v])=>valid.has(k)&&id(v)&&v<=10000)){
        await forget();return
      }
      ctx.batch={product:1,day:date,batch:crypto.randomUUID(),version:chrome.runtime.getManifest().version,os:os(),counts}
    }
    delete ctx.due
    await schedule(ctx)
    const token=(await session.get(ticket))[ticket]
    if(!token||await hash(token)!==ctx.proof)return
    const controller=new AbortController()
    inflight=controller
    return {ctx,token,controller,epoch:generation}
  }
  async function flush(){
    if(inflight)return
    const planned=await run(plan)
    if(!planned)return
    const {ctx,token,controller,epoch}=planned
    const timeout=setTimeout(()=>controller.abort(),12000)
    let success=false,stale=false
    try{
      // Recheck immediately before dispatch, including a concurrent opt-out.
      if(epoch!==generation||controller.signal.aborted)return
      const result=await fetch(usageOrigin+'/api/read',{method:'POST',credentials:'omit',cache:'no-store',
        redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{
          'Content-Type':'application/json','X-Circle-Client':'extension','X-Circle-User':String(ctx.uid),
          'X-Circle-Room':String(ctx.room),Authorization:'Bearer '+token},body:JSON.stringify(ctx.batch)})
      stale=[401,403,409].includes(result.status)
      if(result.ok){
        const stored=await result.json()
        success=stored?.product===1&&stored.ok===true
      }
    }catch{/* Reuse the exact stored batch after network failure. */}
    finally{
      clearTimeout(timeout)
      if(inflight===controller)inflight=null
      await run(async()=>{
        if(epoch!==generation)return
        const current=await context()
        if(!current?.gate||current.batch?.batch!==ctx.batch.batch)return
        if(stale){await forget();return}
        if(!success)return
        delete current.batch
        if(!Object.keys(current.counts).length)await chrome.alarms.clear(alarm)
        await schedule(current)
      })
    }
  }
  chrome.alarms.onAlarm.addListener(a=>{if(a.name===alarm)flush().catch(()=>{})})
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='session'&&changes[ticket]){
      inflight?.abort()
      run(async()=>{const ctx=await context();if(!ctx)await forget()})
    }
    if(area==='local'&&['enabled','resonance','pveEnabled','rules','callAiBox'].some(k=>changes[k])){
      run(async()=>{
        const ctx=await context()
        if(!ctx?.gate)return
        // Re-sample on the next interaction rather than logging a setting
        // change or converting a restored configuration into activity.
        delete ctx.sampled
        await session.set({[key]:ctx})
      })
    }
  })
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(m?.usageV1!==1||s.id!==chrome.runtime.id||s.tab?.incognito||chrome.extension?.inIncognitoContext)return
    const page=(s.url||'').split(/[?#]/)[0]
    const is=(name)=>page===chrome.runtime.getURL(name)
    const host=is('popup.html')&&(s.frameId==null||s.frameId===0)
    const group=is('circle/index.html')
    let work
    if((group||is('circle/portal.html'))&&m.op==='bind')work=()=>bind(m)
    else if(group&&(m.op==='offer'||m.op==='answer'))work=()=>preferences(m)
    else if(host&&(m.op==='status'||m.op==='set')){
      if(m.op==='set'&&m.enabled===false)inflight?.abort()
      work=()=>preferences(m)
    }else if(m.op==='count'){
      const source=group?circle:is('chain/trace.html')?features:host||is('pve-settings.html')||is('callout.html')?popup:
        s.origin==='https://gmgn.ai'&&s.tab&&s.frameId===0&&page.startsWith('https://gmgn.ai/')?inline:null
      if(source)work=()=>capture(m.gate,m.counts,source,m.proof)
    }
    if(!work)return
    run(work).then(v=>reply(v||done),()=>reply(done))
    return true
  })
  // A browser restart clears session storage. Do not keep a stale local
  // permit active until a trusted group frame proves a current session.
  run(async()=>{
    const ctx=await context()
    if(!ctx)await forget()
    else if(ctx.due)await chrome.alarms.create(alarm,{when:Math.max(Date.now()+1000,ctx.due)})
  })
})()
