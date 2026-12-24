import * as T from 'three';
import {uploadActive} from './instances.mjs';
import {seeded,terrainHeight} from '../engine/space.mjs';
import {marineLayer,nightHaze,nightHarbor} from './airlight.mjs';
import {beamLightShader,spillUniforms} from './optics.mjs';
import {dustShader,dustUniforms} from './air-dust.mjs';

const limit=148;
const winds={x:3.6,z:-1.25};
const steam=1,soot=2;

function densityField(seed){
  const width=32,data=new Uint8Array(width**3),random=seeded(seed);
  for(let i=0;i<data.length;i++)data[i]=Math.round(255*random());
  const field=new T.Data3DTexture(data,width,width,width);
  field.format=T.RedFormat;field.wrapS=field.wrapT=field.wrapR=T.RepeatWrapping;
  field.minFilter=T.LinearMipmapLinearFilter;field.magFilter=T.LinearFilter;field.generateMipmaps=true;field.needsUpdate=true;
  return field;
}
const vertex=/* glsl */`
attribute vec4 originScale,extentSeed;
attribute float bed;
varying vec3 worldPoint,centre,radii;varying float strength,kind,seed,nearClip,ground;
void main(){
  ground=bed;
  centre=originScale.xyz;radii=extentSeed.xyz;
  strength=abs(originScale.w);kind=floor(extentSeed.w);seed=fract(extentSeed.w);
  nearClip=abs(projectionMatrix[3].z)/(1.+abs(projectionMatrix[2].z));
  worldPoint=centre+position*radii;
  gl_Position=projectionMatrix*viewMatrix*vec4(worldPoint,1.);
}`;
const fragment=/* glsl */`
precision highp sampler3D;
${beamLightShader}
${dustShader}
uniform sampler3D weatherNoise;uniform float drift;
uniform vec4 pulsePosition[2];uniform vec3 pulseColor[2];
varying vec3 worldPoint,centre,radii;varying float strength,kind,seed,nearClip,ground;
float vapour(vec3 p,float offset){
  vec3 q=(p*vec3(2.65,2.28,2.66)+vec3(18.*seed,29.*seed-1.15*drift,11.*seed+offset))/32.;
  float first=texture(weatherNoise,q).r;
  float second=texture(weatherNoise,q*2.14+vec3(.21,first*.095,.41)).r;
  float fine=texture(weatherNoise,q*4.47+vec3(second*.065,.36,.75)).r;
  #ifdef FLIGHT_MIST
  float billow=(first*.56+second*.31+fine*.13-.49);
  #else
  // Small curls carried by the big ones: without them a cloud close by is a smooth ball.
  float curl=texture(weatherNoise,q*9.3+vec3(fine*.11,second*.09,.13)).r;
  float billow=(first*.50+second*.29+fine*.15+curl*.12-.53);
  #endif
  return smoothstep(.015,.82,1.-dot(p,p)+billow*1.46)*(.53+1.32*billow);
}
uniform vec3 nightHaze;
uniform vec3 cloudInk;
uniform float cloudTint;
uniform float nightHarbor;
void main(){
  vec3 eye=(cameraPosition-centre)/radii;
  vec3 ray=normalize(worldPoint-cameraPosition),dir=ray/radii;
  float aa=dot(dir,dir),bb=dot(eye,dir),disc=bb*bb-aa*(dot(eye,eye)-1.);
  if(disc<=0.)discard;
  // Select one surface from this eye's *near clipping plane*. When the pilot crosses the
  // front wall of the proxy, it may already be clipped even though their head is still outside.
  float nearT=nearClip/max(.001,-(mat3(viewMatrix)*ray).z);
  vec3 point=abs(eye+dir*nearT);
  bool within=max(max(point.x,point.y),point.z)<=1. &&
    max(max(point.x+point.y,point.y+point.z),point.z+point.x)<=1.414214 &&
    point.x+point.y+point.z<=1.732051;
  if(within==gl_FrontFacing)discard;
  float root=sqrt(disc),start=max(0.,(-bb-root)/aa),end=(-bb+root)/aa;
  // Smoke that hangs over a deck ends there: the ray counts only what lies above it, so the cloud thins out on the ground.
  if(ray.y<-.0005)end=min(end,(ground-cameraPosition.y)/ray.y);
  if(end<=start)discard;
  vec3 nearP=eye+dir*mix(start,end,.22),mid=eye+dir*mix(start,end,.50),farP=eye+dir*mix(start,end,.77);
  #ifdef FLIGHT_MIST
  vec3 q=(mid*vec3(2.65,2.28,2.66)+vec3(18.*seed,29.*seed-1.15*drift,11.*seed))/32.;
  float body=texture(weatherNoise,q).r,fine=texture(weatherNoise,q*2.14+vec3(.21,body*.095,.41)).r;
  // The chord approaches zero at a grazing ray. Ease its density too, so the brightest pockets
  // end as vapour even when one display pixel spans the outside of a steam column.
  float b=smoothstep(-.07,.18,.68*body+.32*fine-.49)*smoothstep(0.,.32,disc/aa),a=b,c=b;
  #else
  float a=vapour(nearP,0.),b=vapour(mid,0.),c=vapour(farP,0.);
  #endif
  float density=(a+b*1.2+c)/3.2;
  float chord=(end-start)/max(2.,min(radii.x,radii.z)*.65+radii.y*.35);
  float opacity=1.-exp(-strength*clamp(chord,0.,3.3)*density);
  // Penetrating a bank never masks point-blank threats in either eye.
  opacity*=mix(.24,1.,smoothstep(2.,22.,mix(start,end,.5)));
  if(opacity<.006)discard;
  float light=clamp(.58+.29*mid.y+.22*(b-a)-.22*b+.20*dot(ray,normalize(vec3(-.7,.48,-.55))),0.,1.);
  vec3 col=kind<.5?mix(vec3(.242,.314,.337),vec3(.553,.595,.568),light):
           kind<1.5?mix(vec3(.205,.272,.300),vec3(.815,.824,.754),light):
           kind<2.5?mix(vec3(.053,.061,.069),vec3(.345,.315,.257),light*light):
                    mix(vec3(.17,.132,.100),vec3(.56,.483,.353),light);
  vec3 p=centre+mid*radii;
  // Soot and thrown dust shine only with the light of the place they hang in.
  if(kind>1.5){
    vec3 grain=kind<2.5?mix(vec3(.10,.10,.105),vec3(.40,.375,.34),light):mix(vec3(.25,.215,.175),vec3(.56,.50,.42),light);
    vec3 lit=dustHaze(grain*dustLight(light*light,clamp(.5+.5*mid.y,0.,1.)),length(p-cameraPosition));
    col=mix(col,lit,dustPlace);
  }
  for(int i=0;i<2;i++){
    vec3 d=p-pulsePosition[i].xyz;
    float reach=max(0.,1.-dot(d,d)*pulsePosition[i].w);
    col+=pulseColor[i]*reach*reach*(.19+.24*(1.-density));
  }
  if(beamStart.w>0.)col+=beamColor*beamFalloff(toBeam(p))*(.21+.27*density);
  col=kind<1.5?mix(col,nightHaze*mix(.85,1.7,light),nightHarbor):col;
  if(kind<.5)col=mix(col,cloudInk*mix(.28,.98,light),cloudTint);
  gl_FragColor=vec4(col,opacity);
  #include <colorspace_fragment>
}`;

function volumeProxy(){
  // The 26 tangent planes enclose the whole analytic sphere. An inscribed triangle sphere cuts off
  // non-zero optical depth at each facet. These 92 triangles also bound the expensive noise samples.
  const b=Math.SQRT2-1,c=Math.sqrt(3)-Math.SQRT2,points=[],indices=[];
  for(const [x,y,z] of [[1,b,c],[1,c,b],[b,1,c],[c,1,b],[b,c,1],[c,b,1]]){
    for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1])points.push(new T.Vector3(x*sx,y*sy,z*sz));
  }
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    if(!x&&!y&&!z)continue;
    const n=new T.Vector3(x,y,z).normalize(),face=[];
    const u=new T.Vector3(0,1,0);if(Math.abs(n.y)>.9)u.set(1,0,0);
    u.cross(n).normalize();const v=new T.Vector3().crossVectors(n,u);
    for(const [i,p] of points.entries())if(Math.abs(p.dot(n)-1)<1e-6)face.push({i,angle:Math.atan2(p.dot(v),p.dot(u))});
    face.sort((a,b)=>a.angle-b.angle);
    for(let j=1;j<face.length-1;j++)indices.push(face[0].i,face[j].i,face[j+1].i);
  }
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p=>p.toArray()),3));geometry.setIndex(indices);
  return geometry;
}
function volumeMesh(scene,seed,cloudInk){
  const g=volumeProxy();
  for(const key of ['originScale','extentSeed'])g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage));
  g.setAttribute('bed',new T.InstancedBufferAttribute(new Float32Array(limit),1).setUsage(T.DynamicDrawUsage));
  g.instanceCount=0;
  const material=new T.ShaderMaterial({uniforms:{nightHaze,nightHarbor,cloudInk:{value:new T.Color(cloudInk??0)},cloudTint:{value:cloudInk==null?0:.77},weatherNoise:{value:densityField(seed)},drift:{value:0},...spillUniforms,...dustUniforms},
    vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,transparent:true,depthTest:true,depthWrite:false});
  material.forceSinglePass=true;
  const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=1;mesh.name='harbor-air-volumes';scene.add(mesh);return mesh;
}

export class HarborAtmosphere{
  constructor(scene,stage){
    this.nightFog=stage.setting?.nightFog;this.config=stage.atmosphere;this.mesh=volumeMesh(scene,stage.seed??1701,this.config?.cloudInk);
    this.ravenField=!!stage.ravenLook;this.stage=stage;
    this.rows=Array.from({length:limit},()=>({}));this.sorted=[];this.lastWeather=-Infinity;this.sampleOrigin=new T.Vector3();
    this.bounds=new T.Box3();
    this.sources=[];this.tracks=[];this.serial=0;this.enabled=!!this.config;
    if(this.config){
      const random=seeded(stage.seed??1701);
      for(const [index,[x,y,z,w,h,d]] of this.config.banks.entries()){
        this.sources.push({x,y,z,w,h,d,kind:0,seed:random(),index});
      }
      for(const structure of stage.structures??[]){
        if(!this.config.vents.includes(structure.id))continue;
        const parts=structure.volumes?.filter(p=>p.part?.startsWith('stack'))??[];
        for(const p of parts.length?parts:[structure]){
          this.sources.push({x:p.x,y:p.h+.5,z:p.z,w:Math.min(9,p.w*.31),kind:steam,seed:random()});
        }
      }
    }
    this.reset();
  }
  reset(){
    nightHarbor.value=Number(this.nightFog!=null);
    if(this.nightFog!=null)nightHaze.value.setHex(this.nightFog);
    this.lastWeather=-Infinity;this.tracks.length=0;this.serial=0;this.mesh.geometry.instanceCount=0;marineLayer.value=this.enabled?this.config.density:0;}
  event(e,time){
    if(!this.enabled||!e.pos)return;
    const wreck=e.type==='destroy',strike=e.type==='blast'&&(e.radius??e.size??0)>=7;
    if(!wreck&&!strike)return;
    const {x,y,z}=e.pos;
    if(strike&&this.tracks.some(p=>time-p.time<.32&&(p.x-x)**2+(p.z-z)**2<100))return;
    const scale=wreck?(e.boss?2.05:e.heavy?1.30:.88):Math.min(1.2,(e.radius??e.size)/13);
    if(this.tracks.length>=12)this.tracks.shift();
    const deck=e.floor??terrainHeight({x,y:y+.4,z,radius:.3},this.stage),bed=Number.isFinite(deck)?deck:-1e4;
    // Only a deck gives up pale dust. A round that bursts high above it leaves soot.
    this.tracks.push({x,y,z,scale,time,bed,lifetime:wreck?(e.boss?16:e.heavy?11.5:7.8):5.3,seed:(++this.serial*.618034)%1,wreck:wreck||y-bed>5.5});
  }
  setCompact(enabled){
    const m=this.mesh.material;
    if(Boolean(m.defines.FLIGHT_MIST)===enabled)return;
    if(enabled)m.defines.FLIGHT_MIST=1;else delete m.defines.FLIGHT_MIST;
    m.needsUpdate=true;this.compact=enabled;this.lastWeather=-Infinity;
  }
  update(run,low,xr,reduced,frusta=null,eyes=0,disabled=false,hideEffects=false){
    const mesh=this.mesh,g=mesh.geometry,clock=run.time;
    marineLayer.value=disabled?-1:this.enabled?this.config.density:0;
    if(!this.enabled||disabled){mesh.visible=false;g.instanceCount=0;return;}
    const limited=low||xr,windClock=reduced?clock*.31:clock,a=run.actor;
    const bankMask=run.stage?.mission?.weatherMask?.(run);
    // Density drifts over seconds. Cache its samples for two Quest frames,
    // but test their bounds against both *current* lenses on every submission.
    if(!xr||clock<this.lastWeather||clock-this.lastWeather>=1/36||
        this.serial!==this.sampleSerial||this.sampleOrigin.distanceToSquared(a)>16||
        reduced!==this.sampleReduced||limited!==this.sampleLimited||bankMask!==this.sampleBankMask){
      this.sampleWeather(clock,windClock,a,limited,reduced,bankMask);
      this.sampleBankMask=bankMask;
      this.sampleOrigin.set(a.x,a.y,a.z);this.sampleSerial=this.serial;this.lastWeather=clock;
      this.sampleReduced=reduced;this.sampleLimited=limited;
    }
    let count=0,effectCount=0;
    const effectLimit=xr?(this.config.xrEffectVolumes??Infinity):Infinity;
    const inView=r=>{
      if(!frusta||!eyes)return true;
      this.bounds.min.set(r.x-r.w,r.y-r.h,r.z-r.d);this.bounds.max.set(r.x+r.w,r.y+r.h,r.z+r.d);
      return frusta[0].intersectsBox(this.bounds)||(eyes===2&&frusta[1].intersectsBox(this.bounds));
    };
    let nearestBank=null;
    if(this.ravenField&&limited)for(const row of this.sorted)
      if(row.kind===0&&(!nearestBank||row.dist<nearestBank.dist)&&inView(row))nearestBank=row;
    for(const r of this.sorted){
      const effect=r.kind>=soot;
      if(effect&&(hideEffects||effectCount>=effectLimit))continue;
      if(nearestBank&&r.kind===0&&r!==nearestBank)continue;
      if(!inView(r))continue;
      g.attributes.originScale.setXYZW(count,r.x,r.y,r.z,r.power);
      g.attributes.extentSeed.setXYZW(count,r.w,r.h,r.d,Math.round(r.kind)+r.seed*.998);g.attributes.bed.array[count]=r.bed;
      if(effect)effectCount++;
      count++;
    }
    g.instanceCount=count;mesh.visible=count>0;mesh.material.uniforms.drift.value=windClock*.085;
    uploadActive(g.attributes.originScale,count);uploadActive(g.attributes.extentSeed,count);uploadActive(g.attributes.bed,count);
  }
  sampleWeather(clock,windClock,a,limited,reduced,bankMask){
    let n=0;
    const write=(x,y,z,w,h,d,power,type,seed,bed=-1e4)=>{
      if(n>=limit||power<.012)return;
      const row=this.rows[n++];row.x=x;row.y=y;row.z=z;row.w=w;row.h=h;row.d=d;
      row.power=power;row.kind=type;row.seed=seed;row.bed=bed;row.dist=(x-a.x)**2+(y-a.y)**2+(z-a.z)**2;
    };
    // Ambient plumes are steady emitters. Different ages along each track keep the source attached to its vent.
    for(const src of this.sources){
      if(src.kind===0&&bankMask!==undefined&&!(bankMask&(1<<src.index)))continue;
      if((a.x-src.x)**2+(a.z-src.z)**2>(limited?490:665)**2)continue;
      const bank=src.kind===0,count=this.compact?(bank?2:3):bank?(limited?3:5):(limited?4:7);
      for(let i=0;i<count;i++){
        const phase=(i/count+src.seed+windClock/(bank?42:13))%1;
        const edge=Math.sin(Math.PI*phase),s=(src.seed+.236*i)%1;
        if(bank){
          const cross=(s-.5)*src.d*.73,stretch=phase*src.w*.53;
          write(src.x+stretch-src.w*.27,src.y+Math.sin(s*12.+phase*5.)*.8,src.z+cross-stretch*.20,
              src.w*(.33+s*.10),src.h*(.66+.48*s),src.d*(.51+.28*s),edge*(limited?.27:.205)*(this.config.cloudDensity??1),0,s);
        }else{
          const age=phase*13,r=src.w*(.52+phase*1.82);
          write(src.x+winds.x*age*(.23+phase*.72),src.y+age*(1.75+.75*phase),
              src.z+winds.z*age*.65+Math.sin(phase*6+s*5)*r*.21,r*1.20,r*.86,r,
              edge*(limited?.57:.425),steam,s);
        }
      }
    }
    for(let j=this.tracks.length-1;j>=0;j--){
      const track=this.tracks[j],age=clock-track.time;
      if(age>=track.lifetime||age<0){this.tracks.splice(j,1);continue;}
      if((a.x-track.x)**2+(a.z-track.z)**2>450**2)continue;
      const count=limited?4:7;
      for(let i=0;i<count;i++){
        // The burst brings its own cloud (reactor-burst). This is what hangs in the air after it: late, wide and thin.
        const t=age-.55-i*.22;if(t<0)continue;
        const life=Math.max(0,1-age/track.lifetime),s=(track.seed+i*.38197)%1;
        const r=track.scale*(2.0+Math.sqrt(t)*3.6)*(.80+.45*s);
        const advect=(reduced?.72:1)*t;
        write(track.x+winds.x*advect*.65+Math.sin(i*2.4+s)*r*.56,
          track.y+(.9+1.48*t)*track.scale+Math.sin(i*1.6)*r*.28,
          track.z+winds.z*advect*.62+Math.cos(i*2.4+s)*r*.54,r*1.20,r*.92,r,
          Math.min(1,t*.72)*life**1.2*(limited?.58:.36),track.wreck?soot:3,s,track.bed);
      }
    }
    this.sorted.length=n;
    for(let i=0;i<n;i++)this.sorted[i]=this.rows[i];
    this.sorted.sort((a,b)=>b.dist-a.dist);
  }
}
