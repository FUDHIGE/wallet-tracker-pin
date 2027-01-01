// Same read-only feed as the sidebar. Only the user's opt-in enables the alarm.
// This worker receives public rankings only. Word filters stay in extension pages.
(() => {
  'use strict'
  const alarm='mn-hot-minute', configKey='mnHotBackgroundV1', lastKey='mnHotLastV1'
  const powerKey='mnHotEnabledV1'
  const ids=['weibo','hot','challenge'], audio='hot/audio.html', minute=60000
  const {storage,runtime,alarms,offscreen}=chrome
  if(!storage?.session||!alarms||!offscreen)return
  const getConfig=async()=>{
    const s=await storage.local.get([configKey,powerKey,'enabled'])
    if(s[powerKey]===false||s.enabled===false)return null
    const c=s[configKey]
    if(!c||!Number.isInteger(c.limit)||c.limit<0||c.limit>50||!Array.isArray(c.boards))return null
    // Existing settings used a single switch for both kinds of event.
    const rise=typeof c.rise==='boolean'?c.rise:c.limit>0
    if(!c.limit&&!rise&&c.watch!==true)return null
    const boards=ids.filter(id=>c.boards.includes(id))
    if(globalThis.WtpAccess&&!await WtpAccess.ok())return null
    return boards.length?{limit:c.limit,rise,boards,...(c.watch===true?{watch:true}:{})}:null
  }
  const same=(a,b)=>a===b||!!(a&&b&&typeof a==='object'&&a.limit===b.limit&&a.rise===b.rise&&!!a.watch===!!b.watch&&JSON.stringify(a.boards)===JSON.stringify(b.boards))
  const canonical=t=>t.trim().normalize('NFC')
  async function hasAudio(){
    if(runtime.getContexts)return (await runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[runtime.getURL(audio)]})).length>0
    return (await clients.matchAll({includeUncontrolled:true})).some(c=>c.url===runtime.getURL(audio))
  }
  async function latest(history,signal){
    // An already open hot panel can supply the same minute, before local filters.
    try{
      const copy=await runtime.sendMessage({type:'mn-hot-latest',history})
      if(copy?.at===Math.floor(Date.now()/minute)*minute)return HotData.validate(copy)
    }catch{}
    if(!signal.aborted)return HotData.get(undefined,signal)
  }
  function summary(packet,config,past=false){
    const result={at:packet.at,boards:{}}
    for(const id of config.boards){
      const b=packet.boards[id]
      if(b?.status!=='ok'||(!past&&packet.now-b.observed>130000)||b.observed>packet.now+5000)continue
      const top=b.items.map(item=>item.title)
      result.boards[id]={active:b.active,observed:b.observed,top,
        ...(top.length<50?{parser:b.parser,n:b.n}:{})}
    }
    return result
  }
  // Save just the last two public lists plus the current list in session
  // storage. The next alarm can run in an entirely new service worker.
  async function recordRises(next,before,packet,signal){
    const frames=new Map([[next.at,next]])
    if(before){
      for(const p of before.history||[])frames.set(p.at,p)
      frames.set(before.at,{at:before.at,boards:before.boards})
    }else{
      // Warm the first, silent comparison from the sidebar or the public archive.
      // No history request is necessary during steady-state polling.
      await Promise.all([1,2,3].map(async n=>{
        const at=next.at-n*minute
        if(at<packet.start)return
        try{
          const copy=packet.history?.find(p=>p.at===at)
          const p=copy?HotData.validate(copy,at):await HotData.get(at,signal)
          frames.set(at,summary(p,next.config,true))
        }catch{} // Missing history must not prevent new-entry notifications.
      }))
    }
    next.history=[frames.get(next.at-2*minute),frames.get(next.at-minute)].filter(Boolean)
    next.rising={}
    for(const id of next.config.boards){
      const signals=HotData.compare(id,next.at,time=>{
        const b=frames.get(time)?.boards[id]
        if(b)return {...b,status:'ok',items:b.top.map((title,i)=>({title,rank:i+1}))}
      })
      if(signals)next.rising[id]=signals.map(s=>s.rank-1)
    }
  }
  async function poll(config,signal){
    const before=(await storage.session.get(lastKey))[lastKey]
    if(signal.aborted)return
    const packet=await latest(config.rise&&(!before||Date.now()-before.at>=2*minute),signal)
    if(signal.aborted||packet.now-packet.at>2*minute)return
    if(!same(config,await getConfig())||signal.aborted)return
    if(before&&before.at>=packet.at)return
    const next={...summary(packet,config),config}
    const adjacent=before?.at===next.at-minute&&same(config,before.config)
    if(config.rise)await recordRises(next,adjacent?before:null,packet,signal)
    if(signal.aborted)return
    // Only public title deltas cross this boundary. No user words or read state.
    const matches={}, rising={}, arrivals={}, departures={}
    if(adjacent){
      for(const id of config.boards){
        const a=before.boards[id],b=next.boards[id]
        if(!a||!b||b.observed<=a.observed)continue
        if(a.active&&b.active&&b.active<a.active){delete next.boards[id];continue}
        if(config.limit){
          const old=new Set(a.top.slice(0,config.limit).map(canonical))
          const incoming=b.top.slice(0,Math.min(config.limit,a.top.length)).filter(t=>!old.has(canonical(t)))
          if(incoming.length)matches[id]=incoming
        }
        // Keep both labels until local filters and sound choices are applied.
        const prior=before.rising?.[id]
        if(config.rise&&prior){
          const wasRising=new Set(prior.map(i=>canonical(a.top[i])))
          for(const i of next.rising[id]||[]){
            const title=b.top[i]
            if(!wasRising.has(canonical(title)))(rising[id]??=[]).push(title)
          }
        }
        if(config.watch){
          const old=new Set(a.top.map(canonical)), current=new Set(b.top.map(canonical))
          const added=b.top.filter((t,i)=>i<a.top.length&&!old.has(canonical(t)))
          if(added.length){
            arrivals[id]=added
            departures[id]=a.top.filter(t=>!current.has(canonical(t)))
          }
        }
      }
    }
    await storage.session.set({[lastKey]:next})
    if(signal.aborted||![matches,rising,arrivals].some(items=>Object.keys(items).length))return
    if(!await hasAudio()){
      if(signal.aborted)return
      await offscreen.createDocument({url:audio,reasons:['AUDIO_PLAYBACK'],justification:'在用户开启后台提醒后，播放所选榜单的关注词、新入榜或飙升提示音。'})
    }
    if(signal.aborted)return
    if(!same(config,await getConfig())||signal.aborted)return
    await runtime.sendMessage({type:'mn-hot-audio',at:next.at,limit:config.limit,rise:config.rise,matches,rising,arrivals,departures})
  }
  let work=Promise.resolve(), cycle=new AbortController()
  const enqueue=job=>{
    const {signal}=cycle
    work=work.then(()=>{if(!signal.aborted)return job(signal)}).catch(()=>{})
  }
  async function stop(){
    await storage.session.remove(lastKey)
    if(await alarms.get(alarm))await alarms.clear(alarm)
    if(await hasAudio())await offscreen.closeDocument().catch(()=>{})
  }
  function configure(reset=false,off=false){
    if(reset){
      cycle.abort()
      cycle=new AbortController()
    }
    // Don't wait for a stalled page reply before silencing the offscreen
    // document. Recheck after pending writes or document creation finish.
    if(off)work=Promise.all([work,stop().catch(()=>{})])
    enqueue(async signal=>{
      const config=await getConfig()
      if(signal.aborted)return
      if(!config)return stop()
      if(reset)await storage.session.remove(lastKey)
      if(!await alarms.get(alarm)){
        if(signal.aborted)return
        // Leave ten seconds for the foreground request before using the fallback.
        const now=Date.now(),phase=Math.floor(now/minute)*minute+43000
        await alarms.create(alarm,{when:phase>now?phase:phase+minute,periodInMinutes:1})
      }
      if(reset||!(await storage.session.get(lastKey))[lastKey])await poll(config,signal)
    })
  }
  alarms.onAlarm.addListener(a=>{
    if(a.name!==alarm)return
    enqueue(async signal=>{
      const config=await getConfig()
      if(signal.aborted)return
      if(config)await poll(config,signal)
      else configure()
    })
  })
  storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&[configKey,powerKey,'enabled'].some(k=>changes[k]&&!same(changes[k].newValue,changes[k].oldValue)))
      configure(true,changes[powerKey]?.newValue===false||changes.enabled?.newValue===false)
  })
  globalThis.WtpAccess?.on(()=>configure(true))
  runtime.onStartup.addListener(()=>configure())
  runtime.onInstalled.addListener(()=>configure())
  configure()
})()
