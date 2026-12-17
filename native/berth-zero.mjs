import * as T from 'three';
import './adversaries.mjs';
import {prepareOpposition} from '../render/field-frame.mjs';
import {castDrive} from './cast-drive.mjs';
import {giantPose,socket,interceptAt} from './closed-loop.mjs';
import {axle} from './cast-rig.mjs';
import {lightVeil} from './socket-radiance.mjs';

export async function berthZero(root,low){
  await prepareOpposition(!low,false);
  const group=new T.Group();group.name='Berth zero · vacant seat';root.add(group);
  const cast=new T.Group(),flares=[];
  group.add(cast);
  const drive=castDrive(cast,low,flares);
  const brass=new T.MeshStandardMaterial({color:0x785341,metalness:.59,roughness:.32});
  const white=new T.MeshBasicMaterial({color:new T.Color(3.4,4.66,5.28)});
  const mesh=(g,m,parent=group)=>{const o=new T.Mesh(g,m);parent.add(o);return o;};
  const obj=new T.Object3D();
  const collars=[-1,1].map(side=>{
    const lamp=mesh(new T.TorusGeometry(4.8,.39,5,low?12:32,Math.PI*1.68),
      new T.MeshBasicMaterial({color:new T.Color(3.1,1.37,.31)}));
    lamp.rotation.y=side*.16;
    const inner=mesh(new T.TorusGeometry(3.85,.23,5,low?12:32,Math.PI*1.38),lamp.material,lamp);
    inner.rotation.z=3.55;
    return lamp;
  });
  const veil=lightVeil(cast,flares);
  // One beam crosses the berth from the distant unit. Its origin and the
  // impact shock share the same socket used by the targeted hitbox.
  const ray=mesh(new T.CylinderGeometry(1,1,1,10),white);
  const haze=mesh(new T.CylinderGeometry(1,1,1,10),new T.MeshBasicMaterial({color:0x69fff6,
    transparent:true,opacity:.27,depthWrite:false,blending:T.AdditiveBlending}));
  const flash=mesh(new T.SphereGeometry(1,16,10),new T.MeshBasicMaterial({
    color:new T.Color(3,1.15,.4),transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  const wave=mesh(new T.TorusGeometry(1,.018,4,64),new T.MeshBasicMaterial({
    color:0xaaffef,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  const count=low?28:91;
  const ash=new T.InstancedMesh(new T.DodecahedronGeometry(1),brass,count);
  ash.frustumCulled=false;group.add(ash);
  const up=new T.Vector3(0,1,0),p=new T.Vector3(),q=new T.Vector3(),dir=new T.Vector3();
  const prev=root.userData.retireLandscape;
  root.userData.retireLandscape=()=>{
    ash.dispose();drive.dispose();cast.traverse(o=>{if(o.isInstancedMesh)o.dispose();});veil.dispose();prev?.();
  };
  group.visible=false;
  return run=>{
    const s=run.route,step=s?.step;
    group.visible=!!(step?.cast||step?.cut);
    if(!group.visible)return;
    const fall=step.cut?s.elapsed:0,t=step.cut?s.hitAt:s.elapsed;
    const at=giantPose(t,fall,s.failedDrive),age=fall-1.85;
    for(let i=0;i<2;i++){
      const part=run.units.find(u=>u.id===(i?'cast-right':'cast-left')),lamp=collars[i];
      lamp.visible=!step.cut&&part?.hp>0&&!part.departed;
      if(!lamp.visible)continue;
      lamp.position.copy(axle(at,i?1:-1));lamp.rotation.z=t*(i?1:-1);
      const held=part===run.target;
      if(held)lamp.material.color.setRGB(.13,3.44,2.91);
      else lamp.material.color.setRGB(3,1.15*(part.hp/part.maxHp),.13);
    }
    cast.position.set(at.x,at.y,at.z);cast.rotation.x=at.pitch;
    cast.visible=age<5.3;
    drive(run.time,s.castAim??s.lastCam,fall,at);
    cast.updateWorldMatrix(true,true);veil.update();
    ray.visible=haze.visible=step.cut&&age>-.24&&age<.34;
    flash.visible=wave.visible=age>=0&&age<1.44;
    ash.visible=age>0&&age<4.5;
    if(!step.cut)return;
    p.copy(interceptAt(fall));q.copy(socket(t,true,0,s.failedDrive));
    if(ray.visible){
      dir.subVectors(q,p);
      const v=T.MathUtils.smoothstep(age,-.24,0);
      ray.position.copy(p).addScaledVector(dir,.5*v);
      ray.scale.set(.74,dir.length()*v,.74);
      ray.quaternion.setFromUnitVectors(up,dir.normalize());
      haze.position.copy(ray.position);haze.quaternion.copy(ray.quaternion);
      haze.scale.set(3.75,ray.scale.y,3.75);
      haze.material.opacity=.37*(1-T.MathUtils.smoothstep(age,0,.34));
    }
    if(flash.visible){
      flash.position.copy(q);flash.scale.setScalar(9+29*age);
      wave.position.copy(q);wave.scale.setScalar(4+72*age);wave.rotation.set(-.69,0,.23);
      flash.material.opacity=1-T.MathUtils.smoothstep(age,0,.81);
      wave.material.opacity=1-T.MathUtils.smoothstep(age,.28,1.44);
    }
    if(ash.visible){
      for(let i=0;i<count;i++){
        const a=i*2.39996,v=12+9*Math.sin(5.12*i)+i%13;
        obj.position.set(q.x+Math.sin(a)*age*v,q.y+(4+i%21)*age-15*age*age,q.z+Math.cos(a)*age*v);
        obj.rotation.set(i+age*2.7,a+age*3.6,a);obj.scale.set(.45+i%6*.37,.29+i%4*.15,.31+i%9*.28);
        obj.updateMatrix();ash.setMatrixAt(i,obj.matrix);
      }
      ash.instanceMatrix.needsUpdate=true;
    }
  };
}

