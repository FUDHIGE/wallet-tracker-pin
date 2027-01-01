// 共振显示名只放在扩展会话内，按浏览器提供的标签页编号隔离。与成交库、SOL 名单无关。
(() => {
  const storage=chrome.storage.session;
  if(!storage)return;
  const prefix='pinky-labels:',ttl=3600000,limit=2000;
  const keyFor=id=>prefix+id;
  let queue=Promise.resolve();
  function run(task){
    queue=queue.then(task).catch(()=>null);
    return queue;
  }
  async function drop(key){
    await storage.remove(key);
    await chrome.alarms.clear(key);
  }
  function valid(r,now){
    return r && typeof r.maker==='string' && /^(?:0x[a-f0-9]{40}|[1-9A-HJ-NP-Za-km-z]{30,50})$/.test(r.maker) &&
      typeof r.scope==='string'&&r.scope.length<=600 &&
      typeof r.name==='string'&&r.name.length<=100&&!!r.name.trim() &&
      Number.isFinite(r.expires)&&r.expires>now&&r.expires<=now+ttl;
  }
  async function handle(key,add,rearm=false){
    const old=(await storage.get(key))[key]||[], now=Date.now();
    const values=new Map();
    for(const r of old)if(valid(r,now))values.set(r.maker,r);
    if(add){
      // 已暂停的页面可能还有在途消息，不能在清理后再把备注放回去。
      if((await chrome.storage.local.get('enabled')).enabled===false)return null;
      for(const r of add)if(valid(r,now)){
        const {maker,name,scope,expires}=r;
        values.set(maker,{maker,name,scope,expires});
      }
    }
    const rows=Array.from(values.values()).sort((a,b)=>b.expires-a.expires).slice(0,limit);
    if(!rows.length){
      if(old.length)await drop(key);
    }else if(rearm||add||rows.length!==old.length){
      await storage.set({[key]:rows});
      await chrome.alarms.create(key,{when:Math.max(Date.now()+1000,Math.ceil(rows.at(-1).expires))});
    }
    return add?{ok:true}:{ok:true,rows};
  }
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    const id=sender.tab?.id;
    if(msg?.type!=='pinky-labels'||sender.id!==chrome.runtime.id||sender.frameId!==0||
        sender.origin!=='https://gmgn.ai'||!Number.isInteger(id)||id<0||sender.tab.incognito)return;
    if(msg.op!=='read'&&!(msg.op==='put'&&Array.isArray(msg.rows)&&msg.rows.length<=limit))return;
    run(async()=>!globalThis.WtpAccess||await WtpAccess.ok()?handle(keyFor(id),msg.op==='put'?msg.rows:null):null).then(reply);
    return true;
  });
  chrome.tabs.onRemoved.addListener(id=>run(async()=>{
    const key=keyFor(id);
    if((await storage.get(key))[key])await drop(key);
  }));
  chrome.alarms.onAlarm.addListener(a=>{
    if(a.name.startsWith(prefix))run(()=>handle(a.name,null,true));
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes.enabled?.newValue===false)run(async()=>{
      const keys=typeof storage.getKeys==='function'?await storage.getKeys():Object.keys(await storage.get(null));
      for(const key of keys)if(key.startsWith(prefix))await drop(key);
    });
  });
})();
