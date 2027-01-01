// 按多链追踪页的两处人数和折叠结构构造虚拟数据。只用模拟地址和组名。
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(f,'utf8'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const manifest=JSON.parse(read('manifest.json'));
const app=new JSDOM('<div id="__next"></div><span data-testid="chain-switch-current" data-chain="bsc"></span><span data-testid="follow-tracking-wallet-tab">钱包 333</span><aside data-testid="follow-tracking-group-multichain-sidebar"></aside>',
 {url:'https://gmgn.ai/follow#wtp-check',runScripts:'outside-only',pretendToBeVisual:true});
const popup=new JSDOM(read('popup.html'),{runScripts:'outside-only',url:'chrome-extension://test/popup.html'});
for(const dom of [app,popup])if(process.env.WTP_TEST_PLATFORM)Object.defineProperty(dom.window.navigator,'userAgentData',{value:{platform:process.env.WTP_TEST_PLATFORM}});
const run=(dom,f)=>vm.runInContext(read(f),dom.getInternalVMContext(),{filename:f});
const db={enabled:true,resonance:false,rules:[],theme:'dark',volume:0.5},listeners=[];
let hold=null,fail=false,skip=false;
const storage={local:{
 get(k,cb){const out=structuredClone(k==null?db:Object.fromEntries([].concat(k).map(x=>[x,db[x]])));if(cb)queueMicrotask(()=>cb(out));else return Promise.resolve(out)},
 async set(v){
   if(v.rosterSol||v.rosterEvm){
     if(hold)await hold;
     if(fail)throw Error('storage quota');
     if(skip)return;
   }
   const events=Object.fromEntries(Object.keys(v).map(k=>[k,{newValue:v[k],oldValue:db[k]}]));
   Object.assign(db,structuredClone(v));for(const fn of listeners)fn(events,'local');
 }
},onChanged:{addListener:fn=>listeners.push(fn)}};
const getManifest=()=>manifest;
let worker,content,retry=0;
vm.runInNewContext(read('roster.js')+'\n'+read('roster-worker.js'),{chrome:{storage,runtime:{id:'test',onMessage:{addListener:f=>worker=f}}}});
app.window.matchMedia??=()=>({matches:false,addEventListener(){}});
app.window.chrome={extension:{inIncognitoContext:false},storage,runtime:{onConnect:{addListener(){}},id:'test',getManifest,onMessage:{addListener:f=>{const previous=content;content=(...args)=>previous?.(...args)||f(...args)}},
 sendMessage:m=>new Promise(resolve=>{
    if(m.accountCheckV1)return resolve({ok:true});
  if(!worker(structuredClone(m),{id:'test',origin:'https://gmgn.ai',frameId:0,url:app.window.location.href,tab:{id:1}},resolve))resolve(null)
 })}};
const w=popup.window;
w.chrome={extension:{inIncognitoContext:false},storage,runtime:{onConnect:{addListener(){}},id:'test',getManifest},windows:{getCurrent:cb=>cb({id:1})},tabs:{
 query:(q,cb)=>cb([{id:1}]),sendMessage:(id,msg,cb)=>{if(msg.reread)retry++;content(msg,{id:'test'},cb)}
}};
w.matchMedia=()=>({matches:false,addEventListener(){}});
w.__gmgnSounds={list:[]};
const d=app.window.document,el=id=>w.document.getElementById('roster'+id);
const id=i=>'aaaaaabb-cccc-dddd-eeee-eeeeeeeeeee'+i;
const base='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const sol=Array.from({length:291},(_,i)=>'A'.repeat(41)+base[Math.floor(i/58)]+base[i%58]);
const evm=Array.from({length:343},(_,i)=>'0x'+(i+1).toString(16).padStart(40,'0'));
const groups=[sol,sol.slice(0,28),sol.slice(0,2),sol.slice(0,5),sol.slice(0,17),evm.slice(0,333),evm.slice(333)];
const item=(key,n)=>'<div data-testid="follow-tracking-group-item-'+key+'"><div><span>Group</span></div><div>'+n+'</div></div>';
const bar=d.querySelector('aside');
bar.innerHTML='<section data-testid="follow-tracking-group-section-sol">'+item('all_group',291)+groups.slice(0,4).map((a,i)=>item(id(i),a.length)).join('')+'</section><section data-testid="follow-tracking-group-section-bsc"></section>';
const data={walletGroups:groups.map((wallets,i)=>({group_id:id(i),group_name:'Group',wallets}))};
d.querySelector('#__next').__reactContainer$t={memoizedState:{memoizedState:data}};
(async()=>{
 try{
  for(const entry of manifest.content_scripts)for(const f of entry.js)run(app,f);
  await wait(700);
  for(const f of ['config.js','roster-ui.js','popup.js'])run(popup,f);
  await wait(100);
  assert.equal(db.rosterSol?.records.length,291);
  assert.ok(!db.rosterEvm);
  assert.match(el('Live').textContent,/SOL 291.*EVM 343/);
  assert.match(el('Summary').textContent,/SOL 291.*EVM 未保存/);
  assert.match(el('Hint').textContent,/展开左侧 BSC/);
  assert.ok(el('Open').hidden&&!el('Retry').hidden);
  bar.lastElementChild.innerHTML=item('all_group',333)+item(id(5),333);
  assert.match(el('Result').textContent,/已保存到本机.*291/);
  let release;
  hold=new Promise(done=>release=done);
  el('Retry').click();el('Retry').click();await wait(950);
  assert.ok(el('Retry').disabled);
  assert.match(el('Result').textContent,/正在核对并保存/);
  assert.equal(retry,1);
  hold=null;release();await wait(320);
  assert.match(el('Result').textContent,/✓ 保存成功.*624/);
  assert.equal(el('Result').dataset.kind,'ok');
  assert.ok(!el('Retry').disabled);
  assert.match(w.document.getElementById('toast').textContent,/保存成功.*624/);
  assert.equal(db.rosterEvm?.records.length,333);
  assert.equal(db.rosterEvm.source,'bsc');
  assert.match(el('Summary').textContent,/SOL 291.*BSC 333/);
  assert.match(el('Hint').textContent,/10 个 EVM 地址未保存/);
  assert.ok(!db.rosterSol.groups.some(g=>g.id==='all_group'));
  bar.firstElementChild.firstElementChild.lastElementChild.textContent='292';
  el('Retry').click();await wait(1050);
  assert.equal(db.rosterSol.records.length,291);
  assert.match(el('Hint').textContent,/291\/292/);
  assert.match(el('Result').textContent,/BSC 保存成功.*333/);
  bar.firstElementChild.firstElementChild.lastElementChild.textContent='291';
  const old=db.rosterSol.at;
  fail=true;el('Retry').click();await wait(300);
  assert.equal(db.rosterSol.at,old);
  assert.equal(el('Result').dataset.kind,'fail');
  assert.match(el('Result').textContent,/保存失败/);
  fail=false;skip=true;el('Retry').click();await wait(300);
  assert.equal(el('Result').dataset.kind,'warn');
  assert.match(el('Result').textContent,/未确认/);
  skip=false;el('Retry').click();await wait(350);
  assert.match(el('Result').textContent,/保存成功.*624/);
  assert.ok(db.rosterSol.at>old);
  // 收起整个区块前，打开管理并进入二次确认，验证再展开不会误删。
  const lists=JSON.stringify([db.rosterSol,db.rosterEvm]);
  assert.equal(el('Fold').getAttribute('aria-expanded'),'true');
  const diagnostic=w.document.getElementById('diagBtn'),stx=w.document.getElementById('stx');
  diagnostic.click();
  assert.equal(diagnostic.getAttribute('aria-expanded'),'true');
  el('Menu').click();el('Clear').click();
  assert.equal(el('Clear').textContent,'确认清除');
  el('Fold').click();await wait(25);
  assert.ok(db.rosterCollapsed&&el('Details').hidden&&el('Panel').hidden&&el('Menu').hidden);
  assert.ok(stx.hidden&&diagnostic.hidden&&!el('Tracking').hidden);
  assert.equal(diagnostic.getAttribute('aria-expanded'),'false');
  assert.ok(!w.document.getElementById('diag').classList.contains('on'));
  const widget=vm.runInContext('RosterUI',popup.getInternalVMContext());
  widget.status({on:true,scanOk:true,rows:5,total:302,groups:Array(12).fill({})},1);
  assert.equal(el('Tracking').textContent,'12 个分组 · 提醒 302');
  assert.equal(el('Fold').getAttribute('aria-expanded'),'false');
  assert.equal(el('FoldLabel').textContent,'展开');
  assert.equal(el('Clear').textContent,'清除名单');
  assert.match(el('Brief').textContent,/✓ 已保存 624 个/);
  assert.equal(el('Brief').dataset.kind,'ok');
  assert.equal(JSON.stringify([db.rosterSol,db.rosterEvm]),lists);
  assert.equal(db.rosterEnabled,undefined);
  // 另开一个扩展界面模拟重启，检查状态恢复及双向同步。
  const other=new JSDOM(read('popup.html'),{runScripts:'outside-only',url:'chrome-extension://test/popup.html?side=1'});
  other.window.chrome=w.chrome;
  run(other,'roster-ui.js');await wait(30);
  const second=id=>other.window.document.getElementById('roster'+id);
  assert.ok(second('Details').hidden&&!second('Brief').hidden);
  assert.equal(second('Brief').textContent,el('Brief').textContent);
  const changed=structuredClone(db.rosterSol);
  changed.records[0][2]='synthetic note';changed.at+=1;
  await storage.local.set({rosterSol:changed});await wait(470);
  assert.match(el('Result').textContent,/自动保存成功.*624/);
  assert.ok(el('Details').hidden);
  assert.equal(el('Brief').textContent,'✓ 已保存 624 个');
  await storage.local.set({rosterEnabled:false});await wait(30);
  assert.match(el('Brief').textContent,/已暂停 624/);
  assert.ok(el('Details').hidden);
  await storage.local.set({rosterEnabled:true});await wait(30);
  // 实时名单也要一起变化，否则正常的自动同步会把 291 人重新写回。
  data.walletGroups[0].wallets.pop();
  bar.firstElementChild.firstElementChild.lastElementChild.textContent='290';
  bar.firstElementChild.children[1].lastElementChild.textContent='290';
  app.window.document.dispatchEvent(new app.window.Event('visibilitychange'));
  for(let i=0;i<40&&db.rosterSol.records.length!==290;i++)await wait(50);
  assert.equal(db.rosterSol.records.length,290);
  await wait(50);
  assert.equal(el('Brief').textContent,'✓ 已保存 623 个');
  assert.ok(el('Details').hidden);
  second('Fold').click();await wait(30);
  assert.ok(!stx.hidden&&!diagnostic.hidden&&el('Tracking').hidden);
  assert.equal(db.rosterCollapsed,false);
  assert.ok(!el('Details').hidden&&el('Brief').hidden&&!el('Menu').hidden);
  assert.equal(el('FoldLabel').textContent,'收起');
  assert.ok(!el('Retry').hidden&&el('Panel').hidden);
  other.window.close();
  console.log('PASS SOL 291, BSC 333, save feedback, fold persistence, management reset and side-panel sync');
 }finally{w.close();app.window.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
