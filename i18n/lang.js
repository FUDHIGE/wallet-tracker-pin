// Only extension-owned UI roots opt in. Never observe the GMGN or Pump document.
// Chinese is the source locale. Trading events, stored values and selectors stay unchanged.
(() => {
  if (globalThis.WtpLang) return;
  const dict=globalThis.WtpEnglish;
  const key='wtpLanguage', choices=['auto','zh-CN','en'];
  const roots=new Set(), listeners=new Set(), original=new WeakMap();
  const page=typeof document!=='undefined' && location.protocol==='chrome-extension:';
  const browserLang=()=>chrome.i18n?.getUILanguage?.()||globalThis.navigator?.language||'zh-CN';
  let mode, en=false, epoch=0;
  const hasHan=/[\u3400-\u9fff]/;
  const buckets=new Map();
  for(const k of Object.keys(dict).sort((a,b)=>b.length-a.length)){
    if(!buckets.has(k[0]))buckets.set(k[0],[]);
    buckets.get(k[0]).push(k);
  }
  // Longer phrases take precedence. Numeric slots are formatted after matching.
  function english(s){
    if(!s||!hasHan.test(s))return s;
    if(Object.hasOwn(dict,s))return dict[s];
    if(Object.hasOwn(dict,s.trim()))return s.replace(s.trim(),()=>dict[s.trim()]);
    if(/^等待 .+内有 \d+ 个钱包买入同一代币$/.test(s))return s.replace(/^等待 (.+)内有 (\d+) 个钱包买入同一代币$/,(_,t,n)=>'Waiting for '+n+' wallets to buy the same token within '+english(t).trim());
    if(/^最近 .+买入过的不同钱包，含已清仓钱包$/.test(s))return s.replace(/^最近 (.+)买入过的不同钱包，含已清仓钱包$/,(_,t)=>'Unique buyers in the past '+english(t).trim()+', including wallets that exited');
    if(/^当前每行 /.test(s))return s.replace(/^当前每行 (\d+) 个。拖动浮窗边缘，宽度达到 (\d+) px 时自动切换为 2 个。$/,'$1 per row. Drag the floating panel to $2 px for two per row.');
    if(/^已选 (\d+) 组，/.test(s))return 'Groups selected: '+s.match(/\d+/)[0]+'. Each wallet counts once.';
    const str=s.replace(/(\d+)\s*(秒|分钟|小时)前/g,(_,n,u)=>n+({'秒':'s','分钟':'m','小时':'h'})[u]+' ago')
      .replace(/(\d+)\s*(秒|分钟|小时)无新成交/g,(_,n,u)=>n+({'秒':'s','分钟':'m','小时':'h'})[u]+' idle')
      .replace(/(\d+)\s*个钱包买入同一代币/g,'$1 wallets to buy the same token')
      .replace(/(\d+)\s*(个钱包|钱包|个分组|个组|笔买入|条提醒)/g,(_,n,u)=>n+' '+({'个钱包':'wallet','钱包':'wallet','个分组':'group','个组':'group','笔买入':'buy','条提醒':'alert'})[u]+(n==='1'?'':'s'))
      .replace(/(\d+)\s*个(?=$|\s*$)/g,'$1')
      .replace(/(\d+)\s*(秒|分钟|小时)(?![一-龥])/g,(_,n,u)=>n+({'秒':'s','分钟':'m','小时':'h'})[u])
      .replace(/(\d+)\s*次(?=\s|$)/g,'$1')
      .replace(/(\d+)\s*个重叠/g,'$1 overlaps');
    let out='';
    for(let i=0;i<str.length;){
      const word=buckets.get(str[i])?.find(k=>str.startsWith(k,i));
      if(!word){out+=str[i++];continue}
      const v=dict[word];
      if(v && /[a-z0-9)]$/i.test(out)&&/^[a-z0-9]/i.test(v))out+=' ';
      out+=v;i+=word.length;
      if(/[a-z0-9]$/i.test(out)&&/[a-z0-9]/i.test(str[i]||''))out+=' ';
    }
    return out.replace(/（/g,' (').replace(/）/g,')').replace(/：/g,': ').replace(/。/g,'. ').replace(/，|、/g,', ')
      .replace(/；/g,'. ').replace(/[「」]/g,'"').replace(/＋/g,'+').replace(/  +/g,' ')
      .replace(/ (\.|,|:|\))/g,'$1').replace(/(\d+)([smh])\s*ago/g,'$1$2 ago').replace(/\b1 trades\b/g,'1 trade')
      .replace(/\b1 entries\b/g,'1 entry').replace(/(\d+) s\b/g,'$1s');
  }
  const text=s=>en?english(s):s;
  const attrs=['placeholder','title','aria-label','alt','label','aria-description','aria-valuetext'];
  const ignore='script,style,code,textarea,[data-verbatim],#reviewText,#activeStyle,#symbol,#tokenMark,#tabs option,.symbol,.ticker,.thumb,.logo,.gp-sym,.gp-remark,.gp-logo,.gp-pool span,.coin b,.coin i,.wallet .name,.group .label,#roster button.weak,.ovh b,.nm[data-user-name],.gp-name[data-user-name],.coin[href],a.name';
  function localized(s,el,attr){
    if(!hasHan.test(s))return s;
    if(el.matches('a.name')&&attr==='title')return s.replace(/ · 查看钱包$/,' · View wallet');
    if(el.matches('.trade')&&attr==='title'&&s.endsWith(' · 打开 GMGN 交易页'))return s.slice(0,-'打开 GMGN 交易页'.length)+'Open on GMGN';
    if(el.matches('.wallet')&&attr==='title')return s.replace(/ · (买入|卖出|建仓|清仓) (.+) · (\d+[sm]) 前$/,(_,a,v,t)=>' · '+english(a)+' '+v+' · '+t+' ago');
    if(el.matches('.amount')&&attr==='title')return s.replace(/^最新成交 · /,'Latest trade · ');
    if(el.matches('.gp-line')&&attr==='title')return s.replace(/ · 最近(买入|卖出|建仓|清仓)（(\d+) 笔，合计 ([^)）]+)）(.*)$/,(_,a,n,v,t)=>' · Latest '+english(a)+' ('+n+' trades, total '+v+')'+english(t));
    if(el.matches('.detail')&&attr)return s.replace(/^(展开|收起) (.+) 持仓详情$/,(_,a,t)=>(a==='展开'?'Show ':'Hide ')+t+' details');
    if(el.matches('input[data-pref=pick]'))return s.replace(/^选择 /,'Select ');
    if(el.matches('option[value^="g:"]')){
      const name=el.value.startsWith('g:::')&&s==='高手（还没读到）'?'Smart Money（还没读到）':s;
      return name.replace(/（([^（）]*)）$/,(_,v)=>' ('+(v==='还没读到'?'not loaded':english(v))+')');
    }
    if(el.id==='reviewTitle'||el.id==='send'){
      const i=s.indexOf('$');if(i!==-1)return english(s.slice(0,i))+s.slice(i);
    }
    if(el.id==='summary'&&s.startsWith('$')){const i=s.indexOf(' · ');if(i>=0)return s.slice(0,i+3)+english(s.slice(i+3))}
    if(el.id==='aiState')return s.replace(/(已解锁|已锁定|未配置)$/,v=>english(v));
    if(el.matches('.chip.ov')&&attr)return s.replace(/^按「(.*)」提醒：/gm,'Alerts via “$1”: ');
    if(el.closest('.ovh')&&!attr)return s.replace(/ 也在「(.*?)」里，按「(.*?)」提醒/g,' also in “$1”. Alerts via “$2”').replace(/。想按这个组提醒，用 ▲ 把它移到上面。/g,'. Use ▲ to give this group priority.').replace(/；/g,'. ');
    if(!attr&&el.matches('b') && el.closest('.handle')&&s==='共振面板')return 'Signals';
    if(!attr&&el.matches('#ai')&&s.includes('AI 翻译润色'))return '✦ AI Polish';
    if(!attr&&el.closest('.labels')&&s==='持仓价值')return 'Value';
    if(!attr&&el.matches('.kind')&&s==='清仓')return 'Exited';
    if(!attr&&el.matches('#exit + span')&&s==='清仓')return 'Exits';
    if(!attr&&el.matches('#sounds label')&&s==='清仓')return 'Exits';
    if(!attr&&el.matches('.gp-pool,.chip')&&el.closest('.details'))return s;
    return english(s);
  }
  // Preserve the original display strings without writing translated values back to storage.
  function apply(node,attr=''){
    const t=!attr,el=t?node.parentElement:node;
    if(!el||el.nodeType!==1)return;
    const s=t?node.data:el.getAttribute(attr);
    let memo=original.get(node);
    if(s==null){if(memo)delete memo[attr];return}
    const prior=memo?.[attr];
    if(prior&&s===prior.to){
      if(en)return;
      delete memo[attr];
      if(t)node.data=prior.from;else el.setAttribute(attr,prior.from);
      return;
    }
    if(prior)delete memo[attr];
    if(!en||!hasHan.test(s))return;
    if(t?el.closest(ignore):el.matches('[data-verbatim],#symbol,.symbol,.coin[href],.group .label,.ticker,#tabs option,.logo,.thumb,.gp-sym,.gp-remark'))return;
    const next=localized(s,el,attr);
    if(next===s)return;
    if(!memo){memo=Object.create(null);original.set(node,memo)}
    memo[attr]={from:s,to:next};
    if(t){
      if(el.localName==='option'&&!el.hasAttribute('value'))el.value=el.value;
      node.data=next;
    }else el.setAttribute(attr,next);
  }
  function walk(node){
    if(node.nodeType===3){apply(node);return}
    if(node.nodeType===1){
      if(['STYLE','SCRIPT','SVG','CANVAS'].includes(node.tagName.toUpperCase()))return;
      for(const a of attrs)if(node.hasAttribute(a))apply(node,a);
      if(node.localName==='textarea')return;
    }
    for(const c of node.childNodes)walk(c);
  }
  function render(root){
    if(root.host)root.host.lang=en?'en':'zh-CN';
    walk(root);
  }
  function watch(root){
    if(!root||!globalThis.MutationObserver)return;
    const observer=new MutationObserver(records=>{
      if(!en)return;
      for(const m of records){
        if(m.type==='attributes')apply(m.target,m.attributeName);
        else if(m.type==='characterData')apply(m.target);
        else for(const child of m.addedNodes)walk(child);
      }
    });
    observer.observe(root,{childList:true,subtree:true,characterData:true,attributeFilter:attrs});
    if(roots.size>18)for(const ref of roots)if(!ref.deref())roots.delete(ref);
    roots.add(new WeakRef(root));
    if(en)render(root);
  }
  function set(value){
    const prev=mode;
    mode=choices.includes(value)?value:'auto';
    const next=mode==='en'||mode==='auto'&&!/^zh\b/i.test(browserLang());
    if(page){
      document.documentElement.lang=next?'en':'zh-CN';
      const select=document.getElementById('wtpLanguage');
      if(select)select.value=mode;
    }
    if(prev&&en===next)return;
    en=next;
    for(const ref of roots){const root=ref.deref();if(root)render(root);else roots.delete(ref)}
    for(const fn of listeners)fn();
  }
  function listen(fn){listeners.add(fn);if(mode)fn()}
  globalThis.WtpLang={get en(){return en},get locale(){return en?'en-US':'zh-CN'},text,watch,listen,source:node=>original.get(node)?.[""]?.from??node?.textContent};
  if(page){
    watch(document.documentElement);
    const select=document.getElementById('wtpLanguage');
    if(select)select.onchange=async()=>{
      const value=select.value,prev=mode,seq=++epoch;set(value);
      try{await chrome.storage.local.set({[key]:value})}
      catch{if(epoch===seq)set(prev)}
    };
  }
  const local=chrome.storage?.local;
  if(!local)return;
  chrome.storage.onChanged?.addListener((changes,area)=>{
    if(area==='local'&&changes[key]){epoch++;set(changes[key].newValue)}
  });
  async function init(){
    const seq=epoch;
    try{
      const v=await local.get([key,'v','tideDefaults18','theme','pveEnabled']);
      if(seq!==epoch)return;
      const legacy=v.v!=null||v.tideDefaults18!=null||v.theme!=null||v.pveEnabled!=null;
      const choice=v[key]||(legacy?'zh-CN':'auto');
      set(choice);
      if(!v[key] && seq===epoch)await local.set({[key]:choice});
    }catch{if(!mode)set('zh-CN')}
  }
  globalThis.WtpLang.ready=init();
})();
