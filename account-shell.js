// Before account validation only the login frame and privacy information run.
;(()=>{
 'use strict'
 const {runtime,storage}=chrome,key='https://inn.gmgnclan.org|circleSessionV1',root=document.documentElement
 const host=document.createElement('div'),ui=host.attachShadow({mode:'closed'})
 host.id='mnLogin'
 let frame,started=false,checking=false,lang,light=false,timer,refreshing=false
 const trans=(zh,en)=>lang?en:zh
 const ctx=()=>frame?.contentWindow?.postMessage({circle:'context',visible:true,light,status:'waiting',pageChain:'',context:null},location.origin)
 function draw(){
   root.dataset.theme=light?'light':'dark'
   host.dataset.light=light?'yes':'no'
   const text=trans('猫宁古耐','Morning Goodnight')
   if(!ui.querySelector('header'))return
   ui.querySelector('strong').textContent=text
   ui.querySelector('button.lang').textContent=lang?'中文':'EN'
   const theme=ui.querySelector('button.mode')
   theme.textContent=light?'☾':'☼'
   theme.title=trans('切换明暗主题','Toggle theme')
   ui.querySelector('footer a').href=runtime.getURL('privacy.html')+(lang?'#en':'#zh')
   ui.querySelector('footer a').textContent=trans('隐私政策与使用说明','Privacy & data use')
   ui.querySelector('footer span').textContent='V'+runtime.getManifest().version_name
   ctx()
 }
 function show(){
   if(started||frame)return
   ui.innerHTML='<style>:host{all:initial;position:fixed!important;inset:0!important;display:grid!important;place-items:center;z-index:2147483647;background:#09110f;--a:#64dfb5;--bg:#0f1816;--line:#2c3b37;--ink:#edf6f2;--mut:#a1b5ae;font:14px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}:host([data-light=yes]){background:#e5eee9;--a:#08794e;--bg:#fbfdfc;--ink:#182e25;--mut:#4e695f;--line:#d6e3db}article{display:flex;flex-direction:column;width:100%;height:100%;color:var(--ink);background:var(--bg);overflow:hidden}header,footer{display:flex;align-items:center;padding:11px 15px;gap:9px;border-bottom:1px solid var(--line)}header img{width:34px}strong{font-size:16px;flex:1}button{border:none;border-radius:9px;background:none;color:var(--ink);padding:5px;min-width:28px;font-weight:600;cursor:pointer}button.mode{font-size:21px;line-height:1}button:hover,a:hover{color:var(--a)}iframe{width:100%;border:0;flex:1;min-height:0}footer{font-size:12px;justify-content:space-between;border-top:1px solid var(--line);border-bottom:0;color:var(--mut)}a{color:var(--a);text-decoration:none}#retry{color:var(--ink);font-size:13px}#retry:empty{display:none}@media(min-width:540px){article{width:413px;max-height:750px;border-radius:16px;border:1px solid var(--line)}}</style><article><header><img alt=""><strong></strong><button class="lang"></button><button class="mode"></button></header><button id="retry"></button><iframe title="X · 登录"></iframe><footer><a target="_blank" rel="noopener noreferrer"></a><span></span></footer></article>'
   ui.querySelector('img').src=runtime.getURL('logo.png')
   ui.querySelector('.mode').onclick=()=>{light=!light;draw();void storage.local.set({theme:light?'light':'dark'})}
   ui.querySelector('.lang').onclick=()=>{lang=!lang;draw();void storage.local.set({wtpLanguage:lang?'en':'zh-CN'})}
   ui.querySelector('#retry').onclick=()=>location.reload()
   frame=ui.querySelector('iframe')
   frame.onload=ctx
   frame.src=runtime.getURL('circle/index.html?global=1')
   document.body.append(host)
   draw()
 }
 const request=(refresh=false)=>runtime.sendMessage({accountCheckV1:true,refresh})
 function reset(){
   if(refreshing)return
   refreshing=true
   root.classList.add('mnLocked')
   location.reload()
 }
 async function start(access){
   if(started||refreshing)return
   started=true
   const snapshot=await storage.session.get([key,'mnAccessV1'])
   if(!snapshot[key]||snapshot.mnAccessV1?.proof!==access.proof)return reset()
   clearTimeout(timer)
   frame=null;host.remove()
   const scripts=Array.from(document.querySelectorAll('script[data-tool-src]'))
   root.classList.remove('mnLocked')
   const running=scripts.map(node=>new Promise((resolve,reject)=>{
     const script=document.createElement('script')
     script.async=false;script.onload=resolve;script.onerror=reject
     script.src=node.dataset.toolSrc
     node.replaceWith(script)
   }))
   try{await Promise.all(running)}catch{
     root.classList.add('mnLocked')
     const button=document.createElement('button');button.id='mnLogin'
     button.textContent=trans('加载失败，点击重试','Reload to retry')
     button.onclick=reset;document.body.append(button)
   }
 }
 storage.onChanged.addListener((changes,area)=>{
   if(area==='session'&&started&&(changes[key]||changes.mnAccessV1&&!changes.mnAccessV1.newValue))return reset()
   if(!started&&area==='local'&&(changes.theme||changes.wtpLanguage))void settings()
 })
 async function settings(){
   const pref=await storage.local.get(['wtpLanguage','theme'])
   light=pref.theme==='light'||pref.theme!=='dark'&&matchMedia('(prefers-color-scheme: light)').matches
   lang=pref.wtpLanguage==='en'||pref.wtpLanguage!=='zh-CN'&&!/^zh/i.test(chrome.i18n.getUILanguage())
   if(!started)draw()
 }
 window.addEventListener('message',async e=>{
   if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin)return
   if(e.data?.circle==='ready')return ctx()
   if(e.data?.circle!=='global-ready'||started||checking)return
   checking=true
   try{
     const state=await request(true)
     if(state?.ok&&state.proof===e.data.proof)return await start(state)
   }catch{}finally{checking=false}
   const retry=ui.querySelector('#retry')
   if(retry)retry.textContent=trans('暂时无法验证登录，点此重试','Unable to confirm sign-in. Retry')
 })
 // Chrome can keep the previous unpacked service worker after files are
 // replaced. A missing reply differs from both signed out and offline.
 function reloadNotice(){
   clearTimeout(timer)
   if(started||refreshing)return
   frame=null
   ui.innerHTML='<style>:host{all:initial;position:fixed;inset:0;display:grid;place-content:center;padding:24px;background:#0f1816;color:#edf6f2;font:14px/1.65 system-ui}:host([data-light=yes]){background:#f4f7f5;color:#173228}article{max-width:360px}b{font-size:17px}button{cursor:pointer;border:0;background:#68e2b9;color:#0b241c;font-weight:650;padding:12px 18px;border-radius:10px}</style><article><b></b><p></p><button type="button"></button></article>'
   host.dataset.light=light?'yes':'no'
   ui.querySelector('b').textContent=trans('请重新加载猫宁古耐','Reload Morning Goodnight')
   ui.querySelector('p').textContent=trans('后台尚未就绪。请先保存草稿和扫描结果，再加载新版并重新打开侧栏。','The worker is not ready. Save any drafts and scan results, reload the extension, then reopen the side panel.')
   const button=ui.querySelector('button')
   button.textContent=trans('加载新版','Reload extension')
   button.onclick=e=>{
     if(!e.isTrusted||button.disabled)return
     button.disabled=true
     setTimeout(()=>{button.disabled=false;ui.querySelector('p').textContent=trans('请在 Chrome 扩展程序页重新加载本插件。','Reload this extension from the Chrome extensions page.')},4500)
     try{runtime.reload()}catch{}
   }
   if(!host.isConnected)document.body.append(host)
 }
 async function boot(){
   await settings()
   if(chrome.extension.inIncognitoContext){
     ui.textContent=trans('请在普通 Chrome 窗口登录','Use a regular Chrome window to sign in')
     document.body.append(host);return
   }
   timer=setTimeout(()=>{if(!started)show()},1800)
   let status
   try{status=await request()}catch{}
   if(typeof status?.ok!=='boolean')return reloadNotice()
   if(status.ok)return start(status)
   show()
 }
 boot().catch(show)
})()
