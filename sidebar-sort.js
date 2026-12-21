// 拖动期间只更新 transform，跨过相邻卡片时才改变布局。仅在释放时保存。
const WtpSort=(()=>{
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  function attach(root,{items,key,save}){
    let d=null,frame=0,blocked=false;
    const visible=()=>items().filter(n=>!n.hidden).sort((a,b)=>a.offsetTop-b.offsetTop);
    const localY=n=>n.offsetTop;
    function animate(node,dy){
      if(reduce.matches||!dy)return;
      node.animate([{transform:'translate3d(0,'+dy+'px,0)'},{transform:'translate3d(0,0,0)'}],
        {duration:175,easing:'cubic-bezier(.2,.8,.3,1)'});
    }
    function place(next){
      const offsets=new Map();
      for(const n of next)if(n!==d.node&&!n.hidden)offsets.set(n,n.getBoundingClientRect().top);
      next.forEach((n,i)=>n.style.order=i);
      d.order=next;
      for(const n of offsets.keys())n.getAnimations().forEach(a=>{if(a.effect?.getKeyframes().some(f=>f.transform))a.cancel()});
      const delta=Array.from(offsets,([n,y])=>[n,y-n.getBoundingClientRect().top]);
      for(const [n,dy] of delta)animate(n,dy);
    }
    function paint(){
      const {node,y}=d;
      const top=root.getBoundingClientRect().top;
      const anchor=y-top-d.offset;
      const list=d.order.filter(n=>!n.hidden);
      const i=list.indexOf(node);
      const above=list[i-1],below=list[i+1];
      let to=null,forward=false;
      // 比较被拖动卡片的上下边缘与相邻卡片的中线，避免不同高度造成抖动。
      if(above&&anchor<localY(above)+above.offsetHeight/2-3)to=above;
      else if(below&&anchor+node.offsetHeight>localY(below)+below.offsetHeight/2+3){to=below;forward=true}
      if(to){
        const next=d.order.filter(n=>n!==node);
        next.splice(next.indexOf(to)+Number(forward),0,node);
        place(next);d.dirty=true;
      }
      node.style.transform='translate3d(0,'+(anchor-localY(node))+'px,0)';
    }
    function step(){
      if(!d)return;
      if(!d.node.isConnected){finish(true);return}
      if(d.on){
        const dy=d.y<42?-Math.min(15,(42-d.y)*.35):d.y>innerHeight-42?Math.min(15,(d.y-innerHeight+42)*.35):0;
        if(dy&&root.id!=="routes")(root.closest("#viewport")||window).scrollBy(0,dy);
        if(dy||d.dirty){d.dirty=false;paint()}
      }
      frame=requestAnimationFrame(step);
    }
    function finish(cancel){
      if(!d)return;
      cancelAnimationFrame(frame);
      const {node,on,original}=d;
      if(on){
        const top=node.getBoundingClientRect().top;
        if(cancel)place(original);
        else for(let i=0;i<original.length;i++){
          const previous=d.order.map(key).join();
          paint();if(previous===d.order.map(key).join())break;
        }
        node.style.transform='';node.classList.remove('moving');
        document.body.classList.remove('sorting');
        animate(node,top-node.getBoundingClientRect().top);
        blocked=true;setTimeout(()=>{blocked=false},0);
        if(!cancel)save(d.order.map(key));
      }
      d=null;
    }
    root.addEventListener('click',e=>{if(blocked){e.stopImmediatePropagation();e.preventDefault()}},true);
    root.addEventListener('pointerdown',e=>{
      const grip=e.target.closest('[data-grip]');
      if(d||!grip||grip.closest('[data-sort-root]')!==root||e.button!==0||e.target.closest('input,select,textarea,a,label,button:not([data-grip])'))return;
      const node=grip.closest('[data-sort-item]');
      if(!node)return;
      const order=items().sort((a,b)=>(+a.style.order||0)-(+b.style.order||0));
      d={node,order,original:order.slice(),pointer:e.pointerId,start:e.clientY,y:e.clientY,offset:e.clientY-node.getBoundingClientRect().top};
      grip.setPointerCapture(e.pointerId);frame=requestAnimationFrame(step);
    });
    root.addEventListener('pointermove',e=>{
      if(!d||d.pointer!==e.pointerId)return;
      d.y=e.clientY;d.dirty=true;
      if(!d.on&&Math.abs(d.start-d.y)>=4){
        d.on=true;d.node.classList.add('moving');document.body.classList.add('sorting');
      }
    });
    root.addEventListener('pointerup',e=>{if(d?.pointer===e.pointerId){d.y=e.clientY;finish(false)}});
    for(const name of ['pointercancel','lostpointercapture'])root.addEventListener(name,e=>{if(d?.pointer===e.pointerId)finish(true)});
    window.addEventListener('blur',()=>finish(true));
    window.addEventListener('keydown',e=>{if(e.key==='Escape')finish(true)});
    root.addEventListener('keydown',e=>{
      if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
      const grip=e.target.closest('[data-grip]');
      if(!grip||grip.closest('[data-sort-root]')!==root)return;
      const node=grip.closest('[data-sort-item]'),arr=visible();
      const to=arr[arr.indexOf(node)+(e.key==='ArrowUp'?-1:1)];
      if(!to)return;
      e.preventDefault();const order=items().sort((a,b)=>+a.style.order- +b.style.order);
      const i=order.indexOf(node),j=order.indexOf(to);
      [order[i],order[j]]=[order[j],order[i]];
      save(order.map(key));node.scrollIntoView({block:'nearest'});
    });
    root.dataset.sortRoot='';
    return ()=>!!d;
  }
  return {attach};
})();
