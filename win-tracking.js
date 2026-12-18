// Windows 专用。选链不从当前代币页、已缓存的成交或名单所属链推断。
const WtpWinTracking = (() => {
  if(typeof SolBackup==='undefined'||!SolBackup.windows)return null;
  const R=WtpResonance;
  function read(store,key){
    try{
      const value=window[store].getItem(key);
      if(value&&value.length<=65536)return JSON.parse(value);
    }catch{}
    return null;
  }
  function stored(raw,source,current){
    const state=raw?.state??raw, sel=state?.selections??state;
    if(!sel)return null;
    const mode=state.bindingModes?.walletTracking??state.linkModes?.walletTracking;
    const linked=mode==='linked';
    const value=linked?sel.global:sel.walletTracking??sel.wallet_tracking;
    const all=linked?(state.selectAllByModule?.global??state.globalSelectAll):state.selectAllByModule?.walletTracking;
    const origin=source+(linked?'·跟随全局':'·追踪');
    if(all===true||((typeof value==='string'||Array.isArray(value))&&/^(all|multi|evm)$/i.test(String(value))))return {chains:null,source:origin+'全选',current:true};
    const chains=R.selection(value);
    if(chains)return {chains,source:origin,current};
    // 跟随全局但全局状态尚未就绪，不使用以前的独立选链。
    return linked?{chains:null,source:origin+'待加载',current:true}:null;
  }
  function choose(control,tab,local,legacy){
    if(Array.isArray(control)&&control.length<=50&&control.every(s=>typeof s==='string'&&R.network(s))){
      return {chains:R.selection(control),source:'追踪控件',current:true};
    }
    const live=stored(tab,'本标签',true);
    if(live)return live;
    const disk=stored(local,'本地',false);
    const old=R.selection(legacy);
    if(old?.size&&(!disk||(local?.state??local)?.sources?.walletTracking==='legacy'))
      return {chains:old,source:'旧版追踪设置',current:false};
    return disk??{chains:null,source:'成交列表',current:false};
  }
  const key='chain-multi-select';
  function scan(rows,itemOf,previous){
    const control=TrackerBridge.readTrackingChains?.();
    const tab=read('sessionStorage',key);
    const local=read('localStorage',key);
    const legacy=read('localStorage','tracker-mix-chain-active')===false?null:read('localStorage','tracker-mix-chain-selected');
    const value=choose(control,tab,local,legacy);
    const before=value.chains?[...value.chains].sort().join(','):'*';
    const path=location.pathname;
    const base=path+'|'+value.source+'|'+before;
    // 同一页刚取消的链不能从尚未卸载的旧行重新加入。
    const narrowed=previous?.path===path&&previous.before!==before&&previous.chains&&
      value.chains&&[...previous.chains].some(n=>!value.chains.has(n));
    const cutoff=previous?.base===base?previous.cutoff:narrowed?Date.now():0;
    let items=null;
    // 只有本地旧记录时，允许当前追踪列表内的真实可见成交补全。分别保留每次选链期间的观测，
    // 避免虚拟滚动把另一条链挤出可视区后反复撤卡。控件或标签页有明确选链时禁止补全。
    if(!value.current&&value.chains?.size){
      if(previous?.base===base)for(const net of previous.chains)value.chains.add(net);
      items=new Map();
      for(const row of rows){
        const item=itemOf(row);
        items.set(row,item);
        const net=R.network(item?.chain);
        if(!net||value.chains.has(net)||value.chains.size>=50||!R.asset(net,[item.base_address]))continue;
        if(row.closest('[hidden],[aria-hidden="true"],.pi-tabs-tabpane-hidden')||!row.getClientRects().length)continue;
        if(item.timestamp*1000<=Math.max(cutoff,Date.now()-R.TTL)||item.timestamp*1000>Date.now()+1000)continue;
        value.chains.add(net);
      }
    }
    const signature=value.chains?[...value.chains].sort().join(','):'*';
    if(before!==signature)value.source+='＋可见成交';
    return {scope:{path,before,cutoff,base,signature,chains:value.chains,source:value.source},items};
  }
  return {scan,choose};
})();
