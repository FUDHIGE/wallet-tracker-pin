/* Account and owner panel. Uses the shell's icons, artwork and theme.
   User-supplied strings are escaped here. Session cookies belong to the API. */
(() => {
  'use strict'
  let active
  const chains = ['SOL', 'EVM']
  const statusText = {approved:'已通过',pending:'待审核',rejected:'已退回',active:'已入群',suspended:'已暂停',paused:'群组已暂停',none:'未入群'}
  const tone = {approved:'green',pending:'gold',rejected:'red',active:'green',suspended:'red'}
  const icon = chain => chain === 'SOL'
    ? '<svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 3h14l-3 4H1ZM1 8h14l3 4H4ZM4 13h14l-3 4H1Z" fill="#70ebc4"/><path d="M4 13h14l-3 4H1Z" fill="#9b6cff"/></svg>'
    : '<svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1 3 11l7 4 7-4ZM3 13l7 6 7-6-7 4Z" fill="#7996fc"/></svg>'
  function button(action, title, cls = 'link', attrs = '') {
    return `<button type="button" class="${cls}" data-member="${esc(action)}" ${attrs}>${title}</button>`
  }
  function badge(value) {
    return `<span class="small ${tone[value] || ''}">${esc(statusText[value] || value)}</span>`
  }
  function top(title, right = '', back = '') {
    return `<div class="top">${back ? button(back,I('ChevronLeft') + title,'back') : '<b class="title row">'+title+'</b>'}${right}</div>`
  }
  function steps(n, opening=false) {
    const labels = opening ? ['开群码','创建群组和账号'] : ['邀请码','群组账号','实盘钱包','人工审核']
    return '<div class="steps joinSteps">' + labels.map((label,i) =>
      `<span ${i === n ? 'aria-current="step"' : ''} class="${i < n ? 'done' : ''}">${i < n ? '✓' : i+1} ${label}</span>`).join('') + '</div>'
  }
  function field(key, title, placeholder, attrs, value = '', prefix = '', suffix = '') {
    return `<label for="mc-${key}" class="mc-label">${title}</label><div class="field">${prefix}<input required name="${key}" id="mc-${key}" placeholder="${esc(placeholder)}" value="${esc(value)}" ${attrs}>${suffix}</div>`
  }
  // An X-only account has a private placeholder login. It is not a public handle.
  const loginName=u=>u.username&&!/^m_[a-f0-9]{16}$/i.test(u.username)?'@'+esc(u.username):''
  const userLabel=u=>u.xHandle?'@'+esc(u.xHandle):loginName(u)||esc(u.name)
  function userHead(u) {
    const handle=xHandleLink(u.xHandle)||(loginName(u)?'群内 · '+esc(u.username):'')
    const avatar=u.xHandle?xPortrait(u.xAvatar):I('CircleUserRound',22)
    return `<div class="row mc-userHead">${avatar}<div class="grow"><b>${esc(u.name)}</b>${handle?'<div class="mc-meta">'+handle+'</div>':''}</div>${u.role === 'owner' ? '<span class="badge">群主</span>' : u.isAdmin ? groupModeration.tag : u.ban ? '<span class="gold small">临时封禁</span>' : badge(u.status)}</div>`
  }
  function walletLine(w) {
    return `<div class="between"><span class="row">${icon(w.chain)}<b>${esc(w.chain)}</b></span>${badge(w.status)}</div><code class="mc-address">${esc(w.address)}</code>`
  }
  function mount({root, session, api, onChange, onClose, view = 'auth', initialPage}) {
    destroy()
    let me = session.me
    const globalView=view==='global',tr=(zh,en)=>globalView?platformGate.tr(zh,en):zh
    const platform=globalView&&session.platformLogin===true
    const xExtras=()=>platform?{platform:true}:{}
    const owner = me?.role === 'owner', admitted = me?.status === 'active'
    const host = document.createElement('div')
    host.className = 'mc-screen'
    root.replaceChildren(host)
    root.inert = false
    const qs = selector => host.querySelector(selector)
    const alive = () => active?.host === host && host.isConnected
    let page, busy = false, admin = null, requestId = 0, confirmAction = '', notice = ''
    const manager=key=>groupModeration.allowed(me,key)
    let shortcut=initialPage?.userId?initialPage:null
    const mod=view==='admin' && manager() ? groupModeration.create({
      me,host,qs,button,userHead,walletLine,top,screen,api,alive,onChange,
      redraw:()=>adminPage(),refresh:text=>{notice=text;return fetchAdmin(true,'users')}
    }) : null
    const walletStats=new Map(),changeNetworks=new Map()
    let editChain = '', account = {username:'',name:'',password:''}, remember = canRememberCircle
    const fragment = new URLSearchParams(location.hash.slice(1))
    let firstRun
    let code = fragment.get('invite') || ''
    let invite = null
    const scope = title => '<div class="mc-scope">'+I('Users',15)+'<span>'+esc(title)+'</span></div>'
    if (fragment.has('setup') || fragment.has('invite')) {
      history.replaceState(history.state, '', location.pathname + location.search)
    }
    const address = {SOL:'',EVM:''}
    let replacing = ''
    const chosen = new Set(['SOL'])
    const exit = () => button('logout','退出登录')
    const bannerImage = () => '<div class="innHero" role="img" aria-label="雨中的客栈与红灯笼"></div>'
    const message = (msg, error=true) => {
      const label = qs('.mc-error')
      if (!label) return
      label.classList.toggle('mc-status',!error)
      label.textContent = msg
    }
    const errorText = err => err?.message || '暂时无法连接群组，请稍后重试。'
    const sendButton = title => `<div class="bottom"><button class="primary" type="submit">${title}</button></div>`
    // Keep every submit button outside the scroll region, with keyboard submit support.
    function screen(header, content, submit = '', before = '') {
      host.innerHTML = header + `<form method="post" class="mc-form"><div class="scroll area joinFlow">${content}</div>
        <div class="mc-error" role="status" aria-live="polite"></div>${before}${submit ? sendButton(submit) : ''}</form>`
    }
    // Only the group service exchanges authorization codes. The extension never receives X access tokens.
    const xLogo = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 2H22l-7.24 8.28L23.28 22h-6.67l-5.22-6.83L5.4 22H2.28l7.65-8.75L1.75 2h6.84l4.72 6.24ZM17.8 20h1.83L7.6 3.9H5.64Z"/></svg>'
    const canX=()=>!!(session.xLogin?.enabled && extensionPage && chrome.identity?.launchWebAuthFlow)
    const xCallback=()=>extensionPage && chrome.identity?.getRedirectURL?.('x')
    const xUnavailable=()=>!extensionPage ? '请在 Chrome 插件侧栏中使用 X 登录。'
      : !session.xLogin?.enabled ? '群组服务尚未配置 X 登录。' : '请重新加载插件并确认已启用身份验证权限。'
    const xStart=label=>button('xStart',xLogo+label,'mc-xLogin',canX()?'':'disabled')
    const xClose=()=>button('close',I('X',17),'icon','aria-label="关闭" title="关闭"')
    const xProfile=(x,linked=false)=>'<div class="row mc-xProfile">'+xPortrait(x.avatar)+
      '<div class="grow"><b>'+esc(x.name||'X 账号')+'</b><div class="mc-meta">'+xHandleLink(x.handle||x.username)+'</div></div>'+
      (linked?'<span class="badge">已绑定</span>':'')+'</div>'
    const myProfile=()=>session.xLogin?.handle
      ? {...me,xHandle:session.xLogin.handle,xAvatar:session.xLogin.avatar} : me
    let xVerified=null, xApplication=null
    function discardX(){
      if(xVerified)api('/api/x/cancel',{...xExtras(),intent:me?xVerified.action:'login',ticket:xVerified.ticket}).catch(()=>{})
      xVerified=xApplication=null
    }
    async function xRequest(path,body){
      try {return await api('/api/x/'+path,{...xExtras(),...body},{remember})}
      catch(e){
        // Recheck the original group session when it expires during the X popup.
        // A denied X grant must never log a valid group account out.
        if(me && [401,403].includes(e.status) && alive())await sync()
        if(alive() && path==='finish' && e.status===409 && /重新授权/.test(e.message)){
          discardX()
          display(me?(globalView?'platformBind':'xAccount'):invite?'xContinue':'xWelcome')
        }
        throw e
      }
    }
    // The code is only held in this mounted form. The service, not a prefix,
    // decides whether it opens a group or applies for a seat in an existing one.
    const cleanCode = value => value.replace(/[\s-]/g,'').toUpperCase()
    const xRemember = () => canRememberCircle
      ? '<label class="mc-check entryRemember"><input id="mc-xRemember" type="checkbox" '+(remember?'checked':'')+'>' + tr('在此设备保持登录 90 天','Stay signed in for 90 days')+'</label>' : ''
    const entryTitle = text => '<h2 class="entryTitle">'+esc(text)+'</h2>'
    const entrySteps = (step,opening=false) => {
      const titles=opening?['开群码','X 登录','群组名称']:['邀请码','X 登录','实盘钱包']
      return '<div class="entrySteps" aria-label="入群进度">'+titles.map((title,i)=>
        '<span'+(i===step?' aria-current="step"':'')+(i<=step?' class="on"':'')+'><b>'+
        (i<step?I('Check',12):i+1)+'</b>'+title+'</span>').join('<i></i>')+'</div>'
    }
    const entry = content => bannerImage()+'<div class="innEntry">'+content+'</div>'
    const entrySubmit = label => '<button type="submit" class="primary full entrySubmit">'+label+'</button>'
    function invitePage() {
      if(!capacityUI.admissionOpen(session))return display('xWelcome')
      const input='<label class="field entryCode" for="mc-code">'+I('Ticket',18)+
        '<input required id="mc-code" name="code" aria-label="邀请码或开群码" placeholder="粘贴收到的邀请码" '+
        'autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64" value="'+esc(code)+'"></label>'
      screen(top('群组'),entry(entryTitle('加入群组')+entrySteps(0)+input+
        entrySubmit('验证邀请码 '+I('ArrowRight',17))+
        '<p class="entryNote">没有邀请码？请向群主或管理员索取。</p>'+
        '<div class="entryMember">已有账号？'+button('xWelcome','直接登录')+'</div>'))
      const field=qs('#mc-code'),submit=qs('button[type=submit]')
      submit.disabled=!cleanCode(field.value)
      field.addEventListener('input',()=>{
        code=field.value
        submit.disabled=!cleanCode(code)
        message('')
      })
    }
    function globalWelcome(){
      const migration=platform?
        '<div class="entryAlternates">'+button('login',tr('未绑定 X 的老成员？关联原账号','Link an existing account without X'),'mc-xReturn')+'</div>':''
      const hero='<div class="innHero" role="img" aria-label="'+tr('猫宁古耐 · 水面之下','Morning Goodnight')+'"></div>'
      const disclosure='<div class="card"><b>'+I('ShieldCheck',16)+tr('登录用到哪些信息？','What is used for sign-in?')+'</b><p>'+
        tr('香港服务用 X ID 登录，昵称、头像和用户名用于个人资料。按账号代号保留最近访问日期 30 天，用于统计活跃人数。功能统计另行征求同意。','Our Hong Kong service uses your X ID to sign you in and your name, avatar and handle for your profile. We keep a pseudonymous last access date for 30 days to count active accounts. Feature analytics is optional.')+'</p></div>'
      screen('',hero+'<div id="globalWelcome" class="innEntry">'+entryTitle(tr('欢迎使用猫宁古耐','Welcome to Morning Goodnight'))+
        '<p class="entryHelp">'+tr('使用 X 登录，开启 GMGN 扩展工具箱。老成员会自动回到原群，保留原有记录与权限。','Sign in with X to unlock the GMGN toolkit. Returning members keep their group, history and permissions.')+'</p>'+
        xRemember()+xStart(tr('使用 X 登录','Sign in with X'))+
        (canX()?'':'<p class="entryHelp">'+esc(xUnavailable())+'</p>')+
        disclosure+migration+'</div>')
    }
    function platformBind(){
      if(!platform)return screen(top(tr('关联原账号','Link your account'),exit()),
        '<p class="entryHelp">'+tr('服务正在升级，稍后可关联原账号。已绑定的老账号可以照常登录。','Account linking will be available after the service update. Existing X accounts can sign in.')+'</p>')
      screen(top(tr('关联原账号','Link your account'),exit()),
        '<div class="card">'+userHead(me)+'</div><div class="innEntry">'+
        entryTitle(tr('用 X 继续登录','Continue with X'))+
        '<p class="entryHelp">'+tr('请用你本人的 X 账号绑定一次。原有群组、权限、发言和钱包保持不变，不会自动公开你的 X 资料。','Link your X account once. Your group, permissions, posts and wallets are preserved. Your X profile will not be displayed automatically.')+'</p>'+
        xStart(tr('授权并核对 X 账号','Verify my X account'))+
        (canX()?'':'<p class="entryHelp">'+esc(xUnavailable())+'</p>')+'</div>')
    }
    function platformConfirm(){
      const linking=!!me
      const copy=linking?tr('绑定后，此 X 账号将能登录原账号并使用它的全部权限。请确认是你本人。','This X account will gain access to your existing account and all its permissions. Confirm it belongs to you.'):
        tr('这个 X 账号还没有关联猫宁古耐。开通后无需邀请码即可使用工具，加入群组时再填写邀请码。','This X account is new to Morning Goodnight. Use tools without an invite and enter a code only when joining a group.')
      screen(top(tr('确认账号','Confirm account'),'','platformCancel'),
        xProfile(xVerified)+'<div class="innEntry">'+(linking?'<div class="card">'+userHead(me)+'</div>':'')+
        '<p class="entryHelp">'+copy+'</p>'+
        button('xConfirm',linking?tr('确认绑定原账号','Link my existing account'):tr('开通插件账号','Create account'),'primary full entrySubmit')+
        (!linking?'<div class="entryMember">'+button('login',tr('已有群组账号，先关联','Link my existing group account'))+'</div>':'')+'</div>')
    }
    function xWelcomePage() {
      if(globalView)return globalWelcome()
      const ready=canX(),open=capacityUI.admissionOpen(session)
      const desc=!open?'新成员加入已暂停，已有账号仍可登录。':
        '已入群或等待审核？登录原账号即可。'
      const password=button('login',I('LockKeyhole',15)+'账号密码登录',ready?'mc-xReturn':'primary full mc-passwordLogin')
      screen(top('群组','',open?'invite':''),entry(entryTitle('登录已有账号')+
        '<p class="entryHelp">'+desc+'</p>'+
        (ready?xStart('使用 X 登录')+xRemember():'<p class="entryHelp">'+esc(xUnavailable())+'</p>')+
        '<div class="entryAlternates">'+password+
        '<p class="entryNote">还没绑定 X？请先用原账号密码登录。</p>'+
        button('recover','用恢复码找回账号','link dv-recover')+'</div>'+
        (open?'<div class="entryMember">首次加入？'+button('invite','输入邀请码')+'</div>':'')))
    }
    function xContinuePage(){
      if(!invite||!code)return display('invite')
      const opening=invite.kind==='create'
      const group=opening?'创建新群组':invite.roomName
      screen(top('群组','','invite'),entry(entryTitle(opening?'确认创建群组':'确认加入的群组')+entrySteps(1,opening)+
        '<div class="entryRoom"><strong>'+esc(group)+'</strong><small>'+I('Check',14)+(opening?'开群码':'邀请码')+'有效</small></div>'+
        '<p class="entryHelp">'+(opening?'创建成功后你将成为群主。':'请核对群名。只有成功提交申请才会使用邀请码。')+'</p>'+
        xStart('使用 X 继续')+xRemember()+
        '<div class="entryMember">'+button('invite',I('ChevronLeft',14)+'更换'+(opening?'开群码':'邀请码'))+'</div>'+
        '<div class="entryAlt">'+button('signup','使用账号密码注册')+'</div>'))
    }
    function xAccountPage() {
      const x=session.xLogin
      const header=top('X 账号',xClose())
      if (x?.handle) {
        const options=x.name ?
          '<div class="mc-xOptions"><div class="between"><label for="mc-xNickname">群内昵称</label>'+
          button('xFollow','跟随 X','link')+'</div>'+
          '<div class="field">'+I('UserRound',15)+'<input id="mc-xNickname" autocomplete="off" maxlength="40" placeholder="'+esc(x.name)+'" value="'+esc(x.nickname)+'"></div>'+
          '<p class="mc-xNote">最多 20 个字。开启展示时，留空即可跟随 X。</p>'+
          '<label class="mc-check"><input type="checkbox" id="mc-xSharing" '+(x.sharing?'checked':'')+'><span>向本群展示 X 头像、昵称和 @用户名</span></label>'+
          '<p class="mc-xNote">关闭后仍可用 X 登录，群主仍可在审核时核对你的 X 账号。自定义昵称会保留。</p>'+
          button('xSave','保存设置','primary full')+'</div>' :
          '<p class="note">你的 X 资料尚未在群内展示。请先同步并核对，确认后才会展示给本群成员。</p>'
        return screen(header,xProfile(x,true)+options+
          '<div class="mc-xSync">'+xStart('同步 X 资料')+
          '<p class="mc-xNote">'+(!canX()?esc(xUnavailable()):x.name?'下次用 X 登录时也会自动更新资料。':'请使用上方已绑定的 X 账号授权。')+'</p></div>')
      }
      const help=canX() ? '<p class="note">授权后先核对 X 账号，再确认绑定。以后可以用 X 登录当前账号，也可继续使用密码。</p>'
        : '<p class="note">'+esc(xUnavailable())+'你仍可使用原账号和密码。</p>'
      const callback=xCallback()
      const setup=!canX() && session.platformAdmin && callback
        ? '<div class="card mc-xSetup"><div class="between"><b>OAuth 2.0 回调地址</b>'+
          button('xCopy',I('Copy',14)+'复制','link')+'</div><code id="mc-xCallback" class="mc-address">'+esc(callback)+'</code>'+
          '<p class="note">在 X 开发者控制台登记此地址，并在群组服务端配置 Client ID。完成后重新打开群组。</p></div>':''
      screen(header,'<div class="card">'+userHead(me)+'</div>'+help+setup+
        xStart('授权并核对 X 账号')+
        '<p class="mc-xNote">插件只读取 X 账号资料，不会发帖或发送私信。确认绑定后，本群成员将看到你的头像、昵称和 @用户名。</p>')
    }
    function xConfirmPage(){
      const syncing=xVerified.action==='sync'
      const keep=session.xLogin?.nickname||me.name
      const canKeep=[...keep].length<=20 && !/[<>"'&`]/.test(keep)
      screen(top(syncing?'核对 X 资料':'确认绑定',xClose()),xProfile(xVerified)+
        (syncing?'':'<h3>将关联以下群组账号</h3><div class="card">'+userHead(me)+'</div>'+
        '<p class="note">确认后，使用此 X 账号就能进入 '+userLabel(me)+'，并拥有该账号的'+
        (session.platformAdmin?'平台管理员权限和全部群组权限。':owner?'群主管理权限。':'群组权限。')+
        '请确认这是你本人的 X 账号。</p>')+
        '<p class="note">确认后，本群将展示你的 X 头像和 @用户名。钱包可见范围不变。</p>'+
        (canKeep?'<label class="mc-check"><input type="checkbox" id="mc-xKeepName" value="'+esc(keep)+'" '+(session.xLogin?.nickname?'checked':'')+'>'+
        '<span>保留当前群昵称「'+esc(keep)+'」</span></label>'+
        '<p class="mc-xNote">未勾选时，成员将看到你的 X 昵称。</p>':
          '<p class="mc-xNote">群昵称将跟随 X。同步后可在 X 账号中另设群昵称。</p>')+
        '<div class="mc-actions mc-xConfirmActions">'+button('close','取消','btn')+
        button('xConfirm',syncing?'确认同步并展示':'确认绑定','primary')+'</div>')
    }
    function xJoinPage() {
      if(!invite || !code || xVerified?.action!=='register')return display('invite')
      const opening=invite.kind==='create'
      const details=opening
        ?field('xRoomName','群组名称','输入 1–20 个字符','autocomplete="off" maxlength="40"','',I('Users',16))
        :field('xWallet','实盘钱包地址','输入 EVM 或 Solana 公开地址','autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="128"','',I('Wallet',16))+
         '<div class="small mc-xHint" aria-live="polite"></div>'
      screen(top('群组','','xBack'),entry(entryTitle(opening?'创建群组':'申请加入「'+invite.roomName+'」')+entrySteps(2,opening)+
        xProfile(xVerified)+details+
        '<label class="mc-check mc-xConsent"><input type="checkbox" id="mc-xConsent" required><span>同意向本群展示我的 X 头像、昵称和 @用户名。'+
        (opening?'':'同意群主或获授权的管理员核对 X 账号和公开钱包，并通过 GMGN 查询交易与余额，用于实盘 Call 核验和本人盈亏计算。')+
        '</span></label>'+(opening?'':'<p class="entryHistory">'+historyNote(invite.shareHistory)+'</p>')+
        '<div class="entryAlt">'+button('xBack','更换 X 账号')+'</div>'),opening?'确认创建群组':'提交入群申请')
      updateXJoin()
    }
    function updateXJoin() {
      const opening=invite?.kind==='create'
      const consent=qs('#mc-xConsent'),wallet=qs('#mc-xWallet'),room=qs('#mc-xRoomName')
      const value=wallet?.value.trim()||''
      const chain=validAddress('ETH',value)?'EVM':validAddress('SOL',value)?'SOL':''
      if(!opening){
        const hint=qs('.mc-xHint')
        hint.classList.toggle('green',!!chain)
        hint.textContent=chain?'✓ '+(chain==='SOL'?'Solana':chain)+' 地址格式正确':
          value?'请检查公开地址格式':'只填公开地址，请勿输入私钥或助记词。'
      }
      const enabled=consent.checked && !!code && (opening?room.value.trim():chain)
      qs('button[type=submit]').disabled=!enabled
      return enabled && {code,share:true,
        ...(opening?{roomName:room.value.trim()}:{wallets:[{chain,address:value}],consent:true})}
    }
    async function xCheck(){
      const payload=updateXJoin()
      if(!payload||!invite||xVerified?.action!=='register')return
      if([...(payload.roomName||'')].length>20)throw Error('群名不能超过 20 个字。')
      // Catch a revoked invitation, full group or changed disclosure during OAuth.
      // The final atomic server operation still revalidates and consumes the code.
      const expected=invite
      const resetInvite=()=>{
        if(!alive() || page!=='xJoin' || expected!==invite)return
        discardX()
        invite=null
        display('invite')
      }
      let checked
      try{checked=await api('/api/check-invite',{code:payload.code})}
      catch(e){
        if([403,409].includes(e.status))resetInvite()
        throw e
      }
      if(!alive() || page!=='xJoin' || expected!==invite || JSON.stringify(updateXJoin())!==JSON.stringify(payload))return
      if(checked.kind!==expected.kind || checked.roomId!==expected.roomId ||
          checked.roomName!==expected.roomName || checked.shareHistory!==expected.shareHistory){
        resetInvite()
        throw Error('群组信息已变化，请重新验证邀请码。')
      }
      xApplication=payload
      try{await xFinish()}
      catch(e){
        if([403,409].includes(e.status) && /邀请码|开群码|名额|招募|已满/.test(e.message))resetInvite()
        throw e
      }finally{xApplication=null}
    }
    function xURL(value){
      try {return new URL(value)} catch {return null}
    }
    function xAuthorization(flow,redirect){
      const url=xURL(flow.url)
      if (!url || url.origin!=='https://x.com' || url.pathname!=='/i/oauth2/authorize' ||
          url.username || url.password || url.hash || !validTicket(flow.state) || !validTicket(flow.proof) ||
          url.href.includes(flow.proof))throw Error('X 授权地址无效，请重新尝试。')
      const read=k=>url.searchParams.getAll(k).length===1?url.searchParams.get(k):''
      if(read('state')!==flow.state || read('redirect_uri')!==redirect || !read('client_id') ||
         read('response_type')!=='code' || read('code_challenge_method')!=='S256' ||
         !validTicket(read('code_challenge')) || read('scope').trim().split(/\s+/).sort().join(' ')!=='tweet.read users.read')
        throw Error('X 登录配置不匹配，请联系平台管理员。')
      return url.href
    }
    async function xAuthorize() {
      if(!canX())throw Error(xUnavailable())
      const intent=!me?'login':session.xLogin?.handle?'sync':'bind',redirect=xCallback(),token=sessionToken
      if(!redirect || redirect!==session.xLogin.callback)throw Error('X 回调地址与插件不匹配，请联系平台管理员。')
      const flow=await xRequest('start',{intent})
      const input={intent,state:flow.state,proof:flow.proof}
      let exchanged=false
      try {
        if(!alive())return
        const url=xAuthorization(flow,redirect)
        message('请在 X 窗口确认授权。',false)
        let result
        try {result=await chrome.identity.launchWebAuthFlow({url,interactive:true})}
        catch {throw Error('X 授权已关闭或未完成，请重试。')}
        if(!alive())return
        if(token!==sessionToken)throw Error('群组账号已变更，请重新登录。')
        const callback=xURL(result)
        if(!callback || callback.origin+callback.pathname!==redirect || callback.username || callback.password ||
           callback.hash || callback.searchParams.getAll('state').length!==1 || callback.searchParams.get('state')!==flow.state)
          throw Error('X 授权校验未通过，请重新登录。')
        if(callback.searchParams.has('error'))throw Error(tr('未获得 X 授权，请重试。','X authorization was canceled. Try again.'))
        const codes=callback.searchParams.getAll('code')
        if(codes.length!==1||!codes[0])throw Error('未获得 X 授权码，请重试。')
        message('正在核对 X 身份…',false)
        const verified=await xRequest('exchange',{...input,code:codes[0]})
        exchanged=true
        if(!alive()){
          api('/api/x/cancel',{...xExtras(),intent,ticket:verified.ticket}).catch(()=>{})
          return
        }
        if(token!==sessionToken || !(me ? verified.action===intent : ['login','register'].includes(verified.action)) ||
           !verified.ticket || !/^[A-Za-z0-9_]{1,15}$/.test(verified.username||''))throw Error('X 身份已变更，请重新授权。')
        xVerified=verified
        if(verified.action==='login')return xFinish()
        if(verified.action==='register' && !capacityUI.admissionOpen(session)){
          discardX()
          throw Error(tr('平台已暂停新成员加入，请使用已绑定的 X 或原有账号登录。','New accounts are paused. Sign in with an existing account.'))
        }
        if(globalView){
          if(!platform){
            discardX()
            throw Error(tr('服务正在升级，新账号请稍后重试。已绑定的老账号可以照常登录。','New accounts will be available after the service update. Existing X accounts can sign in.'))
          }
          return display('platformConfirm')
        }
        if(verified.action==='register' && (!invite || page!=='xContinue')){
          discardX()
          throw Error('此 X 尚未绑定群组账号。已有账号请用密码登录，首次加入请先输入邀请码。')
        }
        return display(me?'xConfirm':'xJoin')
      } finally {
        if(!exchanged)api('/api/x/cancel',{...xExtras(),...input}).catch(()=>{})
      }
    }
    async function xFinish(){
      if(!xVerified || (xVerified.action==='register' && !xApplication && !platform))return
      const keep=qs('#mc-xKeepName')
      const intent=me?xVerified.action:'login'
      const body={intent,ticket:xVerified.ticket,...xApplication,
        ...(platform?{share:false}:me?{share:true,nickname:keep?.checked?keep.value:''}:{})}
      const result=await xRequest('finish',body)
      if(!alive())return
      if(globalView){
        xApplication=xVerified=null
        return onChange()
      }
      if(me){
        session.xLogin=result.xLogin
        xVerified=null
        display('xAccount')
        message(intent==='sync'?'已同步 X 资料，当前群内展示已开启。':'绑定成功。原账号、聊天记录和权限均已保留。',false)
        await sync()
      }else{
        xApplication=xVerified=null
        await onChange()
      }
    }
    async function saveXProfile(){
      const nickname=qs('#mc-xNickname').value.trim()
      const sharing=qs('#mc-xSharing').checked
      if([...nickname].length>20)throw Error('群内昵称最多 20 个字。')
      const result=await xRequest('profile',{nickname,sharing})
      if(!alive())return
      session.xLogin=result.xLogin
      display('xAccount')
      message(sharing?'已保存群内展示设置。':'已隐藏群内 X 资料。',false)
      await sync()
    }

    fragment.delete("setup")
    fragment.delete("invite")
    function accountPage() {
      const setup = page === 'setup' && firstRun, login = page === 'login', opening = page === 'signup' && invite?.kind === 'create'
      const header = setup ? setup.header :
        login ? globalView ? top(tr('关联原账号','Link existing account'),'','xWelcome') : top('登录群组',capacityUI.admissionOpen(session)?button('invite','使用邀请码注册'):'','xWelcome') : top(opening ? '创建群组' : '注册账号',button('login','已有账号？登录'),'invite') + steps(1,opening)
      const intro = setup ? setup.intro()
        : login ? globalView ? '<p class="note">'+tr('仅供还未绑定 X 的老成员使用。验证原密码后，再绑定你的 X 账号。','For members without a linked X account. Verify your old password, then link X.')+'</p>' : bannerImage() : opening
          ? '<div class="joinEyebrow">'+I('ShieldCheck')+' 开群码已验证</div>' +
            field('roomName','群组名称','输入 1–20 个字符','autocomplete="off" maxlength="40"','',I('Users',15))
          : scope('申请加入「'+(invite?.roomName || roomName)+'」')+'<p class="note">'+historyNote(invite?.shareHistory)+'</p>'
      screen(header, intro +
        field('username',tr('登录名','Username'), login ? tr('输入你的登录名','Enter your username') : '3–24 位字母、数字或下划线','autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="24" pattern="[a-zA-Z0-9_]{3,24}" title="3–24 位字母、数字或下划线"',account.username,I('AtSign',15)) +
        (login ? '' : field('name','昵称','群友将看到这个名字','autocomplete="nickname" maxlength="20"',account.name,I('UserRound',15))) +
        field('password',tr('密码','Password'),login ? tr('输入群组账号的密码','Enter your group account password') : '至少 8 位',`type="password" autocomplete="${login ? 'current-password' : 'new-password'}" minlength="8" maxlength="128"`,'',I('LockKeyhole',15),
          button('eye',I('Eye',15),'icon','aria-label="显示密码" title="显示密码"')) +
        (login ? button('recover',tr('用恢复码找回账号','Recover account'),'link dv-recover') : '<p class="note">一个账号同时只能加入一个群组。请记住登录名和密码，注册后可在账号设置中生成恢复码。</p>'),
        setup ? setup.label : login ? globalView?tr('验证原账号','Verify account'):'登录' : opening ? '注册并创建群组' : '下一步，填写实盘钱包 '+I('ArrowRight',15),
        canRememberCircle ? `<label class="mc-check"><input type="checkbox" id="mc-remember" ${remember?'checked':''}><span>${tr('在此设备保持登录 90 天','Stay signed in for 90 days')}</span></label>` : '')
      if (!login) qs('#mc-password').value = account.password
    }
    function walletPage() {
      const list = editChain ? [editChain] : chains
      const header = editChain ? top((replacing?'更换 ':'提交 ')+editChain+' 钱包','','status') : top('实盘钱包','','signup')+steps(2)
      const original=replacing?'<div class="card mc-change"><b>当前地址</b><code class="mc-address">'+esc(replacing)+'</code>'+
        '<div class="small">'+(owner?'确认更换后立即生效。':'审核通过前，原钱包继续生效。')+'历史 Call 仍归原地址，换绑后无法查旧钱包的实时盈亏。'+
        (editChain==='EVM'?'10 条 EVM 链共用此地址。':'')+'</div></div>':''
      screen(header, scope(editChain ? roomName : (invite?.roomName || roomName)) +
        (editChain ? '' : '<p class="small">'+historyNote(invite?.shareHistory)+'</p>')+
        (original||'<div class="row card">'+I('UserRound',19)+'<b class="ell">'+esc(me?.name || account.name)+'</b><small class="ell">'+userLabel(myProfile()||account)+'</small></div>')+
        `<p class="note">${replacing?'请核对新地址。':owner ? '仅绑定你自己的公开地址，绑定后即可发实盘 Call。' : editChain ? '钱包地址提交后由群主或获授权的管理员审核。' : '任选一个或两个钱包，任一通过即可入群。'}只填写公开地址，请勿输入私钥或助记词。</p>` +
        list.map(c => {
          const selected = chosen.has(c)
          const label = icon(c)+'<b>'+(c === 'SOL' ? 'Solana' : 'EVM')+'</b><small>'+(c === 'SOL' ? 'SOL' : '10 条 EVM 链')+'</small>'
          return `<div class="card walletChoice">
            ${editChain ? '<div class="row">'+label+'</div>' : button('chain:'+c,'<span class="check" aria-hidden="true">'+(selected ? I('Check',12) : '')+'</span>'+label,'mc-wallet full','aria-pressed="'+selected+'" aria-controls="mc-field-'+c+'"')}
            <div id="mc-field-${c}" ${selected ? '' : 'hidden'}>
              <div class="field"><textarea ${selected ? 'required' : 'disabled'} id="mc-${c}" name="${c}" aria-label="${c} 钱包公开地址" placeholder="填入 ${c} 公开地址" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="128">${esc(address[c])}</textarea></div>
              <div class="small" id="mc-check-${c}" aria-live="polite"></div>
            </div></div>`
        }).join('') + '<p class="small">公开资料无法证明钱包控制权。</p>',
        replacing?(owner?'确认更换并立即生效':'提交换绑申请'):owner?'绑定实盘钱包':editChain ? '提交审核' : '提交入群申请',
        '<label class="mc-check"><input type="checkbox" id="mc-consent" required><span>我同意群主或获授权的管理员审核我的公开钱包和 X 账号，并通过 GMGN 查询交易与余额，用于实盘 Call 核验和本人的盈亏计算。</span></label>')
      updateWallet()
    }
    function updateWallet() {
      for (const c of chains) {
        const el = qs('#mc-'+c)
        if (!el) continue
        const raw = el.value.trim()
        const same = replacing && networks.normalize(c,raw)===replacing
        const valid = !same && validAddress(c === 'EVM' ? 'ETH' : 'SOL',raw)
        const hint = same ? '新地址与当前钱包相同' : c === 'EVM' ? '输入以 0x 开头的 42 位地址' : '输入 32–44 位 Solana 地址'
        el.setCustomValidity(!el.disabled && raw && !valid ? hint : '')
        const label = qs('#mc-check-'+c)
        label.textContent = valid ? '✓ 地址格式正确' : hint
        label.className = 'small '+(valid ? 'green' : raw ? 'red' : '')
      }
      qs('button[type=submit]').disabled = !chosen.size || !qs('#mc-consent').checked ||
        !!(replacing && !qs('#mc-'+editChain).validity.valid)
    }
    function walletControls(w) {
      const item=w.change
      if(item?.status==='pending')return '<div class="mc-change"><div class="between"><span class="small gold">换绑待审核</span>'+
        button('cancelChange:'+w.chain+':'+item.id,'撤回申请')+'</div><code class="mc-address">'+esc(item.address)+'</code>'+
        '<div class="small">通过前，原钱包继续生效。</div></div>'
      return '<div class="between">'+(item?.status==='rejected'?'<span class="small">换绑已退回，原钱包有效</span>':'<span></span>')+
        button('replace:'+w.chain,'更换钱包','link','aria-label="更换 '+w.chain+' 钱包"')+'</div>'
    }
    function platformJoinPage(){
      const open=capacityUI.admissionOpen(session)
      const departure=window.moderationState?.departure?.(session)
      const input='<label class="field entryCode" for="mc-code">'+I('Ticket',18)+
        '<input required id="mc-code" name="code" aria-label="群组邀请码" placeholder="粘贴群组邀请码" '+
        'autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64" value="'+esc(code)+'"></label>'
      screen(top('群组',button('devices',I('LockKeyhole',15)+' 登录设备')),
        entry(entryTitle('加入群组')+
        '<p class="entryHelp">已登录 '+esc('@'+session.xLogin.handle)+'，每个账号只能加入一个群组。</p>'+
        (departure?'<p class="note">'+departure+'</p>':'')+
        (open?input+entrySubmit('验证邀请码 '+I('ArrowRight',17))+
          '<p class="entryNote">入群后即可讨论，首次实盘 Call 再绑定钱包。</p>':'<p class="note">平台已暂停新成员加入。</p>')+
        '<div class="entryMember">'+button('groups:create','使用开群码创建群组')+'</div>'+
        '<div class="entryAlt">'+exit()+'</div>'))
      if(!open)return
      const field=qs('#mc-code'),submit=qs('button[type=submit]')
      submit.disabled=!cleanCode(code)
      field.addEventListener('input',()=>{code=field.value;submit.disabled=!cleanCode(code);message('')})
    }
    function joinConfirm(){
      screen(top('群组','','platformJoin'),entry(entryTitle('确认加入群组')+
        '<div class="entryRoom"><strong>'+esc(invite.roomName)+'</strong><small>'+I('Check',14)+'邀请码有效</small></div>'+
        '<p class="entryHelp">'+(invite.shareHistory?'可查看入群前的历史消息。':'只能查看入群后的新消息。')+
        '聊天无需绑定钱包。</p>'+xProfile(session.xLogin,true)+
        '<p class="entryHelp">选择展示时，群成员将看到你的 X 头像、昵称和 @用户名。隐藏后群主和获授权的管理员仍可核对你的 X 账号。</p>'+
        entrySubmit('加入并展示 X 资料')+
        '<div class="entryAlt">'+button('joinPrivate','隐藏 X 资料并加入')+'</div>'))
    }
    async function joinPlatform(share){
      if(page!=='joinConfirm'||!code||!invite||!me||session.roomId)return
      const checked=await api('/api/check-invite',{code})
      if(!alive())return
      if(checked.kind!=='join'||checked.roomId!==invite.roomId||checked.roomName!==invite.roomName||
         checked.shareHistory!==invite.shareHistory){
        display('platformJoin')
        throw Error('群组信息已变化，请重新验证邀请码。')
      }
      await api('/api/rooms/join',{code,inviteOnly:true,share})
      if(alive())reloadGroup()
    }
    function statusPage() {
      const suspended = me.status === 'suspended'
      const paused = me.status === 'paused'
      const empty = me.status === 'none'
      const waiting = me.status === 'pending'
      let main = !empty ? button('groups',I('Users',16)+'<span class="grow ell">'+esc(roomName)+'</span><span class="mc-info">群组资料'+I('ChevronRight',14)+'</span>', 'mc-rooms') : ''
      if (!admitted) {
        const heading = empty ? '还没有加入群组' : paused ? '群组已暂停' : suspended ? (me.ban?'临时封禁中':'入群权限已暂停') : waiting ? '等待群主审核' : '申请已退回'
        const open=capacityUI.admissionOpen(session)
        const emptyNote=open?'一个账号同时只能加入一个群组。':'平台已暂停新成员加入。'
        const desc = empty ? (window.moderationState?.departure?.(session)||emptyNote) : paused ? '群组恢复后即可重新进入。' : suspended ? (window.moderationState?.ban?.(session)||'请联系群主恢复权限，或退出本群。') : waiting ? '群主或获授权的管理员审核通过任一钱包后即可入群。'+historyNote(session.shareHistory) : '可以修改公开地址后重新提交，或放弃本次申请。'
        main += '<div class="center"><div class="circle '+(empty ? 'green' : waiting ? 'gold' : 'red')+'">'+I(empty ? 'Users' : waiting ? 'Clock' : 'CircleAlert',26)+'</div><h2>'+heading+'</h2><p class="note">'+desc+'</p></div>'
        if (empty) main += '<div class="mc-entry">'+button('groups:join',I('Ticket',16)+'使用邀请码加入','primary full',open?'':'disabled')+button('groups:create',I('Plus',16)+'使用开群码创建','btn full')+'</div>'
        if (!extensionPage && session.platformAdmin) main += button('groups:platform',I('ShieldCheck',16)+'平台管理','sub full')
      }
      main += '<div class="card">'+userHead(myProfile())+'</div>'
      main += button('devices',I('LockKeyhole',15)+'登录设备与恢复码'+I('ChevronRight',14),'between full dv-link')
      if (!suspended && !paused && !empty) {
        main += '<h3>实盘钱包</h3><p class="small mc-walletLimit">'+(admitted?'聊天无需钱包，实盘 Call 需先绑定钱包。':'')+
          '可绑定 1 个 SOL 地址和 1 个 EVM 地址。10 条 EVM 链共用同一地址。</p><div class="card">' + chains.map(c=>{
          const w = me.wallets.find(x=>x.chain===c)
          const edit = !w || w.status==='rejected'
          return `<div>${w ? walletLine(w) : '<div class="row">'+icon(c)+'<b>'+c+'</b><small>尚未添加</small></div>'}
            ${edit ? button('edit:'+c,w?'修改后重新提交':'添加 '+c+' 钱包') : admitted && w.status==='approved' ? walletControls(w) : ''}</div>`
        }).join('<div class="sep"></div>')+'</div>'
      }
      if (!owner && !empty && !admitted) main += button('groups:leave',waiting?'撤回申请':me.status==='rejected'?'放弃申请':'退出群组','link full mc-danger')
      if (admitted) main += '<div class="card mc-callPrefs">'+callPrefs()+'</div><div class="gap"></div>'+button('logout',I('LogOut',15)+' 退出登录','btn full')
      screen(top(admitted ? '我的账号' : waiting || me.status==='rejected' ? '入群申请' : '群组',admitted ? button('refresh',I('RefreshCw',14)+' 刷新') : exit(),admitted?'close':'') +
        (waiting ? steps(3) : ''),main,'',
        admitted || empty ? '' : '<div class="bottom">'+button('refresh',I('RefreshCw',15)+' 刷新状态','primary')+'</div>')
    }
    const supportsCalls = s => typeof s?.autoCall==='boolean' && Number.isFinite(s.minBuyUsd)
    const upgrade = '<div class="note">请更新并重启群组服务后再设置实盘 Call。普通聊天不受影响。</div>'
    function callPrefs() {
      if (!supportsCalls(session)) return '<b>自动识别实盘 Call</b>'+upgrade
      if(session.callModeChosen===false)return modePicker((id,text)=>button('callMode:'+id,text,'modeChoice'),session.minBuyUsd)
      const enabled=session.autoCall
      const explanation=!enabled ? '已关闭。仍可手动发送实盘 Call。'
        : !me.wallets.some(w=>w.status==='approved') ? '钱包通过审核前，只发送普通消息。'
        : '输入合约地址默认只讨论。其他带币消息和卡片会自动核验对应链的已审核钱包，勾选「默认只讨论」后，本机在本群持续跳过核验，直到你取消勾选。通过后群内可见 Call 标记，首 Call 可参与排名。'
      return button('autoCall','<b>自动识别实盘 Call</b>'+sw(enabled),'between full mc-callToggle',
        'role="switch" aria-checked="'+enabled+'" aria-describedby="mc-callHint"')+
        '<div id="mc-callHint" class="note">'+explanation+'</div>'+
        '<div class="small">本轮累计买入 ≥ '+session.minBuyUsd+' U · 发言时仍持有</div>'
    }
    function callRules() {
      const title='<h3>实盘 Call 规则</h3>'
      if(!supportsCalls(session))return title+upgrade
      return title+'<div class="card mc-rulesCard">'+
        '<div class="between wrap"><label for="mc-minBuyUsd">最低买入金额</label><small class="mc-currentLimit"></small></div>'+
        '<div class="row mc-ruleInput"><div class="field grow"><input id="mc-minBuyUsd" inputmode="decimal" autocomplete="off" aria-describedby="mc-ruleNote" value="'+session.minBuyUsd+'"><b>U</b></div>'+
        '<button type="submit" id="mc-saveCallRules" class="primary">保存</button></div>'+
        '<p class="note" id="mc-ruleNote">按发言前本轮累计买入金额核验，清仓后重新累计。设为 0 仍须实际买入，并在发言时持有。</p>'+
        '<small>保存后仅对新消息生效，历史记录不变。</small></div>'
    }
    function showLimit() {
      const label=qs('.mc-currentLimit')
      if(label)label.textContent='当前 '+session.minBuyUsd+' U'
    }
    async function saveSetting(path,body,key,value) {
      const saved=await api(path,{...body,asUser:me.id})
      if(!alive() || activeId!==me.id || session.me?.id!==me.id)return false
      if(!supportsCalls(saved)||saved[key]!==value)throw Error('未能确认保存结果，请刷新后重试。')
      session[key]=value
      return true
    }
    async function saveRules() {
      const input=qs('#mc-minBuyUsd')
      if(!input||!owner||!supportsCalls(session))return
      const text=input.value.trim(),minBuyUsd=Number(text)
      if(!/^(?:\d+|\d*\.\d{1,2})$/.test(text)||minBuyUsd>100000000){
        input.focus()
        return message('请输入 0 至 100000000 之间的金额，最多保留两位小数。')
      }
      input.readOnly=true
      try {
        if(!await saveSetting('/api/admin/call-rules',{minBuyUsd},'minBuyUsd',minBuyUsd))return
        input.value=input.defaultValue=String(minBuyUsd)
        showLimit()
        message('最低买入金额已保存为 '+minBuyUsd+' U',false)
      } finally {input.readOnly=false}
    }
    const inReview = w=>w.status==='pending'&&manager('review')||w.change?.status==='pending'&&manager('wallet')
    const pendingUsers = () => admin.users.filter(u =>
      (owner||u.id!==me.id&&u.role!=='owner'&&!u.isAdmin) && u.status !== 'suspended' && u.wallets?.some(inReview))
    function historyControl() {
      if (typeof admin.shareHistory!=='boolean') return ''
      const enabled=admin.shareHistory, target=enabled?'off':'on'
      const explain=enabled?'新成员能查看入群前的全部消息。':'新成员只能查看入群后的消息。'
      const consent=confirmAction==='history:'+target
        ? '<div class="note">'+(enabled?'关闭后，之后通过的成员无法查看旧消息。':'开启后，之后通过的成员可查看本群全部旧消息。请先告知现有成员。')+'</div>'+
          '<div class="mc-actions">'+button('cancel','取消','btn')+button('confirmHistory:'+target, enabled?'确认关闭':'确认共享','primary')+'</div>'
        : ''
      return '<div class="card mc-history">'+button('history:'+target,'<b>新成员可查看历史消息</b>'+sw(enabled),'between full mc-callToggle','role="switch" aria-checked="'+enabled+'" aria-describedby="mc-historyHint"')+
        '<div id="mc-historyHint" class="small">'+explain+'仅影响今后通过的申请。</div>'+consent+'</div>'
    }
    function reviewList() {
      const pending = pendingUsers()
      if (!pending.length) return `<div class="center card"><div class="circle green">${I('CircleCheck',25)}</div>
        <h3>没有待审核的申请</h3><p class="note">有新申请时，可以在这里逐个审核。</p>${manager('invite')?button('invites','管理邀请码 '+I('ArrowRight',14)):''}</div>`
      return '<p class="note">入群申请任一钱包通过即可。换绑通过后仅更新钱包，保留历史战绩。</p><div class="mc-list">'+pending.map(u =>
        '<div class="card">'+userHead(u)+u.wallets.filter(inReview).map(w=>{
          const ref = u.id+':'+w.chain
          const item=w.change?.status==='pending'?w.change:null
          const netList=w.chain==='SOL'?['SOL']:networks.verification.filter(n=>n!=='SOL'&&supportsVerification(n,session))
          const stats=netList.map(n=>walletStats.get(u.id+':'+n+':'+(item?.address||w.address))||'').filter(Boolean).join('<br>')
          const selected=item&&netList.includes(changeNetworks.get(item.id))?changeNetworks.get(item.id):netList[0]
          const choose=item?'<div class="row mc-changeQuery"><small>近 7 天</small>'+
            (netList.length===1?'<b>SOL</b>':'<select data-wallet-request="'+item.id+'" data-applicant="'+u.id+'" aria-label="新钱包查询网络">'+
              netList.map(n=>netOption(n,selected)).join('')+'</select>')+
            button('checkStats:'+u.id+':'+selected,'查询')+'</div>':
            '<div class="row wrap"><small>近 7 天</small>'+netList.map(n=>button('checkStats:'+u.id+':'+n,netLabel(n)+' 查询')).join('')+'</div>'
          const inspect=session.marketReady?choose+(stats?'<small>'+stats+'</small>':''):''
          if(item)return '<div class="sep"></div><div class="mc-changeReview"><div class="row">'+icon(w.chain)+'<b>'+esc(w.chain)+' 换绑申请</b></div>'+
            '<div class="small">当前地址</div><code class="mc-address">'+esc(w.address)+'</code>'+
            '<div class="mc-change"><b class="small green">新地址</b><code class="mc-address">'+esc(item.address)+'</code>'+inspect+'</div>'+
            '<div class="mc-actions">'+button('rejectChange:'+ref,'退回换绑','btn')+
            button('approveChange:'+ref,'通过换绑','primary')+'</div></div>'
          return '<div class="sep"></div>'+walletLine(w)+inspect+'<div class="mc-actions">'+
            button('reject:'+ref,'退回','btn')+button('approve:'+ref,I('Check',14)+' 通过','primary')+'</div>'
        }).join('')+'</div>').join('')+'</div>'
    }
    let limitsEditor=null
    function inviteBlock(l=admin?.limits) {
      if(!l)return ''
      if(!capacityUI.admissionOpen(l))return '平台已暂停新成员加入'
      if(!l.recruiting)return '本群已暂停招募'
      if(l.used>=l.memberLimit)return '本群名额已满'
      if(l.available<=0)return '平台名额已满'
      return ''
    }
    function recruitmentSummary() {
      const l=admin.limits
      if(!l)return ''
      const reason=inviteBlock(l)
      return button('recruit','<span class="grow"><b>招募设置</b><small>已占 '+esc(l.used)+' / '+esc(l.memberLimit)+
        '　'+(reason?'<span class="gold">'+reason+'</span>':'可招 '+esc(l.available)+' 人')+'</small></span>'+I('ChevronRight',16),'capSummary')
    }
    function recruitmentStatus() {
      const l=admin.limits,reason=inviteBlock(l)
      return '<b>已占 '+esc(l.used)+' / '+esc(l.memberLimit)+'</b><span class="'+(reason?'gold':'green')+'">'+
        (reason||'可招 '+esc(l.available)+' 人')+'</span>'
    }
    function recruitmentPage() {
      const l=admin.limits
      limitsEditor.initial=l
      screen(top('招募设置',button('refresh',I('RefreshCw',14)+' 刷新'),'backLimits'),
        scope(roomName)+'<div class="between wrap mc-capStatus">'+recruitmentStatus()+'</div>'+
        '<div class="capCard">'+capacityUI.number('memberLimit','本群人数上限',l.memberLimit,'平台分配 '+esc(l.hardLimit)+' 人')+
        capacityUI.toggle('recruiting','允许招募',l.recruiting,'关闭后暂停发码和新入群申请')+'</div>'+
        '<p class="note">群主、成员和待审核申请各占一个名额。退回全部申请或停用成员会释放名额。实际可招人数还受平台剩余名额限制。</p>'+
        '<p class="note gold mc-admissionHint" '+(capacityUI.admissionOpen(l)?'hidden':'')+'>本群开启招募后，仍需等待平台恢复。</p>','保存设置')
    }
    async function saveRecruitment(form) {
      const changes=capacityUI.changes(form,limitsEditor.initial,['memberLimit','recruiting'])
      if(!changes)return display(limitsEditor.back)
      if(changes.memberLimit>admin.limits.hardLimit || changes.memberLimit<admin.limits.used) {
        qs('#cap-memberLimit').focus()
        throw Error('人数上限应在 '+admin.limits.used+' 至 '+admin.limits.hardLimit+' 之间。')
      }
      await api('/api/admin/limits',{...changes,asUser:me.id})
      if(!alive())return
      notice='招募设置已保存'
      await fetchAdmin(true,limitsEditor.back)
    }
    const available = item => !item.usedBy && !item.revoked
    const inviteDate = time => new Date(time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
    const presets = [1,5,10,20,50,100]
    const validQuantity = value=>(manager('batch')||value==='1')&&/^([1-9]\d?|100)$/.test(value)
    let quantity = '1', pendingBatch = null, shownBatches = 10
    const expanded = new Set()
    function inviteRow(it) {
      const active = available(it)
      const confirmed = confirmAction === 'revoke:'+it.id
      const usedBy = admin.users.find(u=>u.id===it.usedBy)
      const state = it.revoked ? '已撤销' : it.usedBy ? '已使用'+(usedBy ? ' · '+userLabel(usedBy) : ' · 成员 #'+esc(it.usedBy)) : inviteBlock()?'未使用':'可使用'
      const actions = active && (owner||it.issuedBy===me.id) ? '<div class="mc-codeActions">'+(confirmed
        ? button('cancel','取消','mut')+button('confirmRevoke:'+it.id,'确认撤销','mc-danger')
        : button('copy:'+it.id,I('Copy',14)+'复制','ok','aria-label="复制邀请码" title="复制邀请码"')+
          button('revoke:'+it.id,'撤销','mut','title="撤销此邀请码"'))+'</div>' : ''
      return '<div class="mc-inviteRow"><div class="grow"><b class="mc-code '+(active?'mc-key':'mut')+'">'+esc(it.code)+
        '</b><small class="'+(active?'ok':'')+'">'+state+(owner&&it.issuerName?' · '+esc(it.issuerName)+' 发放':'')+(it.batchId?'':' <time>'+esc(inviteDate(it.createdAt))+'</time>')+'</small></div>'+actions+'</div>'
    }
    function inviteList() {
      const invites = [...admin.invites].sort((a,b)=>b.id-a.id)
      const batches = new Map()
      for (const item of invites) {
        const key = item.batchId || 'legacy'
        if (!batches.has(key)) batches.set(key,[])
        batches.get(key).push(item)
      }
      const generator = !manager('batch')?'<section class="mc-issue card"><input id="mc-inviteCount" type="hidden" value="1">'+
        button('generate',I('Plus',15)+'生成邀请码','primary full','disabled')+'<small>'+(inviteBlock()||'每次生成 1 个邀请码，提交入群申请后失效。')+'</small></section>':'<section class="mc-issue card"><div class="between"><label for="mc-inviteCount">'+
        '邀请人数</label><small>每次 1–100 人</small></div><div class="mc-qty">'+
        presets.map(n=>button('qty:'+n,n,'','aria-label="'+n+' 人" aria-pressed="'+(quantity===String(n))+'"')).join('')+
        '</div><div class="mc-generate"><label class="mc-qtyInput"><input id="mc-inviteCount" type="text" '+
        'autocomplete="off" inputmode="numeric" aria-label="邀请人数" value="'+esc(quantity)+'" placeholder="自定"><span>人</span></label>'+
        button('generate',I('Plus',15)+'生成邀请码','primary','disabled')+'</div>'+
        '<small>'+(inviteBlock()?'暂时不能发码，已生成的未用邀请码仍会保留。':'每人一码，提交申请后失效。发码不占名额。')+'</small></section>'
      if (!invites.length) return generator+'<div class="hint">还没有发出过邀请码。</div>'
      const numBatches=batches.size-Number(batches.has('legacy'))
      let rank=numBatches
      const list = [...batches].slice(0,shownBatches).map(([key,items],index)=>{
        const usable=items.filter(available).length, first=items[0]
        const legacy=key==='legacy'
        const title=legacy?'历史邀请码':'第 '+(rank--)+' 批'
        const date=legacy?'':'<time>'+esc(inviteDate(first.createdAt))+'</time>'
        const copy=legacy || !usable || items.length===1 ? '' :
          button(index===0?'copyBatch':'copyBatch:'+first.id,I('Copy',13)+'复制本批','mc-copyBatch',
            'data-batch="'+esc(key)+'" title="只复制本批仍可用的 '+usable+' 个码，每行一个"')
        const more=items.length>10 ? button('expandCodes:'+first.id,expanded.has(key)?'收起':('展开其余 '+(items.length-10)+' 个'),'link full','aria-expanded="'+expanded.has(key)+'"') : ''
        const rows=expanded.has(key)?items:items.slice(0,10)
        return '<section class="mc-batch"><div class="mc-batchHead"><div class="grow"><b>'+esc(title)+
          '</b><small>'+usable+'/'+items.length+(inviteBlock()?' 未用':' 可用')+'</small>'+date+'</div>'+copy+'</div>'+
          rows.map(inviteRow).join('')+more+'</section>'
      }).join('')
      const moreBatches=batches.size>shownBatches ? button('moreBatches','查看更多批次','btn full') : ''
      return generator+'<div class="mc-issued between"><b>邀请码记录</b><small>'+(inviteBlock()?'未用 ':'可用 ')+invites.filter(available).length+' · 共 '+invites.length+' 个</small></div>'+list+moreBatches
    }
    function setQuantity(value) {
      const valid=validQuantity(value)
      quantity=value
      const field=qs('#mc-inviteCount')
      if(field.value!==quantity)field.value=quantity
      field.setAttribute('aria-invalid',String(!valid))
      for (const b of host.querySelectorAll('.mc-qty button')) b.setAttribute('aria-pressed',String(b.dataset.member==='qty:'+quantity))
      qs('[data-member=generate]').disabled=!valid||!!inviteBlock()
      if(!valid)message('请输入 1 到 100 之间的整数。')
    }
    async function issueInvites() {
      if(inviteBlock())return message(inviteBlock()+'，暂时不能发码。')
      if(!validQuantity(quantity)) return message('请输入 1 到 100 之间的整数。')
      const count=Number(quantity)
      // A transport error could occur after commit. Reuse the ID on retry.
      if(pendingBatch?.count!==count)pendingBatch={count,requestId:crypto.randomUUID()}
      const order=pendingBatch
      const control=qs('[data-member=generate]')
      control.textContent='正在生成…'
      control.disabled=true
      try {
        const batch=await api('/api/admin/invite-batch',order)
        if(!alive())return
        if(batch.batchId!==order.requestId || batch.invites?.length!==count)
          throw Error('请刷新核对本批邀请码。')
        pendingBatch=null
        // A successful write need not wait for a second network request.
        requestId++
        admin.invites=batch.invites.concat(admin.invites.filter(i=>i.batchId!==batch.batchId))
        confirmAction=''
        notice='已生成邀请码 · '+count+' 个'
        adminPage()
      } catch(e) {
        if(e.status && e.status<500)pendingBatch=null
        if(e.status===404)throw Error('请将群组服务一并更新到 beta.22。')
        if(!e.status || e.status>=500)throw Error('暂时无法确认结果。请刷新核对，或按原数量重试。')
        throw e
      } finally {
        if(control.isConnected){
          control.innerHTML=I('Plus',15)+'生成邀请码'
          setQuantity(quantity)
        }
      }
    }
    async function copyInvites(action,ref,batchId) {
      const whole=action==='copyBatch'
      if (whole && !batchId) return
      // Bind the click to the displayed batch even if another window issues codes.
      const current=++requestId
      const next=await api('/api/admin')
      if (!alive() || current!==requestId) return
      const codes=next.invites.filter(i=>available(i)&&(whole ? i.batchId===batchId : i.id===ref))
        .sort((a,b)=>b.id-a.id).map(i=>i.code)
      if(JSON.stringify(next.invites)!==JSON.stringify(admin.invites)){
        admin=next
        confirmAction=''
        adminPage(true)
      }
      if(!codes.length)throw Error(whole?'这批邀请码已用完或已撤销。':'该邀请码已使用或撤销。')
      const text=codes.join('\n')
      qs('.mc-copyFallback')?.remove()
      try { await navigator.clipboard.writeText(text) }
      catch {
        if(!alive())return
        const field=document.createElement('textarea')
        field.className='mc-copyFallback'
        field.readOnly=true
        field.setAttribute('aria-label','待复制的邀请码')
        field.value=text
        qs('.mc-error').before(field)
        field.focus()
        field.select()
        throw Error('未能自动复制，已选中邀请码，请手动复制。')
      }
      if(alive())message(whole?'已复制 '+codes.length+' 个可用邀请码，每行一个':'已复制邀请码',false)
    }
    function memberList() {
      const activeCount=admin.users.filter(u=>u.status==='active').length
      const members=admin.users.map(u=>{
        const suspended = u.status==='suspended', transfer=confirmAction==='transfer:'+u.id
        const eligible = u.status==='active'
        let options=''
        if(u.role!=='owner'){
          if(suspended) options=button('resume:'+u.id,'恢复权限','sub')
          else if(transfer && eligible) options=button('cancel','取消','btn')+button('confirmTransfer:'+u.id,'确认移交','btn mc-danger')
          else if(confirmAction==='suspend:'+u.id) options=button('cancel','取消','btn')+button('confirmSuspend:'+u.id,'确认暂停','btn mc-danger')
          else options=(eligible ? button('transfer:'+u.id,'移交群主','sub') : '')+button('suspend:'+u.id,'暂停权限','btn')
        }
        return '<div class="card">'+userHead(u)+u.wallets.map(w=>'<div class="sep"></div>'+walletLine(w)).join('')+
          (transfer && eligible ? '<p class="note">确认将「'+esc(roomName)+'」的群主身份移交给 '+userLabel(u)+'？你将成为普通成员，失去本群管理权限。</p>' : '')+
          (options?'<div class="mc-actions">'+options+'</div>':'')+'</div>'
      }).join('')
      const blocked=(admin.banned||[]).map(u=>
        '<div class="card"><div class="between"><div class="grow"><b>'+esc(u.name)+'</b><div class="mc-meta">'+loginName(u)+'</div></div>'+
        button('unban:'+u.id,'允许重新申请','sub')+'</div></div>').join('')
      return '<p class="note">已入群 '+activeCount+' 人。停用后无法查看或发送消息。</p><div class="mc-list">'+members+'</div>'+
        (blocked ? '<h3>已退出且仍停用</h3><div class="mc-list">'+blocked+'</div>' : '')
    }
    function adminPage(preserve = false) {
      const y = preserve ? qs('.scroll')?.scrollTop : 0
      const editing = preserve && page==='invites' && document.activeElement===qs('#mc-inviteCount')
      const caret = editing ? [document.activeElement.selectionStart,document.activeElement.selectionEnd] : null
      const searchActive=preserve && page==='users' && document.activeElement===qs('#gmSearch')
      const searchCaret=searchActive ? [document.activeElement.selectionStart,document.activeElement.selectionEnd] : null
      const header = top('<span class="mc-adminTitle">'+mod.title()+'<span class="mc-topGroup" title="'+esc(roomName)+'">'+esc(roomName)+'</span></span>',button('refresh',I('RefreshCw',14)+' 刷新'),'close')
      if (!admin) return screen(header, '<p class="note">正在读取成员和审核信息…</p>')
      if(page==='recruit'){
        if(owner&&admin.limits)return recruitmentPage()
        page=limitsEditor.back
      }
      const count = pendingUsers().length
      const tabs = []
      if(manager('review')||manager('wallet'))tabs.push(['review','待审核'+(count?' '+count:'')])
      if(manager('invite'))tabs.push(['invites','邀请码'])
      tabs.push(['users','成员管理'])
      if(owner)tabs.push(['callRules','Call 规则'])
      if(!tabs.some(([name])=>name===page))page=tabs[0][0]
      const modern=Array.isArray(admin.events)
      if(modern){
        mod.update(admin)
        if(shortcut){
          const {userId,messageId}=shortcut
          shortcut=null
          mod.select(userId,messageId)
          if(mod.active())return
        }
        if(mod.active())return mod.render()
      }
      const body = page==='invites' ? inviteList() : page==='users' ? (modern ? mod.list() : owner?memberList():'') :
        page==='callRules' ? callRules() : (owner?historyControl():'')+reviewList()
      screen(header + '<div class="tabs mc-tabs">' + tabs.map(([id,label]) =>
        button(id,label,'',page===id ? 'aria-current="page"' : '')).join('') + '</div>',
        (!owner||page==='callRules'?'':recruitmentSummary())+body)
      if(searchCaret && qs('#gmSearch')){
        qs('#gmSearch').focus({preventScroll:true})
        qs('#gmSearch').setSelectionRange(...searchCaret)
      }
      if(page==='invites'){
        setQuantity(quantity)
        if(caret){
          const field=qs('#mc-inviteCount')
          field.focus({preventScroll:true})
          field.setSelectionRange(...caret)
        }
      }
      if(y) qs('.scroll').scrollTop=y
      if(page==='callRules')showLimit()
      if(notice) message(notice,false)
    }
    async function fetchAdmin(force = false, returnPage = '') {
      if(!alive() || !manager() || view!=='admin' || (!force && (busy || confirmAction || mod.active()))) return
      const current = ++requestId
      try {
        const next = await api('/api/admin')
        if (!alive() || current!==requestId || (!force && (busy || confirmAction||mod.active()))) return
        if(!force && JSON.stringify(next)===JSON.stringify(admin)) return
        admin = next
        if(returnPage)page=returnPage
        // A membership event must not redraw the form under an active editor.
        if(!force && page==='recruit' && admin.limits){
          qs('.mc-capStatus').innerHTML=recruitmentStatus()
          qs('.mc-admissionHint').hidden=capacityUI.admissionOpen(admin.limits)
          return
        }
        if(page==='callRules' && qs('.mc-tabs')){
          const count=pendingUsers().length
          qs('[data-member="review"]').textContent='待审核'+(count?' '+count:'')
          return
        }
        adminPage(true)
      } catch (e) {
        if (alive() && current===requestId) {
          if(e.status===403){onClose();return toast('管理权限已变化，请重新查看')}
          if (!admin||force) screen(top(mod.title(),button('refresh','重新加载'),'close'),'<div class="hint">暂时无法读取成员资料。</div>')
          message(errorText(e))
        }
      }
    }
    function refresh(next) {
      if(!alive()||!me||next?.me?.id!==me.id)return
      if(view==='admin' && groupModeration.signature(me)!==groupModeration.signature(next.me)){
        onClose()
        return toast('管理权限已更新，请重新打开')
      }
      me=next.me
      if(!admitted){
        if(!busy && ['status','platformJoin'].includes(page) && ((me.status==='pending' && session.shareHistory!==next.shareHistory) ||
            (me.status==='none' && capacityUI.admissionOpen(session)!==capacityUI.admissionOpen(next)))) {
          session=next
          display(page)
        }
        return
      }
      const previous=session
      session=next
      if(!busy){
        if(page==='xAccount' && JSON.stringify(previous.xLogin)!==JSON.stringify(next.xLogin))display('xAccount')
        const upgraded=supportsCalls(previous)!==supportsCalls(next)
        if(page==='status' && (upgraded || previous.callModeChosen!==next.callModeChosen || previous.autoCall!==next.autoCall || previous.minBuyUsd!==next.minBuyUsd))
          qs('.mc-callPrefs').innerHTML=callPrefs()
        if(page==='callRules'){
          if(upgraded)adminPage(true)
          const input=qs('#mc-minBuyUsd')
          if(input && previous.minBuyUsd!==next.minBuyUsd){
            showLimit()
            if(input.value===input.defaultValue && document.activeElement!==input)
              input.value=input.defaultValue=String(next.minBuyUsd)
          }
        }
      }
      if(view==='admin'&&page==='review'&&!busy&&!confirmAction&&admin&&!mod.active()&&
         networks.verification.some(n=>supportsVerification(n,previous)!==supportsVerification(n,next)))adminPage(true)
      if(view==='admin')return fetchAdmin()
    }
    function display(next) {
      page = next
      notice = confirmAction = ''
      if (page==='platformJoin')return platformJoinPage()
      if (page==='joinConfirm')return joinConfirm()
      if (page==='platformConfirm')return platformConfirm()
      if (page==='platformBind')return platformBind()
      if (page==='xWelcome') return xWelcomePage()
      if (page==='xContinue') return xContinuePage()
      if (page==='xAccount') return xAccountPage()
      if (page==='xConfirm') return xConfirmPage()
      if (page==='xJoin') return xJoinPage()
      if (page==='invite') return invitePage()
      if (['login','signup','setup'].includes(page)) return accountPage()
      if (page==='wallet') return walletPage()
      if (page==='status') return statusPage()
      if (view==='admin' && manager()) adminPage()
    }
    async function submit(form) {
      const values = new FormData(form)
      const read = k=>String(values.get(k) || '').trim()
      if(page==='joinConfirm')return joinPlatform(true)
      if(page==='platformJoin'){
        const value=cleanCode(read('code'))
        if(!value)throw Error('请输入群组邀请码。')
        const result=await api('/api/check-invite',{code:value})
        if(!alive()||page!=='platformJoin'||cleanCode(qs('#mc-code').value)!==value)return
        if(result.kind!=='join'||!result.roomName)throw Error('这是开群码，请点击下方「使用开群码创建群组」。')
        code=value
        invite=result
        return display('joinConfirm')
      }
      if (page==='invite') {
        const value=cleanCode(read('code'))
        if(!value)throw Error('请输入邀请码。')
        const input=qs('#mc-code')
        const result=await api('/api/check-invite',{code:value})
        if(!alive()||page!=='invite'||cleanCode(input.value)!==value)return
        if(result.kind!=='create' && (result.kind!=='join'||!result.roomName))throw Error('请核对邀请码或开群码。')
        code=value
        invite=result
        display(canX()?'xContinue':'signup')
        return
      }
      if (page==='wallet') {
        const wallets = Array.from(chosen,chain=>({chain,address:read(chain)}))
        const payload = {wallets,consent:qs('#mc-consent').checked}
        if (!payload.consent || !wallets.length) throw Error('请选择钱包并确认审核授权。')
        if(replacing){
          await api('/api/wallet-change',{action:'request',chain:editChain,address:read(editChain),expectedAddress:replacing,
            consent:true,expectedRole:me.role,userId:me.id,asUser:me.id})
          toast(owner?'钱包已更换，历史 Call 保留原地址':'换绑已提交，审核前原钱包继续生效')
          return sync()
        }
        if (editChain) {
          await api('/api/wallets',payload)
          if(admitted){
            toast(owner?'已绑定，请返回聊天发起实盘 Call':'钱包已提交审核，期间可正常聊天')
            onClose()
            return sync()
          }
        }
        else await api('/api/register',{code,...account,...payload},{remember})
      } else {
        const username=read('username'), name=read('name'), password=String(values.get('password')||'')
        if (!password.trim() || [...password].length < 8) throw Error('请使用至少 8 位的密码。')
        remember=!!qs('#mc-remember')?.checked
        if (page==='login') {
          if(globalView&&!platform)throw Error('服务升级后再关联原账号')
          await api('/api/login',{username,password,...xExtras()},{remember})
        }
        else {
          if(!name)throw Error('请填写昵称。')
          if(page==='signup' && invite?.kind==='create') {
            const title = read('roomName')
            if (!title || [...title].length > 20) throw Error('群组名称请填写 1–20 个字符。')
            await api('/api/register',{code,roomName:title,username,name,password},{remember})
          } else if(page==='signup') {
            account={username,name,password}
            return display('wallet')
          } else if(page==='setup' && firstRun) {
            await firstRun.create(read,name,username,password)
          } else return
        }
      }
      if (!alive()) return
      firstRun = null
      code = account.password = ''
      await onChange()
    }
    async function adminAction(action,id,chain,target) {
      const ref = Number(id)
      if(action.startsWith('mod')&&admin?.events)return mod.action(action,id)
      if(['users','invites','review','callRules'].includes(action))return display(action)
      if(action==='recruit' && owner && admin?.limits){
        limitsEditor={back:page}
        return display('recruit')
      }
      if(action==='backLimits' && page==='recruit')return display(limitsEditor.back)
      const pendingWallet = walletChain => {
        const wallet=admin.users.find(u=>u.id===ref)?.wallets.find(w=>w.chain===walletChain && inReview(w))
        if (!wallet) throw Error('待审核的钱包已变化，请刷新。')
        return wallet
      }
      if(action==='checkStats'){
        if(!supportsVerification(chain,session))throw Error('当前服务暂不支持该网络的审核查询')
        const wallet=pendingWallet(chain==='SOL' ? 'SOL' : 'EVM')
        const check=wallet.change||wallet
        const s=await api('/api/admin/stats',{userId:ref,chain,changeId:wallet.change?.id,expectedAddress:check.address})
        if(!alive())return
        const ratio=s.winrate==null?'—':(100*s.winrate).toFixed(1)+'%'
        walletStats.set(id+':'+chain+':'+check.address,esc(chain+' 买 '+(s.buys??'—')+' / 卖 '+(s.sells??'—')+' · 胜率 '+ratio+' · 已实现 '+money(s.profit)))
        return adminPage(true)
      }
      if(page==='invites') {
        if(action==='qty' && presets.includes(ref))return setQuantity(id)
        if(action==='generate')return issueInvites()
        if(action==='copy'||action==='copyBatch')return copyInvites(action,ref,target.dataset.batch)
        if(action==='moreBatches'){shownBatches+=10;return adminPage(true)}
        if(action==='expandCodes'){
          const key=admin.invites.find(i=>i.id===ref)?.batchId || 'legacy'
          if(expanded.has(key))expanded.delete(key)
          else expanded.add(key)
          return adminPage(true)
        }
      }
      if(action==='confirmHistory' && confirmAction==='history:'+id){
        await api('/api/admin/history',{shareHistory:id==='on'})
        if(!alive())return
        confirmAction=''
        notice=id==='on'?'之后通过的成员可查看历史消息':'之后通过的成员仅可查看入群后的消息'
        return fetchAdmin(true)
      }
      if(action==='confirmTransfer' && confirmAction==='transfer:'+id){
        await api('/api/admin/transfer',{userId:ref})
        if(alive())await onChange()
        return
      }
      if(action==='unban' && admin.banned?.some(u=>u.id===ref)){
        await api('/api/admin/suspend',{userId:ref,suspended:false})
        notice='已解除停用，对方可用新邀请码申请。'
        return fetchAdmin(true)
      }
      if(['cancel','revoke','suspend','history','transfer'].includes(action)) {
        confirmAction=action==='cancel'?'':action+':'+id
        return adminPage(true)
      }
      if(action==='refresh') {
        confirmAction=''
        if(page==='callRules'){
          const next=await api('/api/me')
          if(!alive()||next.me?.id!==me.id)return
          Object.assign(session,{autoCall:next.autoCall,minBuyUsd:next.minBuyUsd})
          return adminPage(true)
        }
        return fetchAdmin(true)
      }
      if(action==='confirmRevoke' && confirmAction==='revoke:'+id) {
        await api('/api/admin/revoke',{id:ref})
        notice='已撤销邀请码'
      } else if(action==='resume' || (action==='confirmSuspend' && confirmAction==='suspend:'+id)) {
        await api('/api/admin/suspend',{userId:ref,suspended:action!=='resume'})
        notice=action==='resume'?'已恢复成员权限':'已暂停成员权限'
      } else if(action==='approveChange' || action==='rejectChange') {
        const w=pendingWallet(chain),item=w.change
        if(!item)throw Error('换绑申请已变化，请刷新。')
        await api('/api/wallet-change',{action:action==='approveChange'?'approve':'reject',userId:ref,asUser:me.id,chain,
          changeId:item.id,address:item.address,expectedAddress:w.address})
        notice=chain+(action==='approveChange'?' 钱包已换绑':' 换绑已退回，原钱包继续生效')
      } else if(action==='approve' || action==='reject') {
        await api('/api/admin/review',{userId:ref,chain,approve:action==='approve',
          expectedAddress:pendingWallet(chain).address,expectedShareHistory:admin.shareHistory})
        notice=chain+(action==='approve'?' 钱包已通过':' 钱包已退回')
      } else return
      confirmAction=''
      await fetchAdmin(true)
    }
    async function click([action,id,chain],target) {
      if(action==='devices'&&me)return window.deviceManager.open({onChange})
      if(action==='recover'&&!me)return window.deviceManager.recover(username=>{
        if(!alive())return
        account.username=username;account.password=''
        display('login');qs('#mc-password').focus()
      })
      notice=''
      if(action==='close')return onClose()
      if(action==='joinPrivate')return joinPlatform(false)
      if(action==='platformJoin'&&me&&!session.roomId)return display('platformJoin')
      if(action==='platformCancel'&&globalView){
        discardX()
        return display(me?'platformBind':'xWelcome')
      }
      if(action==='xWelcome' || action==='xBack'){
        discardX()
        if(action==='xBack' && invite)return display('xContinue')
        invite=null
        account.password=''
        return display('xWelcome')
      }
      if(action==='xStart' && ['xWelcome','xContinue','xAccount','platformBind'].includes(page))return xAuthorize()
      if(action==='xConfirm' && ['xConfirm','platformConfirm'].includes(page))return xFinish()
      if(action==='xSave' && page==='xAccount')return saveXProfile()
      if(action==='xFollow' && page==='xAccount'){
        const input=qs('#mc-xNickname')
        input.value=''
        input.focus()
        return message(qs('#mc-xSharing').checked?'保存后，群内昵称将跟随 X。':'开启展示并保存后，群内昵称将跟随 X。',false)
      }
      if(action==='xCopy' && page==='xAccount'){
        try {await navigator.clipboard.writeText(xCallback())}
        catch {throw Error('请选中回调地址并手动复制。')}
        if(alive())message('回调地址已复制。',false)
        return
      }
      if(action==='groups') return openGroups(id)
      if(action==='logout') {
        if(!confirm(tr('退出后插件功能和后台提醒将暂停。本机聊天缓存会清除，云端记录和本机草稿保留。确认退出？','Sign out and pause extension features and alerts? Local chat cache will be cleared. Cloud messages and drafts are kept.')))return
        await api('/api/logout',{})
        if(alive())await onChange()
        return
      }
      if(view==='admin' && manager())return adminAction(action,id,chain,target)
      if(action==='callMode' && admitted && page==='status' && session.callModeChosen===false && ['discuss','auto'].includes(id)){
        const enabled=id==='auto'
        if(!await saveSetting('/api/auto-call',{enabled,firstChoice:true},'autoCall',enabled))return
        session.callModeChosen=true
        qs('.mc-callPrefs').innerHTML=callPrefs()
        message(enabled?'已开启自动核验':'已选择仅讨论',false)
        await sync()
        return
      }
      if(action==='autoCall' && admitted && page==='status' && supportsCalls(session)) {
        const enabled=!session.autoCall
        if(!await saveSetting('/api/auto-call',{enabled},'autoCall',enabled))return
        qs('.mc-callPrefs').innerHTML=callPrefs()
        qs('[data-member="autoCall"]').focus({preventScroll:true})
        message(enabled?'已开启自动识别实盘 Call':'已关闭自动识别实盘 Call',false)
        return
      }
      if(action==='refresh')return onChange()
      if(action==='eye') {
        const p = qs('#mc-password'), hidden = p.type==='password'
        p.type=hidden?'text':'password'
        target.title=hidden?'隐藏密码':'显示密码'
        target.setAttribute('aria-label',target.title)
        target.innerHTML=I(hidden?'EyeOff':'Eye',15)
        return
      }
      if(action==='cancelChange' && admitted && page==='status'){
        const w=me.wallets.find(w=>w.chain===id)
        if(w?.change?.id!==Number(chain))throw Error('换绑申请已变化，请刷新。')
        await api('/api/wallet-change',{action:'cancel',userId:me.id,asUser:me.id,chain:id,
          changeId:w.change.id,address:w.change.address,expectedAddress:w.address})
        toast('已撤回换绑申请')
        return sync()
      }
      if((action==='edit'||action==='replace') && chains.includes(id)) {
        const wallet=me.wallets.find(w=>w.chain===id)
        if(action==='replace'&&(!admitted||wallet?.status!=='approved'||wallet.change?.status==='pending'))
          throw Error('钱包状态已变化，请重新核对。')
        replacing=action==='replace'?wallet.address:''
        editChain=id
        chosen.clear()
        chosen.add(id)
        address[id]=replacing?'':wallet?.address || ''
        return display('wallet')
      }
      if(action==='chain' && chains.includes(id)) {
        if(chosen.has(id))chosen.delete(id)
        else chosen.add(id)
        const on = chosen.has(id)
        target.setAttribute('aria-pressed',String(on))
        target.querySelector('.check').innerHTML=on?I('Check',12):''
        qs('#mc-field-'+id).hidden=!on
        const input=qs('#mc-'+id)
        input.disabled=!on
        input.required=on
        qs('#mc-consent').checked=false
        updateWallet()
        if(on)input.focus()
        return
      }
      if(action==='login'||action==='invite') {
        discardX()
        invite=null
        account.password=''
        chosen.clear()
        chosen.add('SOL')
        address.SOL = address.EVM = ''
      }
      if(['invite','login','signup','status'].includes(action))return display(action)
    }
    async function run(handler) {
      if (busy || !alive()) return
      busy=true
      const form=qs('form')
      const input=qs('#mc-inviteCount')
      if(input)input.readOnly=true
      form?.setAttribute('aria-busy','true')
      const locked=form?.querySelector('.innEntry')
      if(locked)form.inert=true
      message('')
      try {await handler()}
      catch(e) {if(alive())message(errorText(e))}
      finally {
        busy=false
        if(input)input.readOnly=false
        if(locked)form.inert=false
        form?.removeAttribute('aria-busy')
      }
    }
    host.addEventListener('click',e=>{
      const control=e.target.closest('[data-member]')
      if(!control)return
      e.preventDefault()
      e.stopPropagation()
      if(control.dataset.member==='generate' && e.detail>1)return
      run(()=>click(control.dataset.member.split(':'),control))
    })
    host.addEventListener('submit',e=>{
      e.preventDefault()
      if(page==='xJoin')return run(xCheck)
      if(page==='xAccount' && qs('#mc-xNickname'))return run(saveXProfile)
      if(page==='invites' && manager('invite') && view==='admin' && admin && qs('[data-member=generate]'))return run(issueInvites)
      if(page==='callRules' && owner && view==='admin')return run(saveRules)
      if(page==='recruit' && owner && view==='admin' && admin?.limits)return run(()=>saveRecruitment(e.target))
      if(['invite','login','signup','setup','wallet','platformJoin','joinConfirm'].includes(page))run(()=>submit(e.target))
    })
    function input(e) {
      if(view==='admin'&&page==='users')mod.input(e)
      if(page==='review' && e.target.matches('select[data-wallet-request]') && e.type==='change'){
        const target=e.target,net=target.value
        changeNetworks.set(Number(target.dataset.walletRequest),net)
        target.parentNode.querySelector('button').dataset.member='checkStats:'+target.dataset.applicant+':'+net
      }
      if(page==='invites' && e.target.id==='mc-inviteCount' && e.type==='input'){
        message('')
        return setQuantity(e.target.value)
      }
      if(e.target.id==='mc-xRemember')remember=e.target.checked
      if(page==='xAccount' && e.type==='input')message('')
      if(page==='xJoin'){
        if(e.type==='input' && ['mc-xRoomName','mc-xWallet'].includes(e.target.id)){qs('#mc-xConsent').checked=false;message('')}
        return updateXJoin()
      }
      if(e.target.id==='mc-remember')remember=e.target.checked
      if((e.target.id==='mc-minBuyUsd'||page==='recruit') && e.type==='input')message('')
      if(page!=='wallet')return
      if(chains.includes(e.target.name)){
        address[e.target.name]=e.target.value.trim()
        if(replacing && e.type==='input')qs('#mc-consent').checked=false
      }
      updateWallet()
    }
    host.addEventListener('input',input)
    host.addEventListener('change',input)
    host.addEventListener('keydown',e=>{
      e.stopPropagation()
      if (e.key==='Escape' && admitted && !busy && page!=='wallet') {
        if(mod?.active())return mod.goBack()
        if(page==='recruit')return display(limitsEditor.back)
        if (confirmAction) { confirmAction='';adminPage(true) }
        else onClose()
      }
    })
    active={host,refresh,cleanup(){
      window.deviceManager?.close()
      firstRun=null
      discardX()
      account.password=code=''
      host.remove()
    }}
    if(globalView)return display(me?'platformBind':'xWelcome')
    if(!me)return display(firstRun?'setup':capacityUI.admissionOpen(session)?'invite':'xWelcome')
    if(me.status==='none'&&!session.roomId&&session.platformLogin&&session.xLogin?.handle)return display('platformJoin')
    if(admitted&&view==='account'&&chains.includes(initialPage?.wallet)){
      const chain=initialPage.wallet
      const existing=me.wallets.find(w=>w.chain===chain)
      if(!existing||existing.status==='rejected'){
        editChain=chain
        chosen.clear();chosen.add(chain)
        address[chain]=existing?.address||''
        return display('wallet')
      }
    }
    if(admitted && view==='xAccount')return display('xAccount')
    if(!admitted || view!=='admin' || !manager())return display('status')
    display(shortcut?'users':initialPage==='invites'?'invites':'review')
    fetchAdmin()
  }
  function destroy() {
    active?.cleanup()
    active=null
  }
  window.membersUI={mount,destroy,refresh:next=>active?.refresh(next)}
})()
