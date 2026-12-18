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
  if(process.env.WTP_TEST_PLATFORM)Object.defineProperty(w.navigator,'userAgentData',{value:{platform:process.env.WTP_TEST_PLATFORM}});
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
  w.chrome={runtime:{id:'test',sendMessage:m=>send(m,w.location.href)}};
  const run=name=>vm.runInContext(code(name),ctx,{filename:name});
  run('config.js');run('reader.js');run('bridge.js');
  let status,apply;
  vm.runInContext('TrackerBridge',ctx).connect=(cb,report)=>{
    apply=cb;status=report;
    cb({enabled:true,resonance:true,theme:'dark',resonanceOptions:{audio:false,windowSec:3600},rules:[{src:'gmgn',id:'r',on:true,gid:id(2),chain:'sol',gname:'S',row:'dim',popup:'none',sound:'none'}]});
  };
  run('resonance.js');run('resonance-settings.js');run('monitor.js');run('pin.js');
  return {w,header,row,d,data,status,apply,refresh:()=>d.dispatchEvent(new w.Event('visibilitychange')),
    rescan:()=>w.dispatchEvent(new w.Event('hashchange'))};
}

(async()=>{
  try {
    const t=page('/follow');
    await wait(550);
    assert.equal(t.status().total,2);
    assert.equal(store.verifiedSol.records.length,2);
    assert.ok(!JSON.stringify(store).includes('private remark'));
    t.w.localStorage.setItem('chain-multi-select',JSON.stringify({state:{selections:{walletTracking:['sol','bsc']}}}));
    const token={symbol:'TEST',address:'So11111111111111111111111111111111111111112',market_cap:59100};
    const row2=t.d.createElement('a');
    row2.dataset.sentryComponent='TrackerListItem';
    const row1=t.row;
    const m1=row1.__reactFiber$t.memoizedProps.item;
    m1.base_token=token;m1.id='pair1';
    row2.__reactFiber$t={memoizedProps:{item:{...m1,id:'pair2',maker:other}}};
    t.d.body.append(row1,row2);
    await wait(800);
    const inspect=label=>{
      const result=t.status();
      assert.equal(result.total,2,label);
      assert.ok(row1.classList.contains('gmgnpin-dim')&&row2.classList.contains('gmgnpin-dim'),label);
      assert.match(result.diag.resonance,/1 张卡/,label);
      console.log('PASS',label,'SOL',result.total,result.diag.resonance);
    };
    inspect('追踪页');
    t.d.querySelector('[data-testid="follow-tracking-group-sidebar"]').remove();
    delete t.data.wallets;
    for(const chain of ['sol','bsc']){
      t.w.history.pushState(null,'','/'+chain+'/token/'+(chain==='sol'?token.address:evm));
      t.d.querySelector('[data-testid="chain-switch-current"]').dataset.chain=chain;
      t.rescan();
      await wait(1200);
      inspect('同标签页 '+chain+' 交易页');
      assert.equal(t.status().diag.synced,true);
    }
    // 改模拟时钟，保持成交在一小时回溯范围内。读取不能自行延长核对时间。
    const checked=store.verifiedSol.verifiedAt;
    for(const seconds of [899,900,1800]){
      t.w.Date.now=()=>checked+seconds*1000;
      t.rescan();
      await wait(800);
      inspect('距上次核对 '+seconds+' 秒');
      assert.equal(t.status().diag.solReview,seconds>=900);
      assert.equal(t.status().diag.solVerifiedAt,checked);
    }
    t.data.walletGroups[0].group_id=id(3);
    t.rescan();
    await wait(790);
    assert.equal(t.status().total,0);
    assert.match(t.status().diag.resonance,/0 张卡/);
    assert.ok(!row1.classList.contains('gmgnpin-dim'));
    console.log('PASS 账户标识变化时原名单和共振同时退出');
  } finally {windows.forEach(w=>w.close());}
})().catch(e=>{console.error(e);process.exit(1)});
