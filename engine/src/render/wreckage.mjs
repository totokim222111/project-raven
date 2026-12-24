import * as T from 'three';
import {ArmorScrap} from './armor-scrap.mjs';
import {hullScraps} from './rival-catalog.mjs';
import {walkerPaint,wingPaint} from './watch-joints.mjs';
import {BurnMarks} from './burn-marks.mjs';
import {WreckRest} from './wreck-rest.mjs';
import {ReactorBursts} from './reactor-burst.mjs';
import {bossCollapse,buckle,fractureHinges,separatedParts} from './boss-collapse.mjs';
import {seeded,terrainHeight,wallEntry} from '../engine/space.mjs';
const pos=new T.Vector3(),from=new T.Vector3(),turn=new T.Euler(),attitude=new T.Quaternion();
const world=new T.Matrix4(),inverseParent=new T.Matrix4(),partSize=new T.Vector3();
const slide=new T.Vector3(),middle={x:0,y:0,z:0,radius:0};
// The hull stands on its lowest point from the first frame of the fall, and once the script lets go it rolls until it lies.
function rests(h,p,dt,stage){
  const {rest,rig:{root}}=h,ground=h.position.y-h.radius*.28,y0=root.position.y;
  middle.radius=h.radius*.2;
  const floor=h.ground?(x,y,z)=>{
    middle.x=h.position.x+x;middle.y=y0+y+.3;middle.z=h.position.z+z;
    const d=terrainHeight(middle,stage)-ground;
    return d>.9?0:d<-.9?-9:d; // A wall is not a floor, and past the edge of a deck there is nothing to lie on.
  }:null;
  if(rest.free||p>=.8&&h.ground){
    if(!rest.free){rest.free=true;h.lie.copy(root.quaternion);}
    rest.settle(h.lie,dt,floor,slide);
    h.position.x+=slide.x;h.position.z+=slide.z;root.quaternion.copy(h.lie);
  }else{rest.follow(root.quaternion,dt);rest.read(root.quaternion,floor);}
  const w=T.MathUtils.smoothstep(h.age,0,.35),step=h.ground?T.MathUtils.clamp(rest.flat-rest.low,-.9,.9):0;
  h.bump=(h.bump??0)+(step-(h.bump??0))*(1-Math.exp(-12*dt));
  h.lift0??=h.ground?-h.radius*.28:0;
  root.position.set(h.position.x,h.position.y+T.MathUtils.lerp(h.lift0,-h.radius*.28-rest.flat+h.bump-.07,w),h.position.z);
}
const corner=new T.Vector3(),toRoot=new T.Matrix4(),piece=new T.Box3();
/** What stays together of a hull without bones, as one box in the space of its root. */
function bodyBox(root,torn){
  const box=new T.Box3();root.updateWorldMatrix(true,true);const back=root.matrixWorld.clone().invert();
  const walk=o=>{
    if(torn.includes(o)||!o.visible)return;
    if(o.isMesh&&o.geometry?.attributes.position){
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      box.union(piece.copy(o.geometry.boundingBox).applyMatrix4(toRoot.multiplyMatrices(back,o.matrixWorld)));
    }
    for(const child of o.children)walk(child);
  };
  walk(root);return box.isEmpty()?null:box;
}
/** How far the underside of that box lies above the root, as the root is turned now. The corners of a box are never quite filled. */
function lowest(box,root){
  let low=Infinity;
  for(let i=0;i<8;i++){
    corner.set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).multiply(root.scale).applyQuaternion(root.quaternion);
    low=Math.min(low,corner.y);
  }
  box.getCenter(corner).multiply(root.scale).applyQuaternion(root.quaternion);
  return corner.y+(low-corner.y)*.72;
}
const up=new T.Vector3(0,1,0),along=new T.Vector3(),flat=new T.Vector3(),tip=new T.Quaternion();
const paints={spam:[0x985c44,0xd3895f,0x45545b],drone:[0xcf8b39,0xe0b563,0x47535b],bulwark:[0x667a84,0xa89b7d,0x49474c],shrimp:[0x985448,0xf2b075,0x414450]};
const vec=(x,y,z)=>new T.Vector3(x,y,z);
// The pieces carry the paint of the machine they came off.
const liveries=new Map();
function coatOf(e,rig,collapse){
  const own=hullScraps(rig?.hull?rig.pilot:null),w=rig?.watched;
  if(own)return own;
  if(!w)return collapse?.palette??paints[e.model]??paints.spam;
  const key=w.model+w.role;
  if(!liveries.has(key))liveries.set(key,(w.model==='tern'?wingPaint:walkerPaint)[w.role].slice(0,3).map(c=>new T.Color().setRGB(...c)));
  return liveries.get(key);
}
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
// Tons of steel meeting the deck push the dust out sideways, low and fast.
// A torn limb comes to rest lying along the deck, not standing on its joint.
function layDown(rotation,dt){
  attitude.setFromEuler(rotation);along.copy(up).applyQuaternion(attitude);
  flat.set(along.x+.02*Math.sign(along.x||1),along.y*Math.exp(-7*dt),along.z).normalize();
  rotation.setFromQuaternion(attitude.premultiply(tip.setFromUnitVectors(along,flat)));
}
function kickDust(view,at,reach,lean){
  const n=lean?3:7;
  for(let i=0;i<n;i++){
    const a=(i+Math.random()*.6)*Math.PI*2/n,push=reach*(1.5+Math.random());
    view.fx?.push({kind:'smoke',p:{x:at.x+Math.cos(a)*reach*.45,y:at.y+.32,z:at.z+Math.sin(a)*reach*.45},
      v:{x:Math.cos(a)*push,y:.5+Math.random()*.6,z:Math.sin(a)*push},size:reach*(.8+Math.random()*.5),life:1.15,max:1.15,color:0x8f8779,deck:at.y});
  }
}
export class Wreckage{
  constructor(scene){
    this.scene=scene;this.hulls=new Map();this.fragments=[];this.reactors=new ReactorBursts(scene);
    this.plates=new ArmorScrap(scene,128);this.burns=new BurnMarks(scene);
  }
  release(hull){
    hull.rest?.letGo();
    for(const {node,rest} of hull.hinges)node.rotation.copy(rest);
    for(const p of hull.parts){p.mesh.position.copy(p.localPosition);p.mesh.quaternion.copy(p.localRotation);p.mesh.scale.copy(p.localScale);}
    hull.rig.root.scale.copy(hull.restScale);
    if(hull.rig.hull)Object.assign(hull.rig.signal,{dark:0,lamp:0,damage:0});
    hull.disposeArmor?.(hull.rig);
    hull.rig.root.visible=false;hull.rig.shadow.visible=false;this.scene.remove(hull.rig.root,hull.rig.shadow);
    this.hulls.delete(hull.id);
  }
  reset(){for(const h of this.hulls.values())this.release(h);this.fragments.length=0;this.plates.end();this.reactors.clear();this.burns.clear();}
  capture(e,rig,stage,disposeArmor){
    if(!rig||!e.model||this.hulls.has(e.id))return;
    const collapse=bossCollapse(e);
    if(e.type==='shellShed'&&!collapse)return;
    rig.pendingArmor=null; // Freeze the skin that the pilot actually saw at the killing hit.
    this.reactors.ignite(e,collapse);
    const seed=Array.from(e.id).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),1147),rnd=seeded(seed);
    // A line hull folds at its joints like a named boss, without the long collapse around it.
    const hull={id:e.id,rig,model:e.model,captain:e.impactClass==='warden',collapse,disposeArmor,hinges:fractureHinges(rig,collapse??rig.stature),
      restScale:rig.root.scale.clone(),startPitch:rig.root.rotation.x,startRoll:rig.root.rotation.z,
      parts:[],age:0,hold:e.feedback?.stop??0,position:vec(e.pos.x,e.height,e.pos.z),velocity:vec(e.velocity.x*.34,Math.min(3,e.velocity.y*.21)+1.2,e.velocity.z*.34),
      yaw:-e.yaw,radius:e.radius*.52,spin:vec(0,0,0),tilt:(rnd()<.5?-1:1)*(.84+rnd()*.54),ground:false,settled:0,heavy:e.heavy||e.boss,bottomed:false,stage};
    // Only so many big wrecks lie about at once. The oldest makes room.
    const lying=[...this.hulls.values()].filter(h=>h.stays&&!h.leave);if(lying.length>1)lying[0].leave=true;
    this.hulls.set(e.id,hull);if(!rig.root.parent)this.scene.add(rig.root,rig.shadow);
    rig.root.visible=true;rig.root.position.copy(hull.position);rig.root.rotation.y=hull.yaw;
    for(const [i,mesh] of separatedParts(rig,collapse).entries()){
      const delay=collapse?(collapse.shed?.12+i*.21:.16+i*.27):rig.hull?.10+i*.24:0;
      const part={mesh,delay,active:false,
        localPosition:mesh.position.clone(),localRotation:mesh.quaternion.clone(),localScale:mesh.scale.clone(),
        position:new T.Vector3(),rotation:new T.Euler(),scale:new T.Vector3(),velocity:new T.Vector3(),
        kick:2.3+rnd()*3.3,lift:2.6+rnd()*2.3,escape:i%2?1:-1,
        radius:rig.hull?1.35*rig.unitScale:rig.shield===mesh?1.8:1.1,spin:vec(rnd()-.4,rnd()-.5,rnd()-.42).multiplyScalar(3.7)};
      hull.parts.push(part);
    }
    if(collapse?.shed)return;
    const w=rig.watched;
    // Of a drone only the pod comes down in one piece. Its wings have left by then.
    if(w)hull.box=w.model==='tern'?new T.Box3(vec(-.17*w.scale,w.center-.13*w.scale,-.26*w.scale),vec(.17*w.scale,w.center+.13*w.scale,.26*w.scale)):null;
    else if(!rig.hull)hull.box=bodyBox(rig.root,hull.parts.map(p=>p.mesh));
    if(rig.hull&&rig.airframe.footing){
      hull.rest=new WreckRest(rig.airframe,rig.hullBones,hull.parts.map(p=>p.mesh),rig.unitScale);
      hull.tilt=-Math.abs(hull.tilt); // It goes down on the side that has lost its arm.
      hull.lie=rig.root.quaternion.clone();
    }
    this.scatter(e,coatOf(e,rig,collapse),rnd,hull.velocity);
  }
  scatter(e,palette,rnd=seeded(7503),momentum=pos.set(0,0,0)){
    const count=e.boss?18:e.heavy?12:7;
    for(let n=0;n<count;n++){
      // A few whole plates, many scraps.
      const theta=rnd()*Math.PI*2,mass=.20+rnd()**2.2*(e.boss?1.15:e.heavy?.86:.62),r=e.radius*(.25+rnd()*.39);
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
        rotation:vec(rnd(),rnd(),rnd()),size:vec(mass*(1.1+rnd()*.9),.035+mass*.045,mass*(.75+rnd()*.75)).multiplyScalar(e.clearSeat?.48:1),radius:mass*.5,age:0,life:2.9+rnd()*1.6,
        color:palette[n%7===3?2:n%3===2?1:0],seed:rnd(),hot:.45+.55*rnd(),trail:n<(e.boss?4:e.heavy?2:0)?0:-1});
    }
    if(this.fragments.length>128)this.fragments.splice(0,this.fragments.length-128);
  }
  updateHulls(view,dt,stage,eyes=0){
    // `eyes` counts views: one on a desktop, two in a headset. `lean` is what decides how much smoke there may be.
    const headset=!!view.renderer?.xr?.isPresenting,lean=headset||view.quality==='low'||!!view.lowMotion;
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
      if(contact&&!h.ground){h.ground=true;if(down>4){view.puff(h.position,0xb0a58c,8,h.radius*.52,4.2);kickDust(view,h.position,h.radius*1.15,lean);}}
      if(h.ground)h.settled+=dt;
      // On a desktop a big hull is left to burn where it fell. A headset cannot spare the triangles once the next one arrives.
      const roomy=!!h.rig.hull&&h.heavy&&!shed&&!headset&&view.quality!=='low'&&(view.governor?.tier??3)>=2;if(roomy&&h.ground)h.stays=true;
      // Nobody should find the eye inside a wreck.
      if(h.stays&&!h.leave&&h.rest&&h.settled>2.5&&view.eyeCenter){
        const {heart,size}=h.rest,e=view.eyeCenter;
        if(Math.hypot(e.x-h.position.x-heart.x,e.z-h.position.z-heart.z)<size*.6+1&&e.y<h.position.y+size*.7)h.leave=true;
      }
      if(h.stay==null||h.leave&&h.stay>h.settled)h.stay=h.leave?Math.max(1.55,h.settled):roomy?14:1.55;
      const sink=Math.max(0,h.settled-h.stay)*1.7,p=Math.min(1,h.age/(c?.seconds??(h.rig.shield?1.22:.82)));
      const eased=p*p*(3-2*p),fade=shed?1-T.MathUtils.smoothstep(h.age,.60,1.80):1;
      if(h.heavy&&!h.bottomed&&contact&&(down>8||p>=.78)){
        h.bottomed=true;
        const strike={x:h.position.x+Math.cos(h.yaw)*h.radius*Math.sign(h.tilt),y:h.position.y,z:h.position.z-Math.sin(h.yaw)*h.radius*Math.sign(h.tilt)};
        if(h.rest){const {heart,size}=h.rest,far=Math.max(.01,Math.hypot(heart.x,heart.z));strike.x=h.position.x+heart.x/far*size*.8;strike.z=h.position.z+heart.z/far*size*.8;}
        view.puff(strike,0x9e9790,7,h.radius*.34,2.35);kickDust(view,strike,h.radius*1.6,lean);
        if(!shed)this.burns.lay({x:(h.position.x+strike.x)/2,y:h.position.y,z:(h.position.z+strike.z)/2},h.radius*2.5,stage,1,90);
        view.onWreckImpact?.({type:'wreckGround',id:h.id,pos:strike,shield:!!h.rig.shield});
      }
      if((shed&&h.age>=1.80)||h.settled>h.stay+1.45||h.age>h.stay+4.95){this.release(h);continue;}
      // A big wreck goes on burning where it lies. The column also covers how it is cleared away.
      if(h.heavy&&!shed&&h.ground&&h.settled<h.stay+1.25&&(h.fume=(h.fume??0)-dt)<=0){
        const x0=h.position.x+(h.rest?.heart.x??0),z0=h.position.z+(h.rest?.heart.z??0);
        const lull=T.MathUtils.smoothstep(h.settled,2,5)*(1-T.MathUtils.smoothstep(h.settled,h.stay-1.2,h.stay-.3));
        const wake=Math.atan2(Math.sin(h.yaw*3.1),1.6),far=!lean&&h.stays; // What wind there is leans the column one way.
        const cover=(1+.8*T.MathUtils.smoothstep(h.settled,h.stay-.35,h.stay+.15))*(1-.22*lull),a=Math.random()*6.28,r=h.radius*.55*Math.random();
        h.fume=lean?.32:.08+.10*lull;
        view.fx.push({kind:'smoke',p:{x:x0+Math.cos(a)*r,y:h.position.y+h.radius*.5,z:z0+Math.sin(a)*r},v:{x:Math.cos(a)*.4+(far?Math.cos(wake)*.85:0),y:2.1+Math.random()*1.7,z:Math.sin(a)*.4+(far?Math.sin(wake)*.85:0)},
          size:h.radius*(.55+.45*Math.random())*cover,life:far?3.1:1.5,max:far?3.1:1.5,color:Math.random()<.25?0x6b3a20:0x2b2724,deck:h.position.y});
      }
      // A small one smokes where it dropped until it is cleared away.
      if(!h.heavy&&!shed&&!lean&&h.ground&&h.settled<h.stay+.5&&(h.fume=(h.fume??0)-dt)<=0){
        h.fume=.13;const y=h.position.y+h.radius*.35;
        view.fx.push({kind:'smoke',p:{x:h.position.x,y,z:h.position.z},v:{x:.3*(Math.random()-.5),y:1.9+Math.random(),z:.3*(Math.random()-.5)},
          size:h.radius*(.45+.4*Math.random()),life:1.7,max:1.7,color:Math.random()<.22?0x6b3a20:0x2b2724,deck:h.position.y});
        if(!h.lit){h.lit=true;this.reactors.lick({x:h.position.x,y:h.position.y,z:h.position.z},h.radius*.9);}
      }
      // Fire finds the seams first and gives them up one at a time.
      if(h.rest&&h.ground&&!headset&&view.quality!=='low'&&h.settled<Math.min(9,h.stay-1.5)&&(h.lick=(h.lick??.25)-dt)<=0){
        const spot=h.rest.seam(),ease=T.MathUtils.smoothstep(h.settled,2.5,9);h.rest.carry(h.rig.root.quaternion,h.rig.root.position);
        h.lick=(view.lowMotion?.42:.16)+.50*ease*(.5+Math.random());
        if(spot)this.reactors.lick(spot,h.rest.size*(.20+.24*Math.random()**2)*(1-.42*ease));
      }
      const {root,shadow}=h.rig;
      const pitch=c?c.pitch:-.21,roll=c?c.roll*Math.sign(h.tilt):h.tilt;
      if(!h.rest?.free)root.rotation.set(T.MathUtils.lerp(h.startPitch,pitch,eased),h.yaw+h.tilt*p*.19,T.MathUtils.lerp(h.startRoll,roll,eased));
      if(h.rest)rests(h,p,dt-hold,stage);else{
        root.position.copy(h.position);
        // A machine that flew has its body high above the point it is steered by. Down on the deck it lies on its own belly.
        if(h.box&&!shed)root.position.y-=(lowest(h.box,root)+h.radius*.28)*T.MathUtils.smoothstep(h.age,.05,.45);
      }
      root.position.y-=sink;h.rest?.carry(root.quaternion,root.position);
      if(shed)root.scale.copy(h.restScale).multiplyScalar(Math.max(.006,fade));
      buckle(h.hinges,h.age);
      if(h.rest?.free){h.driven??=new Set(h.hinges.map(n=>n.node));h.rest.droop(root.quaternion,dt-hold);h.rest.hold(h.driven);}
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
          if(h.rig.hull)view.puff(f.position,0xffb35c,lean?5:11,.24,7.5,'spark');
        }
        const step=Math.min(dt,h.age-f.delay);
        if(shed){f.position.addScaledVector(f.velocity,step);f.velocity.multiplyScalar(Math.exp(-1.9*step));}
        else{
          const fell=-f.velocity.y;
          if(land(f,stage,f.position.y,step)&&h.rig.hull){
            if(!f.down){f.down=true;if(fell>3)kickDust(view,f.position,f.radius*.8,lean);}
            layDown(f.rotation,step);
          }
        }
        f.rotation.x+=f.spin.x*step;f.rotation.y+=f.spin.y*step;f.rotation.z+=f.spin.z*step;
        pos.copy(f.position);pos.y-=sink*.48;attitude.setFromEuler(f.rotation);
        partSize.copy(f.scale).multiplyScalar(shed?1-T.MathUtils.smoothstep(h.age,.88,1.80):1);
        world.compose(pos,attitude,partSize);
        // The joint still belongs to the fleet palette. Express its free-flight pose in its moving parent's space.
        inverseParent.copy(f.mesh.parent.matrixWorld).invert().multiply(world).decompose(f.mesh.position,f.mesh.quaternion,f.mesh.scale);
      }
      if(h.rig.pilot){
        // The hull reads its joints after the torn ones have moved. Its lamps go out one flicker at a time.
        const s=h.rig.signal;
        if(h.rig.hull&&!shed&&s){s.lamp=(s.lamp??0)*Math.exp(-7*dt);s.damage=Math.min(3,(s.damage??0)+dt*(s.damage<1?1.6:s.damage<2?.42:.12));s.dark=Math.min(1,(s.dark??0)+dt*.62);}
        h.rig.airframe.bindUpdate();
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
    const small=view.lowMotion||view.quality==='low'||view.renderer.xr.isPresenting;
    for(let i=this.fragments.length-1;i>=0;i--){
      const f=this.fragments[i];f.age+=dt;if(f.age>=f.life){this.fragments.splice(i,1);continue;}
      const down=land(f,stage,f.position.y,dt);f.rotation.addScaledVector(f.spin,dt);
      turn.set(f.rotation.x,f.rotation.y,f.rotation.z);attitude.setFromEuler(turn);
      if(down||f.flat){
        // A sheet falls over onto its broad side.
        f.flat=Math.min(1,(f.flat??0)+dt*3.2);along.copy(up).applyQuaternion(attitude);flat.copy(up).multiplyScalar(Math.sign(along.y||1));
        attitude.premultiply(tip.setFromUnitVectors(along,flat.lerp(along,1-f.flat*f.flat*.96).normalize()));
      }
      // The heavy ones drag smoke behind them while they fly.
      if(f.trail>=0&&!small&&!down&&f.age<1.5&&(f.trail-=dt)<=0){
        f.trail=.05;view.fx.push({kind:'smoke',p:{x:f.position.x,y:f.position.y,z:f.position.z},v:{x:0,y:.5,z:0},size:.30+.5*f.radius+f.age*.25,life:.62,max:.62,color:f.age<.22?0x8a4a22:0x2c2825});
      }
      pos.copy(f.position).addScaledVector(up,-Math.max(0,f.age-f.life+.4)*1.4);
      this.plates.add(pos.x,pos.y,pos.z,f.size,f.color,attitude,f.seed??0,(f.hot??0)*Math.exp(-1.15*f.age));
    }
    this.burns.update(dt);this.plates.end();this.reactors.update(view,dt,view.lowMotion||view.quality==='low'||view.renderer.xr.isPresenting);
  }
}
