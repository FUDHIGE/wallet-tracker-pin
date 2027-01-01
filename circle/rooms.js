// Both the platform and the owner editor submit only explicitly changed
// fields, together with the values the operator saw when opening the form.
const capacityUI = {
  admissionOpen(l) {
    // beta.40 exposed two controls. Only the upgraded service can update
    // admission as a single operation, so the legacy fallback is read-only.
    return typeof l.admissionOpen==='boolean' ? l.admissionOpen :
      l.registrationOpen!==false && l.joiningOpen!==false
  },
  number(key,label,value,help='') {
    return '<label class="capRow" for="cap-'+key+'"><span class="grow">'+label+
      (help?'<small>'+help+'</small>':'')+'</span><input class="capNumber" id="cap-'+key+
      '" type="text" name="'+key+'" inputmode="numeric" autocomplete="off" value="'+esc(value)+'"></label>'
  },
  toggle(key,label,enabled,help,disabled=false) {
    return '<label class="capRow capToggle" for="cap-'+key+'"><span class="grow">'+label+'<small>'+help+
      '</small></span><input type="checkbox" role="switch" id="cap-'+key+'" name="'+key+'" '+(enabled?'checked':'')+(disabled?' disabled':'')+'>'+
      '<i class="switch" aria-hidden="true"></i></label>'
  },
  changes(form,original,fields) {
    const expected={},changes={}
    for(const key of fields){
      const input=form.elements.namedItem(key)
      if(input.disabled)continue
      let value=input.checked
      if(input.type!=='checkbox'){
        const raw=input.value.trim()
        if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>1000000){
          input.focus()
          throw Error('上限请填写 1 至 1,000,000 之间的整数。')
        }
        value=Number(raw)
      }
      if(value!==original[key]){expected[key]=original[key];changes[key]=value}
    }
    return Object.keys(changes).length ? {...changes,expected} : null
  }
}

// A single platform snapshot. Only format known numeric/enum fields here.
function platformStatusView(s) {
  const isDate=t=>Number.isSafeInteger(t)&&t>0&&t<=8640000000000000
  if(!isDate(s?.now))throw Error('Missing sample time')
  const number=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('zh-CN'):'—'
  const time=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
  const badge=(text,color)=>'<span class="opsBadge '+color+'">'+text+'</span>'
  const stat=(name,value)=>'<div><small>'+name+'</small><strong>'+value+'</strong></div>'
  const line=(name,value)=>'<div class="opsLine"><span>'+name+'</span><b>'+value+'</b></div>'
  const elapsed=Math.floor((s.now-s.startedAt)/60000)
  const uptime=!isDate(s.startedAt)||elapsed<0?'—':elapsed<1?'不足 1 分钟':
    elapsed<60?elapsed+' 分钟':elapsed<1440?Math.floor(elapsed/60)+' 小时 '+elapsed%60+' 分钟':
      Math.floor(elapsed/1440)+' 天 '+Math.floor(elapsed/60)%24+' 小时'
  const size=bytes=>{
    if(!Number.isSafeInteger(bytes)||bytes<0)return '—'
    const i=bytes>=2**30?3:bytes>=2**20?2:bytes>=1024?1:0
    return +(bytes/1024**i).toFixed(2)+' '+['B','KB','MB','GB'][i]
  }
  const service='<section class="opsCard"><div class="opsHead"><b>'+I('Activity',15)+'群组服务</b>'+
    badge('可用','green')+'<small>'+time(s.now).slice(-8)+' 更新</small></div>'+
    '<div class="opsNumbers">'+stat('当前在线',number(s.online))+stat('今日活跃',number(s.activeToday))+
      stat('群组数',number(s.rooms)+' <small>/ '+number(s.maxRooms)+'</small>')+'</div>'+
    line('连续运行',uptime)+'</section>'
  const storage='<section class="opsCard"><div class="opsHead"><b>'+I('ShieldCheck',15)+'数据与备份</b></div>'+
    line('数据库大小',size(s.dbBytes))+
    line('本机备份校验',isDate(s.backupAt)&&s.backupAt<=s.now?time(s.backupAt).slice(0,-3):
      '<span class="gold">暂无校验记录</span>')+'</section>'
  const details='<details class="opsNotes"><summary>统计说明 · 北京时间</summary>'+
    '<p>在线按连接账号去重。今日活跃统计今天在线或访问群组的账号，从本次服务启动起算。</p>'+
    '<p>可调度表示通道可以接收请求。调用量按实际发出次数统计，含重试。限流、合并、缓存和本机排队数据从本次启动起累计。队满、排队超时均发生在本机，单独统计。命中率只统计可复用查询直接读到缓存的比例，排除合并和强制刷新。</p>'+
    '<p>本机备份只显示最近一次校验通过的记录，异地备份需单独检查。点击右上角刷新查看最新状态。</p></details>'
  const m=s.market
  const lanes=Array.isArray(m?.keys)?m.keys.filter(k=>k&&(k.slot===1||k.slot===2)):null
  let state
  if(!lanes||lanes.length!==m.configured)state=badge('暂时无法读取','gold')
  else if(!lanes.length)state=badge('未配置','mut')
  else if(!lanes.some(k=>k.state==='ready'))state=badge(m.slowLevel===2?'大幅降频 · 通道暂不可用':'暂无可用通道','red')
  else if(m.slowLevel===2)state=badge('大幅降频','gold')
  else if(m.slowLevel===1)state=badge('降频中','gold')
  else if(lanes.some(k=>k.state!=='ready'))state=badge('部分可用','gold')
  else state=m.slowLevel===0?badge('未降频','green'):badge('降频状态未知','mut')
  const market='<section class="opsCard"><div class="opsHead"><b>'+I('ChartLine',15)+'GMGN 行情</b>'+state+'</div>'
  if(!lanes?.length||lanes.length!==m.configured)return service+market+'</section>'+storage+details
  const rate=Number.isFinite(m.cachePercent)&&m.cachePercent>=0&&m.cachePercent<=100?
    +m.cachePercent.toFixed(1)+'%':'—'
  const stats='<div class="opsNumbers">'+stat('缓存命中率',rate)+stat('合并请求',number(m.coalesced))+
    stat('正在排队',number(m.queued))+'</div>'
  const channels=lanes.map(k=>{
    const state=k.state==='ready'?(k.day===0?badge('近 24 小时未用','mut'):badge('可调度','green')):
      k.state==='auth'?badge('授权失败','red'):k.state==='offline'?badge('暂不可用','red'):
      k.state==='cooldown'?badge('限流冷却'+(k.retryAfterMs>0?' '+number(Math.ceil(k.retryAfterMs/1000))+' 秒':''),'gold'):
        badge('未知','mut')
    return '<div class="opsLane"><div class="opsHead"><b>API '+number(k.slot)+'</b>'+state+
      '<small class="'+(k.limited>0?'gold':'')+'">限流 '+number(k.limited)+' 次</small></div>'+
      '<small>近 1 分钟 '+number(k.minute)+' 次 · 近 24 小时 '+number(k.day)+' 次</small></div>'
  }).join('')
  const queue=line('总预算',number(m.totalRate)+' 权重 / 秒')+
    (m.queueFull||m.queueExpired?line('本机排队','<span class="gold">队满 '+number(m.queueFull)+' · 超时 '+number(m.queueExpired)+'</span>'):'')
  return service+market+stats+queue+channels+'</section>'+storage+details
}

/* Keep the user's current chat and draft in place while inspecting their
   membership. Moving to a new group always requires leaving the old one first. */
function openGroups(start = 'list', settingsBack = null) {
  if (!session?.me || menu === 'groups') return
  const me = session.me.id, selected = session.roomId
  const inSettings = typeof settingsBack==='function'
  const admin = !!session.platformAdmin && (inSettings || !extensionPage)
  const current = () => session?.rooms?.find(r => r.id === selected)
  const root = document.createElement('div')
  root.className = 'groupSheet'
  root.setAttribute('role','dialog')
  root.setAttribute('aria-modal','true')
  root.setAttribute('aria-labelledby','group-heading')
  root.tabIndex = -1
  menu = 'groups'
  $('#page').inert = true
  $('#overlay').replaceChildren(root)

  const q = selector => root.querySelector(selector)
  const alive = () => root.isConnected && menu === 'groups' && session?.me?.id === me && session.roomId === selected
  const close = () => { if(inSettings)return settingsBack(); closeMenu(); flushPaint() }
  const action = (op, body, css = '', label = '', attrs = '') =>
    '<button type="button" data-group="'+esc(op)+'" class="'+css+'" '+
      (label ? 'title="'+esc(label)+'" aria-label="'+esc(label)+'" ' : '')+attrs+'>'+body+'</button>'
  const iconButton = (op, icon, label) => action(op,I(icon),'icon',label)
  const row = (op, icon, label, cls = '') => action(op,I(icon)+'<span class="grow">'+label+'</span>'+I('ChevronRight',14),'groupRow '+cls)
  const submit = label => '<button type="submit" class="primary">'+label+'</button>'
  const notice = text => '<p class="note">'+text+'</p>'
  const field = (id, label, icon, placeholder, length, value='') =>
    '<label for="group-'+id+'">'+label+'</label><div class="field">'+I(icon)+
    '<input id="group-'+id+'" name="'+id+'" autocomplete="off" autocapitalize="none" spellcheck="false" required maxlength="'+length+'" placeholder="'+esc(placeholder)+'" value="'+esc(value)+'"></div>'
  const roomTitle = title => '<div class="groupTarget">'+I('Users',16)+'<b>'+esc(title)+'</b></div>'
  const statusLabel = {pending:'待审核', suspended:'权限暂停', rejected:'已退回', paused:'已暂停'}
  let checked = null, platform = null, page = '', busy = false, target = null
  function paint(next, title, content, footer='', back='list', extra='') {
    if (!alive()) return
    page = next
    root.innerHTML = '<div class="groupBar">'+(back ? iconButton(back,'ChevronLeft','返回') : I('Users',17))+
      '<b id="group-heading" class="grow ell">'+title+'</b>'+extra+iconButton('close','X','关闭')+'</div>'+
      '<form class="groupForm" method="post"><div class="groupBody">'+content+'</div>'+
      '<div class="groupError" role="status" aria-live="polite"></div>'+
      (footer ? '<div class="groupFoot">'+footer+'</div>' : '')+'</form>'
    ;(q('input') || root).focus({preventScroll:true})
  }
  function showList() {
    checked = platform = target = null
    const own = current()
    if (!own && selected) return close()
    if (!own) {
      const open=capacityUI.admissionOpen(session)
      return paint('list','加入或创建群组',
        notice(open?'一个账号同时只能加入一个群组。':'平台已暂停新成员加入。')+(admin ? row('platform','ShieldCheck','平台管理') : ''),
        action('join',I('Ticket',15)+'加入群组','primary','',open?'':'disabled') + action('create',I('Plus',15)+'创建群组','btn'), '')
    }
    const state = statusLabel[own.status]
    const label = (own.role === 'owner' ? '群主' : session.me.isAdmin?'管理员':'成员') + (state ? ' · '+state : ' · '+roomMembers.length+' 人')
    const identity = '<div class="groupIdentity"><span class="groupGlyph" aria-hidden="true">'+esc([...own.name][0])+'</span>'+
      '<span class="grow"><b>'+esc(own.name)+'</b><small>'+esc(session.me.name)+' · '+label+'</small></span></div>'
    const actions = (groupModeration.allowed(session.me,'invite')?row('invite','Plus','邀请成员','groupInvite'):'')+
      (groupModeration.allowed(session.me)?row('manage','SlidersHorizontal',own.role==='owner'?'群主管理':'群组管理'):'')+
      (admin ? row('platform','ShieldCheck','平台管理') : '')+
      (own.role !== 'owner' ? row('leave','LogOut',leaveLabel(),'groupDanger') : '')
    const info = own.role === 'owner'
      ? '退群前请在「成员管理」中移交群主。'
      : '一个账号同时只能加入一个群组。'
    paint('list','群组资料',identity+(actions ? '<div class="groupOptions">'+actions+'</div>' : '')+notice(info),'','')
  }
  function leaveLabel() {
    return session.me.status==='pending' ? '撤回申请' : session.me.status==='rejected' ? '放弃申请' : '退出群组'
  }
  function showJoin() {
    paint('join','加入群组',
      field('code','群组邀请码','Ticket','输入收到的邀请码',64,checked?.code)+
      notice('验证后先确认群组名称，再填写实盘钱包。申请期间无法再申请其他群。'),submit('验证邀请码 '+I('ArrowRight',15)))
  }
  function showWallet() {
    paint('wallet','申请入群',roomTitle(checked.roomName)+
      notice(historyNote(checked.shareHistory))+
      field('wallet','实盘钱包地址','Wallet','EVM 或 Solana 公开地址',44)+
      '<div class="groupWalletHint small" aria-live="polite"></div>'+
      '<label class="groupConsent"><input type="checkbox" id="group-consent" required>'+
      '<span>我同意群主或获授权的管理员核对 X 账号和此公开地址，并通过 GMGN 查询交易与余额，用于核验实盘 Call 和计算本人盈亏。</span></label>',
      submit('提交入群申请'),'join')
    updateWallet()
  }
  function updateWallet() {
    const address = q('#group-wallet').value.trim()
    const chain = validAddress('ETH',address) ? 'EVM' : validAddress('SOL',address) ? 'SOL' : ''
    const hint = q('.groupWalletHint')
    hint.className = 'groupWalletHint small '+(chain ? 'green' : address ? 'red' : '')
    hint.textContent = chain ? '✓ '+chain+' 地址格式正确' : address ? '请检查公开地址格式。' : '仅填写公开地址，请勿输入私钥或助记词。'
    q('button[type=submit]').disabled = !chain || !q('#group-consent').checked
    return chain ? {chain,address} : null
  }
  function showCreate() {
    paint('create','创建群组',
      field('code','开群码','KeyRound','输入平台提供的开群码',64)+
      field('name','群组名称','Users','输入 1–20 个字符',40)+
      notice('创建后你将成为群主。一个账号只能加入一个群组，退群前需移交群主身份。'),
      submit('创建并进入群组'))
  }
  function confirm(next, title, text, name, op, label, back, danger=true) {
    paint(next,title, roomTitle(name)+notice(text),
      action(back,'取消','btn')+action(op,label,danger?'btn groupWarn':'primary'),back)
  }
  async function enter(path, body) {
    await api(path,body)
    // The request already changed the session, even if the sheet was dismissed.
    if (session?.me?.id === me && session.roomId === selected) reloadGroup()
  }
  async function submitForm(form) {
    const read = id => form.elements.namedItem(id)?.value.trim() || ''
    const code = read('code').toUpperCase().replace(/[\s-]/g,'')
    if (admin && platform?.limits && (page === 'limits' || page === 'roomLimit')) {
      const single=page==='roomLimit'
      const changes=single
        ? capacityUI.changes(form,target,['hardLimit'])
        : capacityUI.changes(form,platform.limits,['maxMembers','maxRooms','defaultRoomLimit','admissionOpen','creationOpen'])
      if (!changes) return showPlatform()
      const body=single?{...changes,roomId:target.id}:changes
      await api(single?'/api/platform/room-limit':'/api/platform/limits',{...body,asUser:me})
      if (alive()) {
        toast(single?'群组名额已保存':'平台设置已保存')
        await loadPlatform()
      }
      return
    }
    if (page === 'join') {
      if (!code) throw Error('请输入群组邀请码。')
      const result = await api('/api/check-invite',{code})
      if (!alive()) return
      if (result.kind !== 'join') throw Error('这是开群码，请返回并选择「创建群组」。')
      checked = {code,roomName:result.roomName,shareHistory:result.shareHistory}
      return showWallet()
    }
    if (page === 'wallet') {
      const wallet = updateWallet()
      if (!wallet || !checked || !q('#group-consent').checked) throw Error('请填写公开地址并确认授权。')
      return enter('/api/rooms/join',{code:checked.code,consent:true,wallets:[wallet]})
    }
    if (page === 'create') {
      const roomName = read('name')
      if (!roomName || [...roomName].length > 20) throw Error('群组名称请填写 1–20 个字符。')
      if (!code) throw Error('请输入开群码。')
      return enter('/api/rooms/create',{roomName,code})
    }
  }
  async function loadPlatform() {
    const [data,market] = await Promise.all([api('/api/platform'),api('/api/platform/market').catch(()=>null)])
    if (!alive()) return
    platform = {...data,market}
    showPlatform()
  }
  // A slow refresh must not trap the user in this page or re-open it.
  async function loadStatus() {
    if(page!=='ops')paint('ops','运行状态','<div class="opsBoard" aria-live="polite"></div>',
      '',inSettings?'close':'overview',iconButton('ops','RefreshCw','刷新'))
    const board=q('.opsBoard'),button=q('[data-group=ops]')
    if(!board||!button||button.disabled)return
    button.disabled=true
    board.setAttribute('aria-busy','true')
    if(!board.firstChild)board.innerHTML=notice('正在读取运行状态…')
    try {
      const data=await api('/api/platform/status')
      if(!alive()||!board.isConnected)return
      if(!session.platformAdmin)return close()
      board.innerHTML=platformStatusView(data)
    } catch(e) {
      if(!alive()||!board.isConnected)return
      const hint=e.status===404?'请将群组服务升级到 beta.43 或更高版本。':
        e.status===403?'只有平台管理员可以查看运行状态。':
        e.status===429?'刷新过于频繁，请稍后再试。':
        e.status===401?'登录已过期，请重新登录。':'暂时无法读取运行状态，请检查连接后刷新。'
      board.innerHTML=notice(hint)
    } finally {
      board.removeAttribute('aria-busy')
      button.disabled=false
    }
  }
  function marketReport(data) {
    if (!data || !Array.isArray(data.keys)) return ''
    const title='<b>GMGN 行情 <small>'+esc(data.configured)+' 路</small></b>'
    if (!data.keys.length) return '<div class="groupOptions">'+title+notice('尚未配置行情 Key')+'</div>'
    const names={ready:'可用',auth:'授权失败',cooldown:'限流冷却',offline:'暂不可用'}
    const number=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('zh-CN'):'—'
    const rows=data.keys.map(k=>{
      const wait=k.retryAfterMs>0?' · '+number(Math.ceil(k.retryAfterMs/1000))+' 秒':''
      return '<div class="groupStat"><span class="grow"><b>通道 '+number(k.slot)+
        '　<span class="'+(k.state==='ready'?'green':'groupDanger')+'">'+esc(names[k.state]||'未知')+wait+'</span></b>'+
        '<small>近 1 分钟 '+number(k.minute)+' 次 · 近 24 小时 '+number(k.day)+' 次</small></span>'+
        '<small>异常 '+number(k.errors)+'<br>限流 '+number(k.limited)+'</small></div>'
    }).join('')
    return '<div class="groupOptions">'+title+rows+
      notice('每秒总权重上限 '+number(data.totalRate)+' · 排队 '+number(data.queued)+' · 故障切换 '+number(data.failovers))+
      notice('缓存命中 '+number(data.cacheHits)+' · 合并请求 '+number(data.coalesced))+
      notice('仅统计本次启动后的请求。点右上角刷新查看最新状态。')+'</div>'
  }
  function capacitySummary(l) {
    const stops=[!capacityUI.admissionOpen(l)&&'已暂停新成员加入',!l.creationOpen&&'已暂停开群'].filter(Boolean)
    return action('limits','<span class="grow"><b>容量与注册</b><small>人数 '+esc(l.used)+' / '+esc(l.maxMembers)+
      '　群组 '+esc(l.roomCount)+' / '+esc(l.maxRooms)+'</small>'+
      (stops.length?'<small class="gold">'+stops.join(' · ')+'</small>':'')+'</span>'+I('ChevronRight',16),'capSummary')
  }
  function platformEditor(l) {
    const {number,toggle}=capacityUI
    const legacy=typeof l.admissionOpen!=='boolean'
    paint('limits','容量与注册',
      '<div class="capCard">'+number('maxMembers','平台人数上限',l.maxMembers,'已占 '+esc(l.used)+' · 剩余 '+esc(l.maxMembers-l.used))+
      number('maxRooms','群组数量上限',l.maxRooms,'已有 '+esc(l.roomCount)+' · 剩余 '+esc(l.maxRooms-l.roomCount))+
      number('defaultRoomLimit','新群默认人数',l.defaultRoomLimit,'不影响已有群组')+'</div>'+
      '<div class="capCard">'+toggle('admissionOpen','允许新成员加入',capacityUI.admissionOpen(l),
        legacy?'请先升级群组服务，再调整此项':'关闭后暂停注册和入群，已有账号仍可登录',legacy)+
      toggle('creationOpen','允许创建群组',l.creationOpen,'控制开群码和建群。暂停注册时仅限已有账号')+'</div>'+
      notice('群主、成员和待审核申请各占一个名额。停用成员或退回全部申请后释放名额。暂停群组仍占用名额。'),
      submit('保存设置'),'overview')
  }
  function roomEditor(room) {
    target=room
    paint('roomLimit','分配名额',roomTitle(room.name)+
      '<div class="capCard">'+capacityUI.number('hardLimit','分配人数上限',room.hardLimit,'已占 '+esc(room.used)+' 个名额')+'</div>'+
      notice('群主当前设置的上限为 '+esc(room.memberLimit)+' 人。'+
        (room.memberLimit===room.hardLimit?'调整后将同步更新本群上限。':'保留群主调低的上限，最多不超过本次分配。'))+
      notice('群主可以调低上限、暂停招募，无法超出平台分配的名额。'),
      submit('保存名额'),'overview')
  }
  function showPlatform() {
    const {rooms,codes,limits} = platform
    const block=!limits?'':!limits.creationOpen?'平台已暂停开群':
      limits.roomCount>=limits.maxRooms?'群组数量已达上限':limits.used>=limits.maxMembers?'平台人数已满':''
    const activeCodes = codes.filter(code => !code.revoked && !code.usedBy)
    const codeList = activeCodes.map(it =>
      '<div class="groupCode"><code>'+esc(it.code)+'</code>'+iconButton('copy:'+it.id,'Copy','复制开群码')+
      action('revoke:'+it.id,'撤销','groupText groupDanger')+'</div>').join('')
    const roomList = rooms.map(it =>
      '<div class="groupStat"><span class="grow"><b class="ell" title="'+esc(it.name)+'">'+esc(it.name)+'</b>'+
      '<small>已入群 '+esc(it.members)+' · 待审 '+esc(it.pending||0)+' · 已停用 '+esc(it.suspended||0)+
      (it.rejected ? ' · 退回 '+esc(it.rejected) : '')+'</small>'+
      (limits?'<small class="capUsed">已占 '+esc(it.used)+' / '+esc(it.memberLimit)+
        (it.paused?' · 群组暂停':!it.recruiting?' · 招募暂停':it.used>=it.memberLimit?' · 已满':'')+'</small>':'')+'</span>'+
      (limits?action('roomLimit:'+it.id,'名额','groupText green','分配「'+it.name+'」的名额'):'')+
      action('pause:'+it.id, it.paused ? '恢复' : '暂停','groupText '+(it.paused ? 'ok' : 'mut'))+'</div>').join('')
    paint('platform',inSettings?'群组管理':'平台管理',
      (inSettings?'':row('ops','Activity','运行状态','opsEntry'))+
      (limits?capacitySummary(limits):'')+
      '<div class="between wrap"><b>开群码 <small>'+activeCodes.length+' 个未用</small></b>'+
        action('issue',I('Plus',14)+'生成开群码','sub','',block?'disabled':'')+'</div>'+
      notice(block?block+'，暂时不能发码或开群。':'把一次性开群码交给未入群的账号，对方创建后即为群主。')+codeList+
      '<div class="groupOptions"><b>全部群组 <small>'+rooms.length+'</small></b>'+roomList+'</div>'+marketReport(platform.market),
      '',inSettings?'close':'list',iconButton('platform','RefreshCw','刷新'))
  }
  async function handle(op,id) {
    switch (op) {
      case 'close': return close()
      case 'list': return showList()
      case 'invite':
        if (groupModeration.allowed(session.me,'invite')) showMembers('admin','invites')
        return
      case 'manage':
        if (groupModeration.allowed(session.me)) showMembers('admin')
        return
      case 'join': if (!selected) showJoin(); return
      case 'create': if (!selected) showCreate(); return
      case 'leave': {
        const room = current()
        if (!room || room.role === 'owner') return
        const applying = ['pending','rejected'].includes(room.status)
        const text = applying
          ? '本次申请将结束，已用的邀请码不会恢复。再次申请需要新的邀请码。'
          : '退出后将无法查看本群消息，原有发言和战绩留在本群。加入其他群需要新的邀请码。'+
            (session.me.ban?'临时封禁仍然有效，到期后可使用新邀请码重新申请。':room.status==='suspended' ? '原群的停用记录仍然有效。' : '重新加入本群需要新的邀请码。')
        target = room
        return confirm('leave',leaveLabel(),text,room.name,'confirmLeave',applying?'确认'+leaveLabel().slice(0,2):'确认退出',start==='leave'?'close':'list')
      }
      case 'confirmLeave':
        if (page === 'leave' && target && current()?.status === target.status && current().role !== 'owner') return enter('/api/rooms/leave',{expectedStatus:target.status})
        throw Error('群组状态已变化，请重新查看。')
    }
    if (!admin || !session.platformAdmin) return
    if (op === 'platform') return loadPlatform()
    if (op === 'ops') { void loadStatus();return }
    if (!platform) return
    const code = platform.codes.find(item => item.id === id && !item.revoked && !item.usedBy)
    const room = platform.rooms.find(item => item.id === id)
    switch (op) {
      case 'overview': return showPlatform()
      case 'limits': if (platform.limits) platformEditor(platform.limits); return
      case 'roomLimit': if (platform.limits && room) roomEditor(room); return
      case 'issue':
        await api('/api/platform/code',{})
        if (alive()) await loadPlatform()
        return
      case 'copy':
        if (code) {
          try { await navigator.clipboard.writeText(code.code) }
          catch { throw Error('无法复制，请选中开群码手动复制。') }
          if (alive()) toast('开群码已复制')
        }
        return
      case 'revoke':
        if (!code) return
        target = code
        return confirm('revoke','撤销开群码','撤销后，此码将不能再用于创建群组。',code.code,'confirmRevoke','确认撤销','overview')
      case 'confirmRevoke':
        if (page !== 'revoke' || !target) return
        await api('/api/platform/revoke',{id:target.id})
        if (alive()) await loadPlatform()
        return
      case 'pause':
        if (!room) return
        target = room
        return confirm('pause',room.paused?'恢复群组':'暂停群组',
          room.paused ? '恢复后，成员可按原有权限进入群组。' : '暂停后，本群成员将暂时无法查看和发送消息。群组数据会保留。',
          room.name,'confirmPause',room.paused?'确认恢复':'确认暂停','overview',!room.paused)
      case 'confirmPause': {
        if (page !== 'pause' || !target) return
        const roomId = target.id, paused = !target.paused
        await api('/api/platform/pause',{roomId,paused})
        if (session?.me?.id !== me || session.roomId !== selected) return
        if (selected === roomId && !inSettings) return reloadGroup()
        if (alive()) await loadPlatform()
      }
    }
  }
  async function run(task) {
    if (!alive() || busy) return
    busy = true
    root.setAttribute('aria-busy','true')
    const label=q('.groupError')
    if (label) label.textContent = ''
    try { await task() }
    catch (e) { if (alive()) q('.groupError').textContent = e.message || '连接失败，请稍后重试。' }
    finally { busy = false; root.removeAttribute('aria-busy') }
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-group]')
    if (!b) return
    const [op, id] = b.dataset.group.split(':')
    run(() => handle(op,Number(id)))
  })
  root.addEventListener('submit', e => {
    e.preventDefault()
    run(() => submitForm(e.target))
  })
  root.addEventListener('input', e => {
    e.stopPropagation()
    if (page === 'wallet') updateWallet()
    q('.groupError').textContent = ''
  })
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing && memberView) { e.preventDefault(); close() }
  })
  if (start==='leave' && current() && current().role!=='owner') run(()=>handle('leave'))
  else if (inSettings && admin) {
    if(start==='ops') void loadStatus()
    else {
      paint('platform','群组管理',notice('正在读取群组…'),'','close',iconButton('platform','RefreshCw','刷新'))
      run(loadPlatform)
    }
  }
  else if (start==='platform' && admin) { showList();run(loadPlatform) }
  else if (!selected && start==='join') showJoin()
  else if (!selected && start==='create') showCreate()
  else showList()
}
function historyNote(shared) {
  return shared ? '按当前设置，审核通过后可查看入群前的消息。' : '按当前设置，审核通过后只能查看入群后的消息。'
}
