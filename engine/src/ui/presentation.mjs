const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const hiddenMotion=()=>reduced.matches||document.hidden;
const entry=[{opacity:.15,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}];

function animate(element,frames,duration){
  if(!element||!element.animate||hiddenMotion())return null;
  for(const a of element.getAnimations())if(a.id==='console-entry')a.cancel();
  const animation=element.animate(frames,{duration,easing:'cubic-bezier(.18,.74,.28,1)'});
  animation.id='console-entry';return animation;
}

export class ScreenFade{
  constructor(layer){this.layer=layer;this.animation=null;}
  async to(opacity,duration){
    const el=this.layer,from=Number(getComputedStyle(el).opacity);
    this.animation?.cancel();this.animation=null;
    el.style.opacity=String(opacity);el.dataset.phase=opacity?'cover':'reveal';
    if(el.animate&&!hiddenMotion()&&Math.abs(opacity-from)>.01){
      const anim=el.animate([{opacity:from},{opacity}],{duration,easing:'ease-in-out'});this.animation=anim;
      let timer;
      await Promise.race([anim.finished.catch(()=>{}),new Promise(resolve=>{timer=setTimeout(resolve,duration+100);})]);
      clearTimeout(timer);
      if(this.animation!==anim)return;
      anim.cancel();this.animation=null;
    }
    el.dataset.phase=opacity?'held':'idle';
  }
  cover(){return this.to(1,155);}
  reveal(){return this.to(0,270);}
  clear(){this.animation?.cancel();this.animation=null;this.layer.style.opacity='0';this.layer.dataset.phase='idle';}
}

export function panelSwap(panel,previous,next){
  panel.querySelector('.panel-afterimage')?.remove();
  if(document.body.dataset.campaign==='raven')return;
  const source=panel.querySelector('#panel-body');
  if(!panel.open||!previous||previous===next||hiddenMotion()||!source.animate||['load','context','rotate'].includes(next))return;
  const old=source.cloneNode(true),rect=source.getBoundingClientRect(),outer=panel.getBoundingClientRect();
  old.removeAttribute('id');old.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  old.ariaHidden='true';old.inert=true;old.className='panel-afterimage';
  Object.assign(old.style,{left:(rect.left-outer.left-1)+'px',top:(rect.top-outer.top+panel.scrollTop-1)+'px',width:rect.width+'px'});
  panel.append(old);const exit=old.animate([{opacity:.70},{opacity:0}],{duration:95,easing:'ease-out'});
  exit.finished.catch(()=>{}).then(()=>old.remove());
}
export function enterPanel(body){
  animate(body,entry,160);
  const report=body.querySelector?.('.report-scroll');
  if(!report)return;
  const rows=report.querySelectorAll('.result-row, .report-channel, .report-detail summary');
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting,intersectionRatio} of entries)
      target.classList.toggle('report-row-clipped',isIntersecting&&intersectionRatio<.985);
  },{root:report,threshold:[0,.985]});
  for(const row of rows)observer.observe(row);
  const panel=report.closest('dialog');
  const stop=new MutationObserver(()=>{
    if(panel.open&&report.isConnected)return;
    observer.disconnect();stop.disconnect();
  });
  stop.observe(panel,{attributes:true,attributeFilter:['open']});
  stop.observe(body,{childList:true});
}
export function selectFrame(seat,card){
  animate(seat,[{opacity:.54,transform:'translateX(4px)'},{opacity:1,transform:'translateX(0)'}],195);
  animate(card?.querySelector('img'),[{transform:'translateX(-3px) scale(.97)'},{transform:'translateX(0) scale(1)'}],185);
}
export function receiveRadio(panel){animate(panel,entry,140);}

export function bindMenuInput(sound){
  const selector='#home button,dialog[open] button,dialog[open] a,#vr-switch,#pause-btn';
  let keyboard=false,last=null,timer=0;
  function cancel(){clearTimeout(timer);}
  function unlock(event){if(event.isTrusted)sound.unlock();}
  document.addEventListener('pointerdown',e=>{keyboard=false;cancel();unlock(e);},true);
  document.addEventListener('click',unlock,true);
  document.addEventListener('keydown',e=>{if(!e.repeat)unlock(e);keyboard=e.key==='Tab';cancel();},true);
  document.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse'||!sound.ctx)return;
    const item=e.target.closest?.(selector);
    if(!item||item.disabled||item===last||item.contains(e.relatedTarget))return;
    cancel();last=item;timer=setTimeout(()=>{if(item.matches(':hover')&&item.isConnected)sound.cue('move');},54);
  });
  document.addEventListener('pointerout',e=>{
    if(last&&last.contains(e.target)&&!last.contains(e.relatedTarget)){last=null;cancel();}
  });
  document.addEventListener('focusin',e=>{
    const item=e.target.closest?.(selector);
    if(keyboard&&item&&!item.disabled&&item!==last){cancel();last=item;sound.cue('move');}
  });
}
