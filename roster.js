// 扩展隔离环境与后台共用。只从本轮页面原始读数建档，绝不把回填名单再次保存。
const WtpRoster = (() => {
  const families = ['sol','evm'];
  const keys={sol:'rosterSol',evm:'rosterEvm'};
  const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}(?:@(sol|evm|bsc|eth|base|robinhood|xlayer|ink|arbitrum|hyperevm|arc|stable|avalanche|elysium|megaeth|monad))?$/i;
  const groupId=/^[\w-]{1,60}(?:@[\w-]{1,18})?$/;
  const clean=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,n):'';
  const family=a=>typeof a!=='string'?'':/^0x[\da-f]{40}$/i.test(a)?'evm':
    /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)?'tron':/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)?'sol':'';
  const ids=(groups,net)=>groups.filter(g=>g?.chain===net&&uuid.test(g.id)).map(g=>g.id).sort().join(',');
  const scopeOf=groups=>({sol:ids(groups,'sol'),evm:ids(groups,'evm')});
  const primary=d=>!d.primary||d.primary==='tron'?'':d.primary==='sol'?'sol':'evm';
  const number=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000;
  function valid(v,net){
    if(v?.source!==undefined && !(net==='evm'&&v.source==='bsc'))return false;
    if(!v||v.v!==1||v.net!==net||!families.includes(net)||!Number.isSafeInteger(v.at)||v.at<=0||
       !Array.isArray(v.groups)||v.groups.length>500||!Array.isArray(v.records)||v.records.length>10000||
       !v.scope||!families.every(k=>typeof v.scope[k]==='string'&&(!v.scope[k]||
         (v.scope[k].length<=30000&&v.scope[k].split(',').every(x=>uuid.test(x)))))||
       !(v.scope.sol||v.scope.evm)||ids(v.groups,net)!==v.scope[net])return false;
    const counts=new Map(),seen=new Set();
    for(const g of v.groups){
      if(typeof g?.id!=='string'||!groupId.test(g.id)||counts.has(g.id)||g.chain!==net||
         !number(g.count)||!clean(g.name,120)||clean(g.name,120)!==g.name)return false;
      counts.set(g.id,0);
    }
    for(const r of v.records){
      if(!Array.isArray(r)||r.length!==3||family(r[0])!==net||seen.has(r[0])||
         (net==='evm'&&r[0]!==r[0].toLowerCase())||!Array.isArray(r[1])||
         r[1].length>500||new Set(r[1]).size!==r[1].length||clean(r[2],100)!==r[2])return false;
      seen.add(r[0]);
      for(const k of r[1]){
        if(!counts.has(k))return false;
        counts.set(k,counts.get(k)+1);
      }
    }
    return v.groups.every(g=>g.count===counts.get(g.id));
  }
  function full(net,data,groups,now){
    const d=data?.diag;
    if(!d||!Array.isArray(data.wallets)||groups.some(g=>g.chain==='multi')||
       (net==='sol'&&d.recovery?.rejected))return null;
    const gs=groups.filter(g=>g.chain===net);
    if(!gs.length||gs.some(g=>g.expected!=null&&g.expected!==g.count))return null;
    const records=[],members=new Set();
    for(const row of data.wallets){
      if(!Array.isArray(row)||!family(row[0]))return null;
      const [addr,links,name]=row;
      if(family(addr)!==net)continue;
      if(!Array.isArray(links)||!links.length)return null;
      const a=net==='evm'?addr.toLowerCase():addr;
      records.push([a,[...new Set(links)].sort(),clean(name,100)]);
      members.add(a);
    }
    for(const item of data.resonanceOnly||[]){
      const [addr,name]=Array.isArray(item)?item:[item,''];
      if(family(addr)!==net)continue;
      const a=net==='evm'?addr.toLowerCase():addr;
      if(!members.has(a)){records.push([a,[],clean(name,100)]);members.add(a);}
    }
    const allCounts=gs.every(g=>number(g.expected));
    const total=primary(d)===net && number(d.walletCount) ? d.walletCount:null;
    // EVM 标题可能只显示当前网络的人数。合并多链时允许以所有分组的独立计数为准。
    if(!allCounts && (!total||total!==records.length||d.limitReached))return null;
    if(total!=null && (total>records.length || (net==='sol'&&total!==records.length)))return null;
    if(d.limitReached && total!==records.length)return null;
    if(net==='sol'&&(d.typedSol>records.length||d.solCandidates>records.length))return null;
    if(!records.length && !(allCounts&&total===0&&ids(gs,net)))return null;
    const v={v:1,net,at:now,scope:scopeOf(groups),
      groups:gs.map(g=>({id:g.id,name:clean(g.name,120),chain:net,count:g.count})).sort((a,b)=>a.id.localeCompare(b.id)),
      records:records.sort((a,b)=>a[0]<b[0]?-1:a[0]===b[0]?0:1)};
    return valid(v,net)?v:null;
  }
  // GMGN 的顶部人数只代表主链。多链时按展开栏的“全部”核对去重地址，
  // 不能把额外分组的人数相加，也不能用 BSC 人数为全部 EVM 地址背书。
  function capture(net,data,groups,now=Date.now(),report={}){
    const d=data?.diag,chain=net==='sol'?'sol':'bsc';
    const label=chain.toUpperCase();
    const reject=reason=>{report[net]=reason;return null;};
    if(!d||!Array.isArray(data.wallets))return reject('尚未读到钱包数据');
    if(net==='sol'&&d.recovery?.rejected)return reject('页面人数不一致，请重读');
    const gs=groups.filter(g=>g.chain===net);
    const visible=gs.filter(g=>g.sidebarNet===chain);
    const total=d.totals?.[chain];
    if(total!=null && (!number(total)||(d.primary===chain&&number(d.walletCount)&&d.walletCount!==total)))
      return reject(label+' 两处总数不一致，请重读');
    if(gs.some(g=>g.expected!=null&&g.count!==g.expected))return reject('分组人数不一致，请展开后重读');
    const current=full(net,data,groups,now);
    if(total==null||!visible.length){
      if(current&&total!=null&&(net==='sol'?current.records.length!==total:current.records.length<total))
        return reject(label+' 人数不一致，请展开分组');
      if(current)return current;
      if(!gs.length||!gs.some(g=>g.section))return reject('请展开左侧 '+label+' 分组');
      return reject('缺少可核对的总数，请重读');
    }
    if(!visible.every(g=>number(g.expected)&&uuid.test(g.id)))return reject('分组信息不全，请重读');
    if(!total)return current?.records.length===0?current:reject('总人数为零，等待加载');
    const ids=new Set(visible.map(g=>g.id)),records=[];
    for(const row of data.wallets){
      if(!Array.isArray(row)||!Array.isArray(row[1]))return reject('钱包记录不完整');
      const [address,links,name]=row;
      if(family(address)!==net)continue;
      const selected=links.filter(id=>ids.has(id));
      if(selected.length)records.push([address,selected,name]);
    }
    if(records.length!==total)return reject(label+' 已核对 '+records.length+'/'+total+'，请重读');
    if(net==='sol'&&(data.wallets.some(r=>family(r[0])==='sol'&&!r[1].some(k=>ids.has(k)))||
      (data.resonanceOnly||[]).some(r=>family(Array.isArray(r)?r[0]:r)==='sol')))
      return reject('还有未核对的 SOL 地址');
    if(current&&current.records.length===total)return current;
    if(current&&net==='evm'&&gs.every(g=>number(g.expected))&&current.records.every(r=>r[1].length))return current;
    // 保留另一条链的实时编号用于重启核对。只保存有独立人数证明的分组关系。
    const scoped=full(net,{wallets:records,diag:{...d,primary:chain,walletCount:total}},
      [...visible,...groups.filter(g=>g.chain!=='multi'&&g.chain!==net)],now);
    if(!scoped)return reject('地址或分组未通过核对，请重读');
    if(net==='evm')scoped.source='bsc';
    return scoped;
  }
  // 只展开了一部分分组时，已展开组的计数可能全部正确。缺组或减少成员时再核对本链总数。
  function canReplace(old,value,diag){
    if(!old?.records?.length||!value.records.length)return true;
    if(value.source==='bsc'&&old.source!=='bsc')return false;
    const ids=new Set(value.groups.map(g=>g.id));
    if(value.records.length>=old.records.length&&old.groups.every(g=>ids.has(g.id)))return true;
    if(value.net==='sol'&&number(diag.totals?.sol))return diag.totals.sol===value.records.length;
    if(value.source==='bsc')return diag.totals?.bsc===value.records.length;
    return primary(diag)===value.net&&diag.walletCount===value.records.length;
  }
  // 只用本轮实时分组作交叉核对。没有可信 UUID 时宁可等待，不按组名或总人数猜账号。
  function match(v,net,data,groups){
    if(!v?.records.length||!data?.diag||!Array.isArray(data.wallets))return '';
    const d=data.diag;
    if(data.wallets.some(r=>family(r?.[0])===net)||
       (data.resonanceOnly||[]).some(r=>family(Array.isArray(r)?r[0]:r)===net)||
       (net==='sol'&&(d.typedSol||d.solCandidates||d.recovery?.rejected)))return '';
    const current=scopeOf(groups);
    if(!current.sol&&!current.evm)return '等待分组核对';
    let matched=false;
    for(const k of families){
      if(!current[k]||!v.scope[k])continue;
      if(current[k]!==v.scope[k])return '分组编号变化';
      matched=true;
    }
    if(!matched||current[net]&&!v.scope[net])return '缺少共同分组';
    const chain=net==='sol'?'sol':'bsc';
    if((net==='sol'||v.source==='bsc')&&d.totals?.[chain]!=null&&d.totals[chain]!==v.records.length)return '钱包人数变化';
    if(primary(d)===net&&number(d.walletCount)&&d.walletCount!==v.records.length)return '钱包人数变化';
    const known=new Map(v.groups.map(g=>[g.id,g.count]));
    for(const g of groups){
      if(known.has(g.id)&&(g.count>0||g.chain&&g.chain!==net))return '分组冲突';
      if(g.chain===net&&(!known.has(g.id)||g.count>0||g.expected!=null&&g.expected!==known.get(g.id)))return '分组人数变化';
    }
    return 'active';
  }
  function watch(update){
    if(typeof chrome==='undefined'||chrome.extension?.inIncognitoContext||!chrome.storage?.local)return null;
    const saved={},errors={},last={},pending={},reasons={};
    let enabled=false,revision=0;
    function load(){
      const id=++revision;
      chrome.storage.local.get(['rosterEnabled',...Object.values(keys)],raw=>{
        if(id!==revision||!raw)return;
        enabled=raw.rosterEnabled!==false;
        for(const net of families){
          const v=raw[keys[net]];
          saved[net]=enabled&&valid(v,net)?v:null;
          if(!enabled){delete last[net];delete errors[net];}
        }
        update();
      });
    }
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area==='local'&&['rosterEnabled',...Object.values(keys)].some(k=>Object.hasOwn(changes,k)))load();
    });
    load();
    const idle=()=>Promise.all(Object.values(pending));
    function save(data,groups,manual=false){
      if(!enabled||location.pathname!=='/follow'||document.hidden)return;
      const written={};
      for(const net of families){
        if(pending[net])continue;
        delete reasons[net];
        const value=capture(net,data,groups,Date.now(),reasons);
        if(!value)continue;
        if(!canReplace(saved[net],value,data.diag)){
          errors[net]=value.source==='bsc'?'已保留原 EVM 名单，请核对全部分组':'人数或分组减少，请核对总人数';
          continue;
        }
        delete errors[net];
        const signature=JSON.stringify([value.source,value.scope,value.groups,value.records]);
        if(!manual&&last[net]?.signature===signature&&value.at-last[net].at<300000)continue;
        pending[net]=chrome.runtime.sendMessage({type:'wtp-roster',op:'save',value}).then(result=>{
          if(result?.ok){
            last[net]={signature,at:value.at};delete errors[net];
            if(value.records.length)written[net]=value.at;
          }
          else errors[net]=result?.error||'保存失败';
        }).catch(()=>{errors[net]='保存失败';}).finally(()=>{pending[net]=false;});
      }
      // 手动保存等后台确认写入，仅向面板返回本轮成功写入的时间，面板再从本机读回核对。
      if(manual)return idle().then(()=>({written,issues:check()}));
    }
    function check(){
      if(!enabled||location.pathname!=='/follow')return null;
      const state={};
      for(const net of families)state[net]=pending[net]?'保存中…':reasons[net]||errors[net]||'';
      return state;
    }
    return {save,saved,errors,check,idle};
  }
  return {keys,families,valid,capture,canReplace,match,watch};
})();
