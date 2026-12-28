// 一套跨标签页的工作队列。页面只能提交网页成交、管理关注名单或查看结果。
(()=>{
  const V=PveVault,A=PveAPI,fail=V.fail,local=chrome.storage.local;
  let pageTheme='',wallets=[],on=false,master=false,vault=null,configured=false,problem='',cooldown=0;
  let pulse,epoch=0,nextSlot=0,lastActivity=0,testing=false,generation=0;
  const viewers=new Map(), jobs=new Map(), running=new Set();
  const setup=chrome.runtime.getURL('pve-settings.html');
  const ready=(async()=>{
    const cfg=await local.get(['pveWallets','pveEnabled','enabled']);
    wallets=cfg.pveWallets||[];on=!!cfg.pveEnabled;master=cfg.enabled!==false;
    pageTheme=(await chrome.storage.session.get('pveTheme')).pveTheme||'';
    configured=!!await V.record('active');
    cooldown=(await chrome.storage.session.get('pveCooldown')).pveCooldown||0;
    if(configured)vault=await V.unlock().catch(()=>null);
  })();
  let writing=ready,managing=ready;
  function serial(fn,secure=false){
    const task=(secure?managing:writing).then(fn);
    if(secure)managing=task.catch(()=>{});else writing=task.catch(()=>{});
    return task;
  }
  function cancel(){
    epoch++;clearTimeout(pulse);pulse=null;
    for(const c of running)c.abort();
    running.clear();jobs.clear();
  }
  async function lock(reason=''){
    generation++;vault=null;problem=reason;cancel();await V.lock();
  }
  function trade(net,t,api=false){
    const ca=Pv.addr(net,t?.ca),ts=Pv.num(t?.ts),usd=Pv.num(t?.usd);
    if(!t||!ca||!['buy','sell'].includes(t.side)||!ts||ts<1e9||ts>Date.now()/1000+30||usd==null||usd<0)return null;
    return {ts,ca,usd,buy:t.side==='buy',symbol:Pv.clean(t.symbol,22)||Pv.short(ca),api,
      act:t.side==='buy'?(t.edge?'建仓':'买入'):(t.edge?'清仓':'卖出'),id:Pv.clean(t.id,220)};
  }
  async function update(m){
    const list=wallets.slice(),i=list.findIndex(w=>w.id===m.id);
    if(m.pve==='clearWallets'){
      await local.set({pveWallets:[]});wallets=[];cancel();return;
    }
    if(m.pve==='add'){
      const address=Pv.addr(m.net,m.address);
      if(!address)fail('请核对完整地址和所选网络');
      const id=m.net+':'+address;
      if(list.some(x=>x.id===id))return {duplicate:id};
      list.unshift({id,net:m.net,address});
    }else if(m.pve==='trades'){
      if(!on||!master||!Array.isArray(m.items))return;
      let changed=false;
      for(const item of m.items.slice(0,200)){
        const ix=list.findIndex(x=>x.id===item.id);
        if(ix<0)continue;
        const w=list[ix],t=trade(w.net,item.t);
        if(!t||w.last?.ts>=t.ts)continue;
        list[ix]={...w,last:t};changed=true;
        const job=jobs.get(w.id);
        if(job&&Date.now()-t.ts*1000<20000&&!job.cursor)job.due=Math.min(job.due,Date.now()+500);
      }
      if(!changed)return;
    }else{
      if(i<0)fail('钱包已移除');
      const w=list[i];
      if(m.pve==='tokens'){
        const clean=(arr,max)=>{
          if(!Array.isArray(arr)||arr.length>max)fail('请核对选择数量');
          const set=new Set(arr.map(x=>Pv.addr(w.net,x)));
          if(set.has(''))fail('代币地址不正确');
          return [...set];
        };
        const next={...w,filter:m.filter!==false,hiddenTokens:clean(m.hiddenTokens,500),
          picks:m.picks==null?null:clean(m.picks,3)};
        list[i]=next;
        const job=jobs.get(w.id);
        if((w.filter!==false)!==next.filter)jobs.delete(w.id);
        else if(job?.snap){
          const snap=job.snap;
          job.snap={...A.summarize([...snap.list,...snap.muted],next),at:snap.at};
        }
      }
      if(m.pve==='remove')list.splice(i,1);
      if(m.pve==='move'){
        const j=i+(m.up?-1:1);
        if(j>=0&&j<list.length)[list[i],list[j]]=[list[j],list[i]];
      }
    }
    await local.set({pveWallets:list});wallets=list;
    if(m.pve==='remove')jobs.delete(m.id);
    wake();
  }
  function interval(){
    let period=0;
    for(const [id,v] of viewers){
      if(Date.now()-v.at>6500){viewers.delete(id);continue}
      if(!v.fold)return 5000;
      period=30000;
    }
    return period;
  }
  function jobFor(w){
    if(!jobs.has(w.id))jobs.set(w.id,{due:0,rows:[],seen:new Set(),cursor:'',err:'',activity:0});
    return jobs.get(w.id);
  }
  function wake(ms=0){
    if(!pulse&&vault&&on&&master&&!testing&&interval()&&wallets.length)
      pulse=setTimeout(()=>{pulse=null;tick()},ms);
  }
  function limit(e){
    if(e.kind==='limit'){
      cooldown=Math.max(cooldown,e.until);
      chrome.storage.session.set({pveCooldown:cooldown}).catch(()=>{});
    }
  }
  async function request(cred,w,cursor,activity){
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);
    running.add(c);
    try{return await A.query(cred,w,cursor,activity,c.signal)}
    finally{clearTimeout(timer);running.delete(c)}
  }
  async function run(w,j,activity,period){
    const seq=epoch,started=Date.now();
    j.busy=true;
    if(!activity&&!j.cursor)j.start=started;
    try{
      const data=await request(vault.cred,w,j.cursor,activity);
      if(seq!==epoch||jobs.get(w.id)!==j)return;
      if(activity){
        const t=trade(w.net,data,true);
        if(t&&(!j.latest||j.latest.ts<t.ts))j.latest=t;
        return;
      }
      j.err='';
      j.rows.push(...data.items);
      if(data.next){
        if(j.seen.has(data.next)||j.seen.size>=99||data.next.length>1024)fail('持仓分页异常或超过 100 页');
        j.seen.add(data.next);j.cursor=data.next;j.due=started;return;
      }
      j.snap=A.summarize(j.rows,wallets.find(x=>x.id===w.id)||w);j.rows=[];j.cursor='';j.seen.clear();
      j.due=Math.max(j.start+period,started+350);
    }catch(e){
      if(seq!==epoch||jobs.get(w.id)!==j)return;
      limit(e);
      if(!activity&&e.kind==='auth'){await lock(e.message);return}
      if(!activity){
        j.err=e.public?e.message:'持仓读取失败';
        j.due=Date.now()+Math.max(period,10000);j.rows=[];j.cursor='';j.seen.clear();
      }
    }finally{j.busy=false}
  }
  function tick(){
    const now=Date.now(),period=interval();
    if(!vault||!on||!master||testing||!period||!wallets.length)return;
    if(vault.until<=now){lock();return}
    const delay=Math.max(nextSlot,cooldown)-now;
    if(delay>0||running.size>=5){wake(delay>0?Math.min(delay,2000):250);return}
    const pairs=wallets.map(w=>[w,jobFor(w)]).filter(([,j])=>!j.busy);
    let pair=pairs.filter(([,j])=>j.due<=now).sort((a,b)=>a[1].due-b[1].due)[0],activity=false;
    // 仅有空闲配额时补查交易，优先保证持仓。
    if(!pair&&period===5000&&now-lastActivity>=5000&&pairs.every(([,j])=>j.due-now>=630)){
      pair=pairs.filter(([,j])=>!j.cursor&&j.snap&&now-j.activity>30000).sort((a,b)=>a[1].activity-b[1].activity)[0];
      if(pair){activity=true;pair[1].activity=lastActivity=now}
    }
    if(!pair){wake(120);return}
    const gap=activity?630:410;
    nextSlot=now+gap;
    run(pair[0],pair[1],activity,period).catch(()=>{});wake(gap);
  }
  function view(m,tab,monitor){
    const before=interval();
    if((m.visible||monitor)&&on&&master)viewers.set(tab,{at:Date.now(),fold:!!m.fold});else viewers.delete(tab);
    const period=interval();
    if(period===5000&&before!==5000)for(const j of jobs.values())if(j.snap&&!j.err)j.due=Math.min(j.due,j.snap.at+5000);
    wake();
    const results={};
    if(vault&&on&&master&&m.visible&&!m.fold)for(const [id,j] of jobs){
      results[id]={snap:j.snap,err:j.err,partial:!!j.cursor,latest:j.latest};
    }
    return {...status(),results};
  }
  function status(){
    return {configured,connected:!!vault,until:vault?.until,problem,cooldown};
  }
  async function admin(m){
    switch(m.pve){
      case 'info':return {...status(),pub:(await V.record('pending'))?.pub||'',permitted:await A.permitted()};
      case 'generate':return V.generate(m.pass);
      case 'discard':return V.record('pending',null);
      case 'lock':return lock();
      case 'forget':
        await lock();await V.record('active',null);await V.record('pending',null);configured=false;
        await chrome.permissions.remove({origins:['https://openapi.gmgn.ai/*']});return;
      case 'unlock':{
        if(!await A.permitted())fail('请先授权 GMGN API 访问权限');
        const v=await V.unlock(m.pass);
        if(!v)fail('请先连接 GMGN API');
        cancel();vault=v;problem='';wake();return;
      }
      case 'connect':{
        const w={net:m.net,address:Pv.addr(m.net,m.address)};
        if(!w.address)fail('请填写测试用的公开钱包地址');
        if(cooldown>Date.now())fail('GMGN 限频中，请稍后重试');
        const seq=generation;
        testing=true;
        try{
          const pack=await V.prepare(m);
          await new Promise(ok=>setTimeout(ok,Math.max(0,nextSlot-Date.now())));
          if(generation!==seq||cooldown>Date.now())fail('连接已中止，请稍后再试');
          nextSlot=Date.now()+410;
          await request(pack.cred,w,'',false);
          if(generation!==seq)fail('连接已中止');
          cancel();vault=await V.commit(pack,!!m.generated);configured=true;problem='';
        }catch(e){limit(e);throw e}
        finally{testing=false;wake()}
        return;
      }
      default:fail('不支持的操作');
    }
  }
  async function dispatch(m,s,settings){
    await ready;
    if(vault&&vault.until<=Date.now())await lock();
    if(m.pve==='view'){
      if(!settings&&m.visible&&['dark','light'].includes(m.look)&&m.look!==pageTheme){
        pageTheme=m.look;
        await chrome.storage.session.set({pveTheme:pageTheme});
      }
      return {...view(m,s.tab?.id??s.documentId??'options',s.origin==='https://gmgn.ai'&&m.monitor===true),pageTheme};
    }
    if(m.pve==='settings')return chrome.runtime.openOptionsPage();
    if(['add','move','remove','trades','tokens'].includes(m.pve))return serial(()=>update(m));
    if(!settings)fail('请从插件设置页操作');
    if(m.pve==='clearWallets')return serial(()=>update(m));
    return serial(()=>admin(m),true);
  }
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(!m?.pve||s.id!==chrome.runtime.id||s.tab?.incognito)return;
    const settings=s.url?.split(/[?#]/)[0]===setup;
    const sidebar=s.url===chrome.runtime.getURL('popup.html?side=1')||s.url===chrome.runtime.getURL('popup.html');
    if(m.pve==='restoreSettings'){
      // Only a first-party settings surface can request a validated restore.
      if(!sidebar||(s.frameId!=null&&s.frameId!==0))return;
      serial(async()=>{
        const list=await WtpBackup.commit(m.backup);
        if(list){cancel();wallets=list;wake()}
      }).then(()=>reply({ok:true}),()=>reply({ok:false}));
      return true;
    }
    if(sidebar&&!['add','move','remove','view','tokens'].includes(m.pve))return;
    if(!settings&&!sidebar&&!(s.origin==='https://gmgn.ai'&&s.tab&&s.frameId===0))return;
    const record=m.pve==='add'&&globalThis.WtpWorkerUsage?.();
    dispatch(m,s,settings).then(data=>{
      if(record&&!data?.duplicate)record('watch_add');
      reply({ok:true,data});
    },e=>reply({ok:false,message:e?.public?e.message:'操作失败，请检查权限或浏览器版本'}));
    return true;
  });
  chrome.storage.onChanged.addListener((c,a)=>{
    if(a!=='local'||(!c.enabled&&!c.pveEnabled))return;
    ready.then(()=>{
      if(c.enabled)master=c.enabled.newValue!==false;
      if(c.pveEnabled)on=!!c.pveEnabled.newValue;
      if(!on||!master){viewers.clear();cancel()}else wake();
    });
  });
  chrome.tabs.onRemoved.addListener(id=>viewers.delete(id));
  chrome.permissions.onRemoved.addListener(p=>{
    if(p.origins?.includes('https://openapi.gmgn.ai/*'))ready.then(()=>lock());
  });
  chrome.alarms.onAlarm.addListener(a=>{
    if(a.name==='wtp-pve-lock')ready.then(()=>{if(!vault||vault.until<=Date.now())lock()});
  });
})();
