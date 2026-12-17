// S13-A chapter 13 field: the mirror canyon at night under a huge silver crescent moon (원안 2.2 / key art).
// Zone A: canyon walls tiled with solar mirror panels over basalt, 45° leaning obsidian mirror slabs, the Gulf MIRROR
// TRACK silver data platters with their read heads and the inlaid silver track, the forged amber relay beacons.
// Zone B: the refraction corridor of free-standing mirror panes, each edged with lavender and teal light.
// Zone C: the black mirror basin inside a faceted crater wall, six obsidian pillars with lit seams, the throat gate and
// the ambush seal; Mythos' violet ripple over the floor after the duel.
// Reflections are fake (no second render, VR stereo cost): every mirror surface reflects the night sky, the moon and
// the laser bands by ray math; the basin floor also ray-casts the six pillars and the crater's light bands; the frames
// (bosses, decoys, the hologram, the scouts) get mirrored silhouettes on the floor and on the panes they face.
// S2 rules: seams and fake bevels, material-specific gloss (glass, silver, rock, sand), wear. Dynamic lights 0
// (emissive and additive only), no post effect, no new HUD element; red only on the warned drain line (danger).
// Every solid is drawn from the layout numbers (mirror-layout.mjs); turned, tilted and round pieces give their
// colliders to the extractor (tools/solids_extract.mjs).
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {sniperLineEnd,sniperLineStyle} from '../render/turret-warnings.mjs';
import {center} from '../engine/space.mjs';
import {drainShotId,glmId,kimiId,mimicId} from './mirror-combat.mjs';
import {prepareMirrorKit} from './mirror-kit.mjs';
import {basin,beacons,cliffs,crater,floorY,gate,groundAt,innerAt,leaners,limits,outer,panes,pillars,platters,point,seal,station,throat}
  from './mirror-layout.mjs';

const F=floorY;
const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
// The moon: its direction from the basin (ahead and up, so the canyon flies toward it and the floor mirrors it).
const moonDir=new T.Vector3(.12,.62,-.78).normalize();
// The winding MIRROR TRACK line (Gulf MIRROR TRACK, briefing art): x along the route.
const trackX=s=>16*Math.sin(s*.011+.4);
const MOON=`vec3(${moonDir.x.toFixed(4)},${moonDir.y.toFixed(4)},${moonDir.z.toFixed(4)})`;
const glsl=`
float mrHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float mrNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mrHash(i),mrHash(i+vec2(1,0)),f.x),mix(mrHash(i+vec2(0,1)),mrHash(i+vec2(1,1)),f.x),f.y);}
float mrFbm(vec2 p){return mrNoise(p)*.55+mrNoise(p*2.13+7.)*.3+mrNoise(p*4.7+3.)*.15;}
float mrEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
// The night sky a mirror sees: indigo zenith, violet-blue horizon glow, the crescent's halo and its silver disc.
vec3 mrSky(vec3 r){
  float up=clamp(r.y,-1.,1.);
  vec3 c=mix(vec3(.10,.11,.24),vec3(.035,.045,.12),smoothstep(.0,.65,up));
  c=mix(c,vec3(.20,.17,.36),(1.-smoothstep(.0,.22,abs(up)))*.75);
  float m=dot(normalize(r),${MOON});
  c+=vec3(.55,.58,.78)*pow(max(m,0.),48.)*.9+vec3(.30,.30,.55)*pow(max(m,0.),6.)*.25;
  // The crescent itself: the lit disc minus an offset dark disc.
  float disc=smoothstep(.9980,.9986,m);
  vec3 off=normalize(${MOON}+vec3(.035,.012,.0));
  float bite=smoothstep(.9982,.9988,dot(normalize(r),off));
  c=mix(c,vec3(.92,.94,1.),disc*(1.-bite));
  if(up<0.)c*=.55;
  return c;
}
// Laser glints sweeping over the mirrors (원안 '반사되는 청록·라벤더 레이저'): slow diagonal bands.
vec3 mrBands(vec3 w,float t){
  float a=fract((w.x*.7+w.y*1.3-w.z*.4)*.008+t*.035),b=fract((-w.x*.5+w.y+w.z*.6)*.006-t*.027);
  return vec3(.18,.85,.78)*(1.-smoothstep(.0,.012,abs(a-.5)))*.55+vec3(.62,.52,1.)*(1.-smoothstep(.0,.01,abs(b-.5)))*.45;
}
// The canyon floor height along the route (mirror-layout groundAt, the same kinks).
float mrGround(float z){float st=${f1(point(0).z)}-z;
  return st<40.?0.:st<600.?55.*(st-40.)/560.:st<700.?55.:st<1300.?55.+55.*(st-700.)/600.:st<1352.?110.:st<1546.?110.-50.*(st-1352.)/194.:60.;}
// What a canyon mirror sees across the canyon: the opposite wall's panel mosaic (a virtual plane at |x| = 80 m), the
// sky above its crest; no second render.
vec3 mrWall(vec3 w,vec3 r,float floorY){
  // Down or up the canyon: the far walls close in under the horizon, the track glow at their foot.
  if(abs(r.x)<.18)return mix(mrSky(r),vec3(.02,.022,.042)+vec3(.12,.6,.55)*(1.-smoothstep(.0,.03,abs(r.y+.04)))*.6,smoothstep(.12,-.06,r.y));
  float t=(sign(r.x)*80.-w.x)/r.x;if(t<=0.)return mrSky(r);
  vec3 h=w+r*t;float yl=h.y-floorY;
  if(yl<0.)return vec3(.012,.013,.02);
  if(yl>150.)return mrSky(r);
  vec2 g=vec2(h.z/6.,h.y/4.),f=fract(g);float e=min(min(f.x,1.-f.x)*6.,min(f.y,1.-f.y)*4.);
  float tile=mrHash(floor(g));
  vec3 c=vec3(.01,.012,.022)+mrSky(reflect(r,vec3(-sign(r.x),0.,0.)))*(.25+.6*tile);
  c=mix(c,vec3(.10,.10,.14),1.-smoothstep(.06,.14,e));
  return c*(.55+.45*smoothstep(150.,40.,yl));
}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-mirror-'+tag;
  return material;
}
// --- the S2 surface --------------------------------------------------------------------------------------------------
// aKind: 0 cliff rock under solar mirror panels, 1 obsidian mirror glass (slabs, panes, pillars, crater, seal, gate),
// 2 silver platter metal (data platter grooves), 3 dark steel (beacon bases, read heads, lintel), 4 canyon floor,
// 5 obsidian rubble and shards.
const platterCentres=platters.map(p=>`vec3(${f1(p.x)},${f1(p.top)},${f1(p.z)})`).join(',');
function surfaceMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05});
  m.onBeforeCompile=shader=>{
    shader.uniforms.mrClock=state.clock;shader.uniforms.mrViolet=state.violet;
    shader.vertexShader='attribute float aKind;varying float mrKind;varying vec3 mrWorld;varying vec3 mrN;varying vec2 mrUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmrKind=aKind;mrUv=uv;')
        .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 mrW=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        mrW=instanceMatrix*mrW;
        #endif
        mrWorld=(modelMatrix*mrW).xyz;
        mat3 mrM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
        mrM=mrM*mat3(instanceMatrix);
        #endif
        mrN=normalize(mrM*objectNormal);`);
    shader.fragmentShader='uniform float mrClock,mrViolet;varying float mrKind;varying vec3 mrWorld;varying vec3 mrN;varying vec2 mrUv;\nvec3 mrGloss;float mrRough,mrMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=mrWorld,n=normalize(mrN),an=abs(n);float kind=floor(mrKind+.5);
      vec3 v=normalize(w-cameraPosition);float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec2 side=an.x>an.z?w.zy:w.xy;
      mrGloss=vec3(0.);mrRough=.8;mrMetal=.05;
      // refl: the share of c that is the fake reflection (unlit: it goes to the emissive term, so a mirror shows what it
      // reflects whatever the scene lights do; the rest is lit albedo).
      float refl=0.;
      vec3 c=diffuseColor.rgb;
      if(kind<.5){
        // Basalt with strata and cracks; inner faces below the crest carry the solar mirror panels (원안 '반사 패널이
        // 협곡 양벽을 빼곡히 덮은'): 6 x 4 m tiles in silver frames, each tile tilted a little (a mosaic of reflections).
        float strata=mrNoise(vec2(side.x*.05,side.y*.55))*.5+mrNoise(side*vec2(.21,1.6))*.5;
        float crack=smoothstep(.93,.99,mrNoise(side*vec2(.33,.07)+3.1));
        vec3 rock=mix(vec3(.035,.038,.05),vec3(.10,.10,.13),strata)*(1.-.5*crack);
        c=rock;mrRough=.9;
        float crest=diffuseColor.r*400.;
        if(an.y<.45&&w.y<crest-14.){
          vec2 g=side/vec2(6.,4.),f=fract(g),cell=floor(g);
          float e=min(min(f.x,1.-f.x)*6.,min(f.y,1.-f.y)*4.);
          float frame=1.-smoothstep(.06,.12,e),lip=smoothstep(.12,.18,e)*(1.-smoothstep(.18,.34,e));
          float missing=step(.93,mrHash(cell+7.));
          vec3 tn=normalize(n+vec3(mrHash(cell)-.5,(mrHash(cell+3.)-.5)*.8,mrHash(cell+5.)-.5)*.35);
          vec3 rr=reflect(v,tn);
          float tileLift=mrHash(cell+11.);
          vec3 glassC=vec3(.006,.008,.016)+mrSky(rr)*(.25+.75*pow(1.-clamp(dot(-v,tn),0.,1.),2.))*(.45+.9*tileLift);
          glassC+=mrBands(w,mrClock)*.6;
          vec3 panel=mix(glassC,vec3(.09,.095,.12),frame)+lip*vec3(.08,.09,.13);
          float fade=smoothstep(crest-14.,crest-30.,w.y);
          c=mix(c,panel,(1.-missing)*fade);refl=(1.-missing)*fade*(1.-frame)*.2;
          mrRough=mix(mrRough,.12+.5*frame,(1.-missing)*fade);mrMetal=mix(.05,.5,frame*(1.-missing)*fade);
        }
        if(n.y>.5){c=mix(vec3(.05,.05,.065),vec3(.11,.11,.14),mrFbm(w.xz*.07));mrRough=.95;}
      }else if(kind<1.5){
        // Obsidian mirror: near-black glass, the sky and the moon in it at every angle, a fake bevel along the face
        // edges (uv), faint smudges, the laser bands.
        vec2 q=min(mrUv,1.-mrUv);float e=min(q.x,q.y);
        float bevel=1.-smoothstep(.006,.022,e);
        vec3 rr=reflect(v,n);
        float smudge=mrFbm(w.xy*.13+w.zx*.11);
        vec3 env=w.z>${f1(point(1520).z)}?mrWall(w,rr,mrGround(w.z)):mrSky(rr);
        c=vec3(.004,.006,.012)+env*(.30+.70*fres)*(.85+.3*smudge)+mrBands(w,mrClock)*(.5+.5*fres);
        // Reflected light streaks (the canyon's lamps and the track in the glass): vertical, view-dependent, soft.
        float lane=fract(dot(rr.xz,vec2(.83,.55))*6.+w.y*.004);
        c+=mix(vec3(.12,.7,.62),vec3(.9,.62,.22),step(.5,fract(lane*3.7)))*(1.-smoothstep(.0,.035,abs(lane-.5)))*(.25+.5*fres)*smoothstep(-.3,.2,rr.y)*(1.-smoothstep(.2,.6,rr.y));
        c+=vec3(.55,.62,.78)*bevel*(.35+.4*fres);
        mrRough=.18+.12*smudge;mrMetal=.3;refl=.62;
      }else if(kind<2.5){
        // Silver data platter (Gulf MIRROR TRACK 'disc'): concentric grooves around its spindle, a brushed sheen.
        vec3 pc[4]=vec3[4](${platterCentres});
        float d=1e9;for(int i=0;i<4;i++)d=min(d,length(w.xz-pc[i].xz));
        float groove=.5+.5*sin(d*9.);
        vec3 rr=reflect(v,n);
        c=mix(vec3(.30,.32,.37),vec3(.52,.55,.60),groove*.6+.4*mrNoise(w.xz*.3))*(.6+.4*fres)+mrSky(rr)*.35;
        mrRough=.3+.1*groove;mrMetal=.6;refl=.35;
      }else if(kind<3.5){
        float seam=1.-smoothstep(.0,.06,min(mrEdge(side.x,3.),mrEdge(side.y,2.)));
        c=vec3(.12,.13,.16)*(1.-.4*seam)*(.9+.2*mrNoise(side*1.3));c+=mrSky(reflect(v,n))*.12*fres;
        mrRough=.42;mrMetal=.65;
      }else if(kind<4.5){
        // Canyon floor (원안 '모든 벽면과 바닥이 반사 유리 패널'): dark glass tiles 8 m with seams and a bevel lip, the
        // sky and the canyon walls in them, grit in the joints; the inlaid MIRROR TRACK in silver.
        vec2 g=w.xz/8.,cell=floor(g),f=fract(g);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*8.;
        float seam=1.-smoothstep(.05,.14,e),lip=smoothstep(.14,.22,e)*(1.-smoothstep(.22,.45,e));
        vec3 tn=normalize(n+vec3(mrHash(cell)-.5,0.,mrHash(cell+3.)-.5)*.03);
        vec3 rr=reflect(v,tn);
        float grime=mrFbm(w.xz*.06);
        c=vec3(.006,.007,.012)+mrWall(w,rr,mrGround(w.z))*(.35+.5*fres)*(.8+.3*mrHash(cell+5.));
        c=mix(c,vec3(.03,.03,.04)*(.7+.6*grime),seam*.9)+lip*vec3(.06,.07,.1)*(.4+fres);
        c=mix(c,vec3(.05,.05,.06),smoothstep(.62,.9,grime)*.55);
        float st=${f1(point(0).z)}-w.z,tx=16.*sin(st*.011+.4);
        float strip=(1.-smoothstep(.9,1.3,abs(abs(w.x-tx)-1.4)));
        c=mix(c,vec3(.30,.32,.38)+mrSky(rr)*.4,strip*step(w.z,${f1(point(-10).z)})*step(${f1(point(throat.s0).z)},w.z));
        mrRough=mix(.3+.5*seam+.2*smoothstep(.62,.9,grime),.3,strip);mrMetal=.5;refl=.3*(1.-seam)*(1.-.5*smoothstep(.62,.9,grime));
      }else{
        // Obsidian rubble and shards: glassy black facets, conchoidal sheen.
        vec3 rr=reflect(v,n);
        c=vec3(.01,.012,.022)+mrSky(rr)*(.25+.6*fres);mrRough=.2;mrMetal=.3;refl=.55;
      }
      // Mythos' violet after the duel tints every mirror a little.
      c+=vec3(.25,.08,.55)*mrViolet*(kind==1.?.35:.08)*fres;
      mrGloss=c*refl;
      diffuseColor.rgb=c*(1.-refl);`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mrGloss;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(mrRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(mrMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'mirror-surface-s2';
  return eyeClip(m,'surface');
}
// The basin's black mirror floor: ray-cast reflections of the sky, the moon, the six pillars and the crater's light
// bands; 12 m glass tiles with seams and a fake bevel; the arena rings; Mythos' violet ripple.
const pillarList=pillars.map(p=>`vec2(${f1(p.x)},${f1(p.z)})`).join(',');
function floorMaterial(state){
  return eyeClip(new T.ShaderMaterial({uniforms:{clock:state.clock,ripple:state.ripple,violet:state.violet,
    fogColor:{value:new T.Color(0x161b33)},fogDensity:{value:.00105}},fog:false,
    vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float clock,ripple,violet;uniform vec3 fogColor;uniform float fogDensity;varying vec3 vW;${glsl}
      vec2 PIL[6]=vec2[6](${pillarList});
      void main(){
        vec3 v=normalize(vW-cameraPosition);
        vec2 rel=vW.xz-vec2(${f1(basin.x)},${f1(basin.z)});float rad=length(rel);
        // Mythos ripple: expanding violet rings that bend the reflection.
        float age=ripple;float wave=0.;
        if(age>0.){float front=age*38.;wave=sin((rad-front)*.35)*exp(-abs(rad-front)*.03)*smoothstep(0.,1.,age)*(1.-smoothstep(9.,14.,age));}
        vec3 n=normalize(vec3(rel.x/max(rad,1.)*wave*.06,1.,rel.y/max(rad,1.)*wave*.06));
        // Tiles: 12 m glass, a slight per-tile tilt (a mosaic, not one sheet), seams with a bevel lip.
        vec2 g=vW.xz/12.,cell=floor(g),f=fract(g);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*12.;
        float seam=1.-smoothstep(.04,.12,e),lip=smoothstep(.12,.2,e)*(1.-smoothstep(.2,.42,e));
        n=normalize(n+vec3(mrHash(cell)-.5,0.,mrHash(cell+3.)-.5)*.012);
        vec3 r=reflect(v,n);
        vec3 col=mrSky(r)*.6;
        // Pillars in the mirror (hexagonal crystals: a cylinder of radius ${f1(basin.pillarRadius)} to the shoulder, a narrow one
        // for the pointed tip): the nearest hit along r.
        float best=1e9;vec2 hitN=vec2(0.);float hitY=0.;
        vec2 rd=normalize(r.xz+vec2(1e-5));float rl=max(length(r.xz),1e-4);
        for(int i=0;i<6;i++){
          vec2 o=vW.xz-PIL[i];float b=dot(o,rd);
          for(int k=0;k<2;k++){
            float rr=k==0?${f1(basin.pillarRadius)}:${f1(basin.pillarRadius*.42)},top=k==0?${f1(basin.pillarTop)}:${f1(basin.tipTop)};
            float h=b*b-(dot(o,o)-rr*rr);if(h<0.)continue;float t=-b-sqrt(h);if(t<0.)continue;
            float tt=t/rl,y=vW.y+r.y*tt;
            if(y<top&&tt<best){best=tt;hitY=y;hitN=normalize(o+rd*t);}
          }
        }
        float pillarT=best;
        // The low rim (radius ${f1(basin.wall[0])}, +16 m) with its teal light band, then the outer crater cliffs (r 300).
        vec2 o=rel;float b=dot(o,rd);
        float t=-b+sqrt(max(b*b-(dot(o,o)-${f1(basin.wall[0]*basin.wall[0])}),0.));float tw=t/rl,yw=vW.y+r.y*tw;
        if(tw<best&&yw<${f1(basin.rim)}){
          vec2 wn=-(o+rd*t);col=vec3(.02,.022,.04)+mrSky(reflect(r,normalize(vec3(wn.x,0.,wn.y))))*.15;
          float yl=yw-${f1(F)};
          col+=vec3(.15,.85,.78)*(1.-smoothstep(.0,.6,abs(yl-13.)))*1.2+vec3(.55,.45,1.)*(1.-smoothstep(.0,.4,abs(yl-4.)))*.6;
          best=min(best,tw);
        }else{
          float t2=-b+sqrt(max(b*b-(dot(o,o)-${f1(basin.outer[0]*basin.outer[0])}),0.));float to=t2/rl,yo=vW.y+r.y*to;
          if(to<best&&yo<${f1(F+80)}){
            col=vec3(.018,.02,.035)+vec3(.30,.28,.5)*(1.-smoothstep(.0,4.,${f1(F+80)}-yo))*.35;
            best=to;
          }
        }
        if(pillarT<1e8&&best>=pillarT){
          col=vec3(.012,.014,.026)+mrSky(reflect(r,vec3(hitN.x,0.,hitN.y)))*.3;
          float ang=atan(hitN.y,hitN.x)*6./6.2832;
          col+=vec3(.2,.9,.82)*(1.-smoothstep(.0,.07,abs(fract(ang+.5)-.5)))*.6;
          col+=vec3(.75,.7,1.)*(1.-smoothstep(.0,2.,abs(hitY-${f1(basin.pillarTop)})))*.5;
        }
        // The glass itself: black, a Fresnel mirror, faint smudges, the seams and their bevel light.
        float fres=.18+.82*pow(1.-clamp(-v.y,0.,1.),4.);
        float smudge=mrFbm(vW.xz*.035+vec2(3.1,7.))*.5+.25;
        vec3 base=vec3(.004,.005,.012);
        vec3 c=mix(base,col,fres*(.72+.18*smudge));
        c*=1.-.6*seam;c+=vec3(.36,.40,.52)*lip*.12*(.4+fres);
        // Arena rings: thin teal at r 150, lavender at r 96, a faint sigil ring at r 40.
        c+=vec3(.15,.85,.78)*(1.-smoothstep(.0,.35,abs(rad-150.)))*.8+vec3(.6,.5,1.)*(1.-smoothstep(.0,.3,abs(rad-96.)))*.6;
        c+=vec3(.5,.55,.8)*(1.-smoothstep(.0,.2,abs(rad-40.)))*.35*(.6+.4*step(.5,fract(atan(rel.y,rel.x)*3.82)));
        // Violet: Mythos' ripple fronts and the after-glow.
        float ring=age>0.?(1.-smoothstep(.0,4.,abs(rad-age*38.)))*(1.-smoothstep(8.,14.,age)):0.;
        c+=vec3(.42,.16,.9)*(ring*1.4+violet*.18*fres);
        float fog=1.-exp(-pow(fogDensity*length(vW-cameraPosition),2.));
        gl_FragColor=vec4(mix(c,fogColor,fog*.85),1.);
        #include <colorspace_fragment>
      }`}),'floor');
}
const emitterMaterial=()=>eyeClip(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'emit');
const glowMaterial=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});

// A batch merges plain geometries per layer: 'solid' (S2 surface, aKind) and 'emit' (unlit strips).
function batch(group,name,materials,build){
  const layers={solid:[],emit:[]};
  const put=(source,layer,tint,kind,x,y,z,rx=0,ry=0,rz=0)=>{
    const g=source.index?source.toNonIndexed():source;if(g!==source)source.dispose();
    const n=g.attributes.position.count,c=new Float32Array(n*3),k=new Float32Array(n),col=new T.Color(tint);
    for(let i=0;i<n;i++){col.toArray(c,i*3);k[i]=kind;}
    g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
    if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
    identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(1,1,1);identity.updateMatrix();
    g.applyMatrix4(identity.matrix);layers[layer].push(g);
  };
  const box=(x,y,z,w,h,d,tint,kind=1,layer='solid',ry=0,rx=0,rz=0)=>put(new T.BoxGeometry(w,h,d),layer,tint,kind,x,y,z,rx,ry,rz);
  const geometry=(g,tint,kind=1,layer='solid',x=0,y=0,z=0,rx=0,ry=0,rz=0)=>put(g,layer,tint,kind,x,y,z,rx,ry,rz);
  build({box,geometry});
  const node=new T.Group();node.name=name;group.add(node);
  for(const [layer,list] of Object.entries(layers)){
    if(!list.length)continue;
    const mesh=new T.Mesh(mergeGeometries(list),materials[layer]);
    mesh.name=name+(layer==='solid'?'':'-emissive');
    node.add(mesh);for(const g of list)g.dispose();
  }
  return node;
}
// An instanced S2 mesh (one draw): every instance is one object for the collider extractor.
function instanced(name,geometry,material,rows,kind,tint=.9){
  const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
  const n=g.attributes.position.count;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(tint),3));
  g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(kind),1));
  const mesh=new T.InstancedMesh(g,material,rows.length);mesh.name=name;
  rows.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  return mesh;
}
const matrixOf=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(sx,sy,sz);identity.updateMatrix();return identity.matrix.clone();};
const boxOf=(b,tint,kind)=>[b.x,(b.bottom+b.h)/2,b.z,b.w,b.h-b.bottom,b.d,tint,kind];

// --- pieces ---------------------------------------------------------------------------------------------------------
function canyonGround(material){
  // One strip along the route (x +-250) following the floor; level at the basin from s 1,300.
  const s0=-130,s1=1930,stepsZ=206,stepsX=25,w=500;
  const g=new T.PlaneGeometry(w,s1-s0,stepsX,stepsZ).rotateX(-Math.PI/2);
  const p=g.attributes.position;
  // Inside the basin the ground sits 0.4 m under the mirror floor (seen nowhere; no depth fight).
  for(let i=0;i<p.count;i++){const z=p.getZ(i)+point((s0+s1)/2).z,st=station(z);p.setZ(i,z);
    const inside=Math.hypot(p.getX(i)-basin.x,z-basin.z)<basin.radius+3;p.setY(i,groundAt(st)-(inside?.4:0));}
  g.computeVertexNormals();
  const n=p.count;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(.9),3));g.setAttribute('aKind',new T.BufferAttribute(new Float32Array(n).fill(4),1));
  const mesh=new T.Mesh(g,material);mesh.name='mirror-ground';return mesh;
}
function basinFloor(material){
  const mesh=new T.Mesh(new T.CircleGeometry(basin.wall[0]+1,128).rotateX(-Math.PI/2),material);
  mesh.position.set(basin.x,F,basin.z);mesh.name='mirror-basin-floor';return mesh;
}
// The night sky (the Gulf painted dome is hidden with the stock world): deep indigo to a violet horizon glow, moonlit
// cloud banks (low-frequency, stable in the headset), the moon's halo. Drawn first, behind everything, around the eye.
const SKY_R=2380;
function skyDome(state){
  const m=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms:{clock:state.clock,violet:state.violet},
    vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,violet;varying vec3 vD;${glsl}
      float cloud(vec3 d){vec2 q=d.xz/(d.y+.28)*1.6;return mrFbm(q*.9+vec2(clock*.004,0.))*.65+mrFbm(q*2.3+3.)*.35;}
      void main(){
        vec3 d=normalize(vD);float up=d.y;
        vec3 c=mix(vec3(.11,.10,.25),vec3(.035,.04,.11),smoothstep(-.02,.7,up));
        c=mix(c,vec3(.24,.19,.42),(1.-smoothstep(.0,.2,abs(up-.03)))*.8);
        float m=dot(d,${MOON});
        // Moonlit clouds: banks lit from the moon side, darker undersides away from it.
        if(up>-.05){
          float k=cloud(d),bank=smoothstep(.48,.78,k)*(1.-smoothstep(.55,.9,up));
          vec3 lit=mix(vec3(.16,.15,.30),vec3(.46,.44,.68),pow(max(m,0.),3.)*.8+.2);
          c=mix(c,lit,bank*.75);
          c+=vec3(.5,.5,.75)*pow(max(m,0.),24.)*smoothstep(.5,.7,k)*.35;
        }
        c+=vec3(.42,.42,.66)*pow(max(m,0.),36.)*.55+vec3(.22,.2,.4)*pow(max(m,0.),5.)*.22;
        c=mix(c,c+vec3(.18,.05,.32),violet*.35);
        if(up<-.02)c=mix(c,vec3(.03,.032,.07),smoothstep(-.02,-.2,up));
        gl_FragColor=vec4(c,1.);
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(SKY_R,48,24),m);mesh.name='mirror-sky-dome';mesh.renderOrder=-30;mesh.frustumCulled=false;
  return mesh;
}
function moonMesh(){
  // The huge silver crescent (원안 'huge silver crescent moon', key art): a cratered disc minus an offset disc, the halo.
  // Opaque crescent (alpha test): the halo is the sky dome's own moon glow, so no blended quad.
  const m=new T.ShaderMaterial({depthWrite:false,fog:false,toneMapped:false,
    vertexShader:'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 vU;${glsl}void main(){
      vec2 p=vU*1.6;float r=length(p);float disc=1.-smoothstep(.985,1.,r);
      float bite=1.-smoothstep(.96,1.,length(p-vec2(.34,.2)));
      float lit=disc*(1.-bite);
      float maria=mrFbm(p*3.+2.)*.3;
      vec2 cc=p*7.;vec2 ci=floor(cc),cf=fract(cc)-.5;float crater=step(.6,mrHash(ci))*(1.-smoothstep(.18,.3,length(cf)))*smoothstep(.1,.22,length(cf));
      vec3 c=vec3(.9,.92,1.)*(1.-maria-crater*.25)*lit*(.75+.25*smoothstep(-.9,.6,-p.x+p.y));
      float halo=exp(-max(r-1.,0.)*2.2)*.5*(1.-disc)+disc*bite*.05;
      if(lit<.5)discard;
      gl_FragColor=vec4(c,1.);}`});
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),m);mesh.name='mirror-sky-moon';
  mesh.scale.setScalar(1000);mesh.renderOrder=-5;mesh.frustumCulled=false;
  return mesh;
}
function starField(){
  const count=1100,pos=new Float32Array(count*3),seed=new Float32Array(count);
  for(let i=0;i<count;i++){
    const a=hash(i*1.3)*Math.PI*2,e=.12+Math.pow(hash(i*2.7),.7)*1.3,r=SKY_R-60;
    pos[i*3]=Math.cos(e)*Math.sin(a)*r;pos[i*3+1]=Math.sin(e)*r;pos[i*3+2]=Math.cos(e)*Math.cos(a)*r;seed[i]=hash(i*5.1);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('seed',new T.BufferAttribute(seed,1));
  // Opaque points (no blended layer): round, dimmed by their colour.
  const m=new T.ShaderMaterial({depthWrite:false,fog:false,
    vertexShader:`attribute float seed;varying float vA;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*mv;vA=.3+.6*seed;gl_PointSize=1.2+seed*1.6;}`,
    fragmentShader:'varying float vA;void main(){vec2 c=gl_PointCoord-.5;float r=dot(c,c);if(r>.25)discard;gl_FragColor=vec4(vec3(.82,.86,1.)*vA*(1.-r*3.),1.);}'});
  const pts=new T.Points(g,m);pts.name='mirror-sky-stars';pts.frustumCulled=false;pts.renderOrder=-6;return pts;
}
function backdrop(){
  // Obsidian spires and ridges on a ring around the eye (2.15~2.32 km: beyond every reachable point, inside the far
  // plane, no parallax pop), unfogged, indigo at the foot to a moonlit lavender edge.
  const geos=[],col=new T.Color(),foot=new T.Color(0x0a0c1c),crest=new T.Color(0x2f2e52),haze=new T.Color(0x191c38);
  const add=g=>{const n=g.attributes.position.count,c=new Float32Array(n*3),p=g.attributes.position;
    for(let i=0;i<n;i++){const y=p.getY(i);col.copy(foot).lerp(crest,T.MathUtils.smoothstep(y,260,700)*.8).lerp(haze,.4*(1-T.MathUtils.smoothstep(y,40,320)));col.toArray(c,i*3);}
    g.setAttribute('color',new T.BufferAttribute(c,3));geos.push(g.index?g.toNonIndexed():g);};
  for(let k=0;k<64;k++){
    const a=k/64*Math.PI*2+hash(k)*.06,r=2150+hash(k*3.1)*170,h=320+hash(k*5.7)*520,base=h*(.24+.22*hash(k*2.3));
    const g=new T.ConeGeometry(base,h,4+Math.floor(hash(k*7.7)*3),1);
    g.rotateY(hash(k*9.1)*3);g.translate(Math.sin(a)*r,h/2-60,Math.cos(a)*r);add(g);
  }
  const mat=new T.MeshBasicMaterial({vertexColors:true,fog:false});
  const mesh=new T.Mesh(mergeGeometries(geos),mat);mesh.name='mirror-backdrop-panorama';mesh.frustumCulled=false;
  for(const g of geos)g.dispose();
  return mesh;
}
// Mirrored silhouettes (원안 '적기의 모습이 사방에 반사'): a soft frame shape on a camera-facing quad, additive.
function ghostMaterial(){
  return new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:`attribute vec3 instanceTint;varying vec2 vU;varying vec3 vT;varying float vD;void main(){vU=uv;vT=instanceTint;
      vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec2 vU;varying vec3 vT;varying float vD;void main(){
      vec2 p=vU*2.-1.;
      float torso=1.-smoothstep(.0,.08,length(max(abs(p-vec2(0.,.1))-vec2(.22,.32),0.)));
      float head=1.-smoothstep(.0,.06,length(p-vec2(0.,.56))-.1);
      float wings=1.-smoothstep(.0,.1,length(max(abs(vec2(abs(p.x)-.48,p.y-.24))-vec2(.2,.06),0.)));
      float legs=1.-smoothstep(.0,.06,length(max(abs(vec2(abs(p.x)-.12,p.y+.55))-vec2(.07,.28),0.)));
      float a=max(max(torso,head),max(wings*.8,legs*.9));
      a*=.55*smoothstep(8.,16.,vD);
      gl_FragColor=vec4(vT*a,a);}`});
}
// Instanced FX helpers.
function lines(name,count,material){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function lineMaterial(){
  const material=new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 mrView;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nmrView=mvPosition.xyz;');
    shader.fragmentShader='varying vec3 mrView;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float range=length(mrView);diffuseColor.a*=mix(.26,.8,smoothstep(8.,16.,range))*smoothstep(1.,3.,range);`);
  };
  return material;
}
const up=new T.Vector3(0,1,0),dir=new T.Vector3(),tint=new T.Color();
function link(mesh,a,b,width,color,strength=1){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  dir.set(b.x-a.x,b.y-a.y,b.z-a.z);const len=dir.length();if(len<.01)return;
  identity.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);identity.quaternion.setFromUnitVectors(up,dir.normalize());
  identity.scale.set(width,len,width);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
function rings(name,count,color,opacity){
  const mesh=new T.InstancedMesh(new T.RingGeometry(.92,1,96).rotateX(-Math.PI/2),glowMaterial(color,opacity),count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function ringAt(mesh,x,y,z,r,rx=0,ry=0){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  identity.position.set(x,y,z);identity.rotation.set(rx,ry,0);identity.scale.set(r,1,r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count++,identity.matrix);
}
// Mirror planes the frames reflect in: the corridor panes and the canyon's leaning slabs (centre, normal, extents).
const mirrorPlanes=[
  ...panes.map(p=>{const n=new T.Vector3(Math.sin(p.ry),0,Math.cos(p.ry)),u=new T.Vector3(Math.cos(p.ry),0,-Math.sin(p.ry));
    return {c:new T.Vector3(p.x,p.y,p.z),n,u,v:new T.Vector3(0,1,0),hu:p.w/2,hv:p.h/2,pad:p.d/2};}),
  ...leaners.map(l=>{const e=new T.Euler(l.rx,l.ry,l.rz),n=new T.Vector3(0,1,0).applyEuler(e),u=new T.Vector3(1,0,0).applyEuler(e);
    return {c:new T.Vector3(l.x,l.y,l.z),n,u,v:new T.Vector3(0,0,1),hu:l.w/2,hv:l.d/2,pad:l.h/2};}),
];

export function attachMirror(root,stage){
  const group=new T.Group();group.name='mirror-canyon';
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
  const state={clock:{value:0},violet:{value:0},ripple:{value:0},ward:{value:0}};
  const surface=surfaceMaterial(state),emit=emitterMaterial(),floor=floorMaterial(state);
  const materials={solid:surface,emit};
  const ground=canyonGround(surface),mirrorFloor=basinFloor(floor);
  // Cliffs: rock boxes (the same numbers as the blocks). The red channel carries the crest height for the panel band.
  // (Four batches of the same family: the collider tooling samples each mesh in one pass.)
  const quarter=Math.ceil(cliffs.length/4);
  for(let q=0;q<4;q++)batch(group,'mirror-cliffs',materials,b=>{
    for(const c of cliffs.slice(q*quarter,(q+1)*quarter)){
      const crest=Math.min(c.h,groundAt(station(c.z))+210)/400;
      b.box(...boxOf(c,new T.Color(crest,0,0).getHex(),0));
    }
  });
  const rock=batch(group,'mirror-cliff-lamps',materials,b=>{
    // Crest lamps: a lavender hazard line along the wall tops of the throat and teal service lights in the canyon.
    for(const c of cliffs)if(c.row===0&&c.side&&station(c.z)>40){
      const x=c.side*(c.inner+.2),y=groundAt(station(c.z))+(station(c.z)>throat.s0?24:16);
      b.box(x,y,c.z,.3,.35,22,station(c.z)>throat.s0?0xa78bfa:0x5eead4,0,'emit');
    }
  });
  // Zone A leaning slabs: one instanced draw, each instance a tilted box (colliders from the drawn scene).
  const leanMesh=instanced('mirror-leaners',new T.BoxGeometry(1,1,1),surface,leaners.map(l=>matrixOf(l.x,l.y,l.z,l.w,l.h,l.d,l.rx,l.ry,l.rz)),1);
  // Corridor panes: turned boxes.
  const paneMesh=instanced('mirror-panes',new T.BoxGeometry(1,1,1),surface,panes.map(p=>matrixOf(p.x,p.y,p.z,p.w,p.h,p.d,0,p.ry,0)),1);
  // Lit edges of the slabs and panes (flush strips, unlit).
  const edges=batch(group,'mirror-edges',materials,b=>{
    for(const l of leaners){
      const e=new T.Euler(l.rx,l.ry,l.rz),u=new T.Vector3(1,0,0).applyEuler(e),nn=new T.Vector3(0,1,0).applyEuler(e);
      for(const sz of [-1,1]){
        const p=new T.Vector3(l.x,l.y,l.z).addScaledVector(nn,l.h/2+.05);p.z+=sz*(l.d/2-.4);
        b.box(p.x,p.y,p.z,l.w*.96,.18,.25,0x5eead4,0,'emit',0,0,l.rz);
      }
      const head=new T.Vector3(l.x,l.y,l.z).addScaledVector(u,l.w/2-.4).addScaledVector(nn,l.h/2+.05);
      b.box(head.x,head.y,head.z,.3,.2,l.d*.9,0xa78bfa,0,'emit',0,0,l.rz);
    }
    for(const p of panes){
      const c=Math.cos(p.ry),s=Math.sin(p.ry);
      for(const side of [-1,1]){
        const off=side*(p.w/2-.3);
        for(const face of [-1,1])b.box(p.x+c*off+s*face*(p.d/2+.04),p.y,p.z-s*off+c*face*(p.d/2+.04),.22,p.h*.96,.08,side<0?0xa78bfa:0x5eead4,0,'emit',p.ry);
      }
      b.box(p.x,p.y+p.h/2+.06,p.z,p.w*.94,.12,.3,0xc4b5fd,0,'emit',p.ry);
    }
  });
  // Data platters (Gulf MIRROR TRACK): discs, spindles and read-head pylons (cylinders), read-head arms (blocks).
  const platterDisc=instanced('mirror-platter-disc',new T.CylinderGeometry(1,1,1,48),surface,platters.map(p=>matrixOf(p.x,p.top-p.thick/2,p.z,p.r,p.thick,p.r)),2);
  const platterPost=instanced('mirror-platter-post',new T.CylinderGeometry(1,1,1,12),surface,platters.flatMap(p=>[
    matrixOf(p.x,(p.ground+p.top-p.thick)/2-.5,p.z,p.spindle,p.top-p.thick-p.ground+1,p.spindle),
    matrixOf(p.pylon.x,(p.ground+p.pylon.top)/2-.5,p.pylon.z,p.pylon.r,p.pylon.top-p.ground+1,p.pylon.r)]),3);
  const platterTrim=batch(group,'mirror-platter-trim',materials,b=>{
    for(const p of platters){
      b.box(...boxOf(p.head,0x2b3240,3));
      b.geometry(new T.TorusGeometry(p.r-.6,.18,6,64).rotateX(Math.PI/2),0x2dd4bf,0,'emit',p.x,p.top+.05,p.z);
      b.geometry(new T.TorusGeometry(p.r*.45,.1,6,48).rotateX(Math.PI/2),0x99f6e4,0,'emit',p.x,p.top+.05,p.z);
      b.box(p.head.x-(p.pylon.x>p.x?12:-12),p.head.bottom-.15,p.head.z,1.6,.3,1.6,0x5eead4,0,'emit');
      b.box(p.pylon.x,p.pylon.top+.4,p.pylon.z,.8,.8,.8,0xa78bfa,0,'emit');
    }
  });
  // Beacons: bases (blocks) and masts (dynamic; a destroyed one hides).
  const beaconBases=batch(group,'mirror-beacon-base',materials,b=>{for(const be of beacons){b.box(...boxOf(be.base,0x1c212b,3));
    b.box(be.x,be.base.h-.6,be.z,7.3,.3,7.3,0xf5b041,0,'emit');}});
  const masts=beacons.map(be=>batch(group,'mirror-beacon-mast-'+be.id.slice(-1),materials,b=>{
    b.box(...boxOf(be.mast,0x2a2f3a,3));
    for(let y=be.mast.bottom+3;y<be.mast.h;y+=5)b.box(be.x,y,be.z,3.3,.25,3.3,0xf5b041,0,'emit');
  }));
  // The basin gate (dynamic door) and its lintel; the seal leaves (dynamic).
  const lintel=batch(group,'mirror-gate-lintel',materials,b=>{b.box(...boxOf(gate.lintel,0x151a24,1));
    b.box(gate.lintel.x,gate.lintel.bottom+.4,gate.lintel.z-gate.lintel.d/2-.05,2*throat.half-2,.5,.1,0x5eead4,0,'emit');});
  const door=batch(group,'mirror-gate',materials,b=>{const d=gate.door;b.box(0,0,0,d.w,d.h-d.bottom,d.d,0x10141c,1);
    for(const y of [-18,0,18])b.box(0,y,-d.d/2-.06,d.w*.9,.4,.1,0x5eead4,0,'emit');});
  const leaves=seal.leaves.map(l=>batch(group,'mirror-seal-'+(l.side<0?'w':'e'),materials,b=>{
    b.box(0,0,0,l.w,l.h-l.bottom,l.d,0x0e1119,1);
    b.box(-l.side*(l.w/2-.3),0,-l.d/2-.06,.3,l.h-l.bottom-4,.1,0xa78bfa,0,'emit');
    b.box(-l.side*(l.w/2-.3),0,l.d/2+.06,.3,l.h-l.bottom-4,.1,0xa78bfa,0,'emit');
  }));
  // The low rim (key art): faceted obsidian ring (turned boxes), its teal band at +13 m and a lavender foot line.
  const craterMesh=instanced('mirror-crater',new T.BoxGeometry(1,1,1),surface,crater.map(c=>matrixOf(c.x,(c.bottom+c.h)/2,c.z,c.w,c.h-c.bottom,c.d,0,c.angle,0)),1);
  const craterLights=batch(group,'mirror-crater-lights',materials,b=>{
    for(const c of crater){
      const r=basin.wall[0]-.08;const x=basin.x+Math.sin(c.angle)*r,z=basin.z+Math.cos(c.angle)*r;
      b.box(x,F+13,z,c.w*.94,.55,.12,0x5eead4,0,'emit',c.angle);
      b.box(x,F+4,z,c.w*.94,.25,.12,0xa78bfa,0,'emit',c.angle);
      if(c.i%3===0)b.box(x,F+8.5,z,.3,8,.12,0x5eead4,0,'emit',c.angle);
      const top=basin.wall[0]+(basin.wall[1]-basin.wall[0])/2;
      b.box(basin.x+Math.sin(c.angle)*top,c.h+.1,basin.z+Math.cos(c.angle)*top,c.w*.9,.12,.3,0x99f6e4,0,'emit',c.angle);
    }
  });
  // The outer crater cliffs (r 300~330): rock under mirror panels, leaning a little; a lavender line on their crests.
  const outerMesh=instanced('mirror-outer',new T.BoxGeometry(1,1,1),surface,outer.map(c=>matrixOf(c.x,(c.bottom+c.h)/2,c.z,c.w,c.h-c.bottom,c.d,c.lean,c.angle,0)),0,(F+150)/400);
  const outerLights=batch(group,'mirror-outer-lights',materials,b=>{
    for(const c of outer){const r=basin.outer[0]-.1;b.box(basin.x+Math.sin(c.angle)*r,c.h-6,basin.z+Math.cos(c.angle)*r,c.w*.8,.4,.12,0x8b7cf6,0,'emit',c.angle);}
  });
  // Six obsidian crystal pillars (hexagonal prisms) with lit seams, a shoulder crown and pointed tips (key art).
  const pillarMesh=instanced('mirror-pillars',new T.CylinderGeometry(1,1.06,1,6,1),surface,pillars.map(p=>matrixOf(p.x,(p.bottom+p.h)/2,p.z,p.r,p.h-p.bottom,p.r,0,p.angle,0)),1);
  const tipMesh=instanced('mirror-pillar-tips',new T.CylinderGeometry(.04,1,1,6,1),surface,pillars.map(p=>matrixOf(p.x,(p.h+p.tip)/2,p.z,p.r,p.tip-p.h,p.r,0,p.angle,0)),1);
  const pillarLights=batch(group,'mirror-pillar-seams',materials,b=>{
    for(const p of pillars){
      for(let k=0;k<6;k++){const a=p.angle+k*Math.PI/3;
        b.box(p.x+Math.sin(a)*(p.r+.02),(p.bottom+p.h)/2,p.z+Math.cos(a)*(p.r+.02),.22,p.h-p.bottom-6,.22,k%2?0x2dd4bf:0x6d5bd0,0,'emit',a);
        // Amber window slits up the faces (key art), and lit tip edges.
        if(k%2===0)for(let y=F+24;y<p.h-10;y+=26)b.box(p.x+Math.sin(a+Math.PI/6)*(p.r*.9+.04),y,p.z+Math.cos(a+Math.PI/6)*(p.r*.9+.04),2.2,.35,.1,0xf5b041,0,'emit',a+Math.PI/6);
        const e0={x:p.x+Math.sin(a)*p.r,y:p.h,z:p.z+Math.cos(a)*p.r},e1={x:p.x,y:p.tip,z:p.z};
        const len=Math.hypot(e1.x-e0.x,e1.y-e0.y,e1.z-e0.z),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(e1.x-e0.x,e1.y-e0.y,e1.z-e0.z).normalize());
        const eu=new T.Euler().setFromQuaternion(q);
        b.box((e0.x+e1.x)/2,(e0.y+e1.y)/2,(e0.z+e1.z)/2,.2,len,.2,0x99f6e4,0,'emit',eu.y,eu.x,eu.z);
      }
      b.geometry(new T.TorusGeometry(p.r+.5,.3,6,6).rotateX(Math.PI/2),0xc4b5fd,0,'emit',p.x,p.h-.5,p.z);
      b.geometry(new T.TorusGeometry(p.r+.6,.25,6,6).rotateX(Math.PI/2),0x2dd4bf,0,'emit',p.x,F+3,p.z);
    }
  });
  // The MIRROR TRACK (Gulf MIRROR TRACK, briefing art): a winding teal light line down the canyon and the corridor.
  const track=batch(group,'mirror-track-lights',materials,b=>{
    let last=null;
    for(let s=-20;s<=throat.s0-8;s+=4){
      const x=trackX(s),pt={x,y:groundAt(s)+.06,z:point(s).z};
      if(last){const dx=pt.x-last.x,dz=pt.z-last.z,len=Math.hypot(dx,dz);
        b.box((pt.x+last.x)/2,(pt.y+last.y)/2,(pt.z+last.z)/2,.45,.06,len+.1,0x5eead4,0,'emit',Math.atan2(dx,dz),Math.atan2(pt.y-last.y,len)*-1);}
      if(s%40===0)b.box(x,pt.y+.05,pt.z,1.4,.1,1.4,0xc4f5ef,0,'emit');
      last=pt;
    }
  });
  // Obsidian rubble along the canyon walls, crystal clusters in the corridor (briefing art), shards at the rim foot
  // (tilted boxes: colliders from the scene).
  const rubbleRows=[],shardRows=[],crystalRows=[];
  for(let k=0;k<54;k++){
    const s=40+k*23+hash(k)*12,side=k%2?1:-1;
    if(s>throat.s0-10)break;
    const x=side*(innerAt(s)-6-hash(k*3.3)*14),g=groundAt(s),size=2+hash(k*5.1)*3.4;
    rubbleRows.push(matrixOf(x,g+size*.32,point(s).z,size*1.3,size*.8,size,hash(k)*.6,hash(k*2.2)*3,hash(k*4.4)*.6));
  }
  for(let k=0;k<30;k++){
    const s=690+k*21+hash(k*1.1)*10,side=k%2?1:-1,g=groundAt(s),h=7+hash(k*2.9)*9;
    if(s>1320)break;
    const x=side*(innerAt(s)-5-hash(k*4.7)*8);
    crystalRows.push(matrixOf(x,g+h*.38,point(s).z,2.6+hash(k)*2,h,2.2+hash(k*3.1)*1.6,(hash(k*5.5)-.5)*.4,hash(k*6.6)*3,(hash(k*7.7)-.5)*.4));
  }
  for(let k=0;k<36;k++){
    const a=(k+.5)/36*Math.PI*2;if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.2)continue;
    const r=basin.wall[0]-3-hash(k*1.9)*3,h=4+hash(k*3.7)*7;
    shardRows.push(matrixOf(basin.x+Math.sin(a)*r,F+h*.42,basin.z+Math.cos(a)*r,1.6+hash(k)*1.4,h,1.2+hash(k*2.1),hash(k*5.3)*.3-.15,a+hash(k)*.8,(hash(k*7.1)-.5)*.35));
  }
  const rubbleMesh=instanced('mirror-rubble',new T.DodecahedronGeometry(.62,0),surface,rubbleRows,5);
  const crystalMesh=instanced('mirror-crystals',new T.OctahedronGeometry(.6,0),surface,crystalRows,1);
  const shardMesh=instanced('mirror-rim-spikes',new T.OctahedronGeometry(.6,0),surface,shardRows,5);
  // The mirror ward over the rim during the duel (where the duel boundary holds): a faint hex lattice, shown near the
  // pilot only (no full-screen layer), rising when the seal shuts.
  // (A 0.7 rad, 90 m tall patch of the cylinder that follows the pilot around the rim: no full-screen transparent layer.)
  const wardArc=.7,wardH=90;
  const ward=new T.Mesh(new T.CylinderGeometry(basin.ward,basin.ward,wardH,24,1,true,-wardArc/2,wardArc),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{rise:state.ward,clock:state.clock,eye:{value:new T.Vector3()}},
    vertexShader:'varying vec3 vW;varying vec2 vU;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform float rise,clock;uniform vec3 eye;varying vec3 vW;varying vec2 vU;void main(){
      float near=1.-smoothstep(18.,46.,distance(vW,eye));float h=(vW.y-${f1(F)})/${f1(limits.ceiling-F)};
      if(h>rise||near<.01)discard;
      vec2 q=vec2(atan(vW.x-(${f1(basin.x)}),vW.z-(${f1(basin.z)}))*38.2,vW.y*.22);q.x+=step(1.,mod(floor(q.y),2.))*.5;vec2 f=abs(fract(q)-.5);
      float hex=1.-smoothstep(.40,.48,max(f.x*1.15+f.y*.5,f.y));
      float a=hex*near*.42*(1.-smoothstep(rise-.06,rise,h))+near*.04;
      gl_FragColor=vec4(mix(vec3(.2,.85,.78),vec3(.62,.5,1.),.5+.5*sin(vW.y*.04+clock)),a);}`}));
  ward.name='mirror-fx-ward-glow';ward.position.set(basin.x,F+wardH/2,basin.z);ward.visible=false;ward.frustumCulled=false;
  // Low cloud banks rolling outside the rim (key art), round soft sprites, faint near the eye.
  const cloudCount=24,clouds=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`varying vec2 vU;varying float vD;void main(){vU=uv*2.-1.;vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec2 vU;varying float vD;void main(){float r=dot(vU,vU);if(r>1.)discard;
      gl_FragColor=vec4(vec3(.36,.35,.54),(1.-r)*(1.-r)*.34*smoothstep(10.,40.,vD));}`}),cloudCount);
  clouds.name='mirror-fx-cloud-glow';clouds.frustumCulled=false;
  const cloudRows=Array.from({length:cloudCount},(_,i)=>{const a=(i+.5)/cloudCount*Math.PI*2+hash(i)*.1,r=200+hash(i*2.3)*90;
    return {x:basin.x+Math.sin(a)*r,z:basin.z+Math.cos(a)*r,y:F+6+hash(i*3.1)*16,size:34+hash(i*4.7)*30};});
  // The sky: the crescent moon, stars, the far obsidian ridges; the night mist.
  const dome=skyDome(state),moon=moonMesh(),stars=starField(),sky=backdrop();
  // FX: the warned drain line (danger red), the drain beam (lavender), cannon reflections (teal), pulses, shards.
  const warn=lines('mirror-fx-warn-laser',3,lineMaterial()),beams=lines('mirror-fx-beam-laser',10,lineMaterial());
  const pulse=rings('mirror-fx-pulse-glow',20,0x5eead4,.7),amber=rings('mirror-fx-amber-glow',16,0xf5b041,.75),violetRings=rings('mirror-fx-violet-glow',10,0x8b5cf6,.32);
  const glints=lines('mirror-fx-glint-flash',4,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  const holoShards=new T.InstancedMesh(new T.BoxGeometry(1,1,1),glowMaterial(0xf8c070,.85),56);holoShards.name='mirror-fx-holo-shards';holoShards.count=0;holoShards.frustumCulled=false;
  const ghostGeo=new T.PlaneGeometry(1,1);
  const ghosts=new T.InstancedMesh(ghostGeo,ghostMaterial(),28);ghosts.name='mirror-fx-reflection-ghosts';ghosts.count=0;ghosts.frustumCulled=false;
  ghostGeo.setAttribute('instanceTint',new T.InstancedBufferAttribute(new Float32Array(28*3),3));
  group.add(ground,mirrorFloor,leanMesh,paneMesh,platterDisc,platterPost,craterMesh,outerMesh,pillarMesh,tipMesh,rubbleMesh,crystalMesh,shardMesh,
    dome,moon,stars,sky,ward,clouds,warn,beams,pulse,amber,violetRings,glints,holoShards,ghosts);
  let closed=false;
  const tmp=new T.Vector3(),eyeV=new T.Vector3(),img=new T.Vector3(),hit=new T.Vector3();
  const tints={glm:new T.Color(0x2dd4bf),decoy:new T.Color(0x2dd4bf),kimi:new T.Color(0xb7a6ff),mimic:new T.Color(0xf5b041),
    scout:new T.Color(0xb7a6ff),drone:new T.Color(0x5eead4)};
  function ghost(x,y,z,size,color,eye){
    if(ghosts.count>=28)return;
    identity.position.set(x,y,z);identity.rotation.set(0,Math.atan2(eye.x-x,eye.z-z),0);identity.scale.set(size*1.25,size*1.6,1);identity.updateMatrix();
    ghosts.setMatrixAt(ghosts.count,identity.matrix);color.toArray(ghostGeo.attributes.instanceTint.array,ghosts.count*3);ghosts.count++;
  }
  return {
    async prepare(){await prepareMirrorKit();},
    update(run){
      if(closed)return;
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.mirror;
      state.clock.value=t;
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      // Sky, stars, the moon and the far ridges stay around the eye (infinitely far; inside the camera's far plane).
      dome.position.set(eye.x,eye.y,eye.z);stars.position.set(eye.x,eye.y,eye.z);sky.position.set(eye.x,F-40,eye.z);
      moon.position.set(eye.x+moonDir.x*2250,eye.y+moonDir.y*2250,eye.z+moonDir.z*2250);moon.lookAt(eye.x,eye.y,eye.z);
      // Gate, seal leaves, beacon masts.
      const g=s?.gate??gate.door;
      door.position.set(g.x,(g.bottom+g.h)/2,g.z);door.scale.set(1,Math.max(.02,(g.h-g.bottom)/(gate.door.h-gate.door.bottom)),1);door.visible=g.h-g.bottom>.6;
      seal.leaves.forEach((l,i)=>{const live=s?.seal?.[i]??l;leaves[i].position.set(live.x,(live.bottom+live.h)/2,live.z);});
      beacons.forEach((be,i)=>{const u=run.units.find(v=>v.id===be.id);masts[i].visible=!(u&&u.hp<=0)&&!run.priorDefeats?.has(be.id);});
      // The ward rises with the seal and holds while the duel runs; the cloud sprites face the eye.
      const wardOn=s?.duelAt!=null&&!run.combatComplete;
      state.ward.value=wardOn?Math.min(1,(t-s.duelAt)/1.6):0;ward.visible=wardOn;
      ward.material.uniforms.eye.value.set(eye.x,eye.y,eye.z);
      ward.rotation.y=Math.atan2(a.x-basin.x,a.z-basin.z);ward.position.y=Math.max(F+wardH/2,Math.min(limits.ceiling-wardH/2,a.y));
      ward.visible=wardOn&&Math.hypot(a.x-basin.x,a.z-basin.z)>basin.ward-50;
      if(Math.hypot(a.x-basin.x,a.z-basin.z)<420){clouds.visible=true;
        cloudRows.forEach((c,i)=>{identity.position.set(c.x,c.y,c.z);identity.rotation.set(0,Math.atan2(eye.x-c.x,eye.z-c.z),0);
          identity.scale.set(c.size,c.size*.42,1);identity.updateMatrix();clouds.setMatrixAt(i,identity.matrix);});
        clouds.instanceMatrix.needsUpdate=true;}else clouds.visible=false;
      // Mythos: the ripple clock and the violet after-glow.
      const rippleAge=s?.rippleAt!=null?t-s.rippleAt:0;
      state.ripple.value=rippleAge;state.violet.value=s?.rippleAt!=null?Math.min(1,rippleAge/2.5):0;
      // FX.
      warn.count=beams.count=glints.count=pulse.count=amber.count=violetRings.count=holoShards.count=ghosts.count=0;
      const shot=run.announcedShots?.find(r=>r.id===drainShotId);
      if(shot?.line){
        const end=sniperLineEnd(shot.line,eye,6),style=sniperLineStyle(shot.line,shot.blink);
        if(end)link(warn,shot.line.start,end,style.width*1.8,0xff4a3a,style.strength);
        link(glints,shot.line.start,{...shot.line.start,y:shot.line.start.y+.01},1.4+Math.sin(t*20),0xc4b5fd,1);
      }
      // Cannon reflections from the decoys (holograms: tracer lines only).
      for(const r of s?.reflections??[]){const age=run.time-r.at;if(age>.35)continue;
        const k=1-age/.35,from=r.from,to={x:from.x+r.dir.x*90,y:from.y+r.dir.y*90,z:from.z+r.dir.z*90};
        link(beams,from,to,.35,0x5eead4,.8*k);}
      // Pulses: jam and scan (teal), decoy split (emerald), unmask and beacon (amber).
      for(const e of s?.effects??[]){
        const age=t-e.at;if(age>1.5)continue;
        if(e.type==='unmask'||e.type==='beacon')ringAt(amber,e.pos.x,e.pos.y,e.pos.z,3+age*(e.type==='unmask'?60:30),Math.PI/2,Math.atan2(eye.x-e.pos.x,eye.z-e.pos.z));
        else ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,3+age*(e.type==='scan'?90:e.type==='decoy'?50:70));
      }
      // The hologram: amber scan rings climbing the forged Claude; beacons broadcast their forged call (rings).
      const mimic=run.units.find(u=>u.id===mimicId&&u.hp>0&&!u.departed);
      if(mimic)for(let k=0;k<3;k++){const ph=(t*.6+k/3)%1;ringAt(amber,mimic.x,mimic.y+ph*12,mimic.z,5.2-ph*1.4);}
      for(const be of beacons){const u=run.units.find(v=>v.id===be.id);if(!u||u.hp<=0||run.priorDefeats?.has(be.id))continue;
        if(Math.hypot(be.x-a.x,be.z-a.z)>420)continue;
        const lit=u.revealed?1:.35;for(let k=0;k<2;k++){const ph=(t*.5+k/2)%1;if(lit>.5||k===0)ringAt(amber,be.x,be.top+1.5,be.z,1.5+ph*(u.revealed?14:6));}}
      // Unmask shards: amber and teal glass flying off the hologram.
      if(s?.shards&&t-s.shards.at<2.6){
        const age=t-s.shards.at;
        for(let i=0;i<56;i++){
          const ang=i*2.39996,el=(hash(i)-.3)*1.6,v=9+hash(i*3.3)*16;
          identity.position.set(s.shards.x+Math.cos(ang)*Math.cos(el)*v*age,s.shards.y+Math.sin(el)*v*age-4.9*age*age,s.shards.z+Math.sin(ang)*Math.cos(el)*v*age);
          identity.rotation.set(age*4+i,age*3,i);const sz=(.5+hash(i*5.1)*1.4)*Math.max(0,1-age/2.6);identity.scale.set(sz,sz*.08,sz*.7);identity.updateMatrix();
          holoShards.setMatrixAt(holoShards.count++,identity.matrix);
        }
      }
      // Drain beam: on a hit, a lavender ribbon flows from the pilot to Kimi for half a second.
      const kimi=run.units.find(u=>u.id===kimiId&&u.hp>0&&!u.departed);
      if(kimi&&s?.drainFlowAt!=null&&t-s.drainFlowAt<.6)link(beams,eye,center(kimi),.5,0xa78bfa,1-(t-s.drainFlowAt)/.6);
      // Mythos: violet rings rising off the floor.
      if(rippleAge>0&&rippleAge<12)for(let k=0;k<4;k++){const ph=(rippleAge*.25+k/4)%1;ringAt(violetRings,basin.x,F+.3+ph*2,basin.z,10+ph*150);}
      // Mirrored silhouettes: frames in the basin on the floor; scouts and drones in the panes and slabs they face.
      const inBasin=Math.hypot(a.x-basin.x,a.z-basin.z)<basin.radius+40;
      eyeV.set(eye.x,eye.y,eye.z);
      for(const u of run.units){
        if(u.hp<=0||u.departed)continue;
        const kind=u.type,tc=tints[kind];if(!tc)continue;
        const size=(u.spec.radius??3)*(u.spec.hullScale??1)*1.2;
        if(inBasin&&['glm','kimi','decoy','mimic'].includes(kind)){
          const y=2*F-(u.y+u.center);if(u.y+u.center-F<160)ghost(u.x,y,u.z,size,tc,eye);
          continue;
        }
        if(!['scout','drone'].includes(kind))continue;
        const p=tmp.set(u.x,u.y+u.center,u.z);if(p.distanceTo(eyeV)>170)continue;
        for(const m of mirrorPlanes){
          if(m.c.distanceTo(p)>110)continue;
          const dp=p.clone().sub(m.c).dot(m.n),de=eyeV.clone().sub(m.c).dot(m.n);
          if(dp*de<=0||Math.abs(dp)<m.pad)continue;
          img.copy(p).addScaledVector(m.n,-2*dp);
          const tt=de/(de-img.clone().sub(m.c).dot(m.n));if(!(tt>0&&tt<1))continue;
          hit.copy(eyeV).lerp(img,tt);
          const rel=hit.clone().sub(m.c);if(Math.abs(rel.dot(m.u))>m.hu-1||Math.abs(rel.dot(m.v))>m.hv-1)continue;
          hit.addScaledVector(m.n,Math.sign(de)*(m.pad+.35));
          ghost(hit.x,hit.y,hit.z,size*tt,tc,eye);
        }
      }
      warn.instanceMatrix.needsUpdate=beams.instanceMatrix.needsUpdate=glints.instanceMatrix.needsUpdate=true;
      for(const m of [warn,beams,glints])if(m.instanceColor)m.instanceColor.needsUpdate=true;
      pulse.instanceMatrix.needsUpdate=amber.instanceMatrix.needsUpdate=violetRings.instanceMatrix.needsUpdate=holoShards.instanceMatrix.needsUpdate=true;
      ghosts.instanceMatrix.needsUpdate=true;ghostGeo.attributes.instanceTint.needsUpdate=true;
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const mirrorFieldNames={glmId,kimiId,mimicId,limits};
