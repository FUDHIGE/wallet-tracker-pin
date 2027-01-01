// Only the read-only Hong Kong board routes. Never attach cookies or account credentials.
(() => {
  'use strict';
  const root = 'https://inn.gmgnclan.org/hot';
  async function fetchBoard(route, signal) {
    signal?.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, 8000);
    signal?.addEventListener('abort',abort,{once:true});
    try {
      const response = await fetch(root + route, {
        method:'GET', headers:{'X-MN-Board':'1'}, credentials:'omit', redirect:'error',
        cache:'no-store', signal:controller.signal, referrerPolicy:'no-referrer'
      });
      if (!response.ok) throw Object.assign(new Error('热搜服务 ' + response.status),{status:response.status});
      return await response.json();
    } finally { clearTimeout(timer); signal?.removeEventListener('abort',abort); }
  }
  async function get(at, signal) {
    const past = at != null;
    if (past && (!Number.isSafeInteger(at) || at < 0)) throw Error('请选择有效的时间');
    const x = await fetchBoard('/v1/boards' + (past ? '?at=' + Math.floor(at/60000)*60000 : ''), signal);
    signal?.throwIfAborted();
    return validate(x,at);
  }
  // Only the collector can confirm that a shorter list is complete.
  // Both live entries and the worker’s title-only summaries retain n and parser.
  const shortList=b=>b.n===b.items.length && b.n>0 && b.n<50;
  function validSize(name,b) {
    if (!Array.isArray(b?.items)) return false;
    if (b.parser==='mn-wb-list-v2') return name==='weibo' && b.n>=10 && shortList(b);
    if (b.parser==='mn-dy-list-v2') return (name==='hot'||name==='challenge') && b.n>=10 && shortList(b);
    if (b.parser==='mn-gap-v2'||b.parser==='mn-partial49-v1') return false;
    if (b.parser==='mn-pin49-v2' || (name==='hot' && b.parser==='mn-dy-hot-pin49-v1')) return b.n===49 && b.items.length===49;
    return b.items.length===50;
  }
  function readBoard(name,b) {
    const partial=b?.status==='partial';
    if (!b || (!partial && b.status!=='ok') || !Number.isSafeInteger(b.observed) || b.observed<=0 || !Array.isArray(b.items))return null;
    if (b.board!=null && b.board!==name)return null;
    if (partial) {
      if(!shortList(b) || !(b.parser==='mn-gap-v2' || (b.parser==='mn-partial49-v1' && b.n===49)))return null;
    } else if (!validSize(name,b))return null;
    const pins=b.featured?.title;
    const lead=typeof pins==='string'&&pins.length<=1000&&pins.trim();
    if(b.parser==='mn-pin49-v2'&&!lead)return null;
    const titles=new Set();
    for(let i=0;i<b.items.length;i++){
      const r=b.items[i];
      if(!Number.isInteger(r?.rank)||r.rank<1||r.rank>50||(!partial&&r.rank!==i+1)
        ||(i&&b.items[i-1].rank>=r.rank)||typeof r.title!=='string'||r.title.length>1000
        ||!Number.isFinite(r.heat)||r.heat<0)return null;
      const title=r.title.trim().normalize('NFC');
      if(!title||titles.has(title))return null;
      titles.add(title);
    }
    const out={...b};
    delete out.lastGood;
    if(lead)out.featured={title:lead};
    else delete out.featured;
    return out;
  }
  function validate(x,at) {
    const past=at!=null;
    if (!x || x.schema !== 1 || !x.boards || !['start','end','now','at'].every(k => Number.isSafeInteger(x[k]))
      || x.at%60000 !== 0 || x.start>x.at || x.at>x.end || x.at !== (past ? Math.floor(at/60000)*60000 : x.end))
      throw Error('榜单时间校验失败');
    for (const name of ['weibo','hot','challenge']) {
      const b = x.boards[name];
      const current=readBoard(name,b);
      if (current) { x.boards[name]=current; continue; }
      const status=(!b || b.status==='ok' || b.status==='partial')?'incomplete':b.status||'missing';
      const result={status,reader:b?.reader,active:null,observed:null,items:[]};
      const old=!past&&readBoard(name,b?.lastGood);
      if(old?.status==='ok' && old.observed<x.at && x.now-old.observed<=86400000)result.lastGood=old;
      x.boards[name]=result;
    }
    return x;
  }
  // The existing endpoint returns all three boards together. Never poll a platform.
  const step=60000, intervals=3;
  let latest=0;
  const cache=new Map(),pending=new Map();
  // The sidebar discards this iframe when switching tabs. Keep a short-lived
  // copy in the sidebar window only, without writing snapshots to disk.
  const embedded=typeof window!=='undefined'&&window.parent!==window&&location.protocol==='chrome-extension:';
  function saveWindow(){
    if(!embedded)return;
    try{window.parent.mnHotMinutes=JSON.stringify([...cache.values()]);}catch{}
  }
  function remember(packet){
    if(embedded&&!cache.size){
      try{
        for(const p of JSON.parse(window.parent.mnHotMinutes||'[]')){
          if(p.at>=packet.at-step*intervals&&p.at<packet.at&&p.at>=packet.start)
            cache.set(p.at,validate(p,p.at));
        }
      }catch{}
    }
    latest=packet.at;
    cache.set(latest,packet);
    for(const time of cache.keys()){
      if(time<latest-step*intervals||time>latest||time<packet.start)cache.delete(time);
    }
    saveWindow();
  }
  function reset(){
    latest=0;
    pending.clear();
    cache.clear();
    saveWindow();
  }
  async function fill(at,signal){
    // Fill any missing history after the live rows are visible.
    const jobs=[];
    for(let i=1;i<=intervals;i++){
      const t=at-i*step;
      if(cache.has(t)||t<cache.get(at)?.start)continue;
      if(!pending.has(t)){
        const request=get(t,signal).then(packet=>{
          if(!signal?.aborted&&t>=latest-step*intervals&&t<latest)cache.set(t,packet);
        }).finally(()=>{if(pending.get(t)===request)pending.delete(t);});
        pending.set(t,request);
      }
      jobs.push(pending.get(t));
    }
    if(!jobs.length)return false;
    await Promise.allSettled(jobs);
    if(signal?.aborted||at!==latest)return false;
    saveWindow();
    return true;
  }
  // Share the already fetched public minutes with the extension worker on startup.
  function history(at){
    return Array.from({length:intervals},(_,i)=>cache.get(at-(intervals-i)*step)).filter(Boolean);
  }
  function compare(name,at,read=time=>cache.get(time)?.boards[name]){
    const series=[];
    for(let time=at-intervals*step;time<=at;time+=step){
      const b=read(time);
      if(!b||b.status!=='ok'||!validSize(name,b))return null;
      // Ignore an upstream version that moved backwards, even if ranks changed.
      const prev=series.at(-1);
      if(prev&&((prev.active&&b.active&&b.active<prev.active)||b.observed<=prev.observed))return null;
      series.push(b);
    }
    const snapshots=series.map(b=>new Map(b.items.map(e=>[e.title,e])));
    const result=[];
    for(const item of series.at(-1).items){
      const entries=snapshots.map(r=>r.get(item.title));
      const path=entries.map(e=>e?.rank);
      if(path.some(n=>n==null))continue;
      const lift=path[0]-item.rank;
      if(lift<5)continue;
      result.push({rank:item.rank,lift,path,heats:entries.map(e=>e.heat),fast:lift>=10});
    }
    return result.sort((a,b)=>b.lift-a.lift||a.rank-b.rank);
  }
  globalThis.HotData=Object.freeze({get,validate,validSize,remember,fill,reset,compare,history});
})();
