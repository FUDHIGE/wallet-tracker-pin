'use strict'
// An unpacked popup can be newer than the Chrome runtime and its registered scripts.
// Only the runtime supplies the footer. The on-disk file is a separate local check.
;(()=>{
  const runtime=chrome.runtime, active=runtime.getManifest()
  const notice=document.getElementById('buildNotice'), action=document.getElementById('buildLoad')
  const footer=document.getElementById('buildVersion')
  const parts=v=>typeof v==='string'&&/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){0,3}$/.test(v)
    &&v.split('.').every(n=>Number(n)<=65535)?v.split('.').map(Number):null
  function label(m){
    const name=m.version_name
    if(typeof name==='string'&&/^\d+\.\d+\.\d+$/.test(name)&&parts(m.version)&&m.version.startsWith(name+'.'))return name
    return typeof name==='string'&&/^\d+\.\d+\.\d+ beta\.\d+$/.test(name)&&name.replace(' beta.','.')===m.version
      ?name:m.version
  }
  function newer(file){
    const a=parts(active.version), b=parts(file.version)
    if(!a||!b)return false
    for(let i=0;i<4;i++){
      const diff=(b[i]||0)-(a[i]||0)
      if(diff)return diff>0
    }
    return false
  }
  const en=()=>globalThis.WtpLang?.en
  let target=null,failed=false,loading=false,serial=0,last=-Infinity
  footer.textContent='V'+label(active)
  function draw(){
    const show=target&&target.version!==active.version
    notice.hidden=!show&&!failed
    action.hidden=!show||failed||!newer(target)
    action.disabled=loading
    if(notice.hidden)return
    document.getElementById('buildTarget').textContent=failed
      ?(en()?'Check the extension in Chrome':'请在 Chrome 扩展管理中核对版本')
      :(en()?'Local files · ':'本地文件 · ')+label(target)
    document.getElementById('buildRunning').textContent=(en()?'Running · ':'正在运行 · ')+label(active)
    action.textContent=en()?'Load update':'加载新版'
    action.title=en()?'Save your drafts. Reopen the panel after loading.':'请先保存草稿，加载后重新打开侧栏'
  }
  async function read(){
    const res=await fetch(runtime.getURL('manifest.json'),{cache:'no-store',redirect:'error'})
    if(!res.ok)throw Error('manifest')
    const file=await res.json()
    if(file.manifest_version!==active.manifest_version||!parts(file.version))throw Error('version')
    return file
  }
  async function check(){
    if(loading||document.hidden||performance.now()-last<800)return
    last=performance.now()
    const id=++serial
    try{
      const file=await read()
      if(id!==serial)return
      target=file;failed=false
    }catch{
      if(id!==serial)return
      target=null;failed=true
    }
    draw()
  }
  // Never interrupt chat or monitoring in response to a timer, remote signal or file change.
  action.addEventListener('click',async e=>{
    if(!e.isTrusted||loading||action.hidden||notice.hidden||!target||!newer(target))return
    loading=true;action.disabled=true;serial++
    try{
      const file=await read()
      if(file.version!==target.version||!newer(file)){
        target=file;loading=false;action.disabled=false;draw();return
      }
      runtime.reload()
      // A successful reload tears down this document. If it survives, do not loop.
      setTimeout(()=>{failed=true;loading=false;draw()},4500)
    }catch{failed=true;loading=false;draw()}
  })
  globalThis.WtpLang?.listen(draw)
  window.addEventListener('focus',check)
  document.addEventListener('visibilitychange',check)
  new MutationObserver(check).observe(document.getElementById('preferences'),{attributes:true,attributeFilter:['hidden']})
  check()
})()
