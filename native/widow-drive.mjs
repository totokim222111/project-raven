import * as T from 'three';
import {casting,regulator,escapement,alloy,gold,iron,nickel,blue,ember,bronze,turn} from './clockwork.mjs';
import {indexCam,latitude,racePose,nozzle,pitch,spindle} from './widow-layout.mjs';

const up=new T.Vector3(0,1,0);
const frame=(p,d)=>new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(up,d)).setPosition(p);

// Fit laminated scales and cylinders to the actual rest links. All eight
// legs share the original foot solver, skeleton and a single draw call.
function carapace(parts,legs,low){
  const b=casting(low);
  for(const leg of legs){
    const key='c01-leg-'+leg.id+'-';
    const joint=k=>parts.get(key+k);
    const at=k=>new T.Vector3().setFromMatrixPosition(joint(k).bone.matrixWorld);
    for(const [from,to,thick] of [['femur','tibia',3.9],['tibia','tarsus',4.15]]){
      const p=at(from),d=at(to).sub(p),len=d.length(),shin=from==='tibia';
      const m=frame(p,d.normalize()),id=joint(from).index;
      const add=(g,c)=>b.add(g,c,m,id);
      const shell=(a,h,r1,r2,c)=>add(new T.CylinderGeometry(r2,r1,h,low?8:12).translate(0,a+h/2,0),c);
      const rings=shin?3:2;
      for(let j=0;j<rings;j++){
        const height=(len-4.3)/rings,start=2.3+j*height;
        const w=thick*(shin?1-j*.172:.91+j*.06),end=w*(shin?.74:.91);
        shell(start,.6,w*.83,w,nickel);
        shell(start+.6,height-1.5,w,end,j%2?0x26252d:iron);
        shell(start+height-.9,.38,end,end*.89,bronze);
        if(!low){
          shell(start+1.08,.13,w,w,gold);
          for(let k=0;k<6;k++)add(new T.BoxGeometry(.5,height*.52,.16).rotateX((end-w)/height)
            .translate(0,start+.39*height,w*.94).rotateY(turn*k/6),blue);
        }
      }
      for(const side of [-1,1]){
        const s=thick*side*.96;
        add(new T.CylinderGeometry(.38,.38,len*.77,8).translate(s,len*.49,0),nickel);
        add(new T.CylinderGeometry(.58,.52,len*.41,8).translate(s,len*.38,0),bronze);
        if(!low)for(const f of [.21,.25,.54,.58])add(new T.CylinderGeometry(.67,.65,.34,8).translate(s,len*f,0),blue);
      }
    }
    const hinge=joint('tibia');
    const add=(g,c)=>b.add(g,c,hinge.bone.matrixWorld,hinge.index);
    add(new T.CylinderGeometry(4.35,4.35,8.45,low?12:32).rotateZ(Math.PI/2),blue);
    for(const x of [-3.41,-2.94,2.94,3.41])
      add(new T.CylinderGeometry(4.46,4.46,.19,low?12:32).rotateZ(Math.PI/2).translate(x,0,0),Math.abs(x)>3?bronze:iron);
    if(!low)for(let k=0;k<16;k++){
      const a=k*turn/16;
      add(new T.BoxGeometry(4.06,.13,.66).translate(0,4.35,0).rotateX(a),iron);
      add(new T.BoxGeometry(3.91,.16,.13).translate(0,4.42,.26).rotateX(a),bronze);
    }
    for(const side of [-1,1]){
      const plate=(r,d,x,c)=>add(new T.CylinderGeometry(r,r,d,low?12:24).rotateZ(Math.PI/2).translate(side*x,0,0),c);
      plate(3.93,.56,4.33,bronze);plate(3.52,.49,4.66,iron);
      plate(1.67,.6,4.93,nickel);plate(1.23,.32,5.32,iron);plate(.65,.26,5.58,ember);
      if(!low)for(let k=0;k<6;k++){
        add(new T.CylinderGeometry(.27,.34,.28,6).rotateZ(Math.PI/2).translate(side*4.74,3.72,0).rotateX(k*turn/6),nickel);
        add(new T.CylinderGeometry(.13,.13,.13,6).rotateZ(Math.PI/2).translate(side*4.863,3.72,0).rotateX(k*turn/6),iron);
      }
      if(!low)for(let j=0;j<12;j++)add(new T.BoxGeometry(.33,.94,.47).translate(side*5,2.77,0).rotateX(turn*j/12),j%3?bronze:gold);
    }
  }
  const head=parts.get('c01-head');
  const face=(g,c)=>b.add(g,c,new T.Matrix4(),head.index);
  for(const s of [-1,1]){
    const profile=new T.Shape();
    const pts=[[.2,23.6],[3.5,27.4],[8.7,28],[12.4,25.1],[6.2,23.35],[1.8,22.7]];
    for(const [i,[x,y]] of pts.entries())i?profile.lineTo(s*x,y):profile.moveTo(s*x,y);
    profile.closePath();
    face(new T.ExtrudeGeometry(profile,{depth:2.7,bevelEnabled:true,bevelSegments:2,bevelSize:.22,bevelThickness:.25})
      .translate(0,0,20.1).rotateY(s*.19).translate(-s*4,0,.55),blue);
    for(const [x,y,z,r] of [[6.96,20.74,20.92,2.06],[5.03,15.91,21.19,1.76]]){
      face(new T.SphereGeometry(r,12,8).translate(s*x,y,z),blue);
      face(new T.TorusGeometry(r*.74,r*.14,4,16).translate(s*x,y,z+r*.78),gold);
      face(new T.CylinderGeometry(r*.6,r*.6,r*.72,10).rotateX(Math.PI*.5).translate(s*x,y,z+r*.75),bronze);
    }
    for(let k=0;k<4;k++)face(new T.CylinderGeometry(.14,.14,3.28,6).rotateZ(-.83*s)
      .translate(s*(3.57+.86*k),25.38,23.68-k*.14),k===0?gold:bronze);
    face(new T.CylinderGeometry(2.14,1.25,6,8).rotateZ(s*.32).translate(s*6.28,18.41,20.75),bronze);
    face(new T.CylinderGeometry(1.6,.06,7.45,8).rotateZ(s*.41).rotateX(-.36).translate(s*3.74,12.83,22.39),nickel);
    face(new T.CylinderGeometry(1.72,1.87,1.45,8).rotateZ(s*.32).translate(s*5.46,16.3,21.06),iron);
  }
  return b.geometry();
}

function band(i,low,packed){
  const b=packed?{add:(g,c)=>packed.add(g,c,null,i)}:casting(low),lat=latitude(i),r=spindle.r;
  const v=(lat,r)=>new T.Vector2(Math.cos(lat)*r,Math.sin(lat)*r);
  const spans=i===3?32:12,arc=turn/spans;
  for(let j=0;j<spans;j++){
    const a=arc*(j-.5),c=(j+i)%3===0?0x303039:0x16151d;
    const lip=i===3?.057:.012;
    const path=[v(lat-.149,r-.81),v(lat-.144,r-.19),v(lat-.131,r),v(lat,r+.13),
      v(lat+.131,r),v(lat+.144,r-.21),v(lat+.15,r-.88),v(lat+.14,r-1.3),v(lat-.149,r-.81)];
    b.add(new T.LatheGeometry(path,i===3?1:low?3:6,a+lip,arc-2*lip),c);
    if(i===3||low)continue;
    const mark=(w,h,d,theta,c)=>b.add(new T.BoxGeometry(w,h,d).translate(0,0,r+.14).rotateX(-lat).rotateY(theta),c);
    mark(.28,4.87,.21,a+.036,bronze);
    for(const dy of [-.094,.094]){
      const bolt=(r1,r2,d,offset,c)=>b.add(new T.CylinderGeometry(r1,r2,d,6).rotateX(Math.PI/2)
        .translate(0,0,r+offset).rotateX(-lat-dy).rotateY(a+.064),c);
      bolt(.244,.29,.164,.159,bronze);
      bolt(.097,.118,.05,.25,iron);
    }
    for(const y of [-.103,.103]){
      const groove=[v(lat+y-.006,r+.12),v(lat+y+.006,r+.12)];
      b.add(new T.LatheGeometry(groove,7,a+.087,arc-.133),iron);
    }
    if(j%3===1)mark(.52,1.47,.25,a+.109,ember);
    for(let k=0;k<3;k++)mark(.2,1.52,.23,a+.35+k*.033,nickel);
  }
  for(const s of [-1,1]){
    const y=lat+s*.14;
    b.add(new T.TorusGeometry(r*Math.cos(y),.168,low?3:5,low?36:72).rotateX(Math.PI/2).translate(0,r*Math.sin(y),0),s===1?gold:bronze);
  }
  if(!low&&i!==3)for(let j=0;j<48;j++)b.add(new T.BoxGeometry(.62,.46,.48).translate(0,0,r-.22).rotateX(-lat-.155).rotateY(j*turn/48),bronze);
  if(!packed)return b.geometry();
}

export function widowDrive(group,skeleton,parts,legs,low,lamps){
  const mat=alloy(low),armour=new T.SkinnedMesh(carapace(parts,legs,low),mat);
  armour.bind(skeleton,new T.Matrix4());armour.frustumCulled=false;group.add(armour);
  const shell=new T.Group();shell.name='C-01 · differential';group.add(shell);
  shell.position.copy(spindle);
  const b=casting(low);
  b.add(new T.SphereGeometry(spindle.r-.82,low?32:64,low?20:40),iron);
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const r=[10.08,8.3,6.2][i];
      b.add(new T.TorusGeometry(r,.32,4,low?24:48).rotateX(Math.PI/2).translate(0,s*(18.52+i*.92),0),i%2?bronze:blue);
    }
  }
  // Fixed kingpin and recessed saddle supporting the tilted balance above the moving shell.
  b.add(new T.CylinderGeometry(7.58,8.46,4.35,low?24:52).rotateX(Math.PI/2-.49).translate(0,10.21,19.11),blue);
  b.add(new T.TorusGeometry(7.6,.4,5,low?24:52).rotateX(-.49).translate(0,10.7,20.04),bronze);
  const vents=casting(low);
  for(let rank=0;rank<7;rank++)for(const side of [-1,1]){
    const p=nozzle(side,rank),theta=p.angle;
    const add=(g,c)=>b.add(g.translate(0,0,spindle.r-.38).rotateY(theta),c);
    add(new T.CylinderGeometry(1.26,1.61,1.68,low?8:16).rotateX(Math.PI/2),blue);
    add(new T.TorusGeometry(1.067,.17,4,low?8:20).translate(0,0,.86),bronze);
    add(new T.CircleGeometry(.94,low?8:16).translate(0,0,.85),iron);
    vents.add(new T.CircleGeometry(.82,low?8:16).translate(0,0,spindle.r+.57).rotateY(theta),ember);
    lamps.push({bone:shell,point:new T.Vector3(p.x,0,p.z-spindle.z).multiplyScalar(1.04),w:6.7,h:4.8,
      color:new T.Color(0xff3f16),brightness:0});
  }
  const banks=lamps.slice(-14);
  const hub=new T.Mesh(b.geometry(),mat),ports=new T.Mesh(vents.geometry(),mat);
  shell.add(hub,ports);
  // Keep the seven independent cams on standalone. One rigid skin uses
  // seven local pivots, so the driver submits the entire train once per eye.
  const packed=low?casting(true):null;
  const races=Array.from({length:7},(_,i)=>{
    const geo=band(i,low,packed);
    const o=packed?new T.Bone():new T.Mesh(geo,mat);
    o.name='C-01 · race '+i;shell.add(o);return o;
  });
  let train;
  if(packed){
    train=new T.SkinnedMesh(packed.geometry(),mat);
    train.name='C-01 · seven races';train.frustumCulled=false;
    train.bind(new T.Skeleton(races,races.map(()=>new T.Matrix4())),new T.Matrix4());
    shell.add(train);
  }
  // Visible from underneath during the short-range slag discharge.
  const valve=new T.Mesh(escapement(low),mat);group.add(valve);
  valve.scale.setScalar(9.1);valve.rotation.order='XYZ';valve.rotation.x=1.34;
  valve.position.set(0,14.65,1.64);
  const dial=regulator(shell,mat,low);
  dial.seat.position.set(0,11.68,21.44);dial.seat.rotation.x=-.49;dial.seat.scale.setScalar(6.54);
  lamps.push({bone:dial.seat,point:new T.Vector3(0,0,.58),w:7,h:5,color:new T.Color(0xff4516),brightness:.38});
  return {update(u,time,dead){
    const t=dead?u.stoppedAt:time,lock=dead?0:indexCam(u,t);
    races.forEach((o,i)=>{
      const a=racePose(i,t,lock);o.rotation.y=a.spin;o.position.y=a.slide;
      if(i===3)o.scale.setScalar(1.045-.116*lock);
    });
    const surge=u.duelCombat?.attack;
    const throwOff=surge?.key==='storm'?T.MathUtils.smoothstep(t-surge.at,-1.25,0):0;
    valve.rotation.z=t*.48+throwOff*2.57;
    valve.position.y=14.65-throwOff*2.36;
    const active=u.hatchOpen?14:10;
    ports.visible=lock>.63;
    ports.geometry.setDrawRange(0,active*ports.geometry.index.count/14);
    for(const [i,lamp] of banks.entries())lamp.brightness=lock*lock*(i<active?.65:0);
    dial.update(t,lock);shell.updateMatrixWorld(true);
  },dispose(){
    dial.dispose();valve.removeFromParent();valve.geometry.dispose();mat.dispose();
    train?.skeleton.dispose();
    for(const o of [hub,ports,armour,...(train?[train]:races)])o.geometry.dispose();
    armour.removeFromParent();shell.removeFromParent();
  }};
}

