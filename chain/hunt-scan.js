// 扒钱包 A/B. The worker supplies the only transport, clock and durable transaction.
(function (root) {
  'use strict';
  if(typeof importScripts==='function'&&!root.MnTraceEvidence)importScripts('chain/trace-evidence.js');
  const VERSION = 'evm-watch-v1', MIN = 60000, DAY = 86400000;
  const evm=root.MnEvmNetworks,chains=evm?.ids||['bsc','xlayer','ink'];
  const aliases = {bsc:['56','bsc'],xlayer:['196','xlayer'],ink:['57073','ink']};
  const thresholds = {minTokens:2,minCreators:2,maxTrades7:700,minPriorExclusive:0.01,maxAgeDays:7,minFirstSellSeconds:60};
  const deny = new Set('sandwich_bot dex_bot wash_trader bundler sniper rat_trader dev dev_split dev_team creator'.split(' '));
  const txt = (x,n=100) => typeof x==='string' ? x.trim().slice(0,n) : '';
  const addr = x => typeof x==='string' && /^0x[0-9a-f]{40}$/i.test(x) && !/^0x0{40}$/i.test(x) ? x.toLowerCase() : '';
  const key = (chain,a) => chain+':'+addr(a);
  const itemKey = t => key(t.chain,t.address);
  const rowKey = r => key(r.chain,r.wallet);
  const validNumber = x => (typeof x==='number' || typeof x==='string' && x.length<=96 && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d{1,3})?$/i.test(x)) && Number.isFinite(+x);
  const num = x => validNumber(x) ? +x : null;
  const nat = x => Number.isSafeInteger(num(x)) && +x>=0 ? +x : null;
  const time = x => num(x)>0 && +x<1e14 ? Math.floor(+x*(+x<1e11?1000:1)) : null;
  const labels = x => Array.isArray(x) && x.every(y=>typeof y==='string'&&y.trim().length>0) ? x.map(y=>txt(y)) : null;
  const list = (obj,k) => {
    const rows=Array.isArray(obj)?obj:obj?.[k];
    if(!Array.isArray(rows)) invalid();
    return rows;
  };
  const invalid = (msg='返回字段不完整，无法核验') => {throw Object.assign(new Error(msg),{code:'invalid'});};
  function check(ok,msg){if(!ok)throw new Error(msg);}
  function identity(r,chain,token,wallet){
    return r && typeof r==='object' &&
      [r.chain,r.chain_id,r.chainId,r.token?.chain,r.token?.chain_id,r.token?.chainId].every(v=>
        v==null || v==='' || (evm?evm.normalize(v)===chain:aliases[chain]?.includes(String(v).toLowerCase().replace(/[-_ ]/g,'')))) &&
      (!token || [r.token_address,r.token?.address,r.token?.token_address].every(v=>v==null || addr(v)===addr(token))) &&
      (!wallet || [r.wallet,r.wallet_address].every(v=>v==null || addr(v)===addr(wallet)));
  }
  // Inputs remain decimal strings in evidence and JSON. Do not apply display
  // rounding to threshold tests or to a sum made up of many small sales.
  function decimal(x){
    if(!validNumber(x))return null;
    const [s,exp]=String(x).toLowerCase().split('e');
    const [whole,frac='']=s.replace(/^[-+]/,'').split('.');
    return [BigInt((s[0]==='-'?'-':'')+whole+frac), frac.length-Number(exp||0)];
  }
  function plus(a,b,sign=1n){
    const d=Math.max(a[1],b[1]);
    return [a[0]*10n**BigInt(d-a[1])+sign*b[0]*10n**BigInt(d-b[1]),d];
  }
  const delta=(a,b)=>plus(a,b,-1n);
  const amount=a=>Number(String(a[0])+'e'+(-a[1]));
  const zero=[0n,0];
  const cents=decimal('0.01');
  function init(ctx) {
    const s=ctx.state.scan;
    if(!s.rule_version)Object.assign(s,{
      rule_version:VERSION,history:[],preview:null,groups:[],exclusions:{},
      batch:null,selected:null,autoRefresh:false,paused:false,error:'',lastSuccess:0,details:[]
    });
    // Extend beta.8's original exclusions without resetting a task or its records.
    s.exclusions??={};
    for(const c of chains)s.exclusions[c]??=[];
    return s;
  }
  function metadata(chain,address,r,rank=false){
    const t=r.token||r;
    return {chain,address,symbol:txt(t.symbol||r.symbol,50),name:txt(t.name||r.name,120),
      creator:[r.creator,r.dev?.creator_address,t.creator,t.dev?.creator_address].find(addr)||'',
      created:time(t.creation_timestamp??r.creation_timestamp??t.created_at),
      liquidity:num(r.liquidity??r.pool?.liquidity??t.liquidity),
      volume:num(rank?r.volume:(r.volume_1h??r.volume1h??r.volume_1hr??r.stat?.volume_1h)),
      selected:false,excluded:false};
  }
  function exclusions(s,p){
    for(const c of p.chains){
      let i=0;
      for(const t of p.tokens.filter(x=>x.chain===c)){
        t.excluded=s.exclusions[c].includes(addr(t.address));
        t.selected=!t.excluded && (p.mode!=='auto'||++i<=12);
      }
    }
  }
  function preview(s,p,now){
    check(Array.isArray(p.chains) && p.chains.length>0 && p.chains.every(c=>chains.includes(c)),'请先选择链');
    const cs=[...new Set(p.chains)];
    check(p.mode==='auto'||p.mode==='manual'&&cs.length===1,'手动模式一次只支持一条链');
    const a={mode:p.mode,chains:cs,tokens:[],errors:[],tasks:[],at:Math.max(now,(s.preview?.at||0)+1)};
    if(p.mode==='manual'){
      check(typeof p.text==='string'&&p.text.length<=8000,'请粘贴 2–30 个合约');
      const seen=new Set();
      p.text.split(/\r?\n/).forEach((line,i)=>{
        for(const x of line.split(/[,，]/)){
          const address=x.trim(), id=addr(address);
          if(!address)continue;
          const where='第 '+(i+1)+' 行'+(id?' '+address:'');
          if(!id){a.errors.push(where+' · 无效合约或零地址');continue;}
          if(seen.has(id)){a.errors.push(where+' · 重复，已去重');continue;}
          seen.add(id);a.tasks.push({kind:'info',chain:cs[0],address,where});
        }
      });
      if(seen.size<2 || seen.size>30){a.errors.push('请提供 2–30 个不同的有效合约');a.tasks=[];}
    }else a.tasks=cs.map(chain=>({kind:'rank',chain}));
    s.preview=a;
  }
  function selection(s,p){
    check(s.preview&&!s.preview.tasks.length&&Array.isArray(p.selected),'请先完成预览');
    const keys=new Set(p.selected.map(itemKey)), ts=s.preview.tokens.filter(t=>keys.has(itemKey(t))&&!t.excluded);
    check(ts.length>=2&&ts.length===keys.size,'所选合约已排除或不在本次预览');
    for(const chain of new Set(ts.map(t=>t.chain))){
      const n=ts.filter(t=>t.chain===chain).length;
      check(n>=2&&n<=30,'每条链至少选择 2 个，最多 30 个合约');
      if(p.autoRefresh) check(n<=12,'自动复查每条链最多 12 个合约');
    }
    return ts.map(t=>({...t,selected:true}));
  }
  function makeBatch(s,tokens,now,refresh){
    const prev=s.batch;
    const batch={id:crypto.randomUUID(),at:now,updatedAt:now,rule_version:VERSION,thresholds,
      tokens:tokens.map(t=>({...t,at:null,status:'waiting',count:null,error:'',code:''})),rows:[],
      records:{},phase:'交易者榜',done:0,total:tokens.length,partial:false,finished:false,failures:0,
      stage:'top',tasks:tokens.map(t=>({kind:'top',chain:t.chain,address:t.address})),failed:[],priorByKey:{}};
    // Prior results are reference only. Never carry hit counts over batches.
    for(const r of prev?.rows||[]){
      const previous= r.level==='待核验'||r.level==='候选'?r.previous:{level:r.level,at:r.at};
      if(previous||refresh)batch.priorByKey[rowKey(r)]={previous,
        dependency:r.dependency&&!r.dependency.reason?r.dependency:null,
        periods:refresh&&r.p7&&r.p30&&now>=r.p7.at&&now>=r.p30.at&&now-Math.min(r.p7.at,r.p30.at)<360*MIN?[r.p7,r.p30]:null};
    }
    s.batch=batch;s.paused=false;s.error='';s.details=[];
  }
  // A trace handoff is a fixed selection of wallet/contract pairs. Never turn
  // it into a token-wide scan, even on recovery or retry. Validate everything
  // before changing the current batch. Previous archives remain selectable.
  function review(s,p,now){
    check(!s.autoRefresh,'请先关闭当前任务的定时复查');
    check((!s.batch||s.batch.finished)&&!s.details.length&&!s.preview?.tasks.length,'已有任务未完成，请先处理当前任务');
    check(Array.isArray(p.items)&&p.items.length>=1&&p.items.length<=50,'每批复核 1–50 个链上地址');
    const tokens=new Map(),rows=new Map();
    for(const item of p.items){
      const chain=item?.chain,wallet=addr(item?.wallet);
      check(chains.includes(chain)&&wallet,'钱包或网络无效');
      check(Array.isArray(item.coins)&&item.coins.length>=2&&item.coins.length<=30,'每个钱包需在同链命中 2–30 个合约');
      const used=new Set();
      for(const c of item.coins){
        const address=addr(c?.address),at=c?.at;
        check(address&&address!==wallet&&(!c.chain||c.chain===chain),'代币合约或网络无效');
        check(Number.isSafeInteger(at)&&at>0&&at<=now,'缺少有效的盈利榜快照时间');
        const proof=root.MnTraceEvidence.pick(c.proof);
        check(proof&&proof.address===wallet&&proof.chain===chain&&proof.token_address===address,'盈利榜证据缺失或与链、合约、钱包不符');
        const k=key(chain,address),creator=addr(c.creator),created=time(c.created);
        check(!created||created<=at,'代币创建时间晚于盈利榜快照');
        if(!tokens.has(k)){
          tokens.set(k,{...metadata(chain,address,{symbol:c.symbol,creator,creation_timestamp:created}),selected:true,at});
          rows.set(k,new Map());
        }
        const t=tokens.get(k);
        check(at===t.at&&creator===t.creator&&created===t.created,'同一合约的盈利榜快照不一致');
        const m=rows.get(k),coin=reasonCoin(t,proof,at);
        const record={wallet,lastActive:time(proof.last_active_timestamp),seen:at,coin};
        check(!m.has(wallet)||JSON.stringify(m.get(wallet))===JSON.stringify(record),'同一钱包的合约证据冲突');
        m.set(wallet,record);used.add(k);
      }
      check(used.size>=2,'每个钱包需在同链命中至少两个不同合约');
    }
    check(tokens.size<=30,'一次复核最多 30 个不同合约');
    makeBatch(s,[...tokens.values()],now,false);
    s.selected=null;
    const b=s.batch;
    Object.assign(b,{source:'trace',phase:'补充合约资料',tasks:[],total:0});
    for(const t of b.tokens){
      const k=itemKey(t),records=[...rows.get(k).values()];
      b.records[k]=records;
      const missing=(!t.creator||!t.created)&&records.some(d=>d.coin.valid);
      Object.assign(t,{at:tokens.get(k).at,count:records.length,distinct:records.length,status:missing?'waiting':'done'});
      if(missing)append(b,[{kind:'reviewInfo',chain:t.chain,address:t.address}]);
    }
    if(!b.tasks.length)intersect(b);
  }
  async function reviewInfo(ctx,b,job){
    const {chain,address}=job,t=b.tokens.find(t=>itemKey(t)===itemKey(job));
    const reply=await ctx.request('token/info',{chain,address});
    if(!identity(reply,chain,address)||reply.address!=null&&addr(reply.address)!==address)invalid('代币身份不一致');
    const info=metadata(chain,address,reply),creator=t.creator||addr(info.creator),created=t.created||info.created;
    if(!creator||!created)invalid('创建者或创建时间缺失');
    if(t.creator&&info.creator&&t.creator!==addr(info.creator)||created>t.at||
      t.created&&info.created&&Math.floor(t.created/1000)!==Math.floor(info.created/1000))invalid('合约资料与原快照冲突');
    const fields={creator,created,symbol:t.symbol||info.symbol};
    Object.assign(t,fields,{status:'done',error:'',code:''});
    for(const d of b.records[itemKey(t)])Object.assign(d.coin,fields);
    // A recovered checkpoint may not retain references between rows and records.
    for(const r of b.rows)for(const c of r.coins)if(itemKey(c)===itemKey(t))Object.assign(c,fields);
  }
  async function action(ctx,op,p={}){
    const s=init(ctx),now=ctx.now(),b=s.batch;
    if(op==='scan.preview'){
      preview(s,p,now);s.error='';
    }else if(op==='scan.exclude'){
      const a=addr(p.address);
      check(chains.includes(p.chain)&&a,'无效合约');
      const ex=new Set(s.exclusions[p.chain]);
      if(p.excluded)ex.add(a);else ex.delete(a);
      s.exclusions[p.chain]=[...ex];
      if(s.preview)exclusions(s,s.preview);
    }else if(op==='scan.group'){
      const name=txt(p.name,50);
      check(name,'请填写币组名');
      check(!s.groups.some(g=>g.name===name),'币组名称已存在');
      s.groups.push({id:crypto.randomUUID(),at:now,name,tokens:selection(s,p),rule_version:VERSION});
    }else if(op==='scan.load'){
      const g=s.groups.find(x=>x.id===p.id);check(g,'未找到币组');
      s.preview={mode:'group',chains:[...new Set(g.tokens.map(t=>t.chain))],tokens:g.tokens.map(t=>({...t})),tasks:[],errors:[],
        at:Math.max(now,(s.preview?.at||0)+1),savedAt:g.at};
      exclusions(s,s.preview);
    }else if(op==='scan.removeGroup'){
      s.groups=s.groups.filter(g=>g.id!==p.id);
    }else if(op==='scan.review'){
      review(s,p,now);
    }else if(op==='scan.start'){
      check(!b||b.finished,'请先完成当前扫描');
      const ts=selection(s,p); s.selected=null; s.autoRefresh=p.autoRefresh===true;makeBatch(s,ts,now,false);
    }else if(op==='scan.pause'){
      s.paused=p.paused===true;
    }else if(op==='scan.retry'){
      check(!s.selected&&b?.finished&&b.failed.length,'当前没有可重试的失败项');
      s.paused=false;s.error='';b.finished=false;
      b.tasks=b.failed;b.failed=[];b.failures=0;b.total=b.done+b.tasks.length;
      for(const t of b.tokens)if(t.status==='error'){t.status='waiting';t.error='';t.code='';}
      b.stage=b.tasks.some(t=>t.kind==='top'||t.kind==='reviewInfo')?'top':'retry';
      b.phase='重试失败项';
    }else if(op==='scan.refresh'){
      if(p.enabled){
        check(b?.source!=='trace','复核已选钱包不会开启定时扫描');
        check(b&&chains.every(c=>b.tokens.filter(t=>t.chain===c).length<=12),'自动复查每条链最多 12 个合约');
      }
      s.autoRefresh=p.enabled===true;
    }else if(op==='scan.history'){
      if(!p.id||p.id===b?.id)s.selected=null;
      else{
        check(s.history.some(h=>h.id===p.id),'未找到该批次');
        const selected=await ctx.archive.get(p.id);check(selected,'批次已过保留期');s.selected=selected;
      }
    }else if(op==='scan.stats'){
      const row=b?.rows.find(r=>rowKey(r)===rowKey(p));
      check(!s.selected&&row,'请在当前批次查看');
      if(!s.details.some(r=>rowKey(r)===rowKey(row)))s.details.push({kind:'stats',chain:row.chain,wallet:row.wallet});
    }else throw new Error('未知的扒钱包操作');
  }
  function reasonCoin(t,r,at){
    const tags=labels(r.tags),maker=labels(r.maker_token_tags),all=[...new Set([...(tags||[]),...(maker||[])])];
    const kind=nat(r.addr_type),buys=nat(r.buy_tx_count_cur),sells=nat(r.sell_tx_count_cur);
    const transferCount=nat(r.transfer_in_count),transferAmount=num(r.history_transfer_in_amount);
    const transferred=decimal(r.history_transfer_in_amount);
    const known=typeof r.transfer_in==='boolean' && transferCount!==null && transferred && transferred[0]>=0n;
    const inbound=r.transfer_in===true||transferCount>0||transferred&&transferred[0]>0n?true:known?false:null;
    const gain=decimal(r.realized_profit),reasons=[];
    const missing=kind===null||buys===null||sells===null||!known||!gain||typeof r.is_suspicious!=='boolean'||!tags||!maker;
    if(missing)reasons.push('字段缺失或格式异常');
    if(kind!==null&&kind!==0)reasons.push('非普通地址');
    if(!buys||!sells)reasons.push('缺少买入或卖出证据');
    if(gain&&gain[0]<=0n)reasons.push('未实现正收益');
    if(inbound)reasons.push('转入，成本待核');
    if(r.is_suspicious===true)reasons.push('可疑标记');
    for(const name of all)if(deny.has(name.toLowerCase()))reasons.push('风险标签 '+name);
    return {chain:t.chain,address:t.address,symbol:t.symbol,creator:t.creator,created:t.created,buys,sells,
      realized:gain?String(r.realized_profit):null,inbound,transferCount,transferAmount,tags:all,valid:!reasons.length,
      kind,suspicious:typeof r.is_suspicious==='boolean'?r.is_suspicious:null,sourceTags:tags,makerTags:maker,
      transferFlag:typeof r.transfer_in==='boolean'?r.transfer_in:null,missing,reasons,
      firstBuy:null,firstSell:null,interval:null,review:'',at};
  }
  const creators=coins=>new Set(coins.map(c=>addr(c.creator)).filter(Boolean)).size;
  const young=(b,c)=>c.valid&&c.created>0&&c.created<=b.at&&b.at-c.created<=7*DAY;
  // A missing full ranking affects the whole chain. In a fixed handoff, a
  // failed metadata read affects only the selected wallets holding that token.
  const pending=(b,r)=>b.tokens.some(t=>t.chain===r.chain&&t.status!=='done'&&t.status!=='empty'&&
    (b.source!=='trace'||r.coins.some(c=>c.valid&&itemKey(c)===itemKey(t))));
  function evaluate(b,r){
    const clean=r.coins.filter(c=>c.valid),recent=clean.filter(c=>young(b,c)),reasons=[];
    r.hits=clean.length;r.creators=creators(clean);r.reasons=reasons;r.prior=null;
    r.eligible=r.hits>=2&&r.creators>=2;
    if(clean.filter(c=>c.creator).length>r.creators)reasons.push('创建者重复，留意公共部署工厂');
    if(pending(b,r)){
      r.level='待核验';reasons.push(b.source==='trace'?'合约资料待补齐':'本链榜单不完整，临时结果');return;
    }
    if(!r.eligible){
      if(r.hits<2)reasons.push('不足两种合格代币');
      if(r.creators<2)reasons.push('独立创建者不足两位');
      r.level=r.coins.some(c=>c.missing||c.valid&&!c.creator)?'待核验':'其他';return;
    }
    if(!r.p7||!r.p30||Math.abs(r.p7.at-r.p30.at)>5*MIN){
      r.level='待核验';reasons.push(r.periodError||'周期盈亏待核验');return;
    }
    const p7=decimal(r.p7.raw),p30=decimal(r.p30.raw),prior=delta(p30,p7);
    r.prior=amount(prior);
    if(r.p7.buy+r.p7.sell>700){r.level='高频';reasons.push('7 天交易超过 700 笔');return;}
    if(p7[0]<=0n||p30[0]<=0n){r.level='其他';reasons.push('7 天或 30 天已实现盈亏非正');return;}
    if(creators(recent)<2){
      r.level='观察';reasons.push('独立创建者的合格新币不足两种');return;
    }
    r.level='新币复核';
    if(delta(prior,cents)[0]<=0n)reasons.push('前 23 天估算未超过 $0.01');
    const qualified=creators(recent.filter(c=>c.passed))>=2;
    if(!qualified){
      if(recent.some(c=>!c.complete)){r.level='待核验';reasons.push('首卖流水待核验');}
      else reasons.push('首卖间隔达标的独立来源不足两种');
    }else if(delta(prior,cents)[0]>0n)r.level='优先观察';
  }
  function period(r,at){
    const realized=num(r.realized_profit),unrealized=num(r.unrealized_profit),buy=nat(r.buy),sell=nat(r.sell);
    return [realized,unrealized,buy,sell].includes(null)?null:{realized,raw:String(r.realized_profit),unrealized,buy,sell,at};
  }
  function append(b,tasks){b.tasks.push(...tasks);b.total+=tasks.length;}
  function pairJobs(b,rows){
    for(const chain of chains){
      const subset=rows.filter(r=>r.chain===chain);
      for(let i=0;i<subset.length;i+=100){
        const list=subset.slice(i,i+100);
        for(const days of [7,30]){
          const wallets=list.filter(r=>!r['p'+days]).map(r=>r.wallet);
          if(wallets.length)append(b,[{kind:'pnl',chain,days,wallets}]);
        }
      }
    }
  }
  function intersect(b){
    const byWallet=new Map(),rawChains=new Map(),old=new Map(b.rows.map(r=>[rowKey(r),r]));
    for(const t of b.tokens){
      const records=b.records[itemKey(t)]||[];
      for(const d of records){
        const k=key(t.chain,d.wallet),a=addr(d.wallet);
        if(!rawChains.has(a))rawChains.set(a,new Set());
        rawChains.get(a).add(t.chain);
        if(!byWallet.has(k))byWallet.set(k,{chain:t.chain,wallet:d.wallet,coins:[],lastActive:null});
        const row=byWallet.get(k);row.coins.push(d.coin);
        if(d.lastActive>row.lastActive)row.lastActive=d.lastActive;
      }
    }
    b.rows=[];
    for(const [k,r] of byWallet){
      if(r.coins.length<2)continue;
      const prev=b.priorByKey[k],prior=old.get(k);
      if(prior&&prior.rawHits===r.coins.length){
        prior.crossChain=rawChains.get(addr(r.wallet)).size>1;
        evaluate(b,prior);b.rows.push(prior);continue;
      }
      Object.assign(r,{at:b.updatedAt,rawHits:r.coins.length,crossChain:rawChains.get(addr(r.wallet)).size>1,
        previous:prev?.previous||null,p7:prev?.periods?.[0]||null,p30:prev?.periods?.[1]||null,stats:null,
        dependency:prev?.periods?prev.dependency:null});
      evaluate(b,r);b.rows.push(r);
    }
    b.rows.sort((a,c)=>c.hits-a.hits||c.rawHits-a.rawHits||a.chain.localeCompare(c.chain));
    b.stage='periods';b.phase='分期盈亏';
    const ready=b.rows.filter(r=>r.eligible&&!pending(b,r)&&!r.periodQueued);
    pairJobs(b,ready);
    for(const r of ready)r.periodQueued=true;
  }
  async function readPreview(ctx,s,job){
    const p=s.preview,{chain,address}=job;
    if(job.kind==='rank'){
      const reply=await ctx.request('market/rank',{chain,interval:'1h',order_by:'volume',direction:'desc',limit:30});
      if(!identity(reply,chain))invalid('榜单链不一致');
      const data=list(reply,'rank'),seen=new Set();
      const rows=data.filter(r=>identity(r,chain)&&addr(r.address)).sort((a,b)=>(num(b.volume)||0)-(num(a.volume)||0));
      for(const r of rows){
        const id=addr(r.address);
        if(seen.has(id))continue;
        seen.add(id);
        const t=metadata(chain,r.address,r,true);
        p.tokens.push(t);
        if(!t.creator||!t.created)p.tasks.push({kind:'info',chain,address:t.address,fill:true});
        if(seen.size===30)break;
      }
      if(seen.size<30)p.errors.push(chain.toUpperCase()+' · 前 30 榜只收到 '+seen.size+' 个有效合约');
    }else{
      const reply=await ctx.request('token/info',{chain,address});
      if(!identity(reply,chain,address)||reply.address!=null&&addr(reply.address)!==addr(address))invalid('代币身份不一致');
      const token=metadata(chain,address,reply);
      if(job.fill){
        const t=p.tokens.find(t=>itemKey(t)===itemKey(job));
        if(t)for(const field of ['creator','created','name','liquidity','symbol']){
          if(t[field]==null||t[field]==='')t[field]=token[field];
        }
      }else{
        if(!token.name&&!token.symbol&&!token.creator&&!token.created)invalid('合约解析无记录');
        p.tokens.push(token);
      }
    }
    exclusions(s,p);
  }
  async function traders(ctx,b,job){
    const {chain,address}=job, t=b.tokens.find(t=>itemKey(t)===itemKey(job));
    const reply=await ctx.request('market/token_top_traders',{chain,address,order_by:'profit',direction:'desc',limit:100});
    if(!identity(reply,chain,address))invalid('交易者榜链或合约不一致');
    const data=list(reply,'list'),map=new Map(),at=ctx.now();
    for(const r of data){
      const w=addr(r?.address);
      if(!w)continue;
      if(!identity(r,chain,address,w))invalid('交易者身份不一致');
      const lastActive=time(r.last_active_timestamp??r.last_active_at??r.last_active_time??r.last_transaction_timestamp??r.last_trade_timestamp);
      const seen=time(r.update_timestamp??r.updated_at??r.as_of)??lastActive??at;
      if(!map.has(w)||map.get(w).seen<=seen)map.set(w,{wallet:r.address,lastActive,seen,coin:reasonCoin(t,r,at)});
    }
    if(data.length&&!map.size)invalid('榜单没有可核验的地址');
    b.records[itemKey(t)]=[...map.values()];
    Object.assign(t,{count:data.length,distinct:map.size,at,status:data.length?'done':'empty',error:'',code:''});
  }
  async function periods(ctx,b,job){
    const {chain,wallets,days}=job;
    const reply=await ctx.request('user/wallet_profits',{chain,wallet_addresses:wallets,period:days+'d'});
    if(!identity(reply,chain))invalid('周期响应链不一致');
    const requested=new Set(wallets.map(addr)),at=ctx.now(),byWallet=new Map();
    for(const r of list(reply,'list')){
      const w=addr(r?.wallet_address);
      if(!requested.has(w)||!identity(r,chain,null,w))continue;
      byWallet.set(w,byWallet.has(w)?null:period(r,at));
    }
    const missing=[];
    for(const r of b.rows){
      const w=addr(r.wallet);
      if(r.chain!==chain||!requested.has(w))continue;
      r.at=at;
      const data=byWallet.get(w);
      if(!data){missing.push(r.wallet);r.periodError='周期地址缺失或数据不完整';}
      else {r['p'+days]=data;r.periodError='';}
      evaluate(b,r);
    }
    if(missing.length){
      const replacement={...job,wallets:missing,again:true};
      if(!job.again)append(b,[replacement]);else b.failed.push({...replacement,again:false});
    }
  }
  function nextStage(b){
    const stale=[];
    for(const r of b.rows){
      if(!r.eligible||pending(b,r))continue;
      if(r.p7&&r.p30&&Math.abs(r.p7.at-r.p30.at)>5*MIN){
        r.p7=null;r.p30=null;r.periodError='周期快照间隔超过 5 分钟';evaluate(b,r);
        if(!r.repaired){r.repaired=true;stale.push(r);}
        else for(const days of [7,30])b.failed.push({kind:'pnl',chain:r.chain,wallets:[r.wallet],days});
      }
    }
    if(stale.length){pairJobs(b,stale);return;}
    const reviews=[],all=[];
    for(const r of b.rows){
      evaluate(b,r);
      if(!r.p7||!r.p30||!r.eligible||r.reviewQueued||['高频','其他'].includes(r.level))continue;
      if(pending(b,r))continue;
      const params={kind:'flow',chain:r.chain,wallet:r.wallet};
      const recent=r.coins.filter(c=>young(b,c));
      if(creators(recent)>=2){
        for(const c of recent){
          c.review='逐笔复核中';
          reviews.push({...params,address:c.address});
        }
      }
      r.reviewQueued=true;
      // Only re-evaluate the 30d attribution when the matched P30 snapshot changes.
      if(!r.dependency||r.dependency.end!==r.p30.at)all.push(params);
    }
    b.stage='flows';b.phase='逐笔复核';append(b,[...reviews,...all]);
  }
  function readEvent(x,job,at){
    const token=addr(x?.token?.address??x?.token_address), side=txt(x?.event_type??x?.type,40).toLowerCase().replace(/[_ -]/g,'');
    const stamp=time(x?.timestamp);
    if(!token||!side||!stamp||stamp>at||!identity(x,job.chain,token,job.wallet)||
      addr(x.wallet??x.wallet_address)!==addr(job.wallet)||job.address&&token!==addr(job.address))invalid('流水链、钱包、合约或时间冲突');
    const hash=txt(x.tx_hash,150).toLowerCase();
    if(!hash)invalid('流水缺少交易哈希');
    const seq=x.log_index??x.event_index??x.tx_index_in_tx??x.event_id??x.event_seq;
    if(x.type!=null&&x.event_type!=null&&txt(x.type).toLowerCase().replace(/[_ -]/g,'')!==side)invalid('流水方向不一致');
    const id=typeof seq==='string'&&seq.length>0||Number.isSafeInteger(seq)?String(seq).slice(0,100):'';
    const usd=validNumber(x.cost_usd)?String(x.cost_usd):null;
    const basis=validNumber(x.buy_cost_usd)?String(x.buy_cost_usd):null;
    const quantity=validNumber(x.token_amount)?String(x.token_amount):null;
    const ref=JSON.stringify([token,side,hash,...(id?[id]:[stamp,quantity,usd])]);
    return {ref,token,side,hash,id,stamp,usd,basis,quantity,gas:validNumber(x.gas_usd)?String(x.gas_usd):null};
  }
  function firstSale(coin,events,at){
    const first=side=>events.find(e=>e.side===side)?.stamp??null;
    coin.firstBuy=first('buy');coin.firstSell=first('sell');coin.reviewedAt=at;
    coin.interval=coin.firstBuy&&coin.firstSell?(coin.firstSell-coin.firstBuy)/1000:null;
    const transfer=events.some(e=>e.side.startsWith('transfer'));
    coin.timeConflict=!!(coin.firstBuy&&coin.created&&coin.firstBuy<coin.created);
    const future=coin.firstSell>coin.at||coin.firstBuy>coin.at;
    coin.complete=!transfer&&!future&&coin.interval!==null&&coin.interval>=0;
    coin.passed=coin.complete&&coin.interval>=60;
    const note=transfer?'存在转入或转出':future?'首笔成交晚于榜单快照':coin.interval===null?'未找到首买或首卖':coin.interval<0?'首卖早于首买':
      coin.passed?'首卖间隔通过':'首卖间隔不足 60 秒';
    coin.review=note+(coin.timeConflict?' · 时间冲突，首买早于创建':'');
    coin.firstBuyHash=events.find(e=>e.side==='buy')?.hash||'';
    coin.firstSellHash=events.find(e=>e.side==='sell')?.hash||'';
  }
  function dependency(events,r,reason='',at){
    let total=zero,max=zero,token='',missing=0,sells=0;
    const grouped=new Map(),errors=reason?[reason]:[];
    const end=r.p30.at,start=end-30*DAY;
    for(const e of events){
      if(e.stamp<start||e.stamp>end)continue;
      if(e.side.startsWith('transfer')){if(!errors.includes('存在转账'))errors.push('存在转账');continue;}
      if(e.side!=='sell')continue;
      sells++;
      const usd=decimal(e.usd),basis=decimal(e.basis);
      if(!usd||!basis||usd[0]<0n||basis[0]<=0n){missing++;continue;}
      const profit=delta(usd,basis);
      total=plus(total,profit);grouped.set(e.token,plus(grouped.get(e.token)||zero,profit));
    }
    for(const [address,p] of grouped)if(delta(p,max)[0]>0n){token=address;max=p;}
    const diff=delta(total,decimal(r.p30.raw));
    if(missing)errors.push('成本缺失');
    if(!sells||sells!==r.p30.sell)errors.push('卖出笔数未对齐');
    if(delta([diff[0]<0n?-diff[0]:diff[0],diff[1]],cents)[0]>0n)errors.push('与 30 天已实现盈亏不符');
    return {at,start,end,total:amount(total),max:amount(max),token,rest:errors.length?null:amount(delta(total,max)),
      missing,diff:amount(diff),reason:errors.join(' · '),sells,coverage:(sells-missing)/Math.max(sells,r.p30.sell,1),
      perToken:[...grouped].map(([address,value])=>({address,profit:amount(value)}))};
  }
  async function activities(ctx,b,job){
    const {chain,wallet,address,cursor}=job,r=b.rows.find(x=>rowKey(x)===rowKey(job));
    const coin=address?r.coins.find(t=>itemKey(t)===itemKey(job)):null;
    const reply=await ctx.request('user/wallet_activity',{chain,wallet_address:wallet,limit:50,
      ...(address?{token_address:address}:{}),...(cursor?{cursor}:{})});
    if(!identity(reply,chain,address,wallet))invalid('流水归属不一致');
    const rows=list(reply,'activities'),next=reply.next??reply.next_cursor,at=ctx.now();
    if(rows.length>=50&&!(('next' in reply)||('next_cursor' in reply)||reply.has_more===false))invalid('流水分页信息缺失');
    if(next!=null&&typeof next!=='string'&&!Number.isSafeInteger(next)||reply.has_more&&(!next||next==='0'))invalid('分页游标缺失');
    const more=!!next&&next!=='0';
    if(more&&!String(next).trim())invalid('无效分页游标');
    if(more&&(!rows.length||String(next).length>4096||(job.cursors||[]).includes(String(next))))invalid('流水分页断档或游标重复');
    const events=new Map((job.events||[]).map(e=>[e.ref,e])),inPage=new Set();
    let older=!!rows.length;
    for(const row of rows){
      const e=readEvent(row,job,at),previous=events.get(e.ref);
      if(e.stamp>=r.p30.at-30*DAY)older=false;
      if(previous&&(previous.usd!==e.usd||previous.basis!==e.basis||previous.stamp!==e.stamp||previous.quantity!==e.quantity))
        invalid('重复流水字段不一致');
      if(inPage.has(e.ref)&&!e.id)invalid('缺少事件序号，无法区分拆单');
      events.set(e.ref,e);inPage.add(e.ref);
    }
    if(more&&events.size===(job.events||[]).length)invalid('流水重复分页');
    const all=[...events.values()].sort((a,b)=>a.stamp-b.stamp);
    if(more&&(coin||!older)){
      const cursors=[...(job.cursors||[]),String(next)];
      if(coin&&cursors.length>=3)coin.review='后台续拉 · 待核验';
      const continuation={...job,firstSeenAt:job.firstSeenAt||at,cursor:String(next),cursors,events:all};
      if(cursors.length<3)b.tasks.unshift(continuation);else b.tasks.push(continuation);
      b.total++;
      return cursors.length===3;
    }
    // Keep transaction evidence available in the local export without sending
    // thousands of fills through every UI poll or rewriting them at each tick.
    const evidenceKey='scan.activity.'+b.id+'.'+rowKey(r)+'.'+(addr(address)||'30d');
    await ctx.archive.put(evidenceKey,{chain,wallet,address:address||null,rule_version:VERSION,
      batchId:b.id,at,firstSeenAt:job.firstSeenAt||at,events:all.map(({ref,...e})=>e)});
    if(coin){firstSale(coin,all,at);coin.evidenceKey=evidenceKey;coin.events=all.length;}
    else r.dependency={...dependency(all,r,'',at),evidenceKey};
    r.at=at;evaluate(b,r);
  }
  async function details(ctx,b,job){
    const r=b.rows.find(x=>rowKey(x)===rowKey(job));
    const reply=await ctx.request('user/wallet_stats',{chain:r.chain,wallet_address:r.wallet,period:'30d'});
    if(!identity(reply,r.chain,null,r.wallet)||!identity(reply.common||{},r.chain,null,r.wallet))invalid('钱包统计归属不一致');
    const w=num(reply.pnl_stat?.winrate);
    r.stats={token_num:nat(reply.pnl_stat?.token_num),winrate:w!==null&&w>=0&&w<=1?w:null,
      tags:labels(reply.common?.tags??reply.tags),at:ctx.now(),error:''};
  }
  function fail(s,b,job,err,at){
    const code=err?.code||'api',error=code==='invalid'?txt(err.message):
      ({auth:'鉴权或权限失败',rate:'接口限流',network:'网络异常',timeout:'请求超时',unsupported:'链或接口不支持',quota:'套餐额度不足'})[code]||'接口返回异常';
    s.error=error;
    if(job.kind==='rank'||job.kind==='info'){
      s.preview.errors.push((job.where||job.address||job.chain)+' · '+error);return;
    }
    if(job.kind==='stats'){
      const r=b.rows.find(x=>rowKey(x)===rowKey(job));
      r.stats={...(r.stats||{tags:[],winrate:null,token_num:null}),error};return;
    }
    if(job.kind==='top'||job.kind==='reviewInfo'){
      const t=b.tokens.find(t=>itemKey(t)===itemKey(job));
      Object.assign(t,{status:'error',error,code,at:job.kind==='top'?at:t.at});
    }
    if(job.kind==='flow'){
      const r=b.rows.find(x=>rowKey(x)===rowKey(job));
      if(job.address){
        const coin=r.coins.find(c=>itemKey(c)===itemKey(job));
        coin.complete=false;coin.review=error+' · 待核验';
      }else r.dependency=dependency(job.events||[],r,error,at);
      // Retry the failed review from its newest page, not a suspect cursor.
      job={kind:'flow',chain:job.chain,wallet:job.wallet,address:job.address};
    }
    if(job.kind==='pnl'){
      for(const r of b.rows)if(r.chain===job.chain&&job.wallets.includes(r.wallet))r.periodError=error;
    }
    b.failed.push({...job,code,error,at});b.partial=true;
  }
  function publicBatch(b){
    if(!b)return null;
    const {tasks,records,priorByKey,stage,failed,...batch}=b;
    return {...batch,failures:failed?.length??batch.failures};
  }
  async function finish(ctx,s,b){
    b.partial=b.failed.length>0;
    b.failures=b.failed.length;
    b.phase=b.partial?'部分完成':'已完成';
    b.updatedAt=ctx.now();
    for(const r of b.rows)evaluate(b,r);
    const batch=publicBatch(b);
    await ctx.archive.put(b.id,{...batch,finished:true});
    b.finished=true;
    s.history=[{id:b.id,at:b.at,count:b.rows.length},...s.history.filter(x=>x.id!==b.id&&x.at>b.updatedAt-45*DAY)];
    if(!b.failed.some(j=>j.kind==='top'||j.kind==='reviewInfo')){delete b.records;delete b.priorByKey;}
    if(!b.partial&&!s.preview?.errors.length)s.error='';
  }
  const running=s=>!s.paused&&!!(s.preview?.tasks.length||s.details.length||s.batch&&!s.batch.finished);
  function status(ctx){
    const s=ctx.state.scan;
    return {active:!!s?.rule_version && (running(s)||!s.paused&&s.autoRefresh)};
  }
  async function tick(ctx){
    const s=init(ctx),start=ctx.now(),old=s.batch;
    if(s.paused)return false;
    if(s.autoRefresh&&old?.finished&&start-old.updatedAt>=15*MIN&&!s.details.length){
      const ts=old.tokens.filter(t=>!s.exclusions[t.chain].includes(addr(t.address)));
      if(old.tokens.some(c=>ts.filter(t=>t.chain===c.chain).length<2)){
        s.autoRefresh=false;s.error='排除后每条链需保留至少 2 个合约，自动复查已关闭';
      }else makeBatch(s,ts,start,true);
    }
    for(let n=0;n<4&&ctx.now()-start<4000&&!s.paused;n++){
      const b=s.batch;
      const queue=s.preview?.tasks.length?s.preview.tasks:s.details.length?s.details:b&&!b.finished?b.tasks:null;
      if(!queue)break;
      if(!queue.length){
        if(b.stage==='top')intersect(b);
        else if(b.stage==='periods'||b.stage==='retry')nextStage(b);
        else await finish(ctx,s,b);
        continue;
      }
      // Keep the task on disk while awaiting I/O. A suspended worker can
      // replay this read safely. All changes and the next cursor commit together.
      const job=queue.shift();
      const scanJob=b&&queue===b.tasks;
      let hold=false;
      try{
        if(job.kind==='stats'){
          await details(ctx,b,job);
          if(b.finished)await ctx.archive.put(b.id,publicBatch(b));
        }
        else if(!scanJob)await readPreview(ctx,s,job);
        else if(job.kind==='reviewInfo')await reviewInfo(ctx,b,job);
        else if(job.kind==='top')await traders(ctx,b,job);
        else if(job.kind==='pnl')await periods(ctx,b,job);
        else hold=await activities(ctx,b,job);
        s.lastSuccess=ctx.now();
      }catch(err){
        if(['rate','auth','quota','stopped'].includes(err?.code)){
          // The transport owns account-wide backoff. No request should be
          // silently consumed while the key, permission or rate is blocked.
          queue.unshift(job);
          if(scanJob&&(job.kind==='top'||job.kind==='reviewInfo')){
            const token=b.tokens.find(t=>itemKey(t)===itemKey(job));
            token.code=err.code;token.error=({rate:'限流等待',auth:'鉴权失败',quota:'套餐额度不足',stopped:'任务暂停'})[err.code];
          }
          return true;
        }
        fail(s,b,job,err,ctx.now());
        hold=['network','timeout'].includes(err?.code);
      }
      if(scanJob){b.done++;b.updatedAt=ctx.now();b.failures=b.failed.length;}
      if(hold)break;
      if(ctx.now()-start>=1700&&n<3)break;
    }
    return running(s);
  }
  function view(ctx){
    const s=init(ctx),p=s.preview;
    return {preview:p?{mode:p.mode,chains:p.chains,at:p.at,tokens:p.tokens,loading:!!p.tasks.length,errors:p.errors,savedAt:p.savedAt}:null,
      groups:s.groups,exclusions:s.exclusions,batch:s.selected||publicBatch(s.batch),history:s.history,
      historical:!!s.selected,autoRefresh:s.autoRefresh,paused:s.paused,busy:!!(s.preview?.tasks.length||s.details.length||s.batch&&!s.batch.finished),
      lastSuccess:s.lastSuccess,error:s.error};
  }
  root.MnHuntScan=Object.freeze({action,tick,view,status});
})(globalThis);
