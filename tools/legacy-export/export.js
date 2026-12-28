// Local export only for v2.8.1. Schema and projection based on settings-backup.js.
(()=>{
  'use strict'
  const format='wallet-tracker-pin/settings',version=1,maxBytes=4*1024*1024
  const tabs=['rules','signals','watch','compose','circle']
  const tones=['ding','twin','chime','drop','wood','coin','marimba','glass','sweep','radar','harp','bubble','tick','alert']
  const fields=['rules','resonanceOptions','resonanceLayout',
    'pveWallets','callCfg','theme','volume','wtpLanguage','tideTabs']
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
  // Project supported fields only and check them against the release importer.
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
    general:value=>shape(value,{theme:oneOf(['auto','light','dark']),volume:range(0,1),wtpLanguage:oneOf(['auto','zh-CN','en']),
      tideTabs:v=>{requireValue(v?.length===tabs.length);return list(oneOf(tabs),tabs.length)(v)}})
  }
  function validate(b){
    const safe=shape(b,{format:oneOf([format]),version:oneOf([version]),createdAt:range(1,8640000000000000,true),
      sections:v=>shape(v,sections,true)})
    fits(JSON.stringify(safe,null,2))
    return safe
  }
  async function capture(){
    const raw=await chrome.storage.local.get(fields)
    requireValue(Object.keys(raw).length>0)
    const rules=raw.rules??GP.defaults().rules
    const pveWallets=raw.pveWallets??[]
    requireValue(Array.isArray(rules)&&Array.isArray(pveWallets))
    const c=raw.callCfg
    const order=Array.isArray(raw.tideTabs)?raw.tideTabs.filter(k=>tabs.includes(k)):[]
    const data={
      rules:{rules:rules.map((r,i)=>project({...GP.newRule(i),...r},ruleFields))},
      resonance:{resonanceOptions:GP.options(raw.resonanceOptions),resonanceLayout:GP.panelLayout(raw.resonanceLayout),
        resonancePopped:false},
      watch:{pvePopped:false,pveWallets:pveWallets.map(w=>({
        net:w.net,address:w.address,filter:w.filter!==false,hiddenTokens:w.hiddenTokens??[],picks:w.picks??null
      }))},
      callout:{auto:c?!!c.auto:true,picture:c?!!c.picture:true,seconds:c?.seconds??15},
      general:{theme:raw.theme??'auto',volume:raw.volume??0.7,wtpLanguage:raw.wtpLanguage??'auto',
        tideTabs:[...new Set([...order,...tabs])]}
    }
    return validate({format,version,createdAt:Date.now(),sections:data})
  }
  const byId=id=>document.getElementById(id)
  const btn=byId('export')
  const runtime=globalThis.chrome?.runtime
  const manifest=runtime?.getManifest?.()
  const ready=location.protocol==='chrome-extension:' && location.hostname===runtime?.id &&
    manifest?.version==='2.8.1' && !manifest?.key && manifest?.background?.service_worker==='callout-entry.js' &&
    typeof GP!=='undefined' && typeof Pv!=='undefined' && !!chrome.storage?.local
  let en=!navigator.language.toLowerCase().startsWith('zh')
  let message=ready?'idle':'wrong'
  const messages={
    idle:['',''],
    wrong:['请把 legacy-export 放在旧版 manifest.json 旁，从 v2.8.1 原扩展地址打开。','Place legacy-export next to the original manifest.json and open the v2.8.1 extension URL.'],
    saved:['已请求下载，请检查浏览器下载记录。','Check your browser downloads to confirm the file was saved.'],
    failed:['没有可用配置，或设置内容超出新版支持范围。请保留旧版并手动记录设置。','No settings were found or the values are incompatible. Keep the old version and note your settings manually.']
  }
  function render(){
    byId('zh').hidden=en
    byId('en').hidden=!en
    byId('lang').hidden=false
    byId('lang').textContent=en?'简体中文':'English'
    document.documentElement.lang=en?'en':'zh-CN'
    byId('title').textContent=en?'Export v2.8.1 settings':'导出旧版设置'
    btn.textContent=en?'Export JSON':'导出 JSON'
    byId('status').textContent=messages[message][en?1:0]
  }
  render()
  byId('lang').onclick=()=>{en=!en;render()}
  if(!ready)return
  btn.disabled=false
  btn.onclick=async()=>{
    btn.disabled=true
    try{
      const backup=await capture()
      const url=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}))
      const save=document.createElement('a')
      save.href=url
      save.download='maoning-v2.8.1-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json'
      setTimeout(()=>URL.revokeObjectURL(url),30000)
      save.click()
      message='saved'
    }catch{message='failed'}
    finally{render();btn.disabled=false}
  }
})()
