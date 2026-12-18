// 备用名单只在用户确认后写入扩展本地存储，普通状态轮询不传输真实地址。
const BackupUI=(()=>{
  if(!SolBackup.windows)return {status:()=>{}};
  $('sb').hidden=false;
  const B=SolBackup,storage=chrome.storage.local,key=B.key,incognito=!!chrome.extension?.inIncognitoContext;
  let saved=null,last=null,mode='',draft=null,baseAt=0,seq=0,deleteUntil=0,saving=false;
  const text=(id,s)=>{$(id).textContent=s;};
  const visible=(id,yes)=>{$(id).hidden=!yes;};
  const fmt=b=>b.groups.length+' 组 · '+b.records.length+' 钱包';
  function refresh(){
    const state=last?.diag?.reserve;
    let message=saved?fmt(saved):'未保存 · 在钱包页保存';
    let flag='';
    if(saved&&!saved.enabled)message='已暂停 · '+saved.records.length+' 钱包';
    else if(saved&&state==='active'){flag='active';message='使用中 · '+saved.records.length+' 钱包';}
    else if(saved&&state){flag='warn';message=state;}
    else if(saved&&last?.diag?.walletCounts?.sol)message='待用 · '+saved.records.length+' 钱包';
    if(incognito)message='无痕窗口不使用备用名单';
    $('sb').dataset.state=flag;
    text('sbInfo',message);
    text('sbMenu',saved?'管理':'导入');
    $('sbCapture').disabled=incognito||saving;
    $('sbMenu').disabled=incognito||saving;
    if(mode==='manage'&&saved){
      text('sbMeta',(saved.by==='json'?'GMGN 导入':'页面保存')+' · '+new Date(saved.at).toLocaleString('zh-CN',{hour12:false})+' · '+fmt(saved));
      text('sbPause',saved.enabled?'暂停使用':'启用备用');
    }
  }
  function show(next){
    seq++;mode=next;draft=null;deleteUntil=0;baseAt=saved?.at||0;
    text('sbClear','删除');
    ['sbSummary','sbMessage','sbRows','sbHint'].forEach(id=>text(id,''));
    $('sbNotes').checked=false;$('sbText').value='';$('sbFile').value='';
    visible('sbPanel',!!mode);visible('sbManage',mode==='manage');visible('sbInput',mode==='json');visible('sbConfirm',false);
    $('sbMenu').setAttribute('aria-expanded',String(!!mode));
    text('sbTitle',mode==='json'?'导入 GMGN 名单':mode==='page'?'保存当前 SOL 名单':'管理备用名单');
    if(mode==='manage'&&saved)list(saved.groups);
    refresh();
    if(next==='json')$('sbText').focus();
  }
  function line(label,end){
    const item=document.createElement('div'),n=document.createElement('span');
    n.textContent=label;item.className='sbLine';item.append(n,end);$('sbRows').append(item);
  }
  function list(groups){
    text('sbRows','');
    for(const g of groups){
      const n=document.createElement('small');n.textContent=g.count+' 钱包';line(g.name,n);
    }
  }
  function preview(value){
    draft=value;
    const b=draft.make(false);
    const allOnly=b.records.filter(r=>!r[1].length).length;
    text('sbSummary',fmt(b)+(value.info||''));
    const hint=[];
    if(allOnly)hint.push(allOnly+' 个钱包未绑定分组，仅参与共振的「全部地址」。如需分组提醒，请先匹配分组。');
    if(!b.scope.length)hint.push('未取得 EVM 分组标识，按当前浏览器配置使用。');
    if(mode==='page' && saved && b.records.length<saved.records.length)
      hint.push('钱包数量比原备份少 '+(saved.records.length-b.records.length)+' 个，请核对后替换。');
    if(saved)hint.push('确认后将替换原备用名单并启用。');
    text('sbHint',hint.join(''));
    text('sbCommit',saved?'确认替换并启用':'确认保存并启用');
    visible('sbConfirm',true);
  }
  $('sbCapture').onclick=async()=>{
    show('page');const t=seq;text('sbMessage','正在核对本页钱包…');
    try{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if(!tab?.id||tab.incognito)throw Error();
      const r=await chrome.tabs.sendMessage(tab.id,{type:'sol-backup-preview'});
      if(t!==seq)return;
      if(!r?.ok){text('sbMessage',r?.error||'请刷新 GMGN 追踪页后重试');return;}
      const source=B.validate(r.value);
      if(!source||source.by!=='page')throw Error();
      // 只有编号相同且 GMGN 暂缺真实组名时，才沿用已配置的 SOL 分组名称。
      const known=new Map(B.choices([...source.groups.map(g=>({...g,chain:'sol'})),...cache],S?.rules||[]).map(g=>[g.id,g.name]));
      for(const g of source.groups)g.name=known.get(g.id)||g.name;
      text('sbMessage','');list(source.groups);
      preview({make:withNames=>B.pack('page',source.groups,source.records,source.scope,withNames)});
    }catch{if(t===seq)text('sbMessage','请在「追踪 → 钱包」保存，原名单未变');}
  };
  function parse(){
    text('sbRows','');text('sbSummary','');text('sbMessage','');visible('sbConfirm',false);draft=null;
    if(!$('sbText').value.trim())return;
    try{
      const parsed=B.parse($('sbText').value);
      const options=B.choices([...(last?.groups||[]),...cache,...(saved?.groups||[]).map(g=>({...g,chain:'sol'}))],S?.rules||[]);
      const choices=new Map();
      const scope=B.scopeOf(last?.groups||[]);
      const value={make:n=>B.buildImport(parsed,choices,options,scope,n),
        info:(parsed.dups?' · 合并 '+parsed.dups+' 条':'')+(parsed.skipped?' · 跳过 '+parsed.skipped+' 条非 SOL 或无效记录':'')};
      function update(){
        try{preview(value);text('sbMessage','');}
        catch(e){visible('sbConfirm',false);draft=null;text('sbMessage',e.message);}
      }
      for(const [name,count] of parsed.counts){
        const sel=document.createElement('select');sel.setAttribute('aria-label',name+' 对应的 SOL 分组');
        sel.add(new Option('仅共振全部地址',''));
        for(const g of options)sel.add(new Option(g.name+' · '+g.id.slice(0,6),g.id));
        sel.value=B.match(name,options);choices.set(name,sel.value);
        sel.onchange=()=>{choices.set(name,sel.value);update();};
        line(name+' · '+count,sel);
      }
      update();
    }catch(e){text('sbMessage',e.message);}
  }
  $('sbText').oninput=()=>{seq++;parse()};
  $('sbChoose').onclick=()=>$('sbFile').click();
  $('sbFile').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const t=++seq;$('sbText').value='';parse();
    try{
      if(file.size>5000000)throw Error('文件超过 5 MB');
      const source=await file.text();
      if(t!==seq)return;
      $('sbText').value=source;parse();
    }catch(err){if(t===seq)text('sbMessage',err.message||'无法读取文件');}
    finally{e.target.value='';}
  };
  async function persist(next,msg){
    if(incognito||saving)return;
    saving=true;refresh();
    try{
      const existing=(await storage.get(key))[key];
      if((existing?.at||0)!==baseAt){text('sbMessage','名单已在别处更新，请重新打开面板再试');return;}
      if(next)await storage.set({[key]:next});else await storage.remove(key);
      saved=next;show('');toast(msg,true);setTimeout(()=>status(),410);
    }catch{ text('sbMessage','写入失败，请检查扩展存储空间。'); }
    finally{saving=false;refresh();}
  }
  $('sbCommit').onclick=()=>{
    if(!draft)return;
    try{persist(draft.make($('sbNotes').checked),'已保存 SOL 备用名单');}
    catch(e){text('sbMessage',e.message);}
  };
  $('sbMenu').onclick=()=>show(mode?'':saved?'manage':'json');
  $('sbClose').onclick=$('sbCancel').onclick=()=>show('');
  $('sbImport').onclick=()=>show('json');
  $('sbPause').onclick=()=>{if(saved)persist({...saved,enabled:!saved.enabled},saved.enabled?'已暂停备用名单':'已启用备用名单')};
  $('sbClear').onclick=()=>{
    if(Date.now()<deleteUntil){persist(null,'已删除本地备用名单');return;}
    deleteUntil=Date.now()+3000;text('sbClear','确认删除');
    setTimeout(()=>{if(Date.now()>=deleteUntil)text('sbClear','删除')},3100);
  };
  if(!incognito){
    let revision=0;
    storage.get(key,x=>{if(!revision){saved=B.validate(x?.[key]);refresh();}});
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local'||!changes[key])return;
      revision++;saved=B.validate(changes[key].newValue);
      if(mode&&!saving)show('');else refresh();
    });
  }
  refresh();
  return {status:r=>{last=r;refresh();}};
})();
