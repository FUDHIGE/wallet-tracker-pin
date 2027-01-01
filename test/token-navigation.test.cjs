const {test}=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const a='/bsc/token/0x'+'a'.repeat(40),b='/sol/token/So11111111111111111111111111111111111111112',c='/base/token/0x'+'c'.repeat(40);
function env(origin='https://gmgn.ai'){
 const dom=new JSDOM('<div id="__next"></div>',{url:origin+a,runScripts:'outside-only'});
 const w=dom.window,ctx=dom.getInternalVMContext(),calls=[];
 const router={pathname:'/[chain]/token/[token]',asPath:a,isReady:true,replace(){},async push(path){calls.push(path);w.history.pushState({},'',path);return true}};
 w.navigation=new w.EventTarget();
 w.next={router};
 for(const f of ['config.js','token-navigation.js','bridge.js'])vm.runInContext(read(f),ctx,{filename:f});
 return {w,router,calls,go:url=>vm.runInContext('TrackerBridge',ctx).navigateToken(url),close:()=>w.close()};
}
test('无成交行可直接切换，页面对象与 timeOrigin 保持不变，同地址不会重复导航',async()=>{
 const e=env();try{
  const doc=e.w.document,origin=e.w.performance.timeOrigin;
  assert.equal((await e.go(b)).ok,true);assert.equal(e.w.location.pathname,b);
  assert.equal((await e.go(b)).ok,true);assert.equal(e.calls.length,1);
  assert.equal((await e.go(c)).ok,true);assert.equal(e.w.location.pathname,c);
  assert.equal(e.w.document,doc);assert.equal(e.w.performance.timeOrigin,origin);
 }finally{e.close()}
});
test('没有整页跳转保护时保留原页面',async()=>{
 const e=env();try{
  delete e.w.navigation;
  assert.equal((await e.go(b)).reason,'unavailable');
  assert.equal(e.w.location.pathname,a);
  assert.equal(e.calls.length,0);
 }finally{e.close()}
});
test('全局入口不可用时使用当前 React RouterContext',async()=>{
 const e=env();try{
  delete e.w.next;
  e.w.document.getElementById('__next').__reactContainer$test={stateNode:{current:{child:{memoizedProps:{value:e.router}}}}};
  assert.equal((await e.go(b)).ok,true);assert.equal(e.calls[0],b);
 }finally{e.close()}
});
test('等待初始化期间快速点击只执行最后目标',async()=>{
 const e=env();try{
  e.router.isReady=false;
  const first=e.go(b);await wait(30);const last=e.go(c);
  assert.equal((await first).reason,'superseded');
  e.router.isReady=true;
  assert.equal((await last).ok,true);assert.deepEqual(e.calls,[c]);
 }finally{e.close()}
});
test('正在切换时连续请求保持最终目标，跳过中间排队目标',async()=>{
 const e=env();try{
  let release;
  e.router.push=path=>{e.calls.push(path);return new Promise(resolve=>{release=()=>{e.w.history.pushState({},'',path);resolve(true)}})};
  const first=e.go(b);await wait(10);
  const mid=e.go(c),last=e.go(a);
  assert.equal((await first).reason,'superseded');assert.equal((await mid).reason,'superseded');
  release();await wait(10);assert.deepEqual(e.calls,[b,a]);release();
  assert.equal((await last).ok,true);assert.equal(e.w.location.pathname,a);
 }finally{e.close()}
});
test('路由临时取消后自动重新获取并重试',async()=>{
 const e=env();try{
  const push=e.router.push;
  e.router.push=async path=>{if(!e.calls.length){e.calls.push('cancelled');throw Error('cancelled')}return push(path)};
  assert.equal((await e.go(b)).ok,true);assert.deepEqual(e.calls,['cancelled',b]);
 }finally{e.close()}
});
test('路由内部降级硬跳转被阻止，随后仍可站内完成',async()=>{
 const e=env();try{
  e.w.navigation=new e.w.EventTarget();let blocked=false;
  const push=e.router.push;
  e.router.push=async path=>{
   if(!blocked){
    const event=new e.w.Event('navigate',{cancelable:true});
    event.destination={sameDocument:false,url:'https://gmgn.ai'+path};
    e.w.navigation.dispatchEvent(event);blocked=event.defaultPrevented;
    return new Promise(()=>{});
   }
   return push(path);
  };
  assert.equal((await e.go(b)).ok,true);assert.equal(blocked,true);
 }finally{e.close()}
});
test('跨域、非代币路径、错误链地址、查询串与片段均不触发路由',async()=>{
 const e=env();try{
  for(const url of ['https://example.org'+b,'javascript:alert(1)','/follow',b+'?x=1',b+'#x','/sol/token/0x'+'a'.repeat(40),'/bsc/token/So11111111111111111111111111111111111111112','/evm/token/0x'+'a'.repeat(40)])
   assert.equal((await e.go(url)).reason,'invalid',url);
  assert.equal(e.calls.length,0);
 }finally{e.close()}
});
test('同名不同合约、SOL 大小写分别传入精确目标',async()=>{
 const e=env();try{
  for(const path of [b,b.replace('So','so'),c])assert.equal((await e.go(path)).ok,true);
  assert.deepEqual(e.calls,[b,b.replace('So','so'),c]);
 }finally{e.close()}
});
