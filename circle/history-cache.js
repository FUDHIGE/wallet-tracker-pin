'use strict'
// Device history is opt-in. The server supplies a fresh scope at each admission
// and changes epoch when previously visible messages have been edited/deleted.
;(()=>{
  const prefix=typeof groupStoragePrefix==='string'?groupStoragePrefix:''
  const name=prefix+'circle-history-v1', blockSize=512, day=86400000
  const encoder=new TextEncoder()
  const revision=()=>crypto.getRandomValues(new Uint32Array(4)).join('-')
  const initial=()=>({enabled:false,days:90,count:0,bytes:0,head:0,oldest:0,oldestAt:0,hasEarlier:false,
    syncedAt:0,complete:false,unavailable:false,error:''})
  const fresh=(scope,epoch,enabled=false,days=90)=>({
    ...initial(),scope,epoch,enabled,days,revision:revision()
  })
  const snapshot=({scope,epoch,...rest})=>rest
  const same=(m,s)=>m&&s&&m.scope===s.scope&&m.epoch===s.epoch
  const stale=()=>({...initial(),stale:true})
  const keyFor=id=>Math.floor((id-1)/blockSize)
  let database, active, failure, queue=Promise.resolve(), channel, expirationTimer
  try {
    channel=new BroadcastChannel(name)
    channel.onmessage=()=>window.dispatchEvent(new Event('historycachechange'))
  } catch {}
  function notify(){
    try{channel?.postMessage('changed')}catch{}
  }
  function scheduleExpiration(m){
    clearTimeout(expirationTimer)
    if(!m?.enabled||!m.days||!m.count)return
    // An open but idle panel should still expire history. Batch deletions
    // within one minute. Reads always apply the exact cut-off immediately.
    const delay=Math.min(day,Math.max(60000,m.oldestAt+m.days*day-Date.now()+1))
    expirationTimer=setTimeout(()=>operate('expire'),delay)
  }
  function open(){
    if(database)return database
    database=new Promise((resolve,reject)=>{
      const r=indexedDB.open(name,1)
      r.onupgradeneeded=()=>{
        r.result.createObjectStore('meta')
        r.result.createObjectStore('pages',{keyPath:'key'}).createIndex('minTime','minTime')
      }
      r.onerror=()=>reject(r.error)
      r.onsuccess=()=>{
        const db=r.result
        db.onclose=()=>{database=null}
        db.onversionchange=()=>{db.close();database=null}
        resolve(db)
      }
    }).catch(error=>{database=null;throw error})
    return database
  }
  function request(r){
    return new Promise((resolve,reject)=>{
      r.onsuccess=()=>resolve(r.result)
      r.onerror=()=>reject(r.error)
    })
  }
  // All tabs acquire the same two stores. Pages and both sync cursors commit
  // together, so an interrupted backfill can resume at its last durable page.
  async function transaction(fn){
    const db=await open()
    const t=db.transaction(['meta','pages'],'readwrite')
    const done=new Promise((resolve,reject)=>{
      t.oncomplete=()=>resolve()
      t.onabort=()=>reject(t.error||new Error('History transaction aborted'))
    })
    const meta=t.objectStore('meta'), pages=t.objectStore('pages')
    try{
      const out=await fn(await request(meta.get('current')),meta,pages)
      await done
      return out
    }catch(error){
      try{t.abort()}catch{}
      await done.catch(()=>{})
      throw error
    }
  }
  function run(fn,reading=false){
    const task=queue.then(async()=>{
      try{return await fn()}catch(e){
        // Do not keep a stale "enabled" flag after a quota failure. A cleanup
        // transaction only deletes keys and must never affect a new identity.
        const error=e?.name==='QuotaExceededError'?'quota':'storage'
        scheduleExpiration(null)
        failure={...initial(),unavailable:true,error}
        if(active){
          try{
            const changed=await transaction((m,meta,pages)=>{
              if(!same(m,active)||m.revision!==active.revision)return false
              pages.clear();meta.delete('current')
              return true
            })
            if(changed)notify()
          }catch{}
        }
        return reading?[]:failure
      }
    })
    queue=task.catch(()=>{})
    return task
  }
  // Save only message fields and public wallet snapshots. Never store account
  // wallet lists, session credentials, personal notes or alert preferences.
  function project(row){
    const {id,userId,clientId,createdAt,text,replyTo,tag,share,coin,earlierMention}=row
    if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(createdAt)||createdAt<0||
       typeof text!=='string')throw new TypeError('Invalid message')
    if(row.hidden)return {id,userId,createdAt,hidden:true,text:'此消息已被群管理隐藏'}
    const wallet=row.wallet&&typeof walletShare!=='undefined'&&walletShare.project(row.wallet)
    return {id,userId,clientId,createdAt,text,replyTo,tag,share,
      ...(wallet?{wallet}:{}),
      coin:coin&&{chain:coin.chain,address:coin.address,symbol:coin.symbol},earlierMention}
  }
  function writeBlock(m,pages,key,old,rows){
    if(old){m.count-=old.count;m.bytes-=old.bytes}
    if(!rows.length){pages.delete(key);return}
    const data=JSON.stringify(rows)
    // UTF-8 payload size, excluding browser-specific storage overhead.
    const bytes=encoder.encode(data).byteLength
    const minTime=Math.min(...rows.map(r=>r.createdAt))
    pages.put({key,minTime,first:rows[0].id,firstAt:rows[0].createdAt,count:rows.length,bytes,data})
    m.count+=rows.length
    m.bytes+=bytes
  }
  async function prune(m,pages,cutoff){
    if(!cutoff||!m.count)return false
    // Only visit blocks that contain expired rows, including partial blocks.
    const r=pages.index('minTime').openCursor(IDBKeyRange.upperBound(cutoff,true))
    let changed=false
    for(let c=await request(r);c;c=await request(r)){
      const block=c.value, rows=JSON.parse(block.data).filter(row=>row.createdAt>=cutoff)
      writeBlock(m,pages,block.key,block,rows)
      changed=true
      c.continue()
    }
    if(changed){
      const first=m.count?(await request(pages.openCursor())).value:null
      m.oldest=first?.first??0
      m.oldestAt=first?.firstAt??0
      m.hasEarlier=true
    }
    return changed
  }
  async function merge(m,pages,rows,cutoff){
    const blocks=new Map()
    for(const input of rows){
      const row=project(input)
      if(row.createdAt<cutoff){m.hasEarlier=true;continue}
      const key=keyFor(row.id)
      if(!blocks.has(key))blocks.set(key,[])
      blocks.get(key).push(row)
      if(!m.oldest||m.oldest>=row.id){m.oldest=row.id;m.oldestAt=row.createdAt}
    }
    await Promise.all(Array.from(blocks,async([key,incoming])=>{
      const old=await request(pages.get(key))
      const map=new Map()
      if(old)for(const row of JSON.parse(old.data))map.set(row.id,row)
      for(const row of incoming)map.set(row.id,row)
      writeBlock(m,pages,key,old,[...map.values()].sort((a,b)=>a.id-b.id))
    }))
  }
  async function select(pages,before,limit){
    if(before<=1||!limit)return []
    const range=Number.isFinite(before)?IDBKeyRange.upperBound(keyFor(before-1)):undefined
    const r=pages.openCursor(range,'prev'), rows=[]
    for(let c=await request(r);c;c=await request(r)){
      const block=JSON.parse(c.value.data)
      for(let i=block.length-1;i>=0;i--){
        if(block[i].id>=before)continue
        rows.push(block[i])
        if(rows.length===limit)return rows.reverse()
      }
      c.continue()
    }
    return rows.reverse()
  }
  const cutoffFor=m=>m.days?Math.max(0,Date.now()-m.days*day):0
  function enter(scope,epoch){
    if(scope===''&&epoch==='')return purgeAll()
    if(typeof scope!=='string'||!scope||typeof epoch!=='string'||!epoch)
      return Promise.reject(new TypeError('Invalid history identity'))
    return run(async()=>{
      active={scope,epoch}
      failure=null
      let changed=false
      const state=await transaction(async(m,meta,pages)=>{
        if(!same(m,active)){
          pages.clear()
          m=m?.scope===scope?fresh(scope,epoch,m.enabled,m.days):fresh(scope,epoch)
          meta.put(m,'current')
          changed=true
        }else if(await prune(m,pages,cutoffFor(m)))meta.put(m,'current')
        return snapshot(m)
      })
      active.revision=state.revision
      scheduleExpiration(state)
      if(changed)notify()
      return state
    })
  }
  function operate(kind,options={}){
    const reading=kind==='read'
    return run(async()=>{
      if(!active)return reading?[]:initial()
      if(failure)return reading?[]:failure
      let changed=false
      const state=await transaction(async(m,meta,pages)=>{
        if(!same(m,active))return reading?[]:stale()
        if((kind==='append'||kind==='configure'||kind==='expire')&&
           (m.revision!==active.revision||options.revision!=null&&options.revision!==m.revision))
          return {...snapshot(m),stale:true}
        if(kind==='configure'){
          const {enabled,days=m.days}=options
          if(m.enabled!==enabled||m.days!==days){
            if(!enabled||!m.enabled){
              pages.clear()
              m=fresh(m.scope,m.epoch,enabled,days)
            }else{
              // Enlarging retention opens a new backfill interval. In
              // particular, count===0 need not imply that history is complete.
              if(m.days&&(days===0||days>m.days)){m.complete=false;m.hasEarlier=false}
              m.days=days
              m.revision=revision()
            }
            changed=true
          }
        }
        const cutoff=cutoffFor(m)
        let dirty=await prune(m,pages,cutoff)
        if(reading){
          if(dirty)meta.put(m,'current')
          return m.enabled?select(pages,options.before,options.limit):[]
        }
        if(kind==='append'&&m.enabled){
          const {rows,head,complete,hasEarlier}=options
          await merge(m,pages,rows,cutoff)
          // Use only the caller's committed high-water mark, never the
          // server's eventual head while intervening batches are in flight.
          m.head=Math.max(m.head,head??rows.reduce((n,row)=>Math.max(n,row.id),0))
          if(complete===true)m.complete=true
          if(hasEarlier===true&&m.days)m.hasEarlier=true
          m.syncedAt=Date.now()
          dirty=true
        }
        if(dirty||changed)meta.put(m,'current')
        return snapshot(m)
      })
      if(!reading&&!state.stale){
        active.revision=state.revision
        scheduleExpiration(state)
      }
      if(changed)notify()
      return state
    },reading)
  }
  function configure(enabled,days){
    if(typeof enabled!=='boolean'||(days!==undefined&&![0,7,30,90,180].includes(days)))
      return Promise.reject(new RangeError('Invalid history settings'))
    return operate('configure',{enabled,days})
  }
  function append(rows,{head,complete,hasEarlier,revision}={}){
    if(!Array.isArray(rows)||head!=null&&(!Number.isSafeInteger(head)||head<0))
      return Promise.reject(new TypeError('Invalid history page'))
    return operate('append',{rows,head,complete,hasEarlier,revision})
  }
  function read({before=Infinity,limit=1000}={}){
    if(!(before===Infinity||Number.isSafeInteger(before))||
       !(limit===Infinity||Number.isSafeInteger(limit)&&limit>=0))
      return Promise.reject(new RangeError('Invalid history range'))
    return operate('read',{before,limit})
  }
  function remove(all,keepSettings=false){
    return run(async()=>{
      const changed=await transaction((m,meta,pages)=>{
        if(!all&&!same(m,active))return false
        pages.clear()
        // On temporary suspension retain only the local preference, bound
        // to this admission. Stale windows may no longer commit old pages.
        if(keepSettings&&m?.enabled)meta.put(fresh(m.scope,m.epoch,true,m.days),'current')
        else meta.delete('current')
        return !!m
      })
      scheduleExpiration(null)
      active=null
      failure=null
      if(changed)notify()
      return initial()
    })
  }
  const purgeAll=()=>remove(true)
  window.historyCache=Object.freeze({enter,configure,append,read,info:()=>operate('info'),
    clear:()=>configure(false),purge:()=>remove(false),pause:()=>remove(true,true),purgeAll})
})()
