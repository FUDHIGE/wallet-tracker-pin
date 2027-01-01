'use strict'
// Files stay on this device. A selected file is parsed once and only applied
// after reviewing the categories and confirming the replacement.
;(()=>{
  const root=$('backup'), api=globalThis.WtpBackup
  if(!api||!root)return
  const action=$('bkApply'),preview=$('bkPreview'),cancel=$('bkCancel'),rows=$('bkRows')
  const status=$('bkStatus'),pick=$('bkFile'),out=$('bkExport'),read=$('bkImport')
  const t=(zh,en)=>WtpLang.en?en:zh
  const labels={
    rules:['强提醒规则','Alert rules'],resonance:['共振面板','Resonance'],
    watch:['贴身盯防名单','Wallet Watch'],callout:['PUMP 喊单偏好','Pump preferences'],
    general:['外观、语言与声音','Appearance, language & sound'],group:['群组发言偏好','Group posting preference']
  }
  let file=null,scope='',selected=new Set(),confirmed=false,busy=false
  function report(message='',error=false){
    status.dataset.error=String(error)
    status.textContent=message
  }
  function clear(){
    file=null;scope='';confirmed=false;selected.clear()
    rows.replaceChildren();preview.hidden=true;pick.value=''
  }
  function details(key){
    const value=file.sections[key]
    switch(key){
      case 'rules':return t(value.rules.length+' 个提醒组',value.rules.length+' alert groups')
      case 'watch':{
        const count=new Set(value.pveWallets.map(w=>w.address)).size
        return t(count+' 个钱包',count+(count===1?' wallet':' wallets'))
      }
      case 'resonance':return t('监控条件、布局和浮窗','Monitoring criteria and layout')
      case 'callout':return t('浮窗时长、自动显示和附图','Popup timing, visibility and images')
      case 'general':return t('含标签顺序','Includes tab order')
      case 'group':return !scope?t('请先打开群组并登录，再导入','Open Groups and sign in before importing')
        :value.discussionOnly?t('当前账号在本群默认只讨论','Discussion only in the current group')
        :t('取消当前账号在本群的默认只讨论，可能触发自动核验','Turn off discussion-only in the current group. Automatic checks may resume.')
    }
  }
  function setButtons(){
    read.disabled=out.disabled=cancel.disabled=busy
    action.disabled=busy||!selected.size
    rows.querySelectorAll('input').forEach(b=>b.disabled=busy||confirmed||(b.value==='group'&&!scope))
    cancel.textContent=confirmed?t('返回修改','Go back'):t('取消','Cancel')
    action.textContent=confirmed?t('确认恢复','Confirm restore'):t('恢复所选','Restore selected')+' ('+selected.size+')'
    $('bkNotice').textContent=confirmed
      ?t('将替换勾选的本机配置，包括所选名单。建议先导出当前配置。','Selected settings and lists will be replaced. Export your current settings first.')
      :t('只替换勾选项。未选项和群组数据保持原样。','Only checked items will be replaced. Group data will stay as it is.')
  }
  function renderPreview(){
    if(!file)return
    $('bkHeading').textContent=confirmed?t('确认替换本机配置','Confirm replacement'):t('选择要恢复的项目','Choose what to restore')
    $('bkDate').textContent=t('备份时间 ','Backed up ')+new Date(file.createdAt).toLocaleString(WtpLang.locale)
    rows.replaceChildren()
    for(const key of Object.keys(labels)){
      if(!Object.hasOwn(file.sections,key)||confirmed&&!selected.has(key))continue
      const row=document.createElement('label'),box=document.createElement('input')
      const body=document.createElement('span'),note=document.createElement('small')
      box.type='checkbox';box.value=key;box.checked=selected.has(key)
      box.onchange=()=>{if(box.checked)selected.add(key);else selected.delete(key);setButtons()}
      body.textContent=t(...labels[key]);note.textContent=details(key);body.append(note)
      row.append(box,body);rows.append(row)
    }
    preview.hidden=false
    setButtons()
  }
  function copy(){
    $('backupEntry').textContent=$('backupTitle').textContent=t('配置备份与恢复','Backup & restore')
    out.querySelector('strong').textContent=t('导出本机配置','Export settings')
    out.querySelector('small').textContent=t('保存为 JSON 文件，方便换机或重装','Save a JSON file for a new device or reinstall')
    read.querySelector('strong').textContent=t('从文件恢复','Restore from file')
    read.querySelector('small').textContent=t('先预览，再选择要恢复的项目','Preview and choose what to restore')
    const [title,contents,group,warning]=$('bkAbout').children
    title.textContent=t('备份范围','What’s included')
    contents.textContent=t('强提醒、共振、贴身盯防名单、喊单偏好，以及语言、外观和声音。','Alerts, resonance settings, watched wallets, Pump preferences, language, appearance and sound.')
    group.textContent=t('要备份「默认只讨论」，请先在本侧栏打开并登录群组。恢复时可单独勾选此项。','To include your discussion-only preference, open Groups and sign in here first. Restoring this preference is optional.')
    warning.textContent=t('文件可能含钱包地址和备注，请妥善保管。不会导出密钥、登录凭证、聊天记录或草稿。','Keep this file private. It may contain wallet addresses and notes. Keys, login credentials, messages and drafts are excluded.')
    renderPreview()
  }
  // Finish the rules editor's delayed write before taking or applying a snapshot.
  async function flush(){
    if(!saveT||!S)return
    clearTimeout(saveT);saveT=0
    await new Promise((resolve,reject)=>GP.save(S,()=>chrome.runtime.lastError?reject(Error('save')):resolve()))
  }
  async function lock(run){
    if(busy)return
    busy=true;report();setButtons()
    try{await run()}finally{busy=false;setButtons()}
  }
  out.onclick=()=>lock(async()=>{
    try{
      await flush()
      const snapshot=await api.capture()
      const blob=new Blob([JSON.stringify(snapshot)],{type:'application/json'})
      if(blob.size>api.maxBytes)throw Error('size')
      const a=document.createElement('a')
      a.download='maoning-settings-'+new Date(snapshot.createdAt).toISOString().replace(/[:.]/g,'-')+'.json'
      const url=URL.createObjectURL(blob)
      a.href=url
      try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
      report(t('已请求下载，请在浏览器中确认保存。','Check your browser downloads to confirm the file was saved.')+
        (snapshot.sections.group?'':t('本次未包含群组发言偏好。',' Group preference was not included.')))
    }catch{report(t('无法生成备份。请核对本机配置后重试。','Export failed. Check local settings and try again.'),true)}
  })
  read.onclick=()=>{if(!busy){clear();report();pick.click()}}
  pick.onchange=()=>lock(async()=>{
    const input=pick.files?.[0];pick.value=''
    if(!input)return
    if(input.size>api.maxBytes)return report(t('文件超过 4 MB，未导入。','This file exceeds 4 MB. Nothing was imported.'),true)
    try{
      const parsed=api.parse(await input.text())
      if(root.hidden)return
      file=parsed;scope=api.groupKey()
      selected=new Set(Object.keys(labels).filter(k=>Object.hasOwn(file.sections,k)&&k!=='group'&&
        (k!=='watch'||file.sections.watch.pveWallets.length)&&(k!=='rules'||file.sections.rules.rules.length)))
      renderPreview()
      preview.scrollIntoView({block:'nearest'})
    }catch{
      clear();report(t('不是有效的配置备份，或版本不兼容。未修改任何设置。','Invalid or incompatible backup. No settings changed.'),true)
    }
  })
  cancel.onclick=()=>{report();if(confirmed){confirmed=false;renderPreview()}else clear()}
  action.onclick=()=>{
    if(busy||!file||!selected.size)return
    if(!confirmed){report();confirmed=true;renderPreview();cancel.focus({preventScroll:true});return}
    lock(async()=>{
      try{
        await flush()
        if(selected.has('group')&&(!scope||scope!==api.groupKey()))throw Error('scope')
        await api.restore(file,[...selected],scope)
      }catch{
        confirmed=false;renderPreview()
        report(t('恢复失败。请确认本机存储空间及当前登录账号，再重新选择备份。','Restore failed. Check device storage and your signed-in account, then choose the backup again.'),true)
        return
      }
      clear()
      GP.load(value=>{S=value;applyTheme();render()})
      report(t('已恢复所选配置。','Selected settings restored.'))
    })
  }
  WtpLang.listen(copy)
  new MutationObserver(()=>{if(root.hidden&&!busy){clear();report()}}).observe(root,{attributes:true,attributeFilter:['hidden']})
})()
