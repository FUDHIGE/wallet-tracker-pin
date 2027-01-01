// 页内共振面板。隔离环境内处理名单，只复用原行已经加载的媒体。
// A page has no access to extension sessions. Only these fixed numeric
// counters cross from the isolated script, and only with a current permit.
if(!globalThis.WtpUsage&&globalThis.chrome?.storage?.local&&
    !chrome.extension?.inIncognitoContext&&globalThis.location?.origin==='https://gmgn.ai'){
  (()=>{
    const key='tideUsageGateV1'
    let gate='', revision=0, timer=0, counts={}
    function reset(next){
      clearTimeout(timer);timer=0;counts={};gate=next||''
    }
    chrome.storage.onChanged.addListener((c,area)=>{
      if(area==='local'&&c[key]){revision++;reset(c[key].newValue)}
    })
    chrome.storage.local.get(key).then(v=>{if(!revision)reset(v[key])}).catch(()=>{})
    function send(){
      clearTimeout(timer);timer=0
      if(!gate||!Object.keys(counts).length)return
      try{chrome.runtime.sendMessage({usageV1:1,op:'count',gate,counts}).catch(()=>{})}catch{}
      counts={}
    }
    globalThis.WtpUsage=Object.freeze({record(...names){
      if(!gate)return
      for(const name of names)counts[name]=Math.min(10000,(counts[name]||0)+1)
      if(names.includes('active'))send()
      else if(!timer)timer=setTimeout(send,1200)
    }})
    window.addEventListener('pagehide',send)
  })()
}
const WtpMonitor = (() => {
  const R = WtpResonance;
  const colors = new Map(Object.entries({bsc:'#f0b90b',sol:'#9945ff',base:'#0052ff',eth:'#627eea',
    arbitrum:'#28a0f0',optimism:'#ff4257',polygon:'#8247e5',avalanche:'#e84142',monad:'#967aff',
    robinhood:'#acf966',arc:'#668cff',stable:'#26bd9d',elysium:'#ca76ff',megaeth:'#79bedf',
    hyperevm:'#50e3c2',xlayer:'#b7c1cd',ink:'#7132f5',linea:'#62d8ed',tron:'#f3484e'}));
  function selected() {
    try {
      const data=JSON.parse(localStorage.getItem('chain-multi-select')||'null');
      const state=data?.state??data, selections=state?.selections??state;
      const trading=/\/(token|trade)(?:\/|$)/.test(location.pathname);
      const scope=selections?.walletTracking??selections?.wallet_tracking??(trading?null:selections?.global??selections);
      if (scope != null) {
        const result=R.selection(scope);
        if (result || /\b(evm|multi|all)\b/i.test(JSON.stringify(scope))) return result;
      }
    } catch {}
    try {
      if(/\/(token|trade)(?:\/|$)/.test(location.pathname))return null;
      const q=new URLSearchParams(location.search).getAll('chain');
      if (q.length) return R.selection(q);
      return R.selection(localStorage.getItem('selected_chain'));
    } catch {return null;}
  }
  const titleOf=el=>el?.getAttribute('aria-label')||el?.getAttribute('title')||el?.getAttribute('alt')||'';
  function launchpad(r,origin,tokenLogo) {
    const found=new Set();
    function match(value) {
      const t=String(value||'').trim().toLowerCase();
      if (/(?:^|[^a-z0-9])four[\s._-]?meme(?:$|[^a-z0-9])/.test(t)) found.add('four');
      if (/(?:^|[^a-z0-9])flap(?:$|[^a-z0-9])/.test(t)) found.add('flap');
    }
    if (origin==='flap'||origin==='four') found.add(origin);
    for (const el of r.querySelectorAll('[data-launchpad],[data-testid*="launchpad" i],[data-sentry-component*="launchpad" i],img[alt],svg[aria-label],[title]')) {
      if (el===tokenLogo || el.contains(tokenLogo) || el.closest('[data-testid*="wallet" i],[data-testid*="maker" i],[data-testid*="token-logo" i]')) continue;
      const hint=el.getAttribute('data-launchpad')||'';
      match(hint);
      if (el.matches('[data-testid*="launchpad" i],[data-sentry-component*="launchpad" i]')) match(el.textContent?.slice(0,50));
      const title=titleOf(el);
      if (/^(?:launchpad[: ]*)?(flap(\.sh)?|four[. _-]?meme)(?: launchpad)?$/i.test(title)) match(title);
    }
    return found.size===1 ? [...found][0] : '';
  }
  // 不把 USD 流动性、钱包名、平台或交易对名称推测成底池标签。
  const poolSelectors=[
    '[data-testid*="pool-type" i]','[data-testid*="pool-tag" i]','[data-testid*="pool-label" i]',
    '[data-testid*="pool-badge" i]','[data-testid*="quote-token" i]','[data-testid*="quote-symbol" i]',
    '[data-sentry-component*="PoolType" i]','[data-sentry-component*="PoolTag" i]',
    '[data-sentry-component*="QuoteToken" i]','[data-pool-label]','[data-pool-type]',
    '[class*="poolBadge" i]','[class*="pool-type" i]','[class*="quote-token" i]',
    '[aria-label*="底池"]','[title*="底池"]'
  ].join(',');
  function badge(r) {
    const exact=r.querySelector('[data-testid="quote-token-tag"]');
    const list=exact?[exact]:[...r.querySelectorAll(poolSelectors)];
    // 某些版本只有一个图标紧挨短标签，无独立 testid。
    if(!exact)for(const img of r.querySelectorAll('img[alt],svg[aria-label]')) {
      if (!/^(W?BNB|W?ETH|W?SOL|USD[CT1]|BUSD|FDUSD|U|USDS)$/i.test(titleOf(img))) continue;
      const parent=img.parentElement;
      if (!parent || parent===r || parent.closest('[data-testid*="maker" i],[data-testid*="token-logo" i],[data-testid*="wallet" i]')) continue;
      if (parent.textContent.trim()===titleOf(img)) list.push(parent);
    }
    for (const el of list) {
      if(el.closest('[hidden],[aria-hidden="true"]') ||
        el.checkVisibility && !el.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue;
      const icon=el.matches('img,svg,canvas')?el:el.querySelector('img,svg,canvas');
      const label=(el.textContent.trim()||el.dataset.poolLabel||el.dataset.poolType||titleOf(el)||titleOf(icon)).trim();
      if (label.length>64 || /[$＄]|\d[.,]\d|^\d+(?:[KMB])?$|liquidity/i.test(label)) continue;
      if (label || icon) return {label,icon};
    }
    return null;
  }
  // 仅画已完成的位图，不复制远程 src 或网页 HTML。SVG 只保留简单几何。
  function snapshot(img, size) {
    if (!img) return;
    if (img.localName==='svg') {
      const shape=document.createElementNS('http://www.w3.org/2000/svg','svg');
      const vb=img.getAttribute('viewBox');
      shape.setAttribute('viewBox',vb&&/^[\d.\s,-]+$/.test(vb)?vb:'0 0 24 24');
      for (const child of [...img.querySelectorAll('path,circle,rect,polygon,ellipse,line')].slice(0,24)) {
        const out=document.createElementNS(shape.namespaceURI,child.localName);
        for(const key of ['d','x','y','cx','cy','r','rx','ry','width','height','points','stroke-width','transform','fill-rule','x1','x2','y1','y2']) {
          const v=child.getAttribute(key); if(v && v.length<=8000) out.setAttribute(key,v);
        }
        for (const k of ['fill','stroke']) {
          const v=getComputedStyle(child)[k];
          if (/^(none|rgba?\([0-9,. %]+\))$/.test(v)) out.setAttribute(k,v);
        }
        shape.append(out);
      }
      if(shape.childElementCount)return shape;
      return;
    }
    if (img.localName==='img'&&(!img.complete||!img.naturalWidth))return;
    try {
      const cvs=document.createElement('canvas'); cvs.width=cvs.height=size;
      cvs.getContext('2d').drawImage(img,0,0,size,size);
      return cvs;
    } catch {}
  }
  // Only small raster snapshots or HTTPS images from GMGN. Never forward page markup.
  const bitmaps=new WeakMap();
  function imageURL(raw){
    if(typeof raw!=='string'||!raw||raw.length>1024)return '';
    try{
      const u=new URL(raw,'https://gmgn.ai/');
      return (raw.startsWith('/')||/^https:\/\//i.test(raw))&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
        (u.hostname==='gmgn.ai'||u.hostname.endsWith('.gmgn.ai'))?u.href:'';
    }catch{return ''}
  }
  function raster(node){
    if(node?.localName!=='canvas')return '';
    if(!bitmaps.has(node)){
      let url='';
      try{url=node.toDataURL('image/png')}catch{/* Cross-origin thumbnail: use the token's GMGN image URL. */}
      bitmaps.set(node,url.length<18000?url:'');
    }
    return bitmaps.get(node);
  }
  function sideImage(src,symbol){
    if(!src||typeof src!=='string'||!(src.length<18000&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(src)||imageURL(src)))return null;
    const img=new Image();img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';
    img.onerror=()=>{
      const fallback=Array.from(symbol||'')[0]||'';
      img.replaceWith(fallback);
    };
    img.src=src;return img;
  }
  function refreshMedia(c,row,it,findLogo) {
    if (c.id!==it.id || c.side!==it.side) return;
    if (it.symbol && it.symbol!=='?' && c.symbol!==it.symbol) { c.symbol=it.symbol; c.revision++; }
    const source=(!c.logo||c.chain==='bsc')?findLogo(row,it):null;
    if (!c.logo) {
      if (source && !source.closest(poolSelectors)) {
        c.logoURL=imageURL(source.currentSrc||source.src)||c.logoURL;
        c.logo=snapshot(source,52); if(c.logo)c.revision++;
      }
    }
    const pad=c.chain==='bsc'?launchpad(row,it.pad,source||null):'';
    if (pad && !c.padConflict) {
      if(c.pad && c.pad!==pad) { c.pad='';c.padConflict=true;c.revision++; }
      else if(!c.pad) {c.pad=pad;c.revision++;}
    }
    const tag=badge(row);
    if (c.badgeId!==it.id || c.badgeLabel!==(tag?.label||'')) {
      c.badgeId=it.id; c.badgeLabel=tag?.label||'';c.badgeIcon=null;c.revision++;
    }
    if (tag?.icon && !c.badgeIcon) {
      c.badgeURL=imageURL(tag.icon.currentSrc||tag.icon.src);
      c.badgeIcon=snapshot(tag.icon,30);if(c.badgeIcon)c.revision++;
    }
  }
  const icons={
    settings:'<circle cx="12" cy="12" r="3.1"/><path d="M10 2h4l.6 2.6 2 .9 2.4-1.3 2.8 3-1.4 2.3.8 2 2.3.5v3l-2.7.8-1.1 1.7 1.1 2.2-2.9 2.3-2.1-1.5-2.1.6-.7 2H9.7l-.5-2.4-1.9-1-2.3 1-2.6-2.9 1.3-2-.7-2.1-2-.7V9.5l2.5-.5 1-1.8-.9-2.1 3-2.4 2 1.4 1.6-.5Z" transform="translate(1.3 1.3) scale(.88)" stroke-width="1.6"/>',
    people:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 4 5v1"/>', 
    pulse:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    recall:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    down:'<path d="m6 9 6 6 6-6"/>',up:'<path d="m6 15 6-6 6 6"/>',
    undo:'<path d="M3 10h11a6 6 0 0 1 0 12h-4M3 10l6-6M3 10l6 6"/>',
    grip:'<path d="M8 5h.01M8 12h.01M8 19h.01M16 5h.01M16 12h.01M16 19h.01" stroke-width="3"/>'
  };
  function make(tag,cls,text) {
    const e=document.createElement(tag); if (cls) e.className=cls;
    if (text!=null) e.textContent=text;
    return e;
  }
  function icon(name) {
    const s=make('span','ic');s.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[name]+'</svg>';return s;
  }
  function button(cls,title,action,symbol) {
    const b=make('button',cls); b.type='button';b.title=title;b.setAttribute('aria-label',title);
    if(symbol)b.append(icon(symbol));
    b.addEventListener('click',action);return b;
  }
  function entry(w,now,fmtUsd) {
    const sold=w.act==='清仓', sell=sold||w.act==='卖出';
    const e=make('div','wallet'+(sell?' sell':'')+(sold?' sold':''));
    const dot=make('i','dot');
    if(/^#[a-f0-9]{6}$/i.test(w.color))dot.style.backgroundColor=w.color;
    const seconds=Math.max(0,Math.floor(now/1000-w.ts));
    const ago=seconds<60?seconds+'s':Math.floor(seconds/60)+'m';
    const display=fmtUsd(w.usd);
    e.title=w.name+' · '+w.act+' '+display+' · '+ago+' 前';
    e.append(dot,make('b','name',w.name),make('span','act',w.act),make('span','usd',display),make('span','ago',ago));
    return e;
  }
  const css=`
    :host{all:initial;display:block;position:fixed;z-index:2147483644;right:16px;top:92px;max-width:calc(100vw - 16px);width:464px;isolation:isolate}
    *{box-sizing:border-box}
    .edge{position:absolute;z-index:2;top:14px;bottom:14px;width:9px;cursor:ew-resize;touch-action:none;user-select:none;display:grid;place-items:center;outline:0}
    .edge.left{left:-5px}.edge.right{right:-5px}
    .edge::before{content:"";display:block;width:3px;height:26px;border-radius:4px;background:var(--grip,#85929c);opacity:.42;transition:opacity .12s}
    .edge:is(:hover,:focus-visible,.resizing)::before{opacity:1;background:#2bd586}
    .size-tip{position:absolute;left:50%;transform:translateX(-50%);top:-2px;z-index:3;background:#1b242a;color:#ecf2f4;white-space:nowrap;padding:5px 9px;border-radius:7px;font:600 11.5px/16px system-ui;pointer-events:none;box-shadow:0 1px 5px #0002}
    .board{--bg:light-dark(#f4f6f5,#111716);--card:light-dark(#fff,#1b2221);--bd:light-dark(#e3e8e6,#303936);--fg:light-dark(#151d1c,#f2f5f4);--mut:light-dark(#62706b,#a2b0ab);--hov:light-dark(#edf1ef,#252d2b);--in:var(--hov);--ok:light-dark(#007a58,#64e3b2);--danger:light-dark(#bd2342,#ff8293);--flap:light-dark(#7b59ff,#967aff);--four:#6cff32;color-scheme:dark;
      background:var(--bg);color:var(--fg);font:13px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Microsoft YaHei",sans-serif;
      border:1px solid var(--bd);border-radius:14px;box-shadow:0 12px 18px #0003,0 3px 6px #0001;overflow:hidden;container-type:inline-size;-webkit-font-smoothing:antialiased}
    .board.light{color-scheme:light}
    [hidden]{display:none!important}
    svg{display:block;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    button{font:inherit;display:inline-flex;align-items:center;justify-content:center;gap:4px;color:var(--mut);background:none;min-width:25px;height:26px;padding:0 4px;border:0;border-radius:7px;cursor:pointer}
    button:hover{color:var(--fg);background:var(--hov)}
    button:focus-visible,input:focus-visible{outline:2px solid var(--ok);outline-offset:1px}
    header{display:flex;gap:6px;align-items:center;padding:7px 8px;user-select:none}
    .move{display:flex;gap:6px;align-items:center;cursor:grab;touch-action:none;flex:1;min-width:0}
    .move:active{cursor:grabbing}
    .ic{flex:none;display:inline-grid;place-items:center}
    .move>.ic:first-child{color:var(--mut);margin-right:-3px}
    .move>.ic:nth-child(2){color:var(--ok);background:color-mix(in srgb,var(--ok) 13%,transparent);border-radius:8px;width:26px;height:26px}
    strong{font-weight:650;font-size:13.5px;white-space:nowrap}
    .hint{font-size:11.5px;color:var(--mut);margin-left:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .count{font-size:11px;color:var(--ok);font-weight:650;background:color-mix(in srgb,var(--ok) 10%,transparent);border-radius:6px;padding:2px 6px}
    .body{padding:0 8px 8px;display:grid;gap:7px;overflow-y:auto;max-height:min(68vh,var(--space,68vh));scrollbar-width:thin;scrollbar-color:var(--bd) transparent;overscroll-behavior:contain}
    .empty{padding:12px 6px;background:var(--card);border-radius:9px;color:var(--mut);text-align:center;font-size:12px}
    article{min-width:0;--surface:color-mix(in srgb,var(--edge,var(--ok)) 6%,var(--card));border:1px solid color-mix(in srgb,var(--edge) 55%,var(--bd));border-left:3px solid var(--edge);border-radius:12px;background:var(--surface);padding:9px 9px 10px 10px;box-shadow:0 1px 0 #ffffff06 inset}
    article.flap{--surface:color-mix(in srgb,var(--flap) 16%,var(--card));--pad:#cebfff}
    article.four{--surface:color-mix(in srgb,var(--four) 12%,var(--card));--pad:#a0fc79}
    .light .four{--pad:#28630c}.light .flap{--pad:#6336b8}
    .line,.meta,.title,.asset,.details,.numbers{display:flex;align-items:center;min-width:0;gap:6px}
    .line{padding:6px 8px 5px 10px;min-height:40px;background:linear-gradient(90deg,color-mix(in srgb,var(--edge) 11%,transparent),transparent 77%)}
    .title{flex:1 1 0;min-width:0;gap:5px}
    .trade{display:flex;align-items:center;min-width:0;max-width:100%;gap:5px;color:inherit;text-decoration:none;border-radius:4px;flex-wrap:wrap;row-gap:3px;outline-offset:2px}
    button.trade{justify-content:flex-start;height:auto;padding:0;text-align:left}
    button.trade:hover .symbol,button.trade:focus-visible .symbol{text-decoration:underline;text-underline-offset:3px}
    button.trade[aria-busy]{cursor:progress}
    .switch-error{font-size:12px;color:var(--danger);margin:4px 8px}
    .asset{flex:1 1 105px;max-width:max-content}
    .details{flex:none;max-width:100%;flex-wrap:wrap;row-gap:3px}
    .details .badge{max-width:88px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .details:empty{display:none}
    .chain{flex:none;max-width:62px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 4px;border-radius:4px;color:var(--ink);background:color-mix(in srgb,currentColor 13%,transparent);font:700 10px/16px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:.15px}
    .light .chain{color:var(--day);background:color-mix(in srgb,currentColor 10%,transparent)}
    .logo{width:22px;height:22px;border-radius:50%;color:var(--fg);background:var(--hov);display:grid;place-items:center;flex:none;font:700 13px/1 system-ui;overflow:hidden}
    .logo canvas{width:100%;height:100%}
    .symbol{font-size:13px;letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:800}
    .badge{display:inline-flex;align-items:center;gap:3px;max-width:100%;min-width:0;padding:1px 4px;border-radius:4px;background:rgba(82,167,255,.13);color:#69b6ff;font:500 11px/14px system-ui,sans-serif;overflow-wrap:anywhere}
    .light .badge{color:#1266af;background:rgba(18,102,175,.1)}
    .badge svg,.badge canvas{width:11px;height:11px;flex:none;border-radius:50%}
    .mc{font-weight:500;font-size:11.5px;font-variant-numeric:tabular-nums;max-width:100%;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
    .mc small{color:var(--mut);font-size:10.5px}
    .ca{font:11px ui-monospace,Menlo,Consolas,monospace;flex:none;border-radius:5px;height:20px;padding:0 4px;background:color-mix(in srgb,var(--mut) 10%,var(--card))}
    .ca svg{width:11px;height:11px}
    .address{width:calc(100% - 20px);color:var(--fg);font:11.5px/1.5 ui-monospace,monospace;background:var(--in);border:1px solid var(--bd);border-radius:6px;margin:0 10px 7px;padding:5px;user-select:text;cursor:text}
    .chip{display:inline-flex;gap:4px;align-items:center;padding:3px 7px;flex:none;margin-left:auto;font-weight:650;font-size:11.5px;border-radius:7px;background:color-mix(in srgb,var(--ok) 11%,var(--card));color:var(--ok)}
    .chip svg{width:13px;height:13px}.history{color:var(--mut);background:var(--in)}
    .close{margin-right:-4px;flex:none}.close svg{width:14px;height:14px}
    .meta{font-size:11.5px;padding:0 10px 7px;flex-wrap:wrap;gap:5px}
    .platform,.closed{font-size:11px;display:inline-flex;align-items:center;border-radius:5px;padding:1px 5px;font-weight:600;background:color-mix(in srgb,currentColor 10%,var(--card))}
    .platform{color:var(--pad)}.closed{color:var(--danger)}
    .numbers{margin-left:auto;flex:none;gap:7px}
    .amount{color:var(--ok);font-size:12px;font-weight:650;font-variant-numeric:tabular-nums}
    .negative{color:var(--danger)}
    .elapsed{font-size:11px;color:var(--mut);font-variant-numeric:tabular-nums}
    .wallets{display:grid;gap:4px;grid-template-columns:repeat(2,minmax(0,1fr));font-variant-numeric:tabular-nums}
    .wallet{display:flex;align-items:center;gap:4px;background:color-mix(in srgb,var(--card) 70%,var(--hov));min-width:0;border-radius:6px;padding:5px 6px;font-size:11.5px}
    .light .wallet{background:color-mix(in srgb,var(--card) 60%,var(--hov))}
    .dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--mut);box-shadow:0 0 0 1px #0001}
    .name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;font-weight:600}
    .act,.usd{color:var(--ok);flex:none}.usd{font-weight:600}.ago{font-size:11px;color:var(--mut);min-width:21px;flex:none;text-align:right}
    .sell .act,.sell .usd{color:var(--danger)}.sold .name{text-decoration:line-through}.sold .name,.sold .usd{color:var(--mut)}.sold .dot{background:var(--mut)!important}
    .more{font-size:11.5px;width:100%;height:22px;margin-top:5px;grid-column:1/-1}
    .gear[aria-expanded=true]{color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent)}
    article{padding:0;overflow:hidden}
    .wallets{border-top:1px solid color-mix(in srgb,var(--mut) 14%,transparent);padding:7px 9px 8px 10px}
    .name{color:#ffe481}.light .name{color:#944400}.sold .name,.light .sold .name{color:var(--mut)}
    .board[data-cols="1"] .wallets{grid-template-columns:minmax(0,1fr)}
    .board[data-cols="1"] .wallet{gap:8px}
    .board[data-cols="2"] .trade{flex-wrap:nowrap}
    .board[data-cols="2"] .details{flex:none;max-width:clamp(98px,calc(100cqi - 320px),174px);min-width:0;flex-wrap:nowrap}
    .board[data-cols="2"] .details .badge{max-width:65px;min-width:0}
    .board[data-cols="2"] .details .mc{flex:none;max-width:min(86px,100%)}
    .board[data-cols="2"] .asset{flex-basis:auto;min-width:0}
    .board[data-cols="2"] .chain{max-width:min(62px,40%)}
    @container (min-width:418px) and (max-width:452px){
      .board[data-cols="2"] .chip svg{display:none}
      .board[data-cols="2"] :is(.line,.trade,.title,.asset,.details){gap:4px}
      .board[data-cols="2"] .ca{font-size:10px;gap:1px}
      .board[data-cols="2"] .logo{width:19px;height:19px}
    }
    @container (max-width:390px){.hint{font-size:11px}.line{padding-inline:7px}.asset{flex-basis:98px}}
    @container (max-width:373px){.line,.title,.trade,.details,.asset{gap:4px}.logo{height:18px;width:18px}.symbol{font-size:12px}.chip svg,.hint{display:none}.chip{padding-inline:5px}.ca{font-size:10px}.meta{gap:4px}.amount{font-size:11px}.badge canvas{display:none}}
    @container (max-width:315px){.move{gap:4px}.chip{font-size:10px}.meta{padding-inline:6px}.elapsed{font-size:10px}}
  `;
  // Both the floating and docked board have a closed shadow tree. Keep the
  // panel's saved pixel width and number of wallet columns independent of type.
  const densityCss=`
    :host([data-density]) .board{--main:14px;--note:12px;--icon:18px;--target:29px;font-size:var(--main)}
    :host([data-density=large]) .board{--main:16px;--note:14px;--icon:20px;--target:32px}
    :host([data-density]) :is(.symbol,strong){font-size:calc(var(--main) + 1px)}
    :host([data-density]) :is(.hint,.count,.ago,.elapsed,.platform,.closed,.more,.chip,.ca,.badge,.address,.mc small){font-size:var(--note)}
    :host([data-density]) :is(.wallet,.meta,.mc,.empty){font-size:calc(var(--main) - 1px)}
    :host([data-density]) :is(.wallet,.more){min-height:var(--target)}
    :host([data-density]) .amount{font-size:var(--main)}
    :host([data-density]) .logo{width:calc(var(--target) - 4px);height:calc(var(--target) - 4px)}
    :host([data-density]) .chain{font-size:calc(var(--note) - 1px);line-height:1.55}
    :host([data-density]) .badge{line-height:1.35}
    :host([data-density]) .ca{height:calc(var(--target) - 4px)}
    :host([data-density]) .ca svg{width:var(--main);height:var(--main)}
    :host([data-density]) .move>strong{overflow:hidden;text-overflow:ellipsis}
    :host([data-density]) header{gap:3px}
    :host([data-density]) :is(header button,.close){min-width:var(--target);height:var(--target);flex:none}
    :host([data-density]) :is(header,.close) svg{width:var(--icon);height:var(--icon)}
    :host([data-density]) .board[data-cols="2"] .trade{flex-wrap:wrap}
    :host([data-density]) .board[data-cols="2"] .details{max-width:100%;flex-wrap:wrap}
    :host([data-density]) .board[data-cols="2"] .details .mc{max-width:100%}
    :host([data-density]) .board[data-cols="2"] .asset{max-width:100%}
    :host([data-density]) .prefs{font-size:var(--main)}
    :host([data-density]) .prefs h4{font-size:var(--main)}
    :host([data-density]) .prefs :is(.sub,.tiny,.presets button){font-size:var(--note)}
    :host([data-density]) .prefs .bar button{font-size:calc(var(--main) - 1px);min-height:32px}
    :host([data-density]) .prefs input[type=checkbox]:not([role=switch]){width:16px;height:16px}
    :host([data-density]) .prefs .fields{overflow-wrap:anywhere}
    :host([data-density]) .prefs .range{max-width:100%;flex-wrap:wrap}
    @container(max-width:550px){
      :host([data-density]) .board[data-cols="2"] .wallet{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:1px 4px}
      :host([data-density]) .board[data-cols="2"] .wallet .ago{grid-column:3;grid-row:1}
      :host([data-density]) .board[data-cols="2"] .wallet .act{grid-column:2}
      :host([data-density]) .board[data-cols="2"] .wallet .usd{text-align:right}
    }
    @container(max-width:390px){
      :host([data-density]) .hint{display:none}
      :host([data-density]) .prefs .presets{grid-template-columns:repeat(3,minmax(0,1fr))}
      :host([data-density]) .board .prefs .bar button{padding-inline:5px}
      :host([data-density]) .move{gap:4px}
      :host([data-density]) .logo{width:22px;height:22px}
      :host([data-density]) .chip{font-size:12px;padding-inline:4px}
      :host([data-density]) .chip svg{display:none}
    }
    @container(max-width:325px){
      :host([data-density]) .move>.ic:first-child{display:none}
      :host([data-density]) header{gap:1px;padding-inline:5px}
      :host([data-density]) header button{padding-inline:3px}
      :host([data-density]) .line{gap:3px}
      :host([data-density]) .prefs .grp{grid-template-columns:minmax(0,1fr)}
      :host([data-density]) .prefs .bar{gap:4px}
      :host([data-density]) .wallets .wallet{gap:4px}
    }
    @container(max-width:275px){
      :host([data-density]) .move>.ic:nth-child(2){display:none}
      :host([data-density]) .board .prefs .bar button{font-size:12px}
      :host([data-density]) .wallets .dot{display:none}
      :host([data-density]) .details{column-gap:3px}
      :host([data-density]) .trade .asset{min-width:0;max-width:100%}
    }
  `;
  let pageUI=null;
  function createUI(api,fmtUsd,mount=null) {
    const host=make('div');host.id='gmgnpin-resonance';
    if(!mount)host.style.display='none';
    const shadow=host.attachShadow({mode:'closed'});
  globalThis.WtpLang?.watch(shadow);
    const board=make('section','board');board.setAttribute('aria-label','共振面板');
    const header=make('header'),grip=make('div','move'),hint=make('span','hint'),count=make('span','count');
    const body=make('div','body');
    grip.title='拖动面板 · 双击恢复靠右';grip.append(icon('grip'),icon('pulse'),make('strong','','共振面板'),count,hint);
    let folded=null, lastTheme='', dragging=null, pos=null, previousLayout='', lastMessage='';
    let visibleCards=[],previousNodes=[];
    const restore=button('restore','恢复隐藏的卡片',()=>{
      for (const c of visibleCards) c.hidden=false;
      render(visibleCards,lastTheme,lastMessage);
    },'undo');
    const fold=button('fold','收起面板',()=>{folded=!body.hidden;render(visibleCards,lastTheme,lastMessage);});
    const prefs=make('div','prefs');prefs.hidden=true;
    let paintSettings=null;
    function closeSettings(){
      paintSettings=null;prefs.hidden=true;prefs.replaceChildren();
      gear.setAttribute('aria-expanded','false');
      render(visibleCards,lastTheme,lastMessage);
    }
    const gear=button('gear','共振设置',()=>{
      if(!prefs.hidden){closeSettings();return;}
      prefs.hidden=false;
      paintSettings=WtpPreferences.open(prefs,api,closeSettings);
      gear.setAttribute('aria-expanded','true');
      render(visibleCards,lastTheme,lastMessage);
    },'settings');
    gear.setAttribute('aria-expanded','false');
    const slot=make('div','pve-slot');
    const recall=button('recall','收回到侧边栏',()=>globalThis.WtpSideHost?.recall('signals'));
    recall.hidden=true;recall.append('收回',icon('recall'));
    header.append(grip,recall,restore,gear,fold);board.append(header,prefs,body,slot);
    shadow.append(make('style','',css+WtpPreferences.css+`  .prefs #sounds{flex-wrap:wrap;justify-content:flex-start;gap:6px 12px}
  .prefs #sounds .sub{flex-basis:100%}
  .prefs .bar button:not(.link){min-height:30px}
  @container(max-width:245px){
    .prefs .row{row-gap:6px}
    .prefs .row h4{line-height:1.4}
    .prefs .bar #reset{padding-inline:0}
    .prefs .bar #apply,.prefs .bar #cancel{padding-inline:5px}
  }
 :host([lang=en]) .prefs #sounds .sub{flex-basis:100%}
 :host([lang=en]) .prefs #sounds{justify-content:flex-start;column-gap:15px}
 :host([lang=en]) .prefs .bar button{padding-inline:7px}
 :host([lang=en]) .prefs .bar button.link{padding-inline:0}
 :host([lang=en]) .prefs #layoutNote{line-height:1.35}
 :host([lang=en]) .prefs .range label{min-width:0}
 :host([lang=en]) .prefs .row h4 .sub{display:none}
 :host([lang=en]) .prefs label.range{flex-wrap:wrap}
 :host([lang=en]) .prefs .row .sub{font-size:11px}
 @container(max-width:248px){
 :host([lang=en]) .prefs .bar button{font-size:11px;padding-inline:4px}
 :host([lang=en]) .prefs .primary{letter-spacing:-.15px}
 :host([lang=en]) .prefs .range{max-width:100%}
 :host([lang=en]) .prefs .width{min-width:42px}
 }
`),board);
    if(mount){
      mount.append(host);
      host.style.cssText='position:relative;width:100%;max-width:100%;inset:auto;z-index:auto';
      board.style.setProperty('--space','50vh');board.style.boxShadow='none';
      header.hidden=true;
      shadow.append(make('style','',`
        .board{border:none;background:none;border-radius:0;--bg:var(--tide-bg);--card:var(--tide-card);--bd:var(--tide-line);--fg:var(--tide-text);--mut:var(--tide-muted);--hov:var(--tide-field);--ok:var(--tide-accent);--danger:var(--tide-danger)}
        .body{padding:0;max-height:none;overflow:visible}
        .board:has(.prefs:not([hidden])){height:100%}
        .board .prefs{height:100%;max-height:none}
        .board .prefs .fields{flex:1;padding:0 1px 8px}
        .board .prefs .bar{background:transparent;padding:8px 0 0}
        .board .prefs .primary{background:var(--cta,#64e3b2);color:var(--contrast,#14241e)}
        .logo img{width:100%;height:100%;object-fit:cover}
        .badge img{width:11px;height:11px;flex:none;border-radius:50%}
        @container(max-width:316px){
          .meta{padding-inline:7px;column-gap:4px}.meta .numbers{gap:4px}
          .board[data-cols="1"] .trade{row-gap:4px}
        }
        @container(max-width:270px){
          .line{gap:3px;padding-inline:6px}.chain{max-width:38px}
          .meta{padding-inline:6px}.wallets{padding-inline:6px}
          .wallet .name{min-width:0}.board[data-cols="1"] .wallet{gap:4px}
        }
      `));
      globalThis.WtpSide.signalActions({gear:()=>gear.click(),undo:()=>restore.click(),fold:()=>fold.click()});
      folded=false;
    }
    shadow.append(make('style','',densityCss));
    const size=GP.panelSize,tip=make('span','size-tip');
    tip.hidden=true;shadow.append(tip);
    let sizing=null,cols=0;
    const edges=['left','right'].map(side=>{
      const handle=make('div','edge '+side);
      handle.setAttribute('role','separator');handle.setAttribute('aria-orientation','vertical');
      handle.setAttribute('aria-label','调整共振面板宽度');
      handle.title='拖动调宽 · 双击恢复默认宽度';handle.tabIndex=0;
      shadow.append(handle);
      const sign=side==='left'?-1:1;
      function snapshot(){
        const box=host.getBoundingClientRect();
        return {width:box.width,left:box.left,right:box.right,top:box.top,position:pos};
      }
      function resize(start,desired){
        const available=side==='left'?start.right-8:innerWidth-start.left-8;
        const width=GP.panelLayout({...api.layout(),width:Math.min(desired,available)}).width;
        if(width===start.width)pos=start.position;
        else if(side==='left')pos=start.position?{x:start.right-width,y:start.top}:null;
        else pos={x:start.left,y:start.top};
        api.resize(width,false);place();
      }
      handle.addEventListener('pointerdown',e=>{
        if(e.button!==0||sizing||dragging)return;
        e.preventDefault();e.stopPropagation();
        sizing={...snapshot(),origin:e.clientX,id:e.pointerId,handle};
        handle.setPointerCapture(e.pointerId);
        handle.classList.add('resizing');
      });
      handle.addEventListener('pointermove',e=>{
        if(sizing?.id!==e.pointerId||sizing.handle!==handle)return;
        resize(sizing,sizing.width+sign*(e.clientX-sizing.origin));
        tip.hidden=false;
      });
      handle.addEventListener('lostpointercapture',e=>{
        if(sizing?.id!==e.pointerId||sizing.handle!==handle)return;
        handle.classList.remove('resizing');tip.hidden=true;
        sizing=null;api.resize(api.layout().width,true);
      });
      handle.addEventListener('dblclick',()=>{
        api.resize(size.normal,true);place();
      });
      handle.addEventListener('keydown',e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        const start=snapshot(),step=e.shiftKey?40:8;
        resize(start,e.key==='Home'?size.min:e.key==='End'?size.max:
          start.width+sign*(e.key==='ArrowLeft'?-step:step));
        api.resize(api.layout().width,true);
      });
      return handle;
    });
    function moveCA(v){
      const dest=cols===2?v.title:v.meta;
      if(v.toggle.parentNode===dest)return;
      if(cols===2)dest.append(v.toggle);
      else dest.prepend(v.toggle);
    }
    function place() {
      if(mount){
        globalThis.WtpSide.signalStatus(visibleCards.filter(c=>!c.hidden).length,body.hidden,!restore.hidden,!prefs.hidden);
        for(const edge of edges)edge.hidden=true;
        const next=GP.walletColumns(api.layout().columns,host.clientWidth);
        if(next!==cols){
          cols=next;board.dataset.cols=String(cols);
          for(const c of visibleCards)if(c.view?.node.isConnected)moveCA(c.view);
        }
        return;
      }
      const joined=prefs.hidden&&!!slot.firstElementChild,watchOpen=joined&&!slot.firstElementChild.hasAttribute('data-fold');
      const view=api.layout(),compact=body.hidden&&prefs.hidden&&!watchOpen;
      slot.hidden=!prefs.hidden;
      const width=Math.min(innerWidth-16,compact?(joined||!recall.hidden?276:226):view.width);
      const next=GP.walletColumns(view.columns,width);
      if(next!==cols){
        cols=next;board.dataset.cols=String(cols);
        for(const c of visibleCards)if(c.view?.node.isConnected)moveCA(c.view);
      }
      if(sizing)tip.textContent=width+' px · 每行 '+cols+' 个';
      for(const edge of edges){
        const signature=[width,view.columns,body.hidden,watchOpen,innerWidth].join();
        if(edge.dataset.layout===signature)continue;
        edge.dataset.layout=signature;edge.hidden=body.hidden&&!watchOpen;
        edge.setAttribute('aria-valuemin',Math.min(view.columns===2?size.split:size.min,innerWidth-16));
        edge.setAttribute('aria-valuemax',Math.min(size.max,innerWidth-16));
        edge.setAttribute('aria-valuenow',width);
      }
      const x=pos?Math.max(8,Math.min(pos.x,innerWidth-width-8)):Math.max(8,innerWidth-width-16);
      // 自动停靠时让开原有横幅。手动拖动后保留用户指定的位置。
      let y=pos?.y??92;
      // 原横幅有背景模糊，留足间距以免共振浮窗投影透入横幅。
      const bar=document.getElementById('gmgnpin-top');
      const barRect=bar?.childElementCount?bar.getBoundingClientRect():null;
      if (!pos && barRect && x<barRect.right+52) y=Math.max(y,barRect.bottom+32);
      // 2.5.6.7 的强提醒自行排版。自动停靠时只移动共振浮窗。
      const toast=document.getElementById('gmgnpin-side');
      if(!pos && toast?.childElementCount){
        const rect=toast.getBoundingClientRect();
        if(rect.left<x+width+6 && rect.right>x-6)y=Math.max(y,rect.bottom+32);
      }
      y=Math.max(8,Math.min(y,innerHeight-(joined?Math.min(290,innerHeight-8):compact?54:Math.min(prefs.hidden?170:330,innerHeight-8))));
      const layout=[x,y,width,innerHeight,joined,body.hidden,watchOpen,host.dataset.density].join();
      if(layout!==previousLayout){
        previousLayout=layout;
        Object.assign(host.style,{left:x+'px',top:y+'px',right:'auto',width:width+'px'});
        // Both lists stay visible and scroll independently when docked.
        const extra=host.dataset.density==='large'?6:host.dataset.density?3:0;
        const available=Math.max(72,innerHeight-y-55-(joined?42:0)-(watchOpen?30:0)-extra*(joined?2:1));
        const split=watchOpen&&!body.hidden;
        const reserve=split?Math.floor(available*.46):0;
        board.style.setProperty('--space',Math.max(42,available-reserve)+'px');
        slot.style.setProperty('--cap',Math.min(innerHeight*.6,split?reserve:available)+'px');
      }
    }
    function startDrag(e){
      if(mount||e.button!==0||sizing)return;
      dragging={dx:e.clientX-host.offsetLeft,dy:e.clientY-host.offsetTop};
      grip.setPointerCapture(e.pointerId);
    }
    grip.addEventListener('pointerdown',startDrag);
    const dock={slot,place,drag:startDrag,reset(){pos=null;place()}};
    let attached=false;
    grip.addEventListener('pointermove',e=>{
      if(dragging){pos={x:e.clientX-dragging.dx,y:e.clientY-dragging.dy};place();}
    });
    grip.addEventListener('lostpointercapture',()=>{dragging=null;});
    grip.addEventListener('dblclick',()=>{pos=null;place();});
    window.addEventListener('resize',place);
    const unbindDensity=globalThis.WtpDensity?.listen(mode=>{
      if(mode==='comfort'||mode==='large')host.dataset.density=mode;
      else delete host.dataset.density;
      if(!mount&&host.isConnected)place();
    });
    let opts=GP.options(), limit=30;
    function cardNode(c,now) {
      if (!c.view) {
        const node=make('article'),line=make('div','line'),meta=make('div','meta'),wallets=make('div','wallets');
        const logo=make('span','logo'),sym=make('b','symbol'),chip=make('span','chip');
        const address=make('input','address');
        address.value=c.ca;address.readOnly=true;address.hidden=true;address.setAttribute('aria-label','完整代币地址');
        address.addEventListener('click',()=>address.select());
        const toggle=button('ca','展开完整地址，选中后可复制',()=>{
          address.hidden=!address.hidden;
          toggle.setAttribute('aria-expanded',String(!address.hidden));
          if(!address.hidden){address.focus({preventScroll:true});address.select();}
        });
        toggle.append(c.ca.slice(0,4)+'…'+c.ca.slice(-4),icon('down'));toggle.setAttribute('aria-expanded','false');
        const close=button('close','隐藏这张卡片',()=>{
          c.hidden=true;render(visibleCards,lastTheme,lastMessage);
        },'close');
        node.style.setProperty('--edge',colors.get(c.chain)||'#8995a3');
        const title=make('div','title'),total=make('span','amount'),ago=make('span','elapsed');
        const numbers=make('div','numbers'),asset=make('div','asset'),details=make('div','details');
        const chain=make('span','chain',api.chainLabel(c.chain));
        chain.title=chain.textContent;
        const [ink,day]=R.shades(c.chain);
        chain.style.setProperty('--ink',ink);chain.style.setProperty('--day',day);
        const url=R.tokenUrl(c.chain,c.ca);
        const trade=make(url?'button':'span','trade');
        if(url){
          trade.type='button';
          const error=make('div','switch-error');
          error.setAttribute('role','status');error.hidden=true;
          let navigationAttempt = 0;
          // 没有原生链接的默认跳转，即使路由暂不可用也保留当前文档。
          trade.addEventListener('click',async e=>{
            if(e.isTrusted&&!e.defaultPrevented)globalThis.WtpUsage?.record('active','resonance_open');
            if(e.defaultPrevented||e.button!==0)return;
            e.preventDefault();
            const attempt=++navigationAttempt;
            error.hidden=true;
            trade.setAttribute('aria-busy','true');
            trade.title='正在切换代币…';
            let result;
            try { result=await api.navigateToken?.(url); } catch {}
            if(attempt!==navigationAttempt)return;
            trade.removeAttribute('aria-busy');
            trade.title=result?.ok||result?.reason==='superseded' ? c.symbol+' · 打开 GMGN 交易页' : '暂未完成站内切换，点击重试';
            if(!mount&&!result?.ok&&result?.reason!=='superseded'){
              error.textContent=trade.title;
              error.hidden=false;
              setTimeout(()=>{if(attempt===navigationAttempt)error.hidden=true},3600);
            }
          });
          if(!mount)node.append(error);
          trade.setAttribute('aria-label','在 GMGN 查看 '+api.chainLabel(c.chain)+' 代币 '+c.ca);
        }
        asset.append(chain,logo,sym);trade.append(asset,details);title.append(trade);
        numbers.append(total,ago);line.append(title,chip,close);
        node.append(line,meta,address,wallets);
        c.view={node,title,trade,meta,wallets,logo,sym,chip,total,ago,details,toggle,numbers};
      }
      const v=c.view;
      const seconds=Math.max(0,Math.floor(now/1000-c.ts));
      const time=seconds<60?seconds+'s 前':Math.floor(seconds/60)+'m 前';
      if(v.ago.textContent!==time)v.ago.textContent=time;
      const stamp=[c.revision,c.buyers,c.closed,c.expanded,opts.showClosed].join();
      if(v.stamp!==stamp) {
        v.stamp=stamp;v.node.className=c.pad||'';
        v.sym.textContent=c.symbol;v.sym.title=c.symbol;
        v.logo.replaceChildren(c.logo||Array.from(c.symbol)[0]||'?');
        v.chip.className=c.live?'chip':'chip history';
        v.chip.replaceChildren(...(c.live?[icon('people'),c.buyers+' 钱包']:['回看 · '+c.wallets.size]));
        v.chip.title=c.live?'最近 '+GP.duration(opts.windowSec)+'买入过的不同钱包，含已清仓钱包':'本轮累计买入钱包';
        const last=c.wallets.get(c.latest);
        v.total.textContent=last.act+' '+fmtUsd(last.usd);
        v.total.title='最新成交 · '+last.name;
        v.total.className='amount'+(c.side==='sell'?' negative':'');
        v.meta.replaceChildren();v.details.replaceChildren();
        if(!v.trade.hasAttribute('aria-busy'))v.trade.title=c.symbol+' · 打开 GMGN 交易页';
        if(c.pad)v.meta.append(make('span','platform',c.pad==='flap'?'Flap':'Four.meme'));
        if(c.badgeLabel||c.badgeIcon){
          const tag=make('span','badge');if(c.badgeIcon)tag.append(c.badgeIcon);if(c.badgeLabel)tag.append(c.badgeLabel);
          tag.title=c.badgeLabel||'成交行底池标签';v.details.append(tag);
        }
        if(c.cap){
          const mc=make('span','mc');mc.append(make('small','','MC '),c.cap);mc.title='市值 '+c.cap;v.details.append(mc);
        }
        if(c.closed)v.meta.append(make('span','closed',c.closed+' 清仓'));
        v.meta.append(v.numbers);
        const sorted=[...c.wallets.values()].filter(w=>opts.showClosed||w.act!=='清仓').sort((a,b)=>Number(a.act==='清仓')-Number(b.act==='清仓')||b.ts-a.ts);
        v.rows=sorted.slice(0,c.expanded?sorted.length:6);
        v.wallets.replaceChildren(...v.rows.map(w=>entry(w,now,fmtUsd)));
        v.wallets.hidden=!sorted.length;
        if(sorted.length>6){
          const more=button('more','展开或收起钱包',()=>{c.expanded=!c.expanded;cardNode(c,Date.now());});
          more.textContent=c.expanded?'收起明细':'展开其余 '+(sorted.length-6)+' 个钱包';v.wallets.append(more);
        }
      }else{
        v.rows.forEach((w,i)=>{
          const ago=Math.max(0,Math.floor(now/1000-w.ts));
          const out=v.wallets.children[i].lastElementChild;
          const value=ago<60?ago+'s':Math.floor(ago/60)+'m';
          if(out.textContent!==value){
            out.textContent=value;
            out.parentElement.title=w.name+' · '+w.act+' '+fmtUsd(w.usd)+' · '+value+' 前';
          }
        });
      }
      moveCA(v);
      return v.node;
    }
    function render(cards,theme,msg) {
      visibleCards=cards;lastMessage=msg;lastTheme=theme;
      if(!host.isConnected)(mount||document.body).append(host);
      if(!mount&&!attached){pageUI=exports;attached=true;globalThis.WtpSideHost?.apply();globalThis.WtpPve?.dock(dock)}
      board.classList.toggle('light',theme==='light');
      opts=GP.options(api.cfg().resonanceOptions);
      const list=cards.filter(c=>!c.hidden);
      if(!prefs.hidden){
        count.hidden=restore.hidden=fold.hidden=body.hidden=true;
        if(previousNodes.length){body.replaceChildren();previousNodes=[];}
        hint.textContent='设置';paintSettings?.();place();return;
      }
      fold.hidden=false;
      restore.hidden=list.length===cards.length;
      count.hidden=!list.length;count.textContent=String(list.length);
      body.hidden=folded??!list.length;
      if(body.hidden&&previousNodes.length){body.replaceChildren();previousNodes=[];}
      hint.textContent=body.hidden?'':GP.duration(opts.windowSec)+' · ≥ '+opts.threshold+' 钱包';
      fold.title=body.hidden?'展开共振面板':'收起共振面板';
      fold.setAttribute('aria-label',fold.title);
      if(fold.getAttribute('aria-expanded')!==String(!body.hidden)){
        fold.setAttribute('aria-expanded',String(!body.hidden));fold.replaceChildren(icon(body.hidden?'down':'up'));
      }
      if(!body.hidden){
        const now=Date.now(), nodes=list.slice(0,limit).map(c=>cardNode(c,now));
        if(list.length>limit){
          const more=button('more','显示更多共振',()=>{limit+=30;render(visibleCards,lastTheme,lastMessage);});
          more.textContent='再显示 '+Math.min(list.length-limit,30)+' 张 · 共 '+list.length+' 张';nodes.push(more);
        }
        if(!nodes.length) {
          if(!body.firstElementChild?.classList.contains('empty'))body.replaceChildren(make('div','empty'));
          body.firstElementChild.textContent=restore.hidden?msg:'当前卡片已隐藏，点上方撤销键恢复';
        } else if(nodes.length!==previousNodes.length||nodes.some((n,i)=>previousNodes[i]!==n)) {
          const pos=body.scrollTop;body.replaceChildren(...nodes);body.scrollTop=pos;
        }
        previousNodes=nodes;
      }
      place();
    }
    function destroy() {
      unbindDensity?.();
      window.removeEventListener('resize',place);
      if(attached)globalThis.WtpPve?.dock(null);
      if(pageUI===exports)pageUI=null;
      host.remove();

    }
    // 只传展示字段和小图，不传原始成交、DOM 或完整配置。
    function snapshot(){
      return {msg:lastMessage,theme:lastTheme,groups:api.groups?.()||[],stats:api.stats?.()||'',
        cards:visibleCards.filter(c=>!c.hidden).map(c=>{
          const {key,chain,ca,symbol,ts,latest,side,live,buyers,closed,pad,cap,badgeLabel,revision}=c;
          return {key,chain,ca,symbol,ts,latest,side,live,buyers,closed,pad,cap,badgeLabel,revision,
            logoSrc:raster(c.logo)||c.logoURL||'',badgeIconSrc:c.badgeIcon&&(raster(c.badgeIcon)||c.badgeURL)||'',
            wallets:Array.from(c.wallets,([address,{name,color,act,usd,ts}])=>[address,{name,color,act,usd,ts}])};
        })};
    }
    const exports={render,destroy,snapshot,hide(on,out){
      const show=!on&&host.style.display==='none';
      host.style.display=on?'none':'';recall.hidden=!out;
      if(show)place();
    }};
    return exports;
  }


  function create({fmtUsd,navigateToken,findLogo,themeOf,displayName,chainLabel,cardMarketCap,formatCap}){
    const market=(row,it)=>(row&&cardMarketCap(row))||formatCap(it.market_cap);
    const book=R.create(),pending=new Map(),missing=new Map(),warming=new Map();
    let ui,active=false,config,scope=null,options=GP.options(),chosen=null,dirty=true;
    let now=0, start=0, lastDraw=0, nextFlush=0, generation=0, lastBatch=0;
    let dbState='仅内存',loading=false,reading=false,lastRead=0,lastSound=0;
    let rosterData=new Map(),groups=[],rosterKey='',filterKey='',scopeKey='';
    const logos=new Map();
    function rememberImage(key,raw){
      if(!raw||logos.has(key))return;
      const url=imageURL(raw);
      if(!url)return;
      logos.set(key,url);
      if(logos.size>3000)logos.delete(logos.keys().next().value);
    }
    let scan=true,afterWarm=true,refresh=true,batch=[],sources=new Map();
    const canStore=()=>!!(chrome.runtime?.id && !chrome.extension?.inIncognitoContext && chrome.runtime?.getManifest && chrome.runtime?.sendMessage);
    const send=payload=>chrome.runtime.sendMessage({type:'wtp-history',...payload});
    // 只缓存确实有成交的 GMGN 钱包显示名。名单是否有效始终由原分组流程决定。
    const notes=new Map(),changedNotes=new Map();
    let saveTimer,expiry=Infinity,notesDirty=false;
    function label(maker,raw){
      const name=typeof raw==='string'?raw.trim().slice(0,100):'';
      if(!name||name==='?'||name==='—')return '';
      const s=maker.startsWith('0x')?name.toLowerCase():name;
      if(s===maker)return '';
      const pieces=s.split(/(?:…+|\.{2,}|\*{2,})/);
      return pieces.length===2&&maker.startsWith(pieces[0])&&maker.endsWith(pieces[1])?'':name;
    }
    function sendNotes(msg){
      return chrome.runtime.sendMessage({type:'pinky-labels',...msg});
    }
    async function loadNotes(){
      if(!canStore())return;
      const epoch=generation;
      try{
        const r=await sendNotes({op:'read'});
        if(epoch!==generation||!Array.isArray(r?.rows))return;
        for(const saved of r.rows){
          if(saved.expires<=Date.now()||notes.has(saved.maker)||!label(saved.maker,saved.name))continue;
          notes.set(saved.maker,{...saved,rank:0});
          expiry=Math.min(expiry,saved.expires);
          notesDirty=dirty=true;
        }
      }catch{}
    }
    function saveNotes(){
      clearTimeout(saveTimer);saveTimer=null;
      if(!changedNotes.size||!canStore())return;
      const rows=Array.from(changedNotes.values(),({maker,name,scope,expires})=>({maker,name,scope,expires}));
      changedNotes.clear();
      try{sendNotes({op:'put',rows}).catch(()=>{});}catch{}
    }
    function remember(hit,maker,value,ts,rank){
      const name=label(maker,value);
      if(!name)return;
      const until=Math.min(now,ts*1000)+R.TTL;
      if(!(until>now))return;
      const prev=notes.get(maker);
      const same=prev&&prev.scope===hit.scope&&prev.expires>now;
      if(same && (rank<prev.rank || (rank===prev.rank&&rank<4&&until<prev.expires)))return;
      const expires=same?Math.max(prev.expires,until):until;
      if(same && name===prev.name && expires===prev.expires){prev.rank=rank;return;}
      const record={maker,scope:hit.scope,name,expires,rank};
      notes.set(maker,record);
      expiry=Math.min(expiry,expires);
      notesDirty=dirty=true;
      if(hit.scope!=null&&canStore()){
        changedNotes.set(maker,record);
        if(changedNotes.size>=500)saveNotes();
        else if(!saveTimer)saveTimer=setTimeout(saveNotes,300);
      }
    }
    function display(hit,maker){
      if(hit.custom)return hit.custom;
      const note=notes.get(maker);
      const valid=note&&note.expires>now&&hit.scope===note.scope;
      // 用户写的 GMGN 备注表优先于自动昵称，临时记录只能作为兜底。
      if(valid&&note.rank===5)return note.name;
      return hit.name||(valid?note.name:'')||'';
    }
    function refreshLabels(cards){
      if(!notesDirty)return;
      // 仅重绘名字，不走买卖去重、计数、清仓和声音流程。
      for(const c of cards)for(const w of c.wallets.values()){
        const hit=rosterData.get(w.maker);
        if(!hit)continue;
        const name=display(hit,w.maker)||w.maker.slice(0,4)+'…'+w.maker.slice(-4);
        if(name!==w.name){w.name=name;c.revision++;}
      }
      notesDirty=false;
    }
    function resolve(e){
      if(scope&&!scope.has(e.chain))return;
      const hit=rosterData.get(e.maker);
      if(!hit)return;
      if(chosen&&!hit.keys.some(id=>chosen.has(id)))return;
      if(hit.name)remember(hit,e.maker,hit.name,e.ts,4);
      return {color:hit.color,name:display(hit,e.maker)};
    }
    function roster(pageGroups,walletG,walletN,rules,extras){
      const data=new Map(),groupMap=new Map();
      for(const g of pageGroups)groupMap.set('g:'+g.id,{key:'g:'+g.id,name:g.name,info:(g.chain?g.chain.toUpperCase()+' ':'')+g.count});
      for(const [addr,ids] of walletG){
        const keys=[...ids].map(id=>'g:'+id);
        const entry={keys,scope:JSON.stringify(keys.slice().sort()),name:label(addr,walletN.get(addr)),color:''};
        data.set(addr,entry);
      }
      if(Array.isArray(extras))for(const entry of extras){
        const [a,name]=Array.isArray(entry)?entry:[entry,''];
        if(typeof a==='string'&&/^(0x[a-f0-9]{40}|[1-9A-HJ-NP-Za-km-z]{30,50})$/.test(a)&&!data.has(a))
          data.set(a,{keys:[],scope:'[]',name:label(a,name),color:''});
      }
      // 追踪名单与单笔提醒的开关、方向和金额独立。颜色仍优先使用靠前的提醒组。
      for(const rule of rules){
        const isCustom=rule.src==='custom';
        const key=isCustom?'c:'+rule.id:'g:'+GP.resolveGroup(pageGroups,rule)?.id;
        if(isCustom){
          const members=new Set();
          for(const line of String(rule.list||'').split('\n')){
            let [addr,...label]=line.trim().split(/[\s,，]+/);
            if(!/^(0x[a-f0-9]{40}|[1-9A-HJ-NP-Za-km-z]{30,50})$/i.test(addr))continue;
            if(addr.startsWith('0x'))addr=addr.toLowerCase();
            if(members.has(addr))continue;
            members.add(addr);
            if(!data.has(addr))data.set(addr,{keys:[],name:'',color:''});
            const w=data.get(addr);w.keys.push(key);
            if(!w.custom)w.custom=label.join(' ').slice(0,100);
          }
          groupMap.set(key,{key,name:rule.label||'自定义名单',info:'自定义 '+members.size});
        }
        for(const hit of data.values()){
          if(!hit.keys.includes(key))continue;
          if(!hit.color || (rule.on && !hit.on)){hit.color=rule.color;hit.on=rule.on;}
        }
      }
      const signature=JSON.stringify([...data]);
      groups=[...groupMap.values()];
      if(signature!==rosterKey){
        // 分组或姓名变化后允许新页面的备注优先。未匹配到当前名单的地址始终不展示。
        for(const [addr,note] of notes){
          const next=data.get(addr);
          if(next&&next.scope!==note.scope){notes.delete(addr);changedNotes.delete(addr);}
          else if(rosterData.get(addr)?.name!==next?.name)note.rank=0;
        }
        rosterKey=signature;rosterData=data;refresh=dirty=scan=true;
      }
    }
    function stats(){
      const s=book.stats(Date.now());
      const age=s.age>=60?Math.floor(s.age/60)+' 分 '+s.age%60+' 秒':s.age+' 秒';
      return dbState+' · '+s.size+' 笔'+(s.size?' · 最早 '+age+'前':'')+(s.limited||s.size>=R.LIMIT?' · 已达上限':'');
    }
    let layout;
    const api={chainLabel,navigateToken,cfg:()=>config,groups:()=>groups,stats,layout:()=>layout,
      resize(width,persist){
        layout=GP.panelLayout({...layout,width});
        if(!persist)return;
        // 仅在结束拖动时写一次，避免每个像素都刷新所有标签页的监控名单。
        try{chrome.storage.local.set({resonanceLayout:layout}).catch(()=>{});}catch{}
      },
      async save(value,appearance){
        const next=GP.panelLayout(appearance);
        await chrome.storage.local.set({resonanceOptions:value,resonanceLayout:next});
        layout=next;
        if(!active)return;
        config={...config,resonanceOptions:value};dirty=scan=refresh=true;
      }
    };
    async function restore(merge=false){
      if(!canStore()||reading)return;
      const epoch=generation;
      reading=true;
      if(!merge){loading=true;dbState='读取中';}
      lastRead=Date.now();
      try{
        let after=null;
        do{
          const r=await send({op:'read',after});
          if(epoch!==generation)return;
          if(!r?.ok||!Array.isArray(r.rows))throw Error();
          const t=Date.now();
          for(const e of r.rows){
            e.chain=R.network(e.chain)||e.chain;
            rememberImage(e.chain+':'+e.ca,e.logo);
            book.push(e,t);
          }
          after=r.after;
        }while(after);
        dbState='本地缓存';
      }catch{if(epoch===generation)dbState='仅内存';}
      finally{if(epoch===generation){dirty=true;if(!merge)refresh=true;loading=reading=false;}}
    }
    function flush(force=false){
      if(!canStore())return;
      const t=Date.now();
      if(!force && t<nextFlush && pending.size<500)return;
      nextFlush=t+30000;
      if(!pending.size)return;
      const epoch=generation;
      const records=[...pending.values()].filter(e=>e.ts*1000>t-R.TTL&&book.records.has(e.k));
      pending.clear();
      for(let i=0;i<records.length;i+=500){
        const rows=records.slice(i,i+500);
        const retry=()=>{
          if(epoch!==generation)return;
          dbState='仅内存';
          for(const e of rows)if(!pending.has(e.k)&&book.records.has(e.k))pending.set(e.k,e);
        };
        // 离开页面时同步提交消息，由扩展进程等待事务结束。
        try{
          send({op:'put',rows:rows.map(({name,color,...fields})=>fields)}).then(r=>{
            if(!r?.ok)retry();else if(epoch===generation)dbState='本地缓存';
          },retry);
        }catch{retry();}
      }
    }
    function onHide(){if(active){saveNotes();flush(true);}}
    window.addEventListener('pagehide',onHide);
    // The previous tab flushes on hide. Merge after it has had a chance to
    // commit. Preserve this tab's live cards, hidden state and alert warmup.
    let syncTimer;
    document.addEventListener('visibilitychange',()=>{
      clearTimeout(syncTimer);
      if(document.hidden){onHide();return;}
      scan=true;
      syncTimer=setTimeout(()=>{if(active&&!document.hidden)restore(true);},650);
    });
    function reset(){
      clearTimeout(syncTimer);
      if(active)flush(true);
      clearTimeout(saveTimer);saveTimer=null;
      notes.clear();changedNotes.clear();notesDirty=false;expiry=Infinity;
      ui?.destroy();ui=null;generation++;book.clear();warming.clear();pending.clear();missing.clear();
      active=loading=reading=false;dirty=refresh=scan=afterWarm=true;
      logos.clear();scope=null;scopeKey=rosterKey=filterKey='';rosterData.clear();groups=[];batch=[];sources.clear();
      lastDraw=lastRead=lastSound=nextFlush=0;
    }
    let chainSource='',rowChains=null;
    function begin(cfg,hasRows,hasWalletTab,tracking){
      if(!cfg.enabled || (!hasRows&&!hasWalletTab&&!/\/follow(?:\/|$)/.test(location.pathname))){
        if(active)reset();return;
      }
      config=cfg;layout??=GP.panelLayout(cfg.resonanceLayout);now=Date.now();batch=[];sources.clear();
      if(!active){
        active=true;start=now;loadNotes();restore();
      }
      if(now>=expiry){
        expiry=Infinity;
        for(const [maker,entry] of notes){
          if(entry.expires<=now){notes.delete(maker);changedNotes.delete(maker);dirty=notesDirty=true;}
          else expiry=Math.min(expiry,entry.expires);
        }
      }
      if(cfg.resonance&&!ui){
        ui=createUI(api,fmtUsd);dirty=refresh=scan=true;start=now;
        if(now-lastRead>30000)restore();
      }else if(!cfg.resonance && ui){ui.destroy();ui=null;flush(true);}
      options=GP.options(cfg.resonanceOptions);
      const signature=JSON.stringify(options);
      if(filterKey!==signature){
        chosen=options.groups===null?null:new Set(options.groups);
        filterKey=signature;dirty=refresh=scan=true;
      }
      chainSource=tracking?.source||'';
      rowChains=tracking?new Set():null;
      const sel=tracking?tracking.chains:selected(),signature2=tracking?'win|'+tracking.signature:sel?[...sel].sort().join(','):'*';
      if(signature2!==scopeKey){
        if(scope&&sel)for(const net of sel)if(!scope.has(net))warming.set(net,now+2500);
        missing.clear();
        scope=sel;scopeKey=signature2;dirty=refresh=scan=true;
      }
      for(const [k,t] of warming)if(t<=now)warming.delete(k);
      for(const [k,t] of missing)if(now-t>30000)missing.delete(k);
    }
    let nextHistory=0;
    function needHistory(warm,hasRows=true){
      if(!active || !rosterData.size)return false;
      if(!warm && afterWarm){afterWarm=false;scan=true;}
      // Off-screen trades can arrive after initial hydration. Recheck the
      // loaded list on a bounded cadence even when the roster hasn't changed.
      if(!scan&&(!hasRows||now<nextHistory))return false;
      nextHistory=hasRows?now+(document.hidden?20000:6000):0;
      scan=false;return true;
    }
    function observe(row,it,fresh){
      if(!active||it.amount_usd<0||it.timestamp*1000<=now-R.TTL||it.timestamp*1000>now+1000)return;
      const chain=R.network(it.chain);
      if(rowChains&&row&&chain&&rowChains.size<16)rowChains.add(chain);
      if(!chain || (scope&&!scope.has(chain)))return;
      const maker=it.maker.startsWith('0x')?it.maker.toLowerCase():it.maker;
      const hit=rosterData.get(maker);
      if(!hit || R.family(maker)!==(chain==='sol'||chain==='tron'?chain:'evm'))return;
      const id=it.id===':'+it.maker?'time:'+it.timestamp+':'+it.amount_usd:it.id;
      const ca=R.asset(chain,[it.base_address]),shortKey=chain+':'+id+':'+maker;
      if(!ca){
        if(row&&missing.size<500&&!missing.has(shortKey))missing.set(shortKey,now);
        return;
      }
      const late=missing.delete(shortKey);
      const k=R.identity({id,chain,maker,ca,side:it.side}),key=chain+':'+ca;
      rememberImage(key,it.logo);
      if(row&&!logos.has(key)){
        const img=findLogo(row,it);
        rememberImage(key,img?.currentSrc||img?.src);
      }
      const known=book.records.get(k);
      if(row){
        const old=sources.get(key);
        if(!old||old.it.timestamp<it.timestamp)sources.set(key,{row,it,k});
      }
      const checkRow=row&&(!known?.checked||now-known.checked>1800);
      // 即使数据库已经收录这笔成交，也可从迟到的成交行或虚拟列表中拿到名字。
      if(!known||!row||checkRow){
        if(label(maker,it.mark))remember(hit,maker,it.mark,it.timestamp,5);
        else if(hit.name)remember(hit,maker,hit.name,it.timestamp,4);
        else if(!hit.custom)remember(hit,maker,displayName(row,it),it.timestamp,row?2:1);
      }
      if(known){
        if(!known.logo&&logos.has(key)){
          known.logo=logos.get(key);
          if(canStore())pending.set(k,known);
        }
        if(checkRow){
          known.checked=now;
          const pad=chain==='bsc'?launchpad(row,it.pad,findLogo(row,it)||null):'';
          const label=badge(row)?.label||'';
          const cap=market(row,it);
          if((!known.pad&&pad)||label!==known.badgeLabel||cap!==known.cap){
            if(pad)known.pad=pad;known.badgeLabel=label;known.cap=cap;
            book.touch(known);dirty=true;
            if(canStore())pending.set(k,known);
          }
        }
        return;
      }
      const pad=chain==='bsc'?(row?launchpad(row,it.pad,findLogo(row,it)||null):it.pad):'';
      const e={id,chain,ca,maker,side:it.side,usd:it.amount_usd,ts:it.timestamp,
        pad,logo:logos.get(key)||'',symbol:it.symbol,cap:market(row,it),badgeLabel:row?badge(row)?.label||'':'',
        act:it.side==='buy'?(it.is_open_or_close?'建仓':'买入'):(it.is_open_or_close?'清仓':'卖出')};
      const live=!!(ui&&row&&(fresh||late||it.id===':'+it.maker)&&!loading&&!warming.has(chain)&&now>=start+2500&&
        it.timestamp*1000>=start-1000&&now-it.timestamp*1000<30000);
      batch.push({e,live,key,row,it});
    }
    function end(rows){
      if(!active)return;
      if(refresh){book.configure(options,resolve);refresh=false;dirty=true;}
      const realtime=[];let sounded=null;
      // 同秒的成交依照原列表顺序回放。优先使用可见行提供的标签。
      const seen=new Set();
      batch=batch.filter(b=>{
        const k=R.identity(b.e);if(seen.has(k))return false;
        seen.add(k);return true;
      });
      const sorted=batch.reverse().sort((a,b)=>a.e.ts-b.e.ts);
      lastBatch=Math.max(lastBatch,now*1000);
      for(const b of sorted){
        b.e.ord=++lastBatch;
        if(b.live){realtime.push(b);continue;}
        const saved=book.push(b.e,now);
        if(saved){if(canStore())pending.set(saved.k,saved);dirty=true;}
      }
      batch=[];
      const due=now-lastDraw>=900;
      if(!dirty&&!due&&!realtime.length){sources.clear();flush();return;}
      let cards=book.list(now);
      if(realtime.length){
        const before=new Map(),changed=[];
        for(const b of realtime){
          const prev=book.tokens.get(b.key);
          if(!before.has(b.key))before.set(b.key,prev&&{live:prev.live,wallets:prev.wallets});
          const saved=book.push(b.e,now);
          if(!saved)continue;
          if(canStore())pending.set(saved.k,saved);
          if(resolve(saved))changed.push(b);
        }
        cards=book.list(now);
        if(ui&&!loading&&globalThis.WtpUsage){
          for(const [key,prev] of before){
            const next=book.tokens.get(key);
            if(!prev?.live&&next?.live&&!next.hidden)globalThis.WtpUsage.record('resonance_hit');
          }
        }
        if(ui&&options.audio&&!loading){
          for(const {key,e,it} of changed){
            const was=before.get(key), c=book.tokens.get(key);
            if(!c||c.hidden)continue;
            const prev=was?.wallets.get(e.maker),w=c.wallets.get(e.maker);
            if(!w)continue;
            const buy=e.side==='buy'&&e.usd>=options.minUsd;
            const triggered=buy&&c.live&&!was?.live;
            const more=buy&&was?.live&&c.live&&!prev&&options.more;
            const exit=options.exit&&e.act==='清仓'&&prev&&prev.act!=='清仓'&&w.act==='清仓';
            if((triggered||more||exit)&&now-lastSound>=350){
              window.__gmgnSounds?.play(options.tone,config.volume??.7);
              sounded=it;lastSound=now;break;
            }
          }
        }
      }
      refreshLabels(cards);
      flush();lastDraw=now;dirty=false;
      if(ui){
        for(const c of cards)if(!c.logoURL)c.logoURL=logos.get(c.key)||'';
        for(const c of cards.slice(0,60)){
          const src=sources.get(c.key);
          if(src&&src.it.id===c.id&&((src.it.maker.startsWith('0x')?src.it.maker.toLowerCase():src.it.maker)===c.latest))
            refreshMedia(c,src.row,src.it,findLogo);
        }
        const msg=loading?'正在回溯最近 1 小时成交':!rosterData.size?'正在等待 GMGN 追踪名单':
          !rows?'等待 GMGN 追踪列表':'等待 '+GP.duration(options.windowSec)+'内有 '+options.threshold+' 个钱包买入同一代币';
        ui.render(cards,themeOf(),msg);
      }
      sources.clear();return sounded;
    }
    function info(){
      if(!active)return '';
      const listed=[...book.tokens.values()];
      return (scope?[...scope].join(', ').toUpperCase()||'未选链':'跟随可见成交')+
        ' · '+listed.length+' 张卡 · '+listed.filter(c=>c.badgeLabel||c.badgeIcon).length+' 个底池标签 · '+
        missing.size+' 笔待补地址 · '+stats()+(chainSource?' · 选链来源 '+chainSource:'')+
        (rowChains?.size?' · 列表链 '+[...rowChains].join(', ').toUpperCase():'');
    }
    return {begin,roster,observe,needHistory,end,reset,info};
  }
  return {create,createUI,imageURL,sideImage,sideSnapshot:()=>pageUI?.snapshot(),hideOnPage:(on,out)=>pageUI?.hide(on,out),
    pageNetwork(){
      const net=R.network(location.pathname.split('/')[1]);
      if(R.knownNetwork(net))return net;
      const nets=selected();return nets?.size===1?[...nets][0]:'';
    }};
})();
