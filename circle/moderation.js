// Room-scoped controls. Every write is checked again by the service. No member
// list, role draft, restriction reason or admin log is kept in local storage.
const groupModeration=(()=>{
  const labels={review:'审核入群',invite:'邀请成员',batch:'批量发码',wallet:'审核钱包换绑',
    warn:'提醒成员',mute:'禁言',ban:'临时封禁',hide:'隐藏消息',kick:'踢出群组'}
  const actions={...labels,grant:'设置管理员',dismiss:'撤销管理员',permanent:'永久封禁',unblock:'解除永久封禁',
    unmute:'解除禁言',unban:'解除临时封禁',restore:'恢复消息',transfer:'移交群主',resume:'恢复权限',
    join:'提交申请',leave:'退出群组',ack:'已读提醒',reject:'退回申请',revoke:'撤销邀请码',suspend:'暂停权限',approve:'通过申请'}
  const presets={
    '审核':['review'],
    '日常':['review','invite','warn','mute','ban','hide'],
    '高级':Object.keys(labels).filter(k=>k!=='kick')
  }
  const allowed=(me,key)=>me?.status==='active' &&
    (me.role==='owner'||!!(me.isAdmin && (!key||me.permissions?.includes(key))))
  const tag='<span class="xOwner gmAdmin">管理员</span>'
  const badge=n=>xProfiles[n]?.isAdmin?tag:''
  const signature=me=>JSON.stringify([me?.role,!!me?.isAdmin,[...(me?.permissions||[])].sort()])
  const clock=t=>new Date(t).toLocaleString('zh-CN',
    {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const namesFor=items=>items.map(k=>labels[k]).filter(Boolean).join('、')
  function shortcut(n,m){
    const me=session?.me, id=memberIds[n]
    if(!allowed(me)||!id||id===me.id||xProfiles[n]?.owner||xProfiles[n]?.isAdmin&&me.role!=='owner')return ''
    const op='moderate:'+id
    const member=roomMembers.some(u=>u.id===id)
    const hide=m?.dbId&&!m.hidden&&!xProfiles[n]?.isAdmin&&allowed(me,'hide')
    return (hide?row(op+':'+m.dbId,'隐藏这条消息','EyeOff'):'')+
      (member&&(allowed(me,'warn')||allowed(me,'mute')||allowed(me,'ban')||allowed(me,'kick'))?
        row(op,'管理成员','ShieldCheck'):'')
  }
  function create({me,host,qs,button,userHead,walletLine,top,screen,api,alive,refresh,redraw,onChange}){
    const owner=me.role==='owner', can=k=>allowed(me,k)
    let data=null, filter='all', search='', current=null, page='', from='', targetEvent=null, msgId=null
    let listY=0, perms=new Set()
    const title=()=>owner?'群主管理':'群组管理'
    const back=(text)=>top(text,'','modBack')
    const cancel=()=>button('modBack','取消','btn')
    const submit=(text,danger=false)=>'<div class="bottom gmFoot">'+cancel()+button('modSave',text,danger?'btn gmDanger':'primary')+'</div>'
    const detail=(s,cls='')=>'<p class="note '+cls+'">'+s+'</p>'
    const op=(id,name,icon,danger=false,extra='')=>button('modDo:'+id,I(icon,17)+'<span class="grow">'+name+'</span>'+extra+I('ChevronRight',14),'line gmLine'+(danger?' mc-danger':''))
    const card=content=>content?'<div class="card gmCard">'+content+'</div>':''
    const members=()=>[...data.users,...(data.banned||[])]
    const detached=u=>outsiders.has(u.id)
    let outsiders=new Set()
    const isPeer=u=>u.id!==me.id && u.role!=='owner'
    const canReverse=value=>owner||value?.actorId===me.id
    function list(){
      const counts=members(),selected=[['all','全部'],['admin','管理员'],['restricted','受限']]
      return '<div class="gmTools"><div class="field">'+I('Search',15)+'<input id="gmSearch" aria-label="搜索成员" placeholder="'+
        (counts.some(u=>u.wallets?.length)?'昵称、X 账号或钱包':'昵称或 X 账号')+'" value="'+esc(search)+'" maxlength="80" autocomplete="off"></div>'+
        button('modLog',I('History',15)+'日志','btn','title="管理日志" aria-label="管理日志"')+'</div>'+
        '<div class="gmFilters">'+selected.map(([id,text])=>button('modFilter:'+id,text+' '+counts.filter(u=>matches(u,id)).length,
          'mini','aria-pressed="'+(filter===id)+'"')).join('')+'</div>'+
        '<div id="gmResults">'+results()+'</div>'
    }
    function matches(u,f){
      return f==='all'||(f==='admin'?u.isAdmin:u.mute||u.ban||u.status==='suspended'||detached(u))
    }
    function results(){
      const term=search.trim().replace(/^@/,'').toLowerCase()
      const rows=members().filter(u=>matches(u,filter)&&(!term||[u.name,u.xHandle,...(u.wallets||[]).map(w=>w.address)]
        .some(v=>v?.toLowerCase().includes(term))))
      if(!rows.length)return '<div class="gmEmpty">'+I('Users',23)+
        detail(term?'没有找到匹配的成员。':filter==='admin'&&owner?'尚未设置管理员。请在「全部」中选择一位已入群成员。':'暂无符合条件的成员。')+'</div>'
      return card(rows.map(u=>{
        const status=u.ban?'临时封禁':detached(u)?'永久封禁':u.mute?'禁言中':u.status==='suspended'?'已暂停':
          u.status==='pending'?'待审核':u.status==='rejected'?'已退回':''
        const role=u.role==='owner'?'<span class="badge">群主</span>':u.isAdmin?tag:''
        const head=xPortrait(u.xAvatar,Math.max(0,memberIds.indexOf(u.id)))+
          '<span class="grow"><span class="row"><b class="ell">'+esc(u.name)+'</b>'+role+'</span>'+
          '<small class="ell">'+(u.xHandle?'@'+esc(u.xHandle):'成员 #'+u.id)+(me.id===u.id?' · 我':'')+'</small></span>'+
          (status?'<small class="gold">'+status+'</small>':'')
        return button('modUser:'+u.id,head+I('ChevronRight',14),'line gmPerson')
      }).join(''))+(owner&&filter==='all'?detail('选择已入群成员可设置管理员。踢人需单独授权，永久封禁仅限群主。'):'')
    }
    function person(){
      const u=current, inGroup=!detached(u), restricted=u.ban||u.mute
      const manage=isPeer(u)&&!u.isAdmin, active=u.status==='active'&&inGroup
      const opts=[]
      let summary=card(userHead(u)+(u.isAdmin&&Array.isArray(u.permissions)&&owner?detail(esc(namesFor(u.permissions))):''))
      if(u.ban||u.mute){
        for(const [kind,item] of [['ban',u.ban],['mute',u.mute]]){
          if(!item)continue
          const undo='un'+kind
          summary+=card('<b class="gold">'+labels[kind]+'至 '+clock(item.until)+'</b>'+detail(esc(item.reason))+
            (manage&&can(kind)&&canReverse(item)?op(undo,actions[undo],'RotateCcw'):''))
        }
      }
      if(inGroup&&owner&&isPeer(u)){
        if(u.status==='suspended'&&!u.ban)opts.push(op('resume','恢复权限','RotateCcw'))
        else if(active&&!restricted)opts.push(op('grant',u.isAdmin?'编辑管理权限':'设为管理员','ShieldCheck'))
        if(u.isAdmin)opts.push(op('dismiss','撤销管理员','UserRound',true))
      }
      if(manage&&active){
        if(u.warning&&can('warn'))summary+=card('<small>提醒待确认 · '+clock(u.warning.at)+'</small>'+detail(esc(u.warning.reason)))
        else if(can('warn'))opts.push(op('warn','提醒成员','Bell'))
        if(can('mute')&&!u.mute)opts.push(op('mute','禁言','VolumeX'))
        if(can('ban')&&!u.ban)opts.push(op('ban','临时封禁','Clock'))
      }
      if(!inGroup&&!u.ban&&owner)opts.push(op('unblock','解除永久封禁','RotateCcw'))
      const other=manage&&inGroup&&(active&&can('kick')||owner)
      if(other)opts.push(op('danger','更多操作','Ellipsis',false,'<small>'+(owner?'踢出、封禁等':'踢出群组')+'</small>'))
      const wallets=(u.wallets||[]).map(w=>'<div>'+walletLine(w)+'</div>').join(sep)
      screen(back('成员详情'),summary+card(opts.join(''))+
        (wallets?'<h3>实盘钱包</h3>'+card(wallets):'')+
        (owner&&u.isAdmin?detail('如需限制此成员，请先撤销管理员身份。'):''))
    }
    function danger(){
      const u=current
      screen(back('更多操作'),card(userHead(u))+card(
        (can('kick')&&(u.status==='active'||owner&&u.ban)?op('kick','踢出群组','LogOut',true):'')+
        (owner?op('permanent','永久封禁','LockKeyhole',true):'')+
        (owner&&u.status==='active'&&!u.mute?op('transfer','移交群主','KeyRound'):'')
      )+detail(owner?'踢出后需要新的邀请码并重新审核。永久封禁解除后才可重新申请。':'踢出后需重新申请入群。管理员每小时最多踢出 3 人。'))
    }
    function grant(){
      const check=(k,help='')=>'<label class="gmCheck'+(k==='kick'?' gmKick':'')+'"><input type="checkbox" data-perm="'+k+'" '+
        (perms.has(k)?'checked':'')+'><span>'+labels[k]+(help?'<small>'+help+'</small>':'')+'</span></label>'
      const rows=Object.keys(labels).filter(k=>k!=='kick').map(k=>check(k)).join('')
      screen(back(current.isAdmin?'编辑管理权限':'设为管理员'),card(userHead(current))+
        '<h3>权限预设</h3><div class="gmPresets">'+Object.keys(presets).map(name=>button('modPreset:'+name,name,'btn')).join('')+'</div>'+
        '<div class="gmPerms">'+rows+'</div>'+check('kick','仅授予此人，预设不含此项。')+
        detail('管理员只能管理普通成员。临时封禁最长 7 天，永久封禁仅限群主。'),
        '',submit(current.isAdmin?'保存权限':'确认设置'))
      reflect()
    }
    function reflect(){
      for(const b of host.querySelectorAll('[data-member^="modPreset:"]')){
        const keys=presets[b.dataset.member.slice(10)]
        b.setAttribute('aria-pressed',String(keys.length===perms.size&&keys.every(k=>perms.has(k))))
      }
      for(const input of host.querySelectorAll('[data-perm]'))input.checked=perms.has(input.dataset.perm)
      qs('[data-member="modSave"]').disabled=!perms.size
    }
    function log(){
      const events=data.events.map((e,i)=>{
        const undo=e.canUndo&&({mute:'unmute',ban:'unban',permanent:'unblock',hide:'restore'})[e.action]
        const title=Object.hasOwn(actions,e.action)?actions[e.action]:'群组操作'
        const actorRole={admin:'管理员',member:'成员',owner:'群主'}[e.actorRole]
        return '<div class="gmEvent"><div class="between wrap"><b>'+title+'</b><time>'+clock(e.at)+'</time></div>'+
          '<div>'+esc(e.actorName||'成员 #'+e.actorId)+(actorRole?' <small>'+actorRole+'</small>':'')+(e.userId&&e.userId!==e.actorId?' → '+esc(e.name||'成员 #'+e.userId):'')+'</div>'+
          (e.permissions?.length?'<small>'+esc(namesFor(e.permissions))+'</small>':'')+
          (e.reason&&e.reason!==title?'<small>'+esc(e.reason)+'</small>':'')+
          (e.until?'<small>截止 '+clock(e.until)+'</small>':'')+
          (e.messageId?'<small>消息 #'+esc(e.messageId)+'</small>':'')+
          (undo?button('modUndo:'+i,actions[undo],'link'):'')+'</div>'
      }).join('')
      screen(back('管理日志'),detail((owner?'本群':'本人')+'最近 200 条操作及仍可撤销的记录')+
        (events?card(events):'<div class="gmEmpty">'+I('History',24)+detail('暂无操作记录。')+'</div>'))
    }
    const explain={
      warn:'只向对方显示本次提醒，不限制发言。',
      mute:'禁言期间可阅读本群内容，不能发消息或发布实盘 Call。到期自动解除。',
      ban:'临时封禁期间不能进入本群，保留成员名额。到期自动解除，主动退出后仍受限至到期。',
      hide:'所有成员将无法查看这条消息的内容。可在管理日志中恢复。',
      dismiss:'此人会立即失去群组管理权限，并保留普通成员身份。',
      kick:'立即移出本群并释放名额。对方需重新获取邀请码并通过审核，历史发言和战绩保留。',
      permanent:'立即移出本群。即使拿到新邀请码，对方也不能加入，直至群主解除封禁。历史发言和战绩保留。',
      unblock:'对方可以使用新邀请码重新申请，不会直接恢复群内身份。',
      unmute:'对方将可以再次发言。', unban:'提前解除临时封禁。若对方已经退群，仍需使用新邀请码申请。',
      restore:'消息内容将重新对原可见范围内的群成员显示。', resume:'恢复成员的原有权限，并重新占用名额。',
      transfer:'你将成为普通成员，失去本群管理权限。此操作不改变平台管理员身份。'
    }
    const needed=key=>['warn','mute','ban','hide','kick','permanent'].includes(key)
    function form(){
      const max=owner?30:7
      const durations=[...(page==='mute'?[[10,'10 分钟']]:[]),[60,'1 小时'],[360,'6 小时'],[1440,'1 天'],[4320,'3 天'],[10080,'7 天'],
        ...(owner?[[43200,'30 天']]:[]),[0,'自定义']]
      const period=['ban','mute'].includes(page)?'<h3>时长</h3><div class="gmPeriods">'+
        durations.map(([id,label],i)=>button('modTime:'+id,label,'btn','aria-pressed="'+(!i)+'"')).join('')+'</div>'+
        '<div class="field" id="gmCustom" hidden><input id="gmMinutes" inputmode="numeric" placeholder="填写时长" maxlength="5" aria-label="自定义时长">'+
        '<select aria-label="时长单位"><option value="1">分钟</option><option value="60">小时</option><option value="1440">天</option></select></div>'+
        detail('最短 1 分钟，最长 '+max+' 天。'):''
      const reason=needed(page)?'<h3>'+(page==='warn'?'提醒内容':'处理原因')+'</h3>'+
        '<div class="gmReasons">'+['广告刷屏','骚扰成员','虚假信息','疑似诈骗','钓鱼链接'].map(s=>button('modReason:'+s,s,'mini')).join('')+'</div>'+
        '<div class="field"><input id="gmReason" maxlength="180" aria-label="处理原因" placeholder="选择上方原因或直接填写" autocomplete="off"></div>':''
      const name=targetEvent?.name||current?.name||'历史成员'
      const id=targetEvent?.userId||current?.id
      const ref=' <small>#'+esc(id)+(msgId?' · 消息 #'+esc(msgId):'')+'</small>'
      screen(back(actions[page]),card('<b>'+esc(name)+ref+'</b>'+detail(explain[page]))+period+reason,
        '',submit('确认'+actions[page],['dismiss','kick','permanent','ban','transfer','hide'].includes(page)))
    }
    function render(){
      if(page==='person')return person()
      if(page==='grant')return grant()
      if(page==='danger')return danger()
      if(page==='log')return log()
      if(page)return form()
    }
    function open(next){page=next;render()}
    function select(id,messageId){
      current=members().find(u=>u.id===id)
      msgId=messageId
      targetEvent=null
      listY=qs('.scroll')?.scrollTop||0
      if(!current){
        if(msgId&&can('hide')){
          const m=logs[msgId]
          if(m&&memberIds[m.n]===id)current={id,name:names[m.n]}
        }
        if(!current)return toast('该成员已退出或权限已变化，请刷新')
      }
      from='person'
      open(msgId?'hide':'person')
    }
    function goBack(){
      if(page==='log'||page==='person'||page==='hide'&&!current?.createdAt){
        page=''
        redraw()
        qs('.scroll').scrollTop=listY
      }else if(page==='danger')open('person')
      else open(from)
    }
    async function save(){
      const userId=targetEvent?.userId||current.id
      const body={action:page,userId,asUser:me.id,reason:actions[page]}
      if(current?.createdAt)body.expectedCreatedAt=current.createdAt
      if(page==='grant'||page==='dismiss')body.expectedPermissions=[...(current.permissions||[])].sort()
      if(page==='grant'){
        if(!perms.size)throw Error('请至少选择一项权限。')
        body.permissions=[...perms]
        if(perms.has('kick'))body.kickConfirmed=true
      }
      if(needed(page)){
        const input=qs('#gmReason')
        body.reason=input.value.trim()
        if(!body.reason){input.focus();throw Error('请填写处理原因。')}
      }
      if(page==='ban'||page==='mute'){
        const selected=qs('.gmPeriods [aria-pressed=true]').dataset.member.split(':')[1]
        const value=qs('#gmMinutes').value.trim()
        const max=owner?30:7
        body.minutes=Number(selected)||(/^[1-9][0-9]*$/.test(value)?Number(value)*Number(qs('#gmCustom select').value):0)
        if(!body.minutes||body.minutes>max*1440)throw Error('请填写 1 分钟到 '+max+' 天之间的整数时长。')
      }
      if(page==='hide'||page==='restore')body.messageId=msgId
      const eventId=targetEvent?.id||(page==='unmute'?current?.mute?.eventId:page==='unban'?current?.ban?.eventId:page==='unblock'?
        data.events.find(e=>e.action==='permanent'&&e.userId===userId&&e.canUndo)?.id:null)
      if(eventId)body.eventId=eventId
      if(page==='transfer'){
        await api('/api/admin/transfer',{userId})
        if(alive())await onChange()
        return
      }
      if(page==='resume')await api('/api/admin/suspend',{userId,suspended:false})
      else await api('/api/admin/manage',body)
      if(!alive())return
      const notice=actions[page]+'成功'
      page='';current=targetEvent=msgId=null
      screen(top(title(),'','close'),detail('正在更新成员资料…'))
      await refresh(notice)
    }
    function action(op,id){
      if(op==='modBack')return goBack()
      if(op==='modFilter'){filter=id;return redraw()}
      if(op==='modLog'){listY=qs('.scroll')?.scrollTop||0;return open('log')}
      if(op==='modUser')return select(Number(id))
      if(op==='modDo'){
        from=page
        if(id==='grant')perms=new Set(current.isAdmin?current.permissions:presets['日常'])
        return open(id)
      }
      if(op==='modUndo'){
        targetEvent=data.events[Number(id)]
        const undo=({mute:'unmute',ban:'unban',permanent:'unblock',hide:'restore'})[targetEvent.action]
        if(!targetEvent.canUndo||!undo)return
        current=members().find(u=>u.id===targetEvent.userId)
        msgId=targetEvent.messageId
        from='log'
        return open(undo)
      }
      if(op==='modPreset'){perms=new Set(presets[id]);return reflect()}
      if(op==='modTime'){
        qs('.mc-error').textContent=''
        for(const b of host.querySelectorAll('.gmPeriods button'))b.setAttribute('aria-pressed',String(b.dataset.member==='modTime:'+id))
        qs('#gmCustom').hidden=id!=='0'
        if(id==='0')qs('#gmMinutes').focus()
        return
      }
      if(op==='modReason'){qs('.mc-error').textContent='';qs('#gmReason').value=id;qs('#gmReason').focus();return}
      if(op==='modSave')return save()
    }
    function input(e){
      if(e.type==='input'&&['gmMinutes','gmReason'].includes(e.target.id))qs('.mc-error').textContent=''
      if(e.target.id==='gmSearch'&&e.type==='input'){
        search=e.target.value
        qs('#gmResults').innerHTML=results()
      }
      if(e.type==='change'&&e.target.dataset.perm){
        const key=e.target.dataset.perm
        if(e.target.checked){perms.add(key);if(key==='batch')perms.add('invite')}
        else{perms.delete(key);if(key==='invite')perms.delete('batch')}
        reflect()
      }
    }
    return {active:()=>!!page,update:s=>{data=s;outsiders=new Set((s.banned||[]).map(u=>u.id))},render,list,select,action,input,goBack,title}
  }
  return {allowed,badge,signature,tag,shortcut,create}
})()
