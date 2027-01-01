// 模拟两个独立 JS 上下文共享 DOM，使用 manifest 的实际加载顺序。
const { JSDOM } = require('jsdom');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const read = name => fs.readFileSync(name, 'utf8');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
(async function() {
  const source = read('test/harness.html').split('</script>')[0];
  const [body, fixture] = source.split('<script>');
  const dom = new JSDOM(body, {url:'https://gmgn.ai/follow',runScripts:'outside-only'});
  const w = dom.window;
  const {document}=w;
  const page=dom.getInternalVMContext();
  const secret='synthetic-unmatched-remark-712';
  const sol='7xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA1';
  const config={
    enabled:true, volume:0, theme:'dark', v:2,
    rules:[{id:'R',on:true,src:'custom',list:sol+' Alpha\n'+'B'.repeat(40)+' '+secret,
      label:'Test group',notify:true,minUsd:100,row:'tint',sound:'none',popup:'none',pin:false,sides:'buy'}]
  };
  let change,request;
  const notices=[];
  const chrome={
    runtime:{id:'mock',onMessage:{addListener:fn=>request=fn},sendMessage:async m=>m.accountCheckV1?{ok:true}:notices.push(m)},
    storage:{local:{get:(keys,cb)=>{
      const data=structuredClone(keys==null?config:Object.fromEntries([].concat(keys).map(k=>[k,config[k]])));
      return cb?cb(data):Promise.resolve(data);
    },set:v=>Object.assign(config,v)},onChanged:{addListener:fn=>change=fn}}
  };
  const isolated=vm.createContext({document,chrome,window:{addEventListener:w.addEventListener.bind(w)},
    Event:w.Event,Element:w.Element,NodeFilter:w.NodeFilter,location:w.location,localStorage:w.localStorage,
    URLSearchParams,MutationObserver:w.MutationObserver,setTimeout:w.setTimeout.bind(w),
    setInterval:w.setInterval.bind(w),clearTimeout:w.clearTimeout.bind(w),console});
  for(const entry of JSON.parse(read('manifest.json')).content_scripts){
    for(const file of entry.js) vm.runInContext(read(file),entry.world==='MAIN'?page:isolated,{filename:file});
    if(entry.world==='MAIN') vm.runInContext(fixture.slice(0,fixture.indexOf('const settings'))+
      fixture.slice(fixture.indexOf('let n=0;')),page);
  }
  function status(){
    let answer;
    request({type:'status'},{id:'mock'},data=>answer=data);
    return answer;
  }
  try {
    await wait(3000);
    assert.equal(status().total,2);
    assert.equal(status().groups.length,5);
    assert.equal(vm.runInContext('typeof TrackerBridge',page),'undefined');
    assert.ok(!document.documentElement.outerHTML.includes(secret));
    const send=(wallet,sym)=>w.addRow(wallet,'buy',sym,700);
    send(sol.replace('7x','7X'),'OTHER');
    send(sol,'OK');
    await wait(2250);
    assert.equal(notices.length,1);
    assert.equal(notices[0].count,1);
    assert.equal(notices[0].body,'Alpha 买入 OK $700');
    assert.equal(document.querySelectorAll('.gmgnpin-tint').length,1);
    assert.ok(!document.documentElement.outerHTML.includes('Alpha'));
    send(sol,'TO_CANCEL');
    await wait(450);
    config.enabled=false;
    change({enabled:{newValue:false}},'local');
    await wait(1550);
    assert.equal(notices.length,1);
    assert.equal(status().on,false);
    assert.equal(document.querySelectorAll('.gmgnpin-tint').length,0);
    console.log('PASS: contexts, list privacy, SOL case, storage, background message, cancellation');
  } finally {w.close();}
})().catch(e=>{console.error(e);process.exit(1)});
