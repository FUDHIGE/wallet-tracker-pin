const {JSDOM} = require('jsdom');
const assert=require('node:assert/strict');
(async()=>{
const dom=await JSDOM.fromFile('test/harness.html',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,beforeParse(w){
 w.structuredClone=structuredClone;
 Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent}});
}});
const {window:w}=dom;
await new Promise(r=>w.addEventListener('load',r));
const result=await w.result;
assert(Object.keys(result.checks).length===9&&Object.values(result.checks).every(Boolean));
assert.ok(w.document.querySelector('#gmgnpin-top .gp-pool'));
assert.equal(w.document.querySelector('#gmgnpin-side .gp-pool').textContent,'TENCENTB');
const byToken=Object.fromEntries([...w.document.querySelectorAll('.gp-line')].map(line=>[
  line.querySelector('.gp-sym').textContent,line.querySelector('.gp-chain').textContent
]));
assert.deepEqual(byToken,{PEPE:'BSC',BONK:'SOL',MOON:'RBH',WHALE:'BASE',DUMP:'ETH'});
assert.equal(w.document.querySelector('.gp-line.multi .gp-remark').textContent,'老王、鲸鱼B');
for(const line of w.document.querySelectorAll('.gp-line')){
  const remark=line.querySelector('.gp-remark');
  assert.ok(remark.textContent && !/买入|卖出|建仓|清仓/.test(remark.textContent));
  assert.ok(remark.title.includes(remark.textContent.split('、')[0]));
  const classes = el => [...el.children].map(c=>c.className);
  assert.deepEqual(classes(line),['gp-meta','gp-who']);
  const symbol=line.querySelector('.gp-sym').textContent;
  const hasPool=['PEPE','MOON','DUMP'].includes(symbol);
  const mc=({PEPE:'$3.6K',BONK:'$21.5M',DUMP:'$12.3K',WHALE:'$1.2B'})[symbol];
  assert.deepEqual(classes(line.firstElementChild),['gp-token','gp-details']);
  assert.deepEqual(classes(line.querySelector('.gp-token')),['gp-chain','gp-logo','gp-sym']);
  assert.deepEqual(classes(line.querySelector('.gp-details')),[...(hasPool?['gp-pool']:[]),...(mc?['gp-mc']:[])]);
  assert.equal(line.querySelector('.gp-sym').title,symbol);
  assert.equal(line.querySelector('.gp-mc')?.textContent,mc);
  assert.deepEqual(classes(line.lastElementChild),['gp-remark',...(symbol==='PEPE'?['gp-chip']:[]),'gp-act','gp-usd']);
  const sell=symbol==='DUMP';
  assert.ok(line.classList.contains(sell?'sell':'buy'));
  assert.equal(line.querySelector('.gp-act').textContent,sell?'卖出':'买入');
  if(sell) assert.match(line.title,/清仓/);
  if(symbol==='WHALE') assert.match(line.title,/建仓/);
}
console.log('PASS: both popup positions, separate highlighted remarks, chain labels',byToken);
w.document.querySelector('body > button').click();
await new Promise(r=>setTimeout(r,2000));
const final=JSON.parse(w.document.querySelector('#log').textContent);
console.log(final.checks);
assert.equal(Object.keys(final.checks).length,11);
assert(Object.values(final.checks).every(Boolean));
w.close();

})().catch(e=>{console.error(e);process.exit(1)});
