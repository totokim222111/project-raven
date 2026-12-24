import * as T from 'three';
import {stencil} from '../tide-surface.mjs';
import {loadFortress} from '../c02-armour.mjs';
import {kneeling,kneelPads,legsOf} from '../camel-layout.mjs';
import {colossi} from '../colossus.mjs';
import {SCALE,C02_ID,C02_ORIGIN,C02_LEGS} from './mission.mjs';

const {PI}=Math;
const glacier=0x95adc4,iceSteel=0x384b5e,slate=0x232f3d,frostGlow=0x78ecff,ink=0x111a24;

export function weather(){
  return {
    frost:1,skyLight:new T.Vector3(.70,.80,.92),
    waterLight:new T.Vector3(.52,.72,.90),
    air:new T.Vector3(.36,.46,.58),
    sunDir:new T.Vector3(-.50,.46,-.73).normalize(),
    fog:.0044,wet:.85,
    spot:new T.Vector3(0,26,-46),
    lantern:new T.Vector3(0,12,-46),
    portLight:new T.Vector3(.95,1.28,1.68),
  };
}

function condenser(b,l,x,z,h,low){
  const n=low?8:18,ochre=0xc36a31;
  b.box(x,h*.5-1,z,11.85,h+2,11.85,iceSteel);
  b.box(x,2.3,z,14,4.8,13.8,slate,0,0,0,.8);
  b.box(x,h-.5,z,12.7,1.4,12.7,glacier);
  // An insulated return duct beside a capped pressure vessel.
  b.tube(x,h+1.2,z,5.32,2.6,slate,n);
  b.tube(x,h+2.94,z,5.06,1.05,glacier,n,0,4.25);
  const tall=z>0?4.8:10.7;
  b.tube(x,h+3+tall*.5,z,4.12,tall,iceSteel,n,0,3.17);
  b.tube(x,h+2.7+tall,z,3.41,1.37,ochre,n);
  b.tube(x,h+3.8+tall,z,3.66,1,glacier,n,0,2.94);
  b.tube(x,h+4.56+tall,z,2.62,.65,ink,n);
  for(let i=0;i<2;i++)b.tube(x,h+1.15+i*.75,z,5.43,.23,i?glacier:ochre,n);
  for(const side of [-1,1]){
    const edge=z+side*6;
    const offset=x+side*4.95;
    b.box(offset,h*.57,edge,1.93,h*.91,2,slate,0,0,0,.77);
    b.box(offset,h*.74,edge+side*.96,.65,h*.36,.38,ochre);
    b.tube(x-side*4.94,h*.57,edge,.79,h*.83,glacier,low?6:10);
    b.box(x,h*.58,edge,7.64,h*.62,.71,ink);
    for(let i=0;i<7;i+=low?2:1){
      const y=h*(.32+.074*i);
      b.box(x,y,edge+side*.43,7.2,h*.042,.74,iceSteel);
      if(!low)b.box(x,y+.35,edge+side*.59,7.25,.115,.5,glacier);
    }
    b.box(x,h*.85,edge+side*.26,8.52,1.26,1.49,slate);
    b.box(x,h*.848,edge+side*1.055,5.24,.73,.12,0xf6cc8b,51);
    l.add(x,h*.85,edge+side*1.4,0xffbb73,5.1,2.55);
    const out=x+side*6;
    for(const k of [-1,1]){
      b.tube(out,h*.5,z+k*3.31,1.02,h,slate,low?6:10);
      b.tube(out,h*.72,z+k*3.31,1.11,1.8,ochre,low?6:10);
    }
    b.box(out,h*.65,z,1.32,h*.56,4.67,glacier);
    b.box(out+side*.69,h*.73,z,.19,h*.27,2.57,ink);
    for(const k of [-1,1])b.box(out+side*.82,h*.73,z+k*.55,.15,h*.21,.45,frostGlow,2.18);
  }
}

function iceLock(b,l,low){
  // Recessed central shutter with interlocked edge guides.
  b.box(0,10,-88.73,32,20,1.16,ink);
  for(let j=0;j<8;j++)b.box(0,1.11+j*2.12,-88,30,1.96,.57,iceSteel);
  for(const side of [-1,1]){
    b.box(side*15.5,10,-87.72,1.4,21,1.7,0xb5592c);
    b.box(side*25.4,17,-88,17.3,8.1,4.7,iceSteel,0,0,0,.79);
    b.box(side*25.4,18.6,-85.4,13,1.85,.57,ink);
    b.box(side*25.4,18.6,-85.05,12,1.1,.24,0xffd99a,51);
    for(let i=0;i<3;i++){
      const x=side*(19+i*7.4);
      b.box(x,7.2,-87.1,3.78,15,5.1,slate,0,0,0,.55);
      b.box(x,9,-84.42,1.15,5,.3,glacier);
      if(!low)b.tube(x,25,-94,2.1,6,glacier,10);
    }
    l.add(side*25.4,18.6,-84.2,0xffaf63,8,4);
  }
}

export function build(root,env,plan,b,l,low,rng,kit){
  // Frozen glacial perimeter bastions matching collision barriers
  for(const [x,z,h] of [[-60,-58,24],[60,-58,24],[-58,12,20],[58,12,20]]){
    condenser(b,l,x,z,h,low);
  }

  b.box(0,11,-94,72,22,10,slate);
  b.box(0,22.6,-94,74,1.4,10.8,glacier);
  iceLock(b,l,low);
  b.box(0,14,-87.3,30,3.0,.4,ink);
  stencil(root,'북부 설원 전선　·　C-02 다큰낙타 진격로',0,14,-87,26,1.5,{plate:null,tone:'#9ef4ff',glow:2.6});

  for(const [x,z,ry] of [[-20.6,58,PI*.5],[20.6,58,-PI*.5],[-66,-22,0],[66,-22,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }
  for(const [x,z] of [[-20.6,52],[20.6,52],[-20.6,70],[20.6,70]]){
    kit.add('barrier_jersey',x,0,z,{ry:0});
  }

  // C-02 arrives with the armour of the sortie (never while the solids are baked, which has no window).
  const shade=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.012,.023,.035,.78*(1.-smoothstep(.18,1.,dot(v,v))));}'});
  const feet=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),shade,5);
  feet.frustumCulled=false;feet.visible=false;root.add(feet);
  const matrix=new T.Matrix4(),aim=new T.Vector3();
  let camel=null,closed=false,wreck=null;
  const cast={on:false,x:0,z:0,reach:34};colossi.add(cast);
  const prevPrepare=root.userData.prepareEquipment;
  root.userData.prepareEquipment=async(isCompact,renderer)=>{
    await prevPrepare?.(isCompact,renderer);
    if(typeof window==='undefined'||camel)return;
    const made=await loadFortress(low);
    if(closed||camel){made.dispose();return;}
    camel=made;root.add(camel.group);camel.prepare(renderer);
  };
  const prevRetire=root.userData.retireLandscape;
  root.userData.retireLandscape=()=>{
    closed=true;colossi.delete(cast);camel?.dispose();camel=null;
    prevRetire?.();
  };

  return (run,t)=>{
    if(!camel)return;
    const u=run.units?.find(v=>v.id===C02_ID);
    const live=Boolean(u&&u.hp>0&&!u.departed);
    if(u&&u.hp<=0&&!wreck)wreck={x:u.x,z:u.z,yaw:u.yaw,crouch:u.crouch??0,at:t,pads:structuredClone(u.pads??null)};
    const broken=new Set(C02_LEGS.filter(q=>run.route?.brokenLegs?.has(q.id)||wreck).map(q=>q.key));
    const collapse=wreck?Math.min(1,(t-wreck.at)/2.4):0,fall=collapse*collapse*(3-2*collapse);
    const f={
      x:live?u.x:wreck?wreck.x:C02_ORIGIN.x,
      z:live?u.z:wreck?wreck.z:C02_ORIGIN.z,
      yaw:live?u.yaw:wreck?wreck.yaw:2.68,
      pads:live?u.pads:wreck?kneelPads(wreck.pads,fall):null,
      gait:live?(u.gait??0):0,
      heave:0,crouch:live?(u.crouch??0):wreck?wreck.crouch+(kneeling-wreck.crouch)*fall:0,
      broken,coreOpen:Boolean(live&&u.coreOpen),
    };
    const legs=legsOf(f);
    cast.on=true;cast.x=f.x;cast.z=f.z;
    feet.visible=true;
    const cos=Math.cos(f.yaw),sin=Math.sin(f.yaw);
    for(const [i,{foot}] of legs.entries()){
      const x=f.x+SCALE*(cos*foot.across+sin*foot.along),z=f.z+SCALE*(sin*foot.across-cos*foot.along);
      feet.setMatrixAt(i,matrix.makeScale(13,1,14).setPosition(x,.069+Math.min(0,foot.up*SCALE),z));
    }
    feet.setMatrixAt(4,matrix.makeScale(49,1,52).setPosition(f.x+4,.063,f.z+6));
    feet.instanceMatrix.needsUpdate=true;
    const pilot=run.actor;
    if(pilot)aim.set(pilot.x,(pilot.y??0)+2.4,pilot.z);
    camel.update(f,legs,t,u,{broken,collapse:fall,dead:Boolean(wreck),stoppedAt:wreck?.at,target:pilot?aim:null,
      attack:live?u.duelCombat?.attack:null,picked:C02_LEGS.find(q=>q.id===run.target?.id)?.key,
      crews:C02_LEGS.map(q=>run.units?.find(v=>v.id===q.id))});
  };
}
