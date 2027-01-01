// Standalone offline calculations. All public timestamps in the result use UTC seconds.
(function(host){
'use strict';
const sec=n=>Math.trunc(Number(n)>1e11?Number(n)/1000:Number(n));
const lower=x=>typeof x==='string'?x.toLowerCase():'';
const total=(rows,f)=>rows.reduce((a,b)=>a+f(b),0);
const close=(a,b)=>Math.abs(a-b)<=1e-8*Math.max(Math.abs(a),Math.abs(b),1e-15);
const finite=x=>x!=null&&x!==''&&Number.isFinite(Number(x));
const evm=host.MnEvmNetworks;
const aliases=new Map([['bsc','bsc'],['56','bsc'],['xlayer','xlayer'],['x-layer','xlayer'],
 ['x_layer','xlayer'],['x layer','xlayer'],['196','xlayer'],['ink','ink'],['57073','ink']]);
// Responses can identify the asset at the top level or inside token.
// Every explicit identity must match, even if a second field is correct.
function matchesAsset(row,chain,ca){
 if(!row||typeof row!=='object')return false;
 for(const value of [row.chain,row.chain_id,row.chainId,row.token?.chain,row.token?.chain_id,row.token?.chainId]){
  if(value!=null&&value!==''&&(evm?evm.normalize(value):aliases.get(String(value).trim().toLowerCase()))!==chain)return false;
 }
 return !ca||[row.token?.address,row.token?.token_address,row.token_address].every(a=>a==null||a===''||lower(a)===ca);
}
function candles(input,start,end) {
 const lo=sec(start),hi=sec(end), slots=new Map, conflicts=new Set;
 const observed=new Set, invalid=new Set, highs=new Map;
 for(const b of input||[]){
  const t=sec(b.time),p=Number(b.close),h=Number(b.high);
  if(t<lo-4200||t+300>hi||!Number.isInteger(t)||t%300)continue;
  observed.add(t);
  if(!Number.isFinite(p)||p<=0){invalid.add(t);conflicts.add(t);continue}
  if((slots.has(t)&&slots.get(t)!==p)||(h>0&&highs.has(t)&&highs.get(t)!==h)){
   conflicts.add(t);continue;
  }
  if(h>0)highs.set(t,h);
  slots.set(t,p);
 }
 for(const t of conflicts)slots.delete(t);
 // A missing slot, a conflicting quote and a corrupt close are distinct.
 // Count only internal gaps between returned timestamps. The earliest
 // observation can legitimately be a newly listed token's first candle.
 // Earlier data is only a warm-up for the signal, never part of PnL.
 let gaps=0,warmupGaps=0,warmupConflicts=0,invalidCount=0,prevSlot;
 for(const t of [...observed].sort((a,b)=>a-b)){
  if(prevSlot!==undefined&&t>prevSlot+300){
   const missing=(t-prevSlot)/300-1;
   const before=Math.max(0,Math.ceil((Math.min(t,lo)-prevSlot)/300)-1);
   warmupGaps+=before;gaps+=missing-before;
  }
  if(t<lo&&conflicts.has(t))warmupConflicts++;
  if(t>=lo&&invalid.has(t))invalidCount++;
  prevSlot=t;
 }
 const times=[...slots.keys()].sort((a,b)=>a-b);
 const pulses=[],closes=[];let prev=-Infinity;
 for(const t of times){
   if(t>=lo)closes.push(slots.get(t));
   const at=t+300;
   if(at<lo||at>=hi||!slots.has(t-300))continue;
   const base=[];for(let d=2;d<=13;d++)if(slots.has(t-d*300))base.push(slots.get(t-d*300));
   if(base.length!==12)continue;
   base.sort((a,b)=>a-b);
   const threshold=(base[5]+base[6])*.75;
   if(Math.min(slots.get(t-300),slots.get(t))<threshold)continue;
   if(prev!==at-300)pulses.push(at);prev=at;
 }
 closes.sort((a,b)=>a-b);
 const q=v=>closes.length?closes[Math.floor((closes.length-1)*v)]:null;
 return {signals:pulses,p20:q(.20),p80:q(.80),count:closes.length,
  conflicts:conflicts.size-warmupConflicts,invalid:invalidCount,gaps,warmupGaps,warmupConflicts};
}
function analyze({activities,complete,wallet,token,chain='bsc',leader,from,to,bars=[],intervals}){
 const lo=sec(from),hi=sec(to),w=lower(wallet),ca=lower(token);
 const bad=status=>({status,ok:false,holdSec:null,ambushSec:null,confirmSec:null,mainSec:null});
 if(complete!==true)return bad('more_pages');
 if(!Array.isArray(activities)||!w||!ca||!(hi>lo)||!(evm?evm.has(chain):['bsc','xlayer','ink'].includes(chain)))return bad('invalid_input');
 if(leader&&!matchesAsset(leader,chain,ca))return bad('identity');
 if(leader&&['transfer_in_count','transfer_out_count','history_transfer_in_amount','history_transfer_out_amount','current_transfer_in_amount','current_transfer_out_amount'].some(k=>+leader[k]>0))return bad('transfer');
 if(leader&&(leader.transfer_in===true||leader.transfer_out===true))return bad('transfer');
 const events=new Map(),seen=new Set;
 let buyN=0,sellN=0,buyUsd=0,sellUsd=0;
 for(const x of activities){
   if(!matchesAsset(x,chain,ca)||lower(x.wallet??x.wallet_address)!==w||
      (x.wallet_address&&lower(x.wallet_address)!==w)||lower(x.token?.address??x.token_address)!==ca)return bad('identity');
   const t=sec(x.timestamp),kind=x.event_type??x.type,q=Number(x.token_amount),v=Number(x.cost_usd);
   if(!Number.isSafeInteger(t)||t<=0)return bad('invalid_time');
   if(kind!=='buy'&&kind!=='sell')return bad('nontrade');
   if(!Number.isFinite(q+v)||!(q>0&&v>0)||!x.tx_hash)return bad('invalid_value');
   const key=[t,kind,q,v,x.tx_hash].join('|');
   if(seen.has(key))return bad('possible_duplicate');
   seen.add(key);
   if(kind==='buy'){buyN++;buyUsd+=v}else{sellN++;sellUsd+=v}
   if(t>=hi)continue;
   let row=events.get(t);
   if(!row){row={t,kind,q:0,v:0,paid:0};events.set(t,row)}
   if(row.kind!==kind)return bad('mixed_second');
   row.q+=q;row.v+=v;
   if(kind==='sell'&&t>=lo){
    if(!finite(x.buy_cost_usd)||+x.buy_cost_usd<=0)return bad('missing_cost');
    row.paid+=Number(x.buy_cost_usd);
   }
 }
 if(leader&&[['history_bought_cost',buyUsd],['history_sold_income',sellUsd]].some(([k,v])=>finite(leader[k])&&Math.abs(v-Number(leader[k]))>Math.max(0.02,v*1e-5)))return bad('not_reconciled');
 const series=intervals||candles(bars,lo,hi);
 const list=Array.from(events.values()).sort((a,b)=>a.t-b.t);
 const lots=[],pieces=[],snapshots=[];
 let i=0,first=0,round=0,roundCost=0,roundQty=0,soldInRound=0,roundStart=null;
 const sales=[];
 const seal=at=>{
   let gross=0,main=null,qty=0;
   for(let j=first;j<lots.length;j++){gross+=lots[j].left*lots[j].unit;qty+=lots[j].left}
   if(gross<=0)return;
   let sum=0;
   for(let j=first;j<lots.length;j++){sum+=lots[j].left*lots[j].unit;if(sum*2>=gross){main=lots[j].t;break}}
   if(main!==null)snapshots.push({at,main,gross,round,qty});
 };
 for(const r of list){
   while(i<series.signals.length&&series.signals[i]<=r.t)seal(series.signals[i++]);
   if(r.kind==='buy'){
     if(first===lots.length){round++;roundQty=0;roundCost=0;soldInRound=0;roundStart=r.t}
     lots.push({left:r.q,unit:r.v/r.q,t:r.t});roundQty+=r.q;roundCost+=r.v;
     continue;
   }
   let q=r.q,consumed=0;
   while(q>0&&first<lots.length){
     const lot=lots[first],qty=Math.min(q,lot.left),cost=lot.unit*qty;
     if(r.t>=lo)pieces.push({in:lot.t,out:r.t,cost,qty,round});
     consumed+=qty;
     q-=qty;lot.left-=qty;
     if(lot.left<=1e-8*qty)first++;
   }
   if(!close(consumed,r.q))return bad('shortfall');
   soldInRound+=r.q;
   if(r.t>=lo)sales.push({...r,round,start:roundStart,ratio:Math.min(1,soldInRound/roundQty),entry:roundCost/roundQty});
 }
 if(!pieces.length)return bad('no_sales');
 const soldCost=total(pieces,p=>p.cost),den=total(sales,s=>s.paid),income=total(sales,s=>s.v),sold=total(sales,s=>s.q);
 if(!(den>0&&soldCost>0&&sold>0))return bad('missing_cost');
 const holdSec=total(pieces,p=>p.cost*(p.out-p.in))/soldCost;
 const hit=snapshots.find(s=>pieces.some(p=>p.round===s.round&&p.in<s.at&&p.out>=s.at));
 const blocks=new Map;
 for(const r of sales){
   if(!blocks.has(r.round))blocks.set(r.round,{round:r.round,start:r.start,proceeds:0,qty:0,cost:0,entryCost:0,duration:0});
   const b=blocks.get(r.round);b.proceeds+=r.v;b.qty+=r.q;b.cost+=r.paid;b.ratio=r.ratio;b.end=r.t;
 }
 for(const p of pieces){const b=blocks.get(p.round);b.entryCost+=p.cost;b.duration+=p.cost*(p.out-p.in)}
 const rounds=[...blocks.values()].map(b=>({...b,entry:b.entryCost/b.qty,exit:b.proceeds/b.qty,holdSec:b.duration/b.entryCost,multiple:b.proceeds/b.cost}));
 const signalRound=hit?rounds.find(b=>b.round===hit.round):null;
 const matched=hit?pieces.filter(p=>p.round===hit.round&&p.in<hit.at&&p.out>=hit.at):[];
 const timedSale=hit?sales.filter(s=>s.round===hit.round&&s.t>=hit.at):[];
 // Isolate only lots that were actually in hand when the signal was confirmed.
 const exitByTime=new Map(timedSale.map(t=>[t.t,t.v/t.q]));
 const qty=total(matched,p=>p.qty),cost=total(matched,p=>p.cost);
 const proceeds=total(matched,p=>p.qty*exitByTime.get(p.out));
 const marked=hit?{qty,cost,proceeds,profit:proceeds-cost,multiple:proceeds/cost,entry:cost/qty,exit:proceeds/qty,
   holdSec:total(matched,p=>p.cost*(p.out-p.in))/cost,
   sold:Math.min(1,cost/hit.gross),soldRatio:Math.min(1,qty/hit.qty)}:null;
 return {status:'ok',ok:true,holdSec,soldCost,cost:den,profit:income-den,proceeds:income,multiple:income/den,buyN,sellN,
   entry:soldCost/sold,exit:income/sold,rounds,signalRound,marked,
   confirmSec:hit?.at??null,mainSec:hit?.main??null,ambushSec:hit?hit.at-hit.main:null};
}
const api={analyze,candles,matchesAsset};if(typeof module==='object')module.exports=api;else host.MnTraceClock=api;
})(globalThis);
