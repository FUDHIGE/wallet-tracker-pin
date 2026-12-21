// 升级时保留旧存储供回退，但不再允许其参与配置或提供消息入口。
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8');
test('平台判断不再依赖备用模块，兼容 Windows UA 与非 Windows 平台',()=>{
 for(const [navigator,expected] of [
  [{userAgentData:{platform:'Windows'}},true],[{platform:'Win32'},true],
  [{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'},true],
  [{platform:'MacIntel'},false],[{platform:'Linux x86_64'},false],[{},false]
 ])assert.equal(vm.runInNewContext(read('config.js')+';GP.windows',{navigator}),expected);
});
test('加载和保存设置忽略旧备用数据，保留自动名单与旧数据用于回退',()=>{
 const backup={enabled:true,records:[['old-address',[]]]};
 const data={v:2,resonance:false,enabled:true,volume:0.7,theme:'dark',rules:[],solBackup:backup,
  rosterSol:{records:[['saved-sol',[]]]},rosterEvm:{records:[]},rosterEnabled:true};
 const before=JSON.stringify({...data,tideDefaults18:true});
 const GP=vm.runInNewContext(read('config.js')+';GP',{chrome:{storage:{local:{
  get:(key,cb)=>cb(structuredClone(data)),set:value=>Object.assign(data,value),
  remove:()=>{throw Error('unexpected deletion')}
 }}}});
 let settings;GP.load(s=>settings=s);
 assert.equal(Object.hasOwn(settings,'solBackup'),false);
 assert.equal(Object.hasOwn(settings,'rosterSol'),false);
 GP.save(settings);
 assert.equal(JSON.stringify(data),before);
 assert.equal(data.solBackup,backup);
});
test('废弃的预览消息无响应，本机名单保存消息仍可用且受来源与无痕限制',async()=>{
 let receive,saveCount=0,applyCount=0,change;
 const window={addEventListener(){}};window.top=window;
 const chrome={extension:{inIncognitoContext:false},runtime:{id:'test',onMessage:{addListener:f=>receive=f}},
  storage:{onChanged:{addListener:f=>change=f}}};
 const bridge=vm.runInNewContext(read('bridge.js')+';TrackerBridge',{
  window,chrome,GP:{windows:true,load:cb=>cb({enabled:true,rules:[]})}
 });
 bridge.connect(()=>applyCount++,()=>({on:true}),async()=>{saveCount++;return {saved:true}});
 let reply;
 receive({type:'sol-backup-preview'},{id:'test'},v=>reply=v);
 assert.equal(reply,undefined);assert.equal(saveCount,0);
 change({solBackup:{newValue:{enabled:true}}},'local');assert.equal(applyCount,1);
 assert.equal(receive({type:'roster-save-now'},{id:'test'},v=>reply=v),true);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reply.saved,true);assert.equal(saveCount,1);
 receive({type:'roster-save-now'},{id:'other'},()=>{});
 chrome.extension.inIncognitoContext=true;
 receive({type:'roster-save-now'},{id:'test'},()=>{});
 assert.equal(saveCount,1);
});
