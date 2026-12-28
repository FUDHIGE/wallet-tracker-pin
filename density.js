// One local preference for extension documents and our isolated content scripts.
// Never set an attribute on a third-party document or scale the trading page.
(() => {
  'use strict'
  if(globalThis.WtpDensity)return
  const key='displayDensity',modes=['auto','compact','comfort','large']
  const own=location.protocol==='chrome-extension:'
  const platform=globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || ''
  const windows=/^Win(?:dows|32|64|CE|$)/i.test(platform)
  const automatic=windows?'comfort':'compact'
  const listeners=new Set()
  const local=globalThis.chrome?.storage?.local
  let mode='auto',effective,revision=0
  let select,label,summary
  function copy(){
    if(!select)return
    const en=globalThis.WtpLang?.en
    const names=en?['Automatic','Compact','Comfortable','Large']:['自动适配','紧凑','舒适','大字']
    label.textContent=en?'Display density':'显示密度'
    for(const [i,node] of Array.from(select.options).entries())node.textContent=names[i]
    select.setAttribute('aria-label',label.textContent)
    select.value=mode
    summary.hidden=mode!=='auto'
    summary.textContent=mode==='auto'?(en?'Using ':'当前为')+names[modes.indexOf(effective)]:''
  }
  function apply(next){
    mode=modes.includes(next)?next:'auto'
    const value=mode==='auto'?automatic:mode
    const changed=effective!==value
    effective=value
    if(own)document.documentElement.dataset.density=value
    copy()
    if(changed)for(const fn of listeners){
      try{fn(value)}catch(e){console.warn('Display density',e)}
    }
  }
  function listen(fn){
    listeners.add(fn)
    fn(effective)
    return ()=>listeners.delete(fn)
  }
  apply('auto')
  globalThis.chrome?.storage?.onChanged?.addListener((changes,area)=>{
    if(area!=='local'||!changes[key])return
    revision++
    apply(changes[key].newValue)
  })
  async function init(){
    const stamp=revision
    if(!local)return
    try{
      const v=await local.get(key)
      if(stamp===revision)apply(v[key])
    }catch{} // A tab with an invalidated context keeps its existing layout.
  }
  globalThis.WtpDensity=Object.freeze({current:()=>effective,mode:()=>mode,windows,listen,ready:init()})
  function bind(){
    select=document.getElementById('displayDensity')
    if(!select)return
    label=document.getElementById('densityLabel')
    summary=document.getElementById('densityStatus')
    copy()
    globalThis.WtpLang?.listen(copy)
    select.addEventListener('change',async()=>{
      const next=select.value,prev=mode,stamp=++revision
      if(!modes.includes(next))return copy()
      apply(next)
      try{await local.set({[key]:next})}
      catch{
        if(stamp!==revision)return
        apply(prev)
        summary.hidden=false
        summary.textContent=globalThis.WtpLang?.en?'Could not save. Try again.':'保存失败，请重试'
      }
    })
  }
  if(own){
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true})
    else bind()
  }
})()
