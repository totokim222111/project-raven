// The index buffer and line tests share the same diagonals. Heights are in
// 1/128 world units above -24. The floor inside the bridge stays below water.
// Outcrops that extend into flight space are convex solids in the dock survey.
import * as T from 'three';
import {veilVertex} from '../tide-surface.mjs';
import {skyTone} from '../cloudscape.mjs';

export function iceProfile(data,compact){
  const stride=compact?4:1,dx=2.25*stride,nx=288/stride,nz=352/stride,row=nx+1;
  const values=new Uint16Array(data);
  if(values.length!==row*(nz+1))throw new Error('incomplete moraine');
  const positions=new Float32Array(values.length*3);
  const indices=compact?new Uint16Array(nx*nz*6):new Uint32Array(nx*nz*6);
  let n=0;
  for(let j=0,i=0;j<=nz;j++)for(let k=0;k<=nx;k++,i++){
    const h=values[i]/128-24;
    positions[i*3]=k*dx-324;positions[i*3+1]=h;positions[i*3+2]=j*dx-396;
    if(k===nx||j===nz)continue;
    if(Math.max(values[i],values[i+1],values[i+row],values[i+row+1])<1240)continue;
    indices[n++]=i;indices[n++]=i+row;indices[n++]=i+1;
    indices[n++]=i+row;indices[n++]=i+row+1;indices[n++]=i+1;
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setIndex(new T.BufferAttribute(indices.subarray(0,n),1));
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  function entry(a,b){
    if(Math.max(Math.abs(a.x),Math.abs(b.x))<=66&&Math.max(Math.abs(a.z),Math.abs(b.z))<=148)return Infinity;
    // Clip the time interval against the horizontal grid. Then visit just
    // the cells along the ray, splitting a step at the shared diagonal.
    const x=(a.x+324)/dx,z=(a.z+396)/dx,u=(b.x-a.x)/dx,v=(b.z-a.z)/dx;
    if(!u&&(x<0||x>nx)||!v&&(z<0||z>nz))return Infinity;
    let t=Math.max(0,u?(u>0?-x:nx-x)/u:0,v?(v>0?-z:nz-z)/v:0);
    const end=Math.min(1,u?(u>0?nx-x:-x)/u:1,v?(v>0?nz-z:-z)/v:1);
    if(t>end)return Infinity;
    const h=(a.y+24)*128,dh=(b.y-a.y)*128;
    for(let count=0;count<nx+nz+2;count++){
      const k=Math.max(0,Math.min(nx-1,Math.floor(x+t*u+Math.sign(u)*1e-8)));
      const j=Math.max(0,Math.min(nz-1,Math.floor(z+t*v+Math.sign(v)*1e-8)));
      const i=j*row+k;
      const tx=u?(k+(u>0?1:0)-x)/u:Infinity,tz=v?(j+(v>0?1:0)-z)/v:Infinity;
      const next=Math.min(end,tx,tz);
      const l=values[i],r=values[i+1],d=values[i+row],q=values[i+row+1];
      if(Math.max(l,r,d,q)>=Math.max(1240,Math.min(h+t*dh,h+next*dh))){
        const ox=x-k,oz=z-j;
        function gap(at){
          const ax=ox+u*at,az=oz+v*at;
          const level=ax+az<=1?l+ax*(r-l)+az*(d-l):q+(1-ax)*(d-q)+(1-az)*(r-q);
          return h+at*dh-level;
        }
        let left=t,gl=gap(left);
        if(gl<=0)return t;
        const mid=(1-ox-oz)/(u+v);
        if(mid>t&&mid<next){
          const gm=gap(mid);
          if(gm<=0)return left+(mid-left)*gl/(gl-gm);
          gl=gm;left=mid;
        }
        const gr=gap(next);
        if(gr<=0)return left+(next-left)*gl/(gl-gr);
      }
      if(next>=end)return Infinity;
      t=next;
    }
    return Infinity;
  }
  return {geometry,entry};
}

// Cold shale and wind-packed snow. The outer ranges use baked high-frequency
// normals & visibility in world xz. On the traversable rock shelves the actual
// faceted normals instead carry the strata all the way under a pilot's feet.
const vertex=/*glsl*/`
varying vec3 pointW,normalW;
`+veilVertex+/*glsl*/`
void main(){
  pointW=position;normalW=normal;
  #ifdef VEIL_VERTEX
    vec3 ray=normalize(position-cameraPosition);veilSky=ray.y>.0?skyOver(ray,4.5):air;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}
`;
const fragment=/*glsl*/`
varying vec3 pointW,normalW;
uniform vec3 skyLight,air,sunDir,waterLight;
uniform float fog,flash,loaded;
#ifdef VEIL_VERTEX
varying vec3 veilSky;
#elif defined(CLOUDSCAPE)
float sat(float x){return clamp(x,.0,1.);}
float power(float x,float e){return pow(max(.0,x),e);}
float pow9(float x){float w=max(.0,x);float w2=w*w,w4=w2*w2;return w4*w4*w;}
`+skyTone+/*glsl*/`
#endif
uniform sampler2D field,stone,roughIce,iceChart;
void main(){
  vec3 p=pointW,n=normalize(normalW);
  vec3 v=p-cameraPosition;
  float d=length(v);v/=max(d,.001);
  float light=.31+.6*max(0.,dot(n,sunDir));
  #ifdef OUTER_RANGE
    vec2 st=(p.xz/vec2(648.,792.)+.5);
    vec3 h=texture2D(iceChart,st).rgb;
    vec2 slope=h.rg*2.-1.;
    vec3 face=vec3(slope.x,sqrt(max(.008,1.-dot(slope,slope))),slope.y);
    n=normalize(mix(n,face,.84));light=h.b;
  #endif
  // Project the sediment along its strike, with a secondary chipped scale.
  // Keep the same ice boundary on the ceilings, buttresses and moraine.
  vec3 w=n*n;w*=w;w/=max(.0001,w.x+w.y+w.z);
  vec3 q=vec3(p.x,p.y+p.z*.142+p.x*.083,p.z)*vec3(.031,.051,.031);
  vec2 sx=q.zy,sz=q.xy+vec2(.104,.177),sy=q.xz;
  vec3 slab,grain;
  #ifdef REDUCED
    vec2 faceUV=abs(n.x)>.661?sx:sz;
    slab=texture2D(stone,mix(faceUV,sy,smoothstep(.6,.95,n.y))).rgb;
    grain=texture2D(stone,p.xz*.038+vec2(p.y*.053)).rgb;
  #else
    slab=w.x*texture2D(stone,sx).rgb+w.z*texture2D(stone,sz).rgb+w.y*texture2D(stone,sy).rgb;
    grain=texture2D(stone,vec2(q.x*.87+q.z*.72,q.y+.34*q.x)*3.54).rgb;
    vec3 a=texture2D(roughIce,sx).rgb-.5,b=texture2D(roughIce,sz).rgb-.5;
    vec3 c=texture2D(roughIce,sy).rgb-.5;
    vec3 bump=w.x*vec3(0.,a.g,a.r)+w.z*vec3(b.r,b.g,0.)+w.y*vec3(c.r,0.,c.g);
    light*=clamp(1.+.76*dot(bump,sunDir),.47,1.64);
    n=normalize(n+bump*.52);
    grain.g+=dot(vec3(a.b,b.b,c.b),w.xzy)*.48;
  #endif
  slab=mix(vec3(.49),slab,loaded);grain=mix(vec3(.5),grain,loaded);
  vec2 front=texture2D(field,(p.xz+vec2(p.y*.84))*.0071).rg;
  float exposure=smoothstep(9.,157.,p.y+24.*(front.r-.5));
  float thickness=n.y+.45*(slab.g-.48)+.32*(grain.g-.51)-.41*(slab.b-.5)+.27*(front.y-.5);
  float snow=smoothstep(.583,.831,thickness+exposure*.399);
  float vein=.5+.5*sin(q.y*37.6+6.1*slab.b+front.x*11.41);
  float fissure=.241+.72*slab.r+.48*slab.b+.493*grain.r+.21*(vein-.5);
  vec3 shale=mix(vec3(.052,.062,.076),vec3(.226,.203,.171),.44*front.x+.31*slab.b);
  shale*=fissure*fissure*(.72+.58*slab.r)*smoothstep(-20.,-.7,p.y);
  vec3 firn=vec3(.58,.701,.82)*(.53+.43*grain.g+.38*slab.g);
  vec3 color=mix(shale,firn,snow);
  vec3 scatter=mix(vec3(.379,.522,.75),vec3(1.327,1.181,1.102),smoothstep(.28,.89,light));
  color*=light*(.6+.51*clamp(n.y,.0,1.))*scatter+vec3(.031,.056,.089)+flash*.19;
  color+=vec3(.19,.319,.47)*(.026+.15*snow)*pow(max(0.,1.+dot(v,n)),3.);
  float local=exp(-max(p.y+1.,0.)*.029);
  float extinction=max(.0,d-22.)*fog*(.435+local*.652);
  float airglow=pow(max(0.,dot(v,sunDir)),11.);
  // The far walls fade into the sky that stands behind them, not into one grey for the whole valley.
  vec3 fogColor=air*(.838+local*.308)+mix(vec3(.478,.414,.319),waterLight*.72,.6)*airglow;
  #ifdef CLOUDSCAPE
    if(v.y>.015){
      float low=exp(-v.y*6.5);
      #ifdef VEIL_VERTEX
        fogColor=mix(veilSky,fogColor,low);
      #else
        fogColor=mix(skyOver(v,4.5),fogColor,low);
      #endif
    }
  #endif
  color=mix(fogColor,color,exp(-extinction));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}
`;

const resource=file=>new URL('../../../assets/flight/tide/'+file,import.meta.url).href;
export const steps=[
  [-64.5,84,10,12.9], [65,-60,13,10.3],[-64,-12,7.1,10], [65.7,132,9.24,12.4],
  [-64,132,3.56,10.2], [66,-108,5.6,13.3],[-65,-60,2.47,10.4],[65,84,3.91,8.78]
];
// Rock the glacier left standing: split columns of unequal height leaning on one core. The same pieces on both tiers,
// because each of them is also a solid.
function crag(b,x,z,top,rng){
  b.tube(x,(top-19)*.5,z,10.4,top+19,0x888888,7,0,2.7);
  for(let i=0;i<9;i++){
    const a=(i+rng()*.8)*Math.PI*2/9,reach=i%3?5.3+rng()*2.6:2.5+rng()*1.4;
    const y=i%3?top*(.12+.66*rng())-2.4:top+1.3+rng()*4.7,foot=i%3?5.1+rng()*2.7:4.4+rng()*1.5;
    b.tube(x+Math.cos(a)*reach,(y-19)*.5,z+Math.sin(a)*reach,foot,y+19,0x888888,5+(i*2+i%2)%3,0,foot*(.10+.19*rng()));
  }
}
function ledges(b,low,rng){
  for(const [x,z,top,w] of steps){
    const side=Math.sign(x);
    b.tube(x,(top-19)*.5,z,w+5,top+19,0x888888,7,0,w*.728);
    // Long columns above the talus. The short, flat broken ends are
    // deliberately large enough for a perch on both profiles.
    for(let i=0;i<11;i++){
      const a=rng()*1.35-.675;
      const X=x+side*(2.61+rng()*10.12),Z=z+(i-5)*3.38;
      const y=top+((i%4)?-6:4)+rng()*7.5;
      const radius=2.6+rng()*2.54;
      b.tube(X,(y-17)*.5,Z,radius+2.83,y+17,0x888888,5,0,radius*.87);
      const u=y*.52-rng()*7;
      b.box(X+side*.3,u,Z,5.4,12.75,5.55,0x888888,0,a,side*1.43,.6);
    }
  }
  for(const s of [-1,1])for(let i=0;i<5;i++){
    const x=s*(21+11.4*i),z=(i%2?1:-1)*(151.+rng()*4.6);
    const top=2+rng()*13;
    crag(b,x,z,top,rng);
  }
  // Stranded drift ice at the foot of the bridge. Same chunks on both
  // tiers where a foot or a round can reach.
  for(const s of [-1,1])for(let i=0;i<12;i++){
    const x=s*(46.1+rng()*11.2),z=-137+i*24;
    const size=2.01+rng()*3.4;
    b.tube(x,-13.44,z,size+.62,3.51+rng()*1.21,0xefffff,5+i%3,0,size);
    // A second floe rides up on the first.
    const a=rng()*6.28,X=Math.cos(a)*size,Z=Math.sin(a)*size;
    b.beam(x+X*1.5,-13.1,z+Z*1.5,x-X*.25,-10.7,z-Z*.25,size*1.35,0xefffff,0,.94);
  }
}

export function cirque(root,env,plan,plates,low,rng){
  const uniforms={...env.uniforms,loaded:{value:0},iceChart:{value:null},stone:{value:null},roughIce:{value:null}};
  const defines={...(low?{REDUCED:1}:{}),...(env.uniforms.clouds?{CLOUDSCAPE:1,...(low?{VEIL_VERTEX:1}:{})}:{})};
  const mat=new T.ShaderMaterial({uniforms,defines,vertexShader:vertex,fragmentShader:fragment});
  ledges(plates,low,rng);plates.mesh(root,mat,'moraine');
  const data=root.userData,prior=data.prepareEquipment,resources=[];
  let job,retired=false,profile=null;
  async function prepare(short,renderer){
    const economy=short||low||renderer.xr?.isPresenting;
    const suffix=economy?'-m':'';
    const loader=new T.TextureLoader();
    async function image(file){
      const tex=await loader.loadAsync(resource(file+'.webp'));
      if(retired){tex.dispose();return null;}
      resources.push(tex);tex.name=file;tex.flipY=false;
      if(!file.startsWith('basin'))tex.wrapT=tex.wrapS=T.RepeatWrapping;
      tex.anisotropy=economy?1:2;
      return tex;
    }
    const [file,chart,stone,detail]=await Promise.all([
      fetch(resource('basin'+suffix+'.bin')).then(response=>{
        if(!response.ok)throw new Error('glacier '+response.status);
        return response.arrayBuffer();
      }),image('basin'+suffix),image('fault'+suffix),economy?null:image('fault-n')
    ]);
    if(retired)return;
    profile=iceProfile(file,economy);
    plan.ranges[low?1:0]=profile;
    uniforms.iceChart.value=chart;uniforms.stone.value=stone;
    uniforms.roughIce.value=detail??stone;uniforms.loaded.value=1;
    const options={...defines,OUTER_RANGE:1};
    if(economy){options.REDUCED=1;if(options.CLOUDSCAPE)options.VEIL_VERTEX=1;}
    const mountain=new T.Mesh(profile.geometry,new T.ShaderMaterial({
      uniforms,defines:options,vertexShader:vertex,fragmentShader:fragment
    }));
    mountain.name='cirque / ascending lines';root.add(mountain);
  }
  data.prepareEquipment=async (compact,renderer)=>{
    if(retired)return;
    job??=prepare(compact,renderer).catch(err=>{job=null;console.warn('Branch / ice survey unavailable',err);});
    await Promise.all([prior?.(compact,renderer),job]);
  };
  data.retireLandscape=()=>{
    retired=true;
    if(plan.ranges[low?1:0]===profile)plan.ranges[low?1:0]=null;
    for(const tex of resources)tex.dispose();
  };
}
