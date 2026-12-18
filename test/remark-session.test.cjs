const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../remark-session.js'),'utf8');
const sol='7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
function system(){
  const data={verifiedSol:{used:true}},alarms=new Map();
  let time=1800000000000,enabled=true,receive,close,alarm,changed;
  const session={get:async key=>structuredClone(key==null?data:{[key]:data[key]}),
    set:async delta=>Object.assign(data,structuredClone(delta)),remove:async key=>delete data[key]};
  const chrome={runtime:{id:'extension',onMessage:{addListener:f=>receive=f}},
    storage:{session,local:{get:async()=>({enabled})},onChanged:{addListener:f=>changed=f}},
    tabs:{onRemoved:{addListener:f=>close=f}},alarms:{create:async(k,a)=>alarms.set(k,a.when),clear:async k=>alarms.delete(k),
    onAlarm:{addListener:f=>alarm=f}}};
  vm.runInNewContext(code,{chrome,Date:{now:()=>time}});
  const send=(id,params,from={})=>new Promise(ok=>{
    if(!receive({type:'pinky-labels',...params},{id:'extension',frameId:0,origin:'https://gmgn.ai',tab:{id},...from},x=>ok(structuredClone(x))))ok(null);
  });
  return {data,alarms,send,make:(over={})=>({maker:sol,scope:'["g:id"]',name:'模拟备注',expires:time+3600000,...over}),
    put:(id,...rows)=>send(id,{op:'put',rows}),read:async id=>(await send(id,{op:'read'})).rows,
    advance:n=>{time+=n},close,alarm,pause:()=>{enabled=false;changed({enabled:{newValue:false}},'local')}};
}
test('备注拒绝外站、子框架、隐身模式与非法输入，私密字段不复制',async()=>{
 const t=system();
 for(const src of [{id:'other'},{origin:'https://other.example'},{frameId:1},{tab:{id:1,incognito:true}}])
   assert.equal(await t.send(1,{op:'put',rows:[t.make()]},src),null);
 await t.put(1,t.make({maker:'bad'}),t.make({name:''}),t.make({expires:1800003600001}));
 assert.deepEqual(await t.read(1),[]);
 const sample=t.make();await t.put(1,{...sample,no:'link',extra:'balance'});
 assert.deepEqual(await t.read(1),[sample]);
});
test('同标签页恢复，覆盖新备注，SOL 地址区分大小写，标签关闭清空',async()=>{
 const t=system(),a=t.make(),b=t.make({maker:sol.replace('7x','7X'),name:'新钱包'});
 await t.put(5,a,b);assert.deepEqual(await t.read(6),[]);
 await t.put(5,{...a,name:'重命名'});const rows=await t.read(5);
 assert.equal(rows.length,2);assert.equal(rows.find(x=>x.maker===sol).name,'重命名');
 assert.equal(rows.find(x=>x.maker===b.maker).name,'新钱包');
 await t.put(6,b);await t.close(5);assert.deepEqual(await t.read(5),[]);
 assert.deepEqual(await t.read(6),[b]);
 assert.deepEqual(t.data.verifiedSol,{used:true});
});
test('刷新和读取不延长一小时，休眠后也过滤过期标签',async()=>{
 const t=system(),a=t.make(),b=t.make({maker:'0x'+'a'.repeat(40),expires:a.expires-2000});
 await t.put(123,a,b);const key=[...t.alarms.keys()][0];
 assert.equal(t.alarms.get(key),b.expires);
 t.advance(3598000);await t.alarm({name:key});assert.deepEqual(await t.read(123),[a]);
 assert.equal(t.alarms.get(key),a.expires);
 t.advance(2000);assert.deepEqual(await t.read(123),[]);assert.equal(t.alarms.size,0);
});
test('暂停时仅清理共振备注，延迟写入不复活缓存',async()=>{
 const t=system();await t.put(1,t.make());await t.put(2,t.make());
 t.pause();await t.put(2,t.make());assert.deepEqual(await t.read(1),[]);assert.deepEqual(await t.read(2),[]);
 assert.deepEqual(t.data.verifiedSol,{used:true});assert.equal(t.alarms.size,0);
});
