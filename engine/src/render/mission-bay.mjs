import {prepareCanvas} from './xr-budget.mjs';
import {renderStereoScene,warmStereoScene} from './xr-resources.mjs';
import * as T from 'three';
import {frames} from '../content/frames.mjs';
import {Batch} from './geometry.mjs';
import {packField} from './field-batches.mjs';
import {makeRig} from './rigs.mjs';
import {mountArmor,releaseArmor} from './articulated-armor.mjs';
import {MissionBoard} from './mission-board.mjs';
import {HangarPointers,boardSurface,handTracking} from './hangar-pointer.mjs';
import {deckPlates} from './yard-deck.mjs';
import {frontEpoch,frontYaw,headPose,seatEye} from './xr-front.mjs';

const dockX=2.92,dockZ=-6.65,dockY=-2.05;
const steel=0x516674,iron=0x344550,shadow=0x202d37,brushed=0x93a7aa;
const oxide=0x955235,ochre=0xd49c53,lamp=0xc3fbff,amber=0xffb664;
const box=(b,x,y,z,w,h,d,c,em=0)=>b.part('box',x,y,z,w,h,d,c,0,0,0,em);
const deck=(b,x,y,z,w,d,c)=>box(b,x,y,z,w,.04,d,c);
const light=(b,x,y,z,w,h,d,c)=>box(b,x,y,z,w,h,d,c,1);
const pi=Math.PI;

function cladding(b,finish,draw){
  const first=b.glow.length;draw();
  (b.cladding??=[]).push([first,b.glow.length,finish]);
}

// Environment light is defined in the hangar's coordinate system and costs a single textured pass.
// The narrow reflections follow the physical luminaires, including when the pilot walks around the hull.
function workshopSteel(){
  const material=new T.ShaderMaterial({
    uniforms:{roomFromWorld:{value:new T.Matrix4()},paint:{value:null},equipment:{value:null},deckPlate:{value:deckPlates},release:{value:0}},
    vertexShader:`
      uniform mat4 roomFromWorld;
      attribute vec3 tint,edgeDistance;attribute float glow,finish;
      varying vec3 P,N,ink,border;varying float lit,surface;varying vec2 panel;
      void main(){
        mat4 local=roomFromWorld*modelMatrix;
        P=(local*vec4(position,1.)).xyz;N=normalize(mat3(local)*normal);ink=tint;lit=glow;panel=uv;border=edgeDistance;surface=finish;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform mat4 roomFromWorld;uniform sampler2D paint,equipment,deckPlate;uniform float release;
      varying vec3 P,N,ink,border;varying float lit,surface;varying vec2 panel;
      void main(){
        vec3 n=normalize(N),v=normalize((roomFromWorld*vec4(cameraPosition,1.)).xyz-P);
        vec3 key=normalize(vec3(-3.,5.5,-2.5)-P);
        vec3 work=normalize(vec3(6.8,1.65,-3.9)-P);
        float k=max(0.,dot(n,key)),w=max(0.,dot(n,work)),up=clamp(n.y*.5+.5,0.,1.);
        vec3 lighting=vec3(.085,.14,.19)+vec3(.08,.14,.20)*up+vec3(.65,.88,1.03)*k+vec3(.78,.39,.15)*w;
        vec3 albedo=ink;
        if(surface>1.5&&surface<2.5&&n.y>.7){
          vec3 patina=texture2D(deckPlate,P.xz*.225+vec2(.17,.34)).rgb;
          float wear=smoothstep(.17,.62,patina.g);
          albedo=mix(ink,patina*patina,.38)*(.39+wear*1.10);
        }else if(surface>.5&&surface<1.5){
          vec2 fac=abs(n.x)>.78?P.zy:P.xy;
          vec3 panelColor=texture2D(equipment,fac*vec2(.245,.30)+vec2(.22,.34)).rgb;
          albedo=mix(ink,panelColor*panelColor,.44)*(.38+.87*smoothstep(.14,.65,panelColor.g));
        }else{
          vec3 patina=texture2D(paint,panel*(surface>2.5 && surface<3.5 ? .81 : .58)).rgb;
          albedo*=.55+.59*smoothstep(.34,.83,patina.g);
        }
        vec3 col=albedo*lighting;
        vec3 r=reflect(-v,n);float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
        float ribbon=pow(max(0.,dot(r,normalize(vec3(-.55,.72,-.44)))),21.);
        float warm=pow(max(0.,dot(r,work)),44.);
        col+=vec3(.17,.29,.35)*ribbon*(.32+rim)+vec3(.47,.24,.08)*warm;
        col+=vec3(.029,.055,.074)*rim;
        if(surface>2.5&&surface<3.5){
          vec3 pixels=border/max(fwidth(border),vec3(.0001));
          float lip=(1.-smoothstep(.12,1.28,min(min(pixels.x,pixels.y),pixels.z)))*(1.-lit);
          float strip=smoothstep(.18,.28,r.y)*(1.-smoothstep(.45,.68,r.y));
          col+=vec3(.16,.29,.36)*strip*(.13+.62*rim);
          col=mix(col,col*.48+mix(vec3(.029,.061,.096),vec3(.52,.32,.16),w*w),lip*.67);
        }
        float foot=exp2(-1.5*dot((P.xz-vec2(3.42,-6.65))*vec2(.82,.67),(P.xz-vec2(3.42,-6.65))*vec2(.82,.67)));
        if(P.y < -1.92)col*=1.-.46*foot*up;
        float launchLane=smoothstep(-12.,-2.,-P.z-15.*(1.-release));
        col=mix(col,ink*(1.1+.45*release*launchLane),clamp(lit,0.,1.));
        if(surface>3.5){
          float distanceAlong=clamp((-P.z-3.)/10.,0.,1.);
          float cleared=smoothstep(distanceAlong,distanceAlong+.12,release*1.15);
          col=mix(ink*.69,vec3(.39,.99,.89),cleared);
        }
        col=mix(col,vec3(.113,.175,.208),smoothstep(10.,31.,length(P))*.32);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
  material.defaultAttributeValues.finish=[0];material.defaultAttributeValues.edgeDistance=[1,1,1];
  return material;
}

function shell(b){
  cladding(b,2,()=>box(b,0,-2.82,-3.7,17,.3,24,iron));
  box(b,0,5.97,-3.7,17,.30,24,iron);
  for(const side of [-1,1]){
    const x=side*8.3;
    box(b,x,1.5,-3.7,.23,8.8,24,steel);
    for(const z of [-13,-7.95,-2.9,2.15,7.2]){
      box(b,x-side*.12,-.14,z,.43,5.4,.48,iron);
      b.link([x-side*.15,2.36,z],[x-side*1.19,4.96,z],.47,steel,.43);
      b.link([x-side*1.19,4.96,z],[x-side*2.65,5.67,z],.37,brushed,.39);
      box(b,x-side*.24,-1.7,z,.51,.92,.80,oxide);
      box(b,x-side*.31,.59,z,.34,1.08,.89,steel);
      box(b,x-side*.51,1.11,z,.11,.24,.64,ochre);
      box(b,x-side*1.84,5.18,z,.85,.18,.53,shadow);
      light(b,x-side*1.84,5.08,z,.71,.033,.42,lamp);
      if(z<7){
        box(b,x-side*.14,2.65,z+2.47,.1,1.23,3.86,shadow);
        for(let j=0;j<3;j++)box(b,x-side*.20,2.65,z+1.22+j*1.23,.05,.92,1.12,0x78999f,.23);
        cladding(b,1,()=>box(b,x-side*.15,-.03,z+2.48,.16,2.46,3.76,0x4c6068));
        for(const offset of [-1.97,1.97])box(b,x-side*.30,-.09,z+2.48+offset,.15,2.51,.12,brushed);
        for(const y of [-.91,-.67])box(b,x-side*.28,y,z+2.47,.145,.145,5.04,brushed);
      }
    }
    box(b,x-side*.51,4.24,-3.1,.20,.31,21,oxide);
  }
  box(b,0,1.4,7.92,16.8,8.7,.3,steel);
  for(const x of [-6,-3.8,-1.6,.6,2.8,5,7.2]){
    cladding(b,1,()=>box(b,x,1.45,7.66,1.94,3.36,.18,iron));
    for(let j=0;j<4;j++)box(b,x,2.43+j*.17,7.53,1.49,.075,.14,brushed);
  }
  for(const z of [-10.5,-5.0,.5,6]){
    for(const y of [4.92,5.64])box(b,0,y,z,15.1,.18,.23,steel);
    for(let x=-7;x<7;x+=1.5)b.link([x,4.99,z],[x+.75,5.57,z],.09,brushed,.12).link([x+.75,5.57,z],[x+1.50,4.99,z],.09,brushed,.12);
    for(const x of [-4.65,1.35,5.15]){
      box(b,x,4.77,z,1.7,.22,.37,iron);
      light(b,x,4.64,z,1.5,.035,.27,x>2?0xffdcaf:lamp);
    }
  }
  // Northern bulkhead has an actual aperture. Its doors reveal the harbour beyond.
  box(b,-5.62,.88,-13.81,5.42,7.65,.63,iron);
  box(b,7.23,.88,-13.81,2.20,7.65,.63,iron);
  box(b,1.60,4.99,-13.81,11.7,2.11,.63,steel);
  for(const x of [-5.45,.34,3.16,7.23]){
    const outer=x< -3||x>6;
    cladding(b,1,()=>box(b,x,outer?1.24:4.59,-13.40,outer?1.78:2.55,outer?2.07:.79,.20,iron));
  }
  for(const x of [-2.95,6.17]){
    box(b,x,.28,-13.37,.52,6.48,.74,steel);
    b.link([x,2.34,-13.2],[x+(x<0?.99:-.99),3.84,-13.2],.42,brushed,.42);
    for(const y of [-.65,.80,2.25])light(b,x,y,-12.95,.12,.66,.06,amber);
  }
  for(let i=0;i<9;i++)box(b,-7.78+i*.47,-.72,-13.39,.18,3.29,.17,i%3?steel:brushed);
}

function serviceDeck(b){
  // The officer stands on the raised bridge. The chassis is grounded in a recessed service well.
  box(b,-1.02,-1.58,2.39,7.68,.34,9.16,steel);
  cladding(b,2,()=>{for(let k=0;k<13;k++)deck(b,-1.03,-1.388,-1.82+k*.69,7.36,.636,k%3?iron:steel);});
  box(b,-.81,-1.59,-2.63,3.12,.32,1.24,steel);
  cladding(b,2,()=>deck(b,-.81,-1.41,-2.62,2.99,1.20,iron));
  for(const x of [-1.85,.21]){
    b.link([x,-1.73,-3.13],[x,-2.35,-1.74],.15,brushed,.17);
    box(b,x,-1.375,-2.77,.52,.067,.38,steel);
    for(const side of [-1,1])box(b,x+side*.18,-1.326,-2.77,.067,.035,.12,ochre);
  }
  for(const x of [-4.72,2.68]){
    for(const z of [-1.61,.5,2.6,4.7,6.48]){
      box(b,x,-.97,z,.084,.86,.09,brushed);
      box(b,x,-1.34,z,.19,.13,.18,ochre);
    }
    for(const y of [-.88,-.56])box(b,x,y,2.43,.077,.071,8.2,brushed);
  }
  for(const x of [-4.57,-3.80,-3.04,1.65,2.40]){
    box(b,x,-1.075,-2.12,.075,.62,.075,brushed);
  }
  for(const [x,w] of [[-3.80,1.59],[2.05,.86]]){
    box(b,x,-.74,-2.12,w,.066,.06,ochre);
    box(b,x,-1.02,-2.12,w,.042,.045,brushed);
  }
  for(const x of [-3.90,1.96])deck(b,x,-1.36,1.7,.065,7.42,ochre);
  b.part('round',dockX,-2.38,dockZ,6.28,.55,6.28,shadow);
  b.part('round',dockX,-2.18,dockZ,5.92,.21,5.92,brushed);
  cladding(b,2,()=>b.part('round',dockX,-2.105,dockZ,5.64,.12,5.64,iron));
  for(let i=0;i<20;i++){
    const a=i*pi/10,x=dockX+Math.sin(a)*2.72,z=dockZ+Math.cos(a)*2.72;
    b.part('box',x,-2.031,z,.31,.034,.095,i%5?ochre:lamp,0,a,0,i%5?0:1);
  }
  for(const side of [-1,1]){
    box(b,dockX+side*3.46,-2.49,-7.72,.43,.28,9.45,steel);
    for(let i=0;i<8;i++){
      const z=-11.8+i*1.20;
      box(b,dockX+side*3.46,-2.31,z,.48,.12,.46,shadow);
      cladding(b,4,()=>light(b,dockX+side*3.46,-2.24,z,.16,.018,.35,0xffc58a));
    }
    const x=dockX+side*2.70;
    box(b,x,-.65,dockZ-1.35,.28,3.10,.31,oxide);
    b.link([x,-1.98,dockZ-.46],[x,-.53,dockZ-1.35],.17,brushed);
    box(b,x,.94,dockZ-1.35,.51,.65,.57,steel);
    light(b,x,.98,dockZ-1.05,.29,.13,.025,lamp);
  }
}

function hoist(b){
  for(const sign of [-1,1]){
    const x=dockX+sign*1.31;
    box(b,x,3.15,dockZ,.043,2.45,.045,brushed);
    box(b,x+sign*.10,3.21,dockZ-.06,.031,2.33,.038,iron);
    box(b,x,1.91,dockZ,.25,.31,.27,ochre);
    b.link([x,1.85,dockZ],[x-sign*.23,1.52,dockZ],.11,brushed,.13);
    b.part('round',x,1.91,dockZ+.139,.19,.06,.19,iron,pi/2);
    b.part('round',x,4.08,dockZ,.45,.56,.45,brushed,0,0,pi/2);
    light(b,x,2.02,dockZ+.15,.11,.038,.025,amber);
  }
  box(b,dockX,4.36,dockZ,3.17,.40,.85,oxide);
  box(b,dockX,4.13,dockZ,2.78,.13,.64,steel);
  for(let j=0;j<6;j++)b.part('box',dockX-.77+j*.31,4.37,dockZ+.432,.105,.28,.035,ochre,0,0,-.46);
  for(const x of [-.75,.75])light(b,dockX+x,4.055,dockZ,.52,.025,.28,0xffdda6);
}

function door(b,side){
  const x=side*2.24;
  box(b,x,.48,0,4.42,6.81,.39,iron);
  for(let i=0;i<5;i++){
    box(b,x,-2.10+i*1.30,.229,4.24,1.17,.10,i%2?steel:0x5f7480);
    box(b,x,-2.50+i*1.30,.298,3.93,.052,.048,brushed);
    if(i===1||i===3)cladding(b,1,()=>box(b,side*3.52,-2.10+i*1.30,.292,1.18,.65,.04,iron));
  }
  for(let i=0;i<3;i++){
    const sx=side*(.37+i*.47);
    b.link([sx,-.40,.322],[sx+side*.48,.08,.322],.149,ochre,.042);
    b.link([sx+side*.48,.08,.322],[sx,.56,.322],.149,ochre,.042);
  }
  box(b,side*.10,.46,.28,.14,6.13,.16,shadow);
  light(b,side*.12,2.05,.373,.046,.90,.025,amber);
}

function pedestal(b){
  for(const side of [-1,1]){
    box(b,side*1.247,0,0,.081,1.55,.13,iron);
    b.link([side*.92,-.72,-.06],[side*.69,-1.49,-.34],.114,brushed,.145);
    b.link([side*.69,-1.49,-.34],[side*.96,-1.49,.02],.102,iron,.13);
    for(const y of [-.66,.67])box(b,side*1.25,y,.074,.10,.18,.035,ochre);
  }
  box(b,0,0,-.036,2.51,1.50,.14,shadow);
  box(b,0,.754,.025,2.53,.073,.14,steel);
  box(b,0,-.748,.026,2.53,.09,.16,steel);
  light(b,0,-.757,.113,.44,.017,.015,lamp);
}

function steelMesh(parent,name,material,build,fixtures=false){
  const batch=new Batch(fixtures?'structure':'interior');batch.fittings=null;build(batch);
  const mesh=batch.mesh(parent);
  if(batch.cladding){
    const slots=new Uint8Array(batch.glow.length);
    for(const [first,end,finish] of batch.cladding)slots.fill(finish,first,end);
    mesh.geometry.setAttribute('finish',new T.BufferAttribute(slots,1));
  }
  const sampler=fixtures?'equipment':'paint';
  material.uniforms[sampler].value??=mesh.material.uniforms.paint.value;
  mesh.material=material;mesh.castShadow=mesh.receiveShadow=false;mesh.name=name;
  return mesh;
}

export function displayFrame(id,material,outfit=null,inspect=null){
  const rig=makeRig(id,false,outfit);
  rig.body.rotation.y=-.065;rig.head.rotation.y=.10;
  for(const [i,arm] of rig.arms.entries()){
    arm.rotation.x=.09;arm.rotation.z=i?.055:-.055;
  }
  rig.root.updateMatrixWorld(true);
  const panels=rig.airframe?.hold();
  const inspection=inspect?.(rig);
  const rows=[],attachments=[];
  rig.root.traverse(mesh=>{if(mesh.isMesh)(mesh.userData.hardpoint?attachments:rows).push({mesh});});
  const geometry=packField(rows,{position:3,normal:3,tint:3,glow:1,uv:2,edgeDistance:3});
  geometry.setAttribute('finish',new T.BufferAttribute(new Uint8Array(geometry.attributes.position.count).fill(3),1));
  for(const {mesh} of rows)mesh.geometry.dispose();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='berthed-'+id;
  const root=new T.Group();root.add(mesh);
  if(panels)root.add(panels);
  for(const {mesh:part} of attachments){part.matrixWorld.decompose(part.position,part.quaternion,part.scale);root.add(part);}
  root.name='mission-bay-docked-frame';
  root.position.set(dockX,dockY,dockZ);
  // Model forward is -Z. Present the chest and the weapon shoulders to the bridge.
  root.rotation.y=3.34;
  const display={root,mesh,inspection,airframe:rig.airframe};
  if(id==='luna')mountArmor(display,id,true);
  return display;
}

export class MissionBay{
  constructor(){
    this.scene=new T.Scene();this.scene.name='mission-bay';this.scene.background=new T.Color(0x647e89);
    this.camera=new T.PerspectiveCamera(64,1,.08,55);
    this.anchor=new T.Group();this.anchor.name='mission-bay-bridge';this.scene.add(this.anchor);
    this.material=workshopSteel();
    steelMesh(this.anchor,'mission-bay-structure',this.material,b=>{shell(b);serviceDeck(b);},true);
    this.hoist=steelMesh(this.anchor,'mission-bay-service-hoist',this.material,hoist);
    this.doors=[-1,1].map(side=>{
      const m=steelMesh(this.anchor,'mission-bay-door-'+(side<0?'left':'right'),this.material,b=>door(b,side));
      m.position.set(1.6,0,-13.6);return m;
    });

    const windowMaterial=new T.MeshBasicMaterial({color:0xabc1c8,toneMapped:false});
    this.outlook=new T.Mesh(new T.PlaneGeometry(23,10),windowMaterial);
    this.outlook.name='mission-bay-harbour';this.outlook.position.set(1.6,1.15,-18);this.anchor.add(this.outlook);
    this.exteriorReady=new Promise(resolve=>{
      this.exterior=new T.TextureLoader().load(new URL('../../assets/art/quay-horizon.webp',import.meta.url).href,texture=>{
        if(!this.closed){
          texture.colorSpace=T.SRGBColorSpace;windowMaterial.color.setHex(0xccd8da);
          windowMaterial.map=texture;windowMaterial.needsUpdate=true;
        }
        resolve();
      },undefined,resolve);
    });

    const stand=this.stand=new T.Group();stand.position.set(-.64,.045,-2.84);stand.rotation.y=.16;
    this.anchor.add(stand);steelMesh(stand,'mission-bay-lectern',this.material,pedestal);
    this.dispatch=new MissionBoard();this.board=this.dispatch.mesh;this.board.position.z=.097;stand.add(this.board);
    this.panelTargets=[boardSurface(this.dispatch)];this.pointers=new HangarPointers(this.scene);
    const hemi=new T.HemisphereLight(0xe1f5ff,0x68625e,1.9);
    const key=new T.DirectionalLight(0xe8fcff,2.5),work=new T.DirectionalLight(0xffbe85,1.6);
    key.position.set(-2,4.6,-2);work.position.set(7.2,2.1,-3.9);
    for(const light of [key,work]){light.target.position.set(dockX,.18,dockZ);this.anchor.add(light,light.target);}
    this.scene.add(hemi);
    this.center=new T.Vector3();this.heading=new T.Vector3();this.point=new T.Vector3();
    this.recenter=()=>{this.placed=false;};
    this.elapsed=0;this.closed=false;this.placed=false;
  }
  align(xr){
    const reference=xr.getReferenceSpace();
    const hand=handTracking(xr);
    if(hand!==this.hand){this.hand=hand;this.placed=false;}
    if(reference!==this.reference){
      this.reference?.removeEventListener?.('reset',this.recenter);
      this.reference=reference;reference?.addEventListener?.('reset',this.recenter);
      this.placed=false;
    }
    if(this.placed&&this.frontEpoch===frontEpoch())return;
    const eyes=xr.getCamera().cameras;
    if(!eyes.length)return;
    // Place the whole lectern inside the overlap of the two forward eye frusta, once at docking.
    const tangent=Math.min(...eyes.map(eye=>{
      const p=eye.projectionMatrix.elements;
      return (1-Math.abs(p[8]))/Math.max(.01,p[0]);
    }));
    this.frustumTangent=tangent;
    this.stand.scale.setScalar(hand ? .31 : 1);
    this.stand.rotation.y=hand?0:.16;
    this.stand.position.set(hand?0:-.64,hand?-.12:.045,hand?-.60:-Math.max(2.84,.34+1.93/(.91*Math.max(.40,tangent))));
    // The room faces the aligned XR front. A turned head is swung back about the
    // neck pivot, so the lectern sits where a front-facing pilot would see it.
    const yaw=frontYaw(xr),head=this.headRotation??=new T.Quaternion();
    seatEye(headPose(eyes,this.center,head),head,yaw,this.anchor.position);
    this.anchor.rotation.y=yaw;this.frontEpoch=frontEpoch();
    this.anchor.updateMatrixWorld(true);
    this.material.uniforms.roomFromWorld.value.copy(this.anchor.matrixWorld).invert();
    this.panelTargets[0].sync();
    this.placed=true;
  }
  clearFrame(){
    if(!this.display)return;
    releaseArmor(this.display);this.display.root.removeFromParent();this.display.root.traverse(o=>o.geometry?.dispose());this.display=null;
  }
  mountFrame(frameId,outfit){
    const id=Object.hasOwn(frames,frameId)?frameId:'commander';
    if(id!==this.frameId||outfit!==this.outfit){
      this.outfit=outfit;
      this.clearFrame();this.frameId=id;this.display=displayFrame(id,this.material,outfit);this.anchor.add(this.display.root);
    }
  }
  async warm(renderer,frameId,outfit){
    this.mountFrame(frameId,outfit);
    // Compile the small button program and allocate its backing buffers under
    // the cover. The real report replaces this card on the next room entry.
    this.dispatch.update({screen:'result',buttons:[{action:'confirm',label:''},{action:'back',label:''}],
      interactionDevice:'xr',interactionTime:0,interactionReduced:true});
    await this.exteriorReady;
    if(!this.closed&&renderer.xr.isPresenting)await warmStereoScene(renderer,this.scene,this.camera,null,{paced:true});
    this.placed=false;this.screen=null;
  }
  draw(renderer,p,dt,reduced){
    this.align(renderer.xr);
    if(p.settlement&&this.placed){
      this.stand.position.x=0;this.stand.rotation.y=0;
      const depth=1.21/(.76*Math.max(.40,this.frustumTangent));
      const scale=this.hand?.60/depth:1;
      this.stand.scale.setScalar(scale);
      this.stand.position.y=this.hand?-.12:.045;
      this.stand.position.z=(.097-depth)*scale;
      this.panelTargets[0].sync();
    }else if(p.screen==='result'&&Number.isFinite(p.ravenProgress)){
      this.stand.position.x=0;this.stand.rotation.y=0;
      this.panelTargets[0].sync();
    }
    this.mountFrame(p.frameId,p.outfit);
    if(p.screen!==this.screen){
      this.screen=p.screen;
      if(p.screen==='result')this.arrived=0;
    }
    this.elapsed=Math.min(.12,Math.max(0,dt||0));this.arrived=Math.min(1,(this.arrived??1)+this.elapsed/.92);
    const progress=p.screen==='launch'?T.MathUtils.clamp(p.departure||0,0,1):0;
    const release=reduced?Number(progress>.46):progress*progress*(3-2*progress);
    const settling=reduced?0:Math.pow(1-this.arrived,2);
    this.display.root.position.y=dockY+.09*settling;
    this.hoist.position.y=.30*settling+release*.90;
    this.hoist.position.z=-release*.40;
    for(let i=0;i<2;i++)this.doors[i].position.x=1.6+(i?1:-1)*release*3.86;
    this.material.uniforms.release.value=release;
    const {left,right}=this.pointers.hands;
    this.dispatch.update(p,left.hover,right.hover);
    this.pointers.update(renderer.xr,null,this.panelTargets,p.screen);
    this.dispatch.update(p,left.hover,right.hover);
    // XR-TRANSITION: a settlement count-up tick uploads only its changed rectangles.
    this.dispatch.flush(renderer);
    if(renderer.xr.isPresenting)prepareCanvas(renderer,this.dispatch.texture);
    renderStereoScene(renderer,this.scene,this.camera);
  }
  dispose(){
    this.closed=true;this.reference?.removeEventListener?.('reset',this.recenter);
    this.clearFrame();this.pointers.dispose();this.dispatch.dispose();this.board.removeFromParent();
    this.exterior.dispose();this.outlook.material.dispose();
    this.anchor.traverse(m=>{if(m.isMesh)m.geometry.dispose();});
    this.material.dispose();this.scene.clear();
  }
}
