// 离线跑实际的页面读取、规则匹配、诊断弹窗和横幅。全部地址均为测试数据。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const read = file => fs.readFileSync(file, 'utf8');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const address = n => '0x' + String(n).padStart(40, 'a');
const sol = '7xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA1';

async function popup(status, settings) {
  const dom = new JSDOM(read('popup.html'), {runScripts:'outside-only'});
  const w = dom.window;
  try {
    const storage = {...settings, groupList:[{id:'13',name:'旧收藏夹'}]};
    w.chrome = {extension:{inIncognitoContext:false},
      windows:{getCurrent:fn=>fn({id:1})}, runtime:{getManifest:()=>JSON.parse(read('manifest.json'))},
      storage:{local:{get:(k,cb)=>queueMicrotask(()=>cb(k ? {[k]:storage[k]} : storage)),
        set:data=>Object.assign(storage,data)},onChanged:{addListener(){}}},
      tabs:{query:(q,cb)=>cb([{id:1}]),sendMessage:(id,msg,cb)=>cb(status())}
    };
    w.matchMedia = () => ({matches:false, addEventListener(){}});
    w.__gmgnSounds = {list:[]};
    for (const file of ['config.js','popup.js','build-status.js']) vm.runInContext(read(file),dom.getInternalVMContext());
    await wait(20);
    assert.ok(w.document.querySelector('.ttl span').textContent.includes(JSON.parse(read('manifest.json')).version_name));
    const badges = [...w.document.querySelectorAll('#stx .cb')].map(el=>el.textContent);
    assert.deepEqual(badges, ['EVM','SOL']);
    const sources = w.document.querySelector('select[data-k=source]').textContent;
    assert.match(sources,/多链/);
    assert.match(sources,/SOL 分组（1 个钱包）/);
    assert.match(w.document.querySelector('#diag').textContent,/SOL 1 \/ EVM 8/);
    assert.doesNotMatch(sources,/收藏|代币/);
    assert.ok(storage.walletGroupList.every(g=>!g.name.includes('收藏')));
    const snapshot=status();
    snapshot.diag={...snapshot.diag,build:JSON.parse(read('manifest.json')).version,followPage:false,synced:true,solVerifiedAt:Date.now()-900000,solReview:true};
    w.chrome.tabs.sendMessage=(id,msg,cb)=>cb(snapshot);
    vm.runInContext('status()',dom.getInternalVMContext());
    assert.match(w.document.querySelector('#stx').textContent,/沿用旧名单/);
    assert.equal(w.document.querySelector('#stx a').href,'https://gmgn.ai/follow#wtp-check');
    assert.match(w.document.querySelector('#diag').textContent,/上次核对/);
    snapshot.diag.solReview=false;
    vm.runInContext('status()',dom.getInternalVMContext());
    assert.match(w.document.querySelector('#stx').textContent,/已从追踪页同步/);
    assert.equal(w.document.querySelector('#stx a'),null);
    console.log('PASS: popup badges, group sources, legacy cache, SOL recheck status');
  } finally { w.close(); }
}
(async () => {
  const dom = new JSDOM('<div id="__next"></div><div id="rows"></div>', {
    url:'https://gmgn.ai/follow?chain=sol', runScripts:'outside-only', pretendToBeVisual:true
  });
  const w = dom.window, doc = w.document, ctx = dom.getInternalVMContext();
  const root = doc.getElementById('__next');
  const data = {
    walletGroups: [
      {group_id:1,group_name:'多链',chain:'sol'},
      {group_id:2,group_name:'混合',wallets:[address(6),sol]},
      {group_id:3,group_name:'BSC组',chain:'bsc',wallets:[address(7)]},
      {groupId:3,groupName:'ETH组',chain:'ethereum',members:[{address:address(8)}]},
      {group_id:4,group_name:'代币列表',type:'token',addresses:[address(12)]},
      {id:5,name:'空钱包组'},
      {group_id:6,group_name:'SOL 分组',chain:'sol'}
    ],
    walletTracking:{
      bsc:[{following_address:address(1),group_ids:[1]}],
      eth:[{address:address(2),groupIds:[1],chain:'ethereum'}],
      base:{[address(3)]:[1]}, arbitrum:{data:{pages:[{list:[{walletAddress:address(4),groupId:1}]}]}},
      optimism:[{address:address(1).toUpperCase().replace('0X','0x'),group_ids:[1]}]
    },
    tokenFavorites:[{group_id:1,group_name:'同ID收藏',wallets:[address(9)]}],
    watchList:[{group_id:11,group_name:'自选收藏',addresses:[address(10)]}],
    unrelated:[{group_id:12,group_name:'未验证收藏',addresses:[address(11)]},
      {address:address(11),group_id:12,token_address:address(11)}]
  };
  root.__reactContainer$test={memoizedState:{memoizedState:data,
    next:{memoizedState:[{address:sol,group_ids:[6]}]}},
    memoizedProps:{walletList:[{wallet_address:address(5),chain:'newchain',groups:[1]}]}};
  const settings = {enabled:true,v:2,theme:'dark',volume:0,rules:[
    {id:'test',on:true,src:'gmgn',gid:'1',gname:'多链',sides:'both',popup:'bar',pin:false,pinSec:30,
      color:'#ff7a00',sound:'none',notify:false,minUsd:0,row:'tint'},
    {id:'sol-rule',on:true,src:'gmgn',gid:'6',gname:'SOL 分组',sides:'both',popup:'none',
      pin:false,color:'#00ff00',sound:'none',notify:false,minUsd:0,row:'dim'}
  ]};
  let status;
  const run = name => vm.runInContext(read(name),ctx,{filename:name});
  const draws = [];
  w.HTMLCanvasElement.prototype.getContext = () => ({drawImage:img=>draws.push(img)});
  let n = 0;
  function row(chain, token, fields) {
    const el = doc.createElement('a');
    el.dataset.sentryComponent='TrackerListItem';
    const item = {id:++n, maker:address(3),side:'buy',timestamp:Date.now(),amount_usd:175,
      chain,base_token:{symbol:'TEST',address:chain==='sol'?'B'.repeat(42)+token:address(token)}, ...fields};
    el.__reactFiber$t={memoizedProps:{item}};
    doc.getElementById('rows').prepend(el);
    return {el,item};
  }
  try {
    run('config.js');run('resonance.js');
    run('bridge.js');
    const bridge = vm.runInContext('TrackerBridge',ctx);
    bridge.connect = (apply,report) => { status=report; apply(settings); };
    run('reader.js');
    run('pin.js');
    row('base',80);
    await wait(150);
    const state = JSON.parse(JSON.stringify(status()));
    assert.deepEqual(state.chains,['evm','sol']);
    assert.deepEqual(state.selected,['sol']);
    assert.equal(state.total,6);
    assert.equal(state.counts['sol-rule'],1);
    assert.deepEqual(state.diag.walletCounts,{sol:1,evm:8,tron:0});
    assert.deepEqual(state.groups.map(g=>[g.id,g.chain,g.count]),[
      ['1','evm',5],['2','multi',2],['3@bsc','evm',1],['3@eth','evm',1],['5','',0],['6','sol',1]
    ]);
    // 浮窗会在其他链的详情页显示成交。原始卡片链接高于页面链及成交默认字段。
    for (const [path,fields,expected] of [
      ['eth',{chain:'bsc'},'eth'], ['base',{chain:'eth'},'base'],
      ['robinhood',{chain:'evm'},'robinhood'], ['rbh',{chain:'bsc'},'robinhood'],
      ['bsc',{chain:'base'},'bsc'], ['sol',{chain:'bsc'},'sol'],
      ['',{chain:'RBH'},'robinhood'],['',{chain:'Ethereum'},'eth'],
      ['',{chain_id:56},'bsc'],['',{chainId:'0x1'},'eth'],['',{chainId:8453},'base'],
      ['',{chain:'evm',chain_id:8453},'base'],['',{chain:'',network:'rbh'},'robinhood'],
      ['',{chain:'evm',token_info:{chain:'base'}},'base'],['',{},'']
    ]) {
      const anchor=doc.createElement('a');
      const ca=path==='sol'?sol:address(91);
      if(path) anchor.href='/'+path+'/token/'+ca+'?view=chart';
      anchor.__reactFiber$t={memoizedProps:{item:{maker:address(1),side:'buy',symbol:'SAME',base_address:ca,...fields}}};
      doc.body.append(anchor);
      assert.equal(bridge.readTrade(anchor).chain,expected);
      anchor.remove();
    }
    console.log('PASS: chain from trade link, aliases, chain IDs, nested metadata and missing chain');
    const raw = bridge.readGroups();
    assert.equal(raw.wallets.length,9);
    for (const i of [9,10,11,12]) assert.ok(!raw.wallets.some(a=>a[0]===address(i)));
    for (const [entry,expected] of [
      [[{chain:'EVM'}, {value:'solana'}],['evm','sol']],
      [{ETH:true,sol:false},['evm']], [['unknown','Base'],['evm']],
      [[{chain_id:'0x1'},{value:8453},{value:'sol',enabled:false}],['evm']],
      ['sol,arbitrum',['evm','sol']]
    ]) {
      w.localStorage.setItem('chain-multi-select',JSON.stringify({state:{selections:{walletTracking:entry}}}));
      assert.deepEqual(Array.from(status().selected),expected);
    }
    console.log('PASS: EVM member union, family inference, mixed IDs, token favorites, selections');
    const gp=vm.runInContext('GP',ctx);
    assert.equal(gp.resolveGroup(state.groups,{gid:'3',gname:'ETH组'}).id,'3@eth');
    assert.equal(gp.resolveGroup([{id:'a',name:'同名'},{id:'b',name:'同名'}],{gname:'同名'}),null);
    assert.equal(gp.resolveGroup([{id:'x',name:'default',chain:'evm'}],{gid:'y',gname:'default',chain:'sol'}),null);
    await popup(status, settings);
    // 首次扫描后，另一条链的名单才加载进来。
    data.walletTracking.linea = [{walletAddress:address(15),group_ids:[1]}];
    await wait(2500);
    const {el,item} = row('base',88,{pool:{liquidity_usd:'1234500'}});
    item.maker=address(15);
    el.innerHTML='<img data-testid="wallet-avatar" alt="TEST" src="/avatar"><img alt="TEST" src="/logo">';
    const img = el.lastChild;
    el.insertAdjacentHTML('beforeend','<span data-testid="quote-token-tag"><span></span><span>FXION</span></span><span>MC:$3.6K</span>');
    let ready = false;
    Object.defineProperties(img,{complete:{get:()=>ready},naturalWidth:{get:()=>ready?64:0}});
    const top = () => doc.querySelector('#gmgnpin-top');
    const solRow = row('sol',95,{maker:sol});
    const other = row('sol',96,{maker:sol.replace('7x','7X')});
    // The old fixture used an EVM contract for an otherwise valid SOL trade.
    // Keep the malformed rows as negative controls for the network checks.
    const wrongMint = row('sol',97,{maker:sol,base_token:{symbol:'TEST',address:address(97)}});
    const wrongMaker = row('sol',98,{maker:address(3)});
    const t = Date.now();
    await wait(450);
    assert.equal(status().total,7);
    assert.ok(solRow.el.classList.contains('gmgnpin-dim'));
    assert.ok(!other.el.classList.contains('gmgnpin-dim'));
    assert.ok(!wrongMint.el.classList.contains('gmgnpin-dim'));
    assert.ok(!wrongMaker.el.classList.contains('gmgnpin-tint'));
    assert.equal(top().querySelector('.gp-pool').textContent,'FXION');
    assert.equal(top().querySelector('.gp-chain').textContent,'BASE');
    assert.equal(top().querySelector('.gp-usd').textContent,'$175');
    assert.equal(top().querySelector('.gp-mc').textContent,'$3.6K');
    assert.equal(top().querySelector('.gp-logo').textContent,'T');
    assert.equal(draws.length,0);
    await wait(600);
    ready=true; img.dispatchEvent(new w.Event('load'));
    await wait(100);
    assert.equal(draws.length,1);
    assert.equal(draws[0],img);
    assert.ok(top().querySelector('.gp-logo canvas'));
    assert.equal(top().querySelectorAll('img').length,0);
    console.log('PASS: text present by 450ms while image held for >1s, then drawn from original row',Date.now()-t,'ms total');
    const eth = row('eth',88,{liquidity:0});
    eth.item.id = item.id;
    eth.el.innerHTML='<img alt="TEST" src="/eth">';
    const delayed=eth.el.firstChild;
    let loaded=false;
    Object.defineProperties(delayed,{complete:{get:()=>loaded},naturalWidth:{get:()=>32}});
    await wait(400);
    assert.equal(top().querySelector('.gp-line .gp-meta').querySelector('.gp-pool'),null);
    assert.deepEqual([...top().querySelectorAll('.gp-chain')].map(n=>n.textContent),['ETH','BASE']);
    eth.item.base_token.address=address(99);
    loaded=true; delayed.dispatchEvent(new w.Event('load'));
    await wait(120);
    assert.equal(draws.length,1);
    row('base',88,{liquidity:-1,market_cap:7777});
    row('eth',89,{liquidity:'',market_cap:3333});
    await wait(420);
    assert.equal(top().querySelectorAll('.gp-pool').length,0);
    assert.deepEqual([...top().querySelectorAll('.gp-mc')].map(x=>x.textContent).sort(),['$3.33K','$7.78K']);
    assert.doesNotMatch(top().textContent,/FXION|底池|—/);
    assert.ok([...top().querySelectorAll('.gp-usd')].some(x=>x.textContent==='$350'));
    console.log('PASS: reused row, same token and trade ID across chains, no stale quote tag after merging');
    row('rbh',88,{pool:{},id:'rbh-test'});
    await wait(410);
    row('robinhood',88,{id:'rh-second'});
    await wait(420);
    const rh=top().querySelector('[data-net="robinhood"]');
    assert.equal(rh.textContent,'RBH');
    assert.equal(rh.closest('.gp-line').querySelector('.gp-usd').textContent,'$350');
    assert.equal(top().querySelectorAll('[data-net="robinhood"]').length,1);
  } finally {w.close();}
})().catch(e=>{console.error(e);process.exit(1)});
