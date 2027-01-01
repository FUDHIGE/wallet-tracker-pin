const fs=require('node:fs'),assert=require('assert').strict,vm=require('vm');
const session={},local={enabled:true,callCfg:{on:true,wallet:'0x'+'a'.repeat(40)}};
const area=store=>({get:async()=>structuredClone(store),set:async x=>Object.assign(store,structuredClone(x)),remove:async key=>delete store[key]});
let handler,posted;
const host={CallPump:{scope:async()=>''},chrome:{storage:{local:area(local),session:area(session)},runtime:{id:'test',getURL:f=>'chrome-extension://test/'+f,onMessage:{addListener:f=>{handler=f}}},alarms:{onAlarm:{addListener(){}}},permissions:{onRemoved:{addListener(){}}}},TextEncoder,TextDecoder,URL,AbortController,setTimeout,clearTimeout,fetch:async(url,q)=>{posted=JSON.parse(q.body).messages;return {ok:true,json:async()=>({choices:[{message:{content:'test'}}]})}}};
const run=script=>vm.runInNewContext(script,host);
run(fs.readFileSync('callout-ai.js','utf8')+'\nthis.CallAI=CallAI;');
run(fs.readFileSync('callout-net.js','utf8'));
run(fs.readFileSync('callout-worker.js','utf8'));
const gm={id:'test',origin:'https://gmgn.ai',frameId:0,tab:{id:8}},side={id:'test',url:'chrome-extension://test/popup.html?side=1',documentId:'t'};
const send=(m,s)=>new Promise((resolve,reject)=>{if(!handler({callModule:1,...m},s,r=>r.ok?resolve(r.data):reject(Error(r.message))))reject('not handled')});
(async()=>{
 const wallet=local.callCfg.wallet,ca='0x'+'1'.repeat(40),tx={wallet,ca,op:'trade',maker:wallet,chain:'bsc',side:'buy',usd:47,symbol:'MOON',id:'t1',ts:Date.now()/1000-45,silent:true};
 const logo='https://img.gmgn.ai/token.png';
 await send(tx,gm);
 await send({...tx,logo},gm);
 const key='callBook.'+wallet;
 assert.equal(session[key].length,1);assert.equal(session[key][0].count,1);assert.equal(session[key][0].logo,logo);
 await send({op:'pick',chain:'bsc',wallet,ca:'0x'+'2'.repeat(40),symbol:'TIDE',logo},side)
 assert.equal(session[key][0].logo,logo)
 await send({op:'pick',chain:'bsc',wallet,ca:'0x'+'3'.repeat(40),symbol:'BAD',logo:'https://gmgn.ai.example.org/icon.jpg'},side);
 assert.equal(session[key][0].logo,undefined);
 await send({...tx,chain:'xlayer'},gm);
 assert.equal(session[key].filter(row=>row.ca===ca).length,2);
 assert.equal(host.CallNet.storageKey(wallet,ca,'bsc'),wallet+'.'+ca);
 assert.notEqual(host.CallNet.storageKey(wallet,ca,'xlayer'),host.CallNet.storageKey(wallet,ca,'bsc'));
 await assert.rejects(send({op:'pick',ca,wallet,symbol:'BAD'},side),/网络/);
 const preset=(await send({op:'aiStatus'},side)).defaultStyle;
 assert(preset.includes('meme'));
 local.callAiBox={id:'local'};session.callAiOpen={id:'local',until:Date.now()+10000,data:{model:'example',base:'https://local.invalid',prompt:'',key:'fixture'}};
 const translate=()=>send({op:'translate',chain:'bsc',text:'小仓试试',ca,wallet,request:'test'},side)
 await translate();assert(posted[0].content.includes(preset))
 session.callAiOpen.data.prompt='Use the custom style'
 await translate();assert(posted[0].content.includes('Use the custom style'));assert(!posted[0].content.includes(preset))
 console.log('OK · prompt and custom preference, GMGN and PVE logos, late arrivals, no double counting');
})()
