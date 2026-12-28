'use strict'
// Only the attachment folds. The author's words, reply and verification badge
// remain in the parent message. No open state is written to chat history.
const chatAttachments=(()=>{
  // Store only explicit folds for this room session, never a preference on
  // the message itself. Pagination and chat redraws preserve the user's choice.
  const folded=new Set()
  function render(m,isCall){
    const {wallet:w,k,id}=m
    if(!w&&!(k&&(m.share||isCall)))return ''
    const expanded=!folded.has(id)
    const type=w?'钱包':isCall?'实盘 Call':'代币'
    const skin=w?' marketSkin '+w.chain.toLowerCase():cardSkin(k)
    const content=w?walletShare.card(w,id,k):quoteCard(k)
    const row=w?walletShare.folded(w):
      logoSz(k,18)+tokenPair(k)+'<span class="foldStat">'+capMarkup(k)+'</span>'
    const label=type+'卡片'
    const action=expanded?'收起':'展开'
    // Reuse the expanded card's destination, including when a wallet mentions a token.
    const jump=B(w?'wsOpen:'+id:'token:'+k,I('ArrowUpRight',16),'attachJump',
      w?'打开 GMGN 钱包页 · '+esc(walletShare.label(w)):'打开 GMGN 代币页 · '+esc(pairText(k)+' · '+short(k)))
    return '<section class="chatAttachment'+skin+'" data-id="'+id+'">'+
      '<button type="button" class="attachToggle" aria-controls="attach-'+id+'" aria-expanded="'+expanded+'" aria-label="'+action+label+'" title="'+action+'" data-label="'+label+'">'+
      '<span class="foldLine">'+row+'</span>'+I('ChevronDown',14)+'</button>'+jump+
      '<div class="attachBody" id="attach-'+id+'"'+(expanded?'':' hidden')+'>'+content+'</div></section>'
  }
  document.addEventListener('click',e=>{
    // Only the header background and its empty spacer share the arrow action.
    // A name, badge, link, price or copy control remains an independent target.
    const gap=e.target.matches('.quoteHead,.wsHead,.wsHead > .grow:empty')
    const button=gap?e.target.closest('.chatAttachment')?.querySelector('.attachToggle[aria-expanded=true]'):e.target.closest('.attachToggle')
    if(!button)return
    const box=button.closest('.chatAttachment'),id=Number(box.dataset.id)
    const body=box.querySelector('.attachBody'),expand=body.hidden
    if(expand)folded.delete(id)
    else folded.add(id)
    button.setAttribute('aria-expanded',String(expand))
    button.title=expand?'收起':'展开'
    button.setAttribute('aria-label',button.title+button.dataset.label)
    body.hidden=!expand
    if(!expand)return
    const sc=box.closest('#stream')
    if(!sc)return
    const r=box.getBoundingClientRect(),frame=sc.getBoundingClientRect()
    if(r.bottom>frame.bottom&&r.top>frame.top)
      sc.scrollTop+=Math.min(r.top-frame.top,r.bottom-frame.bottom+3)
  })
  return {render,reset:()=>folded.clear()}
})()
