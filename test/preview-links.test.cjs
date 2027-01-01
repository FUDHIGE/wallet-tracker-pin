'use strict';
const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = name => fs.readFileSync(__dirname+'/../circle/'+name,'utf8');
const source = ['networks.js','token-links.js','chat-links.js','x-preview.js'].map(read);
const publicWeb='https://news.example.com/report';
const toPlain=x=>JSON.parse(JSON.stringify(x));
function fixture() {
  const calls=[],listeners={},slot={dataset:{},childElementCount:0,innerHTML:''};
  const fake={
    URL, queueMicrotask, document:{documentElement:{dataset:{}},addEventListener(k,f){listeners[k]=f},
      querySelectorAll(){return fake.nodes||[]}, querySelector(){return null}},
    window:{addEventListener(){}}, panelActive:true, $:()=>slot,
    esc:s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    validXHandle:s=>typeof s==='string'&&/^[a-z0-9_]{1,15}$/i.test(s), I:()=>'<svg></svg>',
    supportsDiscussion:()=>true,
    api:async(path,payload)=>{calls.push([path,toPlain(payload)]);return fake.result||{url:publicWeb,title:'News',description:'Summary'}},
    IntersectionObserver:class{constructor(cb){this.cb=cb}disconnect(){}observe(target){this.cb([{target,isIntersecting:true}],this)}}
  };
  const ctx=vm.createContext(fake);
  vm.runInContext(source[0],ctx);
  vm.runInContext('const networks=WtpCircleNetworks, tokenNets=networks.all, walletNets=networks.all, validAddress=networks.valid;',ctx);
  for (const script of source.slice(1))vm.runInContext(script,ctx);
  const {message,compose,reset}=vm.runInContext('xPreview',ctx);
  const {links}=vm.runInContext('chatLinks',ctx);
  let seq=0;
  function node(url,kind='web',extra={}){
    return {dataset:{key:'m'+(++seq)+'-0',url,kind,...extra},isConnected:true,closest(){return this},getBoundingClientRect(){return {top:0,bottom:80,height:80}}}
  }
  function click(target) {return listeners.click({target:{closest:()=>({closest:()=>target,matches:a=>a==='.xRetry'})}})}
  return {calls,fake,slot,message,links,compose,reset,node,click};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('Ordinary HTTP stays a readable clickable link and never becomes an X or GMGN preview',async()=>{
 const t=fixture();
 for(const link of ['http://news.example.com/a','http://x.com/Example/status/123','http://twitter.com/a','http://gmgn.ai/bsc/token/0x'+'1'.repeat(40)]){
   const p=t.message('看下 '+link,101);
   assert.equal(p.cards,''); assert.ok(p.html.includes('href="'+link+'"'));assert.ok(p.html.includes('noopener noreferrer'));
   assert.equal(t.links(link)[0].kind,'plain');
   t.compose({value:link});assert.equal(t.slot.innerHTML,'');
 }
 await tick();assert.equal(t.calls.length,0);
});
test('Mixed links preserve plaintext links while offering only the one eligible card',()=>{
 const t=fixture(), p=t.message('http://news.example.com/a '+publicWeb+' https://news.example.com/search?q=test',102);
 assert.ok(p.html.includes('http://news.example.com/a')); assert.ok(p.html.includes('?q=test'));
 assert.equal((p.cards.match(/data-kind="web"/g)||[]).length,1);assert.doesNotMatch(p.cards,/q=test|http:\/\//);
});
test('No public web preview for queries, fragments, non-default ports, nested targets or malformed encoded paths',async()=>{
 const t=fixture();
 for (const path of ['?code=test','#test','?to=http%3A%2F%2Fexample.com','/http://example.com','/https%3a%2f%2fexample.com','/http%253A%252F%252Fexample.com','/%3Faccess=test','/%23foo','/%ZZ']){
   const link=publicWeb+path;
   assert.equal(t.message(link,103).cards,'',link);
   await t.click(t.node(link));
 }
 for(const link of ['http://news.example.com','https://news.example.com:8443','https://news.example.com/?','https://news.example.com/#','https://me:test@news.example.com/','https://example.local','https://127.0.0.1','https://news.example.com/'+'a'.repeat(2048)])
    await t.click(t.node(link));
 assert.equal(t.calls.length,0);
});
test('Eligible public websites are not fetched from drafts, message renders or automatic observers',async()=>{
 const t=fixture(),d={value:publicWeb};
 t.compose(d);assert.match(t.slot.innerHTML,/webPost/);
 const row=t.message(publicWeb,104);
 assert.match(row.cards,/加载预览/);assert.doesNotMatch(row.cards,/data-auto/);
 t.fake.nodes=[t.node(publicWeb,'web',{auto:'x'})];
 t.message('https://x.com/Example/status/123',105);
 await tick(); assert.equal(t.calls.length,0);
});
test('One click loads a public HTTPS page, keeps only inline raster data and escapes its text',async()=>{
 const t=fixture();
 t.fake.result={url:'https://news.example.com/final?tag=test',title:'<Title>',description:'Today',icon:'http://news.example.com/icon.png',image:'data:image/png;base64,iVBORw=='};
 await t.click(t.node(publicWeb));
 assert.deepEqual(t.calls,[['/api/web-preview',{url:publicWeb}]]);
 const live=t.message(publicWeb,1);
 assert.match(live.cards,/&lt;Title&gt;/);assert.doesNotMatch(live.cards,/tag=test|icon\.png/);assert.match(live.cards,/data:image\/png/);
 await t.click(t.node(publicWeb));
 assert.equal(t.calls.length,1);
 t.reset();await t.click(t.node(publicWeb));assert.equal(t.calls.length,2);
});
test('No HTTPS-to-HTTP result and no remote or SVG website media rendered',async()=>{
 for(const url of ['http://news.example.com/final','https://news.example.com:8543/final','https://127.0.0.1/','https://news.example.com/final']){
   const t=fixture();
   t.fake.result={url,title:'Sample title',description:'sample',icon:'data:image/svg+xml;base64,QUFC',image:'https://img.example.com/image.png'};
   await t.click(t.node(publicWeb));
   const p=t.message(publicWeb,1);
   assert.doesNotMatch(p.cards,/<img|img.example.com|image\/svg/);
   if(url==='https://news.example.com/final')assert.match(p.cards,/Sample title/);
   else assert.match(p.cards,/无法预览/);
 }
});
test('X drafts and shared links carrying parameters are manual, only handle or ID goes to the service',async()=>{
 const t=fixture();
 t.compose({value:'https://x.com/Example/status/123'});
 assert.doesNotMatch(t.slot.innerHTML,/data-auto/);
 for(const link of ['https://x.com/Example/status/123?share=test','https://twitter.com/Example#test']){
   const {cards}=t.message(link,1);assert.doesNotMatch(cards,/data-auto|test/);
 }
 assert.equal(t.calls.length,0);
 await t.click(t.node('https://x.com/Example/status/123','post',{xId:'123',handle:'Example'}));
 await t.click(t.node('https://x.com/Example','profile',{handle:'Example'}));
 assert.deepEqual(t.calls,[['/api/post-preview',{id:'123'}],['/api/profile-preview',{handle:'Example'}]]);
});
test('Only sent, visible, clean X references auto-load, and the media allowlist excludes HTTP',async()=>{
 const t=fixture(),link='https://x.com/Example/status/123';
 t.fake.result={id:'123',handle:'Example',name:'Demo',avatar:'http://pbs.twimg.com/profile_images/123/p.png',text:'正文',photos:[{url:'http://pbs.twimg.com/media/a.jpg'},{url:'https://pbs.twimg.com/media/b.jpg'},{url:'https://news.example.com/private.png'}]};
 t.fake.nodes=[t.node(link,'post',{xId:'123',handle:'Example',auto:'x'})];
 assert.match(t.message(link,1).cards,/data-auto="x"/);
 await tick();assert.deepEqual(t.calls,[['/api/post-preview',{id:'123'}]]);
 const row=t.message(link,1);assert.match(row.cards,/正文/);assert.match(row.cards,/media\/b.jpg/);assert.doesNotMatch(row.cards,/http:\/\/|private.png|media\/a.jpg/);
});
test('No non-HTTPS X or malformed X identifier can be submitted via the load button',async()=>{
 const t=fixture();
 await t.click(t.node('http://x.com/Example','profile',{handle:'Example'}));
 await t.click(t.node('https://x.com/Example','profile',{handle:'Example?tag=test'}));
 await t.click(t.node('https://x.com/Example/status/123','post',{xId:'123?tag=test',handle:'Example'}));
 assert.equal(t.calls.length,0);
});
test('HTTPS token and wallet cards keep their network routes and only extract the contract',()=>{
 const t=fixture(),ca='0x'+'1'.repeat(40);
 for(const [path,kind] of [['token','token'],['address','wallet']]){
   const link='https://gmgn.ai/bsc/'+path+'/'+ca+'?chain=bsc';
   const [r]=t.links(link);assert.equal(r.kind,kind);assert.equal(r.chain,'BSC');assert.equal(r.address,ca);
   assert.equal(t.message(link,1).cards,'');
 }
});
test('Group CSP permits local assets, inline rasters and secure image sources only, API stays scoped',()=>{
 const html=read('index.html');
 assert.ok(html.includes("connect-src https://inn.gmgnclan.org; img-src 'self' data: https:;"));
 assert.ok(html.includes('name="referrer" content="no-referrer"'));
});
