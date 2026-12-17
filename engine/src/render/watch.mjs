// Rigid salvage fleet. Each level shares a single interleaved buffer and one
// two-plane texture. No JS traversal of individual panels in a frame.
import * as T from 'three';
import {pace} from './frame-budget.mjs';
const vertex=/*glsl*/`
attribute vec2 hinge;
attribute vec4 patrolState;
uniform sampler2D skeleton;
varying vec3 hull,localPoint,localNormal;
varying vec3 columnX,columnY,columnZ;
varying vec2 st;
flat varying float finish;
flat varying vec4 status;
void main(){
  int i=int(hinge.x)*4;
  int r=gl_InstanceID;
  mat4 joint=mat4(texelFetch(skeleton,ivec2(i,r),0),texelFetch(skeleton,ivec2(i+1,r),0),
                  texelFetch(skeleton,ivec2(i+2,r),0),texelFetch(skeleton,ivec2(i+3,r),0));
  localPoint=position*(32767./60000.);
  localNormal=normal;st=uv;
  status=patrolState;finish=hinge.y;
  float stamp=max(0.,floor(finish/32.));finish-=stamp*32.;
  if(finish>16.&&status.x<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
  if(finish>16.)finish-=16.;
  finish+=stamp*32.;
  columnX=joint[0].xyz;columnY=joint[1].xyz;columnZ=joint[2].xyz;
  hull=(joint*vec4(localPoint,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(hull,1.);
}`;
const fragment=/*glsl*/`
uniform sampler2D porcelain,abrasion;
uniform vec3 skyLight,sunDir,waterLight,air;
uniform float seaMist,wet,clock;
varying vec3 hull,localPoint,localNormal,columnX,columnY,columnZ;
varying vec2 st;
flat varying float finish;
flat varying vec4 status;
float sat(float v){return clamp(v,0.,1.);}
float noise3(vec3 p){
  vec3 t=fract(p*.1031);
  t+=dot(t,t.zyx+33.33);
  return fract((t.x+t.y)*t.z);
}
void main(){
  float stencil=max(0.,floor(finish/32.)),coatID=finish-stencil*32.;
  vec3 toward=cameraPosition-hull;
  float depth=length(toward);vec3 V=toward/max(depth,.01);
  vec2 atlasUV=vec2(st.x,.5*st.y);
  vec3 surface=texture2D(porcelain,atlasUV).rgb;
  vec3 face=normalize(localNormal);
  vec3 n=texture2D(porcelain,atlasUV+vec2(0.,.5)).rgb*2.-1.;
  n.x*=sign(finish);
  float agreement=smoothstep(-.35,.072,dot(n,face));
  n=normalize(mix(face,n,.93*agreement));
  vec3 albedo=pow(surface,vec3(2.20));
  float flare=0.;float scuff=0.;
  if(coatID>1.){
    n=face;
    if(coatID<2.5)albedo=vec3(.043,.052,.059);
    else if(coatID<3.5)albedo=vec3(.158,.17,.177);
    else if(coatID<4.5)albedo=vec3(.387,.375,.349);
    else if(coatID<5.5)albedo=vec3(.81,.337,.032);
    else if(coatID<6.5){albedo=vec3(1.,.133,.012);flare=3.7;}
    else if(coatID<7.5)albedo=vec3(.006,.009,.015);
    else if(coatID<8.5)albedo=vec3(.024,.023,.028);
    else if(coatID<9.5){albedo=vec3(.91,.019,.005);flare=3.2;}
    else if(coatID<10.5)albedo=vec3(.44,.47,.52);
    else {albedo=vec3(1.,.122,.012);flare=.55+1.37*status.z;}
    if(flare>0.&&mod(status.w,2.)>.5)albedo=vec3(1.,.57,.027);
  }
  if(coatID>1.5&&flare==0.){
    vec3 tangent=abs(face);
    vec2 q=tangent.x>max(tangent.y,tangent.z)?localPoint.zy:tangent.y>tangent.z?localPoint.xz:localPoint.xy;
    q+=dot(face,localPoint)*vec2(.65,.103);
    vec4 leak=texture2D(abrasion,q*.693);
    vec4 flake=texture2D(abrasion,q*3.57);
    vec2 wall=min(st,1.-st);
    float inside=min(wall.x,wall.y);
    float bevel=1.-smoothstep(.005,.057,inside);
    float soil=clamp(.87-leak.x*.72+.83*(flake.y-.5),0.,1.);
    float chip=flake.r*.391+leak.y*.28+flake.b*.26;
    float recess=1.-smoothstep(.002,.013,inside);
    float scratch=smoothstep(.57,.76,chip+bevel*.127);
    float clean=coatID==8.?.031:1.;
    scuff=scratch*clean;
    vec3 bare=mix(vec3(.072,.051,.028),vec3(.26,.275,.28),smoothstep(.04,.84,flake.x));
    float wear=smoothstep(.59,.73,leak.a+flake.g*.37-.31+bevel*.15);
    albedo=mix(albedo,vec3(.137,.06,.024),wear*.76*clean);
    albedo=mix(albedo,bare,scuff);
    albedo*=(.45+.89*flake.r+.31*(leak.z-.55))*(1.-soil*.38);
    albedo*=1.-.56*recess;
    albedo+=.112*bevel*flake.y*(1.-recess)*clean;
    if(stencil>.5){
      vec2 bolt=abs(wall-vec2(.114,.144))*vec2(1.,1.26);
      float stud=length(bolt);
      float rim=1.-smoothstep(.009,.026,abs(inside-.078));
      float fastener=1.-smoothstep(.023,.046,stud);
      albedo*=1.-(rim*.61+fastener*.77);
      albedo+=vec3(.13,.115,.097)*(1.-smoothstep(.006,.024,stud));
      if(stencil>1.5){
        float key=smoothstep(.26,.28,st.x)*(1.-smoothstep(.64,.683,st.x));
        float score=abs(st.y-.35+.023*step(.73,st.x));
        albedo*=1.-.64*(1.-smoothstep(.002,.018,score))*key;
        albedo+=vec3(.12,.10,.071)*key*(1.-smoothstep(.005,.016,abs(st.y-.38)))*flake.r;
      }
    }
    n=normalize(face+(leak.gra-.5)*.079+(flake.rgb-.5)*.176);
  }
  vec3 N=normalize(mat3(columnX,columnY,columnZ)*n);
  // Iron oxide and oil accumulate in the channels. Avoid tinting the
  // exposed metal, worn primer, rubber gaskets and bare optical glass alike.
  float luma=dot(albedo,vec3(.32,.55,.13));
  float oxide=smoothstep(.027,.34,albedo.r-albedo.b);
  float coat=smoothstep(.11,.44,luma)*(1.-oxide);
  float metal=mix(.57,.14,coat);
  float rough=mix(.47,.65,oxide)-.136*scuff-wet*(.07+.12*max(0.,N.y));
  if(coatID>6.5&&coatID<7.5){metal=.42;rough=.18;}
  if(coatID>7.5&&coatID<8.5){metal=.017;rough=.79;}
  if(coatID==10.){metal=.87;rough=.28;}
  if(flare==0.){
    vec3 paint=mix(vec3(.66,.732,.79),vec3(.69,.644,.55),status.x);
    if(status.x>1.5)paint=vec3(.46,.54,.56);
    albedo*=mix(vec3(.87,.93,.99),paint,coat);
    if(status.x>1.5)albedo=mix(albedo,vec3(.626,.097,.024),.57*oxide);
    #ifndef ECONOMY
      float grain=noise3(floor(localPoint*712.));
      float fade=1.-smoothstep(9.,42.,depth);
      float breakUp=grain-.5;
      rough+=fade*breakUp*.095;
      albedo*=1.+fade*breakUp*(coatID>1.?.21:.073);
    #endif
  }
  vec3 H=normalize(sunDir+V);
  float nl=sat(dot(N,sunDir)),nv=sat(dot(N,V)),nh=sat(dot(N,H)),vh=sat(dot(V,H));
  float up=sat(.5+.5*N.y);
  float r0=clamp(rough,.2,.92),r2=r0*r0,a2=r2*r2;
  float denom=1.+nh*nh*(a2-1.);
  float dist=a2/max(.00001,3.14159*denom*denom);
  float rp=rough+1.,k=rp*rp*.125;
  float mask=.25/(mix(nv,1.,k)*mix(nl,1.,k));
  vec3 F0=mix(vec3(.044),albedo,metal);
  float vh1=1.-vh,vh2=vh1*vh1;
  vec3 F=F0+(1.-F0)*(vh2*vh2*vh1);
  float nv1=1.-nv,nv2=nv1*nv1;
  vec3 reflectance=F0+(1.-F0)*(nv2*nv2);
  float occ=mix(.36,1.,smoothstep(.012,.115,luma));
  vec3 zenith=mix(vec3(.243,.201,.184),skyLight,up);
  vec3 R=reflect(-V,N);
  float skyline=smoothstep(-.09,.22,R.y);
  vec3 env=mix(vec3(.045,.064,.081),skyLight*.46,skyline);
  float rs=max(dot(R,sunDir),.0),rs2=rs*rs,rs4=rs2*rs2;
  env+=waterLight*(rs4*rs4*rs4*rs)*.69;
  vec3 diffuse=albedo*(.26+zenith*.95)*occ;
  vec3 key=waterLight*(albedo*(1.-metal)*.87+min(vec3(4.),F*dist*mask))*nl*1.91;
  vec3 rgb=diffuse+key+reflectance*env*(1.-.45*rough)*occ;
  float rim=nv2*nv1;
  rgb+=skyLight*rim*(.047+.107*up)*occ;
  rgb+=status.y*vec3(.96,.178,.025)*(.019+.26*rim);
  if(flare>0.)rgb+=albedo*flare*(1.+status.y*.71+.064*sin(clock*5.));
  float fogWeight=1.-exp(-max(.0,depth-11.)*seaMist*(.58+.62*exp(-.04*max(hull.y,.0))));
  float picked=step(1.5,status.w)*smoothstep(21.,51.,depth);
  // Range compensation on the visible, depth-tested metal. A thin warm
  // highlight catches wing edges, leaving the fuselage darker than the fog.
  float glint=smoothstep(.08,.67,rim);
  rgb=mix(rgb,air*(.93+.28*up),min(.93,fogWeight)*(1.-.64*picked));
  rgb+=vec3(1.,.69,.27)*picked*(.035+glint*1.10+flare*.42);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let wearMap;
const folder=new URL('../../assets/flight/watch/',import.meta.url);
const matrix=()=>new T.Matrix4(),vector=()=>new T.Vector3();
const one=new T.Vector3(1,1,1),orient=new T.Quaternion(),turn=new T.Euler();
const frame=matrix(),matrixA=matrix(),pivot=vector(),move=vector(),size=vector();
const span=new T.Sphere(),up=new T.Vector3(0,1,0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function watchHull(data){
  const header=new DataView(data);
  const n=header.getUint32(4,true),m=header.getUint32(8,true);
  if(header.getUint32(0,false)!==0x52415634||n>65535||m%3||data.byteLength!==16+20*n+2*m)throw Error('patrol mesh');
  const interleaved=new T.InterleavedBuffer(new Int16Array(data,16,n*10),10);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.InterleavedBufferAttribute(interleaved,3,0,true));
  g.setAttribute('normal',new T.InterleavedBufferAttribute(interleaved,3,3,true));
  g.setAttribute('uv',new T.InterleavedBufferAttribute(interleaved,2,6,true));
  g.setAttribute('hinge',new T.InterleavedBufferAttribute(interleaved,2,8,false));
  g.setIndex(new T.BufferAttribute(new Uint16Array(data,16+n*20,m),1));
  g.boundingSphere=new T.Sphere(vector(),1.4);
  return g;
}
async function batch(parent,model,lod,hi,field){
  const asset=model+'-'+lod;
  const [data,paint]=await Promise.all([
    fetch(new URL(asset+'.bin',folder)).then(response=>{if(!response.ok)throw Error(asset);return response.arrayBuffer();}),
    new T.TextureLoader().loadAsync(new URL(asset+'.webp',folder).href)
  ]);
  const geo=watchHull(data),bones=model==='tern'?6:12;
  paint.flipY=false;paint.colorSpace=T.NoColorSpace;paint.anisotropy=hi?4:1;
  paint.minFilter=T.LinearMipmapLinearFilter;paint.needsUpdate=true;
  const limit=48;
  const skeleton=new T.DataTexture(new Float32Array(16*bones*limit),4*bones,limit,T.RGBAFormat,T.FloatType);
  skeleton.needsUpdate=true;
  const stage=field?.getObjectByName('wet docks')?.material?.uniforms;
  if(!stage?.field&&!wearMap){
    wearMap=new T.TextureLoader().load(new URL('../tide/field.png',folder).href);
    wearMap.wrapS=wearMap.wrapT=T.RepeatWrapping;
  }
  const params={
    porcelain:{value:paint},abrasion:stage?.field??{value:wearMap},skeleton:{value:skeleton},clock:{value:0},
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
  return {mesh,skeleton,paint,states,bones,level:lod,faces:geo.index.count/3};
}
function dispose(b){
  b.mesh.removeFromParent();b.mesh.geometry.dispose();b.mesh.material.dispose();
  b.mesh.dispose();b.paint.dispose();b.skeleton.dispose();
}


// Each node stores the bind-to-current transform in source space. The pelvis
// and shoulder axes can move independently; use the mesh lengths for IK.
const foundry=[[-.009,.117,0],[-.009,.055,0],[-.135,.047,.04],[-.242,-.14,.171],
  [-.276,-.392,.119],[.115,.047,.04],[.222,-.14,.171],[.256,-.392,.119],[-.278,.348,.004],
  [-.367,.196,-.022],[.278,.348,-.007],[.361,.186,-.023]].map(p=>new T.Vector3(...p));
const tern=[[0,0,.041],[.007,-.088,.38],[-.34,.02,.15],[-.34,.02,.15],[.352,.02,.15],[.352,.02,.15]].map(p=>new T.Vector3(...p));
const A=vector(),B=vector(),K=vector(),axis=vector(),pole=vector(),to=vector(),bind=vector(),foot=vector();
function solve(m,a,b,from,goal){
  orient.setFromUnitVectors(bind.subVectors(b,a).normalize(),to.subVectors(goal,from).normalize());
  m.compose(from,orient,one).multiply(matrixA.makeTranslation(-a.x,-a.y,-a.z));
}
function hinge(m,o,x=0,y=0,z=0,parent,dx=0,dy=0,dz=0){
  pivot.set(o.x+dx,o.y+dy,o.z+dz);
  orient.setFromEuler(turn.set(x,y,z,'YXZ'));
  m.compose(pivot,orient,one).multiply(matrixA.makeTranslation(-o.x,-o.y,-o.z));
  if(parent)m.premultiply(parent);
}
function planted(m,hipIndex,stride,lift,right,forward,pose,air){
  const i=hipIndex,o=foundry,a=o[i],k=o[i+1],b=o[i+2];
  A.copy(a).applyMatrix4(m[1]);
  B.copy(b);B.x+=stride*right;B.z+=stride*forward-air*.136;
  B.y+=lift+air*.121;
  const thigh=a.distanceTo(k),shin=k.distanceTo(b);
  axis.subVectors(B,A);
  const d=clamp(axis.length(),.138,thigh+shin-.0005);
  axis.normalize();
  B.copy(A).addScaledVector(axis,d);
  const along=(d*d+thigh*thigh-shin*shin)/(2*d);
  pole.subVectors(k,a).addScaledVector(axis,-pole.dot(axis)).normalize();
  K.copy(A).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,thigh*thigh-along*along)));
  solve(m[i],a,k,A,K);solve(m[i+1],k,b,K,B);
  foot.subVectors(B,b);
  hinge(m[i+2],b,pose+air*.39,0,0,null,foot.x,foot.y,foot.z);
}
function poseFoundry(m,rig,u,t,motion){
  const joints=foundry,body=rig.body?.rotation;
  const speed=Math.hypot(u.vx??0,u.vz??0),motor=rig.motor;
  const airborne=rig.airborne??(!u.grounded&&u.y>.2);
  const fly=motor?.flying??Number(airborne);
  const phase=rig.motor?.phase??t*5;
  const dash=u.flight?.dash>0||u.qb>0;
  const pace=airborne||dash||motor?.skimming?0:Math.min(1,speed/8)*(motor?.pace??1)*(1-fly);
  const thrust=fly*Math.min(1,speed/9);
  const speedInv=1/Math.max(.1,speed);
  const sy=Math.sin(u.yaw||0),cy=Math.cos(u.yaw||0);
  const forward=((u.vx??0)*sy-(u.vz??0)*cy)*speedInv;
  const right=(-(u.vx??0)*cy-(u.vz??0)*sy)*speedInv;
  const compression=(motor?.landing??0)*.071+(u.stagger>0?.102:dash?.068:0)+pace*(.017+.014*Math.cos(phase*2));
  const rise=.0021*Math.sin(t*2.3+u.seed*.031||0);
  hinge(m[1],joints[1],0,Math.sin(phase)*pace*.051,0,null,.019*Math.cos(phase)*pace,-compression+rise,0);
  hinge(m[0],joints[0],clamp(-(body?.x??0)*.64+Number(dash)*.19+thrust*.23*forward,-.44,.63),
    clamp(body?.y??0,-.68,.68),clamp(-(body?.z??0)*.68+thrust*.16*right,-.37,.37),m[1]);
  for(let h=0;h<2;h++){
    const f=phase+h*Math.PI,wave=Math.cos(f)*pace;
    const lift=Math.max(0,Math.sin(f))*pace;
    // Fixed lead knee under thrust. Drift trails the local velocity.
    const trail=(h?.108:.032)*thrust;
    planted(m,h?5:2,wave*.112-trail,lift*.072+(h?.006:.067)*fly,
      right,forward,-lift*Math.cos(f)*.284+thrust*.16,fly);
    const j=h?10:8,kick=rig.patrolKick??0;
    const aimed=motion||u.pattern||u.aim?.left>0;
    const lateral=h?-.105:.105;
    const yaw=h?(aimed?-.34:-.069):.057;
    const pitch=clamp(rig.carrier?.rotation.x??0,-.43,.43);
    hinge(m[j],joints[j],-.076+.084*wave-(aimed?.245:0),yaw,lateral,m[0]);
    hinge(m[j+1],joints[j+1],aimed?-.263+pitch*.7:-.119+.132*wave,
      h?-.128:.074,lateral*.41,m[j],0,.015*kick,-.068*kick);
  }
}
function poseTern(m,rig,u,t){
  const r=rig.body?.rotation;
  hinge(m[0],tern[0],-(r?.x??0)*.64,r?.y??0,-(r?.z??0)*.69);
  hinge(m[1],tern[1],-(rig.head?.rotation.x??0)*.49,rig.head?.rotation.y??0,0,m[0]);
  for(let j=2;j<=4;j+=2){
    const i=j===2?1:0;
    const a=rig.nacelles?.[i]?.rotation;
    hinge(m[j],tern[j],clamp((a?.x??0)*.48,-.23,.25),0,-(a?.z??0)*.47,m[0]);
    const spin=rig.rotors?.[i]?.rotation.y??t*(i?34:-34);
    hinge(m[j+1],tern[j+1],0,0,spin,m[j]);
  }
}


const family=type=>type==='drone'?'tern':type==='bulwark'||type==='spam'?'foundry':null;
const rootPose=matrix(),output=matrix(),debris=matrix(),facing=new T.Vector3(0,0,1);
function outlets(isDrone){
  const valves=isDrone?[
    ['main',.346,.02,.05,.029,0,0,-1],
    ['lift',.346,-.111,.15,.022,0,-1,-.11],
    ['side',.472,.019,.14,.016,1,.01,0],
    ['brake',.22,.005,.218,.014,0,.03,1],
    ['dorsal',.346,.147,.15,.013,0,1,0]
  ]:[
    ['main',.136,.279,-.341,.049,.024,-.01,-1],
    ['lift',.146,.166,-.143,.034,.11,-1,-.08],
    ['dorsal',.119,.438,-.128,.021,.14,1,0],
    ['brake',.159,.242,.179,.023,.067,-.12,1],
    ['side',.214,.257,-.121,.023,1,.074,-.12]
  ];
  const result=[];
  for(const s of [-1,1])for(const [role,x,y,z,r,dx,dy,dz] of valves){
    const fan=isDrone?Number(s>0)*2+2:0;
    const basis=matrix().compose(vector().set(s*x+(isDrone?.006:0),y,z),
      new T.Quaternion().setFromUnitVectors(facing,vector().set(dx*s,dy,dz).normalize()),one);
    result.push({matrixWorld:matrix(),basis,fan,r,userData:{role}});
  }
  return result;
}
function attach(c,index,matrix,scale){
  // Rear outlets tilt with each duct, not with its spinning fan blades.
  for(const socket of c.plumes)if(socket.fan===index){
    const world=socket.matrixWorld.multiplyMatrices(matrix,socket.basis);
    world.scale(size.setScalar(1/scale));
    socket.userData.throatRadius=socket.r*scale;
  }
  if(c.model==='tern'&&index===1)c.eye.set(.007,-.108,.487).applyMatrix4(matrix);
  if(c.model==='foundry'&&(index===4||index===7)){
    c.pads[Number(index===7)].set(index===4?-.273:.253,-.5,.132).applyMatrix4(matrix);
  }
}
function shell(type,rig){
  const model=family(type),heavy=type==='bulwark';
  return rig.watched??={model,heavy,plumes:outlets(model==='tern'),pads:[vector(),vector()],eye:vector(),pose:Array.from({length:model==='tern'?6:12},matrix),level:-1,
    scale:heavy?7.56:model==='tern'?4.84:4.67,center:model==='tern'?1.39:0,mark:heavy?1:0};
}
function exploded(p,idx,model,age){
  if(age<.086)return p;
  const drone=model==='tern';
  if((drone&&idx<2)||(!drone&&idx<8))return p;
  const joint=drone?idx-(idx&1):idx<10?8:10;
  const side=drone?joint===2?-1:1:joint===8?-1:1;
  const t=Math.min(1.25,Math.max(0,age-(side>0?.106:.22)));
  hinge(debris,(drone?tern:foundry)[joint],-1.83*t,side*t,side*t*2.4,null,
    side*.44*t,.33*t-t*t*.92,-.25*t);
  return debris.multiply(p);
}
export class WatchFleet{
  constructor(hi,groups){this.hi=hi;this.groups=groups;this.warm=groups.flat().map(b=>b.mesh);this.mediumCap=17200;this.claimCap=23500;this.begin();}
  static async prepare(parent,types,hi,field){
    const groups=[];
    try{
      for(const model of new Set(types.map(family).filter(Boolean))){
        const batches=[];groups.push(batches);
        const tiers=hi?[0,1,2]:[1,2];
        for(const lod of tiers){
          const b=await batch(parent,model,lod,hi,field);
          b.model=model;
          batches.push(b);
          await pace();
        }
      }
      return new WatchFleet(hi,groups);
    }catch(error){
      for(const b of groups.flat())dispose(b);
      throw error;
    }
  }
  supports(type){
    const model=family(type);
    return !!model&&this.groups.some(g=>g[0].model===model);
  }
  begin(){
    this.medium=0;this.visible=0;this.drawn=0;
    for(const list of this.groups)for(const b of list)b.mesh.count=0;
  }
  show(type,rig,u,distSq,time,frusta,eyes,compact,claim=false){
    if(!this.supports(type))return false;
    const c=shell(type,rig);
    const alert=u.attackWarningUntil>time||u.aim?.left>0||u.pattern?.phase==='windup'||rig.aimPulse>0;
    if(c.model==='tern'){
      c.mark=0;c.courier=u.type==='courier'?1:0;
      c.scale=c.courier?5.21:4.84;
      poseTern(c.pose,rig,u,time);
    }else{
      if(c.heavy){
        c.scale=u.type==='breakwater'?11.2:u.type==='amenWarden'?8.69:7.82;
        c.mark=u.type==='amenWarden'||u.spec?.elite?2:1;
      }
      poseFoundry(c.pose,rig,u,time,alert);
    }
    c.intensity=alert?.61:0;
    c.motion=Math.min(1,Math.hypot(u.vx||0,u.vy||0,u.vz||0)*.076);
    return this.submit(c,rig.root,distSq,time,frusta,eyes,compact,claim);
  }
  wreck(h,time,frusta,eyes,compact){
    const c=h.rig.watched;
    if(!c)return false;
    c.intensity=0;c.motion=0;
    return this.submit(c,h.rig.root,c.distance??0,time,frusta,eyes,compact,false,h.age);
  }
  submit(c,root,distSq,time,frusta,eyes,compact,claim,age=-1){
    const list=this.groups.find(g=>g[0].model===c.model);
    if(!list)return false;
    const isDrone=c.model==='tern';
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
    const level=age>.48?2:!small&&close?0:useMedium?1:2;
    const b=list[list.length-3+level];
    if(!b||b.mesh.count>=b.states.count)return false;
    c.visible=true;
    c.level=b.level;c.distance=distSq;
    if(small&&b.level===1)this.medium+=b.faces;
    const row=b.mesh.count++;
    this.visible++;this.drawn+=b.faces;
    // Keep the courier lamp flag in bit 0. Bit 1 marks the selected
    // contact without allocating another per-instance attribute.
    b.states.setXYZW(row,c.mark,c.intensity,c.motion,(c.courier??0)+(claim?2:0));
    frame.compose(move.set(0,y,0),orient.setFromAxisAngle(up,Math.PI),size.setScalar(scale));
    rootPose.compose(root.position,root.quaternion,one).multiply(frame);
    const data=b.skeleton.image.data;
    for(let j=0;j<b.bones;j++){
      const transform=age>0?exploded(c.pose[j],j,c.model,age):c.pose[j];
      output.multiplyMatrices(rootPose,transform).toArray(data,(row*b.bones+j)*16);
      if(age<0&&(j===0||j===1||j===2||j===4||j===7))attach(c,j,output,scale);
    }
    b.mesh.material.uniforms.clock.value=time;
    return true;
  }
  end(){
    for(const list of this.groups)for(const {mesh,skeleton,states,bones} of list){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      states.clearUpdateRanges();states.addUpdateRange(0,mesh.count*4);states.needsUpdate=true;
      skeleton.clearUpdateRanges();
      if(mesh.count<=4)for(let i=0;i<mesh.count;i++)skeleton.addUpdateRange(i*bones*16,bones*16);
      skeleton.needsUpdate=true;
    }
  }
  dispose(){for(const b of this.groups.flat())dispose(b);this.groups=[];this.warm=[];}
}
