import {stickVector} from './bindings.mjs';

const storageKey='raven.touch.holdFire.v2';
const autoKey='raven.touch.autoFire.v1';
const weapon=/^w[0-3]$/;
const port=new Set(['ab','boost','w1','w3','repair','auto']);

// Capture the button and the axis independently. No live hit testing during
// travel: a turn across another key must never change a held trigger.
export class ThumbDrive{
  constructor(input){
    this.input=input;
    this.surface=input.touch;
    this.hands=new Map();
    this.owner={move:null,aim:null};
    this.vectors=Object.fromEntries([...this.surface.querySelectorAll('[data-vector]')].map(el=>[el.dataset.vector,el]));
    this.keys=Object.fromEntries([...this.surface.querySelectorAll('[data-act]')].map(el=>[el.dataset.act,el]));
    this.enabled=false;
    try{this.enabled=localStorage.getItem(storageKey)==='on';}catch{}
    this.auto=false;
    try{this.auto=localStorage.getItem(autoKey)==='on';}catch{}
    this.paintAuto();
    for(const el of [input.host,this.surface]){
      el.addEventListener('pointerdown',e=>this.begin(e));
      el.addEventListener('lostpointercapture',e=>this.release(e.pointerId));
    }
    window.addEventListener('pointermove',e=>this.move(e),{passive:false});
    window.addEventListener('pointerup',e=>this.release(e.pointerId,e),true);
    window.addEventListener('pointercancel',e=>this.release(e.pointerId),true);
    window.addEventListener('orientationchange',()=>input.clear());
  }
  paintAuto(){
    const button=this.keys.auto;
    if(!button)return;
    button.setAttribute('aria-pressed',String(this.auto));
    button.querySelector('small').textContent=this.auto?'ON':'OFF';
  }
  setLink(enabled){
    this.enabled=enabled;
    try{localStorage.setItem(storageKey,enabled?'on':'off');}catch{}
    if(!enabled)this.light(0);
  }
  light(mask){
    if(this.mask===mask)return;
    this.mask=mask;
    for(let n=0;n<4;n++)this.keys['w'+n].toggleAttribute('data-firing',!!(mask&(1<<n)));
  }
  begin(e){
    const u=this.input;
    if(e.pointerType!=='touch'||!u.active||u.immersive||u.device==='pad'||
       this.surface.hidden||this.hands.has(e.pointerId))return;
    const button=e.target.closest('[data-act]');
    if(button?.disabled||button?.hidden)return;
    const action=button?.dataset.act;
    if(action)for(const other of this.hands.values())if(other.action===action)return;
    e.preventDefault();
    const id=e.pointerId,el=button??u.host,x=e.clientX,y=e.clientY;
    const left=action?port.has(action):x<innerWidth/2;
    const side=left?'move':'aim';
    const h={el,action,x,y,side};
    if(this.owner[side]==null){
      this.owner[side]=id;
      h.radius=Math.max(32,Math.min(48,innerHeight*.10));
      h.vector=this.vectors[side];
      // The touch glide key holds a forward course until the first steering drag.
      if(action==='boost')u.touchAxes.move=[0,-1];
    }
    this.hands.set(id,h);u.device='touch';
    el.setPointerCapture(id);
    if(action){
      if(action==='scan')u.scanPointer=id;
      u.held.set(id,action);
      if(action!=='boost'&&action!=='auto')u.pressAction(action);
      el.classList.add('pressed');
    }
  }
  move(e){
    const id=e.pointerId,h=this.hands.get(id);
    if(!h||this.owner[h.side]!==id)return;
    if(e.cancelable)e.preventDefault();
    const dx=e.clientX-h.x,dy=e.clientY-h.y;
    const v=stickVector(dx/h.radius,dy/h.radius,(h.action?7:5)/h.radius);
    let power=Math.hypot(...v);
    if(h.side==='move'){
      if(!power&&!h.drag&&h.action==='boost')return;
      if(power){
        // Skip the walking speed range after the dead zone. Keep steering
        // radial and leave the right thumb's fine aim curve untouched.
        const glide=.60+.40*Math.min(1,power);
        v[0]*=glide/power;v[1]*=glide/power;
        power=glide;
      }
    }
    this.input.touchAxes[h.side]=v;
    if(power>0){
      if(!h.drag&&h.side==='aim')this.light(0);
      h.drag=true;
    }
    // One compositor transform per moving finger, no DOM bounds reads.
    if(h.vector){
      h.vector.hidden=power===0;
      if(power){
        h.vector.style.transform='translate3d('+h.x+'px,'+h.y+'px,0) rotate('+Math.atan2(dy,dx)+'rad)';
        h.vector.firstElementChild.style.transform='translateX('+(25+power*23)+'px)';
      }
    }
  }
  release(id,e){
    const h=this.hands.get(id);
    if(!h)return;
    this.hands.delete(id);
    const u=this.input;
    if(this.owner[h.side]===id){
      this.owner[h.side]=null;u.touchAxes[h.side]=[0,0];
      if(h.vector)h.vector.hidden=true;
      if(h.side==='aim')this.light(0);
    }
    if(h.action){
      if(e&&h.action==='auto'&&!h.drag){
        this.auto=!this.auto;
        try{localStorage.setItem(autoKey,this.auto?'on':'off');}catch{}
        this.paintAuto();this.light(0);
      }
      h.el.classList.remove('pressed');u.held.delete(id);
      if(!e){
        u.pulses.delete(h.action);delete u.edges[h.action];
        // Lost capture, orientation and device handoffs must not discharge.
        if(h.mount){h.mount.charge=h.mount.pressed=0;h.mount.salvo=null;}
      }
    }
    if(h.el.hasPointerCapture?.(id))h.el.releasePointerCapture(id);
  }
  clear(){
    for(const id of this.hands.keys())this.release(id);
    this.light(0);
  }
  sample(out,run,dt){
    out.touchPilot=true;
    // boost is a toggle edge. Re-engage only if a previous input device or
    // checkpoint left the machine in walking mode.
    const [x,y]=this.input.touchAxes.move;
    if(x||y)out.boost=run?.actor?.glide===false;
    for(const h of this.hands.values()){
      if(weapon.test(h.action))h.mount=run?.mounts?.[Number(h.action[1])];
    }
    const h=this.hands.get(this.owner.aim);
    // Dragging a button still steers free aim. Only a blank-glass flick
    // or the dedicated target key should switch an established lock.
    if(h?.action&&out.lookStick)out.lookStick[0]=0;
    if(this.auto){
      out.touchAuto=true;
      this.light(run?.touchFireMask??0);
      return;
    }
    // Optional accessibility setting. A swipe never becomes a trigger.
    if(this.enabled&&h&&!h.drag&&!h.action&&!out.fire.some(Boolean)){
      h.time=(h.time??0)+dt;
      if(h.time>=.28){out.linkHands=true;this.light(run?.linkedHandsMask??0);return;}
    }
    this.light(0);
  }
}
