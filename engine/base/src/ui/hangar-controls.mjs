// The glass stays in the scene. This small flat-screen control strip supplies keys and touch equivalents.
export class HangarControls{
  constructor(host,panel,context,command,pick){
    this.panel=panel;this.context=context;this.command=command;this.keys=new Set();this.axes={move:[0,0],look:[0,0]};
    this.dx=this.dy=0;this.pointers=new Map();
    const send=button=>{if(context())command(button.dataset.bayKey);};
    for(const button of panel.querySelectorAll('[data-bay-key]'))button.onclick=()=>send(button);
    window.addEventListener('keydown',e=>{
      const state=context();if(!state||e.ctrlKey||e.altKey||e.metaKey)return;
      const k=e.code,walking=state==='dock';
      if(walking&&['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)){
        this.keys.add(k);e.preventDefault();return;
      }
      const action={Enter:'confirm',KeyE:'confirm',Escape:'back',Backspace:'back',KeyQ:'operations',KeyX:'prev',KeyY:'next',
        ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',ArrowRight:'right'}[k];
      if(action){e.preventDefault();if(!e.repeat)command(action);}
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>this.clear());
    for(const pad of panel.querySelectorAll('[data-bay-pad]')){
      const update=e=>{
        const r=pad.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.38),y=(e.clientY-r.top-r.height/2)/(r.height*.38);
        const m=Math.max(1,Math.hypot(x,y));this.axes[pad.dataset.bayPad]=[x/m,y/m];
        pad.firstElementChild.style.transform='translate('+x/m*27+'px,'+y/m*27+'px)';
      };
      pad.onpointerdown=e=>{if(!context())return;e.preventDefault();pad.setPointerCapture(e.pointerId);update(e);};
      pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))update(e);};
      pad.onlostpointercapture=()=>{this.axes[pad.dataset.bayPad]=[0,0];pad.firstElementChild.style.transform='';};
    }
    host.addEventListener('pointerdown',e=>{
      if(!context()||e.button!==0)return;
      this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,drag:false});
      host.setPointerCapture(e.pointerId);e.preventDefault();
    });
    host.addEventListener('pointermove',e=>{
      const p=this.pointers.get(e.pointerId);if(!p)return;
      if(Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>5)p.drag=true;
      if(p.drag&&context()==='dock'){this.dx+=(e.clientX-p.x)*.004;this.dy+=(e.clientY-p.y)*.004;}
      p.x=e.clientX;p.y=e.clientY;
    });
    host.addEventListener('pointerup',e=>{
      const p=this.pointers.get(e.pointerId);
      if(p&&!p.drag&&context()){
        const r=host.getBoundingClientRect();
        pick(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
      }
      this.pointers.delete(e.pointerId);
    });
    host.addEventListener('lostpointercapture',e=>this.pointers.delete(e.pointerId));
  }
  clear(){this.keys.clear();this.pointers.clear();this.dx=this.dy=0;this.axes.move=[0,0];this.axes.look=[0,0];
    for(const nub of this.panel.querySelectorAll('[data-bay-pad] i'))nub.style.transform='';}
  sample(pad){
    const down=k=>Number(this.keys.has(k)),m=this.axes.move,l=this.axes.look;
    const result={x:down('KeyD')-down('KeyA')+m[0]+pad.move[0],forward:down('KeyW')-down('KeyS')-m[1]-pad.move[1],
      turn:down('ArrowRight')-down('ArrowLeft')+l[0]+pad.look[0],tilt:down('ArrowDown')-down('ArrowUp')+l[1]+pad.look[1],dragX:this.dx,dragY:this.dy};
    this.dx=this.dy=0;return result;
  }
  show(screen,focus,detail=false){
    if(screen===this.lastScreen&&focus===this.lastFocus&&detail===this.lastDetail)return;
    this.lastScreen=screen;this.lastFocus=focus;this.lastDetail=detail;
    this.panel.hidden=!screen;if(!screen)return;
    const walking=screen==='dock';
    this.panel.dataset.walk=String(walking);
    const b=this.panel.querySelector('[data-bay-key="confirm"]');
    this.panel.querySelector('[data-bay-key="operations"]').hidden=walking&&focus&&!focus.side;
    const extra=this.panel.querySelector('[data-bay-key="detail"]');
    extra.hidden=screen!=='brief'&&screen!=='checkpoint';
    const caption=screen==='checkpoint'?'처음부터':detail?'목표 요약':'작전 상세';
    if(extra.textContent!==caption)extra.textContent=caption;
    b.disabled=walking&&!focus;
    const text=walking?(focus?.side?'기체 정비':'작전 목록'):screen==='brief'?'출격':screen==='service'?'실행':'선택';
    if(b.textContent!==text)b.textContent=text;
  }
}
