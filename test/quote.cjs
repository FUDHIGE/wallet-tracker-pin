// 模拟监控卡片上实际显示的底池币种标签。使用虚构的地址、分组与成交。
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const maker='0x'+'e'.repeat(40), token='0x'+'c'.repeat(40);
const dom=new JSDOM('<div id="__next"></div><span data-testid="quote-token-tag">OUTSIDE</span>',{
  url:'https://gmgn.ai/bsc/token/'+token,runScripts:'outside-only',pretendToBeVisual:true
});
const w=dom.window,d=w.document,ctx=dom.getInternalVMContext();
const run=f=>vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const draws=[];
w.HTMLCanvasElement.prototype.getContext=()=>({drawImage:img=>draws.push(img)});
let n=0;
function trade(label){
  const row=d.createElement('a');
  row.dataset.sentryComponent='TrackerListItem';
  row.href='/bsc/token/'+token;
  row.innerHTML='<span data-testid="follow-tracking-row-symbol">福咩咩</span><span>1m</span><span>MC:$3.6K</span>';
  const item={id:'trade'+(++n),chain:'bsc',maker,side:'buy',timestamp:Date.now(),amount_usd:210.71,
    base_address:token,symbol:'福咩咩',liquidity:32000,quote_token:{symbol:'FAKE'}};
  row.__reactFiber$t={memoizedProps:{item}};
  d.body.prepend(row);
  if(label) addTag(row,label);
  return row;
}
function addTag(row,label){
  const tag=d.createElement('span');
  tag.dataset.testid='quote-token-tag';
  tag.innerHTML='<span><img alt="福咩咩" src="/quote-logo"></span><span></span>';
  tag.lastChild.textContent=label;
  row.insertBefore(tag,row.lastChild);
  return tag;
}
const top=()=>d.querySelector('#gmgnpin-top');
const badge=()=>top().querySelector('.gp-pool');
const cap=()=>top().querySelector('.gp-mc')?.textContent;
(async()=>{
  try{
    run('config.js');run('resonance.js');run('reader.js');run('bridge.js');
    vm.runInContext('TrackerBridge',ctx).connect=apply=>apply({theme:'dark',enabled:true,rules:[
      {id:'r',src:'custom',list:maker,on:true,sides:'both',color:'#ffc000',pinSec:20,popup:'bar',row:'none',sound:'none'}]});
    run('pin.js');
    trade();
    await wait(2800);
    const first=trade('FXION');
    const longSymbol='太空猫🚀'.repeat(18);
    first.__reactFiber$t.memoizedProps.item.symbol=longSymbol;
    const img=first.querySelector('img');
    Object.defineProperties(img,{complete:{get:()=>true},naturalWidth:{get:()=>32}});
    await wait(480);
    assert.equal(badge().textContent,'FXION');
    assert.equal(top().querySelector('.gp-usd').textContent,'$211');
    assert.equal(top().querySelector('.gp-sym').textContent,longSymbol);
    assert.equal(top().querySelector('.gp-sym').title,longSymbol);
    assert.ok(badge().querySelector('canvas'));
    assert.equal(top().querySelector('.gp-logo canvas,img'),null);
    assert.deepEqual(draws,[img]);
    assert.doesNotMatch(top().textContent,/32000|OUTSIDE|FAKE/);
    assert.equal(cap(),'$3.6K');
    const latest=trade();
    latest.lastChild.textContent='FDV:$21M';
    await wait(400);
    assert.equal(badge(),null);
    assert.doesNotMatch(top().textContent,/FXION|—|底池/);
    assert.equal(cap(),undefined);
    latest.lastChild.innerHTML='<span>市值：</span> <span>$</span><span>8.1</span><span>万</span>';
    const late=addTag(latest,'QQQB');
    await wait(420);
    assert.equal(badge().textContent,'QQQB');
    assert.equal(cap(),'$8.1万');
    assert.equal(badge().nextElementSibling.className,'gp-mc');
    assert.equal(top().querySelector('.gp-usd').textContent,'$421');
    late.hidden=true; latest.append(' ');
    await wait(400);
    assert.equal(badge(),null);
    late.hidden=false;
    late.lastChild.textContent='<b>FXION</b>';
    await wait(380);
    assert.equal(badge().textContent,'<b>FXION</b>');
    assert.equal(badge().querySelector('b'),null);
    latest.__reactFiber$t.memoizedProps.item={...latest.__reactFiber$t.memoizedProps.item,id:'reused',maker:'0x'+'a'.repeat(40)};
    late.lastChild.textContent='DIFFERENT';
    latest.lastChild.textContent='MC:$7M';
    await wait(380);
    assert.equal(badge().textContent,'<b>FXION</b>');
    assert.equal(top().querySelectorAll('.gp-line').length,1);
    assert.equal(cap(),'$8.1万');
    // 三个同名 BSC 合约。即使成交没有提供 CA 或复用了成交 ID，也不能串标签或合并金额。
    const different=trade();
    const labeled=trade('FXION');
    different.lastChild.innerHTML='<span hidden>MC:$111K</span><span>FDV:$45M</span>';
    different.__reactFiber$t.memoizedProps.item.market_cap=35000;
    labeled.lastChild.textContent='MC:$234K';
    different.href='/bsc/token/0x'+'b'.repeat(40);
    labeled.href='/bsc/token/0x'+'d'.repeat(40);
    for(const [r,usd] of [[different,10],[labeled,30]]) {
      const item=r.__reactFiber$t.memoizedProps.item;
      delete item.base_address;
      item.amount_usd=usd;
      item.id='shared';
    }
    await wait(450);
    const alerts=()=>[...top().querySelectorAll('.gp-line')].map(l=>[
       l.querySelector('.gp-usd').textContent,l.querySelector('.gp-pool')?.textContent||'']).sort();
    assert.deepEqual(alerts(),[['$10',''],['$30','FXION'],['$421','<b>FXION</b>']]);
    const caps=()=>Object.fromEntries([...top().querySelectorAll('.gp-line')].map(l=>[
      l.querySelector('.gp-usd').textContent,l.querySelector('.gp-mc')?.textContent]));
    assert.deepEqual(caps(),{'$10':'$35K','$30':'$234K','$421':'$8.1万'});
    const again=trade('FXION');
    again.href='/bsc/token/0x'+'D'.repeat(40);
    again.__reactFiber$t.memoizedProps.item.amount_usd=15;
    await wait(420);
    assert.deepEqual(alerts(),[['$10',''],['$421','<b>FXION</b>'],['$45','FXION']]);
    assert.equal(caps()['$45'],'$3.6K');
    again.lastChild.textContent='FDV:$9M';
    const changed = again.__reactFiber$t.memoizedProps.item;
    changed.base_token={address:token,market_cap:999999};
    await wait(410);
    assert.equal(caps()['$45'],undefined);
    changed.base_token={address:'0x'+'d'.repeat(40),market_cap:'1030000'};
    again.append(' ');
    await wait(420);
    assert.equal(caps()['$45'],'$1.03M');
    console.log('PASS: MC, split labels, missing MC, late updates, per-contract caps, latest trade and reused rows');
    for (const usd of [18,24]) {
      const unknown=trade();
      unknown.removeAttribute('href');
      delete unknown.__reactFiber$t.memoizedProps.item.base_address;
      unknown.__reactFiber$t.memoizedProps.item.amount_usd=usd;
    }
    await wait(450);
    assert.deepEqual(alerts(),[['$18',''],['$24',''],['$45','FXION']]);
    console.log('PASS: separate same-symbol contracts, link fallback, shared ID, EVM case, missing CA');
    console.log('PASS: FXION badge, icon isolation, omitted badge, merged trade, late QQQB, hidden tag, safe text, recycled card');
  }finally{w.close();}
})().catch(e=>{console.error(e);process.exit(1)});
