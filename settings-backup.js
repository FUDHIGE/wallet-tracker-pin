// Shared by the extension's settings page and its worker. File data never supplies
// storage keys. Each supported field is projected and validated on both sides.
(()=>{
  'use strict'
  const format='wallet-tracker-pin/settings',version=1,maxBytes=4*1024*1024
  const tabs=['rules','signals','watch','compose','circle','chainTools','hotSearch']
  const tones=['ding','twin','chime','drop','wood','coin','marimba','glass','sweep','radar','harp','bubble','tick','alert']
  const fields=['rules','resonanceOptions','resonanceLayout','resonancePopped',
    'pveWallets','pvePopped','callCfg','theme','volume','wtpLanguage','displayDensity','tideTabs']
  function requireValue(valid,message='备份格式或设置内容无效'){
    if(!valid)throw Error(message)
  }
  function fits(text){
    requireValue(typeof text==='string'&&text.length<=maxBytes&&new TextEncoder().encode(text).length<=maxBytes,
      '备份文件不能超过 4 MB')
  }
  const checked=test=>v=>{requireValue(test(v));return v}
  const bool=checked(v=>typeof v==='boolean')
  const oneOf=choices=>checked(v=>choices.includes(v))
  const range=(a,b,integer=false)=>checked(v=>Number.isFinite(v)&&v>=a&&v<=b&&(!integer||Number.isInteger(v)))
  const text=(limit,lines=false)=>checked(v=>typeof v==='string'&&v.length<=limit&&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)&&(lines||!/[\r\n\t]/.test(v)))
  const list=(item,max,id=x=>x)=>a=>{
    requireValue(Array.isArray(a)&&a.length<=max)
    const result=Array.from(a,x=>item(x))
    requireValue(new Set(result.map(id)).size===result.length)
    return result
  }
  // On export ignore unrelated stored keys. On import reject even a single
  // unknown key, including nested properties and unexpected secret fields.
  function shape(value,schema,subset=false){
    requireValue(value&&typeof value==='object'&&!Array.isArray(value))
    const keys=Object.keys(value)
    requireValue(keys.length>0&&(subset||keys.length===Object.keys(schema).length))
    const out={}
    for(const key of keys){
      requireValue(Object.hasOwn(schema,key))
      out[key]=schema[key](value[key])
    }
    return out
  }
  const record=schema=>value=>shape(value,schema)
  const project=(value,schema)=>Object.fromEntries(Object.keys(schema).map(k=>[k,value[k]]))
  const ruleFields={
    id:checked(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x)),
    on:bool,src:oneOf(['gmgn','custom']),gid:text(180),gname:text(260),chain:oneOf(['','sol','evm','tron','multi']),
    label:text(512),list:text(maxBytes,true),color:checked(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)),
    sides:oneOf(['buy','sell','both']),minUsd:range(0,Number.MAX_SAFE_INTEGER),
    row:oneOf(['tint','dim','none']),pin:bool,pinSec:range(1,60),popup:oneOf(['bar','toast','none']),
    sound:oneOf([...tones,'none']),notify:bool
  }
  const options=record({
    windowSec:range(1,3600,true),threshold:range(2,50000,true),minUsd:range(0,1e12),
    holdSec:range(0,3600,true),showClosed:bool,groups:v=>v===null?null:list(text(180),50000)(v),
    audio:bool,tone:oneOf(tones),more:bool,exit:bool
  })
  function layout(value){
    const result=shape(value,{width:range(300,760,true),columns:oneOf([0,1,2])})
    requireValue(result.columns!==2||result.width>=420)
    return result
  }
  function tabOrder(value){
    const order=list(oneOf(tabs),tabs.length)(value)
    // Earlier v1 backups contain all five original tabs, in the user's order.
    if(!order.includes('chainTools'))order.push('chainTools')
    if(!order.includes('hotSearch'))order.push('hotSearch')
    requireValue(order.length===tabs.length)
    return order
  }
  function wallet(value){
    const net=value?.net
    const address=checked(a=>typeof a==='string'&&a!==''&&Pv.addr(net,a)===a)
    return shape(value,{net:oneOf(Pv.chains),address,filter:bool,
      hiddenTokens:list(address,500),picks:v=>v===null?null:list(address,3)(v)})
  }
  const sections={
    rules:record({rules:list(record(ruleFields),2000,r=>r.id)}),
    resonance:record({resonanceOptions:options,resonanceLayout:layout,resonancePopped:bool}),
    watch:record({pveWallets:list(wallet,10000,w=>w.net+':'+w.address),pvePopped:bool}),
    callout:record({auto:bool,picture:bool,seconds:oneOf([10,15,30,60])}),
    general:value=>shape(value,{...(Object.hasOwn(value??{},'displayDensity')?{displayDensity:oneOf(['auto','compact','comfort','large'])}:{}),
      theme:oneOf(['auto','light','dark']),volume:range(0,1),wtpLanguage:oneOf(['auto','zh-CN','en']),
      tideTabs:tabOrder}),
    group:record({discussionOnly:bool})
  }
  function validate(b){
    const safe=shape(b,{format:oneOf([format]),version:oneOf([version]),createdAt:range(1,8640000000000000,true),
      sections:v=>shape(v,sections,true)})
    fits(JSON.stringify(safe,null,2))
    return safe
  }
  function parse(input){
    fits(input)
    let b
    try{b=JSON.parse(input.replace(/^\uFEFF/,''))}catch{throw Error('无法读取备份文件')}
    return validate(b)
  }
  function groupKey(){
    const k=document.querySelector('#circle iframe')?.contentWindow?.currentDiscussionPreferenceKey?.()
    return typeof k==='string'&&k.endsWith('.discussionOnly.v1')?k:''
  }
  async function capture(){
    const raw=await chrome.storage.local.get(fields)
    const rules=raw.rules??GP.defaults().rules
    const pveWallets=raw.pveWallets??[]
    requireValue(Array.isArray(rules)&&Array.isArray(pveWallets))
    const c=raw.callCfg
    const order=Array.isArray(raw.tideTabs)?raw.tideTabs.filter(k=>tabs.includes(k)):[]
    const data={
      rules:{rules:rules.map((r,i)=>project({...GP.newRule(i),...r},ruleFields))},
      resonance:{resonanceOptions:GP.options(raw.resonanceOptions),resonanceLayout:GP.panelLayout(raw.resonanceLayout),
        resonancePopped:raw.resonancePopped===true},
      watch:{pvePopped:raw.pvePopped===true,pveWallets:pveWallets.map(w=>({
        net:w.net,address:w.address,filter:w.filter!==false,hiddenTokens:w.hiddenTokens??[],picks:w.picks??null
      }))},
      callout:{auto:c?!!c.auto:true,picture:c?!!c.picture:true,seconds:c?.seconds??15},
      general:{...(raw.displayDensity!=null?{displayDensity:raw.displayDensity}:{}),theme:raw.theme??'auto',volume:raw.volume??0.7,wtpLanguage:raw.wtpLanguage??'auto',
        tideTabs:[...new Set([...order,...tabs])]}
    }
    const key=groupKey()
    if(key)data.group={discussionOnly:localStorage.getItem(key)==='1'}
    return validate({format,version,createdAt:Date.now(),sections:data})
  }
  // Only the worker may commit extension preferences. The worker serializes
  // this with Wallet Watch writes so a trade cannot overwrite a restored list.
  async function commit(envelope){
    const {rules,resonance,watch,callout,general,group}=validate(envelope).sections
    requireValue(!group)
    const read=[]
    if(watch)read.push('pveWallets')
    if(callout)read.push('callCfg')
    const local=chrome.storage.local
    const before=read.length?await local.get(read):{}
    const patch={...rules,...resonance,...general}
    if(general)patch.tideOrder18=true
    if(watch){
      const previous=new Map((before.pveWallets??[]).map(w=>[w.id,w]))
      patch.pveWallets=watch.pveWallets.map(w=>{
        const id=w.net+':'+w.address
        // Retain the local last trade only for the identical wallet/chain.
        return {...previous.get(id),...w,id}
      })
      patch.pvePopped=watch.pvePopped
    }
    if(callout)patch.callCfg={...before.callCfg,...callout}
    await local.set(patch)
    return patch.pveWallets
  }
  async function restore(input,selected,expectedGroupKey){
    const b=validate(input)
    requireValue(Array.isArray(selected)&&selected.length&&selected.every(k=>typeof k==='string'&&Object.hasOwn(b.sections,k)))
    const values={}
    for(const k of selected)if(k!=='group')values[k]=b.sections[k]
    const apply=async()=>{
      const key=selected.includes('group')?groupKey():''
      requireValue(!selected.includes('group')||key&&key===expectedGroupKey,'群组账号已变化，请重新确认')
      // The group preference lives in the extension origin's localStorage.
      // Save the old value so a rejected worker write can roll it back.
      const prev=key?localStorage.getItem(key):null
      const next=key&&b.sections.group.discussionOnly?'1':null
      function writeGroup(v){if(v===null)localStorage.removeItem(key);else localStorage.setItem(key,v)}
      if(key&&next!==prev)writeGroup(next)
      if(!Object.keys(values).length)return
      try{
        const reply=await chrome.runtime.sendMessage({pve:'restoreSettings',backup:{...b,sections:values}})
        requireValue(reply?.ok===true,'未能恢复配置，请检查本地存储空间并重试')
      }catch(e){
        if(key&&prev!==next&&localStorage.getItem(key)===next)writeGroup(prev)
        throw e
      }
    }
    return navigator.locks.request('wtp-settings-restore-v1',apply)
  }
  globalThis.WtpBackup=Object.freeze(typeof document==='undefined'?{commit}:{capture,groupKey,parse,restore,maxBytes})
})()
