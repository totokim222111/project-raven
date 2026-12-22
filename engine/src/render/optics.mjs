import {fieldLight} from './environment-light.mjs';
import * as T from 'three';

export const sunDirection=fieldLight.fieldSun.value;
export const spillUniforms={
  pulsePosition:{value:[new T.Vector4(),new T.Vector4()]},
  pulseColor:{value:[new T.Color(0),new T.Color(0)]},
  beamStart:{value:new T.Vector4()},beamAxis:{value:new T.Vector4()},beamColor:{value:new T.Color(0)},
};

// Two point emitters and one finite light shaft supply nearby armor, vapor and wet surfaces.
export const beamLightShader=/* glsl */`
uniform vec4 beamStart,beamAxis;
uniform vec3 beamColor;
vec3 toBeam(vec3 p){
  float t=clamp(dot(p-beamStart.xyz,beamAxis.xyz)*beamAxis.w,0.,1.);
  return beamStart.xyz+beamAxis.xyz*t-p;
}
float beamFalloff(vec3 offset){
  float f=max(0.,1.-dot(offset,offset)*beamStart.w);
  return f*f;
}`;

export const spillShader=/* glsl */`
${beamLightShader}
uniform vec4 pulsePosition[2];
uniform vec3 pulseColor[2];
vec3 reflectedPulse(vec3 p,vec3 n,vec3 v,vec3 paint,float gloss){
  vec3 reflected=vec3(0.);
  for(int i=0;i<2;i++){
    vec3 delta=pulsePosition[i].xyz-p;
    float d2=dot(delta,delta);
    float falloff=max(0.,1.-d2*pulsePosition[i].w);
    vec3 l=delta*inversesqrt(max(d2,.01));
    vec3 halfDir=l+v;
    float spec=smoothstep(.77,.98,dot(n,halfDir*inversesqrt(max(dot(halfDir,halfDir),.01))));
    reflected+=pulseColor[i]*falloff*falloff*(paint*(.12+.94*max(dot(n,l),0.))+gloss*spec);
  }
  if(beamStart.w>0.){
    vec3 d=toBeam(p);
    float incidence=max(0.,dot(n,d*inversesqrt(max(.005,dot(d,d)))));
    reflected+=beamColor*beamFalloff(d)*(.12*paint+incidence*(.68*paint+gloss*.18));
  }
  return reflected;
}`;

const emitters={
  muzzle:{color:0xffbe76,radius:7,power:.73,life:.105},
  thruster:{color:0x5fdbff,radius:11,power:.78,life:.24},
  beam:{color:0x8fb8ff,radius:12,power:1.10,life:.23},
  rail:{color:0xb4d2ff,radius:16,power:1.44,life:.29},
  blast:{color:0xff9654,radius:25,power:2.15,life:.55},
  alliedBlast:{color:0xffb877,radius:22,power:1.78,life:.46},
  impact:{color:0xffc08a,radius:6.5,power:.74,life:.14},
  meleeContact:{color:0xffbb83,radius:14,power:1.62,life:.26},
  incoming:{color:0xff7057,radius:7.5,power:.87,life:.17},
  stagger:{color:0xffc673,radius:12,power:1.05,life:.30},
};
const strengths={soft:.35,standard:1,bold:1.48};
const ray=new T.Ray(),intersection=new T.Vector3(),direction=new T.Vector3(),projected=new T.Vector3();

function sunDisc(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const g=canvas.getContext('2d');
  const gradient=g.createRadialGradient(64,64,0,64,64,64);
  for(const [stop,color] of [[0,'#fff9e4'],[.12,'#fff7d5'],[.15,'rgba(255,225,168,.67)'],[.22,'rgba(255,206,137,.24)'],[.49,'rgba(252,191,117,.07)'],[1,'rgba(255,210,150,0)']])gradient.addColorStop(stop,color);
  g.fillStyle=gradient;g.fillRect(0,0,128,128);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const disc=new T.Sprite(new T.SpriteMaterial({map:texture,depthWrite:false,transparent:true,blending:T.AdditiveBlending,toneMapped:false}));
  disc.name='sun-corona';disc.scale.set(43,43,1);return disc;
}

export function opticalBox(x,y,z,w,h,d){
  return new T.Box3(new T.Vector3(x-w/2,y-h/2,z-d/2),new T.Vector3(x+w/2,y+h/2,z+d/2));
}

export class BattleOptics{
  constructor(scene,stage,world){
    this.solids=stage.blocks.map(b=>opticalBox(b.x,((b.bottom??0)+b.h)/2,b.z,b.w,b.h-(b.bottom??0),b.d)).concat(world.userData.opticalSolids??[]);
    this.disc=sunDisc();scene.add(this.disc);
    this.pulses=Array.from({length:8},()=>({position:new T.Vector3(),color:new T.Color(),age:1,life:0,power:0,radius:1,level:0}));
    this.sweep={position:new T.Vector3(),color:new T.Color(0xff8751),radius:13,energy:1.18,level:0};
    this.drive={position:new T.Vector3(),color:new T.Color(0x66dfff),radius:9,energy:0,level:0};
    this.shafts=Array.from({length:4},()=>({start:new T.Vector3(),axis:new T.Vector3(),color:new T.Color(),life:0,remaining:0,radius:1}));
    this.nextShaft=0;
    this.eye=new T.Vector3();this.forward=new T.Vector3();this.sunUv=new T.Vector2();this.hotUv=new T.Vector2();this.hotColor=new T.Color();
    this.strength='standard';this.reset();
  }
  reset(){
    this.sunFlux=0;this.hotFlux=0;this.exposure=1;
    for(const pulse of this.pulses)pulse.life=0;
    for(const shaft of this.shafts)shaft.remaining=0;
    spillUniforms.beamStart.value.w=0;
    spillUniforms.pulseColor.value.forEach(c=>c.setRGB(0,0,0));
  }
  emit(kind,position,scale=1){
    const spec=emitters[kind];if(!spec||!position)return;
    const energy=p=>p.age>=p.life?0:p.power*(1-p.age/p.life)**2;
    let slot=this.pulses[0];
    for(const p of this.pulses){if(energy(p)<energy(slot))slot=p;if(!energy(slot))break;}
    if(energy(slot)>spec.power*scale)return;
    slot.position.copy(position);slot.color.setHex(spec.color);slot.radius=spec.radius*Math.sqrt(scale);
    slot.age=0;slot.life=spec.life;slot.power=spec.power*scale;
  }
  visible(position){
    direction.subVectors(position,this.eye);const d=direction.length();if(d<.3)return true;
    ray.set(this.eye,direction.multiplyScalar(1/d));
    for(const box of this.solids){
      if(ray.intersectBox(box,intersection)&&this.eye.distanceTo(intersection)<d-.23)return false;
    }
    return true;
  }
  lightBeam(from,to,diameter,color,life){
    const s=this.shafts[this.nextShaft];this.nextShaft=(this.nextShaft+1)%this.shafts.length;
    s.start.copy(from);s.axis.subVectors(to,from);s.color.set(color);s.life=s.remaining=life;
    s.radius=2.4+diameter*2.25;
  }
  updateBeamLight(dt,sweep,reduced){
    const {beamStart,beamAxis,beamColor}=spillUniforms;
    let strongest=0;beamStart.value.w=0;
    const consider=(from,axis,color,radius,energy)=>{
      const lengthSq=axis.lengthSq();if(lengthSq<.001)return;
      const t=T.MathUtils.clamp(direction.subVectors(this.eye,from).dot(axis)/lengthSq,0,1);
      direction.copy(from).addScaledVector(axis,t);
      const importance=energy/(1+.00025*this.eye.distanceToSquared(direction));
      if(importance<=strongest)return;
      strongest=importance;
      beamStart.value.set(from.x,from.y,from.z,1/(radius*radius));
      beamAxis.value.set(axis.x,axis.y,axis.z,1/lengthSq);
      beamColor.value.copy(color).multiplyScalar(energy*(reduced?.62:.94));
    };
    for(const s of this.shafts){
      if(s.remaining<=0)continue;
      consider(s.start,s.axis,s.color,s.radius,Math.min(1,s.remaining/s.life)*1.2);
      s.remaining-=dt;
    }
    if(sweep?.end){
      const axis=BattleOptics.axis.subVectors(sweep.end,sweep.pos);
      consider(sweep.pos,axis,this.sweep.color,3.2+2.7*(sweep.radius??1),1.28);
    }
  }
  screenWeight(position, camera, uv){
    direction.subVectors(position,this.eye).normalize();
    if(direction.dot(this.forward)<=0)return 0;
    projected.copy(position).project(camera);
    const edge=Math.max(Math.abs(projected.x),Math.abs(projected.y));
    if(edge>=1.12||projected.z< -1||projected.z>1||!this.visible(position))return 0;
    uv.set(projected.x*.5+.5,projected.y*.5+.5);
    return (1-T.MathUtils.smoothstep(edge,.65,1.12))*(1-.37*Math.min(1,edge));
  }
  measureGlare(pulse,camera,scale){
    const upper=pulse.level*scale;
    if(upper<=this.hotFlux)return;
    const uv=BattleOptics.uv,flux=upper*this.screenWeight(pulse.position,camera,uv);
    if(flux>this.hotFlux){this.hotFlux=flux;this.hotUv.copy(uv);this.hotColor.copy(pulse.color);}
  }
  update(dt,camera,xr,low,reduced,sweep,actor){
    camera.getWorldPosition(this.eye);camera.getWorldDirection(this.forward);
    this.disc.position.copy(this.eye).addScaledVector(sunDirection,415);
    const scale=strengths[this.strength]*(reduced?.38:1);
    this.disc.material.opacity=this.disc.userData.painted?0:Math.min(.94,.54+scale*.22)*(this.disc.userData.gain??1);
    let first=null,second=null;
    const lens=!xr&&!low;this.hotFlux=0;
    this.updateBeamLight(dt,sweep,reduced);
    const velocity=actor?.travelVelocity,speed=velocity?Math.hypot(velocity.x,velocity.y,velocity.z):0;
    if(speed>.22&&actor.hp>0&&actor.abPhase!=='charge'){
      const p=this.drive,throttle=Math.min(1,speed/58);
      p.position.set(actor.x-1.5*velocity.x/speed,actor.y+actor.center-1.5*velocity.y/speed,actor.z-1.5*velocity.z/speed);
      p.energy=Math.min(1,speed/7)*(.09+throttle*(actor.ab?.92:actor.qb>0?.73:.36))*(reduced?.65:1);
      p.radius=3.5+6.5*throttle;
      p.level=p.energy/(1+this.eye.distanceToSquared(p.position)/(p.radius*p.radius));first=p;
    }
    if(sweep?.end){
      const p=this.sweep,axis=direction.subVectors(sweep.end,sweep.pos);
      const u=T.MathUtils.clamp(p.position.subVectors(this.eye,sweep.pos).dot(axis)/Math.max(.001,axis.lengthSq()),.025,.98);
      p.position.copy(sweep.pos).addScaledVector(axis,u);
      p.level=p.energy/(1+this.eye.distanceToSquared(p.position)/(p.radius*p.radius));
      if(!first||p.level>first.level){second=first;first=p;}else second=p;
      if(lens)this.measureGlare(p,camera,scale);
    }
    for(const pulse of this.pulses){
      if(pulse.age>=pulse.life)continue;
      const t=Math.max(0,1-pulse.age/pulse.life);
      pulse.energy=pulse.power*t*t;
      pulse.level=pulse.energy/(1+this.eye.distanceToSquared(pulse.position)/(pulse.radius*pulse.radius));
      if(lens)this.measureGlare(pulse,camera,scale);
      if(!first||pulse.level>first.level){second=first;first=pulse;}else if(!second||pulse.level>second.level)second=pulse;
      pulse.age+=dt;
    }
    this.hotFlux=Math.min(1.35,this.hotFlux);
    for(let i=0;i<2;i++){
      const p=i===0?first:second,pos=spillUniforms.pulsePosition.value[i],color=spillUniforms.pulseColor.value[i];
      if(!p||(low&&i===1)){pos.set(0,0,0,1);color.setRGB(0,0,0);continue;}
      pos.set(p.position.x,p.position.y,p.position.z,1/(p.radius*p.radius));
      color.copy(p.color).multiplyScalar(p.energy*(xr?.62:reduced?.66:1));
    }
    this.sunFlux=xr||low||!this.disc.visible?0:this.screenWeight(this.disc.position,camera,this.sunUv)*scale*(this.disc.userData.gain??1);
    const target=1-Math.min(.15,this.sunFlux*.082+this.hotFlux*.13);
    this.exposure+=(target-this.exposure)*(1-Math.exp(-dt*(target<this.exposure?9:2.5)));
  }
  static uv=new T.Vector2();
  static axis=new T.Vector3();
}
