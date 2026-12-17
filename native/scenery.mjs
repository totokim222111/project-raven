import * as T from 'three';
import {loadLandmarks} from './field-landmarks.mjs';
import {loadBuildingKits} from './field-building-kits.mjs';
import {loadFieldFloor} from './field-floor.mjs';
import {loadDecals} from './field-decals.mjs';
import {sceneryRange} from './scenery-lod.mjs';
import {fieldDetails} from './field-details.mjs';
import {relayHolograms} from './relay-holograms.mjs';
import {dataSky,orbitalElevator,gantryFloodlights,cloudSea,galleryCanvases,observatoryOrbit} from './field-atmosphere.mjs';
import {airlight,nightHarbor,nightHaze,marineLayer} from '../render/airlight.mjs';
import {pace} from '../render/frame-budget.mjs';

// Field landmarks and service fittings. Positions are in the authored flight coordinate system.
const zones=[
  [[0,3,651],[-46,48,403],[12,7,100],[3,6,-250]],
  [[-10,10,1771],[3,10,1254],[103,17,745],[-35,8,58]],
  [[0,20,403],[61,119,-23],[-7,163,29],[-9,224,33]],
  [[-8,12,793],[10,37,335],[-6,50,-278],[-12,70,-732]]
];
const signals=[
  [0x38bdf8,0x38bdf8,0xff5a36,0xff5a36],
  [0xf59e0b,0x22d3ee,0xf59e0b,0x22d3ee],
  [0xfb923c,0xf43f5e,0xf43f5e,0x38bdf8],
  [0xc084fc,0xfde047,0xc084fc,0x2563eb]
];
const sceneVertex=/* glsl */`
  varying vec3 fieldPoint,ink;
  void main(){
    vec4 w=modelMatrix*vec4(position,1.);
    fieldPoint=w.xyz;ink=color.rgb;
    gl_Position=projectionMatrix*viewMatrix*w;
  }`;
const sceneFragment=airlight+/* glsl */`
  uniform vec3 tintFog;
  uniform float tintFalloff,fieldExposure;
  varying vec3 fieldPoint,ink;
  void main(){
    vec3 d=fieldPoint-cameraPosition;
    float distanceFog=fogDepth(cameraPosition,fieldPoint,tintFalloff,12.);
    float above=smoothstep(190.,233.,cameraPosition.y);
    vec3 haze=mix(tintFog,vec3(.25,.31,.39),above);
    vec3 color=mix(ink,haze,min(.88,distanceFog));
    gl_FragColor=vec4(color*fieldExposure,1.);
    #include <colorspace_fragment>
  }`;

function skyline(stage,look,material){
  const position=[],colors=[],chapter=stage.episode,centre=chapter===2?895:chapter===1?340:chapter===4?-70:62;
  const random=(()=>{let v=34+chapter;return ()=>((v=Math.imul(v,1664525)+1013904223|0)>>>0)/4294967296;})();
  function prism(cx,cz,w,d,h,y,ink){
    const l=cx-w/2,r=cx+w/2,a=cz-d/2,b=cz+d/2,t=y+h;
    const cap=chapter===3?.37:1;
    const L=cx-w*cap/2,R=cx+w*cap/2,A=cz-d*cap/2,B=cz+d*cap/2;
    const points=[[l,y,a],[r,y,a],[r,y,b],[l,y,b],[L,t,A],[R,t,A],[R,t,B],[L,t,B]];
    for(const [i,face] of [[0,[0,4,5,1]],[1,[1,5,6,2]],[2,[2,6,7,3]],[3,[3,7,4,0]],[4,[4,7,6,5]]]){
      for(const k of [0,1,2,0,2,3]){
        position.push(...points[face[k]]);
        colors.push(ink.r*(.65+i*.078),ink.g*(.65+i*.078),ink.b*(.65+i*.078),1);
      }
    }
  }
  // The ellipse encloses the entire authored field, including its approach.
  const reach=chapter===1?950:chapter===2?1280:chapter===3?625:1160;
  const lateral=chapter===1?360:chapter===2?350:chapter===3?390:310;
  for(const [layer,count] of [[0,32],[1,48]]){
    const ink=new T.Color(chapter===3?0x252e42:look.horizon)
      .multiplyScalar(chapter===1?(layer?.30:.095):chapter===2?(layer?.56:.22):layer?.86:.52);
    for(let i=0;i<count;i++){
      const angle=(i+random()*.54)*Math.PI*2/count,jitter=random()*85;
      const x=Math.sin(angle)*(lateral+layer*235+jitter),z=centre+Math.cos(angle)*(reach+layer*390+jitter);
      const w=19+random()*47;
      const y=chapter===3?-38:-4,h=chapter===3?27+random()*89:24+random()*(layer?185:112);
      prism(x,z,w,w*.8,h,y,ink);
      prism(x-w*.09,z,w*.42,w*.51,h*.26,y+h,ink);
      if(i%8===2)prism(x-w*.09,z,w*.12,w*.12,h*.72,y+h*1.25,ink);
    }
  }
  if(chapter===4){
    const stone=new T.Color(0x333d5b),metal=new T.Color(0x18243f);
    for(const [x,z,y,r] of [[-423,-1380,110,72],[293,-1540,123,85],[380,-1110,73,46],[-58,-1680,110,50]]){
      prism(x,z,r*2.1,r*1.72,y-21,-4,metal);
      prism(x,z,r*2.03,r*1.75,12,y-24,stone);
      for(const [offset,h] of [[-1.32,.95],[1.26,.69]]){
        prism(x+r*offset,z,r*.45,r*.49,h*r+y*.58,0,metal);
        prism(x+r*offset,z,r*.09,r*.10,h*r*.48,h*r+y*.58,stone);
      }
      const ring=(j,k)=>{
        const a=j*Math.PI/8,t=k*Math.PI/8;
        return [x+Math.cos(a)*Math.cos(t)*r,y+Math.sin(t)*r*.70,z+Math.sin(a)*Math.cos(t)*r*.84];
      };
      for(let j=0;j<16;j++)for(let k=0;k<4;k++){
        const a=ring(j,k),b=ring(j+1,k),c=ring(j+1,k+1),d=ring(j,k+1);
        const scale=.63+.38*Math.cos(j*Math.PI/8+.9)+k*.038;
        for(const p of [a,d,b,b,d,c]){
          position.push(...p);colors.push(stone.r*scale,stone.g*scale,stone.b*scale,1);
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  const mesh=new T.Mesh(geometry,material);mesh.name='raven-distant-silhouettes';return mesh;
}

function animatedFittings(chapter,anchors,clock,beacons){
  const geometry=new T.InstancedBufferGeometry().copy(new T.BoxGeometry(1,1,1));
  const socket=[],paint=[],motion=[];
  const c=new T.Color();
  for(const [i,[x,y,z]] of anchors.entries()){
    c.setHex(signals[chapter-1][i]);
    for(let k=0;k<3;k++){
      const lift=chapter===4&&i===3&&k===0?4.4:0;
      socket.push(x+(k-1)*9,y+2+(k%2)*4+lift,z+10-k*10);
      paint.push(c.r,c.g,c.b);motion.push(k,1.3+i*.44+k*.9);
    }
  }
  for(const [i,[x,y,z,ink]] of beacons.entries()){
    socket.push(x,y+.12,z);c.setHex(ink);paint.push(c.r,c.g,c.b);
    motion.push(2+i%3,.73+i*.83);
  }
  geometry.setAttribute('socket',new T.InstancedBufferAttribute(new Float32Array(socket),3));
  geometry.setAttribute('ink',new T.InstancedBufferAttribute(new Float32Array(paint),3));
  geometry.setAttribute('motion',new T.InstancedBufferAttribute(new Float32Array(motion),2));
  geometry.instanceCount=socket.length/3;
  const material=new T.ShaderMaterial({uniforms:{clock,suppressRemote:{value:chapter===2}},vertexShader:/* glsl */`
    uniform float clock;
    uniform bool suppressRemote;
    attribute vec3 socket,ink;
    attribute vec2 motion;
    varying vec3 colorSignal;
    void main(){
      float phase=clock*(.8+.37*motion.x)+motion.y;
      float c=cos(phase),s=sin(phase);
      vec3 q=position*vec3(4.8,.49,.84);
      if(motion.x>2.5)q*=vec3(1.08,.72,1.6);
      if(motion.x>.5)q.xz=mat2(c,s,-s,c)*q.xz;
      if(motion.x>1.5)q.y+=1.7*sin(phase);
      colorSignal=ink*(.25+.95*smoothstep(-.78,.8,sin(phase*1.62)));
      if(suppressRemote&&socket.z<855.&&socket.z>510.){
        float fade=1.-smoothstep(115.,205.,distance(socket,cameraPosition));
        q*=fade;colorSignal*=.45+.55*fade;
      }
      gl_Position=projectionMatrix*viewMatrix*vec4(socket+q,1.);
    }`,fragmentShader:/* glsl */`
    varying vec3 colorSignal;
    void main(){gl_FragColor=vec4(colorSignal,1.);
    #include <colorspace_fragment>
    }`});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='raven-cycling-field-signals';mesh.frustumCulled=false;
  return mesh;
}

const signalPanelPlacements=[
  [
    [[-19,13,669,16,14,.25],[14,17,654,20,15,-.26]],
    [[-66,29,392,22,11,.15],[-29,29,378,15,13,-.23]],
    [[-35,13,110,11,9,.25],[35,13,103,12,10,-.25]],
    [[-12,15,-257,11,19,.03],[18,16,-259,10,21,-.1]],
  ],
  [
    [[-30,22,1802,24,12,.30],[14,20,1793,21,13,-.2]],
    [[-12,11,1279,16,13,.2],[20,14,1266,21,13,-.15]],
    [[75,22,759,16,10,.35],[122,24,744,20,12,-.36]],
    [[-50,20,70,22,14,.38],[4,18,66,17,13,-.24]],
  ],
  [
    [[-20,26,418,19,13,.24],[19,24,408,18,14,-.17]],
    [[75,113,14,20,14,.65],[95,115,-24,19,13,.40]],
    [[-32,176,25,19,15,.25],[21,176,17,24,15,-.36]],
    [[-23,230,22,21,11,.3],[23,232,24,21,11,-.29]],
  ],
  [
    [[-24,22,807,16,18,.43],[9,24,800,18,18,-.27]],
    [[-33,46,339,16,10,.32],[34,46,327,14,10,-.23]],
    [[-15,66,-263,21,19,.3],[33,65,-272,24,17,-.38],
      [-34,67,-207,21,21,.22],[34,67,-207,21,21,-.22]],
    [],
  ],
];

function signalPanels(chapter,clock){
  const geometry=new T.BufferGeometry(),position=[],uv=[],ink=[],c=new T.Color();
  const hsl={h:0,s:0,l:0};
  const alternate=[0xff5a36,0xf59e0b,0xfb923c,0xc084fc];
  for(const [zone,panels] of signalPanelPlacements[chapter-1].entries()){
    for(const [i,[x,y,z,w,h,yaw]] of panels.entries()){
      const tint=chapter===1&&(zone===0||zone===3)?0x38bdf8:
        chapter===3&&zone===3?(i?0x38bdf8:0xf59e0b):
        chapter===4&&zone===2?(i%2?0xc084fc:0xfde047):
        i?signals[chapter-1][zone]:alternate[chapter-1];
      c.setHex(tint).getHSL(hsl,T.SRGBColorSpace);
      c.setHSL(hsl.h,hsl.s*(chapter===1?.90:.60),hsl.l,T.SRGBColorSpace);
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        position.push(x+(u-.5)*w*Math.cos(yaw),y+(v-.5)*h,z-(u-.5)*w*Math.sin(yaw));
        uv.push(u,v);ink.push(c.r,c.g,c.b);
      }
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('ink',new T.Float32BufferAttribute(ink,3));
  const material=new T.ShaderMaterial({uniforms:{clock},side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,vertexShader:`
    attribute vec3 ink;varying vec2 q;varying vec3 lightInk,P;
    void main(){q=uv;lightInk=ink;P=position;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}
  `,fragmentShader:`
    uniform float clock;varying vec2 q;varying vec3 lightInk,P;
    void main(){
      vec2 p=abs(q-.5);
      float corner=p.x+p.y;
      if(corner>.88)discard;
      vec2 basis=vec2(1.,1.73205),s=q*13.;
      vec2 a=mod(s,basis)-.5*basis,b=mod(s-.5*basis,basis)-.5*basis;
      vec2 hex=abs(dot(a,a)<dot(b,b)?a:b);
      float edge=max(hex.x,dot(hex,vec2(.5,.866025)));
      float grid=smoothstep(.452,.49,edge)*(1.-smoothstep(.23,.63,fwidth(s.x)+fwidth(s.y)));
      float border=1.-smoothstep(.008,.027,min(.5-max(p.x,p.y),.88-corner));
      vec3 normal=normalize(cross(dFdx(P),dFdy(P)));
      float rim=pow(1.-abs(dot(normal,normalize(cameraPosition-P))),2.);
      float fade=1.-smoothstep(118.,260.,length(P-cameraPosition));
      float pulse=.92+.08*sin(q.y*18.-clock*1.4);
      gl_FragColor=vec4(lightInk*(.24+.30*grid+.75*border+.48*rim)*pulse,(.35+.15*max(border,grid))*fade);
      #include <colorspace_fragment>
    }
  `});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='raven-field-signal-panels';mesh.renderOrder=4;
  return mesh;
}

function pirateColors(clock){
  const geometry=new T.BufferGeometry(),position=[],uv=[],indices=[];
  for(const [x,y,z,scale] of [[-47,48,1843,1],[55,37,1270,.84],[119,45,732,.73],[-89,61,3,1.58]]){
    const base=position.length/3;
    for(let i=0;i<=10;i++)for(const j of [-1,1]){
      const u=i/10;
      position.push(x+u*40*scale,y+j*12*scale,z);uv.push(u,(j+1)/2);
    }
    for(let i=0;i<10;i++){
      const a=base+i*2;indices.push(a,a+2,a+1,a+2,a+3,a+1);
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
  const material=new T.ShaderMaterial({uniforms:{clock},side:T.DoubleSide,vertexShader:/* glsl */`
    uniform float clock;
    varying vec2 cloth;
    void main(){
      vec3 p=position;cloth=uv;
      p.z+=sin(uv.x*6.5-clock*2.5)*uv.x*4.;
      p.y+=sin(uv.x*4.5-clock*1.6)*uv.x*2.;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,fragmentShader:/* glsl */`
    uniform float clock;
    varying vec2 cloth;
    float oval(vec2 p,vec2 o,vec2 r){return length((p-o)/r);}
    void main(){
      vec2 p=cloth;
      float border=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
      float head=min(oval(p,vec2(.50,.57),vec2(.142,.21)),oval(p,vec2(.60,.45),vec2(.119,.105)));
      float left=oval(p,vec2(.437,.77),vec2(.029,.16));
      float right=oval(p,vec2(.511,.82),vec2(.032,.15));
      float eye=oval(p,vec2(.531,.59),vec2(.048,.070));
      float slash=min(abs(p.y-.238+(p.x-.50)*.43),abs(p.y-.238-(p.x-.50)*.43));
      bool emblem=((min(min(head,left),right)<1.&&eye>1.)||(slash<.018&&abs(p.x-.50)<.156&&p.y<.34));
      if(!emblem&&border>.022&&(sin(p.y*140.-clock*3.)<.89||border>.135))discard;
      vec3 em=vec3(.021,.65,.88)*(.63+.34*sin(p.y*42.-clock*5.));
      gl_FragColor=vec4(em*(emblem?1.:.55),1.);
      #include <colorspace_fragment>
    }`});
  const mesh=new T.Mesh(geometry,material);mesh.name='raven-llama-pirate-colors';return mesh;
}

function drizzle(clock,anchor){
  const points=[];
  for(let i=0;i<390;i++){
    const x=(i*.61803399)%1,y=(i*.41421356)%1,z=(i*.73205081)%1;
    points.push(x,y,z,x,y,z);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('tip',new T.Float32BufferAttribute(Array.from({length:points.length/3},(_,i)=>i%2),1));
  const material=new T.ShaderMaterial({uniforms:{clock,anchor},vertexShader:/* glsl */`
    uniform vec3 anchor;
    uniform float clock;
    attribute float tip;
    varying float fade;
    void main(){
      vec3 d=fract(position+vec3(clock*.028,-clock*.41,clock*.017))-.5;
      fade=smoothstep(.005,.09,.5-max(max(abs(d.x),abs(d.y)),abs(d.z)));
      vec3 world=anchor+d*vec3(130.,49.,130.)+vec3(.26,-1.11,.01)*tip;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,fragmentShader:/* glsl */`
    varying float fade;
    void main(){if(fade<.7)discard;gl_FragColor=vec4(.24,.36,.46,1.);}
    `});
  const rain=new T.LineSegments(geometry,material);rain.name='raven-harbor-drizzle';rain.frustumCulled=false;
  return rain;
}

export function createRavenScenery(root,stage){
  const chapter=stage.episode,look=stage.ravenLook;
  const galleryPartitions=chapter===4?stage.blocks.filter(block=>block.id.startsWith('gallery-wall/')):[];
  const anchors=zones[chapter-1], clock={value:0}, anchor={value:new T.Vector3()};
  const baseExposure=2**(look.exposureEV??0),exposure={value:baseExposure};
  const material=new T.ShaderMaterial({vertexColors:true,uniforms:{nightHarbor,nightHaze,marineLayer,
    tintFog:{value:new T.Color(look.fog)},tintFalloff:{value:look.fade},fieldExposure:exposure},
    vertexShader:sceneVertex,fragmentShader:sceneFragment});
  const assembly=new T.Group();assembly.name='raven-scenery';root.add(assembly);
  const distant=material.clone();
  distant.uniforms=material.uniforms;
  // Field fittings are created before stereo warm-up and share the field's lifetime.
  const {beacons,spots}=fieldDetails(assembly,stage,clock,root.userData.panorama);
  assembly.add(skyline(stage,look,distant),animatedFittings(chapter,anchors,clock,beacons));
  if(chapter!==3)assembly.add(signalPanels(chapter,clock));
  if(chapter===1)assembly.add(dataSky(clock));
  if(chapter===2)assembly.add(pirateColors(clock),drizzle(clock,anchor),orbitalElevator(),gantryFloodlights(stage.floodlights,clock));
  if(chapter===3){
    const relay=relayHolograms(clock);
    assembly.add(cloudSea(clock),...relay.meshes);
    root.userData.updateFieldProjections=relay.update;
  }
  const orbit=chapter===4?observatoryOrbit():null;
  const orbitRange=orbit?sceneryRange():null;
  if(orbit){assembly.add(orbit);orbitRange.add(orbit,0,6000,54);}
  const canvases=chapter===4?galleryCanvases(clock):[];
  if(canvases.length)assembly.add(...canvases);
  const active=anchors.map((_,i)=>({zone:'ABCD'[i],landmark:null,lod:null}));
  const metadata=root.userData.ravenScenery={active};
  const detail={color:{value:null},nr:{value:null}};
  let pending,disposed=false,landmarks,floor,kits,decals;
  function prepare(){
    pending??=(async()=>{
      const assets=await Promise.allSettled([
        loadLandmarks(chapter,look,clock,detail,exposure),loadFieldFloor(root,stage,spots,exposure,clock),
        loadBuildingKits(chapter,stage.buildingKit,look,clock),
      ]);
      try{
        for(const item of assets)if(item.status==='rejected')throw item.reason;
        [landmarks,floor,kits]=assets.map(item=>item.value);
        detail.color.value=floor.detail.color;detail.nr.value=floor.detail.nr;
        decals=await loadDecals(stage,floor.height,clock);
        if(disposed){decals.dispose();floor.dispose();landmarks.dispose();kits?.dispose();return;}
        floor.attach();
        assembly.add(landmarks.group,decals.group);
        if(kits)assembly.add(kits.group);
        metadata.instances=landmarks.instances;
        metadata.decals=decals.counts;
      }catch(error){
        for(const item of assets)if(item.status==='fulfilled')item.value?.dispose();
        landmarks=floor=kits=null;
        throw error;
      }
    })().catch(error=>{pending=null;throw error;});
    return pending;
  }
  function update(run){
    const a=run.actor;
    clock.value=run.time;anchor.value.set(a.x,Math.max(13,a.y+8),a.z);
    orbitRange?.update(Math.min(-482-a.z,(a.y-62)*8));
    for(const mesh of canvases){
      const fixture=stage.venues.find(v=>v.fixture==='illusion'&&Math.abs(v.anchor[1]-mesh.position.z)<1);
      mesh.visible=!!fixture&&Math.abs(a.z-mesh.position.z)<265&&stage.mission.fixture(run,fixture).visible;
    }
    const frusta=root.userData.flightView;
    const bossBackdrop=chapter===4&&a.z<35&&run.units.some(unit=>unit.spec.boss&&unit.hp>0&&!unit.departed);
    landmarks?.update(run,active,frusta,bossBackdrop);
    kits?.update(run,frusta,bossBackdrop,galleryPartitions);
    floor?.update(run);
  }
  // XR-TRANSITION: upload texture by texture and buffers in groups, yielding between frame units
  // behind the shutter (the 63-texture, 43.5 MP burst used to land in one frame).
  async function prepareGPU(renderer){
    if(disposed||!renderer||!landmarks)return;
    const indices=new Set(),vertices=new Set(),textures=new Set();
    const deck=new T.Group();
    const collect=mesh=>{
      if(!mesh.isMesh)return;
      if(mesh.geometry.index)indices.add(mesh.geometry.index);
      for(const attr of Object.values(mesh.geometry.attributes))vertices.add(attr);
      if(mesh.instanceMatrix)vertices.add(mesh.instanceMatrix);
      for(const texture of [mesh.material.map,mesh.material.emissiveMap])if(texture)textures.add(texture);
      for(const uniform of Object.values(mesh.material.uniforms??{})){
        if(uniform.value?.isTexture)textures.add(uniform.value);
      }
    };
    landmarks.group.traverse(collect);decals.group.traverse(collect);
    kits?.group.traverse(collect);
    floor.reflections.traverse(collect);
    for(const mesh of assembly.children)if(mesh.name.startsWith('raven-relay-')||mesh===orbit)collect(mesh);
    if(floor.sides)collect(floor.sides);
    for(const mesh of root.children){
      if(mesh.name==='operation-flight-deck'||mesh.name==='quay-flight-deck'||mesh.name.startsWith('raven-deck-')||
        mesh.name==='raven-textured-aprons'){
        collect(mesh);
        deck.children.push(mesh);
      }
    }
    for(const texture of textures){
      await pace();
      if(disposed)return;
      if(renderer.properties.get(texture).__version!==texture.version)renderer.initTexture(texture);
    }
    const attributes=[...vertices];
    await pace();
    if(disposed)return;
    renderer.prepareXRBuffers?.(indices,new Set());
    for(let i=0;i<attributes.length;i+=24){
      await pace();
      if(disposed)return;
      renderer.prepareXRBuffers?.(new Set(),new Set(attributes.slice(i,i+24)));
    }
    await pace();
    if(disposed)return;
    // The inlays and disk caps share the floor material but have different vertex attributes.
    // Compile both objects while loading, even when the first camera cannot see an inlay.
    if(renderer.xr.isPresenting&&root.parent?.isScene)
      renderer.compile(deck,renderer.xr.getCamera(),root.parent);
  }
  function dispose(){
    disposed=true;assembly.removeFromParent();
    if(metadata.instances){decals.dispose();floor.dispose();landmarks.dispose();kits?.dispose();}
    const materials=new Set();
    assembly.traverse(node=>{node.geometry?.dispose();if(node.isInstancedMesh)node.dispose();if(node.material&&node.name!=='raven-field-fittings')materials.add(node.material);});
    materials.forEach(m=>m.dispose());
  }
  return {prepare,prepareGPU,update,dispose};
}
