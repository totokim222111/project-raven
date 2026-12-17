import {helmetMount,helmetCross} from './helmet.mjs';
import {mountReadout} from '../engine/armament.mjs';
import {clamp,displayMeters} from '../engine/space.mjs';
import {targetTactic,isAimSocket} from './target-sight.mjs';
import {physicalSlots,vrSlots} from './visor-layout.mjs';
import {opticalStroke} from './aux-optics.mjs';

const cx=400,cy=250;
const cache=new Map();
export function cockpitInk(sensor){
  if(cache.has(sensor))return cache.get(sensor);
  const rgb=[(sensor>>16)&255,(sensor>>8)&255,sensor&255];
  const color=(alpha=1,white=0)=>`rgba(${rgb.map(v=>Math.round(v+(255-v)*white)).join(',')},${alpha})`;
  const ink={color,bright:color(.98,.26),trace:color(.82,.05),muted:color(.58,.05),faint:color(.32),
    warning:'#ffd193'};
  cache.set(sensor,ink);return ink;
}

export function projectorText(c,text,x,y,size,color,align='left',weight=570,max=240,family='"Gulf Instruments", system-ui, sans-serif'){
  if(Object.hasOwn(c,'helmet')&&c.helmet)return c.helmet(c,text,x,y,size,color,align,weight,max);
  if(Object.hasOwn(c,'instrument')&&c.instrument)return c.instrument(c,text,x,y,size,color,align,weight,max);
  if(c.touchGlass){
    // One pass each for the ink and keyline. No bloom on small type.
    c.save();c.font=Math.max(weight,610)+' '+size+'px "Raven KR",system-ui,sans-serif';
    c.textAlign=align;c.textBaseline='alphabetic';c.lineJoin='round';
    c.lineWidth=2.65;c.strokeStyle='#05121c';c.strokeText(text,x,y,max);
    c.fillStyle=color;c.fillText(text,x,y,max);c.restore();return;
  }
  c.font=`${weight} ${size}px ${family}`;
  c.textAlign=align;c.textBaseline='alphabetic';c.lineJoin='round';
  c.save();c.shadowColor='rgba(5,15,24,.74)';c.shadowBlur=3;
  c.lineWidth=2.7;c.strokeStyle='rgba(7,20,29,.94)';c.strokeText(text,x,y,max);c.restore();
  c.save();c.shadowColor=color;c.shadowBlur=3.2;c.fillStyle=color;c.fillText(text,x,y,max);c.restore();
}

function laser(c,color,width){
  if(Object.hasOwn(c,'instrument')&&c.instrument){
    c.save();c.strokeStyle=color;c.lineWidth=width*.79;
    c.shadowColor='#071722e8';c.shadowBlur=1.3;c.stroke();c.restore();return;
  }
  opticalStroke(c,color,width,width+1.35);
}

// WEAPON-CLASS: the leader from each weapon arc to its ammo figure carries the ballistic class, so the slot
// gains no element and no letter: a straight leader fires straight (direct, melee, auto), a curved leader ending in
// an arrowhead seeks (guided), and a lobbed leader ending in a ground tick falls (arc).
export const salvoInk='#ffe14d';
export function trajectoryLeader(c,kind,px,py,kx,ex,ey,side,plain,marked){
  c.beginPath();
  if(kind==='guided'){
    c.moveTo(px,py);c.quadraticCurveTo(px,ey,ex,ey);
    c.moveTo(ex-side*4.6,ey-3.2);c.lineTo(ex,ey);c.lineTo(ex-side*4.6,ey+3.2);
  }else if(kind==='arc'){
    const apex=Math.min(py,ey)-12;
    c.moveTo(px,py);c.quadraticCurveTo((px+ex)/2,apex,ex,ey);
    c.moveTo(ex-side*3.2,ey+2.6);c.lineTo(ex+side*1.6,ey+2.6);
  }else{c.moveTo(px,py);c.lineTo(kx,ey);c.lineTo(ex,ey);}
  c.strokeStyle=kind==='guided'||kind==='arc'?marked:plain;c.lineWidth=kind==='guided'||kind==='arc'?1.3:1.15;c.stroke();
}
export const cockpitWeaponArcs=[
  {from:16,to:72,x:512,y:322,align:'left'},
  {from:164,to:108,x:288,y:322,align:'right'},
  {from:-72,to:-16,x:512,y:185,align:'left'},
  {from:-108,to:-164,x:288,y:185,align:'right'},
];

// MISSILE-2: the lock charge a guided slot shows on its inner arc: the multi-lock salvo while held, else the single
// auto charge on the lock contact (0 when neither runs).
export function lockCharge(w,mount){
  const s=mount?.salvo??(mount?.auto?.n>0?mount.auto:null);
  return s&&w?.salvoSeconds?Math.min(1,s.time/w.salvoSeconds):0;
}
// MISSILE-2 · RESTORE RING. A thin arc just outside each weapon arc (same quadrant as its ammo figure) shows the weapon's
// wait: reload, a reuse cooldown of a second or more (pods, cannons, shotguns, shields, bits), heat vent and the melee
// chain reset. While the wait runs it fills orange and pulses; when the weapon is ready it turns green, flares briefly
// and settles to a faint trace. An empty or vacant slot shows no ring. Short shot-to-shot cycles (rifles, a blade
// swing) are not a wait and keep the ready ring. Colours: orange is not the lock-charge yellow, and red stays danger.
export const restoreRingGap=5.5;
export const restoreInk=Object.freeze({wait:[1,.52,.12],ready:[.30,1,.26]}); // ready: a plain green, clear of the cyan HUD ink
export const restoreTiming=Object.freeze({pulseHz:2,pulseLow:.55,flare:.18,settle:.55,rest:.26});
// The restore ring spans 16-62 degrees from the horizontal in each quadrant (the weapon arcs run to 72): the part next to
// the vertical is left out so the target tag above the bore and the alert row below keep their room.
export const restoreRingSpan=Object.freeze([16,62]);
// The ring band on the glass (logical units, centre 400,250): the weapon arcs and the restore ring with their glow.
export function restoreRingBand(box){
  const s=box.sightScale??1,r=box.boreRadius;
  return {inner:(r-3)*s,outer:(r+restoreRingGap+3.5)*s,
    zones:[{inner:(r-3)*s,outer:(r+3)*s,from:14,to:74},{inner:(r+restoreRingGap-3.5)*s,outer:(r+restoreRingGap+3.5)*s,from:restoreRingSpan[0]-1,to:restoreRingSpan[1]+1}]};
}
const elevation=(dx,dy)=>Math.atan2(Math.abs(dy),Math.abs(dx))*180/Math.PI;
export function crossesRingBand([x,y,w,h],band,cx=400,cy=250){
  const nx=Math.max(x,Math.min(cx,x+w)),ny=Math.max(y,Math.min(cy,y+h));
  const near=Math.hypot(nx-cx,ny-cy),far=Math.max(...[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([px,py])=>Math.hypot(px-cx,py-cy)));
  if(near>=band.outer||far<=band.inner)return false;
  const step=2;
  for(let px=x;px<=x+w+1e-9;px+=Math.min(step,Math.max(w,1e-3)))for(let py=y;py<=y+h+1e-9;py+=Math.min(step,Math.max(h,1e-3))){
    const r=Math.hypot(px-cx,py-cy),e=elevation(px-cx,py-cy);
    if(band.zones.some(z=>r>z.inner&&r<z.outer&&e>=z.from&&e<=z.to))return true;
  }
  return false;
}
// A text block [x,y,w,h] near the bore moves straight up or down, the least distance, until it clears the ring band
// and every rect in `avoid` (the ammo figures and other reserved glass blocks).
const overlaps=([x,y,w,h],[a,b,c,d])=>Math.min(x+w,a+c)>Math.max(x,a)&&Math.min(y+h,b+d)>Math.max(y,b);
export function clearOfRing(rect,box,avoid=[]){
  const band=restoreRingBand(box);
  if(!crossesRingBand(rect,band))return 0;
  const [x,y,w,h]=rect,options=[];
  const free=r=>!crossesRingBand(r,band)&&!avoid.some(o=>overlaps(r,o));
  for(let dy=2;dy<=2*band.outer+h+60;dy+=2){
    for(const shift of [dy,-dy])if(free([x,y+shift,w,h]))options.push(shift);
    if(options.length)break;
  }
  return options.sort((a,b)=>Math.abs(a)-Math.abs(b)||b-a)[0]??0;
}
export function restoreWait(w,mount){
  if(!w||w.action==='empty'||!mount||mount.mode==='empty')return null;
  if(!(mount.cool>0)||!(mount.duration>0))return 0;
  const long=['reload','vent','chainReset'].includes(mount.mode)||mount.duration>=1;
  return long?clamp(mount.cool/mount.duration,0,1):0;
}
// One slot's ring for time `time` (s); `memo` keeps when the slot last became ready (one object per slot).
// Returns {alpha, fill, ready}: alpha 0 hides the ring, fill is the filled share from the arc's start.
export function restoreRing(w,mount,time,memo={}){
  const wait=restoreWait(w,mount);
  if(wait==null){memo.readyAt=null;memo.waiting=false;return {alpha:0,fill:0,ready:false};}
  if(wait>0){
    memo.waiting=true;memo.readyAt=null;
    const pulse=.5+.5*Math.cos(2*Math.PI*restoreTiming.pulseHz*time);
    return {alpha:restoreTiming.pulseLow+(1-restoreTiming.pulseLow)*pulse,fill:1-wait,ready:false};
  }
  if(memo.waiting||memo.readyAt==null){memo.readyAt=memo.waiting?time:-Infinity;memo.waiting=false;}
  const age=time-memo.readyAt,{flare,settle,rest}=restoreTiming;
  const alpha=age<=flare?1:age>=flare+settle?rest:1-(1-rest)*(age-flare)/settle;
  return {alpha,fill:1,ready:true};
}
export function cooldownFraction(run,slot){
  const mount=run.mounts[slot],swing=run.swings?.[slot],brace=run.braces?.[slot];
  if(slot<2&&run.emptyHands){
    const punch=run.swings[0]??run.swings[1];
    return punch?clamp(1-punch.age/punch.duration,0,1):0;
  }
  if(mount.mode==='empty')return 1;
  const cycle=mount.duration>0?clamp(mount.cool/mount.duration,0,1):0;
  if(brace?.phase==='windup')return 1;
  const held=swing?clamp(1-swing.age/swing.duration,.035,1):0;
  return Math.max(cycle,held);
}

function angle(degrees){return degrees*Math.PI/180;}
function arc(c,r,from,to){
  c.beginPath();c.arc(cx,cy,r,angle(from),angle(to),to<from);
}

// VR-HUD-SIZE: headset ammo labels in sight-local units (25 logical units at sight scale .88), placed
// outside the arcs at the vrSlots rows; the tactic and flight state move to the alert slot below the bore.
const xrAmmo=(sight=.88)=>{const local=v=>400+(v-400)/sight,row=v=>250+(v-250)/sight;
  return {size:31/sight,max:vrSlots.ammo.label/sight,x:{left:local(400+vrSlots.ammo.inner),right:local(400-vrSlots.ammo.inner)},y:{top:row(246),bottom:row(300)}};};
export function drawCockpitBore(c,run,state,ink,radius,slots=physicalSlots,xr=false,touch=false){
  const locked=state==='locked',tracked=state==='tracked'||locked;
  const twoStage=!!run.fireControl;
  c.save();c.lineCap='butt';
  // Cardinal blanks make each mount legible at the same relative position as its control.
  const vr=xr?xrAmmo():null;
  const aimingPart=twoStage&&tracked&&isAimSocket(run.target);
  const subdued=!xr&&twoStage&&tracked&&(aimingPart||touch);
  const onContact=subdued||(!xr&&twoStage&&tracked&&c.instrument);
  for(const [quadrant,arcSpec] of cockpitWeaponArcs.entries()){
    const {from,to,align}=arcSpec,x=vr?vr.x[align]:arcSpec.x,y=vr?vr.y[from<0?'top':'bottom']:arcSpec.y;
    const slot=slots[quadrant],mount=run.mounts[slot];
    const bare=slot<2&&run.emptyHands,dry=!bare&&mount.mode==='empty';
    if(vr&&!bare&&run.frame.weapons[slot].action==='empty')continue;
    if(subdued){
      // Keep the reload track, but collapse its idle carrier into two
      // short graduation marks, so the weapon circle is not a second aim.
      const span=(to-from)*.18;
      arc(c,radius,from,from+span);laser(c,ink.trace,1.25);
      arc(c,radius,to-span,to);laser(c,ink.trace,1.25);
    }else{
      arc(c,radius,from,to);
      laser(c,dry?ink.color(.23):xr?'#f3faed':ink.trace,xr?2.6:1.75);
    }
    const inset=Math.sign(to-from)*2.6,w=run.frame.weapons[slot],salvo=lockCharge(w,mount);
    if(!subdued){
      arc(c,radius-4.6,from+inset,to-inset);
      c.strokeStyle=ink.faint;c.lineWidth=1.1;c.stroke();
    }
    // WEAPON-CLASS: a guided slot fills its inner arc while the salvo charges (yellow, the lock-mark ink).
    // MISSILE-2: the single auto charge on the lock contact fills the same arc.
    if(salvo>0){arc(c,radius-4.6,from+inset,from+inset+(to-from-2*inset)*salvo);laser(c,salvoInk,1.5);}
    // MISSILE-2: an all-but-invisible carrier on the outer restore ring keeps those glass tiles live for the shader ring.
    const [low,high]=restoreRingSpan,dir=Math.sign(to-from),flatStart=Math.abs(Math.sin(angle(from)))<Math.abs(Math.sin(angle(to)));
    const ringFrom=flatStart?from:to-dir*(high-low),ringTo=flatStart?from+dir*(high-low):to;
    arc(c,radius+restoreRingGap,ringFrom,ringTo);c.strokeStyle='rgba(0,0,0,.01)';c.lineWidth=6;c.stroke();
    if(touch||Object.hasOwn(c,'instrument')&&c.instrument)continue;
    const top=from<0,side=align==='left'?1:-1;
    const at=angle(top?(side>0?-40:-140):(side>0?40:140));
    const px=cx+Math.cos(at)*(radius+4),py=cy+Math.sin(at)*(radius+4);
    if(!bare)trajectoryLeader(c,w?.trajectory??w?.part?.trajectory,px,py,px+side*12,x-side*4,y-4,side,
      mount.mode==='empty'?'#c99052':ink.muted,mount.mode==='empty'?'#c99052':ink.trace);
    const read=mountReadout(w,mount,run),{ammo}=read;
    const busy=vr&&(mount.mode==='reload'||mount.mode==='vent'||mount.mode==='chainReset');
    if(vr)helmetMount(c,{x,y,side,top},w,mount,read,read.ready,busy,salvo);
    else projectorText(c,ammo,x,y,20,dry?'#ffd18d':ink.bright,align,620,67);
  }
  if(xr)helmetCross(c,radius,tracked);
  else{
  c.beginPath();
  for(const r of [-1,1]){
    c.moveTo(cx+r*(radius+2),cy);c.lineTo(cx+r*(radius+11),cy);
    c.moveTo(cx,cy+r*(radius+1));c.lineTo(cx,cy+r*(radius+7));
    if(onContact)continue;
    c.moveTo(cx+r*8,cy);c.lineTo(cx+r*19,cy);
    c.moveTo(cx,cy+r*8);c.lineTo(cx,cy+r*19);
  }
  laser(c,tracked&&!twoStage?ink.warning:ink.bright,1.65);
  if(!onContact){c.beginPath();c.arc(cx,cy,.8,0,Math.PI*2);laser(c,tracked&&!twoStage?'#ff9d88':ink.bright,1.3);}
  }
  if(locked&&!twoStage){
    for(const start of [32,122,212,302]){
      arc(c,29,start,start+27);laser(c,'#ff8175',1.45);
    }
  }
  const target=tracked?run.target:null;
  if(target){
    if(!twoStage)projectorText(c,`${Math.round(displayMeters(run.targetDistance))} m`,cx,cy-51,14,ink.bright,'center',600,105);
    if(!twoStage||!target.spec.boss&&!target.spec.elite){
      const y=twoStage?157:cy-43;
      c.beginPath();c.moveTo(cx-25,y);c.lineTo(cx+25,y);laser(c,twoStage?ink.faint:'#a85d56a5',1.2);
      c.beginPath();c.moveTo(cx-25,y);c.lineTo(cx-25+50*clamp(target.hp/target.maxHp,0,1),y);
      c.strokeStyle=twoStage?ink.trace:ink.warning;c.lineWidth=1.45;c.stroke();
      if(target.stagger||target.impact>0){
        const ratio=target.stagger?1:clamp(target.impact/target.stability,0,1);
        c.beginPath();c.moveTo(cx-25,y+3.5);c.lineTo(cx-25+50*ratio,y+3.5);
        laser(c,target.stagger?'#ffae55':'#ffcd83',1.2);
      }
    }
    const tactic=targetTactic(target,run.actor,run);
    if(tactic&&!xr){
      const defend=/장갑|우선|도탄|방패|장벽/.test(tactic);
      projectorText(c,tactic,cx+radius+27,cy+16,touch?19:16,defend?'#ffd393':'#a4fff0','left',730,82,'system-ui,sans-serif');
    }
  }
  else if(!twoStage&&(state==='occluded'||state==='fading'||state==='standby')){
    const label=state==='occluded'?'차폐':state==='fading'?'거리 이탈':'HARD';
    projectorText(c,label,cx,cy-47,12,ink.muted,'center',550,95,'system-ui,sans-serif');
  }
  const a=run.actor;
  const flight=a.abPhase==='charge'?`AB ${Math.round(a.abCharge*100)}%`:a.enDepleted?'EN 재시동':a.ab?'AB':a.abPhase==='recover'?'AB 재점화':a.qb>0?'QB':'';
  if(flight&&!xr&&(!Object.hasOwn(c,'instrument')||!c.instrument))projectorText(c,flight,cx,cy+64,15,a.enDepleted?ink.warning:ink.bright,'center');
  c.restore();
}

function readBar(c,x,y,tag,value,ratio,ink,alert=false,max=undefined){
  projectorText(c,tag,x,y,16,ink.trace,'left',560);
  projectorText(c,String(value),x+89,y,18,alert?ink.warning:ink.bright,'right',640,max);
  const start=x+99,end=x+210,lineY=y-5;
  c.beginPath();c.moveTo(start,lineY);c.lineTo(end,lineY);
  laser(c,ink.faint,2.4);
  const q=clamp(ratio,0,1);
  if(q){
    c.beginPath();c.moveTo(start,lineY);c.lineTo(start+(end-start)*q,lineY);
    laser(c,alert?ink.warning:ink.bright,2.4);
  }
  c.beginPath();c.moveTo(start,lineY-3);c.lineTo(start,lineY+3);c.moveTo(end,lineY-3);c.lineTo(end,lineY+3);
  c.lineWidth=.95;c.strokeStyle=ink.muted;c.stroke();
}

export function drawCockpitVitals(c,actor,ink,time,reduced,xr=false){
  const hp=actor.hp/actor.maxHp,en=actor.en/actor.maxEn;
  // VR-HUD-SIZE: on the headset a five-digit AP squeezes into 58 units so it keeps clear of its tag.
  if(xr){
    // One dark backing and two etched scales, legible against an overcast sky.
    c.fillStyle='rgba(4,13,20,.59)';c.fillRect(267,417,311,44);
    for(const [tag,y,n,level,color] of [
      ['AP',435,Math.max(0,Math.ceil(actor.hp)),hp,hp<.25?'#ffc377':'#eaf5f7'],
      ['EN',457,Math.max(0,Math.round(actor.en)),en,actor.enDepleted||en<.17?'#ffc377':'#91e6e4']
    ]){
      projectorText(c,tag,274,y,15.5,color,'left',560);
      projectorText(c,String(n),359,y,18,color,'right',670,57);
      c.fillStyle='#47606b';c.fillRect(368,y-9.4,118,4.4);
      c.fillStyle=color;c.fillRect(368,y-9.4,118*clamp(level,0,1),4.4);
      c.fillStyle='#0c202c';
      for(let k=1;k<10;k++)c.fillRect(368+k*11.8,y-9.4,k===5?1.7:.67,4.5);
    }
  }else{
    readBar(c,272,435,'AP',Math.max(0,Math.ceil(actor.hp)),hp,ink,hp<.25,xr?58:undefined);
  readBar(c,272,457,'EN',Math.max(0,Math.round(actor.en)),en,ink,actor.enDepleted,xr?58:undefined);
  }
  c.save();c.translate(507,423);c.lineJoin='round';c.lineCap='round';
  c.beginPath();c.moveTo(0,11);c.lineTo(4,7);c.lineTo(4,4);c.lineTo(7,1);c.lineTo(7.5,4.6);
  c.lineTo(10.8,4.8);c.lineTo(12.4,1.9);c.lineTo(13.1,5.2);c.lineTo(10,8.6);c.lineTo(7,8.7);
  c.lineTo(2.7,13.4);c.closePath();laser(c,actor.repair?ink.trace:ink.faint,1.15);
  c.restore();
  projectorText(c,'× '+actor.repair,527,436,19,actor.repair?ink.bright:ink.faint,'left',650);
  const strain=clamp(actor.impact/actor.stability,0,1),pulse=reduced?0:time*8;
  const color=actor.stagger?'#ffc47a':strain>.58?'#ffce80':'#8ff7af';
  projectorText(c,'ACS',xr?504:508,457,16,xr?strain>.58?color:ink.trace:ink.muted,'left',540);
  if(xr){
    c.fillStyle='#47606b';c.fillRect(542,448,30,4.5);
    c.fillStyle=color;c.fillRect(542,448,30*(actor.stagger?1:strain),4.5);return;
  }
  c.beginPath();c.moveTo(544,453);
  for(let i=1;i<=34;i++){
    const envelope=Math.sin(Math.PI*i/34),amplitude=(1+strain*4+(actor.stagger?3:0))*envelope;
    const wave=(Math.sin(i*.45-pulse)+strain*.6*Math.sin(i*1.93+pulse*.7))*amplitude;
    c.lineTo(544+i,453-wave);
  }
  laser(c,color,1.15);
}
