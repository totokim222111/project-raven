// S20-A chapter 20 field: the bandwidth desert basin at crimson dusk (원안 2.2 / S20-BC key art and terrain sheet).
// Dunes with wind ripples and shade on the height field the pilot stands on, the ring of red sandstone mesa cliffs round
// the basin, three isolated layered mesas, three burrow holes with broken crust rims and sand sliding in, glowing fibre
// cables running through the sand between surfacing relay pylons, the dopamine vortex swirling into the centre, the rail
// mounts on their rock shelves, the joint supply pad, and C-03 (worm-kit.mjs, one skinned mesh) diving through it all.
// S2 rules: seams and fake bevels, material-specific gloss (sand, sandstone, steel, glass), wear. Dynamic lights 0, no
// post effect, no new HUD element. Red is danger only: the strike rings, the vortex burst warning; the barrier is the
// scroll pink, Gpi's beam white-cyan, Grok's footholds orange, the mounts cyan.
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {prepareLunaKit} from './luna-kit.mjs';
import {buildWorm,poseWorm} from './worm-kit.mjs';
import {basin,blocks,cables,dune,groundHeight,holes,limits,mesas,mounts,relays,rocks,socketWorld,supply,vortex,worm} from './worm-layout.mjs';
import {barrierOf,coreLeft,gpiId,grokId,wormId,wormRules,windowOpen} from './worm-combat.mjs';

const R=wormRules;
const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
const keyDir=new T.Vector3(-.78,.22,-.58).normalize();
const KEY=`vec3(${keyDir.x.toFixed(4)},${keyDir.y.toFixed(4)},${keyDir.z.toFixed(4)})`;
const glsl=`
float tHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float tNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(tHash(i),tHash(i+vec2(1,0)),f.x),mix(tHash(i+vec2(0,1)),tHash(i+vec2(1,1)),f.x),f.y);}
float tFbm(vec2 p){return tNoise(p)*.55+tNoise(p*2.13+7.)*.3+tNoise(p*4.7+3.)*.15;}
float tEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
float segDist(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
vec3 tSky(vec3 r){float up=clamp(r.y,-1.,1.);vec3 c=mix(vec3(.92,.52,.36),vec3(.36,.18,.30),smoothstep(.0,.6,up));
  if(up<0.)c=mix(vec3(.92,.52,.36),vec3(.55,.30,.22),clamp(-up*2.,0.,1.));return c;}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-worm-'+tag;
  return material;
}
// The cable runs as shader constants (12 segments) and the holes for the ground paint.
const cableGlsl=cables.map(([ax,az,bx,bz])=>`dd=min(dd,segDist(p,vec2(${f1(ax)},${f1(az)}),vec2(${f1(bx)},${f1(bz)})));`).join('');
const holeGlsl=holes.map(h=>`vec2(${f1(h.x)},${f1(h.z)})`).join(',');
// aKind: 0 sand (dunes, ripples, shade, cables, the vortex, hole pits), 1 sandstone (mesas, cliffs, crust), 2 steel
// (relays, mounts), 3 dark rock (boulders, rubble), 4 pad concrete, 5 self-lit trim. The red channel carries a per-object
// tone (kind 5: the light colour).
function surfaceMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.04});
  m.onBeforeCompile=shader=>{
    shader.uniforms.tClock=state.clock;shader.uniforms.tVortex=state.vortex;shader.uniforms.tBurst=state.burst;
    shader.vertexShader='attribute float aKind;varying float tKind;varying vec3 tWorld,tN;varying vec2 tUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntKind=aKind;tUv=uv;')
      .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 tW=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        tW=instanceMatrix*tW;
        #endif
        tWorld=(modelMatrix*tW).xyz;
        mat3 tM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
        tM=tM*mat3(instanceMatrix);
        #endif
        tN=normalize(tM*objectNormal);`);
    shader.fragmentShader='uniform float tClock,tVortex,tBurst;varying float tKind;varying vec3 tWorld,tN;varying vec2 tUv;\nvec3 tGlow;float tRough,tMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=tWorld,n=normalize(tN),an=abs(n);float kind=floor(tKind+.5),tone=diffuseColor.r;
      vec3 v=normalize(w-cameraPosition);float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec2 side=an.x>an.z?w.zy:w.xy;vec2 q=min(tUv,1.-tUv);float bevel=1.-smoothstep(.004,.02,min(q.x,q.y));
      float cap=smoothstep(.62,.9,n.y);vec3 dustc=vec3(.80,.48,.27)*(.92+.1*tNoise(w.xz*.3));
      vec3 c=diffuseColor.rgb;tGlow=vec3(0.);tRough=.85;tMetal=.04;
      if(kind<.5){
        float far=smoothstep(150.,900.,length(w-cameraPosition));
        vec2 wind=vec2(.88,.47);float along=dot(w.xz,wind),across=dot(w.xz,vec2(-wind.y,wind.x));
        // Wind ripples: fine crests across the wind, bent by the dune flow; lit and shaded with the key light.
        float rip=sin(along*1.9+tNoise(w.xz*.05)*7.+tNoise(w.xz*.21)*1.6);
        vec3 rn=normalize(n+vec3(wind.x,0.,wind.y)*rip*.18*(1.-far));
        float lit=clamp(dot(rn,${KEY})*1.6+.25,0.,1.3);
        float hue=tFbm(w.xz*.004+3.);
        vec3 base=mix(vec3(.80,.44,.22),vec3(.92,.62,.34),hue);base=mix(base,vec3(.62,.26,.16),smoothstep(.62,.85,tFbm(w.xz*.012+9.))*.6);
        // Lee sides of the crests go deep terracotta (the dune shade), crests catch the last light.
        c=base*(.52+.62*lit);c=mix(c,vec3(.36,.15,.12),smoothstep(.5,.0,lit)*.45);
        c+=vec3(.20,.10,.04)*smoothstep(.95,1.25,lit);
        float pebble=step(.86,tHash(floor(w.xz*1.7)))*(1.-far);c*=1.-pebble*.18;
        // Darker hard pan between the dunes, wind streaks behind the rocks.
        float pan=smoothstep(.62,.8,tFbm(w.xz*.02+1.7))*(1.-smoothstep(1.,4.,w.y));c=mix(c,vec3(.52,.27,.18)*(.85+.3*lit),pan*.5);
        float streak=smoothstep(.6,.9,tNoise(vec2(along*.01,across*.3)))*(1.-far*.6);c=mix(c,c*1.12+vec3(.04,.02,0.),streak*.4);
        // Buried fibre cables: a thin hot line with a soft halo, pulses running along them.
        vec2 p=w.xz;float dd=1e4;${cableGlsl}
        float wire=1.-smoothstep(.35,1.1,dd),halo=1.-smoothstep(1.,7.,dd);
        float pulse=.6+.4*sin(tClock*3.+(p.x+p.y)*.05);
        c=mix(c,vec3(.9,.45,.65),halo*.18);tGlow+=vec3(1.,.36,.66)*wire*pulse*1.1+vec3(1.,.74,.3)*halo*.08*pulse;
        // The dopamine vortex: a pink-yellow spiral sucked into the centre, brighter as it charges.
        float vr=length(p-vec2(${f1(vortex.x)},${f1(vortex.z)}));
        if(vr<${f1(vortex.r*1.35)}){float ang=atan(p.y,p.x);float sw=sin(ang*3.+log(vr+1.)*7.-tClock*(1.4+tVortex*3.));
          float band=smoothstep(.2,.95,sw)*smoothstep(${f1(vortex.r*1.35)},18.,vr);
          vec3 vc=mix(vec3(1.,.3,.62),vec3(1.,.82,.3),smoothstep(60.,6.,vr));
          c=mix(c,c*.55,band*.5);tGlow+=vc*band*(.25+.9*tVortex)+vc*smoothstep(26.,0.,vr)*(.5+tVortex*1.5)+vec3(1.,.9,.7)*tBurst*smoothstep(${f1(R.vortex.radius)},0.,vr)*.6;}
        // Burrow pits: dark sand falling into the hole, crushed rims.
        vec2 hs[3]=vec2[3](${holeGlsl});
        for(int i=0;i<3;i++){float hd=length(p-hs[i]);c=mix(c,vec3(.16,.08,.06),smoothstep(36.,14.,hd));
          float fall=smoothstep(.55,.9,tNoise(vec2(atan(p.y-hs[i].y,p.x-hs[i].x)*12.,hd*.4-tClock*.8)))*smoothstep(40.,30.,hd)*smoothstep(10.,22.,hd);c=mix(c,vec3(.86,.56,.34),fall*.5);}
        tRough=.9-.15*streak;tMetal=0.;c+=tSky(reflect(v,n))*.04*fres;
      }else if(kind<1.5){
        // Red sandstone: horizontal strata (tone shifts the bands), wind-cut grooves, a desert varnish streak down the
        // faces, a dust cap on the top.
        float strata=w.y*.21+tNoise(vec2(side.x*.02,w.y*.05))*2.4+tone*4.;
        float band=fract(strata);c=mix(vec3(.55,.20,.12),vec3(.78,.40,.22),smoothstep(.1,.9,band));
        c=mix(c,vec3(.42,.15,.10),smoothstep(.55,.6,band)*.6);
        float groove=1.-smoothstep(.0,.1,abs(tNoise(vec2(side.x*.12,w.y*.6))-.5));c*=1.-groove*.18;
        float varnish=smoothstep(.55,.9,tNoise(vec2(side.x*.08,w.y*.006)))*(1.-cap);c=mix(c,vec3(.24,.10,.08),varnish*.45);
        c+=bevel*vec3(.08,.05,.03);c=mix(c,dustc,cap*.85);tRough=.88;
      }else if(kind<2.5){
        float seam=1.-smoothstep(.0,.05,min(tEdge(side.x,1.8),tEdge(side.y,1.4)));
        c=vec3(.30,.27,.27)*(1.-.3*seam)*(.85+.3*tNoise(side*2.3));c+=bevel*vec3(.25);
        c=mix(c,vec3(.72,.46,.30),smoothstep(.55,.85,tNoise(side*.8+tone*4.))*.35);
        c=mix(c,dustc,cap*.7);c+=tSky(reflect(v,n))*.1*fres;tRough=mix(.42,.9,cap);tMetal=mix(.6,0.,cap);
      }else if(kind<3.5){
        float rock=smoothstep(.38,.6,tFbm(w.xz*.09+w.y*.07+tone*3.));c=mix(vec3(.45,.20,.13),vec3(.20,.10,.08),rock);
        c=mix(c,dustc,cap*.8);tRough=.82;
      }else if(kind>4.5){
        // Self-lit trim (the mount coils and rails, the foothold rims): the vertex colour is the light.
        tGlow=diffuseColor.rgb*(1.15+.2*sin(tClock*4.+w.y));c=diffuseColor.rgb*.25;tRough=.4;tMetal=0.;
      }else{
        float joint=1.-smoothstep(.0,.06,min(tEdge(w.x,4.),tEdge(w.z,4.)));
        c=vec3(.56,.48,.42)*(1.-.3*joint)*(.88+.2*tNoise(w.xz*.4));c=mix(c,dustc,.35);tRough=.75;
      }
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=tGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(tRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(tMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'worm-surface-s2';
  return eyeClip(m,'surface');
}
const emitterMaterial=()=>eyeClip(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'emit');
const glowMaterial=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
function batch(group,name,materials,build){
  const layers={solid:[],emit:[]};
  const put=(source,layer,tint,kind,x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{
    const g=source.index?source.toNonIndexed():source;if(g!==source)source.dispose();
    const n=g.attributes.position.count,c=new Float32Array(n*3),k=new Float32Array(n),col=new T.Color(tint);
    for(let i=0;i<n;i++){col.toArray(c,i*3);k[i]=kind;}
    g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
    if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
    identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(sx,sy,sz);identity.updateMatrix();
    g.applyMatrix4(identity.matrix);layers[layer].push(g);
  };
  const box=(x,y,z,w,h,d,tint,kind=1,layer='solid',ry=0,rx=0,rz=0)=>put(new T.BoxGeometry(w,h,d),layer,tint,kind,x,y,z,rx,ry,rz);
  const geometry=(g,tint,kind=1,layer='solid',x=0,y=0,z=0,rx=0,ry=0,rz=0)=>put(g,layer,tint,kind,x,y,z,rx,ry,rz);
  build({box,geometry,put});
  const node=new T.Group();node.name=name;group.add(node);
  for(const [layer,list] of Object.entries(layers)){
    if(!list.length)continue;
    const mesh=new T.Mesh(mergeGeometries(list),materials[layer]);mesh.name=name+(layer==='solid'?'':'-emissive');
    node.add(mesh);for(const g of list)g.dispose();
  }
  return node;
}
function instanced(name,geometry,material,rows,kind,tint=.5){
  const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
  const n=g.attributes.position.count;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(tint),3));
  g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(kind),1));
  const mesh=new T.InstancedMesh(g,material,rows.length);mesh.name=name;
  rows.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  return mesh;
}
const matrixOf=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(sx,sy,sz);identity.updateMatrix();return identity.matrix.clone();};
const boxOf=(b,tint,kind)=>[b.x,((b.bottom??0)+b.h)/2,b.z,b.w,b.h-(b.bottom??0),b.d,tint,kind];
// The ground: the dune height field on a 16 m grid over the flight box, a flat apron outside it.
function ground(material){
  const size=limits.x*2+80,seg=Math.ceil(size/16);
  const g=new T.PlaneGeometry(size,size,seg,seg).rotateX(-Math.PI/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,groundHeight(p.getX(i),p.getZ(i)));
  g.computeVertexNormals();
  const n=p.count;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.5),3));g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(0),1));
  const apron=new T.RingGeometry(size*.5*1.4,3400,48,1).rotateX(-Math.PI/2);
  const a=apron.toNonIndexed(),an=a.attributes.position.count;
  a.setAttribute('color',new T.BufferAttribute(new Float32Array(an*3).fill(.5),3));a.setAttribute('aKind',new T.BufferAttribute(new Float32Array(an).fill(0),1));
  a.setAttribute('uv',new T.BufferAttribute(new Float32Array(an*2),2));
  const mesh=new T.Mesh(g,material);mesh.name='worm-ground';
  const outer=new T.Mesh(a,material);outer.name='worm-ground-apron';
  const square=new T.PlaneGeometry(size*1.4,size*1.4,1,1).rotateX(-Math.PI/2).toNonIndexed();
  // The corner fill between the grid and the apron ring (flat).
  const cn=square.attributes.position.count;square.setAttribute('color',new T.BufferAttribute(new Float32Array(cn*3).fill(.5),3));
  square.setAttribute('aKind',new T.BufferAttribute(new Float32Array(cn).fill(0),1));square.translate(0,-.15,0);
  const fill=new T.Mesh(square,material);fill.name='worm-ground-fill';
  return [mesh,outer,fill];
}
// Layered sandstone mesas: stacked near-vertical drums (one jittered unit drum, instanced: one draw call for every tier;
// the collider of each tier is its own drum), stepping in toward the top, with rubble round the foot.
function mesaDrum(seed){
  // 20 sides, 1 % jitter, 1 % taper: the drum's collider (a cylinder on its bounds) stays on its faces.
  const g=new T.CylinderGeometry(.99,1,1,20,3,false).translate(0,.5,0);
  const p=g.attributes.position,map=new Map();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),key=Math.round(Math.atan2(z,x)*100);
    let k=map.get(key);if(k==null){k=1+(hash(seed*13+key*.37)-.5)*.02;map.set(key,k);}
    p.setX(i,x*k);p.setZ(i,z*k);
  }
  g.computeVertexNormals();
  return g;
}
// The rim buttresses (no collider, beyond the box): a craggy 9-sided butte, radius and height broken per vertex, so the
// ring never reads as a row of drums.
function rimDrum(seed){
  const g=new T.CylinderGeometry(.82,1,1,9,4,false).translate(0,.5,0);
  const p=g.attributes.position,map=new Map();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.round(Math.atan2(z,x)*100),key=a+'/'+Math.round(y*8);
    let k=map.get(key);if(k==null){k=[1+(hash(seed*17+a*.31+y*5.3)-.5)*.42,(hash(seed*5+a*.7+y*9.1)-.5)*.05];map.set(key,k);}
    const top=y>.99?1+(hash(seed+a*.13)-.5)*.06:1;
    p.setXYZ(i,x*k[0],y>.99?y*top:y+k[1]*(y>0&&y<.99?1:0),z*k[0]);
  }
  g.computeVertexNormals();
  return g;
}
function rimTiers(list){
  const rows=[];
  for(const m of list){
    const tiers=2+Math.floor(hash(m.seed*9)*2),tierH=m.h/tiers;let r=m.r,y=0;
    for(let t=0;t<tiers;t++){
      const sx=r*(.7+hash(m.seed*3+t)*.6),sz=r*(.7+hash(m.seed*7+t)*.6),h=tierH*(.75+hash(m.seed*11+t)*.5);
      rows.push(matrixOf(m.x+(hash(m.seed+t*2)-.5)*r*.3,y,m.z+(hash(m.seed+t*3)-.5)*r*.3,sx,h,sz,(hash(m.seed+t*5)-.5)*.06,hash(m.seed*31+t+9)*6,(hash(m.seed+t*7)-.5)*.06));
      y+=h*.92;r*=.62+hash(m.seed*13+t)*.2;
    }
  }
  return rows;
}
function mesaTiers(list,tierCount){
  const rows=[],tones=[];
  for(const m of list){
    const tiers=tierCount(m),tierH=m.h/tiers;let r=m.r,y=0;
    for(let t=0;t<tiers;t++){
      const ox=(hash(m.seed*31+t+3)-.5)*4,oz=(hash(m.seed*31+t+5)-.5)*4;
      rows.push(matrixOf(m.x+ox,y,m.z+oz,r,tierH,r,0,hash(m.seed*31+t+9)*3,0));tones.push(.2+t*.25);
      y+=tierH;r*=.84-.04*t;
    }
  }
  return {rows,tones};
}
function mesaRubble(list){
  const rows=[];
  for(const m of list)for(let k=0;k<9;k++){const a=k/9*Math.PI*2+hash(m.seed+k)*.4,rr=m.r*1.06+hash(m.seed*3+k)*6,s=4+hash(m.seed*7+k)*6;
    const x=m.x+Math.sin(a)*rr,z=m.z-Math.cos(a)*rr;rows.push(matrixOf(x,groundHeight(x,z)+s*.25,z,s*1.4,s,s*1.1,0,hash(k+m.seed)*3,0));}
  return rows;
}
// The crimson dusk sky: a low sun in the west, banded cloud, the far mesa ring silhouettes and a haze over the rim.
const SKY_R=2380;
function skyDome(state){
  const m=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms:{clock:state.clock},
    vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock;varying vec3 vD;${glsl}
      void main(){
        vec3 d=normalize(vD);float up=d.y;
        vec3 c=mix(vec3(.96,.50,.30),vec3(.42,.16,.30),smoothstep(-.02,.35,up));c=mix(c,vec3(.14,.08,.20),smoothstep(.3,.9,up));
        float s=max(dot(d,${KEY}),0.);c+=vec3(1.,.62,.32)*pow(s,6.)*.6+vec3(1.,.86,.62)*smoothstep(.9985,.9995,s);
        if(up>-.03){vec2 q=d.xz/(d.y+.16)*1.3;
          float deck=tFbm(q*.35+vec2(clock*.004,clock*.0015)),lump=tNoise(q*1.4+3.+clock*.006);
          float cl=smoothstep(.5,.8,deck*.7+lump*.3)*smoothstep(.03,.4,up);
          vec3 lit=mix(vec3(.55,.20,.30),vec3(1.,.55,.35),pow(s,2.));c=mix(c,lit,cl*.55);}
        float az=atan(d.x,d.z);vec2 ring=vec2(sin(az),cos(az));
        for(int k=0;k<2;k++){float fk=float(k);
          float rr=0.,a=.55;vec2 p=ring*(2.6+fk*1.9)+vec2(fk*5.3,1.1);for(int i=0;i<4;i++){float v=1.-abs(tNoise(p)*2.-1.);rr+=v*v*a;p=p*2.03+vec2(5.3,1.7);a*=.5;}
          float top=(.045-fk*.015)+(.07-fk*.02)*step(.45,rr)*rr;
          if(up<top&&up>-.06){vec3 mc=mix(vec3(.42,.16,.14),vec3(.70,.34,.24),fk*.6+.3*s);mc=mix(mc,c,.35+fk*.25);
            c=mix(c,mc,1.-smoothstep(top-.002,top+.002,up));}}
        float haze=1.-smoothstep(-.02,.12,up);c=mix(c,vec3(.98,.62,.42),haze*.45);
        if(up<-.02)c=mix(c,vec3(.62,.32,.22),smoothstep(-.02,-.25,up));
        gl_FragColor=vec4(c,1.);
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(SKY_R,48,24),m);mesh.name='worm-sky-dome';mesh.renderOrder=-30;mesh.frustumCulled=false;
  return mesh;
}
// Sand motes near the eye and blowing veils farther out (the effect alpha rule: at most 0.3 within 8 m).
function sandLayer(state,name,{count,size,box,near,far,alpha,speed,fall=0}){
  const pos=new Float32Array(count*3),seed=new Float32Array(count);
  for(let i=0;i<count;i++){pos[i*3]=hash(i+count)*box[0]-box[0]/2;pos[i*3+1]=hash(i*1.7+count)*box[1]-box[1]*.3;pos[i*3+2]=hash(i*2.9+count)*box[0]-box[0]/2;seed[i]=hash(i*4.1+count);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('seed',new T.BufferAttribute(seed,1));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{clock:state.clock,storm:state.storm,origin:{value:new T.Vector3()},
    scale:{value:size},boxSize:{value:new T.Vector3(box[0],box[1],box[0])}},
    vertexShader:`attribute float seed;uniform float clock,scale,storm;uniform vec3 origin,boxSize;varying float vA;
      void main(){vec3 p=position;float t=clock*(.6+seed*.5)*(1.+storm);
        p.x+=t*${f1(speed*.88)};p.z+=t*${f1(speed*.47)};p.y-=t*${f1(fall)};p.y+=sin(t*1.1+seed*6.)*1.5;
        vec3 lo=boxSize*vec3(.5,.3,.5);p=mod(p-origin+lo,boxSize)+origin-lo;
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float d=-mv.z;
        vA=(smoothstep(2.,8.,d)*.3+.7*smoothstep(8.,16.,d))*smoothstep(${f1(near)},${f1(near+6)},d)*(1.-smoothstep(${f1(far*.75)},${f1(far)},d))*(.35+.65*seed)*${f1(alpha)}*(1.+storm*.8);
        gl_PointSize=clamp(scale*(.5+seed*.8)/max(d,1.),1.,48.);
        if(vA<.002)gl_Position=vec4(0.,0.,2.,1.);}`,
    fragmentShader:`varying float vA;void main(){vec2 c=gl_PointCoord-.5;float r=dot(c,c);if(r>.25)discard;
      gl_FragColor=vec4(vec3(.98,.74,.52),min(1.,vA)*(1.-r*4.));}`});
  const pts=new T.Points(g,m);pts.name=name;pts.frustumCulled=false;return pts;
}
function lines(name,count,material){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
const up=new T.Vector3(0,1,0),dir=new T.Vector3(),tint=new T.Color();
function link(mesh,a,b,width,color,strength=1){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  dir.set(b.x-a.x,b.y-a.y,b.z-a.z);const len=dir.length();if(len<.01)return;
  identity.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);identity.quaternion.setFromUnitVectors(up,dir.normalize());
  identity.scale.set(width,len,width);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
function rings(name,count,opacity){
  const mesh=new T.InstancedMesh(new T.RingGeometry(.9,1,96).rotateX(-Math.PI/2),glowMaterial(0xffffff,opacity),count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3).fill(1),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function ringAt(mesh,x,y,z,r,color=0xffffff,strength=1,rx=0,ry=0){
  if(mesh.count>=mesh.instanceMatrix.count||r<=.05)return;
  identity.position.set(x,y,z);identity.rotation.set(rx,ry,0);identity.scale.set(r,1,r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
// Dust cards (the worm entering and leaving the sand, bursts): soft billboards, at most 0.3 alpha within 8 m of the eye.
function dustCards(name,count){
  const size=64,px=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.hypot(x-size/2+.5,y-size/2+.5)/(size/2),n=hash(x*7.1+y*3.3)*.25,a=Math.max(0,1-r)**1.6*(.8+n),i=(y*size+x)*4;
    px[i]=255;px[i+1]=220;px[i+2]=190;px[i+3]=Math.round(Math.min(1,a)*255);}
  const map=new T.DataTexture(px,size,size,T.RGBAFormat);map.needsUpdate=true;
  const g=new T.PlaneGeometry(1,1);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{map:{value:map}},
    vertexShader:`attribute vec4 instanceColor4;varying vec2 vUv;varying float vA;varying vec3 vC;
      void main(){vUv=uv;vec4 c=instanceMatrix*vec4(0.,0.,0.,1.);vec4 mv=modelViewMatrix*c;float s=length(instanceMatrix[0].xyz);
        mv.xy+=position.xy*s;gl_Position=projectionMatrix*mv;float d=-mv.z;
        float nearCap=d<8.?.3*smoothstep(1.,8.,d):mix(.3,1.,smoothstep(8.,24.,d));
        vA=instanceColor4.a*nearCap;vC=instanceColor4.rgb;}`,
    fragmentShader:`uniform sampler2D map;varying vec2 vUv;varying float vA;varying vec3 vC;void main(){vec4 t=texture2D(map,vUv);float a=t.a*vA;if(a<.004)discard;gl_FragColor=vec4(vC*t.rgb,a);}`});
  const mesh=new T.InstancedMesh(g,m,count);mesh.name=name;mesh.count=0;mesh.frustumCulled=false;
  mesh.geometry.setAttribute('instanceColor4',new T.InstancedBufferAttribute(new Float32Array(count*4),4));
  return mesh;
}
function cardAt(mesh,x,y,z,size,r,g,b,a){
  if(mesh.count>=mesh.instanceMatrix.count||a<=.003)return;
  identity.position.set(x,y,z);identity.rotation.set(0,0,0);identity.scale.set(size,size,size);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.geometry.attributes.instanceColor4.setXYZW(mesh.count,r,g,b,a);mesh.count++;
}
const DANGER=0xff4a3a,PINK=0xec4899,SCROLL=0xfacc15,CYAN=0x38bdf8,GPI=0xe0f2fe,FLAME=0xf97316,SAND=0xffc9a0;

// The rail mount model (cyan allied lights): a turret base on the shelf, a yoke and twin rails with coils.
function railMount(material,emit){
  const parts=[],glow=[];
  const add=(list,g,kind,tintv,x,y,z,rx=0,ry=0,rz=0)=>{const q=g.index?g.toNonIndexed():g;if(q!==g)g.dispose();
    const n=q.attributes.position.count,c=new Float32Array(n*3),col=new T.Color(tintv);for(let i=0;i<n;i++)col.toArray(c,i*3);
    q.setAttribute('color',new T.BufferAttribute(c,3));q.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(kind),1));
    if(!q.attributes.uv)q.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
    identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(1,1,1);identity.updateMatrix();q.applyMatrix4(identity.matrix);list.push(q);};
  // Base ring and yoke (yaw node), the cradle and rails (pitch node) are built at their pivots.
  const base=[],barrel=[],baseGlow=[],barrelGlow=[];
  add(base,new T.CylinderGeometry(4.2,4.8,1.4,16,1),2,.5,0,.7,0);
  add(base,new T.CylinderGeometry(3.2,3.4,1.2,16,1),2,.35,0,1.9,0);
  for(const s of [-1,1])add(base,new T.BoxGeometry(1.2,4.4,3.2),2,.45,s*2.4,4,0);
  add(base,new T.TorusGeometry(4.5,.18,6,32),5,0x38bdf8,0,1.45,0,Math.PI/2,0,0);
  add(barrel,new T.BoxGeometry(3.2,2.4,5),2,.4,0,0,.6);
  for(const s of [-1,1]){add(barrel,new T.BoxGeometry(.7,.9,15),2,.6,s*.95,.2,-7.2);
    for(let k=0;k<4;k++)add(barrel,new T.TorusGeometry(.9,.16,6,14),5,0x67e8f9,s*.95,.2,-3-k*3.1);}
  add(barrel,new T.BoxGeometry(2.6,.5,12),2,.3,0,-.7,-6);
  add(barrel,new T.BoxGeometry(.3,.3,13),5,0xfacc15,0,.95,-6.6);
  const mk=(list,mat,name)=>{const m=new T.Mesh(mergeGeometries(list),mat);m.name=name;for(const g of list)g.dispose();return m;};
  void baseGlow;void barrelGlow;void emit;
  return {base:mk(base,material,'worm-rail-base'),barrel:mk(barrel,material,'worm-rail-barrel')};
}

export function attachWorm(root,stage){
  const group=new T.Group();group.name='worm-desert';
  let scene=root.parent,priorFog=scene?.fog;const fog=new T.FogExp2(stage.ravenLook.fog,stage.ravenLook.fade);
  const claimScene=()=>{
    let s=root.parent;while(s&&!s.isScene)s=s.parent;
    if(s&&s!==scene){scene=s;priorFog=s.fog;}
    if(scene?.isScene&&scene.fog!==fog)scene.fog=fog;
  };
  claimScene();
  const paint=root.getObjectByName('panorama-paint');if(paint)paint.visible=false;
  for(const child of root.children)if(child.name==='operation-flight-deck'||child.name.startsWith('operation-sector-'))child.visible=false;
  if(root.children[0])root.children[0].visible=false;
  root.add(group);
  const state={clock:{value:0},vortex:{value:0},burst:{value:0},storm:{value:0}};
  const surface=surfaceMaterial(state),emit=emitterMaterial(),materials={solid:surface,emit};
  const grounds=ground(surface);
  // The rim cliffs: a ring of layered sandstone buttresses beyond the flight box (the terrain sheet's encircling mesas;
  // the box edge is the basin's play limit, the cliffs stand 350~640 m past it).
  const rimList=Array.from({length:40},(_,k)=>{const a=k/40*Math.PI*2+hash(k)*.1,rr=1260+hash(k*3.3)*240;
    return {x:Math.sin(a)*rr,z:-Math.cos(a)*rr,r:60+hash(k*2.7)*90,h:60+hash(k*5.1)*170,seed:40+k};});
  const rimMesh=instanced('worm-rim-cliffs',rimDrum(7),surface,rimTiers(rimList),1,.4);
  // Three isolated mesas inside the basin (their drums are their colliders), rubble at their feet.
  const inner=mesaTiers(mesas,()=>3);
  const mesaMesh=instanced('worm-mesa-tiers',mesaDrum(3),surface,inner.rows,1,.45);
  const rubbleGeo=new T.IcosahedronGeometry(.5,1);
  const rubbleMesh=instanced('worm-mesa-rubble',rubbleGeo,surface,mesaRubble(mesas),3);
  // Burrow hole rims: broken crust slabs round each pit (sandstone), rubble on the berm.
  batch(group,'worm-hole-rims',materials,b=>{
    for(const h of holes)for(let k=0;k<16;k++){const a=k/16*Math.PI*2+hash(k+h.x)*.2,rr=h.r+4+hash(k*2+h.z)*6;
      b.box(h.x+Math.sin(a)*rr,groundHeight(h.x+Math.sin(a)*rr,h.z-Math.cos(a)*rr)+1.2,h.z-Math.cos(a)*rr,7+hash(k)*6,3+hash(k*3)*3,4+hash(k*5)*3,.2+hash(k)*.6,1,'solid',a,(hash(k*7)-.5)*.6,(hash(k*11)-.5)*.6);}
  });
  // Mount shelves (blocks) and relay pylons (blocks), the supply pad.
  batch(group,'worm-shelves',materials,b=>{for(const s of blocks.filter(q=>q.kind==='shelf'))b.box(...boxOf(s,.4,1));});
  batch(group,'worm-relays',materials,b=>{for(const q of relays)b.box(...boxOf(q,.5,2));});
  batch(group,'worm-pad',materials,b=>{b.geometry(new T.CylinderGeometry(supply.pad,supply.pad+1.5,.6,32,1),.5,4,'solid',supply.x,.3,supply.z);});
  batch(group,'worm-lights',materials,b=>{
    for(const q of relays){for(const s of [-1,1])b.box(q.x+s*(q.w/2+.06),q.h*.6,q.z,.12,q.h*.8,.6,0xff5fa8,1,'emit');
      b.box(q.x,q.h+.2,q.z,1.2,.4,1.2,0xfacc15,1,'emit');}
    for(let k=0;k<20;k++){const a=k/20*Math.PI*2;b.box(supply.x+Math.sin(a)*(supply.pad+.6),.62,supply.z+Math.cos(a)*(supply.pad+.6),2.2,.2,.5,k%2?0x38bdf8:0xffc469,1,'emit',a);}
    for(const m of mounts)for(let k=0;k<16;k++){const a=k/16*Math.PI*2;b.box(m.x+Math.sin(a)*R.rail.radius,m.top+.08,m.z+Math.cos(a)*R.rail.radius,1.4,.12,.4,0x38bdf8,1,'emit',a);}
  });
  const rock=new T.IcosahedronGeometry(.5,1);{const p=rock.attributes.position;for(let i=0;i<p.count;i++){const k=1+.22*(hash(i*1.7)-.5);p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i)*k);}rock.computeVertexNormals();}
  const boulderMesh=instanced('worm-boulders',rock.clone(),surface,rocks.map(o=>matrixOf(o.x,groundHeight(o.x,o.z)+o.h*.3,o.z,o.w,o.h*1.1,o.d,0,o.ry,0)),3);
  rock.dispose();
  // Rail mounts: base (yaw) and barrel (pitch) per mount.
  const rails=mounts.map(m=>{const model=railMount(surface,emit),yawNode=new T.Group(),pitchNode=new T.Group();
    yawNode.name='worm-rail-yaw';pitchNode.name='worm-rail-pitch';
    yawNode.position.set(m.x,m.top,m.z);yawNode.rotation.y=-m.face;pitchNode.position.set(0,5.6,0);
    yawNode.add(model.base,pitchNode);pitchNode.add(model.barrel);group.add(yawNode);
    return {m,yawNode,pitchNode,yaw:-m.face,pitch:.3};});
  // The worm.
  const kit=buildWorm();group.add(kit.root);
  // The barrier: a hex lattice shell round the core segment (the scroll pink), the same radius as its hit sphere.
  const barrierMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{clock:state.clock,power:{value:0},hp:{value:1}},
    vertexShader:'varying vec3 vP;varying vec3 vN;varying vec3 vV;void main(){vP=position;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}',
    fragmentShader:`uniform float clock,power,hp;varying vec3 vP;varying vec3 vN;varying vec3 vV;${glsl}void main(){
      vec2 q=vec2(atan(vP.x,vP.z)*5.,vP.y*.22);float hex=1.-smoothstep(.0,.08,min(abs(fract(q.x)-.5),abs(fract(q.y+floor(q.x)*.5)-.5))-.42);
      float rim=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.5);float n=tNoise(q*vec2(1.,2.)+vec2(0.,clock*1.2));
      float crack=smoothstep(.7,.95,tNoise(q*3.+7.))*(1.-hp);
      float d=length(vV);float nearCap=d<8.?.3*smoothstep(1.,8.,d):1.;
      float a=(hex*.22+rim*.4+n*.05+.02)*power*(.5+.5*hp)*nearCap;if(a<.004)discard;
      gl_FragColor=vec4(mix(vec3(1.,.25,.62),vec3(1.,.8,.4),n*.4+crack)*a,a);}`});
  const barrier=new T.Mesh(new T.SphereGeometry(1,40,20),barrierMat);barrier.name='worm-fx-barrier-glow';barrier.visible=false;barrier.frustumCulled=false;
  // Gpi's orbital beam: a white-cyan column from the sky onto the core (additive).
  const beamMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{clock:state.clock,power:{value:0}},
    vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,power;varying vec2 vU;${glsl}void main(){float core=1.-abs(vU.x-.5)*2.;float n=tNoise(vec2(vU.x*8.,vU.y*30.-clock*20.));
      float a=pow(core,1.6)*(.55+.45*n)*power;if(a<.004)discard;gl_FragColor=vec4(mix(vec3(.4,.8,1.),vec3(1.),core*core)*a,a);}`});
  const gpiBeam=new T.Mesh(new T.CylinderGeometry(1,1,1,16,1,true).translate(0,.5,0),beamMat);gpiBeam.name='worm-fx-orbital-glow';gpiBeam.visible=false;gpiBeam.frustumCulled=false;
  // The vortex column (cycle 3): a twisting pink-yellow funnel of sand up toward the hanging worm.
  const funnelMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{clock:state.clock,power:{value:0}},
    vertexShader:'varying vec2 vU;varying vec3 vV;void main(){vU=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}',
    fragmentShader:`uniform float clock,power;varying vec2 vU;varying vec3 vV;${glsl}void main(){float n=tFbm(vec2(vU.x*10.+vU.y*6.-clock*1.6,vU.y*4.-clock*.5));
      float a=smoothstep(.45,.8,n)*(1.-vU.y)*power*.4;float d=length(vV);a*=d<8.?.3*smoothstep(1.,8.,d):1.;if(a<.004)discard;
      gl_FragColor=vec4(mix(vec3(1.,.3,.6),vec3(1.,.8,.35),vU.y)*a,a);}`});
  const funnel=new T.Mesh(new T.CylinderGeometry(70,150,240,40,1,true).translate(0,120,0),funnelMat);funnel.name='worm-fx-vortex-glow';funnel.visible=false;funnel.frustumCulled=false;
  funnel.position.set(vortex.x,0,vortex.z);
  // Grok's Dodge mecha footholds: orange-and-black pod platforms with thruster glow underneath.
  const pods=batch(new T.Group(),'worm-dodge-pods',materials,b=>{
    b.geometry(new T.CylinderGeometry(8,7,2.2,16,1),.3,2,'solid',0,-1.1,0);
    for(let k=0;k<4;k++){const a=k/4*Math.PI*2+.4;b.box(Math.sin(a)*6.2,-1.4,Math.cos(a)*6.2,2.4,1.2,2.4,.6,2,'solid',a);
      b.box(Math.sin(a)*6.2,-2.2,Math.cos(a)*6.2,1.4,.3,1.4,0xf97316,5,'solid',a);}
    b.geometry(new T.TorusGeometry(7.7,.25,6,32),0xf97316,5,'solid',0,.05,0,Math.PI/2,0,0);
  });
  const footholds=[0,1,2,3].map(i=>{const p=pods.clone();p.name='worm-dodge-pod-'+i;p.visible=false;group.add(p);return p;});
  const sky=skyDome(state);
  const motes=sandLayer(state,'worm-fx-sand-mote',{count:1400,size:110,box:[110,60],near:0,far:58,alpha:.55,speed:9});
  const veils=sandLayer(state,'worm-fx-sand-veil',{count:160,size:2400,box:[240,80],near:22,far:120,alpha:.11,speed:16});
  const pulse=rings('worm-fx-pulse-glow',72,.85);
  const beams=lines('worm-fx-beam-glow',40,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const dust=dustCards('worm-fx-dust',140);
  const spears=new T.InstancedMesh(new T.ConeGeometry(1.6,1,5,1).translate(0,.5,0),surface,60);spears.name='worm-fx-spears';spears.count=0;spears.frustumCulled=false;
  {const g=spears.geometry,n=g.attributes.position.count;g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.4),3));
    g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(3),1));}
  // The heart glow card while the window is open.
  const size=64,px=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.hypot(x-size/2+.5,y-size/2+.5)/(size/2),a=Math.max(0,1-r)**2.2,i=(y*size+x)*4;px[i]=px[i+1]=px[i+2]=255;px[i+3]=Math.round(a*255);}
  const glowMap=new T.DataTexture(px,size,size,T.RGBAFormat);glowMap.needsUpdate=true;
  const heartGlow=new T.Sprite(new T.SpriteMaterial({map:glowMap,color:0xff5a8a,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  heartGlow.name='worm-fx-heart-glow';heartGlow.scale.setScalar(16);
  group.add(...grounds,boulderMesh,rimMesh,mesaMesh,rubbleMesh,sky,motes,veils,pulse,beams,dust,spears,barrier,gpiBeam,funnel,heartGlow);
  let closed=false;
  const crossings=[];
  return {
    async prepare(renderer){await prepareLunaKit();renderer?.compile?.(group,null);},
    update(run){
      if(closed)return;
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,w=run.worm;
      state.clock.value=t;
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      sky.position.set(eye.x,eye.y,eye.z);
      motes.material.uniforms.origin.value.set(eye.x,eye.y,eye.z);veils.material.uniforms.origin.value.set(eye.x,eye.y,eye.z);
      pulse.count=beams.count=dust.count=spears.count=0;
      if(!w)return;
      const frames=w.frames,u=run.units.find(v=>v.id===wormId),dead=w.downAt!=null;
      // The worm pose: petals open through the cut and the window, the heart bright while exposed.
      const open=w.mode==='window'?1:w.mode==='cut'&&w.cutAt!=null?Math.min(1,(t-w.cutAt)/(w.cutLength??R.cutSeconds)):Math.max(0,(w.petal??0)-.04);
      w.petal=open;
      poseWorm(kit,frames,{petal:open,heart:windowOpen(run)?1:w.mode==='cut'?.5:0,theta:w.coreTheta??0,ground:groundHeight});
      kit.state.clock.value=t;kit.state.heart.value=windowOpen(run)?1:0;
      const glow=kit.state.nodeGlow;for(let i=0;i<glow.length;i++)glow[i]=dead?Math.max(.08,1-(t-w.downAt)/2.5):1;
      // The sand where the spine crosses the ground: dust cards at each crossing (the worm entering and leaving).
      crossings.length=0;
      if(!dead||t-w.downAt<4)for(let k=1;k<frames.length;k++){const p=frames[k-1].c,q=frames[k].c,gp=groundHeight(p.x,p.z),gq=groundHeight(q.x,q.z);
        if((p.y-gp)*(q.y-gq)<0){const f=(p.y-gp)/((p.y-gp)-(q.y-gq));crossings.push({x:p.x+(q.x-p.x)*f,z:p.z+(q.z-p.z)*f,r:frames[k].r});}}
      for(const c of crossings){const y=groundHeight(c.x,c.z);
        for(let k=0;k<6;k++){const ang=k/6*Math.PI*2+t*.4,rr=c.r*(1.05+.25*Math.sin(t*2+k));
          cardAt(dust,c.x+Math.cos(ang)*rr,y+4+((t*6+k*3)%10),c.z+Math.sin(ang)*rr,22+8*hash(k),1,.82,.66,.42);}
        ringAt(pulse,c.x,y+.4,c.z,c.r*1.35,SAND,.35);}
      // The underground wake: a faint ripple of sand over the head when it runs shallow under the dunes.
      const h0=frames[0]?.c;
      if(h0&&h0.y<0&&h0.y>-60&&!dead){const y=groundHeight(h0.x,h0.z);cardAt(dust,h0.x,y+3,h0.z,30,1,.8,.6,.22);ringAt(pulse,h0.x,y+.3,h0.z,14+((t*12)%16),SAND,.25);}
      // Strike warnings (danger red, the beat quickens) and their bursts; the claw spears.
      for(const s of w.strikes){
        if(!s.done){const k=Math.min(1,(t-s.warnAt)/Math.max(.01,s.at-s.warnAt)),beat=.6+.4*Math.cos(t*Math.PI*(6+8*k));
          ringAt(pulse,s.x,s.y+.35,s.z,s.radius,DANGER,.9*beat);ringAt(pulse,s.x,s.y+.4,s.z,s.radius*(1-k)+2,DANGER,.6);
          cardAt(dust,s.x,s.y+2,s.z,s.radius*.9,1,.7,.5,.12+.2*k);}
        else{const age=t-s.landed;
          if(age<1.4){for(let k=0;k<3;k++)ringAt(pulse,s.x,s.y+.5+k*.3,s.z,s.radius*(.6+age*1.6+k*.2),k?SAND:DANGER,(1-age/1.4)*.7);
            for(let k=0;k<8;k++){const ang=k/8*Math.PI*2+s.x;cardAt(dust,s.x+Math.cos(ang)*s.radius*.6*(1+age),s.y+6+age*20,s.z+Math.sin(ang)*s.radius*.6*(1+age),26+age*20,1,.8,.62,.5*(1-age/1.4));}}
          if(s.kind==='spears'&&age<1.6){const rise=Math.min(1,age*6)*(1-Math.max(0,age-1)/0.6);
            for(let k=0;k<9&&spears.count<60;k++){const ang=k/9*Math.PI*2+s.z,rr=s.radius*(.25+.55*hash(k+s.x));
              identity.position.set(s.x+Math.cos(ang)*rr,s.y-1,s.z+Math.sin(ang)*rr);identity.rotation.set(Math.sin(ang)*.3,0,Math.cos(ang)*.3);
              identity.scale.set(1.2,Math.max(.01,s.height*.85*rise*(.7+.3*hash(k))),1.2);identity.updateMatrix();spears.setMatrixAt(spears.count++,identity.matrix);}}}
      }
      // The barrier shell.
      const b=barrierOf(run),bs=socketWorld(frames,'barrier'),live=b&&!b.untargetable&&b.hp>1&&!dead;
      barrier.visible=Boolean(live);
      if(live){barrier.position.set(bs.x,bs.y,bs.z);barrier.scale.setScalar(b.radius);barrierMat.uniforms.power.value=.85+.15*Math.sin(t*3);barrierMat.uniforms.hp.value=b.hp/b.maxHp;}
      // Gpi's cut: the beam from the sky onto the core while the cut charges and a flash as it opens.
      const core=socketWorld(frames,'core',w.coreTheta??0),cutting=w.mode==='cut';
      const flash=w.windowAt!=null&&t-w.windowAt<.5;
      gpiBeam.visible=cutting||flash;
      if(gpiBeam.visible){const g=run.units.find(v=>v.id===gpiId),top=Math.min(limits.ceiling+300,core.y+520),wide=cutting?(w.cutAt==null?.7+.2*Math.sin(t*9):2+3*Math.min(1,(t-w.cutAt)/(w.cutLength??R.cutSeconds))):6*(1-(t-w.windowAt)/.5);
        gpiBeam.position.set(core.x,core.y,core.z);gpiBeam.scale.set(wide,top-core.y,wide);beamMat.uniforms.power.value=cutting?(w.cutAt==null?.35:.6+.4*Math.sin(t*30)):1;
        ringAt(pulse,core.x,core.y,core.z,6+((t*14)%10),GPI,.9,0,0);
        if(g&&g.hp>0)link(beams,{x:g.x,y:g.y+g.center,z:g.z},{x:core.x,y:core.y+30,z:core.z},.6,GPI,.5);}
      heartGlow.material.opacity=windowOpen(run)?.65+.2*Math.sin(t*6):0;
      heartGlow.position.set(core.x+core.dir.x*4,core.y+core.dir.y*4,core.z+core.dir.z*4);
      if(windowOpen(run))ringAt(pulse,core.x,core.y,core.z,10+2*Math.sin(t*8),SCROLL,.8,Math.PI/2,Math.atan2(eye.x-core.x,eye.z-core.z));
      // The vortex (cycle 3): the funnel, the ground swirl charging, the burst.
      const v=w.vortex,charge=v?Math.min(1,(t-v.chargeAt-(v.bursts??0)*R.vortex.charge)/R.vortex.charge):0;
      state.vortex.value=v?Math.max(0,Math.min(1,1-(v.at-t)/R.vortex.charge)):0;
      funnel.visible=Boolean(v)&&!dead;funnelMat.uniforms.power.value=.4+.6*state.vortex.value;
      const lastBurst=v?.log?.at(-1),since=lastBurst?t-lastBurst.at:99;
      state.burst.value=since<1.5?1-since/1.5:0;
      if(since<2.5)for(let k=0;k<3;k++)ringAt(pulse,vortex.x,1+k*.4,vortex.z,R.vortex.radius*(.3+since*.5+k*.08),k%2?SCROLL:PINK,Math.max(0,1-since/2.5));
      if(v&&v.at-t<=R.vortex.warn+3&&!dead)ringAt(pulse,vortex.x,.6,vortex.z,R.vortex.radius,DANGER,.5+.4*Math.sin(t*10));
      // Grok's footholds.
      const disks=run.stage.disks??[];
      footholds.forEach((p,i)=>{const d=disks[i];p.visible=Boolean(d)&&!dead;if(d){p.position.set(d.x,d.height,d.z);p.rotation.y=t*.3+i;}});
      // Rail mounts: the boarded one follows the shot, idle ones watch the worm's head; cyan lights brighten when boarded.
      const head=socketWorld(frames,'head');
      for(const rl of rails){const on=w.rail.on===rl.m.id;let yaw=rl.yaw,pitch=rl.pitch;
        const aim=on&&w.rail.aim&&t-w.rail.aim.at<2?w.rail.aim:null;
        if(aim){yaw=-aim.yaw;pitch=aim.pitch;}
        else if(on){yaw=-(run.view?.yaw??0);pitch=run.view?.pitch??.2;}
        else if(head){const dx=head.x-rl.m.x,dz=head.z-rl.m.z;yaw=-Math.atan2(dx,-dz);pitch=Math.atan2(head.y-rl.m.top-5.6,Math.hypot(dx,dz));}
        rl.yaw+=Math.atan2(Math.sin(yaw-rl.yaw),Math.cos(yaw-rl.yaw))*.12;rl.pitch+=(Math.max(-.1,Math.min(1.3,pitch))-rl.pitch)*.12;
        rl.yawNode.rotation.y=rl.yaw;rl.pitchNode.rotation.x=rl.pitch;
        if(on)ringAt(pulse,rl.m.x,rl.m.top+.2,rl.m.z,R.rail.radius+.5*Math.sin(t*5),CYAN,.8);}
      // Effects from events.
      for(const e of w.effects??[]){
        const age=t-e.at;if(age>6||!e.pos)continue;
        if(e.type==='barrier'&&age<2.4)for(let k=0;k<3;k++)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,24+age*(30+k*14),k?SCROLL:PINK,1-age/2.4,Math.PI/2,Math.atan2(eye.x-e.pos.x,eye.z-e.pos.z));
        else if(e.type==='charge'&&age<2.5)for(let k=0;k<3;k++)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,10+age*(40+k*18),k%2?SCROLL:PINK,1-age/2.5,Math.PI/2,Math.atan2(eye.x-e.pos.x,eye.z-e.pos.z));
        else if(e.type==='reseal'&&age<1.6)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,24-age*10,PINK,1-age/1.6,Math.PI/2,Math.atan2(eye.x-e.pos.x,eye.z-e.pos.z));
        else if(e.type==='rail'&&age<.5&&e.end)link(beams,e.pos,e.end,.9*(1-age/.5),CYAN,1.2);
        else if(e.type==='down'&&age<5)for(let k=0;k<4;k++)ringAt(pulse,e.pos.x,1+k*.4,e.pos.z,40+age*(60+k*30),k%2?SAND:PINK,Math.max(0,1-age/5));
        else if(e.type==='dodge'&&age<1.5)for(const d of disks)ringAt(pulse,d.x,d.height+.2,d.z,d.radius*(1+age),FLAME,1-age/1.5);
        else if(e.type==='trap'&&age<3){const g=run.units.find(q=>q.id===grokId);if(g)ringAt(pulse,g.x,g.y+g.center,g.z,20+age*8,FLAME,1-age/3,Math.PI/2,Math.atan2(eye.x-g.x,eye.z-g.z));}
      }
      void u;
      dust.geometry.attributes.instanceColor4.needsUpdate=true;
      for(const mm of [pulse,beams,dust,spears]){mm.instanceMatrix.needsUpdate=true;if(mm.instanceColor)mm.instanceColor.needsUpdate=true;}
      void coreLeft;
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints||o.isSprite){o.geometry?.dispose();for(const mt of [o.material].flat()){mt?.map?.dispose?.();mt?.uniforms?.map?.value?.dispose?.();mt?.dispose?.();}}});
      kit.mesh.skeleton?.dispose?.();
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const wormFieldNames={limits,dune,worm};
