import * as T from 'three';
import {Plates,Lenses,stencil} from './tide-surface.mjs';
import {clamp} from './routing.mjs';
import {approachSeconds,transferSeconds,tenderPose} from './carrier.mjs';
import {loadTender} from './tender-armour.mjs';
const light=0xd3cfb8,warm=0xfa943f,white=0xffe4b0,brown=0x9e4126,tar=0x181f23,grey=0x596669,
  alloy=0x343d44,paint=0xc88633,iris=0x9bd9f6;
const {sin,cos,PI}=Math;
const ease=x=>{const v=clamp(x);return v*v*(3-2*v);};
function fan(b,l,x,y,z,side,low){
  const n=low?12:24;
  b.beam(x*.235,y-.15,z*.41,x,y,z,.76,alloy,0,1.31);
  b.beam(x*.34,y-.66,z*.67,x*.94,y-.19,z,.47,grey);
  b.tube(x,y-.121,z,1.84,1.81,alloy,n,0,2.21,false);
  b.tube(x,y+.79,z,2.22,.27,paint,n,0,2.15,false);
  b.tube(x,y+.87,z,2.15,.18,light,n,0,2.13);
  b.tube(x,y+.967,z,1.938,.071,tar,n);
  b.tube(x,y+1.11,z,.46,.41,grey,8,0,.28);
  b.tube(x,y-.98,z,1.85,.31,tar,n,0,1.92,false);
  b.tube(x,y-1.17,z,1.73,.14,light,n,0,1.89,false);
  b.tube(x,y-1.4,z,1.63,.35,grey,n,0,1.696,false);
  for(let i=0;i<n;i++){
    const q=i*2*PI/n,si=sin(q),co=cos(q);
    b.beam(x+si*.372,y+1.13,z+co*.372,x+sin(q+.32)*1.93,y+.999,z+cos(q+.32)*1.93,.193,alloy);
    if(i%2===0){
      b.box(x+si*2.02,y+.08,z+co*2.02,.32,1.52,.19,(i%4===0)?grey:brown,0,q);
      if(!low)b.box(x+si*1.78,y-1.35,z+co*1.78,.333,.54,.083,tar,0,q);
    }
  }
  for(const s of [-1,1]){
    b.box(x+s*1.76,y-.671,z,.198,.21,.292,iris,3.12);
    b.box(x,y+.378,z+s*2.137,.613,.245,.326,tar);
    b.box(x,y+.379,z+s*2.34,.421,.116,.124,s>0?white:warm,3.85);
    l.add(x,y+.379,z+s*2.45,s>0?white:warm,1.6,1.1);
  }
  b.tube(x,y-1.61,z,1.55,.134,iris,n,3.52,1.61);
  l.add(x,y-1.82,z,0x8dd9ff,3.37,2.6);
}
function deck(parent,env,low){
  const b=new Plates(),l=new Lenses();
  b.box(0,.15,-.63,5.17,2.26,10.7,alloy,0,0,0,.824);
  b.box(0,.42,.91,5.87,1.54,7.12,paint,0,0,0,.91);
  b.box(0,1.16,-1.41,3.18,1.76,5.87,grey,0,0,0,.75);
  b.box(0,1.23,1.66,3.46,1.21,2.89,light,0,0,0,.92);
  b.box(0,1.41,3.184,3.21,.55,.359,tar);
  b.box(0,.51,4.05,4.5,.36,1.87,alloy);
  // Forward barbette carries an optical rangefinder, not a pilot.
  b.box(0,-.09,4.95,2.14,.89,1.23,tar);
  b.box(0,-.12,5.636,1.67,.168,.21,iris,4.86);l.add(0,-.1,5.84,iris,2.78,.95);
  b.box(0,-.87,4.44,3.23,.47,1.53,grey);
  for(const sign of [-1,1]){
    for(const z of [-3.02,2.13])fan(b,l,5.38*sign,0,z,sign,low);
    b.box(sign*1.89,.172,4.47,1.25,1.77,.94,paint,0,0,sign*.24,.74);
    b.box(sign*1.97,.016,5.02,.672,.53,.249,tar);
    b.box(sign*1.97,.094,5.173,.59,.316,.058,white,4.03);l.add(sign*1.97,.094,5.21,white,1.7);
    b.box(sign*1.84,.21,-6.03,1.383,2.61,3.77,grey,0,0,0,.71);
    b.box(sign*1.82,.47,-7.57,.691,3.67,1.73,paint,0,0,sign*.62,.52);
    b.box(sign*2.121,2.403,-7.67,.33,.232,1.25,0xff4225,22);
    b.box(sign*1.86,-1.23,-2.57,1.43,1.77,5.96,brown,0,0,0,.95);
    b.box(sign*1.86,-2.11,-2.57,1.52,.235,5.87,tar);
    for(let i=0;i<7;i++){
      b.box(sign*1.86,-1.73,-4.93+i*.788,1.49,.943,.232,grey);
      b.box(sign*1.72,1.714,-4.72+i*.732,.242,.361,.554,alloy);
    }
    if(!low){
      for(let i=0;i<19;i++){
        b.box(sign*2.87,.048,-2.55+i*.34,.156,1.015,.127,i%7===0?light:tar);
        b.box(sign*.65,2.05,-4.03+i*.228,.952,.112,.101,tar);
      }
      b.line(sign*1.83,-1.17,-5.86,sign*.91,-1.44,2.55,.142,.84,tar);
      b.line(sign*1.28,.71,-5.86,sign*1.427,1.47,1.11,.106,-.48,light);
    }
  }
  b.mesh(parent,env.alloy,'tender / lift fans and fuselage');l.mesh(parent,env);
  stencil(parent,'S   09',0,.38,5.59,1.48,.354,{tone:'#ecdfa7',plate:null});
}
function coupler(parent,env,low){
  const p=new Plates(),l=new Lenses();
  p.box(0,0,0,3.55,1.69,1.38,paint,0,0,0,.86);
  p.box(0,.97,0,2.13,.377,1.23,alloy);
  p.box(0,1.35,0,1.425,.683,1.05,grey);
  p.box(0,.124,.723,2.174,1.01,.179,tar);
  for(const sign of [-1,1]){
    p.box(sign*1.43,-.18,.234,.53,1.57,1.33,grey);
    p.box(sign*1.43,-.37,.972,.367,.72,.167,iris,3.12);
    p.box(sign*1.26,-.848,.287,.885,.25,1.366,tar);
    p.box(sign*.83,-.585,.805,.198,.202,.238,warm,4.12);
    l.add(sign*1.44,-.41,1.14,iris,.87,1.21);
    if(!low)for(let j=0;j<6;j++)p.box(sign*(.2+j*.16),-.685,.478,.087,.196,.52,tar);
  }
  p.mesh(parent,env.alloy,'tender / optical socket');l.mesh(parent,env);
  stencil(parent,'접　속',0,.154,.865,1.65,.658,{tone:'#a1ebfa',glow:2.1,plate:null});
}
function jaw(parent,env,s){
  const b=new Plates();
  b.box(s*.31,0,.65,.73,.87,1.82,tar);
  b.box(s*.355,.06,.612,.763,.78,1.42,paint);
  b.box(s*.344,.122,1.411,.498,.965,.241,grey);
  b.box(s*.045,.041,1.765,.444,1.057,.91,light,0,-s*.444);
  b.box(-s*.279,.06,2.19,.275,.691,.583,tar,0,-s*.66);
  b.box(-s*.094,.06,2.075,.215,.415,.308,iris,2.43);
  b.tube(s*.382,.0,.0,.446,1.07,alloy,10);
  return b.mesh(parent,env.alloy,'tender / articulated lock');
}
function pump(parent,env){
  const b=new Plates();
  b.box(0,.5,0,.495,1,.568,grey);
  for(const s of [-1,1]){
    b.box(s*.441,.5,0,.213,.99,.367,tar);
    b.box(s*.441,.613,.221,.191,.231,.141,warm,2.47);
  }
  for(let i=0;i<9;i++)b.box(0,.074+i*.101,.321,.82,.033,.088,i%2?tar:paint);
  return b.mesh(parent,env.alloy,'tender / telescoping umbilical');
}
export function buildTender(root,env,site,low){
  const system=new T.Group(),hull=new T.Group(),plug=new T.Group();
  system.name='S-09 / support';system.visible=false;root.add(system);system.add(hull,plug);
  system.position.set(site.x,site.y,site.z);system.rotation.y=site.yaw;
  deck(hull,env,low);coupler(plug,env,low);
  const link=pump(system,env),jaws=[jaw(plug,env,-1),jaw(plug,env,1)];
  const up=new T.Vector3(0,1,0),path=new T.Vector3(),start=new T.Vector3(),dest=new T.Vector3();
  const side=new T.Vector3(),flightPose={};
  // What is drawn above is the solid the contact tables were measured from. In the game the armour of tender-armour.mjs
  // takes its place; should the file never arrive, the plain craft still comes.
  let craft=null,closed=false;const worn={plug:plug.position,yaw:0,grip:0,lids:0,link:0,ready:false};
  if(typeof window!=='undefined'){
    const data=root.userData,prepare=data.prepareEquipment,retire=data.retireLandscape;
    const dress=async renderer=>{
      if(craft||closed)return;
      const made=await loadTender(low).catch(e=>{console.warn('S-09',e);return null;});
      if(!made)return;
      if(craft||closed){made.dispose();return;}
      craft=made;system.add(craft.group);hull.visible=plug.visible=link.visible=false;craft.prepare(renderer);
    };
    data.prepareEquipment=async(compact,renderer)=>{await Promise.all([prepare?.(compact,renderer),dress(renderer)]);};
    data.retireLandscape=()=>{closed=true;retire?.();craft?.dispose();craft=null;};
  }
  return (time,s)=>{
    const h=s.haul;
    system.visible=h?.site===site&&tenderPose(h,time,flightPose);
    if(!system.visible)return;
    const approach=time-h.since;
    const climb=h.release==null?0:time-h.release;
    const piston=ease((approach-1.24)/(approachSeconds-1.24))*(1-ease((climb-.372)/1.66));
    hull.position.set(flightPose.x,flightPose.y,flightPose.z);
    hull.rotation.set(flightPose.rx,flightPose.ry,flightPose.rz);
    start.copy(hull.position);start.y-=1.32;start.z+=2.52;
    const coupled=h.insert!=null?clamp((time-h.insert)/transferSeconds):0;
    const grip=ease(coupled*1.72)*(1-ease(climb*1.86));
    dest.set(0,.082*sin(time*2),0);
    if(h.dock&&grip>0){
      side.set(h.dock.x-site.x,h.dock.y+1.62-site.y,h.dock.z-site.z);
      side.applyAxisAngle(up,-site.yaw);
      const reach=Math.max(.0,1-4.34/Math.max(1,Math.hypot(side.x,side.z)));
      dest.x=side.x*reach*grip;dest.z=side.z*reach*grip;dest.y+=side.y*grip;
      plug.rotation.y=Math.atan2(side.x,side.z)*grip;
    }else plug.rotation.y=0;
    plug.position.copy(start).lerp(dest,piston);plug.position.y-=1.42*(1-piston);
    path.subVectors(start,plug.position);link.scale.y=Math.max(.01,path.length());
    link.position.copy(plug.position);link.quaternion.setFromUnitVectors(up,path.normalize());
    for(let i=0;i<2;i++){
      const sign=i?1:-1;
      const lock=ease((grip-.59)*2.45);
      jaws[i].position.set(sign*(1.69-.76*lock),0,-.22+.525*lock);
      jaws[i].rotation.y=sign*(.558*(1-lock)-.14*lock);
      worn.grip=lock;
    }
    if(!craft)return;
    hull.updateMatrix();worn.hull=hull.matrix;worn.yaw=plug.rotation.y;worn.lids=ease(piston*2.6);
    worn.link=h.release!=null?1:coupled;worn.ready=approach>approachSeconds&&h.release==null;
    craft.update(time,worn);
  };
}
