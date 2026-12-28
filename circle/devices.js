'use strict'
// Account-only dialog. Passwords and the one-time recovery code never enter
// drafts, storage, URLs, logs or parent-frame messages.
;(()=>{
  let panel=null
  function close(){
    const p=panel
    if(!p)return
    panel=null
    clearTimeout(p.expire)
    p.root.replaceChildren()
    p.root.close()
    p.root.remove()
  }
  const date=value=>value?new Date(value).toLocaleString('zh-CN',{
    month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false
  }):'升级前登录'
  const button=(action,title,cls='link',attrs='')=>
    '<button type="button" data-device="'+esc(action)+'" class="'+cls+'" '+attrs+'>'+title+'</button>'
  const field=(id,title,auto='new-password',max=128)=>
    '<label class="dv-field">'+title+'<input type="password" required autocomplete="'+auto+
    '" id="dv-'+id+'" maxlength="'+max+'" autocapitalize="off" spellcheck="false"></label>'
  function show(options){
    close()
    const root=document.createElement('dialog')
    root.className='dv-modal'
    root.setAttribute('aria-labelledby','dv-title')
    document.body.append(root)
    const p=panel={root,busy:false,expire:0,info:null,task:'',...options}
    const alive=()=>panel===p
    const get=selector=>root.querySelector(selector)
    const status=(msg,bad=false)=>{
      if(!alive())return
      const el=get('.dv-status')
      el.textContent=msg
      el.classList.toggle('red',bad)
    }
    function paint(task,title,html,footer=''){
      if(!alive())return
      clearTimeout(p.expire)
      p.task=task
      root.innerHTML='<div class="dv-header between"><strong id="dv-title">'+title+'</strong>'+
        button('close',I('X',16),'icon','aria-label="关闭" title="关闭"')+'</div>'+
        '<form method="dialog" autocomplete="off"><div class="dv-body">'+html+'</div>'+
        '<div class="dv-status" role="status" aria-live="polite"></div>'+footer+'</form>'
      if(!root.open)root.showModal()
      get('.dv-body').scrollTop=0
    }
    const confirm=(action,title,cancel='list')=>'<div class="dv-footer">'+button(cancel,'取消','btn')+
        '<button class="'+(action==='revoke'||action==='cancel'?'btn red':'primary')+'" type="submit">'+title+'</button></div>'
    function list(info){
      if(!alive())return
      p.info=info
      const {devices,recovery}=info
      const items=devices.map(d=>{
        const source=d.source==='extension'?'Chrome 插件':d.source==='web'?'本机网页':'旧版登录'
        const method=d.method==='x'?' · X':d.method==='password'?' · 密码':''
        const tag='#'+d.id.slice(-4).toUpperCase()
        const time=d.createdAt?date(d.createdAt)+' 登录':'升级前登录'
        return '<div class="dv-device between"><div class="grow"><b>'+source+method+'</b>'+
          (d.current?' <span class="badge">当前</span>':' <span class="small">'+esc(tag)+'</span>')+
          '<small>'+time+'</small><small>'+date(d.expiresAt)+' 到期</small></div>'+
          button('one:'+d.id,'退出','link','aria-label="'+(d.current?'退出当前设备':'退出 '+source+' '+tag+' '+time)+'"')+'</div>'
      }).join('')
      paint('list','登录设备与恢复码',
        '<div class="dv-card"><div class="between"><b>一次性恢复码</b><span class="small '+(recovery?'green':'mut')+'">'+
        (recovery?'已生成':'未设置')+'</span></div><p>'+
        (recovery?date(recovery.issuedAt)+' 生成。原码仅在生成时显示。':'提前生成并妥善保管。忘记密码或无法登录 X 时可用它找回账号。')+
        '</p><div class="row wrap">'+button('issue',recovery?'更换恢复码':'生成恢复码','sub grow')+
        (recovery?button('cancel','作废','btn'):'')+'</div></div>'+
        '<div class="between dv-list-head"><b>有效登录 · '+devices.length+'</b>'+button('refresh','刷新')+'</div>'+
        '<small>按登录记录区分，同一浏览器配置的多个窗口共用一次登录。</small>'+items+
        '<div class="dv-out">'+(devices.length>1?button('others','退出其他设备','btn full'):'')+
        button('all','退出全部设备','link red full')+'</div>')
    }
    async function refresh(){
      list(await api('/api/devices'))
    }
    function manage(action){
      const issue=action==='issue',replacing=!!p.info.recovery
      const label=issue?(replacing?'更换恢复码':'生成恢复码'):'作废恢复码'
      const question=issue?'持有恢复码的人可以重设你的密码并进入原账号。请保存在个人密码管理器里，勿发给群主或其他人。':'作废后无法再用原码找回账号。'
      const needsPassword=!p.info.recent
      if(needsPassword&&!p.info.password){
        paint('reauth','需重新登录','<p>为保护账号，请先退出并用已绑定的 X 账号重新登录，10 分钟内回到此处'+label+'。</p>'+
          '<p>请先确认 X 账号可用。若当前无法登录 X，请保留本次登录。</p>'+button('list','返回','btn full'))
        return
      }
      paint(action,label,'<p>'+question+'</p>'+
        (issue&&replacing?'<p class="gold">更换后，原码立即失效。</p>':'')+
        (needsPassword?field('verify','输入本人登录密码以继续','current-password',256)+
          '<small>也可重新登录后在 10 分钟内操作。</small>':''),
        confirm(action,'确认'+label.slice(0,2)))
    }
    function issued(info){
      if(!alive())return
      const {code,...remaining}=info
      p.info=remaining
      paint('code','请保存恢复码','<p>仅显示这一次，90 秒后或离开页面将隐藏。使用后立即失效。</p>'+
        '<div class="dv-secret" tabindex="0"></div><p class="gold">请私下保管，不要发送给任何人。</p>'+
        button('copy','复制恢复码','sub full'),'<div class="dv-footer">'+button('list','已保存','primary grow')+'</div>')
      get('.dv-secret').textContent=code
      p.expire=setTimeout(()=>{if(alive())list(p.info)},90000)
    }
    function revoke(action,id){
      const record=p.info.devices.find(d=>d.id===id)
      if(action==='one'&&!record)return
      p.scope=action;p.target=id
      const text=action==='all'?'全部设备（包括当前设备）':action==='others'?'除当前登录外的所有设备':
        record.current?'当前设备':(record.createdAt?date(record.createdAt)+' 登录的设备':'这条旧版登录')+' #'+record.id.slice(-4).toUpperCase()+' '
      paint('revoke','确认退出？','<p>'+text+'将需要重新登录。群组、账号和历史消息会保留。</p>'+
        '<p>离线设备重新连接后才会收到退出通知。此操作不会远程抹去本地文件。</p>',confirm('revoke','确认退出'))
    }
    function recover(){
      paint('recover','用恢复码找回账号','<p>请输入此前在「登录设备与恢复码」中保存的恢复码。没有恢复码时，请尝试原密码或已绑定的 X 账号。</p>'+
        field('code','一次性恢复码','off',47)+field('new','新密码 · 8–128 个字符')+field('again','确认新密码')+
        '<p>重设后恢复码失效，所有设备退出。原群组、权限、X 绑定、钱包和聊天记录保留。</p>',
        confirm('recover','重设密码','close'))
    }
    async function submit(){
      const task=p.task
      if(task==='issue'||task==='cancel'){
        const el=get('#dv-verify')
        const result=await api('/api/devices/'+task,{revision:p.info.recovery?.id??null,...(el?{password:el.value}:{})})
        if(task==='issue')issued(result)
        else {list(result);status('恢复码已作废')}
      }else if(task==='revoke'){
        const result=await api('/api/devices/revoke',{scope:p.scope,id:p.target})
        if(!alive())return
        if(result.signedOut){close();await p.onChange()}
        else {list(result);status('已退出所选登录')}
      }else if(task==='recover'){
        const password=get('#dv-new').value
        if(password!==get('#dv-again').value)return status('两次输入的密码不一致',true)
        if(!password.trim()||[...password].length<8)return status('请设置至少 8 个字符的密码',true)
        const code=get('#dv-code').value.trim().toUpperCase()
        if(!/^MN(?:-[A-F0-9]{8}){5}$/.test(code))return status('请粘贴以 MN- 开头的完整恢复码',true)
        const data=await api('/api/recover',{code,password})
        if(!alive())return
        p.username=data.username
        paint('done','密码已重设','<p>请私下保存以下登录名，配合新密码登录。登录后请生成新的恢复码。</p>'+
          '<div class="dv-secret" tabindex="0"></div>'+button('copy','复制登录名','sub full'),
          '<div class="dv-footer">'+button('login','返回登录','primary grow')+'</div>')
        get('.dv-secret').textContent=data.username
      }
    }
    async function choose(action,id){
      if(action==='list')return list(p.info)
      if(action==='refresh')return refresh()
      if(action==='issue'||action==='cancel')return manage(action)
      if(['all','others','one'].includes(action))return revoke(action,id)
      if(action==='login'){close();return p.finished(p.username)}
      if(action==='copy'){
        const el=get('.dv-secret')
        try{await navigator.clipboard.writeText(el.textContent);status('已复制，请妥善保管')}
        catch{
          if(!alive())return
          const selection=getSelection()
          selection?.selectAllChildren(el)
          status('已选中，请手动复制')
        }
      }
    }
    async function run(fn){
      if(p.busy||!alive())return
      p.busy=true
      const form=get('form')
      form.inert=true
      status('')
      try{await fn()}
      catch(e){
        if(!alive())return
        if(e.status===401){close();return sync()}
        if(e.status===409||e.status===403){
          if(p.task==='issue'||p.task==='cancel'){
            if(e.status===409)await refresh().catch(()=>list(p.info))
            else if(!get('#dv-verify'))list({...p.info,recent:false})
            else get('#dv-verify').value=''
          }
        }
        status(e.message||'操作失败，请稍后重试',true)
      }finally{
        p.busy=false
        form.inert=false
      }
    }
    root.addEventListener('cancel',e=>{e.preventDefault();close()})
    root.addEventListener('keydown',e=>e.stopPropagation())
    root.addEventListener('click',e=>{
      e.stopPropagation()
      const control=e.target.closest('[data-device]')
      if(!control)return
      const [op,id]=control.dataset.device.split(':')
      if(op==='close')close()
      else run(()=>choose(op,id))
    })
    root.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();run(submit)})
    if(p.finished)recover()
    else{
      paint('loading','登录设备与恢复码','<p>正在读取登录记录…</p>'+button('refresh','刷新','btn full'))
      run(refresh)
    }
  }
  window.addEventListener('pagehide',close)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)close()})
  window.addEventListener('message',e=>{
    if(insidePanel&&e.source===parent&&e.origin===location.origin&&e.data?.circle==='context'&&!e.data.visible)close()
  })
  window.deviceManager={open:show,recover:finished=>show({finished}),close}
})()
