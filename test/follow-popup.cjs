const assert = require('node:assert/strict'),fs = require('node:fs'),vm = require('node:vm');
const { JSDOM } = require('jsdom');
const read = file => fs.readFileSync(file, 'utf8');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
(async()=>{
  const dom = new JSDOM(read('popup.html'), {runScripts:'outside-only'});
  const w = dom.window;
  if(process.env.WTP_TEST_PLATFORM)Object.defineProperty(w.navigator,'userAgentData',{value:{platform:process.env.WTP_TEST_PLATFORM}});
  try {
    let reread=0;
    const cfg={enabled:true,resonance:true,rules:[],theme:'dark',volume:0.5};
    const reply=()=>({on:true,rows:1,total:reread?291:0,scanOk:true,chains:['sol','evm'],selected:['sol'],counts:{},groups:[],diag:{followPage:true,solWaiting:!reread,primary:'sol',solSource:reread?'counter':'',solCounters:1,walletCount:291,build:JSON.parse(read('manifest.json')).version,walletCounts:{sol:reread?291:0,evm:333}}});
    w.chrome = {extension:{inIncognitoContext:false},
      windows:{getCurrent:fn=>fn({id:1})}, runtime:{getManifest:()=>JSON.parse(read('manifest.json'))},
      storage:{local:{get:(k,cb)=>queueMicrotask(()=>cb(k ? {[k]:cfg[k]} : cfg)),
        set:data=>Object.assign(cfg,data)},onChanged:{addListener(){}}},
      tabs:{query:(q,cb)=>cb([{id:1}]),sendMessage:(id,msg,cb)=>{if(msg.reread)reread++;cb(reply())}}
    };
    w.matchMedia = () => ({matches:false, addEventListener(){}});
    w.__gmgnSounds = {list:[]};
    for (const file of ['config.js','popup.js']) vm.runInContext(read(file),dom.getInternalVMContext());
    await wait(50);
    assert.equal(reread,0);
    assert.ok(w.document.querySelector('#stx').textContent.includes('未读到 SOL 成员'));
    w.document.querySelector('#solReread').click();await wait(610);
    assert.equal(reread,1);assert.ok(!w.document.querySelector('#solReread'));
    assert.ok(w.document.querySelector('#diag').textContent.includes('钱包计数对应的成员表'));
    assert.ok(w.document.querySelector('#stx').textContent.includes('已读 SOL 291'));
    console.log('PASS 重读名单 button, status and diagnostics');
  } finally{w.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
