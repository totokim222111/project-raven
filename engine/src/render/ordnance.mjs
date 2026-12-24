import * as T from 'three';
import {Instances} from './instances.mjs';
import {PlasmaRibbons} from './plasma-ribbons.mjs';
import {SmokeRibbons,smokeAlpha,smokeWidth} from './smoke-ribbons.mjs';
import {puffCode} from './air-dust.mjs';
import {PlasmaShots} from './plasma-shot.mjs';
import {fires} from './fire-light.mjs';
import {projectileDisplayHints} from '../engine/emplacement-control.mjs';

// Burning powder, not neon. The pilot's shot is pale straw, the enemy's is deep orange, so a lane of fire
// still tells whose it is. Only plasma and lasers carry a cold colour.
export const alliedColor=0xffdca6,hostileColor=0xff8038;
const plasmaInk={ally:0x6d9dff,hostile:0x9a63ff},bitInk={ally:0x9fc0ff,hostile:0xffa070};
const barrageColor=0xffc67c,fuseColor=0xbfafff;
const axis=new T.Vector3(0,1,0),velocity=new T.Vector3(),attitude=new T.Quaternion();
const tail=new T.Vector3(),point=new T.Vector3(),previous=new T.Vector3(),tint=new T.Color();
const verticalX=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2);
const verticalZ=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2);
const samples=24,lastSide=new T.Vector3(),wakeSide=new T.Vector3(),crossSide=new T.Vector3(),segment=new T.Vector3(),eye=new T.Vector3(),eyeRay=new T.Vector3();
const shoreA=new T.Vector3(),shoreB=new T.Vector3(),shoreC=new T.Vector3(),shoreD=new T.Vector3();
// TURRET-VISUAL: smoke trails sample less often and linger, so they read as one ribbon across a longer path.
const smokeSpacing=.034,smokeLinger=1.03,smokeInk=0xdedbd4,smokeInkHostile=0xa79d92;
// The visible size floor for a distant slow round: its apparent width stays at least `degrees` wide.
export function apparentScale(width,distance,degrees){
  if(!(degrees>0)||!(distance>0))return 1;
  return Math.max(1,2*distance*Math.tan(degrees*Math.PI/360)/width);
}
// Which trail a round leaves: player missiles, hinted heavy rounds, and boss barrage/bomb rounds leave smoke; the rest keep the plasma wake.
export function trailStyle(p,hints=projectileDisplayHints(p)){
  const hostile=p.owner==='enemy',unguided=p.weapon?.propulsion==='rocket';
  const rocket=unguided||p.style==='missile'||p.style==='barrage'||p.weapon?.family==='missile'||p.weapon?.lockTime;
  if(hints.trail==='smoke'||p.smokeTrail||p.bossRound)return 'smoke';
  return !hostile&&rocket&&p.style!=='funnel'&&!unguided?'smoke':'plasma';
}

// A painted steel round: olive body, bare metal nose and nozzle, one stencil band. Only the burning base is bright.
// Keep the bands in one vertex-coloured instance, including the core.
function casing(missile){
  const points=[],colors=[],paint=new T.Color();
  const around=(n,r,y)=>[Math.cos(n*Math.PI*.25)*r,y,Math.sin(n*Math.PI*.25)*r];
  const tri=(a,b,c,hex,gain=1)=>{
    points.push(...a,...b,...c);paint.setHex(hex).multiplyScalar(gain);
    for(let i=0;i<3;i++)colors.push(paint.r,paint.g,paint.b);
  };
  const quad=(a,b,c,d,hex,gain=1)=>{
    tri(a,b,c,hex,gain);tri(a,c,d,hex,gain);
  };
  const bone=0x6b6f5c,steel=0x7d7f7c,black=0x1f2022,light=0xffc98a,band=0xc9b98c,nose=0x34373a;
  const shell=missile?[
    [0,.54,nose],[.112,.47,nose],[.17,.405,steel],[.178,.359,band],
    [.192,.337,bone],[.204,.298,bone],[.204,.16,black],[.196,.139,steel],
    [.192,-.265,bone],[.212,-.292,black],[.198,-.377,steel],[.165,-.457,light],
    [.144,-.489,black],[.108,-.457,light],[0,-.443,light]
  ]:[
    [0,.55,steel],[.127,.34,steel],[.177,.13,nose],[.166,-.16,steel],
    [.177,-.29,light],[.14,-.43,light],[0,-.46,light]
  ];
  for(let n=0;n<8;n++){
    const shade=[.46,.95,1,.82,.36,.47,.74,.46][n];
    for(let j=0;j<shell.length-1;j++){
      const [r,y,hex]=shell[j],[r2,y2]=shell[j+1];
      const base=hex===light?1.76:hex===band?shade*1.12:shade;
      const a=around(n,r,y),b=around(n+1,r,y),c=around(n+1,r2,y2),d=around(n,r2,y2);
      if(r>0)tri(a,b,c,hex,base);
      if(r2>0)tri(a,c,d,hex,base);
    }
    if(!missile||n%2)continue;
    // The dark folded facets separate the rails on a flyby.
    const a=around(n-.28,.205,.122),b=around(n+.28,.205,.122),
      c=around(n+.22,.203,-.297),d=around(n-.22,.203,-.297),
      e=around(n-.07,.352,-.234),f=around(n+.07,.352,-.234),
      g=around(n+.06,.407,-.397),h=around(n-.06,.407,-.397);
    quad(a,e,h,d,steel);quad(b,c,g,f,bone,.78);
    quad(a,b,f,e,bone);quad(e,f,g,h,steel,.8);quad(c,d,h,g,black);
    quad(around(n-.10,.209,.015),around(n+.10,.209,.015),around(n+.10,.209,-.202),around(n-.10,.209,-.202),band,.62);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeBoundingSphere();return g;
}

function plumeBand(batch,a,b,side,start,end,t0,t1,ink,opacity,opacity1=opacity){
  shoreA.copy(a).addScaledVector(side,-start);shoreB.copy(a).addScaledVector(side,start);
  shoreC.copy(b).addScaledVector(side,-end);shoreD.copy(b).addScaledVector(side,end);
  batch.quad(shoreA,shoreB,shoreC,shoreD,ink,t0,t1,opacity*(1-t0)**1.28,opacity1*(1-t1)**1.28);
}

export class Ordnance{
  constructor(scene){
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
    this.friendly=new Instances(scene,casing(false),material,180);
    this.hostile=new Instances(scene,casing(false),material,320);
    this.jackets=new Instances(scene,casing(true),material,192);
    const solid=new T.MeshBasicMaterial({toneMapped:false});
    this.collars=new Instances(scene,new T.TorusGeometry(.46,.065,4,16).rotateX(Math.PI/2),solid,160);
    this.wakes=new PlasmaRibbons(scene,'volumetric-missile-wakes',1600,false);
    this.plasma=new PlasmaShots(scene,96);
    this.smoke=new SmokeRibbons(scene,'missile-smoke-ribbons',1600);
    this.friendly.mesh.name='friendly-penetrators';this.hostile.mesh.name='hostile-barbs';
    this.jackets.mesh.name='porcelain-salvo';this.collars.mesh.name='afterglow';
    this.history=new Map();this.free=[];this.flashes=[];this.clear();
  }
  clear(){
    for(const group of [this.friendly,this.hostile,this.jackets,this.collars,this.plasma]){group.n=0;group.end();}
    for(const record of this.history.values())this.free.push(record);
    this.history.clear();this.flashes.length=0;this.frame=0;this.discharge=0;this.wakes.finish();this.smoke.finish();
  }
  muzzle(e,now,hostile){
    if(!e.pos||!e.dir)return;
    const heavy=['rail','wave','beam','nova'].includes(e.action);
    const missile=e.propulsion==='rocket'||['funnel','seeker','barrage','missile'].includes(e.action);
    const optical=['pulse','laser','beam','wave','rail'].includes(e.action);
    const hue=optical?(hostile?0xffa06a:0xa9c6ff):missile?0xff9a4c:hostile?0xff8a3e:0xffb25e;
    this.flashes.push({origin:e.pos,dir:e.dir,at:now,life:heavy?.145:missile?.13:.085,
      reach:heavy?4.9:missile?2.75:2.9,hue,heavy,missile,optical,angle:++this.discharge*2.39996});
    if(this.flashes.length>48)this.flashes.shift();
  }
  contact(e,view){
    const p=e.pos,d=e.normal,k=e.force??.5,hue=e.owner==='enemy'?0xff8c4a:0xffc27a;
    view.puff(p,hue,3+k*3,.15+.2*k,3.7+k*5.0);
    view.fx.push({kind:'beam',p:{x:p.x+d.x*.04,y:p.y+d.y*.04,z:p.z+d.z*.04},
      end:{x:p.x+d.x*(1.3+k),y:p.y+d.y*(1.3+k),z:p.z+d.z*(1.3+k)},size:.22+.18*k,life:.10,max:.10,color:hue});
  }
  drawMuzzles(view,now,limited,reduced){
    for(let i=this.flashes.length-1;i>=0;i--){
      const f=this.flashes[i],t=(now-f.at)/f.life;if(t<0||t>=1){this.flashes.splice(i,1);continue;}
      velocity.copy(f.dir).normalize();const progress=(1-t),length=f.reach*(.56+Math.sin(Math.PI*t)*.44);
      fires.add(f.origin.x+velocity.x*length*.45,f.origin.y+velocity.y*length*.45,f.origin.z+velocity.z*length*.45,
        f.hue,(f.heavy?5.2:f.missile?3.2:3.6)*progress*(reduced?.45:1),f.heavy?24:16);
      const width=(f.heavy?1.04:f.missile?.60:.53)*(.40+.60*progress)*(reduced?.78:1);
      point.copy(f.origin).addScaledVector(velocity,length);
      view.beams.line(f.origin,point,width,f.hue,'muzzle',progress*(reduced?.65:1),f.angle);
      if(f.optical)continue;
      if(!reduced&&t>.35){
        // Powder smoke is pushed out ahead of the barrel and stays a moment after the flame.
        tail.copy(f.origin).addScaledVector(velocity,length*(.34+.30*t));const w=width*(1.2+1.9*t);
        view.vapor.add(tail.x,tail.y,tail.z,w*1.3,w*1.1,puffCode(f.angle*.159,t*.9),f.missile?0x9d9992:0x807a73,view.facing);
      }
      wakeSide.crossVectors(velocity,axis);if(wakeSide.lengthSq()<.001)wakeSide.set(1,0,0);wakeSide.normalize();
      crossSide.crossVectors(wakeSide,velocity);const spokes=reduced?2:limited||f.missile?3:5;
      for(let n=0;n<spokes;n++){
        const theta=n*Math.PI*2/spokes+f.angle,spread=width*(1.1+.28*(n%2));
        tail.copy(f.origin).addScaledVector(velocity,length*.14);
        previous.copy(tail).addScaledVector(velocity,length*(.24+.13*(n%2))).addScaledVector(wakeSide,Math.cos(theta)*spread).addScaledVector(crossSide,Math.sin(theta)*spread);
        view.streaks.line(tail,previous,width*.46,f.hue,'muzzle',progress*.72,theta);
      }
    }
  }
  smokeTrail(view,rec,alpha,limit,now,limited,reduced){
    // Join the previous pair of vertices exactly at every bend, including the
    // first sample after ignition. Keep old vapour adrift after the hit.
    previous.copy(rec.tip);
    const count=Math.min(rec.count,limit),ink=rec.hostile?smokeInkHostile:smokeInk;
    const drift=reduced?0:Math.max(0,now-rec.activeAt);
    let u=rec.path*.13,a0=alpha*.34;
    previous.y+=drift*.58;
    let joined=false;
    for(let j=0;j<count;j++){
      const index=(rec.head-j+samples)%samples;
      point.fromArray(rec.points,index*3);
      const life=Math.max(0,now-rec.times[index]),u1=rec.paths[index]*.13;
      if(!reduced){
        const age=life*life;
        point.x+=age*(.42*Math.sin(u1*.95+rec.seed)+.52);
        point.y+=age*(.74+Math.cos(u1*1.17-rec.seed)*.36);
        point.z+=age*Math.sin(u1*1.3+life)*.52;
      }
      segment.subVectors(point,previous);
      if(segment.lengthSq()<.002)continue;
      segment.normalize();eyeRay.subVectors(eye,previous);wakeSide.crossVectors(segment,eyeRay);
      if(wakeSide.lengthSq()<.0001){wakeSide.crossVectors(segment,axis);if(wakeSide.lengthSq()<.0001)wakeSide.set(1,0,0);}
      wakeSide.normalize();
      if(joined&&wakeSide.dot(lastSide)<0)wakeSide.negate();
      if(joined){shoreA.copy(shoreC);shoreB.copy(shoreD);}
      else{
        const width=.30*rec.body+drift;
        shoreA.copy(previous).addScaledVector(wakeSide,-width);shoreB.copy(previous).addScaledVector(wakeSide,width);
      }
      const t=Math.min(1,(j+1)/limit),billow=reduced?1:1+.14*Math.sin(u1*2.3+rec.seed+life*1.6);
      const spread=smokeWidth(t,rec.body)*.74*billow+.34*life;
      const a1=1.75*smokeAlpha(t,alpha)*Math.min(1,(count-j-1)*.88)*(reduced?.68:1);
      shoreC.copy(point).addScaledVector(wakeSide,-spread);shoreD.copy(point).addScaledVector(wakeSide,spread);
      this.smoke.quad(shoreA,shoreB,shoreC,shoreD,ink,u,u1,a0,a1);
      if(!reduced&&j<2&&alpha>.51)view.streaks.line(previous,point,j===0?.18:.12,0xff9a4a,'tracer',alpha*(j?.22:.50),rec.seed);
      if(!limited&&!reduced&&alpha>.6&&j>=3&&j%4===3){
        const w=spread*1.05;
        view.vapor.add(point.x,point.y,point.z,w*1.3,w*1.12,puffCode(index*.381+rec.seed,.14+.62*t),ink,view.facing);
      }
      lastSide.copy(wakeSide);previous.copy(point);u=u1;a0=a1;joined=true;
    }
  }
  // The grey body of an unguided or enemy rocket's trail, from the same sheet as the pilot's missile smoke.
  gas(view,rec,t0,t1,alpha,j,limited,reduced){
    const ink=rec.hostile?smokeInkHostile:smokeInk,w0=smokeWidth(t0,rec.body)*.86,w1=smokeWidth(t1,rec.body)*.86;
    shoreA.copy(previous).addScaledVector(wakeSide,-w0);shoreB.copy(previous).addScaledVector(wakeSide,w0);
    shoreC.copy(point).addScaledVector(wakeSide,-w1);shoreD.copy(point).addScaledVector(wakeSide,w1);
    const k=1.65*(reduced?.68:1);this.smoke.quad(shoreA,shoreB,shoreC,shoreD,ink,rec.path*.13-j*.31,rec.path*.13-(j+1)*.31,smokeAlpha(t0,alpha)*k*Math.min(1,(rec.count-j)*.5),smokeAlpha(t1,alpha)*k*Math.min(1,(rec.count-j-1)*.5));
    if(!limited&&!reduced&&j>=3&&j%4===3)view.vapor.add(point.x,point.y,point.z,w1*1.8,w1*1.55,puffCode(j*.381,.16+.62*t1),ink,view.facing);
  }
  trail(view,rec,alpha,limit,limited,reduced,now){
    if(rec.smoke){this.smokeTrail(view,rec,alpha,limit,now,limited,reduced);return;}
    previous.copy(rec.tip);
    const hostile=rec.hostile,ink=rec.hue,count=Math.min(rec.count,limit);
    for(let j=0;j<count;j++){
      const index=(rec.head-j+samples)%samples;
      point.fromArray(rec.points,index*3);segment.subVectors(point,previous);
      if(segment.lengthSq()<.001){previous.copy(point);continue;}
      segment.normalize();eyeRay.subVectors(eye,previous);wakeSide.crossVectors(segment,eyeRay);
      if(wakeSide.lengthSq()<.0001){wakeSide.crossVectors(segment,axis);if(wakeSide.lengthSq()<.0001)wakeSide.set(1,0,0);}
      wakeSide.normalize();
      const t0=j/limit,t1=(j+1)/limit,body=(rec.unguided?1.65:rec.blast?1.52:rec.funnel?.85:1.12)*(hostile?.82:.92);
      const start=body*(.46+1.15*t0),end=body*(.46+1.15*t1);
      // The flame of a rocket dies within a third of its trail; the oldest metres of any trail thin out to nothing.
      const heat=(t,i)=>alpha*(rec.motor&&!rec.funnel?.85*Math.max(0,1-3.1*t):rec.motor?.8:hostile?.50:.26)*(reduced?.66:1)*Math.min(1,Math.max(0,count-1-i)*.34);
      const energy=heat(t0,j),energy1=heat(t1,j+1);
      if(rec.motor&&!rec.funnel)this.gas(view,rec,t0,t1,alpha,j,limited,reduced);
      if(energy>.01)plumeBand(this.wakes,previous,point,wakeSide,start,end,t0,t1,ink,energy,energy1);
      if(!limited&&!reduced&&energy>.01){
        crossSide.crossVectors(segment,wakeSide).normalize();
        plumeBand(this.wakes,previous,point,crossSide,start*.74,end*.74,t0,t1,ink,energy*.38,energy1*.38);
      }
      if(energy1>.05&&j<(limited?4:6))view.streaks.line(previous,point,(hostile?.38:.20)*(1-.85*t0),ink,'tracer',energy*(1-t0)*.82,rec.seed);
      if(!reduced&&j>1&&!(rec.motor&&!rec.funnel)&&j%(rec.unguided?2:hostile?3:limited?5:4)===1){
        const haze=(rec.unguided?.95+j*.13:hostile?.62+j*.085:.60+j*.08)*alpha;view.vapor.add(point.x,point.y,point.z,haze*1.2,haze*1.05,puffCode(j*.381,.24+.5*t1),rec.unguided?0xa5a09a:hostile?0x9a857c:0x9fb4bd,view.facing);
      }
      previous.copy(point);
    }
  }
  update(view,run,limited,reduced){
    ++this.frame;
    this.wakes.setFlow(run.time,reduced);this.smoke.setFlow(run.time,reduced);this.plasma.setClock(reduced?0:run.time);
    if(view.eyeCenter)eye.copy(view.eyeCenter);else view.camera.getWorldPosition(eye);
    for(const group of [this.friendly,this.hostile,this.jackets,this.collars,this.plasma])group.visibleTo(view.renderer?.xr?.isPresenting?view.hullFrusta:null,2);
    this.drawMuzzles(view,run.time,limited,reduced);
    for(const p of run.projectiles){
      const hostile=p.owner==='enemy',unguided=p.weapon?.propulsion==='rocket';
      const isBossRound=Boolean(p.bossRound);
      const isBomb=p.bossRound==='proximity'||p.bossRound==='grenade'||p.bossRound==='bomb';
      const rocket=unguided||p.style==='missile'||p.style==='barrage'||p.bossRound==='barrage'||p.weapon?.family==='missile'||p.weapon?.lockTime;
      const explosive=Boolean(p.weapon?.blastRadius)||isBomb;
      const curved=rocket||isBomb||Boolean(p.weapon?.gravity)||Boolean(p.smokeTrail);
      const funnel=p.style==='funnel',pulse=p.style==='pulse';
      const plasma=!rocket&&!isBomb&&(pulse||p.style==='plasma'||p.style==='beam'||p.weapon?.kind==='plasma');
      const solidSlug=!rocket&&!plasma&&!explosive;
      const density=run.projectiles.length>28?.78:1;
      const width=isBomb?1.58:rocket?(funnel?.75:unguided?1.22:hostile?1.24:1.02):explosive?1.48:hostile?.98:.76;
      const length=isBomb?2.25:rocket?(p.style==='missile'?2.55:funnel?1.75:2.45):explosive?1.72:hostile?1.55:1.12;
      const side=hostile?'hostile':'ally';
      const hue=plasma?plasmaInk[side]:funnel?bitInk[side]:rocket||isBomb?0xff9142:hostile?hostileColor:alliedColor;
      velocity.set(p.vx,p.vy,p.vz);const speed=velocity.length();if(speed<.01)continue;
      attitude.setFromUnitVectors(axis,velocity.multiplyScalar(1/speed));
      // TURRET-VISUAL + HOSTILE READABILITY: ensure incoming enemy rounds stay clearly visible at long range so pilots can read fire lanes and dodge.
      const hints=p.weapon?.emplacementRound?projectileDisplayHints(p):null;
      const dist=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
      const minDeg=hints?.minAngularDegrees??(hostile?(isBomb?1.25:rocket?.92:.62):0);
      const grow=minDeg>0?apparentScale(width,dist,minDeg):1;
      const distSq=dist*dist,near=distSq<(limited?76:155)**2;
      // A single detailed shell replaces the stacked dart and jacket on a
      // flyby. Distant salvos share the cheaper tracer geometry.
      if(!plasma&&(!limited||distSq>1.26**2)){
        if(rocket&&!funnel&&near&&this.jackets.n<(limited?14:96))
          this.jackets.add(p.x,p.y,p.z,width*grow*.78,length*grow*.89,width*grow*.78,hostile?0xe9c9ac:0xf4f4ee,attitude);
        else{
          const gauge=width*grow*(solidSlug?.345:rocket?.67:.86);
          (hostile?this.hostile:this.friendly).add(p.x,p.y,p.z,gauge,length*grow*(solidSlug?.55:.89),gauge,
            hostile?(isBomb?0xe8b98a:solidSlug?0xffcf9a:0xe0b296):funnel?0xc2cbdc:0xfff0d8,attitude);
        }
      }
      // A fused shell carries one lit band close around its body.
      if((explosive&&!rocket||isBomb)&&(near||!limited)){
        const r=width*grow*.36;this.collars.add(p.x,p.y,p.z,r,r,r,isBomb?fuseColor:hue,attitude);
      }
      tail.copy(p).addScaledVector(velocity,-Math.min(speed*p.age,length*grow*(solidSlug?.15:plasma?.04:.383)));
      const lit=!rocket||p.age>=Math.min(.19,p.vls?.ignition??p.weapon?.ignition??0);
      const ignition=lit&&rocket?Math.min(1,p.age/.085):0;
      // Solid shot carries no lamp of its own: the tracer line does the talking. Only plasma and fused heads glow.
      const plume=(isBomb?1.10:rocket?(lit?(hostile?.62:.50):.18):plasma?0:solidSlug?(hostile?.50:.34):.52)*(reduced?.68:1)*density;
      const glow=Math.min(plume,Math.max(.08,tail.distanceTo(eye))*(limited||reduced?.26:.42));
      const floor=grow>1?width*grow*(hostile?1.65:1.4):0;
      // What burns in flight lights the deck it passes over.
      if(plasma)fires.add(p.x,p.y,p.z,hue,pulse?1.2:2.3,pulse?10:16);
      else if(isBomb)fires.add(p.x,p.y,p.z,0xffa050,1.3,12);
      else if(rocket&&lit)fires.add(tail.x,tail.y,tail.z,funnel?hue:0xff8a34,funnel?.5:1.0,9);
      if(plasma){const r=(pulse?.46:.78)*grow*(reduced?.86:1);this.plasma.put(p.x,p.y,p.z,r,hue,view.facing,p.id*.618);}
      else view.flares.add(tail.x,tail.y,tail.z,Math.max(glow,floor),Math.max(glow,floor),1,hue,view.facing);
      if(isBossRound&&!rocket)this.drawBossRound(view,p,reduced);
      if((hints?.tracer||hostile&&isBomb)&&curved){
        // A bright head and a short streak keep a slow heavy round visible against the sky.
        point.copy(p).addScaledVector(velocity,-Math.min(p.age,.15)*speed);
        view.streaks.line(p,point,.42*grow,isBomb?0xffbe73:0xffb38a,'tracer',reduced?.75:1,p.id*.73);
      }
      if(rocket&&lit){
        const length=(funnel?2.60:unguided?5.1:hostile?4.8:4.2)*(.55+.53*ignition)*(reduced?.87:.90+.09*Math.sin(p.age*32+p.id));
        if(near&&!reduced){
          point.copy(tail).addScaledVector(velocity,-Math.min(length*.46,p.age*speed));
          view.streaks.line(tail,point,funnel?.15:hostile?.26:.21,funnel?0xe8eeff:0xffe2b4,'tracer',.98,p.id*.29);
        }
        point.copy(tail).addScaledVector(velocity,-Math.min(length,p.age*speed));
        view.beams.line(tail,point,(funnel?.44:unguided?.74:hostile?.62:.50)*(reduced?.76:1),
          funnel?hue:0xff8a34,'motor',(reduced?.73:1.2)*density,p.id*.73);
        if(!funnel&&!limited&&!reduced&&dist<102&&density===1){
          previous.copy(tail).addScaledVector(velocity,-Math.min(length*.315,p.age*speed));
          view.streaks.line(tail,previous,.19,0xfff2cd,'needle',1.24,p.id);
        }
      }
      if(!curved){
        const span=Math.min(speed*p.age,plasma?5.9:hostile?8.8:6.6,speed*(plasma?.074:hostile?.107:.055));
        point.copy(p).addScaledVector(velocity,-span);
        const width=(plasma?(pulse?.52:.86):hostile?.36:.22)*grow*density;
        view.streaks.line(p,point,width,hue,plasma?'corona':'needle',reduced?.87:1.31,p.id*.73);
        if(!limited&&!reduced&&near){
          previous.copy(p).addScaledVector(velocity,-span*(plasma?.29:.36));
          view.beams.line(p,previous,width*(plasma?.46:.41),plasma?hue:hostile?0xffd59c:0xfff3dc,'needle',plasma?.55:1.32,p.id*.45);
        }
        // A straight heavy round with a smoke hint (ER heavy) also keeps a smoke history.
        if(hints?.trail!=='smoke'&&!p.smokeTrail)continue;
      }
      if(rocket&&!lit)continue;
      let rec=this.history.get(p.id);
      if(!rec){
        rec=this.free.pop()||{points:new Float32Array(samples*3),paths:new Float32Array(samples),times:new Float32Array(samples),tip:new T.Vector3()};
        this.history.set(p.id,rec);rec.last=-Infinity;rec.path=0;rec.committed=false;rec.count=0;rec.head=-1;rec.guiding=Boolean(p.target);
        rec.hostile=hostile;rec.hue=hue;rec.blast=explosive;rec.funnel=funnel;rec.unguided=unguided;rec.motor=rocket;rec.seed=p.id*.73;
        rec.smoke=trailStyle(p,hints??projectileDisplayHints(p))==='smoke';rec.body=hostile?1.19:rec.blast?1.22:1.08;
      }
      if(rocket&&rec.guiding&&!p.target){
        rec.guiding=false;rec.committed=true;
      }else if(rec.count===0||p.target)rec.committed=false;
      if(rec.committed){
        point.copy(p).addScaledVector(velocity,length*.34);
        view.streaks.line(p,point,hostile?.29:.22,hue,'tracer',.74,rec.seed);
      }
      if(rec.count>0)rec.path+=rec.tip.distanceTo(tail);
      rec.seen=this.frame;rec.tip.copy(tail);rec.activeAt=run.time;
      if(run.time-rec.last>=(rec.smoke?smokeSpacing:.036)||rec.last>run.time){
        rec.head=(rec.head+1)%samples;rec.count=Math.min(samples,rec.count+1);rec.last=run.time;
        rec.times[rec.head]=run.time;rec.paths[rec.head]=rec.path;rec.tip.toArray(rec.points,rec.head*3);
      }
    }
    const spans=Math.max(4,Math.min(reduced?7:limited?15:samples,Math.floor(1050/Math.max(1,this.history.size*(limited||reduced?1:2)))));
    for(const [key,rec] of this.history){
      const age=run.time-rec.activeAt,fade=rec.seen===this.frame?1:Math.max(0,1-age/(rec.smoke?smokeLinger:reduced?.12:.29));
      if(fade>0&&age>=0)this.trail(view,rec,fade,spans,limited,reduced,run.time);
      else{this.history.delete(key);this.free.push(rec);}
    }
    this.friendly.end();this.hostile.end();this.jackets.end();this.collars.end();this.plasma.end();this.wakes.finish();this.smoke.finish();
  }
  drawBossRound(view,p,reduced){
    velocity.set(p.vx,p.vy,p.vz).normalize();
    const fuse=p.weapon?.fuseRadius,blast=p.weapon?.blastRadius;
    const isBomb=Boolean(fuse||blast);
    if(!isBomb){
      // Each gun signs its own line: a rifle leaves one long hot wire, a rotary cannon a chain of short
      // beads, a thrown lane something in between. Plasma already burns as an orb.
      if(p.bossRound==='plasma')return;
      const rotary=p.bossRound==='vulcan',rifle=p.bossRound==='rifle';
      const reach=Math.min(p.age*Math.hypot(p.vx,p.vy,p.vz),rotary?2.7:rifle?8.6:5.2);
      point.copy(p).addScaledVector(velocity,-reach);
      view.streaks.line(p,point,rotary?.34:rifle?.30:.36,rotary&&p.id%3===0?0xff6a2c:rotary?0xffa043:rifle?0xffb765:barrageColor,'needle',reduced?.85:1.35,p.id*.73);
      return;
    }
    point.copy(p).addScaledVector(velocity,-3.8);
    view.streaks.line(p,point,.52,fuse?fuseColor:0xff9d4a,'tracer',.98);
    const ringColor=fuse?fuseColor:0xff7b42;
    view.flares.add(p.x,p.y,p.z,2.3,2.3,1,ringColor,view.facing);
    wakeSide.crossVectors(velocity,axis);
    if(wakeSide.lengthSq()<.001)wakeSide.set(1,0,0);
    wakeSide.normalize();
    crossSide.crossVectors(velocity,wakeSide);
    const steps=reduced?8:12;
    const rings=fuse?[fuse,blast||fuse*1.6]:[blast*.55,blast];
    for(let n=0;n<steps;n++){
      const a=n/steps*Math.PI*2,b=(n+.75)/steps*Math.PI*2;
      for(let ri=0;ri<rings.length;ri++){
        const radius=rings[ri];
        tail.copy(p).addScaledVector(wakeSide,Math.cos(a)*radius).addScaledVector(crossSide,Math.sin(a)*radius);
        previous.copy(p).addScaledVector(wakeSide,Math.cos(b)*radius).addScaledVector(crossSide,Math.sin(b)*radius);
        view.streaks.line(tail,previous,.095,ringColor,'edge',ri===0?.78:.38);
      }
    }
  }
}

// A detonation's event supplies the physics radius. Both the near rim and the polar arc live at its impact altitude.
export function drawBlastFront(view,e,age,limited){
  const r=e.radius,p=e.p,progress=Math.min(1,age),color=e.color;
  if(view.run?.stage.ravenLook&&e.high==null&&!e.proximity){
    // Broken light and rolling dust on the shock front. No vertical guide
    // circles through the cockpit after the collision has already resolved.
    if(!Number.isFinite(e.floor))return;
    const t=1-progress,d=Math.max(.25,r*Math.sqrt(progress)),lift=p.y-e.floor;
    // The burst itself brings its smoke and its ring of dust along (reactor-burst.mjs). Then only a few sparks run ahead of it.
    const count=limited?5:15,bare=!!e.burning;
    if(lift>d+.4)return;
    const radius=Math.sqrt(Math.max(.15,d*d-lift*lift));
    if(radius<.45)return;
    for(let j=0;j<count;j++){
      // Uneven tongues of dust, or of water off a wet deck, driven out low over the ground.
      const h=(j*.61803+Math.abs(p.x)*.37)%1,k=(j*.75488+Math.abs(p.z)*.29)%1;
      const angle=(j+(limited?.17:h*.9))*Math.PI*2/count+.05*p.x,x=Math.cos(angle),z=Math.sin(angle);
      const y=e.floor+.18+(limited?.45:.22+.5*k)*progress;
      const spread=radius*(limited?.93+.10*Math.sin(j*11.5):j%3===2?.55+.2*k:.86+.2*k);
      point.set(p.x+x*spread,y,p.z+z*spread);
      if(limited&&point.distanceToSquared(view.eyeCenter)<6.5)continue;
      const width=Math.min(3.7,.95+r*.27)*Math.sqrt(t)*(limited?1:(.62+.75*h)*(.34+.72*Math.sqrt(progress)));
      if(!bare){
        const n=view.vapor.n;view.vapor.add(point.x,point.y,point.z,width*(limited?1.35:1.75),width*(limited?.78:.70),puffCode(j*.381+p.x,limited?.12+.8*progress:.03+.89*progress),j%2?0xab9584:0x908a82,view.facing);
        view.vapor.over?.(n,e.floor);
      }
      if(progress<.56&&!view.lowMotion&&(limited||j%2===0)){
        tail.set(point.x-x*spread*.18,y+.15,point.z-z*spread*.18);
        view.streaks.line(tail,point,.073,j%2?0xffbd81:0xff793d,'tracer',t*t,j);
      }
    }
    return;
  }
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
