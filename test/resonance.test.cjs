const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
function read(name,variable,ctx={}) {
  return vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8')+'\n'+variable,ctx);
}
const R=read('resonance.js','WtpResonance');
const ca='0x'+'ab'.repeat(20), ca2='0x'+'ac'.repeat(20);
function fixture(windowSec){
  const b=R.create({windowSec});
  let serial=0;
  function post(maker,ms,over={}){
    return b.push({maker,chain:'bsc',ca,symbol:'SAME',id:'tx'+(++serial),ts:ms/1000,side:'buy',act:'建仓',usd:100,...over},ms);
  }
  return {post,b};
}

test('新装开启，升级保留已有规则，关闭后保存并重读',()=>{
  let saved;
  const GP=read('config.js','GP',{chrome:{storage:{local:{set:x=>saved=x}}}});
  assert.equal(GP.migrate({}).resonance,true);
  const old={rules:[{id:'myRule',gname:'test',minUsd:321}]};
  const next=GP.migrate(old);
  assert.equal(next.resonance,false);
  assert.equal(next.rules[0].minUsd,321);
  assert.equal(GP.migrate({groups:'test'}).resonance,false);
  for(const resonance of [true,false]){
    GP.save({...next,resonance});
    assert.equal(GP.migrate(saved).resonance,resonance);
  }
});
test('区分具体链，多选、关链、数字 ID 及未知状态',()=>{
  assert.deepEqual([...R.selection(['0x38',{chainId:8453},'solana','1'])],['bsc','base','sol','eth']);
  assert.deepEqual([...R.selection({bsc:1,sol:false,base:{selected:false}})],['bsc']);
  assert.deepEqual([...R.selection('[]')],[]);
  assert.equal(R.selection(null),null);
  assert.equal(R.selection('all'),null);
  assert.equal(R.network('evm'),'');
});
test('只接受完整地址，逐项尝试，SOL 保留大小写',()=>{
  assert.equal(R.asset('bsc',['TICKER','0x123',ca.toUpperCase()]),ca);
  assert.equal(R.asset('eth',['TICKER']),'');
  assert.equal(R.asset('',[ca]),'');
  const mint='So11111111111111111111111111111111111111112';
  assert.equal(R.asset('sol',[mint]),mint);
  assert.equal(R.asset('sol',[mint.toLowerCase()]),mint.toLowerCase());
  assert.equal(R.asset('sol',[ca,'1'.repeat(33),'0'.repeat(44)]),'');
});
test('同名不同合约、跨链同地址都不相互触发，切链可移除记录',()=>{
  const {post,b}=fixture();
  post('a',0);post('b',100,{ca:ca2});post('c',110,{chain:'base'});
  assert.equal(b.list(111).length,0);
  post('d',200);post('e',210,{ca:ca2});post('f',230,{chain:'base'});
  assert.equal(b.list(240).length,3);
  b.removeWhere(c=>c.chain!=='bsc');
  assert.equal(b.list(250).length,2);
  b.clear();assert.equal(b.tokens.size,0);
});
test('同一钱包重复买入延长窗口，重复成交不能刷新时间',()=>{
  const {post,b}=fixture(60);
  post('a',0);post('a',42000,{id:'once',usd:120});
  post('a',80000,{id:'once',usd:900});
  assert.equal(b.list(80000).length,0);
  post('b',100000);
  const [c]=b.list(100001);
  assert.equal(c.buyers,2);
  assert.equal(c.wallets.get('a').usd,120);
  assert.equal(b.list(102000)[0].live,false);
});
test('60 秒边界停止计入，5 分钟无更新自动移除',()=>{
  const {post,b}=fixture(60);
  post('a',0);post('b',60000);assert.equal(b.list(60000).length,0);
  post('c',119999);assert.equal(b.list(119999)[0].live,true);
  assert.equal(b.list(120000)[0].live,false);
  assert.equal(b.list(419998).length,1);
  assert.equal(b.list(419999).length,0);
});
test('陌生卖单不参与，清仓单独统计，乱序旧单不覆盖，买回恢复',()=>{
  const {post,b}=fixture();
  const exit={side:'sell',act:'清仓',usd:3};
  post('c',0,exit);post('a',1000);post('b',2000);post('c',3000,exit);
  post('b',4000,exit);post('b',4500,{ts:3.9});
  const [c]=b.list(5000);
  assert.equal(c.closed,1);assert.equal(c.buyers,2);
  assert.equal(c.wallets.size,2);assert.equal(c.wallets.get('b').usd,3);
  post('b',6000);assert.equal(b.list(6000)[0].closed,0);
});
test('最新活跃卡优先于回看卡，手动隐藏可保留最新成交',()=>{
  const {post,b}=fixture(60);
  post('a',0);post('b',1);assert.equal(b.list(1)[0].live,true);post('a',61000,{ca:ca2});post('c',62000,{ca:ca2});
  b.list(63000)[1].hidden=true;
  post('b',64000,{side:'sell',act:'卖出'});
  const list=b.list(64000);
  assert.equal(list[0].ca,ca2);assert.equal(list[1].hidden,true);
  assert.equal(list[1].ts,64);
});

test('超过一小时、窗口边界和历史卖单均按成交时间判定',()=>{
  const b=R.create({windowSec:3600,threshold:2});
  const event=(maker,ts,id,side='buy')=>({chain:'bsc',ca,maker,ts,id,side,usd:60,act:side==='sell'?'清仓':'买入'});
  const now=4800000;
  assert.equal(b.push(event('a',1200,'0'),now),undefined);
  b.push(event('b',4290,'3','sell'),now);b.push(event('a',1201,'1'),now);b.push(event('b',4120,'2'),now);
  assert.equal(b.list(now)[0].closed,1);
  assert.equal(b.list(now+1000).length,0);
  assert.equal(b.stats(now+1000).size,2);
});
test('更改组别、金额与阈值用同一批缓存重算，不丢失未选组',()=>{
  const b=R.create({windowSec:60}), now=3600000;
  for(let i=1;i<=4;i++)b.push({chain:'bsc',ca,maker:'m'+i,id:String(i),ts:2800+i,side:'buy',usd:100*i,act:'建仓'},now);
  assert.equal(b.list(now).length,0);
  const options={windowSec:900,threshold:3,minUsd:200};
  b.configure(options,e=>e.maker!=='m2'?e:null);assert.equal(b.list(now).length,0);
  b.configure(options,e=>e);assert.equal(b.list(now)[0].buyers,3);
  b.configure({...options,threshold:4});assert.equal(b.list(now).length,0);
  assert.equal(b.stats(now).size,4);
});
test('时间窗口可设到一小时，空组和静音配置保持不变',()=>{
  const GP=read('config.js','GP');
  const v=GP.migrate({rules:[],resonanceOptions:{windowSec:9999,threshold:1,groups:['g:2','g:2'],audio:false}});
  assert.equal(v.resonanceOptions.windowSec,3600);assert.equal(v.resonanceOptions.threshold,2);
  assert.equal(v.resonanceOptions.groups.length,1);assert.equal(v.resonanceOptions.audio,false);
  assert.equal(GP.options().groups,null);assert.equal(GP.options({groups:[]}).groups.length,0);
});
test('5 万笔上限按成交时间淘汰，缓存超限有提示',()=>{
  const b=R.create({windowSec:3600});
  for(let i=50000;i>=0;i--){
    b.push({chain:'bsc',ca,id:String(i),maker:'m'+(i%100),side:'buy',ts:5000+i/100,usd:1},5500000);
  }
  assert.equal(b.stats(5500000).size,50000);
  assert.ok(b.stats(5500000).limited);
  assert.equal(b.list(5500000)[0].buyers,100);
  assert.equal(b.list(9100000).length,0);assert.equal(b.records.size,0);
});

test('GMGN 交易链接按完整链与 CA 生成，SOL 保持大小写，EVM 地址分链',()=>{
  const mint='So11111111111111111111111111111111111111112';
  assert.equal(R.tokenUrl('solana',mint),'https://gmgn.ai/sol/token/'+mint);
  assert.equal(R.tokenUrl('56','0x'+ca.slice(2).toUpperCase()),'https://gmgn.ai/bsc/token/'+ca);
  assert.equal(R.tokenUrl('base',ca),'https://gmgn.ai/base/token/'+ca);
  assert.notEqual(R.tokenUrl('base',ca),R.tokenUrl('bsc',ca));
  assert.notEqual(R.tokenUrl('bsc',ca),R.tokenUrl('bsc',ca2));
});
test('缺失、格式不符或不可信内容不能生成代币地址链接',()=>{
  for(const chain of [null,'','evm','all','//bad','https://other.test','../sol','bsc?x','SOL'])
    assert.equal(R.tokenUrl(chain,ca),'');
  for(const bad of [null,undefined,123,'','0xabcd',ca+'?k=1',ca+'/test','https://gmgn.ai/'])
    assert.equal(R.tokenUrl('bsc',bad),'');
});
test('面板宽度与钱包列数在旧配置、手动切换及窗口收窄时有效',()=>{
  const GP=read('config.js','GP');
  assert.equal(GP.panelLayout(null).width,464);
  assert.equal(GP.panelLayout({width:1,columns:-1}).width,300);
  assert.equal(GP.panelLayout({width:1,columns:2}).width,420);
  assert.equal(GP.panelLayout({width:12345,columns:1}).width,760);
  assert.equal(GP.walletColumns(0,419),1);
  assert.equal(GP.walletColumns(0,420),2);
  assert.equal(GP.walletColumns(1,520),1);
  assert.equal(GP.walletColumns(2,365),1);
  assert.equal(GP.walletColumns(2,464),2);
  const pref=GP.migrate({rules:[],resonance:true,resonanceLayout:{width:510,columns:1}});
  assert.equal(pref.resonanceLayout.width,510);
  assert.equal(pref.resonanceLayout.columns,1);
  assert.equal(pref.resonanceOptions.windowSec,900);
});

test('v2.8 首次使用默认 15 分钟，2 个不同钱包才触发',()=>{
  const {post,b}=fixture();
  post('a',0);post('a',1000);assert.equal(b.list(1100).length,0);
  post('b',900000);assert.equal(b.list(900000)[0].live,true);
  assert.equal(b.list(901000)[0].live,false);
});
