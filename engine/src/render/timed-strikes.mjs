import * as T from 'three';
import {lightCasting} from './ignition.mjs';
import {cockpitStrike} from './cockpit-strikes.mjs';
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3(),mid=new T.Vector3();
const side=new T.Vector3(),up=new T.Vector3(),dir=new T.Vector3(),p=new T.Vector3(),q=new T.Vector3();
const axis=new T.Vector3(0,1,0),rotation=new T.Quaternion();

const head=new T.Vector3(),forward=new T.Vector3(),other=new T.Vector3(),clipped=new T.Vector3();
let cockpit=false;
function cockpitView(view){
  const eyes=view.renderer?.xr?.isPresenting&&view.renderer.xr.getCamera().cameras;
  cockpit=Boolean(eyes?.length);
  if(!cockpit)return;
  head.setFromMatrixPosition(eyes[0].matrix);
  if(eyes[1])head.add(other.setFromMatrixPosition(eyes[1].matrix)).multiplyScalar(.5);
  head.applyMatrix4(view.rig.matrixWorld);
  forward.set(0,0,-1).transformDirection(eyes[0].matrix).transformDirection(view.rig.matrixWorld);
}
// Keep the blade's light outside the canopy even when the two wrists exchange sides.
export function strikeLine(bucket,a,b,width,color,mode='edge',strength=1){
  if(cockpit){
    const near=1.85,da=other.subVectors(a,head).dot(forward),db=other.subVectors(b,head).dot(forward);
    if(da<near&&db<near)return;
    if(da<near){clipped.lerpVectors(a,b,(near-da)/(db-da));a=clipped;}
    else if(db<near){clipped.lerpVectors(a,b,(near-da)/(db-da));b=clipped;}
  }
  bucket.line(a,b,width,color,mode,strength);
}

function charged(view,s,palette,limited){
  const line=s.current,grip=line[0],tip=line.at(-1),t=s.phaseT;
  dir.subVectors(tip,grip).normalize();rotation.setFromUnitVectors(axis,dir);
  const count=limited?2:3;
  for(let n=0;n<count;n++){
    const f=(t*1.25+n/count)%1;
    p.lerpVectors(grip,tip,f*.94);const rad=(.36+.32*(1-f))*(.48+t*.46);
    view.rings.add(p.x,p.y,p.z,rad,1,rad,palette.ink,rotation);
  }
  strikeLine(view.streaks,grip,tip,.1+t*.14,palette.edge);
  view.flares.add(tip.x,tip.y,tip.z,.36+1.0*t,.36+1.0*t,1,palette.ink,view.facing);
}
// The luminous sail follows the real outside tip across its recorded arc. A raised spine
// and an inner return leave the center open from the pilot's seat and from the chase camera.
const older=Array.from({length:9},()=>new T.Vector3()),newer=Array.from({length:9},()=>new T.Vector3());
const cutAxis=new T.Vector3(),bowRoot=new T.Vector3();
const veilColors=new Map();
function veilColor(style){
  if(!veilColors.has(style.ink)){
    const hue=new T.Color(style.ink),hsl={};hue.getHSL(hsl);
    hue.setHSL((hsl.h+.96)%1,Math.min(.99,hsl.s*1.18),hsl.l*.61);
    veilColors.set(style.ink,hue.getHex());
  }
  return veilColors.get(style.ink);
}
function sword(view,s,surface,style,history,alpha,limited){
  const layers=Math.min(history.length,limited?15:26);
  if(layers<2)return;
  const innerInk=veilColor(style),span=history.at(-1).u-history[0].u;
  const extension=Math.min(1,.27+span*1.64),height=s.reach*(.27+.05*Math.abs(style.tilt))*extension;
  const curl=s.phase==='recover'?1.06:1,facets=style.facets;
  const innerScale=.36+.26*style.inner;
  cutAxis.set(Math.sin(s.yaw)*Math.cos(s.pitch),Math.sin(s.pitch),-Math.cos(s.yaw)*Math.cos(s.pitch));
  let prev=older,row=newer;
  for(let i=0;i<layers;i++){
    const f=i/(layers-1),index=Math.round(f*(history.length-1));
    const pts=history[index].points,grip=pts[0],tip=pts.at(-1);
    const belly=Math.pow(Math.sin(Math.PI*f),.81),fold=belly*height*curl;
    row[0].copy(tip);
    row[1].lerpVectors(grip,tip,1.0-.034*belly);row[1].y+=fold*.40;
    row[2].lerpVectors(grip,tip,1.0-.10*belly);row[2].y+=fold;
    row[3].lerpVectors(grip,tip,1.0-.31*belly);row[3].y+=fold*.78;
    row[4].lerpVectors(grip,tip,1.0-(1-innerScale)*belly);row[4].y+=fold*.14;
    // The inward fold forms a second, shorter crescent whose horns remain inside the
    // pilot's forward view even while the much wider tip passes beyond the canopy.
    bowRoot.copy(grip).addScaledVector(cutAxis,s.reach*.76);
    row[5].lerpVectors(bowRoot,tip,.59);row[5].y+=fold*.22;
    row[6].lerpVectors(bowRoot,tip,.59-.08*belly);row[6].y+=fold*.90;
    row[7].lerpVectors(bowRoot,tip,.59-.19*belly);row[7].y+=fold*.64;
    row[8].lerpVectors(row[2],row[3],.16);row[8].y+=fold*.18;
    if(i){
      const start=(i-1)/(layers-1),end=f,ink=alpha*(.65+.33*Math.sin(Math.PI*(start+end)*.5));
      // Share the transverse light profile across the whole folded crescent.
      // The sharp ridge crosses facet seams and the inner edge fades into the scene.
      surface.quad(prev[0],prev[1],row[0],row[1],style.ink,start,end,ink,ink,0,.15);
      surface.quad(prev[1],prev[2],row[1],row[2],style.ink,start,end,ink,ink,.15,.34);
      surface.quad(prev[2],prev[3],row[2],row[3],style.ink,start,end,ink,ink,.34,.64);
      surface.quad(prev[3],prev[4],row[3],row[4],style.ink,start,end,ink,ink,.64,1);
      surface.quad(prev[5],prev[6],row[5],row[6],innerInk,start,end,ink*.76,ink*.76,0,.32);
      surface.quad(prev[6],prev[7],row[6],row[7],innerInk,start,end,ink*.76,ink*.76,.32,1);
      // Feather the ionized air above the fold, where the two real facets turn away from the eye.
      surface.quad(prev[2],prev[8],row[2],row[8],style.ink,start,end,ink*.79,ink*.79,.31,1);
      strikeLine(view.streaks,prev[6],row[6],(.075+.065*belly)*alpha,style.ink,'edge',.57);
      strikeLine(view.streaks,prev[0],row[0],(.11+.105*belly)*alpha,style.ink,'edge',.85);
      if(facets>=3&&i%3===0){
        p.lerpVectors(prev[1],row[2],.4);q.lerpVectors(row[2],row[3],.80);
        strikeLine(view.streaks,p,q,.11*alpha,style.edge);
      }
    }
    const tmp=prev;prev=row;row=tmp;
  }
  // A thin leading edge shows the present physical weapon. The discharge retracts into the
  // hand during recovery while the curved ionized trail is left at its original positions.
  const cur=history.at(-1).points,retract=s.phase==='recover'?Math.max(0,1-s.phaseT*3.5):1;
  if(retract>.04&&!style.torch){
    p.lerpVectors(cur[0],cur.at(-1),retract);
    strikeLine(view.beams,cur[0],p,(.24+.12*alpha)*retract,style.ink,'edge',alpha);
  }
}
function chain(view,s,surface,style,history,alpha,limited){
  const cur=history.at(-1).points,prior=history[Math.max(0,history.length-(limited?4:5))].points;
  const steps=cur.length-1;
  for(let j=1;j<=steps;j++){
    const f=j/steps;
    a.copy(cur[j-1]);b.copy(cur[j]);dir.subVectors(b,a).normalize();
    side.crossVectors(dir,axis);if(side.lengthSq()<.001)side.set(1,0,0);side.normalize();
    const w=(.28+.28*(1-f))*alpha*(style.facets===2?1.20:1);
    c.copy(a).addScaledVector(side,-w);d.copy(b).addScaledVector(side,-w);
    a.addScaledVector(side,w);b.addScaledVector(side,w);surface.quad(c,a,d,b,style.ink,(j-1)/steps,f,alpha);
    strikeLine(view.streaks,cur[j-1],cur[j],(.20+.17*(1-f))*alpha,style.ink,'edge',alpha);
    if(j<prior.length&&f>.24)surface.quad(prior[j-1],prior[j],cur[j-1],cur[j],style.ink,(j-1)/steps,f,alpha*.29);
    if(j%2===1){rotation.setFromUnitVectors(axis,dir);const r=.46*alpha;view.rings.add(b.x,b.y,b.z,r,1,r,style.ink,rotation);}
  }
  const tip=cur.at(-1);view.flares.add(tip.x,tip.y,tip.z,alpha*2.25,alpha*2.25,1,style.edge,view.facing);
}
function piston(view,s,surface,style,history,alpha,limited){
  const cur=history.at(-1).points,from=cur[0],tip=cur.at(-1);
  dir.subVectors(tip,from).normalize();side.crossVectors(dir,axis);
  if(side.lengthSq()<.001)side.set(1,0,0);side.normalize();up.crossVectors(side,dir);
  rotation.setFromUnitVectors(axis,dir);
  const sections=limited?5:9,bands=limited?3:style.facets+1;
  for(let n=0;n<bands;n++){
    for(let i=0;i<=sections;i++){
      const f=i/sections,angle=n*2*Math.PI/bands+f*(2.04+style.tilt),r=.55+Math.sin(f*Math.PI*.84)*.91;
      mid.lerpVectors(from,tip,f);
      p.copy(mid).addScaledVector(side,Math.cos(angle)*r).addScaledVector(up,Math.sin(angle)*r);
      q.lerpVectors(mid,p,.50);
      if(i)surface.quad(a,b,q,p,style.ink,(i-1)/sections,f,alpha*.83);
      a.copy(q);b.copy(p);
    }
  }
  for(const f of [.47,.82,1]){
    p.lerpVectors(from,tip,f);const rad=(f===1?1.6:.93)*alpha;
    view.rings.add(p.x,p.y,p.z,rad,1,rad,style.edge,rotation);
  }
  strikeLine(view.beams,from,tip,.70*alpha,style.ink,'edge',alpha);
}
export function drawTimedStrikes(view,surface,styleOf,limited,reduced){
  cockpitView(view);
  const cutting=view.run?.actor?.sawEdge;
  if(cutting)lightCasting(view,cutting,styleOf(cutting),strikeLine,cockpit,limited,reduced);
  for(const s of view.run?.swings||[]){
    if(!s||!s.current)continue;
    const style=styleOf(s);
    const mounted=lightCasting(view,s,style,strikeLine,cockpit,limited,reduced);
    if(cockpit){cockpitStrike(view.run,s,surface,head,style,reduced,mounted);continue;}
    if(s.phase==='windup'||s.phase==='drive'){if(!mounted)charged(view,s,style,limited);continue;}
    let tail=s.history;
    const age=s.phase==='recover'?s.phaseT:0;
    const fade=s.action==='blade'?Math.max(0,1-Math.pow(age,2.6)):Math.max(0,1-age*1.48);
    const alpha=fade*(reduced?.85:1);
    if(alpha<.055||!tail.length)continue;
    if(age>0){
      const lost=s.action==='blade'?Math.max(0,age-.44)*.82:age*1.40;
      tail=tail.slice(Math.min(tail.length-1,Math.floor(tail.length*lost)));
    }
    if(s.action==='blade')sword(view,s,surface,style,tail,alpha*(mounted?.53:1),limited);
    else if(mounted)continue;
    else if(s.action==='lash')chain(view,s,surface,style,tail,alpha,limited);
    else piston(view,s,surface,style,tail,alpha,limited);
  }
  return cockpit?head:null;
}
