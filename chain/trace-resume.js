// One EVM task on this device. Credentials, raw replies, cursors and trade
// histories are never written here. Each unit and its counters commit together.
(function(host){
 'use strict';
 const error=()=>Object.assign(new Error('STORAGE'),{code:'STORAGE'});
 let dbPromise,connection;
 function open(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const req=indexedDB.open('mn-trace-bsc-progress',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('task');
   req.onerror=req.onblocked=()=>reject(error());
   req.onsuccess=()=>{
    const db=req.result;
    db.onversionchange=()=>{db.close();dbPromise=null;connection=null};
    db.onclose=()=>{dbPromise=null;connection=null};
    connection=db;
    resolve(db);
   };
  }).catch(()=>{dbPromise=null;throw error()});
  return dbPromise;
 }
 async function read(){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('task'),req=tx.objectStore('task').getAll();
   tx.onabort=()=>reject(error());
   tx.oncomplete=()=>{
    const records=req.result;
    if(!records.length)return resolve(null);
    const state=records.find(r=>r.schema===1);
    if(!state||!state.rev||!state.result||!state.config)return reject(error());
    // beta.5 stored BSC tokens without a network. Preserve the store name,
    // task revision and existing wallet units. An old unit may still be present
    // after the head has been saved by a newer version.
    state.config.networks??=['bsc'];
    const bsc=state.config.networks.length===1&&state.config.networks[0]==='bsc';
    if(bsc)for(const t of [...(state.config.coins||[]),...(state.pool||[]),...state.result.tokens])t.k??='bsc';
    state.candidates=new Map();state.units=new Map();state.result.wallets=[];
    const usage=records.find(r=>r.usage);
    if(usage){
     state.result.spent=Math.max(state.result.spent,usage.spent);
     state.result.requests=Math.max(state.result.requests,usage.requests);
     state.lastSent=usage.lastSent;
    }
    for(const r of records){
     if(r.leaders)state.candidates.set(r.address,r);
     if(r.unit){
      if(bsc){
       for(const t of r.unit.records||r.unit.wallet?.records||[])t.k??='bsc';
       if(r.unit.failure)r.unit.failure.k??='bsc';
      }
      state.units.set(r.address,r.unit);
      if(r.unit.wallet)state.result.wallets.push(r.unit.wallet);
     }
    }
    if(state.result.wallets.length!==state.result.verified||state.candidates.size!==state.result.found)return reject(error());
    resolve(state);
   };
  });
 }
 // Called inside the exclusive scanner lock after read(). Only rewrite the
 // changed candidate rows and the current wallet, not the entire cohort.
 async function write(state,{reset,leaders,wallet}={}){
  const {units,candidates,result,...head}=state;
  const {wallets,...summary}=result;
  // The transaction must enqueue synchronously with the counter snapshot.
  // Otherwise another worker may get its state committed ahead of this one.
  const db=connection;
  if(!db)throw error();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('task','readwrite'),s=tx.objectStore('task');
   tx.onabort=()=>reject(error());tx.oncomplete=()=>resolve();
   try{
    if(reset)s.clear();
    s.put({...head,result:summary},'head');
    if(leaders)for(const address of leaders)s.put(candidates.get(address),'c/'+address);
    if(wallet)s.put({address:wallet,unit:units.get(wallet)},'w/'+wallet);
   }catch{tx.abort()}
  });
 }
 // Meter every dispatch, including pages and retries inside an unfinished
 // pair. The task reset transaction clears the previous meter as well.
 function charge({spent,requests},lastSent){
  return new Promise((resolve,reject)=>{
   const tx=connection.transaction('task','readwrite');
   tx.onabort=()=>reject(error());tx.oncomplete=()=>resolve();
   tx.objectStore('task').put({usage:true,spent,requests,lastSent},'usage');
  });
 }
 async function clear(rev){
  return navigator.locks.request('mn-trace-scan',{ifAvailable:true},async lock=>{
   if(!lock)throw Object.assign(new Error('BUSY'),{code:'BUSY'});
   const db=await open();
   return new Promise((resolve,reject)=>{
    const tx=db.transaction('task','readwrite'),s=tx.objectStore('task'),req=s.get('head');
    let stale=false;
    tx.onabort=()=>reject(stale?Object.assign(new Error('STALE'),{code:'STALE'}):error());
    tx.oncomplete=()=>resolve();
    req.onsuccess=()=>{
     if(req.result?.rev!==rev){stale=true;tx.abort();return}
     s.clear();
    };
   });
  });
 }
 host.MnTraceResume=Object.freeze({read,write,charge,clear});
})(globalThis);
