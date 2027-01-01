// 仅扩展后台加载。密文存扩展来源 IndexedDB，不进入普通设置或同步。
// 会话仅在受信上下文暂存有时限的解锁材料，浏览器退出即失效。
const PveVault=(()=>{
  const subtle=crypto.subtle, enc=new TextEncoder(), dec=new TextDecoder();
  const fail=msg=>{throw Object.assign(new Error(msg),{public:true})};
  const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
  const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const rand=n=>crypto.getRandomValues(new Uint8Array(n));
  const db=new Promise((resolve,reject)=>{
    const r=indexedDB.open('wtp-pve-credentials',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('sealed');
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
  async function record(id,value){
    const d=await db;
    return new Promise((resolve,reject)=>{
      const t=d.transaction('sealed',value===undefined?'readonly':'readwrite'),s=t.objectStore('sealed');
      const r=value===undefined?s.get(id):value===null?s.delete(id):s.put(value,id);
      t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error);
    });
  }
  async function derive(pass,salt){
    if(typeof pass!=='string'||pass.length<8||pass.length>512)fail('本地解锁密码须为 8～512 位');
    const p=await subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveBits']);
    return new Uint8Array(await subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},p,256));
  }
  const aes=raw=>subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
  async function seal(payload,pass){
    const salt=rand(16),iv=rand(12),raw=await derive(pass,salt);
    const data=await subtle.encrypt({name:'AES-GCM',iv},await aes(raw),enc.encode(JSON.stringify(payload)));
    return {box:{v:1,iv,salt,data},raw};
  }
  async function unseal(box,raw){
    try{return JSON.parse(dec.decode(await subtle.decrypt({name:'AES-GCM',iv:box.iv},await aes(raw),box.data)))}
    catch{fail('本地解锁密码不正确或密文损坏')}
  }
  const pem=(label,buf)=>'-----BEGIN '+label+'-----\n'+b64(buf).match(/.{1,64}/g).join('\n')+'\n-----END '+label+'-----';
  async function generate(pass){
    if(await record('pending'))fail('已有待绑定的 API 公钥，请继续绑定或先删除');
    let pair;
    try{pair=await subtle.generateKey({name:'Ed25519'},true,['sign','verify'])}
    catch{fail('当前浏览器不支持 Ed25519，请升级 Chrome 或导入 RSA 格式的 GMGN API 签名私钥')}
    const pub=pem('PUBLIC KEY',await subtle.exportKey('spki',pair.publicKey));
    const priv=pem('PRIVATE KEY',await subtle.exportKey('pkcs8',pair.privateKey));
    const {box}=await seal({priv},pass);
    await record('pending',{...box,pub});
    return pub;
  }
  async function parse({priv,api}){
    if(typeof api!=='string'||!/^[!-~]{6,1024}$/.test(api))fail('请检查 GMGN API Key 格式');
    if(typeof priv!=='string'||priv.length>16384)fail('请使用 GMGN API 签名私钥 PEM 文件');
    const m=/^-----BEGIN PRIVATE KEY-----\s+([\w+/=\s]+)-----END PRIVATE KEY-----$/.exec(priv.trim());
    if(!m)fail('需要 PKCS#8 PEM 格式的 GMGN API 签名私钥，包含完整首尾标记');
    for(const algo of [{name:'Ed25519'},{name:'RSA-PSS',hash:'SHA-256'}]){
      try{
        const key=await subtle.importKey('pkcs8',un64(m[1]),algo,false,['sign']);
        return {api,key,alg:algo.name==='Ed25519'?algo:{name:'RSA-PSS',saltLength:32}};
      }catch{}
    }
    fail('无法读取 GMGN API 签名私钥，请检查 Ed25519 / RSA 格式和 Chrome 版本');
  }
  function readSigningFile(text){
    if(typeof text!=='string'||text.length>16384)fail('请使用 GMGN API 签名私钥 PEM 文件');
    // 官方 CLI 的 keypair.pem 在两段 PEM 前各有一行标题。
    const file=text.trim().replace(/\r\n?/g,'\n');
    const parts=/^(?:# Private Key[ \t]*\n\s*)?(-----BEGIN PRIVATE KEY-----\s+[A-Za-z0-9+/=\s]+-----END PRIVATE KEY-----)(?:\s+(?:# Public Key[ \t]*\n\s*)?-----BEGIN PUBLIC KEY-----\s+([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----)?$/.exec(file);
    if(!parts)fail('需要 PKCS#8 PEM 格式的 GMGN API 签名私钥或官方 keypair.pem 文件，请检查文件是否完整');
    return {priv:parts[1],spki:parts[2]};
  }
  async function checkPair(cred,spki){
    try{
      const key=await subtle.importKey('spki',un64(spki),cred.key.algorithm,false,['verify']);
      const challenge=rand(32);
      const signed=await subtle.sign(cred.alg,cred.key,challenge);
      if(await subtle.verify(cred.alg,key,signed,challenge))return;
    }catch{}
    fail('文件内的 GMGN API 公钥无效或与 GMGN API 签名私钥不匹配，请核对 keypair.pem');
  }
  // Keep only a binding to the shared key. Clearing it must not leave a usable
  // copy of that key in the signing vault, even after restarting the worker.
  const keyRef=async api=>api?b64(await subtle.digest('SHA-256',enc.encode('mn-pve-shared-v1\0'+api))):'';
  async function prepare({api,priv,pass,generated,pub,shared}){
    let spki;
    if(generated){
      const p=await record('pending');
      if(!p||p.pub!==pub)fail('本机 GMGN API 公钥已变更，请返回开通首页确认后再试。');
      priv=(await unseal(p,await derive(pass,p.salt))).priv;
    }else{
      ({priv,spki}=readSigningFile(priv));
    }
    const cred=await parse({priv,api});
    if(spki)await checkPair(cred,spki);
    if(!shared)return {cred,...await seal({priv,api},pass)};
    const ref=await keyRef(api);
    const {box,raw}=await seal({priv,ref},pass);
    return {cred:{...cred,shared:true},box:{...box,sharedRef:ref},raw};
  }
  async function session(raw){
    const until=Date.now()+8*3600000;
    await chrome.storage.session.set({pveUnlock:{k:b64(raw),until}});
    await chrome.alarms.create('wtp-pve-lock',{when:until});
    return until;
  }
  async function commit({cred,box,raw},generated){
    await record('active',box);
    if(generated)await record('pending',null);
    return {cred,until:await session(raw)};
  }
  async function unlock(pass,sharedKey){
    const box=await record('active');
    if(!box)return null;
    const saved=(await chrome.storage.session.get('pveUnlock')).pveUnlock;
    if(pass==null&&!(saved?.until>Date.now()))return null;
    const raw=pass==null?un64(saved.k):await derive(pass,box.salt);
    const payload=await unseal(box,raw);
    if(box.sharedRef||payload.ref){
      if(!sharedKey||!box.sharedRef||payload.ref!==box.sharedRef||payload.ref!==await keyRef(sharedKey))
        fail('共用 Key 已变更，请重新匹配持仓签名');
      payload.api=sharedKey;
    }
    const cred=await parse(payload);
    if(payload.ref)cred.shared=true;
    return {cred,until:pass==null?saved.until:await session(raw)};
  }
  async function lock(){
    await chrome.storage.session.remove('pveUnlock');
    await chrome.alarms.clear('wtp-pve-lock');
  }
  return {fail,record,keyRef,generate,prepare,commit,unlock,lock,b64};
})();
