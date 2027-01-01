// A user-linked account, public page controls, no cookies or private endpoints.
const CallPump=(()=>{
  const home='https://pump.fun',ses=chrome.storage.session;
  const fail=msg=>{throw Error(msg)};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const valid=t=>t&&!t.incognito&&t.url?.startsWith(home+'/')&&!t.pendingUrl;
  async function inject(tabId,func,args=[]){
    const [r]=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func,args});
    if(!r?.result)fail('Pump 页面未准备好');
    return r.result;
  }
  async function candidates(){
    const list=await chrome.tabs.query({url:home+'/*'});
    return list.filter(valid).map(t=>({id:t.id,title:(t.title||t.url).slice(0,90)}));
  }
  // An extension reload may resume the exact document. Only browser startup
  // can initiate a separate account-checked search across new tab IDs.
  const recovery=()=>typeof CallRestart==='undefined'?null:CallRestart;
  const local=chrome.storage.local,proofKey='callBindingProofV1';
  const live=async()=>(await ses.get('callBinding')).callBinding;
  const proof=async()=>(await local.get(proofKey))[proofKey];
  const granted=async()=>!chrome.permissions?.contains||chrome.permissions.contains({origins:[home+'/*']});
  const normal=async win=>!chrome.windows?.get||(await chrome.windows.get(win).catch(()=>null))?.type==='normal';
  const sameTab=(tab,t)=>valid(tab)&&tab.id===t.id&&tab.windowId===t.win;
  const hasIds=t=>Number.isSafeInteger(t?.id)&&t.id>0&&Number.isSafeInteger(t.win)&&t.win>0;
  const hasDoc=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(id);
  let changes=Promise.resolve();
  function serial(fn){
    const next=changes.then(fn);
    changes=next.catch(()=>{});
    return next;
  }
  async function detach(){
    await local.remove(proofKey);
    await ses.remove('callBinding');
    return null;
  }
  async function forget(){
    await recovery()?.forget();
    return detach();
  }
  async function documentId(t){
    // Chrome supplies documentId outside the injected world. Do not read any
    // page contents or leave markers on the site. Frozen tabs can stall injection.
    let timer;
    try{
      const result=await Promise.race([
        chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},
          func:()=>window===top&&location.origin==='https://pump.fun'}),
        new Promise(resolve=>{timer=setTimeout(()=>resolve([]),2000)})
      ]);
      const r=result[0];
      if(result.length!==1||r?.frameId!==0||r.result!==true||!hasDoc(r.documentId))return null;
      const current=await chrome.tabs.get(t.id);
      if(!sameTab(current,t)||current.discarded||current.frozen||!await granted())return null;
      return r.documentId;
    }catch{return null}finally{clearTimeout(timer)}
  }
  async function remember(t,doc){
    const id=doc||await documentId(t);
    if(id)await local.set({[proofKey]:{id:t.id,win:t.win,documentId:id}});
  }
  // Do not pass any account identifier to a content script or to the panel.
  // Bracket the account read with browser-provided top-level document IDs.
  async function identity(t,doc){
    const service=recovery();
    if(!service||!WtpAccess.open)return '';
    const before=doc||await documentId(t);
    if(!before)return '';
    const value=await service.read(t.id);
    return value&&await documentId(t)===before&&WtpAccess.open?value:'';
  }
  async function check(t,doc,{migrate=false,hydrate=false}={}){
    const service=recovery();
    if(!service)return true;
    const expected=await service.saved();
    if(!expected&&!migrate)return false;
    let actual=await identity(t,doc);
    // After a confirmed coin navigation Chrome may already report "complete"
    // while the signed-in header is still mounting. Retry reads, never a click.
    const until=Date.now()+3200;
    while(hydrate&&!actual&&Date.now()<until&&WtpAccess.open){
      await wait(260);
      if(!await service.enabled()||!await granted())return false;
      actual=await identity(t,doc);
    }
    if(!actual){
      await service.status('unverified');
      return false;
    }
    if(expected&&actual!==expected){
      await detach();await service.status('mismatch');return false;
    }
    if(migrate)await service.remember(actual,'ready');
    return true;
  }
  const bind=id=>serial(async()=>{
    const tab=await chrome.tabs.get(id);
    const t={id,win:tab?.windowId,binding:crypto.randomUUID()};
    if(!hasIds(t)||!sameTab(tab,t)||tab.discarded||tab.frozen||!await normal(t.win)||!await granted())fail('请重新选择 Pump 标签页');
    if(busy)fail('正在处理一条喊单，请稍后再绑定');
    const service=recovery();
    const doc=await documentId(t);
    if(service){
      const actual=await identity(t,doc);
      if(!doc||!actual)fail('请先在 Pump 登录并等待页面加载完成，再重新绑定');
      await detach();await service.remember(actual,'ready');
    }else await detach();
    await remember(t,doc);
    await ses.set({callBinding:t});
    return t;
  });
  async function resolveBinding(refresh=false){
    const session=await live();
    const t=session||await proof();
    if(!t)return null;
    if(!await granted())return forget();
    if(!hasIds(t)||(session?!t.binding:!hasDoc(t.documentId)))return detach();
    const tab=await chrome.tabs.get(t.id).catch(()=>null);
    if(!tab||tab.incognito||tab.windowId!==t.win||!await normal(t.win))return detach();
    if(tab.pendingUrl?.startsWith(home+'/')||tab.discarded||tab.frozen)return null;
    if(!sameTab(tab,t))return detach();
    if(globalThis.WtpAccess?.open===false&&!await WtpAccess.ok())return null;
    if(recovery()&&!await recovery().enabled())return null;
    if(session){
      // Only a live, explicitly bound tab may follow a new Pump document.
      if(refresh)await remember(t);
      if(!await check(t,null,{hydrate:!!busy&&refresh}))return null;
      await recovery()?.confirmed();
      return session;
    }
    const id=await documentId(t);
    if(!id)return null;
    if(id!==t.documentId)return detach();
    if(!await check(t,id,{migrate:true}))return null;
    const restored={id:t.id,win:t.win,binding:crypto.randomUUID()};
    await ses.set({callBinding:restored});
    return restored;
  }
  const unbind=()=>{recovery()?.cancel();return serial(forget)};
  const bound=()=>serial(()=>resolveBinding());
  const restore=()=>serial(()=>resolveBinding(true));
  const restartState=async()=>recovery()?.state()||{remembered:false,status:'none'};
  const verifyAccount=t=>serial(async()=>{
    const current=await live(),service=recovery();
    if(!current?.binding||current.binding!==t?.binding||current.id!==t.id||current.win!==t.win)return false;
    if(!service)return true;
    const token=service.version();
    if(!WtpAccess.open||!await service.enabled()||!await granted())return false;
    const tab=await chrome.tabs.get(t.id).catch(()=>null);
    if(!sameTab(tab,t)||!await normal(t.win)||!await check(t))return false;
    return WtpAccess.open&&await service.enabled()&&await granted()&&service.version()===token;
  });
  const restart=()=>serial(async()=>{
    const service=recovery();
    if(!service||busy||await live())return null;
    const candidate=await service.find();
    if(!candidate)return null;
    const {id,win,token}=candidate;
    const t={id,win,binding:crypto.randomUUID()};
    if(!hasIds(t)||!await normal(win))return null;
    const doc=await documentId(t);
    if(!doc||!await check(t,doc)||!await service.unique(t,token))return null;
    if(await documentId(t)!==doc||!await service.unique(t,token))return null;
    await service.remember(await service.saved(),'restored');
    await remember(t,doc);await ses.set({callBinding:t});
    return t;
  });
  const invalidate=id=>serial(async()=>{
    if((await live()||await proof())?.id===id)await detach();
  });
  chrome.tabs.onRemoved.addListener(invalidate);
  chrome.tabs.onDetached?.addListener(invalidate);
  chrome.tabs.onReplaced?.addListener((added,removed)=>invalidate(removed));
  chrome.permissions?.onRemoved?.addListener(p=>{
    if(p.origins?.includes(home+'/*'))return unbind();
  });
  chrome.tabs.onUpdated?.addListener((id,change,tab)=>{
    if(!change.url&&change.status!=='complete')return;
    if(!(change.url||tab.url)?.startsWith(home+'/'))return invalidate(id);
    if(change.status==='complete')return serial(async()=>{
      if((await live())?.id===id&&!busy)await resolveBinding(true);
    });
  });
  // Serialized into the isolated world. Every check must succeed before a single submit.
  async function pumpPage(job){
    const {ca,symbol,note,picture,nonce,networkInfo:net}=job;
    if(!net?.keys?.length||!net?.logos?.length)return {error:'不支持或未指定喊单网络'};
    const sameChain=v=>typeof v==='string'&&net.keys.includes(v.trim().toLowerCase());
    const closed='[role=dialog][data-closed][data-ending-style],[role=dialog][data-state=closed]';
    const visible=x=>x.isConnected&&!x.closest(closed)&&x.getClientRects().length>0&&getComputedStyle(x).visibility!=='hidden';
    const find=(css,parent=document)=>[...parent.querySelectorAll(css)].filter(visible);
    const only=a=>a.length===1?a[0]:null;
    const active=b=>!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&!b.closest('[inert],[aria-disabled=true],[disabled]')&&getComputedStyle(b).pointerEvents!=='none';
    const label=b=>(b.getAttribute('aria-label')||b.textContent||'').trim();
    const coinMarkers='[data-mint],[data-coin-address],img[alt],a[href]';
    const addresses=x=>[x.dataset.mint,x.dataset.coinAddress,
      x.alt?.match(/^(?:Coin image for |代币图标\s*[:：]?\s*)(0x[\da-f]{40})$/i)?.[1],
      net.explorer&&x.origin===net.explorer?x.pathname.match(/^\/(?:address|token)\/(0x[\da-f]{40})\/?$/i)?.[1]:null];
    const matches=root=>find(coinMarkers,root).some(x=>addresses(x).some(s=>s?.toLowerCase()===ca));
    if(window!==top||location.origin!=='https://pump.fun')return {error:'请选择 Pump 官网主页面'};
    const clean=x=>(x||'').replace(/[\u200b-\u200d\ufeff]/g,'').replace(/\s+/g,' ').trim();
    const visibleControl=x=>visible(x)&&!x.closest('[hidden],[inert],[aria-hidden=true]')&&getComputedStyle(x).display!=='none';
    const dirty=()=>find('[role=dialog],dialog[open],textarea,[contenteditable=true]').some(x=>x.matches('dialog,[role=dialog]')||clean(x.value||x.innerText));
    const login=()=>find('button,a,[role=button]').some(x=>/^(登录|登入|登錄|log in|login|sign in|登录或注册|log in or sign up)$/i.test(clean(label(x)))&&!x.closest('article,[role=row]'));
    const tradeNote='[data-testid=coin-trade-note],[data-testid=coin-trade-note-chip]';
    // The trade-note minimum can coexist with a separate, enabled position CTA.
    let independent=false;
    const gated=()=>{

      const pattern=/(?:购买|买入|購買|買入|\bbuy\b).{0,56}(?:call\s*out|喊单)/i;
      const hit=[...document.querySelectorAll('button,[role=button],[data-testid*="callout" i],div,span,p')].find(b=>{
        if(b.childElementCount>4||independent&&b.closest(tradeNote)&&!b.closest('[role=dialog],dialog'))return false;
        if(b.querySelector('button,[role=button]')||b.closest('[data-wtp-notice]'))return false;
        const t=(b.getAttribute('aria-label')||'')+' '+(b.textContent||'');
        return t.length<120&&pattern.test(clean(t))&&/(?:添加|新增|发布|發佈|add|post|create)/i.test(t)&&!b.closest('article,table,[role=row]')&&visibleControl(b);
      });
      if(!hit)return '';
      const amount=clean(hit.textContent+' '+label(hit)).match(/\$\s*[0-9]+(?:\.[0-9]+)?\s*\+?/);
      const where=hit.closest(tradeNote)&&!hit.closest('[role=dialog],dialog')?'未等到独立喊单入口。买入区显示购买条件':'Pump 显示喊单条件';
      return where+(amount?'（页面显示 '+amount[0]+'）':'')+'。已停止，未购买、未发布。';
    };
    const identity=()=>{
      const u=new URL(location.href),chain=u.searchParams.getAll('chain');
      if(u.origin!=='https://pump.fun'||u.pathname.toLowerCase().replace(/\/$/,'')!=='/coin/'+ca||login()||
        chain.length>1||chain.length===1&&!sameChain(chain[0]))return false;
      const links=[...document.links].filter(a=>net.explorers.includes(a.origin)&&
        ['/address/'+ca,'/token/'+ca].includes(a.pathname.toLowerCase().replace(/\/$/,''))&&!a.closest('article,[role=row]'));
      if(links.some(a=>a.origin!==net.explorer))return false;
      return links.length>0||chain.length===1&&matches(document);
    };
    const until=async(test,ms=4000)=>{
      const end=Date.now()+ms;
      do{const value=test();if(value)return value;await new Promise(r=>setTimeout(r,120))}while(Date.now()<end);
      return null;
    };
    const stop=msg=>({kind:'review',msg});
    if(job.mode){
      if(/^\/(settings|account|wallet|login|auth|deposit|withdraw)(\/|$)/i.test(location.pathname))
        return {error:'请使用普通币页、首页或自己的个人主页'};
      if(job.resume&&identity()&&only(find('[data-testid=update-callout-dialog]')))return {clear:true,resume:true};
      if(dirty())return {error:'Pump 正在编辑或已有弹窗，请先处理'};
      if(login())return {error:'请先在已绑定的 Pump 标签页登录'};
      return {clear:true,ended:!!document.querySelector('[data-testid=create-callout-dialog][data-closed],[data-testid=update-callout-dialog][data-closed]')};
    }
    // The source was activated by the user. Pump stays in its existing tab.
    const available=()=>job.background?document.hidden:job.otherWindow?!document.hidden:document.hasFocus();
    const modal=()=>find('[role=dialog],dialog[open],[data-testid=create-callout-dialog],[data-testid=update-callout-dialog]');
    const norm=s=>clean(s).toLowerCase().replace(/\s/g,'');
    const controls=()=>find('button,[role=button],[role=tab]').filter(x=>!/(?:buy|sell|购买|卖出|买入|交易|下单)/i.test(x.textContent)&&active(x)&&!x.closest('article,table,[role=row],form[action]'));
    // The trade note belongs to an order. Only use standalone Callout controls.
    const trigger='[data-testid="create-callout-upsell-trigger"]';
    const trading='[data-testid="coin-trade-note"],[data-testid="coin-trade-note-chip"],[data-testid^="coin-trade-"],form';
    const isCreate=b=>!b.closest(trading)&&visibleControl(b)&&
      !b.matches('[role=tab]')&&!/(buy|sell|购买|买入|交易|下单|卖出)/i.test(label(b))&&
      /^(?:(?:add|post|create)(?:your|a)?callout|(?:添加|新增|发布|发起)(?:你的|您的|我的)?(?:喊单|callout))$/.test(norm(b.textContent||label(b)));
    const official=()=>find('button'+trigger).filter(b=>active(b)&&!b.closest('article,table,[role=row]')&&isCreate(b));
    const standalone=()=>controls().filter(isCreate);
    const inPanel=b=>!!b.closest('[role=tabpanel]');
    const selectEntry=(panelOnly=false)=>{
      const explicit=official();
      const pool=explicit.length?explicit:standalone();
      const panel=pool.filter(inPanel);
      if(panel.length||panelOnly)return only(panel);
      return only(pool);
    };
    // An order note is only a hint. Submit updates exclusively in the independent dialog.
    const updateSelector='button[data-testid="callout-action-update"]';
    const updateHint=()=>job.updateOnly||find(updateSelector).length>0||
      find('[data-testid=coin-trade-note-chip]').some(b=>/^(?:添加(?:一个)?更新|新增更新|add(?:an)?update)$/i.test(norm(label(b))));
    const updateEntry=()=>{
      const entries=find(updateSelector).filter(b=>visibleControl(b)&&active(b)&&!b.closest(trading)&&
      /^(?:更新喊单|更新你的喊单|更新您的喊单|update(?:your)?callout|add(?:an)?update)$/i.test(norm(b.textContent||label(b))));
      const own=entries.filter(b=>b.closest('[data-testid=coin-callouts-viewer-callout]'));
      if(own.length)return only(own);
      return only(entries.filter(b=>b.closest('[data-testid=pnl-viewer-callout]')))||only(entries);
    };
    if(!await until(identity,8500))return stop(login()?'请先登录 Pump，尚未发布':'未能确认所选网络和合约，尚未发布');
    let updating=!!job.resume||!!updateHint();
    if(job.resume){
      if(!available()||!only(find('[data-testid=update-callout-dialog]')))return stop('更新弹窗已变化，未提交');
      independent=true;
    }else{
      if(dirty())return stop('页面有弹窗或草稿，未覆盖原稿');
      const tabs=()=>{
        const list=controls().filter(x=>!x.closest(trading)&&/^(callouts?|喊单)(?:\(?\d+\)?)?$/.test(norm(label(x))));
        return only(list.filter(x=>x.matches('[role=tab]')))||only(list);
      };
      let checkedTab=false,preferPanelUntil=0;
      const entry=()=>{
        if(updateHint())updating=true;
        return updating?updateEntry():selectEntry();
      };
      // On a first buy, balances and the position action often arrive after the chart.
      // Keep observing the same page, never retry a click on a submit control.
      await until(()=>{
        if(login()||dirty()||!available())return true;
        const candidate=entry();
        if(updating&&candidate)return true;
        if(candidate&&(inPanel(candidate)||candidate.matches(trigger)&&find(tradeNote).some(x=>/(?:购买|买入|購買|買入|\bbuy\b)/i.test(label(x)))))return true;
        if(!checkedTab){
          const tab=tabs();
          if(tab&&identity()){
            checkedTab=true;
            if(tab.getAttribute('aria-selected')!=='true'){
              preferPanelUntil=Date.now()+1800;tab.click();return false;
            }
          }
        }
        return !!candidate&&Date.now()>=preferPanelUntil;
      },14000);
      if(login())return stop('请先登录 Pump，尚未发布');
      if(!identity()||dirty())return stop('币页、弹窗或草稿有变化，尚未发布');
      if(!available())return stop('Pump 标签页状态变化，尚未发布');
      const open=entry();
      if(updating&&!open)return stop('此币已有喊单，未找到唯一可用的「更新喊单」按钮。不会改发首条或使用买入附言');
      if(!open)return stop(gated()||(standalone().length?'有多个喊单入口，未能确定当前面板，尚未发布':'尚未看到可用的 Add your callout。请核对持仓是否已同步，未提交'));
      independent=open.matches(updating?updateSelector:'button'+trigger);
      const blocked=gated();
      if(blocked)return stop(blocked);
      open.click();
    }
    const dialogSelector=updating?'[data-testid=update-callout-dialog]':'[data-testid=create-callout-dialog]';
    const fields=updating?'[data-testid=update-callout-dialog] textarea':'textarea#callout-note,[data-testid=create-callout-dialog] textarea,textarea[data-testid=callout-note]';
    const box=await until(()=>only(find(fields)));
    const dialog=box?.closest(dialogSelector)||(!updating&&box?.closest('[role=dialog],dialog'));
    if(!dialog||dialog.closest(trading)||(!updating&&box.closest('[data-testid=update-callout-dialog]')))
      return stop(gated()||(updating?'未找到独立的更新输入框，未提交':'未找到独立喊单输入框，尚未发布'));
    if(gated())return stop(gated());
    const consistent=()=>[...dialog.querySelectorAll(coinMarkers)].every(x=>
      addresses(x).every(a=>!/^0x[a-f0-9]{40}$/i.test(a)||a.toLowerCase()===ca));
    const network=()=>{
      const markers=find('img[alt],[data-chain]',dialog);
      if(dialog.hasAttribute('data-chain'))markers.push(dialog);
      let found=false;
      for(const el of markers){
        if(el.hasAttribute('data-chain')){
          if(!sameChain(el.dataset.chain))return false;
          found=true;
        }
        if(el.localName!=='img')continue;
        const alt=norm(el.alt);
        const path=el.getAttribute('src')?.match(/(?:^|\/)chains\/([\w-]+)\.(?:png|svg|webp)(?:[?#]|$)/i)?.[1];
        if(path){
          if(!sameChain(path))return false;
          found=true;
        }
        // Pump renders, for example, "BNB Chain chain logo" and "X Layer chain logo".
        // A token avatar with alt="Base" is not proof that the network is Base.
        if(!/(?:logo|图标|鏈標誌|链标志)$/.test(alt))continue;
        const name=alt.replace(/(?:logo|图标|鏈標誌|链标志)$/,'');
        const withoutChain=name.replace(/(?:chain|链|鏈)$/,'');
        if(net.logos.includes(name)||net.logos.includes(withoutChain))found=true;
        else if(name!==withoutChain||net.known.includes(name))return false;
      }
      return found;
    };
    const media=updating?'update-callout':'create-callout';
    const attachment='[data-testid="'+media+'-attachment"]';
    const gallery='[data-testid="'+media+'-images"]';
    const still='[data-testid="'+media+'-images-still"]';
    const preview=()=>[...new Set([...dialog.querySelectorAll(
      'img'+attachment+','+attachment+' img,'+gallery+' img,'+still+' img'
    )])];
    const hasMedia=()=>!!dialog.querySelector(attachment+','+still+',[data-testid="'+media+'-images-still-remove"],[data-testid="'+media+'-attachment-remove"]')||preview().length>0;
    const safe=()=>dialog.contains(box)&&(!updating||dialog.matches(dialogSelector))&&consistent()&&visible(dialog)&&visible(box)&&identity()&&matches(dialog)&&network()&&
      !dialog.querySelector('[aria-invalid=true],[data-testid=create-callout-attachment-error],[data-testid=update-callout-attachment-error],audio,video,[data-testid*="poll-option"]')&&
      !modal().some(x=>!x.contains(box));
    const pic=()=>only(preview());
    if(!await until(safe,2600))return stop('无法核实喊单弹窗中的网络和合约，未填写或发布');
    if(!available()||gated())return stop(gated()||'Pump 标签页状态变化，未填写或发布');
    let imageSrc='';
    if(job.resume){
      const mismatch=()=>stop('Pump 草稿与本次预览不一致或无法核实，未覆盖。请先核对 Pump 的文字和配图');
      if(box.value!==note||box.disabled||box.readOnly||!picture&&hasMedia()||box.maxLength>0&&note.length>box.maxLength)return mismatch();
      if(picture){
        const image=pic();
        if(!image?.complete||!image.naturalWidth||!image.src.startsWith('blob:https://pump.fun/'))return mismatch();
        imageSrc=image.src;
        try{
          const blob=await (await fetch(imageSrc,{credentials:'omit'})).blob();
          const expected=atob(picture.split(',')[1]);
          if(!blob.size||blob.size!==expected.length)return mismatch();
          const bytes=new Uint8Array(await blob.arrayBuffer());
          if(!bytes.every((b,i)=>expected.charCodeAt(i)===b))return mismatch();
        }catch{return mismatch()}
      }
    }else{
      if(box.value||box.disabled||box.readOnly||hasMedia()||
        dialog.querySelector('[data-testid=create-callout-attachment-remove],[data-testid=update-callout-attachment-remove]')||box.maxLength>0&&note.length>box.maxLength)
        return stop('表单未核实、已有内容或超出长度，未填写');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(box,note);
      box.dispatchEvent(new Event('input',{bubbles:true}));box.dispatchEvent(new Event('change',{bubbles:true}));
      if(picture){
        const input=only([...dialog.querySelectorAll('input[type=file][data-testid=create-callout-attach-input],input[type=file][data-testid=update-callout-attach-input],input[type=file][accept*="image"]')]);
        if(!input||input.disabled||input.closest('[inert],[aria-disabled=true]')||!safe()||box.value!==note)return stop('无法安全附图，已保留文字供核对');
        const transfer=new DataTransfer();
        transfer.items.add(new File([Uint8Array.from(atob(picture.split(',')[1]),x=>x.charCodeAt(0))],'icon.png',{type:'image/png'}));
        input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
        if(!await until(()=>{const p=pic();return p?.complete&&p.naturalWidth&&p.src},7500))return stop('未确认唯一的图片预览，已保留草稿。请到 Pump 核对');
        imageSrc=pic().src;
      }
    }
    const submit=()=>{
      if(updating){
        const b=only(find('button[data-testid=update-callout-submit]',dialog));
        const ok=t=>/^(?:更新喊单|更新你的喊单|更新您的喊单|updatecallout|updateyourcallout|postupdate|发布更新|更新|update)$/.test(norm(t));
        return b&&active(b)&&ok(b.textContent||label(b))&&ok(label(b))?b:null;
      }
      const ticker='$'+norm(symbol).replace(/^\$/,'');
      const verbs=['call','callout','postcallout','createcallout','addcallout','喊单','发布喊单','发起喊单','添加喊单','发布callout','发布','post'];
      const exact=t=>verbs.some(k=>t===k||t===k+ticker);
      return only(find('button,[role=button]',dialog).filter(b=>{
        const text=norm(b.textContent),aria=norm(b.getAttribute('aria-label'));
        return active(b)&&exact(text||aria)&&(!aria.includes('$')||exact(aria))&&
          !/(?:buy|sell|trade|购买|买入|卖出|交易|下单)/i.test(aria.replace(ticker,''));
      }));
    };
    const same=()=>safe()&&!gated()&&box.value===note&&available()&&
      (picture?!!imageSrc&&pic()?.src===imageSrc&&pic().complete&&pic().naturalWidth>0:!hasMedia());
    const button=await until(submit,6500);
    if(!button)return stop('已填写，未找到唯一可用的喊单提交按钮。请在 Pump 核对草稿');
    if(!same())return stop(gated()||'页面焦点或草稿已变化，尚未发布');
    const successId=updating?'[data-testid=callout-updated-toast],[data-testid=callout-update-created-toast],[data-testid=update-callout-success-toast]':'[data-testid=callout-created-toast]';
    const toast=successId+',[role=status],[data-sonner-toast],[role=alert]';
    const successText=updating?/^(?:喊单已更新|更新喊单成功|喊单更新成功|更新已发布|calloutupdated|updateposted|calloutupdateposted)[!！。.]?$/i:
      /^(?:喊单已发布|发布喊单成功|喊单发布成功|喊单成功|calloutcreated|calloutposted|calloutpublished)[!！。.]?$/i;
    const prior=new Map(find(toast).map(x=>[x,x.textContent]));
    const appeared=()=>find(toast).some(x=>prior.get(x)!==x.textContent&&!x.closest('[data-wtp-notice]')&&
      (x.matches(successId)||successText.test(norm(x.textContent))));
    const inOwnPost=()=>find('[data-testid=coin-callouts-viewer-callout],[data-testid=pnl-viewer-callout]').some(card=>
      [...card.querySelectorAll('p,span,div')].some(x=>!x.closest('button,[role=dialog],a')&&visible(x)&&clean(x.textContent)===clean(note)));
    const seen=inOwnPost();
    if(job.resume&&seen)return stop('本人喊单里已有相同文字，请先核对，未重复发布');
    const errors='[role=alert],[role=status],[data-sonner-toast],[data-testid*="error"]';
    const oldErrors=new Map(find(errors).map(x=>[x,x.textContent]));
    const reply=await chrome.runtime.sendMessage({callModule:1,op:'commit',nonce,updating});
    // React may replace the button while the preview is being rendered.
    const current=submit();
    if(!reply?.ok||!same()||!current)return stop('提交前状态变化，请手动核对');
    // Observe only new Pump Callout responses. A status alone cannot confirm a post.
    const start=performance.now();
    const limited=()=>{
      if(find(errors).some(x=>!x.closest('[data-wtp-notice]')&&oldErrors.get(x)!==x.textContent&&
        /too many requests|rate.?limit|过于频繁|请求频繁|操作频繁|请勿频繁|頻率過高|too frequently/i.test(x.textContent)))return true;
      try{
        return performance.getEntriesByType('resource').some(e=>{
          if(e.startTime<start||e.responseStatus!==429||!['fetch','xmlhttprequest'].includes(e.initiatorType))return false;
          const u=new URL(e.name);
          return u.protocol==='https:'&&(u.hostname==='pump.fun'||u.hostname.endsWith('.pump.fun'))&&/callout/i.test(u.pathname);
        });
      }catch{return false}
    };
    current.click();
    let throttled=false;
    const ok=await until(()=>{
      if(appeared()||!seen&&!visible(dialog)&&identity()&&inOwnPost())return 'posted';
      throttled=throttled||limited();
      if(throttled&&visible(dialog)&&performance.now()-start>1200)return 'limited';
    },10500);
    if(ok==='posted')return {kind:'posted',msg:updating?'喊单已更新':'喊单已发布'};
    return {kind:'unknown',msg:throttled?'Pump 喊单请求受限，请稍后核对是否发布。草稿已保留，不会自动重发':'尚未收到发布确认，请先在 Pump 核对，不会自动重发'};
  }
  function notice(ca,msg,kind,prefix){
    if(window!==top||location.origin!=='https://pump.fun'||location.pathname.toLowerCase().replace(/\/$/,'')!=='/coin/'+ca)return false;
    globalThis.__wtpCalloutNotice?.remove();
    const status=document.createElement('aside');
    status.setAttribute('data-wtp-notice','');
    status.setAttribute('role','status');
    status.style.cssText='position:fixed;z-index:2147483647;top:16px;left:50%;transform:translateX(-50%);max-width:min(90vw,520px);padding:12px 16px;border-radius:12px;background:#12211e;color:#fff;box-shadow:0 4px 20px #0006;font:500 14px/1.6 system-ui;pointer-events:none';
    status.style.border='1px solid '+(['posted','progress'].includes(kind)?'#66dea7':'#e2a95b');
    status.textContent=prefix+' · '+msg;
    document.body.append(status);globalThis.__wtpCalloutNotice=status;
    setTimeout(()=>status.remove(),kind==='posted'?5500:15000);
    return true;
  }
  let busy=null;
  async function commit(m,s){
    const run=busy;
    if(!run||run.used||s.tab?.id!==run.id||run.nonce!==m.nonce||Date.now()>run.until)fail('提交已失效');
    run.used=true;run.mark.updating=!!m.updating;
    const t=await bound(),c=await chrome.storage.local.get(['callCfg','enabled']);
    if(!t||!await verifyAccount(t))fail('Pump 账号已变化或无法核实，未提交');
    const target=await chrome.tabs.get(run.id),origin=await chrome.tabs.get(run.sourceId);
    if(t?.id!==run.id||target.active!==run.targetActive||!origin.active||target.windowId!==run.win||t.binding!==run.binding||c.callCfg?.on===false||c.callCfg?.wallet!==run.wallet||c.enabled===false)fail('配置已变化');
    await ses.set({[run.slot]:{...run.mark,kind:'unknown',msg:'已进入提交阶段，请先核对 Pump 主页'}});return {};
  }
  const scope=async()=>recovery()?.scope()||'';
  const slot=(wallet,ca,chain,desk)=>'callResult.'+CallNet.storageKey(wallet,ca,chain)+(desk?'.'+desk:'');
  const names=chain=>[...new Set([...CallNet.aliases(chain),CallNet.label(chain)]
    .filter(x=>/^[a-z]/i.test(x)&&!x.includes(':')).map(x=>x.toLowerCase().replace(/\s/g,'')))];
  function networkInfo(chain){
    const explorers={bsc:'bscscan.com',eth:'etherscan.io',base:'basescan.org',polygon:'polygonscan.com',
      arbitrum:'arbiscan.io',optimism:'optimistic.etherscan.io',avalanche:'snowtrace.io',sonic:'sonicscan.org',
      mantle:'mantlescan.xyz',unichain:'uniscan.xyz',berachain:'berascan.com',plasma:'plasmascan.to'};
    return {keys:CallNet.aliases(chain),logos:names(chain),
      known:[...CallNet.chains.flatMap(names),'solana','sol','starknet','near','sui','tron','ton','celo','stable'],
      explorers:Object.values(explorers).map(host=>'https://'+host),
      explorer:explorers[chain]?'https://'+explorers[chain]:''};
  }
  const fingerprint=async note=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(note.trim())))).join('.');
  async function reopenDraft(m){return resolve(m,false)}
  async function acknowledge(m){return resolve(m,true)}
  async function resolve(m,posted){
    if(busy)fail('请等本次提交结束再核对');
    const key=slot(m.wallet,m.ca,m.chain,m.desk),r=(await ses.get(key))[key];
    if(!r||r.kind!=='unknown'||(r.revision||'legacy')!==m.revision||busy)fail('发布记录已变化，请重新打开');
    const next={...r,kind:posted?'posted':r.updating?'retryUpdate':'retry',revision:crypto.randomUUID(),
      msg:posted?'已手动确认上条发布。请输入新的更新内容':'已恢复编辑，尚未发送。请稍后重新预览并确认'};
    await ses.set({[key]:next});return next;
  }
  async function send(m,sender){
    const t=await bound();
    if(!t||t.id!==m.tabId||t.binding!==m.binding||(m.desk||'')!==await scope())fail('Pump 绑定已变化，请重新绑定');
    if(busy)fail('正在处理另一条喊单');
    if(!sender?.tab?.id||t.id===sender.tab.id)fail('请从 GMGN 或喊单面板发起');
    const url=CallNet.url(m.chain,m.ca);
    if(!url)fail('不支持或未指定喊单网络');
    const net=networkInfo(m.chain);
    const run={...t,sourceId:sender.tab.id,wallet:m.wallet,nonce:crypto.randomUUID(),slot:slot(m.wallet,m.ca,m.chain,m.desk),until:Date.now()+75000};
    busy=run;
    const show=r=>inject(t.id,notice,[m.ca,globalThis.WtpLang?.text(r.msg)??r.msg,r.kind,globalThis.WtpLang?.text('快捷喊单')??'快捷喊单']).catch(()=>null);
    const finish=async r=>{if(r.kind!=='posted')await show(r);return r};
    try{
      const prev=(await ses.get(run.slot))[run.slot];
      if(prev?.kind==='unknown')return prev;
      if((prev?(prev.revision||'legacy'):'')!==(m.after||''))return {kind:'review',msg:'已有新的提交记录，请重新打开面板核对'};
      run.mark={revision:crypto.randomUUID(),signature:await fingerprint(m.note)};
      const retry=['retryUpdate','retry'].includes(prev?.kind);
      const check={mode:'check',networkInfo:net,ca:m.ca,resume:retry&&prev.signature===run.mark.signature};
      if(!retry&&prev&&prev.signature===run.mark.signature)return {kind:'review',msg:'与上次发布内容相同，请输入新的更新内容'};
      const source=await chrome.tabs.get(t.id);
      const info=await inject(t.id,pumpPage,[check]);
      if(!info.clear)return {kind:'review',msg:info.error||'请检查绑定的 Pump 标签页'};
      if(!await verifyAccount(t))return {kind:'review',msg:'Pump 账号已变化或无法核实，未提交'};
      const tab=await chrome.tabs.get(t.id);
      if(!valid(tab)||tab.windowId!==t.win||source.url!==tab.url)return {kind:'review',msg:'标签页已变更'};
      const prior=await inject(t.id,pumpPage,[check]);
      if(!prior.clear)return {kind:'review',msg:prior.error||'标签页或草稿有变化，已停止'};
      if(!!prior.resume!==!!info.resume)return {kind:'review',msg:'Pump 草稿已变化，请重新核对'};
      if(!prior.resume&&tab.url!==url)await chrome.tabs.update(t.id,{url});
      else if(!prior.resume&&!tab.active&&prior.ended)await chrome.tabs.reload(t.id);
      const end=Date.now()+15000;
      while(Date.now()<end){
        const cur=await chrome.tabs.get(t.id);
        if(valid(cur)&&cur.status==='complete'&&new URL(cur.url).pathname.toLowerCase().replace(/\/$/,'')==='/coin/'+m.ca){
          if(cur.windowId!==t.win||!(await chrome.tabs.get(run.sourceId)).active)return {kind:'review',msg:'标签页已切换，未提交'};
          const route=new URL(cur.url).searchParams.getAll('chain');
          if(route.length>1||route.length===1&&CallNet.normalize(route[0])!==m.chain)
            return {kind:'review',msg:'未能确认所选网络和合约，尚未发布'};
          if((await restore())?.binding!==run.binding)return {kind:'review',msg:'Pump 绑定已变化，请重新绑定'};
          run.targetActive=cur.active;
          const result=await inject(t.id,pumpPage,[{networkInfo:net,ca:m.ca,symbol:m.symbol,note:m.note,picture:m.picture,nonce:run.nonce,background:!cur.active,otherWindow:!!sender.tab.windowId&&sender.tab.windowId!==t.win,resume:!!prior.resume,updateOnly:prev?.kind==='posted'||prev?.kind==='retryUpdate'}]);
          if(run.used){
            if(result.kind==='review'){
              if(prev)await ses.set({[run.slot]:prev});else await ses.remove(run.slot);
            }else{
              Object.assign(result,run.mark);await ses.set({[run.slot]:result});
            }
          }
          return await finish(result);
        }
        await wait(180);
      }
      return await finish({kind:'review',msg:'币页未加载完成，已保留草稿'});
    }catch{
      return await finish(run.used?{...run.mark,kind:'unknown',msg:'提交时连接中断，请核对 Pump 主页'}:{kind:'review',msg:'无法连接 Pump，请检查标签页及站点授权'});
    }finally{busy=null}
  }
  return {candidates,bind,bound,restore,unbind,send,commit,slot,acknowledge,reopenDraft,fingerprint,verifyAccount,restart,restartState,scope};
})();
