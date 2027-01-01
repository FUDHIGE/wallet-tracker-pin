'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const {join}=require('node:path')
const manifest=require('../manifest.json')
const worker=readFileSync(join(__dirname,'..','account-worker.js'),'utf8')
const originalId='fibbihcnlliabnnfkgbgnnoembgkbemc'
const origin='https://inn.gmgnclan.org'

test('GitHub build keeps the unpacked extension ID used in v2.9.0',()=>{
  assert.ok(manifest.key,'GitHub builds require the existing public key')
  const digest=createHash('sha256').update(Buffer.from(manifest.key,'base64')).digest('hex')
  const id=[...digest.slice(0,32)].map(n=>'abcdefghijklmnop'[parseInt(n,16)]).join('')
  assert.equal(id,originalId)
})

// Everything stays in this VM. No browser profile, real session or network.
function fixture({bound=true,room=8,decided=true,legacy=false}={}){
  const state={[origin+'|circleSessionV1']:'m'.repeat(43)}
  const session={
    get:async key=>({[key]:state[key]}),
    set:async updates=>Object.assign(state,updates),
    remove:async key=>delete state[key]
  }
  let receive
  const calls=[],choices=[]
  const channel={addListener(){}}
  const chrome={
    storage:{session,onChanged:channel},
    tabs:{query:async()=>[]},
    alarms:{onAlarm:channel,clear:async()=>{},get:async()=>null,create:async()=>{}},
    runtime:{id:originalId,getURL:x=>'chrome-extension://'+originalId+'/'+x,
      onMessage:{addListener:fn=>{receive=fn}},onStartup:channel,onInstalled:channel}
  }
  const fetch=async (url,init)=>{
    calls.push({url:new URL(url),init})
    const profile={me:{id:41},roomId:room}
    if(legacy)profile.xLogin={handle:bound?'fixture':''}
    else Object.assign(profile,{platformLogin:true,xBound:bound})
    return Response.json(profile)
  }
  const WtpBindUsage=async input=>{choices.push(input);return {decided,enabled:false}}
  runInNewContext(worker,{chrome,fetch,WtpBindUsage,crypto,TextEncoder,AbortSignal})
  const check=(sender={})=>new Promise(resolve=>{
    const source={id:originalId,url:chrome.runtime.getURL('popup.html?side=1'),...sender}
    if(!receive({accountCheckV1:true},source,result=>resolve(structuredClone(result))))resolve(null)
  })
  return {calls,choices,check,state}
}

test('Existing X-bound group sessions retain their account and room after declining optional metrics',async()=>{
  for(const legacy of [false,true]){
    const t=fixture({legacy})
    assert.equal((await t.check()).ok,true)
    assert.equal(t.calls.length,legacy?2:1)
    for(const {url,init} of t.calls){
      assert.equal(url.origin+url.pathname,origin+'/api/me')
      assert.equal(url.searchParams.get('extensionId'),originalId)
      assert.equal(init.credentials,'omit')
      assert.equal(init.redirect,'error')
    }
    assert.equal(t.choices[0].uid,41)
    assert.equal(t.choices[0].room,8)
    assert.equal(t.state[origin+'|circleSessionV1'],'m'.repeat(43))
  }
})

test('X-bound accounts without a group can use tools, GMGN receives a Boolean only',async()=>{
  const t=fixture({room:0})
  const page={origin:'https://gmgn.ai',url:'https://gmgn.ai/follow',tab:{id:1},frameId:0}
  assert.deepEqual(await t.check(page),{ok:true})
  assert.equal(t.choices[0].room,0)
  assert.equal(await t.check({...page,frameId:2}),null)
  assert.equal(await t.check({...page,tab:{id:1,incognito:true}}),null)
})

test('Unbound accounts and unresolved privacy choices stay on the sign-in flow',async()=>{
  for(const options of [{bound:false},{decided:false}]){
    const t=fixture(options)
    assert.equal((await t.check()).ok,false)
    assert.equal(t.state.mnAccessV1,undefined)
  }
})
