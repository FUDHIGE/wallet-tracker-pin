// 按消息到达顺序写入。清除同时关闭自动保存，避免旧标签页马上写回。
(()=>{
  const db=chrome.storage.local,R=WtpRoster;
  let queue=Promise.resolve();
  async function process(msg){
    if(globalThis.WtpAccess&&!await WtpAccess.ok())return {error:'请先登录 X'};
    if(msg.op==='clear'){
      await db.set({rosterEnabled:false});
      await db.remove([...Object.values(R.keys),'walletGroupList']);
      return {ok:true};
    }
    if(msg.op==='toggle'){
      await db.set({rosterEnabled:msg.enabled===true});
      return {ok:true};
    }
    const v=msg.value;
    if(!R.valid(v,v?.net)||JSON.stringify(v).length>4000000)return {error:'名单不完整或过大'};
    const key=R.keys[v.net];
    const raw=await db.get(['enabled','rosterEnabled',key]);
    if(raw.enabled===false||raw.rosterEnabled===false)return {error:'已暂停'};
    // 其他追踪标签页可能刚保存完整 EVM 名单，单链快照不能覆盖它。
    if(v.source==='bsc'&&raw[key]?.records?.length&&raw[key].source!=='bsc')return {error:'已保留原 EVM 名单'};
    if(v.at>Date.now()||raw[key]?.at>v.at)return {error:'已有更新名单'};
    if(!v.records.length){
      if(raw[key]&&raw[key].scope?.[v.net]===v.scope[v.net])await db.remove(key);
      return {ok:true};
    }
    await db.set({[key]:v});
    return {ok:true};
  }
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if(m?.type!=='wtp-roster'||sender.id!==chrome.runtime.id||sender.tab?.incognito)return;
    if(m.op==='save'){
      if(sender.frameId!==0||!Number.isInteger(sender.tab?.id)||sender.origin!=='https://gmgn.ai'||
        !/^https:\/\/gmgn\.ai\/follow(?:[?#]|$)/.test(sender.url))return;
    }else if(!['toggle','clear'].includes(m.op)||sender.url?.split('?')[0]!==chrome.runtime.getURL('popup.html'))return;
    queue=queue.then(()=>process(m)).catch(()=>({error:'本机存储失败，请检查可用空间'}));
    queue.then(reply);
    return true;
  });
})();
