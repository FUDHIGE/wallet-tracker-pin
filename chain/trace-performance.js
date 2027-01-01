// The hit summary belongs to the saved leaderboards. Only the section below it
// changes when the user chooses a different chain or time window.
(() => {
  'use strict';
  const chevron = '<svg aria-hidden="true"><use href="#iChevronDown"></use></svg>';
  const places = new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const compact = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  const count = n => integer(n) ? n.toLocaleString('en-US') : '—';
  const sign = n => n < 0 ? '−' : n > 0 ? '+' : '';
  const tone = n => n < 0 ? 'wpDown' : n > 0 ? 'wpUp' : '';
  function money(n,short=false){
    if(!Number.isFinite(n)) return '—';
    const abs = Math.abs(n);
    if(abs > 0 && abs < .01) return sign(n)+'&lt; $0.01';
    return sign(n)+'$'+(abs>=1e6 && short ? compact : places).format(abs);
  }
  function pct(r,signed=false){
    if(!Number.isFinite(r) || !Number.isFinite(r*100)) return '—';
    const abs = Math.abs(r*100);
    const value = abs>0 && abs<.1 ? '&lt;0.1' : abs.toFixed(1);
    return (signed?sign(r):'')+value+'%';
  }
  function duration(seconds){
    if(!Number.isFinite(seconds) || seconds<0) return '—';
    if(seconds<60) return seconds>0 && seconds<1 ? '不足 1 秒' : Math.floor(seconds)+' 秒';
    const minutes=Math.floor(seconds/60);
    if(minutes<60) return minutes+' 分钟';
    const hours=Math.floor(minutes/60);
    if(hours<24) return hours+' 小时'+(minutes%60?' '+minutes%60+' 分':'');
    return Math.floor(hours/24)+' 天'+(hours%24?' '+hours%24+' 时':'');
  }
  function hitBreakdown(summary,w,hit){
    // Never treat missing profit components of older snapshots as zero.
    if(!hit.length || hit.length!==w.count || !hit.every(t=>Number.isFinite(t.profit)&&t.profit>0)) return;
    const best = hit.reduce((a,b)=>a.profit>=b.profit?a:b);
    const rest = hit.filter(t=>t!==best).reduce((n,t)=>n+t.profit,0);
    if(!Number.isFinite(rest+best.profit)) return;
    const share = pct(best.profit/(rest+best.profit));
    const sum = key => hit.every(t=>Number.isFinite(t[key])) ? hit.reduce((n,t)=>n+t[key],0) : null;
    const realized=sum('realized'),floating=sum('unrealized');
    const box=document.createElement('details');
    box.className='wpBreak';
    box.innerHTML=`<summary><span>最大单币贡献 <b>${share}</b></span>
      <span title="${money(rest)}">剔除后 <b>${money(rest,true)}</b></span>${chevron}</summary>
      <div class="wpSplit"><span title="${money(realized)}">命中已实现 <b>${money(realized,true)}</b></span>
      <span title="${money(floating)}">命中浮盈亏 <b>${money(floating,true)}</b></span></div>
      <p><bdi></bdi> 贡献了命中利润的 ${share}。去掉它，剩下 ${hit.length-1} 个命中币。未上榜、未达门槛和其他币的盈亏均未计入。</p>`;
    box.querySelector('bdi').textContent = best.symbol || '利润最高的代币';
    summary.after(box);
  }
  const brackets=['低于 −50%','−50~0%','0~200%','200~500%','高于 500%'];
  function distribution(bins){
    if(!Array.isArray(bins) || bins.length!==5 || !brackets.every((_,i)=>integer(bins[i]))) {
      return '<p>未返回完整的盈亏分布。</p>';
    }
    const bar = bins.some(Boolean) ? '<div class="wpBar" aria-hidden="true">'+
      bins.map(n=>`<i style="flex-grow:${n}"${n?'':' hidden'}></i>`).join('')+'</div>' : '';
    return bar+'<div class="wpBins">'+bins.map((n,i)=>
      `<div><small>${brackets[i]}</small><b>${count(n)} 币</b></div>`).join('')+'</div>';
  }
  function view(slot,result,days,label,expanded){
    const s=result.stats,win=s.winrate>=0 && s.winrate<=1 ? pct(s.winrate) : '—';
    const stamp = new Date(result.at);
    const time = Number.isFinite(result.at) && Number.isFinite(stamp.getTime())
      ? ' · '+stamp.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})+' 更新' : '';
    slot.dataset.state='ready';
    slot.innerHTML=`<div class="wpGrid">
      <div><small>${days} 天已实现盈亏</small><b class="wpRealized ${tone(s.realized)}" title="${money(s.realized)}">${money(s.realized,true)}</b></div>
      <div><small>胜率</small><b class="wpWin">${win}</b></div>
      <div><small>交易币数</small><b class="wpTokens">${count(s.tokenCount)}</b></div>
      </div>
      <details class="wpFold"${expanded?' open':''}>
        <summary><span>平均持仓 <b>${duration(s.holdSeconds)}</b></span>
          <span>买 / 卖 <b>${count(s.buy)} / ${count(s.sell)}</b></span>
          <span>盈亏分布</span>${chevron}</summary>
        <div class="wpSplit"><span>已实现收益率 <b class="${tone(s.roi)}">${pct(s.roi,true)}</b></span><span>按代币收益率分组</span></div>
        ${distribution(s.bins)}
        <p>统计该钱包在 <bdi></bdi> 上近 ${days} 天的交易。已实现盈亏只计卖出部分。胜率沿用 GMGN 口径，与自选命中分开计算。</p>
        <small>GMGN${time} · ${result.weight===0?'本地缓存':integer(result.weight)?'统计查询 '+result.weight+' 权重':'首次查询预计 3 权重'}</small>
      </details>`;
    slot.querySelector('bdi').textContent=label;
  }
  const problems={
    unsupported:'该链暂不支持钱包统计。',
    quota:'当前套餐或额度不足，暂时无法查询。',
    rate:'已触发 GMGN 限流，请稍后再试。',
    auth:'请检查 API 配置、白名单和授权。',
    stopped:'查询已暂停，请核对当前配置。',
    invalid:'未收到可核对的钱包统计。'
  };
  function mount({drawer,w,hit,chains,chainName,fetchStats}){
    const head=drawer.querySelector('.cxWalletHead');
    if(!head || head.querySelector('.wpBreak')) return;
    hitBreakdown(head.querySelector('.cxSummary'),w,hit);
    const keys=[...new Set(chains)].filter(k=>MnEvmNetworks.has(k)&&hit.some(t=>(t.k??'bsc')===k));
    if(!keys.length) return;
    const box=document.createElement('section');
    box.className='wpOverall';
    box.setAttribute('aria-label','按链查看钱包表现');
    box.innerHTML=`<div class="wpHead"><h3>钱包整体</h3>
      <div class="wpTabs" role="group" aria-label="战绩周期">
        <button type="button" data-period="7d">7 天</button><button type="button" data-period="30d">30 天</button>
      </div></div><div class="wpStats" aria-live="polite"></div>`;
    head.after(box);
    const slot=box.querySelector('.wpStats');
    const buttons=box.querySelectorAll('button[data-period]');
    const chainPicker=document.createElement(keys.length>1?'select':'span');
    chainPicker.className='wpChain';
    if(keys.length>1){
      chainPicker.setAttribute('aria-label','切换钱包统计链');
      for(const key of keys) chainPicker.add(new Option(chainName(key),key));
    }else chainPicker.textContent=chainName(keys[0]);
    box.querySelector('h3').after(chainPicker);
    let chain=keys[0],period='7d',sequence=0,expanded=false;
    async function load(force=false){
      const request=++sequence;
      const fold=slot.querySelector('.wpFold');
      if(fold) expanded=fold.open;
      for(const b of buttons) {
        b.setAttribute('aria-pressed',String(b.dataset.period===period));
        b.title='查看 '+chainName(chain)+' 近 '+parseInt(b.dataset.period,10)+' 天战绩，未缓存时预计 3 权重';
      }
      const [dark,light]=MnEvmNetworks.shades[chain];
      chainPicker.style.color='light-dark('+light+','+dark+')';
      box.dataset.chain=chain;
      box.dataset.period=period;
      const days=parseInt(period,10);
      slot.dataset.state='loading';
      slot.textContent='正在查询 '+chainName(chain)+' 近 '+days+' 天战绩…';
      let result;
      try{result=await fetchStats(chain,period,force)}catch{}
      // User changed period, closed the drawer or opened a different wallet.
      if(sequence!==request || !drawer.open || !box.isConnected || !drawer.contains(box)) return;
      if(result?.ok && result.stats){
        view(slot,result,days,chainName(chain),expanded);
        return;
      }
      slot.dataset.state='error';
      const message=document.createElement('span');
      message.textContent=Object.hasOwn(problems,result?.code)?problems[result.code]:'暂时无法获取钱包统计，请检查 API 配置或稍后再试。';
      slot.replaceChildren(message);
      if(result?.code!=='unsupported'){
        const retry=document.createElement('button');
        retry.type='button';
        retry.className='wpRetry';
        retry.textContent='重试';
        retry.title='重新查询当前链和周期，预计 3 权重';
        retry.onclick=()=>load(true);
        slot.append(retry);
      }
    }
    for(const b of buttons) b.onclick=()=>{
      if(period===b.dataset.period) return;
      period=b.dataset.period;
      void load();
    };
    chainPicker.onchange=()=>{
      if(chain===chainPicker.value || !keys.includes(chainPicker.value)) return;
      chain=chainPicker.value;
      void load();
    };
    void load();
  }
  globalThis.MnWalletPerformance=Object.freeze({mount});
})();
