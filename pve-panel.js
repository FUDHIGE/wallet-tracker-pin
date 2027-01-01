(()=>{
  if(window!==window.top||chrome.extension.inIncognitoContext)return;
  const standalone=location.protocol==='chrome-extension:';
  const sidebar=standalone&&location.pathname==='/popup.html';
  if(sidebar&&!globalThis.WtpSide)return;
  const {esc:e,short,call}=Pv;
  const host=document.createElement('div'),root=host.attachShadow({mode:'closed'});
  globalThis.WtpLang?.watch(root);
  const icon=(path,s=16)=>'<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
  const eye=icon('M2 10Q12 -2 22 10Q12 22 2 10Z M3 19q3 -2 6 0t6 0t6 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',35);
  const arrow=icon('M5 19L19 5M7 5H19V17',12);
  const copy=icon('M8 8h12v13H8zM4 16V3h11',13);
  const up=icon('M6 15l6-6 6 6'),down=icon('M6 9l6 6 6-6');
  const grip=icon('M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1');
  const txt=(zh,en)=>globalThis.WtpLang?.en?en:zh;
  const label=net=>net==='base'?'Base':WtpResonance.chainLabel(net);
  const netName=net=>({eth:'Ethereum',sol:'Solana',hyperevm:'HyperEVM',arbitrum:'Arbitrum',robinhood:'Robinhood',avalanche:'Avalanche',elysium:'Elysium'})[net]||label(net);
  const gear=icon('M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',13);
  const check=icon('M5 12l4 4L19 6',12);
  const netTag=net=>`<span class="network ${net}" title="${netName(net)}">${label(net)}</span>`;
  // Keep network choices local to Wallet Watch. The list of supported networks
  // comes from Pv, independent of the broader set of trade and chat routes.
  const evm=Pv.chains.filter(n=>n!=='sol');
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
  function netIcon(net){
    const [bg,fg,path]=keys[net]||['#64746f','#fff'];
    return `<span class="neticon" aria-hidden="true" style="background:${bg};color:${fg}">${path?'<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>':label(net)[0]}</span>`;
  }
  root.innerHTML=`<style>
  :host{all:initial;display:block;--base:light-dark(#f4f6f5,#111716);--block:light-dark(#fff,#1b2221);--line:light-dark(#e3e8e6,#303936);--soft:light-dark(#edf1ef,#252d2b);--text:light-dark(#151d1c,#f2f5f4);--weak:light-dark(#62706b,#a2b0ab);--green:light-dark(#007a58,#64e3b2);--blue:light-dark(#176497,#84c2ff);--red:light-dark(#bd2342,#ff8293);--yellow:light-dark(#865b06,#f6cd77);color-scheme:dark;isolation:isolate}
  :host([data-look=light]){color-scheme:light}
  :host([data-manager]),:host([data-inline]){
    --base:var(--tide-bg);--block:var(--tide-card);--line:var(--tide-line);--soft:var(--tide-field);
    --text:var(--tide-text);--weak:var(--tide-muted);--green:var(--tide-accent)
  }
  :host([data-manager]) section{background:none;box-shadow:none;border:none;border-radius:0}
  :host([data-manager]) .list{padding:0;max-height:max(450px,calc(100vh - 168px))}
  :host([data-manager]) header{padding:0 1px 8px}:host([data-manager]) header :is(.drag,.mark,[data-op=settings]){display:none}
  :host([data-manager]) footer{padding:0 1px 6px}
  :host([data-side]),:host([hidden]),[hidden]{display:none!important}
  *{box-sizing:border-box}
  section{position:relative;background:var(--base);color:var(--text);font:13px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums;border:1px solid var(--line);border-radius:14px;box-shadow:0 12px 18px #0003,0 3px 6px #0001;container-type:inline-size;-webkit-font-smoothing:antialiased}
  :host([data-joined]) section{border:0;border-top:1px solid var(--line);box-shadow:none;border-radius:0}
  :host([data-joined]) .resize{display:none}
  button,input,select,textarea{font:inherit;color:inherit;border:0}
  button,a{cursor:pointer;background:none;padding:0;text-decoration:none;color:inherit;display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:none}
  button{border-radius:6px;min-height:24px;min-width:24px;padding:2px 4px;color:var(--weak)}
  button:hover{color:var(--text);background:var(--soft)}button:disabled{opacity:.4;cursor:default}
  :focus-visible{outline:2px solid var(--green);outline-offset:1px}
  a:hover{text-decoration:underline}
  header,.line,.row,.act,.menu,.status,.who{display:flex;align-items:center;min-width:0;gap:5px}
  .sp{flex:1;min-width:0}
  header{padding:7px 8px;user-select:none;gap:3px}
  header.grab{cursor:grab;touch-action:none}header.grab:active{cursor:grabbing}
  .drag{color:var(--weak);display:inline-flex}.drag svg{stroke-width:4}
  .mark{display:grid;place-items:center;border-radius:8px;width:26px;height:26px;margin-right:3px}
  .mark,.save,.strong,.count{color:var(--green);background:color-mix(in srgb,var(--green) 12%,transparent)}
  .mark svg{width:18px;height:18px}
  .title{font-size:13.5px;font-weight:650;white-space:nowrap}
  .count{font-size:11px;font-weight:650;padding:2px 6px;border-radius:6px;margin-left:2px}
  #tier,#dock,#api{font-size:11.5px;color:var(--weak);white-space:nowrap}
  #tier{margin-left:3px}#tier.blue,#api.blue{color:var(--blue)}
  header .add{padding:0;width:26px;height:26px;border-radius:50%;background:color-mix(in srgb,var(--green) 10%,transparent)}
  header .add:hover{color:var(--green);background:color-mix(in srgb,var(--green) 19%,transparent)}
  .warning{color:var(--yellow)}.pos,.add{color:var(--green)}.neg,.remove{color:var(--red)}
  small,.weak,footer{font-size:11.5px;color:var(--weak)}
  .list{overflow:auto;max-height:var(--cap,min(60vh,525px));scrollbar-width:thin;scrollbar-color:var(--line) transparent;overscroll-behavior:contain;padding:0 8px}
  form,.empty{margin-bottom:6px;border-radius:10px;background:var(--block);border:1px solid var(--line);min-width:0}
  article{--tag:var(--blue);min-width:0;border-top:1px solid var(--line);padding:6px 3px 8px;font-variant-numeric:tabular-nums}
  .sol{--tag:light-dark(#7241b0,#c2a5ff)}.bsc{--tag:var(--yellow)}
  .row{gap:3px;min-height:25px}
  .name,.coin{font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;min-width:0;flex:0 1 auto}
  .name{font-size:13px;font-weight:750}.chain,.deal{font-size:10.5px;font-weight:650;line-height:16px;padding:0 4px;border-radius:4px;background:color-mix(in srgb,currentColor 12%,transparent);white-space:nowrap}
  .chain{color:var(--tag)}
  .addr{min-height:20px;font-size:11px;padding:0 2px;gap:3px}
  .more{font-size:11px;letter-spacing:1px}
  .act,.tail{font-size:12px}
  .tail{margin:4px 0 0;font-size:11px}
  .act{gap:5px;min-height:21px;white-space:nowrap;margin-bottom:3px}
  .act .deal{font-size:12px;padding:0;background:none}
  .act b{font-weight:500}
  .coin{max-width:135px;font-size:12px}.coin svg{vertical-align:middle}
  .choose{font-size:11px;gap:1px;white-space:nowrap;padding:0 2px}
  .choose[aria-expanded=true]{color:var(--green)}
  .hold{display:grid;grid-template-columns:minmax(0,1fr) 22% 23% 18%;column-gap:4px;align-items:center;font-size:12px;min-height:23px}
  .hold>.value{min-width:0;white-space:nowrap;text-align:right;overflow:hidden;text-overflow:ellipsis}
  .hold .coin{max-width:100%}
  .hold .coin svg,.act .coin svg{display:none}
  .hold .coin:hover,.act .coin:hover{text-decoration:underline}
  .asset .detail{min-width:21px;min-height:23px;padding:0;margin-left:-5px}
  .detail[aria-expanded=false] svg{transform:rotate(-90deg)}
  .asset .detail[aria-expanded=true]{color:var(--text)}
  .asset .coin+.transfer{margin-left:3px}
  .hold .result,.hold .rate{font-weight:600}
  .menu{flex-wrap:wrap;justify-content:flex-end;margin:0 6px 6px;gap:3px;background:var(--soft);font-size:12px}
  footer{display:flex;align-items:center;padding:0 10px 4px;gap:5px}
  .dot{width:6px;height:6px;border-radius:50%;background:var(--weak)}.dot.ok{background:var(--green)}
  .resize{position:absolute;top:calc(50% - 14px);right:-5px;width:10px;height:28px;cursor:ew-resize;touch-action:none;display:grid;place-items:center}
  .resize:after{content:'';height:24px;width:3px;border-radius:4px;background:var(--weak);opacity:.55}.resize:hover:after{background:var(--green);opacity:1}
  form{display:grid;gap:7px;padding:10px}input,textarea,select{display:block;background:var(--base);padding:7px;border-radius:7px;border:1px solid var(--line);width:100%;min-width:0}
  label{display:block;color:var(--weak);font-size:12px}label>*{color:var(--text);font-size:13px;margin-top:3px}textarea{resize:vertical;min-height:60px}
  .empty{text-align:center;padding:12px 6px}.empty b{display:block;margin-bottom:4px}.empty .strong{margin-top:8px}
  .toast{position:absolute;bottom:8px;left:5%;max-width:90%;background:var(--text);color:var(--base);padding:6px 10px;border-radius:8px;box-shadow:0 4px 10px #0002;overflow-wrap:anywhere}
  .flash{animation:flash 1.8s ease-out}@keyframes flash{from{border-color:var(--green)}}
  @container(max-width:385px){.long{display:none}.line{gap:4px}.addr{font-size:10.5px}}
  @container(max-width:360px){.line{gap:3px}.hold{font-size:11.5px}}
  @container(max-width:325px){.drag,#tier,.addr span{display:none}.addr svg{display:block}.row,.line{gap:2px}.act{gap:3px}.hold{column-gap:3px;font-size:11px}.choose{padding:0}}
  .pickbar,.tokenmeta,.asset,.filters label,.tokenmeta label{display:flex;align-items:center;gap:5px;min-width:0}
  .pickbar,.tokenmeta{justify-content:space-between}.pickbar{font-size:11.5px}
  .asset{gap:0}
  .filters{background:var(--soft);padding:7px;margin:4px 7px;border-radius:8px;font-size:11px}
  .filters small{font-size:10.5px}.filters .pickbar{margin:3px 0 0}
  .filters label{cursor:pointer;color:var(--text)}
  .pickbar button,.tokenmeta button{padding:0;min-height:20px;white-space:nowrap;color:var(--green);font-size:11.5px}
  .tokenmeta{grid-column:1/-1;border-bottom:1px solid var(--line);padding:2px 0 4px}
  .tokenmeta label{cursor:pointer;font-size:11px}
  .tokenmeta button{color:var(--weak)}
  .transfer{flex:none;cursor:help;color:var(--yellow);display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:4px;background:color-mix(in srgb,currentColor 10%,transparent)}
  .transfer svg{pointer-events:none;stroke-width:2.2}
  .history{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:3px 6px;color:var(--text);background:var(--soft);margin:2px 0 4px;padding:6px 9px;border-radius:7px;font-size:11px;line-height:16px;overflow-wrap:anywhere}
  .history>span:nth-child(even){text-align:right}
  .history [data-ts]{cursor:help}
  input[type=checkbox]{cursor:pointer;margin:0;width:14px;height:14px;flex:none;accent-color:var(--green)}
  .toast{z-index:10}
  :host([data-inline]) section{background:none;border:none;border-radius:0;box-shadow:none}
  :host([data-inline]) header{display:none}
  article{--edge:#627eea;--ink:#b5bcff;--day:#4a4cb5}
  article{
    position:relative;padding:0;margin:0 0 8px;overflow:hidden;border-radius:13px;
    background:var(--block);border:1px solid var(--line);box-shadow:0 1px 2px #10252105;
    transition:border-color .16s
  }
  article:has(.reveal[aria-expanded=true]){border-color:color-mix(in srgb,var(--edge) 40%,var(--line))}
  :host .bsc{--edge:#f0b90b;--ink:#ffd24c;--day:#805800}
  :host .sol{--edge:#9945ff;--ink:#62efd0;--day:#006a59}
  :host .base{--edge:#0052ff;--ink:#79b9ff;--day:#1458bd}
  :host .eth{--edge:#627eea;--ink:#b5bcff;--day:#4a4cb5}
  :host .arbitrum{--edge:#28a0f0;--ink:#73c9ff;--day:#116498}
  :host .hyperevm{--edge:#50e3c2;--ink:#68ecd1;--day:#086755}
  :host .robinhood{--edge:#a4ef40;--ink:#acf966;--day:#346e08}
  :host .arc{--edge:#7178ff;--ink:#b5b9ff;--day:#464cb0}
  :host .stable{--edge:#5cd0ba;--ink:#7ae4cb;--day:#176653}
  :host .avalanche{--edge:#e84142;--ink:#ff9596;--day:#aa242a}
  :host .elysium{--edge:#ab7aff;--ink:#cda8ff;--day:#6944a7}
  :host .xlayer{--edge:#b7c1cd;--ink:#d7deec;--day:#39435b}
  :host .ink{--edge:#7132f5;--ink:#c6a7ff;--day:#5726a6}
  :host .multi{--edge:var(--green);--ink:var(--green);--day:var(--green)}
  article:is(.xlayer,.ink,.arbitrum,.hyperevm,.robinhood,.arc,.stable,.avalanche,.elysium){--tag:light-dark(var(--day),var(--ink))}
  .summary{display:grid;grid-template-columns:4px minmax(0,1fr);align-items:center;column-gap:7px;padding:6px 8px;min-height:58px;
    background:linear-gradient(105deg,color-mix(in srgb,var(--edge) 9%,transparent),transparent 88%);cursor:pointer;user-select:none}
  .summary:hover{background-color:color-mix(in srgb,var(--soft) 68%,transparent)}
  .summary:before{content:"";height:27px;width:4px;border-radius:4px;background:var(--edge);grid-column:1;grid-row:1/3}
  .summary>*{grid-column:2;min-width:0}
  .summary .line{gap:5px;min-height:25px}
  .summary .name{color:var(--text);font-size:13px;font-weight:650}
  .summary .addr,.summary .more,.summary .reveal{padding:0;min-width:21px}
  .summary .more{letter-spacing:0}
  .summary .line>.network{border-radius:9px;font-size:var(--note,11px);background:var(--soft);padding-inline:6px;color:var(--weak)}
  .summary .addr span{font-weight:400;font-size:11px}
  .summary .reveal svg,.summary .edit svg{width:14px;height:14px}
  .summary .notice{margin:1px 0 2px;font-size:var(--note,11px)}
  .summary .latest{
    --trend:var(--green);display:flex;align-items:center;gap:6px;font-size:var(--note,11px);min-height:20px;
    min-width:0;color:var(--weak);white-space:nowrap;line-height:1.45}
  .latest.sell{--trend:var(--red)}
  .latest .coin{display:inline-flex;justify-content:flex-start;align-items:center;gap:4px;min-width:0;width:fit-content;
    max-width:100%;color:var(--text);font-weight:600;font-size:inherit}
  .latest .coin svg,.summary .latest .thumb{display:none}
  .latest .ticker,.latest b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .latest b{font-weight:600;color:var(--trend);max-width:32%}
  .latest .kind{color:var(--trend);font-weight:600}
  .latest small{font-size:inherit;margin-left:auto;flex:none}
  .latest .network{font-size:inherit;line-height:1.4;background:none;padding:0}
  .latest .tradeasset{min-width:0;gap:5px}
  .latest .tradeasset .coin{flex:0 1 auto}
  .latest .tradeasset .network{order:-1}
  #cards .reveal:hover svg{color:var(--green)}
  :host([data-inline]) .coin{display:inline-flex;align-items:center;justify-content:flex-start;gap:5px}
  :host([data-inline]) .coin .ticker{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .coin .thumb{flex:none;display:grid;place-items:center;overflow:hidden;border-radius:50%;background:var(--soft);width:18px;height:18px;font:700 11px/1 system-ui}
  .thumb img{width:100%;height:100%;object-fit:cover}
  .positions{border-top:1px solid color-mix(in srgb,var(--weak) 14%,transparent);padding:4px 9px 8px 10px}
  .labels{align-items:center}
  .labels .choose{justify-self:start;max-width:100%;min-width:0}
  .labels .choose svg{width:12px}
  .labels .choose{color:var(--green);background:color-mix(in srgb,var(--green) 11%,var(--block));border-radius:7px;padding:2px 6px}
  .positions .hold{min-height:31px;padding:3px 6px;font-size:11.5px}
  .positions .hold+.hold{border-top:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
  .positions .hold:hover{background:var(--soft);border-radius:6px}
  .scope+.positions{border:0}
  .positions .asset .network{background:none;padding:0 1px}
  .positions .asset .detail{min-width:16px}
  .positions .asset .detail svg{width:13px}
  .positions .showall{border-radius:7px;background:var(--soft);min-height:var(--target,26px);margin-top:2px}
  #editor form{border:1px solid color-mix(in srgb,var(--green) 40%,var(--line));border-radius:13px;gap:8px;padding:0 9px 10px;overflow:hidden}
  #editor form>.row:first-child{margin:0 -9px;padding:7px 9px;background:linear-gradient(105deg,color-mix(in srgb,var(--green) 9%,transparent),transparent 88%)}
  #editor form>.row:first-child:before{content:"";width:4px;height:27px;background:var(--green);border-radius:4px;margin-right:4px}
  #editor form input{background:var(--soft);padding:6px 8px}
  #editor form>.save{background:var(--green);color:light-dark(white,#12231c);font-weight:650}
  #net-title b{font-size:var(--note,12px);font-weight:550;color:var(--weak)}
  .positions .coin{font-size:11.5px}.positions .history{margin-inline:0}
  .positions .labels{display:grid;grid-template-columns:minmax(0,1fr) 22% 23% 18%;padding:0 6px;column-gap:4px;font-size:10px;color:var(--weak);text-align:right}
  @container(max-width:295px){
    .labels .choose{font-size:10px;padding:2px;min-height:20px}
    .labels .choose svg{width:10px}
  }
  :host([data-inline]) .tail{margin:0;padding:0 10px 7px}
  @container(max-width:282px){.positions .asset .thumb{display:none}}
  @container(max-width:345px){
    .summary{padding-inline:6px;column-gap:5px}.summary .line{gap:4px}
    .positions{padding-inline:6px}.positions .coin{gap:3px}.positions .thumb{width:15px;height:15px}
    .positions .hold,.positions .labels{column-gap:3px;padding-inline:4px}
    .positions .hold{font-size:11px}.summary .thumb{width:18px;height:18px}
  }
  @container(max-width:295px){
    .summary .name{font-size:12px}.summary .latest{gap:4px}.latest small{font-size:10px}
    .positions .hold,.positions .labels{grid-template-columns:minmax(0,1fr) 25% 24% 20%;font-size:10.5px}
    .positions .asset .detail{min-width:16px}
    .positions .position .value{letter-spacing:-.15px}
  }
  :host([data-inline]) .list{max-height:none;overflow:visible;overscroll-behavior:auto;padding:0}
  :host([data-inline]) .toast{position:fixed;bottom:12px}
  :host([data-inline]) footer{padding:0 2px}
  :host([data-float]) #tier{display:none}
   :host([lang=en]) .pickbar{flex-wrap:wrap}
 :host([lang=en]) .pickbar button{white-space:normal}
 :host([lang=en]) .filters{overflow-wrap:anywhere}
 :host([lang=en]) footer{flex-wrap:wrap;row-gap:2px}
 :host([lang=en]) .history{font-size:10.5px}
 :host([lang=en]) .labels .choose{font-size:10px;white-space:nowrap}
 :host([lang=en]) button.save{white-space:normal}
 @container(max-width:290px){
 :host([lang=en]) .labels .choose{font-size:10px;padding-inline:2px}
 :host([lang=en]) .history{grid-template-columns:1fr}
 :host([lang=en]) .filters label{font-size:11px}
 }
  .empty{padding:12px;line-height:1.55;border-radius:12px}
  .empty .strong{min-height:32px;padding:5px 12px;border-radius:8px;margin-top:12px}
  .filters .pickbar{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px;margin:6px 0;align-items:center}
  .filters .pickbar button{min-height:24px;padding:2px 6px;background:var(--block);border:1px solid var(--line);border-radius:6px;white-space:nowrap}
  .tokenmeta{flex-wrap:wrap}
  .tokenmeta small{white-space:nowrap}
  .history{font-variant-numeric:tabular-nums}
  @container(max-width:290px){
    .filters .pickbar{grid-template-columns:repeat(2,minmax(0,1fr))}
    .filters .pickbar span{grid-column:1/-1}
    .history{grid-template-columns:1fr}
    .history>span:nth-child(even){text-align:left}
  }
  @container(max-width:245px){
    .positions .hold,.positions .labels{grid-template-columns:1fr 1fr 1fr;column-gap:5px;font-size:11px}
    .positions .asset,.positions .labels .choose{grid-column:1/-1}
    .positions .asset .thumb{display:grid}
    .positions .hold{padding:4px 6px 6px;row-gap:2px}
    .positions .labels{row-gap:5px;padding-inline:6px}
    .positions .labels span:first-of-type,.hold>.value.usd{text-align:left}
    .positions .labels span:nth-of-type(2),.hold>.value.result{text-align:center}
    .positions .labels .choose{min-height:22px;padding:2px 6px;font-size:11px}
    .tokenmeta button{min-height:24px}
    .filters{margin-inline:0}
  }
  /* The same wallet view can be floating, docked, in the sidebar or the API manager. */
  :host([data-density]) section{--main:14px;--note:12px;--icon:18px;--target:29px;font-size:var(--main)}
  :host([data-density=large]) section{--main:16px;--note:14px;--icon:20px;--target:32px}
  :host([data-density]) :is(.title,.summary .name,.name){font-size:calc(var(--main) + 1px)}
  :host([data-density]) .title{min-width:0;overflow:hidden;text-overflow:ellipsis}
  :host([data-density]) :is(label>input,label>select,label>textarea){font-size:var(--main)}
  :host([data-density]) :is(.count,.addr,.chain,.summary .chain,.choose,.line .more,.history,.weak,
    .pickbar,.pickbar button,.filters,.filters small,.tokenmeta label,.tokenmeta button,.latest .kind,.latest small,
    small,label,.tail,footer,#tier,#dock,#api){font-size:var(--note);line-height:1.45}
  :host([data-density]) :is(.labels .choose,.positions .labels){font-size:var(--note)}
  :host([data-density]) :is(.hold,.positions .hold,.hold .coin,.menu){font-size:calc(var(--main) - 1px)}
  :host([data-density]) .hold{min-height:calc(var(--target) + 2px)}
  :host([data-density]) :is(.latest .thumb,.hold .thumb){height:var(--icon);width:var(--icon)}
  :host([data-density]) .latest{row-gap:4px}
  :host([data-density]) .latest .thumb{width:calc(var(--icon) + 4px);height:calc(var(--icon) + 4px)}
  :host([data-density]) .summary .line{min-height:var(--target)}
  :host([data-density]) :is(header button,.addr,.summary .more,.summary .reveal,form button,.menu button,.empty button){min-height:var(--target)}
  :host([data-density]) header :is(.mark,.add){width:var(--target);height:var(--target);flex:none}
  :host([data-density]) :is(header button,.reveal,.detail) svg{width:var(--icon);height:var(--icon)}
  :host([data-density]) :is(.addr,.choose) svg{width:var(--main);height:var(--main)}
  :host([data-density]) .latest .ticker{min-width:0}
  :host([data-density]) .history{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:5px}
  :host([data-density]) :is(.tail,#status,.menu){overflow-wrap:anywhere}
  :host([data-density]) .tokenmeta label{flex-wrap:wrap}
  :host([data-density]) input[type=checkbox]{width:16px;height:16px}
  :host([data-density]) :is(.filters .pickbar button,.tokenmeta button){min-height:27px;white-space:normal}
  :host([data-density]) .filters .pickbar{overflow-wrap:anywhere}
  :host([data-density]) .filters .pickbar .coin{min-width:0}
  :host([data-density]) .labels .choose{white-space:normal;line-height:1.25}
  :host([data-density]) .positions .labels span{overflow-wrap:anywhere}
  :host([data-density]) :is(.positions .labels,.hold){grid-template-columns:minmax(0,1fr) 23% 24% 18%}
  @container(max-width:410px){
    :host([data-density]) header{padding-inline:5px;gap:2px}
    :host([data-density]) :is(header button,#takeBack,#dock){padding-inline:3px;gap:2px;font-size:12px}
    :host([data-density]) .drag,:host([data-density]) .addr span{display:none}
    :host([data-density]) :is(.positions .labels,.hold){grid-template-columns:repeat(3,minmax(0,1fr));gap:3px 5px}
    :host([data-density]) :is(.hold .asset,.positions .labels .choose){grid-column:1/-1}
    :host([data-density]) .positions .asset .thumb{display:grid}
    :host([data-density]) :is(.hold>.value.usd,.positions .labels span:first-of-type){text-align:left}
    :host([data-density]) :is(.hold>.value.result,.positions .labels span:nth-of-type(2)){text-align:center}
    :host([data-density]) .hold{padding-block:4px 6px}
    :host([data-density]) .hold+.hold{border-top:1px solid var(--line)}
    :host([data-density]) .filters .pickbar{grid-template-columns:repeat(2,minmax(0,1fr))}
    :host([data-density]) .filters .pickbar span{grid-column:1/-1}
    :host([data-density]) .filters .pickbar .coin{max-width:100%}
  }
  @container(max-width:350px){
    :host([data-density]) header .mark{display:none}
    :host([data-density]) header .title{font-size:14px}
    :host([data-density]) .history{grid-template-columns:minmax(0,1fr)}
    :host([data-density]) .history>span:nth-child(even){text-align:left}
    :host([data-density]) .filters{margin-inline:0}
    :host([data-density]) .latest b{max-width:45cqi}
    :host([data-density]) .hold>.value{font-size:var(--note)}
    :host([data-density]) .positions .labels{font-size:12px}
  }
  /* A card represents an address. Every linked token and trade retains its network. */
  .network{flex:none;color:light-dark(var(--day),var(--ink));background:color-mix(in srgb,currentColor 11%,transparent);
    font-size:var(--note,10.5px);font-weight:650;line-height:1.55;white-space:nowrap;padding:0 5px;border-radius:5px}
  .summary .edit,.networks button,.scope button,.retry,.showall,.setup{font-size:var(--note,11.5px);min-height:var(--target,25px)}
  .summary .edit{color:var(--weak);white-space:nowrap}.summary .edit:hover{color:var(--green)}
  .scope,.legend,.notice,.tradeasset{display:flex;align-items:center;gap:4px;min-width:0}
  .scope,.legend,.notice{flex-wrap:wrap}
  .scope{margin:8px 9px 6px;background:var(--soft);border:1px solid var(--line);border-radius:8px;gap:2px;padding:2px}
  .scope button{flex:1 1 auto;white-space:nowrap;padding:2px 6px;font-size:var(--note,12px);min-height:var(--target,24px);font-weight:500}
  .scope button:hover{background:var(--block);color:var(--text)}
  .scope button[aria-pressed=true]{background:light-dark(var(--day),var(--ink));color:light-dark(white,#10201b);font-weight:650}
  .scope .neticon{width:13px;height:13px}
  .scope button[aria-pressed=true] .neticon{display:none}
  .networks button{background:var(--soft);border:1px solid var(--line);padding:3px 7px;border-radius:7px;font-weight:550}
  .networks button[aria-pressed=true],.networks button:hover{
    color:light-dark(var(--day),var(--ink));border-color:color-mix(in srgb,currentColor 58%,var(--line));background:color-mix(in srgb,currentColor 9%,var(--block))}
  .networks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
  .networks button{justify-content:flex-start;min-width:0;min-height:34px;padding:4px 6px;gap:4px;white-space:nowrap}
  .networks button:disabled{opacity:.72}.networks button>svg{margin-left:auto}
  .neticon{width:15px;height:15px;display:inline-grid;place-items:center;border-radius:50%;font-size:10px;flex:none}
  .neticon svg{height:12px;width:12px;fill:currentColor}
  #editor form{grid-template-columns:minmax(0,1fr)}
  #roster button{display:block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}
  #roster:empty,form small:empty{display:none}
  #editor .save{min-height:33px}
  .notice{margin:5px 9px 8px;line-height:1.5;overflow-wrap:anywhere;font-size:var(--note,11.5px)}
  .notice>.sp{flex:1 1 110px}
  .retry,.showall,.setup{color:var(--green)}
  .showall{width:100%;margin-top:5px}
  .stats{display:grid;grid-template-columns:1.15fr 1fr .84fr;gap:4px;padding:2px 3px 5px}
  .stats>div{text-align:right;min-width:0}
  .stats>div:first-child{text-align:left}
  .stats small{display:block;font-size:var(--note,11px)}
  .stats .value{font-weight:700;font-size:var(--main,clamp(12px,4.5cqi,16px));letter-spacing:-.22px;overflow-wrap:anywhere}
  .stats>div:first-child .value{font-size:var(--main,clamp(13px,4.9cqi,17px))}
  .distribution{display:flex;border-radius:4px;height:4px;gap:2px;overflow:hidden;margin:1px 3px 0}
  .distribution i,.legend i{background:var(--edge)}
  .legend{margin:6px 3px 0;gap:3px 13px;color:var(--weak);font-size:var(--note,10.5px)}
  .legend span{display:flex;gap:4px;align-items:center}
  .stats+.labels,.legend+.labels,.positions .notice+.labels{border-top:1px solid var(--line);margin-top:5px;padding-top:5px}
  .labels .countlabel{font-size:inherit;justify-self:start;background:none;padding:0;min-height:20px;color:var(--weak);white-space:normal;text-align:left}
  .asset .network{margin-left:3px;font-size:var(--note,10px);padding:0 3px}
  .position .coin{display:flex;align-items:center}
  .hold .ticker,.tradeasset .ticker{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .positions .updated{margin:6px 3px 0;padding:0!important;font-size:var(--note,10.5px);color:var(--weak)}
  .positions .notice{margin-inline:3px}
  .hold>.value{letter-spacing:-.15px}
  .filters{overflow-wrap:anywhere}
  :host(:not([data-inline])) article>.tail{margin:4px 9px 8px}
  @container(max-width:440px){
    .summary .addr span{display:none}
    .positions .hold.hasnet .asset .thumb{display:none}
    .hold.hasnet .coin{gap:0}
    .hold.hasnet .network{font-size:var(--note,9.5px)}
  }
  @container(max-width:370px){
    .summary .edit svg{display:none}
    .scope{margin-inline:6px}.scope button{padding-inline:6px}
    .summary .more,.summary .addr,.summary .reveal{min-width:18px}
    .summary .line{gap:3px}
    :host([data-density]) .networks{grid-template-columns:repeat(2,minmax(0,1fr))}
    .positions .hold.hasnet .asset{display:grid;grid-template-columns:auto minmax(0,1fr);justify-items:start;row-gap:1px}
    .hold.hasnet .asset .detail{grid-column:1;grid-row:1;min-height:18px}
    .hold.hasnet .asset .network{grid-column:2;grid-row:2;margin:0}
    .hold.hasnet .asset .transfer{grid-column:1;grid-row:2;margin-left:-5px;width:15px;height:15px}
    :host([data-density]) .positions .hold.hasnet .asset{display:flex}
    :host([data-density]) .hold.hasnet .asset .network{margin-left:4px}
  }
  @container(max-width:310px){
    .networks{grid-template-columns:repeat(2,minmax(0,1fr))}
    .summary .edit{padding:0;min-width:20px}
    .scope button{padding-inline:5px}.scope .neticon{display:none}
    .positions .stats .value{font-size:var(--note,12px)}
    .summary .line>.network{font-size:11px;padding-inline:4px}
    :host([data-density]) .summary .latest{flex-wrap:wrap;row-gap:2px;font-size:var(--note)}
    :host([data-density]) .latest .tradeasset{max-width:55%}
    :host([data-density]) .latest b{max-width:45%}
    :host([data-density]) .summary .latest small{font-size:12px}
    :host([data-density]) .summary .line>.network{font-size:12px}
  }
  @container(max-width:254px){.summary .edit span{display:none}.summary .edit svg{display:block}}
  @container(max-width:273px){
    .positions .hold,.positions .labels{grid-template-columns:repeat(3,minmax(0,1fr));column-gap:4px}
    .positions .hold.hasnet .asset,.positions .asset{grid-column:1/-1;display:flex}
    .positions .labels .choose{grid-column:1/-1}
    .hold.hasnet .asset .network{margin-left:4px}
    .positions .labels span:first-of-type,.hold>.value.usd{text-align:left}
    .positions .labels span:nth-of-type(2),.hold>.value.result{text-align:center}
    .stats{grid-template-columns:1fr 1fr}.stats>div:first-child{grid-column:1/-1}
    .stats>div:nth-child(2){text-align:left}
  }
  .notice .connectHoldings{padding-inline:1px;white-space:normal;text-align:left;justify-content:flex-start}
  footer #status{min-width:0;overflow-wrap:anywhere}
:host{--key-icon:url(data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIGZpbGw9Im5vbmUiIHN0cm9rZT0iYmxhY2siIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiBhcmlhLWhpZGRlbj0idHJ1ZSIgdmlld0JveD0iMCAwIDI0IDI0Ij48cGF0aCBkPSJNMiAyMnYtNWw4LjItOC4yYTYgNiAwIDEgMSA1IDVMMTIgMTdIOXYzSDZ2MnpNMTYgN2guMDEiLz48L3N2Zz4=)}
/* The list alone scrolls inside the wallet panel. */
:host([data-inline]),:host([data-inline]) section{height:100%;min-height:0}
:host([data-inline]) #body{height:100%;min-height:0;display:flex;flex-direction:column}
:host([data-inline]) .list{flex:1 1 auto;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding-bottom:5px;scroll-padding-block:4px}
:host([data-inline]) footer{position:relative;flex:none;border-top:1px solid var(--line);padding:5px 1px;min-height:38px;gap:7px;background:var(--base)}
:host([data-inline]) footer .dot{flex:none}
:host([data-inline]) footer #api{padding:2px 8px;min-height:27px;gap:5px;border:1px solid color-mix(in srgb,currentColor 65%,var(--line));border-radius:7px;background:transparent;color:var(--green);font-weight:600}
:host([data-inline]) footer #api:hover{background:color-mix(in srgb,var(--green) 9%,var(--base))}
:host([data-inline]) footer #api::before{content:'';width:14px;height:14px;background:currentColor;mask:var(--key-icon) center/contain no-repeat}
:host([data-inline]) .toast{position:absolute;bottom:calc(100% + 6px);pointer-events:none}
article{margin-bottom:5px;border-radius:10px}
article:last-child{margin-bottom:0}
.summary{min-height:48px;padding-block:2px 3px;column-gap:6px}
.summary .line{min-height:24px}
.summary .latest{min-height:18px;line-height:1.35}
.summary .notice{margin:0}
.scope{margin:4px 6px 2px;padding:1px;border-radius:7px}
.scope button{padding-block:1px;min-height:var(--target,24px)}
.positions{padding:3px 6px 5px}
.scope+.positions{padding-top:1px}
.stats{padding:1px 3px 3px}
.stats .value{line-height:1.3}
.distribution{height:3px;margin-top:0}
.legend{margin:3px 3px 0;gap:1px 10px}
.stats+.labels,.legend+.labels,.positions .notice+.labels{margin-top:3px;padding-top:2px}
.positions .labels,.positions .hold{padding-inline:3px}
.positions .hold{min-height:25px;padding-block:1px}
.positions .updated{margin-top:3px}
.positions .showall{min-height:var(--target,24px);padding-block:1px}
.notice:not(.summary .notice){margin-block:3px 4px}
:host([data-density]) .positions .hold{min-height:var(--target);padding-block:2px}
/* Leave space for a transfer indicator in the original second row. */
@container (min-width:294px) and (max-width:370px){
 :host(:not([data-density])) .positions .hold.hasnet .asset:not(:has(.transfer)){
   display:flex;gap:1px;min-width:0;
   & .network{margin-left:3px}
   & .detail{min-height:23px}
 }
}
@container(max-width:293px){
 .positions .hold.hasnet .asset{row-gap:0}
}
@container(max-width:273px){
 .positions .hold{row-gap:0;padding-block:2px 3px}
 .positions .labels{row-gap:1px}
}

</style>
  <section aria-label="贴身盯防 PVE 看板">
    <header><span class="drag">${grip}</span><span class="mark">${eye}</span>
      <span class="title" title="PVE 看板">贴身盯防</span><span class="count"></span><span id="tier"></span>
      <span class="sp"></span><button id="takeBack" data-op="back" title="收回到侧边栏" hidden>收回${icon('M4 12h16m-7-7 7 7-7 7',14)}</button><button id="dock" data-op="dock">合并</button>
      <button data-op="add" class="add" aria-label="添加钱包" title="添加钱包">${icon('M12 4v16M4 12h16',18)}</button>
      <button data-op="settings" title="${txt('API 设置','API settings')}" aria-label="${txt('API 设置','API settings')}">${icon('M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0')}</button>
      <button data-op="fold" title="折叠或展开" aria-label="折叠或展开"></button></header>
    <div id="body"><div class="list"><div id="editor"></div><div id="cards"></div></div>
    <footer><span class="dot"></span><span class="sp" id="status"></span><button data-op="api" id="api">${txt('API 设置','API settings')}</button></footer>
    </div><div class="resize" title="拖动调宽 · 双击复位"></div><div class="toast" role="status" hidden></div>
  </section>`;
  const $=s=>root.querySelector(s);
  if(sidebar)$('footer').append($('.toast'));
  let rosterNames=new Map();
  let cfg={},list=[],state={},watch=new Map(),fresh=new Map(),pending=new Map(),expanded=new Set(),menus='',editing=false,asked='',themeFn,rows=0;
  let layout={},lastMarkup='',toastTimer,queued,active=false,busy=false,dragging=false;
  const ago=ts=>{let n=Math.max(0,Math.floor((Date.now()-ts)/1000));return n<60?n+' 秒前':n<3600?Math.floor(n/60)+' 分钟前':n<86400?Math.floor(n/3600)+' 小时前':new Date(ts).toLocaleDateString(globalThis.WtpLang?.locale)};
  const money=(v,signed=false)=>v==null?'—':(signed&&v>0?'+':v<0?'−':'')+'$'+Math.abs(v).toLocaleString('en-US',{notation:Math.abs(v)>=1e6?'compact':'standard',maximumFractionDigits:Math.abs(v)<1?5:2});
  const cls=n=>n==null||!n?'':n>0?'pos':'neg';
  const token=(w,t)=>{
    const url=WtpResonance.tokenUrl(w.net,t.ca);
    if(sidebar&&url){
      const logo=WtpMonitor.imageURL(t.logo)||globalThis.WtpSide.logo(w.net,t.ca);
      const thumb='<span class="thumb" aria-hidden="true">'+(logo?'<img referrerpolicy="no-referrer" loading="lazy" src="'+e(logo)+'" alt="">':e(Array.from(t.symbol||'?')[0]))+'</span>';
      return '<a class="coin" href="'+e(url)+'" target="_blank" rel="noopener noreferrer" title="'+e(t.symbol+' · '+t.ca)+'">'+thumb+'<span class="ticker">'+e(t.symbol)+'</span></a>';
    }
    return url?'<a class="coin" href="'+e(url)+'" target="_blank" rel="noopener noreferrer" title="'+e(t.symbol+' · '+t.ca)+'"><span class="ticker">'+e(t.symbol)+'</span> '+arrow+'</a>':e(t.symbol);
  };
  if(sidebar)root.addEventListener('error',ev=>{
    if(ev.target.matches?.('.thumb img'))ev.target.replaceWith(Array.from(ev.target.closest('.coin')?.textContent||'?')[0]);
  },true);
  function toast(msg){
    clearTimeout(toastTimer);const x=$('.toast');x.hidden=false;x.textContent=msg;
    toastTimer=setTimeout(()=>x.hidden=true,3200);
  }
  function chosen(s,w){
    if(!Array.isArray(w.picks))return s.list.slice(0,3);
    const map=new Map(s.list.map(x=>[x.ca,x]));
    return w.picks.map(a=>map.get(a)).filter(Boolean).slice(0,3);
  }
  const percent=n=>n==null?'—':(n>0?'+':'')+n.toFixed(1)+'%';
  function transferMark(x){
    if(!x.ins&&!x.outs)return '';
    const counts=[x.ins&&x.ins+' 次转入',x.outs&&x.outs+' 次转出'].filter(Boolean).join('、');
    const hint='该代币存在 '+counts+'。转账不计入买卖次数，可能影响成本、总盈亏和收益率，仅供参考。';
    const path=x.ins&&x.outs?'M3 8h17l-4-4M21 16H4l4 4':x.ins?'M19 5L5 19M5 7V19H17':'M5 19L19 5M7 5H19V17';
    return `<span class="transfer" role="img" title="${e(hint)}" aria-label="${e(hint)}">${icon(path,14)}</span>`;
  }
  // 展开状态只留在当前看板，按钱包和合约区分，更新行情或改变顺序时仍可定位到同一代币。
  const details=new Set();
  const detailKey=(id,ca)=>id+'|'+ca;
  function positionInfo(x,w){
    const qty=x.qty.toLocaleString('en-US',{maximumSignificantDigits:8});
    const opened=x.opened?`<span data-ts="${x.opened}"></span>`:'—';
    return `<div class="history">
      <span data-verbatim>${label(w.net)} · ${e(x.symbol)}</span><span>${txt('累计买入','Total bought')} ${money(x.cost)}</span>
      <span title="数量 ${x.qty}">数量 ${qty}</span><span>建仓 ${opened}</span>
      <span title="累计买卖次数，不含转账">买 ${x.buys??'—'} 次 · 卖 ${x.sells??'—'} 次</span>
      <span title="转账可能影响成本和盈亏统计">转入 ${x.ins??'—'} 次 · 转出 ${x.outs??'—'} 次</span>
    </div>`;
  }
  function metric(label,n,kind){
    const full=kind==='rate'?percent(n):money(n,kind==='result');
    const hint=e(label+' '+full);
    let display=full;
    if(n!=null&&full.length>(kind==='rate'?7:9)){
      const compact=Math.abs(n).toLocaleString('en-US',{notation:'compact',maximumSignificantDigits:3});
      display=(n<0?'−':kind!=='usd'&&n>0?'+':'')+(kind==='rate'?compact+'%':'$'+compact);
    }
    return `<span class="value ${kind} ${kind==='usd'?'':cls(n)}" title="${hint}" aria-label="${hint}">${display}</span>`;
  }
  function picker(s,w,open,selected){
    const title=(open?'完成选择':'选择代币')+' · 已展示 '+selected.length+' 种，共 '+s.list.length+' 种 · '+(w.filter!==false?'过滤已开':'过滤已关');
    return `<button class="choose" data-op="expand" title="${title}" aria-label="${title}" aria-expanded="${open}">${open?'完成':selected.length+'/'+s.list.length+' 币'} ${open?up:down}</button>`;
  }
  function holdings(s,w,open,selected,full,tagged){
    const set=new Set(selected.map(x=>x.ca)),filter=w.filter!==false;
    const items=open||full?s.list:selected;
    const options=open?`<div class="filters">
        <label><input type="checkbox" data-pref="filter" ${filter?'checked':''}>过滤空投、异常及仅转入</label>
        <div class="pickbar"><span>${Array.isArray(w.picks)?'自选':'持仓价值前三'} · ${selected.length}/3</span><button data-op="auto">恢复自动</button><button data-op="none">清空选择</button></div>
        <small>最多勾选 3 个代币。关闭过滤可核对转入。</small>
      </div>`:'';
    const lines=items.map(x=>holdingRow(w,x,tagged,open?set:null)).join('');
    const muted=open&&s.muted?.length?`<div class="filters"><b>已隐藏 · ${s.muted.length}</b>${s.muted.map(x=>`<div class="pickbar">${token(w,x)}<small>${short(x.ca)}</small>${x.why==='手动隐藏'?`<button data-op="unmute" data-ca="${e(x.ca)}">恢复</button>`:`<small>${e(x.why)}</small>`}</div>`).join('')}</div>`:'';
    return options+(lines?lines:`<div class="tail weak">${s.list.length?'未选择在卡片展示的代币':filter?'暂无符合条件的持仓':'暂无可见持仓'}</div>`)+muted;
  }
  function holdingRow(w,x,tagged,set){
      const show=details.has(detailKey(w.id,x.ca)),symbol=e(x.symbol),ca=e(x.ca);
      const label=(show?'收起':'展开')+' '+symbol+' 持仓详情';
      return `<div class="hold position ${tagged?'hasnet':''}" data-id="${w.id}">
        <div class="asset">
          <button class="detail" data-op="detail" data-ca="${ca}" aria-label="${label}" title="${label}" aria-expanded="${show}">${down}</button>
          ${token(w,x)}${tagged?netTag(w.net):''}${transferMark(x)}
        </div>
        ${metric('持仓价值',x.usd,'usd')}${metric('总盈亏',x.profit,'result')}${metric('收益率',x.pct,'rate')}
        ${show?positionInfo(x,w):''}${show&&globalThis.WtpCallout?.matches(w)?`<div class="pickbar" style="grid-column:1/-1"><button data-op="callout" data-ca="${ca}" data-symbol="${symbol}">↗ 快捷喊单</button></div>`:''}
        ${set?`<div class="tokenmeta"><label><input aria-label="选择 ${symbol}" type="checkbox" data-pref="pick" value="${ca}" ${set.has(x.ca)?'checked':''}>展示 <small title="${ca}">${short(x.ca)}</small></label><button data-op="mute" data-ca="${ca}">隐藏此代币</button></div>`:''}</div>`;
  }
  async function setTokens(id,op,ca,on){
    const w=watch.get(id),s=state.results?.[id]?.snap;
    if(!w||!s)return;
    const prefs={id,picks:w.picks??null,hiddenTokens:w.hiddenTokens||[],filter:w.filter!==false};
    if(op==='filter')prefs.filter=on;
    if(op==='auto')prefs.picks=null;
    if(op==='none')prefs.picks=[];
    if(op==='pick'){
      const picks=new Set(chosen(s,w).map(x=>x.ca));
      if(on)picks.add(ca);else picks.delete(ca);
      if(picks.size>3)throw Error('最多选 3 种，请先取消一项');
      prefs.picks=[...picks];
    }
    if(op==='mute'||op==='unmute'){
      const hidden=new Set(prefs.hiddenTokens);
      if(op==='mute')hidden.add(ca);else hidden.delete(ca);
      prefs.hiddenTokens=[...hidden];
      if(prefs.picks)prefs.picks=prefs.picks.filter(a=>!hidden.has(a));
    }
    await call('tokens',prefs);await read();
  }
  root.addEventListener('change',async ev=>{
    const input=ev.target;
    if(!ev.isTrusted||!input.dataset.pref)return;
    try{
      await setTokens(input.closest('[data-id]').dataset.id,input.dataset.pref,input.value,input.checked);
    }catch(err){input.checked=!input.checked;toast(err.message)}
  });
  const trackedLogos=new Map(),revealed=new Set(),scopes=new Map(),fullLists=new Set();
  // Addresses group only presentation. Network IDs are still authoritative for
  // observations, hidden tokens, trade links, manual picks and scheduled reads.
  let groups=new Map();
  function regroup(){
    const previous=groups;
    groups=new Map();
    for(const w of list){
      let group=groups.get(w.address);
      if(!group){
        if(!previous.has(w.address)&&(!sidebar||!previous.size&&!groups.size))revealed.add(w.address);
        group=[];groups.set(w.address,group);
      }
      group.push(w);
    }
    for(const addr of revealed)if(!groups.has(addr))revealed.delete(addr);
    for(const addr of fullLists)if(!groups.has(addr))fullLists.delete(addr);
    for(const [addr,net] of scopes)if(!groups.get(addr)?.some(w=>w.net===net)||groups.get(addr).length===1)scopes.delete(addr);
    if(!watch.has(asked))asked='';
    if(!watch.has(menus))menus='';
  }
  function latestTrade(nets,connected){
    let chosen=null,owner=null;
    const failed=[];
    for(const w of nets){
      const result=connected?state.results?.[w.id]:null;
      if(result?.activityErr)failed.push(label(w.net));
      const t=result?.latest&&result.latest.ts>(w.last?.ts||0)?result.latest:w.last;
      if(t&&(!chosen||t.ts>chosen.ts)){chosen=t;owner=w}
    }
    let html='';
    if(chosen){
      const t=chosen,logo=connected&&state.results?.[owner.id]?.snap?.list.find(x=>x.ca===t.ca)?.logo;
      html=`<div class="latest ${t.buy?'buy':'sell'}" data-id="${owner.id}" title="${t.api?'API 补查':'最近成交'}">
        <div class="tradeasset">${token(owner,logo?{...t,logo}:t)}${netTag(owner.net)}</div>
        <span class="kind">${e(t.act)}</span><b title="${money(t.usd)}">${money(t.usd)}</b>
        <small><span data-ts="${t.ts*1000}"></span></small>
      </div>`;
    }else html=`<div class="notice weak">${txt('暂无成交记录','No trades yet')}</div>`;
    if(failed.length)html+=`<div class="notice warning activity-warning">${failed.join(' · ')} · ${chosen?txt('最新成交补查失败，显示上次记录','Trade check failed. Showing last known trade.'):txt('最新成交补查失败，等待重试','Trade check failed. Waiting to retry.')}</div>`;
    return html;
  }
  // Never combine rows by symbol or by contract alone. A ticker (or even the
  // exact same contract address) can refer to a different asset on each chain.
  function sumBy(items,key){
    let value=0;
    for(const x of items){
      if(!Number.isFinite(x[key])||(key==='cost'&&x[key]<=0))return null;
      value+=x[key];
    }
    return Number.isFinite(value)?value:null;
  }
  function stats(ready,partial){
    const all=ready.flatMap(({snap})=>snap.list);
    if(!all.length)return '';
    const usd=sumBy(all,'usd'),profit=sumBy(all,'profit'),cost=sumBy(all,'cost');
    const ratio=profit!=null&&cost>0?profit/cost*100:null;
    const pct=Number.isFinite(ratio)?ratio:null;
    const worth=partial?txt('已更新持仓','Updated value'):txt('持仓价值','Value');
    let html=`<div class="stats">
      <div><small>${worth}</small>${metric(worth,usd,'usd')}</div>
      <div><small>总盈亏</small>${metric('总盈亏',profit,'result')}</div>
      <div title="${txt('总盈亏除以累计买入成本','Total P&L divided by historical buy cost')}"><small>收益率</small>${metric('收益率',pct,'rate')}</div></div>`;
    if(usd==null||profit==null||pct==null)html+=`<div class="notice warning">${txt('部分报价、成本或盈亏不全，相关合计用 — 表示。','Missing prices, costs or P&L. Unavailable totals show —.')}</div>`;
    if(usd>0&&ready.length>1){
      const parts=ready.map(({w,snap})=>({net:w.net,p:sumBy(snap.list,'usd')/usd*100}));
      html+=`<div class="distribution" aria-hidden="true">${parts.filter(({p})=>p>0).map(({net,p})=>`<i class="${net}" style="width:${p}%"></i>`).join('')}</div>
        <div class="legend">${parts.map(({net,p})=>`<span class="${net}"><i class="dot"></i>${label(net)} ${p.toFixed(1)}%</span>`).join('')}</div>`;
    }
    return html;
  }
  function portfolio(nets,tagged){
    const grouped=nets.length>1,address=nets[0].address,full=fullLists.has(address);
    const ready=[],waiting=[],failed=[];
    for(const w of nets){
      const {snap,err,partial}=state.results?.[w.id]||{};
      if(err)failed.push({w,err,snap});
      else if(!snap)waiting.push(label(w.net));
      else ready.push({w,snap,partial});
    }
    let notices=failed.map(({w,err})=>`<div class="notice warning"><span class="sp">${label(w.net)} · ${e(err)}</span>
      <button class="retry" data-op="retry" data-id="${w.id}" ${state.cooldown>Date.now()?'disabled':''}>${txt('重试','Retry')} ${label(w.net)}</button></div>`).join('');
    if(waiting.length)notices+=`<div class="notice weak">${waiting.join(' · ')} · ${txt('正在获取持仓…','Loading holdings…')}</div>`;
    const partial=ready.length!==nets.length;
    if(grouped&&partial&&ready.length)notices+=`<div class="notice warning">${txt('仅统计 '+ready.length+'/'+nets.length+' 条链','Includes '+ready.length+'/'+nets.length+' networks')}</div>`;
    // A failed network cannot contribute to a cross-chain figure. It may still
    // show the timestamped last complete snapshot when viewed on its own.
    if(!grouped&&failed[0]?.snap){
      ready.push(failed[0]);
      notices+=`<div class="notice warning">${txt('上次快照','Last snapshot')} · <span data-ts="${failed[0].snap.at}"></span></div>`;
    }
    if(!ready.length)return notices;
    const paging=ready.filter(r=>r.partial).map(r=>label(r.w.net));
    if(paging.length)notices+=`<div class="notice weak">${paging.join(' · ')} · ${txt('正在翻页，显示上次完整快照','Loading more pages. Showing the last complete snapshot.')}</div>`;
    let header='',lines='',toggle='',count=0;
    const {w,snap}=ready[0];
    if(grouped){
      const assets=ready.flatMap(({w,snap})=>snap.list.map(x=>({w,x}))).sort((a,b)=>(b.x.usd??-1)-(a.x.usd??-1));
      count=assets.length;
      if(!count)return notices+`<div class="notice weak">${txt('所选网络暂无可见持仓','No visible holdings on these networks')}</div>`;
      header=`<div class="choose countlabel" title="${txt('切换到单链可自选或隐藏代币','Select a network to pick or hide tokens')}">${txt('代币 · '+count+' 项',count+' tokens')}</div>`;
      lines=(full?assets:assets.slice(0,3)).map(({w,x})=>holdingRow(w,x,true,null)).join('');
    }else{
      const open=expanded.has(w.id),selected=chosen(snap,w);
      count=snap.list.length;
      header=picker(snap,w,open,full?snap.list:selected);
      lines=holdings(snap,w,open,selected,full,tagged);
      if(open||!full&&selected.length===count)toggle=null;
    }
    if(toggle!==null&&(count>3||!grouped&&Array.isArray(w.picks)&&count>0)){
      const folded=!grouped&&Array.isArray(w.picks)?txt('收起至自选','Show selected'):txt('收起至前 3 项','Show top 3');
      toggle=`<button class="showall" data-op="showall" aria-expanded="${full}">${full?folded:txt('查看全部 '+count+' 项持仓','View all '+count+' holdings')} ${full?up:down}</button>`;
    }
    const labels=count?'<span>持仓价值</span><span>盈亏</span><span>收益率</span>':'';
    const at=Math.min(...ready.map(r=>r.snap.at));
    const update=ready.length>1?txt('最早更新于','Oldest update'):txt('持仓更新于','Updated');
    return notices+`<div class="positions" data-id="${w.id}">
      ${stats(ready,partial&&grouped)}
      <div class="labels">${header}${labels}</div>${lines}${toggle||''}
      <div class="updated">${update} <span data-ts="${at}"></span></div></div>`;
  }
  // A saved shared key and plan only indicate that setup has started.
  // Existing independent credentials work even without a shared key.
  function accessState(){
    if(state.mismatch)return state.sharedPlan?
      [txt('签名待匹配','Signature needed'),txt('共用 Key 已变更，重新匹配签名','Shared key changed. Link a matching signature')]:
      [txt('未配置 Key','No API key'),txt('共用 Key 已移除，恢复配置','Shared key removed. Restore settings')];
    if(state.connected)return [txt('持仓已连接','Holdings connected')];
    if(state.configured)return [txt('持仓签名已锁定','Signature locked'),txt('持仓签名已锁定，点击解锁','Signature locked. Unlock holdings')];
    if(state.sharedPlan)return [txt('已保存 Key · 待签名','Key saved · Signature needed'),txt('Key 已保存，绑定签名查看持仓','Key saved. Link a signature for holdings')];
    return [txt('未配置 Key','No API key'),txt('配置 API Key 和签名查看持仓','Set up API key and signature for holdings')];
  }
  function unlockedHint(){
    return `<div class="notice"><button data-op="api" class="setup connectHoldings">${accessState()[1]} ›</button></div>`;
  }
  function card(group,i){
    const first=group[0],{address,id}=first,visible=revealed.has(address);
    const multi=group.length>1,evm=first.net!=='sol',scope=visible&&multi&&scopes.get(address);
    const nets=scope?group.filter(w=>w.net===scope):group;
    const paused=cfg.enabled===false||!cfg.pveEnabled,connected=!!state.connected&&!state.mismatch&&!paused;
    const name=rosterNames.get(address)||short(address);
    const wallet='https://gmgn.ai/'+nets[0].net+'/address/'+address;
    const confirm=multi?txt('移除这个钱包及其全部盯防网络？','Remove this wallet on all watched networks?'):'移除这个钱包？';
    const menu=asked===id?`<div class="row menu">${confirm}<button data-op="cancel">取消</button><button class="remove" data-op="confirm">确认移除</button></div>`:
      menus===id?`<div class="row menu"><button data-op="up" ${i?'':'disabled'}>上移</button><button data-op="down" ${i+1<groups.size?'':'disabled'}>下移</button><button class="remove" data-op="remove">移除</button></div>`:'';
    const choose=multi&&visible?`<div class="scope" aria-label="${txt('查看网络','View network')}">
      <button data-op="scope" data-net="" class="multi" aria-pressed="${!scope}">${txt('全部','All')}</button>
      ${group.map(({net})=>`<button class="${net}" data-op="scope" data-net="${net}" aria-pressed="${scope===net}" title="${netName(net)}">${netIcon(net)}${label(net)}</button>`).join('')}</div>`:'';
    const foldLabel=visible?'收起持仓':'展开持仓';
    const edit=txt('编辑盯防网络','Edit watched networks');
    return `<article data-id="${id}" class="${nets.length===1?nets[0].net:'multi'}">
      <div class="summary"><div class="line">
        <a href="${wallet}" target="_blank" rel="noopener noreferrer" class="name" title="${e(name)} · ${label(nets[0].net)} · ${address}">${e(name)}</a>
        <button data-op="copy" title="复制 ${address}" aria-label="复制钱包地址" class="addr">${rosterNames.has(address)?'<span>'+short(address)+'</span>':''}${copy}</button>
        ${multi?`<span class="network multi">EVM · ${group.length}${txt(' 链','')}</span>`:netTag(first.net)}
        <span class="sp"></span>
        ${evm?`<button data-op="edit" class="edit" aria-label="${edit}" title="${edit}">${gear}<span>${txt('选链','Edit')}</span></button>`:''}
        <button class="more" aria-label="更多" title="更多钱包操作" data-op="menu">•••</button>
        <button class="reveal" data-op="reveal" aria-expanded="${visible}" aria-label="${foldLabel}" title="${foldLabel}">${visible?up:down}</button>
      </div>${latestTrade(nets,connected)}</div>${menu}${choose}
      ${visible&&!paused?(connected?portfolio(nets,multi):unlockedHint()):''}
    </article>`;
  }

  function times(){
    for(const el of root.querySelectorAll('[data-ts]')){
      const ts=+el.dataset.ts;el.textContent=ago(ts);el.title=new Date(ts).toLocaleString(globalThis.WtpLang?.locale);
    }
  }
  let dock=null,joined=false,canJoin=false;
  const floating='position:fixed;z-index:2147483645;left:10px;top:90px;width:332px';
  function mount(){
    if(standalone)return;
    const attach=!!(active&&canJoin&&layout.join&&dock);
    if(attach!==joined||attach&&host.parentNode!==dock.slot){
      joined=attach;
      host.toggleAttribute('data-joined',joined);
      host.style.cssText=joined?'position:relative;width:100%':floating;
      (joined?dock.slot:document.documentElement).append(host);
      dock?.place();
    }
    $('#dock').hidden=!canJoin||(!dock&&!layout.join);
    $('#dock').textContent=joined?'拆分':layout.join?'待合并':'合并';
    $('#dock').title=joined?'恢复独立浮窗':layout.join?'等待共振面板，点击取消合并':'与共振面板合并，上下同时查看';
  }
  function applyTheme(){
    const forced=['light','dark'].includes(cfg.theme)?cfg.theme:null;
    let look=forced||(!standalone&&(themeFn?themeFn():state.pageTheme));
    if(!look)look=matchMedia('(prefers-color-scheme:light)').matches?'light':'dark';
    if(host.dataset.look!==look)host.dataset.look=look;
    if(sidebar)host.dataset.look=document.documentElement.dataset.theme||look;
    else if(standalone)document.documentElement.dataset.theme=look;
  }
  matchMedia('(prefers-color-scheme:light)').addEventListener('change',applyTheme);
  function render(){
    mount();applyTheme();
    if(host.hidden)return;
    const pro=!!state.connected&&!state.mismatch,paused=cfg.enabled===false||!cfg.pveEnabled;
    $('#body').hidden=!!layout.fold;host.toggleAttribute('data-fold',!!layout.fold);
    const fold=$('[data-op="fold"]');
    fold.innerHTML=layout.fold?down:up;
    fold.setAttribute('aria-expanded',String(!layout.fold));
    $('.count').textContent=groups.size;
    if(sidebar)globalThis.WtpSide.watchStatus(groups.size,!!layout.fold);
    const access=accessState()[0];
    $('#tier').textContent=pro&&state.shared?state.sharedPlan||'':access;
    $('#tier').classList.toggle('blue',pro);
    const limited=pro&&state.cooldown>Date.now();
    const failed=pro&&list.some(w=>state.results?.[w.id]?.err);
    const info=paused?'监测已暂停':limited?'限频等待 '+Math.ceil((state.cooldown-Date.now())/1000)+' 秒':
      failed?txt('部分持仓待重试','Holdings need retry'):pro?txt('持仓已连接 · 目标间隔 5 秒','Holdings connected · 5s target'):access;
    $('footer .dot').classList.toggle('ok',!!(!paused&&!limited&&!failed&&pro));
    $('#status').textContent=info;
    $('#api').textContent=txt('API 设置','API settings');
    $('#api').title=state.problem||txt('API 设置','API settings');
    $('#api').className=pro?'blue':'strong';
    if(sidebar){
      const toggle=document.getElementById('allCoins');
      const all=groups.size>0&&groups.size===revealed.size;
      toggle.hidden=!!layout.fold||!groups.size;
      toggle.firstChild.nodeValue=all?'全部收起':'全部展开';
      toggle.setAttribute('aria-expanded',String(all));
    }
    const markup=groups.size?[...groups.values()].map(card).join(''):'<div class="empty"><b>还没有重点钱包</b><small>添加你想持续关注的钱包，可查看最近成交。</small><br><button class="strong" data-op="add">＋ 添加第一个钱包</button></div>';
    if(lastMarkup!==markup){
      const top=$('.list').scrollTop;
      const focused=root.activeElement,owner=focused?.closest('article')?.dataset.id;
      const old=new Set([...root.querySelectorAll('article')].map(x=>x.dataset.id));
      const t=document.createElement('template');t.innerHTML=markup;
      for(const el of t.content.children){
        if(old.has(el.dataset.id)&&groups.get(watch.get(el.dataset.id)?.address)?.some(w=>fresh.has(w.id)))el.classList.add('flash');
      }
      fresh.clear();$('#cards').replaceChildren(t.content);lastMarkup=markup;
      if(owner){
        const row=[...root.querySelectorAll('article')].find(el=>el.dataset.id===owner);
        const target=[...row?.querySelectorAll('button,input')||[]].find(el=>
          el.closest('[data-id]')?.dataset.id===focused.closest('[data-id]')?.dataset.id&&
          el.dataset.net===focused.dataset.net&&el.dataset.op===focused.dataset.op&&el.dataset.ca===focused.dataset.ca&&
          el.dataset.pref===focused.dataset.pref&&el.value===focused.value);
        target?.focus({preventScroll:true});
      }
      $('.list').scrollTop=top;
    }
    times();position();
  }
  function position(){
    if(standalone||dragging)return;
    if(joined){dock.place();return}
    const width=Math.min(layout.fold?260:Math.max(300,layout.width||332),innerWidth-10);
    host.style.width=width+'px';
    const x=layout.x??(innerWidth>1020?innerWidth-width-505:12);
    host.style.left=Math.max(4,Math.min(x,innerWidth-width-5))+'px';
    host.style.top=Math.max(4,Math.min(layout.y??94,innerHeight-host.offsetHeight-5))+'px';
  }
  const saveLayout=()=>{if(!standalone)chrome.storage.local.set({pveLayout:layout}).catch(()=>{})};
  function drag(el,resize){
    el.addEventListener('pointerdown',ev=>{
      if(ev.button!==0||ev.target.closest('button'))return;
      if(joined){if(!resize)dock.drag(ev);return}
      const r=host.getBoundingClientRect();dragging=true;
      el.setPointerCapture(ev.pointerId);ev.preventDefault();
      el.onpointermove=m=>{
        const dx=m.clientX-ev.clientX,dy=m.clientY-ev.clientY;
        layout.x=r.left;layout.y=r.top;
        if(resize)layout.width=Math.min(680,Math.max(300,r.width+dx));
        else{layout.x+=dx;layout.y+=dy}
        dragging=false;position();dragging=true;
      };
      el.onlostpointercapture=()=>{el.onpointermove=null;dragging=false;position();saveLayout()};
    });
  }
  if(standalone){
    host.toggleAttribute('data-manager',!sidebar);
    $('#dock').hidden=true;$('.drag').hidden=!sidebar;
    if(sidebar){
      host.setAttribute('data-inline','');
      globalThis.WtpSide.watchActions({add:addWallet,refresh:heartbeat,collapse(){
        if(groups.size===revealed.size){revealed.clear();expanded.clear();fullLists.clear()}
        else for(const addr of groups.keys())revealed.add(addr);
        render();
      },fold(){layout.fold=!layout.fold;render();heartbeat()}});
    }
    document.getElementById('pveMount').append(host);$('.resize').hidden=true;
  }else{
    host.style.cssText=floating;
    host.setAttribute('data-side','');
    host.hidden=true;document.documentElement.append(host);
    $('header').classList.add('grab');drag($('header'),false);drag($('.resize'),true);
    $('header').ondblclick=ev=>{if(!ev.target.closest('button')){if(joined){dock.reset();return}layout={join:layout.join};saveLayout();render()}};
    $('.resize').ondblclick=()=>{delete layout.width;saveLayout();render()};
    window.addEventListener('resize',position);
  }
  globalThis.WtpDensity?.listen(mode=>{
    if(mode==='comfort'||mode==='large')host.dataset.density=mode;
    else delete host.dataset.density;
    if(!standalone&&!host.hidden)position();
  });
  function closeEdit(){$('#editor').replaceChildren();editing=false}
  async function addWallet(existing=''){
    if(editing){
      $('#editor').scrollIntoView({block:'nearest'});
      $('form [name=address]').focus();
      return;
    }
    const expected=existing?groups.get(existing).map(w=>w.net):null;
    layout.fold=false;menus=asked='';editing=existing||true;saveLayout();
    $('#editor').innerHTML=`<form>
      <div class="row"><b class="sp">${existing?txt('管理盯防网络','Edit watched networks'):'添加重点钱包'}</b><button type="button" data-op="close">取消</button></div>
      <label>公开钱包地址<input name="address" placeholder="地址、GMGN 钱包链接或本机名单" maxlength="512" required autocomplete="off" autocapitalize="off" spellcheck="false" ${existing?'readonly':''}></label>
      <div id="roster"></div>
      <div class="row" id="net-title"><b class="sp">${txt('盯防网络 · 可多选','Watch networks')}</b><small id="selected"></small></div>
      <div class="networks" role="group" aria-label="${txt('盯防网络','Watch networks')}"></div>
      <small id="detected" aria-live="polite" class="weak"></small>
      <small id="impact" class="warning"></small>
      <small role="alert" class="neg"></small>
      <button type="submit" class="save">${existing?txt('保存修改','Save changes'):'确认添加'}</button></form>`;
    const f=$('form'),z=f.elements,alert=f.querySelector('[role=alert]'),hint=$('#detected'),box=$('#roster');
    const impact=$('#impact'),count=$('#selected'),grid=$('.networks'),title=$('#net-title'),submit=f.querySelector('[type=submit]');
    let records=[],address='',locked=new Set(),nets=new Set(expected||[]),invalid='',suggested='',saving=false;
    let manual=false;
    const names=items=>items.map(label).join(' · ');
    grid.innerHTML=evm.map(n=>`<button type="button" data-net="${n}" title="${netName(n)}" class="${n}" aria-pressed="false">${netIcon(n)}${label(n)}${check}</button>`).join('');
    function draw(){
      const sol=nets.has('sol');
      grid.hidden=title.hidden=sol;
      count.textContent=txt('已选 ','Selected ')+nets.size+' / '+evm.length;
      for(const b of grid.children){
        const n=b.dataset.net,active=nets.has(n);
        b.disabled=locked.has(n)||saving;
        b.setAttribute('aria-pressed',String(active));b.lastElementChild.toggleAttribute('hidden',!active);
      }
      const removed=expected?.filter(net=>!nets.has(net))||[];
      impact.textContent=removed.length?txt('保存后将停止盯防 '+names(removed)+'，并清除对应的本地记录和自选。','Saving will remove watch history and picks for '+names(removed)+'.'):'';
      hint.textContent=sol?txt('已识别 Solana 地址，单独显示 SOL 持仓。','Solana detected. SOL holdings stay separate.'):
        locked.size?txt('地址已存在，原网络已保留。新增网络将并入同一张卡。','Already watched. Additional networks will join this card.'):
        suggested&&!manual?suggested+' '+txt('已预选，可增减网络。各链分别查询，共用 API 额度。','preselected. Each network uses the shared API quota.'):
        txt('同一地址只显示一张卡。每条链分别查询，共用 API 额度。','One card per address. Each network uses the shared API quota.');
      alert.textContent=invalid;
      submit.disabled=saving||!address||!!invalid||!nets.size;
    }
    function identify(){
      const raw=z.address.value.trim(),link=Pv.walletLink(raw);
      const value=link?.address||raw,sol=Pv.addr('sol',value),eth=Pv.addr('eth',value);
      const bad=link?.unsupported||link&&!Pv.addr(link.net,value);
      const next=bad?'':sol||eth;
      invalid=bad?txt('链接中的网络与地址不匹配或暂不支持。','The wallet link has an unsupported or mismatched network.'):
        raw&&!next?'请核对公开钱包地址或 GMGN 钱包链接。':'';
      if(address&&next!==address){nets.clear();manual=false}
      address=next;
      locked=new Set(!existing&&groups.get(address)?.map(w=>w.net)||[]);
      suggested='';
      if(sol&&!bad)nets=new Set(['sol']);
      if(eth&&!bad&&!existing){
        for(const n of locked)nets.add(n);
        const current=Pv.network(standalone?globalThis.WtpSide?.network():WtpMonitor.pageNetwork());
        suggested=link?.net||(!locked.size&&!manual&&current!=='sol'?current:'');
        if(suggested)nets.add(suggested);
      }
      draw();
      box.replaceChildren();
      if(address||existing||bad)return;
      const q=value.toLowerCase();
      for(const [a,,name] of records.filter(([a,,n])=>!q||(a+' '+n).toLowerCase().includes(q)).slice(0,4)){
        const b=document.createElement('button');b.type='button';b.className='weak';b.textContent=(name||'本机名单')+' · '+short(a);b.title=a;
        b.onclick=()=>{z.address.value=a;identify()};
        box.append(b);
      }
    }
    grid.onclick=ev=>{
      const b=ev.target.closest('button[data-net]');
      if(!ev.isTrusted||!b||b.disabled||saving)return;
      const n=b.dataset.net;
      manual=true;
      if(nets.has(n))nets.delete(n);else nets.add(n);
      draw();
    };
    z.address.value=existing;
    z.address.oninput=identify;
    f.onkeydown=ev=>{if(ev.key==='Escape'&&!saving){ev.preventDefault();closeEdit();render()}};
    identify();render();$('.list').scrollTop=0;
    if(sidebar)$('#editor').scrollIntoView({block:'nearest'});
    (existing?grid.firstElementChild:z.address).focus({preventScroll:true});
    f.onsubmit=async ev=>{
      ev.preventDefault();
      if(!ev.isTrusted||saving||!address||!nets.size||invalid)return;
      globalThis.WtpUsage?.record('active');
      const args={address,nets:[...nets]};
      if(expected)args.expected=expected;
      saving=true;z.address.readOnly=true;f.querySelector('[data-op=close]').disabled=true;draw();
      try{
        const response=await call('networks',args);
        if(f.isConnected)closeEdit();
        scopes.delete(address);fullLists.delete(address);revealed.add(address);
        await read();
        for(const w of groups.get(address)||[])expanded.delete(w.id);
        render();
        const id=groups.get(address)?.[0]?.id;
        if(id)root.querySelector('article[data-id="'+id+'"]')?.scrollIntoView({block:'nearest'});
        const size=groups.get(address)?.length||nets.size;
        toast(response?.duplicate&&!response.added&&!response.removed?txt('已盯防所选网络','Already watching these networks'):
          (existing||locked.size?txt('该地址已更新','Wallet updated'):txt('已添加 1 个钱包','Wallet added'))+' · '+size+txt(' 条链',size===1?' network':' networks'));
      }catch(err){
        saving=false;z.address.readOnly=!!existing;f.querySelector('[data-op=close]').disabled=false;draw();alert.textContent=err.message;
      }
    };
    if(existing)return;
    const roster=await chrome.storage.local.get(['rosterSol','rosterEvm','rosterEnabled']);
    if(!f.isConnected||roster.rosterEnabled===false||address||saving)return;
    records=[...(roster.rosterSol?.records||[]),...(roster.rosterEvm?.records||[])];
    identify();
  }
  root.addEventListener('click',async ev=>{
    const a=ev.target.closest('a.coin');
    if(a&&(sidebar||!standalone)&&!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey&&ev.button===0){
      ev.preventDefault();
      const result=await (sidebar?WtpSide:TrackerBridge).navigateToken(a.href);
      if(!result.ok&&result.reason!=='superseded')toast('站内切换未完成，可按 Ctrl / ⌘ 点击另开标签页');return;
    }
    const summary=ev.target.closest('.summary');
    const b=ev.target.closest('button[data-op]')||(!ev.target.closest('a,button')&&summary?.querySelector('.reveal'));
    if(!b||!ev.isTrusted)return;
    const id=b.closest('[data-id]')?.dataset.id,w=watch.get(id),op=b.dataset.op,address=w?.address;
    if((op==='reveal'&&!revealed.has(address))||(op==='expand'&&!expanded.has(id)))globalThis.WtpUsage?.record('active','watch_view');
    try{
      if(['api','help','settings','unlock'].includes(op)){
        if(standalone&&!sidebar)document.querySelector('#access')?.scrollIntoView({behavior:'smooth',block:'start'});
        else await call('settings');
        return;
      }
      if(op==='callout'){
        const coin=state.results?.[id]?.snap?.list?.find(x=>x.ca===b.dataset.ca);
        globalThis.WtpCallout?.pick(w,b.dataset.ca,b.dataset.symbol,coin?.logo);return;
      }
      if(op==='back'){globalThis.WtpSideHost?.recall('watch');return}
      if(op==='dock'){layout.join=!layout.join;saveLayout()}
      if(op==='fold'){layout.fold=!layout.fold;saveLayout();heartbeat()}
      if(op==='add'){await addWallet();return}
      if(op==='edit'){await addWallet(address);return}
      if(op==='scope'){
        if(b.dataset.net)scopes.set(address,b.dataset.net);else scopes.delete(address);
        fullLists.delete(address);
        for(const item of groups.get(address))expanded.delete(item.id);
      }
      if(op==='showall')fullLists.has(address)?fullLists.delete(address):fullLists.add(address);
      if(op==='retry'){
        b.disabled=true;
        try{await call('retry',{id});toast(txt('已请求重试 ','Retry requested for ')+label(w.net));await heartbeat()}
        finally{b.disabled=false}
        return;
      }
      if(op==='close')closeEdit();
      if(op==='menu'){asked='';menus=menus===id?'':id}
      if(op==='copy'){
        try{await navigator.clipboard.writeText(w.address);toast('已复制钱包地址')}
        catch{toast(w.address)}
      }
      if(['auto','none','mute','unmute'].includes(op)){await setTokens(id,op,b.dataset.ca);return}
      if(op==='detail'){
        const key=detailKey(id,b.dataset.ca);
        if(details.has(key))details.delete(key);else details.add(key);
      }
      if(op==='reveal'){
        if(revealed.has(address)){
          revealed.delete(address);fullLists.delete(address);
          for(const item of groups.get(address))expanded.delete(item.id);
        }else revealed.add(address);
      }
      if(op==='expand'){
        fullLists.delete(address);
        expanded.has(id)?expanded.delete(id):expanded.add(id);
      }
      if(op==='remove'){asked=id;menus=''}
      if(op==='cancel')asked=menus='';
      if(['up','down','confirm'].includes(op)){
        if(op==='confirm'){await call('groupRemove',{id});if(editing===address)closeEdit()}
        else await call('groupMove',{id,by:op==='up'?-1:1});
        menus=asked='';
        await read();
      }
      render();
    }catch(err){toast(err.message)}
  });
  async function readRoster(){
    const x=await chrome.storage.local.get(['rosterSol','rosterEvm','rosterEnabled']);
    rosterNames=new Map();
    if(x.rosterEnabled!==false)for(const group of [x.rosterSol,x.rosterEvm]){
      if(!Array.isArray(group?.records))continue;
      for(const rec of group.records)if(Array.isArray(rec)&&typeof rec[2]==='string'&&rec[2])rosterNames.set(rec[0],rec[2]);
    }
    if(!host.hidden)render();
  }
  async function read(){
    const x=await chrome.storage.local.get(['pveEnabled','pveWallets','pveLayout','enabled','theme']);
    if(!standalone&&globalThis.WtpContentAccess?.open===false){host.hidden=true;active=false;watch.clear();state={};return}
    cfg=x;list=x.pveWallets||[];
    if(!standalone&&!active)layout=x.pveLayout||{};
    if(!active&&x.pveEnabled)readRoster();
    active=!!cfg.pveEnabled;host.hidden=(!standalone||sidebar)&&!active;
    watch=new Map(list.map(w=>[w.id,w]));
    regroup();
    for(const key of details)if(!watch.has(key.split('|')[0]))details.delete(key);
    for(const id of expanded)if(!watch.has(id))expanded.delete(id);
    mount();applyTheme();
    if(sidebar)globalThis.WtpSide.showWatch(active);
    if(!host.hidden){render();heartbeat()}else if(!standalone&&watch.size)watch.clear()
  }
  async function heartbeat(){
    if(!chrome.runtime?.id){host.remove();return}
    if(busy||(!standalone&&globalThis.WtpContentAccess?.open===false))return;
    busy=true;
    try{
      applyTheme();
      const visible=!document.hidden&&!host.hidden&&!host.hasAttribute('data-side')&&(!sidebar||globalThis.WtpSide.watchVisible());
      // 前台 GMGN 页面继续维持原有监测队列，收回的浮窗不请求持仓明细。
      const monitor=!standalone&&!document.hidden&&active&&cfg.enabled!==false;
      state=await call('view',{visible,monitor,fold:layout.fold,look:!standalone&&themeFn&&cfg.enabled!==false?themeFn(true):null});
      if(!document.hidden&&!host.hasAttribute('data-side'))render();
    }catch{if(!chrome.runtime?.id)host.remove()}
    finally{busy=false}
  }
  chrome.storage.onChanged.addListener((v,area)=>{
    if(area==='local'&&(v.rosterSol||v.rosterEvm||v.rosterEnabled)&&(active||standalone))readRoster();
    if(area==='local'&&v.pveLayout&&!standalone&&!dragging){
      layout=v.pveLayout.newValue||{};render();
    }
    if(area==='local'&&(v.pveWallets||v.pveEnabled||v.enabled||v.theme)){
      if(v.pveEnabled?.newValue===false){state={};closeEdit()}
      read();
    }
  });
  document.addEventListener('visibilitychange',()=>{if(standalone||active)heartbeat()});
  setInterval(()=>{if(((standalone&&!sidebar)||active)&&!document.hidden)heartbeat()},1500);
  globalThis.WtpContentAccess?.on(read);
  if(standalone)readRoster();
  read();
  if(sidebar)globalThis.WtpSide.setWatch(n=>{rows=n;render()});
  if(!standalone)globalThis.WtpPve={
    placement(floating,signals){
      const allow=floating&&signals;
      if(allow===canJoin&&floating===host.hasAttribute('data-float'))return;
      canJoin=allow;host.toggleAttribute('data-side',!floating);host.toggleAttribute('data-float',floating);
      $('#takeBack').hidden=!floating;mount();if(!host.hidden)render();heartbeat();
    },
    dock(next){dock=next;mount();if(!host.hidden)render()},
    enabled(){return active},
    rowCount(){return rows},
    sideLogos(){return [...trackedLogos]},
    tracking(n,theme){rows=n;themeFn=theme},
    observe(t){
      if(!active||!watch.size||cfg.enabled===false)return;
      const net=WtpResonance.network(t.chain),id=net+':'+(net==='sol'?t.maker:t.maker.toLowerCase());
      const w=watch.get(id);
      if(w&&t.logo){
        const url=WtpMonitor.imageURL(t.logo),ca=Pv.addr(net,t.base_address);
        if(url&&ca){
          trackedLogos.set(net+':'+ca,url);
          if(trackedLogos.size>200)trackedLogos.delete(trackedLogos.keys().next().value);
        }
      }
      if(!w||t.timestamp<=Math.max(w.last?.ts||0,pending.get(id)?.ts||0)||!Pv.addr(net,t.base_address))return;
      pending.set(id,{ts:t.timestamp,side:t.side,ca:t.base_address,symbol:t.symbol,usd:t.amount_usd,edge:t.is_open_or_close,id:t.id});
      if(!queued)queued=setTimeout(()=>{
        queued=null;const items=Array.from(pending,([id,t])=>({id,t}));pending.clear();
        for(const v of items)if(Date.now()-v.t.ts*1000<30000)fresh.set(v.id,true);
        call('trades',{items}).catch(()=>{});
      },140);
    }
  };
  if(!standalone)globalThis.WtpSideHost?.apply();
})();
