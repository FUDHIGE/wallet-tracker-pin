// Only the worker opens this database. One atomic commit contains the observation
// checkpoint, scan state, signal IDs, and any completed historical partitions.
(()=>{
  'use strict';
  const DAY=86400000;
  async function partition(key){
    if(!key)return '';
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('mn-hunt-v1\0'+key));
    return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');
  }
  function run(mode,fn){
    return new Promise((resolve,reject)=>{
      const r=indexedDB.open('mn-hunt-local',1);
      r.onupgradeneeded=()=>{
        const db=r.result;
        db.createObjectStore('current');
        db.createObjectStore('archive').createIndex('expires','expires');
      };
      r.onerror=r.onblocked=()=>reject(Error('STORE'));
      r.onsuccess=()=>{
        const db=r.result;let tx;
        try{
          tx=db.transaction(['current','archive'],mode);
          tx.onabort=()=>reject(tx.error||Error('STORE'));
          const get=fn(tx.objectStore('current'),tx.objectStore('archive'));
          tx.oncomplete=()=>resolve(get?.());
        }catch(e){try{tx?.abort()}catch{}reject(e)}
        finally{db.close()}
      };
    });
  }
  const read=id=>run('readonly',s=>{
    const r=s.get(id);return ()=>r.result;
  });
  const clear=id=>run('readwrite',(s,a)=>{
    s.delete(id);a.delete(IDBKeyRange.bound([id,''],[id,[]]));
  });
  async function pack(value){
    if(typeof CompressionStream!=='function')return {value};
    const input=new Blob([JSON.stringify(value)]);
    if(input.size<8192)return {value};
    return {gzip:await new Response(input.stream().pipeThrough(new CompressionStream('gzip'))).blob()};
  }
  async function unpack(record){
    if(!record?.gzip)return record?.value;
    return new Response(record.gzip.stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }
  function archive(id,key){
    return run('readonly',(_,a)=>{
      const r=a.get([id,key]);return ()=>r.result;
    }).then(unpack);
  }
  function keys(id){
    return run('readonly',(_,a)=>{
      const r=a.getAllKeys(IDBKeyRange.bound([id,''],[id,[]]));
      return ()=>r.result.map(row=>row[1]);
    });
  }
  async function commit(id,data,staged,now){
    const rows=[];
    for(const [key,value] of staged)rows.push([key,await pack(value)]);
    const prune=!(data.prunedAt>now-DAY);
    if(prune)data.prunedAt=now;
    await run('readwrite',(s,a)=>{
      s.put(data,id);
      for(const [key,row] of rows)a.put({...row,expires:now+45*DAY},[id,key]);
      if(prune){
        const c=a.index('expires').openKeyCursor(IDBKeyRange.upperBound(now));
        c.onsuccess=()=>{if(c.result){a.delete(c.result.primaryKey);c.result.continue()}};
      }
    });
    staged.clear();
  }
  globalThis.MnHuntDB=Object.freeze({read,clear,partition,commit,archive,keys});
})();
