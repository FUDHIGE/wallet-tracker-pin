(()=>{
  'use strict';
  if(window!==window.top||chrome.extension.inIncognitoContext)return;
  const ext=location.protocol==='chrome-extension:',embedded=ext&&!!globalThis.Tide,desk=embedded||ext&&location.pathname==='/callout.html';
  if(!ext&&globalThis.WtpCallout?.connected?.())return;
  const ask=async(op,args={})=>{
    const r=await chrome.runtime.sendMessage({callModule:1,op,...args});
    if(!r?.ok)throw Error(r?.message||'请刷新页面后重试');
    return r.data;
  };
  const addr=a=>/^0x[\da-f]{40}$/i.test(a)&&!/^0x0+$/i.test(a);
  const keyOf=token=>CallNet.key(token?.chain,token?.ca);
  const family=CallNet.chains.length===1?CallNet.label(CallNet.chains[0]):'EVM';
  // A token-specific URL is never allowed to fall back to a same-address token.
  function hashTarget(){
    const hash=location.hash.slice(1);
    if(!hash||hash==='ai')return '';
    const split=hash.lastIndexOf(':');
    return split>0&&CallNet.key(hash.slice(0,split),hash.slice(split+1))||'invalid';
  }
  let cfg={},recent=new Map(),started=Date.now()/1000;
  async function config(){
    const {callCfg,enabled}=await chrome.storage.local.get(['callCfg','enabled']);
    const previous=cfg;
    cfg={...callCfg,on:globalThis.WtpContentAccess?.open!==false&&callCfg?.on!==false&&addr(callCfg?.wallet)&&enabled!==false};
    if(!cfg.on||!previous.on||cfg.wallet!==previous.wallet){recent.clear();started=Date.now()/1000;hide(true)}
  }
  function logoURL(raw){
    if(typeof raw!=='string'||raw.length>512)return '';
    const url=raw.startsWith('//')?'https:'+raw:raw;
    return /^https:\/\/(?:[\w-]+\.)*gmgn\.ai\//i.test(url)?url:'';
  }
  globalThis.WtpContentAccess?.on(()=>config().catch(()=>{}));
  const hook={
    connected:()=>!!chrome.runtime?.id,
    monitoring:()=>!!cfg.on&&globalThis.WtpContentAccess?.open===true,
    matches:w=>!!cfg.on&&!!CallNet.normalize(w?.net)&&typeof w.address==='string'&&w.address.toLowerCase()===cfg.wallet,
    pick:async(w,ca,symbol,logo)=>{
      if(!hook.matches(w)||!CallNet.address(ca))return;
      const wallet=cfg.wallet,chain=CallNet.normalize(w.net),key=CallNet.key(chain,ca);
      ca=ca.toLowerCase();
      try{
        const data=await ask('pick',{wallet,chain,ca,symbol,logo:logoURL(logo)});
        if(!data?.saved||wallet!==cfg.wallet)return;
        if(embedded){Tide.show('compose');await open(key,true)}
        else if(ext){
          const r=await ask('desk',{ca,chain});
          if(r?.inline&&new URLSearchParams(location.search).get('side')!=='1')window.close();
        }else await open(key,true);
      }catch(e){console.warn('喊单面板未打开',e.message)}
    },
    observe:(t,findLogo)=>{
      let chain=CallNet.normalize(t?.chain);
      if(!chain&&(!t?.chain||t.chain==='evm')&&Array.isArray(t?.calloutNetworks))
        chain=CallNet.normalize(t.calloutNetworks[0]);
      // A recycled GMGN row can briefly show a new link and the previous trade.
      // Any explicit chain disagreement must be resolved before de-duplication.
      if(t?.calloutAddressConflict)return;
      if(t?.calloutNetworks!==undefined&&(!Array.isArray(t.calloutNetworks)||
         t.calloutNetworks.some(n=>CallNet.normalize(n)!==chain)))return;
      if(!cfg.on||typeof t?.maker!=='string'||!chain||t.maker?.toLowerCase()!==cfg.wallet||!addr(t.base_address)||
         !Number.isFinite(t.timestamp)||t.timestamp<=Date.now()/1000-86400)return;
      const ca=t.base_address.toLowerCase();
      const id=!t.id||t.id===':'+t.maker?t.timestamp+'|'+t.amount_usd:t.id;
      const key=CallNet.key(chain,ca)+'|'+id+'|'+t.side;
      // A logo can load after its trade. A repeated trade only fills missing artwork.
      const prev=recent.get(key);
      if(prev?.logo)return;
      if(prev&&Date.now()-prev.at<1500)return;
      let logo=logoURL(t.logo);
      if(!logo){
        const el=findLogo?.();
        logo=logoURL(el?.currentSrc)||logoURL(el?.src);
      }
      recent.set(key,{logo,at:Date.now()});
      if(prev&&!logo)return;
      if(recent.size>4000)recent.delete(recent.keys().next().value);
      ask('trade',{wallet:cfg.wallet,maker:t.maker.toLowerCase(),chain,ca,id,side:t.side,symbol:t.symbol,usd:t.amount_usd,ts:t.timestamp,logo,
        silent:!!prev||t.timestamp<=started}).catch(()=>recent.delete(key));
    }
  };
  globalThis.WtpCallout=hook;
  if(ext&&!desk){
    const b=document.createElement('button');
    b.className='ib';b.title='Pump 快捷喊单 · 最近买入与设置';b.setAttribute('aria-label',b.title);
    b.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 9h5l10-5v16L9 15H4zM6 15l2 5h3l-2-5M9 9v6"/></svg>';
    b.onclick=async()=>{
      const r=await ask('desk',{preferPage:true});
      if(r?.inline&&new URLSearchParams(location.search).get('side')!=='1')window.close();
    };
    document.querySelector('#theme')?.before(b);
  }
  const host=document.createElement('div'),root=host.attachShadow({mode:'closed'});
  globalThis.WtpLang?.watch(root);
  globalThis.WtpDensity?.listen(mode=>{
    if(mode==='comfort'||mode==='large')host.dataset.density=mode;
    else delete host.dataset.density;
  });
  host.style.cssText=desk?'display:block;min-width:0':'all:initial!important;display:none!important;position:fixed!important;z-index:2147483646!important;top:78px!important;right:18px!important;width:min(365px,calc(100vw - 30px))!important';
  root.innerHTML=`<style>
    :host{--bg:light-dark(#fff,#1b2221);--ink:light-dark(#151d1c,#f2f5f4);--soft:light-dark(#edf1ef,#252d2b);--line:light-dark(#e3e8e6,#303936);--dim:light-dark(#62706b,#a2b0ab);--accent:light-dark(#007a58,#64e3b2);--act:color-mix(in srgb,var(--accent) 10%,var(--bg));--field:light-dark(#f4f6f5,#111716);color-scheme:dark}
    :host([light]){color-scheme:light}
    *{box-sizing:border-box}article{background:var(--bg);border:1px solid var(--line);border-radius:16px;color:var(--ink);font:13px/1.5 -apple-system,"PingFang SC",sans-serif;padding:16px;box-shadow:0 12px 34px #0002;max-height:calc(100dvh - 94px);overflow:auto;overscroll-behavior:contain}
    :host([desk]) article{max-height:none;box-shadow:none}
    [hidden]{display:none!important}header,.line,.actions,.coin,label{display:flex;align-items:center;gap:8px}header,.line{justify-content:space-between}header{font-size:15px;margin-bottom:12px}header b{flex:1}button,textarea{font:inherit;color:inherit}button{background:var(--soft);border:0;padding:7px 10px;border-radius:9px;cursor:pointer;font-weight:550}button:disabled{opacity:.48;cursor:default}button:enabled:hover{filter:brightness(1.1)}button:focus-visible,textarea:focus{outline:2px solid var(--accent)}
    #list{display:grid;gap:5px;max-height:175px;overflow:auto}
    .coin{text-align:left;width:100%;min-height:50px;border:1px solid transparent;padding:6px 10px}
    .coin span{flex:1;min-width:0}.coin b,.coin small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .coin[aria-pressed=true]{border-color:var(--accent);background:var(--act);color:var(--accent)}
    small,#note,#empty,#target,#ca,#result{font-size:12px;color:var(--dim);overflow-wrap:anywhere}
    #ca{font:11px/1.5 ui-monospace,monospace;margin:8px 0;user-select:all}
    textarea{border:1px solid var(--line);background:var(--field);padding:10px;resize:vertical;min-height:88px;width:100%;line-height:1.6;display:block;border-radius:10px}
    .under{margin:6px 0 10px;min-height:22px}.plain{background:none;color:var(--accent);font-size:12px;padding:3px}
    input{accent-color:var(--accent);margin:0}#preview{width:28px;height:28px;object-fit:contain;border-radius:7px}
    .actions{margin:12px 0 8px}.actions button{padding:11px 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
    #send{flex:1;background:#65dba5;color:#092a1e;font-weight:700}#target{margin-top:8px}#result:not(:empty){margin-top:8px;color:var(--accent)}#count.bad{color:light-dark(#bd2342,#ff8293)}#gear{white-space:nowrap}#close{font-size:19px;line-height:1;padding:5px 8px}
    #receipt{display:flex;align-items:center;gap:10px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:11px 14px;box-shadow:0 8px 28px #0002;font:13px/1.5 -apple-system,"PingFang SC",sans-serif}
    #summary{flex:1;overflow-wrap:anywhere}#again,#dismiss{flex:none}#dismiss{padding:2px 5px;font-size:17px}
    #empty{padding:20px 5px;line-height:1.9}a{color:var(--accent);text-decoration:none}#file{max-width:100%}
    :host{--primary:#73e0b8;--on:#11251e}
    :host([light]){--primary:#153f34;--on:white}
    :host([inline]){
      --bg:var(--card);--ink:var(--fg);--soft:var(--in);--line:var(--bd);--dim:var(--mut);
      --accent:var(--ok);--primary:var(--cta);--on:var(--contrast)
    }
    :host([inline]) #list:not(:empty){border-color:color-mix(in srgb,light-dark(#946000,#f0b90b) 29%,var(--line))}
    :host([inline]) article{padding:0;background:none;border:0;border-radius:0;overflow:visible;max-height:none;box-shadow:none}
    :host([inline]) header{display:none}
    button,.actions button,#ai,#gear{padding:0 6px;border-radius:6px;line-height:16px;min-height:24px;font-size:12px;font-weight:500}
    .actions #send,.actions #review,#start,#editAgain{padding:0 12px;min-height:30px;border-radius:7px;flex:none;font-size:12px;font-weight:560}
    #send,#review,#start{background:var(--primary);color:var(--on)}
    #send{max-width:64%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    #composeBox,#check,#empty,#list:not(:empty){border-radius:13px;border:1px solid var(--line);background:var(--bg);padding:10px}
    #composeBox{padding-bottom:5px}
    #list:not(:empty){display:flex;flex-direction:column;gap:2px;padding:4px;max-height:225px;scrollbar-width:thin}
    #list:empty{display:none}
    .coin{border:0;padding:6px 7px;min-height:48px;flex:none;background:none;gap:7px}
    .coin i,#tokenMark{font-style:normal;display:grid;place-items:center;border-radius:50%;width:29px;height:29px;flex:none;font:650 14px Arial;color:white;background:#196950}
    .coin:nth-child(3n+2) i{background:#aa5628}.coin:nth-child(3n) i{background:#3765a0}
    .coin:after{content:"";height:14px;width:14px;border-radius:50%;border:1px solid var(--line);flex:none}
    .coin[aria-pressed=true]:after{content:"✓";background:var(--accent);color:var(--bg);text-align:center;font-size:11px;line-height:14px}
    .coin:hover{background:var(--soft)}
    .coin[aria-pressed=true]{background:color-mix(in srgb,var(--accent) 10%,var(--bg));color:var(--ink)}
    .coin small{color:var(--dim);font-size:11px;line-height:16px;font-weight:400}
    .coin>small{max-width:35%;text-align:right;white-space:pre-line}
    .coin b{font-size:13px}
    #tokenMark{width:23px;height:23px;font-size:12px}
    .coin i,#tokenMark{position:relative;overflow:hidden}
    .coin i img,#tokenMark img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit;background:var(--bg)}
    #symbol{font-size:14px;min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #ca{white-space:nowrap;margin:0;font:11px Arial;max-width:41%;overflow:hidden;text-overflow:ellipsis}
    #link{font-size:11px;color:var(--dim);text-decoration:none}
    textarea{background:transparent;resize:vertical;min-height:74px;line-height:1.55;font-size:13px;padding:10px 1px 4px;border:0;resize:none;field-sizing:content}
    textarea:focus{outline:none}
    #composeBox:focus-within{border-color:var(--accent)}
    .under{border-top:1px solid var(--line);margin:0;padding-top:5px;justify-content:flex-start;gap:5px;flex-wrap:wrap}
    .under button,#mediaRow button,#target{font-size:11.5px;padding:0 2px;min-height:24px;color:var(--dim);font-weight:500;background:none}
    #ai{background:none;color:var(--accent);font-size:12px;padding:0;font-weight:560}
    #aiSettings{display:flex;align-items:center;gap:4px}
    #aiSettings:before{content:"";border-left:1px solid var(--line);height:12px;margin-right:3px}
    #count{margin-left:auto;color:var(--dim);font-size:11px;white-space:nowrap}
    #mediaRow{font-size:12px;min-height:36px;gap:4px}
    #mediaRow label{flex:1;gap:4px}
    #mediaRow #preview{width:19px;height:19px;border-radius:50%}
    #listTitle{font-size:12px;color:var(--dim);margin:3px 0 6px;flex-wrap:wrap}
    #listTitle small{font-size:11px}
    .actions{margin:12px 0 0;justify-content:space-between;gap:6px}
    #target{margin:0;text-align:left}
    #target.bound:before{content:"";display:inline-block;vertical-align:2px;width:6px;height:6px;border-radius:50%;background:var(--accent);margin-right:5px}
    #check{overflow-wrap:anywhere}
    #reviewCA{white-space:normal;overflow-wrap:anywhere;user-select:all}
    #chainLabel{max-width:42%;overflow-wrap:anywhere}
    @media(max-width:395px){
      :host([inline]) #coinHead{flex-wrap:wrap;row-gap:3px}
      :host([inline]) #ca{order:1;flex-basis:100%;max-width:100%;white-space:normal;overflow-wrap:anywhere}
      :host([inline]) #ca:before{content:attr(data-chain) " · "}
    }
    #check p{white-space:pre-wrap;margin:10px 0}
    #check small{display:block;line-height:1.55;color:var(--dim)}
    #confirmPicture{width:52px;border-radius:8px}
    #empty{font-size:12px;line-height:1.65}
    #empty b{display:block;font-size:14px;color:var(--ink);margin-bottom:5px}

    button:enabled:hover,.plain:enabled:hover{filter:brightness(.95);color:var(--accent);background:var(--soft)}
    button:disabled{opacity:.52}
    :host([inline]) #receipt{padding:10px;box-shadow:none}
   :host([lang=en]) #mediaRow,:host([lang=en]) .under{flex-wrap:wrap;gap:5px}
 :host([lang=en]) #mediaRow button,:host([lang=en]) .under button{font-size:11.5px;padding-inline:2px}
 :host([lang=en]) #ack,:host([lang=en]) #reopenDraft{height:auto;white-space:normal;padding-block:6px}
 :host([lang=en]) #check .actions{flex-wrap:wrap}
 :host([lang=en]) #check #send{white-space:normal;overflow-wrap:anywhere;height:auto;min-height:34px;padding:6px 8px}
 :host([lang=en]) .coin>small{font-size:10.5px;max-width:39%}
    article{container-type:inline-size}
    #empty{padding:12px;line-height:1.55}
    #empty b{line-height:20px;margin:0 0 5px}
    #emptyHint{display:block;text-wrap:pretty}
    #emptyFoot{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}
    #emptyFoot button{display:flex;align-items:center;justify-content:center;gap:6px;margin:0;
      font:550 12px/16px system-ui,"PingFang SC",sans-serif;
      padding:6px 4px;min-width:0;min-height:32px;border-radius:8px;
      color:var(--ink);background:var(--soft);border:1px solid var(--line);white-space:nowrap}
    #emptyFoot svg{color:var(--accent);flex:none}
    #emptyFoot.needs-wallet #start{background:var(--primary);border-color:transparent;color:var(--on)}
    #emptyFoot.needs-wallet #start svg{color:currentColor}
    #emptyFoot button:hover{border-color:var(--accent);color:var(--accent);filter:none}
    #emptyFoot.needs-wallet #start:hover{filter:brightness(.94)}
    #emptyFoot button:active{opacity:.8}
    #emptyFoot button:focus-visible{outline-offset:2px}
    #check .actions{display:grid;grid-template-columns:minmax(56px,auto) minmax(0,1fr);align-items:stretch;gap:8px}
    #check .actions #send,#check .actions #editAgain{height:auto;min-height:32px;white-space:normal;overflow-wrap:anywhere;max-width:100%;padding:6px 8px}
    #check .actions #send{justify-self:stretch}
    #check .actions #editAgain{min-width:max-content}
    #check .actions #send:enabled:hover,#review:enabled:hover{background:var(--primary);color:var(--on);filter:brightness(.94)}
    .coin span small{white-space:normal;overflow-wrap:anywhere;line-height:15px}
    .coin>small{white-space:pre-line;overflow-wrap:anywhere}
    @container(max-width:294px){
      #emptyFoot button{gap:4px}
      #emptyFoot{gap:6px}
      #empty{padding:10px}
      #emptyFoot svg{display:none}
      .coin{gap:5px;padding-inline:5px}
      .coin i{height:25px;width:25px}
      .coin span small{font-size:10.5px}
    }
    @container(max-width:241px){
      :host([lang=en]) #emptyFoot{grid-template-columns:1fr}
      :host([lang=en]) #emptyFoot svg{display:block}
      .coin span small{line-height:14px}
      #aiSettings span{display:none}
      .under #aiSettings{padding-inline:4px}
      #check .actions{gap:6px}
    }
    @container(max-width:210px){
      #emptyFoot{grid-template-columns:1fr}
      #emptyFoot svg{display:block}
      #check .actions{grid-template-columns:1fr}
      .coin i{height:21px;width:21px}
    }
    .coin span small{text-wrap:balance}
    .coin span small .tradeCount{white-space:nowrap}
    @container(max-width:245px){
      .coin span small .tradeCount{display:block}
      .coin span small .separator{display:none}
    }
    /* Retain the draft, active selection and posting state while changing size. */
    :host([data-density]) :is(article,#receipt){
      --main:14px;--note:12px;--target:30px;--icon:16px;
      font:var(--main)/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif
    }
    :host([data-density=large]) :is(article,#receipt){--main:16px;--note:14px;--target:33px;--icon:18px}
    :host([data-density]) :is(header,#empty b,#symbol){font-size:calc(var(--main) + 1px);line-height:1.45}
    :host([data-density]) :is(#receipt button,#gear,#mediaRow,.under button,#mediaRow button,#target,
      small,#listTitle small,#count,#ca,.coin small,.coin span small){font-size:var(--note);line-height:1.45}
    :host([data-density]) :is(#empty,#listTitle,#emptyFoot button,#ai,#ack,#result,#reopenDraft){
      font-size:calc(var(--main) - 1px);line-height:1.5
    }
    :host([data-density]) :is(.coin b,textarea,#review,#check .actions button){font-size:var(--main);line-height:1.5}
    :host([data-density]) textarea{min-height:calc(var(--main) * 6)}
    :host([data-density]) :is(#emptyFoot button,#check .actions button,#review){
      min-height:calc(var(--target) + 4px);white-space:normal;height:auto;padding-block:6px
    }
    :host([data-density]) :is(#gear,#close,#ai,#mediaRow button,.under button,#receipt button){min-height:var(--target)}
    :host([data-density]) :is(#emptyFoot,#aiSettings) svg{width:var(--icon);height:var(--icon)}
    :host([data-density]) #receipt #dismiss{font-size:20px}
    :host([data-density]) .coin{min-height:calc(var(--target) + 24px)}
    :host([data-density]) #link{font-size:var(--icon);min-width:20px;text-align:center}
    :host([data-density]) #mediaRow{flex-wrap:wrap}
    :host([data-density]) #mediaRow label{min-width:max-content}
    :host([data-density]) #mediaRow input{width:16px;height:16px}
    :host([data-density]) #target{min-width:0;flex:1;white-space:normal}
    :host([data-density]) #review{max-width:60%}
    :host([data-density]) .actions #send,:host([data-density]) #editAgain{overflow-wrap:anywhere}
    :host([data-density]) #check .actions #editAgain{min-width:0}
    @container(max-width:300px){
      :host([data-density]) #emptyFoot{grid-template-columns:minmax(0,1fr)}
      :host([data-density]) #emptyFoot svg{display:block}
      :host([data-density]) #emptyFoot button{gap:6px}
      :host([data-density]) #check .actions{grid-template-columns:minmax(0,1fr)}
    }
</style>
  <div id="receipt" hidden><span id="summary" role="status"></span><button class="plain" id="again" hidden>打开</button><button id="dismiss" aria-label="关闭提示" title="关闭提示">×</button></div>
  <article>
   <header><b>快捷喊单</b><small id="chainLabel"></small><button id="gear" class="plain">设置</button><button id="close" aria-label="收起并保留草稿" title="收起并保留草稿">×</button></header>
   <div id="empty"><b id="emptyTitle"></b><span id="emptyHint"></span><div id="emptyFoot"><button id="start"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0"/></svg><span id="startLabel">设置喊单</span></button><button id="emptyAi"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8ZM19 2v6m-3-3h6"/></svg><span>AI 设置</span></button></div></div>
   <section hidden>
    <div id="writing">
     <div id="composeBox">
      <div class="line" id="coinHead"><i id="tokenMark"></i><b id="symbol"></b><span id="ca"></span><a id="link" target="_blank" rel="noopener noreferrer" title="仅打开币页，不提交" aria-label="打开 Pump 币页">↗</a></div>
      <textarea rows="3" maxlength="500" aria-label="喊单内容" placeholder="写下你的观点，可直接发布原文"></textarea>
      <div class="line under"><button id="ai">✦ AI 翻译润色</button><button class="plain" id="restore" hidden>↶ 恢复原文</button><button id="aiSettings" class="plain" title="AI 设置" aria-label="AI 设置"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 4l1-2h4l1 2 2 1 3 .2 2 3.5-1.6 2v2.6l1.6 2-2 3.5-3 .2-2 1-1 2h-4l-1-2-2-1-3-.2-2-3.5 1.6-2v-2.6L2 8.7l2-3.5L7 5zM16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0"/></svg><span>AI 设置</span></button><small id="count">0 / 240</small></div>
     </div>
     <div class="line" id="mediaRow"><label><input id="attach" type="checkbox"><img hidden alt="头像" id="preview">附带头像</label><button id="copy" class="plain">复制文案</button><button id="select" class="plain">选图</button></div>
     <input id="file" hidden type="file" accept="image/png,image/jpeg,image/webp">
    </div>
   </section>
   <div id="chooser"><div class="line" id="listTitle">选择代币<small id="historyScope" data-verbatim></small></div><div id="list"></div>
   <div class="actions"><button id="target"></button><button id="review" disabled>预览喊单　›</button></div></div>
   <div id="check" hidden>
    <b id="reviewTitle"></b><small id="reviewCA"></small><p id="reviewText"></p><img hidden id="confirmPicture" alt="发布配图">
    <small id="reviewDestination"></small><small>请核对 Pump 登录账号与利益披露。确认后将自动提交，已有喊单时发布更新。</small>
    <div class="actions"><button id="editAgain">返回编辑</button><button id="send" disabled>确认发布</button></div>
   </div>
   <div id="result" role="status"></div><button hidden class="plain" id="ack">我已在 Pump 确认上条发布成功</button><button hidden class="plain" id="reopenDraft">已核对未发布，恢复编辑</button>
  </article>`;
  const $=id=>root.getElementById(id),input=root.querySelector('textarea'),section=root.querySelector('section');
  const badge=embedded&&document.getElementById('callChainTag');
  if(badge){
    const narrow=matchMedia('(max-width:395px)');
    const sync=()=>{badge.style.display=narrow.matches?'none':''};
    narrow.addEventListener('change',sync);sync();
  }
  function displayChain(token){
    const value=CallNet.label(token?.chain)||family;
    $('chainLabel').textContent=value;
    $('ca').dataset.chain=value;
    if(badge)badge.textContent=value;
  }
  const legacyLabel=()=>globalThis.WtpLang?.en?'Legacy record':'旧版记录';
  function historyScope(){
    const en=globalThis.WtpLang?.en,scope=$('historyScope');
    scope.textContent=en?'Last 24h · Recorded locally':'近 24 小时 · 本机已记录';
    scope.title=en?'Only buys observed in GMGN tracking during this browser session. Up to 40 tokens and the latest 512 buys per token. Older totals without timestamps are excluded.':
      '仅统计本次浏览器会话在 GMGN 追踪页读到的买入。最多显示 40 个代币，每币保留最近 512 笔。旧版缺少成交时间的买入不计入笔数。';
    for(const el of root.querySelectorAll('.legacyTrade'))el.textContent=legacyLabel();
  }
  historyScope();globalThis.WtpLang?.listen?.(historyScope);
  let showing=false,hover=false,lock=false,timer,epoch=0,selection=null,base=null,order=[],images=new Map(),incoming=null;
  const display=x=>{host.style.setProperty('display',x?'block':'none','important');showing=x};
  let receiptTimer,expiryTimer,review=null,uploadFor=null,pendingKey='';
  function scheduleExpiry(items){
    clearTimeout(expiryTimer);
    const at=Math.min(...items.map(x=>x.expiresAt));
    if(!Number.isFinite(at))return;
    const expire=()=>{
      if(!showing||document.hidden||compact())return;
      if(lock||review||selection?.req){expiryTimer=setTimeout(expire,2000);return}
      open().catch(()=>{});
    };
    expiryTimer=setTimeout(expire,Math.max(50,at*1000-Date.now()+20));
  }
  if(embedded){
    host.setAttribute('inline','');
    const sync=()=>host.toggleAttribute('light',document.documentElement.dataset.theme==='light');
    new MutationObserver(sync).observe(document.documentElement,{attributeFilter:['data-theme']});sync();
  }
  if(desk&&!embedded){
    const media=matchMedia('(prefers-color-scheme: light)');
    const sync=async()=>{
      const {theme}=await chrome.storage.local.get('theme');
      const light=theme==='light'||(theme!=='dark'&&media.matches);
      host.toggleAttribute('light',light);
      document.documentElement.dataset.theme=light?'light':'dark';
    };
    media.addEventListener('change',sync);
    chrome.storage.onChanged.addListener((d,a)=>{if(a==='local'&&d.theme)sync()});
    sync();
  }
  function closePreview(){
    review=null;$('check').hidden=true;$('writing').hidden=false;$('chooser').hidden=!$('empty').hidden;
    $('reviewText').textContent='';$('confirmPicture').removeAttribute('src');
  }
  function validPreview(){
    return review&&selection===review.s&&review.key===keyOf(selection)&&review.text===input.value.trim()&&review.image===($('attach').checked?selection.image:'')&&
      base.target?.binding===review.binding&&base.target?.id===review.tabId&&selection.revision===review.revision;
  }
  $('editAgain').onclick=()=>{closePreview();input.focus()};
  $('review').onclick=async e=>{
    if(!e.isTrusted||lock||!selection||$('review').disabled)return;
    const s=selection;
    const origin=embedded?(await chrome.tabs.query({active:true,currentWindow:true}))[0]:null;
    if(s!==selection||!s.ready||$('review').disabled||lock||embedded&&Tide.page()!=='compose')return;
    if(embedded&&!origin?.id){msg('请在当前窗口打开一个标签页');return}
    review={s,key:keyOf(s),revision:s.revision,text:input.value.trim(),image:$('attach').checked?s.image:'',binding:base.target?.binding,tabId:base.target?.id,originTab:origin?.id,originWindow:origin?.windowId};
    $('writing').hidden=$('chooser').hidden=true;$('check').hidden=false;
    $('reviewTitle').textContent='预览喊单 · $'+s.symbol.replace(/^\$/,'');
    $('reviewCA').textContent=CallNet.label(s.chain)+' · '+s.ca;
    $('reviewText').textContent=review.text;
    $('confirmPicture').hidden=!review.image;if(review.image)$('confirmPicture').src=review.image;
    $('reviewDestination').textContent=base.target?'Pump 标签页 '+base.target.id:'请先返回编辑，绑定 Pump 标签页。';
    refresh();
  };
  const compact=()=>!$('receipt').hidden;
  function expand(){
    clearTimeout(receiptTimer);$('receipt').hidden=true;root.querySelector('article').hidden=false;
  }
  function receipt(s,kind,text){
    const pending=kind==='pending',done=kind==='posted';
    clearTimeout(timer);clearTimeout(receiptTimer);epoch++;hover=false;
    if(incoming?.key===keyOf(s))incoming=null;
    root.activeElement?.blur();
    root.querySelector('article').hidden=true;$('receipt').hidden=false;
    $('summary').textContent=CallNet.label(s.chain)+' · $'+s.symbol.replace(/^\$/,'')+' · '+text;
    $('again').hidden=pending;$('again').textContent=done?'再写一条':kind==='unknown'?'核对':'查看草稿';
    $('dismiss').hidden=desk||pending;
    $('again').onclick=()=>{
      if(selection!==s||lock)return;
      expand();refresh();input.focus();
    };
    if(!desk&&!pending)receiptTimer=setTimeout(()=>hide(),done?2600:14000);
  }
  $('dismiss').onclick=()=>hide();
  function msg(text){$('result').textContent=text||''}
  function hide(reset=false){
    if(desk&&!reset)return;
    clearTimeout(timer);clearTimeout(receiptTimer);clearTimeout(expiryTimer);
    if(!desk){display(false);hover=false}
    if(reset){closePreview();expand();epoch++;selection=null;uploadFor=null;incoming=null;order=[];section.hidden=true;images.clear();input.value='';$('list').replaceChildren()}
  }
  function timeout(){
    clearTimeout(timer);
    if(!compact()&&!desk&&!lock&&!hover&&!input.value&&!selection?.req&&!root.activeElement)
      timer=setTimeout(()=>hide(),(cfg.seconds||15)*1000);
  }
  function refresh(){
    const s=selection;if(!s)return;
    if(review&&!validPreview())closePreview();
    const text=input.value,ai=base.ai;
    $('count').textContent=text.length+' / 240';$('count').classList.toggle('bad',text.length>240);
    $('ai').hidden=false;$('ai').disabled=lock||!s.ready||(!text.trim()&&ai.open);
    $('ai').textContent=!ai.configured?'✦ AI 翻译润色':s.req?'取消翻译':!ai.open?'解锁 AI':s.original?'✦ 换一版':'✦ AI 翻译润色';
    $('restore').hidden=!s.original;$('restore').disabled=lock||!!s.req;
    $('ack').hidden=$('reopenDraft').hidden=s.block!=='unknown';$('ack').disabled=$('reopenDraft').disabled=lock;
    input.placeholder=s.block==='posted'||s.block==='retryUpdate'?'输入新的进展，发布为同币更新':'写下你的观点，已有喊单时自动发更新';
    $('review').disabled=lock||!s.ready||!!s.req||!text.trim()||text.length>240||s.block==='unknown';
    $('aiSettings').querySelector('span').hidden=!!s.original;
    $('send').disabled=!validPreview()||lock||!s.ready||!!s.req||!text.trim()||text.length>240||s.block==='unknown'||!base.target||s.symbol==='?'||!s.symbol||($('attach').checked&&!s.image);
    $('send').textContent=lock?'正在后台发布…':s.block==='unknown'?'请核对 Pump':(s.block==='posted'||s.block==='retryUpdate'?'确认更新 $':'确认发布 $')+s.symbol.replace(/^\$/,'');
    $('send').title='使用 Pump 当前登录账号填写并提交。已有喊单时发布为更新';
    $('select').disabled=lock;$('copy').disabled=!text.trim();
    $('attach').disabled=!s.image||lock;input.readOnly=lock||!s.ready;
    $('preview').hidden=!s.image;
    if(s.image)$('preview').src=s.image;else $('preview').removeAttribute('src');
    $('select').textContent=s.image?'更换图片':'选择图片';
    $('target').classList.toggle('bound',!!base.target);$('target').textContent=base.target?'Pump 已绑定':'绑定 Pump 窗口';
  }
  async function picture(blob,s,manual){
    if(!['image/png','image/jpeg','image/webp'].includes(blob.type)||blob.size>2000000)throw Error('请使用不超过 2 MB 的 PNG、JPEG 或 WebP');
    const img=await createImageBitmap(blob,{resizeWidth:192,resizeHeight:192,resizeQuality:'high'});
    const cn=document.createElement('canvas');cn.width=cn.height=192;cn.getContext('2d').drawImage(img,0,0);img.close();
    if(selection!==s||lock||(!manual&&s.image))return;
    const src=cn.toDataURL('image/png');
    if(src.length>=250000)throw Error('图片过大');
    s.image=src;images.set(keyOf(s),src);$('attach').checked=manual||!!cfg.picture;refresh();
  }
  // Custom attachments never replace the token image.
  const failedLogos=new Map();
  function drawLogo(mark,coin){
    const src=logoURL(coin.logo);
    const letter=Array.from(coin.symbol.replace(/^\$/,''))[0]||'?';
    if(mark.dataset.src===src&&mark.textContent===letter)return;
    mark.dataset.src=src;
    mark.textContent=letter;
    mark.setAttribute('aria-hidden','true');
    if(!src||failedLogos.get(src)>Date.now())return;
    const img=document.createElement('img');
    img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';img.hidden=true;
    img.onload=()=>{failedLogos.delete(src);img.hidden=false};
    img.onerror=()=>{
      if(img.parentNode!==mark)return;
      img.remove();delete mark.dataset.src;
      failedLogos.set(src,Date.now()+60000);
      if(failedLogos.size>80)failedLogos.delete(failedLogos.keys().next().value);
    };
    mark.append(img);img.src=src;
  }
  function rows(){
    const list=$('list');list.replaceChildren();
    for(const key of order){
      const v=base.items.find(x=>keyOf(x)===key);if(!v)continue;
      const {ca}=v;
      const b=document.createElement('button'),left=document.createElement('span'),name=document.createElement('b'),small=document.createElement('small'),amount=document.createElement('small');
      name.textContent=CallNet.label(v.chain)+' · '+v.symbol;
      b.title=CallNet.label(v.chain)+' · '+ca;
      small.textContent=ca.slice(0,7)+'…'+ca.slice(-5);
      const separator=document.createElement('span'),tradeCount=document.createElement('span');
      separator.className='separator';separator.textContent=' · ';
      tradeCount.className='tradeCount';
      if(v.legacy){
        tradeCount.classList.add('legacyTrade');tradeCount.dataset.verbatim='';
        tradeCount.textContent=legacyLabel();
      }else tradeCount.textContent=v.count?v.count+' 笔买入':'PVE 持仓';
      small.append(separator,tradeCount);
      if(v.side==='sell')small.append(' · 最近卖出');
      amount.textContent=(v.usd!=null?'$'+v.usd.toFixed(2)+String.fromCharCode(10):'')+new Date(v.ts*1000).toLocaleTimeString(globalThis.WtpLang?.locale||'zh-CN',{hour:'2-digit',minute:'2-digit'});
      const mark=document.createElement('i');drawLogo(mark,v);b.append(mark);left.append(name,small);b.className='coin';b.setAttribute('aria-pressed',String(key===keyOf(selection)));b.append(left,amount);
      b.onclick=()=>{if(!lock&&key!==keyOf(selection))choose(v)};list.append(b);
    }
  }
  const ref=s=>({chain:s.chain,ca:s.ca,wallet:s.wallet,desk:s.desk});
  async function choose(item){
    closePreview();cancel();pendingKey='';displayChain(item);
    const s=selection={...item,wallet:cfg.wallet,desk:base.desk,ready:false,original:'',image:images.get(keyOf(item))};
    msg('');const scroll=$('list').scrollTop;rows();$('list').scrollTop=scroll;section.hidden=false;input.value='';$('ca').textContent=item.ca.slice(0,6)+'…'+item.ca.slice(-4);$('ca').title=item.ca;
    $('symbol').textContent='$'+item.symbol.replace(/^\$/,'');$('symbol').title=item.symbol;
    drawLogo($('tokenMark'),item);
    $('link').href=CallNet.url(item.chain,item.ca);
    $('attach').checked=!!s.image&&!!cfg.picture;refresh();
    try{
      const data=await ask('load',ref(s));if(selection!==s)return;
      input.value=data.draft?.note||'';s.original=data.draft?.original||'';s.ready=true;s.block=data.result?.kind;s.revision=data.result?.revision||(s.block?'legacy':'');
      msg(data.result?.msg);refresh();timeout();
      if(!s.image&&logoURL(s.logo)&&cfg.picture){
        try{
          const r=await fetch(s.logo,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)});
          if(r.ok&&Number(r.headers.get('content-length'))<=2000000)await picture(await r.blob(),s,false);
        }catch{/* Leave an explicit text-only option. */}
      }
    }catch{if(selection===s)msg('草稿读取失败，请重新打开')}
  }
  async function open(wanted=pendingKey,force=false,notify=false){
    if(lock||embedded&&Tide.page()!=='compose')return;
    if(showing&&compact()&&!force&&!notify)return;
    const ver=++epoch;
    const state=await ask('state');
    if(ver!==epoch||lock)return;
    if(base?.c.wallet!==state.c.wallet||base?.desk!==state.desk)hide(true);
    state.items=state.items.filter(item=>keyOf(item));
    base=state;cfg=state.c;
    scheduleExpiry(state.items);
    if(!host.isConnected)(desk?document.getElementById('editor'):document.body).append(host);
    if(desk)host.setAttribute('desk','');
    if(!desk)host.toggleAttribute('light',!document.documentElement.classList.contains('dark')&&getComputedStyle(document.body).colorScheme==='light');
    if(!desk&&!cfg.on){hide(true);return}
    const minimized=compact();
    expand();
    const keep=!minimized&&showing&&selection&&state.items.some(x=>keyOf(x)===keyOf(selection))&&!force&&(hover||input.value||root.activeElement||selection.req||!notify);
    const all=state.items.map(keyOf);
    order=keep?[...order.filter(x=>all.includes(x)),...all.filter(x=>!order.includes(x))]:all;
    display(true);
    $('empty').hidden=!!all.length;
    $('chooser').hidden=!all.length||!!review;
    $('emptyTitle').textContent=cfg.on?'等待 '+family+' 成交':'设置你的喊单钱包';
    $('emptyHint').textContent=cfg.on?'保持 GMGN 钱包追踪页开启，或从贴身盯防的持仓详情选择代币。':'填写 Pump.fun 的 '+family+' 交易地址，开启监测后，近 24 小时买入的代币会出现在这里。';
    $('emptyFoot').classList.toggle('needs-wallet',!cfg.on);
    $('startLabel').textContent=cfg.on?'喊单设置':'设置喊单钱包';
    if(embedded)document.getElementById('quickSwitch').checked=cfg.requested!==false;
    if(!all.length||(!keep&&wanted&&!all.includes(wanted))){
      closePreview();cancel();selection=null;pendingKey=wanted;section.hidden=true;input.value='';displayChain(null);rows();
      $('review').disabled=true;$('ack').hidden=$('reopenDraft').hidden=true;
      msg(wanted?'未找到该网络的代币记录，请重新选择':'');$('target').textContent='';return;
    }
    if(keep){
      const updated=state.items.find(v=>keyOf(v)===keyOf(selection));
      drawLogo($('tokenMark'),updated);
      const scroll=$('list').scrollTop;rows();$('list').scrollTop=scroll;refresh();timeout();
      const s=selection;
      const snapshot=input.value;
      const current=await ask('load',{...ref(s),current:snapshot});
      if(selection===s&&ver===epoch&&!lock&&!current.result&&s.block){s.block='';s.revision='';msg('');refresh()}
      if(selection===s&&ver===epoch&&!lock&&current.result){
        const finished=current.matches&&s.revision!==current.result.revision&&!s.req&&snapshot===input.value;
        if(finished){input.value='';s.original='';receipt(s,'posted',current.result.msg)}
        s.block=current.result.kind;s.revision=current.result.revision||'legacy';msg(current.result.msg);refresh();
      }
      return;
    }
    await choose(wanted?state.items.find(x=>keyOf(x)===wanted):state.items[0]);
    $('list').querySelector('[aria-pressed=true]')?.scrollIntoView?.({block:'nearest'});
  }
  function save(){
    const s=selection;if(!s?.ready)return;
    ask('draft',{...ref(s),note:input.value,original:s.original}).catch(()=>{if(selection===s)msg('未能保存草稿，请复制备份')});
  }
  function cancel(){
    const s=selection;if(!s?.req)return;
    ask('cancel',{...ref(s),request:s.req}).catch(()=>{});s.req=null;refresh();
  }
  function aiSettings(){
    if(embedded)return Tide.show('ai');
    if(desk)return document.getElementById('aiState').scrollIntoView({behavior:'smooth'});
    ask('desk',{ai:true}).catch(()=>msg('请从插件打开 AI 设置'));
  }
  $('start').onclick=$('target').onclick=settings;
  $('aiSettings').onclick=$('emptyAi').onclick=aiSettings;
  function settings(){
    if(embedded)return Tide.show('pump');
    if(desk)document.getElementById('setup').scrollIntoView({behavior:'smooth'});
    else ask('desk').catch(()=>msg('请从插件顶栏打开设置'));
  }
  async function ai(){
    const s=selection;if(!s?.ready||lock)return;
    if(!base.ai.open)return aiSettings();
    if(s.req){cancel();msg('已取消，原文保留');return}
    const request=s.req=crypto.randomUUID(),text=s.original||input.value;
    refresh();msg('正在翻译，编辑原文即可取消');timeout();
    try{
      const result=await ask('translate',{...ref(s),request,text});
      if(s!==selection||request!==s.req)return;
      s.original=text;input.value=result.text;save();msg('请核对译文后发布');
    }catch(e){if(s===selection&&s.req===request)msg(e.message)}
    finally{if(s===selection&&s.req===request){s.req=null;refresh()}}
  }
  $('ai').onclick=e=>{if(e.isTrusted)ai()};
  $('restore').onclick=()=>{input.value=selection.original;selection.original='';save();refresh();msg('')};
  $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(input.value);msg('已复制，尚未发布')}catch{input.select();msg('请按 ⌘C 或 Ctrl+C 复制')}};
  $('select').onclick=()=>{uploadFor=selection;$('file').click()};
  $('file').onchange=async()=>{
    const f=$('file').files[0],s=uploadFor;uploadFor=null;$('file').value='';
    if(f&&s&&selection===s)try{await picture(f,s,true)}catch(e){if(selection===s)msg(e.message)}
  };
  $('attach').onchange=refresh;
  $('gear').onclick=settings;$('gear').hidden=desk;$('close').hidden=desk;$('close').onclick=()=>hide();
  input.oninput=()=>{cancel();msg('');save();refresh();timeout()};
  root.addEventListener('keydown',e=>{
    e.stopPropagation();if(e.isComposing)return;
    if(e.key==='Escape'&&!lock)hide();
    if(e.isTrusted&&e.target===input&&(e.metaKey||e.ctrlKey)&&e.key==='Enter'&&!$('ai').disabled&&!$('ai').hidden){e.preventDefault();ai()}
  });
  root.addEventListener('keyup',e=>e.stopPropagation());
  host.onmouseenter=()=>{hover=true;timeout()};host.onmouseleave=()=>{hover=false;timeout()};
  input.onfocus=timeout;input.onblur=()=>setTimeout(timeout,0);
  $('reopenDraft').onclick=async e=>{
    const s=selection;
    if(!e.isTrusted||lock||!showing||s?.block!=='unknown'||!document.hasFocus())return;
    lock=true;refresh();
    try{
      const r=await ask('reopenDraft',{...ref(s),revision:s.revision});
      if(s===selection){s.block=r.kind;s.revision=r.revision;msg(r.msg)}
    }catch(err){msg(err.message)}
    finally{lock=false;refresh()}
  };
  $('ack').onclick=async e=>{
    const s=selection;
    if(!e.isTrusted||lock||!showing||s?.block!=='unknown'||!document.hasFocus())return;
    lock=true;refresh();
    try{
      const r=await ask('acknowledge',{...ref(s),revision:s.revision});
      if(s===selection){s.block=r.kind;s.revision=r.revision;msg(r.msg)}
    }catch(err){msg(err.message)}
    finally{lock=false;refresh()}
  };
  $('send').onclick=async e=>{
    if(!validPreview()||!e.isTrusted||lock||$('send').disabled||!document.hasFocus()||!showing)return;
    const s=selection;
    if(!s||!s.ready||!base.target)return;
    const {originWindow,originTab}=review;closePreview();lock=true;refresh();receipt(s,'pending','正在后台发布…');
    try{
      const r=await ask('send',{...ref(s),originWindow,originTab,after:s.revision||'',note:input.value.trim(),picture:$('attach').checked?s.image:'',symbol:s.symbol,tabId:base.target.id,binding:base.target.binding});
      if(s!==selection)return;
      if(r.kind==='posted'){
        input.value='';s.original='';s.image=null;images.delete(keyOf(s));$('attach').checked=false;
      }
      if(['unknown','posted'].includes(r.kind)){s.block=r.kind;s.revision=r.revision||'legacy'}
      msg(r.msg);receipt(s,r.kind,r.msg);
    }catch(e){
      if(selection===s){msg(e.message);receipt(s,'review',e.message)}
    }
    finally{lock=false;if(selection===s){refresh();timeout()}}
  };
  chrome.storage.onChanged.addListener((d,area)=>{
    if((area==='local'&&(d.callCfg||d.enabled||d.callAiBox))||(area==='session'&&(d.callBinding||d.callPumpDeskV1||d.callAiOpen)))config().then(()=>{if(desk||showing)return open()}).catch(()=>{});
  });
  if(desk)chrome.storage.onChanged.addListener((d,area)=>{
    if(area==='session'&&cfg.wallet&&d['callBook.'+cfg.wallet]&&!lock)open().catch(()=>{});
  });
  if(!ext)chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(s.id===chrome.runtime.id&&m?.callPing===1){reply(true);return}
    if(s.id===chrome.runtime.id&&m?.callCompose&&cfg.on&&!document.hidden&&!lock&&(addr(m.ca)||m.latest)){
      const here=location.pathname.match(/^\/([\w-]+)\/token\/(?:[a-z0-9-]{1,32}_)?(0x[a-f\d]{40})(?:\/|$)/i);
      const wanted=m.ca?keyOf(m):here?CallNet.key(here[1],here[2]):'';
      if((m.ca||here)&&!wanted)return;
      reply(true);open(wanted,!!m.ca||!showing||compact()||(!input.value&&!selection?.req)).catch(()=>{});return;
    }
    if(s.id!==chrome.runtime.id||!m?.callUpdate)return;
    const key=keyOf(m);
    if(!key)return;
    // A buy can trigger recovery of a stale foreground tab. The worker already
    // checked the wallet, but this new instance may still be reading its config.
    if(!cfg.wallet&&m.show&&hook.recovered){
      reply(true);
      config().then(()=>{
        if(m.wallet!==cfg.wallet)return;
        if(document.hidden)incoming={key,wallet:m.wallet,at:Date.now()};
        else return open(key,false,true);
      }).catch(()=>{});
      return;
    }
    if(m.wallet!==cfg.wallet)return;
    reply(true);
    if(lock&&key===keyOf(selection))return;
    if(compact()&&showing&&!m.show)return;
    if(document.hidden){if(m.show)incoming={key,wallet:m.wallet,at:Date.now()};return}
    if(m.show||showing)open(key,false,m.show).catch(()=>{});
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return;
    if(incoming&&incoming.wallet===cfg.wallet&&Date.now()-incoming.at<30000)open(incoming.key,false,true).catch(()=>{});
    else if(showing||desk)open().catch(()=>{});
    incoming=null;
  });
  window.addEventListener('focus',()=>{if(showing&&!lock&&!compact())open().catch(()=>{})});
  if(desk){
    globalThis.CallDesk={
      ask,leave(){if(review)closePreview()},
      fragment:()=>selection?'#'+keyOf(selection):'',
      reload:()=>open(keyOf(selection)||hashTarget(),compact())
    };
    if(!embedded)window.addEventListener('hashchange',()=>open(hashTarget(),true).catch(()=>{}));
  }
  config().then(()=>{if(desk)return open(hashTarget())}).catch(()=>{});
})();
