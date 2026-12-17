import {facesProjector,frontalGuard} from '../engine/enemy-flight.mjs';
import {center} from '../engine/space.mjs';

const maskedSight=new WeakMap();
// The computer remembers its last hard contact briefly after losing visibility or range.
export function sightState(run){
  const target=run.target;
  if(!target||target.hp<=0)return run.hard?'standby':'neutral';
  if(!run.hard)return 'tracked';
  if(!(run.occluded>0))return 'locked';
  let last=maskedSight.get(run);
  if(!last||last.time!==run.time||last.target!==target){
    const state=run.visible?.(run.actor,target)?'fading':'occluded';
    last={time:run.time,target,state};maskedSight.set(run,last);
  }
  return last.state;
}
export const sightModes={neutral:'SOFT',standby:'HARD 대기',tracked:'SOFT 포착',locked:'HARD 고정',occluded:'HARD 차폐',fading:'HARD 거리 이탈'};
export const onTarget=state=>state==='tracked'||state==='locked';
const partLabels={c01Leg:'냉각 관절',c02Leg:'현가장갑',shell:'외피 걸쇠',heart:'심장',
  castHead:'두부 센서',castAxle:'구동축',castCore:'동력 코어'};
export const isAimSocket=t=>!!partLabels[t?.type];
export function targetTactic(target,actor,run=null){
  if(!target)return '';
  if(target.barrier)return '장벽 전개';
  // Display the actual socket the fire control system is tracking.
  const label=partLabels[target.type];
  if(label)return target.type==='castCore'&&run?.route?.failedDrive!=null?'코어 개방':label;
  if(target.type==='c01Boss')return target.hatchOpen||target.stagger?'소각로 노출':'다리 우선';
  if(target.type==='c02Boss')return target.coreOpen||target.stagger?'코어 노출':'현가장갑';
  if(target.spec?.guard?.weakDamage){
    const source=center(actor);
    if(target.shieldUntil&&facesProjector(target,source))return '전방 방패 전개';
    if(frontalGuard(target,source))return '정면 중장갑';
    if(target.stagger||target.flight.exposed>0||target.pattern?.kind==='heal')return '코어 노출';
    if(target.shieldUntil)return '방패 사각';
    return source.y-center(target).y>Math.hypot(actor.x-target.x,actor.z-target.z)*target.spec.guard.upperSlope?'상부 방열구':'측후면 방열구';
  }
  if(target.spec?.guard&&frontalGuard(target,center(actor)))return '정면 장갑';
  if(target.flight?.exposed>0)return '코어 노출';
  if(run&&(run.stage?.sounding||run.stage?.ricochet)&&run.target===target&&run.targetDistance>0){
    let maxEff=0;
    for(let s=0;s<2;s++){
      const w=run.frame?.weapons?.[s];
      if(w&&w.effectiveRange!=null&&w.effectiveRange<w.range&&!w.blastRadius&&w.family!=='missile'&&!w.launchInterval&&!w.part?.turnRate&&w.family!=='melee')
        maxEff=Math.max(maxEff,w.effectiveRange);
    }
    if(maxEff>0&&run.targetDistance>maxEff*1.08&&!(run.frame?.captureRange&&run.targetDistance>run.frame.captureRange))return '도탄 거리';
  }
  return '';
}
export const glyphSize=80;
const glyphs=new Map(),pi=Math.PI;

function cross(c,r,outer){
  for(let i=0;i<4;i++){
    const cs=Math.cos(i*pi/2),sn=Math.sin(i*pi/2);
    c.moveTo(cs*r,sn*r);c.lineTo(cs*outer,sn*outer);
  }
}
function arc(c,r,a,b){
  c.moveTo(Math.cos(a)*r,Math.sin(a)*r);c.arc(0,0,r,a,b);
}
function outlined(c,draw,color,width){
  c.beginPath();draw();
  c.strokeStyle='#15161de8';c.lineWidth=width+2.4;c.stroke();
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function drawBore(c,x,y,state,radius){
  const contact=onTarget(state),hidden=state==='occluded'||state==='fading';
  c.save();c.translate(x,y);c.lineCap='butt';
  c.globalAlpha=contact?.57:hidden?.70:1;
  function etch(radius,a,b,core,width,edge){
    c.beginPath();arc(c,radius,a,b);c.lineWidth=width+1.0;c.strokeStyle=edge;c.stroke();
    c.lineWidth=width;c.strokeStyle=core;c.stroke();
  }
  const trace=radius*.89;
  // The faint upper graduation never closes over the gun line. The lower twin arcs carry the read.
  for(const [a,b] of [[pi*.99,pi*1.491],[pi*1.509,pi*1.99]]){
    etch(trace,a,b,'#d4eeea58',.58,'#173d482d');
    etch(trace-2.3,a+.075,b-.075,'#b4d4d139',.45,'#24465323');
  }
  for(const side of [0,1]){
    const segment=(r,a,b,core,width,edge)=>etch(r,side?pi-b:a,side?pi-a:b,core,width,edge);
    segment(radius,.012,1.012,'#e0f2eabd',1.08,'#193d48a0');
    segment(radius*.958,.035,.975,'#acd9d5b0',.88,'#24455183');
    segment(trace,.009,1.026,'#d3e9e886',.65,'#1b3a454d');
    const sign=side?-1:1;
    c.beginPath();c.moveTo(sign*(radius-1),0);c.lineTo(sign*(radius+1.6),0);
    c.strokeStyle='#e5f2e9be';c.lineWidth=.86;c.stroke();
  }
  c.globalAlpha=1;
  c.beginPath();cross(c,2.1,4.25);c.strokeStyle='#244049bc';c.lineWidth=1.65;c.stroke();
  c.strokeStyle=contact?'#f7b5a7':'#e0eee6';c.lineWidth=.82;c.stroke();
  c.beginPath();c.arc(0,0,.67,0,2*pi);c.fillStyle=contact?'#ff9083':'#edf5e9';c.fill();c.restore();
}
// A pair of immutable alpha glyphs serves both the projected desktop mark and the same point in each headset eye.
export function contactGlyph(state){
  if(!onTarget(state))return null;
  if(glyphs.has(state))return glyphs.get(state);
  const canvas=document.createElement('canvas'),density=3;
  canvas.width=canvas.height=glyphSize*density;canvas.className='contact-glyph';canvas.setAttribute('aria-hidden','true');
  const c=canvas.getContext('2d');c.scale(density,density);c.translate(glyphSize/2,glyphSize/2);c.lineCap='butt';c.lineJoin='round';
  outlined(c,()=>{
    for(let i=0;i<4;i++){const a=i*pi/2;arc(c,13.6,a+.28,a+1.19);}
    cross(c,9,16.4);
  },'#ff7772',1.85);
  if(state==='locked'){
    outlined(c,()=>{
      for(let i=0;i<4;i++){
        const a=i*pi/2;arc(c,27.5,a+.16,a+.70);arc(c,27.5,a+.87,a+1.41);
      }
      for(const sign of [-1,1]){
        c.moveTo(sign*28.7,-9.2);c.lineTo(sign*33.2,-9.2);c.lineTo(sign*35.3,-7);
        c.lineTo(sign*35.3,7);c.lineTo(sign*33.2,9.2);c.lineTo(sign*28.7,9.2);
      }
    },'#ff5858',2.05);
    outlined(c,()=>{arc(c,29.8,-pi*.60,-pi*.40);arc(c,29.8,pi*.40,pi*.60);},'#ffb2a2',1.05);
  }
  glyphs.set(state,canvas);return canvas;
}
