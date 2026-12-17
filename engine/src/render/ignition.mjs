// Strike geometry in world space. The equipped casting owns the emitter
// locations. The live edge terminates on the same clipped curve as the hit.
import * as T from 'three';
import {wallEntry} from '../engine/space.mjs';
const range=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
const shape=(ink,edge,width,form,fan=0)=>({ink,edge,width,form,fan});
const emit={
  'jb-01':shape(0x29bfff,0xcfffff,.92,'pulse'),
  'jb-02':shape(0x61e2eb,0xebffff,.41,'twin',.076),
  'jb-03':shape(0xff7021,0xfff0b9,1.30,'pile'),
  'jb-04':shape(0xbe66ff,0xffdeff,.47,'cord',.018),
  'jb-05':shape(0xfb387a,0xffefea,.72,'twin',.11),
  'jb-06':shape(0x289aff,0xebffff,1.14,'lance'),
  'jb-07':shape(0x008aff,0xb6fff9,.77,'wing'),
  'jb-08':shape(0x8761ff,0xffecff,1.01,'plasma'),
  'jb-09':shape(0xfe5b21,0xffefad,.78,'chain'),
  'jb-10':shape(0x03efc2,0xe3fff2,.60,'wing',.13),
  'jb-11':shape(0x55b8ff,0xe9fcff,.71,'needle'),
  'jb-12':shape(0xff421e,0xffdd8c,.58,'saber'),
  'jb-13':shape(0xfebd57,0xfffee6,.38,'needle'),
  'jb-14':shape(0xff3822,0xffed97,1.06,'flame')
};
const styles={};
export function discharge(s,style){
  const row=s.installed&&emit[s.partId];
  if(!row)return style;
  return styles[s.partId]??={...style,ink:row.ink,edge:row.edge,torch:row};
}

const corrected=new T.Quaternion(),holder=new T.Quaternion(),twist=new T.Quaternion();
const guide=new T.Vector3(),tool=new T.Vector3(),origin=new T.Vector3();
const dischargeAt=(rig,s)=>rig?.grips?.[s.slot]?.children.find(child=>child.userData.emitters);
// Match the actuator to the leading edge after the shoulder and elbow have
// reached the stroke pose. No animation state is added to the physics frame.
export function carryStroke(rig,body){
  if(!rig.grips||!body.swings)return;
  for(const s of body.sawEdge?[...body.swings,body.sawEdge]:body.swings){
    if(!s?.installed||!s.current?.[1])continue;
    const casing=dischargeAt(rig,s);
    if(!casing)continue;
    const hand=rig.grips[s.slot].parent;
    const t=s.phase==='windup'?ease(range(s.phaseT*1.24)):s.phase==='recover'?1-ease(range(s.phaseT*1.24)):1;
    guide.subVectors(s.current[1],s.current[0]);
    if(guide.lengthSq()<.0001||!t)continue;
    hand.parent.getWorldQuaternion(holder).invert();
    // The wrist moves, so aim from the actual pivot on release. On approach
    // the folded short filament indicates orientation only.
    if(s.phase==='active'&&s.current.length>1){
      hand.getWorldPosition(origin);
      const end=s.action==='lash'?s.current[Math.min(2,s.current.length-1)]:s.current.at(-1);
      if(origin.distanceToSquared(end)>4)guide.subVectors(end,origin);
    }
    guide.normalize().applyQuaternion(holder);
    tool.set(0,0,-1).applyQuaternion(hand.quaternion);
    twist.setFromUnitVectors(tool,guide);
    corrected.copy(twist).multiply(hand.quaternion);
    hand.quaternion.slerp(corrected,t);
  }
}

const socket=new T.Vector3(),forward=new T.Vector3(),side=new T.Vector3(),normal=new T.Vector3();
const start=new T.Vector3(),end=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
const led=new T.Vector3(),tooth=new T.Vector3(),point=new T.Vector3(),tip=new T.Vector3(),wrist=new T.Vector3();
const worldUp=new T.Vector3(0,1,0);
const clip=(stage,a,b)=>{
  const f=wallEntry(a,b,stage);
  if(f>=1)return false;
  b.lerp(a,1-Math.max(0,f-.001));
  return true;
};
const inA=new T.Vector3(),inB=new T.Vector3(),outA=new T.Vector3(),outB=new T.Vector3();
function spine(surface,axis,thickness,head,tail,style,gain,f,k){
  if(!surface)return;
  inA.copy(head).addScaledVector(axis,-thickness*.27);
  outA.copy(head).addScaledVector(axis,thickness*.73);
  inB.copy(tail).addScaledVector(axis,-thickness*(f>.999?.006:.27));
  outB.copy(tail).addScaledVector(axis,thickness*(f>.999?.006:.73));
  surface.quad(inA,outA,inB,outB,style.ink,f-k,f,gain*1.44);
}
function core(view,line,style,gain,time,short,cockpit){
  const {width,ink,edge,form}=style;
  forward.subVectors(end,start);
  const length=forward.length();
  if(length<.012)return;
  forward.multiplyScalar(1/length);
  normal.crossVectors(forward,side);
  if(normal.lengthSq()<.001)normal.crossVectors(forward,worldUp);
  normal.normalize();
  const piston=form==='pile'||form==='lance';
  const sections=short?3:piston?8:6;
  a.copy(start);
  for(let j=1;j<=sections;j++){
    const f=j/sections;
    b.lerpVectors(start,end,f);
    const bend=Math.sin(f*Math.PI);
    if(form==='saber'||form==='wing')b.addScaledVector(normal,.018*length*bend);
    const power=piston?.82+.14*Math.cos(5*f+time*17):.47+.56*bend;
    const w=width*power*(1-.52*Math.pow(f,3));
    if(!cockpit){
      const ribbon=view.melee?.surface;
      spine(ribbon,normal,w*1.32,a,b,style,gain,f,1/sections);
      spine(ribbon,side,w*.73,a,b,style,gain*.87,f,1/sections);
    }
    line(view.beams,a,b,w*(cockpit?.90:.36),ink,'edge',gain*.68);
    line(view.streaks,a,b,w*(cockpit?.25:.103),edge,'edge',gain*.82);
    if(!short&&length>1.2){
      led.copy(a).addScaledVector(normal,w*.31);
      tooth.copy(b).addScaledVector(normal,w*.27*(j===sections?0:1));
      line(view.streaks,led,tooth,w*.063,ink,'edge',gain*.44);
      if(piston||form==='plasma'||form==='flame'){
        const u=f*9.5-time*18;
        led.copy(a).addScaledVector(normal,Math.sin(u)*w*.52).addScaledVector(side,Math.cos(u)*w*.52);
        tooth.copy(b).addScaledVector(normal,Math.sin(u+1.48)*w*.52).addScaledVector(side,Math.cos(u+1.48)*w*.52);
        line(view.streaks,led,tooth,.11,ink,'edge',gain*.9);
      }
    }
    a.copy(b);
  }
  if(form==='chain'||form==='flame'||form==='pulse'){
    const count=short?4:form==='chain'?19:9;
    for(let j=0;j<count;j++){
      const f=((j+.5)/count+time*(form==='pulse'?1.7:.83))%1;
      point.lerpVectors(start,end,f);
      tooth.copy(point).addScaledVector(normal,width*(form==='pulse'?.03:.54+.13*Math.sin(j*7-time*36)))
        .addScaledVector(forward,Math.min(length*(1-f),form==='pulse'?.84:form==='chain'?.38:.66));
      line(view.streaks,point,tooth,form==='pulse'?width*.13:.14,form==='flame'?ink:edge,'edge',gain*.72);
    }
  }
}
export function lightCasting(view,s,style,line,cockpit,limited,reduced){
  const profile=style.torch;
  if(!profile)return false;
  const rig=view.actors?.get('player'),casing=dischargeAt(rig,s);
  if(!casing)return false;
  const r=view.run,stage=r.stage,wire=profile.form==='cord';
  const load=s.phase==='windup'||s.phase==='drive',cold=s.phase==='recover';
  const power=load?(s.phase==='drive'?1:ease(range(s.phaseT*1.2))):cold?1-ease(range(s.phaseT*1.93)):1;
  if(power<.014)return true;
  const time=r.time,ports=casing.userData.emitters;
  const gain=power*(reduced?.68:1)*(cockpit?.77:1);
  casing.updateWorldMatrix(true,false);
  side.set(1,0,0).transformDirection(casing.matrixWorld);
  wrist.setFromMatrixPosition(rig.grips[s.slot].matrixWorld);
  if(wallEntry(s.current[0],wrist,stage)<1)return true;
  for(let i=0;i<ports.length;i++){
    socket.fromArray(ports[i]).applyMatrix4(casing.matrixWorld);
    if(wallEntry(wrist,socket,stage)<1)continue;
    const sign=ports.length===1?0:(i?1:-1);
    if(!cockpit){
      const glow=power*(ports.length>1?.44:.65);
      view.flares.add(socket.x,socket.y,socket.z,glow,glow,1,profile.ink,view.facing);
    }
    start.copy(socket);
    if(load){
      // A faint pilot light grows out of the tip during windup and flares
      // on the closing step. Never extend an attack hitbox in this phase.
      forward.set(0,0,-1).transformDirection(casing.matrixWorld);
      const len=.14+power*power*(s.phase==='drive'?.14+s.phaseT*s.phaseT*.28:.12)*s.reach;
      end.copy(socket).addScaledVector(forward,len).addScaledVector(side,sign*len*profile.fan*.5);
      end.y=Math.max((stage.groundHeight?.(end.x,end.z,r.actor.y)??0)+.2,end.y);
      clip(stage,start,end);core(view,line,profile,gain,time,limited,cockpit);
      continue;
    }
    if(wire){
      // Both contacts follow the flexible curve, converging on one tip.
      for(let j=1;j<s.current.length;j++){
        const f=j/(s.current.length-1);
        end.lerpVectors(socket,s.current[j],power);
        end.addScaledVector(side,sign*(1-f)*(.23+.10*Math.sin(time*22+j*2)));
        const hit=clip(stage,start,end);
        if(start.distanceToSquared(end)<.003)break;
        line(view.beams,start,end,profile.width,profile.ink,'edge',gain);
        line(view.streaks,start,end,profile.width*.35,profile.edge,'edge',gain);
        if(!cockpit&&!limited&&j%2===0)view.flares.add(end.x,end.y,end.z,.81,.81,1,profile.edge,view.facing);
        start.copy(end);
        if(hit)break;
      }
    }else{
      const target=s.current.at(-1);
      end.lerpVectors(socket,target,power);
      if(sign&&!target.blocked)end.addScaledVector(side,sign*Math.min(.68,profile.fan*socket.distanceTo(end)*.55));
      if(!cold&&tip.subVectors(end,socket).dot(guide.subVectors(target,s.current[0]))<0)continue;
      clip(stage,start,end);
      core(view,line,profile,gain,time,limited,cockpit);
    }
    if(!cockpit&&s.phase==='active'){
      const shock=s.current.at(-1).blocked||s.stop>0;
      const span=gain*(shock?2.28:wire?1.3:.64);
      view.flares.add(end.x,end.y,end.z,span,span,1,profile.ink,view.facing);
      if(shock&&!limited){
        for(let k=0;k<6;k++){
          const span=.32+Math.abs(Math.sin(64*time+k*3.7))*.61;
          tip.copy(end).lerp(socket,.035).addScaledVector(side,Math.cos(k*2.4)*span);
          tip.y+=Math.sin(k*2.4)*span;
          line(view.streaks,end,tip,.068,profile.edge,'edge',gain);
        }
      }
    }
  }
  return true;
}
