// The boss of chapter 20 as the harbour sees it: its body (c03-armour.mjs, which comes with the armour of the sortie), the
// pressure sleeves between the cars, the sea it throws up and the wave it sends over the quay.
import {couplers} from './leviathan-couplers.mjs';
import {buildSurge} from './leviathan-surge.mjs';
import * as T from 'three';
import {loadTrain} from './c03-armour.mjs';
import {coreExposure,ratio,sounderPose,tension,wormAnchor} from './sounder.mjs';
import {middle} from './c03-rig.mjs';

const GRAVITY=11;
// A clamp stands on the hull with y away from it and z along the train. Shot loose it is thrown off and drops into the sea.
function clampOf(i){
  const pose=new T.Matrix4(),x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),at=new T.Vector3(),from=new T.Vector3(),way=new T.Vector3();
  const seat=new T.Quaternion(),spin=new T.Quaternion(),axis=new T.Vector3(),one=new T.Vector3(1,1,1);
  let gone=null,held=false;
  return {get dead(){return gone!=null;},
    /** Where it is now, or null: not there yet, or already under water. */
    pose(t,unit,tow,frames){
      if(gone==null){
        if(!unit)return null;
        const p=wormAnchor(t,i,tow),f=frames[middle-2+i].f;
        y.set(p.dir.x,p.dir.y,p.dir.z);z.set(-f.x,-f.y,-f.z);x.crossVectors(y,z).normalize();z.crossVectors(x,y);
        at.set(p.x,p.y,p.z).divideScalar(ratio);pose.makeBasis(x,y,z).setPosition(at);held=true;
        if(unit.hp>0)return pose;
        gone=t;from.copy(at);seat.setFromRotationMatrix(pose);way.copy(y).multiplyScalar(4.4).addScaledVector(z,i===2?-1.4:1.2);way.y+=1.6;
        axis.copy(z).multiplyScalar(i%2?1:-1).addScaledVector(x,.5).normalize();
      }
      const s=t-gone;
      if(!held||s>7)return null;
      at.copy(from).addScaledVector(way,s);at.y-=.5*GRAVITY*s*s*.36;
      if(at.y*ratio<-34)return null;
      return pose.compose(at,spin.setFromAxisAngle(axis,s*(1.1+.35*i)).multiply(seat),one);
    }};
}

// Which car lies between the harbour and the sun, and how much of the light it takes (daylight() in tide-surface.mjs).
function eclipse(bulk){
  let last=null;
  return (frames,t,here)=>{
    const dt=last==null||t<last?1:Math.min(.1,t-last);last=t;
    let car=null;
    for(let i=1;i<21;i++){const f=frames[i];if(f.c.z*ratio<-150&&Math.abs(f.c.x)*ratio<150&&(!car||Math.abs(f.c.x)<Math.abs(car.c.x)))car=f;}
    const over=car?(car.c.y+car.r)*ratio:-99,there=here&&car?T.MathUtils.smoothstep(Math.abs(car.f.x),.5,.86)*T.MathUtils.smoothstep(over,4,40):0,k=1-Math.exp(-3.2*dt);
    if(car){const j=bulk.w<.02?1:k;bulk.x+=(car.c.y*ratio-bulk.x)*j;bulk.y+=(car.c.z*ratio-bulk.y)*j;bulk.z+=(car.r*ratio-bulk.z)*j;}
    bulk.w+=(there-bulk.w)*k;
  };
}

export function buildLeviathan(root,low,bulk=null){
  const surge=buildSurge(root,low),sleeves=couplers(root,low),shade=bulk&&eclipse(bulk);
  const surf=new T.Mesh(new T.RingGeometry(.976,1,low?56:112),new T.MeshBasicMaterial({
    color:0xffb15a,transparent:true,opacity:.76,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}));
  surf.rotation.x=-Math.PI*.5;surf.visible=false;root.add(surf);
  let train=null,closed=false,fallback,sortie=null,heart=null,clamps=null;
  const data=root.userData,prepare=data.prepareEquipment,retire=data.retireLandscape;
  data.prepareEquipment=async(compact,renderer)=>{
    await prepare?.(compact,renderer);
    if(train||closed)return;
    const made=await loadTrain(low);
    if(train||closed){made.dispose();return;}
    train=made;train.group.visible=false;root.add(train.group);train.prepare(renderer);
  };
  data.retireLandscape=()=>{closed=true;retire?.();surge.dispose();train?.dispose();train=null;};
  return r=>{
    const s=r.route,t=r.time,tow=tension(s,t);
    const frames=r.stage.spine??(fallback=sounderPose(t,tow,fallback));
    if(sortie!==r){sortie=r;heart=null;clamps=[1,2,3].map(clampOf);}
    heart=r.units.find(u=>u.id==='c03-core')??heart;
    const front=s?.surge;
    surf.visible=!!front&&front.radius<318;
    if(surf.visible){
      surf.position.set(front.x,.29,front.z);surf.scale.setScalar(Math.max(3,front.radius));
      surf.material.opacity=front.radius>0?.78:.42+.27*Math.sin(t*11);
    }
    surge.update(r.stage.rift,frames,t,tow);
    const here=tow.collapse<1;
    sleeves(frames,t,here);shade?.(frames,t,here);
    if(!train)return;
    train.group.visible=here;
    if(!here)return;
    const holds=[1,2,3].map(i=>r.units.find(u=>u.id==='clasp-'+i)),locks=clamps.map((c,i)=>c.pose(t,holds[i],tow,frames)?.clone()??null);
    train.update(frames,t,{open:heart?(heart.hp<=0?1:coreExposure(t-s.since)):0,collapse:tow.collapse,eye:r.actor,heart,holds,locks,dead:clamps.map(c=>c.dead)});
  };
}
