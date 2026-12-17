// S19 chapter 19 field (the picture): the holographic media feed highway over the night megacity (원안 2.2).
//   Sky: pitch-black night (#09090B) with violet and teal cloud banks lit from below by the city, sparse stars, far streams
//     of pink hearts and white chat bubbles falling out of the clouds (원안 '하트·좋아요 드론 폭포'; crimson is kept for the
//     badge bombs, which are the danger).
//   City: towers on a grid under the road (window bands in cyan, magenta and amber, rooftop beacons, holo billboards). Every
//     tower inside the flight limits stays under the road-recovery line (deck - 75 m): the frame is put back on the road
//     before it could reach them, so they are not colliders; the tall skyline stands outside the limits.
//   The road: a 64 m hologram deck (dark glass with scrolling feed tiles, cyan lane lines, light rails at the edges); in
//     Zone B the whole deck streams back with chevrons at the conveyor speed; the left overpass; light-column piers down to
//     the city; sign gantries with feed screens; the six bell relays' pylons; the broadcast ring at +320 m (rim deck, the
//     projection dish, a hovering band of screens on six masts).
//   The Smile Mask's luminous egg (a smooth emissive shell with the mint crescent smile) rides on the mask unit; its glow.
//   FX: the badge bombs' strike rings and beam columns, the bursts, the dopamine pulse ripples, the golden drones' shields,
//     Qwen's Bao Bits (they orbit her and cut a drone's road with orange beams), the like drones' arm rings.
// S2 surface (fake bevel, per-material reflection, wear), no dynamic lights (emissive and additive only), no post.
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {center} from '../engine/space.mjs';
import {goldenIds,goldenRules,maskEye,maskId,maskRules,qwenId} from './feed-combat.mjs';
import {prepareFeedKit,maskSize} from './feed-kit.mjs';
import {cityFloor,conveyor,feedPoint,gantries,heightAt,limits,overpass,overpassLift,overpassSide,piers,relays,ring,ringPylons,roadHalf,routeEnd,
  routeStart} from './feed-layout.mjs';

const identity=new T.Object3D();
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const f1=v=>Number(v).toFixed(1);
const keyDir=new T.Vector3(.36,.42,-.83).normalize();
const KEY=`vec3(${keyDir.x.toFixed(4)},${keyDir.y.toFixed(4)},${keyDir.z.toFixed(4)})`;
const glsl=`
float fdHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float fdNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(fdHash(i),fdHash(i+vec2(1,0)),f.x),mix(fdHash(i+vec2(0,1)),fdHash(i+vec2(1,1)),f.x),f.y);}
float fdFbm(vec2 p){return fdNoise(p)*.55+fdNoise(p*2.13+7.)*.3+fdNoise(p*4.7+3.)*.15;}
float fdEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
// The night a glossy surface sees: black zenith, violet-teal banks, the city's magenta-amber glow low on the horizon.
vec3 fdSky(vec3 r){
  float up=clamp(r.y,-1.,1.);
  vec3 c=mix(vec3(.10,.06,.16),vec3(.015,.012,.03),smoothstep(.0,.7,up));
  c+=vec3(.20,.06,.16)*(1.-smoothstep(-.05,.25,up))*.8+vec3(.18,.10,.03)*(1.-smoothstep(-.1,.08,up))*.6;
  c*=.8+.4*fdNoise(r.xz/(abs(r.y)+.25)*2.);
  if(up<0.)c=mix(vec3(.10,.05,.12),vec3(.04,.03,.07),clamp(-up*2.,0.,1.));
  return c;
}
`;
function eyeClip(material,tag){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
  };
  material.customProgramCacheKey=()=>key+'-feed-'+tag;
  return material;
}
// --- the S2 surface --------------------------------------------------------------------------------------------------
// aKind: 0 hologram deck (uv = side m, station m), 1 city tower (world pattern), 2 dark structural steel (gantries, piers,
// pylons, ring frame), 3 light (vertex colour, emissive), 4 ring rim deck (uv = arc m, radius m), 5 feed screens (uv in the
// panel, the red channel picks the content), 6 the projection dish (uv = disc metres).
function surfaceMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:.2});
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{fdClock:state.clock,fdBelt:state.belt,fdPulse:state.pulse});
    shader.vertexShader='attribute float aKind;varying float fdKind;varying vec3 fdWorld;varying vec3 fdN;varying vec2 fdUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfdKind=aKind;fdUv=uv;')
        .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 fdW=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        fdW=instanceMatrix*fdW;
        #endif
        fdWorld=(modelMatrix*fdW).xyz;
        mat3 fdM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
        fdM=fdM*mat3(instanceMatrix);
        #endif
        fdN=normalize(fdM*objectNormal);`);
    shader.fragmentShader='uniform float fdClock,fdBelt,fdPulse;varying float fdKind;varying vec3 fdWorld;varying vec3 fdN;varying vec2 fdUv;\nvec3 fdGlow;float fdRough,fdMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=fdWorld,n=normalize(fdN),an=abs(n);float kind=floor(fdKind+.5);float tone=diffuseColor.r;
      vec3 v=normalize(w-cameraPosition);float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
      vec3 refl=fdSky(reflect(v,n));
      fdGlow=vec3(0.);fdRough=.6;fdMetal=.2;
      vec3 c=diffuseColor.rgb;
      float distE=length(w-cameraPosition),far=smoothstep(200.,1100.,distE);
      if(kind<.5){
        // The hologram deck: dark glass, feed tiles that scroll along the road (the conveyor stretch faster, backward,
        // with chevrons), cyan lane lines every 8 m, a bright light rail at each edge; the top only (the sides are steel).
        float side=fdUv.x,s=fdUv.y;
        float top=step(.6,n.y);
        float belt=fdBelt*smoothstep(${f1(conveyor.from)},${f1(conveyor.from+conveyor.ease)},s)*(1.-smoothstep(${f1(conveyor.to-conveyor.ease)},${f1(conveyor.to)},s));
        float scroll=s+fdClock*(belt>.01?belt:-2.2);
        vec2 tile=vec2(side/6.,scroll/4.);vec2 ti=floor(tile),tf=fract(tile);
        float pick=fdHash(ti+vec2(13.,7.));
        float frameT=1.-smoothstep(.0,.06,min(min(tf.x,1.-tf.x),min(tf.y,1.-tf.y)));
        vec3 tint=mix(vec3(.30,.18,.85),vec3(.10,.75,.95),step(.55,pick));
        tint=mix(tint,vec3(.95,.45,.85),step(.9,pick));
        float lit=(.12+.5*step(.7,pick)*(.6+.4*sin(fdClock*1.7+pick*30.)))*(1.-far*.6);
        c=vec3(.018,.016,.04)+refl*(.08+.6*fres);
        fdGlow+=tint*(lit*(1.-frameT)*.55+frameT*.10)*top;
        // Glyph rows inside the lit tiles (feed posts: a bar and a dot).
        float glyph=step(.7,pick)*step(.25,tf.y)*step(tf.y,.33)*step(.15,tf.x)*step(tf.x,.15+.6*fdHash(ti+3.));
        fdGlow+=vec3(.9,.95,1.)*glyph*.35*top*(1.-far);
        float lane=1.-smoothstep(.0,.18,fdEdge(side+${f1(roadHalf)},8.));
        float dash=step(.45,fract(scroll/12.));
        fdGlow+=vec3(.15,.85,1.)*lane*dash*.9*top*step(abs(side),${f1(roadHalf-1.5)});
        float rail=smoothstep(${f1(roadHalf-2.2)},${f1(roadHalf-.6)},abs(side));
        fdGlow+=mix(vec3(.15,.8,1.),vec3(.95,.4,1.),step(0.,side))*rail*(.8+.2*sin(s*.2-fdClock*6.))*top;
        // The conveyor's chevrons (pointing back down the road), moving with the deck.
        float chev=fract((scroll+abs(side)*.6)/9.);
        fdGlow+=vec3(.25,.95,.85)*belt/9.*smoothstep(.0,.08,chev)*(1.-smoothstep(.12,.2,chev))*step(abs(side),${f1(roadHalf-3.)})*top*.9;
        c+=vec3(.05,.04,.09)*(1.-top);
        fdRough=mix(.12,.5,frameT);fdMetal=.3;
      }else if(kind<1.5){
        // City towers: dark facades, window bands (cyan, magenta, amber), a few dark floors, rooftop rims.
        // Fewer, larger windows in lit floors (whole office floors on or off, a few lit columns), a sign band every 60 m,
        // dark facades between: the city reads as towers at night, not as noise.
        vec2 side=an.x>an.z?w.zy:w.xy;
        float floorH=7.,col=floor(side.x/5.),row=floor(w.y/floorH);
        float pane=step(.22,fract(side.x/5.))*step(.3,fract(w.y/floorH))*step(fract(w.y/floorH),.85)*(1.-step(.5,an.y));
        float floorOn=step(.55,fdHash(vec2(row,floor(side.x/40.))+tone*31.));
        float on=floorOn*step(.25,fdHash(vec2(col,row)+tone*13.));
        vec3 hue=mix(mix(vec3(.10,.60,.95),vec3(.95,.30,.78),step(.65,fdHash(vec2(floor(side.x/40.),row*.13)+tone*7.))),vec3(1.,.66,.28),step(.85,fdHash(vec2(row,col)+tone)));
        c=vec3(.025,.022,.04)+refl*.06;
        fdGlow+=hue*pane*on*.42*(1.-far*.35);
        float sign=(1.-smoothstep(.0,1.2,fdEdge(w.y-30.,60.)))*(1.-step(.5,an.y))*step(.7,fdHash(vec2(floor(side.x/60.),floor(w.y/60.))+tone*3.));
        fdGlow+=mix(vec3(.95,.3,.8),vec3(.2,.85,1.),step(.5,fdHash(vec2(floor(side.x/60.),2.)+tone)))*sign*.55;
        c+=vec3(.05,.05,.08)*step(.5,an.y);
        fdRough=.55;fdMetal=.1;
      }else if(kind<2.5){
        // Dark structural steel: panel seams, a fake bevel, a violet sheen, light wear.
        vec2 side=an.x>an.z?w.zy:(an.y>.5?w.xz:w.xy);
        float seam=1.-smoothstep(.0,.05,min(fdEdge(side.x,3.),fdEdge(side.y,2.4)));
        vec2 q=min(fdUv,1.-fdUv);float bevel=1.-smoothstep(.003,.02,min(q.x,q.y));
        c=mix(vec3(.07,.07,.09),vec3(.11,.11,.14),fdNoise(side*.2+tone*5.))*(1.-.35*seam)*(.7+tone*.6);
        c+=bevel*vec3(.14,.13,.18)+refl*(.08+.5*fres);
        c=mix(c,vec3(.16,.15,.17),smoothstep(.65,.95,fdFbm(side*.5))*.3);
        fdRough=mix(.3,.6,seam);fdMetal=.7;
      }else if(kind<3.5){
        // Light (the vertex colour), a gentle shimmer.
        fdGlow+=diffuseColor.rgb*(1.15+.15*sin(fdClock*3.+w.y*.3));
        c=diffuseColor.rgb*.05;fdRough=.4;fdMetal=0.;
      }else if(kind<4.5){
        // The ring's rim deck: dark glass with radial ribs and a running light band round its edges.
        float arc=fdUv.x,rad=fdUv.y,top=step(.6,n.y);
        float rib=1.-smoothstep(.0,.25,fdEdge(arc,9.));
        c=vec3(.02,.018,.045)+refl*(.1+.6*fres);
        fdGlow+=vec3(.95,.45,.95)*rib*.25*top+vec3(.2,.85,1.)*(1.-smoothstep(.0,1.2,min(abs(rad-${f1(ring.inner)}),abs(rad-${f1(ring.outer)}))))*top*(.7+.3*sin(arc*.08-fdClock*4.));
        float feed=step(.75,fdHash(floor(vec2(arc/7.-fdClock*.6,rad/7.))));
        fdGlow+=vec3(.3,.2,.9)*feed*.35*top;
        fdRough=.15;fdMetal=.3;
      }else if(kind<5.5){
        // Feed screens: a scrolling wall of posts (like hearts, bubbles, thumbs) on a dark glass panel.
        vec2 u=fdUv;float pick=tone;
        vec2 cell=vec2(u.x*14.,u.y*4.-fdClock*.4);vec2 ci=floor(cell),cf=fract(cell)-.5;
        float h=fdHash(ci+pick*17.);
        float heart=length(vec2(abs(cf.x)*1.2,cf.y*1.1-abs(cf.x)*.6+.08));
        float icon=1.-smoothstep(.22,.27,heart);
        float bubble=1.-smoothstep(.0,.04,abs(length(cf*vec2(1.,1.4))-.3));
        vec3 ink=h<.35?vec3(1.,.45,.8)*icon:h<.7?vec3(.9,.95,1.)*bubble:vec3(.3,.8,1.)*step(abs(cf.y),.08)*step(abs(cf.x),.35);
        c=vec3(.02,.02,.04)+refl*(.05+.5*fres);
        fdGlow+=(vec3(.10,.07,.22)+ink*.9)*(.9+.1*sin(fdClock*2.+ci.x));
        fdRough=.1;fdMetal=.1;
      }else{
        // The projection dish: concentric rings and spokes turning, notification icons drifting toward the centre.
        vec2 p=fdUv;float r=length(p),a=atan(p.y,p.x);
        float rings=1.-smoothstep(.0,.6,fdEdge(r-fdClock*3.,14.));
        float spokes=1.-smoothstep(.0,.02,abs(fract((a+fdClock*.05)*12./6.28318)-.5)-.48);
        float pulse=fdPulse*(1.-smoothstep(.0,8.,abs(r-mod(fdClock*60.,140.))));
        c=vec3(.015,.012,.035)+refl*(.12+.6*fres);
        fdGlow+=vec3(.55,.25,.95)*rings*.3+vec3(.2,.8,1.)*spokes*.12+vec3(1.,.5,.95)*pulse*.6;
        fdRough=.12;fdMetal=.3;
      }
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fdGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(fdRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(fdMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'feed-surface-s2';
  return eyeClip(m,'surface');
}
const emitterMaterial=()=>eyeClip(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'emit');
// VR glare: additive effects fade near the eye per pixel (0 inside 3 m, at most 0.3 out to 8 m, full from 16 m).
function nearFade(material,tag,[a0,a1,b0,b1]){
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 fdFadeW;'+String.fromCharCode(10)+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 fdFw=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      fdFw=instanceMatrix*fdFw;
      #endif
      fdFadeW=(modelMatrix*fdFw).xyz;`);
    shader.fragmentShader='varying vec3 fdFadeW;'+String.fromCharCode(10)+shader.fragmentShader.replace('#include <dithering_fragment>',`#include <dithering_fragment>
      float fdD=length(fdFadeW-cameraPosition);
      gl_FragColor*=smoothstep(${f1(a0)},${f1(a1)},fdD)*.3+.7*smoothstep(${f1(b0)},${f1(b1)},fdD);`);
  };
  material.customProgramCacheKey=()=>'feed-fade-'+tag;
  return material;
}
const glowMaterial=(color,opacity)=>nearFade(new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide}),'ring',[3,8,8,16]);
function tag(g,tint,kind){
  const n=g.attributes.position.count,c=new Float32Array(n*3),k=new Float32Array(n),col=new T.Color(tint);
  for(let i=0;i<n;i++){col.toArray(c,i*3);k[i]=kind;}
  g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
  if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
  return g;
}
function batch(group,name,materials,build){
  const layers={solid:[],emit:[]};
  const put=(source,layer,tint,kind,x,y,z,rx=0,ry=0,rz=0)=>{
    const g=source.index?source.toNonIndexed():source;if(g!==source)source.dispose();
    tag(g,tint,kind);
    identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(1,1,1);identity.updateMatrix();
    g.applyMatrix4(identity.matrix);layers[layer].push(g);
  };
  const box=(x,y,z,w,h,d,tint,kind=2,layer='solid',ry=0,rx=0,rz=0)=>put(new T.BoxGeometry(w,h,d),layer,tint,kind,x,y,z,rx,ry,rz);
  const geometry=(g,tint,kind=2,layer='solid',x=0,y=0,z=0,rx=0,ry=0,rz=0)=>put(g,layer,tint,kind,x,y,z,rx,ry,rz);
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
function instanced(name,geometry,material,rows,kind,tint=.5){
  const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
  tag(g,new T.Color(tint,0,0).getHex(),kind);
  const mesh=new T.InstancedMesh(g,material,rows.length);mesh.name=name;
  rows.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  return mesh;
}
const matrixOf=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(sx,sy,sz);identity.updateMatrix();return identity.matrix.clone();};
const TONE=v=>new T.Color(v,0,0).getHex();

// --- pieces ---------------------------------------------------------------------------------------------------------
// A road-frame point as an array (side metres, height over the deck).
const at=(s,side,dy=0,lift=0)=>{const p=feedPoint(s,side);return [p.x,p.height+dy+lift,p.z];};
// The deck strip: top (uv = side, s), two side faces and the underside (steel). One merged geometry for the road and one for
// the overpass.
function deckStrip(from,to,leftOf,rightOf,liftOf=()=>0,thick=2.4){
  const side=v=>typeof v==='function'?v:()=>v;leftOf=side(leftOf);rightOf=side(rightOf);
  const pos=[],uv=[],nor=[];
  const quad=(a,b,c,d,ua,ub,uc,ud,nrm)=>{for(const [p,u] of [[a,ua],[b,ub],[c,uc],[a,ua],[c,uc],[d,ud]]){pos.push(...p);uv.push(...u);nor.push(...nrm);}};
  for(let s=from;s<to;s+=10){
    const e=Math.min(to,s+10),ls=liftOf(s),le=liftOf(e);
    const left=leftOf(s),right=rightOf(s),left2=leftOf(e),right2=rightOf(e);
    const a=at(s,left,0,ls),b=at(s,right,0,ls),c=at(e,right2,0,le),d=at(e,left2,0,le);
    // Counter-clockwise seen from outside (front faces): the top faces up, the underside down, the sides outward.
    quad(a,b,c,d,[left,s],[right,s],[right2,e],[left2,e],[0,1,0]);
    const a2=at(s,left,-thick,ls),b2=at(s,right,-thick,ls),c2=at(e,right2,-thick,le),d2=at(e,left2,-thick,le);
    quad(a2,d2,c2,b2,[left,s],[left2,e],[right2,e],[right,s],[0,-1,0]);
    const p=feedPoint(s),nx=Math.cos(p.yaw),nz=Math.sin(p.yaw);
    quad(b,b2,c2,c,[0,0],[0,1],[1,1],[1,0],[nx,0,nz]);
    quad(a,d,d2,a2,[0,0],[1,0],[1,1],[0,1],[-nx,0,-nz]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  // Top faces are hologram (0), the rest steel (2): the shader branches by the normal inside kind 0 (sides darker).
  return g;
}
// The city under the road: towers on a 70 m grid out to ±760 m off the road, kept under the recovery line where the
// frame can fly (deck - 75 m); the far skyline (beyond the limits) rises to 380 m.
function cityRows(){
  const near=[],far=[];
  for(let s=-300;s<=4300;s+=70)for(let k=-12;k<=12;k++){
    const side=k*68+(hash(s*.37+k)-.5)*30;
    if(Math.abs(side)<46)continue;
    const p=feedPoint(Math.min(s,4380),side),deck=heightAt(Math.min(Math.max(s,0),3800));
    const r=hash(s*1.3+k*7.1),w=18+r*26,d=18+hash(k*3.3+s)*26;
    const cap=deck-75-cityFloor;
    const want=40+hash(s*.71+k*1.9)*220*(.35+.65*Math.min(1,Math.abs(side)/400));
    const h=Math.max(10,Math.min(want,cap));
    if(Math.abs(p.x)>limits.x-40||Math.abs(p.z)>limits.z-40)continue;
    near.push(matrixOf(p.x,cityFloor+h/2,p.z,w,h,d,0,feedPoint(s).yaw,0));
  }
  // The skyline stands outside the flight limits on both sides (|x| > 900) and past both ends of the road.
  for(let i=0;i<220;i++){
    const side=i%2?1:-1,x=side*(900+hash(i)*700),z=-2700+hash(i*1.9)*5400;
    const h=120+hash(i*3.1)*300;far.push(matrixOf(x,cityFloor+h/2,z,40+hash(i*1.7)*50,h,40+hash(i*2.3)*50,0,hash(i*4.3)*3,0));
  }
  for(let i=0;i<40;i++){
    const end=i%2?1:-1,x=-700+hash(i*5.1)*1400,z=end*(limits.z+80+hash(i*6.7)*500);
    const h=120+hash(i*7.3)*280;far.push(matrixOf(x,cityFloor+h/2,z,40+hash(i*8.1)*50,h,40+hash(i*9.7)*50,0,hash(i*2.9)*3,0));
  }
  return {near,far};
}
// The sky round the eye: black zenith, violet-teal cloud banks lit from below, stars, the far streams of falling hearts
// and bubbles, the city glow on the horizon; the mask's glow when it is up (direction uniform).
const SKY_R=1500;
function skyDome(state){
  const m=new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms:{clock:state.clock,maskDir:state.maskDir,maskOn:state.maskOn},
    vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float clock,maskOn;uniform vec3 maskDir;varying vec3 vD;${glsl}
      void main(){
        vec3 d=normalize(vD);float up=d.y;
        vec3 c=mix(vec3(.08,.05,.13),vec3(.012,.010,.022),smoothstep(-.02,.6,up));
        vec2 q=d.xz/(d.y+.22)*1.3,drift=vec2(clock*.004,clock*.0015);
        float mass=fdFbm(q*1.1+drift),lump=fdFbm(q*3.0+5.+drift*1.6),grain=fdNoise(q*12.+drift*3.);
        float deck=smoothstep(.02,.45,up);
        // Cloud banks: violet and teal undersides lit by the city, darker cores.
        vec3 under=mix(vec3(.26,.10,.30),vec3(.06,.20,.26),fdNoise(q*.6+2.));
        c=mix(c,under*.9,smoothstep(.42,.75,mass)*.75*(1.-smoothstep(.55,.9,up)));
        c=mix(c,vec3(.02,.015,.035),smoothstep(.62,.85,lump)*.6*deck);
        c*=.85+.3*grain;
        // Stars in the clear gaps.
        float star=step(.9975,fdHash(floor(d.xz/(d.y+1.2)*900.)))*smoothstep(.15,.5,up)*(1.-smoothstep(.45,.7,mass));
        c+=vec3(.8,.85,1.)*star*.8;
        // The city's glow low on the horizon (magenta, amber, cyan in patches).
        float az=atan(d.x,d.z);
        float glow=1.-smoothstep(-.06,.22,up);
        c+=mix(vec3(.30,.07,.22),vec3(.28,.16,.05),fdNoise(vec2(az*3.,1.)))*glow*.9+vec3(.04,.18,.22)*glow*fdNoise(vec2(az*7.,3.))*.5;
        // Far streams of falling hearts and bubbles (pink and white glyph dots in slanted columns).
        float col=floor(az*60.);float lane=step(.86,fdHash(vec2(col,4.)));
        float fall=fract(up*14.+clock*(.08+.06*fdHash(vec2(col,9.)))+fdHash(vec2(col,2.)));
        float glyphDot=(1.-smoothstep(.02,.05,abs(fall-.5)))*(1.-smoothstep(.0,.006,abs(fract(az*60.)-.5)-.003));
        c+=mix(vec3(1.,.45,.8),vec3(.9,.92,1.),step(.5,fdHash(vec2(col,7.))))*glyphDot*lane*smoothstep(-.02,.1,up)*(1.-smoothstep(.35,.6,up))*.55;
        // The mask's glow in the clouds round it.
        float mk=max(dot(d,normalize(maskDir)),0.);
        c+=vec3(1.,.82,.15)*maskOn*(pow(mk,40.)*.9+pow(mk,6.)*.12)*(.6+.4*mass);
        if(up<-.02)c=mix(c,vec3(.05,.03,.07),smoothstep(-.02,-.3,up));
        gl_FragColor=vec4(c,1.);
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(SKY_R,48,24),m);mesh.name='feed-sky-dome';mesh.renderOrder=-30;mesh.frustumCulled=false;
  return mesh;
}
// The Smile Mask's luminous egg (on the unit): fluorescent yellow from inside, a pearly rim, the mint crescent brows and
// smile on its front; it laughs (the smile widens, the brows bounce) as it leaves.
function maskEgg(state){
  const m=new T.ShaderMaterial({fog:false,uniforms:{clock:state.clock,laugh:state.laugh},
    vertexShader:`varying vec3 vP;varying vec3 vN;varying vec3 vW;void main(){vP=position;vN=normalize(normalMatrix*normal);
      vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float clock,laugh;varying vec3 vP;varying vec3 vN;varying vec3 vW;${glsl}
      float arcBand(vec2 p,vec2 c,float r,float w,float upper){
        vec2 d=p-c;float a=length(d);float side=upper>0.?step(0.,d.y):step(d.y,0.);
        float t=clamp(abs(d.x)/r,0.,1.);
        return (1.-smoothstep(w*(1.-t*.85),w*(1.-t*.85)+.012,abs(a-r)))*side;
      }
      void main(){
        vec3 p=normalize(vP);vec3 v=normalize(vW-cameraPosition);vec3 n=normalize(vN);
        float fres=pow(1.-clamp(abs(dot(n,normalize(cameraPosition-vW))),0.,1.),2.5);
        vec3 c=mix(vec3(1.,.86,.12),vec3(1.,.96,.55),fres*.7);
        c*=.92+.12*fdNoise(p.xy*6.+clock*.2);
        c+=vec3(1.,1.,.9)*pow(max(dot(reflect(v,n),normalize(vec3(-.4,.7,.5))),0.),24.)*.6;
        // The face on the front (-z), mint (#5EEAD4).
        float front=step(p.z,-.1);
        vec2 f=vec2(p.x,p.y)/(1.-p.z*.15);
        float bounce=laugh*.04*sin(clock*14.);
        float brow=arcBand(f,vec2(-.34,.10+bounce),.20,.045,1.)+arcBand(f,vec2(.34,.10+bounce),.20,.045,1.);
        float smile=arcBand(f,vec2(0.,-.02),.34+laugh*.06,.04+laugh*.02,-1.)*step(f.y,-.12);
        float face=clamp(brow+smile,0.,1.)*front;
        c=mix(c,vec3(.36,.92,.83)*1.2,face);
        gl_FragColor=vec4(c*1.25,1.);
      }`});
  const g=new T.SphereGeometry(1,48,32);
  // Egg: a little narrower at the bottom.
  const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);const k=1-.08*Math.max(0,-y);p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k);}
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,m);mesh.name='feed-fx-mask-egg';mesh.scale.set(maskSize.height*.42,maskSize.height*.5,maskSize.height*.38);mesh.visible=false;
  return mesh;
}
function haloSprite(){
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,uniforms:{strength:{value:1}},
    vertexShader:'varying vec2 vU;void main(){vU=uv-.5;vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);mv.xy+=position.xy;gl_Position=projectionMatrix*mv;}',
    fragmentShader:'uniform float strength;varying vec2 vU;void main(){float r=length(vU)*2.;float a=(exp(-r*r*5.)*.55+exp(-r*2.6)*.25)*(1.-smoothstep(.85,1.,r));gl_FragColor=vec4(vec3(1.,.82,.2)*a*strength,a);}'});
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),m);mesh.name='feed-fx-mask-halo';mesh.scale.set(150,150,1);mesh.visible=false;mesh.frustumCulled=false;
  return mesh;
}
// Falling glyphs at mid distance (30~220 m round the eye): pink hearts and white bubbles drifting down past the road.
function glyphRain(state,count){
  const g=new T.PlaneGeometry(1,1);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,fog:false,uniforms:{clock:state.clock,origin:{value:new T.Vector3()}},
    vertexShader:`attribute vec4 seed;uniform float clock;uniform vec3 origin;varying vec2 vU;varying float vK;varying float vA;
      void main(){vU=uv-.5;vK=seed.w;
        vec3 box=vec3(440.,300.,440.);
        vec3 p=seed.xyz*box-box*.5;p.y-=clock*(9.+seed.w*7.);p.x+=sin(clock*.3+seed.x*20.)*6.;
        p=mod(p-origin+box*.5,box)+origin-box*.5;
        vec4 mv=viewMatrix*vec4(p,1.);float d=-mv.z;
        float size=4.+seed.w*5.;mv.xy+=position.xy*size;
        vA=smoothstep(30.,60.,d)*(1.-smoothstep(170.,220.,d))*.75;
        gl_Position=projectionMatrix*mv;if(vA<.01)gl_Position=vec4(0.,0.,2.,1.);}`,
    fragmentShader:`varying vec2 vU;varying float vK;varying float vA;void main(){
        vec2 q=vU*2.;float a;vec3 c;
        if(vK<.55){vec2 h=vec2(abs(q.x)*1.1,q.y*1.15-abs(q.x)*.55+.12);a=1.-smoothstep(.55,.65,length(h));c=vec3(1.,.42,.78);}
        else{float b=length(q*vec2(1.,1.3));a=(1.-smoothstep(.7,.8,b))*(.35+.65*smoothstep(.55,.7,b))+(1.-smoothstep(.0,.15,length(q-vec2(.45,-.7))));c=vec3(.92,.94,1.);}
        if(a<.02)discard;gl_FragColor=vec4(c*1.3,a*vA);}`});
  const geo=new T.InstancedBufferGeometry().copy(g);
  const seeds=new Float32Array(count*4);for(let i=0;i<count;i++){seeds[i*4]=hash(i*1.3);seeds[i*4+1]=hash(i*2.7);seeds[i*4+2]=hash(i*4.1);seeds[i*4+3]=hash(i*5.9);}
  geo.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4));geo.instanceCount=count;
  const mesh=new T.Mesh(geo,m);mesh.name='feed-fx-glyph-rain';mesh.frustumCulled=false;
  return mesh;
}
function lines(name,count,material){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
const up=new T.Vector3(0,1,0),dirV=new T.Vector3(),tint=new T.Color();
function link(mesh,a,b,width,color,strength=1){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  dirV.set(b.x-a.x,b.y-a.y,b.z-a.z);const len=dirV.length();if(len<.01)return;
  identity.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);identity.quaternion.setFromUnitVectors(up,dirV.normalize());
  identity.scale.set(width,len,width);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
function rings(name,count,opacity){
  const mesh=new T.InstancedMesh(new T.RingGeometry(.9,1,96).rotateX(-Math.PI/2),glowMaterial(0xffffff,opacity),count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3).fill(1),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
const nTmp=new T.Vector3();
function ringAt(mesh,x,y,z,r,color=0xffffff,strength=1,normal=null){
  if(mesh.count>=mesh.instanceMatrix.count||r<=.05)return;
  identity.position.set(x,y,z);
  if(normal){nTmp.set(normal.x,normal.y,normal.z).normalize();identity.quaternion.setFromUnitVectors(up,nTmp);}else identity.quaternion.identity();
  identity.scale.set(r,1,r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
// The same surface seen from the other side (an open cylinder's inner face): reversed winding and normals.
function flipped(g){
  const n=g.index?g.toNonIndexed():g.clone();
  for(const attr of Object.values(n.attributes)){
    const a=attr.array,k=attr.itemSize;
    for(let t=0;t<attr.count;t+=3)for(let j=0;j<k;j++){const x=a[(t+1)*k+j];a[(t+1)*k+j]=a[(t+2)*k+j];a[(t+2)*k+j]=x;}
  }
  const nr=n.attributes.normal;for(let i=0;i<nr.count;i++)nr.setXYZ(i,-nr.getX(i),-nr.getY(i),-nr.getZ(i));
  return n;
}
function balls(name,count,material){
  const mesh=new T.InstancedMesh(new T.SphereGeometry(1,12,8),material,count);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3).fill(1),3);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;return mesh;
}
function ballAt(mesh,p,r,color,strength=1){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  identity.position.set(p.x,p.y,p.z);identity.quaternion.identity();identity.scale.setScalar(r);identity.updateMatrix();
  mesh.setMatrixAt(mesh.count,identity.matrix);mesh.setColorAt(mesh.count,tint.setHex(color).multiplyScalar(strength));mesh.count++;
}
// The notification shield round a golden drone: a fresnel shell with a hex grid (additive, pink-white).
function shieldShells(state,count){
  const m=nearFade(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,side:T.DoubleSide,uniforms:{clock:state.clock},
    vertexShader:`varying vec3 vN;varying vec3 vW;varying vec3 vL;void main(){vL=position;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;
      vN=normalize(mat3(modelMatrix*instanceMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float clock;varying vec3 vN;varying vec3 vW;varying vec3 vL;${glsl}void main(){
      float fres=pow(1.-abs(dot(normalize(vN),normalize(cameraPosition-vW))),2.);
      vec2 g=vec2(atan(vL.z,vL.x)*6.,vL.y*9.);vec2 h=abs(fract(g)-.5);float hex=1.-smoothstep(.40,.48,max(h.x,h.y));
      float a=(fres*.55+hex*.18)*(.8+.2*sin(clock*6.+vL.y*12.));
      gl_FragColor=vec4(vec3(1.,.62,.86)*a,a);}`}),'shield',[3,8,8,16]);
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,2),m,count);mesh.name='feed-fx-golden-shield';mesh.count=0;mesh.frustumCulled=false;
  return mesh;
}
const DANGER=0xff3b4a,PINK=0xff7ad1,ORANGE=0xff8a2a,GOLD=0xffd27a,CYAN=0x5ce8ff,TEAL=0x5eead4,WHITE=0xf4f4ff,MAGENTA=0xe879f9;

export function attachFeed(root,stage){
  const group=new T.Group();group.name='feed-highway';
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
  const state={clock:{value:0},belt:{value:conveyor.speed},pulse:{value:0},laugh:{value:0},maskDir:{value:new T.Vector3(0,1,0)},maskOn:{value:0}};
  const surface=surfaceMaterial(state),emit=emitterMaterial(),materials={solid:surface,emit};
  // The road and the overpass (the ground function: not colliders).
  const road=new T.Mesh(tag(deckStrip(routeStart,routeEnd,-roadHalf,roadHalf),.5,0),surface);road.name='feed-deck-road';
  const over=new T.Mesh(tag(deckStrip(overpass.from,overpass.to,s=>overpassSide(s)-overpass.half,s=>overpassSide(s)+overpass.half,overpassLift),.5,0),surface);over.name='feed-deck-overpass';
  // The ring: the rim deck (uv = arc m, radius m), the dish, the walls; the hovering screen band and its masts.
  const ringTop=new T.RingGeometry(ring.inner,ring.outer,128,2).rotateX(-Math.PI/2);
  {const p=ringTop.attributes.position,u=ringTop.attributes.uv;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);u.setXY(i,Math.atan2(x,z)*(ring.inner+ring.outer)/2,Math.hypot(x,z));}}
  const dish=new T.CircleGeometry(ring.inner,96).rotateX(-Math.PI/2);
  {const p=dish.attributes.position,u=dish.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i),p.getZ(i));}
  batch(group,'feed-deck-ring',materials,b=>{
    b.geometry(ringTop,TONE(.5),4,'solid',ring.x,ring.height,ring.z);
    b.geometry(dish,TONE(.5),6,'solid',ring.x,ring.height-ring.dish,ring.z);
    b.geometry(new T.CylinderGeometry(ring.outer,ring.outer-2,3,128,1,true),TONE(.6),2,'solid',ring.x,ring.height-1.5,ring.z);
  });
  // The rim's inner wall: the 8 m step from the dish up to the rim deck (a collider, ring rule: the geometry sits round the
  // mesh origin and the mesh carries the ring's position, so the extractor reads the ring in its own frame).
  const ringWall=new T.Mesh(tag(flipped(new T.CylinderGeometry(ring.inner,ring.inner,ring.dish,128,1,true)),TONE(.55),2),surface);
  ringWall.name='feed-ring-wall';ringWall.position.set(ring.x,ring.height-ring.dish/2,ring.z);group.add(ringWall);
  // The band of screens hovering 26~42 m over the rim on six masts (원안 '거대 원형 방송 링'; the briefing art's screen band).
  const band=new T.CylinderGeometry(ring.outer-1,ring.outer-1,16,128,1,true);
  {const u=band.attributes.uv;for(let i=0;i<u.count;i++)u.setX(i,u.getX(i)*6.);}
  const bandMesh=new T.Mesh(mergeGeometries([tag(band.toNonIndexed(),TONE(.3),5),tag(flipped(band),TONE(.6),5),
    tag(new T.TorusGeometry(ring.outer-1,.7,6,128).rotateX(Math.PI/2).translate(0,8.4,0).toNonIndexed(),TONE(.6),2),
    tag(new T.TorusGeometry(ring.outer-1,.7,6,128).rotateX(Math.PI/2).translate(0,-8.4,0).toNonIndexed(),TONE(.6),2)]),surface);
  bandMesh.name='feed-ring-band';bandMesh.position.set(ring.x,ring.height+34,ring.z);group.add(bandMesh);
  const ringMasts=instanced('feed-ring-masts',new T.CylinderGeometry(2.2,3.2,1,10),surface,ringPylons.map(p=>matrixOf(p.x,(p.bottom+p.h)/2,p.z,1,p.h-p.bottom,1)),2,.55);
  batch(group,'feed-ring-lights',materials,b=>{
    for(const p of ringPylons){b.box(p.x,p.h+1.5,p.z,2.4,3,2.4,0xffd27a,3,'emit');for(let k=1;k<=4;k++)b.box(p.x,p.bottom+k*12,p.z,3.6,.6,3.6,0xe879f9,3,'emit');}
    for(let k=0;k<64;k++){const a=k/64*Math.PI*2;b.box(ring.x+Math.sin(a)*(ring.outer+.2),ring.height-.4,ring.z+Math.cos(a)*(ring.outer+.2),1.4,.6,1.4,k%2?0x5ce8ff:0xe879f9,3,'emit',-a);}
  });
  // Light-column piers from the city to under the deck.
  const pierRows=piers.map(p=>{const top=p.height-3,h=top-cityFloor;return matrixOf(p.x,cityFloor+h/2,p.z,1,h,1);});
  const pierMesh=instanced('feed-piers',new T.CylinderGeometry(3.5,4.4,1,12),surface,pierRows,2,.45);
  batch(group,'feed-pier-lights',materials,b=>{for(const p of piers)for(let k=0;k<4;k++){const y=cityFloor+(p.height-3-cityFloor)*(.2+k*.22);b.box(p.x,y,p.z,9.2,.8,9.2,k%2?0x5ce8ff:0xa78bfa,3,'emit',-p.yaw);}
    // Cross beams under the deck between the twin columns (thin, under the deck: not colliders).
    for(let i=0;i<piers.length;i+=2){const l=piers[i],r=piers[i+1];b.box((l.x+r.x)/2,l.height-4.2,(l.z+r.z)/2,74,1.6,2.2,TONE(.4),2,'solid',-l.yaw);}});
  // Sign gantries (two piers and a beam, with feed screens over the lanes).
  const gantryGeo=mergeGeometries([new T.BoxGeometry(2.2,15.4,2.2).translate(-36,7.7,0),new T.BoxGeometry(2.2,15.4,2.2).translate(36,7.7,0),new T.BoxGeometry(76,1.8,2.4).translate(0,14.1,0)].map(g=>g.toNonIndexed()));
  const gantryMesh=instanced('feed-gantries',gantryGeo,surface,gantries.map(g=>matrixOf(g.x,g.height,g.z,1,1,1,0,-g.yaw,0)),2,.5);
  batch(group,'feed-gantry-screens',materials,b=>{
    for(const [i,g] of gantries.entries())for(const x of [-18,0,18]){
      const p=feedPoint(g.s,x),y=g.height+17.2;
      b.geometry(new T.PlaneGeometry(16,4.4),TONE(hash(i*3+x)),5,'solid',p.x,y,p.z,0,-g.yaw+Math.PI,0);
    }
  });
  // The relays' pylons (the bell head is the unit) and their collars.
  const relayRows=relays.map(d=>{const bottom=d.deck-40,top=d.y-4.6;return matrixOf(d.x,(bottom+top)/2,d.z,1,top-bottom,1);});
  const relayMesh=instanced('feed-relay-pylons',new T.CylinderGeometry(1.6,2.4,1,10),surface,relayRows,2,.5);
  batch(group,'feed-relay-lights',materials,b=>{for(const d of relays){b.box(d.x,d.y-4.8,d.z,5.2,.5,5.2,0xffd27a,3,'emit');b.box(d.x,d.deck+1,d.z,4,.4,4,0xef4444,3,'emit');}});
  // The road's edge light rails and the stud lights (thin: not colliders).
  batch(group,'feed-rails',materials,b=>{
    for(let s=routeStart;s<routeEnd;s+=20)for(const side of [-1,1]){
      const a=feedPoint(s,side*(roadHalf+.3)),e=feedPoint(Math.min(routeEnd,s+20),side*(roadHalf+.3));
      const len=Math.hypot(e.x-a.x,e.height-a.height,e.z-a.z),pitch=Math.atan2(e.height-a.height,Math.hypot(e.x-a.x,e.z-a.z));
      b.box((a.x+e.x)/2,(a.height+e.height)/2+1.1,(a.z+e.z)/2,.25,.25,len,side<0?0x22d3ee:0xe879f9,3,'emit',-a.yaw,pitch);
    }
  });
  const {near,far}=cityRows();
  const cityMesh=instanced('feed-city-towers',new T.BoxGeometry(1,1,1),surface,near,1,.5);
  const skyline=instanced('feed-city-skyline',new T.BoxGeometry(1,1,1),surface,far,1,.7);
  const sky=skyDome(state),egg=maskEgg(state),halo=haloSprite(),rain=glyphRain(state,160);
  const pulse=rings('feed-fx-pulse-glow',96,.85);
  const beams=lines('feed-fx-beam-laser',64,nearFade(new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),'beam',[4,14,14,40]));
  const orbs=balls('feed-fx-orb-glow',48,nearFade(new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}),'orb',[3,8,8,16]));
  const shells=shieldShells(state,3);
  group.add(road,over,ringMasts,pierMesh,gantryMesh,relayMesh,cityMesh,skyline,sky,egg,halo,rain,pulse,beams,orbs,shells);
  let closed=false;
  return {
    async prepare(){await prepareFeedKit();},
    update(run){
      if(closed)return;
      claimScene();
      const t=run.combatComplete?run.flightTime??run.time:run.time,a=run.actor,s=run.feed;
      state.clock.value=t;
      const eye={x:a.x,y:a.y+a.center,z:a.z};
      sky.position.set(eye.x,eye.y,eye.z);
      rain.material.uniforms.origin.value.set(eye.x,eye.y,eye.z);
      pulse.count=beams.count=orbs.count=shells.count=0;
      // The mask: its egg rides on the unit's centre, faces its yaw; the glow and the sky glow follow it.
      const m=run.units.find(v=>v.id===maskId&&!v.departed);
      if(m){
        const c=maskEye(m);
        egg.visible=halo.visible=true;egg.position.set(c.x,c.y,c.z);egg.rotation.y=-m.yaw;
        halo.position.set(c.x,c.y,c.z);
        state.laugh.value=m.maskLaugh??0;
        state.maskOn.value=1;state.maskDir.value.set(c.x-eye.x,c.y-eye.y,c.z-eye.z).normalize();
        halo.material.uniforms.strength.value=.9+.2*Math.sin(t*2.)+(m.maskLaugh??0)*.6;
      }else{egg.visible=halo.visible=false;state.maskOn.value=0;}
      // The badge bombs: the strike ring closing on the spot (crimson: danger), the beam column from the mask, the badge.
      for(const k of s?.bombs??[]){
        if(k.fired)continue;
        const left=Math.max(0,k.fire-t),lead=maskRules.bomb.lead,f=1-left/lead,r=maskRules.bomb.radius;
        ringAt(pulse,k.point.x,k.point.y+.25,k.point.z,r,DANGER,.75*(.7+.3*Math.cos(t*Math.PI*6)));
        ringAt(pulse,k.point.x,k.point.y+.25,k.point.z,Math.max(.3,r*left/lead),DANGER,.6);
        link(beams,k.from,{x:k.point.x,y:k.point.y,z:k.point.z},.25+.5*f,DANGER,.25+.5*f);
        const y=k.from.y+(k.point.y-k.from.y)*f*f;
        ballAt(orbs,{x:k.from.x+(k.point.x-k.from.x)*f,y,z:k.from.z+(k.point.z-k.from.z)*f},2.2,DANGER,1.1);
      }
      // Qwen's Bao Bits: six gold buns orbiting her.
      const q=run.units.find(v=>v.id===qwenId&&v.hp>0&&!v.departed);
      if(q){const c=center(q);for(let i=0;i<6;i++){const ang=t*1.4+i*Math.PI/3;ballAt(orbs,{x:c.x+Math.sin(ang)*9,y:c.y+2+Math.sin(t*2+i)*1.5,z:c.z+Math.cos(ang)*9},.9,GOLD,1);}}
      // The golden drones' notification shields while they are up.
      for(const id of goldenIds){
        const g=run.units.find(v=>v.id===id&&v.hp>0&&!v.departed);
        if(!g||!g.golden||g.golden.state==='blocked'||shells.count>=3)continue;
        const c=center(g);identity.position.set(c.x,c.y,c.z);identity.quaternion.identity();identity.scale.setScalar(g.type==='golden3'?10.5:9.5);identity.updateMatrix();
        shells.setMatrixAt(shells.count++,identity.matrix);
      }
      // Effects (age-limited).
      for(const e of s?.effects??[]){
        const age=t-e.at;if(age>3.5)continue;
        if(e.type==='bomb'&&age<1.3){const k=1-age/1.3;for(let i=0;i<3;i++)ringAt(pulse,e.pos.x,e.pos.y+.3,e.pos.z,3+age*(22+i*9),i?PINK:0xffe0e8,k*(.9-i*.2));}
        else if(e.type==='pulseTell'&&age<maskRules.pulse.tell+.2){
          const k=age/maskRules.pulse.tell;for(let i=0;i<3;i++)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,maskSize.radius*(1.2+i*.5+k*1.5),MAGENTA,.6*(1-k*.4),{x:a.x-e.pos.x,y:a.y-e.pos.y,z:a.z-e.pos.z});}
        else if(e.type==='pulse'&&age<maskRules.pulse.seconds){
          const m2=run.units.find(v=>v.id===maskId);if(m2){const c=maskEye(m2);
            for(let i=0;i<4;i++){const f=((age*1.2+i*.25)%1);link(beams,{x:c.x+(eye.x-c.x)*f,y:c.y+(eye.y-c.y)*f,z:c.z+(eye.z-c.z)*f},{x:c.x+(eye.x-c.x)*Math.min(1,f+.06),y:c.y+(eye.y-c.y)*Math.min(1,f+.06),z:c.z+(eye.z-c.z)*Math.min(1,f+.06)},.6,MAGENTA,.8*(1-f*.5));}}}
        else if(e.type==='block'&&age<goldenRules.block.seconds){
          // Bao Bits cut the road: six buns ring the drone, orange beams cross in front of it.
          const g=run.units.find(v=>v.id===e.id&&v.hp>0);if(g){const c=center(g);
            for(let i=0;i<6;i++){const ang=i*Math.PI/3+t*.8,p={x:c.x+Math.sin(ang)*13,y:c.y+((i%3)-1)*5,z:c.z+Math.cos(ang)*13};
              ballAt(orbs,p,1,GOLD,1.1);const o={x:c.x+Math.sin(ang+Math.PI*.66)*13,y:c.y+(((i+2)%3)-1)*5,z:c.z+Math.cos(ang+Math.PI*.66)*13};
              link(beams,p,o,.35,ORANGE,.9*(1-age/goldenRules.block.seconds*.5));}
            if(age<.5&&e.from)link(beams,e.from,c,.5,ORANGE,1-age/.5);}}
        else if(e.type==='arm'&&age<.8){ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,3+age*2,DANGER,.8,{x:a.x-e.pos.x,y:a.y-e.pos.y,z:a.z-e.pos.z});}
        else if(e.type==='burst'&&age<.9){for(let i=0;i<2;i++)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,2+age*(14+i*6),i?PINK:WHITE,1-age/.9);}
        else if(e.type==='wake'&&age<1.6)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,6+age*24,GOLD,1-age/1.6);
        else if(e.type==='arrive'&&age<2.4)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,maskSize.radius+age*60,0xfff3a8,1-age/2.4);
        else if(e.type==='depart'&&age<3)for(let i=0;i<3;i++)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,maskSize.radius*(1+i*.4)+age*30,i%2?MAGENTA:0xfff3a8,1-age/3,{x:0,y:0,z:1});
        else if(e.type==='relay'&&age<1)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,4+age*10,PINK,1-age);
        else if(e.type==='join'&&age<1.4)ringAt(pulse,e.pos.x,e.pos.y,e.pos.z,6+age*20,TEAL,1-age/1.4);
      }
      // The dish pulses with the dopamine pulse.
      state.pulse.value=s?.pulse&&t>=s.pulse.fire&&t<s.pulse.until?1:0;
      for(const mesh of [pulse,beams,orbs,shells]){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
    },
    dispose(){
      closed=true;
      group.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.();}});
      group.removeFromParent();
      if(scene?.fog===fog)scene.fog=priorFog??null;
    },
  };
}
export const feedFieldNames={maskId,qwenId,limits,center};
