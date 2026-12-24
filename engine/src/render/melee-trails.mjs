import {fireInk} from './light-strokes.mjs';
import * as T from 'three';
import {discharge} from './ignition.mjs';
import {drawTimedStrikes,strikeLine} from './timed-strikes.mjs';
import {PlasmaRibbons} from './plasma-ribbons.mjs';
import {cockpitContact} from './cockpit-strikes.mjs';
import {fires} from './fire-light.mjs';
import {wallEntry} from '../engine/space.mjs';

const blade={form:'blade',ink:0x46deff,edge:0xcbffff,tilt:.46,inner:.40,facets:1};
const lash={form:'lash',ink:0x709dff,edge:0xc6ffff,tilt:.20,inner:.20,facets:1};
const smash={form:'smash',ink:0x59e0e5,edge:0xe3ffdd,tilt:.12,inner:.36,facets:3};
const types={blade,lash,smash};
const styles={
  commander:{smash:{...smash,ink:0x70c9ff,edge:0xf4e5c3}},
  luna:{blade},
  stella:{smash:{...smash,ink:0xfb8dbe,edge:0xfff5c2,tilt:.66,facets:4}},
  opus:{blade:{...blade,ink:0xec72bd,edge:0xffe7f6,tilt:-.86,inner:.25}},
  rebellion:{lash:{...lash,ink:0x9a85ff,edge:0xeff6ff,tilt:.68}},
  vivace:{blade:{...blade,ink:0x8bf89b,edge:0xdcffe9,tilt:1.05,inner:.59,facets:2}},
  abyss:{blade:{...blade,ink:0x38b1ff,edge:0xaae9ff,tilt:.91,inner:.43},
    lash:{...lash,ink:0x53f3c5,edge:0xd3ffee,tilt:-.20,facets:2}},
  throne:{blade:{...blade,ink:0xb18cfa,edge:0xffefc7,tilt:.72,inner:.18,facets:5}},
};
const worldUp=new T.Vector3(0,1,0),center=new T.Vector3(),perp=new T.Vector3();
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3(),p=new T.Vector3(),q=new T.Vector3();
const lip=new T.Vector3(),priorLip=new T.Vector3();
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));

// Skim the armour tangent. The middle meets the recorded strike and the bright
// wings continue across the exterior after the physical blade has passed.
function drawContactCut(view,s,surface,steps,reduced){
  if(!s.hasContact||s.age>.245)return;
  const n=s.surfaceNormal,out=1.1;
  fires.add(s.contact.x+n.x*out,s.contact.y+n.y*out,s.contact.z+n.z*out,s.guarded?0xff9d49:s.style.ink,4.6*(1-s.age/.245)*(reduced?.45:1),19);
  const t=clamp(s.age/.245),head=Math.min(1,.23+t*2.5),tail=Math.max(-1,-1.04+t*.60);
  const fade=Math.min(1,(1-t)*3.2)*(reduced?.65:1);
  if(s.style.form==='smash'){
    const radius=.64+4.3*Math.sqrt(t),halfSteps=Math.max(5,Math.ceil(steps*.53));
    for(const phase of [.16,Math.PI+.27]){
      for(let i=0;i<=halfSteps;i++){
        const fraction=i/halfSteps,theta=phase+fraction*2.22-.12*t;
        const width=(.19+.51*Math.sin(Math.PI*fraction))*(1-t*.54);
        center.copy(s.contact).addScaledVector(s.surfaceNormal,.20+.72*t);
        perp.copy(s.tangent).multiplyScalar(Math.cos(theta)).addScaledVector(s.cutUp,Math.sin(theta)*.88);
        c.copy(center).addScaledVector(perp,radius-width);d.copy(center).addScaledVector(perp,radius);
        if(i){
          surface.quad(a,b,c,d,s.guarded?0xff9d49:fireInk(s.style.ink),(i-1)/halfSteps,fraction,fade*.86);
          strikeLine(view.streaks,b,d,(reduced?.10:.17)*(1-.4*t),s.guarded?0xffedba:s.style.edge);
        }
        a.copy(c);b.copy(d);
      }
    }
    return;
  }
  for(let i=0;i<=steps;i++){
    const fraction=i/steps,u=tail+(head-tail)*fraction,span=u*(u<0?s.catchLength:s.followLength);
    const arc=Math.abs(u),envelope=Math.pow(Math.sin(Math.PI*fraction),.62);
    const width=(s.style.form==='lash'?.74:1.10)*(.15+.85*envelope)*(1-t*.58);
    center.copy(s.contact).addScaledVector(s.tangent,span)
      .addScaledVector(s.surfaceNormal,.07+.17*Math.abs(span))
      .addScaledVector(s.cutUp,arc*arc*(s.style.form==='lash'?1.64:1.12));
    lip.copy(center);
    c.copy(center).addScaledVector(s.cutUp,-width*(1.24+.15*s.style.facets));
    d.copy(center).addScaledVector(s.cutUp,width*.17);
    if(i){
      const opacity=fade*(.49+.50*envelope);
      surface.quad(a,b,c,d,s.style.ink,(i-1)/steps,fraction,opacity);
      strikeLine(view.streaks,priorLip,lip,(reduced?.12:.21)*(.55+.45*envelope),s.style.edge);
    }
    a.copy(c);b.copy(d);priorLip.copy(lip);
  }
}

function drawDrive(view,s,style,reduced){
  const body=view.run.actor,t=s.phase==='drive'?(.84-.80*s.phaseT):s.phaseT;
  if(!['active','drive'].includes(s.phase)||s.travel<.05||t>=.85||s.stop>0)return;
  const strength=(1-t/.85)**1.4*(reduced?.60:1)*(s.installed?.52:1),cs=Math.cos(s.pitch);
  fires.add(body.x+Math.sin(s.yaw)*1.7,body.y+2.4,body.z-Math.cos(s.yaw)*1.7,style.ink,2.4*strength,14);
  const cy=Math.cos(s.yaw),sy=Math.sin(s.yaw),backX=-sy*cs,backY=-Math.sin(s.pitch),backZ=cy*cs;
  for(const side of [-1,1]){
    p.set(body.x+cy*side*.91+backX*.66,body.y+2.30,body.z+sy*side*.91+backZ*.66);
    const length=.8+7.8*strength;
    q.set(p.x+backX*length+cy*side*.15,p.y+backY*length-.29*strength,p.z+backZ*length+sy*side*.15);
    strikeLine(view.streaks,p,q,.36*strength,style.ink,'exhaust',strength);
    if(!view.seated){const glow=.8+strength*1.07;view.flares.add(p.x,p.y,p.z,glow,glow,1,style.ink,view.facing);}
  }
}
export class MeleeTrails{
  constructor(scene){
    this.surface=new PlasmaRibbons(scene,'melee-plasma-surfaces',520,true);
    this.scars=Array.from({length:8},()=>({contact:new T.Vector3(),surfaceNormal:new T.Vector3(),
      tangent:new T.Vector3(),cutUp:new T.Vector3(),age:1,hasContact:false}));
  }
  reset(){for(const scar of this.scars)scar.hasContact=false;this.surface.finish();}
  contact(e,stage){
    const style=styles[e.frameId]?.[e.action]??types[e.action];
    if(!style||!e.tangent||e.swingId==null)return;
    const s=this.scars.find(v=>!v.hasContact)||this.scars.reduce((x,y)=>x.age>y.age?x:y);
    s.style=style;s.id=e.swingId;s.age=0;s.hasContact=true;s.guarded=e.guarded;
    s.contact.copy(e.pos);s.surfaceNormal.copy(e.normal).normalize();s.tangent.copy(e.tangent);
    s.tangent.addScaledVector(s.surfaceNormal,-s.tangent.dot(s.surfaceNormal));
    if(s.tangent.lengthSq()<.001)s.tangent.crossVectors(worldUp,s.surfaceNormal);
    if(s.tangent.lengthSq()<.001)s.tangent.set(1,0,0);
    s.tangent.normalize();s.cutUp.crossVectors(s.surfaceNormal,s.tangent).normalize();
    if(s.cutUp.dot(worldUp)<0)s.cutUp.negate();
    const span=style.form==='lash'?7.8:6.7;
    for(const [sign,key,length] of [[-1,'catchLength',span*.86],[1,'followLength',span]]){
      p.copy(s.contact).addScaledVector(s.surfaceNormal,.11);
      q.copy(p).addScaledVector(s.tangent,sign*length).addScaledVector(s.surfaceNormal,.17*length).addScaledVector(s.cutUp,1.3);
      s[key]=length*Math.min(1,wallEntry(p,q,stage));
    }
  }
  update(view,dt,limited,reduced){
    const style=s=>discharge(s,styles[s.frame]?.[s.action]??types[s.action]);
    const head=drawTimedStrikes(view,this.surface,style,limited,reduced);
    this.surface.setFlow(view.run?.time??0,reduced,Boolean(head));
    const drive=view.run?.swings?.find(s=>(s?.phase==='active'||s?.phase==='drive')&&s.travel>.05);
    if(drive&&!head)drawDrive(view,drive,style(drive),reduced);
    for(const s of this.scars){
      if(!s.hasContact)continue;
      if(head)cockpitContact(s,this.surface,head,reduced);
      else drawContactCut(view,s,this.surface,reduced?8:limited?12:19,reduced);
      s.age+=dt;if(s.age>=.245)s.hasContact=false;
    }
    this.surface.finish();
  }
}
