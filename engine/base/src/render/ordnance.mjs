import * as T from 'three';
import {Instances} from './instances.mjs';
import {PlasmaRibbons} from './plasma-ribbons.mjs';

export const alliedColor=0x62e9ff,hostileColor=0xff6748;
const axis=new T.Vector3(0,1,0),velocity=new T.Vector3(),attitude=new T.Quaternion();
const tail=new T.Vector3(),point=new T.Vector3(),previous=new T.Vector3(),tint=new T.Color();
const verticalX=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2);
const verticalZ=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2);
const samples=20,wakeSide=new T.Vector3(),crossSide=new T.Vector3(),segment=new T.Vector3(),eye=new T.Vector3(),eyeRay=new T.Vector3();
const shoreA=new T.Vector3(),shoreB=new T.Vector3(),shoreC=new T.Vector3(),shoreD=new T.Vector3();

function shell(hostile){
  const xyz=[],rgb=[],paint=new T.Color();
  function triangle(a,b,c,color){
    xyz.push(...a,...b,...c);paint.setHex(color);
    for(let i=0;i<3;i++)rgb.push(paint.r,paint.g,paint.b);
  }
  const count=hostile?3:6,body=hostile?0x9a3434:0x126273,flare=hostile?0xff9161:0x9bf8ff;
  for(let i=0;i<count;i++){
    const a=i/count*Math.PI*2,b=(i+1)/count*Math.PI*2;
    const radial=(angle,r,y)=>[Math.cos(angle)*r,y,Math.sin(angle)*r];
    const edge=radial(a,.36,-.12),next=radial(b,.36,-.12);
    triangle([0,.54,0],edge,next,i%2?flare:0xfff4dc);
    triangle([0,-.45,0],next,edge,body);
    if(hostile){
      triangle(radial(a,.12,.25),radial(a,.50,-.48),radial(a,.16,-.28),0xff633e);
      triangle(radial(a,.50,-.48),radial(a,.12,.25),radial(a-.24,.32,-.28),0x72303a);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeBoundingSphere();return geo;
}

function missileJacket(){
  const vertices=[],colors=[],paint=new T.Color();
  function tri(a,b,c,hex){
    vertices.push(...a,...b,...c);paint.setHex(hex);
    for(let i=0;i<3;i++)colors.push(paint.r,paint.g,paint.b);
  }
  const around=(n,r,y)=>[Math.cos(n*Math.PI*.25)*r,y,Math.sin(n*Math.PI*.25)*r];
  for(let n=0;n<8;n++){
    const next=n+1;
    const front=around(n,.26,.10),back=around(n,.23,-.53),cap=around(n,.15,-.60);
    const front2=around(next,.26,.10),back2=around(next,.23,-.53),cap2=around(next,.15,-.60);
    tri(front,back,front2,n%2?0x99a9b0:0xe1e7e5);tri(front2,back,back2,n%2?0x99a9b0:0xe1e7e5);
    tri(back,cap,back2,0x22313b);tri(back2,cap,cap2,0x22313b);
    if(n%2===0){
      const wing=around(n,.57,-.59);tri(around(n,.22,-.03),wing,around(n+.24,.24,-.49),0xeaf0ef);
      tri(around(n,.22,-.03),around(n-.26,.24,-.49),wing,0x536c78);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeBoundingSphere();return geo;
}

function plumeBand(batch,a,b,side,start,end,t0,t1,ink,opacity){
  shoreA.copy(a).addScaledVector(side,-start);shoreB.copy(a).addScaledVector(side,start);
  shoreC.copy(b).addScaledVector(side,-end);shoreD.copy(b).addScaledVector(side,end);
  batch.quad(shoreA,shoreB,shoreC,shoreD,ink,t0,t1,opacity*(1-t0)**1.28,opacity*(1-t1)**1.28);
}

export class Ordnance{
  constructor(scene){
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
    this.friendly=new Instances(scene,shell(false),material,180);
    this.hostile=new Instances(scene,shell(true),material,180);
    this.jackets=new Instances(scene,missileJacket(),material,128);
    const solid=new T.MeshBasicMaterial({toneMapped:false});
    this.collars=new Instances(scene,new T.TorusGeometry(.46,.065,4,16).rotateX(Math.PI/2),solid,128);
    this.wakes=new PlasmaRibbons(scene,'volumetric-missile-wakes',1152,false);
    this.friendly.mesh.name='friendly-penetrators';this.hostile.mesh.name='hostile-barbs';
    this.history=new Map();this.free=[];this.flashes=[];this.clear();
  }
  clear(){
    for(const record of this.history.values())this.free.push(record);
    this.history.clear();this.flashes.length=0;this.frame=0;this.discharge=0;this.wakes.finish();
  }
  muzzle(e,now,hostile){
    if(!e.pos||!e.dir)return;
    const heavy=['rail','wave','beam','nova'].includes(e.action);
    const missile=e.propulsion==='rocket'||['funnel','seeker','barrage','missile'].includes(e.action);
    const optical=['pulse','laser','beam','wave','rail'].includes(e.action);
    const hue=hostile?0xff935e:missile?0xffb76d:optical?0x70e8ff:0xffbd68;
    this.flashes.push({origin:e.pos,dir:e.dir,at:now,life:heavy?.145:missile?.13:.085,
      reach:heavy?4.9:missile?2.75:2.9,hue,heavy,missile,optical,angle:++this.discharge*2.39996});
    if(this.flashes.length>48)this.flashes.shift();
  }
  contact(e,view){
    const p=e.pos,d=e.normal,k=e.force??.5,hue=e.owner==='enemy'?0xff9764:0xffcf8c;
    view.puff(p,hue,3+k*3,.15+.2*k,3.7+k*5.0);
    view.fx.push({kind:'beam',p:{x:p.x+d.x*.04,y:p.y+d.y*.04,z:p.z+d.z*.04},
      end:{x:p.x+d.x*(1.3+k),y:p.y+d.y*(1.3+k),z:p.z+d.z*(1.3+k)},size:.22+.18*k,life:.10,max:.10,color:hue});
  }
  drawMuzzles(view,now,limited,reduced){
    for(let i=this.flashes.length-1;i>=0;i--){
      const f=this.flashes[i],t=(now-f.at)/f.life;if(t<0||t>=1){this.flashes.splice(i,1);continue;}
      velocity.copy(f.dir).normalize();const progress=(1-t),length=f.reach*(.56+Math.sin(Math.PI*t)*.44);
      const width=(f.heavy?1.04:f.missile?.60:.53)*(.40+.60*progress)*(reduced?.78:1);
      point.copy(f.origin).addScaledVector(velocity,length);
      view.beams.line(f.origin,point,width,f.hue,'muzzle',progress*(reduced?.65:1),f.angle);
      if(f.optical)continue;
      wakeSide.crossVectors(velocity,axis);if(wakeSide.lengthSq()<.001)wakeSide.set(1,0,0);wakeSide.normalize();
      crossSide.crossVectors(wakeSide,velocity);const spokes=reduced?2:limited||f.missile?3:5;
      for(let n=0;n<spokes;n++){
        const theta=n*Math.PI*2/spokes+f.angle,spread=width*(1.1+.28*(n%2));
        tail.copy(f.origin).addScaledVector(velocity,length*.14);
        previous.copy(tail).addScaledVector(velocity,length*(.35+.19*(n%2))).addScaledVector(wakeSide,Math.cos(theta)*spread).addScaledVector(crossSide,Math.sin(theta)*spread);
        view.streaks.line(tail,previous,width*.25,f.hue,'muzzle',progress*.59,theta);
      }
    }
  }
  trail(view,rec,alpha,limit,limited,reduced){
    previous.copy(rec.tip);
    const hostile=rec.hostile,ink=rec.hue,count=Math.min(rec.count,limit);
    for(let j=0;j<count;j++){
      const index=(rec.head-j+samples)%samples;
      point.fromArray(rec.points,index*3);segment.subVectors(point,previous);
      if(segment.lengthSq()<.001){previous.copy(point);continue;}
      segment.normalize();eyeRay.subVectors(eye,previous);wakeSide.crossVectors(segment,eyeRay);
      if(wakeSide.lengthSq()<.0001){wakeSide.crossVectors(segment,axis);if(wakeSide.lengthSq()<.0001)wakeSide.set(1,0,0);}
      wakeSide.normalize();
      const t0=j/limit,t1=(j+1)/limit,body=rec.unguided?1.65:rec.blast?1.44:rec.funnel?.85:1.12;
      const start=body*(.46+1.15*t0),end=body*(.46+1.15*t1);
      const energy=alpha*(rec.motor?1:.29)*(reduced?.66:1);
      plumeBand(this.wakes,previous,point,wakeSide,start,end,t0,t1,ink,energy);
      if(!limited&&!reduced){
        crossSide.crossVectors(segment,wakeSide).normalize();
        plumeBand(this.wakes,previous,point,crossSide,start*.74,end*.74,t0,t1,ink,energy*.34);
      }
      if(energy>.40&&j<(limited?3:5))view.streaks.line(previous,point,(hostile?.25:.20)*(1-.88*t0),ink,'tracer',energy*(1-t0)*.66,rec.seed);
      if(!reduced&&j>1&&j%(rec.unguided?2:limited?5:4)===1){
        const haze=(rec.unguided?1.5+j*.21:.95+j*.125)*alpha;view.vapor.add(point.x,point.y,point.z,haze,haze*.88,1,rec.unguided?0xa5a09a:hostile?0xa1726a:0x9fbec9,view.facing);
      }
      previous.copy(point);
    }
  }
  update(view,run,limited,reduced){
    ++this.frame;
    this.wakes.setFlow(run.time,reduced);
    view.camera.getWorldPosition(eye);this.drawMuzzles(view,run.time,limited,reduced);
    for(const p of run.projectiles){
      const hostile=p.owner==='enemy',unguided=p.weapon?.propulsion==='rocket';
      const rocket=unguided||p.style==='missile'||p.style==='barrage'||p.weapon?.family==='missile'||p.weapon?.lockTime;
      const explosive=Boolean(p.weapon?.blastRadius),curved=rocket||p.weapon?.gravity;
      const funnel=p.style==='funnel',pulse=p.style==='pulse';
      const width=explosive?1.6:rocket?.99:.70,length=rocket?(p.style==='missile'?3.08:funnel?2.2:2.74):explosive?1.8:1.22;
      const hue=hostile?(p.style==='barrage'?0xff6d64:hostileColor):unguided?0xffa158:funnel?0xa4c6ff:p.style==='pulse'?0x75ffd9:alliedColor;
      velocity.set(p.vx,p.vy,p.vz);const speed=velocity.length();if(speed<.01)continue;
      attitude.setFromUnitVectors(axis,velocity.multiplyScalar(1/speed));
      if(!pulse)(hostile?this.hostile:this.friendly).add(p.x,p.y,p.z,width,length,width,0xffffff,attitude);
      if(rocket&&!funnel)this.jackets.add(p.x,p.y,p.z,width*1.25,length,width*1.25,hostile?0xff9982:0xb2e2ef,attitude);
      if(funnel||explosive){
        const r=width*(funnel?1.27:.86);this.collars.add(p.x,p.y,p.z,r,r,r,hue,attitude);
      }
      tail.copy(p).addScaledVector(velocity,-Math.min(speed*p.age,rocket?1.72:.96));
      const lit=!rocket||p.age>=(p.weapon?.ignition??0);
      const plume=(rocket?(lit?4.55:1.1):pulse?3.5:hostile?2.95:2.03)*(reduced?.68:1);
      const glow=Math.min(plume,Math.max(.05,tail.distanceTo(eye))*(limited||reduced?.22:.38));
      view.flares.add(tail.x,tail.y,tail.z,glow,glow,1,hue,view.facing);
      if(rocket&&lit){
        const length=(funnel?2.60:unguided?5.1:4.2)*(reduced?.87:.90+.10*Math.sin(p.age*23+p.id));
        point.copy(tail).addScaledVector(velocity,-Math.min(length,p.age*speed));
        view.beams.line(tail,point,(funnel?.51:unguided?.87:.68)*(reduced?.76:1),
          hostile||unguided?0xff8a4a:funnel?0x97bfff:0x58bdf9,'exhaust',reduced?.73:1,p.id*.73);
      }
      if(!curved){
        point.copy(p).addScaledVector(velocity,-Math.min(p.age,hostile?.095:.063)*speed);
        if(pulse)view.beams.line(p,point,.71,hue,'muzzle',reduced?.73:1,p.id*.73);
        else view.streaks.line(tail,point,hostile?.31:.23,hue,'tracer',reduced?.75:1,p.id*.73);
        continue;
      }
      if(rocket&&!lit)continue;
      let rec=this.history.get(p.id);
      if(!rec){
        rec=this.free.pop()||{points:new Float32Array(samples*3),tip:new T.Vector3()};
        this.history.set(p.id,rec);rec.last=-Infinity;rec.count=0;rec.head=-1;rec.guiding=Boolean(p.target);
        rec.hostile=hostile;rec.hue=hue;rec.blast=explosive;rec.funnel=funnel;rec.unguided=unguided;rec.motor=rocket;rec.seed=p.id*.73;
      }
      if(rocket&&rec.guiding&&!p.target){
        rec.guiding=false;rec.committed=true;
      }else if(rec.count===0||p.target)rec.committed=false;
      if(rec.committed){
        point.copy(p).addScaledVector(velocity,length*.34);
        view.streaks.line(p,point,hostile?.29:.22,hue,'tracer',.74,rec.seed);
      }
      rec.seen=this.frame;rec.tip.copy(p);rec.activeAt=run.time;
      if(run.time-rec.last>=.036||rec.last>run.time){
        rec.head=(rec.head+1)%samples;rec.count=Math.min(samples,rec.count+1);rec.last=run.time;
        const i=rec.head*3;rec.points[i]=p.x;rec.points[i+1]=p.y;rec.points[i+2]=p.z;
      }
    }
    const spans=Math.max(4,Math.min(reduced?7:limited?12:samples,Math.floor(1050/Math.max(1,this.history.size*(limited||reduced?1:2)))));
    for(const [key,rec] of this.history){
      const age=run.time-rec.activeAt,fade=rec.seen===this.frame?1:Math.max(0,1-age/(reduced?.12:.29));
      if(fade>0&&age>=0)this.trail(view,rec,fade,spans,limited,reduced);
      else{this.history.delete(key);this.free.push(rec);}
    }
    this.friendly.end();this.hostile.end();this.jackets.end();this.collars.end();this.wakes.finish();
  }
}

// A detonation's event supplies the physics radius. Both the near rim and the polar arc live at its impact altitude.
export function drawBlastFront(view,e,age,limited){
  const r=e.radius,p=e.p,progress=Math.min(1,age),color=e.color;
  tint.setHex(color).multiplyScalar(.40+.48*(1-progress));
  view.rings.add(p.x,p.y+.035,p.z,r,1,r,tint);
  if(e.high==null){
    view.rings.add(p.x,p.y,p.z,r,1,r,tint,verticalX);
    if(!limited)view.rings.add(p.x,p.y,p.z,r,1,r,tint,verticalZ);
  }else if(e.high>p.y+.2){
    view.rings.add(p.x,e.high,p.z,r,1,r,tint);
  }
  const wave=Math.max(.05,r*Math.sqrt(progress));
  view.rings.add(p.x,p.y+.055,p.z,wave,1,wave,color);
}
