// 只在扩展弹窗和隔离脚本中使用。不会将保存的名单交给网页脚本或写入成交库。
const SolBackup=(()=>{
  // Windows 的 GMGN 会在两个同路径的标签间卸载钱包表。其他平台不安装备用逻辑。
  const nav=globalThis.navigator;
  const windows=/^Win/i.test(nav?.userAgentData?.platform || nav?.platform || '') ||
    (!nav?.userAgentData?.platform && /Windows NT/i.test(nav?.userAgent || ''));
  if(!windows)return {windows:false};
  const key='solBackup', limit=10000;
  const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  const validId=id=>typeof id==='string' && /^[\w-]{1,60}(?:@sol)?$/.test(id) && id!=='all_group';
  const clean=(v,n=100)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,n):'';
  const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function address(a){
    if(typeof a!=='string'||a.length<32||a.length>44)return false;
    let n=0n;
    for(const ch of a){const d=alphabet.indexOf(ch);if(d<0)return false;n=n*58n+BigInt(d);}
    return a.match(/^1*/)[0].length+(n?Math.ceil(n.toString(2).length/8):0)===32;
  }
  const scopeOf=list=>[...new Set(list.filter(g=>g.chain==='evm'&&g.count>0&&uuid.test(g.id)).map(g=>g.id))].sort();
  const warn=message=>{throw new Error(message)};
  const groupKey=s=>/^(?:default(?: group)?|默认(?:分组|组)?|默認(?:分組|組)?)$/i.test(s.trim())?'默认':s.trim();
  // 用实际 ID 保留一对多关系。行名、组名只保留纯文本。
  function pack(by,groups,records,scope,withNames=true){
    if(!records.length||records.length>limit||groups.length>500)warn('名单需包含 1 至 10,000 个 SOL 地址，最多 500 个组');
    const counts=new Map(),members=new Set();
    for(const g of groups){
      if(!validId(g.id)||counts.has(g.id)||!clean(g.name,120))warn('存在无效或重复的分组编号');
      counts.set(g.id,0);
    }
    const list=records.map(([a,ids,name])=>{
      if(!address(a)||members.has(a)||!Array.isArray(ids)||ids.length>500)warn('钱包地址无效或重复，请检查原名单');
      members.add(a);
      const gs=[...new Set(ids)];
      for(const id of gs){
        if(!counts.has(id))warn('分组编号未匹配，请重读名单');
        counts.set(id,counts.get(id)+1);
      }
      return withNames&&clean(name)?[a,gs,clean(name)]:[a,gs];
    });
    const picked=groups.map(g=>({id:g.id,name:clean(g.name,120),count:counts.get(g.id)})).filter(g=>g.count);
    const value={v:1,at:Date.now(),enabled:true,by,scope,groups:picked,records:list};
    if(JSON.stringify(value).length>4000000)warn('名单过大，请缩小导入范围');
    return value;
  }
  function live(data){
    if(!data?.diag||!Array.isArray(data.groups)||!Array.isArray(data.wallets))warn('未收到页面名单，请回到 GMGN 追踪页');
    const gs=data.groups.filter(g=>g.chain==='sol');
    const expected=gs.filter(g=>Number.isSafeInteger(g.expected));
    if(!gs.length||!gs.some(g=>g.count>0))warn('请到「追踪 → 钱包」选中 SOL，等人数加载完整后再保存');
    if(data.diag.limitReached || expected.some(g=>g.expected!==g.count))warn('分组人数还没对上，已保留原名单');
    const rows=data.wallets.filter(([a])=>!a.startsWith('0x'));
    const known=new Set(rows.map(r=>r[0]));
    for(const extra of data.resonanceOnly||[]){
      const [a,name]=Array.isArray(extra)?extra:[extra,''];
      if(typeof a==='string'&&!a.startsWith('0x')&&!known.has(a)){known.add(a);rows.push([a,[],name]);}
    }
    const total=data.diag.primary==='sol'?data.diag.walletCount:null;
    if(total!=null&&total!==rows.length)warn('已读 '+rows.length+' / '+total+'，人数不符，未覆盖原名单');
    if(!total&&expected.length!==gs.length)warn('请在「追踪 → 钱包」选中 SOL，等钱包人数出现再保存');
    if(data.diag.typedSol>rows.length||data.diag.solCandidates>rows.length)warn('还有地址未匹配，请等名单加载完成');
    const result=pack('page',gs,rows,scopeOf(data.groups));
    const counts=new Map(result.groups.map(g=>[g.id,g.count]));
    if(gs.some(g=>g.count!==(counts.get(g.id)||0)))warn('分组成员未对齐，未覆盖原名单');
    return result;
  }
  function parse(raw){
    if(!raw||raw.length>5000000)warn('请粘贴 GMGN 导出内容，最多 5 MB');
    let input;try{input=JSON.parse(raw.trim())}catch{warn('无法识别 JSON，请复制 GMGN 钱包导出的完整数组')}
    if(!Array.isArray(input)||!input.length||input.length>20000)warn('请使用 GMGN 导出的 JSON 数组，最多 20,000 行');
    const users=new Map(),counts=new Map();
    let skipped=0,dups=0;
    for(const entry of input){
      const a=clean(entry?.address??entry?.trackedWalletAddress,80);
      if(!address(a)){skipped++;continue;}
      if(entry.groups!=null&&!Array.isArray(entry.groups))warn('groups 应为分组名数组，请使用原始导出内容');
      const src=entry.groups??entry.groupNames??[];
      if(!Array.isArray(src)||src.length>500||src.some(n=>typeof n!=='string'||!n.trim()||n.length>120))warn('分组名格式不正确');
      let w=users.get(a);
      if(!w){w={a,groups:new Set(),name:''};users.set(a,w);}else dups++;
      const nm=clean(entry.name??entry.rename,80),emoji=clean(entry.emoji,16);
      if(!w.name)w.name=clean([emoji&& !nm.startsWith(emoji)?emoji:'',nm].filter(Boolean).join(' '));
      for(const n of src.length?src:['默认']){
        const name=groupKey(n);
        if(w.groups.has(name))continue;
        w.groups.add(name);
        counts.set(name,(counts.get(name)||0)+1);
        if(counts.size>500)warn('最多导入 500 个分组');
      }
    }
    if(!users.size)warn('没有有效的 SOL 钱包地址，未修改备用名单');
    if(users.size>limit)warn('最多保存 10,000 个 SOL 地址');
    return {users,counts,dups,skipped};
  }
  function choices(groups,rules){
    const known=new Map();
    for(const g of [...groups,...rules.filter(r=>r.src==='gmgn').map(r=>({id:r.gid,name:r.gname,chain:r.chain}))]){
      if(g.chain!=='sol'||!validId(g.id)||!clean(g.name,120))continue;
      const previous=known.get(g.id);
      if(!previous||previous.name==='SOL 分组 · '+g.id.slice(0,8))known.set(g.id,{id:g.id,name:clean(g.name,120)});
    }
    return [...known.values()];
  }
  function match(name,options){
    const hits=options.filter(g=>groupKey(g.name)===name);
    return hits.length===1?hits[0].id:'';
  }
  function buildImport(parsed,mapping,options,scope,withNames){
    const dest=new Map(options.map(g=>[g.id,g]));
    const ids=new Set([...mapping.values()].filter(Boolean));
    if([...ids].some(id=>!dest.has(id)))warn('请重新选择目标分组');
    const rows=Array.from(parsed.users.values(),w=>[w.a,[...w.groups].map(n=>mapping.get(n)).filter(Boolean),w.name]);
    return pack('json',[...ids].map(id=>dest.get(id)),rows,scope,withNames);
  }
  function validate(v){
    try{
      if(v?.v!==1||!['page','json'].includes(v.by)||!Number.isSafeInteger(v.at)||!Array.isArray(v.scope)||
         !v.scope.every(s=>uuid.test(s))||!Array.isArray(v.records)||!Array.isArray(v.groups))return null;
      const b=pack(v.by,v.groups,v.records,v.scope);
      b.enabled=v.enabled===true;b.at=v.at;
      return b;
    }catch{return null}
  }
  function tradePage(path){return /^\/[^/]+\/(?:token|trade)\/[^/]+/.test(path)}
  function view(path,doc,hasRows){
    if(tradePage(path))return 'trade';
    if(!/^\/follow\/?$/.test(path))return '';
    const active='[role="tab"][aria-selected="true"],.pi-tabs-tab-active,[role="tab"][data-state="active"]';
    const wallet=doc.querySelector('[data-testid="follow-tracking-wallet-tab"]');
    const tracking=doc.querySelector('[data-testid="follow-tracking-tab"]');
    if(wallet?.closest(active))return 'wallet';
    if(tracking?.closest(active))return 'tracking';
    const mounted=name=>Array.from(doc.querySelectorAll('[data-sentry-component="'+name+'"]')).some(
      el=>!el.closest('[hidden],[aria-hidden="true"],.pi-tabs-tabpane-hidden'));
    if(mounted('WalletTable'))return 'wallet';
    if(hasRows||mounted('TrackingBody'))return 'tracking';
    return '';
  }
  // 同一 /follow 下只在追踪流接管。钱包页一直显示真实人数，确保保存时可核对。
  function pick(b,path,data,pageGroups,selected,synced,retained,continuity=false,screen=''){
    if(!b?.enabled||!data?.diag||synced||retained)return '';
    if(!tradePage(path)&&!(screen==='tracking'&&/^\/follow\/?$/.test(path)))return '';
    const d=data.diag;
    if(d.typedSol||d.solCandidates||data.wallets?.some(([a])=>!a.startsWith('0x'))||
       data.resonanceOnly?.some(x=>!String(Array.isArray(x)?x[0]:x).startsWith('0x'))||
       pageGroups.some(g=>g.chain==='sol'&&g.count>0))return '';
    if(selected?.length&&!selected.includes('sol'))return '未选择 SOL';
    if(d.primary==='sol'&&d.walletCount!=null&&(d.walletCount===0||
        (b.by==='page'&&d.walletCount!==b.records.length)))return '钱包人数变化';
    const scope=scopeOf(pageGroups);
    const matchingGroup=pageGroups.some(g=>g.chain==='sol'&&uuid.test(g.id)&&b.groups.some(x=>x.id===g.id&&g.expected===x.count));
    if(b.scope.length&&!scope.length&&!continuity&&!matchingGroup)return '等待核对分组';
    if(b.scope.length&&scope.length&&b.scope.join(',')!==scope.join(','))return 'EVM 分组变化';
    const saved=new Map(b.groups.map(g=>[g.id,g]));
    for(const g of pageGroups){
      if(saved.has(g.id)&&g.chain&&g.chain!=='sol')return '分组链不符';
      if(g.chain==='sol'&&g.expected!=null){
        const n=saved.get(g.id)?.count||0;
        if((n&&n!==g.expected)||(b.by==='page'&&n!==g.expected))return 'SOL 分组变化';
      }
    }
    return 'active';
  }
  return {windows,view,key,parse,live,choices,match,buildImport,scopeOf,pack,validate,pick,tradePage};
})();
