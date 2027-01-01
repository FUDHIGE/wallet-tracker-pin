// MV3 扩展域名下的缓存。只有本扩展在 GMGN 主框架中的隔离脚本可以读写。
(() => {
  const TTL=3600, LIMIT=50000, PAGE=1500, ALARM='wtp-history-expiry';
  const request=req=>new Promise((ok,fail)=>{
    req.onsuccess=()=>ok(req.result);
    req.onerror=()=>fail(req.error);
  });
  let db;
  async function open(){
    if (!db) {
      const op=indexedDB.open('wtp-local-trades',1);
      op.onupgradeneeded=()=>{
        const store=op.result.createObjectStore('trades',{keyPath:'k'});
        store.createIndex('time',['ts','ord','k'],{unique:true});
      };
      db=request(op);
      db.then(d=>{
        d.onversionchange=()=>{ d.close(); db=null; };
        d.onclose=()=>{db=null;};
      },()=>{db=null;});
    }
    return db;
  }
  // 白名单确保钱包备注、分组、头像、页面组件、URL 均不写入历史库。
  function clean(r,now){
    if(!r||!(r.ts>now-TTL && r.ts<=now) || !Number.isFinite(r.ts) ||
       typeof r.chain!=='string'||!/^[a-z][a-z0-9_-]{1,17}$/.test(r.chain) ||
       typeof r.id!=='string'||!r.id||r.id.length>256 || !Number.isFinite(r.usd)||r.usd<0 ||
       !['buy','sell'].includes(r.side))return;
    const re=r.chain==='tron'?/^T[1-9A-HJ-NP-Za-km-z]{33}$/:
      r.chain==='sol'?/^(?!T.{33}$)[1-9A-HJ-NP-Za-km-z]{30,50}$/:/^0x[a-f0-9]{40}$/;
    if(![r.maker,r.ca].every(x=>typeof x==='string'&&re.test(x)))return;
    const s=(a,n)=>typeof a==='string'?a.slice(0,n):'';
    const {id,chain,ca,maker,side,usd,ts}=r;
    const k=JSON.stringify([chain,ca,maker,id,side]);
    return {k,id,chain,ca,maker,side,usd,ts,ord:Number.isSafeInteger(r.ord)?r.ord:0,
      act:side==='buy'?(r.act==='建仓'?'建仓':'买入'):(r.act==='清仓'?'清仓':'卖出'),
      logo:typeof r.logo==='string'&&r.logo.length<=1024&&/^https:\/\/(?:[\w-]+\.)*gmgn\.ai\/[^?#]+$/i.test(r.logo)?r.logo:'',
      symbol:s(r.symbol,256),cap:typeof r.cap==='string'&&/^\$[0-9,.]{1,18}[KMBT万亿]?$/.test(r.cap)?r.cap:'',pad:['flap','four'].includes(r.pad)?r.pad:'',badgeLabel:s(r.badgeLabel,64)};
  }
  async function run(msg){
    const conn=await open(), now=Date.now()/1000;
    const tx=conn.transaction('trades','readwrite');
    const done=new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);});
    done.catch(()=>{});
    const store=tx.objectStore('trades'), index=store.index('time');
    let out={ok:true};
    try {
      if(msg.op==='put'){
        for(const raw of msg.rows){
          const e=clean(raw,now);
          if(e)store.put(e);
        }
      }
      // 时间取自成交本身；重复显示或重新导入不会延长历史保留期。
      const expired=await request(index.getAllKeys(IDBKeyRange.upperBound([now-TTL,[]])));
      for(const k of expired)store.delete(k);
      const over=(await request(store.count()))-LIMIT;
      if(over>0)for(const k of await request(index.getAllKeys(null,over)))store.delete(k);
      if(msg.op==='read'){
        const range=msg.after?IDBKeyRange.lowerBound(msg.after,true):null;
        const chunk=await request(index.getAll(range,PAGE+1));
        const rows=chunk.slice(0,PAGE), last=rows.at(-1);
        out={ok:true,rows,after:chunk.length>PAGE?[last.ts,last.ord,last.k]:null};
      }
      const first=await request(index.openKeyCursor());
      const expires=first?(first.key[0]+TTL)*1000:0;
      await done;
      if (expires) await chrome.alarms.create(ALARM,{when:Math.max(Date.now()+1000,Math.ceil(expires))});
      else await chrome.alarms.clear(ALARM);
      return out;
    } catch(e){try{tx.abort();}catch{}throw e;}
  }
  // 序列化读写与闹钟更新，避免多个追踪页互相覆盖过期清理计划。
  let chain=Promise.resolve();
  function enqueue(msg){
    chain=chain.then(()=>run(msg)).catch(()=>({ok:false}));
    return chain;
  }
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg?.type!=='wtp-history'||sender.id!==chrome.runtime.id||sender.origin!=='https://gmgn.ai'||
       sender.frameId!==0||!Number.isInteger(sender.tab?.id)||sender.tab.incognito)return;
    if(msg.op!=='read' && !(msg.op==='put'&&Array.isArray(msg.rows)&&msg.rows.length<=500))return;
    (globalThis.WtpAccess?WtpAccess.ok():Promise.resolve(true)).then(ok=>ok?enqueue(msg):null).then(reply);return true;
  });
  const prune=()=>enqueue({op:'prune'});
  chrome.alarms.onAlarm.addListener(a=>{ if(a.name===ALARM)prune(); });
  chrome.runtime.onStartup.addListener(prune);
  chrome.runtime.onInstalled.addListener(prune);
})();
