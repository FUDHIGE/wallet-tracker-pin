/* Independent top-N and full-board keyword transitions. Settings and sound claims are shared across windows. */
(() => {
  'use strict'
  const prefsKey = 'mn.hot.top50.alerts.v1'
  const playedKey = 'mn.hot.top50.played.v1'
  const risePlayedKey = 'mn.hot.top50.risePlayed.v1'
  const wordsKey='mn.hot.top50.words.v1',watchKey='mn.hot.top50.watchAudio.v1'
  const watchPlayedKey='mn.hot.top50.watchPlayed.v1'
  function readWatch(){
    let data
    try{data=JSON.parse(localStorage.getItem(watchKey))}catch{}
    const sound=data?.sound===true
    return {sound,background:sound&&data?.background===true}
  }
  let watchPrefs=readWatch()
  const defaults = {limit:10, pin:true, background:false, highlight:true, seconds:60, sound:false, tone:'glass', riseSound:false, riseTone:'glass', volume:45}
  const boards = ['weibo','hot','challenge']
  const names = {weibo:'微博实时热搜', hot:'抖音热点榜', challenge:'抖音挑战榜'}
  const sources = {weibo:'微博', hot:'抖音热点', challenge:'抖音挑战'}
  const events = {rank:'新入榜',rise:'飙升',both:'新入榜、飙升'}
  const spoken = (id,kind)=>sources[id]+events[kind]
  const enabled = p=>p.sound||p.riseSound
  const usesVoice = p=>(p.sound&&p.tone==='voice')||(p.riseSound&&p.riseTone==='voice')
  const minute = 60000
  const previous = new Map()
  const highlights = new Map()
  const pinMs = 20000
  const pins = new Map()
  const risePins = new Map()
  const previousRises = new Map()
  const button = document.getElementById('alertSettings')
  const boardKey='mn.hot.top50.boards.v1', configKey='mnHotBackgroundV1'
  const audioOnly=location.protocol==='chrome-extension:'&&location.pathname==='/hot/audio.html'
  const native=location.protocol==='chrome-extension:'&&!!globalThis.chrome?.storage?.local
  const available=native&&!!chrome.offscreen
  let paused=false, running=true, playbackEpoch=0
  function readBoards(){
    try{
      const data=JSON.parse(localStorage.getItem(boardKey))
      const chosen=boards.filter(id=>Array.isArray(data)&&data.includes(id))
      if(chosen.length)return chosen
    }catch{}
    return [...boards]
  }
  let chosen=readBoards()
  const selected=id=>chosen.includes(id)
  // The worker only needs the opt-in, rank limit and enabled board IDs. Never
  // mirror any user-entered phrases, read markers or hidden titles to it.
  async function syncBackground(){
    if(!native||audioOnly)return
    const limit=prefs.background&&prefs.sound?prefs.limit:0
    const rise=prefs.background&&prefs.riseSound
    const watch=watchPrefs.background
    if(available&&(limit||rise||watch))
      await chrome.storage.local.set({[configKey]:{limit,rise,boards:chosen,...(watch?{watch:true}:{})}})
    else await chrome.storage.local.remove(configKey)
  }
  function changeBoards(next){
    chosen=next
    stopSpeaking()
    for(const id of boards){
      if(selected(id))continue
      previous.delete(id)
      previousRises.delete(id)
      pins.delete(id)
      risePins.delete(id)
      highlights.delete(id)
    }
    window.dispatchEvent(new Event('mn-boards-changed'))
  }
  let prefs = readPrefs(), expiryTimer, context, speech, bedBuffer, sounded = 0
  function readPrefs(){
    let obj
    try { obj = JSON.parse(localStorage.getItem(prefsKey)) } catch {}
    const p = {...defaults}
    if (Number.isInteger(obj?.limit) && obj.limit >= 1 && obj.limit <= 50) p.limit = obj.limit
    if ([15,30,60,120,180,300].includes(obj?.seconds)) p.seconds = obj.seconds
    if (Number.isInteger(obj?.volume) && obj.volume >= 1 && obj.volume <= 100) p.volume = obj.volume
    if (['glass','soft','voice'].includes(obj?.tone)) p.tone = obj.tone
    if (typeof obj?.pin === 'boolean') p.pin = obj.pin
    if (typeof obj?.highlight === 'boolean') p.highlight = obj.highlight
    if (typeof obj?.sound === 'boolean') p.sound = obj.sound
    // A saved beta.22 preference covered both events. Keep it until edited.
    p.riseSound=typeof obj?.riseSound==='boolean'?obj.riseSound:p.sound
    p.riseTone=['glass','soft','voice'].includes(obj?.riseTone)?obj.riseTone:p.tone
    p.background=enabled(p)&&obj?.background===true
    return p
  }
  function showPrefs(){
    if (!button) return
    button.dataset.background = prefs.background ? 'on' : 'off'
    button.dataset.sound = enabled(prefs)&&!paused&&running ? 'on' : 'off'
    const mode=(on,tone)=>!on?'关闭':tone==='voice'?'语音播报':tone==='soft'?'轻柔':'清脆'
    button.title = !running?'热搜监控已关闭 · 设置提醒':paused?'热搜提醒 · 全局已暂停':
      '新入榜（前 '+prefs.limit+' 名）'+mode(prefs.sound,prefs.tone)+' · 飙升'+mode(prefs.riseSound,prefs.riseTone)+(prefs.background?' · 后台提醒':'')
    button.setAttribute('aria-haspopup','dialog')
    if (running&&usesVoice(prefs)) prepareVoice()
  }
  function applyPrefs(next){
    stopSpeaking()
    if (next.limit !== prefs.limit || !next.pin) pins.clear()
    if (!next.pin) risePins.clear()
    if (next.limit !== prefs.limit || !next.highlight || next.seconds !== prefs.seconds) highlights.clear()
    prefs = next
    paint()
    showPrefs()
  }
  addEventListener('storage', event => {
    if (event.key === boardKey || event.key === null) changeBoards(readBoards())
    if(event.key===watchKey||event.key===null){
      watchPrefs=readWatch()
      if(!audioOnly)showWatch()
    }
    if (event.key === prefsKey || event.key === null) applyPrefs(readPrefs())
  })
  showPrefs()

  // Use ranks from the complete source list. Hiding a row never promotes the next one.
  function positions(id,board){
    if (board?.status !== 'ok' || !HotData.validSize(id,board)) return
    const pos = new Map(), ranks = new Set()
    for (const row of board.items) {
      const title = typeof row?.title === 'string' && row.title.trim().normalize('NFC')
      if (!title || !Number.isInteger(row.rank) || row.rank < 1 || row.rank > board.items.length) return
      pos.set(title,row.rank)
      ranks.add(row.rank)
    }
    if (pos.size === board.items.length && ranks.size === board.items.length) return pos
  }
  function paint(){
    clearTimeout(expiryTimer)
    const now = Date.now()
    let soonest = Infinity
    function active(map){
      const ranks = new Set()
      for (const [id,entries] of map) {
        const pos=previous.get(id)?.pos
        for (const [title,until] of entries) {
          if (until <= now || !pos?.has(title)) entries.delete(title)
          else {
            soonest=Math.min(soonest,until)
            ranks.add(id+'/'+pos.get(title))
          }
        }
        if (!entries.size) map.delete(id)
      }
      return ranks
    }
    const marked=active(highlights), arrivals=active(pins), rising=active(risePins)
    const pinned=new Set([...arrivals,...rising])
    for (const el of document.querySelectorAll('#boards .rank[data-board][data-rank]')) {
      const key=el.dataset.board+'/'+el.dataset.rank
      el.classList.toggle('newTop',marked.has(key))
      el.classList.toggle('freshPin',arrivals.has(key))
      el.classList.toggle('risePin',rising.has(key))
    }
    for (const board of document.querySelectorAll('#boards .board')) {
      // Move the original row without changing its displayed rank or duplicating it.
      const list=board.querySelector('.rankings')
      const dock=board.querySelector('.pinDock')
      if(dock && list){
        for(const row of [...dock.children]){
          if(pinned.has(row.dataset.board+'/'+row.dataset.rank))continue
          const next=[...list.children].find(r=>Number(r.dataset.rank)>Number(row.dataset.rank))
          list.insertBefore(row,next||null)
        }
        for(const row of [...list.children]){
          if(!pinned.has(row.dataset.board+'/'+row.dataset.rank))continue
          const next=[...dock.children].find(r=>Number(r.dataset.rank)>Number(row.dataset.rank))
          dock.insertBefore(row,next||null)
        }
      }
      const header = board.querySelector('.section-bar')
      const next = [...board.querySelectorAll('.rank.newTop')]
      if (!header) continue
      let button = header.querySelector('.newJump')
      if (!next.length) { button?.remove();continue }
      if (!button) {
        button = document.createElement('button')
        button.className = 'newJump'
        button.type = 'button'
        header.querySelector('h2').after(button)
      }
      button.textContent = '新 ' + next.length
      button.title = '定位新入榜词条 · ' + next.map(row=>'第 ' + row.dataset.rank + ' 名').join('、')
      button.setAttribute('aria-label',button.title)
      let n = 0
      button.onclick = () => next[n++ % next.length].scrollIntoView({block:'center',inline:'nearest'})
    }
    if (soonest !== Infinity) expiryTimer = setTimeout(paint, Math.max(1,soonest - now))
  }
  function update(payload, isHistory = false, signals){
    const at = payload?.at
    if (isHistory || !Number.isFinite(at) || (Number.isFinite(payload.end) && at < payload.end) ||
      (Number.isFinite(payload.now) && payload.now - at > 2 * minute)) {
      previous.clear()
      previousRises.clear()
      risePins.clear()
      pins.clear()
      highlights.clear()
      if (speech && !speech.preview) stopSpeaking()
      paint()
      return
    }
    const now = Date.now()
    const ring={},rising={},fresh={}
    for (const id of boards) {
      if(!selected(id))continue
      const board = payload.boards?.[id]
      const pos = positions(id,board)
      const before = previous.get(id)
      if (!pos || (before?.active && board.active && board.active < before.active)) {
        previous.delete(id)
        pins.delete(id)
        previousRises.delete(id)
        risePins.delete(id)
        highlights.delete(id)
        continue
      }
      if (before?.at === at) continue
      previous.set(id,{at,pos,active:board.active})
      if (!before || at - before.at !== minute) {
        pins.delete(id)
        previousRises.delete(id)
        risePins.delete(id)
        highlights.delete(id)
        continue
      }
      const entries = highlights.get(id) || new Map(), arrivals=pins.get(id) || new Map()
      for(const set of [entries,arrivals]){
        for (const title of set.keys()) {
          if (!pos.has(title) || pos.get(title) > prefs.limit) set.delete(title)
        }
      }
      for (const [title,rank] of pos) {
        // Restoring a slot excluded from the prior feed is not a new entry.
        if(rank>before.pos.size)continue
        const isNew=watchPrefs.sound&&!before.pos.has(title)
        const enters=rank<=prefs.limit&&!(before.pos.get(title)<=prefs.limit)
        if(!isNew&&!enters)continue
        // The rendered row may be absent because the user blocked this title.
        if (!document.querySelector('#boards .rank[data-board="' + id + '"][data-rank="' + rank + '"]')) continue
        const rawTitle=board.items[rank-1].title
        if(isNew)(fresh[id]??=[]).push(rawTitle)
        if(!enters)continue
        if (prefs.pin) arrivals.set(title,now+pinMs)
        if (prefs.highlight) entries.set(title,now + prefs.seconds * 1000)
        if(prefs.sound)(ring[id]??=[]).push(rawTitle)
      }
      if (arrivals.size) pins.set(id,arrivals)
      if (entries.size) highlights.set(id,entries)
    }
    // Decide on both event types before taking the shared playback lock.
    if(signals)rises(payload,signals,rising)
    else paint()
    if([ring,rising,fresh].some(items=>Object.keys(items).length))
      void playOnce({at,matches:ring,rising,arrivals:fresh})
  }
  // Only a new crossing in two adjacent, complete windows can start a rise
  // pin. First load, a missing minute, a re-render or a filter change cannot.
  function rises(payload,signals,rising){
    const now=Date.now()
    for(const id of boards){
      const latest=previous.get(id)
      const current=signals[id]
      if(!latest||latest.at!==payload.at||!current){
        previousRises.delete(id)
        risePins.delete(id)
        continue
      }
      const before=previousRises.get(id)
      if(before?.at===latest.at)continue
      const entries=risePins.get(id)||new Map()
      const titles=new Set()
      for(const {rank} of current){
        const rawTitle=payload.boards[id].items[rank-1].title
        const title=rawTitle.trim().normalize('NFC')
        titles.add(title)
        if(before?.at!==latest.at-minute||before.titles.has(title))continue
        if(document.querySelector('#boards .rank[data-board="'+id+'"][data-rank="'+rank+'"]')){
          if(prefs.pin)entries.set(title,now+pinMs)
          if(rising&&prefs.riseSound)(rising[id]??=[]).push(rawTitle)
        }
      }
      for(const title of entries.keys())if(!titles.has(title))entries.delete(title)
      if(entries.size)risePins.set(id,entries)
      else risePins.delete(id)
      previousRises.set(id,{at:latest.at,titles})
    }
    paint()
  }
  function setRunning(on){
    if(running===on)return
    running=on
    if(!on){
      // Drop the baseline, pending playback claims and delayed second cues.
      playbackEpoch++
      sounded=0
      update(null,true)
      if(!speech?.preview&&context){
        context.close?.().catch(()=>{})
        context=null
      }
    }
    showPrefs()
    showWatch()
    if(dialog.open)explain()
  }
  window.HotAlerts = Object.freeze({update,paint,rises,selected,setRunning})
  document.addEventListener('visibilitychange', () => { if (!document.hidden) paint() })

  // Never queue blocked autoplay for a later click.
  function arm(){
    try {
      if (!context || context.state === 'closed') context = new AudioContext()
      if (context.state === 'suspended') context.resume().catch(()=>{})
      return context
    } catch { return null }
  }
  addEventListener('pointerdown', () => { if (enabled(prefs)||watchPrefs.sound) arm() }, true)
  addEventListener('keydown', () => { if (enabled(prefs)||watchPrefs.sound) arm() }, true)
  async function readyAudio(){
    const audio = arm()
    if (!audio) return null
    if (audio.state !== 'running') {
      try { await Promise.race([audio.resume(), new Promise(resolve=>setTimeout(resolve,400))]) } catch {}
    }
    return audio.state === 'running' ? audio : null
  }
  function ping(audio, options){
    const start = audio.currentTime
    const soft = options.tone === 'soft'
    const length = soft ? .29 : .19
    const wave = audio.createOscillator(), gain = audio.createGain()
    wave.type = 'sine'
    wave.frequency.setValueAtTime(soft ? 525 : 990,start)
    wave.frequency.exponentialRampToValueAtTime(soft ? 405 : 1230,start + .055)
    gain.gain.setValueAtTime(.00001,start)
    gain.gain.exponentialRampToValueAtTime(.18 * options.volume / 100,start + .008)
    gain.gain.exponentialRampToValueAtTime(.00001,start + length)
    wave.connect(gain)
    gain.connect(audio.destination)
    wave.onended = () => { wave.disconnect();gain.disconnect() }
    wave.start(start)
    wave.stop(start + length + .01)
  }
  // Only fixed board and event names go to a local Mandarin voice.
  function localVoice(){
    try {
      if (typeof SpeechSynthesisUtterance !== 'function') return
      const voices = window.speechSynthesis.getVoices().filter(v=>v.localService &&
        /^(zh|cmn)([-_]Hans)?([-_](CN|SG))?$/i.test(v.lang))
      // SpeechSynthesisVoice has no gender field. Prefer known female system voices.
      return voices.find(v=>/婷婷|ting[ -]?ting/i.test(v.name)) ||
        voices.find(v=>/晓晓|慧慧|瑶瑶|晓伊|晓辰|晓涵|xiaoxiao|huihui|yaoyao|xiaoyi|xiaochen|xiaohan|\b(flo|shelley|sandy)\b/i.test(v.name))
    } catch { return null }
  }
  function prepareVoice(){
    localVoice() // Boots the system voice list, which Chromium can deliver asynchronously.
    if (!bedBuffer && typeof fetch === 'function') {
      bedBuffer = fetch('host-bed.mp3',{credentials:'omit',redirect:'error'})
        .then(r=>{ if (!r.ok) throw Error();return r.arrayBuffer() })
        .then(bytes=>new OfflineAudioContext(2,1,48000).decodeAudioData(bytes))
        .catch(()=>{ bedBuffer = null;return null })
    }
  }
  function fadeBed(job){
    if (!job.bed) return
    const {source,gain} = job.bed, t = source.context.currentTime
    job.bed = null
    gain.gain.cancelAndHoldAtTime(t)
    gain.gain.linearRampToValueAtTime(0,t+.04)
    source.stop(t+.045)
  }
  function accompany(job,line){
    prepareVoice()
    return Promise.all([bedBuffer,readyAudio()]).then(([buffer,audio])=>{
      if (!buffer || !audio || job !== speech || job.utterance !== line) return
      const source = audio.createBufferSource(), gain = audio.createGain()
      source.buffer = buffer
      const t = audio.currentTime
      // Let the kick introduce the cue. Leave space for speech until its actual end.
      gain.gain.setValueAtTime(.30*line.volume,t)
      gain.gain.linearRampToValueAtTime(.17*line.volume,t+.14)
      source.connect(gain)
      gain.connect(audio.destination)
      return new Promise(resolve=>{
        source.onended = () => {
          if (job.bed?.source === source) job.bed = null
          source.disconnect()
          gain.disconnect()
          resolve()
        }
        source.start(t)
        job.bed = {source,gain}
      })
    }).catch(()=>{}) // A missing music bed must not interrupt a spoken notification.
  }
  function stopSpeaking(){
    const job = speech
    if (!job) return
    speech = null
    clearTimeout(job.timeout)
    clearTimeout(job.lead)
    fadeBed(job)
    if (job.utterance) {
      job.utterance.onend = job.utterance.onerror = null
      try { window.speechSynthesis.cancel() } catch {}
    }
    if (job.preview) showPreview()
  }
  addEventListener('pagehide',stopSpeaking)
  function announce(lines,options,preview,onFailure){
    stopSpeaking()
    const voice = localVoice()
    if (!voice) return onFailure('未找到本机普通话女声，请检查系统语音设置。')
    const job = speech = {preview}
    let i = 0
    function fail(){
      if (speech !== job) return
      stopSpeaking()
      onFailure('语音播报失败，请检查浏览器声音权限。')
    }
    async function next(){
      if (speech !== job) return
      clearTimeout(job.timeout)
      fadeBed(job)
      job.utterance = null
      if (i >= lines.length) {
        stopSpeaking()
        if (preview) feedback.textContent = '试听结束。'
        return
      }
      const {id,kind} = lines[i++]
      try {
        const text = spoken(id,kind)
        const line = job.utterance = new SpeechSynthesisUtterance(text)
        line.voice = voice
        line.lang = voice.lang
        line.rate = kind==='both'?1.14:text.length>5?1.06:.97
        line.pitch = 1.02
        line.volume = options.volume / 100
        if (preview) {
          showPreview(id,kind)
          feedback.textContent = text
        }
        // The watchdog is only for a stalled engine. Both tracks normally run to completion.
        job.timeout = setTimeout(fail,8000)
        const beat = accompany(job,line)
        const words = new Promise((resolve,reject)=>{
          line.onerror = reject
          line.onend = () => {
            if (speech === job && job.utterance === line && job.bed) {
              const {source,gain} = job.bed
              gain.gain.setTargetAtTime(.27*line.volume,source.context.currentTime,.05)
            }
            resolve()
          }
          job.lead = setTimeout(()=>{
            if (speech !== job || job.utterance !== line) return
            try { window.speechSynthesis.speak(line) } catch (error) { reject(error) }
          },110)
        })
        await Promise.all([beat,words])
        if (speech !== job || job.utterance !== line) return
        clearTimeout(job.timeout)
        job.utterance = null
        if (i >= lines.length) return next()
        job.timeout = setTimeout(next,75)
      } catch { fail() }
    }
    next()
  }
  // Ascending for a rise, descending for a watched word.
  function doublePing(audio,volume,kind,tone){
    const start=audio.currentTime+.008
    const [first,last]=kind==='watch'?[935,622]:tone==='soft'?[392,587]:[660,1040]
    for(const [delay,hz,len] of [[0,first,.18],[.19,last,.25]]){
      const at=start+delay, tone=audio.createOscillator(), level=audio.createGain()
      tone.type='sine'
      tone.frequency.setValueAtTime(hz,at)
      const peak=(tone==='soft' ? .13 : .17)*volume/100
      level.gain.setValueAtTime(.00001,at)
      level.gain.exponentialRampToValueAtTime(peak,at+.009)
      level.gain.exponentialRampToValueAtTime(peak*.36,at+.064)
      level.gain.exponentialRampToValueAtTime(.00001,at+len)
      tone.connect(level);level.connect(audio.destination)
      tone.onended=()=>{tone.disconnect();level.disconnect()}
      tone.start(at);tone.stop(at+len+.004)
    }
  }
  // When all panels are closed we still need to remember departures of
  // acknowledged topics. Re-read before writing so no cached list is restored.
  function applyDepartures(state,arrivals,departures){
    if(!state.read||!departures)return
    let changed=false
    const now=Date.now()
    state.left ||= {}
    for(const [i,id] of boards.entries()){
      for(const title of departures[id]||[]){
        const key=i+'|'+title
        if(state.read[key]&&!state.left[key]){state.left[key]=now;changed=true}
      }
      for(const title of arrivals[id]||[]){
        const key=i+'|'+title
        if(!state.left[key])continue
        if(now-state.left[key]>=86400000)delete state.read[key]
        delete state.left[key]
        changed=true
      }
    }
    if(changed){
      state.updated=Math.max(now,(Number(state.updated)||0)+1)
      localStorage.setItem(wordsKey,JSON.stringify(state))
    }
  }
  function cues({at,matches={},rising={},arrivals={},departures}){
    let state
    try{state=JSON.parse(localStorage.getItem(wordsKey))}catch{}
    if(!state||typeof state!=='object')state={}
    if(audioOnly&&watchPrefs.background)applyDepartures(state,arrivals,departures)
    const list=key=>Array.isArray(state[key])?state[key].filter(v=>typeof v==='string'):[]
    const blocked=list('block').map(v=>v.toLowerCase())
    const terms=list('watch').map(v=>v.toLowerCase())
    const hidden=new Set(list('hidden'))
    const rankOn=prefs.sound&&(!audioOnly||prefs.background)
    const riseOn=prefs.riseSound&&(!audioOnly||prefs.background)
    const watchOn=watchPrefs.sound&&(!audioOnly||watchPrefs.background)
    const bothVoice=prefs.tone==='voice'&&prefs.riseTone==='voice'
    const rank=[],rise=[],hits=new Set()
    let overlap=false
    for(const [i,id] of boards.entries()){
      if(!selected(id)||(!audioOnly&&previous.get(id)?.at!==at))continue
      const allowed=t=>typeof t==='string'&&!hidden.has(i+'|'+t)&&!blocked.some(w=>t.toLowerCase().includes(w))
      if(watchOn&&terms.length){
        for(const t of arrivals[id]||[]){
          if(allowed(t)&&!state.read?.[i+'|'+t]&&terms.some(w=>t.toLowerCase().includes(w)))hits.add(i+'|'+t)
        }
      }
      const incoming=rankOn?(matches[id]||[]).filter(allowed):[]
      if(incoming.some(t=>hits.has(i+'|'+t)))overlap=true
      if(incoming.some(t=>!hits.has(i+'|'+t)))rank.push(id)
      // A single headline can carry both labels in one spoken line. With
      // short tones, reserve the second cue for a different rising headline.
      if(riseOn&&(rising[id]||[]).some(t=>allowed(t)&&!hits.has(i+'|'+t)&&
        (bothVoice||!incoming.includes(t))))rise.push(id)
    }
    return {rank,rise,watch:hits.size>0,overlap}
  }
  function shortCue(audio,kind,options){
    if(kind==='rise')doublePing(audio,options.volume,'rise',options.riseTone)
    else ping(audio,options)
  }
  // Short cues precede voice so a long line never masks a second sound.
  // Each voice line describes both the platform and the event.
  function playEvents(audio,rank,rise,delay,at){
    const options=prefs
    const valid=()=>running&&!paused&&sounded===at&&prefs===options&&(!audioOnly||prefs.background)
    function schedule(fn,ms){
      if(ms)setTimeout(()=>{if(valid())fn()},ms)
      else if(valid())fn()
    }
    const sayRank=options.tone==='voice',sayRise=options.riseTone==='voice'
    if(rank.length&&!sayRank){
      schedule(()=>{if(rank.some(selected))shortCue(audio,'rank',options)},delay)
      delay+=options.tone==='soft'?360:270
    }
    if(rise.length&&!sayRise){
      schedule(()=>{if(rise.some(selected))shortCue(audio,'rise',options)},delay)
      delay+=500
    }
    const lines=[]
    for(const id of boards){
      const a=sayRank&&rank.includes(id),b=sayRise&&rise.includes(id)
      if(a||b)lines.push({id,kind:a&&b?'both':a?'rank':'rise'})
    }
    if(!lines.length)return
    schedule(()=>{
      const active=lines.filter(line=>selected(line.id))
      if(!active.length)return
      announce(active,options,false,reason=>{
        if(button)button.title=reason+' 本轮改用对应音效。'
        const hasRank=active.some(line=>line.kind!=='rise')
        if(hasRank)shortCue(audio,'rank',options)
        if(active.some(line=>line.kind!=='rank'))schedule(()=>shortCue(audio,'rise',options),hasRank?270:0)
      })
    },delay)
  }
  async function playOnce(packet){
    const {at}=packet
    if(!running||paused||sounded>=at)return
    const epoch=playbackEpoch
    try{
      const candidate=cues(packet)
      if(!candidate.watch&&!candidate.rank.length&&!candidate.rise.length)return
      const audio=await readyAudio()
      if(!audio){
        if(button)button.title='点击设置并试听，以允许浏览器播放热搜提示音'
        return
      }
      // Serialize claims across the sidebar, pop-out and offscreen page.
      // A claim for one event must not silence another event in this minute.
      const play=()=>{
        if(!running||epoch!==playbackEpoch||paused||sounded>=at)return
        const {rank,rise,watch,overlap}=cues({...packet,departures:null})
        const already=key=>{
          try{return Number(localStorage.getItem(key))>=at}catch{return false}
        }
        const playWatch=watch&&!already(watchPlayedKey)
        const playRank=already(playedKey)?[]:rank
        const playRise=already(risePlayedKey)?[]:rise
        if(!playWatch&&!playRank.length&&!playRise.length)return
        sounded=at
        if(speech?.preview)stopSpeaking()
        if(playWatch)doublePing(audio,prefs.volume,'watch')
        try{
          if(playWatch)localStorage.setItem(watchPlayedKey,String(at))
          if(playRank.length||(playWatch&&overlap))localStorage.setItem(playedKey,String(at))
          if(playRise.length)localStorage.setItem(risePlayedKey,String(at))
        }catch{}
        playEvents(audio,playRank,playRise,playWatch?480:0,at)
      }
      if(navigator.locks?.request)await navigator.locks.request(playedKey,play)
      else play()
    }catch{}
  }

  if(audioOnly){
    chrome.runtime.onMessage.addListener((m,sender,reply)=>{
      if(m?.type!=='mn-hot-audio'||sender.id!==chrome.runtime.id||sender.tab||
        (sender.url&&sender.url!==chrome.runtime.getURL('callout-entry.js')))return
      const run=async()=>{
        prefs=readPrefs()
        watchPrefs=readWatch()
        chosen=readBoards()
        const limit=prefs.background&&prefs.sound?prefs.limit:0
        const rise=prefs.background&&prefs.riseSound
        if(!Number.isSafeInteger(m.at)||limit!==m.limit||rise!==m.rise||(!limit&&!rise&&!watchPrefs.background))return
        if(usesVoice(prefs)&&(Object.keys(m.matches||{}).length||Object.keys(m.rising||{}).length)&&!localVoice()){
          prepareVoice()
          await new Promise(done=>setTimeout(done,260))
        }
        await playOnce(m)
      }
      run().then(()=>reply(true),()=>reply(false))
      return true
    })
    return
  }
  // Keep the keyword alert independent from the rank limit and rank settings.
  const watchSound=document.getElementById('watchSound')
  const watchBackground=document.getElementById('watchBackground')
  const watchHint=document.getElementById('watchHint')
  const watchPreview=document.getElementById('watchPreview')
  function showWatch(){
    if(!watchSound)return
    watchSound.checked=watchPrefs.sound
    watchBackground.disabled=!available||!watchPrefs.sound
    watchBackground.checked=available&&watchPrefs.background
    watchHint.textContent=!running?'热搜监控已关闭，开启后才会自动提醒。':
      paused?'全局监测已暂停，恢复后才会自动提醒。':
      !available?'新命中播放下行双音。后台提醒仅在 Chrome 插件中可用。':
      watchPrefs.background?'关闭侧栏后仍会提醒。新命中播放下行双音。':
      '所选榜单前 50 名有新命中时，播放下行双音。'
    watchBackground.title=watchBackground.disabled?'请先开启命中时提示音':'关闭侧栏后仍可提醒，需保持 Chrome 运行。'
    watchPreview.title='试听下行双音，音量沿用新入榜与飙升提醒设置'
  }
  async function saveWatch(){
    const old=watchPrefs
    const sound=watchSound.checked
    watchPrefs={sound,background:sound&&available&&watchBackground.checked}
    if(sound)arm()
    showWatch()
    try{
      localStorage.setItem(watchKey,JSON.stringify(watchPrefs))
      await syncBackground()
    }catch{
      watchPrefs=old
      try{localStorage.setItem(watchKey,JSON.stringify(old))}catch{}
      showWatch()
      watchHint.textContent='提醒设置保存失败，请重试。'
    }
  }
  watchSound.onchange=watchBackground.onchange=saveWatch
  watchPreview.onclick=async()=>{
    if(watchPreview.disabled)return
    showWatch()
    watchPreview.disabled=true
    try{
      const audio=await readyAudio()
      if(!audio)throw Error()
      doublePing(audio,prefs.volume,'watch')
      watchPreview.setAttribute('aria-pressed','true')
      await new Promise(resolve=>setTimeout(resolve,460))
    }catch{watchHint.textContent='暂时无法试听，请检查浏览器的声音权限。'}
    finally{
      watchPreview.disabled=false
      watchPreview.removeAttribute('aria-pressed')
    }
  }
  showWatch()
  const boardDialog=document.getElementById('boardDialog')
  const boardForm=boardDialog.querySelector('form')
  const switches=[...boardForm.querySelectorAll('[name=board]')]
  const selection=()=>switches.filter(b=>b.checked).map(b=>b.value)
  const saveBoards=boardForm.querySelector('[type=submit]')
  function countBoards(){
    const count=selection().length
    saveBoards.disabled=!count
    boardDialog.querySelector('output').textContent=count?'已选 '+count+' / 3':'至少选择一个榜单'
  }
  const displayButton=document.getElementById('boardSettings')
  displayButton.onclick=()=>{
    for(const box of switches)box.checked=selected(box.value)
    countBoards()
    boardDialog.showModal()
  }
  boardForm.oninput=countBoards
  boardForm.querySelector('[data-all]').onclick=()=>{
    for(const box of switches)box.checked=true
    countBoards()
  }
  boardForm.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>boardDialog.close())
  boardForm.onsubmit=async event=>{
    event.preventDefault()
    const next=selection()
    if(!next.length)return
    try{
      localStorage.setItem(boardKey,JSON.stringify(next))
      changeBoards(next)
      await syncBackground()
      boardDialog.close()
    }catch{boardDialog.querySelector('output').textContent='本地保存失败，请重试'}
  }
  if(native)syncBackground().catch(()=>{})

  // Both event types keep their own switch, tone and board samples. The
  // backdrop, volume and background opt-in are shared.
  const channels=[
    {kind:'rank',toggle:'sound',tone:'tone',prefix:'ha',sounds:['清脆单音','轻柔单音']},
    {kind:'rise',toggle:'riseSound',tone:'riseTone',prefix:'ha-rise',sounds:['清脆双音','轻柔双音']}
  ]
  function channelRow({kind,toggle,tone,prefix,sounds}){
    const label=events[kind]
    return `<div class="ha-channel" data-kind="${kind}" role="group" aria-label="${label}提示音">
      <div class="ha-field">
        <label class="ha-kind" for="${prefix}-on">${label}</label>
        <div class="ha-control">
          <select name="${tone}" id="${prefix}-tone" aria-label="${label}提示类型">
            <option value="glass">${sounds[0]}</option><option value="soft">${sounds[1]}</option><option value="voice">语音播报</option>
          </select>
          <button type="button" class="bordered ha-test" id="${prefix}-test" aria-label="试听${label}提示音">试听</button>
        </div>
        <input type="checkbox" role="switch" id="${prefix}-on" name="${toggle}" aria-label="${label}提示音">
      </div>
      <div id="${prefix}-voices" class="ha-voices" hidden>
        <div class="ha-samples" role="group" aria-label="${label}分榜试听">
          ${boards.map(id=>`<button type="button" data-voice="${id}" aria-label="试听${names[id]}${label}" aria-pressed="false" title="试听「${spoken(id,kind)}」"><svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M4 2.8Q4 1.5 5.2 2.2L13 7.2Q14 8 13 8.8L5.2 13.8Q4 14.5 4 13.2Z"/></svg><span>${sources[id]}<span class="ha-suffix">${label}</span></span></button>`).join('')}
        </div>
      </div>
    </div>`
  }
  const dialog = document.createElement('dialog')
  dialog.id = 'hotAlertDialog'
  dialog.setAttribute('aria-labelledby','ha-title')
  dialog.innerHTML = `
    <form>
      <div class="between modhead">
        <h2 id="ha-title">新入榜与飙升提醒</h2>
        <button type="button" class="ic" data-close aria-label="关闭"><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg></button>
      </div>
      <p id="ha-description"></p>
      <div class="ha-group">
        <label class="ha-field">新入榜范围<span class="ha-control">前 <input type="number" name="limit" min="1" max="50" step="1" required aria-label="提醒前几名"> 名</span></label>
        <label class="ha-field">新热点和飙升置顶 20 秒<input type="checkbox" role="switch" name="pin"></label>
        <label class="ha-field">新入榜高亮<input type="checkbox" role="switch" name="highlight"></label>
        <label class="ha-field">高亮时长<select name="seconds">
          <option value="15">15 秒</option><option value="30">30 秒</option><option value="60">1 分钟</option>
          <option value="120">2 分钟</option><option value="180">3 分钟</option><option value="300">5 分钟</option>
        </select></label>
      </div>
      <div class="ha-group">
        <div class="between ha-audio-title"><strong>提示音</strong><span id="ha-voice-style" hidden>温柔女声 · Tech House</span></div>
        ${channels.map(channelRow).join('')}
        <div class="ha-field"><label for="ha-volume">音量</label>
          <div class="ha-control"><input type="range" id="ha-volume" name="volume" min="1" max="100" step="1"><output for="ha-volume"></output></div>
        </div>
        <label class="ha-field ha-bgRow">后台提醒<input type="checkbox" role="switch" name="background" aria-describedby="ha-bg-note"></label>
        <p class="ha-bg" id="ha-bg-note"></p>
      </div>
      <p class="ha-note"></p>
      <div class="ha-feedback" role="status"></div>
      <div class="ha-actions">
        <button type="button" class="ha-reset">恢复默认</button>
        <button type="button" class="bordered" data-close>取消</button>
        <button class="filled" type="submit">保存设置</button>
      </div>
    </form>`
  document.body.append(dialog)
  const form = dialog.querySelector('form'), fields = form.elements
  const feedback = dialog.querySelector('.ha-feedback')
  for(const ch of channels){
    ch.test=document.getElementById(ch.prefix+'-test')
    ch.samples=document.getElementById(ch.prefix+'-voices')
  }
  function showPreview(id,kind){
    for(const ch of channels){
      const active=ch.kind===kind
      const voice=fields[ch.tone].value==='voice'
      ch.test.textContent=active?'停止试听':voice?'试听全部':'试听'
      ch.test.setAttribute('aria-label',(active?'停止试听':'试听')+events[ch.kind]+(voice?'全部语音':'提示音'))
      ch.test.setAttribute('aria-pressed',String(active))
      for(const sample of ch.samples.querySelectorAll('[data-voice]')){
        sample.setAttribute('aria-pressed',String(active&&sample.dataset.voice===id))
      }
    }
  }
  let draftBackground=false
  function explain(){
    const n=fields.limit.valueAsNumber
    dialog.querySelector('#ha-description').textContent=fields.limit.validity.valid?
      '新进前 '+n+' 名，或全榜近 3 分钟净升至少 5 名。':'请选择 1 到 50 之间的整数。'
    const on=fields.sound.checked||fields.riseSound.checked
    fields.background.disabled=!available||!on
    // Keep the draft when switching from one channel to the other, but
    // never show or save an active background switch with both turned off.
    fields.background.checked=!fields.background.disabled&&draftBackground
    dialog.querySelector('#ha-bg-note').textContent=!running?'热搜监控已关闭，开启后才会自动提醒。':
      !available?'后台提醒仅在支持后台音频的 Chrome 插件中可用。':
      paused?'全局监测已暂停，恢复后才会自动播放。':
      !on?'开启任一提示音后可选择后台提醒。':
      fields.background.checked?'关闭侧栏后仍可提醒，请保持 Chrome 运行。':'仅在热搜面板或独立窗口打开时提醒。'
    fields.seconds.disabled=!fields.highlight.checked
    dialog.querySelector('output').value=fields.volume.value+'%'
    fields.volume.style.setProperty('--level',fields.volume.value+'%')
    for(const ch of channels)ch.samples.hidden=fields[ch.tone].value!=='voice'
    const voice=channels.some(ch=>!ch.samples.hidden)
    dialog.querySelector('#ha-voice-style').hidden=!voice
    if(voice)prepareVoice()
    if(!speech?.preview)showPreview()
    const rule=channels.every(ch=>!ch.samples.hidden)?'同榜同轮有两类提醒时合并播报。':
      voice?'同一词条同时命中时，优先提醒新入榜。':'新入榜用单音，飙升用上行双音。'
    dialog.querySelector('.ha-note').textContent=rule+
      '持续飙升不重复提醒。关注词提示音在「热搜词」中设置。'
    feedback.textContent=''
  }
  if(native){
    const setMaster=value=>{
      paused=value===false
      if(paused&&!speech?.preview)stopSpeaking()
      showPrefs()
      showWatch()
      if(dialog.open)explain()
    }
    chrome.storage.local.get('enabled').then(s=>setMaster(s.enabled)).catch(()=>{})
    chrome.storage.onChanged.addListener((c,area)=>{
      if(area==='local'&&c.enabled)setMaster(c.enabled.newValue)
    })
  }
  function fill(options){
    draftBackground=options.background
    for (const [key,value] of Object.entries(options)) {
      if (typeof value === 'boolean') fields[key].checked = value
      else fields[key].value = String(value)
    }
    explain()
  }
  const readForm = () => ({
    limit:fields.limit.valueAsNumber, seconds:Number(fields.seconds.value),
    background:available&&(fields.sound.checked||fields.riseSound.checked)&&fields.background.checked,
    riseSound:fields.riseSound.checked, riseTone:fields.riseTone.value,
    pin:fields.pin.checked, highlight:fields.highlight.checked, sound:fields.sound.checked,
    tone:fields.tone.value, volume:fields.volume.valueAsNumber
  })
  function openSettings(options){
    fill(options)
    dialog.showModal()
  }
  button?.addEventListener('click', () => openSettings(prefs))
  for (const close of dialog.querySelectorAll('[data-close]')) close.onclick = () => dialog.close()
  let previewToken=0
  function stopPreview(){
    previewToken++
    if(speech?.preview)stopSpeaking()
  }
  dialog.onclose=stopPreview
  dialog.querySelector('.ha-reset').onclick=()=>{stopPreview();fill(defaults)}
  form.oninput=e=>{
    if(e.target===fields.background)draftBackground=fields.background.checked
    stopPreview()
    explain()
  }
  for(const ch of channels){
    fields[ch.toggle].onchange=()=>{if(fields[ch.toggle].checked)arm()}
    const preview=async ids=>{
      if(speech&&!speech.preview){
        feedback.textContent='正在播报热搜提醒，请稍后试听。'
        return
      }
      stopPreview()
      const token=previewToken,options=readForm()
      if(options[ch.tone]==='voice'){
        arm()
        announce(ids.map(id=>({id,kind:ch.kind})),options,ch.kind,reason=>{
          feedback.textContent=reason+' 实时提醒会改用'+(ch.kind==='rise'?'上行双音。':'单音。')
        })
        return
      }
      try{
        const audio=await readyAudio()
        if(token!==previewToken||!dialog.open)return
        if(!audio)throw new Error()
        shortCue(audio,ch.kind,options)
        feedback.textContent='正在试听'+events[ch.kind]+(ch.kind==='rise'?'上行双音。':'单音。')
      }catch{feedback.textContent='浏览器未能播放提示音，请检查声音权限。'}
    }
    ch.test.onclick=()=>{
      if(speech?.preview===ch.kind){stopPreview();feedback.textContent='';return}
      void preview(boards)
    }
    for(const sample of ch.samples.querySelectorAll('[data-voice]')){
      sample.onclick=()=>{
        if(sample.getAttribute('aria-pressed')==='true'){stopPreview();feedback.textContent='';return}
        void preview([sample.dataset.voice])
      }
    }
  }
  form.onsubmit = async event => {
    event.preventDefault()
    const options = readForm()
    applyPrefs(options)
    if (enabled(prefs)) arm()
    try {
      localStorage.setItem(prefsKey,JSON.stringify(options))
      await syncBackground()
    }catch {feedback.textContent='设置保存失败，请检查浏览器存储权限后重试。';return}
    dialog.close()
  }
  // A preview link only opens the dialog. No autoplay or saved preference changes.
  if (new URLSearchParams(location.search).get('preview') === 'voice') {
    openSettings({...prefs,tone:'voice',riseTone:'voice'})
  }
})()
