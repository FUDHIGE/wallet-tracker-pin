// Shared by the read-only service worker and Wallet Finder. Market metadata
// never participates in address identity, ranking, profit or eligibility.
(()=>{
  'use strict';
  const networks=globalThis.MnEvmNetworks;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Chain stripes use the same family as the resonance and group cards.
  // Foreground colors come from the day/night table in evm-networks.js.
  const stripes={
    bsc:'#f0b90b',xlayer:'light-dark(#303840,#d2dae3)',ink:'#9050ff',eth:'#627eea',
    base:'light-dark(#0000ff,#3c8aff)',robinhood:'light-dark(#83b400,#c1fa18)',
    arbitrum:'#28a0f0',hyperevm:'#30c89e',avalanche:'#e84142',stable:'#39bd87',arc:'#307bec',elysium:'#ba6bdf'
  };
  const keys={
    bsc:['#f5bd05','#211907','M12 2 18 8 15.8 10.2 12 6.4 8.2 10.2 6 8ZM2 12l2.4-2.4L6.8 12l-2.4 2.4ZM9 12l3-3 3 3-3 3ZM17.2 12l2.4-2.4L22 12l-2.4 2.4ZM6 16l2.2-2.2 3.8 3.8 3.8-3.8L18 16l-6 6Z'],
    xlayer:['#101010','#fff','M4 4h5l3 4 3-4h5l-6 8 6 8h-5l-3-4-3 4H4l6-8Z'],
    ink:['#7132f5','#fff','M9 4h6v4H9zm0 6h6v10H9z'],
    eth:['#637de8','#fff','M12 2 5.7 12.1 12 15.6l6.3-3.5Zm0 15-6.2-3.6L12 22l6.2-8.6Z'],
    base:['#1353ff','#fff','M4 4h16v16H4Z'],
    robinhood:['#c1fa18','#162809'],arbitrum:['#24364b','#8dd5ff'],hyperevm:['#92edda','#112f29'],
    avalanche:['#e84142','#fff','M11 3 2 19h8l5-9Zm6 9-4 7h8Z'],
    stable:['#247a6d','#fff'],arc:['#869bff','#0e1541'],elysium:['#a56bff','#fff']
  };
  function style(k){
    const id=networks.normalize(k),[night,day]=networks.shades[id]||['#c3cdc8','#41584f'];
    return `--brand:${stripes[id]||'var(--mut)'};--tone:light-dark(${day},${night});--soft-brand:color-mix(in srgb,var(--brand) 10%,var(--card));`;
  }
  function net(k){
    const id=networks.normalize(k),[bg,fg,d]=keys[id]||['#55615d','#fff'];
    const icon=d?`<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`:networks.labels[id]?.[0]||'?';
    return `<span class="tbNet" aria-hidden="true" style="background:${bg};color:${fg}">${icon}</span>`;
  }
  const text=v=>typeof v==='string'&&v.length<=48&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v)?v.trim():'';
  const ticker=v=>{
    const s=text(v);
    return /^[\p{L}\p{M}\p{N}\p{Extended_Pictographic} $._-]{1,24}$/u.test(s)&&!/^0x[\da-f]+$|^(?:null|unknown|undefined|none|-)$/i.test(s)?s:'';
  };
  // No external hosts, credential-bearing URLs, SVGs, data URLs or redirect
  // parameters. Only accept static GMGN image paths, ignoring CDN size options.
  function image(raw){
    if(typeof raw!=='string'||raw.length>1024||!/^(https:\/\/|\/(?!\/))/i.test(raw)||/[\s\\<>"'`]/u.test(raw))return '';
    try{
      const u=new URL(raw,'https://gmgn.ai');
      if(u.protocol!=='https:'||u.username||u.password||u.port||!/(^|\.)(gmgn\.ai|gmgnstatic\.com)$/i.test(u.hostname))return '';
      if(!/^\/[a-z0-9_./@~-]+$/i.test(u.pathname)||/\/(?:api|v\d+|login|auth|redirect|oauth)(?:\/|$)/i.test(u.pathname))return '';
      if(!/\.(png|webp|jpe?g|gif|avif)$/i.test(u.pathname)&&!/^\/defi\/images\/(?:[\w-]+\/)*[\w-]+$/i.test(u.pathname))return '';
      return u.origin+u.pathname;
    }catch{return ''}
  }
  function platform(v){
    const raw=text(v?.name??v);
    if(/^(?:bn[._ -]?)?four[._ -]?meme(?:_agent)?$|^four_xmode_agent$/i.test(raw))return 'Four.meme';
    if(/^flap(?:[._-]?sh|_(?:stocks|aioracle|pve))?$/i.test(raw))return 'Flap';
    return /^(?:[a-z][a-z0-9_. -]{0,23})$/i.test(raw)&&!/^(?:null|unknown|undefined|none|pool_.*)$/i.test(raw)?raw:'';
  }
  const sole=set=>set.size===1?[...set][0]:'';
  function meta(row){
    if(!row||typeof row!=='object')return {};
    const launch=new Set(),quotes=new Set(),out={};
    for(const r of [row.token,row]){
      if(!r||typeof r!=='object')continue;
      if(!out.logo){
        for(const v of [r.logo,r.logo_url,r.token_logo]){
          const src=image(v);if(src){out.logo=src;break}
        }
      }
      // An exchange, the contract's suffix and the token symbol are not
      // evidence of a launch platform or quote asset.
      for(const v of [r.launchpad_platform,r.launchpad,r.launchpad_name,r.launch_platform,r.launchpad_type,r.origin_launchpad,r.platform]){
        const p=platform(v);if(p)launch.add(p);
      }
      for(const v of [r.pool?.quote_symbol,r.pool?.quote_token?.symbol,r.quote_symbol,r.quote_token_symbol,r.quote_token?.symbol,r.pool]){
        const q=ticker(v);if(q)quotes.add(q);
      }
    }
    if(sole(launch))out.platform=sole(launch);
    if(sole(quotes))out.pool=sole(quotes);
    return out;
  }
  function tint(t){
    const k=networks.normalize(t?.k??t?.chain);
    const pad=k==='bsc'?meta(t).platform:null;
    const [color,bg]=pad==='Flap'?['light-dark(#6336b8,#cebfff)','color-mix(in srgb,light-dark(#7b59ff,#967aff) 16%,var(--card))']:
      pad==='Four.meme'?['light-dark(#28630c,#a0fc79)','color-mix(in srgb,#6cff32 12%,var(--card))']:['var(--tone)','var(--soft-brand)'];
    return style(k)+`--asset:${color};--wash:${bg};`;
  }
  function token(t){
    const {logo}=meta(t),letter=Array.from(text(t?.symbol))[0];
    const fallback=letter?esc(letter):net(t?.k??t?.chain);
    const img=logo?`<img loading="lazy" decoding="async" draggable="false" alt="" referrerpolicy="no-referrer" src="${esc(logo)}">`:'';
    return `<span class="tbToken" aria-hidden="true" style="${tint(t)}">${fallback}${img}</span>`;
  }
  function badge(t){
    const {pool,platform:pad}=meta(t);
    const label=(cl,kind,s)=>s?`<span class="${cl}" title="${kind} · ${esc(s)}">${esc(s)}</span>`:'';
    return label('tbPool','底池',pool)+label('tbPad','平台',pad);
  }
  // Keep the local fallback visible on network failure or a missing thumbnail.
  if(typeof document!=='undefined'){
    document.addEventListener('error',e=>{
      const el=e.target;
      if(el?.matches?.('.tbToken > img'))el.remove();
    },true);
  }
  globalThis.MnTraceBrand=Object.freeze({style,net,meta,tint,token,badge});
})();
