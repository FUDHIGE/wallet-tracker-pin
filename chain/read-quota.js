// Account-free rolling window shared by extension-origin workers and tabs.
// IndexedDB read/write transactions serialize reservations across worker and tabs.
(()=>{
  'use strict';
  function update(fn){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('mn-chain-read-quota',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('limits');
      req.onerror=req.onblocked=()=>reject(Error('LIMIT_STORAGE'));
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('limits','readwrite'),s=tx.objectStore('limits'),r=s.get('openapi');
        let answer;
        tx.onabort=()=>reject(Error('LIMIT_STORAGE'));
        tx.oncomplete=()=>resolve(answer);
        r.onsuccess=()=>{
          const state=r.result||{rows:[],until:0};
          answer=fn(state,Date.now());
          if(!answer||answer.waiting)s.put(state,'openapi');
        };
        db.close();
      };
    });
  }
  const block=until=>update((s,now)=>{
    if(Number.isFinite(until))s.until=Math.max(s.until,Math.min(until,now+86400000));
  });
  // A worker lookup has its own short-lived API client. Carry a lower server
  // ceiling across lookups/tabs, but never a credential or a wallet identity.
  // An upward change must still fit the plan selected by the user.
  const observe=(limit,remaining)=>update((s,now)=>{
    if(Number.isSafeInteger(limit)&&limit>0){s.cap=limit;s.capAt=now}
    if(Number.isFinite(remaining)&&remaining>=0){s.left=remaining;s.leftAt=now}
  });
  function wait(ms,signal){
    return new Promise(resolve=>{
      const ready=()=>{clearTimeout(timer);signal?.removeEventListener('abort',ready);resolve()};
      const timer=setTimeout(ready,ms);
      signal?.addEventListener('abort',ready,{once:true});
      if(signal?.aborted)ready();
    });
  }
  async function take(rate,weight,signal,stopOnBlock=false){
    if(!Number.isFinite(rate)||!Number.isFinite(weight)||weight>rate||weight<=0)throw Object.assign(Error('PLAN'),{code:'PLAN'});
    // A Free leaderboard needs all five units. Without a queue, repeated
    // two-unit reads can keep it waiting forever. Assign FIFO tickets only
    // after contention. A closed tab/worker loses its ticket automatically.
    const lease=3500;
    let ticket;
    try{for(;;){
      if(signal?.aborted)throw Object.assign(Error('CANCEL'),{code:'CANCEL'});
      const delay=await update((s,now)=>{
        if(signal?.aborted)return {cancel:true};
        if(s.until>now&&s.until-now<=86400000)return {until:s.until,blocked:true};
        const cap=now>=s.capAt&&now-s.capAt<60000?Math.min(rate,s.cap):rate;
        if(weight>cap)return {plan:true};
        const queue=s.queue=(s.queue||[]).filter(q=>q.expires>now&&q.expires<=now+lease);
        let me=queue.find(q=>q.id===ticket);
        const ahead=queue[0]&&queue[0]!==me;
        s.rows=s.rows.filter(([t])=>t>now-1000&&t<=now);
        let until=now;
        if(s.rows.reduce((n,r)=>n+r[1],0)+weight>cap)until=s.rows[0][0]+1001;
        if(s.next>now&&s.next-now<=1500)until=Math.max(until,s.next);
        if(s.left<weight&&now>=s.leftAt){
          until=Math.max(until,s.leftAt+Math.ceil((weight-s.left)*1100/cap));
        }
        if(ahead||until>now){
          if(!me){
            ticket=s.serial=(s.serial||0)+1;
            me={id:ticket};queue.push(me);
          }
          me.expires=now+lease;
          // Recheck the actual budget on every turn. A queued read spends
          // nothing until it is first and can fit all rolling constraints.
          me.at=ahead?Math.max(now+75,queue[0].at+5):until;
          return {until:me.at,waiting:true};
        }
        if(me)queue.shift();
        ticket=undefined;
        s.rows.push([now,weight]);
        s.next=now+Math.ceil(weight*1100/cap);
      });
      if(signal?.aborted||delay?.cancel)throw Object.assign(Error('CANCEL'),{code:'CANCEL'});
      if(!delay)return;
      if(delay.plan)throw Object.assign(Error('PLAN'),{code:'PLAN'});
      // Free can exhaust the entire bucket with one successful leaderboard.
      // Ordinary refills belong in the queue, not in the error path of the
      // following wallet batch. Leave long cooldowns to the cancellable UI.
      const ms=delay.until-Date.now();
      if(delay.blocked&&stopOnBlock&&ms>1500)throw Object.assign(Error('RATE'),{code:'RATE',until:delay.until});
      await wait(Math.max(2,Math.min(1000,ms)),signal);
    }}finally{
      if(ticket!==undefined)await update(s=>{
        if(s.queue)s.queue=s.queue.filter(q=>q.id!==ticket);
      }).catch(()=>{});
    }
  }
  globalThis.MnReadQuota=Object.freeze({block,take,observe});
})();
