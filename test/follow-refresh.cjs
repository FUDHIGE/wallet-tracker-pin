// 离线模拟刷新后 SOL 标签先到、钱包表迟到。无真实用户数据。
const {JSDOM}=require('jsdom');
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const id=n=>'bbbbbbbb-1111-2222-3333-'+String(n).padStart(12,'0');
const letters='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const address=i=>'A'.repeat(41)+letters[Math.floor(i/58)]+letters[i%58];
function records(n,offset=0){
  return Object.fromEntries(Array.from({length:n},(_,i)=>{
    const a=address(i+offset);
    return [a,{chain:'sol',address:a,following_address:a,group_ids:[id(8)],tg_alert_enabled:true}];
  }));
}
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
function page(path='/follow'){
  const dom=new JSDOM('<div id="__next"><div data-testid="chain-switch-current" data-chain="sol"></div><div data-sentry-component="WalletTrack"><span data-testid="follow-tracking-wallet-tab">钱包 291</span></div></div>',{url:'https://gmgn.ai'+path,runScripts:'outside-only',pretendToBeVisual:true});
  const ctx=dom.getInternalVMContext(),w=dom.window,d=w.document;
  if(process.env.WTP_TEST_PLATFORM)Object.defineProperty(w.navigator,'userAgentData',{value:{platform:process.env.WTP_TEST_PLATFORM}});
  const run=f=>vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
  const data={
    walletGroups:Array.from({length:7},(_,i)=>({group_id:id(i+1),group_name:'EVM'+i})),
    wallets:Array.from({length:333},(_,i)=>({following_address:'0x'+(i+1).toString(16).padStart(40,'0'),chain:'evm',group_ids:[id(i%7+1)]}))
  };
  d.getElementById('__next').__reactContainer$t={memoizedState:{memoizedState:data}};
  const tab=d.querySelector('span'),dep={read(){}},counter={read:t=>Object.keys(t(dep)).length};
  const storeValues=new Map([[dep,{}],[counter,291]]);
  const store={get(k){return storeValues.get(k)}};
  const head={memoizedState:[291,store,counter]};
  const parent={memoizedState:head};
  tab.__reactFiber$t={return:parent};
  let status,request;
  const cfg={enabled:true,rules:[{id:'s',on:true,src:'gmgn',chain:'sol',gid:id(8),gname:'模拟组',row:'none',popup:'none',sound:'none',pin:false,notify:false,sides:'both'}]};
  w.chrome={extension:{inIncognitoContext:false},runtime:{id:'mock',onMessage:{addListener:f=>request=f}},storage:{local:{get:(k,cb)=>cb(cfg),set:v=>Object.assign(cfg,v)},onChanged:{addListener(){}}}};
  run('config.js');run('resonance.js');run('bridge.js');run('reader.js');
  const bridge=vm.runInContext('TrackerBridge',ctx);
  return {data,head,parent,store,storeValues,tab,doc:d,read:()=>bridge.readGroups(),load:r=>storeValues.set(dep,r),
    run:()=>run('pin.js'),status:(reread=false)=>{request({type:'status',reread},{id:'mock'},v=>status=v);return status},
    close:()=>w.close()};
}
(async()=>{
 const p=page();
 try {
   const nr=()=>p.read().wallets.filter(([a])=>!a.startsWith('0x')).length;
   assert.equal(p.read().wallets.length,333);
   assert.equal(p.read().diag.walletCount,291);
   assert.equal(nr(),0);
   p.load(records(290));assert.equal(nr(),0);
   p.load(records(291));assert.equal(nr(),291);
   assert.equal(p.read().diag.recovery.source,'counter');
   assert.ok(p.read().groups.some(g=>g.count===291&&g.id===id(8)));
   p.load(records(291,1));assert.ok(!p.read().wallets.some(([a])=>a===address(0)));
   const bad=records(291);
   bad[address(3)].chain='bsc';p.load(bad);assert.equal(nr(),0);
   bad[address(3)].chain='sol';bad[address(2)].following_address=address(5);assert.equal(nr(),0);
   p.load(Object.fromEntries(Object.keys(bad).map(k=>[k,{remark:'模拟备注'}])));assert.equal(nr(),0);
   p.load(records(291));
   p.doc.querySelector('[data-testid="chain-switch-current"]').dataset.chain='bsc';assert.equal(nr(),0);
   p.doc.querySelector('[data-testid="chain-switch-current"]').dataset.chain='sol';
   const bar=p.doc.createElement('aside');bar.dataset.testid='follow-tracking-group-sidebar';
   bar.innerHTML='<div data-testid="follow-tracking-group-item-'+id(8)+'"><div><span>模拟组</span></div><div>5</div></div>';
   p.doc.body.append(bar);assert.equal(nr(),0);assert.equal(p.read().diag.recovery.rejected,true);
   bar.firstChild.lastChild.textContent='291';assert.equal(nr(),291);
   p.data.wallets.push({following_address:address(301),chain:'sol',group_ids:[id(8)]});assert.equal(nr(),1);
   p.data.wallets.pop();bar.remove();
   let called=0;
   p.head.memoizedState[2]={read:()=>{called++;return 291}};
   assert.equal(nr(),0);assert.equal(called,0);
   const dict=records(291);
   const tableAtom={read(){}};
   p.storeValues.set(tableAtom,dict);
   let h=p.head;for(let i=0;i<120;i++)h=h.next={memoizedState:null};
   h.next={memoizedState:[dict,p.store,tableAtom]};
   assert.equal(p.read().diag.recovery.source,'table');assert.equal(nr(),291);
   const title={group_id:id(8),group_name:'模拟组',wallet_nums:291,chain:'sol'};
   h.next.next={memoizedState:[[title],p.store,{}]};
   h.next.next.memoizedState[2].read=()=>{};
   assert.ok(p.read().groups.some(g=>g.name==='模拟组'&&g.count===291));
   p.storeValues.set(tableAtom,{});assert.equal(nr(),0);
 }finally{p.close()}
 const tx=page('/bsc/token/0x'+'a'.repeat(40));
 try{tx.load(records(291));assert.equal(tx.read().wallets.length,333)}finally{tx.close()}
 const q=page();
 try{
  q.run();await wait(300);
  assert.equal(q.status().diag.solWaiting,true);
  q.load(records(291));await wait(1700);
  assert.equal(q.status().diag.solSource,'counter');
  assert.equal(q.status().total,291);
  assert.equal(q.status().diag.walletCounts.evm,333);
  q.load({});q.status(true);await wait(430);
  assert.equal(q.status().total,0);
  q.load(records(291));q.status(true);await wait(420);
  assert.equal(q.status().total,291);
 }finally{q.close()}
 console.log('PASS 333 EVM + 291 SOL, count source, late hooks, removal, stale/mixed/partial/unrelated records, timeouts, manual rescan and route isolation');
})().catch(e=>{console.error(e);process.exitCode=1});
