import * as T from 'three';
import {cannonStance} from '../engine/firing-stance.mjs';

import {loadFinishAtlas,finishLook,armorBevels,finishVariation,finishBevel,finishCoat,combatPlates,finishLighting,finishShoulder,prepareFinishGeometry} from './semireal-finish.mjs';
import {placeShader} from './place-light.mjs';
import {plateShader} from './field-surface.mjs';

const armorMask=0xff00ff,trimMask=0x00ff00,sensorMask=0x00ffff;
let pending;

export function loadRavenHangarFinish(){
  const look=finishLook();
  if(look==='flat')return Promise.resolve(null);
  pending??=Promise.all([
    loadFinishAtlas(),
    fetch(new URL('../../assets/models/hangar/commander.bin',import.meta.url)).then(response=>{
      if(!response.ok)throw Error('LEGACY-DUMP ambient occlusion');
      return response.arrayBuffer();
    }),
  ]).then(([atlas,berth])=>({...atlas,berthAO:readBerth(berth),body:new Map(),look}))
    .catch(error=>{pending=null;throw error;});
  return pending;
}

const cell=.18,offset=32,row=64,layer=row*row;
const cellKey=(x,y,z)=>x+y*row+z*layer+offset*(1+row+layer);
function readBerth(bytes){
  const src=new DataView(bytes),cells=new Map(),count=src.getUint32(4,true);
  if(src.getUint32(0)!==0x47534231||16+16*count>src.byteLength)throw Error('Incomplete LEGACY-DUMP bake');
  for(let i=0;i<count;i++){
    const p=16+i*16;
    const x=src.getInt16(p,true)/2000,y=src.getInt16(p+2,true)/2000,z=src.getInt16(p+4,true)/2000;
    const key=cellKey(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell));
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push([x,y,z,src.getInt8(p+6)/127,src.getInt8(p+7)/127,src.getInt8(p+8)/127,src.getUint8(p+13)]);
  }
  return cells;
}

function bodyExposure(cells,positions,normals){
  const baked=new Uint8Array(positions.count),memo=new Map();
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const nx=normals.getX(i),ny=normals.getY(i),nz=normals.getZ(i);
    const key=[x,y,z,nx,ny,nz].join('/');
    if(memo.has(key)){baked[i]=memo.get(key);continue;}
    const center=cellKey(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell));
    let weight=0,light=0;
    for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++)for(let h=-1;h<=1;h++){
      const nearby=cells.get(center+h+j*row+k*layer);
      if(!nearby)continue;
      for(const [px,py,pz,a,b,c,ao] of nearby){
        const distance=(x-px)**2+(y-py)**2+(z-pz)**2,alignment=nx*a+ny*b+nz*c;
        if(distance>.033||alignment<.69)continue;
        const w=(1-distance/.033)**4*(alignment-.68);
        light+=ao*w;weight+=w;
      }
    }
    const value=weight?light/weight:222;
    baked[i]=value;memo.set(key,baked[i]);
  }
  return new T.BufferAttribute(baked,1,true);
}

function bodyEdges(position,index){
  // The rig has independent triangles. Weld positions just for the edge lookup,
  // and exclude the shared diagonal of a flat plate from the wear mask.
  const weld=new Map(),ids=[],edges=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const ab=new T.Vector3(),ac=new T.Vector3(),dist=new Uint16Array(position.count*3),full=65535;
  for(let i=0;i<position.count;i++){
    const key=a.fromBufferAttribute(position,i).toArray().map(n=>Math.round(n*10000)).join('/');
    if(!weld.has(key))weld.set(key,weld.size);
    ids[i]=weld.get(key);
  }
  for(let i=0;i<index.count;i+=3){
    const corners=[index.getX(i),index.getX(i+1),index.getX(i+2)];
    a.fromBufferAttribute(position,corners[0]);b.fromBufferAttribute(position,corners[1]);c.fromBufferAttribute(position,corners[2]);
    ab.subVectors(b,a);ac.subVectors(c,a);
    const normal=ab.cross(ac),area=normal.length();
    if(area<.000001)continue;
    const n=normal.divideScalar(area).toArray();
    const lengths=[b.distanceTo(c),c.distanceTo(a),a.distanceTo(b)];
    for(let k=0;k<3;k++){
      const id1=ids[corners[(k+1)%3]],id2=ids[corners[(k+2)%3]],base=corners[k]*3;
      const key=Math.min(id1,id2)*weld.size+Math.max(id1,id2),previous=edges.get(key);
      dist[base+k]=Math.round(Math.min(1,area/lengths[k])*full);
      if(previous&&n[0]*previous.n[0]+n[1]*previous.n[1]+n[2]*previous.n[2]>.965){
        for(const corner of corners)dist[corner*3+k]=full;
        for(const corner of previous.corners)dist[corner*3+previous.k]=full;
      }else if(!previous)edges.set(key,{n,corners,k});
    }
  }
  return new T.BufferAttribute(dist,3,true);
}

const vertex=`
  // STAGE: a room that turns with the pilot's front (the result bay) hands over the way from the world into itself.
  #ifdef STAGE
    uniform mat4 stage;
  #endif
  #ifdef WEAPON
    varying vec2 printUV;
  #else
    attribute vec3 tint;
    attribute float glow,headJoint;
    uniform float yaw;
    uniform vec3 neck,armorPaint,trimPaint,sensorPaint;
    #ifdef S2
      attribute vec4 finishEdge;
      varying vec4 edge;
    #else
      attribute vec3 finishEdge;
      varying vec3 edge;
    #endif
    varying vec4 pigment;
    varying float painted;
  #endif
  attribute float finishAO;
  varying vec3 P,N,Q,L;
  varying float ambient;
  void main(){
    vec3 p=position,n=normal;
    #ifdef WEAPON
      printUV=uv;
    #else
      float angle=yaw*headJoint,cs=cos(angle),sn=sin(angle);
      mat3 turn=mat3(cs,0.,-sn,0.,1.,0.,sn,0.,cs);
      p=neck+turn*(p-neck);n=turn*n;
      vec3 color=tint;
      bool primary=tint.r>.99&&tint.g<.01&&tint.b>.99;
      bool secondary=tint.r<.01&&tint.g>.99&&tint.b<.01;
      bool sensor=tint.r<.01&&tint.g>.99&&tint.b>.99;
      painted=primary||secondary?1.:0.;
      if(primary)color=armorPaint;
      if(secondary)color=trimPaint;
      if(sensor)color=sensorPaint;
      pigment=vec4(color,glow);
      edge=finishEdge;
    #endif
    Q=position;L=normal;ambient=finishAO;
    #ifdef STAGE
      mat4 home=stage*modelMatrix;
    #else
      mat4 home=modelMatrix;
    #endif
    P=(home*vec4(p,1.)).xyz;
    N=normalize(mat3(home)*n);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;

const fragment=`
  uniform sampler2D finish;
  uniform samplerCube gantry;
  #ifdef STAGE
    uniform mat4 stage;
  #endif
  varying vec3 P,N,Q,L;
  varying float ambient;
  // PLACE: the flat hangar lights hull, weapons and hall by one description (bay-light). Everyone else keeps the studio rig.
  #ifdef PLACE
  ${placeShader}
  ${plateShader}
  #endif
  #ifdef WEAPON
    varying vec2 printUV;
    uniform sampler2D factory;
  #else
    uniform vec3 swapPoint;
    uniform float swapPulse;
    #ifdef S2
      varying vec4 edge;
    #else
      varying vec3 edge;
    #endif
    varying vec4 pigment;
    varying float painted;

    vec3 stencil(vec4 bounds,vec2 tile,vec2 p){
      vec2 uv=(p-bounds.xy)*bounds.zw;
      vec2 uvAtlas=(tile+clamp(uv,0.,1.)*vec2(255.,127.)+.5)/vec2(1024.,512.);
      float inside=step(0.,min(uv.x,uv.y))*step(max(uv.x,uv.y),1.);
      return texture2D(finish,uvAtlas).rgb*inside;
    }
    vec3 markings(vec3 q,vec3 n){
      if(n.z<-.63&&q.z<-.30){
        if(q.y>2.80&&q.y<3.28&&q.x<.62&&q.x>-.02)
          return stencil(vec4(-.60,3.22,1.70,-4.85),vec2(512.,0.),vec2(-q.x,q.y));
        if(q.y>.66&&q.y<1.16&&abs(q.x)>.29&&abs(q.x)<.83){
          if(q.x<0.)return stencil(vec4(.28,.938,2.64,-8.7),vec2(512.,128.),vec2(abs(q.x),q.y));
          return stencil(vec4(-.66,.937,3.52,-9.0),vec2(768.,0.),vec2(-q.x,q.y));
        }
      }
      if(n.z>.61&&q.z>.58&&q.y>2.52&&q.y<2.88&&abs(q.x)>.27&&abs(q.x)<.74)
        return stencil(vec4(.30,2.84,2.65,-7.7),vec2(512.,128.),vec2(q.x+(q.x<0.?.98:0.),q.y));
      return vec3(0.);
    }
    float groove(float d){
      float pixel=min(.012,fwidth(d));
      return 1.-smoothstep(.002,.006+pixel,abs(d));
    }
  #endif
  #if defined(S2) && !defined(WEAPON)
    float segment(vec2 p,vec2 a,vec2 b){
      vec2 line=b-a;
      return length(p-a-line*clamp(dot(p-a,line)/dot(line,line),0.,1.));
    }
    float panelDistance(vec3 p,vec3 n){
      vec2 front=vec2(abs(p.x),p.y);
      if(n.z<-.50&&p.z<-.24){
        float chest=min(segment(front,vec2(.18,2.85),vec2(.43,2.91)),
                        segment(front,vec2(.43,2.91),vec2(.81,2.91)));
        float shoulder=segment(front,vec2(.91,3.08),vec2(1.55,3.16));
        float arm=min(segment(front,vec2(.94,2.22),vec2(1.38,2.22)),
                      segment(front,vec2(1.38,2.22),vec2(1.47,2.08)));
        float knee=segment(front,vec2(.34,.80),vec2(.80,.86));
        return min(min(chest,shoulder),min(arm,knee));
      }
      if(abs(n.x)>.52&&abs(p.x)>.89){
        vec2 flank=p.zy;
        return min(segment(flank,vec2(-.38,3.17),vec2(.34,3.22)),
                   segment(flank,vec2(-.51,2.12),vec2(-.10,2.16)));
      }
      if(n.y>.58&&p.y>2.72){
        vec2 top=vec2(abs(p.x),p.z);
        return min(segment(top,vec2(1.23,-.38),vec2(1.24,.33)),
                   segment(top,vec2(.33,-.57),vec2(.64,-.36)));
      }
      return 1.;
    }
  #endif
  void main(){
    vec3 eye=cameraPosition;
    #ifdef STAGE
      eye=(stage*vec4(cameraPosition,1.)).xyz;
    #endif
    vec3 n=normalize(N),local=normalize(L),v=normalize(eye-P);
    vec3 direction=normalize(vec3(-3.7,5.3,1.7));
${finishVariation}
    #ifdef S2
      float rubber=0.,bevelLight=0.;
      #ifndef WEAPON
${finishBevel}
        float grooveDistance=panelDistance(Q,local);
        float footprint=clamp(length(dFdx(Q))+length(dFdy(Q)),.001,.024)*.5;
        float recess=(1.-smoothstep(.002+footprint*.25,.008+footprint,grooveDistance))*painted;
        vec3 seamGradient=right*dFdx(grooveDistance)+up*dFdy(grooveDistance);
        vec3 seamOut=seamGradient*inversesqrt(max(dot(seamGradient,seamGradient),1e-15));
        float seamLip=smoothstep(.001,.005+footprint,grooveDistance)*
          (1.-smoothstep(.007,.016+footprint,grooveDistance))*painted;
        n=normalize(n-.72*bevel*inward-.45*seamLip*seamOut);
        bevelLight=bevel*(.10+.90*smoothstep(-.16,.70,dot(n,direction)))*mix(.54,1.,smoothstep(.6,2.2,Q.y));
      #endif
    #endif
    float face=dot(n,direction),facing=max(0.,dot(n,v));
    float fresnel=pow(max(0.,1.-facing),4.);
    float seam=0.,lip=0.,chip=0.,dirt=0.,metal=.34,rough=.45;
    vec3 color;
    #ifdef WEAPON
      color=texture2D(factory,printUV).rgb;
      color*=mix(vec3(.83,.90,.98),vec3(.57,.64,.69),smoothstep(.21,.71,dot(color,vec3(.21,.71,.08))));
      float bevel=smoothstep(.12,.45,1.-max(an.x,max(an.y,an.z)));
      #ifdef S2
        float luminance=dot(color,vec3(.25,.60,.15));
        rubber=1.-smoothstep(.018,.065,luminance);
        chip=bevel*smoothstep(.65,.79,variation.g)*(1.-rubber);
        bevelLight=bevel*.26*(1.-rubber);
        dirt=(1.-ambient)*.18+smoothstep(.54,.79,variation.b)*.10;
        metal=.36;
        rough=.38;
      #else
      chip=smoothstep(.65,.81,variation.g)*(.17+.83*bevel);
      lip=bevel*.18;
      dirt=(1.-ambient)*.48+smoothstep(.54,.79,variation.b)*.20;
      metal=.44;
      #endif
    #else
      #ifdef S2
      chip=(1.-smoothstep(.72,1.65,distanceToEdge))*smoothstep(.49,.65,variation.g)*painted;
      seam=recess;
      float lower=1.-smoothstep(.12,1.14,Q.y);
      float soot=smoothstep(.57,.98,Q.z)*smoothstep(1.62,2.76,Q.y);
      dirt=(.18*lower+.17*soot)*smoothstep(.30,.72,variation.b);
      float luminance=dot(pigment.rgb,vec3(.25,.60,.15));
      rubber=(1.-painted)*(1.-smoothstep(.019,.052,luminance));
      metal=mix(.76,.12,painted);
      rough=mix(.255,.405,painted);
      float brush=.97+.03*sin(plane.y*155.+variation.r*4.);
      vec3 coat=pigment.rgb*mix(.93,.68,smoothstep(.05,.71,luminance))*vec3(.87,.967,1.043);
      color=mix(pigment.rgb*mix(.48*brush,.67,rubber),coat,painted);
      #else
      float distance=min(edge.x,min(edge.y,edge.z));
      lip=(1.-smoothstep(.003,.020,distance))*painted;
      chip=lip*smoothstep(.56,.77,variation.g);
      float shin=1.-smoothstep(.68,1.25,Q.y),foot=1.-smoothstep(.09,.57,Q.y);
      float exhaust=smoothstep(.48,.97,Q.z)*smoothstep(1.25,2.65,Q.y);
      dirt=(shin*.26+foot*.48+exhaust*.53+(.97-ambient)*.22)*smoothstep(.22,.70,variation.b);
      if(local.z<-.55&&Q.z<-.25){
        float ankle=groove(Q.y-.20-.1*abs(Q.x))*(1.-smoothstep(.31,.40,Q.y));
        float knee=groove(Q.y-.814-.12*(abs(Q.x)-.5))*smoothstep(.30,.41,abs(Q.x));
        float chest=groove(Q.y-2.82-.12*abs(Q.x))*smoothstep(.26,.40,abs(Q.x));
        seam=max(ankle,max(knee,chest))*painted;
      }
      metal=mix(.72,.24,painted);
      rough=mix(.53,.43,painted);
      float brush=.92+.08*sin(plane.y*155.+variation.r*4.);
      color=pigment.rgb*mix(.54*brush,1.,painted);
      #endif
      vec3 ink=markings(Q,local)*painted;
      float printWear=(1.-chip*.74)*(1.-.22*dirt);
      float stencilContrast=smoothstep(.10,.34,dot(color,vec3(.25,.60,.15)));
      color=mix(color,vec3(.036,.041,.038),ink.b*.75*printWear);
      color=mix(color,mix(vec3(.79,.73,.58),vec3(.075,.083,.073),stencilContrast*(1.-ink.b)),ink.r*.94*printWear);
      color=mix(color,vec3(.81,.43,.064),ink.g*.94*printWear);
    #endif
    #if defined(S2) && defined(PLACE)
${finishCoat}
${combatPlates}
    float key=.5,glint=0.;
    // On show: a gun being chosen must read as steel, not as a hole.
    color=color*1.3+vec3(.013,.014,.016);
    vec3 lit=placeRadiance(P,normalize(N),n,v,color*.84,metal,rough,ao);
    #elif defined(S2)
${finishLighting}
    // Two narrow inspection bars and a warm glancing edge from the open bay.
    vec3 stripDir=reflect(-v,n);
    float workLight=pow(max(0.,dot(stripDir,normalize(vec3(.26,.83,.46)))),28.);
    float rearBar=pow(max(0.,dot(n,normalize(vec3(.48,.46,-.81)))),4.);
    lit+=vec3(.54,.705,.86)*workLight*(.12+metal*.54)*(1.-rubber)*ao;
    lit+=vec3(.358,.187,.067)*pow(max(.0,dot(stripDir,normalize(vec3(.75,.15,-.65)))),18.)*(.2+.6*metal);
    lit+=vec3(.13,.26,.41)*rearBar*(.38+fresnel)*(.27+ao*.73);
    lit*=mix(.56,1.04,smoothstep(.05,2.85,P.y));
    #else
    color*=mix(.73,1.22,variation.r)*mix(1.,.26,clamp(dirt,0.,.90))*(1.-.55*seam);
    color=mix(color,vec3(.29,.31,.31),chip*.90);
    metal=mix(metal,.91,chip);
    rough=clamp(rough+.33*dirt+.15*seam-.22*chip+.19*(variation.r-.5),.17,.85);
    float key=clamp(face*.60+.42,0.,1.);
    vec3 direct=mix(vec3(.20,.25,.30),vec3(1.21,1.05,.83),key);
    vec3 reflection=textureLod(gantry,reflect(-v,n),rough*4.8).rgb;
    vec3 spec=mix(vec3(.062),clamp(color*1.35+vec3(.10),0.,.83),metal);
    float glint=pow(max(0.,dot(n,normalize(v+direction))),mix(84.,16.,rough));
    vec3 lit=color*direct*ao+reflection*(spec+fresnel*.18)*(1.-rough*.41)*ao;
    lit+=vec3(1.,.87,.65)*glint*(.07+.22*metal)*ao;
    lit+=lip*vec3(.082,.090,.096)*(.26+.74*key)*(1.-dirt*.60)*ao;
    #endif
    #ifndef WEAPON
      if(pigment.a>0.){
        vec3 lensReflection=textureLod(gantry,reflect(-v,n),.65).rgb;
        vec3 lens=pigment.rgb*(1.44+.46*key)+lensReflection*(.20+.60*fresnel)+glint*.35;
        lit=mix(lit,lens,pigment.a);
      }
      vec3 delta=Q-swapPoint;
      lit+=vec3(.62,.25,.053)*swapPulse*exp(-14.*dot(delta,delta));
    #endif
    #if defined(S2) && !defined(PLACE)
${finishShoulder}
    #endif
    gl_FragColor=vec4(lit,1.);
    #include <colorspace_fragment>
  }`;

export class RavenHangarFinish{
  constructor(asset,legacy,stage=null){
    this.asset=asset;
    this.legacy=legacy;
    this.stage=stage;
    this.armorPaint=new T.Color();this.trimPaint=new T.Color();this.sensorPaint=new T.Color();
    this.weapons=new Map();
    this.hull=this.material(null);
  }
  palette(outfit){
    this.armorPaint.setHex(outfit.armorColor);
    this.trimPaint.setHex(outfit.trim);
    this.sensorPaint.setHex(outfit.sensor);
    return {...outfit,armorColor:armorMask,trim:trimMask,sensor:sensorMask};
  }
  material(factory){
    const {finish,cube}=this.asset;
    const {neck,yaw,swapPoint,swapPulse}=this.legacy.uniforms;
    const uniforms={finish:{value:finish},gantry:{value:cube}};
    if(factory)uniforms.factory={value:factory};
    else Object.assign(uniforms,{neck,yaw,swapPoint,swapPulse,
      armorPaint:{value:this.armorPaint},trimPaint:{value:this.trimPaint},sensorPaint:{value:this.sensorPaint}});
    const defines={};
    if(factory)defines.WEAPON=1;
    if(this.asset.look==='s2')defines.S2=1;
    if(this.stage){defines.STAGE=1;uniforms.stage=this.stage;}
    const material=new T.ShaderMaterial({name:factory?'raven-weapon-finish':'raven-hull-finish',
      uniforms,defines,vertexShader:vertex,fragmentShader:fragment,toneMapped:false});
    material.defaultAttributeValues.headJoint=[0];
    return material;
  }
  mount(hull,outfit){
    const {geometry}=hull.mesh,{position,normal,tint}=geometry.attributes;
    const key=outfit.weapons.slice(2).map(weapon=>Number(!!cannonStance(weapon))).join('/')+(outfit.treads?'/tracks':'')+'/'+(outfit.legModel??'biped')+'/'+position.count;
    let body=this.asset.body.get(key);
    if(!body){
      body={
        finishAO:bodyExposure(this.asset.berthAO,position,normal),
        finishEdge:this.asset.look==='s2'?armorBevels(position,geometry.index,tint):bodyEdges(position,geometry.index)
      };
      this.asset.body.set(key,body);
    }
    // Three releases geometry-owned buffers when a paint or loadout change replaces the hull.
    for(const [name,value] of Object.entries(body))geometry.setAttribute(name,value.clone());
    for(const name of ['uv','edgeDistance','finish'])geometry.deleteAttribute(name);
    hull.mesh.material=this.hull;
    hull.airframe?.swap(outfit);
    hull.root.traverse(mesh=>{
      const slot=mesh.userData.ravenSlot;
      if(slot!=null)this.mountWeapon(mesh,outfit.weapons[slot]);
    });
  }
  mountWeapon(mesh,weapon){
    const factory=mesh.material?.map;
    if(!factory){
      if(mesh.geometry.hasAttribute('tint')){
        prepareFinishGeometry(mesh.geometry);
        mesh.material=this.hull;
      }
      return;
    }
    const model=weapon.part?.model,ao=this.asset.weaponAO.get(model);
    if(ao?.count!==mesh.geometry.attributes.position.count)throw Error('Missing LEGACY-DUMP weapon bake: '+model);
    mesh.geometry.setAttribute('finishAO',ao.clone());
    if(!this.weapons.has(factory))this.weapons.set(factory,this.material(factory));
    mesh.material=this.weapons.get(factory);
  }
  async warm(renderer,bay){
    const root=bay.hulls[0].root;
    const indices=new Set(),vertices=new Set(),textures=new Set([this.asset.finish,this.asset.cube]);
    for(const material of this.weapons.values())textures.add(material.uniforms.factory.value);
    root.traverse(mesh=>{
      if(!mesh.geometry)return;
      if(mesh.geometry.index)indices.add(mesh.geometry.index);
      for(const attr of Object.values(mesh.geometry.attributes))vertices.add(attr);
    });
    for(const texture of textures)renderer.initTexture(texture);
    renderer.prepareXRBuffers?.(indices,vertices);
    await renderer.compileAsync(root,bay.camera,bay.scene);
  }
  dispose(){
    this.hull.dispose();
    for(const material of this.weapons.values())material.dispose();
  }
}
