// 所有选项放在浮窗的封闭 ShadowRoot 内。只把偏好写回扩展，不将名单传给网页脚本。
const WtpPreferences=(()=>{
  const css=`
  .prefs{display:flex;flex-direction:column;min-height:0;max-height:min(78vh,var(--space));color:var(--fg);font-size:12px}
  .prefs .fields{overflow:auto;overscroll-behavior:contain;min-height:0;scrollbar-width:thin;scroll-padding:6px;padding:0 11px 8px}
  .prefs #coverage{overflow-wrap:anywhere}
  .prefs section,.prefs details{border:1px solid var(--bd);background:var(--card);padding:10px;border-radius:11px;margin:0 0 8px}
  .prefs h4,.prefs p{margin:0}.prefs h4{font-size:12.5px;letter-spacing:.15px}.prefs .sub{color:var(--mut);font-size:11.5px}
  .prefs label,.prefs summary{cursor:pointer}
  .prefs .row,.prefs label,.prefs .bar,.prefs .range{display:flex;align-items:center;gap:6px}
  .prefs .row{justify-content:space-between;flex-wrap:wrap}
  .prefs .grp{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;max-height:126px;overflow:auto;scrollbar-width:thin;margin-top:9px}
  .prefs .grp:empty{display:none}
  .prefs .group,.prefs .all{padding:5px 7px;border:1px solid var(--bd);border-radius:7px;background:var(--in);min-width:0;gap:5px}
  .prefs .group:has(input:checked),.prefs .all:has(input:checked),.prefs button.selected{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 42%,var(--bd));background:color-mix(in srgb,var(--ok) 9%,var(--card))}
  .prefs .label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
  .prefs input{margin:0;accent-color:var(--ok)}
  .prefs input[type=checkbox]{width:14px;height:14px;flex:none}
  .prefs select,.prefs input[type=number],.prefs button{font:inherit;background:var(--in);color:var(--fg);border-radius:7px;border:1px solid var(--bd);height:30px;padding:0 7px}
  .prefs select{min-width:0;padding:0 4px}
  .prefs input[type=number]{width:68px;text-align:center;appearance:textfield;font-variant-numeric:tabular-nums}
  .prefs input::-webkit-inner-spin-button{appearance:none}
  .prefs input[role=switch]{appearance:none;background:var(--hov);border:1px solid var(--bd);border-radius:12px;width:30px;height:18px;cursor:pointer;display:grid;align-items:center;padding:2px}
  .prefs input[role=switch]::after{content:'';width:12px;height:12px;background:#fff;border-radius:50%;box-shadow:0 1px 3px #0003}
  .prefs input[role=switch]:checked{background:var(--ok)}
  .prefs input[role=switch]:checked::after{transform:translateX(12px)}
  .prefs .layout-mode{display:flex;gap:4px;flex-wrap:wrap}
  .prefs .layout-mode button{height:26px;padding:0 8px}
  .prefs .width{flex:1;min-width:60px;cursor:ew-resize}
  .prefs .width-value{font-variant-numeric:tabular-nums;min-width:50px;text-align:right}
  .prefs .presets{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin-top:9px}
  .prefs .presets button{font-size:11.5px;padding:0}
  .prefs .gap{margin-top:10px}
  .prefs .bar{flex:none;padding:8px 11px;background:var(--bg);border-top:1px solid var(--bd);justify-content:flex-end;flex-wrap:wrap}
  .prefs .bar button{white-space:nowrap;min-width:0}
  .prefs .bar #error{margin:0;width:100%;overflow-wrap:anywhere}
  @container(max-width:278px){.prefs .bar{padding:7px 2px}.prefs .bar button{padding-inline:6px}.prefs .bar .link{padding-inline:2px}}
  @container(max-width:224px){.prefs .bar button{font-size:11px;padding-inline:3px}}
  .prefs button:hover{background:var(--hov);border-color:var(--mut)}.prefs button:disabled{opacity:.45;cursor:default}
  .prefs .primary{background:light-dark(#153f34,#73e0b8);color:light-dark(white,#14241e);border-color:transparent;font-weight:700;padding:0 13px}
  .prefs .primary:hover{background:light-dark(#1e5344,#8ceac8)}
  .prefs .link{background:none;color:var(--mut);border:0;margin-right:auto}
  .prefs .warn{color:var(--danger);margin-top:4px}.prefs .warn:empty{display:none}
  .prefs .tone{flex:1}
  .prefs .faint{opacity:.62}.prefs .tiny{color:var(--mut);font-weight:500;font-size:10px}
  @container (max-width:340px){.prefs .presets{grid-template-columns:repeat(3,1fr)}.prefs .grp{grid-template-columns:1fr}.prefs .bar{gap:3px}}
  `;
  function open(root,api,close){
    let config=api.cfg(), opts=GP.options(config.resonanceOptions);
    const $=id=>root.querySelector('#'+id);
    root.innerHTML=`<div class="fields" tabindex="0" role="region" aria-label="共振设置选项"><section>
      <div class="row"><h4>监控组别</h4><label class="all"><input id="all" type="checkbox">全部地址</label></div>
      <div class="grp"></div><p id="groupNote" class="sub gap"></p>
    </section>
    <section>
      <div class="row"><h4>时间窗口</h4><div class="range">
        <input id="window" aria-label="时间窗口" type="number" min="1" max="3600" step="1">
        <select id="unit" aria-label="时间单位"><option value="1">秒</option><option value="60">分钟</option></select>
      </div></div>
      <div class="presets"></div>
      <div class="row gap"><h4>共振钱包数 <span class="sub">至少</span></h4>
        <div class="range"><button id="minus" aria-label="减少钱包数" title="减少钱包数">−</button><input type="number" aria-label="共振钱包数" id="threshold" min="2" max="50000" step="1"><button id="plus" aria-label="增加钱包数" title="增加钱包数">＋</button></div>
      </div>
    </section>
    <section>
      <div class="row"><h4>共振提示音</h4><label><span class="sub" id="vol"></span><input id="audio" type="checkbox" role="switch" aria-label="共振提示音"></label></div>
      <div class="range gap"><select id="tone" aria-label="选择提示音" class="tone"></select><button id="try" title="试听提示音">▷ 试听</button></div>
      <div id="sounds" class="row gap"><span class="sub">首次达标响一次</span><label><input id="more" type="checkbox">新增钱包</label><label><input id="exit" type="checkbox">清仓</label></div>
    </section>
    <section>
      <div class="row"><h4>每行钱包数</h4>
        <div class="layout-mode" role="group" aria-label="每行钱包数">
          <button data-cols="0">自动</button><button data-cols="1">1 个</button><button data-cols="2">2 个</button>
        </div>
      </div>
      <label class="range gap">面板宽度<input id="panelWidth" class="width" type="range" step="1"><output class="width-value" for="panelWidth"></output></label>
      <p class="sub gap" id="layoutNote"></p>
    </section>
    <details><summary>金额与卡片显示</summary>
      <label class="row gap">最低买入金额（美元）<input id="minUsd" type="number" min="0" max="1000000000000" step="any"></label>
      <label class="row gap">回看保留时间<select id="holdSec"></select></label>
      <label class="row gap">显示已清仓钱包<input type="checkbox" role="switch" id="showClosed"></label>
    </details>
    <p class="sub" id="coverage"></p></div>
    <div class="bar"><p class="warn" role="alert" id="error"></p>
    <button class="link" id="reset">恢复默认</button><button id="cancel">取消</button><button class="primary" id="apply">保存并回溯</button></div>`;
    const groupBox=root.querySelector('.grp');
    const groupList=api.groups().slice();
    const sounds=window.__gmgnSounds?.list||[];
    for(const s of sounds)$('tone').add(new Option(s.name,s.id));
    for(const n of [0,60,180,300,600,900,1800,3600])$('holdSec').add(new Option(n?GP.duration(n)+'无新成交':'仅显示达标卡片',n));
    const range=()=>Number($('window').value)*Number($('unit').value);
    function paintRange(){
      $('window').max=3600/Number($('unit').value);
      for(const b of root.querySelectorAll('.presets button'))b.classList.toggle('selected',Number(b.value)===range());
    }
    function setRange(n){
      $('unit').value=n%60===0?'60':'1';
      $('window').value=n/Number($('unit').value);
      paintRange();
    }
    for(const n of [15,30,60,300,900,3600]){
      const el=document.createElement('button');
      el.textContent=GP.duration(n).replace(' ','');el.value=n;
      el.onclick=()=>setRange(n);root.querySelector('.presets').append(el);
    }
    $('window').oninput=paintRange;
    $('unit').onchange=()=>{if($('unit').value==='60'&&Number($('window').value)>60)$('window').value=60;paintRange();};
    const choices=new Map();
    function addGroup(g){
      if(choices.has(g.key))return;
      const label=document.createElement('label'), input=document.createElement('input');
      label.className='group';input.type='checkbox';input.value=g.key;
      const name=document.createElement('span');name.className='label';name.textContent=g.name;name.title=g.name;
      const info=document.createElement('span');info.className='tiny';info.textContent=g.info;
      label.append(input,name,info);groupBox.append(label);choices.set(g.key,input);
      input.onchange=()=>{$('all').checked=false;explain();};
    }
    for(const g of groupList)addGroup(g);
    function explain(){
      const n=Array.from(choices.values()).filter(x=>x.checked).length;
      $('groupNote').textContent=$('all').checked?'含未分组追踪地址和自定义名单，独立于单笔提醒。':n?'已选 '+n+' 组，同一钱包只计一次。':'请至少选择一组，或选择全部地址。';
    }
    $('all').onchange=()=>{for(const input of choices.values())input.checked=false;explain();};
    $('minus').onclick=()=>$('threshold').value=Math.max(2,Number($('threshold').value)-1);
    $('plus').onclick=()=>$('threshold').value=Math.min(50000,Number($('threshold').value)+1);
    $('try').onclick=()=>window.__gmgnSounds?.play($('tone').value,api.cfg().volume??.7);
    function soundOptions(){
      $('more').disabled=$('exit').disabled=$('tone').disabled=!$('audio').checked;
      $('sounds').classList.toggle('faint',!$('audio').checked);
    }
    $('audio').onchange=soundOptions;
    const size=GP.panelSize,slider=$('panelWidth'),modes=root.querySelectorAll('[data-cols]');
    let layout;
    function showLayout(value){
      layout=GP.panelLayout(value);
      for(const btn of modes){
        const on=Number(btn.dataset.cols)===layout.columns;
        btn.classList.toggle('selected',on);btn.setAttribute('aria-pressed',String(on));
      }
      slider.min=layout.columns===2?size.split:size.min;
      slider.max=size.max;slider.value=layout.width;
      root.querySelector('.width-value').textContent=layout.width+' px';
      const n=GP.walletColumns(layout.columns,Math.min(layout.width,innerWidth-16));
      $('layoutNote').textContent=layout.columns===2 && n===1 ? '窗口较窄，暂时每行显示 1 个钱包。':
        layout.columns===0 ? '当前每行 '+n+' 个。拖动浮窗边缘，宽度达到 '+size.split+' px 时自动切换为 2 个。':
        n===1?'CA 在代币下方。可拖动浮窗边缘调整宽度。':'CA 在市值后面。可拖动浮窗边缘调整宽度。';
    }
    for(const btn of modes)btn.onclick=()=>{
      const columns=Number(btn.dataset.cols);
      const width=columns===layout.columns?layout.width:columns===1?size.compact:
        columns===2&&layout.width<size.split?size.normal:layout.width;
      showLayout({columns,width});
    };
    slider.oninput=()=>showLayout({columns:layout.columns,width:slider.valueAsNumber});
    function fill(o,appearance){
      showLayout(appearance);
      for(const key of o.groups||[])if(!choices.has(key))addGroup({key,name:'未加载的组 '+key.slice(2,22),info:'待同步'});
      $('all').checked=o.groups===null;
      for(const [key,input] of choices)input.checked=o.groups?.includes(key)||false;
      setRange(o.windowSec);
      for(const k of ['threshold','minUsd','holdSec','tone'])$(k).value=o[k];
      for(const k of ['audio','showClosed','more','exit'])$(k).checked=o[k];
      $('vol').textContent='跟随总音量 '+Math.round(100*(config.volume??.7))+'%';
      $('error').textContent='';explain();soundOptions();
    }
    const fields=root.querySelector('.fields');
    // 滚动选项时，避免数字输入框跟着滚轮改变金额或钱包数。
    fields.addEventListener('wheel',e=>{
      if(e.target.matches('input[type=number]:focus'))e.target.blur();
    },{passive:true});
    fields.oninput=()=>{$('error').textContent='';};
    fill(opts,api.layout());
    $('reset').onclick=()=>fill(GP.options());
    $('cancel').onclick=close;
    $('apply').onclick=async()=>{
      const groups=$('all').checked?null:[...choices].filter(([,i])=>i.checked).map(([key])=>key);
      const windowSec=range(),threshold=Number($('threshold').value),minUsd=Number($('minUsd').value);
      const error=t=>{$('error').textContent=t;};
      if(groups && !groups.length)return error('至少选择一组');
      if(!Number.isInteger(windowSec)||!$('window').checkValidity()||windowSec<1||windowSec>3600)return error('窗口须为 1 至 3600 秒');
      if(!Number.isInteger(threshold)||threshold<2||threshold>50000)return error('钱包数须为 2 至 50000 的整数');
      if(!$('minUsd').checkValidity())return error('请检查最低买入金额');
      const raw={groups,windowSec,threshold,minUsd,holdSec:Number($('holdSec').value),tone:$('tone').value};
      for(const k of ['audio','showClosed','more','exit'])raw[k]=$(k).checked;
      $('apply').disabled=true;
      try{await api.save(GP.options(raw),layout);close();}
      catch{error('设置未保存，请刷新重试');$('apply').disabled=false;}
    };
    root.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close();}};
    // 正在编辑时同步分组和人数，不重建输入框或改变尚未保存的选择。
    let lastGroups=null;
    return ()=>{
      const live=api.groups();
      if(lastGroups!==live){
        lastGroups=live;
        const ids=new Set();
        for(const g of live){
          ids.add(g.key);addGroup(g);
          const label=choices.get(g.key).parentElement;
          const name=label.querySelector('.label'),info=label.querySelector('.tiny');
          if(name.textContent!==g.name)name.textContent=name.title=g.name;
          if(info.textContent!==g.info)info.textContent=g.info;
        }
        for(const [key,input] of choices){
          if(ids.has(key))continue;
          if(input.checked)input.parentElement.querySelector('.tiny').textContent='待同步';
          else{input.parentElement.remove();choices.delete(key);}
        }
      }
      const text=api.stats();if($('coverage').textContent!==text)$('coverage').textContent=text;
    };
  }
  return {css,open};
})();
