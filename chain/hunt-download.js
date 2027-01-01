// Read the committed snapshot and each archive in bounded messages. Large exports
// stream directly to disk on supported browsers. No Key or account fingerprint.
(()=>{
  'use strict';
  async function ask(op,payload={}){
    const r=await chrome.runtime.sendMessage({mnHunt:1,op,payload});
    if(!r?.ok)throw Error(r?.error||'导出失败，请重试');
    return r.result;
  }
  globalThis.MnHuntDownload=async session=>{
    const name='wallet-radar-'+new Date().toISOString().slice(0,10)+'.json';
    const handle=typeof showSaveFilePicker==='function'?await showSaveFilePicker({
      suggestedName:name,types:[{description:'JSON',accept:{'application/json':['.json']}}]
    }):null;
    const file=handle?await handle.createWritable():null,parts=[];
    const write=part=>file?file.write(part):parts.push(part);
    let id;
    try{
      const head=await ask('export.begin',{session});id=head.id;
      await write('{"schema":"evm-watch-v1","data":');
      for(let i=0;i<=head.keys.length;i++){
        if(i)await write((i===1?'':',')+JSON.stringify(head.keys[i-1])+':');
        let offset=0;
        for(;;){
          const block=await ask('export.next',{id,index:i,offset});
          await write(block.text);
          if(block.done)break;
          offset+=block.text.length;
        }
        if(!i)await write(',"archives":{');
      }
      await write('}}');
      if(file)await file.close();
      else{
        const link=document.createElement('a');
        link.download=name;link.href=URL.createObjectURL(new Blob(parts,{type:'application/json'}));
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      }
      return true;
    }catch(e){if(file)await file.abort().catch(()=>{});throw e}
    finally{if(id)await ask('export.end',{id}).catch(()=>{})}
  };
})();
