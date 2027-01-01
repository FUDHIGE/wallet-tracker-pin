// 只保留模拟 storage.local，重新建立后台、页面及扩展面板。
const {JSDOM}=require('jsdom'),vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const s='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',e='aaaaaaaa-bbbb-cccc-dddd-ffffffffffff';
const A='A'.repeat(43),B='B'.repeat(43),E='0x'+'a'.repeat(40);
const getURL=f=>'chrome-extension://test/'+f;
let db={enabled:true,resonance:true,resonanceOptions:{audio:false,windowSec:3600},rules:[s,e].map((gid,i)=>({
  gid,id:'r'+i,src:'gmgn',on:true,chain:i?'evm':'sol',gname:i?'E':'S',row:'dim',pin:false,popup:'none',sound:'none',notify:false
}))};
const subs=new Set(),windows=new Set();
const notify=keys=>subs.forEach(fn=>fn(Object.fromEntries(keys.map(k=>[k,{}])),'local'));
const local={
 get(keys,cb){
   const out=structuredClone(keys==null?db:Object.fromEntries([].concat(keys).map(k=>[k,db[k]])));
   if(cb)queueMicrotask(()=>cb(out));else return Promise.resolve(out);
 },
 async set(v){Object.assign(db,structuredClone(v));notify(Object.keys(v));},
 async remove(keys){for(const k of [].concat(keys))delete db[k];notify([].concat(keys));}
};
let receive;
function restart(){
 for(const w of windows)w.close();
 windows.clear();subs.clear();db=JSON.parse(JSON.stringify(db));
 vm.runInNewContext(read('roster.js')+'\n'+read('roster-worker.js'),{chrome:{
  storage:{local},runtime:{id:'test',getURL,onMessage:{addListener:f=>receive=f}}
 }});
}
function open(kind,other=e){
 const popup=kind==='popup',sol=kind!=='evm',both=kind==='follow';
 const url=popup?getURL('popup.html?side=1'):'https://gmgn.ai/'+(both?'follow':'bsc/token/test');
 const grp=(id,net,title,n)=>'<section data-testid="follow-tracking-group-section-'+net+'"><div data-testid="follow-tracking-group-item-'+id+'"><div><span>'+title+'</span></div><div>'+n+'</div></div></section>';
 const html='<div id="__next"></div><div data-testid="chain-switch-current" data-chain="'+(sol?'sol':'bsc')+'"></div><span data-testid="follow-tracking-wallet-tab">钱包 '+(sol?2:1)+'</span>'+
   (both?'<div data-testid="follow-tracking-group-multichain-sidebar">'+grp(s,'sol','S',2)+grp(e,'bsc','E',1)+'</div>':'');
 const dom=new JSDOM(popup?read('popup.html'):html,{url,pretendToBeVisual:true,runScripts:'outside-only'});
 const w=dom.window,d=w.document,ctx=dom.getInternalVMContext();windows.add(w);
  if(process.env.WTP_TEST_PLATFORM)Object.defineProperty(w.navigator,'userAgentData',{value:{platform:process.env.WTP_TEST_PLATFORM}});
 const run=f=>vm.runInContext(read(f),ctx,{filename:f});
 let status;
 w.matchMedia??=()=>({matches:false,addEventListener(){}});
w.chrome={extension:{inIncognitoContext:false},storage:{local,onChanged:{addListener:f=>subs.add(f)}},runtime:{getManifest:()=>JSON.parse(read('manifest.json')),onConnect:{addListener(){}},id:'test',getURL,onMessage:{addListener:f=>{const previous=status;status=(...args)=>previous?.(...args)||f(...args)}},
   sendMessage:m=>new Promise(resolve=>{
    if(m.accountCheckV1)return resolve({ok:true});
    if(!receive(structuredClone(m),{id:'test',frameId:0,tab:{id:1},url,origin:w.location.origin},resolve))resolve(null);
   })}};
 if(popup){run('roster-ui.js');return id=>d.getElementById('roster'+id);}
 const data={walletGroups:[],wallets:[]};
 if(sol)data.walletGroups.push({group_id:s,group_name:'S',wallets:[A,B]});
 if(both||!sol)data.walletGroups.push({group_id:other,group_name:'E',wallets:[E]});
 d.querySelector('#__next').__reactContainer$t={memoizedState:{memoizedState:data}};
 for(const x of JSON.parse(read('manifest.json')).content_scripts)for(const f of x.js)run(f);
 const rows=[A,B].map((maker,i)=>{
   const row=d.createElement('a');row.dataset.sentryComponent='TrackerListItem';
   row.__reactFiber$t={memoizedProps:{item:{id:'pair'+i,chain:'sol',maker,side:'buy',timestamp:Date.now(),amount_usd:1,
     base_token:{symbol:'TEST',address:'So11111111111111111111111111111111111111112',market_cap:59100}}}};
   return row;
 });
 return {d,rows,status(){let out;status({type:'status'},{id:'test'},v=>out=v);return out;}};
}
(async()=>{
 try{
  restart();
  const follow=open('follow');await wait(700);
  assert.equal(follow.status().total,3);
  assert.equal(db.rosterSol?.records.length,2);
  assert.equal(db.rosterEvm?.records.length,1);
  restart();
  const token=open('evm');await wait(650);
  assert.equal(token.status().total,3);
  assert.equal(token.status().diag.restored.join(),'SOL');
  token.d.defaultView.localStorage.setItem('chain-multi-select',JSON.stringify({state:{selections:{walletTracking:['sol','bsc']}}}));
  token.d.body.append(...token.rows);await wait(850);
  assert.match(token.status().diag.resonance,/1 张卡/);
  assert.ok(token.rows.every(r=>r.classList.contains('gmgnpin-dim')));
  restart();
  const alt=open('sol');await wait(650);
  assert.equal(alt.status().total,3);
  assert.equal(alt.status().diag.restored.join(),'EVM');
  const el=open('popup');await wait(40);
  assert.match(el('Summary').textContent,/SOL 2.*EVM 1/);
  el('Menu').click();el('Toggle').click();await wait(500);
  assert.equal(alt.status().total,2);assert.ok(db.rosterEvm);
  el('Toggle').click();await wait(500);assert.equal(alt.status().total,3);
  restart();
  const switched=open('evm',e.replace('aaaa','cccc'));await wait(600);
  assert.equal(switched.status().diag.restored.length,0);
  const ui=open('popup');await wait(40);
  ui('Menu').click();ui('Clear').click();assert.ok(db.rosterSol);ui('Clear').click();await wait(50);
  assert.equal(db.rosterEnabled,false);assert.ok(!db.rosterSol&&!db.rosterEvm);assert.equal(db.rules.length,2);
  console.log('PASS roster restart, SOL rows, EVM rules, UUID mismatch, pause, resume and clear');
 }finally{for(const w of windows)w.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
