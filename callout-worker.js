(()=>{
  const ses=chrome.storage.session,local=chrome.storage.local;
  const fail=s=>{throw Error(s)};
  const addr=s=>typeof s==='string'&&/^0x[a-f0-9]{40}$/.test(s)&&!/^0x0+$/.test(s);
  const book=w=>'callBook.'+w;
  const draft=(w,ca,chain)=>'callText.'+CallNet.storageKey(w,ca,chain);
  const same=(a,b)=>a.chain===b.chain&&a.ca===b.ca;
  const now=()=>Date.now()/1000;
  const cleanName=s=>String(s||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,50);
  const pic=v=>typeof v==='string'&&v.length<250000&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(v);
  let writing=Promise.resolve();
  const queue=f=>{const next=writing.then(f,f);writing=next.catch(()=>{});return next};
  async function config(){
    const {enabled,callCfg}=await local.get(['enabled','callCfg']);
    return {...callCfg,requested:callCfg?.on!==false,on:enabled!==false&&callCfg?.on!==false&&addr(callCfg?.wallet)};
  }
  const day=86400,tokenLimit=40,buyLimit=512;
  const selectable=r=>r.count>0||r.pickedAt||r.legacyAt;
  async function records(wallet,includeSales=false){
    const k=book(wallet),rows=(await ses.get(k))[k]||[],cutoff=now()-day;
    return rows.filter(r=>r?.ts>cutoff&&addr(r.ca)).filter(r=>{
      // A missing network is legacy BSC only in the pre-existing session book.
      // Never infer the chain of a new message from its address.
      r.chain=Object.hasOwn(r,'chain')?CallNet.normalize(r.chain):'bsc';
      if(!r.chain)return false;
      // Older books have just a total and the last trade. Only that trade has a
      // reliable time. Keep old selections, never assign that time to all buys.
      if(!Array.isArray(r.buys)){
        r.buys=r.side==='buy'?[[r.ts,null]]:[];
        if(r.side==='pve')r.pickedAt=r.ts;
        if(r.side==='sell'&&r.count)r.legacyAt=r.ts;
        delete r.keys;
      }
      if(!(r.pickedAt>cutoff))delete r.pickedAt;
      if(!(r.legacyAt>cutoff))delete r.legacyAt;
      r.buys=r.buys.filter(([ts])=>ts>cutoff);
      r.count=r.buys.length;
      return includeSales||selectable(r);
    });
  }
  async function saveBook(wallet,list){
    // A sale can arrive before its purchase in GMGN's newest-first list.
    // Keep it for ordering without displacing any selectable token.
    list.sort((a,b)=>b.ts-a.ts);
    let visible=0,sales=0;
    await ses.set({[book(wallet)]:list.filter(r=>selectable(r)?++visible<=tokenLimit:++sales<=tokenLimit)});
  }
  async function ingest(m,s,c,manual){
    if(!addr(m.ca)||!m.symbol||!manual&&(!m.id||m.maker!==c.wallet||!['buy','sell'].includes(m.side)||
       !Number.isFinite(m.ts)||m.ts>now()+5||m.ts<=now()-day||!Number.isFinite(m.usd)||m.usd<0))return {};
    const list=await records(c.wallet,true);
    const id=String(m.id||'').slice(0,220),sym=cleanName(m.symbol);
    const old=list.find(x=>same(x,m));
    const logo=typeof m.logo==='string'&&m.logo.length<=512&&/^https:\/\/(?:[\w-]+\.)*gmgn\.ai\//i.test(m.logo)?m.logo:'';
    const row=old||{chain:m.chain,ca:m.ca,symbol:sym,buys:[],count:0,ts:0};
    // Ties have no reliable intra-second ordering. Prefer the sale so a late
    // matching buy cannot turn a sell back into an automatic callout.
    const fresh=m.ts>row.ts||m.ts===row.ts&&m.side==='sell'&&row.side!=='sell';
    const duplicate=!manual&&m.side==='buy'&&row.buys.find(([ts,key])=>key===id||key===null&&ts===m.ts);
    if(!manual&&(duplicate||m.side==='sell'&&!fresh)){
      const matchLegacy=duplicate&&duplicate[1]===null;
      if(matchLegacy)duplicate[1]=id;
      if(matchLegacy||!row.logo&&logo){
        if(!row.logo&&logo)row.logo=logo;
        await saveBook(c.wallet,list);
      }
      return {};
    }
    if(manual){
      if(!selectable(row)||row.side==='pve'){
        const ts=now();
        Object.assign(row,{symbol:sym,ts,pickedAt:ts,usd:null,side:'pve'});
      }
    }else{
      if(m.side==='buy'){
        row.buys.push([m.ts,id]);
        row.buys.sort((a,b)=>b[0]-a[0]);
        if(row.buys.length>buyLimit)row.buys.length=buyLimit;
        row.count=row.buys.length;
        delete row.legacyAt;
      }
      if(fresh)Object.assign(row,{symbol:sym,ts:m.ts,usd:m.usd,side:m.side});
    }
    if(logo&&(!row.logo||fresh&&!manual))row.logo=logo;
    if(!old)list.unshift(row);
    await saveBook(c.wallet,list);
    if(!manual&&!m.silent&&fresh&&selectable(row)&&m.ts>now()-30){
      const cmd={callUpdate:1,chain:m.chain,ca:m.ca,wallet:c.wallet,show:c.auto&&m.side==='buy'};
      const tabs=await chrome.tabs.query({active:true,lastFocusedWindow:true});
      const target=tabs[0]?.id;
      let got=false;
      if(target)got=await chrome.tabs.sendMessage(target,cmd,{frameId:0}).catch(()=>false);
      if(!got&&cmd.show&&target&&typeof CallRecovery!=='undefined'&&tabs[0].url?.startsWith('https://gmgn.ai/')){
        await CallRecovery.ensure(tabs[0]);
        got=await chrome.tabs.sendMessage(target,cmd,{frameId:0}).catch(()=>false);
      }
      if(!got&&s.tab?.id!==target)await chrome.tabs.sendMessage(s.tab.id,cmd,{frameId:0}).catch(()=>{});
    }
    return {saved:true};
  }
  async function handle(m,s,admin,ext){
    if(admin||ext&&['aiStatus','aiSave','aiTest','aiLock','aiUnlock','aiDelete','tabs','bind','unbind','saveConfig'].includes(m.op)){
      if(m.op.startsWith('ai'))return CallAI.admin(m);
      if(m.op==='tabs')return CallPump.candidates();
      if(m.op==='bind')return CallPump.bind(m.id);
      if(m.op==='unbind'){await CallPump.unbind();return {}}
      if(m.op==='saveConfig'){
        if(m.on&&!addr(m.wallet))fail(CallNet.chains.length===1?'请填写正确的 BSC 公开地址':'请填写正确的 EVM 公开地址');
        const cfg={on:!!m.on,wallet:addr(m.wallet)?m.wallet:'',auto:!!m.auto,picture:!!m.picture,seconds:[10,15,30,60].includes(m.seconds)?m.seconds:15};
        await local.set({callCfg:cfg});return cfg;
      }
    }
    if(m.op==='desk'){
      const key=CallNet.key(m.chain,m.ca);
      if((m.ca!==undefined||m.chain!==undefined)&&!key)fail('不支持或未指定喊单网络');
      if(ext&&!admin&&(key||m.preferPage)){
        const active=(await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0];
        if(active?.id&&await chrome.tabs.sendMessage(active.id,{callCompose:1,chain:CallNet.normalize(m.chain),ca:m.ca,latest:!!m.preferPage},{frameId:0}).catch(()=>false))return {inline:true};
      }
      const url=chrome.runtime.getURL('callout.html')+(key?'#'+key:m.ai?'#ai':'');
      await chrome.tabs.create({url});return {};
    }
    const c=await config();
    if(m.op==='state'){
      const items=c.on?(await records(c.wallet)).map(({buys,pickedAt,legacyAt,...fields})=>({
        ...fields,legacy:!!legacyAt,expiresAt:(buys.at(-1)?.[0]||pickedAt||legacyAt)+day
      })):[];
      return {c,items,target:await CallPump.bound(),desk:await CallPump.scope?.()||'',restart:await CallPump.restartState?.(),ai:await CallAI.status()};
    }
    if(!c.on||m.wallet!==c.wallet)fail('请检查总开关和喊单钱包');
    const chain=CallNet.normalize(m.chain);
    if(!chain){
      if(m.op==='trade')return {};
      fail('不支持或未指定喊单网络');
    }
    m={...m,chain,ca:CallNet.address(m.ca)};
    if(m.op==='pick'&&(!m.ca||!cleanName(m.symbol)))fail('合约地址无效');
    if(m.op==='trade'&&!ext||m.op==='pick')return queue(()=>ingest(m,s,c,m.op==='pick'));
    if(!addr(m.ca))fail('合约地址无效');
    const desk=await CallPump.scope?.()||'';
    if((m.desk||'')!==desk)fail('Pump 账号已变化，请重新选择代币');
    const key=draft(c.wallet,m.ca,m.chain)+(desk?'.'+desk:'');
    if(m.op==='load'){
      await writing;
      const slot=CallPump.slot(c.wallet,m.ca,m.chain,desk),v=await ses.get([key,slot]);
      const matches=typeof m.current==='string'&&m.current.length<=500&&v[slot]?.kind==='posted'&&
        (!m.current.trim()||v[slot].signature===await CallPump.fingerprint(m.current));
      return {draft:v[key],result:v[slot],matches};
    }
    if(m.op==='draft')return queue(async()=>{
      await ses.set({[key]:{note:String(m.note||'').slice(0,500),original:String(m.original||'').slice(0,500)}});
      return {};
    });
    if(['translate','cancel'].includes(m.op))return CallAI.run(m,s.documentId||s.tab.id);
    if(m.op==='reopenDraft')return queue(()=>CallPump.reopenDraft(m));
    if(m.op==='acknowledge')return queue(()=>CallPump.acknowledge(m));
    if(m.op==='send'){
      const coin=(await records(c.wallet)).find(i=>same(i,m));
      if(!coin||coin.symbol!==m.symbol||!coin.symbol||coin.symbol==='?')fail('代币记录已变化，请重新选择');
      if(typeof m.note!=='string'||!m.note.trim()||m.note.length>240||m.picture&&!pic(m.picture))fail('请检查文案和头像');
      if(/(?:^|\s)(?:0x)?[a-f\d]{64}(?:$|\s)|\bsk-[a-z\d_-]{16,}|BEGIN .*PRIVATE KEY/i.test(m.note))fail('内容疑似包含密钥，已停止');
      // A side panel has no sender tab. Pin the initiating browser tab and recheck it at commit.
      if(!s.tab?.id&&ext&&s.url?.split('?')[0]===chrome.runtime.getURL('popup.html')){
        const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
        if(!tab?.id||tab.incognito||tab.id!==m.originTab||tab.windowId!==m.originWindow)fail('请保持当前窗口和标签页不变，再次预览');
        s={...s,tab};
      }
      if(s.tab?.id){
        const tab=await chrome.tabs.get(s.tab.id);
        if(!tab.active)fail('请从前台标签页发起发布');
      }
      const result=await CallPump.send(m,s);
      if(result.kind==='posted')await queue(async()=>{
        const latest=(await ses.get(key))[key];
        if(latest?.note?.trim()===m.note)await ses.remove(key);
      });
      return result;
    }
    fail('不支持的操作');
  }
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(m?.callModule!==1||s.id!==chrome.runtime.id||s.tab?.incognito||s.frameId>0||typeof m.op!=='string')return;
    const page=(s.url||'').split(/[?#]/)[0],admin=page===chrome.runtime.getURL('callout.html');
    const ext=admin||page===chrome.runtime.getURL('popup.html');
    const pump=s.origin==='https://pump.fun'&&m.op==='commit';
    if(!ext&&!pump&&s.origin!=='https://gmgn.ai')return;
    ;(async()=>{
    if(globalThis.WtpAccess&&!await WtpAccess.ok())return reply({ok:false,message:'请先登录 X'});
    const record=['pick','translate','send'].includes(m.op)?globalThis.WtpWorkerUsage?.():null;
    if(m.op==='send')record?.('active','pump_try');
    (pump?CallPump.commit(m,s):handle(m,s,admin,ext)).then(data=>{
      if(m.op==='translate'&&data?.text)record?.('active','ai_ok');
      if(m.op==='send'&&data?.kind==='posted')record?.('pump_ok');
      if(m.op==='pick'&&data?.saved)record?.('active','pump_open');
      reply({ok:true,data});
    },e=>
      reply({ok:false,message:/[\u4e00-\u9fff]/.test(e.message)?e.message.slice(0,140):'操作失败，请检查标签页或扩展权限'}));
    })().catch(()=>reply({ok:false,message:'请重新登录'}));
    return true;
  });
})();
