const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const R=vm.runInNewContext(source('roster.js')+'\nWtpRoster');
const s='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',e='aaaaaaaa-bbbb-cccc-dddd-ffffffffffff';
const A='A'.repeat(43),B='B'.repeat(43),E='0x'+'a'.repeat(40);
const groups=[{id:s,name:'甲',chain:'sol',count:2,expected:2},{id:e,name:'乙',chain:'evm',count:1,expected:1}];
const data={wallets:[[A,[s],'备注'],[B,[s],'B'],[E.toUpperCase().replace('0X','0x'),[e],'X']],diag:{primary:'sol',walletCount:2}};
const sol=R.capture('sol',data,groups),evm=R.capture('evm',data,groups);
const other={wallets:[data.wallets[2]],diag:{primary:'bsc',walletCount:1}};
test('按链分别保存，包含备注和实际分组，EVM 转小写',()=>{
 assert.equal(sol.records.length,2);assert.equal(evm.records.length,1);
 assert.equal(evm.records[0][0],E);assert.equal(sol.records[0][2],'备注');
 assert.equal(R.valid(sol,'evm'),false);
 assert.equal(R.valid({...sol,records:[sol.records[0],sol.records[0]]},'sol'),false);
});
test('有分组计数或主链总数对得上才保存，不存半份',()=>{
 assert.equal(R.capture('sol',{...data,wallets:data.wallets.slice(1)},groups),null);
 assert.equal(R.capture('sol',{...data,diag:{primary:'sol',walletCount:3}},groups),null);
 const loose=groups.map(g=>({...g,expected:null}));
 assert.equal(R.capture('sol',data,loose).records.length,2);
 assert.equal(R.capture('evm',data,loose),null);
 assert.equal(R.capture('sol',{...data,diag:{...data.diag,limitReached:true}},loose),null);
});
test('重启后单链缺失时互相核对，切换账号、人数冲突、无标识时拒绝',()=>{
 assert.equal(R.match(sol,'sol',other,[groups[1]]),'active');
 assert.equal(R.match(evm,'evm',{wallets:data.wallets.slice(0,2),diag:data.diag},[groups[0]]),'active');
 assert.notEqual(R.match(sol,'sol',other,[{...groups[1],id:s}]),'active');
 assert.notEqual(R.match(sol,'sol',other,[{...groups[1],id:'default'}]),'active');
 assert.notEqual(R.match(sol,'sol',{...other,diag:{primary:'sol',walletCount:1}},[groups[1]]),'active');
 assert.notEqual(R.match(sol,'sol',{...other,wallets:[...other.wallets,data.wallets[0]]},[groups[1]]),'active');
 assert.notEqual(R.match(sol,'sol',{...other,resonanceOnly:[A]},[groups[1]]),'active');
});
function worker(db={}){
 let handler;
 const chrome={runtime:{id:'a',getURL:f=>'chrome-extension://a/'+f,onMessage:{addListener:f=>handler=f}},
  storage:{local:{get:async()=>structuredClone(db),set:async x=>Object.assign(db,structuredClone(x)),remove:async ks=>{
   for(const k of [].concat(ks))delete db[k];
  }}}};
 vm.runInNewContext(source('roster.js')+'\n'+source('roster-worker.js'),{chrome});
 const send=(msg,override={})=>new Promise(resolve=>{
   const sender=msg.op==='save'?{id:'a',tab:{id:1},frameId:0,url:'https://gmgn.ai/follow',origin:'https://gmgn.ai'}:{id:'a',url:'chrome-extension://a/popup.html?side=1'};
   if(!handler({type:'wtp-roster',...msg},{...sender,...override},resolve))resolve(null);
 });
 return {db,send,save:(value,override)=>send({op:'save',value},override)};
}
test('不同步无痕页、非追踪页、子框架和第三方消息',async()=>{
 const w=worker();
 for(const x of [{tab:{id:1,incognito:true}},{frameId:1},{id:'b'},{origin:'https://example.org'},{url:'https://gmgn.ai/sol/token/demo'}])
  assert.equal(await w.save(sol,x),null);
 assert.equal(await w.send({op:'clear'},{url:'https://gmgn.ai/follow'}),null);
 assert.deepEqual(w.db,{});
});
test('保存、成员变化替换、乱序拒绝、暂停、清除后不自动回写',async()=>{
 const w=worker({rules:[{}]});
 await w.save({...sol,at:100});await w.save(evm);
 const less=R.capture('sol',{wallets:data.wallets.slice(1),diag:{primary:'sol',walletCount:1}},
  [{...groups[0],expected:1,count:1},groups[1]],200);
 await w.save(less);await w.save({...sol,at:150});
 assert.equal(w.db.rosterSol.records.length,1);
 await w.send({op:'toggle',enabled:false});await w.save(sol);assert.equal(w.db.rosterSol.at,200);
 await w.send({op:'toggle',enabled:true});await w.save(sol);assert.equal(w.db.rosterSol.records.length,2);
 await Promise.all([w.send({op:'clear'}),w.save(sol)]);
 assert.deepEqual(w.db,{rules:[{}],rosterEnabled:false});
});
test('明确清空时移除对应链，另一链仍在',async()=>{
 const w=worker();await w.save(sol);await w.save(evm);
 const zero=R.capture('sol',{wallets:[],diag:{primary:'sol',walletCount:0}},[{...groups[0],count:0,expected:0}]);
 await w.save(zero);assert.equal(w.db.rosterSol,undefined);assert.equal(w.db.rosterEvm.records.length,1);
});

test('只展开部分组时不缩减已保存名单，减少需同链总人数证明',()=>{
 const next={...sol,records:sol.records.slice(0,1)};
 assert.equal(R.canReplace(sol,next,{primary:'bsc',walletCount:1}),false);
 assert.equal(R.canReplace(sol,next,{primary:'sol',walletCount:2}),false);
 assert.equal(R.canReplace(sol,next,{primary:'sol',walletCount:1}),true);
 assert.equal(R.canReplace(sol,{...sol,groups:[]},{}),false);
 assert.equal(R.valid({...sol,groups:[null]},'sol'),false);
});
test('仅验证 BSC 时不覆盖已有 EVM 名单，包括后台并发写入',async()=>{
 const part={...evm,source:'bsc'};
 assert.equal(R.canReplace(evm,part,{primary:'bsc',walletCount:1}),false);
 const w=worker();await w.save(evm);
 assert.match((await w.save(part)).error,/保留/);
 assert.equal(w.db.rosterEvm.source,undefined);
});
test('总数冲突、成员不足或候选更多时拒绝保存',()=>{
 const view=[{...groups[0],section:true,sidebarNet:'sol'},groups[1]];
 const check=diag=>R.capture('sol',{...data,diag},view);
 assert.equal(check({primary:'sol',walletCount:3,totals:{sol:2}}),null);
 assert.equal(check({primary:'bsc',walletCount:1,totals:{sol:3}}),null);
 assert.equal(check({primary:'bsc',walletCount:1,totals:{sol:2},solCandidates:3}),null);
});
