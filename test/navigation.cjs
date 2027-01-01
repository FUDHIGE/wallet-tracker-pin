// 真实脚本 + 模拟 GMGN 成交行。拦截浏览器默认导航，分别记录原行点击与普通外链。
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<div id="__next"></div>',{url:'https://gmgn.ai/sol/token/So11111111111111111111111111111111111111112',pretendToBeVisual:true,runScripts:'outside-only'});
const w=dom.window,d=w.document,ctx=dom.getInternalVMContext();
const run=f=>vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const ca='0x'+'a'.repeat(40),mint='So11111111111111111111111111111111111111112';
const makers=['0x'+'1'.repeat(40),'0x'+'2'.repeat(40),'A'.repeat(43),'B'.repeat(43)];
const clicked=[],routed=[];
w.navigation=new w.EventTarget();
w.next={router:{pathname:'/[chain]/token/[token]',asPath:w.location.pathname,isReady:true,replace(){},async push(path){routed.push(path);w.history.pushState({},'',path);return true}}};
w.chrome={runtime:{id:"test"}};
let shadow;
const attach=w.Element.prototype.attachShadow;
w.Element.prototype.attachShadow=function(opts){
 const root=attach.call(this,opts);
 if(this.id==='gmgnpin-resonance')shadow=root;
 return root;
};
function trade(chain,token,index){
 const a=d.createElement('a');
 a.dataset.sentryComponent='TrackerListItem';
 a.href='/'+chain+'/token/'+token+'?view=chart';
 a.innerHTML='<span>MC:$2K</span>';
 a.__reactFiber$t={memoizedProps:{item:{id:'t'+index,maker:makers[index],chain,side:'buy',amount_usd:21,
   symbol:'SAME',market_cap:2000,base_address:token,timestamp:Date.now()}}};
 a.addEventListener('click',e=>{e.preventDefault();clicked.push(a);w.history.pushState({},'',a.href);});
 d.body.append(a);return a;
}
async function click(link,part,options={},expected=null){
 let cancelled;
 const guard=e=>{cancelled=e.defaultPrevented;e.preventDefault();};
 link.addEventListener('click',guard,{once:true});
 (part?link.querySelector(part):link).dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true,composed:true,...options}));
 await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(cancelled,!!expected,'是否阻止整页导航 '+part);
 if(expected)assert.equal(w.location.pathname,expected);
 assert.equal(clicked.length,0,'共振不再依赖原成交行点击');
}
(async()=>{
 try{
  for(const f of ['config.js','reader.js','token-navigation.js','bridge.js','resonance.js','resonance-settings.js','monitor.js'])run(f);
  vm.runInContext('TrackerBridge',ctx).connect=apply=>apply({enabled:true,theme:'dark',resonance:true,resonanceOptions:{audio:false,windowSec:3600},rules:[
   {id:'custom',src:'custom',on:true,list:makers.join('\n'),row:'none',popup:'none',sound:'none'}]});
  w.localStorage.setItem('chain-multi-select',JSON.stringify({state:{selections:{walletTracking:['sol','bsc']}}}));
  const a=trade('bsc',ca,0),b=trade('bsc',ca,1),s=trade('sol',mint,2),t=trade('sol',mint,3);
  run('pin.js');
  await new Promise(r=>setTimeout(r,900));
  const links=[...shadow.querySelectorAll('button.trade')];
  assert.equal(links.length,2);
  const bsc=links.find(l=>l.getAttribute('aria-label').includes(ca)),sol=links.find(l=>l.getAttribute('aria-label').includes(mint));
  assert.ok(bsc&&sol);
  a.href='/base/token/'+ca;
  b.href='/bsc/token/0x'+'A'.repeat(40)+'/?view=chart';
  for(const part of ['.symbol','.chain','.logo','.mc'])await click(bsc,part,{},'/bsc/token/'+ca);
  assert.equal(w.location.pathname,'/bsc/token/'+ca);
  for(const options of [{metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true}])await click(bsc,null,options,'/bsc/token/'+ca);
  await click(bsc,null,{button:1});
  bsc.addEventListener('click',e=>e.preventDefault(),{capture:true,once:true});
  const n=clicked.length;bsc.click();assert.equal(clicked.length,n);
  s.href='/sol/token/'+mint.replace('So','so');await click(sol,'.symbol',{},'/sol/token/'+mint);
  t.remove();await click(sol,'.symbol',{},'/sol/token/'+mint);
  b.href='/bsc/token/0x'+'c'.repeat(40);await click(bsc,null,{},'/bsc/token/'+ca);
  b.href='https://example.org/bsc/token/'+ca;await click(bsc,null,{},'/bsc/token/'+ca);
  b.removeAttribute('href');await click(bsc,'.symbol',{},'/bsc/token/'+ca);
  b.remove();await click(bsc,null,{},'/bsc/token/'+ca);
  assert.equal(bsc.hasAttribute('href'),false);
  assert.equal(sol.hasAttribute('href'),false);
  assert.ok(routed.length>=2);
  console.log('PASS router navigation from card, no original rows, EVM/SOL, same ticker, recycled rows, modifiers and no default reload');
 }finally{w.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
