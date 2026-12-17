import * as T from 'three';
import {forecastSweep,sweepRadius} from '../engine/melee-sweep.mjs';

// All positions are metres in the stage. Only the width of a filament faces the two eyes' shared centre.
const v=()=>new T.Vector3();
const mid=v(),normal=v(),along=v(),eye=v(),left=v(),right=v(),leftEnd=v(),rightEnd=v();
const p=v(),q=v(),begin=v(),end=v(),past=Array.from({length:4},v),next=Array.from({length:4},v);
const white=0xecfff0,amber=0xffc279;
const wakeColors=new Map();
function wakeColor(ink){
  if(!wakeColors.has(ink)){
    const color=new T.Color(ink),hsl={};color.getHSL(hsl);
    color.setHSL((hsl.h+.025)%1,Math.min(1,hsl.s*1.18),hsl.l*.56);
    wakeColors.set(ink,color.getHex());
  }
  return wakeColors.get(ink);
}
function stroke(surface,head,a,b,halfWidth,color,alpha,alphaEnd=alpha,endWidth=halfWidth){
  along.subVectors(b,a);if(along.lengthSq()<.00001)return;
  mid.lerpVectors(a,b,.5);eye.subVectors(head,mid);
  normal.crossVectors(along,eye);
  if(normal.lengthSq()<.00001)normal.set(1,0,0);
  normal.normalize().multiplyScalar(halfWidth);
  left.copy(a).sub(normal);right.copy(a).add(normal);
  normal.multiplyScalar(endWidth/halfWidth);
  leftEnd.copy(b).sub(normal);rightEnd.copy(b).add(normal);
  surface.quad(left,right,leftEnd,rightEnd,color,0,1,alpha,alphaEnd);
}
function alongWeapon(out,points,fraction){
  const n=(points.length-1)*fraction,i=Math.min(points.length-2,Math.floor(n));
  return out.lerpVectors(points[i],points[i+1],n-i);
}
function cue(run,s,surface,head,style){
  const rows=forecastSweep(run,s),rise=s.phase==='drive'?1:s.phaseT,edge=sweepRadius(s);
  // Short, separated sections distinguish the possible swing from a released or lingering cut.
  // The path follows the chassis intercept as well as the tip; cover shortens each section.
  for(let i=1;i<rows.length;i++){
    const inner=s.action==='smash'?.96:.76;
    alongWeapon(begin,rows[i-1].points,inner);alongWeapon(end,rows[i].points,inner);
    p.lerpVectors(begin,end,.10);q.lerpVectors(begin,end,.67);
    const crest=1-Math.min(1,Math.abs(i/(rows.length-1)-rise)*3);
    stroke(surface,head,p,q,edge*(.45+.22*crest),style.ink,.35+.35*rise+.30*crest);
    if(i%3===0){
      alongWeapon(p,rows[i].points,.81);alongWeapon(q,rows[i].points,1);
      stroke(surface,head,p,q,edge*.21,style.edge,.34+.45*rise);
    }
  }
}
function curtain(s,style,surface,head,history,beginIndex,alpha){
  const edge=sweepRadius(s),last=history.length-1,available=last-beginIndex;
  if(available<1)return;
  const sections=Math.min(available,s.action==='lash'?10:15),fist=s.action==='smash',wake=wakeColor(style.ink);
  let prev=past,row=next;
  for(let i=0;i<=sections;i++){
    const t=i/sections,sample=history[beginIndex+Math.round(available*t)],points=sample.points;
    const flare=Math.max(0,Math.sin(t*Math.PI))**.72,outer=fist?.94:.995;
    const lift=Math.sin(Math.PI*Math.min(1,Math.max(0,(sample.u-.31)/.52)));
    // Leave the grip and the interior of the arc open. The bright lip and the fainter swept surface
    // meet on the actual recorded weapon, including the bowed cable and the clipped end of a cut.
    alongWeapon(row[0],points,outer);
    alongWeapon(row[1],points,outer-(fist?.08:.29)*flare);
    alongWeapon(row[2],points,outer-(fist?.33:s.action==='lash'?.46:.69)*flare);
    // Looked at along its plane, a flat sheet is a line. Curl the gas inside the blade's real collision
    // radius to expose the crescent's opposite lip without drawing several metres of fictitious reach.
    const bow=lift*flare*edge*(fist?.46:1);
    row[1].y+=bow*.60;row[2].y+=bow*.89;
    alongWeapon(row[3],points,outer-(fist?.27:s.action==='lash'?.38:.53)*flare);
    row[3].y-=bow*.63;
    if(i){
      const u=(i-1)/sections;
      const startOpacity=alpha*(.22+.66*Math.sin(u*Math.PI*.83)),opacity=alpha*(.22+.66*Math.sin(t*Math.PI*.83));
      surface.quad(prev[0],prev[1],row[0],row[1],style.ink,u,t,startOpacity,opacity,0,.45);
      surface.quad(prev[1],prev[2],row[1],row[2],wake,u,t,startOpacity,opacity,.45,1);
      surface.quad(prev[2],prev[3],row[2],row[3],wake,u,t,startOpacity*.57,opacity*.57,.14,1);
      // The collision thickness makes the leading rim visible when the pilot looks along the plane of the cut.
      stroke(surface,head,prev[0],row[0],edge*(.34+.40*flare),style.ink,opacity*.90);
    }
    const swap=prev;prev=row;row=swap;
  }
}
export function cockpitStrike(run,s,surface,head,style,reduced,mounted=false){
  if(s.phase==='windup'||s.phase==='drive'){cue(run,s,surface,head,style);return;}
  const history=s.history,last=history.length-1;if(last<0)return;
  const age=s.phase==='recover'?s.phaseT:0;
  const alpha=(1-age**1.5)*(reduced?.66:1);
  if(alpha<.025)return;
  const endU=history[last].u,tailU=Math.max(0,endU-(s.action==='smash'?.51:.84)+Math.max(0,age-.37)*.49);
  let first=0;while(first<last&&history[first].u<tailU)first++;
  curtain(s,style,surface,head,history,first,alpha*(mounted?.53:1)*(s.phase==='recover'?.80:1));
  // Only the current filament is a live edge. The wake stays in the world after the swing and loses its white core.
  if(s.phase!=='active')return;
  const points=s.current,edge=sweepRadius(s),fist=s.action==='smash';
  if(!mounted)for(let i=1;i<points.length;i++){
    begin.copy(points[i-1]);end.copy(points[i]);
    if(i===1&&fist)begin.lerp(end,.40);
    const clip=points[i].blocked?.12:1;
    stroke(surface,head,begin,end,edge*(fist?.79:.74),style.ink,alpha*.92,alpha*.92,edge*.74*clip);
    stroke(surface,head,begin,end,edge*.21,style.edge,alpha*.83,alpha*.83,edge*.21*clip);
  }
  // A pale abrasion on a bulkhead goes only between recent, physically clipped tips. It never produces an armor hit.
  let prior=null,marks=0;
  for(let i=last;i>=first&&marks<3&&endU-history[i].u<.18;i--){
    const pts=history[i].points,tip=pts.at(-1);if(!tip.blocked)break;
    if(prior){
      begin.copy(tip);end.copy(prior);
      if(begin.distanceToSquared(end)<.12)continue;
      q.copy(pts[0]).sub(begin).normalize().multiplyScalar(.09);
      begin.add(q);end.add(q);stroke(surface,head,begin,end,edge*.28,0xb0dbff,alpha*.87,alpha*.38);
      marks++;
    }
    prior=tip;
  }
}
export function cockpitContact(s,surface,head,reduced){
  const t=s.age/.245;if(t>=1)return;
  const fade=(1-t)*(reduced?.65:1),length=Math.min(s.catchLength,s.followLength,2.7);
  const heat=s.guarded?amber:white;
  begin.copy(s.contact).addScaledVector(s.surfaceNormal,.09);
  for(const sign of [-1,1]){
    end.copy(begin).addScaledVector(s.tangent,sign*length*(.48+.46*t))
      .addScaledVector(s.cutUp,.27+t*.37).addScaledVector(s.surfaceNormal,.17);
    stroke(surface,head,begin,end,.40*fade,heat,fade*.99,.22*fade);
    q.copy(begin).addScaledVector(s.cutUp,sign*Math.min(length,1.17)*(.6+t*.57));
    stroke(surface,head,begin,q,.19*fade,heat,fade*.85,.12*fade);
  }
}
