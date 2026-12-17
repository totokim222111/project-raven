import {mountReadout} from '../engine/armament.mjs';
import {clamp} from '../engine/space.mjs';
import {targetTactic} from './target-sight.mjs';
import {physicalSlots} from './visor-layout.mjs';

const cx=400,cy=250;
const cache=new Map();
export function cockpitInk(sensor){
  if(cache.has(sensor))return cache.get(sensor);
  const rgb=[(sensor>>16)&255,(sensor>>8)&255,sensor&255];
  const color=(alpha=1,white=0)=>`rgba(${rgb.map(v=>Math.round(v+(255-v)*white)).join(',')},${alpha})`;
  const ink={color,bright:color(.98,.26),trace:color(.82,.05),muted:color(.58,.05),faint:color(.32),
    warning:'#ff9d8a'};
  cache.set(sensor,ink);return ink;
}

export function projectorText(c,text,x,y,size,color,align='left',weight=570,max=240,family='"Gulf Instruments", system-ui, sans-serif'){
  c.font=`${weight} ${size}px ${family}`;
  c.textAlign=align;c.textBaseline='alphabetic';c.lineJoin='round';
  c.lineWidth=2.15;c.strokeStyle='rgba(9,26,33,.86)';c.strokeText(text,x,y,max);
  c.fillStyle=color;c.fillText(text,x,y,max);
}

function laser(c,color,width){
  c.strokeStyle='rgba(10,26,30,.57)';c.lineWidth=width+1.35;c.stroke();
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}

export const cockpitWeaponArcs=[
  {from:16,to:72,x:512,y:322,align:'left'},
  {from:164,to:108,x:288,y:322,align:'right'},
  {from:-72,to:-16,x:512,y:185,align:'left'},
  {from:-108,to:-164,x:288,y:185,align:'right'},
];

export function cooldownFraction(run,slot){
  const mount=run.mounts[slot],swing=run.swings?.[slot],brace=run.braces?.[slot];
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

export function drawCockpitBore(c,run,state,ink,radius,slots=physicalSlots){
  const locked=state==='locked',tracked=state==='tracked'||locked;
  c.save();c.lineCap='butt';
  // Cardinal blanks make each mount legible at the same relative position as its control.
  for(const [quadrant,{from,to,x,y,align}] of cockpitWeaponArcs.entries()){
    const slot=slots[quadrant],mount=run.mounts[slot];
    arc(c,radius,from,to);
    laser(c,mount.mode==='empty'?ink.color(.23):ink.trace,1.75);
    arc(c,radius-4.6,from+Math.sign(to-from)*2.6,to-Math.sign(to-from)*2.6);
    c.strokeStyle=ink.faint;c.lineWidth=1.1;c.stroke();
    const top=from<0,side=align==='left'?1:-1;
    const at=angle(top?(side>0?-40:-140):(side>0?40:140));
    const px=cx+Math.cos(at)*(radius+4),py=cy+Math.sin(at)*(radius+4);
    c.beginPath();c.moveTo(px,py);c.lineTo(px+side*12,y-4);c.lineTo(x-side*4,y-4);
    c.strokeStyle=mount.mode==='empty'?'#a95d56':ink.muted;c.lineWidth=1.15;c.stroke();
    const {ammo}=mountReadout(run.frame.weapons[slot],mount,run);
    projectorText(c,ammo,x,y,20,mount.mode==='empty'?ink.warning:ink.bright,align,620,67);
  }
  c.beginPath();
  for(const r of [-1,1]){
    c.moveTo(cx+r*(radius+2),cy);c.lineTo(cx+r*(radius+11),cy);
    c.moveTo(cx,cy+r*(radius+1));c.lineTo(cx,cy+r*(radius+7));
    c.moveTo(cx+r*8,cy);c.lineTo(cx+r*19,cy);
    c.moveTo(cx,cy+r*8);c.lineTo(cx,cy+r*19);
  }
  laser(c,tracked?ink.warning:ink.bright,1.65);
  c.beginPath();c.arc(cx,cy,1.45,0,Math.PI*2);c.fillStyle=tracked?'#ff9d88':ink.bright;c.fill();
  if(locked){
    for(const start of [32,122,212,302]){
      arc(c,29,start,start+27);laser(c,'#ff8175',1.45);
    }
  }
  const target=tracked?run.target:null;
  if(target){
    projectorText(c,`${Math.round(run.targetDistance)} m`,cx,cy-51,14,ink.warning,'center',600,105);
    c.beginPath();c.moveTo(cx-25,cy-43);c.lineTo(cx+25,cy-43);laser(c,'#a85d56a5',1.2);
    c.beginPath();c.moveTo(cx-25,cy-43);c.lineTo(cx-25+50*clamp(target.hp/target.maxHp,0,1),cy-43);
    c.strokeStyle=ink.warning;c.lineWidth=1.45;c.stroke();
    if(target.stagger||target.impact>0){
      const ratio=target.stagger?1:clamp(target.impact/target.stability,0,1);
      c.beginPath();c.moveTo(cx-25,cy-39.5);c.lineTo(cx-25+50*ratio,cy-39.5);
      laser(c,target.stagger?'#ff806d':'#ffcd83',1.2);
    }
    const tactic=targetTactic(target,run.actor);
    if(tactic)projectorText(c,tactic,cx,cy+44,11.5,tactic==='정면 장갑'?'#ffd393':ink.trace,'center',575,92,'system-ui,sans-serif');
  }
  else if(state==='occluded'||state==='fading'||state==='standby'){
    const label=state==='occluded'?'차폐':state==='fading'?'거리 이탈':'HARD';
    projectorText(c,label,cx,cy-47,12,ink.muted,'center',550,95,'system-ui,sans-serif');
  }
  const a=run.actor;
  const flight=a.abPhase==='charge'?`AB ${Math.round(a.abCharge*100)}%`:a.enDepleted?'EN 재시동':a.ab?'AB':a.abPhase==='recover'?'AB 재점화':a.qb>0?'QB':'';
  if(flight)projectorText(c,flight,cx,cy+62,13,a.enDepleted?ink.warning:ink.bright,'center');
  c.restore();
}

function readBar(c,x,y,tag,value,ratio,ink,alert=false){
  projectorText(c,tag,x,y,14,ink.trace,'left',560);
  projectorText(c,String(value),x+89,y,18,alert?ink.warning:ink.bright,'right',640);
  const start=x+99,end=x+210,lineY=y-5;
  c.beginPath();c.moveTo(start,lineY);c.lineTo(end,lineY);
  laser(c,ink.faint,2.4);
  const q=clamp(ratio,0,1);
  if(q){
    c.beginPath();c.moveTo(start,lineY);c.lineTo(start+(end-start)*q,lineY);
    laser(c,alert?'#ff7d6c':ink.bright,2.4);
  }
  c.beginPath();c.moveTo(start,lineY-3);c.lineTo(start,lineY+3);c.moveTo(end,lineY-3);c.lineTo(end,lineY+3);
  c.lineWidth=.95;c.strokeStyle=ink.muted;c.stroke();
}

export function drawCockpitVitals(c,actor,ink,time,reduced){
  const hp=actor.hp/actor.maxHp,en=actor.en/actor.maxEn;
  readBar(c,272,435,'HP',Math.max(0,Math.ceil(actor.hp)),hp,ink,hp<.25);
  readBar(c,272,457,'EN',Math.max(0,Math.round(actor.en)),en,ink,actor.enDepleted);
  c.save();c.translate(507,423);c.lineJoin='round';c.lineCap='round';
  c.beginPath();c.moveTo(0,11);c.lineTo(4,7);c.lineTo(4,4);c.lineTo(7,1);c.lineTo(7.5,4.6);
  c.lineTo(10.8,4.8);c.lineTo(12.4,1.9);c.lineTo(13.1,5.2);c.lineTo(10,8.6);c.lineTo(7,8.7);
  c.lineTo(2.7,13.4);c.closePath();laser(c,actor.repair?ink.trace:ink.muted,1.15);
  c.restore();
  projectorText(c,'× '+actor.repair,527,436,19,actor.repair?ink.bright:ink.warning,'left',650);
  const strain=clamp(actor.impact/actor.stability,0,1),pulse=reduced?0:time*8;
  const color=actor.stagger?'#ff6f63':strain>.58?'#ffce80':'#8ff7af';
  projectorText(c,'ACS',508,457,11,ink.muted,'left',540);
  c.beginPath();c.moveTo(532,453);
  for(let i=1;i<=34;i++){
    const envelope=Math.sin(Math.PI*i/34),amplitude=(1+strain*4+(actor.stagger?3:0))*envelope;
    const wave=(Math.sin(i*.45-pulse)+strain*.6*Math.sin(i*1.93+pulse*.7))*amplitude;
    c.lineTo(532+i,453-wave);
  }
  laser(c,color,1.15);
}

