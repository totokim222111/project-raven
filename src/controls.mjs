import {stickVector,defaultBindings,flightLook,readBindings} from 'gulf/engine/bindings.mjs';
const bindsKey='project-raven.bindings.v1';
export class Controls{
 constructor(canvas,hooks){
   this.canvas=canvas;this.hooks=hooks;this.keys=new Set();this.held=new Set();this.edges=new Set();this.dx=0;this.dy=0;this.prev=new Map();this.touch={move:[0,0],look:[0,0]};
   try{this.bindings=readBindings(JSON.parse(localStorage.getItem(bindsKey)));}catch{this.bindings=defaultBindings();}
   this.device='key';const active=()=>this.hooks.mode()==='flight';
   window.addEventListener('keydown',e=>{
     if(this.capture){e.preventDefault();if(e.code!=='Escape')this.bind(this.capture,e.code);this.capture=null;hooks.changed();return;}
     if(!active())return;
     if(e.code==='Escape'){e.preventDefault();hooks.pause();return;}
     this.device='key';const key=this.action(e.code);if(key||e.code==='KeyG'){
       e.preventDefault();if(!e.repeat)this.edges.add(e.code==='KeyG'?'scan':key);this.keys.add(e.code);}
   });
   window.addEventListener('keyup',e=>this.keys.delete(e.code));
   canvas.addEventListener('pointerdown',e=>{if(!active()||e.pointerType==='touch')return;this.device='key';canvas.focus();canvas.requestPointerLock?.()?.catch?.(()=>{});
     const key=this.action('Mouse'+e.button);if(key){this.held.add(key);this.edges.add(key);}});
   window.addEventListener('pointerup',e=>{const k=this.action('Mouse'+e.button);if(k)this.held.delete(k);});
   window.addEventListener('pointermove',e=>{if(active()&&document.pointerLockElement===canvas){this.dx+=e.movementX*flightLook.mouse;this.dy-=e.movementY*flightLook.mouse;}});
   canvas.addEventListener('contextmenu',e=>e.preventDefault());window.addEventListener('blur',()=>this.clear());
   for(const pad of document.querySelectorAll('[data-stick]')){
     const name=pad.dataset.stick;let owner=null;
     const move=e=>{if(e.pointerId!==owner)return;const r=pad.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.43),y=(e.clientY-r.top-r.height/2)/(r.height*.43);
       const v=stickVector(x,y,.08);this.touch[name]=v;pad.firstElementChild.style.transform='translate(calc(-50% + '+(v[0]*27)+'px),calc(-50% + '+(v[1]*27)+'px))';};
     pad.onpointerdown=e=>{this.device='touch';owner=e.pointerId;pad.setPointerCapture(owner);move(e);};pad.onpointermove=move;
     pad.onpointerup=pad.onpointercancel=()=>{owner=null;this.touch[name]=[0,0];pad.firstElementChild.style.transform='translate(-50%,-50%)';};
   }
   for(const b of document.querySelectorAll('[data-flight]')){const k=b.dataset.flight;
     b.onpointerdown=e=>{this.device='touch';b.setPointerCapture(e.pointerId);this.held.add(k);this.edges.add(k);b.classList.add('active');};
     b.onpointerup=b.onpointercancel=()=>{this.held.delete(k);b.classList.remove('active');};}
 }
 bind(id,code){
   if(code==='KeyG')return;
   const old=this.bindings.key[id][0];for(const binding of Object.values(this.bindings.key))for(let n=0;n<binding.length;n++)if(binding[n]===code)binding[n]=old;
   this.bindings.key[id][0]=code;localStorage.setItem(bindsKey,JSON.stringify(this.bindings));
 }
 action(code){return Object.keys(this.bindings.key).find(k=>this.bindings.key[k].includes(code));}
 clear(){this.keys.clear();this.held.clear();this.edges.clear();this.dx=this.dy=0;this.switchReady=false;this.touch={move:[0,0],look:[0,0]};}
 sample(dt,session,run){
   const held=new Set(this.held),edges=new Set(this.edges);this.edges.clear();
   for(const key of this.keys){const name=this.action(key);if(name)held.add(name);}
   let mx=this.touch.move[0],my=-this.touch.move[1],rx=this.touch.look[0],ry=-this.touch.look[1];
   const poll=(key,buttons,mapping)=>{
     const old=this.prev.get(key)||[];const mask=Array.from(buttons,b=>b?.pressed||b?.value>.60);
     for(const [action,n] of Object.entries(mapping)){if(n==null||!mask[n])continue;held.add(action);if(!old[n])edges.add(action);}
     this.prev.set(key,mask);
   };
   if(session){
     for(const source of session.inputSources){const gp=source.gamepad;if(!gp)continue;const left=source.handedness==='left',axes=gp.axes,raw=stickVector(axes.length>=4?axes[2]:axes[0],axes.length>=4?axes[3]:axes[1],.14);
       if(left){mx+=raw[0];my-=raw[1];}else{rx+=raw[0];ry-=raw[1];}
       poll(source.handedness,gp.buttons,left?{w1:0,w3:1,ab:3,scan:4,repair:5,pause:6}:{w0:0,w2:1,lock:3,fly:4,qb:5});
     }
   }else{
     const gp=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.mapping==='standard');
     if(gp){const a=stickVector(gp.axes[0],gp.axes[1]),b=stickVector(gp.axes[2],gp.axes[3]);mx+=a[0];my-=a[1];rx+=b[0];ry-=b[1];
       if(a.some(Boolean)||b.some(Boolean)||gp.buttons.some(button=>button.pressed)){this.device='pad';this.pad=gp;}
       poll('pad',gp.buttons,{...this.bindings.pad,scan:13});}
   }
   if(edges.has('pause'))this.hooks.pause();
   const contextual=session&&run&&(run.phase==='scan'||run.box&&!run.flags.box&&Math.hypot(run.p.x-run.box.x,run.p.z-run.box.z)<66||run.spawned.canal&&!run.flags.relic&&Math.hypot(run.p.x+112,run.p.z+734)<65);
   if(contextual&&(edges.has('w1')||edges.has('w0'))){edges.add('scan');held.delete('w0');held.delete('w1');edges.delete('w0');edges.delete('w1');}
   let moveX=mx+Number(held.has('right'))-Number(held.has('left')),moveY=my+Number(held.has('forward'))-Number(held.has('back'));
   const mag=Math.max(1,Math.hypot(moveX,moveY));moveX/=mag;moveY/=mag;
   const out={moveX,moveY,turn:this.dx+(rx*(session?flightLook.xrYaw:flightLook.stickYaw)+(Number(held.has('lookRight'))-Number(held.has('lookLeft')))*flightLook.keyYaw)*dt,
     tilt:this.dy+(ry*(session?flightLook.xrPitch:flightLook.stickPitch)+(Number(held.has('lookUp'))-Number(held.has('lookDown')))*flightLook.keyPitch)*dt,
     fly:held.has('fly'),shoot:[0,1,2,3].map(i=>held.has('w'+i)),press:[0,1,2,3].map(i=>edges.has('w'+i))};
   for(const k of ['ab','qb','scan','lock','repair','cycle'])out[k]=edges.has(k);
   const stick=Math.max(Math.abs(rx),Math.abs(ry));
   if(stick<.28)this.switchReady=true;
   if(run.hard&&stick>.72&&this.switchReady){
     const horizontal=Math.abs(rx)>=Math.abs(ry);
     out.cycle=Math.sign(horizontal?rx:ry);out.cycleAxis=horizontal?'yaw':'pitch';this.switchReady=false;
   }
   this.dx=this.dy=0;return out;
 }
}
