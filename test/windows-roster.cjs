// Windows 模拟：加载实际 manifest 的全部脚本；旧手动名单不得进入匹配。
const {JSDOM}=require('jsdom'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const manifest=JSON.parse(read('manifest.json'));
const s='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',e='aaaaaaaa-bbbb-cccc-dddd-ffffffffffff';
const A='A'.repeat(43),E='0x'+'1'.repeat(40);
const backup={v:1,at:Date.now(),enabled:true,by:'page',scope:[e],groups:[{id:s,name:'S',count:1}],records:[[A,[s],'旧备用名字']]};
const db={v:2,enabled:true,resonance:true,theme:'dark',volume:0.5,solBackup:backup,rules:[
 {id:'sol',src:'gmgn',on:true,gid:s,gname:'S',chain:'sol',popup:'none',sound:'none',notify:false},
 {id:'evm',src:'gmgn',on:true,gid:e,gname:'E',chain:'evm',popup:'none',sound:'none',notify:false}
]};
const listeners=[];
const storage={local:{
 get(k,cb){const value=structuredClone(k==null?db:Object.fromEntries([].concat(k).map(x=>[x,db[x]])));if(cb)queueMicrotask(()=>cb(value));else return Promise.resolve(value)},
 async set(value){Object.assign(db,structuredClone(value));listeners.forEach(f=>f(Object.fromEntries(Object.entries(value).map(([k,newValue])=>[k,{newValue}])),'local'))},
 async remove(k){for(const key of [].concat(k))delete db[key]}
},onChanged:{addListener:f=>listeners.push(f)}};
function win(dom){Object.defineProperty(dom.window.navigator,'userAgentData',{value:{platform:'Windows'}})}
const page=new JSDOM('<div id="__next"></div><span data-testid="chain-switch-current" data-chain="bsc"></span><div role="tab" aria-selected="false"><span data-testid="follow-tracking-wallet-tab">钱包 1</span></div><div role="tab" aria-selected="true"><span data-testid="follow-tracking-tab">追踪</span></div><button data-testid="chain-multi-select-trigger"></button>',
 {url:'https://gmgn.ai/follow',pretendToBeVisual:true,runScripts:'outside-only'});
const popup=new JSDOM(read('popup.html'),{url:'chrome-extension://test/popup.html',pretendToBeVisual:true,runScripts:'outside-only'});
win(page);win(popup);
popup.window.BroadcastChannel=class extends popup.window.EventTarget{close(){}postMessage(){}};
const run=(dom,file)=>vm.runInContext(read(file),dom.getInternalVMContext(),{filename:file});
const d=page.window.document;
const data={walletGroups:[{group_id:e,group_name:'E',wallets:[E]}]};
d.querySelector('#__next').__reactContainer$t={memoizedState:{memoizedState:data}};
const selected=['bsc','sol'],control=d.querySelector('button');
control.getClientRects=()=>[{}];
control.__reactFiber$t={memoizedProps:{'data-sentry-element':'ChainMultiSelect',value:selected,allValues:['bsc','sol']},return:{memoizedProps:{moduleId:'walletTracking'}}};
let receive;
page.window.matchMedia??=()=>({matches:false,addEventListener(){}});
page.window.chrome={extension:{inIncognitoContext:false},storage,runtime:{onConnect:{addListener(){}},id:'test',getManifest:()=>manifest,onMessage:{addListener:f=>{const previous=receive;receive=(...args)=>previous?.(...args)||f(...args)}},sendMessage:async m=>m.accountCheckV1?{ok:true}:null}};
const status=()=>{let result;receive({type:'status'},{id:'test'},v=>result=v);return result};
const refresh=()=>page.window.dispatchEvent(new page.window.Event('hashchange'));
popup.window.matchMedia=()=>({matches:false,addEventListener(){}});
popup.window.chrome={extension:{inIncognitoContext:false},storage,windows:{getCurrent:cb=>cb({id:1})},runtime:{onConnect:{addListener(){}},id:'test',getManifest:()=>manifest},tabs:{query:(q,cb)=>cb([{id:1}]),sendMessage:(id,m,cb)=>receive(m,{id:'test'},cb)}};
(async()=>{
 try{
  for(const entry of manifest.content_scripts)for(const file of entry.js)run(page,file);
  await wait(250);
  assert.equal(status().counts.sol,0,'旧手动备用不再匹配 SOL');
  assert.equal(status().diag.walletCounts.sol,0);
  assert.equal(Object.hasOwn(status().diag,'reserve'),false);
  assert.equal(status().diag.screen,'tracking');
  assert.deepEqual([...status().selected].sort(),['evm','sol']);
  const bridge=vm.runInContext('TrackerBridge',page.getInternalVMContext());
  assert.deepEqual([...bridge.readTrackingChains()].sort(),['bsc','sol']);
  selected.splice(0,selected.length,'sol');refresh();await wait(350);
  assert.deepEqual([...status().selected],['sol'],'控件仍优先于页面主链');
  selected.splice(0,selected.length);refresh();await wait(350);
  assert.deepEqual([...status().selected],[],'明确空选不会被旧名单扩大');
  // 同路径标签切换与真实名单恢复。
  d.querySelector('[aria-selected="true"]').setAttribute('aria-selected','false');
  d.querySelector('[role="tab"]').setAttribute('aria-selected','true');
  data.walletGroups.push({group_id:s,group_name:'S',wallets:[A]});refresh();await wait(350);
  assert.equal(status().diag.screen,'wallet');
  assert.equal(status().counts.sol,1,'实际页面名单恢复后正常匹配');
  selected.push('bsc','sol');refresh();await wait(350);
  const scripts=[...popup.window.document.querySelectorAll('script[data-tool-src]')].map(x=>x.dataset.toolSrc);
  assert.ok(scripts.includes('build-status.js'));
  for(const file of scripts)run(popup,file);
  await wait(80);
  assert.equal(popup.window.document.getElementById('sb'),null);
  assert.ok(popup.window.document.getElementById('rosterMenu'));
  assert.equal(popup.window.document.getElementById('buildVersion').textContent,'V'+manifest.version_name);
  assert.equal(JSON.stringify(db.solBackup),JSON.stringify(backup),'设置更新没有改写旧备用数据');
  console.log('PASS Windows full manifest, legacy backup ignored, real SOL members, chain control, empty selection, tab switching and popup startup');
 }catch(error){console.error(error);process.exitCode=1;}finally{await wait(50);page.window.close();popup.window.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
