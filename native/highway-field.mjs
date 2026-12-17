import * as T from 'three';
import {pace} from '../render/frame-budget.mjs';
import {lodMask,sceneryFade} from './scenery-lod.mjs';
import {loadFieldFloor} from './field-floor.mjs';
import {loadDecals} from './field-decals.mjs';
import {loadHighwayModels} from './highway-models.mjs';
import {boostRings,highwayCover,highwayInk as ink,highwayLandmarks,highwayPoint,highwayStation,highwaySurface,
  railOffset,siriGate,trainBrakingSeconds,trainTerminalStation} from './highway-layout.mjs';

const dark=0x161f2b, steel=0x37475c;
const tuple=p=>[p.x,p.height,p.z];
const orange=0xff923b;
const shifted=(p,x,y,z)=>[p.x+x*Math.cos(p.yaw)+z*Math.sin(p.yaw),p.height+y,p.z+x*Math.sin(p.yaw)-z*Math.cos(p.yaw)];
const cube=new T.BoxGeometry(1,1,1);
const xyz=cube.attributes.position,index=cube.index.array;
const coords=new T.Vector3(), color=new T.Color(), matrix=new T.Matrix4(), rotation=new T.Quaternion(), scale=new T.Vector3();
const up=new T.Vector3(0,1,0),forward=new T.Vector3(0,0,1);
const height=(x,z,y)=>highwaySurface(x,z,y+.5)??y;

class Shapes {
  positions=[];
  colors=[];
  lights=[];
  push(x,y,z,tint,glow){
    this.positions.push(x,y,z);this.colors.push(tint.r,tint.g,tint.b);this.lights.push(glow);
  }
  plate(corners,shade,glow=0){
    const tint=color.setHex(shade);
    for(const i of [0,1,2,0,2,3])this.push(...corners[i],tint,glow);
  }
  solid(position,size,direction,shade,glow=0){
    const tint=color.setHex(shade);
    matrix.compose(coords.fromArray(position),direction,scale.fromArray(size));
    for(const i of index){
      coords.fromBufferAttribute(xyz,i).applyMatrix4(matrix);
      const face=Math.floor(i/4),light=glow?1:[.66,.83,1,.57,.92,.75][face];
      this.push(coords.x,coords.y,coords.z,{r:tint.r*light,g:tint.g*light,b:tint.b*light},glow);
    }
  }
  box(p,w,h,d,tint,glow=0,yaw=0){
    this.solid(p,[w,h,d],rotation.setFromAxisAngle(up,-yaw),tint,glow);
  }
  link(a,b,w,h,tint,glow=0){
    const delta=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),length=delta.length();
    if(length<.001)return;
    this.solid(a.map((x,i)=>(x+b[i])/2),[w,h,length],
      rotation.setFromUnitVectors(forward,delta.multiplyScalar(1/length)),tint,glow);
  }
  stripe(a,b,width,y,shade,glow=0){
    const edge=(p,d)=>shifted(p,d,y,0),tint=color.setHex(shade),half=width/2;
    const corners=[edge(a,-half),edge(a,half),edge(b,half),edge(b,-half)];
    for(const i of [0,1,2,0,2,3])this.push(...corners[i],tint,glow);
  }
  mesh(material,name){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    geometry.setAttribute('signal',new T.Float32BufferAttribute(this.lights,1));
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name;
    return mesh;
  }
}

function guardrails(batch,coarse,s,end){
  const road=highwayPoint(s),next=highwayPoint(end);
  for(const side of [-1,1]){
    const rail=side*31.6;
    batch.link(shifted(road,rail,1.85,0),shifted(next,rail,1.85,0),.4,.62,steel);
    batch.box(shifted(road,rail,.86,0),.62,1.8,.67,steel,0,road.yaw);
    if(s%20===0)batch.link(shifted(road,side*31.35,1.74,0),shifted(next,side*31.35,1.74,0),
      .084,.27,side<0?ink.cyan:orange,.94);
  }
  // The low-detail guide stays visible beyond the instanced track range.
  for(const offset of [-1.7,1.7])coarse.stripe(highwayPoint(s,railOffset+offset),highwayPoint(end,railOffset+offset),
    .12,.99,0x078aa6,.8);
}

function buildDeck(floor,coarse,structure,s,end){
  const a=highwayPoint(s),b=highwayPoint(end);
  const deck=(x0,x1,y,wEnd=x1)=>floor.plate([shifted(a,x0,y,0),shifted(a,x1,y,0),shifted(b,wEnd,y,0),shifted(b,x0,y,0)],0x0e1420);
  deck(-32,32,0);
  if(s>=910&&s<4370)deck(34,49,-18);
  if(s>=260&&s<470){
    const edge=t=>32+Math.min(30,(t-260)*1.25,(470-t)*1.25);
    floor.plate([shifted(a,32,0,0),tuple(highwayPoint(s,edge(s))),
      tuple(highwayPoint(end,edge(end))),shifted(b,32,0,0)],dark);
  }
  for(const side of [-1,1]){
    const x=side*32;
    coarse.plate([shifted(a,x,0,0),shifted(a,x,-3,0),shifted(b,x,-3,0),shifted(b,x,0,0)],steel);
    structure.link(shifted(a,x,-2.1,0),shifted(b,x,-2.1,0),.3,.35,0x182e41);
  }
  guardrails(structure,coarse,s,end);
  if(s%20===0)for(let lane=1;lane<8;lane++){
    const x=-32+lane*8;
    structure.stripe(highwayPoint(s,x),highwayPoint(s+10,x),.56,.035,ink.cyan,.97);
    structure.stripe(highwayPoint(s+10,x),highwayPoint(s+12,x),.56,.035,ink.cyan,.97);
  }
  for(const side of [-1,1]){
    const x=side*29.6;
    structure.stripe(highwayPoint(s,x),highwayPoint(end,x),.88,.032,ink.cyan,.94);
  }
  if(s>=3730)for(const x of [-13,13]){
    structure.stripe(highwayPoint(s,x),highwayPoint(end,x),.68,.043,orange,.93);
  }
  structure.plate([shifted(a,-32,.042,-.13),shifted(a,32,.042,-.13),
    shifted(a,32,.042,.13),shifted(a,-32,.042,.13)],0x242e3b);
}

function city(material){
  const skyline=new T.Group(),chunks=new Map();
  skyline.name='highway-skyline-parallax';
  const windowTint=[0x149ee8,0x087fc4,0xffa14d,0x245b9d,0x18c1f4];
  for(const side of [-1,1])for(let layer=0;layer<2;layer++)for(let i=0;i<62;i++){
    const cell=side+'/'+Math.floor(i/9);
    if(!chunks.has(cell))chunks.set(cell,new Shapes());
    const buildings=chunks.get(cell);
    const road=highwayPoint(-180+i*83);
    const x=road.x+side*(405+layer*415+105*Math.sin(i*1.43));
    const z=2580-i*89+layer*46,w=22+24*(1+Math.sin(i*1.8)),d=25+w*.54;
    const h=35+(layer+1)*(53+39*Math.cos(i*2.9))+((i%12===0)?63:0);
    buildings.box([x,h/2-8,z],w,h,d,layer?0x100f23:0x101b2a);
    buildings.box([x,h-6,z],w*.67,6,d*.62,layer?0x171e32:0x18283a);
    if(i%4===0){
      buildings.box([x,h+3,z],.9,13,.9,dark);
      buildings.box([x,h+10,z],2.4,2.1,2,0xff544e,1.5);
    }
    // Keep the far windows and signs apart in the XR depth buffer.
    const windowGap=.65,signGap=.95;
    const face=x-side*(w*.5+windowGap),end=z+d*.5+windowGap;
    for(let y=19; y<h-8;y+=11){
      for(let col=0;col<3;col++){
        if((col*3+i*2+y)%7<2)continue;
        const shade=windowTint[(i+col*2+y)%5],rz=z+d*(col-1)*.28,rx=x+w*(col-1)*.28;
        buildings.plate([[face,y,rz-3.7],[face,y,rz+3.7],[face,y+3.1,rz+3.7],[face,y+3.1,rz-3.7]],shade,.91);
        if(layer===0)buildings.plate([[rx-4.2,y,end],[rx+4.2,y,end],[rx+4.2,y+3.1,end],[rx-4.2,y+3.1,end]],shade,.91);
      }
    }
    if(layer===0&&i%7===2){
      const r=d*.27,y=h*.63,sign=x-side*(w*.5+signGap);
      buildings.plate([[sign,y,z-r],[sign,y,z+r],[sign,y+10,z+r],[sign,y+10,z-r]],i%2?0x2989f5:0xd8622c,2.85);
    }
  }
  for(const buildings of chunks.values())skyline.add(buildings.mesh(material,'highway-city-block'));
  return skyline;
}

function streakMaterial(clock,tint,hot){
  return new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    uniforms:{clock,heat:{value:0},tint:{value:new T.Color(tint)},hot:{value:new T.Color(hot)}},
    vertexShader:`
      varying vec2 q;
      void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,fragmentShader:`
      uniform float clock,heat;
      uniform vec3 tint,hot;
      varying vec2 q;
      void main(){
        float w=abs(q.x-.5)*2.;
        float width=mix(.75,.30,q.y);
        float edge=1.-smoothstep(.07,width,w);
        float inner=1.-smoothstep(.0,width*.45,w);
        float pulse=.81+.19*sin(q.y*57.-clock*38.+q.x*7.);
        float tail=pow(1.-q.y,1.3)*smoothstep(.0,.055,q.y);
        gl_FragColor=vec4(mix(tint,hot,inner*(1.-q.y)),edge*pulse*tail*heat);
        #include <colorspace_fragment>
      }
    `});
}

function streaks(material,name,positions){
  const pieces=[],position=[],uv=[];
  for(const {x,y,z,width,length} of positions)for(const axis of [0,1]){
    const offset=position.length/3,dx=width*(1-axis),dy=width*axis;
    position.push(x-dx,y-dy,z,x+dx,y+dy,z,x+dx*.56,y+dy*.56,z+length,x-dx*.56,y-dy*.56,z+length);
    uv.push(0,0,1,0,1,1,0,1);
    pieces.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(pieces);
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;
  return mesh;
}

export function attachHighway(root,stage){
  const ground=root.getObjectByName('operation-flight-deck');
  ground.visible=false;
  const previousDispose=root.userData.dispose;
  const clock={value:0},speed={value:0},trainSpeed={value:0},exposure={value:1.03},observer={value:new T.Vector3()};
  const roadStation={value:0};
  const contacts=Array.from({length:32},()=>new T.Vector4(0,0,0,0));
  const material=new T.ShaderMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,
    uniforms:{clock,speed,observer,roadStation,contacts:{value:contacts},fog:{value:new T.Color(stage.ravenLook.fog).multiplyScalar(.54)}},
    vertexShader:`
      attribute float signal;varying vec3 ink,p;varying float glow;varying vec4 clip;
      #ifdef ROAD_DETAIL
        attribute float chunkStation;
        varying float detailStation;
      #endif
      #ifdef TOLL_ARM
        varying vec2 armCenter;
      #endif
      void main(){ink=color;p=(modelMatrix*vec4(position,1.)).xyz;glow=signal;
        #ifdef ROAD_DETAIL
          detailStation=chunkStation;
        #endif
        #ifdef TOLL_ARM
          armCenter=modelMatrix[3].xz+vec2(6.,0.);
        #endif
        clip=projectionMatrix*viewMatrix*vec4(p,1.);gl_Position=clip;}
    `,fragmentShader:`
      uniform float clock,speed;uniform vec3 fog,observer;uniform vec4 contacts[32];
      ${lodMask}
      ${sceneryFade}
      #ifdef ROAD_DETAIL
        uniform float roadStation;
        varying float detailStation;
      #endif
      #ifdef TOLL_ARM
        varying vec2 armCenter;
      #endif
      uniform mat4 projectionMatrix;
      varying vec3 ink,p;varying float glow;varying vec4 clip;
      void main(){
        float range=distance(cameraPosition,p);
        #ifdef ROAD_DETAIL
          float coverage=sceneryCoverage(roadStation-detailStation,vec3(-690.,690.,55.));
          coverage*=1.-smoothstep(340.,490.,distance(observer.xz,p.xz));
          if(coverage<1. && lodNoise(p)>=coverage)discard;
        #endif
        #ifdef TOLL_ARM
          float coverage=sceneryCoverage(distance(observer.xz,armCenter),vec3(22.,10000.,12.));
          if(coverage<1. && lodNoise(p)>=coverage)discard;
        #endif
        float rhythm=.83+.17*sin(clock*(2.+4.*speed)+p.z*.14);
        float energy=glow;
        if(glow>2.5){
          vec2 ndc=clip.xy/clip.w;
          float visible=(1.-smoothstep(.57,.64,abs(ndc.x)))*(1.-smoothstep(.62,.72,ndc.y));
          for(int i=0;i<32;i++){
            if(contacts[i].w<=0.)break;
            vec4 target=projectionMatrix*viewMatrix*vec4(contacts[i].xyz,1.);
            if(target.w<=0.)continue;
            float radius=clamp(contacts[i].w/target.w,.055,.45);
            visible*=smoothstep(radius,radius+.12,length(ndc-target.xy/target.w));
          }
          energy=1.25*visible;
          if(visible<.002)discard;
          gl_FragColor=vec4(ink*energy*(.85+.15*sin(p.y*5.-clock*2.)),1.);
          #include <colorspace_fragment>
          return;
        }
        if(glow>1.4)energy*=smoothstep(-.8,.2,sin(clock*2.4+p.z*.015));
        energy*=1.-smoothstep(330.,1880.,range);
        vec3 c=ink*(.84+energy*rhythm*(.46+.28*speed));
        float fade=(1.-exp(-range*.00082))*(glow>.1?.49:.73);
        gl_FragColor=vec4(mix(c,fog,fade),1.);
        #include <colorspace_fragment>
      }`});
  const floorMaterials=new T.MeshBasicMaterial({color:0x273141,side:T.DoubleSide});
  const scenery=new T.Group(),spots=[],cells=[],floorDeck=new Shapes(),frame=new Shapes();
  const detailMaterial=material.clone();detailMaterial.uniforms=material.uniforms;
  detailMaterial.defines={ROAD_DETAIL:1};
  for(let start=-140;start<4920;start+=200){
    const batch=new Shapes(),end=Math.min(start+200,4920);
    for(let s=start;s<end;s+=10)buildDeck(floorDeck,frame,batch,s,s+10);
    for(let s=start+30;s<end;s+=80){
      const p=highwayPoint(s);
      frame.box(shifted(p,0,-4.6,0),73,3.8,7,dark,0,p.yaw);
      for(const side of [-1,1]){
        const height=p.height-3;
        frame.box(shifted(p,side*22,height/2-p.height,0),8,height,10,steel,0,p.yaw);
        batch.box(shifted(p,side*22,-7,0),13,8,14,dark,0,p.yaw);
      }
      frame.box(shifted(p,railOffset,-p.height/2-6,0),5,p.height-10,7,dark,0,p.yaw);
      if(s>950&&s<4300)batch.box(shifted(p,41,-20,0),16,4,20,steel,0,p.yaw);
    }
    for(const p of highwayCover)if(p.s>=start&&p.s<end){
      const h=p.h-p.bottom;
      frame.box([p.x,p.bottom+h/2,p.z],p.w,h,p.d,dark);
      for(const x of [-1,1])for(const z of [-.38,0,.38])
        batch.box([p.x+x*p.w*.504,p.bottom+h*.5,p.z+z*p.d],.15,h*.82,.43,steel);
      batch.box([p.x,p.h-.9,p.z+p.d*.501],p.w*.64,.37,.12,ink.blue,.93);
    }
    const mesh=batch.mesh(detailMaterial,'highway-structure');
    const s=(start+end)/2;
    mesh.geometry.setAttribute('chunkStation',new T.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count).fill(s),1));
    scenery.add(mesh);cells.push({mesh,s});
  }
  const top=floorDeck.mesh(floorMaterials,'raven-deck-cap');
    const positions=top.geometry.attributes.position,roadUV=[];
    for(let i=0;i<positions.count;i++){
      const p=highwayStation(positions.getX(i),positions.getZ(i));
      roadUV.push(p.side,p.s);
    }
    top.geometry.setAttribute('roadUV',new T.Float32BufferAttribute(roadUV,2));
  scenery.add(top,frame.mesh(material,'highway-road-silhouette'));
  scenery.add(city(material));
  const abutments=new Shapes();
  for(const {s} of highwayLandmarks['bay-bridge-pylon']){
    const p=highwayPoint(s),base=p.height-42;
    for(const x of [-59.1,59.1])for(const z of [-75.95,75.95]){
      const foot=shifted(p,x,base*.5-p.height,z);
      abutments.box(foot,24,base,38,dark,0,p.yaw);
      abutments.box([foot[0],base-1,foot[2]],27,2,41,steel,0,p.yaw);
    }
  }
  scenery.add(abutments.mesh(material,'highway-bridge-foundations'));
  for(const p of highwayLandmarks['highway-light-pole']){
    const lamp=highwayPoint(p.s,Math.sign(p.side)*24);
    spots.push([lamp.x,lamp.z,11,10,p.side>0?orange:ink.cyan,lamp.height,.47]);
  }
  for(const [s,x,tint,power] of [[199,-21,ink.blue,1],[199,21,ink.blue,1],[336,49,orange,.9],
    [359,48,orange,.75],[4765,-16,ink.blue,.8],[4765,13,ink.blue,.8]]){
    const lamp=highwayPoint(s,x);
    spots.push([lamp.x,lamp.z,22,18,tint,lamp.height,power]);
  }
  const starPositions=[];
  for(let i=0;i<540;i++){
    const angle=i*2.39996323,altitude=.1+.9*(i+.5)/540,radius=Math.sqrt(1-altitude**2)*2450;
    starPositions.push(radius*Math.cos(angle),altitude*2450,radius*Math.sin(angle));
  }
  const starGeometry=new T.BufferGeometry();
  starGeometry.setAttribute('position',new T.Float32BufferAttribute(starPositions,3));
  const stars=new T.Points(starGeometry,new T.PointsMaterial({color:0x92a5bf,size:1.1,sizeAttenuation:false,depthWrite:false,fog:false,toneMapped:false}));
  stars.name='highway-stars';scenery.add(stars);
  const sea=new T.Mesh(new T.PlaneGeometry(13000,13000),new T.ShaderMaterial({uniforms:{clock},
    vertexShader:`varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform float clock;varying vec3 p;void main(){
      vec3 v=normalize(cameraPosition-p);float r=distance(cameraPosition,p);
      float waves=sin(p.x*.077+p.z*.26+clock*.85+2.*sin(p.x*.09-p.z*.06))*.5+.5;
      float chop=sin(p.z*.48-p.x*.19+clock*.6)*.5+.5;
      vec3 c=mix(vec3(.009,.016,.023),vec3(.032,.066,.10),pow(1.-abs(v.y),3.));
      c+=waves*chop*(.07+pow(max(0.,dot(v,normalize(vec3(.31,.18,.94)))),7.))*.026;
      gl_FragColor=vec4(mix(c,vec3(.035,.056,.082),1.-exp(-r*.00086)),1.);
      #include <colorspace_fragment>
    }`}));
  sea.rotation.x=-Math.PI/2;sea.position.y=-.8;sea.name='highway-bay';scenery.add(sea);
  const gate=highwayPoint(205),barriers=new T.Group();
  const armMaterial=material.clone();armMaterial.uniforms=material.uniforms;
  armMaterial.defines={TOLL_ARM:1};
  for(const x of [-24,-8,8,24]){
    const bar=new Shapes();
    bar.box([6.1,0,0],12.2,.34,.45,dark);
    bar.box([6.1,.045,-.24],12.12,.09,.04,ink.blue,1);
    for(let i=1;i<6;i++)bar.box([i*1.95,-.02,-.25],.26,.23,.06,0xd3edff,.62);
    const mesh=bar.mesh(armMaterial,'toll-lane-arm'),pivot=shifted(gate,x-6,1.56,0);
    mesh.position.fromArray(pivot);barriers.add(mesh);
  }
  scenery.add(barriers);
  const restGate=highwayPoint(siriGate.bar,48),restFittings=new Shapes();
  restFittings.box(shifted(restGate,-10,1.16,0),.46,2.3,1,steel,0,restGate.yaw);
  restFittings.box(shifted(restGate,-4,1.85,0),12,.28,.36,orange,1.1,restGate.yaw);
  scenery.add(restFittings.mesh(material,'siri-toll-bar'));

  const exhaustMaterial=streakMaterial(clock,ink.orange,0xfff3d5);
  const exhaust=streaks(exhaustMaterial,'grok-orange-white-exhaust',
    [-1.25,1.25].map(x=>({x,y:2.85,z:1.5,width:2.4,length:49})));
  const brakeMaterial=streakMaterial(clock,0xff621a,0xfff0d1);
  const brakes=streaks(brakeMaterial,'maglev-brake-sparks',
    [-3.05,3.05].flatMap(x=>[0,1,2,3].map(i=>({x:x+i*.49*Math.sign(x),y:.12+i*.36,z:10-i*4,width:1.25+i*.31,length:22+i*5}))));
  scenery.add(exhaust,brakes);
  const signalMaterial=new T.MeshBasicMaterial({color:orange,toneMapped:false});
  const signalGeometry=new T.BoxGeometry(3.55,1.48,.25);
  const signalHeads=new T.Group(),signalFrames=new Shapes(),signalPose=new T.Object3D();
  const signalLights=new T.InstancedMesh(signalGeometry,signalMaterial,6);
  signalLights.name='tunnel-approach-signal-lights';
  let signalIndex=0;
  for(const s of [3832,4000,4760])for(const side of [-23,23]){
    const p=highwayPoint(s,side);
    signalFrames.box(shifted(p,0,2.6,0),.44,5.2,.51,steel,0,p.yaw);
    signalFrames.box(shifted(p,0,5.1,0),4.35,2.15,1.22,dark,0,p.yaw);
    signalPose.position.fromArray(shifted(p,0,5.1,-.64));signalPose.rotation.y=-p.yaw;
    signalPose.updateMatrix();
    signalLights.setMatrixAt(signalIndex++,signalPose.matrix);
  }
  signalHeads.add(signalLights,signalFrames.mesh(material,'tunnel-approach-signal-masts'));
  scenery.add(signalHeads);
  const taxiMaterial=new T.MeshBasicMaterial({color:0xa8dbe7,toneMapped:false});
  const taxis=Array.from({length:3},(_,i)=>{
    const taxi=new T.Mesh(new T.BoxGeometry(1.3,.57,16+i*5),taxiMaterial);
    scenery.add(taxi);return taxi;
  });
  root.add(scenery);
  let floor,decals,models,disposed=false,preparing,station=0;
  root.userData.highwayAttachment=id=>models?.attachment(id);
  root.userData.updateFieldProjections=(run,eyes)=>{
    models?.updateKits(run,station,eyes);
  };
  root.userData.prepareHighway=(reduced,renderer)=>preparing??=(async()=>{
    const tops=[top];
    const assets=await Promise.allSettled([
      loadFieldFloor(root,{...stage,floorMeshes:tops,floorHeight:height},spots,exposure,clock),
      loadDecals(stage,height,clock),loadHighwayModels(stage.ravenLook,clock,trainSpeed),
    ]);
    const rejected=assets.find(result=>result.status==='rejected');
    if(rejected||disposed){
      for(const result of assets)if(result.status==='fulfilled')result.value.dispose();
      if(rejected)throw rejected.reason;
      return;
    }
    [floor,decals,models]=assets.map(result=>result.value);
    floor.attach();
    root.add(decals.group,models.group);
    for(const texture of [...floor.textures,decals.atlas]){await pace();renderer?.initTexture(texture);}
    await pace();
    models.prepare(renderer);
  })().catch(error=>{preparing=null;throw error;});
  const back=new T.Vector3(),threats=[];
  root.userData.updateHighway=run=>{
    const a=run.actor,t=run.flightTime??run.time,p=highwayStation(a.x,a.z);
    station=p.s;
    roadStation.value=station;
    const train=run.train,terminal=train?.nose>=trainTerminalStation;
    clock.value=t;speed.value=a.abOutput??0;trainSpeed.value=train&&!train.broken?Math.min(1,train.speed/36):0;
    floor?.update(run);
    observer.value.set(a.x,a.y,a.z);
    for(const cell of cells)cell.mesh.visible=Math.abs(cell.s-p.s)<690;
    models?.update(run,p.s);
    stars.position.set(a.x,0,a.z);
    const brakingAge=train?.brakingAge??0;
    signalMaterial.color.setHex(terminal&&brakingAge>=2.2?0xff392f:orange)
      .multiplyScalar(.86+.14*Math.cos(t*3));
    brakes.visible=!!terminal&&!train.broken&&brakingAge<trainBrakingSeconds+1;
    if(brakes.visible){
      const car=train.cars[0];
      brakes.position.set(car.x,car.height,car.z);
      brakes.rotation.y=-car.yaw;
      brakeMaterial.uniforms.heat.value=(.55+.45*Math.sin(Math.PI*Math.min(1,brakingAge/trainBrakingSeconds)))*(1-T.MathUtils.smoothstep(brakingAge,trainBrakingSeconds-1,trainBrakingSeconds+1));
    }
    const breach=run.tollBreachTime??-1;
    const closed=breach<0?0:Math.min(1,Math.max(0,(t-breach)/.46));
    for(const arm of barriers.children){
      arm.rotation.z=(1-closed)*1.52;
      arm.visible=Math.hypot(a.x-arm.position.x-6,a.z-arm.position.z)>22;
    }
    const grok=run.units.find(u=>u.id==='grok'&&!u.departed);
    const dashing=grok?.dashPhase==='run'||grok?.dashPhase==='turn';
    exhaust.visible=!!grok&&(grok.departing||dashing||grok.dashPhase==='charge');
    if(exhaust.visible){
      exhaust.position.set(grok.x,grok.y,grok.z);
      if(dashing&&grok.dash){
        back.set(-grok.dash.x,-grok.dash.y,-grok.dash.z).normalize();
        exhaust.quaternion.setFromUnitVectors(forward,back);
      }else if(grok.departing)exhaust.rotation.set(Math.PI/2,-grok.yaw,0,'YXZ');
      else exhaust.rotation.set(0,-grok.yaw,0);
      const length=grok.dashPhase==='charge'?.22:grok.dashPhase==='turn'?.65:1;
      exhaust.scale.z=length*(1+.07*Math.sin(t*22));
      exhaustMaterial.uniforms.heat.value=grok.dashPhase==='turn'?.62:1;
    }
    threats.length=0;
    for(const u of run.units)if(u.faction==='enemy'&&u.hp>0&&!u.departed)threats.push(u);
    threats.sort((u,v)=>Number(!!v.spec.boss)-Number(!!u.spec.boss)||
      (u.x-a.x)**2+(u.z-a.z)**2-((v.x-a.x)**2+(v.z-a.z)**2));
    for(const [i,contact] of contacts.entries()){
      const u=threats[i];
      if(u)contact.set(u.x,u.y+u.center,u.z,u.radius*2+8);
      else contact.w=0;
    }
    for(const [i,taxi] of taxis.entries())taxi.position.set(a.x+(i%2?-1:1)*(225+i*63),157+16*i+9*Math.sin(t*.7+i),
      a.z+((t*(23+i*8)+i*170)%870)-670);
  };
  root.userData.dispose=()=>{
    disposed=true;floor?.dispose();decals?.dispose();models?.dispose();
    previousDispose();
    floorMaterials.dispose();signalMaterial.dispose();detailMaterial.dispose();
  };
  return root;
}
