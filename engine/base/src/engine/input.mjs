import {idleInput} from './combat.mjs';
import {actions,defaultBindings,stickVector} from './bindings.mjs';
import {StandardPad} from './gamepad.mjs';
import {XRControls} from './xr-input.mjs';

const continuous=new Set(['fly','w0','w1','w2','w3']);
export class Controls{
  constructor(canvasHost,touch,onPause,bindings=defaultBindings()){
    this.host=canvasHost;this.touch=touch;this.onPause=onPause;this.bindings=bindings;this.keys=new Set();
    this.held=new Map();this.edges={};this.pulses=new Set();this.look=[0,0];this.active=false;this.hard=false;
    this.drag=null;this.sticks=new Map();this.touchAxes={move:[0,0],aim:[0,0]};this.touchSwitch=true;
    this.resetXR();this.flick=0;this.flickAt=0;this.pad=new StandardPad();this.device='key';
    document.addEventListener('keydown',e=>{
      if(this.immersive)return;
      const action=this.keyAction(e.code);if(!action)return;
      if(!this.active){
        if(action==='pause'&&!e.repeat&&this.onResume?.()){e.preventDefault();e.stopImmediatePropagation();}
        return;
      }
      e.preventDefault();
      if(!e.repeat){this.device='key';this.pressKey(e.code);}
    });
    document.addEventListener('keyup',e=>this.keys.delete(e.code));
    canvasHost.addEventListener('contextmenu',e=>e.preventDefault());
    canvasHost.addEventListener('pointerdown',e=>{
      if(!this.active||this.immersive)return;
      if(e.pointerType==='touch'){e.preventDefault();return;}
      this.drag=e.pointerId;
    });
    // Mouse events report each button of a chord, including release of the first button.
    canvasHost.addEventListener('mousedown',e=>{
      if(!this.active||this.immersive||e.sourceCapabilities?.firesTouchEvents)return;
      e.preventDefault();this.device='key';this.pressKey('Mouse'+e.button);
      if(this.active&&e.button===0&&!document.pointerLockElement)this.capture();
    });
    window.addEventListener('pointerdown',e=>{
      if(!this.active&&!this.immersive&&e.pointerType==='mouse'&&this.keyAction('Mouse'+e.button)==='pause'&&this.onResume?.()){e.preventDefault();e.stopImmediatePropagation();}
    },true);
    window.addEventListener('mouseup',e=>this.keys.delete('Mouse'+e.button));
    window.addEventListener('pointerup',e=>{if(this.drag===e.pointerId)this.drag=null;});
    window.addEventListener('pointercancel',e=>{if(this.drag===e.pointerId){this.drag=null;for(let i=0;i<5;i++)this.keys.delete('Mouse'+i);}this.releaseTouch(e.pointerId);});
    window.addEventListener('mousemove',e=>{
      if(!this.active||this.immersive||(!document.pointerLockElement&&this.drag===null)||(!e.movementX&&!e.movementY))return;
      this.device='key';this.aim(e.movementX,e.movementY,.0026);
    });
    let locked=false;
    document.addEventListener('pointerlockchange',()=>{
      if(locked&&!document.pointerLockElement&&this.active&&!this.immersive)this.onPause();
      locked=!!document.pointerLockElement;
    });
    window.addEventListener('blur',()=>{this.clear();if(this.active&&!this.immersive)this.onPause();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.active&&!this.immersive)this.onPause();});
    this.bindTouch();
  }
  keyAction(code){return Object.keys(actions).find(id=>this.bindings.key[id].includes(code));}
  pressKey(code){
    const id=this.keyAction(code);if(!id||this.keys.has(code))return;
    this.keys.add(code);this.pressAction(id);
  }
  pressAction(name,value=1){
    if(name==='cyclePitch'){this.edge('cycleAxis','pitch');this.edge('cycle',value);return;}
    if(name==='pause'){this.onPause();return;}
    if(name==='vr'){this.onVR?.();return;}
    if(continuous.has(name)){this.pulses.add(name);return;}
    if(['lock','cycle','qb','ab','boost','repair'].includes(name))this.edge(name,value);
  }
  pollPad(pads){
    const state=this.pad.poll(pads,this.bindings.pad,this.active,this.hard);
    if(state.used)this.device='pad';
    if(state.disconnected&&this.device==='pad'&&this.active){this.onPause();return;}
    if(this.onPadCapture?.(state.newButtons))return;
    if(this.active){for(const [name,value] of state.edges){this.pressAction(name,value);if(!this.active)break;}}
    else if(!(state.newButtons.includes(this.bindings.pad.pause)&&this.onResume?.())&&state.menu.length)this.onPadMenu?.(state.menu);
  }
  capture(){try{this.host.requestPointerLock?.()?.catch?.(()=>{});}catch{}}
  edge(name,v=1){this.edges[name]=v;}
  aim(dx,dy,gain){
    this.look[0]+=dx*gain;this.look[1]-=dy*gain;
    if(this.hard){
      const now=performance.now();if(now-this.flickAt>160)this.flick=0;this.flick+=dx;this.flickAt=now;
      if(Math.abs(this.flick)>64&&now>(this.switchAt||0)){this.edge('cycle',Math.sign(this.flick));this.switchAt=now+340;this.flick=0;}
    }
  }
  bindTouch(){
    for(const el of this.touch.querySelectorAll('[data-stick]')){
      const side=el.dataset.stick;
      const update=e=>{
        const box=el.getBoundingClientRect(),radius=box.width*.42;
        const x=(e.clientX-box.left-box.width/2)/radius,y=(e.clientY-box.top-box.height/2)/radius;
        const v=stickVector(x,y,.08);this.touchAxes[side]=v;
        el.firstElementChild.style.transform='translate('+v[0]*radius*.60+'px,'+v[1]*radius*.60+'px)';
        if(side==='aim'){
          const tilt=Math.max(Math.abs(v[0]),Math.abs(v[1]));
          if(tilt<.28)this.touchSwitch=true;
          if(this.hard&&this.touchSwitch&&tilt>.71){
            if(Math.abs(v[0])>=Math.abs(v[1]))this.edge('cycle',Math.sign(v[0]));else this.pressAction('cyclePitch',-Math.sign(v[1]));
            this.touchSwitch=false;
          }
        }
      };
      el.onpointerdown=e=>{
        if(!this.active||[...this.sticks.values()].includes(el))return;
        e.preventDefault();this.device='touch';this.sticks.set(e.pointerId,el);el.setPointerCapture(e.pointerId);update(e);
      };
      el.onpointermove=e=>{if(this.sticks.get(e.pointerId)===el)update(e);};
    }
    for(const el of this.touch.querySelectorAll('[data-act]')){
      el.onpointerdown=e=>{
        if(!this.active)return;
        e.preventDefault();this.device='touch';el.setPointerCapture(e.pointerId);
        const name=el.dataset.act;this.held.set(e.pointerId,name);el.classList.add('pressed');this.pressAction(name);
      };
    }
    for(const event of ['pointerup','lostpointercapture','pointercancel'])this.touch.addEventListener(event,e=>this.releaseTouch(e.pointerId));
  }
  releaseTouch(id){
    const el=this.sticks.get(id);
    if(el){this.touchAxes[el.dataset.stick]=[0,0];el.firstElementChild.style.transform='';this.sticks.delete(id);if(el.dataset.stick==='aim')this.touchSwitch=true;}
    const name=this.held.get(id);this.held.delete(id);
    if(name&&![...this.held.values()].includes(name))this.touch.querySelector('[data-act="'+name+'"]')?.classList.remove('pressed');
  }
  clear(){
    this.keys.clear();this.edges={};this.pulses.clear();this.look=[0,0];this.drag=null;this.flick=0;
    for(const id of [...this.held.keys(),...this.sticks.keys()])this.releaseTouch(id);
    this.touchSwitch=true;this.pad.suppress();this.resetXR();
  }
  setActive(value){this.active=value;this.clear();if(!value&&document.pointerLockElement)document.exitPointerLock();}
  resetXR(){
    if(this.xrInput)this.xrInput.reset();else this.xrInput=new XRControls();
    this.xr={};
  }
  readXR(session,now=performance.now()){
    this.xr=this.xrInput.poll(session,this.active,this.hard,now);
    for(const [name,value] of this.xr.actions)this.pressAction(name,value);
    return this.xr;
  }
  sample(dt){
    const out=idleInput(),held=new Set(this.held.values()),xr=this.xr,pad=this.pad;
    const down=id=>this.bindings.key[id].some(k=>k&&this.keys.has(k));
    const pressed=id=>down(id)||held.has(id)||this.pulses.has(id)||(!this.immersive&&pad.held.has(id));
    const [mx,my]=this.touchAxes.move,[rx,ry]=this.touchAxes.aim;
    const [px,py]=this.immersive?[0,0]:pad.move,[cx,cy]=this.immersive?[0,0]:pad.look;
    out.x=Number(down('right'))-down('left')+mx+px+(xr.x||0);out.z=Number(down('forward'))-down('back')-my-py+(xr.z||0);
    out.lookX=this.look[0]+(Number(down('lookRight'))-down('lookLeft')+(rx+cx)*1.57)*dt*1.9;
    out.lookY=this.look[1]+(Number(down('lookUp'))-down('lookDown')-(ry+cy)*1.50)*dt*1.5;
    out.lookX+=(xr.aimX||0)*2.05*dt;out.lookY-=(xr.aimY||0)*1.38*dt;
    out.fly=!!(pressed('fly')||xr.fly);
    for(let n=0;n<4;n++)out.fire[n]=!!(pressed('w'+n)||xr.fire?.[n]);
    Object.assign(out,this.edges);this.pulses.clear();this.look=[0,0];this.edges={};return out;
  }
}
