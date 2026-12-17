import {clamp,displayMeters,wrap} from '../engine/space.mjs';
import {opticalStroke} from './aux-optics.mjs';
import {cockpitInk,projectorText} from './cockpit-glass.mjs';
import {quietRatio,quietTrialScale} from './visor-layout.mjs';

export const HUD_RED=Object.freeze({
  dangerArc:'255,83,70',warning:'255,83,70',rearThreatArrow:'255,83,70',secondaryLockRing:'255,59,48'
});
export const hudRed=(mark,alpha=1)=>'rgba('+HUD_RED[mark]+','+alpha+')';
const pulse=(time,period,reduced)=>reduced?.92:.63+.37*Math.cos(2*Math.PI*time/period);

const evasions={laser:'측면 QB',beam:'측면 QB',ring:'상승',missile:'유도 회피',
  proximity:'범위 이탈',barrage:'화망 이탈',read:'방향 전환',sweep:'거리 확보'};
export const threatLabel=lock=>evasions[lock?.kind]??'WARNING';

export function threatInkKey(display,time,reduced){
  if(!display)return '';
  const {arrows,locks,hits,bullet}=display,angle=c=>Math.round(c.angle*75);
  const shots=display.shots??[],others=display.others??[];
  return [
    shots.map(s=>[s.id,angle(s),s.onScreen,s.locked,s.blink,s.grade,Math.round(displayMeters(s.distance)/5)]),
    others.map(o=>[angle(o),Math.round(o.period*30)]),
    arrows.map(a=>[a.id,angle(a),Math.round(displayMeters(a.distance)/(a.label?1:8)),a.rear,a.attacking,Boolean(a.point?.dangerLamp)]),
    locks.map(l=>[angle(l),l.kind]),hits.map(h=>[angle(h),h.time,h.damage,h.grade]),
    bullet&&[angle(bullet),Math.round(bullet.period*30)],
    hits.length||!reduced&&(bullet||locks.length||shots.length||others.length||arrows.some(a=>a.attacking))?Math.floor(time*24):0
  ].join('|');
}

export function arrowPositions(arrows){
  const used=[];
  return arrows.map(a=>{
    const candidates=[0,-1,1,-2,2,-3,3].map(step=>wrap(a.angle+step*.15));
    const angle=candidates.find(tryAngle=>used.every(prev=>Math.abs(wrap(tryAngle-prev))>=.139))??a.angle;
    used.push(angle);
    return {...a,displayAngle:angle};
  });
}

function chevron(c,a,r,time,reduced,ink){
  const near=1-clamp(a.distance/300,0,1),size=6+near*7,angle=a.displayAngle;
  c.save();c.translate(400+Math.cos(angle)*r,250+Math.sin(angle)*r);c.rotate(angle);
  const alpha=(.54+.46*near)*(a.attacking?pulse(time,.54,reduced):1);
  c.beginPath();
  for(const d of a.rear?[0,-size*.63]:[0]){
    c.moveTo(d-size*.45,-size*.61);c.lineTo(d+size*.27,0);c.lineTo(d-size*.45,size*.61);
  }
  if(a.boss){
    const x=size*.73,d=3.4;
    c.moveTo(x-d,0);c.lineTo(x,-d);c.lineTo(x+d,0);c.lineTo(x,d);c.closePath();
  }
  const color=(a.rear||a.point?.dangerLamp)&&a.attacking&&a.point?.spec?.rearWarning?
    hudRed('rearThreatArrow',Math.max(.65,alpha)):ink.color(alpha,.15);
  opticalStroke(c,color,1.45+near*.82);
  c.restore();
  if(a.label&&a.text!==false){
    const aside=Math.abs(Math.sin(angle))<.34;
    const reach=aside?r+52:r+20,x=400+Math.cos(angle)*reach,y=aside?209:250+Math.sin(angle)*reach+4;
    projectorText(c,Math.round(displayMeters(a.distance))+' m',x,y,15.5,ink.bright,'center',690,51);
  }
}

// TURRET-VISUAL: an announced shot. On the glass, a double chevron rides the bore ring on the shooter's side;
// off the glass, a larger double arrow sits outside the ring (side or the rear slot). Red, blinking at 6 Hz once
// locked; the damage grade sets only line weight and strength. Flat glass adds the range for the nearest shot.
export function shotMark(c,shot,r,reduced,ink,label){
  const light=reduced?shot.power*(shot.locked?.95:.7):shot.power*(shot.blink?1:.22);
  const color=hudRed('dangerArc',Math.max(.12,light)),weight=1.6+1.5*shot.power;
  const angle=shot.displayAngle??shot.angle,outside=!shot.onScreen;
  const reach=outside?r+52:r+5,size=outside?11+4*shot.power:7+2*shot.power;
  c.save();c.translate(400+Math.cos(angle)*reach,250+Math.sin(angle)*reach);c.rotate(angle);
  c.beginPath();
  for(const d of [0,size*.72]){c.moveTo(d-size*.42,-size*.62);c.lineTo(d+size*.30,0);c.lineTo(d-size*.42,size*.62);}
  opticalStroke(c,color,weight);
  c.restore();
  if(label){
    const at=reach+(outside?24:22),x=400+Math.cos(angle)*at,y=250+Math.sin(angle)*at+5;
    projectorText(c,Math.round(displayMeters(shot.distance))+' m',x,y,15.5,hudRed('warning',Math.max(.55,light)),'center',720,58);
  }
}

// `text` false (the headset): no WARNING word at the arc and no range label on the chevrons; the headset
// shows WARNING in its alert slot below the bore at E-07 size, and the chevron size already scales with range.
export function paintThreats(c,display,r,time,reduced,reading=false,bossReading=false,ink=cockpitInk(0x85d8d3),text=true,raised=false){
  if(!display)return;
  const {arrows,locks,hits,bullet}=display;
  c.save();c.lineCap='round';
  const arc=(angle,radius,span,width,color)=>{
    c.beginPath();c.arc(400,250,radius,angle-span,angle+span);opticalStroke(c,color,width,width+1.25);
  };
  const labelled=[];
  for(const arrow of arrowPositions(arrows)){
    if(arrow.label){
      arrow.label=labelled.every(angle=>Math.abs(wrap(angle-arrow.displayAngle))>.43);
      if(arrow.label)labelled.push(arrow.displayAngle);
    }
    // The instruction crosses the upper sector. Preserve angles on
    // either side, and reserve its centre for the pilot's counter.
    const aboveReading=reading&&Math.sin(arrow.displayAngle)<-.60;
    if(aboveReading&&!arrow.attacking&&!arrow.rear)continue;
    // Preserve the direction tick but keep both instrument rails free.
    if(!text||aboveReading)arrow.text=false;
    // When the warning moves up to clear a weak point, bring the rear
    // indicator inside the arc. Never change the direction of the threat.
    chevron(c,arrow,aboveReading?(raised?r-18:r+80):r+20,time,reduced,ink);
  }
  for(const [i,lock] of locks.entries()){
    const {angle}=lock,reach=r+11+i*7,light=pulse(time,.65,reduced);
    arc(angle,reach,.28,2.7,hudRed('dangerArc',light));
    if(i===0){
      c.save();c.translate(400,250);c.rotate(angle);
      c.beginPath();c.moveTo(reach+4,-7);c.lineTo(reach+13,0);c.lineTo(reach+4,7);
      opticalStroke(c,hudRed('warning',1),3.5,5.5);c.restore();
      if(text){
        const x=400-(r+27),y=254;
        const label=threatLabel(lock);
        projectorText(c,label,x-7,y,(label==='WARNING'?16:18)*quietTrialScale(),
          hudRed('warning',Math.max(.9,light)),'right',88);
      }
    }
  }
  if(bullet){
    const {angle,rear,period}=bullet,color=hudRed('dangerArc',pulse(time,period,reduced));
    arc(angle,r+13,.25,3.5,color);
    if(rear)arc(angle,r+20,.19,2,color);
  }
  for(const other of display.others??[])arc(other.angle,r+13,.16,2,hudRed('dangerArc',.75*pulse(time,other.period,reduced)));
  const shots=display.shots??[],placed=[];
  shots.forEach((shot,i)=>{
    // Shots from nearly the same bearing fan out so each double chevron stays legible.
    let a=shot.angle;
    for(const step of [0,.17,-.17,.34,-.34])if(placed.every(p=>Math.abs(wrap(a+step-p))>=.16)){a+=step;break;}
    placed.push(a);
    shotMark(c,{...shot,displayAngle:a},r,reduced,ink,text&&i===0&&Math.abs(Math.sin(a))>.34);
  });
  for(const hit of hits){
    const fade=1-hit.age/.50,heavy=hit.grade==='heavy',close=hit.grade==='melee';
    const color=heavy||close?'rgba(255,207,128,'+fade+')':ink.color(fade,.35);
    arc(hit.angle,r+8,heavy?.38:close?.22:.25,heavy||close?4.2:2.5+clamp(hit.damage/250,0,3),color);
    if(close)arc(hit.angle,r+15,.15,2,color);
  }
  c.restore();
}
