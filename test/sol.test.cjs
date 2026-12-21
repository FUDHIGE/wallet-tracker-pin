// 还原分组名称、成员和成交分别保存在不同 hook 中的情况。
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const sol = '7xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA1';
const sol2 = sol.replace('7x','7X');
const evm = '0x' + 'a'.repeat(40);
function scan(...states) {
  const root = {__reactContainer$test:{memoizedState:states.reduceRight((next,memoizedState)=>({memoizedState,next}), null)}};
  const document = {getElementById:()=>root};
  let handler, result;
  const window = {
    addEventListener(type, fn){ if(type === 'wtp:groups') handler = fn; },
    dispatchEvent(e){result = JSON.parse(e.detail);}
  };
  class CustomEvent {constructor(type,options){this.detail=options.detail;}}
  vm.runInNewContext(readFileSync('reader.js','utf8'), {window,document,CustomEvent, Map});
  handler({target:document, stopImmediatePropagation(){}});
  return result;
}
const group = {group_id:7, group_name:'SOL 组',chain:'sol'};
test('分组和 address / maker / 地址字典分别位于不同 hook，SOL 大小写不合并',()=>{
  const data = scan({walletGroups:[group]}, [{address:sol,group_ids:['7']},{maker:sol2,group_id:7}], {[sol]:{group_ids:[7]}});
  assert.equal(data.groups[0]?.count,2);
  assert.equal(data.groups[0]?.chain,'sol');
  assert.deepEqual(data.wallets.map(x=>x[0]),[sol,sol2]);
});
test('同 ID 跨链，钱包记录缺链字段时按实际地址分组',()=>{
  const data = scan({walletGroups:[group,{group_id:7,group_name:'BSC 组',chain:'bsc'}]},
    [{following_address:sol,group_ids:[7]},{wallet_address:evm,group_ids:[7]}]);
  assert.deepEqual(data.groups.map(g=>[g.id,g.chain,g.count]),[['7@sol','sol',1],['7@bsc','evm',1]]);
});
test('跟踪钱包附带持仓数据，不把持仓当成钱包',()=>{
  const data = scan([group],[{following_address:sol,group_ids:[7],tokens:[{address:sol2,group_ids:[7]}]}]);
  assert.deepEqual(data.wallets,[[sol,['7'],'']]);
});
test('独立 SOL 地址索引和嵌套分组恢复成员，收藏夹不参与',()=>{
  const data = scan({walletGroups:[group]}, {[sol]:[7]}, {favoriteGroups:[{...group,group_name:'收藏',addresses:[sol2]}]},
    [{address:sol2,group_ids:[7],symbol:'COIN'}], [{address:evm,group_id:7,mint:evm}]);
  assert.deepEqual(data.wallets,[[sol,['7'],'']]);
  assert.deepEqual(data.groups.map(g=>g.name),['SOL 组']);
});
test('分组内的地址列表与独立钱包分组元数据合并，孤立地址数组不入组',()=>{
  const data=scan({walletGroups:[group]}, [{...group,address_list:[sol,{address:sol2}]},
    {group_id:9,group_name:'未验证列表',addresses:[sol]}]);
  assert.deepEqual(data.groups.map(g=>[g.id,g.count]),[['7',2]]);
});
test('没有父字段名的独立分组和带分组编号的钱包记录',()=>{
  const data=scan([group],[{address:sol,group_ids:[7],remark:'SOL 钱包'}]);
  assert.deepEqual(data.wallets,[[sol,['7'],'SOL 钱包']]);
});
test('收藏夹与钱包组重号，未验证的合约地址不能挂到同编号钱包组',()=>{
  const data=scan({walletGroups:[group]}, [{...group,group_name:'另一份名单',addresses:[sol2]}],
    [{address:sol,group_ids:[7]}]);
  assert.deepEqual(data.wallets,[[sol,['7'],'']]);
});
test('两个 EVM 组共用编号且成员缺少链名时不猜测',()=>{
  const data=scan({walletGroups:[{...group,chain:'bsc',group_name:'BSC'},{...group,chain:'eth',group_name:'ETH'}]},
    [{following_address:evm,group_ids:[7]}]);
  assert.deepEqual(data.wallets,[]);
});
test('钱包选择器中的 Popular 不作为追踪来源，保留同名真实分组',()=>{
  const result=scan({walletGroups:['binance','tokenPocket','bitget'].map(id=>({id,name:'Popular'}))},
    {walletGroups:[{group_id:8,group_name:'Popular',wallets:[sol]}]});
  assert.deepEqual(result.groups.map(g=>[g.name,g.count]),[['Popular',1]]);
});
test('跟踪钱包可以带代币相关展示字段，仍以 following_address 为准',()=>{
  const result=scan([group],[{following_address:sol,chain:'sol',group_ids:[7],address:evm,base_address:sol2,tg_alert_enabled:true}]);
  assert.equal(result.diag.typedSol,1);
  assert.deepEqual(result.wallets,[[sol,['7'],'']]);
});
test('浮窗只有 SOL 钱包记录及 UUID 时仍能匹配，不把无关地址计入分组',()=>{
  const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const result=scan([{following_address:sol,group_ids:[id]}, {address:sol2,groups:[id]}]);
  assert.deepEqual(result.wallets,[[sol,[id],'']]);
  assert.equal(result.groups[0].chain,'sol');
  assert.equal(result.groups[0].id,id);
});
