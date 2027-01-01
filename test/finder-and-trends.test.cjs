'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')
function scripts(files,context={}) {
  for (const name of files) runInNewContext(readFileSync(join(__dirname,'..',name),'utf8'), context, {filename:name})
  return context
}
const {MnTraceCross: finder} = scripts(['chain/evm-networks.js','chain/trace-cross.js'])
const hex = n => '0x'+String(n).repeat(40)
const row = (n, profit, cost=100) => ({address:hex(n),profit,cost,multiple:1+profit/cost})
const snapshot = {tokens:[
  {status:'ok',k:'bsc',ca:hex(1),rows:[row(4,320),row(5,600),row(6,100),row(7,0)]},
  {status:'ok',k:'xlayer',ca:hex(1),rows:[row(4,200),row(5,120),row(6,-30),row(7,100)]},
  {status:'ok',k:'bsc',ca:hex(2),rows:[row(4,10),{...row(5,12),botTagged:true}]}
]}
test('Finder counts network and contract pairs, excludes tagged bots and applies thresholds per token',()=>{
  const found=finder.compute(snapshot,{minHits:2,profit:200,multiple:3})
  assert.equal(found.length,1)
  const pick=found[0]
  assert.equal(pick.address,hex(4))
  assert.equal(pick.count,2)
  assert.equal(pick.total,3)
  assert.equal(pick.profit,520)
  assert.equal(pick.multiple,3.6)
  assert.equal(finder.compute(snapshot,{minHits:2,profit:201}).length,0)
  assert.equal(finder.compute(snapshot,{minHits:3})[0].count,3)
})
test('Unreported profits do not count toward the minimum, even with no monetary threshold',()=>{
  const partial={tokens:[snapshot.tokens[0],{...snapshot.tokens[1],status:'error',rows:[]}]}
  assert.equal(finder.compute(partial).length,0)
  assert.equal(finder.compute(snapshot,{minHits:2}).length,1)
})
test('Trends requests omit credentials and a timestamp is rounded to a minute',async()=>{
  let request
  const {HotData}=scripts(['hot/data.js'],{
    AbortController,clearTimeout,setTimeout,
    fetch:async(url,opts)=>{request={url,opts};return {ok:false,status:503}}
  })
  await assert.rejects(HotData.get(182000),e=>e.status===503)
  assert.equal(request.url,'https://inn.gmgnclan.org/hot/v1/boards?at=180000')
  assert.equal(request.opts.credentials,'omit')
  assert.equal(request.opts.redirect,'error')
  assert.equal(request.opts.referrerPolicy,'no-referrer')
  assert.deepEqual(Object.keys(request.opts.headers),['X-MN-Board'])
})
test('Short trend boards require a matching source and item count',()=>{
  const {HotData}=scripts(['hot/data.js'])
  const board={parser:'mn-wb-list-v2',n:12,items:Array.from({length:12})}
  assert.equal(HotData.validSize('weibo',board),true)
  assert.equal(HotData.validSize('hot',board),false)
  assert.equal(HotData.validSize('weibo',{...board,n:13}),false)
})
