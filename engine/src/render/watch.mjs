// Articulated patrol fleet. A family shares one vertex buffer per level; every
// role draws its own index range in one instanced call. All joints of a hull
// live in one row of a float texture, so no panel is ever traversed in JS.
// Drawings: tools/build_watch.mjs. Joint tables and paint: watch-joints.mjs.
import * as T from 'three';
import {pace} from './frame-budget.mjs';
import {walker,crawler,wing,walkerRole,wingRole,walkerPaint,wingPaint,hullRole,heavyRole} from './watch-joints.mjs';
import {poseWalker,poseWing,readMotion,makeMotion} from './watch-motion.mjs';
import {placeShader,placeUniforms} from './place-light.mjs';

const vertex=/*glsl*/`
attribute vec2 hinge;
attribute vec4 patrolState;
uniform sampler2D skeleton;
varying vec3 hull,facing,spotAt,spotN;
varying vec2 st;
varying float open,low;
flat varying float coat;
flat varying vec4 status;
void main(){
  int i=int(hinge.x)*4,r=gl_InstanceID;
  mat4 joint=mat4(texelFetch(skeleton,ivec2(i,r),0),texelFetch(skeleton,ivec2(i+1,r),0),
                  texelFetch(skeleton,ivec2(i+2,r),0),texelFetch(skeleton,ivec2(i+3,r),0));
  vec3 local=position*(32767./60000.);
  // The length of the stored normal carries the baked occlusion.
  float size=length(normal);
  open=clamp((size-.35)/.65,0.,1.);
  facing=mat3(joint)*(normal/max(size,.001));
  spotN=normal/max(size,.001);spotAt=local*length(joint[1].xyz);
  st=uv;status=patrolState;coat=hinge.y;low=local.y;
  hull=(joint*vec4(local,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(hull,1.);
}`;
const fragment=/*glsl*/`
#ifndef ECONOMY
${placeShader}
#endif
uniform sampler2D trim;
uniform vec3 skyLight,sunDir,waterLight,air,livery[4];
uniform float seaMist,wet,clock;
varying vec3 hull,facing,spotAt,spotN;
varying vec2 st;
varying float open,low;
flat varying float coat;
flat varying vec4 status;
float sat(float v){return clamp(v,0.,1.);}
void main(){
  vec3 toward=cameraPosition-hull;
  float depth=length(toward);vec3 V=toward/max(depth,.01);
  float id=floor(coat+.5),flags=floor(status.w+.5);
  float hurt=fract(status.x),tail=floor(status.x),jolt=status.z;
  bool chosen=mod(flags,4.)>1.5,foe=mod(flags,8.)>3.5;
  vec3 sheet=texture2D(trim,vec2(st.x,st.y*.5)).rgb;
  vec3 N=normalize(facing);
  // Tangent frame from the screen, so the shared sheet needs no extra vertex data.
  vec3 rx=dFdx(hull),ry=dFdy(hull);
  #ifndef ECONOMY
  {
    vec3 relief=texture2D(trim,vec2(st.x,st.y*.5+.5)).rgb*2.-1.;
    vec2 sx=dFdx(st),sy=dFdy(st);
    vec3 a=cross(ry,N),b=cross(N,rx);
    vec3 tx=a*sx.x+b*sy.x,ty=a*sx.y+b*sy.y;
    float k=max(dot(tx,tx),dot(ty,ty));
    if(k>0.)N=normalize(N*max(.35,relief.z)+(tx*relief.x-ty*relief.y)*inversesqrt(k)*1.12);
  }
  #endif
  float shade=sheet.r,ink=sheet.g,wear=sheet.b;
  vec3 albedo;float metal=.06,rough=.50,flare=0.,painted=0.;
  if(id<2.5){albedo=vec3(.040,.045,.050);metal=.55;rough=.52;}
  else if(id<3.5){albedo=vec3(.150,.158,.166);metal=.72;rough=.40;}
  else if(id<4.5){albedo=livery[0];painted=1.;}
  else if(id<5.5){albedo=livery[2];painted=1.;}
  else if(id<6.5){albedo=foe?vec3(1.,.27,.035):livery[3];flare=2.5;}
  else if(id<7.5){albedo=vec3(.006,.009,.014);metal=.1;rough=.10;}
  else if(id<8.5){albedo=vec3(.020,.021,.023);metal=0.;rough=.86;}
  else if(id<9.5){albedo=foe?vec3(1.,.09,.02):mix(vec3(1.,.09,.02),livery[3],.8);flare=1.9*(.55+.45*sin(clock*6.+tail*1.7));}
  else if(id<10.5){albedo=vec3(.46,.48,.50);metal=.90;rough=.24;}
  else if(id<11.5){albedo=mix(vec3(.050,.034,.026),vec3(1.,.36,.075),jolt);flare=.12+3.1*jolt*jolt;metal=.4;}
  else {albedo=livery[1];painted=1.;}
  if(flare==0.){
    // Neighbouring hulls of one squad never share an identical coat.
    albedo*=1.+painted*(fract(tail*.61803)-.5)*.20;
    vec3 marking=id<4.5?livery[2]:id<5.5?vec3(.055,.058,.062):vec3(.46,.44,.39);
    albedo=mix(albedo,marking,ink*painted*.90);
    albedo*=mix(1.,shade*shade,.95);
    // Rust blooms round a flake before the steel under it shows. The older the airframe, the wider the bloom.
    float bloom=smoothstep(.04,.40,wear)*mix(.30,.70+.03*tail,painted),flake=smoothstep(.50,.66,wear)*mix(.34,.90,painted);
    albedo=mix(albedo,vec3(.128,.055,.025)*(.62+.62*shade),bloom);rough=mix(rough,.80,bloom);metal*=1.-.6*bloom;
    albedo=mix(albedo,vec3(.185,.188,.19),flake);metal=mix(metal,.80,flake);rough=mix(rough,.38,flake);
    rough+=.16*(1.-shade);
    // Road film climbs the shins, soot spreads with damage.
    float splash=smoothstep(-.20,-.47,low);
    albedo=mix(albedo,vec3(.062,.056,.049),splash*.42*(1.-.5*wear));
    float char_=smoothstep(.15,.95,hurt+(1.-shade)*.45+wear*.32-.16);
    albedo*=1.-.78*char_*hurt;rough=mix(rough,.82,char_*hurt);
  }
  #ifndef ECONOMY
  if(flare==0.&&(id<6.5||id>11.5)){
    // An old airframe has rusted further than a new one, and moss holds on wherever rain stands.
    vec3 seat=spotAt+tail*3.7,skyward=normalize(spotN);
    placeWeather(seat,skyward,open-.42-.05*tail,placeEdge(facing,hull),painted>.5?1.32:.8,albedo,metal,rough);
    if(placeOn>.5){
      float patch_=texture2D(placeGrain,seat.xz*.33+seat.y*.11).g*.62+texture2D(placeGrain,seat.xz*1.37+.21).r*.38;
      float moss=smoothstep(.05,.65,skyward.y+(1.-shade)*.5)*smoothstep(.50,.66,patch_)*(.35+.065*tail);
      albedo=mix(albedo,vec3(.052,.066,.020)*(.6+.9*patch_),moss*.82);metal*=1.-moss;rough=mix(rough,.93,moss);
    }
  }
  #endif
  // Specular energy that would fall between two pixels widens the lobe instead of sparkling.
  vec3 bend=fwidth(N);
  rough=clamp(sqrt(rough*rough+min(.36,dot(bend,bend)*.55)),.13,1.);
  rough=max(.12,rough-wet*(.08+.17*max(0.,N.y))*(1.-metal*.4));
  vec3 H=normalize(sunDir+V);
  float raw=dot(N,sunDir),nl=sat(raw),nv=sat(dot(N,V))+.0001,nh=sat(dot(N,H)),vh=sat(dot(V,H));
  float r2=rough*rough,a2=r2*r2,den=nh*nh*(a2-1.)+1.,dist=a2/max(.00001,3.14159*den*den);
  float kk=(rough+1.)*(rough+1.)*.125,mask=.25/(mix(nv,1.,kk)*mix(nl,1.,kk));
  vec3 F0=mix(vec3(.045),albedo,metal);
  float g=1.-vh,g2=g*g;vec3 F=F0+(1.-F0)*g2*g2*g;
  float e=1.-nv,e2=e*e;vec3 mirror=F0+(max(vec3(1.-rough),F0)-F0)*e2*e2*e;
  float ao=mix(.18,1.,open),crease=mix(.42,1.,open),up=N.y*.5+.5;
  vec3 R=reflect(-V,N);
  float skyline=smoothstep(-.18,.30,R.y);
  vec3 ground=vec3(.105,.094,.086)*waterLight+skyLight*.055;
  vec3 dome=mix(ground*.55,skyLight*.62,skyline)+waterLight*pow(sat(dot(R,sunDir)),mix(26.,3.,rough))*.62*(1.-rough*.55);
  vec3 ambient=mix(ground*1.7,skyLight*.86+.05,up);
  float sun=1.;
  #ifndef ECONOMY
  if(placeOn>.5){
    vec2 shelter=placeShelter(hull,normalize(facing));
    sun=shelter.y*fleetShade(hull,normalize(facing));ao*=shelter.x;
    ambient=mix(ambient,placeAmbient(N)*1.45,.6);
    dome=mix(dome,placeLook(R,.8+rough*4.,hull)*1.2,.7*placeReady);
  }
  #endif
  vec3 body=albedo*(1.-metal);
  // Key with a short terminator, a cool bounce under the deck line, then reflections.
  vec3 rgb=body*ambient*ao*1.06+albedo*metal*ambient*ao*.46;
  rgb+=waterLight*(body*.95+min(vec3(5.),F*dist*mask))*nl*2.05*crease*sun;
  rgb+=mirror*dome*crease*(1.15-.55*rough);
  #ifndef ECONOMY
  rgb+=placeLampLight(hull,N,V,body+albedo*metal*.33,F0,mirror,rough)*mix(.4,1.,ao);
  #endif
  // The far side always keeps a line of sky on it. This is what separates a hull from the fog.
  float rim=smoothstep(.46,.98,e)*(.35+.65*sat(1.-raw));
  rgb+=(skyLight*.17+.018)*rim*crease*(1.+smoothstep(26.,90.,depth)*1.3);
  rgb+=status.y*vec3(.95,.20,.03)*(.010+.23*rim);
  if(flare>0.)rgb=albedo*(flare*(1.+status.y*.8)*(1.-hurt*.35*step(.4,fract(sin(floor(clock*17.)+tail)*43.7)))+.05);
  if(hurt>.42&&flare==0.){
    // Exposed seams glow once the plating has failed.
    float seam=smoothstep(.52,.20,shade)*smoothstep(.42,.90,hurt);
    rgb+=vec3(1.,.21,.020)*seam*(1.1+.5*sin(clock*9.+low*31.+tail));
  }
  // A struck panel blooms for a few frames: white at the silhouette, amber over the armour.
  float strike=floor(flags/8.)/63.;
  rgb+=strike*strike*(vec3(1.,.50,.17)*(.035+.15*open*open)+vec3(1.,.84,.62)*rim*1.05);
  float fog=1.-exp(-max(0.,depth-11.)*seaMist*(.58+.62*exp(-.04*max(hull.y,0.))));
  float picked=chosen?smoothstep(21.,51.,depth):0.;
  rgb=mix(rgb,air*(.93+.28*up),min(.93,fog)*(1.-.60*picked));
  rgb+=vec3(1.,.66,.25)*picked*(.016+rim*.62);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const folder=new URL('../../assets/flight/watch/',import.meta.url);
const matrix=()=>new T.Matrix4(),vector=()=>new T.Vector3();
const one=new T.Vector3(1,1,1),orient=new T.Quaternion(),turn=new T.Euler();
const frame=matrix(),move=vector(),size=vector(),span=new T.Sphere(),up=new T.Vector3(0,1,0);
const rootPose=matrix(),output=matrix(),debris=matrix(),shift=matrix(),facing=new T.Vector3(0,0,1);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const limit=48;

export const familyRoles={foundry:walkerRole,tern:wingRole};
export const familyJoints={foundry:walker.length,tern:wing.length};
const read=data=>{
  const h=new DataView(data),magic=h.getUint32(0,false),n=h.getUint32(4,true),m=h.getUint32(8,true),roles=h.getUint32(12,true),base=16+roles*8;
  if(magic!==0x52415635||n>65535||m%3||data.byteLength!==base+20*n+2*m)throw Error('patrol mesh');
  const interleaved=new T.InterleavedBuffer(new Int16Array(data,base,n*10),10),index=new Uint16Array(data,base+n*20,m);
  const ranges=Array.from({length:roles},(_,i)=>[h.getUint32(16+i*8,true),h.getUint32(20+i*8,true)]);
  return {interleaved,index,ranges};
};
function geometry({interleaved,index,ranges},role){
  const g=new T.BufferGeometry(),[start,count]=ranges[role];
  g.setAttribute('position',new T.InterleavedBufferAttribute(interleaved,3,0,true));
  g.setAttribute('normal',new T.InterleavedBufferAttribute(interleaved,3,3,true));
  g.setAttribute('uv',new T.InterleavedBufferAttribute(interleaved,2,6,true));
  g.setAttribute('hinge',new T.InterleavedBufferAttribute(interleaved,2,8,false));
  g.setIndex(new T.BufferAttribute(index.slice(start,start+count),1));
  g.boundingSphere=new T.Sphere(vector(),1.4);
  return g;
}
export const watchHull=(data,role=0)=>geometry(read(data),role);

async function level(model,lod){
  const asset=model+'-'+lod,response=await fetch(new URL(asset+'.bin',folder));
  if(!response.ok)throw Error(asset);
  return read(await response.arrayBuffer());
}
function batch(parent,source,{model,role,lod},hi,field,sheet){
  const geo=geometry(source,role),bones=familyJoints[model],asset=model+'-'+role+'-'+lod;
  const skeleton=new T.DataTexture(new Float32Array(16*bones*limit),4*bones,limit,T.RGBAFormat,T.FloatType);
  skeleton.needsUpdate=true;
  const stage=field?.getObjectByName('wet docks')?.material?.uniforms;
  const paint=(model==='tern'?wingPaint:walkerPaint)[role];
  const params={...placeUniforms,
    trim:{value:sheet},skeleton:{value:skeleton},clock:{value:0},livery:{value:paint.map(c=>new T.Vector3(...c))},
    skyLight:stage?.skyLight??{value:new T.Vector3(.72,.84,1.03)},
    sunDir:stage?.sunDir??{value:new T.Vector3(-.56,.8,-.43).normalize()},
    waterLight:stage?.waterLight??{value:new T.Vector3(1.,.826,.70)},
    air:stage?.air??{value:new T.Vector3(.155,.181,.204)},
    wet:stage?.wet??{value:.45},seaMist:stage?.fog??{value:0}
  };
  const material=new T.ShaderMaterial({uniforms:params,name:'sortie-watch-'+asset,
    vertexShader:vertex,fragmentShader:fragment,defines:hi?{}:{ECONOMY:1}});
  const states=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('patrolState',states);
  const mesh=new T.InstancedMesh(geo,material,limit);
  mesh.name='watch-'+asset;mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;
  mesh.userData.watch=true;parent.add(mesh);
  return {mesh,skeleton,states,bones,level:lod,faces:geo.index.count/3};
}
function dispose(b){
  b.mesh.removeFromParent();b.mesh.geometry.dispose();b.mesh.material.dispose();
  b.mesh.dispose();b.skeleton.dispose();
}

const family=type=>type==='drone'||type==='tern'?'tern':type==='bulwark'||type==='spam'?'foundry':null;
// [job, joint, x, y, z, throat, direction]. Positions sit on the modelled bells.
function outlets(model,role){
  const list=[],both=(job,joint,x,y,z,r,dx,dy,dz)=>{
    for(const s of [-1,1])list.push([job,Array.isArray(joint)?joint[s<0?0:1]:joint,s*x,y,z,r,s*dx,dy,dz]);
  };
  if(model==='tern'){
    both('main',0,.034,.002,-.276,.021,0,0,-1);
    if(role===wingRole.cutter)both('main',9,.052,.004,-.318,.027,0,0,-1);
    both('lift',[2,4],.214,-.030,.020,.024,0,-1,-.05);
    both('side',[2,4],.322,.026,.020,.012,1,0,0);
    both('brake',0,.058,.004,.120,.012,.1,-.05,1);
  }else if(role!==walkerRole.fixture){
    const big=heavyRole(role),j=big?crawler:walker,m=j[17],k=j[6],a=j[7],t=big?.52:.40;
    const cx=k.x+(a.x-k.x)*t,cy=k.y+(a.y-k.y)*t,cz=k.z+(a.z-k.z)*t;
    both('main',[16,17],m.x,m.y-(big?.010:.008),m.z-(big?.156:.126),big?.042:.031,0,-.05,-1);
    both('lift',[3,6],cx+(big?0:.004),cy-(big?.092:.069),cz-(big?.099:.069),big?.029:.0205,0,-1,big?-.28:-.36);
    both('side',0,big?.186:.122,.214,-.034,big?.022:.016,1,-.05,0);
    both('brake',0,big?.118:.064,big?.150:.158,big?.172:.154,big?.018:.013,.12,-.08,1);
  }
  return list.map(([job,joint,x,y,z,r,dx,dy,dz])=>({matrixWorld:matrix(),joint,r,userData:{role:job},
    basis:matrix().compose(vector().set(x,y,z),new T.Quaternion().setFromUnitVectors(facing,vector().set(dx,dy,dz).normalize()),one)}));
}
const walkerScale=[5.05,5.36,7.15,7.62,7.90,8.02,7.86,8.69,8.2];
function shell(type,rig,u){
  const model=family(type);
  let c=rig.watched;
  if(c)return c;
  const role=hullRole(u,model,type),big=model==='foundry'&&heavyRole(role),fixture=model==='foundry'&&role===walkerRole.fixture;
  const id=String(u.id??'');let tail=0;for(const ch of id)tail=(tail*31+ch.charCodeAt(0))>>>0;
  c=rig.watched={model,role,heavy:big||fixture,fixture,plumes:outlets(model,role),pads:fixture?[]:[vector(),vector()],eye:vector(),
    pose:Array.from({length:familyJoints[model]},matrix),level:-1,joints:model==='tern'?wing:big?crawler:walker,
    motion:makeMotion(u),tail:tail%9,center:model==='tern'?1.39:0,struck:0,hurt:0,intensity:0,throttle:0,courier:0,foe:0};
  c.scale=model==='tern'?(role===wingRole.courier?5.35:role===wingRole.cutter?5.45:4.98):walkerScale[role];
  if(u.type==='breakwater')c.scale=11.2;
  // A plinth is as tall as the volume that stops the player's rounds.
  if(fixture)c.scale=clamp(2*(u.center??4.1),5.5,11);
  return c;
}
// Severed groups follow their own arc after the reactor fails. Everything a joint carries leaves with it.
const pieces={
  foundry:[[8,[8,9,15],-1,.22,1.0],[10,[10,11],1,.10,1.12],[12,[12],.3,.05,1.5],[13,[13],-.6,.15,1.25],[14,[14],.7,.31,1.2]],
  tern:[[2,[2,3,7],-1,.16,1.0],[4,[4,5,8],1,.08,1.1],[9,[9],.2,.24,.7],[1,[1],-.2,.36,.6]]
};
const severed={};
for(const [model,groups] of Object.entries(pieces)){
  severed[model]=[];
  for(const [pivot,joints,side,delay,force] of groups)for(const j of joints)severed[model][j]={pivot,side,delay,force};
}
function exploded(p,idx,c,age){
  const cut=c.fixture?null:severed[c.model][idx];
  if(!cut||age<cut.delay)return p;
  const t=Math.min(1.7,age-cut.delay),o=c.joints[cut.pivot],s=cut.side,f=cut.force;
  orient.setFromEuler(turn.set(-2.3*t*f,s*1.5*t,-s*3.1*t*f,'YXZ'));
  move.set(o.x-s*.0+s*.42*t*f,o.y+.46*t*f-.98*t*t,o.z-.24*t*f);
  debris.compose(move,orient,one).multiply(shift.makeTranslation(-o.x,-o.y,-o.z));
  return debris.multiply(p);
}

export class WatchFleet{
  constructor(hi,groups,sheet){
    this.hi=hi;this.groups=groups;this.sheet=sheet;this.warm=groups.flatMap(g=>g.levels.map(b=>b.mesh));
    this.mediumCap=17200;this.claimCap=23500;this.begin();
  }
  // `types` holds model names, or {type,spec} entries that also decide the role.
  static async prepare(parent,types,hi,field){
    const wanted=new Map();
    for(const entry of types){
      const spec=entry?.spec??{model:entry},model=family(spec.model);
      if(!model)continue;
      const role=hullRole({type:entry?.type??spec.model,spec},model,spec.model);
      wanted.set(model+role,{model,role});
    }
    const groups=[],tiers=hi?[0,1,2]:[1,2];let sheet=null;
    try{
      if(!wanted.size)return new WatchFleet(hi,groups,sheet);
      const models=[...new Set([...wanted.values()].map(w=>w.model))],source=new Map();
      const pending=new T.TextureLoader().loadAsync(new URL('trim.webp',folder).href);
      for(const model of models)for(const lod of tiers)source.set(model+lod,level(model,lod));
      const loaded=new Map();
      for(const [key,value] of source)loaded.set(key,await value);
      sheet=await pending;
      sheet.flipY=false;sheet.colorSpace=T.NoColorSpace;sheet.anisotropy=hi?8:2;
      sheet.minFilter=T.LinearMipmapLinearFilter;sheet.needsUpdate=true;
      for(const {model,role} of wanted.values()){
        const group={model,role,levels:[]};groups.push(group);
        for(const lod of tiers){group.levels.push(batch(parent,loaded.get(model+lod),{model,role,lod},hi,field,sheet));await pace();}
      }
      return new WatchFleet(hi,groups,sheet);
    }catch(error){
      for(const g of groups)for(const b of g.levels)dispose(b);
      sheet?.dispose();
      throw error;
    }
  }
  supports(type){
    const model=family(type);
    return !!model&&this.groups.some(g=>g.model===model);
  }
  begin(){
    this.medium=0;this.visible=0;this.drawn=0;
    for(const g of this.groups)for(const b of g.levels)b.mesh.count=0;
  }
  show(type,rig,u,distSq,time,frusta,eyes,compact,claim=false){
    if(!this.supports(type))return false;
    const c=shell(type,rig,u);
    const alert=u.attackWarningUntil>time||u.aim?.left>0||u.pattern?.phase==='windup'||rig.aimPulse>0;
    readMotion(c,rig,u,time,alert);
    if(c.model==='tern')poseWing(c.pose,c,rig,u,time);
    else if(c.fixture)for(let j=0;j<c.pose.length;j++){
      if(j!==12){c.pose[j].identity();continue;}
      c.pose[j].makeRotationY(time*.62+c.tail);
    }else poseWalker(c.pose,c,rig,u,time);
    c.courier=c.model==='tern'&&c.role===wingRole.courier?1:0;
    c.foe=u.faction==='ally'||u.faction==='neutral'?0:c.fixture?1:0;
    c.intensity+=((alert?.61:0)-c.intensity)*.34;
    c.throttle=c.motion.thrust;
    const full=u.maxHp??u.spec?.hp;
    c.hurt=full>0?clamp(1-u.hp/full,0,.96):0;
    c.struck=c.motion.flash;
    return this.submit(c,rig.root,distSq,time,frusta,eyes,compact,claim);
  }
  wreck(h,time,frusta,eyes,compact){
    const c=h.rig.watched;
    if(!c)return false;
    c.intensity=0;c.throttle=0;c.hurt=.96;c.struck=Math.max(0,1-h.age*4.4);
    return this.submit(c,h.rig.root,c.distance??0,time,frusta,eyes,compact,false,h.age);
  }
  submit(c,root,distSq,time,frusta,eyes,compact,claim,age=-1){
    const group=this.groups.find(g=>g.model===c.model&&g.role===c.role)??this.groups.find(g=>g.model===c.model);
    if(!group)return false;
    const list=group.levels,isDrone=c.model==='tern';
    const scale=c.scale,y=isDrone?c.center:scale*.50;
    span.center.copy(root.position);span.center.y+=y;
    span.radius=scale*(age>=0?1.54:.87);
    c.visible=false;
    if(eyes>0&&!frusta[0].intersectsSphere(span)&&(eyes===1||!frusta[1].intersectsSphere(span)))return true;
    const max=c.heavy?1.55:isDrone?.86:1;
    const near=claim?1.32:1;
    const small=compact||!this.hi;
    const far=small?49:158;
    const close=distSq<((c.level===0?81:72)*max*near)**2;
    const second=distSq<((c.level===1?far+9:far)*max*near)**2;
    const useMedium=second&&(!small||this.medium<(claim?this.claimCap:this.mediumCap));
    // On a screen a wreck keeps the plates it had: the coarse body would turn into a bare box in front of the pilot.
    const level=small&&age>.48?2:!small&&close?0:useMedium?1:2;
    const b=list[list.length-3+level];
    if(!b||b.mesh.count>=b.states.count)return false;
    c.visible=true;
    c.level=b.level;c.distance=distSq;
    if(small&&b.level===1)this.medium+=b.faces;
    const row=b.mesh.count++;
    this.visible++;this.drawn+=b.faces;
    // x: airframe number + damage, y: warning, z: throttle, w: flag bits and the hit flash above them.
    b.states.setXYZW(row,c.tail+Math.min(.98,c.hurt),c.intensity,c.throttle,c.courier+(claim?2:0)+(c.foe?4:0)+8*Math.round(63*clamp(c.struck,0,1)));
    frame.compose(move.set(0,y,0),orient.setFromAxisAngle(up,Math.PI),size.setScalar(scale));
    rootPose.compose(root.position,root.quaternion,one).multiply(frame);
    const data=b.skeleton.image.data;
    for(let j=0;j<b.bones;j++){
      const transform=age>0?exploded(c.pose[j],j,c,age):c.pose[j];
      output.multiplyMatrices(rootPose,transform).toArray(data,(row*b.bones+j)*16);
      if(age>=0)continue;
      for(const socket of c.plumes)if(socket.joint===j){
        socket.matrixWorld.multiplyMatrices(output,socket.basis).scale(size.setScalar(1/scale));
        socket.userData.throatRadius=socket.r*scale;
      }
      if(isDrone){if(j===1)c.eye.set(0,-.012,.352).applyMatrix4(output);}
      else if((j===4||j===7)&&c.pads.length)c.pads[Number(j===7)].set(c.joints[j].x,-.5,.040).applyMatrix4(output);
    }
    b.mesh.material.uniforms.clock.value=time;
    return true;
  }
  end(){
    for(const g of this.groups)for(const {mesh,skeleton,states,bones} of g.levels){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      states.clearUpdateRanges();states.addUpdateRange(0,mesh.count*4);states.needsUpdate=true;
      skeleton.clearUpdateRanges();
      if(mesh.count<=4)for(let i=0;i<mesh.count;i++)skeleton.addUpdateRange(i*bones*16,bones*16);
      skeleton.needsUpdate=true;
    }
  }
  dispose(){
    for(const g of this.groups)for(const b of g.levels)dispose(b);
    this.sheet?.dispose();this.groups=[];this.warm=[];
  }
}
