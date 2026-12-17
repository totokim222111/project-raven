// S9-A chapter 9 field: storm sea, escort fleet, LLAMA-ARK flagship, hangar corridor, bridge and the duel's
// world cues. No dynamic lights (emissive / additive only), no full-screen post effect, round particles only.
import * as T from 'three';
import {pace} from '../render/frame-budget.mjs';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {prepareArchiveWorldEffects} from './archive-field.mjs';
import {lodMask,sceneryRange} from './scenery-lod.mjs';
import {prepareLlamaGear} from './llama-kit.mjs';
import {arena,auxMounts,bridgeTop,buoys,corridorPillars,deckModules,deckTop,escortDeck,escorts,flakMounts,hangarCeiling,
  hangarFloor,hullSides,ink,island,mast,point,pods,sentryMounts,shutter,station} from './ark-layout.mjs';

export {prepareArchiveWorldEffects};

const kitUrl='./assets/models/structures/stage09-structures.glb';
const identity=new T.Object3D();
const hue={plate:0x343c42,plateDark:0x262c31,rust:0x5c3027,rustDeep:0x45231d,water:0x6b1c1c,deck:0x2e383d,trim:0x6f7a80,
  hazard:0xd8a23a,glass:0x1d3a44};
const lerp=(a,b,t)=>a+(b-a)*t;

function eyeClip(material,fade=false){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
    if(fade)shader.fragmentShader=shader.fragmentShader.replace(/}\s*$/,'gl_FragColor.a*=.30+.70*smoothstep(1.,8.,1./gl_FragCoord.w);\n}');
  };
  material.customProgramCacheKey=()=>key+'-ark-eye'+Number(fade);
  return material;
}
// Rain-dark wet sheen and storm haze toward the horizon (shader only; no stretched textures).
function stormFinish(material,storm){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.uniforms.arkFlash=storm.flash;
    shader.vertexShader='varying vec3 arkWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
      `vec4 arkVertex=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        arkVertex=instanceMatrix*arkVertex;
      #endif
      arkWorld=(modelMatrix*arkVertex).xyz;
      #include <project_vertex>`);
    shader.fragmentShader='varying vec3 arkWorld; uniform float arkFlash;\n'+shader.fragmentShader.replace('#include <tonemapping_fragment>',`
      float arkHaze=1.-exp(-distance(cameraPosition,arkWorld)*.0021);
      float arkWet=.86+.14*smoothstep(.2,.9,normalize(cameraPosition-arkWorld).y);
      gl_FragColor.rgb=gl_FragColor.rgb*arkWet*(1.+arkFlash*.22);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.043,.086,.118),arkHaze*.72);
      #include <tonemapping_fragment>`);
  };
  material.customProgramCacheKey=()=>key+'-ark-storm';
  return material;
}
function buildBatch(group,name,build,materials){
  const layers=[[],[],[]];
  function geometry(source,tint,x,y,z,rx=0,ry=0,rz=0,layer=0){
    const geom=source.index?source.toNonIndexed():source;
    if(source!==geom)source.dispose();
    const rgb=new T.Color(),positions=geom.attributes.position,count=positions.count,values=new Float32Array(count*3);
    for(let n=0;n<count;n++)rgb.setHex(typeof tint==='function'?tint(n,positions):tint).toArray(values,n*3);
    geom.setAttribute('color',new T.BufferAttribute(values,3));
    if(!geom.attributes.uv)geom.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(count*2),2));
    identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.scale.set(1,1,1);identity.updateMatrix();
    geom.applyMatrix4(identity.matrix);
    layers[layer].push(geom);
  }
  const box=(x,y,z,w,h,d,tint,rx=0,ry=0,rz=0,layer=0)=>geometry(new T.BoxGeometry(w,h,d),tint,x,y,z,rx,ry,rz,layer);
  const drum=(x,y,z,top,bottom,h,n,tint,rx=0,ry=0,rz=0,layer=0)=>geometry(new T.CylinderGeometry(top,bottom,h,n),tint,x,y,z,rx,ry,rz,layer);
  // One-sided emitter card (two triangles) for flush lamps and strips seen from one side.
  const card=(x,y,z,w,h,tint,rx=0,ry=0,rz=0,layer=1)=>geometry(new T.PlaneGeometry(w,h),tint,x,y,z,rx,ry,rz,layer);
  build({box,drum,card,geometry});
  const node=new T.Group();node.name=name;group.add(node);
  for(const [i,list] of layers.entries()){
    if(!list.length)continue;
    const mesh=new T.Mesh(mergeGeometries(list),materials[i]);
    mesh.name=name+['-metal','-emitters','-glass'][i];
    node.add(mesh);
    for(const g of list)g.dispose();
  }
  return node;
}
const vertical=(low,high)=>(n,p)=>p.getY(n)>0?high:low;
// --- the flagship hull, prow and stern (plates with a rust gradient and a crimson boot topping) ----------------
function hull(b,from,to){
  for(let s=Math.max(850,from);s<Math.min(1760,to);s+=30){
    const z=900-(s+15),k=Math.floor(s/30);
    for(const side of [-1,1]){
      b.box(side*39.4,-1.2,z,.5,2.6,30.02,hue.water);
      b.box(side*39.4,14.4,z,.5,28.6,30.02,vertical(k%3?hue.rustDeep:hue.rust,k%2?hue.plate:hue.plateDark));
      b.box(side*37.8,29.6,z,3.2,.8,30.02,hue.plateDark);
      for(const y of [6,13,21])b.box(side*39.7,y,z,.16,.34,29.6,hue.trim);
      for(const y of [3,10,17,24])b.box(side*39.68,y,z+((k*7+y)%11)-5,.08,.06,8,0x151a1e);
      if(k%2===1)b.box(side*39.75,24,z+6,.12,5,.5,ink.crimson,0,0,0,1);
      b.box(side*39.75,2.6,z,.1,.35,29.4,ink.crimson,0,0,0,1);
      // S9-POLISH crimson (briefing key art): hull-side alarm lamps and the red band under the deck edge,
      // bulwark lamp boxes every 10 m with a continuous inboard emergency strip, dashed red lane lights.
      b.box(side*39.85,34.5,z-7,.16,2.6,1.3,ink.crimson,0,0,0,1);
      b.card(side*39.9,38.5,z,29.6,.45,ink.crimson,0,side*Math.PI/2);
      for(const dz of [-7.5,7.5])b.box(side*37.3,deckTop+1.05,z+dz,.34,1.7,1.0,ink.crimson,0,0,0,1);
      b.card(side*36.3,deckTop+.7,z,29.8,1.4,ink.crimson,0,-side*Math.PI/2);
      if(s<1440||s>=1490)for(const dz of [-7.5,7.5])b.card(side*12.2,deckTop+.12,z+dz,.8,4.2,ink.crimson,-Math.PI/2);
      for(const dz of [-11,-3.5,4,11.5])b.card(side*33.6,deckTop+.12,z+dz,1.8,1.8,ink.cyan,-Math.PI/2);
    }
  }
}
function prow(b){
  const steps=[[835,850,30],[826,835,22],[818,826,13]];
  for(const [i,[s0,s1,half]] of steps.entries()){
    const z=900-(s0+s1)/2;
    b.box(0,14.4,z,half*2,28.6,s1-s0,vertical(hue.rust,hue.plate));
    b.box(0,-1.2,z,half*2+.1,2.6,s1-s0+.05,hue.water);
    b.box(0,39.03,z,half*2,2.06,s1-s0,i===0?hue.deck:hue.plateDark);
    b.box(0,40.12,z+(s1-s0)/2-.4,half*2-1,.12,.5,ink.amber,0,0,0,1);
  }
  // S9-POLISH crimson at the flagship's front edge (seen when landing and turning back): a low red coaming,
  // corner lamp boxes and a flush red landing frame with cyan corners round the touch-down area.
  for(const [i,[s0,,half]] of steps.entries()){
    // Only the exposed part of each step's front edge (the next, narrower step continues inside).
    const inner=steps[i+1]?.[2]??0;
    for(const side of inner?[-1,1]:[0])b.card(side*(inner+half)/2,40.1+.75,900-s0-.1,inner?half-inner-.5:half*2-1,1.5,ink.crimson,0,Math.PI);
    for(const side of [-1,1])b.box(side*(half-.6),40.1+.85,900-s0-.6,.9,1.7,.34,ink.crimson,0,0,0,1);
    if(i===0)for(const side of [-1,1])b.card(side*(half-.4),40.1+.75,900-(s0+7.5),15,1.5,ink.crimson,0,-side*Math.PI/2);
  }
  for(const [x,w,d] of [[-22,.9,60],[22,.9,60]])b.card(x,deckTop+.12,900-905,w,d,ink.crimson,-Math.PI/2);
  // Rows of flush red emergency lamps across the deck (segmented, 2.2 m deep) at the touch-down area and every 120 m.
  for(const sz of [875,935,1055,1175,1295,1415])for(let k=0;k<9;k++)b.card(-20+k*5,deckTop+.12,900-sz,2.6,2.2,ink.crimson,-Math.PI/2);
  for(const [x,sz] of [[-22,875],[22,875],[-22,935],[22,935]])b.card(x,deckTop+.13,900-sz,3,3,ink.cyan,-Math.PI/2);
  b.box(0,20,900-1760.4,72,44,.8,vertical(hue.rust,hue.plate));
  b.box(0,36,900-1760.9,40,1.2,.3,ink.crimson,0,0,0,1);
}
// --- hangar well, corridor and shaft (ribs, pipe runs, ceiling lights, hazard stripes) --------------------------
function interior(b){
  const z=s=>900-s;
  b.box(0,hangarFloor-.5,z(1555),24,1,210,hue.deck);
  for(let s=1452;s<1660;s+=6){
    for(const side of [-1,1]){
      const x=side*12;
      b.box(x-side*.4,(hangarFloor+deckTop)/2,z(s+3),.8,deckTop-hangarFloor,6.02,(s/6)%2?hue.plate:hue.plateDark);
      b.box(x-side*.95,(hangarFloor+hangarCeiling)/2,z(s),.4,hangarCeiling-hangarFloor,.6,hue.trim);
      b.drum(x-side*1.5,hangarCeiling-3,z(s+3),.45,.45,6.02,8,hue.rustDeep,Math.PI/2);
      b.drum(x-side*1.5,hangarCeiling-4.3,z(s+3),.3,.3,6.02,8,hue.trim,Math.PI/2);
      if((s/6)%3===0)b.box(x-side*.6,hangarFloor+3.2,z(s+3),.12,.35,4.4,(s/6)%2?ink.cyan:ink.crimson,0,0,0,1);
      // Panel seams (fake bevel lines), crimson emergency lamps every second bay, a catwalk with a hazard lip.
      for(const y of [hangarFloor+5.5,hangarFloor+11,hangarCeiling-1.2])b.box(x-side*.83,y,z(s+3),.06,.12,6.0,0x151a1e);
      b.box(x-side*.83,(hangarFloor+hangarCeiling)/2,z(s+.15),.06,hangarCeiling-hangarFloor-.4,.1,0x151a1e);
      if((s/6)%2===0)b.box(x-side*.7,hangarCeiling-2.2,z(s+3),.3,.55,1.6,ink.crimson,0,0,0,1);
      b.box(x-side*.72,hangarFloor+6.4,z(s+3),.14,1.8,2.4,ink.crimson,0,0,0,1);
      if(side<0){b.box(x+2.2,hangarFloor+8,z(s+3),3.6,.25,6.02,hue.plateDark);b.box(x+3.95,hangarFloor+8.6,z(s+3),.12,.9,6.02,hue.hazard);}
    }
    if(s>=1480&&s<1630){
      b.box(0,hangarCeiling+.2,z(s+3),24,.4,6.02,hue.plateDark);
      if((s/6)%2===0)b.box(0,hangarCeiling-.1,z(s+3),7,.12,1.1,0xb7d7e0,0,0,0,1);
    }
  }
  // S9-POLISH crimson: floor-edge emergency strips both walls, door frames at the hatch well and the shutter.
  for(const side of [-1,1])for(let s0=1452;s0<1660;s0+=26){
    b.card(side*11.3,hangarFloor+.6,z(s0+13),25.6,.9,ink.crimson,0,-side*Math.PI/2);
    b.card(side*11.3,hangarCeiling-1.0,z(s0+13),25.6,.6,ink.crimson,0,-side*Math.PI/2);
  }
  for(let s0=1456;s0<1630;s0+=8)b.card(0,hangarFloor+.06,z(s0),1.4,3.6,ink.cyan,-Math.PI/2);
  for(const fs of [1453,1472,1492,1516,1541,1566,1590,1631]){
    for(const side of [-1,1])b.box(side*11.4,(hangarFloor+hangarCeiling)/2,z(fs),.55,hangarCeiling-hangarFloor-.6,.4,ink.crimson,0,0,0,1);
    b.box(0,hangarCeiling-.6,z(fs),22.4,.55,.4,ink.crimson,0,0,0,1);
  }
  for(const p of corridorPillars){
    b.box(p.x,(hangarFloor+hangarCeiling)/2,p.z,5,hangarCeiling-hangarFloor,5,hue.plate);
    for(const y of [hangarFloor+2.2,hangarFloor+4.4])b.box(p.x,y,p.z,5.08,.5,5.08,hue.hazard);
  }
  for(const m of sentryMounts){
    const side=Math.sign(m.x);
    b.box(m.x+side*.6,m.height-.6,m.z,3.2,1.2,3.2,hue.plateDark);
    b.box(side*11.9,m.height-2.4,m.z,.3,3.6,1,hue.trim);
  }
  for(const [s0,s1] of [[1450,1480],[1641.75,1660]]){
    for(const side of [-1,1])for(let k=0;k<6;k++)
      b.box(side*12.6,deckTop+.07,900-(s0+(s1-s0)*(k+.5)/6),1.2,.12,(s1-s0)/6-.4,k%2?hue.hazard:0x1a1a1a);
    for(const end of [s0,s1])b.box(0,deckTop+.07,900-end,24,.12,.5,ink.amber,0,0,0,1);
  }
  b.box(0,hangarFloor+.05,z(1651),18,.08,14,0x2d4c55);
  b.box(0,hangarFloor+.09,z(1651),16,.06,.5,ink.cyan,0,0,0,1);
}
// --- elevator hatch leaves (MERGE-COLLIDE9) --------------------------------------------------------------------
// The well (s 1450..1480, |x| < 12) is closed by two 12 x 30 m leaves until B clears; each leaf slides out under the
// deck. Same S2 hull material as the deck plates: a raised two-tone rim (fake bevel), panel seams, tread plates and
// wear, hazard stripes along the centre seam and both ends, painted slide chevrons. Local frame: the leaf's top
// centre, `side` -1 (port) or 1 (starboard); the centre seam is at x = -side*6, the well edge at x = side*6.
const hatchW=12,hatchD=30,hatchS=1465;
function hatchLeaf(b,side){
  const ink2=0x1a1a1a,seam=0x151a1e,tread=0x3a454c,scuff=0x1f2528;
  const inX=-side*hatchW/2,outX=side*hatchW/2,halfD=hatchD/2;
  b.box(0,-.6,0,hatchW-.04,1.2,hatchD-.04,vertical(hue.plateDark,hue.deck));
  // Rim: light outer lip and a dark inner step (bevel highlight and shadow) round the leaf.
  for(const [x,w] of [[outX-side*.16,.3],[inX+side*.16,.3]])b.box(x,.075,0,w,.15,hatchD-.06,hue.trim);
  for(const z of [-halfD+.16,halfD-.16])b.box(0,.075,z,hatchW-.06,.15,.3,hue.trim);
  for(const [x,w] of [[outX-side*.42,.22],[inX+side*.42,.22]])b.box(x,.05,0,w,.1,hatchD-.6,hue.plateDark);
  for(const z of [-halfD+.42,halfD-.42])b.box(0,.05,z,hatchW-.6,.1,.22,hue.plateDark);
  // Hazard bands: black ground with diagonal yellow bars, along the centre seam and across both ends.
  const bandX=inX+side*1.25;
  b.box(bandX,.03,0,1.2,.06,hatchD-1.1,ink2);
  for(let z=-halfD+1.3;z<=halfD-1.3;z+=1.2)b.box(bandX,.06,z,.42,.06,1.25,hue.hazard,0,side*Math.PI/4);
  for(const zs of [-1,1]){
    const bandZ=zs*(halfD-1.25);
    b.box(side*.35,.03,bandZ,hatchW-1.8,.06,1.2,ink2);
    for(let x=-hatchW/2+1.6;x<=hatchW/2-.9;x+=1.2)b.box(x,.06,bandZ,1.25,.06,.42,hue.hazard,0,zs*Math.PI/4);
  }
  // Panel seams every 6 m and one long seam, tread plates in each panel, rollers along the well edge.
  for(const z of [-9,-3,3,9])b.box(side*.6,.03,z,hatchW-3.2,.06,.07,seam);
  b.box(side*1.6,.03,0,.07,.06,hatchD-3.4,seam);
  for(const z of [-11.1,-7.4,-4.6,-1.4,1.4,4.6,7.4,11.1])for(const dx of [-2.2,3])b.box(side*dx,.03,z,1.3,.06,1.3,tread);
  for(let z=-12.5;z<=12.5;z+=5)b.box(outX-side*.75,.12,z,.5,.24,1.1,hue.trim);
  // Wear: scuffs and rust bloom near the seam and the rollers (deterministic, flat paint).
  for(let k=0;k<9;k++){
    const z=-12+((k*7.3)%24),x=side*(-3.6+((k*3.1)%7.4)),w=.6+(k%3)*.45,d=1.4+(k%4)*.7;
    b.box(x,.015,z,w,.03,d,k%3?scuff:hue.rustDeep,0,(k%5-2)*.18);
  }
  // Painted slide chevrons, pointing to the side the leaf retracts.
  for(const z of [-7.5,7.5])for(const zs of [-1,1])b.box(side*.65,.03,z+zs*.65,2.0,.06,.36,hue.hazard,0,side*zs*Math.PI/4);
}
// --- island and bridge roof ----------------------------------------------------------------------------------
function islandBlock(b){
  const zc=900-(island.s0+island.s1)/2,depth=island.s1-island.s0,w=island.x*2,h=bridgeTop-deckTop;
  b.box(0,deckTop+h/2,zc,w,h,depth,vertical(hue.plateDark,hue.plate));
  for(const y of [deckTop+9,deckTop+17,deckTop+24])b.box(0,y,900-island.s0+.3,w-4,1.6,.4,y>deckTop+20?ink.cyan:0x1b3a44,0,0,0,y>deckTop+20?1:0);
  for(const side of [-1,1]){
    b.box(side*(island.x+.25),deckTop+h/2,zc,.5,h,depth,hue.plateDark);
    for(let k=0;k<5;k++)b.box(side*(island.x+.32),deckTop+12+k*3.4,zc-depth/2+8+k*15,.12,1.1,8,k%2?ink.cyan:0x1b3a44,0,0,0,k%2?1:0);
    b.box(side*35,deckTop-.03,zc,2,.06,depth,hue.deck);
  }
  // S9-POLISH crimson: red door frames and alarm bars on the deck-facing front, red strips down the sides.
  const front=900-island.s0+.45;
  for(const x of [-21,-7,7,21]){
    b.box(x-2.3,deckTop+2.9,front,.45,5.8,.3,ink.crimson,0,0,0,1);b.box(x+2.3,deckTop+2.9,front,.45,5.8,.3,ink.crimson,0,0,0,1);
    b.box(x,deckTop+5.95,front,5.05,.45,.3,ink.crimson,0,0,0,1);
  }
  b.box(0,deckTop+12.5,front,w-6,.6,.3,ink.crimson,0,0,0,1);b.box(0,deckTop+27.6,front,w-2,.5,.3,ink.crimson,0,0,0,1);
  for(const side of [-1,1])for(let k=0;k<6;k++)b.box(side*(island.x+.45),deckTop+15,zc-depth/2+6+k*17.6,.14,22,.55,ink.crimson,0,0,0,1);
  b.box(0,bridgeTop-.6,zc,w,1.2,depth,hue.deck);
  // Roof edge: a continuous red emergency strip and lamp boxes every 8 m round the duel deck.
  for(const side of [-1,1]){
    b.box(side*33.9,bridgeTop+.95,zc,.3,1.8,depth-1.2,ink.crimson,0,0,0,1);
    b.box(0,bridgeTop+.95,zc-side*(depth/2-.9),w-2,1.8,.3,ink.crimson,0,0,0,1);
    for(let k=0;k<10;k++)b.card(side*30.5,bridgeTop+.06,zc-depth/2+5+k*10,2.4,2.4,ink.cyan,-Math.PI/2);
    // Flush red emergency lamp lines on the duel deck (clear of the pad ring, mast and auxiliary mounts).
    for(let k=0;k<9;k++)b.card(side*21,bridgeTop+.07,900-(island.s0+8+k*10.5),2.2,4.2,ink.crimson,-Math.PI/2);
    for(let k=0;k<12;k++)b.box(side*33.6,bridgeTop+1.0,zc-depth/2+4.2+k*8.3,.36,1.3,.8,ink.crimson,0,0,0,1);
    for(let k=0;k<8;k++)b.box(-29+k*8.3,bridgeTop+1.0,zc-side*(depth/2-1.2),.8,1.3,.36,ink.crimson,0,0,0,1);
  }
  for(const [x0,x1,s0,s1] of [[-33,33,island.s0+1,island.s0+1.6],[-33,33,island.s1-1.6,island.s1-1],[-33.6,-33,island.s0+1,island.s1-1],[33,33.6,island.s0+1,island.s1-1]])
    b.box((x0+x1)/2,bridgeTop+.04,900-(s0+s1)/2,x1-x0,.08,s1-s0,ink.amber,0,0,0,1);
  for(const sz of [island.s0+3.5,island.s1-3.5])for(let k=0;k<11;k++)b.card(-25+k*5,bridgeTop+.07,900-sz,3.6,2.2,ink.crimson,-Math.PI/2);
  for(let k=0;k<11;k++){const x=-25+k*5;b.card(x,bridgeTop+.07,900-1690,3.6,2.2,ink.crimson,-Math.PI/2);if(Math.abs(x)>=12)b.card(x,bridgeTop+.07,900-1729,3.6,2.2,ink.crimson,-Math.PI/2);}
  for(let k=0;k<24;k++){
    const a=k/24*Math.PI*2;
    b.box(Math.sin(a)*13,bridgeTop+.05,900-1712+Math.cos(a)*13,3.2,.06,.6,k%2?ink.white:hue.hazard,0,a,0,1);
  }
  for(const m of auxMounts){
    b.drum(m.x,bridgeTop+.7,m.z,3.2,3.4,1.4,16,hue.plate);
    b.drum(m.x,bridgeTop+1.42,m.z,2.6,2.6,.06,16,ink.crimson,0,0,0,1);
    b.drum(m.x,bridgeTop+.85,m.z,3.32,3.36,.55,16,ink.crimson,0,0,0,1);
  }
  b.box(0,bridgeTop+.04,900-mast.s,18,.08,14,0x2b3438);
  // Red aviation strips up the mast column (the duel's backdrop).
  for(const [x,z,ry] of [[2.75,0,Math.PI/2],[-2.75,0,-Math.PI/2],[0,-2.75,Math.PI],[0,2.75,0]])
    b.card(x,bridgeTop+11,900-mast.s+z,.45,18,ink.crimson,0,ry);
  for(const y of [bridgeTop+15,bridgeTop+22])for(const dz of [-2.85,2.85])b.card(0,y,900-mast.s+dz,14,.32,ink.crimson,0,dz<0?Math.PI:0);
}
function fittings(b){
  for(const m of flakMounts){
    b.drum(m.x,(30+m.top)/2,m.z,3.4,3.9,m.top-30,14,vertical(hue.plateDark,hue.plate));
    b.drum(m.x,m.top+.03,m.z,3,3,.06,14,hue.hazard,0,0,0,1);
  }
}
// S9-POLISH crimson on the escort destroyers (kit local frame, yaw pi): deck-edge lamp boxes every 10 m, an
// inboard emergency strip, red bands and door frames on the bridge block. Emitters only (no collision).
function escortLights(b){
  for(const e of escorts){
    const at=(lx,y,lz,w,h,d)=>b.box(e.x-lx,escortDeck+y,e.z-lz,w,h,d,ink.crimson,0,0,0,1);
    for(const side of [-1,1]){
      for(let lz=-66;lz<=36;lz+=10)at(side*13.6,.85,lz,.3,1.5,.9);
      at(side*13.9,.22,-15,.12,.3,104);
      at(side*9.2,1.6,7,.14,.5,36);
      at(side*7.2,4.4,11,.14,.45,24);
    }
    for(const x of [-5,5]){at(x-1.4,1.6,-11.8,.35,3.1,.2);at(x+1.4,1.6,-11.8,.35,3.1,.2);at(x,3.2,-11.8,3.15,.35,.2);}
    const up=(lx,lz,w,d,c)=>b.card(e.x-lx,escortDeck+.08,e.z-lz,w,d,c,-Math.PI/2);
    for(const side of [-1,1])up(side*13,-15,1.0,104,ink.crimson);
    for(let lz=-64;lz<=-16;lz+=8)up(0,lz,1.1,3.6,ink.cyan);
    for(let lz=24;lz<=36;lz+=6)up(0,lz,1.1,3.0,ink.cyan);
    at(0,2.7,-11.8,17,.4,.2);at(0,5.6,-1.8,13,.4,.2);
    // Dashed red lamp columns up the escort mast (lamps with gaps, not a lit slab).
    for(const [lx,lz] of [[1.7,14],[-1.7,14],[0,12.3],[0,15.7]])for(let k=0;k<5;k++)at(lx,13+k*3.4,lz,lx?.12:.32,1.7,lx?.32:.12);
    for(const y of [16,24])at(0,y,14,7,.5,3.6);
    at(0,3.8,70.5,8,.8,.3);for(const side of [-1,1])at(side*5.6,2.2,62,.3,.6,10);
  }
}
function horizon(b){
  escortLights(b);
  // Two far layers: a distant convoy and the storm wall's lit edge (silhouettes, beacons only).
  for(const side of [-1,1])for(let n=0;n<9;n++){
    const x=side*(420+n*55),z=760-n*210;
    b.box(x,6,z,26,12,120+n*8,0x0c171d,0,side*.1,0,1);
    b.box(x,16,z+20,10,10,26,0x0e1a20,0,0,0,1);
    b.box(x,22.5,z+20,1.2,.6,1.2,n%2?ink.crimson:ink.cyan,0,0,0,1);
  }
}
// --- sky, sea, particles ---------------------------------------------------------------------------------------
function backdrop(storm){
  const material=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,toneMapped:false,uniforms:{flash:storm.flash,clock:storm.clock},
    vertexShader:`varying vec3 ray;void main(){ray=position;vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clip.xyww;}`,
    fragmentShader:`
      uniform float flash,clock;varying vec3 ray;
      float band(vec2 p){return sin(p.x*3.1+sin(p.y*2.3+clock*.05)*1.7)*.5+.5;}
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.07+vec2(1.7,9.2);a*=.5;}return v;}
      void main(){
        vec3 d=normalize(ray);float h=d.y;
        vec3 top=vec3(.004,.010,.015),edge=vec3(.030,.058,.074),sea=vec3(.012,.028,.036);
        vec3 sky=mix(edge,top,smoothstep(-.02,.5,h));
        vec2 q=d.xz/(.32+max(0.,h));
        float deck=fbm(q*1.6+vec2(clock*.012,0.));
        float cloud=smoothstep(.38,.78,deck)*smoothstep(-.02,.10,h);
        sky=mix(sky*.62,vec3(.090,.126,.146),cloud*.85);
        sky+=vec3(.022,.034,.040)*smoothstep(.55,.95,fbm(q*4.3-vec2(0.,clock*.02)))*smoothstep(-.02,.3,h);
        float rim=exp(-pow((h-.035)*26.,2.));
        sky+=vec3(.040,.060,.070)*rim*(.6+.4*band(q*2.));
        sky+=vec3(.12,.14,.16)*flash*(.35+cloud*.65)*smoothstep(-.05,.3,h);
        vec3 c=h<0.?mix(sea,edge*.7,exp(h*9.)):sky;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(900,32,18),material);
  mesh.name='ark-storm-sky';mesh.renderOrder=-20;mesh.frustumCulled=false;return mesh;
}
function stormSea(storm){
  const material=new T.ShaderMaterial({uniforms:{clock:storm.clock,flash:storm.flash,flood:{value:0},wakes:{value:[0,0,0,0].map(()=>new T.Vector4())}},
    vertexShader:`uniform float clock;varying vec3 P;varying float H;
      void main(){P=(modelMatrix*vec4(position,1.)).xyz;
        float fade=1.-smoothstep(260.,700.,distance(P.xz,cameraPosition.xz));
        H=(sin(P.x*.041+P.z*.083-clock*.9)+.6*sin(P.x*.13-P.z*.07+clock*1.3)+.35*sin(P.z*.21+P.x*.05+clock*1.7));
        P.y+=H*2.1*fade;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
    fragmentShader:`
      uniform float clock,flash,flood;uniform vec4 wakes[4];varying vec3 P;varying float H;
      void main(){
        if(gl_FragCoord.w>1.)discard;
        vec2 q=P.xz;
        float swell=H+.3*sin(q.y*.27+clock*2.1);
        float crest=smoothstep(.95,1.6,swell)*(.6+.4*sin(q.x*.9+q.y*.4+clock*2.));
        float streak=pow(clamp(.5+.5*sin(q.y*.9+q.x*.17+swell*2.),0.,1.),9.);
        float wake=0.;
        for(int i=0;i<4;i++){
          vec4 w=wakes[i];if(w.z<=0.)continue;
          float along=q.y-w.y,side=abs(q.x-w.x);
          float spread=w.z*(1.+max(0.,along)*.012);
          wake=max(wake,step(0.,along)*step(along,w.w)*smoothstep(spread,spread*.4,side)*(1.-along/w.w)*(.55+.45*sin(along*.6-clock*3.)));
        }
        float edge=pow(clamp(1.-normalize(cameraPosition-P).y,0.,1.),2.);
        vec3 base=vec3(.008,.030,.038)*(.8+.16*swell)+vec3(.024,.050,.060)*edge;
        vec3 foam=vec3(.62,.70,.74);
        float spray=smoothstep(.7,1.,crest)*(.5+.5*sin(q.x*3.1+q.y*2.3+clock*4.));
        float breakup=fract(sin(dot(floor(q*.35),vec2(12.9898,78.233)))*43758.5453);
        vec3 c=base+foam*(crest*(.34+.30*breakup)+spray*.28+wake*.42+flood*.10)+vec3(.12,.15,.17)*flash*edge;
        c+=vec3(.20,.02,.02)*smoothstep(.85,1.,crest)*.06;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(new T.PlaneGeometry(2600,2600,40,40).rotateX(-Math.PI/2),material);
  mesh.name='ark-storm-sea';mesh.frustumCulled=false;return mesh;
}
function motes(name,count,color,size,{opacity=.24,ring=false}={}){
  const m=new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    forceSinglePass:true,toneMapped:false});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 moteUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmoteUV=uv;');
    shader.fragmentShader='varying vec2 moteUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float spot=length(moteUV-.5);
      diffuseColor.a*=(1.-smoothstep(.10,.49,spot))${ring?'*(.25+.75*smoothstep(.30,.44,spot))':''};`);
  };
  m.customProgramCacheKey=()=>ring?'ark-soft-ring':'ark-soft-disc';
  eyeClip(m,true);
  const p=new T.InstancedMesh(new T.PlaneGeometry(1,1),m,count);
  p.instanceMatrix.setUsage(T.DynamicDrawUsage);p.frustumCulled=false;p.name=name;p.userData.size=size;p.count=0;return p;
}
function rainMesh(){
  const m=new T.MeshBasicMaterial({color:0xbfd3dc,opacity:.34,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 rainUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrainUV=uv;');
    shader.fragmentShader='varying vec2 rainUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\ndiffuseColor.a*=(1.-abs(rainUV.x-.5)*2.)*smoothstep(0.,.3,rainUV.y)*smoothstep(1.,.6,rainUV.y);');
  };
  m.customProgramCacheKey=()=>'ark-rain';
  eyeClip(m,true);
  const rain=new T.InstancedMesh(new T.PlaneGeometry(.11,5.2),m,260);
  rain.instanceMatrix.setUsage(T.DynamicDrawUsage);rain.frustumCulled=false;rain.name='ark-rain';return rain;
}
function boltMesh(){
  const m=new T.MeshBasicMaterial({color:0xe2e8f0,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const segments=new T.InstancedMesh(new T.BoxGeometry(1,1,1),m,14);
  segments.frustumCulled=false;segments.count=0;segments.name='ark-lightning';return segments;
}
// --- GLB kit with distance LOD stipple (crossfade, never both missing) -----------------------------------------
function prepareKit(scene,group,storm){
  const materials=new Set();
  const lodFade=material=>{
    if(materials.has(material))return;
    materials.add(material);
    // Wet hard surfaces: rain lowers roughness (S2: per-material reflection kept through the ORM atlas).
    if(material.roughness!=null)material.roughness*=.62;
    stormFinish(eyeClip(material),storm);
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      compile.call(material,shader,renderer);
      shader.vertexShader='attribute float lodFade; varying float kitFade; varying vec3 kitPoint;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        kitFade=lodFade;kitPoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`);
      shader.fragmentShader=lodMask+'varying float kitFade; varying vec3 kitPoint;\n'+shader.fragmentShader.replace(
        /void main\s*\(\s*\)\s*\{/,`$&
        float stipple=lodNoise(kitPoint*.25);
        if(kitFade>=0. ? stipple>=kitFade : stipple<1.+kitFade)discard;`);
    };
    material.customProgramCacheKey=()=>key+'-stage09-lod';
  };
  const kit=(name,fade,capacity,place,{cull=1200,hide=null}={})=>{
    const rows=[0,1].map(level=>{
      const lod=scene.getObjectByName(name+'_LOD'+level);
      if(!lod)throw new Error('Missing flagship kit LOD: '+name);
      const batches=[];
      lod.traverse(part=>{
        if(!part.isMesh)return;
        lodFade(part.material);
        const g=part.geometry.clone();
        part.updateWorldMatrix(true,false);
        const local=new T.Matrix4().copy(lod.matrixWorld).invert().multiply(part.matrixWorld);
        g.applyMatrix4(local);
        g.setAttribute('lodFade',new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage));
        const mesh=new T.InstancedMesh(g,part.material,capacity);
        mesh.name=part.name;mesh.frustumCulled=false;mesh.count=0;mesh.visible=false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        group.add(mesh);batches.push(mesh);
      });
      return {level,batches};
    });
    return {name,fade,place,rows,cull,hide};
  };
  // S9-POLISH XR budget: storm fog leaves the deck and hull modules a dark silhouette past ~450 m (fog + haze >= 90%
  // at 600 m), so they stop at 600 m. Below deck (hangar corridor) the hull sides are walled off and the deck is
  // only seen through the hatch and the shaft, so modules away from those two openings are not submitted.
  const below=run=>{const a=run.actor,at=station(a.z);return at>1452&&at<1662&&a.y<deckTop-3;};
  const openings=p=>{const at=900-p.z;return at>1425&&at<1505||at>1615&&at<1690;};
  const kits=[
    kit('s09_escort_destroyer',[154,198],3,()=>escorts.map(e=>({x:e.x,y:escortDeck,z:e.z,yaw:e.yaw,list:e.list??0})),{cull:900}),
    kit('s09_buoy_platform',[46,69],buoys.length,()=>buoys.map(b=>({x:b.x,y:b.height,z:b.z,yaw:b.s*.37})),{cull:560}),
    ...[['s09_flight_deck','A'],['s09_flight_deck_b','B'],['s09_flight_deck_c','C']].map(([name,v])=>
      kit(name,[52,80],deckModules.filter(m=>m.variant===v).length,()=>deckModules.filter(m=>m.variant===v)
        .map(m=>({x:m.x,y:deckTop-.06,z:900-m.s,yaw:0})),{cull:600,hide:(run,p)=>below(run)&&!openings(p)})),
    kit('s09_hull_side',[56,84],hullSides.length,()=>hullSides.map(h=>({x:h.side*36,y:30.06,z:900-h.s,yaw:h.side>0?0:Math.PI})),
      {cull:600,hide:below}),
    kit('s09_weight_pod_intact',[64,94],pods.length,run=>pods.filter(p=>!run.ark?.wrecked?.has(p.id)).map(p=>({x:p.x,y:deckTop,z:p.z,yaw:0})),{cull:650}),
    kit('s09_weight_pod_destroyed',[64,94],pods.length,run=>pods.filter(p=>run.ark?.wrecked?.has(p.id)).map(p=>({x:p.x,y:deckTop,z:p.z,yaw:0})),{cull:650}),
    kit('s09_thruster_shutter_intact',[70,101],1,run=>run.zones.has('ark-shutter-down')?[]:[{x:shutter.x,y:hangarFloor,z:shutter.z,yaw:0}]),
    kit('s09_thruster_shutter_destroyed',[70,101],1,run=>run.zones.has('ark-shutter-down')?[{x:shutter.x,y:hangarFloor,z:shutter.z,yaw:0}]:[]),
    kit('s09_bridge_mast',[88,121],1,()=>[{x:mast.x,y:bridgeTop,z:mast.z,yaw:0,flag:true}]),
  ];
  const flag=kits.at(-1).rows.flatMap(r=>r.batches).filter(b=>b.name.endsWith('_flag'));
  const matrix=new T.Matrix4(),q=new T.Quaternion(),v=new T.Vector3(),e=new T.Euler(),one=new T.Vector3(1,1,1);
  const update=(run,eye)=>{
    for(const k of kits){
      const places=k.place(run);
      for(const {level,batches} of k.rows){
        let n=0;
        for(const p of places){
          const d=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
          if(d>k.cull||k.hide?.(run,p))continue;
          const low=T.MathUtils.smoothstep(d,k.fade[0],k.fade[1]),weight=level===0?1-low:low;
          if(weight<=0)continue;
          e.set(0,p.yaw,p.list??0);q.setFromEuler(e);matrix.compose(v.set(p.x,p.y,p.z),q,one);
          for(const b of batches){b.setMatrixAt(n,matrix);b.geometry.attributes.lodFade.setX(n,level===0?weight:-weight);}
          n++;
        }
        for(const b of batches){
          b.count=n;b.visible=n>0;
          if(n){b.instanceMatrix.needsUpdate=true;b.geometry.attributes.lodFade.needsUpdate=true;}
        }
      }
    }
    // The flag streams in the storm (local Z sway inside the kit's ±0.7 m allowance).
    for(const b of flag)b.rotation.z=0;
  };
  return {update,materials,flag};
}
export function attachArk(root,stage){
  const group=new T.Group();group.name='tears-of-the-flagship';
  // Night storm: dark teal exponential fog for the whole scene; the shared panorama sky stays hidden.
  let scene=root.parent,priorFog=scene?.fog;const fog=new T.FogExp2(0x0b171d,.0026);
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
  const storm={flash:{value:0},clock:{value:0}};
  const sky=backdrop(storm),sea=stormSea(storm);group.add(sky,sea);
  const surface=stormFinish(eyeClip(new T.MeshStandardMaterial({vertexColors:true,roughness:.40,metalness:.48})),storm);
  const lighting=eyeClip(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide}));
  const glass=eyeClip(new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.22,toneMapped:false,side:T.DoubleSide,
    forceSinglePass:true,depthWrite:false}),true);
  const materials=[surface,lighting,glass],batch=(name,build)=>buildBatch(group,name,build,materials);
  const range=sceneryRange();
  // Every collidable part stays fully drawn within 420 m of the route position (reach 280 m).
  for(let from=850;from<1760;from+=150){
    const row=batch('ark-hull-'+from,b=>hull(b,from,from+150));
    range.add(row,from-420,from+150+420,40);
  }
  const bow=batch('ark-prow',prow);range.add(bow,400,2300,40);
  const inside=batch('ark-hangar',interior);range.add(inside,1030,2300,40);
  const isl=batch('ark-island',islandBlock);range.add(isl,1240,2400,40);
  const fit=batch('ark-fittings',fittings);range.add(fit,560,1840,40);
  // Hatch leaves (closed until 'ark-b-clear', the collider's own switch in stage09 rebuild).
  const leaves=[-1,1].map((side,i)=>{
    const node=batch('ark-hatch-'+i,b=>hatchLeaf(b,side));
    node.position.set(side*hatchW/2,deckTop+.02,900-hatchS);node.userData.side=side;
    range.add(node,1030,2300,40);return node;
  });
  const hatchState={run:null,closedSeen:false,openAt:null};
  const far=batch('ark-horizon',horizon);
  const rain=rainMesh(),spray=motes('ark-spray',120,0xb4c8d2,1.5),sparks=motes('ark-sparks',40,0xffb15c,.7,{opacity:.34});
  const rings=motes('ark-pod-pulse',8,ink.cyan,1,{opacity:.30,ring:true}),beacons=motes('ark-beacons',64,ink.crimson,1.2,{opacity:.34});
  const marks=motes('ark-buff-marks',40,ink.cyan,1.1,{opacity:.36,ring:true}),glow=motes('ark-volley-glow',4,0xff9a3c,1,{opacity:.30});
  const trail=motes('ark-pod-trail',40,0xffc27a,1.4,{opacity:.30});
  const fence=motes('ark-boundary',64,ink.amber,1,{opacity:.20});
  const bolts=boltMesh();
  const cloudGlow=motes('ark-bolt-glow',1,0xdfe8f0,90,{opacity:0});
  const halos=motes('ark-pod-halo',8,ink.cyan,1,{opacity:.30});
  // Wet-deck reflections: soft crimson/amber streaks under the deck-edge lights (additive, lying on the deck).
  const pools=motes('ark-deck-reflections',72,ink.crimson,1,{opacity:.42});
  const windows=motes('ark-escort-windows',90,0xffc46a,.55,{opacity:.55});
  const flare=motes('ark-pod-flare',2,0xffd28a,1,{opacity:.55});
  // Cyan pirate beacons hovering in the rain (fleet buoys, live weight pods): open rings, world markers only.
  const holoMaterial=eyeClip(new T.MeshBasicMaterial({color:ink.cyan,transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false}),true);
  const holo=new T.InstancedMesh(new T.TorusGeometry(1,.035,6,40).rotateX(Math.PI/2),holoMaterial,16);
  holo.frustumCulled=false;holo.count=0;holo.name='ark-holo-beacons';
  const capsule=new T.Mesh(new T.CapsuleGeometry(2.6,5.2,6,12),stormFinish(eyeClip(new T.MeshStandardMaterial({color:0xd8dee2,roughness:.35,metalness:.55,emissive:0x5a2010})),storm));
  capsule.name='ark-escape-pod';capsule.visible=false;
  group.add(rain,spray,sparks,rings,beacons,marks,glow,trail,fence,bolts,capsule,holo,cloudGlow,halos,pools,windows,flare);
  let prepared,kit,closed=false,nextBolt=7,boltAt=-9,boltPos=null,podFrom=null;
  const put=(mesh,i,x,y,z,scale,face=true)=>{
    identity.position.set(x,y,z);identity.scale.setScalar(mesh.userData.size*scale);
    if(!face)identity.rotation.set(-Math.PI/2,0,0);
    identity.updateMatrix();mesh.setMatrixAt(i,identity.matrix);
  };
  return {
    async prepare(renderer){
      prepared??=(async()=>{
        if(!stage.arkKit)return;
        // Llama's weapons must be loaded before the traffic templates dress her hull.
        const [document]=await Promise.all([new GLTFLoader().loadAsync(kitUrl),prepareLlamaGear()]);
        if(closed)return;
        document.scene.updateMatrixWorld(true);
        kit=prepareKit(document.scene,group,storm);
        if(renderer)for(const material of kit.materials)
          for(const value of Object.values(material))if(value?.isTexture){await pace();renderer.initTexture(value);}
      })();
      await prepared;
    },
    update(run){
      if(!run.ark)return;
      claimScene();
      const a=run.actor,t=run.combatComplete?run.flightTime??run.time:run.time,s=station(a.z),r=run.ark;
      storm.clock.value=t;
      sky.position.set(a.x,a.y,a.z);
      sea.position.set(Math.round(a.x/40)*40,0,Math.round(a.z/40)*40);
      // D-7: no full-screen flash. Distant bolts (>300 m) every 6-10 s, sky +25% max, 150 ms+ ramps.
      if(t>=nextBolt){
        boltAt=t;nextBolt=t+6+((Math.sin(t*12.9898)*43758.5453)%1+1)%1*4;
        const angle=t*1.7,dist=380+((t*7.13)%1)*260;
        boltPos={x:a.x+Math.sin(angle)*dist,z:a.z-Math.cos(angle)*dist};
      }
      const age=t-boltAt,flash=age<0||age>.75?0:age<.15?age/.15:Math.max(0,1-(age-.15)/.6);
      storm.flash.value=flash*.25*4;
      bolts.count=0;cloudGlow.count=0;
      if(boltPos&&age<.45){
        let x=boltPos.x,y=150,z=boltPos.z;
        for(let i=0;i<12;i++){
          const nx=x+Math.sin(i*2.7+boltAt)*9,ny=y-12.5,nz=z+Math.cos(i*1.9+boltAt)*6;
          identity.position.set((x+nx)/2,(y+ny)/2,(z+nz)/2);identity.lookAt(nx,ny,nz);
          identity.scale.set(3.4,3.4,Math.hypot(nx-x,ny-y,nz-z));identity.updateMatrix();
          bolts.setMatrixAt(bolts.count++,identity.matrix);x=nx;y=ny;z=nz;
        }
        bolts.material.opacity=Math.min(1,flash*1.4);bolts.instanceMatrix.needsUpdate=true;
        identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');put(cloudGlow,0,boltPos.x,140,boltPos.z,1.4);cloudGlow.count=1;cloudGlow.instanceMatrix.needsUpdate=true;
        cloudGlow.material.opacity=.32*flash;
      }
      sea.material.uniforms.wakes.value.forEach((w,i)=>{
        const e=escorts[i];
        if(e)w.set(e.x,e.z+72,9,220);else w.set(0,900-1760,30,320);
      });
      sea.material.uniforms.flood.value=r.downAt!=null?Math.min(1,(t-r.downAt)/10):0;
      range.update(s);
      // Hatch: closed (flush) until B clears; then each leaf sinks 0.5 m and slides 12.4 m out under the deck
      // (2.3 s). A run that starts with the hatch already open (interior checkpoint) shows it open at once.
      const hs=hatchState,open=run.zones?.has('ark-b-clear');
      if(hs.run!==run){hs.run=run;hs.closedSeen=false;hs.openAt=null;}
      if(!open){hs.closedSeen=true;hs.openAt=null;}
      else if(hs.openAt==null||run.time<hs.openAt)hs.openAt=hs.closedSeen?run.time:-Infinity;
      const hatchAge=open?run.time-hs.openAt:-1,sink=Math.min(1,Math.max(0,hatchAge/.5)),slide=Math.min(1,Math.max(0,(hatchAge-.5)/1.8));
      for(const leaf of leaves){
        leaf.position.set(leaf.userData.side*(hatchW/2+12.4*slide*slide*(3-2*slide)),deckTop+.02-.5*sink,900-hatchS);
        if(slide>=1)leaf.visible=false;
      }
      sea.visible=!(s>1450&&s<1660&&a.y<deckTop-2);
      identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
      // Rain: a box of streaks travelling with the pilot, slanted by the gale.
      for(let i=0;i<rain.count;i++){
        const k=i*12.9898,fall=((t*34+i*7.31)%30),x=a.x+((Math.sin(k)*43758.5)%1)*44-22,z=a.z+((Math.cos(k)*24634.6)%1)*44-22;
        identity.position.set(x+fall*.28,a.y+18-fall,z);identity.rotation.set(0,-run.view.yaw,.26);identity.scale.set(1,1,1);
        identity.updateMatrix();rain.setMatrixAt(i,identity.matrix);
      }
      rain.instanceMatrix.needsUpdate=true;rain.visible=a.y>hangarCeiling+1||s<1450||s>1641;
      identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
      // Bow spray at the escorts and the flagship prow (round additive puffs).
      let n=0;
      const sources=[...escorts.map(e=>({x:e.x,z:e.z-76,w:9})),{x:0,z:900-818,w:22}];
      for(const src of sources){
        if(Math.hypot(src.x-a.x,src.z-a.z)>420)continue;
        for(let j=0;j<24&&n<spray.instanceMatrix.count;j++){
          const ageS=(t*.9+j*.137)%1,side=j%2?1:-1;
          put(spray,n++,src.x+side*(src.w+ageS*10),Math.sin(ageS*Math.PI)*9,src.z-ageS*6+(j%6)*2,1+ageS*1.4);
        }
      }
      spray.count=n;spray.instanceMatrix.needsUpdate=true;
      // Maintenance deck sparks in the corridor.
      n=0;
      if(s>1400&&s<1700)for(let j=0;j<sparks.instanceMatrix.count;j++){
        const ageK=(t*1.6+j*.29)%1,base=sentryMounts[j%3];
        put(sparks,n++,base.x*.8+Math.sin(j*2.4)*1.5,hangarFloor+6-ageK*5+ageK*ageK*2,base.z+Math.cos(j*1.7)*1.5,.6+ageK*.3);
      }
      sparks.count=n;sparks.instanceMatrix.needsUpdate=true;
      // Weight pod pulse rings (cyan) and buff marks above buffed craft (world markers).
      n=0;
      if(r.pulseAt!=null&&t-r.pulseAt<1.6)for(const p of pods){
        if(r.wrecked?.has(p.id))continue;
        const k=(t-r.pulseAt)/1.6;
        identity.position.set(p.x,deckTop+8,p.z);identity.rotation.set(-Math.PI/2,0,0);identity.scale.setScalar(6+k*70);
        identity.updateMatrix();rings.setMatrixAt(n++,identity.matrix);
        identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
      }
      rings.material.opacity=r.pulseAt!=null?.30*Math.max(0,1-(t-r.pulseAt)/1.6):0;
      rings.count=n;rings.instanceMatrix.needsUpdate=true;
      n=0;
      for(const u of run.units){
        if(!(u.arkBuff>0)||u.hp<=0||u.departed||n>=marks.instanceMatrix.count)continue;
        put(marks,n++,u.x,u.y+u.center*2+2.4+Math.sin(t*4+u.seed)*.3,u.z,.7+.15*u.arkBuff);
      }
      marks.count=n;marks.instanceMatrix.needsUpdate=true;
      // Crimson emergency beacons on the flagship; strobing after the bridge falls (D-6: the deck stays level).
      n=0;
      const alarm=r.downAt!=null;
      for(let k=0;k<20;k++){
        const bs=870+k*45,side=k%2?1:-1,blink=alarm?(Math.sin(t*9+k)>0?1:.25):(Math.sin(t*2+k*.7)>.6?1:.35);
        if(Math.abs(bs-s)>520)continue;
        put(beacons,n++,side*37.8,deckTop+2.2,900-bs,blink*3.4);put(beacons,n++,side*34.5,deckTop+.4,900-bs-12,2.2);
      }
      for(const [x,bz] of [[-33,island.s0+1],[33,island.s0+1],[-33,island.s1-1],[33,island.s1-1]])if(Math.abs(bz-s)<600)put(beacons,n++,x,bridgeTop+1.6,900-bz,(alarm?Math.sin(t*9+x)>0:Math.sin(t*1.6+x)>-.4)?4.6:1.4);
      // Red emergency beacons along the duel deck's edge (round glows over the lamp boxes).
      if(Math.abs(island.s0-s)<600)for(let k=0;k<10;k++){const side=k%2?1:-1,bz=island.s0+10+(k>>1)*20;
        put(beacons,n++,side*33.6,bridgeTop+2.1,900-bz,(alarm?Math.sin(t*9+k)>0:Math.sin(t*1.9+k*.8)>-.5)?3.6:1.2);}
      // Red aviation glows on the mast top and yards (the duel backdrop; slow pulse, strobing after the fall).
      if(Math.abs(mast.s-s)<600)for(const [y,dx,k] of [[bridgeTop+27,0,0],[bridgeTop+22,-7,1],[bridgeTop+22,7,2],[bridgeTop+15,-7,3],[bridgeTop+15,7,4]])
        put(beacons,n++,mast.x+dx,y,mast.z,(alarm?Math.sin(t*9+k)>0:Math.sin(t*1.3+k)>-.6)?(k?4.2:5.6):2.2);
      if(alarm)for(let k=0;k<8;k++)put(beacons,n++,(k%2?1:-1)*(island.x-1),bridgeTop+1.2+(k>>1)*.2,900-(island.s0+6+(k>>1)*22),Math.sin(t*10+k)>0?1.4:.3);
      for(const e of escorts){if(Math.abs(e.s-s)>520)continue;for(const [lz,y] of [[-60,escortDeck+4],[60,escortDeck+4],[14,escortDeck+31]])put(beacons,n++,e.x,y,e.z-lz,Math.sin(t*2.4+lz)>-.2?2:.6);}
      beacons.count=n;beacons.instanceMatrix.needsUpdate=true;
      n=0;
      for(const b of buoys){if(Math.abs(b.s-s)>380)continue;identity.position.set(b.x,b.top+5+Math.sin(t*1.3+b.s)*.6,b.z);identity.rotation.set(0,t*.6+b.s,0);identity.scale.setScalar(7.5+Math.sin(t*2+b.s)*.4);identity.updateMatrix();holo.setMatrixAt(n++,identity.matrix);}
      if(s<1450)for(const p of pods){if(run.ark.wrecked?.has(p.id))continue;identity.position.set(p.x,deckTop+15.5,p.z);identity.rotation.set(0,t*.8,0);identity.scale.setScalar(5.2);identity.updateMatrix();holo.setMatrixAt(n++,identity.matrix);}
      holo.count=n;holo.visible=n>0;holo.instanceMatrix.needsUpdate=true;
      identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
      // Duel boundary posts (B2 seal, a world marker rather than HUD red).
      n=0;
      if(r.duelAt!=null&&!run.combatComplete){
        for(let k=0;k<32;k++){
          const p=k<8?{x:-arena.x+k*40,s:arena.s0}:k<16?{x:-arena.x+(k-8)*40,s:arena.s1}:k<24?{x:-arena.x,s:arena.s0+(k-16)*32}:{x:arena.x,s:arena.s0+(k-24)*32};
          for(const y of [bridgeTop+4,bridgeTop+14])put(fence,n++,p.x,y,900-p.s,4+Math.sin(t*2+k)*.4);
        }
      }
      fence.count=n;fence.instanceMatrix.needsUpdate=true;
      // Llama (her coat, BZ-08 and pods ride her rig joints: llama-kit). The free-volley charge glow sits on her.
      const u=run.units.find(v=>v.id==='ark-llama');
      glow.count=0;
      if(u&&(u.hp>0||r.podAt==null)&&u.arkAttack?.kind==='volley'){
        const k2=Math.min(1,(t-(u.arkAttack.at-2.2))/2.2);
        identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
        put(glow,glow.count++,u.x,u.y+u.center,u.z,6+k2*10);
        glow.instanceMatrix.needsUpdate=true;
      }
      // Escape pod: Llama ejects and climbs away ahead of the pilot (head free, no camera move), engine flare lit.
      trail.count=0;flare.count=0;capsule.visible=false;
      if(r.podAt!=null&&u){
        if(podFrom?.at!==r.podAt)podFrom={at:r.podAt,x:u.x,y:u.y+u.center,z:u.z};
        const k=Math.min(1,(t-r.podAt)/10),start=podFrom;
        const x=start.x+k*k*70,y=start.y+3+k*55+Math.sin(k*3)*3,z=start.z-k*90;
        capsule.visible=k<1;capsule.position.set(x,y,z);capsule.rotation.set(.55,0,-.5);
        identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
        if(k<1){put(flare,flare.count++,x-k*3,y-4,z+3,9+Math.sin(t*20)*1.5);put(flare,flare.count++,x-k*3,y-4.5,z+3.5,4);}
        for(let j=0;j<40&&k<1;j++){const back=j*.01;put(trail,trail.count++,x-back*70*2*k,y-4-back*55,z+back*90,2.2+j*.12);}
        trail.instanceMatrix.needsUpdate=true;flare.instanceMatrix.needsUpdate=true;
      }
      // Cyan halos round live pods, crimson/amber deck reflections, lit escort windows.
      identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
      n=0;
      if(s>700&&s<1500)for(const p of pods){if(r.wrecked?.has(p.id))continue;put(halos,n++,p.x,deckTop+7,p.z,30+Math.sin(t*2.6+p.s)*3);}
      halos.count=n;halos.instanceMatrix.needsUpdate=true;
      n=0;
      if(s>650&&s<1800){
        for(let k=0;k<36;k++){
          const bs=870+k*25,side=k%2?1:-1;if(Math.abs(bs-s)>260)continue;
          identity.position.set(side*33,deckTop+.12,900-bs);identity.rotation.set(-Math.PI/2,0,0);identity.scale.set(7,22,1);identity.updateMatrix();
          pools.setMatrixAt(n++,identity.matrix);
          if(bs<1440||bs>1490){identity.position.set(side*12.2,deckTop+.13,900-bs-12);identity.scale.set(4.5,16,1);identity.updateMatrix();pools.setMatrixAt(n++,identity.matrix);}
        }
      }
      pools.count=n;pools.instanceMatrix.needsUpdate=true;
      identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
      n=0;
      for(const e of escorts){
        if(Math.abs(e.s-s)>420)continue;
        for(let w=0;w<14&&n<windows.instanceMatrix.count;w++){
          const lz=2+w%7*2.6,lx=(w<7?-1:1)*(7.2-Math.floor(w/7)*0),ly=escortDeck+11+(w%3)*3.2;
          put(windows,n++,e.x-lx,ly,e.z-lz,w%4?1:1.4);
        }
      }
      windows.count=n;windows.instanceMatrix.needsUpdate=true;
      if(kit)kit.update(run,{x:a.x,y:a.y+a.center,z:a.z});
      if(kit)for(const b of kit.flag)b.rotation.z=Math.sin(t*3.1)*.012;
      for(const e of escorts)e.list=r.downAt!=null?Math.min(.07,(t-r.downAt)*.004)*(e.x>=0?1:-1):0;
    },
    dispose(){
      closed=true;group.removeFromParent();
      if(scene?.isScene&&scene.fog===fog)scene.fog=priorFog;
      const geometry=new Set(),mats=new Set();
      group.traverse(o=>{
        if(o.geometry)geometry.add(o.geometry);
        for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)mats.add(m);
        if(o.isInstancedMesh)o.dispose();
      });
      for(const g of geometry)g.dispose();
      for(const m of mats)m.dispose();
    },
  };
}
export const arkFieldMotion={A:['swell crests','bow spray','lightning'],B:['pod pulses','beacons','rain'],
  C:['maintenance sparks','pipe lamps','rain at the well'],D:['flag','boundary posts','escape pod']};
