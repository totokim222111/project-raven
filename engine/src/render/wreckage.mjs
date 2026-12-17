import * as T from 'three';
import {Instances} from './instances.mjs';
import {ReactorBursts} from './reactor-burst.mjs';
import {bossCollapse,buckle,fractureHinges,separatedParts} from './boss-collapse.mjs';
import {seeded,terrainHeight,wallEntry} from '../engine/space.mjs';
const pos=new T.Vector3(),from=new T.Vector3(),turn=new T.Euler(),attitude=new T.Quaternion();
const world=new T.Matrix4(),inverseParent=new T.Matrix4(),partSize=new T.Vector3();
const up=new T.Vector3(0,1,0);
const paints={spam:[0x985c44,0xd3895f,0x45545b],drone:[0xcf8b39,0xe0b563,0x47535b],bulwark:[0x667a84,0xa89b7d,0x49474c],shrimp:[0x985448,0xf2b075,0x414450]};
const vec=(x,y,z)=>new T.Vector3(x,y,z);
function land(p,stage,priorY,dt){
  from.copy(p.position);p.velocity.y-=22*dt;p.position.addScaledVector(p.velocity,dt);
  const floor=terrainHeight({x:p.position.x,y:priorY+.3,z:p.position.z,radius:p.radius},stage)+p.radius*.28;
  if(p.position.y>floor&&wallEntry(from,p.position,stage)<1){
    p.position.x=from.x;p.position.z=from.z;p.velocity.x*=-.24;p.velocity.z*=-.24;
  }
  if(p.position.y<=floor){
    const hard=p.velocity.y < -4;p.position.y=floor;p.velocity.y=hard?-p.velocity.y*.23:0;
    const friction=Math.exp(-5.1*dt);p.velocity.x*=friction;p.velocity.z*=friction;
    p.spin.multiplyScalar(Math.exp(-4.1*dt));return true;
  }
  return false;
}
export class Wreckage{
  constructor(scene){
    this.scene=scene;this.hulls=new Map();this.fragments=[];this.reactors=new ReactorBursts(scene);
    const plate=new T.CylinderGeometry(.58,.43,.44,5,1,false);
    this.plates=new Instances(scene,plate,new T.MeshStandardMaterial({roughness:.75,metalness:.45}),128);
    this.plates.mesh.name='detached-armor-plates';
  }
  release(hull){
    for(const {node,rest} of hull.hinges)node.rotation.copy(rest);
    for(const p of hull.parts){p.mesh.position.copy(p.localPosition);p.mesh.quaternion.copy(p.localRotation);p.mesh.scale.copy(p.localScale);}
    hull.rig.root.scale.copy(hull.restScale);
    hull.disposeArmor?.(hull.rig);
    hull.rig.root.visible=false;hull.rig.shadow.visible=false;this.scene.remove(hull.rig.root,hull.rig.shadow);
    this.hulls.delete(hull.id);
  }
  reset(){for(const h of this.hulls.values())this.release(h);this.fragments.length=0;this.plates.end();this.reactors.clear();}
  capture(e,rig,stage,disposeArmor){
    if(!rig||!e.model||this.hulls.has(e.id))return;
    const collapse=bossCollapse(e);
    if(e.type==='shellShed'&&!collapse)return;
    rig.pendingArmor=null; // Freeze the skin that the pilot actually saw at the killing hit.
    this.reactors.ignite(e,collapse);
    const seed=Array.from(e.id).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),1147),rnd=seeded(seed);
    const hull={id:e.id,rig,model:e.model,captain:e.impactClass==='warden',collapse,disposeArmor,hinges:fractureHinges(rig,collapse),
      restScale:rig.root.scale.clone(),startPitch:rig.root.rotation.x,startRoll:rig.root.rotation.z,
      parts:[],age:0,hold:e.feedback?.stop??0,position:vec(e.pos.x,e.height,e.pos.z),velocity:vec(e.velocity.x*.34,Math.min(3,e.velocity.y*.21)+1.2,e.velocity.z*.34),
      yaw:-e.yaw,radius:e.radius*.52,spin:vec(0,0,0),tilt:(rnd()<.5?-1:1)*(.84+rnd()*.54),ground:false,settled:0,heavy:e.heavy||e.boss,bottomed:false,stage};
    this.hulls.set(e.id,hull);if(!rig.root.parent)this.scene.add(rig.root,rig.shadow);
    rig.root.visible=true;rig.root.position.copy(hull.position);rig.root.rotation.y=hull.yaw;
    for(const [i,mesh] of separatedParts(rig,collapse).entries()){
      const delay=collapse?(collapse.shed?.12+i*.21:.16+i*.27):0;
      const part={mesh,delay,active:false,
        localPosition:mesh.position.clone(),localRotation:mesh.quaternion.clone(),localScale:mesh.scale.clone(),
        position:new T.Vector3(),rotation:new T.Euler(),scale:new T.Vector3(),velocity:new T.Vector3(),
        kick:2.3+rnd()*3.3,lift:2.6+rnd()*2.3,escape:i%2?1:-1,
        radius:rig.shield===mesh?1.8:1.1,spin:vec(rnd()-.4,rnd()-.5,rnd()-.42).multiplyScalar(3.7)};
      hull.parts.push(part);
    }
    if(collapse?.shed)return;
    this.scatter(e,collapse?.palette??paints[e.model]??paints.spam,rnd,hull.velocity);
  }
  scatter(e,palette,rnd=seeded(7503),momentum=pos.set(0,0,0)){
    const count=e.boss?18:e.heavy?12:7;
    for(let n=0;n<count;n++){
      const theta=rnd()*Math.PI*2,mass=.27+rnd()*(e.heavy?.74:.48),r=e.radius*(.25+rnd()*.39);
      const position=vec(e.pos.x+Math.cos(theta)*r,e.pos.y+(rnd()-.4)*e.radius*.65,e.pos.z+Math.sin(theta)*r);
      const velocity=vec(Math.cos(theta)*(3.4+7*rnd()),3.7+rnd()*8.,Math.sin(theta)*(3.4+7*rnd())).addScaledVector(momentum,.43);
      // Keep the ejected plates out of the volume a spectator can lean into.
      if(e.clearSeat){
        const x=e.clearSeat.x-position.x,z=e.clearSeat.z-position.z;
        const towards=Math.max(0,x*velocity.x+z*velocity.z)/Math.max(.01,x*x+z*z);
        velocity.x-=x*towards;velocity.z-=z*towards;
        velocity.multiplyScalar(.72);
      }
      this.fragments.push({position,velocity,spin:vec(rnd()-.5,rnd()-.5,rnd()-.5).multiplyScalar(12),
        rotation:vec(rnd(),rnd(),rnd()),size:vec(mass*(.9+rnd()),mass*.65,mass*(.7+rnd())).multiplyScalar(e.clearSeat?.48:1),radius:mass,age:0,life:2.35+rnd(),color:palette[n%palette.length]});
    }
    if(this.fragments.length>128)this.fragments.splice(0,this.fragments.length-128);
  }
  updateHulls(view,dt,stage,eyes=0){
    for(const h of this.hulls.values()){
      const hold=Math.min(h.hold,dt);h.hold-=hold;
      if(hold===dt){
        if(view.traffic.watch?.wreck(h,view.run.time,view.hullFrusta,eyes,view.flightBudget)||
          eyes&&view.flightBudget&&!h.rig.reviewArmor&&view.traffic.addPosed(h.model,h.rig,h.captain,view.hullFrusta,eyes))h.rig.root.visible=false;
        continue;
      }
      h.age+=dt-hold;
      const c=h.collapse,shed=c?.shed,down=-h.velocity.y,contact=!shed&&land(h,stage,h.position.y,dt);
      if(shed)h.position.addScaledVector(h.velocity,dt*Math.exp(-4*h.age));
      if(contact&&!h.ground){h.ground=true;if(down>4)view.puff(h.position,0xb0a58c,8,h.radius*.52,4.2);}
      if(h.ground)h.settled+=dt;
      const sink=Math.max(0,h.settled-1.55)*1.7,p=Math.min(1,h.age/(c?.seconds??(h.rig.shield?1.22:.82)));
      const eased=p*p*(3-2*p),fade=shed?1-T.MathUtils.smoothstep(h.age,.60,1.80):1;
      if(h.heavy&&!h.bottomed&&contact&&(down>8||p>=.78)){
        h.bottomed=true;
        const strike={x:h.position.x+Math.cos(h.yaw)*h.radius*Math.sign(h.tilt),y:h.position.y,z:h.position.z-Math.sin(h.yaw)*h.radius*Math.sign(h.tilt)};
        view.puff(strike,0x9e9790,7,h.radius*.34,2.35);
        view.onWreckImpact?.({type:'wreckGround',id:h.id,pos:strike,shield:!!h.rig.shield});
      }
      if((shed&&h.age>=1.80)||h.settled>3.0||h.age>6.5){this.release(h);continue;}
      const {root,shadow}=h.rig;
      root.position.copy(h.position);root.position.y-=sink;
      const pitch=c?c.pitch:-.21,roll=c?c.roll*Math.sign(h.tilt):h.tilt;
      root.rotation.set(T.MathUtils.lerp(h.startPitch,pitch,eased),h.yaw+h.tilt*p*.19,T.MathUtils.lerp(h.startRoll,roll,eased));
      if(shed)root.scale.copy(h.restScale).multiplyScalar(Math.max(.006,fade));
      buckle(h.hinges,h.age);
      if(h.rig.pilot)h.rig.airframe.bindUpdate();
      for(const f of h.parts){
        if(h.age<f.delay)continue;
        f.mesh.parent.updateWorldMatrix(true,false);
        if(!f.active){
          f.mesh.updateWorldMatrix(false,false);
          f.mesh.matrixWorld.decompose(f.position,attitude,f.scale);f.rotation.setFromQuaternion(attitude);
          f.velocity.copy(f.position).sub(h.position);f.velocity.y=0;
          if(f.velocity.lengthSq()<.04)f.velocity.set(f.escape*Math.cos(h.yaw),0,-f.escape*Math.sin(h.yaw));
          f.velocity.normalize().multiplyScalar(f.kick*(shed?1.45:1)).addScaledVector(h.velocity,.51);
          f.velocity.y=f.lift;f.active=true;
        }
        const step=Math.min(dt,h.age-f.delay);
        if(shed){f.position.addScaledVector(f.velocity,step);f.velocity.multiplyScalar(Math.exp(-1.9*step));}
        else land(f,stage,f.position.y,step);
        f.rotation.x+=f.spin.x*step;f.rotation.y+=f.spin.y*step;f.rotation.z+=f.spin.z*step;
        pos.copy(f.position);pos.y-=sink*.48;attitude.setFromEuler(f.rotation);
        partSize.copy(f.scale).multiplyScalar(shed?1-T.MathUtils.smoothstep(h.age,.88,1.80):1);
        world.compose(pos,attitude,partSize);
        // The joint still belongs to the fleet palette. Express its free-flight pose in its moving parent's space.
        inverseParent.copy(f.mesh.parent.matrixWorld).invert().multiply(world).decompose(f.mesh.position,f.mesh.quaternion,f.mesh.scale);
      }
      root.visible=true;
      if(view.traffic.watch?.wreck(h,view.run.time,view.hullFrusta,eyes,view.flightBudget)||
          eyes&&view.flightBudget&&!h.rig.reviewArmor&&view.traffic.addPosed(h.model,h.rig,h.captain,view.hullFrusta,eyes))root.visible=false;
      shadow.visible=!shed;
      if(shadow.visible){
        shadow.position.set(h.position.x,.085+terrainHeight({x:h.position.x,y:h.position.y,z:h.position.z,radius:h.radius},stage),h.position.z);
        if(eyes&&view.flightBudget&&view.flightShadows.count<view.flightShadows.instanceMatrix.count){
          shadow.updateMatrix();view.flightShadows.setMatrixAt(view.flightShadows.count++,shadow.matrix);shadow.visible=false;
        }
      }
    }
  }
  updateDebris(view,dt,stage){
    for(let i=this.fragments.length-1;i>=0;i--){
      const f=this.fragments[i];f.age+=dt;if(f.age>=f.life){this.fragments.splice(i,1);continue;}
      land(f,stage,f.position.y,dt);f.rotation.addScaledVector(f.spin,dt);
      turn.set(f.rotation.x,f.rotation.y,f.rotation.z);attitude.setFromEuler(turn);
      pos.copy(f.position).addScaledVector(up,-Math.max(0,f.age-f.life+.4)*1.4);
      this.plates.add(pos.x,pos.y,pos.z,f.size.x,f.size.y,f.size.z,f.color,attitude);
    }
    this.plates.end();this.reactors.update(view,dt,view.lowMotion||view.quality==='low'||view.renderer.xr.isPresenting);
  }
}
