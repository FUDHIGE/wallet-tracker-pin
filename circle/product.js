// The panel is a read-only view. No individual data or client-side analytics cache.
;(()=>{
  'use strict'
  const labels={
    hunt:['Search','高手寻踪','Wallet Finder'],hot:['TrendingUp','全网热搜','Trending'],
    alert:['Bell','强提醒','Alerts'], resonance:['Activity','共振面板','Resonance'],
    watch:['Eye','贴身盯防','Wallet Watch'], pump:['Megaphone','PUMP 喊单','Pump Callouts'],
    ai:['Sparkles','AI 翻译','AI translation'],chat:['MessageCircleMore','群组聊天','Group chat'],
    call:['Flag','实盘 Call','Verified Calls'],coins:['Coins','按币查看','Tokens'],rank:['Trophy','Call 榜','Call board']
  }
  const events={
    hunt_start:['发起扫描','Scans started'],hunt_ok:['完成扫描','Scans completed'],hunt_export:['导出','Exports'],hot_view:['打开热搜','Views'],
    alert_enable:['已启用','Enabled'],alert_rule:['新建规则','Rules created'],alert_hit:['触发提醒','Alerts triggered'],
    resonance_enable:['已启用','Enabled'],resonance_hit:['产生共振','Signals received'],resonance_open:['点击代币','Token clicks'],
    watch_enable:['已启用','Enabled'],watch_add:['添加钱包','Wallets added'],watch_view:['查看盯防','Views'],
    pump_open:['主动打开','Manual opens'],pump_try:['尝试发布','Attempts'],pump_ok:['发布成功','Confirmed'],
    ai_config:['已配置','Configured'],ai_ok:['生成成功','Completed'],
    chat_send:['发送成功','Sent'],chat_token:['分享代币','Token shares'],chat_wallet:['分享钱包','Wallet shares'],
    call_try:['发起 Call','Submitted'],call_ok:['核验成功','Verified'],
    coins_view:['打开按币页','Tab opens'],coins_open:['点击代币','Token clicks'],rank_view:['查看榜单','Board opens']
  }
  const tabs=[['概览','Overview'],['功能','Features'],['留存','Retention'],['版本','Versions']]
  const osNames={mac:'macOS',win:'Windows',linux:'Linux'}
  const count=n=>Number.isSafeInteger(n)&&n>=0
  const num=n=>count(n)?n.toLocaleString('en-US'):'—'
  const validRate=n=>Number.isFinite(n)&&n>=0&&n<=100
  const pct=n=>validRate(n)?Number(n.toFixed(1))+'%':'—'
  const day=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)?s.slice(5).replace('-','/'):'—'
  const bar=rate=>'<div class="pdTrack" aria-hidden="true"><i style="width:'+(validRate(rate)?rate:0)+'%"></i></div>'
  const quantity=n=>count(n)&&n>=100000?'<span title="'+num(n)+'">'+
    n.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1})+'</span>':num(n)
  function locale(){
    try{if(parent.WtpLang)return parent.WtpLang.en}catch{}
    return document.documentElement.lang==='en'
  }
  let dispose
  window.closeProductDashboard=()=>dispose?.()
  window.openProductDashboard=({close}={})=>{
    window.closeProductDashboard()
    const user=session?.me?.id,authorized=()=>!!user&&session?.platformAdmin===true&&session.me?.id===user
    if(!authorized())return false
    let en=locale(), source='platform',index=0,days=7,seq=0,ended=false,data=null,status='loading',localeSeq=0
    const tr=(zh,us)=>en?us:zh
    const root=document.createElement('dialog')
    root.id='productDashboard'
    root.setAttribute('aria-labelledby','pdTitle')
    root.setAttribute('data-verbatim','')
    document.getElementById('panel').appendChild(root)
    const storage=globalThis.chrome?.storage
    const disposeSelf=()=>{
      if(ended)return
      ended=true
      seq++
      data=null
      if(dispose===disposeSelf)dispose=null
      storage?.onChanged?.removeListener(languageChange)
      root.close()
      root.remove()
    }
    dispose=disposeSelf
    function back(){
      if(ended)return
      disposeSelf()
      close?.()
    }
    function active(){
      if(!authorized())back()
      return !ended
    }
    const small=(label,v)=>'<div><span>'+label+'</span><strong>'+v+'</strong></div>'
    const heading=(icon,label,extra='')=>'<h2>'+I(icon,16)+label+extra+'</h2>'
    const card=body=>'<div class="pdCard">'+body+'</div>'
    const note=text=>'<p class="pdNote">'+text+'</p>'
    const iconButton=(key,name,label)=>'<button type="button" data-pd="'+key+'" aria-label="'+label+'" title="'+label+'">'+I(name,17)+'</button>'
    const featureName=key=>labels[key][en?2:1]
    function methodology(){
      const notes=source==='platform'?
        note(tr('平台运营数据按香港时间汇总已有业务记录，包含旧版和未开启插件统计的账号。顶部为当前总数，新增按所选日期计算。','Platform totals use existing server records, including older versions and users who opted out of extension analytics. Current totals include additions shown for the selected dates. Dates use Hong Kong time.'))+
        note(tr('在群成员包括群主，排除待审核、未通过和停用的成员。新增成员按当前成员的入群记录创建日统计，可能早于审核通过日。','Members include owners and exclude pending, rejected and suspended accounts. New members are current members whose membership record began in this period. Approval may come later.'))+
        note(tr('群组活跃按发过可见消息的账号去重，只读不计入。发言含卡片和 Call，实盘 Call 仅计核验成功的记录，按发言日统计。各行可能重叠。','Group activity counts unique authors of visible messages, including shared cards. Reading alone is excluded. Verified Calls count on the message date. Rows can overlap.'))+
        (data.platform.loginCoverage?note(tr('统计覆盖率按统计期内有登录访问的账号去重，其中有主动操作并上报使用统计的计入分子。未上报的使用情况未知。覆盖率不代表安装量或同意率。','Coverage compares opt-in accounts reporting active use to all distinct authenticated visitors in this period. This measures neither installs nor consent.')):
        note(tr('统计覆盖率以群组活跃人数为分母，其中同期有主动操作并上报插件统计的人数为分子。插件数据通常每 15 分钟更新。','Coverage is the share of active group authors who also reported active extension use in the same period. Extension reports usually arrive every 15 minutes.'))):
        note(tr('仅统计已登录、自愿参与且有主动操作的账号。一个账号跨设备只计一人。后台提醒、自动刷新和开启状态本身不算活跃。',
          'Only signed-in participants who opted in and took action count. Each account counts once across devices. Alerts, refreshes and enabled settings alone do not count as activity.'))+
        note(tr('按香港时间统计，今天的数据仍在增加。首次活跃从参与统计后算起。未上报的账号不计入，无法由此推算总安装量。',
          'Days use Hong Kong time. Today is partial. New users are first observed after opt-in. Accounts with no reports are excluded, so this does not measure installs.'))+
        note(tr('服务端使用去标识化的账号标记去重。按日计数保留 62 天，首次活跃日期用于计算留存。统计不采集钱包地址、代币合约、聊天或喊单内容。','Pseudonymous account markers prevent double counting. Daily totals are kept for 62 days. First activity dates are saved to measure return visits. Wallet and token addresses, messages and callout text are excluded.'))
      return '<details class="pdInfo"><summary>'+I('Info',14)+tr('统计口径与隐私','Method & privacy')+I('ChevronDown',14)+'</summary>'+notes+'</details>'
    }
    function features(){
      return data.features.filter(f=>f&&Object.hasOwn(labels,f.key)).slice().sort((a,b)=>b.users-a.users)
    }
    function dailyPlot(key=''){
      const groups=source==='platform',series=groups?data.platform.trend:data.trend
      if(!Array.isArray(series)||series.length<2)return ''
      const value=s=>key?s.featureUsers?.[key]:s.active
      if(!series.every(s=>count(value(s))))return ''
      const high=Math.max(...series.map(value))
      if(!high)return ''
      const legend=key||groups?'':'<div class="pdLegend"><i></i>'+tr('回访','Returning')+'<i></i>'+tr('首次','New')+'</div>'
      const columns=series.map(s=>{
        const share=100*value(s)/high
        const first=legend&&s.active&&count(s.newUsers)?100*Math.min(1,s.newUsers/s.active):0
        return '<div style="height:'+share+'%"><i style="height:'+first+'%"></i></div>'
      }).join('')
      const title=groups?tr('每日发言人数','Daily authors'):key?tr('每日使用人数','Daily reach'):tr('每日活跃','Daily users')
      const dates=[0,Math.floor((series.length-1)/2),series.length-1].map(i=>'<span>'+day(series[i].day)+'</span>').join('')
      return '<div class="pdTrend"><div class="pdPlotHead"><b>'+title+'</b>'+legend+'</div>'+
        '<div class="pdChart"><div class="pdTicks"><span>'+quantity(high)+'</span><span>0</span></div>'+
        '<div class="pdPlot"><div class="pdBars" aria-hidden="true">'+columns+'</div>'+
        '<input type="range" data-series="'+key+'" aria-label="'+(key?featureName(key)+' · ':'')+title+'" min="0" max="'+(series.length-1)+'" value="'+(series.length-1)+'"></div>'+
        '<div class="pdDates">'+dates+'</div></div><div class="pdPlotDetail" aria-live="polite"></div></div>'
    }
    function inspect(input){
      const groups=source==='platform'
      const s=(groups?data?.platform?.trend:data?.trend)?.[input.valueAsNumber]
      if(!s)return
      const trend=input.closest('.pdTrend'),key=input.dataset.series
      const text=day(s.day)+'　'+(groups?tr('人数 ','Authors ')+num(s.active)+' · '+tr('消息 ','Messages ')+num(s.messages):
        key?tr('使用人数 ','Users ')+num(s.featureUsers[key]):
        tr('活跃 ','Active ')+num(s.active)+' · '+tr('首次 ','New ')+num(s.newUsers)+' · '+tr('回访 ','Returning ')+num(s.active-s.newUsers))
      input.setAttribute('aria-valuetext',text)
      trend.querySelector('.pdPlotDetail').textContent=text
      for(const [i,el] of trend.querySelectorAll('.pdBars>div').entries())el.classList.toggle('pdSelected',i===input.valueAsNumber)
    }
    function empty(){
      return '<div class="pdEmpty">'+I('ChartNoAxesCombined',24)+'<strong>'+tr('这段时间暂无参与数据','No activity reported')+'</strong>'+
        note(tr('参与统计的用户主动使用功能后，通常每 15 分钟汇总更新一次。','Activity from users who opt in is normally reported every 15 minutes.'))+'</div>'
    }
    function platform(){
      const p=data.platform
      if(!p?.coverage)return '<div class="pdEmpty">'+I('Globe',24)+'<strong>'+tr('当前服务器尚未提供运营数据','Platform totals are unavailable')+'</strong>'+
        note(tr('可切换到「插件使用」查看参与统计的用户数据。','Switch to Extension for activity from users who opted in.'))+'</div>'
      const total=(label,value,added)=>'<div><span>'+label+'</span><strong>'+quantity(value)+'</strong><span>'+tr('新增 ','New ')+quantity(added)+'</span></div>'
      const totals='<div class="pdTotals">'+total(tr('注册账号','Accounts'),p.registered,p.newRegistered)+
        total(tr('在群成员','Members'),p.joined,p.newJoined)+total(tr('群组','Groups'),p.groups,p.newGroups)+'</div>'
      const c=p.loginCoverage||p.coverage
      const sample=p.loginCoverage?
        c.total?tr('登录访问 '+num(c.total)+' 人，其中 '+num(c.covered)+' 人上报插件使用数据。',num(c.covered)+' of '+num(c.total)+' signed-in users reported extension use.'):
        tr('暂无已登录的访问账号，暂不计算覆盖率。','No authenticated visits in this period.'):
        c.total?tr('群组活跃 '+num(c.total)+' 人，其中 '+num(c.covered)+' 人上报插件使用数据。',num(c.covered)+' of '+num(c.total)+' active group authors reported extension use.'):
        tr('这段时间无人发言，暂不计算覆盖率。','No group messages in this period. Coverage is unavailable.')
      const coverage='<div class="pdCard pdCoverage">'+heading('ChartNoAxesCombined',tr('统计覆盖率','Reporting coverage'),'<strong>'+pct(c.rate)+'</strong>')+
        (c.total?bar(c.rate):'')+note(sample)+'</div>'
      const rows=[
        ['MessageCircleMore',tr('群组发言','Messages'),p.messages],
        ['Coins',tr('分享代币','Token shares'),p.tokens],
        ['Wallet',tr('分享钱包','Wallet shares'),p.wallets],
        ['Flag',tr('实盘 Call','Verified Calls'),p.calls]
      ].map(([icon,label,r])=>'<div class="pdGroupRow"><b>'+I(icon,15)+label+'</b><span>'+quantity(r?.users)+'</span><strong>'+quantity(r?.uses)+'</strong></div>').join('')
      return totals+coverage+card('<div class="pdGroupRow pdColumnTitle"><span>'+tr('群组互动','Activity')+'</span><span>'+tr('人数','Users')+'</span><span>'+tr('次数','Count')+'</span></div>'+rows+dailyPlot())+methodology()
    }
    function overview(){
      const o=data.overview
      const indicators='<div class="pdTotals">'+small(tr('今日活跃','Today'),quantity(o.dau))+small(tr('7 天活跃','7 days'),quantity(o.wau))+small(tr('30 天活跃','30 days'),quantity(o.mau))+'</div>'
      const top=features().filter(f=>f.users>0).slice(0,3)
      const avg=Number.isFinite(o.avgActions)&&o.active?+o.avgActions.toFixed(1):'—'
      const summary='<div class="pdStats">'+small(tr('活跃人数','Active'),quantity(o.active))+small(tr('首次活跃','New'),quantity(o.newUsers))+
        small(tr('主动操作','Actions'),quantity(o.actions))+small(tr('人均操作','Per user'),avg)+'</div>'
      return indicators+(!o.active?empty():card(summary+dailyPlot())+(!top.length?'':card(
        heading('ChartLine',tr('常用功能','Top features'),'<button type="button" data-pd="more">'+tr('全部','All')+I('ChevronRight',14)+'</button>')+
        top.map(f=>distribution(featureName(f.key),f)).join(''))))
    }
    function featureRows(){
      if(!data.overview.active)return empty()
      const rows=features().map(f=>{
        const name=featureName(f.key)
        const details=f.events.filter(e=>e&&Object.hasOwn(events,e.key)).map(e=>{
          const state=e.key.endsWith('_enable')||e.key==='ai_config'
          return '<div class="pdGrid pdEvent"><span>'+tr(...events[e.key])+'</span><span>'+quantity(e.users)+'</span><span>'+(state?'—':quantity(e.uses))+'</span></div>'
        }).join('')
        return '<details><summary class="pdGrid"><b>'+I(labels[f.key][0],15)+name+'</b><span>'+quantity(f.users)+'</span><span>'+quantity(f.uses)+
          '</span><strong>'+pct(f.rate)+I('ChevronDown',13)+'</strong></summary>'+details+dailyPlot(f.key)+'</details>'
      }).join('')
      return '<div class="pdCard pdList"><div class="pdGrid pdColumnTitle"><span>'+tr('功能','Feature')+'</span><span>'+tr('人数','Users')+'</span><span>'+
        tr('次数','Uses')+'</span><span>'+tr('使用率','Reach')+'</span></div>'+rows+'</div>'+
        note(tr('使用率为该功能使用人数占活跃人数的比例。展开查看触发、启用等明细。明细可能重叠，不能直接相加。',
          'Reach is the share of active users who used a feature. Expand for alerts, settings and other details. These may overlap.'))+
        '<details class="pdInfo"><summary>'+I('MousePointerClick',14)+tr('什么算一次使用？','What counts as a use?')+I('ChevronDown',14)+'</summary>'+
        note(tr('强提醒按新建规则，共振按点击代币，盯防按添加钱包或查看，PUMP 按主动打开，AI 按成功生成统计。',
          'Alerts count new rules, Resonance counts token clicks, Wallet Watch counts additions and views, Pump counts manual opens and AI counts completed translations.'))+
        (data.features.some(f=>f?.key==='hunt')?note(tr('高手寻踪按发起扫描，全网热搜按打开统计。自动刷新不计入。','Wallet Finder counts scan starts. Trending counts opens, excluding automatic refreshes.')):'')+
        note(tr('群聊按发送成功，实盘 Call 按发起，按币按查看或点击代币，榜单按打开统计。','Chat counts sent messages, Calls count submissions, Tokens counts views and token clicks, and the board counts opens.'))+'</details>'
    }
    function retention(){
      const rows=data.retention.filter(r=>[1,7,30].includes(r.days)).map(r=>{
        const title=tr(r.days===1?'次日留存':r.days+' 日留存','Day '+r.days)
        return '<div class="pdRetention"><div><b>'+title+'</b><strong>'+pct(r.rate)+'</strong></div>'+bar(r.rate)+
          note(r.eligible?tr(num(r.eligible)+' 人到达观察日，'+num(r.retained)+' 人当天活跃',num(r.retained)+' of '+num(r.eligible)+' active on day '+r.days):
            tr('暂无满 '+r.days+' 天的样本','No eligible users yet'))+'</div>'
      }).join('')
      return card(heading('History',tr('首次活跃后回访','Users who returned'))+rows)+
        note(tr('选定的日期是回访日。例如，昨天首次活跃、今天又有主动操作的用户，计入今天的次日留存。未到观察日显示「—」。',
          'The range covers return dates. Users first active yesterday who return today count toward today’s day 1 retention. A dash means no eligible users.'))
    }
    function distribution(name,r){
      return '<div class="pdDistribution"><div><b>'+name+'</b><span>'+num(r.users)+tr(' 人',r.users===1?' user':' users')+'</span><strong>'+pct(r.rate)+'</strong></div>'+bar(r.rate)+'</div>'
    }
    function versions(){
      if(!data.overview.active)return empty()
      const clients=data.versions.map(r=>distribution(typeof r.name==='string'&&/^\d{1,5}(\.\d{1,5}){3}$/.test(r.name)?
        esc(r.name==='2.9.1.47'?'2.9.1':r.name==='2.9.0.52'?'2.9.0':r.name.replace(/\.(\d+)$/,' beta.$1')):tr('其他','Other'),r)).join('')
      const devices=data.os.map(r=>distribution(Object.hasOwn(osNames,r.name)?osNames[r.name]:tr('其他','Other'),r)).join('')
      return card(heading('LayoutPanelLeft',tr('插件版本','Extension versions'))+clients)+card(heading('Globe',tr('操作系统','Operating systems'))+devices)+
        note(tr('每个账号取所选日期内最后一个活跃日上报的版本和系统。','Each account uses the version and OS reported on its last active day in the period.'))
    }
    function view(){
      if(status==='loading')return '<p class="pdState" role="status">'+tr('正在读取汇总数据…','Loading totals…')+'</p>'
      if(status!=='ready'){
        const message=status==='denied'?tr('请用平台管理员账号重新登录','Sign in as a platform administrator'):
          status==='older'?tr('当前服务还不支持产品数据','The server does not support analytics yet'):
          status==='limited'?tr('刷新过于频繁，请稍后重试','Please wait before refreshing'):
          tr('暂时无法读取产品数据','Analytics is unavailable')
        return '<div class="pdState" role="alert">'+message+'</div>'
      }
      if(source==='platform')return platform()
      const sample=data.overview.active||index===2?'<div class="pdSample">'+I('ShieldCheck',14)+tr('仅含自愿参与的用户 · 约 15 分钟更新','Opt-in only · Updates about every 15 min')+'</div>':''
      return sample+[overview,featureRows,retention,versions][index]()+methodology()
    }
    function render(){
      if(!active())return
      const focus=root.contains(document.activeElement)?document.activeElement.dataset.pd:null
      const title=tr('产品数据','Analytics')
      const time=data?new Date(data.asOf).toLocaleTimeString('en-GB',{timeZone:'Asia/Hong_Kong',hour:'2-digit',minute:'2-digit'}):''
      const range=data?days===1?day(data.today):day(data.trend[0]?.day)+' – '+day(data.today):''
      const pane=tabs.map((v,i)=>'<button type="button" data-pd="tab'+i+'" aria-pressed="'+(index===i)+'">'+tr(...v)+'</button>').join('')
      const sources=[['platform','Users',tr('运营数据','Platform')],['plugin','LayoutPanelLeft',tr('插件使用','Extension')]]
        .map(([key,icon,name])=>'<button type="button" data-pd="'+key+'" aria-pressed="'+(source===key)+'">'+I(icon,15)+name+'</button>').join('')
      const buttons=[1,7,30].map(n=>'<button type="button" data-pd="days'+n+'" aria-pressed="'+(days===n)+'">'+(n===1?tr('今天','Today'):tr(n+' 天',n+'d'))+'</button>').join('')
      root.lang=en?'en':'zh-CN'
      root.innerHTML='<div class="pdHead">'+iconButton('back','ChevronLeft',tr('返回设置','Back to settings'))+'<h1 id="pdTitle" tabindex="-1" autofocus>'+title+
        '</h1><span>'+time+' UTC+8</span>'+iconButton('refresh','RefreshCw',tr('刷新','Refresh'))+'</div>'+
        '<div class="pdSources" role="group" aria-label="'+title+'">'+sources+'</div>'+
        (source==='plugin'?'<div class="pdTabs" role="group" aria-label="'+tr('插件使用','Extension')+'">'+pane+'</div>':'')+
        '<div class="pdRange"><span>'+range+'</span><div role="group" aria-label="'+tr('日期范围','Date range')+'">'+buttons+'</div></div>'+
        '<div class="pdBody" tabindex="0">'+view()+'</div>'
      const refresh=root.querySelector('[data-pd=refresh]')
      refresh.disabled=status==='loading'
      for(const slider of root.querySelectorAll('input[data-series]'))inspect(slider)
      if(focus)Array.from(root.querySelectorAll('[data-pd]')).find(el=>el.dataset.pd===focus)?.focus({preventScroll:true})
    }
    async function load(){
      if(!active())return
      const request=++seq
      status='loading';data=null;render()
      try{
        const result=await api('/api/platform/status?view=product&days='+days+'&platform=1')
        if(ended||request!==seq||!active())return
        if(result?.product!==1)status='older'
        else if(result.days!==days||!result.overview||!count(result.asOf)||
            !['trend','features','retention','versions','os'].every(k=>Array.isArray(result[k])))status='failed'
        else{data=result;status='ready'}
        render()
      }catch(e){
        if(ended||request!==seq||!active())return
        data=null
        status=[401,403].includes(e.status)?'denied':e.status===429?'limited':'failed'
        render()
      }
    }
    function languageChange(changes,area){
      if(area!=='local'||!changes.wtpLanguage||ended)return
      localeSeq++
      const v=changes.wtpLanguage.newValue
      const next=v==='en'||v!=='zh-CN'&&!/^zh\b/i.test(globalThis.chrome?.i18n?.getUILanguage?.()||navigator.language)
      if(en!==next){en=next;render()}
    }
    root.addEventListener('keydown',e=>e.stopPropagation())
    root.addEventListener('cancel',e=>{e.preventDefault();back()})
    root.addEventListener('input',e=>{e.stopPropagation();if(e.target.type==='range')inspect(e.target)})
    root.addEventListener('pointermove',e=>{
      const input=e.target
      if(input.type!=='range'||e.pointerType!=='mouse'||e.buttons)return
      const dayIndex=Math.min(+input.max,Math.max(0,Math.floor((+input.max+1)*e.offsetX/input.clientWidth)))
      if(dayIndex!==input.valueAsNumber){input.value=dayIndex;inspect(input)}
    })
    root.addEventListener('click',e=>{
      e.stopPropagation()
      const k=e.target.closest('[data-pd]')?.dataset.pd
      if(!k||!active())return
      if(k==='back')return back()
      if(k==='refresh')return load()
      if(k==='platform'||k==='plugin'){
        if(source!==k){source=k;render()}
        return
      }
      if(/^days(1|7|30)$/.test(k)){
        if(+k.slice(4)===days)return
        days=+k.slice(4);return load()
      }
      if(k==='more'||/^tab[0-3]$/.test(k)){
        index=k==='more'?1:+k.slice(3)
        render()
        if(k==='more')root.querySelector('[data-pd=tab1]').focus()
      }
    })
    storage?.onChanged?.addListener(languageChange)
    storage?.local?.get('wtpLanguage').then(d=>{
      if(!ended&&!localeSeq&&d?.wtpLanguage)languageChange({wtpLanguage:{newValue:d.wtpLanguage}},'local')
    }).catch(()=>{})
    load()
    root.showModal()
    return true
  }
})()
