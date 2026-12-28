// 同一 Chrome 会话里的追踪页和浮窗。所有标识、交易和备注都是模拟数据。
const {JSDOM} = require('jsdom');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const code = f=>fs.readFileSync(f,'utf8');
const wait = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const id = n=>'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeee'+n;
const sol = 'A'.repeat(43), other = 'B'.repeat(43), evm = '0x'+'1'.repeat(40);
const store = {}, windows=[];
let receive, changed;
const session={
  set:async v=>Object.assign(store,structuredClone(v)),
  get:async k=>structuredClone({[k]:store[k]}),
  remove:async keys=>keys.forEach(k=>delete store[k])
};
vm.runInNewContext(code('background.js'),{chrome:{
  runtime:{id:'test',onMessage:{addListener:fn=>receive=fn}},
  storage:{session,onChanged:{addListener:fn=>changed=fn}}
},setTimeout,clearTimeout});
function send(m, url, incognito=false) {
  return new Promise(resolve=>{
    const async=receive(structuredClone(m), {id:'test',origin:'https://gmgn.ai',frameId:0,
      tab:{id:incognito?2:1,incognito},url},resolve);
    if (!async) resolve(null);
  });
}
function page(path) {
  const url='https://gmgn.ai'+path+'#wtp-check';
  const dom=new JSDOM('<div id="__next"></div><div data-testid="chain-switch-current" data-chain="sol"></div><span data-testid="follow-tracking-wallet-tab">钱包 2</span>',
    {url,runScripts:'outside-only'});
  const w=dom.window,d=w.document,ctx=dom.getInternalVMContext();
  windows.push(w);
  const header=d.querySelector('span');
  const data={walletGroups:[{group_id:id(1),group_name:'E',wallets:[evm]}]};
  d.querySelector('#__next').__reactContainer$t={memoizedState:{memoizedState:data}};
  const row=d.createElement('a');
  row.dataset.sentryComponent='TrackerListItem';
  row.__reactFiber$t={memoizedProps:{item:{id:'t',chain:'sol',maker:sol,side:'buy',timestamp:Date.now(),amount_usd:1}}};
  if(path==='/follow'){
    const bar=d.createElement('div');
    bar.dataset.testid='follow-tracking-group-sidebar';
    bar.innerHTML='<div data-testid="follow-tracking-group-item-'+id(2)+'"><div><span>S</span></div><div>2</div></div>';
    d.body.append(bar);
    data.wallets=[sol,other].map(a=>({following_address:a,group_ids:[id(2)],remark:'private remark'}));
  }
  w.chrome={runtime:{id:'test',sendMessage:m=>send(m,url)}};
  const run=name=>vm.runInContext(code(name),ctx,{filename:name});
  run('config.js');run('resonance.js');run('reader.js');run('bridge.js');
  let status,apply;
  vm.runInContext('TrackerBridge',ctx).connect=(cb,report)=>{
    apply=cb;status=report;
    cb({enabled:true,rules:[{src:'gmgn',id:'r',on:true,gid:id(2),chain:'sol',gname:'S',row:'dim',popup:'none',sound:'none'}]});
  };
  run('pin.js');
  return {header,row,d,data,status,apply,refresh:()=>d.dispatchEvent(new w.Event('visibilitychange')),
    rescan:()=>w.dispatchEvent(new w.Event('hashchange'))};
}
(async()=>{
  try {
    const src=page('/follow');
    await wait(450);
    assert.equal(src.status().total,2);
    assert.equal(store.verifiedSol.records.length,2);
    assert.ok(!JSON.stringify(store).includes('private remark'));
    const dest=page('/');
    await wait(750);
    assert.equal(dest.status().rows,0);
    assert.equal(dest.status().diag.synced,true);
    assert.equal(dest.status().total,2);
    assert.equal(dest.status().diag.walletCount,2);
    assert.ok(!dest.d.body.textContent.includes(sol));
    dest.d.body.append(dest.row);
    await wait(480);
    assert.ok(dest.row.classList.contains('gmgnpin-dim'));
    dest.data.walletGroups[0].group_id=id(3);
    dest.rescan();
    await wait(550);
    assert.equal(dest.status().total,0);
    assert.ok(!dest.row.classList.contains('gmgnpin-dim'));
    dest.data.walletGroups[0].group_id=id(1);
    dest.header.textContent='钱包 1';
    await wait(700);
    assert.equal(dest.status().total,0,'人数不符不使用同步数据');
    // 只有浮窗标题的上层 props 持有数据，切换到钱包后没有成交行。
    dest.row.remove();
    const props={data:[{following_address:other,group_ids:[id(2)]}]};
    let f={memoizedProps:props};
    for(let i=0;i<13;i++) f={return:f};
    dest.header.__reactFiber$t=f;
    dest.header.click();
    await wait(930);
    assert.equal(dest.status().total,1);
    assert.equal(dest.status().diag.synced,false);
    dest.d.body.append(dest.row);
    await wait(400);
    assert.ok(!dest.row.classList.contains('gmgnpin-dim'),'已移出的地址不能用缓存补回');
    const key={type:'readSol',scope:[id(1)]};
    const url='https://gmgn.ai/';
    assert.equal(await send(key,url,true),null);
    assert.equal(await send({...key,scope:['default']},url),null);
    assert.equal(await send({...key,type:'publishSol',groups:[],records:[]},url),null);
    store.verifiedSol.verifiedAt=Date.now()-3600000;
    const stale = await send(key,url);
    assert.equal(stale.records.length,2);
    assert.equal(stale.verifiedAt,store.verifiedSol.verifiedAt,'读取不续期');
    assert.equal(await send({...key,scope:[id(3)]},url),null);
    assert.equal(await send(key,url,true),null);
    assert.equal(await send({...key,type:'publishSol',groups:[{id:id(2),name:'S',count:0}],records:[]},
      'https://gmgn.ai/follow'),true);
    assert.equal((await send(key,url)).records.length,0,'核对后确认为空的名单不能保留旧成员');
    changed({enabled:{newValue:false}},'local');
    dest.apply({enabled:false,rules:[]});
    assert.equal(dest.status().on,false);
    assert.equal(store.verifiedSol,undefined);
    console.log('PASS: no rows, floating header, group matching, account switch, counts, deletions, session retention, private mode and pause');
  } finally { windows.forEach(w=>w.close()); }
})().catch(e=>{console.error(e);process.exit(1)});
