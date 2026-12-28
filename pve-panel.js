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
  root.innerHTML=`<style>
  :host{all:initial;display:block;--base:#0d0f12;--block:#15181d;--line:#272d34;--soft:#222831;--text:#e8ecf1;--weak:#9aa4b2;--green:#42dc8b;--blue:#84c2ff;--red:#ff758b;--yellow:#f6cd77;color-scheme:dark;isolation:isolate}
  :host([data-look=light]){--base:#f4f5f7;--block:#fff;--soft:#e8ecf1;--line:#dfe3ea;--text:#14171c;--weak:#626e7c;--green:#08794a;--blue:#176497;--red:#bc2543;--yellow:#865b06;color-scheme:light}
  :host([data-manager]){
    --base:var(--tide-bg);--block:var(--tide-card);--line:var(--tide-line);--soft:var(--tide-field);
    --text:var(--tide-text);--weak:var(--tide-muted);--green:var(--tide-accent)
  }
  :host([data-manager]) section{background:var(--block);box-shadow:none;border-radius:17px}
  :host([data-manager]) .list{padding:0 13px}
  :host([data-manager]) header{padding:11px 12px}
  :host([data-manager]) footer{padding:7px 12px 11px}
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
  :host([data-inline]) article{
    --edge:#627eea;--ink:#b5bcff;--day:#4a4cb5;
    padding:0;margin:0 0 7px;overflow:hidden;border-radius:12px;
    background:var(--block);border:1px solid color-mix(in srgb,var(--edge) 55%,var(--line));
    border-left:3px solid var(--edge);box-shadow:0 1px 0 #ffffff06 inset
  }
  :host([data-inline]) .bsc{--edge:#f0b90b;--ink:#ffd24c;--day:#805800}
  :host([data-inline]) .sol{--edge:#9945ff;--ink:#62efd0;--day:#006a59}
  :host([data-inline]) .base{--edge:#0052ff;--ink:#79b9ff;--day:#1458bd}
  :host article.arbitrum{--edge:#28a0f0;--ink:#73c9ff;--day:#116498}
  :host article.hyperevm{--edge:#50e3c2;--ink:#68ecd1;--day:#086755}
  :host article.robinhood{--edge:#a4ef40;--ink:#acf966;--day:#346e08}
  :host article.arc{--edge:#7178ff;--ink:#b5b9ff;--day:#464cb0}
  :host article.stable{--edge:#5cd0ba;--ink:#7ae4cb;--day:#176653}
  :host article.avalanche{--edge:#e84142;--ink:#ff9596;--day:#aa242a}
  :host article.elysium{--edge:#ab7aff;--ink:#cda8ff;--day:#6944a7}
  article:is(.arbitrum,.hyperevm,.robinhood,.arc,.stable,.avalanche,.elysium){--tag:light-dark(var(--day),var(--ink))}
  .summary .line{gap:5px;min-height:40px;padding:6px 8px 5px 10px;
    background:linear-gradient(90deg,color-mix(in srgb,var(--edge) 11%,transparent),transparent 77%)}
  .summary .chain{flex:none;color:var(--ink);font-size:10px;font-weight:700}
  :host([data-look=light]) .summary .chain{color:var(--day)}
  .summary .name{color:#ffe481;font-size:13px;font-weight:750}
  :host([data-look=light]) .summary .name{color:#944400}
  .latest{
    --trend:var(--green);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,max-content);
    align-items:center;column-gap:8px;row-gap:2px;min-height:51px;padding:7px 9px;
    margin:4px 0 7px;white-space:nowrap;border-radius:9px;
    border:1px solid color-mix(in srgb,var(--trend) 20%,var(--line));
    background:linear-gradient(110deg,color-mix(in srgb,var(--trend) 9%,var(--block)),color-mix(in srgb,var(--trend) 3%,var(--block)))
  }
  .summary .latest{margin:4px 9px 9px 10px}
  .latest.sell{--trend:var(--red)}
  .latest .coin{display:inline-flex;justify-content:flex-start;align-items:center;gap:6px;min-width:0;max-width:100%;width:fit-content;font-size:13px;font-weight:750}
  .latest .coin svg{display:none}
  .latest .ticker,.latest b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .latest b{color:var(--trend);font-size:13px;font-weight:680;text-align:right;max-width:122px}
  .latest .kind{border-radius:4px;justify-self:end;color:var(--trend);background:color-mix(in srgb,var(--trend) 12%,transparent);padding:1px 5px;font-size:10.5px;font-weight:650}
  .latest small{color:var(--weak);font-size:10.5px;overflow:hidden;text-overflow:ellipsis}
  .latest .thumb{width:19px;height:19px}
  @container(max-width:320px){
    .summary .latest{margin-inline:6px}.latest{padding:6px 7px;column-gap:5px}
    .latest b{font-size:12px;max-width:95px}
  }
  .summary .addr,.summary .more,.summary .reveal{padding:0;min-width:21px}
  .summary .more{font-size:11px;letter-spacing:0}
  .reveal svg{width:15px}.reveal:hover svg{color:var(--green)}
  :host([data-inline]) .coin{display:inline-flex;align-items:center;justify-content:flex-start;gap:5px}
  :host([data-inline]) .coin .ticker{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .coin .thumb{flex:none;display:grid;place-items:center;overflow:hidden;border-radius:50%;background:var(--soft);width:18px;height:18px;font:700 11px/1 system-ui}
  .thumb img{width:100%;height:100%;object-fit:cover}
  .positions{border-top:1px solid color-mix(in srgb,var(--weak) 14%,transparent);padding:4px 9px 8px 10px}
  .labels{align-items:center}
  .labels .choose{justify-self:start;max-width:100%;min-width:0}
  .labels .choose svg{width:12px}
  .labels .choose{color:var(--green);background:color-mix(in srgb,var(--green) 11%,var(--block));border-radius:7px;padding:2px 6px}
  .positions .hold{background:color-mix(in srgb,var(--block) 70%,var(--soft));border-radius:6px;min-height:28px;margin-top:4px;padding:3px 6px;font-size:11.5px}
  .positions .coin{font-size:11.5px}.positions .history{margin-inline:0}
  .positions .labels{display:grid;grid-template-columns:minmax(0,1fr) 22% 23% 18%;padding:0 6px;column-gap:4px;font-size:10px;color:var(--weak);text-align:right}
  @container(max-width:295px){
    .labels .choose{font-size:10px;padding:2px;min-height:20px}
    .labels .choose svg{width:10px}
  }
  :host([data-inline]) .tail{margin:0;padding:0 10px 7px}
  @container(max-width:282px){.positions .asset .thumb{display:none}}
  @container(max-width:345px){
    .summary .line{padding-inline:7px;gap:4px}
    .positions{padding-inline:6px}.positions .coin{gap:3px}.positions .thumb{width:15px;height:15px}
    .positions .hold,.positions .labels{column-gap:3px;padding-inline:4px}
    .positions .hold{font-size:11px}.summary .thumb{width:18px;height:18px}
  }
  @container(max-width:295px){
    .summary .name,.summary .coin{font-size:12px}.latest small{font-size:10px}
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
  :host([data-density]) :is(.latest b,.latest .coin,label>input,label>select,label>textarea){font-size:var(--main)}
  :host([data-density]) :is(.count,.addr,.chain,.summary .chain,.choose,.line .more,.history,.weak,
    .pickbar,.pickbar button,.filters,.filters small,.tokenmeta label,.tokenmeta button,.latest .kind,.latest small,
    small,label,.tail,footer,#tier,#dock,#api){font-size:var(--note);line-height:1.45}
  :host([data-density]) :is(.labels .choose,.positions .labels){font-size:var(--note)}
  :host([data-density]) :is(.hold,.positions .hold,.hold .coin,.menu){font-size:calc(var(--main) - 1px)}
  :host([data-density]) .hold{min-height:calc(var(--target) + 2px)}
  :host([data-density]) :is(.latest .thumb,.hold .thumb){height:var(--icon);width:var(--icon)}
  :host([data-density]) .latest{row-gap:4px}
  :host([data-density]) .latest .thumb{width:calc(var(--icon) + 4px);height:calc(var(--icon) + 4px)}
  :host([data-density]) .summary .line{min-height:44px}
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
</style>
  <section aria-label="贴身盯防 PVE 看板">
    <header><span class="drag">${grip}</span><span class="mark">${eye}</span>
      <span class="title" title="PVE 看板">贴身盯防</span><span class="count"></span><span id="tier"></span>
      <span class="sp"></span><button id="takeBack" data-op="back" title="收回到侧边栏" hidden>收回${icon('M4 12h16m-7-7 7 7-7 7',14)}</button><button id="dock" data-op="dock">合并</button>
      <button data-op="add" class="add" aria-label="添加钱包" title="添加钱包">${icon('M12 4v16M4 12h16',18)}</button>
      <button data-op="settings" title="管理 / API 设置" aria-label="管理 / API 设置">${icon('M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0')}</button>
      <button data-op="fold" title="折叠或展开" aria-label="折叠或展开"></button></header>
    <div id="body"><div class="list"><div id="editor"></div><div id="cards"></div></div>
    <footer><span class="dot"></span><span class="sp" id="status"></span><button data-op="api" id="api">开启持仓显示</button></footer>
    </div><div class="resize" title="拖动调宽 · 双击复位"></div><div class="toast" role="status" hidden></div>
  </section>`;
  const $=s=>root.querySelector(s);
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
    return url?'<a class="coin" href="'+e(url)+'" target="_blank" rel="noopener noreferrer" title="'+e(t.symbol+' · '+t.ca)+'">'+e(t.symbol)+' '+arrow+'</a>':e(t.symbol);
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
  function positionInfo(x){
    const qty=x.qty.toLocaleString('en-US',{maximumSignificantDigits:8});
    const opened=x.opened?`<span data-ts="${x.opened}"></span>`:'—';
    return `<div class="history">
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
  function holdings(s,w,open,selected){
    const set=new Set(selected.map(x=>x.ca)),filter=w.filter!==false;
    const items=open?s.list:selected;
    const options=open?`<div class="filters">
        <label><input type="checkbox" data-pref="filter" ${filter?'checked':''}>过滤空投、异常及仅转入</label>
        <div class="pickbar"><span>${Array.isArray(w.picks)?'自选':'持仓价值前三'} · ${selected.length}/3</span><button data-op="auto">恢复自动</button><button data-op="none">清空选择</button></div>
        <small>最多勾选 3 个代币。关闭过滤可核对转入。</small>
      </div>`:'';
    const lines=items.map(x=>{
      const show=details.has(detailKey(w.id,x.ca)),symbol=e(x.symbol),ca=e(x.ca);
      const label=(show?'收起':'展开')+' '+symbol+' 持仓详情';
      return `<div class="hold position">
        <div class="asset">
          <button class="detail" data-op="detail" data-ca="${ca}" aria-label="${label}" title="${label}" aria-expanded="${show}">${down}</button>
          ${token(w,x)}${transferMark(x)}
        </div>
        ${metric('持仓价值',x.usd,'usd')}${metric('总盈亏',x.profit,'result')}${metric('收益率',x.pct,'rate')}
        ${show?positionInfo(x):''}${show&&globalThis.WtpCallout?.matches(w)?`<div class="pickbar" style="grid-column:1/-1"><button data-op="callout" data-ca="${ca}" data-symbol="${symbol}">↗ 快捷喊单</button></div>`:''}
        ${open?`<div class="tokenmeta"><label><input aria-label="选择 ${symbol}" type="checkbox" data-pref="pick" value="${ca}" ${set.has(x.ca)?'checked':''}>展示 <small title="${ca}">${short(x.ca)}</small></label><button data-op="mute" data-ca="${ca}">隐藏此代币</button></div>`:''}</div>`;
    }).join('');
    const muted=open&&s.muted?.length?`<div class="filters"><b>已隐藏 · ${s.muted.length}</b>${s.muted.map(x=>`<div class="pickbar">${token(w,x)}<small>${short(x.ca)}</small>${x.why==='手动隐藏'?`<button data-op="unmute" data-ca="${e(x.ca)}">恢复</button>`:`<small>${e(x.why)}</small>`}</div>`).join('')}</div>`:'';
    return options+(lines?lines:`<div class="tail weak">${s.list.length?'未选择在卡片展示的代币':filter?'暂无符合条件的持仓':'暂无可见持仓'}</div>`)+muted;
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
      await setTokens(input.closest('article').dataset.id,input.dataset.pref,input.value,input.checked);
    }catch(err){input.checked=!input.checked;toast(err.message)}
  });
  const trackedLogos=new Map(),revealed=new Set();
  let initialized=false;
  function available(){return list.filter(w=>state.results?.[w.id]?.snap)}
  function card(w,i){
    const a=state.results?.[w.id]||{},pro=state.connected&&cfg.enabled!==false&&cfg.pveEnabled,s=pro?a.snap:null;
    const t=pro&&a.latest&&a.latest.ts>(w.last?.ts||0)?a.latest:w.last;
    const name=rosterNames.get(w.address)||w.address.slice(0,8)+'…'+w.address.slice(-6),open=expanded.has(w.id);
    const wallet='https://gmgn.ai/'+w.net+'/address/'+w.address;
    const attention=a.err||state.cooldown>Date.now()||a.partial;
    const err=a.err||(a.partial?'正在获取后续持仓…':state.cooldown>Date.now()?'限频，等待恢复':'');
    const menu=asked===w.id?'<div class="row menu">移除这个钱包？<button data-op="cancel">取消</button><button class="remove" data-op="confirm">确认移除</button></div>':
      menus===w.id?`<div class="row menu"><button data-op="up" ${i?'':'disabled'}>上移</button><button data-op="down" ${i+1<list.length?'':'disabled'}>下移</button><button class="remove" data-op="remove">移除</button></div>`:'';
    const selected=s?chosen(s,w):[];
    const latest=t&&s?.list.find(x=>x.ca===t.ca);
    const trade=t?`<div class="latest ${t.buy?'buy':'sell'}" title="${t.api?'API 补查':'最近成交'}">
      ${token(w,latest?.logo?{...t,logo:latest.logo}:t)}
      <b title="${money(t.usd)}">${money(t.usd)}</b>
      <small>最新成交 · <span data-ts="${t.ts*1000}"></span></small>
      <span class="kind">${e(t.act)}</span>
    </div>`:'';
    if(sidebar){
      const visible=revealed.has(w.id);
      const label=visible?'收起持仓':'展开持仓';
      const labels=(open?s?.list:selected)?.length?'<span>持仓价值</span><span>盈亏</span><span>收益率</span>':'';
      return `<article data-id="${w.id}" class="${w.net}">
        <div class="summary">
          <div class="line">
            <span class="chain">${Pv.label(w.net)}</span>
            <a href="${wallet}" target="_blank" rel="noopener noreferrer" class="name" title="${e(name)} · 查看钱包">${e(name)}</a>
            <button data-op="copy" title="复制 ${w.address}" aria-label="复制钱包地址" class="addr">${copy}</button>
            <span class="sp"></span>
            <button class="more" aria-label="更多" title="更多钱包操作" data-op="menu">•••</button>
            ${s?`<button class="reveal" data-op="reveal" aria-expanded="${visible}" aria-label="${label}" title="${label} · ${e(new Date(s.at).toLocaleTimeString(globalThis.WtpLang?.locale))} 更新">${visible?up:down}</button>`:''}
          </div>${trade}
        </div>${menu}
        ${s&&visible?`<div class="positions"><div class="labels">${picker(s,w,open,selected)}${labels}</div>${holdings(s,w,open,selected)}</div>`:''}
        ${pro&&(attention||!s)?`<div class="tail ${attention?'warning':'weak'}">${err?e(err)+' ':''}${s?'持仓更新于 <span data-ts="'+s.at+'"></span>':attention?'':'正在获取持仓…'}</div>`:''}
      </article>`;
    }
    return `<article data-id="${w.id}" class="${w.net}">
      <div class="row">
        <div class="sp line">
          <a href="${wallet}" target="_blank" rel="noopener noreferrer" class="name" title="${e(name)} · 查看钱包">${e(name)}</a>
          <span class="chain">${Pv.label(w.net)}</span>
          <button data-op="copy" title="复制 ${w.address}" aria-label="复制钱包地址" class="addr">${rosterNames.has(w.address)?'<span>'+short(w.address)+'</span>':''}${copy}</button>
        </div>
        ${s?picker(s,w,open,selected):''}
        <button class="more" aria-label="更多" title="更多钱包操作" data-op="menu">•••</button>
      </div>${menu}
      ${trade}
      ${s?holdings(s,w,open,selected):''}
      ${pro&&(attention||!s||open)?`<div class="tail ${attention?'warning':'weak'}">${err?e(err)+' ':''}${s?'持仓更新于 <span data-ts="'+s.at+'"></span>':attention?'':'正在获取持仓…'}</div>`:''}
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
    const pro=!!state.connected,paused=cfg.enabled===false||!cfg.pveEnabled;
    $('#body').hidden=!!layout.fold;host.toggleAttribute('data-fold',!!layout.fold);
    const fold=$('[data-op="fold"]');
    fold.innerHTML=layout.fold?down:up;
    fold.setAttribute('aria-expanded',String(!layout.fold));
    $('.count').textContent=list.length;
    if(sidebar)globalThis.WtpSide.watchStatus(list.length,!!layout.fold);
    $('#tier').textContent=pro?'专业版':'基础版';$('#tier').classList.toggle('blue',pro);
    const limited=state.cooldown>Date.now();
    const info=paused?'监测已暂停':pro?limited?'限频等待 '+Math.ceil((state.cooldown-Date.now())/1000)+' 秒':'持仓目标间隔 5 秒':rows?'网页监测中':standalone?'成交来自 GMGN 追踪页':'等待追踪列表';
    $('.dot').classList.toggle('ok',!!(!paused&&!limited&&(pro||rows)));
    $('#status').textContent=info;
    $('#api').textContent=pro?'API 管理':state.problem?'检查 API 凭证':state.configured?'解锁 API':'开启持仓显示 ›';
    $('#api').title=state.problem||'管理 / API 设置';
    $('#api').className=pro?'blue':'strong';
    if(sidebar){
      const items=available(),toggle=document.getElementById('allCoins');
      if(items.length&&!paused&&pro&&!initialized){revealed.add(items[0].id);initialized=true}
      const all=items.length>0&&items.every(w=>revealed.has(w.id));
      toggle.hidden=!!layout.fold||!items.length||paused||!pro;
      toggle.firstChild.nodeValue=all?'全部收起':'全部展开';
      toggle.setAttribute('aria-expanded',String(all));
    }
    const markup=list.length?list.map(card).join(''):'<div class="empty"><b>还没有重点钱包</b><small>添加你想持续关注的钱包，可查看最近成交。</small><br><button class="strong" data-op="add">＋ 添加第一个钱包</button></div>';
    if(lastMarkup!==markup){
      const top=$('.list').scrollTop;
      const focused=root.activeElement,owner=focused?.closest('article')?.dataset.id;
      const old=new Set([...root.querySelectorAll('article')].map(x=>x.dataset.id));
      const t=document.createElement('template');t.innerHTML=markup;
      for(const el of t.content.children){
        if(old.has(el.dataset.id)&&fresh.has(el.dataset.id))el.classList.add('flash');
      }
      fresh.clear();$('#cards').replaceChildren(t.content);lastMarkup=markup;
      if(owner){
        const row=[...root.querySelectorAll('article')].find(el=>el.dataset.id===owner);
        const target=[...row?.querySelectorAll('button,input')||[]].find(el=>
          el.dataset.op===focused.dataset.op&&el.dataset.ca===focused.dataset.ca&&
          el.dataset.pref===focused.dataset.pref&&el.value===focused.value);
        target?.focus({preventScroll:true});
      }
      if(!sidebar)$('.list').scrollTop=top;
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
        const items=available();
        if(items.every(w=>revealed.has(w.id))){revealed.clear();expanded.clear()}
        else items.forEach(w=>revealed.add(w.id));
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
  async function addWallet(){
    if(editing){$('form [name=address]').focus();return}
    layout.fold=false;menus=asked='';editing=true;saveLayout();
    $('#editor').innerHTML=`<form>
      <div class="row"><b class="sp">添加重点钱包</b><button type="button" data-op="close">取消</button></div>
      <label>公开钱包地址<input name="address" placeholder="地址、GMGN 钱包链接或本机名单" maxlength="512" required autocomplete="off" spellcheck="false"></label>
      <div id="roster"></div>
      <label>网络<select name="net"><option value="">自动识别</option>${Pv.options()}</select></label>
      <small id="detected" aria-live="polite" class="weak"></small>
      <small role="alert" class="neg"></small>
      <button type="submit" class="save">确认添加</button></form>`;
    const f=$('form'),z=f.elements,alert=f.querySelector('[role=alert]'),hint=$('#detected'),box=$('#roster');
    let records=[],current='',manual='',suggested='';
    function identify(){
      const raw=z.address.value.trim(),link=Pv.walletLink(raw);
      const address=link?.address||raw;
      const sol=Pv.addr('sol',address),evm=Pv.addr('eth',address);
      if(current!==raw){
        if(!raw||Pv.addr('eth',current)||sol||link)manual='';
        if(evm&&manual==='sol')manual='';
        const activeNet=Pv.network(standalone?globalThis.WtpSide?.network():WtpMonitor.pageNetwork());
        suggested=evm&&activeNet!=='sol'?activeNet:'';
        current=raw;
      }
      const locked=link?.net||(sol?'sol':'');
      const net=locked||manual||suggested;
      for(const opt of z.net.options)opt.disabled=!!(locked?opt.value!==locked:evm&&opt.value==='sol');
      z.net.value=net;
      z.net.options[0].textContent=evm?'请选择 EVM 网络':'自动识别';
      hint.textContent=link?.unsupported?'不支持的网络或地址':locked?'已从'+(link?'钱包链接':'地址')+'识别 '+Pv.label(locked):
        evm?(manual?'已选择 '+Pv.label(manual):suggested?'已按当前页面预选 '+Pv.label(suggested)+'，请核对网络。':'请选择 EVM 网络'):
        '粘贴 GMGN 钱包详情页链接可自动选链。';
      return {address,net,unsupported:link?.unsupported};
    }
    function suggest(){
      alert.textContent='';
      const {address}=identify();
      box.replaceChildren();
      if(Pv.addr('sol',address)||Pv.addr('eth',address))return;
      const q=address.toLowerCase();
      for(const [a,,name] of records.filter(([a,,n])=>!q||(a+' '+n).toLowerCase().includes(q)).slice(0,4)){
        const b=document.createElement('button');b.type='button';b.className='weak';b.textContent=(name||'本机名单')+' · '+short(a);b.title=a;
        b.onclick=()=>{z.address.value=a;suggest()};
        box.append(b);
      }
    }
    z.address.oninput=suggest;
    z.net.onchange=()=>{manual=z.net.value;alert.textContent='';identify()};
    suggest();render();$('.list').scrollTop=0;z.address.focus({preventScroll:true});
    f.onsubmit=async ev=>{
      ev.preventDefault();
      if(ev.isTrusted)globalThis.WtpUsage?.record('active');
      const {address,net,unsupported}=identify();
      if(unsupported){alert.textContent='不支持的网络或地址';return}
      if(!net&&Pv.addr('eth',address)){alert.textContent='请选择 EVM 网络';z.net.focus();return}
      if(!Pv.addr(net,address)){alert.textContent='请核对公开钱包地址或 GMGN 钱包链接。';return}
      const submit=f.querySelector('[type=submit]');submit.disabled=true;
      try{
        const response=await call('add',{address,net});
        if(f.isConnected)closeEdit();
        await read();
        if(response?.duplicate){
          root.querySelector('[data-id="'+response.duplicate+'"]')?.scrollIntoView({block:'nearest'});toast('该网络已关注此钱包');
        }else toast('已添加重点钱包');
      }catch(err){alert.textContent=err.message}
      finally{submit.disabled=false}
    };
    const roster=await chrome.storage.local.get(['rosterSol','rosterEvm','rosterEnabled']);
    if(!f.isConnected||roster.rosterEnabled===false)return;
    records=[...(roster.rosterSol?.records||[]),...(roster.rosterEvm?.records||[])];
    suggest();
  }
  root.addEventListener('click',async ev=>{
    const a=ev.target.closest('a.coin');
    if(a&&(sidebar||!standalone)&&!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey&&ev.button===0){
      ev.preventDefault();
      const result=await (sidebar?WtpSide:TrackerBridge).navigateToken(a.href);
      if(!result.ok&&result.reason!=='superseded')toast('站内切换未完成，可按 Ctrl / ⌘ 点击另开标签页');return;
    }
    const b=ev.target.closest('button[data-op]');if(!b||!ev.isTrusted)return;
    const id=b.closest('article')?.dataset.id,w=watch.get(id),op=b.dataset.op;
    if((op==='reveal'&&!revealed.has(id))||(op==='expand'&&!expanded.has(id)))globalThis.WtpUsage?.record('active','watch_view');
    try{
      if(['api','help','settings'].includes(op)){
        if(sidebar)await chrome.runtime.openOptionsPage();else if(standalone)document.querySelector('#access').scrollIntoView({behavior:'smooth'});else await call('settings');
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
        if(revealed.has(id)){revealed.delete(id);expanded.delete(id)}else revealed.add(id);
      }
      if(op==='expand')expanded.has(id)?expanded.delete(id):expanded.add(id);
      if(op==='remove'){asked=id;menus=''}
      if(op==='cancel')asked=menus='';
      if(['up','down','confirm'].includes(op)){
        await call(op==='confirm'?'remove':'move',{id,up:op==='up'});menus=asked='';
        if(op==='confirm'){expanded.delete(id);closeEdit()}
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
    cfg=x;list=x.pveWallets||[];
    if(!standalone&&!active)layout=x.pveLayout||{};
    if(!active&&x.pveEnabled)readRoster();
    active=!!cfg.pveEnabled;host.hidden=(!standalone||sidebar)&&!active;
    watch=new Map(list.map(w=>[w.id,w]));
    for(const key of details)if(!watch.has(key.split('|')[0]))details.delete(key);
    for(const id of revealed)if(!watch.has(id))revealed.delete(id);
    if(!list.length)initialized=false;
    for(const id of expanded)if(!watch.has(id))expanded.delete(id);
    mount();applyTheme();
    if(sidebar)globalThis.WtpSide.showWatch(active);
    if(!host.hidden){render();heartbeat()}else if(!standalone&&watch.size)watch.clear()
  }
  async function heartbeat(){
    if(!chrome.runtime?.id){host.remove();return}
    if(busy)return;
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
