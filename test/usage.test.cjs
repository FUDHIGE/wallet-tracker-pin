'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const path=require('node:path')
const read=name=>readFileSync(path.join(__dirname,'..',name),'utf8')
const {version}=require('../manifest.json')
// Match the released extension's per-origin session keys. All requests stay in the worker mock.
const usageOrigin='https://inn.gmgnclan.org'
const sessionKey=usageOrigin+'|circleSessionV1',stateKey=usageOrigin+'|usageStateV1'
const success=async()=>({ok:true,status:200,json:async()=>({ok:true,product:1})})
const admin='chrome-extension://fixture/', group=admin+'circle/index.html', popup=admin+'popup.html?side=1',portal=admin+'circle/portal.html'
const url='https://gmgn.ai/token'
const ticket='a'.repeat(43),user={me:{id:42,status:'active'},roomId:8}
function listeners(){
  const list=[]
  return {addListener:f=>list.push(f),fire:(...args)=>list.map(f=>f(...args))}
}
function fixture(){
  const listenersByName=new Map(),changed=listeners(),incoming=listeners(),alarms=listeners(),store={},when=new Map(),requests=[]
  let now=Date.parse('2026-10-05T13:10:00Z'),reply=success
  function area(name){
    const obj=store[name]={}
    return {
      get:async keys=>structuredClone(Object.fromEntries([keys].flat().filter(k=>k in obj).map(k=>[k,obj[k]]))),
      set:async updates=>{
        const old=structuredClone(obj)
        Object.assign(obj,structuredClone(updates))
        changed.fire(Object.fromEntries(Object.keys(updates).map(k=>[k,{oldValue:old[k],newValue:updates[k]}])),name)
      },
      remove:async k=>{if(k in obj){const oldValue=obj[k];delete obj[k];changed.fire({[k]:{oldValue}},name)}},
      getBytesInUse:async k=>k in obj?1:0
    }
  }
  const storage={onChanged:changed,local:area('local'),session:area('session')}
  Object.assign(store.local,{rules:[{on:true,list:'addressXYZ'}],enabled:true,pveEnabled:true,callAiBox:{secret:'fixture-credential'}})
  Object.assign(store.session,{[sessionKey]:ticket})
  function send(page,msg,info={}){
    return new Promise(resolve=>{
      const s={id:'fixture',url:page,origin:new URL(page).origin,frameId:page===group||page===portal?2:0,tab:{id:4,incognito:false},...info}
      if(!incoming.fire(structuredClone(msg),s,resolve).includes(true))resolve(null)
    })
  }
  const chrome={storage,runtime:{id:'fixture',getManifest:()=>({version}),getURL:p=>admin+p,onMessage:incoming},
    extension:{inIncognitoContext:false},
    alarms:{onAlarm:alarms,clear:async name=>when.delete(name),create:async(name,info)=>when.set(name,info.when)}}
  const worker={chrome,crypto,TextEncoder,URL,navigator:{userAgentData:{platform:'Windows'}},Date:class extends Date{static now(){return now}},
    AbortController,setTimeout,clearTimeout,fetch:async(url,init)=>{requests.push({url,init});return await reply(url,init)}}
  runInNewContext(read('usage-worker.js'),worker)
  const page=pageUrl=>{
    const w={chrome:{...chrome,runtime:{...chrome.runtime,sendMessage:m=>send(pageUrl,m)}},location:new URL(pageUrl),crypto,TextEncoder,
      document:{hidden:false,addEventListener:(name,callback)=>listenersByName.set(pageUrl+name,callback)}}
    runInNewContext(read('usage.js'),w)
    return w.WtpUsage
  }
  const settings=page(popup), room=page(group), auth=page(portal)
  const settle=async()=>{
    // Queue a read after alarm planning, then one after the mock response has settled.
    await settings.status(42,8)
    await settings.status(42,8)
  }
  return {settings,room,auth,store,storage,worker,requests,when,send,settle,
    post:async()=>{when.delete('wtp-usage-15m-v1');alarms.fire({name:'wtp-usage-15m-v1'});await settle()},
    on:async()=>{await room.bind(user,ticket);await settings.set(42,8,true)},
    reply:f=>reply=f, now:()=>now,time:ms=>now+=ms,click:(url,id,trust=true)=>{
      listenersByName.get(url+'click')({target:{closest:()=>({id,matches:selector=>selector==='[data-do="'+id+'"]',closest:()=>false})},isTrusted:trust})
    }}
}
test('Usage defaults to off and requires a bound account and a trusted settings page for opt-in',async()=>{
  const t=fixture()
  t.room.record('chat_send')
  assert.equal((await t.settings.status(42,8)).available,false)
  assert.equal((await t.settings.set(42,8,true)).enabled,false)
  assert.equal((await t.room.bind(user,ticket)).enabled,false)
  assert.equal((await t.settings.status(42,8)).available,true)
  assert.equal((await t.settings.set(52,8,true)).enabled,false)
  assert.equal((await t.room.set(42,8,true)).enabled,false)
  assert.equal(await t.send(url,{usageV1:1,op:'set',uid:42,room:8,enabled:true}),null)
  assert.equal(await t.send(popup,{usageV1:1,op:'set',uid:42,room:8,enabled:true},{tab:{incognito:true}}),null)
  assert.equal((await t.auth.bind({me:{id:99,status:'active'},roomId:4},ticket)).available,false)
  assert.equal((await t.room.bind(user,'wrong')).available,false)
  await t.post()
  assert.equal(t.requests.length,0)
  assert.equal(t.when.size,0)
  assert.equal((await t.auth.bind(user,ticket)).available,true)
  assert.equal((await t.settings.set(42,8,true)).enabled,true)
  assert.equal((await t.settings.status(42,8)).enabled,true)
  assert.equal((await t.auth.bind({me:{id:42,status:'pending'},roomId:8},ticket)).available,false)
  assert.equal((await t.settings.status(42,8)).available,false)
})
test('Usage counters are allowlisted, active interactions are explicit, only daily aggregates leave device',async()=>{
  const t=fixture()
  await t.on()
  const gate=t.store.local.tideUsageGateV1
  t.click(group,'tab:ranks',false)
  t.click(group,'tab:ranks')
  t.click(group,'tab:coins')
  t.click(popup,'tab-compose')
  t.click(popup,'tab-watch')
  t.click(popup,'add')
  t.room.sent(true,false,true,'mock-message')
  t.room.verified('mock-message')
  t.room.verified('mock-message')
  t.room.record('walletAddress')
  t.room.record('alert_hit')
  await t.worker.WtpWorkerUsage()('pump_try','active')
  await t.send(url,{usageV1:1,op:'count',gate,counts:{alert_hit:3,resonance_hit:2}})
  await t.send(url,{usageV1:1,op:'count',gate,counts:{walletAddress:'Private',alert_hit:7}})
  await t.send(url,{usageV1:1,op:'count',gate,counts:{chat_send:1}})
  await t.send(url,{usageV1:1,op:'count',gate,counts:{alert_hit:12}},{tab:{incognito:true}})
  await t.send(url,{usageV1:1,op:'count',gate,counts:{alert_hit:12000}})
  await t.send(url,{usageV1:1,op:'count',gate,counts:{alert_hit:2}},{origin:'https://other.example'})
  assert.equal(t.requests.length,0)
  assert.equal([...t.when.values()][0],t.now()+15*60000)
  t.time(15*60000);await t.post()
  assert.equal(t.requests.length,1)
  const {url:endpoint,init}=t.requests[0]
  assert.equal(endpoint,usageOrigin+'/api/read')
  assert.equal(init.method,'POST')
  assert.equal(init.cache,'no-store')
  assert.equal(init.headers.Authorization,'Bearer '+ticket)
  assert.equal(init.headers['X-Circle-User'],'42')
  assert.equal(init.headers['X-Circle-Room'],'8')
  assert.equal(init.referrerPolicy,'no-referrer')
  assert.equal(init.credentials,'omit')
  assert.equal(init.redirect,'error')
  const b=JSON.parse(init.body)
  assert.ok(!init.body.includes(ticket))
  assert.ok(!init.body.includes(gate))
  assert.doesNotMatch(init.body,/Private|walletAddress|fixture-credential|mock-message|addressXYZ|ticket/i)
  assert.match(b.batch,/^[0-9a-f-]{36}$/)
  assert.deepEqual(b,{product:1,day:'2026-10-05',os:'win',version,batch:b.batch,
    counts:{active:6,alert_hit:3,resonance_hit:2,alert_enable:1,alert_rule:1,resonance_enable:1,watch_enable:1,ai_config:1,
      coins_view:1,rank_view:1,watch_view:1,pump_open:1,pump_try:1,chat_send:1,chat_token:1,call_ok:1}})
  assert.equal(t.when.size,0)
})
test('Usage retransmission keeps the original report exactly and separates current events at midnight UTC+8',async()=>{
  const t=fixture()
  await t.on()
  t.settings.record('active','watch_view')
  t.reply(async()=>{throw Error('offline')})
  await t.post()
  assert.equal(t.requests.length,1)
  assert.equal(t.when.size,1)
  t.time(3*3600000)
  t.settings.record('active','pump_open')
  t.reply(success)
  await t.post()
  assert.equal(t.requests[1].init.body,t.requests[0].init.body)
  await t.post()
  const b=JSON.parse(t.requests[2].init.body)
  assert.equal(b.day,'2026-10-06')
  assert.equal(b.counts.pump_open,1)
  assert.equal(b.counts.watch_view,undefined)
  assert.equal(t.when.size,0)
})
test('Usage opt-out aborts the in-flight request and clears pending counters even if it was offline',async()=>{
  const t=fixture()
  await t.on()
  t.settings.record('active')
  t.reply(async(_,init)=>new Promise((_,reject)=>init.signal.addEventListener('abort',reject)))
  await t.post()
  assert.equal(t.requests.length,1)
  assert.equal((await t.settings.status()).enabled,true)
  assert.equal((await t.settings.set(null,null,false)).enabled,false)
  assert.equal(t.requests[0].init.signal.aborted,true)
  assert.equal(t.store.local.tideUsageGateV1,undefined)
  assert.equal(t.store.local.tideUsageChoiceV1,undefined)
  assert.deepEqual(Object.values(t.store.local.tideUsageDecisionsV2.entries),['off'])
  assert.equal(t.store.session[stateKey].batch,undefined)
  assert.deepEqual(t.store.session[stateKey].counts,{})
  assert.equal(t.when.size,0)
  t.settings.record('active')
  await t.post()
  assert.equal(t.requests.length,1)
})
test('Usage never carries events or consent to another account, and drops delayed completions and session revokes',async()=>{
  const t=fixture()
  await t.on()
  const delayed=t.worker.WtpWorkerUsage()
  t.room.record('chat_send')
  const token='b'.repeat(43)
  await t.storage.session.set({[sessionKey]:token})
  await t.settle()
  assert.equal(t.store.session[stateKey],undefined)
  assert.equal(t.when.size,0)
  assert.equal((await t.room.bind(user,ticket)).available,false)
  assert.equal((await t.auth.bind({me:{id:43,status:'active'},roomId:8},token)).enabled,false)
  assert.equal((await t.settings.set(43,8,true)).enabled,true)
  await delayed('pump_ok')
  t.room.record('chat_send')
  await t.post()
  assert.equal(t.requests.length,0)
  t.settings.record('active','alert_rule')
  t.reply(async()=>({ok:false,status:401}))
  await t.post()
  assert.equal(t.requests.length,1)
  assert.equal(t.store.session[stateKey],undefined)
  assert.equal(t.when.size,0)
})
test('One notice across panels for an admitted account, no automatic agreement, stale or replayed choices ignored',async()=>{
  const t=fixture()
  const proof=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ticket))).toString('hex')
  const claim={usageV1:1,op:'offer',proof,uid:42,room:8}
  assert.equal((await t.room.offer(42,8)).offer,undefined)
  await t.room.bind({...user,me:{id:42,status:'pending'}},ticket)
  assert.equal((await t.room.offer(42,8)).offer,undefined)
  await t.room.bind(user,ticket)
  assert.equal(await t.send(url,claim),null)
  assert.equal(await t.send(popup,claim),null)
  assert.equal(await t.send(portal,claim),null)
  assert.equal((await t.send(group,{...claim,proof:'no'})).offer,undefined)
  const claims=await Promise.all([t.send(group,claim),t.room.offer(42,8),t.room.offer(42,8)])
  const successful=claims.filter(x=>x.offer)
  assert.equal(successful.length,claims.length)
  assert.equal(new Set(successful.map(x=>x.offer)).size,1,'Concurrent panels must share a single pending choice')
  assert.equal((await t.settings.status(42,8)).enabled,false)
  assert.equal(t.store.local.tideUsageGateV1,undefined)
  t.room.record('active')
  await t.post()
  assert.equal(t.requests.length,0)
  const {offer}=successful[0]
  assert.equal((await t.room.answer(42,8,'wrong',true)).available,false)
  assert.equal((await t.room.answer(42,8,offer,1)).available,false)
  assert.equal((await t.room.answer(42,8,offer,false)).available,true)
  assert.equal((await t.room.answer(42,8,offer,true)).available,false)
  assert.equal((await t.room.bind(user,ticket)).enabled,false)
  assert.equal((await t.room.offer(42,8)).offer,undefined)
  assert.equal((await t.settings.set(42,8,true)).enabled,true)
  assert.equal((await t.room.answer(42,8,offer,false)).available,false)
  assert.equal((await t.settings.status(42,8)).enabled,true)
  assert.equal((await t.settings.set(42,8,false)).enabled,false)
  assert.equal((await t.room.offer(42,8)).offer,undefined)
})
test('Legacy opt-in survives account changes without a plain account ID, and offline revocation clears all grants',async()=>{
  const t=fixture(),salt=crypto.randomUUID()
  const tag=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(usageOrigin+'|42|'+salt))).toString('hex')
  await t.storage.local.set({tideUsageChoiceV1:{salt,tag}})
  assert.ok((await t.settings.status()).enabled)
  assert.equal((await t.room.bind(user,ticket)).enabled,true)
  assert.equal((await t.room.offer(42,8)).offer,undefined)
  const token='x'.repeat(43),other={me:{id:54,status:'active'},roomId:8}
  await t.storage.session.set({[sessionKey]:token})
  assert.equal((await t.room.bind(other,token)).enabled,false)
  const {offer}=await t.room.offer(54,8)
  assert.ok(offer)
  assert.equal((await t.room.answer(54,8,offer,true)).enabled,true)
  assert.equal(t.store.local.tideUsageChoiceV1,undefined)
  const saved=t.store.local.tideUsageDecisionsV2.entries
  assert.equal(saved[tag],'on')
  assert.equal(Object.keys(saved).length,2)
  for(const id of Object.keys(saved))assert.match(id,/^[0-9a-f]{64}$/)
  await t.storage.session.set({[sessionKey]:ticket})
  assert.equal((await t.room.bind(user,ticket)).enabled,true)
  await t.settings.set(42,8,false)
  await t.storage.session.set({[sessionKey]:token})
  assert.equal((await t.room.bind(other,token)).enabled,true)
  await t.storage.session.remove(sessionKey)
  await t.settings.set(null,null,false)
  assert.equal((await t.settings.status()).enabled,false)
  assert.deepEqual(Object.values(t.store.local.tideUsageDecisionsV2.entries),['off','off'])
})
test('Late inline choice cannot override a newer settings change, a new session, or switching accounts',async()=>{
  const t=fixture()
  await t.room.bind(user,ticket)
  const {offer}=await t.room.offer(42,8)
  await t.settings.set(42,8,false)
  assert.equal((await t.room.answer(42,8,offer,true)).available,false)
  assert.equal((await t.settings.status(42,8)).enabled,false)
  const token='c'.repeat(43),other={me:{id:43,status:'active'},roomId:9}
  await t.storage.session.set({[sessionKey]:token})
  await t.room.bind(other,token)
  const pending=await t.room.offer(43,9)
  assert.ok(pending.offer)
  await t.storage.session.remove(sessionKey)
  assert.equal((await t.room.answer(43,9,pending.offer,true)).available,false)
  await t.storage.session.set({[sessionKey]:ticket})
  await t.room.bind(user,ticket)
  assert.equal((await t.room.answer(42,8,pending.offer,true)).available,false)
  assert.equal((await t.settings.status(42,8)).enabled,false)
})
