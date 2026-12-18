const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const js=f=>fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8');
const env=(platform='Windows',opts={})=>vm.runInNewContext(['config','resonance','win-tracking'].map(js).join('\n')+'\nWtpWinTracking',
  {navigator:{userAgentData:{platform}},...opts});
const win=env();
const one={selections:{walletTracking:['sol'],global:['bsc','sol']},bindingModes:{walletTracking:'independent'}};
const dual={...one,bindingModes:{walletTracking:'linked'}};
const names=r=>r.chains?[...r.chains].sort():null;
test('macOS 和 Linux 不启用 Windows 选链模块',()=>{
  for(const os of ['macOS','Linux','iOS'])assert.equal(env(os),null);
});
test('追踪控件优先，明确空选和仅 SOL 时不会被旧记录放宽',()=>{
  assert.deepEqual(names(win.choose(['sol'],dual,dual)),['sol']);
  assert.deepEqual(names(win.choose([],dual,dual)),[]);
  assert.deepEqual(names(win.choose(['sol','bsc'],one,one)),['bsc','sol']);
});
test('标签页、跟随全局、独立选择和旧版格式互不串用',()=>{
  assert.deepEqual(names(win.choose(null,{state:dual},one)),['bsc','sol']);
  assert.deepEqual(names(win.choose(null,one,dual)),['sol']);
  assert.deepEqual(names(win.choose(null,null,{state:dual})),['bsc','sol']);
  assert.deepEqual(names(win.choose(null,null,{wallet_tracking:[56]})),['bsc']);
  assert.deepEqual(names(win.choose(null,null,null,['sol','bsc'])),['bsc','sol']);
  assert.equal(names(win.choose(null,{...dual,globalSelectAll:true},one)),null);
  assert.equal(names(win.choose(null,null,{selections:{global:['bsc']}})),null);
});
test('本地旧选链仅允许真实成交补全，滚动保持，选链变化后排除残留行',()=>{
  let tab=null,disk=one,control=null;
  const w=env('Windows',{location:{pathname:'/bsc/token/demo'},
    TrackerBridge:{readTrackingChains:()=>control},
    window:{sessionStorage:{getItem:()=>JSON.stringify(tab)},localStorage:{getItem:k=>k==='chain-multi-select'?JSON.stringify(disk):null}}});
  const r={getClientRects:()=>[1],closest:()=>null,base_address:'0x'+'2'.repeat(40),chain:'bsc',timestamp:Date.now()/1000-120};
  const scan=(rows,prev)=>w.scan(rows,x=>x,prev).scope;
  for(const bad of [{closest:()=>true},{getClientRects:()=>[]},{base_address:''},{timestamp:1}])
    assert.deepEqual(names(scan([{...r,...bad}])),['sol']);
  const shown=scan([r]);
  assert.deepEqual(names(shown),['bsc','sol']);
  assert.deepEqual(names(scan([],shown)),['bsc','sol']);
  disk=dual;
  const both=scan([r],shown);
  disk=one;
  const narrow=scan([r],both);
  assert.deepEqual(names(scan([r],narrow)),['sol']);
  tab=one;
  assert.deepEqual(names(scan([r],shown)),['sol']);
  control=['bsc'];
  assert.deepEqual(names(scan([r],shown)),['bsc']);
});
