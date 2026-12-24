// Named boss hulls. Sources: art-source/rivals, packed by tools/build_rivals.py into assets/flight/rivals.
// One draw for the hull and one for its lamps. Light, water and fog are the chapter's own uniforms,
// the same ones the harbour fleet reads, so a boss stands in the weather it was met in.
import * as T from 'three';
import {hullCatalog,hullOf} from './rival-catalog.mjs';
import {restJoints,stanceOf} from './rival-stance.mjs';
import {placeShader,placeUniforms} from './place-light.mjs';

const blend=/*glsl*/`
attribute vec4 sort;
uniform mat4 joints[27];
mat4 hinge(){
  mat4 a=joints[int(sort.x+.5)];
  float k=sort.z/255.;
  return k>.998?a:a*k+joints[int(sort.y+.5)]*(1.-k);
}`;
const vertex=/*glsl*/`
${blend}
attribute vec4 skylit;
uniform vec3 sunDir;
uniform float reach,lampLevel[16];
varying vec3 P,N;
varying vec2 st;
varying vec4 baked;
varying vec2 lit;
void main(){
  mat4 w=modelMatrix*hinge();
  mat3 r=mat3(w);
  float size=length(normal);
  N=r*(normal/max(size,.001));
  P=(w*vec4(position*reach,1.)).xyz;
  // Four raised diagonals were traced when the hull was built. The sun picks between them.
  vec3 s=normalize(sunDir*r);
  vec4 k=max(vec4(.0001),vec4(dot(s,vec3(.52,.68,.52)),dot(s,vec3(-.52,.68,.52)),dot(s,vec3(-.52,.68,-.52)),dot(s,vec3(.52,.68,-.52))));
  k*=k*k;
  float mark=floor(sort.w+.5),row=floor(mark/16.);
  lit=vec2((mark-row*16.)/15.,lampLevel[int(row+.5)]);
  baked=vec4(clamp((size-.35)/.65,0.,1.),dot(k,skylit)/dot(k,vec4(1.)),position.y*reach,0.);
  st=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const fragment=/*glsl*/`
#ifndef FAR
${placeShader}
#endif
uniform sampler2D skin;
#ifndef FAR
uniform sampler2D relief,surface;
#endif
uniform vec3 skyLight,sunDir,waterLight,air,lampColor,trimLight;
uniform vec4 coat;
uniform float seaMist,wet,clock,telegraph,rangeLight,damage;
uniform vec4 keyLight;
varying vec3 P,N;
varying vec2 st;
varying vec4 baked;
varying vec2 lit;
float sat(float v){return clamp(v,0.,1.);}
float speck(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float ash(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),mix(speck(i+vec2(0.,1.)),speck(i+1.),f.x),f.y);}
void main(){
  vec3 toward=cameraPosition-P;
  float depth=length(toward);vec3 V=toward/max(depth,.01),n=normalize(N);
  float open=baked.x,light=baked.y,low=baked.z,away=smoothstep(14.,60.,depth);
  vec3 base=texture2D(skin,st).rgb;
  #ifdef FAR
  float rough=.62,metal=.25,glass=smoothstep(.55,.9,max(base.r,max(base.g,base.b)))*smoothstep(.5,.8,1.-min(base.r,min(base.g,base.b))/max(.02,max(base.r,max(base.g,base.b))));
  #else
  vec3 cast_=texture2D(relief,st).rgb,made=texture2D(surface,st).rgb;
  float rough=cast_.b,metal=made.g,glass=made.b;
  // Far off the plates decide, not their scratches: those fall between the pixels and only glitter.
  vec2 bump=(cast_.rg*2.-1.)*(1.-.75*away);
  vec3 rx=dFdx(P),ry=dFdy(P);vec2 sx=dFdx(st),sy=dFdy(st);
  vec3 b=cross(ry,n),c=cross(n,rx),tx=b*sx.x+c*sy.x,ty=b*sx.y+c*sy.y;
  float k=max(dot(tx,tx),dot(ty,ty));
  if(k>0.)n=normalize(n*sqrt(max(.12,1.-dot(bump,bump)))+(tx*bump.x-ty*bump.y)*inversesqrt(k));
  open*=mix(.45,1.,made.r);
  #endif
  // The drawings are darker than the chapters' concrete and steel. Lift the coat into the same range.
  base*=1.55/(1.+.55*base);
  float grey=dot(base,vec3(.3,.59,.11)),hi=max(base.r,max(base.g,base.b)),tone=(hi-min(base.r,min(base.g,base.b)))/max(.01,hi);
  // Sister ships wear another coat. Rust, moss and bare steel keep their own colour.
  if(coat.a>0.)base=mix(base,coat.rgb*grey*5.2,coat.a*(1.-smoothstep(.42,.72,tone))*(1.-metal*.6));
  metal*=.86;
  float crusted=smoothstep(.45,.75,tone)*(1.-metal);
  // damage 0..1 burns the coat, 1..2 lets the fire in it die down. Soot lies in patches, thickest in the recesses.
  float burnt=min(damage,1.),cooled=sat(damage-1.),grit=.5;
  float char_=smoothstep(.15,.95,burnt+(1.-open)*.45-.14)*burnt;
  #ifndef FAR
  if(burnt>.25){
    float broad=ash(st*26.);grit=ash(st*117.+7.)*.62+ash(st*263.)*.38;
    char_=smoothstep(.30,.74,burnt*.62+(1.-open)*.30+(broad-.5)*.85+(grit-.5)*.30)*burnt;
    rough=mix(rough,.88,char_*.8);metal*=1.-.55*char_;
  }
  #endif
  base*=1.-.80*char_;
  // Wet armour: darker coat, tighter highlight.
  float film=wet*(.35+.65*max(0.,n.y))*(1.-.6*crusted);
  base*=1.-.24*film*(1.-metal);
  vec3 bend=fwidth(n);
  rough=max(.18,rough-.22*film);
  rough=clamp(sqrt(rough*rough+min(.30,dot(bend,bend)*.5)),.14,1.);
  // A plate seen edge-on never turns its back: the mean of a rough surface still faces the eye.
  n=normalize(n-V*min(0.,dot(n,V)-.09)*1.01);
  vec3 H=normalize(sunDir+V);
  float raw=dot(n,sunDir),nl=sat(raw),nv=sat(dot(n,V))+.0001,nh=sat(dot(n,H)),vh=sat(dot(V,H)),up=n.y*.5+.5;
  float r2=rough*rough,a2=r2*r2,den=nh*nh*(a2-1.)+1.,lobe=a2/max(.00001,3.14159*den*den);
  float kk=(rough+1.)*(rough+1.)*.125,mask=.25/(mix(nv,1.,kk)*mix(nl,1.,kk));
  vec3 F0=mix(vec3(.042),base,metal);
  float f=1.-vh,f2=f*f;vec3 F=F0+(1.-F0)*f2*f2*f;
  float e=1.-nv,e2=e*e;vec3 sheen=F0+(max(vec3(1.-rough),F0)-F0)*e2*e2*e;
  float ao=mix(.10,1.,open),crease=mix(.30,1.,open),sun=mix(.06,1.,light);
  bool field=false;
  #ifndef FAR
  field=placeOn>.5;
  if(field){
    vec2 shelter=placeShelter(P,normalize(N));
    ao*=shelter.x;sun*=shelter.y*fleetShade(P,normalize(N));
  }
  #endif
  vec3 R=reflect(-V,n);
  float skyline=smoothstep(-.16,.26,R.y);
  vec3 ground=vec3(.105,.094,.086)*waterLight+skyLight*.055;
  vec3 dome=mix(ground*.55,skyLight*(.42+.34*smoothstep(.2,.9,R.y)),skyline)
    +waterLight*pow(sat(dot(R,sunDir)),mix(26.,3.,rough))*.62*(1.-rough*.55)*sun;
  vec3 ambient=mix(ground*1.5,skyLight*.80+.04,up);
  #ifndef FAR
  if(field){
    // Half painter's sky, half what really stands around the machine.
    ambient=mix(ambient,placeAmbient(n)*1.30,.62);
    dome=mix(dome,placeLook(R,.7+rough*4.2,P)*1.15+waterLight*pow(sat(dot(R,sunDir)),mix(30.,4.,rough))*.5*sun,.78*placeReady);
  }
  #endif
  vec3 skinned=base*(1.-metal);
  vec3 rgb=skinned*ambient*ao+base*metal*ambient*ao*.42;
  rgb+=waterLight*(skinned*1.08+min(vec3(mix(5.,1.4,away)),F*lobe*mask))*nl*2.5*crease*sun;
  rgb+=sheen*dome*crease*(1.02-.62*rough);
  float rim=smoothstep(.46,.98,e)*(.35+.65*sat(1.-raw));
  rgb+=(skyLight*.12+.012)*rim*crease*(1.+smoothstep(26.,90.,depth)*.9);
  // Under a dark sky a hull seen against the light is a hole in the picture. What the wet air and the floods throw back
  // gives it a body, more of it with the distance, until the haze takes over.
  float dim=1.-smoothstep(.16,.44,dot(skyLight,vec3(.30,.55,.15)));
  if(dim>0.){
    float soft=sat(dot(n,normalize(V+vec3(0.,1.15,0.)))*.74+.26);
    vec3 tint=mix(vec3(1.),skyLight/max(.03,dot(skyLight,vec3(.30,.55,.15))),.6);
    rgb+=tint*dim*soft*soft*(.24+.36*away)*max(skinned+base*metal*.45,vec3(.058,.061,.068)*away)*mix(.40,1.,open);
  }
  // Rain on the plates and the sun behind them: a clear layer over the coat and a warm outline.
  if(field){
    float cf=.028+.90*e2*e2*e;
    rgb+=film*crease*dome*cf*1.2;
    rgb+=waterLight*.55*sat(.35-.65*dot(V,sunDir))*(.25+.75*sun)*rim*(.05+skinned*1.4+F0*.8)*crease;
  }
  #ifndef FAR
  if(field)rgb+=placeLampLight(P,n,V,skinned+base*metal*.33,F0,sheen,rough)*mix(.4,1.,ao);
  #endif
  // The outline that warns of an attack belongs to the outer plates, not to the faces inside a joint.
  rgb+=trimLight*rim*(.018+.17*telegraph)*mix(.10,1.,smoothstep(.06,.50,open));
  // An entrance is lit like a portrait: one key from the open side, one kicker from behind.
  if(keyLight.w>0.){
    vec3 K=keyLight.xyz,B=normalize(vec3(-K.x-V.x*1.6,.55,-K.z-V.z*1.6)),HK=normalize(K+V);
    float kl=sat(dot(n,K)),kh=sat(dot(n,HK)),kd=kh*kh*(a2-1.)+1.;
    vec3 key=(waterLight*.62+skyLight*.40+.16)*keyLight.w;
    rgb+=key*kl*crease*(skinned*1.25+min(vec3(3.),F*a2/max(.00001,3.14159*kd*kd)*.25));
    rgb+=(skyLight*.7+.12)*keyLight.w*sat(dot(n,B))*smoothstep(.35,.95,e)*crease*.62;
  }
  // Lamps throw their own colour on the plates around them.
  float spill=lit.x*lit.x*lit.y;
  rgb+=lampColor*spill*(skinned*1.9+.012+sheen*.3)*(1.+.8*telegraph)*(1.-glass);
  // Fire shows only where the plates part: in the joints and the deepest seams, broken up like embers.
  float alight=smoothstep(.55,.95,burnt),heat=smoothstep(.40,.04,open)*alight*(1.-cooled)*(1.-cooled)*smoothstep(.30,.78,grit+.22*(1.-open)+.10*sin(clock*7.+low*31.));
  rgb+=mix(vec3(.62,.050,.004),vec3(1.7,.52,.10),heat)*heat*1.15;
  // What is left of it: coals in the seams that breathe and go out one by one.
  #ifndef FAR
  if(cooled>0.){
    float coal=smoothstep(.60,.82,grit+.10*sin(clock*1.7+low*23.+st.x*61.)-.16*sat(damage-2.))*smoothstep(.34,.08,open)*alight*cooled;
    rgb+=mix(vec3(.50,.045,.004),vec3(1.5,.42,.07),coal*coal)*coal*(1.-.72*sat(damage-2.))*.9;
  }
  #endif
  rgb+=rangeLight*rim*vec3(.86,.68,.36)*.34;
  // Lamp glass. The filament is nearly white, the glass around it carries the colour.
  float level=mix(1.,lit.y,step(.02,lit.x))*(1.+.9*telegraph);
  if(damage>.5)level*=.55+.45*step(.35,fract(sin(floor(clock*15.)+floor(low*9.))*43.7));
  vec3 filament=(lampColor+vec3(.42)*glass*glass*glass)*(.16+2.5*glass)*(.12+.88*level)*(1.-.985*cooled);
  rgb=mix(rgb,filament,smoothstep(.10,.55,glass));
  float fog=1.-exp(-max(0.,depth-11.)*seaMist*(.58+.62*exp(-.04*max(P.y,0.))));
  rgb=mix(rgb,air*(.93+.28*up),min(.93,fog)*(1.-.45*rangeLight)*(1.-.55*glass));
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// Glare around each lamp. It never grows past a few pixels' worth of haze, so a hull keeps its shape.
const glareVertex=/*glsl*/`
attribute vec3 seat,aim,kind;
uniform mat4 joints[27];
uniform float telegraph,lampLevel[16];
varying vec2 disc;
varying float level;
void main(){
  mat4 w=modelMatrix*joints[int(kind.x+.5)];
  vec4 p=w*vec4(seat,1.);
  vec3 toward=cameraPosition-p.xyz;float far=length(toward);toward/=max(far,.01);
  float face=dot(normalize(mat3(w)*aim),toward);
  bool beacon=kind.z<0.;
  float size=abs(kind.z)*length(w[0].xyz);
  level=lampLevel[int(kind.y+.5)]*(beacon?.95:.30*smoothstep(-.05,.65,face));
  level*=1.+.9*telegraph;
  disc=position.xy;
  p=viewMatrix*vec4(p.xyz+toward*size*1.1,1.);
  p.xy+=position.xy*(size*(beacon?6.2:4.0)+far*.0016);
  gl_Position=projectionMatrix*p;
}`;
const glareFragment=/*glsl*/`
uniform vec3 lampColor;
varying vec2 disc;
varying float level;
void main(){
  float r=dot(disc,disc);
  if(r>1.)discard;
  float k=1.-r;
  gl_FragColor=vec4(lampColor*(k*k*k*.42+pow(k,18.)*.7)*level,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const folder=new URL('../../assets/flight/rivals/',import.meta.url),tierLevel={hangar:0,flight:1,patrol:2};
const files=new Map(),pending=new Map();
const outdoors=()=>({skyLight:{value:new T.Vector3(.72,.84,1.03)},sunDir:{value:new T.Vector3(-.56,.8,-.43).normalize()},
  waterLight:{value:new T.Vector3(1.,.826,.70)},air:{value:new T.Vector3(.155,.181,.204)},wet:{value:.45},fog:{value:0}});
const base=outdoors();
let place=base;
// World direction and strength of the entrance key. Zero in play.
export const hullKey={value:new T.Vector4(0,1,0,0)};
// The chapter's deck material owns the light. Hangars and the arena bay use the open-air default.
export function setHullPlace(field){
  const stage=field?.getObjectByName?.('wet docks')?.material?.uniforms;
  place=stage?.skyLight?{...base,...Object.fromEntries(Object.keys(base).filter(k=>stage[k]).map(k=>[k,stage[k]]))}:base;
}
export function parseHull(data){
  const h=new DataView(data);
  if(h.getUint32(0,false)!==0x52564831)throw Error('boss hull');
  const bytes=h.getUint32(4,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,bytes))),start=8+bytes;
  const n=head.vertices,m=head.indices,sizes=head.sheets??[];
  let end=start+24*n+2*m;
  const pictures=sizes.map(size=>new Uint8Array(data,(end+=size)-size,size));
  if(n>65535||m%3||data.byteLength!==end)throw Error('boss hull size');
  const shorts=new T.InterleavedBuffer(new Int16Array(data,start,n*12),12);
  const bytes8=new T.InterleavedBuffer(new Uint8Array(data,start,n*24),24);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.InterleavedBufferAttribute(shorts,3,0,true));
  g.setAttribute('normal',new T.InterleavedBufferAttribute(shorts,3,3,true));
  g.setAttribute('uv',new T.InterleavedBufferAttribute(shorts,2,6,true));
  g.setAttribute('sort',new T.InterleavedBufferAttribute(bytes8,4,16,false));
  g.setAttribute('skylit',new T.InterleavedBufferAttribute(bytes8,4,20,true));
  g.setIndex(new T.BufferAttribute(new Uint16Array(data,start+24*n,m),1));
  g.boundingSphere=new T.Sphere(new T.Vector3(),head.reach*2);
  g.boundingBox=new T.Box3(new T.Vector3(-1,-1,-1),new T.Vector3(1,1,1));
  g.name='rival-'+head.id;g.userData.partStart=n;
  return {head,geometry:g,lamps:lampGeometry(head),pictures};
}
function lampGeometry(head){
  const rows=head.lamps??[];if(!rows.length)return null;
  const g=new T.InstancedBufferGeometry(),seat=[],aim=[],kind=[];
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
  rows.forEach(([joint,x,y,z,nx,ny,nz,r,beacon],i)=>{seat.push(x,y,z);aim.push(nx,ny,nz);kind.push(joint,i,beacon?-r:r);});
  g.setAttribute('seat',new T.InstancedBufferAttribute(new Float32Array(seat),3));
  g.setAttribute('aim',new T.InstancedBufferAttribute(new Float32Array(aim),3));
  g.setAttribute('kind',new T.InstancedBufferAttribute(new Float32Array(kind),3));
  g.instanceCount=rows.length;g.boundingSphere=new T.Sphere(new T.Vector3(),4);
  return g;
}
// The outermost vertices of every joint, seven axes both ways: a wreck comes to rest on them.
const axes=[[1,0,0],[0,1,0],[0,0,1],[.577,.577,.577],[.577,.577,-.577],[.577,-.577,.577],[-.577,.577,.577]];
function outermost({head,geometry}){
  const shorts=geometry.attributes.position.data.array,bytes=geometry.attributes.sort.data.array,n=head.vertices;
  const best=new Float32Array(27*14).fill(-1e9),who=new Int32Array(27*14).fill(-1);
  for(let i=0;i<n;i++){
    const row=bytes[i*24+16]*14,x=shorts[i*12],y=shorts[i*12+1],z=shorts[i*12+2];
    for(let k=0;k<7;k++){
      const a=axes[k],d=a[0]*x+a[1]*y+a[2]*z;
      if(d>best[row+k*2]){best[row+k*2]=d;who[row+k*2]=i;}
      if(-d>best[row+k*2+1]){best[row+k*2+1]=-d;who[row+k*2+1]=i;}
    }
  }
  const joint=[...Array(27).keys()].filter(j=>who[j*14]>=0),points=new Float32Array(joint.length*42),size=head.reach/32700;
  joint.forEach((j,row)=>{for(let k=0;k<14;k++)for(let c=0;c<3;c++)points[row*42+k*3+c]=shorts[who[j*14+k]*12+c]*size;});
  return {joint,points};
}
const once=(key,load)=>{
  if(!pending.has(key))pending.set(key,load().catch(error=>{pending.delete(key);throw error;}));
  return pending.get(key);
};
// The release carries a level's pictures behind its geometry. Fresh from the packer they still lie beside it.
async function sheet(name,bytes,color,detail){
  const url=bytes?URL.createObjectURL(new Blob([bytes],{type:'image/webp'})):new URL(name+'.webp',folder).href;
  try{
    const t=await new T.TextureLoader().loadAsync(url);
    t.flipY=false;t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.anisotropy=detail?8:4;t.minFilter=T.LinearMipmapLinearFilter;
    t.name='rival-'+name;t.needsUpdate=true;
    return t;
  }finally{if(bytes)URL.revokeObjectURL(url);}
}
export async function prepareHulls(models,hi=true){
  const ids=new Set(models.map(hullOf).filter(Boolean)),jobs=[];
  for(const id of ids)for(const tier of hi?['hangar','flight','patrol']:['flight','patrol'])
    jobs.push(once(id+'/'+tier,async()=>{
      const name=id+'-'+tierLevel[tier],near=tier==='hangar';
      const response=await fetch(new URL(name+'.bin',folder));
      if(!response.ok)throw Error('boss hull '+id+' '+response.status);
      const {pictures,...hull}=parseHull(await response.arrayBuffer());
      const [skin,relief=null,surface=null]=await Promise.all((tier==='patrol'?'a':'abc').split('').map((k,i)=>
        sheet(name+'-'+k,pictures[i],i===0,near&&i<2)));
      files.set(id+'/'+tier,{...hull,skin,relief,surface,...(tier==='flight'&&{footing:outermost(hull)})});
    }));
  // One machine that fails to load must not send the others back to their kits.
  const failed=(await Promise.allSettled(jobs)).find(job=>job.status==='rejected');
  if(failed)throw failed.reason;
}
export const hullReady=(model,tier='flight')=>files.has(hullOf(model)+'/'+tier);
export const hullHead=model=>files.get(hullOf(model)+'/flight')?.head;
export const hullStance=model=>{const head=hullHead(model);return head?stanceOf(head):null;};
const linear=hex=>{const c=new T.Color(hex);return new T.Vector3(c.r,c.g,c.b);};
// Two quick flashes, then dark. No two beacons on a hull keep the same time.
const beat=(clock,seed)=>{const t=(clock*(.42+.11*(seed*7.31%1))+seed)%1;return Math.exp(-t*21)+(t>.17?.8*Math.exp(-(t-.17)*21):0);};

// Replaces the kit meshes of a pilot rig. Hinges, poses, hit volumes and level switching stay the rig's own.
export function wearHull(rig,model,rim=0xee6448){
  const row=hullCatalog[model],head=hullHead(model),{root,airframe:air}=rig;
  const nodes=[...rig.hullBones],rest=restJoints(stanceOf(head)),joints=nodes.map(()=>new T.Matrix4());
  const flip=new T.Matrix4().makeRotationY(Math.PI),scale=new T.Matrix4().makeScale(head.tall,head.tall,head.tall);
  // Drawing units to metres, then into the joint's own space.
  const seat=rest.map(([x,y,z])=>new T.Matrix4().makeTranslation(-x,-y,-z)
    .multiply(new T.Matrix4().makeTranslation(0,head.tall/2,0)).multiply(flip).multiply(scale));
  const levels=new Float32Array(16).fill(1),tint=row.coat?linear(row.coat[0]):new T.Vector3();
  const shared={joints:{value:joints},clock:{value:0},telegraph:{value:0},rangeLight:{value:0},damage:{value:0},
    lampLevel:{value:levels},lampColor:{value:linear(row.lamp)},trimLight:{value:linear(rim)},coat:{value:new T.Vector4(tint.x,tint.y,tint.z,row.coat?.[1]??0)}};
  const styles=new Map(),planes=air.panels,active=new T.Mesh(),glare=new T.Mesh();
  active.geometry.dispose();active.material.dispose();glare.geometry.dispose();glare.material.dispose();
  active.name='pilot-'+model;glare.name='pilot-lamps-'+model;
  active.frustumCulled=glare.frustumCulled=false;active.userData.flightPlate=glare.userData.flightPlate='pilot';
  glare.renderOrder=4;planes.add(active,glare);
  let current='';
  const ready=tier=>hullReady(model,tier)?tier:'flight';
  function style(tier){
    if(!styles.has(tier)){
      const file=files.get(row.hull+'/'+tier);
      const material=new T.ShaderMaterial({name:'sortie-pilot-'+model+'-'+tier,vertexShader:vertex,fragmentShader:fragment,defines:tier==='patrol'?{FAR:1}:{},
        uniforms:{...placeUniforms,...shared,keyLight:hullKey,reach:{value:file.head.reach*32767/32700},skin:{value:file.skin},relief:{value:file.relief},surface:{value:file.surface},
          skyLight:place.skyLight,sunDir:place.sunDir,waterLight:place.waterLight,air:place.air,wet:place.wet,seaMist:place.fog}});
      const lamps=file.lamps?new T.ShaderMaterial({name:'sortie-pilot-lamps-'+tier,vertexShader:glareVertex,fragmentShader:glareFragment,
        uniforms:shared,transparent:true,depthWrite:false,blending:T.AdditiveBlending}):null;
      styles.set(tier,{geometry:file.geometry,material,lampGeometry:file.lamps,lamps});
    }
    return styles.get(tier);
  }
  const world=new T.Matrix4(),even=new T.Matrix4();
  Object.defineProperty(air,'level',{configurable:true,get:()=>current});
  air.setLevel=tier=>{
    tier=ready(tier);if(tier===current)return;
    current=tier;planes.userData.level=tier;
    const s=style(tier);active.geometry=s.geometry;active.material=s.material;
    glare.visible=!!s.lamps;if(s.lamps){glare.geometry=s.lampGeometry;glare.material=s.lamps;}
  };
  air.bindUpdate=()=>{
    root.updateWorldMatrix(true,true);
    world.copy(root.matrixWorld).invert();
    for(let i=0;i<nodes.length;i++){
      joints[i].multiplyMatrices(world,nodes[i].matrixWorld);
      const k=nodes[i].scale.x;if(k!==1)joints[i].multiply(even.makeScale(1/k,1/k,1/k));
      joints[i].multiply(seat[i]);
    }
    const s=rig.signal,clock=(rig.motor?.age??0)+(s?.clock??0);
    shared.telegraph.value=s?.lamp??0;shared.rangeLight.value=rig.rangeLight??0;
    shared.damage.value=s?.damage??0;shared.clock.value=clock;
    const rows=head.lamps??[],power=1-(s?.dark??0);
    for(let i=0;i<rows.length;i++)levels[i]=(rows[i][8]?.08+1.15*beat(clock,rows[i][9]):1+.05*Math.sin(clock*2.3+i*1.7))*power;
  };
  const dispose=air.dispose;
  air.dispose=()=>{dispose?.();for(const s of styles.values()){s.material.dispose();s.lamps?.dispose();}styles.clear();};
  air.combined=active;air.levels=styles;air.hull=row.hull;
  air.joints=joints;air.footing=files.get(row.hull+'/flight').footing;
  return air;
}
