(() => {
  'use strict';
  // Extension-origin only. Never mirror the key in chrome.storage, a URL,
  // runtime messages, or the exported plugin settings.
  const plans=Object.freeze({Free:5,Plus:20,Pro:50});
  const validKey=value=>typeof value==='string' && /^[\x21-\x7e]{1,512}$/.test(value)
    && !/^(?:-----|0x[0-9a-f]{64}$)/i.test(value);
  function transact(mode,op){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('mn-trace-settings',1);
      const fail=()=>reject(new Error('TRACE_SETTINGS_STORAGE'));
      req.onupgradeneeded=()=>req.result.createObjectStore('settings');
      req.onerror=fail;
      req.onsuccess=()=>{
        const db=req.result;
        try{
          const tx=db.transaction('settings',mode);
          const result=op(tx.objectStore('settings'));
          tx.oncomplete=()=>resolve(result.result);
          tx.onabort=fail;
        }catch{fail()}
        finally{db.close()}
      };
    });
  }
  // One per-write, non-extractable WebCrypto key scoped to this extension's
  // database. Same profile, no extra password. Never log a failed record.
  function params(iv,plan){
    return {name:'AES-GCM',iv,additionalData:new TextEncoder().encode('mn-trace-settings|gmgn|v2|'+plan)};
  }
  async function unseal(value){
    if(value.version!==2 || value.key?.extractable!==false || !Object.hasOwn(plans,value.plan))
      throw new Error('TRACE_SETTINGS_STORAGE');
    const buf=await crypto.subtle.decrypt(params(value.iv,value.plan),value.key,value.encrypted);
    const apiKey=new TextDecoder().decode(buf);
    if(!validKey(apiKey))throw new Error('TRACE_SETTINGS_STORAGE');
    return {apiKey,plan:value.plan};
  }
  async function seal(apiKey,plan){
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const encrypted=await crypto.subtle.encrypt(params(iv,plan),key,new TextEncoder().encode(apiKey));
    const record={version:2,plan,key,iv,encrypted};
    if((await unseal(record)).apiKey!==apiKey)throw new Error('TRACE_SETTINGS_STORAGE');
    return record;
  }
  async function read(){
    const value=await transact('readonly',store=>store.get('gmgn'));
    if(!value)return null;
    if(value.version!==undefined)return unseal(value);
    if(!validKey(value.apiKey)||typeof value.plan!=='string'||!Object.hasOwn(plans,value.plan))return null;
    // Upgrade only a matching legacy row. A concurrent clear or replacement
    // must always win, including when several pages start simultaneously.
    const sealed=await seal(value.apiKey,value.plan);
    await transact('readwrite',store=>{
      const r=store.get('gmgn');
      r.onsuccess=()=>{
        if(r.result?.version===undefined && r.result?.apiKey===value.apiKey && r.result.plan===value.plan)
          store.put(sealed,'gmgn');
      };
      return r;
    });
    const current=await transact('readonly',store=>store.get('gmgn'));
    return current?unseal(current):null;
  }
  function changed(){
    const channel=new BroadcastChannel('mn-trace-config-updated');
    channel.postMessage('changed');channel.close();
  }
  async function write({apiKey,plan}){
    if(!validKey(apiKey) || typeof plan!=='string' || !Object.hasOwn(plans,plan))throw new Error('TRACE_SETTINGS_INVALID');
    const record=await seal(apiKey,plan);
    await transact('readwrite',store=>store.put(record,'gmgn'));changed();
  }
  const clear=async()=>{await transact('readwrite',store=>store.delete('gmgn'));changed()};
  globalThis.MnTraceSettings=Object.freeze({read,write,clear,plans,validKey});
})();
