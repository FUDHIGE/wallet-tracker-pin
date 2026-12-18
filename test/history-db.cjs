// NODE_PATH=... node --test test/history-db.cjs  需要 fake-indexeddb 6
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const {IDBFactory,IDBKeyRange}=require('fake-indexeddb');
const source=fs.readFileSync(path.join(__dirname,'../history-db.js'),'utf8');
const valid={origin:'https://gmgn.ai',tab:{id:9},frameId:0,id:'mock'};
function worker(indexedDB=new IDBFactory(),time=1800000000000){
  let receive,alarm,start,deadline;
  const chrome={runtime:{id:'mock',onMessage:{addListener:f=>receive=f},onStartup:{addListener:f=>start=f},onInstalled:{addListener(){}}},
    alarms:{create:async(k,o)=>{deadline=o.when;},clear:async()=>{deadline=0;},onAlarm:{addListener:f=>alarm=f}}};
  vm.runInNewContext(source,{indexedDB,IDBKeyRange,chrome,Date:{now:()=>time},console});
  const send=(payload,from=valid)=>new Promise(ok=>{
    if(!receive({type:'wtp-history',...payload},from,ok))ok(null);
  });
  return {indexedDB,send,read:after=>send({op:'read',after}),put:rows=>send({op:'put',rows}),
    now:()=>time,advance:n=>{time+=n;},alarm:()=>alarm({name:'wtp-history-expiry'}),start,deadline:()=>deadline};
}
function make(i,ago=1){
  return {id:'trade'+i,ts:1800000000-ago,ord:i,chain:'bsc',maker:'0x'+'a'.repeat(40),ca:'0x'+'b'.repeat(40),
    usd:105,act:'建仓',side:'buy',symbol:'TEST',pad:'flap',badgeLabel:'BNB',name:'私密备注',logo:'test.png',groups:['private']};
}
test('扩展拒绝其他网站、子框架、无痕页、过大批次及无效字段',async()=>{
  const w=worker();
  for(const source of [{origin:'https://other.test'},{frameId:1},{id:'other'},{tab:{id:9,incognito:true}}]){
    assert.equal(await w.send({op:'read'},{...valid,...source}),null);
  }
  assert.equal(await w.put(Array(501).fill(make(2))),null);
  await w.put([make(0,3600),make(1,3601),make(2,-10),{...make(3),ca:'INVALID'}]);
  assert.equal((await w.read()).rows.length,0);
});
test('同笔成交不重复写入，重启恢复标签，缓存无备注或图片',async()=>{
  const w=worker();assert.equal((await w.put([make(1),make(2)])).ok,true);
  await w.put([make(1),make(2)]);
  const restarted=worker(w.indexedDB);await restarted.start();
  const r=await restarted.read();assert.equal(r.rows.length,2);
  assert.equal(r.rows[0].badgeLabel,'BNB');
  assert.ok(!/私密备注|test.png|private/.test(JSON.stringify(r)));
});
test('闹钟依据成交时间过期，延迟唤醒也不会读出过期数据',async()=>{
  const w=worker();await w.put([make(1,3598),make(2,10)]);
  assert.equal(w.deadline(),w.now()+2000);w.advance(2000);
  await w.alarm();assert.equal((await w.read()).rows.length,1);
  assert.equal(w.deadline(),1800003590000);
  w.advance(3600000);assert.equal((await w.read()).rows.length,0);
  assert.equal(w.deadline(),0);
});
test('跨分页同秒成交不漏单，多个页面交错写入仍能去重',async()=>{
  const w=worker();
  const jobs=[];
  for(let i=0;i<4;i++)jobs.push(w.put(Array.from({length:400},(_,j)=>make(i*400+j))));
  jobs.push(w.put([make(9),make(18)]));
  assert.ok((await Promise.all(jobs)).every(r=>r.ok));
  const a=await w.read(),b=await w.read(a.after);
  assert.equal(a.rows.length,1500);assert.equal(b.rows.length,100);assert.equal(b.after,null);
  assert.equal(new Set([...a.rows,...b.rows].map(r=>r.id)).size,1600);
});
