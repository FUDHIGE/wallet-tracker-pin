// node --test test/local.test.cjs。只使用模拟数据，不访问真实账户。
const { test } = require('node:test');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');

function background() {
  let receive, change, now = 0, timer;
  const shown = [];
  const chrome = {
    runtime: { id: 'mock', onMessage: { addListener: f => receive = f } },
    storage: { onChanged: { addListener: f => change = f } },
    notifications: { create: async (_, data) => shown.push({ time: now, ...data }) }
  };
  vm.runInNewContext(read('background.js'), {
    chrome, Date: { now: () => now },
    setTimeout: (fn,ms) => timer = { fn, t: now + ms },
    clearTimeout: () => { timer = null; }
  });
  function skip(t) {
    while (timer && timer.t <= t) { now = timer.t; timer.fn(); }
    now = t;
  }
  function send(tab, ruleId, count=1, sender={}) {
    receive({ type:'notify', ruleId, count, title:ruleId, body:'test' },
      { id:'mock', tab:{id:tab}, frameId:0, origin:'https://gmgn.ai', ...sender });
  }
  return { send, skip, shown, change };
}

for (const [tabs, rules, instant, delayed] of [[1,6,5,1], [3,4,10,2], [1,20,5,15], [1,2,2,0]]) {
  test(tabs+' 页每页 '+rules+' 组，限流后补计 '+delayed+' 条', () => {
    const {send,skip,shown} = background();
    for (let t=1;t<=tabs;t++) for (let i=1;i<=rules;i++) send(t,'g'+i);
    skip(9999);
    assert.equal(shown.length, instant);
    skip(10000);
    assert.equal(shown.length, instant + (delayed ? 1 : 0));
    if (delayed) assert.equal(shown.at(-1).title,'提醒汇总 · '+delayed+' 组 · '+delayed+' 条');
    skip(30000);
    assert.equal(shown.length, instant + (delayed ? 1 : 0));
  });
}
test('同组多轮按成交条数累加', () => {
  const { send, skip, shown } = background();
  for (let i=0; i<6; i++) { skip(i*1600); send(1,'g1'); }
  send(1,'g1',3);
  assert.equal(shown.length,5);
  skip(11000);
  assert.equal(shown.length,6);
  assert.equal(shown.at(-1).title,'提醒汇总 · 1 组 · 4 条');
});
test('连续三个窗口跨页爆发，每页摘要都能出队', () => {
  const {send,skip,shown} = background();
  for (let t=1;t<=18;t++) for (let i=1;i<=2;i++) send(t,'g'+i);
  assert.equal(shown.length,10);
  skip(10000);
  assert.equal(shown.length,20);
  skip(20000);
  assert.equal(shown.length,23);
  assert.ok(shown.slice(10).every(x=>x.title.endsWith('2 组 · 2 条')));
});
test('禁用后撤销待发通知，重新打开不补旧提醒', () => {
  const {send,skip,shown,change}=background();
  for (let i=0;i<8;i++) send(1,'g'+i);
  change({enabled:{newValue:false}},'local');
  change({enabled:{newValue:true}},'local');
  skip(11000);
  assert.equal(shown.length,5);
});
test('关掉单组通知只撤销该组', () => {
  const {send,skip,shown,change}=background();
  for (let i=0;i<7;i++) send(1,'g'+i);
  change({rules:{newValue:[{id:'g5',on:true,notify:true},{id:'g6',on:true,notify:false}]}},'local');
  skip(11000);
  assert.equal(shown.length,6);
  assert.match(shown.at(-1).message,/g5/);
  assert.doesNotMatch(shown.at(-1).message,/g6/);
});
test('忽略错误来源、子框架、异常计数', () => {
  const {send,shown}=background();
  for (const override of [{origin:'https://invalid.example'},{id:'other'},{frameId:2},{tab:null}]) send(1,'g1',1,override);
  send(1,'g1',-1);
  assert.equal(shown.length,0);
});
test('调试脚本只输出字段类型和计数，跳过敏感存储项', () => {
  const raw='A'.repeat(36)+'Demo';
  const root={__reactContainer$mock:{memoizedProps:{wallet:raw,remark:'HIDDEN',session:'NEVER_SHOW'}}};
  const st={length:2,key:i=>i?'token':'cache',getItem:k=>{
    if (k==='token') throw Error('read sensitive storage');
    return JSON.stringify({wallet:raw,session:'NEVER_SHOW'});
  }};
  let output;
  vm.runInNewContext(read('tools/find-remark.js').replace("const SUFFIX = ''","const SUFFIX = 'Demo'"), {
    document:{querySelector:()=>root}, window:{localStorage:st,sessionStorage:{length:0}}, console:{log:v=>output=v}
  });
  assert.doesNotMatch(output,/NEVER_SHOW|HIDDEN|Demo|cache/);
  const results=JSON.parse(output);
  assert.equal(results.localStorage,1);
  assert.deepEqual(results.matches[0].fields,['remark']);
});
test('配置与系统通知留在隔离环境，不通过页面消息转发', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const main = manifest.content_scripts.filter(x=>x.world==='MAIN').flatMap(x=>x.js);
  assert.deepEqual(main, ['reader.js','token-navigation.js']);
  for (const file of ['bridge.js','reader.js','pin.js']) {
    assert.doesNotMatch(read(file), /dataset\.gmgnPin|data-gmgn-pin|\.postMessage\(/);
  }
  assert.doesNotMatch(read('reader.js'), /chrome\.storage|TrackerBridge|GP\.load/);
});
test('状态消息仅向扩展自身响应，网络页面不可发系统通知', () => {
  let listen, response;
  const sent=[];
  const context={
    window:{addEventListener(){}},
    GP:{load:cb=>cb({enabled:true,rules:[]})}, document:{hidden:false},
    chrome:{
      runtime:{id:'ext',onMessage:{addListener:f=>listen=f},sendMessage:async m=>sent.push(m)},
      storage:{onChanged:{addListener(){}}}
    }
  };
  const b=vm.runInNewContext(read('bridge.js')+'\nTrackerBridge',context);
  b.connect(()=>{},()=>({total:7}));
  listen({type:'status'},{id:'other'},v=>response=v);
  assert.equal(response,undefined);
  listen({type:'status'},{id:'ext'},v=>response=v);
  assert.equal(response.total,7);
  b.notify('r','label',1,'text');
  assert.equal(sent.length,0);
  context.document.hidden=true;
  b.notify('r','label',1,'text');
  assert.equal(sent.length,1);
});
