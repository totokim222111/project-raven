import * as T from 'three';
import {pace} from '../render/frame-budget.mjs';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {center} from '../engine/space.mjs';
import {sniperLineEnd} from '../render/turret-warnings.mjs';
import {lodMask,sceneryRange} from './scenery-lod.mjs';
import {archiveBlocks,archiveClutter,archiveInk as ink,archivePoint,columns,constitution,court,doors,ductX,gates,gateTop,
  gateWidth,ground,Shaft,shutters,shutterState,shelves,station,terminals,watchScan} from './archive-layout.mjs';

const decor={steel:0x3b424a,trim:0x515762,seal:0x080d16,bronze:0x806044,stone:0x9a9586,ice:0x445566};
const models={
  gate:'s07_laser_gate',plinth:'s07_constitution_plinth',shutter:'s07_shaft_shutter',
};
const kitUrl='./assets/models/structures/stage07-structures.glb';
const modelPalette=new T.Color(),dummy=new T.Object3D();

const wallShade=new T.Vector3(-.46,.79,.4).normalize();
const normal=new T.Vector3();
const guarded=new WeakSet();

function guardNearEye(material,fade,enabled=null){
  if(!material||guarded.has(material))return;
  guarded.add(material);
  material.userData.archiveEyeClip=true;
  const compile=material.onBeforeCompile,signature=material.customProgramCacheKey();
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    // In a perspective pass 1/w is reciprocal eye-space depth. This also
    // rejects the full 1 m sphere when a long streak crosses either eye.
    if(enabled)shader.uniforms.archiveEyeGuard=enabled;
    const activation=enabled?'archiveEyeGuard':'1.';
    const header=enabled?'uniform float archiveEyeGuard;\n':'';
    const source=header+shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,
      '$&\nif('+activation+'>.5&&gl_FragCoord.w>1.)discard;\n');
    const end=source.lastIndexOf('}');
    shader.fragmentShader=fade?source.slice(0,end)+
      '\ngl_FragColor.a *= mix(1.,smoothstep(1.,8.,1./gl_FragCoord.w),min(1.,'+activation+'));\n'+
      'if('+activation+'>1.5&&gl_FragCoord.w>.125)gl_FragColor.a=min(.30,gl_FragColor.a);\n'+source.slice(end):source;
  };
  material.customProgramCacheKey=()=>signature+'|archive-eye-'+(enabled?'toggle':'always')+(fade?'-fade':'');
  material.needsUpdate=true;
}
export function prepareArchiveWorldEffects(view){
  if(view.archiveEyeGuard)return;
  view.archiveEyeGuard={value:1};
  const batches=[...view.effectBuckets,view.ordnance.hostile,view.ordnance.friendly,
    view.ordnance.wakes,view.melee.surface,view.wrecks.plates];
  for(const batch of batches)guardNearEye(batch?.mesh.material,Boolean(batch?.mesh.material.transparent),view.archiveEyeGuard);
  for(const part of [view.driveJets.flow,view.driveJets.igniters,view.driveJets.wash])
    guardNearEye(part.material,true,view.archiveEyeGuard);
}

function mesh(geometry,material,name,x=0,y=0,z=0){
  const object=new T.Mesh(geometry,material);
  object.name=name;object.position.set(x,y,z);return object;
}
function deckBuilder(finishPanels=false){
  const positions=[],colors=[],uvs=[];
  const box=new T.BoxGeometry().toNonIndexed();
  let plane;
  const shape=new T.Object3D();
  function add(geometry,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,lit=true,openFront=false,openBack=false){
    shape.position.set(x,y,z);shape.rotation.set(rx,ry,rz);shape.scale.set(w,h,d);shape.updateMatrix();
    const geometryNormal=geometry.attributes.normal,point=new T.Vector3(),xyz=geometry.attributes.position,uv=geometry.attributes.uv;
    modelPalette.setHex(color);
    for(let i=0;i<xyz.count;i++){
      // BoxGeometry emits its positive and negative Z caps last.
      if(i>=24&&(i<30?openFront:openBack))continue;
      point.fromBufferAttribute(xyz,i).applyMatrix4(shape.matrix);positions.push(point.x,point.y,point.z);
      normal.fromBufferAttribute(geometryNormal,i).applyEuler(shape.rotation);
      const shade=lit?.68+Math.max(-.44,normal.dot(wallShade))*.39:1;
      colors.push(modelPalette.r*shade,modelPalette.g*shade,modelPalette.b*shade);
      if(finishPanels)uvs.push(uv.getX(i),uv.getY(i));
    }
  }
  function block(x,y,z,w,h,d,color,rx=0,ry=0,rz=0,lit=true,openFront=false,openBack=false){
    add(box,color,x,y,z,w,h,d,rx,ry,rz,lit,openFront,openBack);
  }
  function face(x,y,z,w,h,color,yaw,lit=true){
    plane??=new T.PlaneGeometry().toNonIndexed();
    add(plane,color,x,y,z,w,h,1,0,yaw,0,lit);
  }
  function finish(){
    box.dispose();
    plane?.dispose();
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    if(finishPanels)g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    return g;
  }
  return {add,block,face,finish,get vertexCount(){return positions.length/3;}};
}
function choice(group,name,build,material){
  const b=deckBuilder(material.userData.panelFinish);build(b);
  const object=mesh(b.finish(),material,name);group.add(object);return object;
}
function panelFinish(rack=false){
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  material.name='archive-structural-finish';
  material.userData.panelFinish=true;
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 panelUv; varying vec3 panelView;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\npanelUv=uv;panelView=mvPosition.xyz;');
    shader.fragmentShader='varying vec2 panelUv; varying vec3 panelView;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
        #include <color_fragment>
        vec2 edges=min(panelUv,1.-panelUv);
        float edge=min(edges.x,edges.y),key=edges.x<edges.y?panelUv.x:panelUv.y;
        float groove=1.-smoothstep(.005,.029,edge);
        float bevel=smoothstep(.018,.038,edge)*(1.-smoothstep(.047,.067,edge));
        float wear=step(.82,fract(panelUv.x*41.))*step(.76,fract(panelUv.y*35.));
        vec3 n=normalize(cross(dFdx(panelView),dFdy(panelView)));
        float reflection=pow(max(0.,dot(n,normalize(vec3(-.45,.72,.53)-normalize(panelView)))),6.);
        float steel=1.-smoothstep(.23,.47,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
        diffuseColor.rgb*=.97-.19*groove+bevel*mix(.08,.26,step(.5,key))+wear*.036;
        diffuseColor.rgb+=reflection*mix(vec3(.029,.023,.017),vec3(.08,.095,.115),steel);
      `);
    if(rack){
      shader.vertexShader='attribute float rackCoverage; varying float vRackCoverage; varying vec3 rackWorld;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          rackWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
          vRackCoverage=rackCoverage;`);
      shader.fragmentShader=lodMask+'varying float vRackCoverage; varying vec3 rackWorld;\n'+
        shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
          if(vRackCoverage<1. && lodNoise(rackWorld*.125)>=vRackCoverage)discard;`);
    }
  };
  material.customProgramCacheKey=()=>rack?'archive-rack-finish':'archive-structural-finish';
  return material;
}
function route(b,s,width){
  const p=archivePoint(s),y=p.height;
  for(let i=0;i<5;i++){
    const x=(i-2)*width/5;
    b.block(x,y-.24,p.z,width/5-.3,.48,11.74,[0x263044,0x30394b,0x2a3345][((i+Math.round(s/12))%3+3)%3],-.052*(s<580));
  }
  for(const side of [-1,1]){
    const x=side*(width/2-6);
    b.block(x,y+.04,p.z,s<1180?2.5:1.35,.13,11,ink.ochre,0,0,0,false);
    if(s<1180){
      const lane=side*(s<580?25.5:11);
      b.block(lane,y+.055,p.z,1.65,.12,11.64,ink.ochre,0,0,0,false);
      b.block(lane-side*2.15,y+.064,p.z+4.45,4.5,.13,.48,ink.gold,0,0,0,false);
      b.block(lane+side*2.4,y+.04,p.z,2.4,.12,11.42,0x435264);
    }
    if(s%36===0){
      b.block(x-side*2.7,y+.06,p.z,.3,.19,7.5,ink.gold,0,0,0,false);
      b.block(x,y+.065,p.z+5.5,4.2,.18,.26,decor.ice);
    }
  }
}
const enclosureWidth=s=>s<588?120:s<1190?203:s<1480?250:86;
function arch(b,s,r,foot,height){
  const {z}=archivePoint(s);
  const step=Math.PI/12;
  const widthAt=enclosureWidth(s);
  const joins=adjacent=>adjacent>=0&&adjacent<1620&&enclosureWidth(adjacent)===widthAt&&
    (adjacent<580)===(s<580);
  const openFront=joins(s-60),openBack=joins(s+60);
  for(let n=0;n<12;n++){
    const a=(n+.5)*step,x=r*Math.cos(a),y=foot+height*Math.sin(a);
    const orientation=Math.atan2(height*Math.cos(a),-r*Math.sin(a));
    const width=Math.hypot(r*Math.sin(a),height*Math.cos(a))*step;
    // A continuous run of the same cross-section has no internal caps.
    // At the transitions, stagger the exposed miter caps in depth.
    const end=33+(n%2)*.32,front=openFront?30:end,back=openBack?30:end;
    b.block(x,y,z+(front-back)*.5,width+.8,5.4,front+back,n%3?decor.steel:decor.trim,
      0,0,orientation,true,openFront,openBack);
    b.block(x,y-.55,z-32,width+1.15,8.8,4.1,decor.stone,0,0,orientation);
    if(n%2===0)b.block(x*.94,y-2,z-29.5,width*.88,3.45,1.2,ink.ochre,0,0,orientation,false);
    if(n===2||n===9)b.block(x-2.6*Math.sin(orientation),y+2.6*Math.cos(orientation),
      z-10,width*.54,2.8,30,0xa55212,0,0,orientation,false);
  }
}
function enclosure(b,deck,s){
  const {z}=archivePoint(s),y=ground(s),width=enclosureWidth(s);
  for(let d=-24;d<=24;d+=12)route(deck,s+d,width);
  if(s<1620)arch(b,s,width/2+2,s<580?21:47,s<580?41:68);
  const shaft=s>=1620;
  for(const side of [-1,1]){
    if(s>=120&&s<=600){
      b.block(side*37,-6,z,2.7,48,60,decor.steel);
      // Recess the band ends from the structural end caps at the district seam.
      b.block(side*38.45,5,z,2.2,3.8,59.72,ink.ochre,0,0,0,false);
      for(const d of [-21,0,21]){
        b.block(side*38.65,-6,z+d,.72,45,17,decor.trim);
        for(const y of [-21,-12,-3,9])b.block(side*39.08,y,z+d,.3,.3,15,decor.bronze);
        b.block(side*39.23,-12,z+d-7,.4,4.4,1.22,ink.ochre,0,0,0,false);
      }
      // The approach runs inside the baffles. Give their inward faces the
      // same service modules and visible amber bands as the maintenance side.
      for(const d of [-20,0,20])for(const [i,level] of [-23,-11,1,13].entries()){
        b.block(side*35.58,level,z+d,.28,11.45,19.25,i%2?0x425369:0x29364b);
        b.block(side*35.31,level-4.46,z+d,.25,i%2?.63:1.65,18.3,i%2?0x747f80:ink.ochre,0,0,0,false);
        b.block(side*35.20,level+.6,z+d-7.75,.44,7.2,.72,0x778389);
      }
    }
    const x=side*(width/2+.8);
    b.block(x,shaft?91:y+36,z,5,shaft?246:132,60,shaft?0x26344a:decor.steel);
    for(let i=0;i<(shaft?10:5);i++){
      const h=(shaft?-12:y+3)+i*(shaft?23:13);
      b.block(x-side*2.65,h,z,1.6,10,56,i%2?decor.trim:0x253347);
      b.block(x-side*3.2,h+4.35,z,.7,shaft?1.65:1.15,55,i%3===1?ink.ochre:decor.bronze,0,0,0,false);
      // The end trim wraps over the cassette rather than sharing its top and bottom planes.
      b.block(x-side*3.2,h,z-26.5,2,10.18,1.8,decor.stone);
      if(s>=2040)for(const dz of [-18,0,18]){
        b.block(x-side*3.7,h,z+dz,1.1,8.6,15.8,i%2?0x45576a:0x364c60);
        b.face(x-side*4.75,h-.4,z+dz+6.7,.56,7.2,0x7fabb8,-side*Math.PI/2);
      }
      if(i%2===0){
        b.block(x-side*3.25,h+1.2,z,1,5.8,22,ink.ochre,0,0,0,false);
        b.block(x-side*(s>=2040?4.08:3.74),h+1.2,z,1,3.7,15.2,0x9a4f17,0,0,0,false);
      }
    }
    if(shaft){
      // Butt the beam to the wall at y=214. Overlapping their old
      // volumes put differently painted end caps on the same plane.
      b.block(x-side*2.8,216,z,10.6,4,60,decor.steel);
      b.block(x-side*3.4,211,z,7,1,52,ink.ochre);
    }
  }
  if(s>=2100){
    for(let zOffset=-24;zOffset<=24;zOffset+=12){
      deck.block(0,179.6,z+zOffset,83,.8,11.73,0x303a50);
      const seams=[[-30,0x3b4659],[-10,0x455064],[10,0x343c50],[30,0x4c586b]];
      for(const [x,paint] of seams){
        deck.block(x,180.036,z+zOffset,19.62,.076,11.50,paint);
        deck.block(x-8,180.084,z+zOffset+4.65,2.8,.07,.56,decor.stone);
      }
      for(const x of [-23.4,23.4])deck.block(x,180.17,z+zOffset,1.24,.21,10.5,ink.ochre,0,0,0,false);
    }
  }
  if(shaft){
    b.block(0,229,z,82,5,60,decor.steel);
    if(s>=2100){
      // The low ceiling above the extraction deck is broken into removable service panels.
      const liners=[[0,38,0x2d3b50],[-29,18,0x515762],[29,18,0x333e4f]];
      for(const [x,w,color] of liners)for(const dz of [-20,0,20]){
        b.block(x,226.2,z+dz,w,.7,18.8,color);
        b.block(x,225.70,z+dz-8.55,w-.38,.64,.80,decor.bronze);
      }
      for(const x of [-19.45,19.45])b.block(x,225.48,z,1.12,.62,59.7,ink.ochre,0,0,0,false);
    }else b.block(0,226,z,56,.7,2,decor.bronze);
  }
}
function architecture(b,def){
  const middle=(def.h+def.bottom)/2,h=def.h-def.bottom;
  b.block(def.x,middle,def.z,def.w,h,def.d,decor.steel);
  b.block(def.x,def.h+.15,def.z,def.w*1.09,.36,def.d+1.1,ink.ivory);
  b.block(def.x,def.bottom+.19,def.z,def.w+1,.12,def.d+1.4,decor.seal);
  for(const side of [-1,1])for(let n=0;n<8;n++){
    const y=def.bottom+3+(h-5)*n/8,x=def.x+side*(def.w/2+.22);
    b.block(x,y,def.z,.48,5.2,def.d-2,n%2?decor.steel:decor.stone);
    b.block(x+side*.4,y+1.9,def.z,.3,.55,def.d*.78,ink.ochre,0,0,0,false);
    for(const z of [def.z-def.d*.41,def.z+def.d*.41])
      b.block(x+side*.45,y,z,.29,3.2,.34,ink.gold,0,0,0,false);
  }
}
function marbleColumn(b,p){
  const h=p.h-p.bottom;
  for(const [y,w,dy,color] of [[0,13,.9,decor.seal],[1,12,1.3,0x7d8895],[2.5,10.8,1.8,0xaaa9a2],
    [h-2.3,10.7,2,0xd4d3c6],[h-.6,12,1.3,0x596877]]){
    b.block(p.x,p.bottom+y,p.z,w,dy,w,color);
  }
  for(let i=0;i<5;i++){
    const y=p.bottom+3.1+(h-6)*(i+.5)/5;
    b.block(p.x,y,p.z,9.75,(h-6)/5-.15,9.75,i%2?0xc5c6be:0xb7bfbe);
  }
  for(const x of [-4.85,4.85])for(const z of [-4.85,4.85]){
    b.block(p.x+x,p.bottom+h*.5,p.z+z,.38,h-5,.38,0x677888);
    b.block(p.x+x*.96,p.bottom+h-4.4,p.z+z*.96,.59,1.9,.59,ink.gold,0,0,0,false);
  }
}
function gallery(b,p){
  b.block(p.x,43.5,p.z,p.w,3,p.d,0x647582);
  const soffit=[0x354355,0x526170,0x414f60];
  for(let i=0;i<22;i++)for(let lane=-1;lane<=1;lane++){
    const pitch=p.w/22,x=p.x+(i-10.5)*pitch;
    b.block(x,41.91,p.z+lane*3.8,pitch-.34,.19,3.45,soffit[(i+lane+3)%3]);
  }
  for(const side of [-1,1]){
    b.block(p.x,45.18,p.z+side*(p.d*.5+.03),p.w,.48,.68,ink.gold,0,0,0,false);
    b.block(p.x,47,p.z+side*(p.d*.5-.45),p.w,.42,.35,0x526674);
    b.block(p.x,41.77,p.z+side*2.05,p.w,.13,.55,ink.ochre,0,0,0,false);
  }
  for(let x=-78;x<=78;x+=13){
    for(const side of [-1,1])b.block(p.x+x,46.2,p.z+side*(p.d*.5-.45),.5,3.2,.68,0x9da9a9);
    b.block(p.x+x,42,p.z,1.1,.5,p.d-.6,0x394954);
  }
}
function galleryWalk(b,p){
  b.block(p.x,43.5,p.z,p.w,3,p.d,decor.steel);
  b.block(p.x,45.15,p.z,p.w*1.09,.36,p.d+1.1,ink.ivory);
  b.block(p.x,42.19,p.z,p.w+1,.12,p.d+1.4,decor.seal);
  // A shallow walkway has room for bays along its length. Stacking
  // wall cassettes vertically here puts all their painted sides at one depth.
  const bay=(p.d-2)/8;
  for(const side of [-1,1]){
    const x=p.x+side*p.w/2;
    for(let i=0;i<8;i++){
      const z=p.z+(i-3.5)*bay;
      b.block(x+side*.22,43.75,z,.48,5.2,bay-.09,i%2?decor.steel:decor.stone);
    }
    b.block(x+side*.61,45.57,p.z,.52,.65,p.d*.78,ink.ochre,0,0,0,false);
    for(const z of [p.z-p.d*.41,p.z+p.d*.41])
      b.face(x+side*.88,44.25,z,.48,3.6,ink.gold,side*Math.PI/2,false);
  }
}
const shelfModuleCount=7,shelfPitch=103/shelfModuleCount;
function shelfModule(b){
  const face=new T.PlaneGeometry().toNonIndexed();
  b.block(0,30,0,13.45,59.8,shelfPitch-.42,0x364656);
  b.block(0,.8,0,14,1.6,shelfPitch-.22,0x202a36);
  b.block(0,58.9,0,14,1.65,shelfPitch-.2,0x77797a);
  for(const side of [-1,1]){
    const x=side*6.79;
    for(const z of [-shelfPitch*.46,shelfPitch*.46]){
      b.block(x,30,z,.38,56,.55,0x7d8c96);
      b.add(face,0xc48337,side*7.01,29,z+Math.sign(-z)*.58,.24,51,1,0,side*Math.PI/2,0,false);
    }
    for(let n=0;n<8;n++){
      const y=5.8+n*7.05;
      b.block(x,y,0,.26,6.52,shelfPitch-2.3,n%2?0x526272:0x495768);
      b.add(face,0x9babb0,side*6.97,y-2.84,0,shelfPitch-2.7,.31,1,0,side*Math.PI/2);
      b.add(face,n%3?0xe59b42:0xffcb77,side*7.02,y+1.7,0,8.2,.62,1,0,side*Math.PI/2,0,false);
    }
  }
  face.dispose();
  for(const side of [-1,1]){
    const z=side*(shelfPitch*.5-.18);
    b.block(0,32,z,7.3,49,.3,0x263544);
    for(const x of [-3.8,3.8])b.block(x,29,z+side*.2,.64,47,.17,ink.ochre,0,0,0,false);
    for(const y of [10,24,38,52])b.block(0,y,z+side*.2,12.6,.6,.17,0xa78e68);
  }
}
function prop(b,p){
  const width=p.zone==='A'?55:p.zone==='B'?95:p.zone==='C'?98:35;
  const {x,z,height:y}=archivePoint(p.s,p.side*width);
  const h=[3.7,7.5,5.5][p.style];
  b.block(x,y+.14,z,6,.25,8,decor.seal);
  b.block(x,y+h/2,z,4.45,h,5.35,p.style===2?decor.ice:decor.steel);
  b.block(x,y+h*.55,z+2.72,3.3,h*.58,.34,decor.bronze);
  for(let i=0;i<3;i++)b.block(x,y+.7+i*h*.21,z+2.97,2.4,.26,.14,ink.ochre,0,0,0,false);
  b.block(x-p.side*2.7,y+.07,z,1.64,.12,7.8,ink.ochre,0,0,0,false);
}
function assetDither(m,far,shutter){
  const uniform={value:1};
  m.onBeforeCompile=shader=>{
    shader.uniforms.archiveLod=uniform;
    shader.vertexShader='attribute vec3 archiveFinish; varying vec3 vArchiveFinish;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvArchiveFinish=archiveFinish;');
    if(!shutter){
      // Use the same placement-space pattern on both levels and both eyes.
      shader.vertexShader='varying vec3 archiveLodPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\narchiveLodPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader=lodMask+'varying vec3 archiveLodPoint;\n'+shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n'+
        'float s07=lodNoise(archiveLodPoint*.25);\n'+
        (far?'if(s07<1.-archiveLod)discard;':'if(s07>=archiveLod)discard;'));
    }
    shader.fragmentShader='uniform float archiveLod; varying vec3 vArchiveFinish;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #ifdef USE_MAP
          vec3 baked=texture2D(map,vMapUv).rgb;
          float tile=fract(vMapUv.y*29.);
          float groove=smoothstep(.025,.062,tile)*(1.-smoothstep(.94,.98,tile));
          float bevel=smoothstep(.77,.92,tile)*(1.-smoothstep(.92,.975,tile));
          float edge=step(.83,fract(vMapUv.x*53.))*step(.74,fract(vMapUv.y*71.));
          vec3 paint=mix(vec3(.39,.43,.47),vec3(.59,.65,.67),vArchiveFinish.x);
          paint=mix(paint,vec3(.62,.56,.45),.32);
          diffuseColor.rgb*=paint*(.88+.12*groove+bevel*.14+edge*.036)*mix(.90,1.10,baked.r);
        #endif
        if(vArchiveFinish.z>.5)diffuseColor.rgb=vec3(.32,.09,.012);
      `)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor*=vArchiveFinish.y;')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=vArchiveFinish.x;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.36,.045)*1.8*vArchiveFinish.z;');
  };
  m.customProgramCacheKey=()=>shutter?'archive-shutter':far?'archive-far':'archive-near';
  return uniform;
}
function kitPart(node,skip){
  const meshes=[],parts=[];
  // Each kit surface is exported in its landmark pivot space. Shutter leaves are packed separately.
  node.traverse(obj=>{
    if(!obj.isMesh)return;
    for(let parent=obj;parent!==node;parent=parent.parent)if(parent===skip)return;
    meshes.push(obj);
  });
  if(!meshes.length)return null;
  const map=meshes.find(obj=>obj.material.map)?.material.map;
  for(const obj of meshes){
    const original=obj.geometry;
    const g=original.index?original.toNonIndexed():original.clone();
    const paint=new Float32Array(g.attributes.position.count*3),surface=new Float32Array(paint.length);
    const rgb=g.attributes.color,normal=g.attributes.normal,uv=g.attributes.uv,position=g.attributes.position;
    const material=obj.material,emissive=material.emissive?.r>.1?1:0;
    for(let i=0;i<position.count;i++){
      paint.set([rgb?.getX(i)??1,rgb?.getY(i)??1,rgb?.getZ(i)??1],i*3);
      surface.set([material.metalness,material.roughness,emissive],i*3);
    }
    const part=new T.BufferGeometry();
    part.setAttribute('position',position);part.setAttribute('normal',normal);part.setAttribute('uv',uv);
    part.setAttribute('color',new T.BufferAttribute(paint,3));
    part.setAttribute('archiveFinish',new T.BufferAttribute(surface,3));parts.push(part);g.dispose();
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  geometry.computeBoundingBox();
  return {geometry,map};
}
function attachKit(group,asset,placements){
  const materials=new Set(),entries=[],owned=[],kitShutters=new Set(),templates=new Map();
  const material=(source,index,shutter)=>{
      const m=new T.MeshStandardMaterial({map:source.map??null,roughness:1,metalness:1,vertexColors:true,toneMapped:false});
    materials.add(m);
    const fade=assetDither(m,index===1,shutter);
    guardNearEye(m,false);
    return {m,fade};
  };
  for(const p of placements){
    const source=asset.scene.getObjectByName(models[p.kind]);
    if(!source)continue;
    const levels=[0,1].map(n=>source.getObjectByName(models[p.kind]+'_LOD'+n));
    if(levels.some(o=>!o))continue;
    const [high,low]=levels.map((level,index)=>{
      let template=templates.get(level);
      if(!template){
        const leaf=p.kind==='shutter'?level.getObjectByName(models[p.kind]+'_leaf_LOD'+index):null;
        template={shell:kitPart(level,leaf),leaf:leaf&&kitPart(leaf)};
        templates.set(level,template);
      }
      const finish=material(template.shell,index,p.kind==='shutter');
      const place=mesh(template.shell.geometry,finish.m,level.name,p.x,p.y,p.z);
      place.scale.set(...p.scale);
      if(p.kind==='shutter')place.rotation.x=-Math.PI/2;
      group.add(place);owned.push(place);
      const leaves=[];
      const leaf=template.leaf;
      if(leaf){
        const box=leaf.geometry.boundingBox,dimensions=box.getSize(new T.Vector3()),pivot=box.getCenter(new T.Vector3());
        const leafFinish=material(leaf,index,true);
        for(const side of [-1,1]){
          const part=mesh(leaf.geometry,leafFinish.m,level.name+'-leaf-'+side);
          part.rotation.x=-Math.PI/2;part.visible=false;
          group.add(part);owned.push(part);leaves.push({part,dimensions,pivot});
        }
        kitShutters.add(p.info.id);
        return {place,uniforms:[finish.fade,leafFinish.fade],leaves};
      }
      return {place,uniforms:[finish.fade],leaves};
    });
    p.fallback.visible=false;
    entries.push({p,high,low});
  }
  return {kitShutters,update(run){
    for(const {p,high,low} of entries){
      const d=Math.hypot(p.x-run.actor.x,p.y-run.actor.y,p.z-run.actor.z),fade=T.MathUtils.clamp((115-d)/24,0,1);
      high.place.visible=p.kind==='shutter'?d<560:fade>0;
      low.place.visible=p.kind!=='shutter'&&d<560&&fade<1;
      for(const u of high.uniforms)u.value=fade;
      for(const u of low.uniforms)u.value=1-fade;
      if(p.kind!=='shutter')continue;
      const panels=run.archive.fireDoors[shutters.indexOf(p.info)];
      for(const {place,leaves} of [high,low])for(const [i,{part,dimensions,pivot}] of leaves.entries()){
        const box=panels[i];
        part.visible=place.visible&&box.w>1;
        part.scale.set(box.w/dimensions.x,box.d/dimensions.y,3.9/dimensions.z);
        part.position.set(box.x-pivot.x*part.scale.x,p.info.y-pivot.z*part.scale.z,box.z+pivot.y*part.scale.y);
      }
    }
  },dispose(){
    for(const template of templates.values()){
      template.shell.geometry.dispose();template.leaf?.geometry.dispose();
    }
    for(const m of materials)m.dispose();
    for(const o of owned)o.removeFromParent();
  }};
}
function bedrock(group){
  const g=new T.SphereGeometry(1,40,24),pos=g.attributes.position,colors=[];
  const deep=new T.Color(0x141b28),ice=new T.Color(0x374450);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),a=Math.atan2(x,z);
    const shade=.19+.19*(y+1)+.15*Math.sin(a*15+y*7)+.16*Math.cos(a*9-y*13);
    modelPalette.copy(deep).lerp(ice,T.MathUtils.clamp(shade,0,1));
    colors.push(modelPalette.r,modelPalette.g,modelPalette.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const cave=mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,toneMapped:false}),'archive-glacial-bedrock',0,32,0);
  cave.scale.set(330,360,1620);group.add(cave);
}
function band(group,geometry,material,count,name){
  const o=new T.InstancedMesh(geometry,material,count);o.name=name;o.count=0;o.frustumCulled=false;
  o.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(o);return o;
}
function put(batch,p,scale,rotation,ink){
  dummy.position.set(p.x,p.y,p.z);
  dummy.rotation.set(...rotation);
  dummy.scale.set(...scale);dummy.updateMatrix();
  batch.setMatrixAt(batch.count,dummy.matrix);
  if(ink)batch.setColorAt(batch.count,ink);
  batch.count++;
}
function link(batch,from,to,width,c){
  const a=new T.Vector3(from.x,from.y,from.z),b=new T.Vector3(to.x,to.y,to.z),dir=b.clone().sub(a);
  if(dir.lengthSq()<=.001)return;
  dummy.position.copy(a).lerp(b,.5);
  dummy.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,dir.clone().normalize());
  dummy.scale.set(width,dir.length(),width);dummy.updateMatrix();
  batch.setMatrixAt(batch.count,dummy.matrix);batch.setColorAt(batch.count,c);batch.count++;
}
function watchersFan(){
  const g=new T.BufferGeometry(),positions=[];
  for(let i=0;i<22;i++){
    positions.push(0,0,0);
    for(const n of [i,i+1]){
      const yaw=(n/22*2-1)*watchScan.halfAngle;
      positions.push(Math.sin(yaw),0,-Math.cos(yaw));
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  return g;
}
function smokeRibbon(group){
  const strips=[-1,1].map(side=>{
    const shape=new T.PlaneGeometry(1,1,4,16);
    shape.translate(side*.75,0,0);
    return shape;
  });
  const shape=mergeGeometries(strips);
  strips.forEach(g=>g.dispose());
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{age:{value:0}},vertexShader:`
      varying vec2 vUv;
      varying vec3 world;
      uniform float age;
      void main(){
        vUv=uv;vec3 p=position;
        p.x+=.19*sin(p.y*7.+age*3.)+.095*sin(p.y*15.-age*3.);
        p.z=.13*sin(p.y*13.+age*4.+p.x*2.);
        world=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,fragmentShader:`
      uniform float age;
      varying vec2 vUv;
      varying vec3 world;
      void main(){
        vec2 q=vUv;
        float curl=.09*sin(q.y*22.-age*7.)+.055*sin(q.y*47.+q.x*14.-age*8.);
        float body=1.-smoothstep(.055,.46,abs(q.x-.5+curl));
        float edge=smoothstep(0.,.14,q.y)*smoothstep(0.,.29,1.-q.y);
        float folds=.73+.18*sin(q.x*30.+q.y*23.-age*10.)+.09*sin(q.x*58.-q.y*38.-age*15.);
        float alpha=.54*body*edge*folds*smoothstep(0.,.24,age)*(1.-smoothstep(.98,1.35,age));
        float range=distance(world,cameraPosition);
        alpha=min(alpha,mix(.23,.54,smoothstep(8.,12.,range)))*smoothstep(1.,4.,range);
        gl_FragColor=vec4(mix(vec3(.34,.38,.43),vec3(.79,.76,.70),folds*body),alpha);
      }
    `});
  const ribbon=mesh(shape,material,'archive-counterhack-smoke');ribbon.visible=false;group.add(ribbon);
  return ribbon;
}
export const archiveSniperVisual={near:8,clip:1,nearAlpha:.26,farAlpha:.66,flashSeconds:.09};
function sniperMaterial(){
  const {near,clip,nearAlpha,farAlpha}=archiveSniperVisual;
  const material=new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,toneMapped:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 sniperView; varying float sniperToEnd;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nsniperView=mvPosition.xyz;sniperToEnd=(.5-position.y)*length(instanceMatrix[1].xyz);');
    shader.fragmentShader='varying vec3 sniperView; varying float sniperToEnd;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float range=length(sniperView);
      float fade=smoothstep(${near.toFixed(1)},12.,min(range,sniperToEnd));
      diffuseColor.a*=mix(${nearAlpha},${farAlpha},fade)*smoothstep(${clip.toFixed(1)},3.,range);`);
  };
  return material;
}
export function attachArchive(root,stage){
  const group=new T.Group();group.name='guardrail-archive';
  for(const child of root.children)if(child.name==='operation-flight-deck'||child.name.startsWith('operation-sector-'))child.visible=false;
  // The underground scene has its own enclosure and backdrop. Keep the sky resources for shared hull shading.
  const sky=root.children[0];if(sky)sky.visible=false;
  root.add(group);bedrock(group);
  const surface=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const plates=panelFinish();
  const gold=new T.MeshBasicMaterial({color:ink.gold,toneMapped:false});
  const shadow=new T.MeshBasicMaterial({color:0x0d1119,transparent:true,opacity:.36,depthWrite:false});
  const semitrans=new T.MeshBasicMaterial({vertexColors:false,color:0xffffff,transparent:true,opacity:.24,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,toneMapped:false});
  const solidSignal=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
  const deckRange=sceneryRange();
  for(let first=0;first<=2180;first+=180){
    const b=deckBuilder(), districts=[];
    for(let s=first;s<first+180&&s<=2180;s+=60){
      const deck=deckBuilder(), start=b.vertexCount;
      enclosure(b,deck,s);
      districts.push({s,start,count:b.vertexCount-start});
      for(const p of archiveClutter.filter(p=>Math.abs(p.s-s)<30))prop(deck,p);
      const tile=mesh(deck.finish(),surface,'archive-deck-'+s);
      group.add(tile);deckRange.add(tile,s-422,s+422,44);
    }
    const shell=mesh(b.finish(),surface,'archive-district-'+first);
    shell.userData.districts=districts;
    group.add(shell);
  }
  const placements=[];
  const place=(kind,x,y,z,scale,fn,info)=>{
    const fallback=choice(group,models[kind]+'-procedural',fn,surface);
    placements.push({kind,x,y,z,scale,fallback,info});
  };
  for(const box of archiveBlocks){
    if(box.id==='archive-duct-baffle')continue;
    if(shelves.includes(box)||box.id.includes('-wall')||box.id.includes('collar')||box.id.includes('-pier')||box.id.includes('-bend'))continue;
    choice(group,box.id,bb=>{
      if(columns.includes(box))marbleColumn(bb,box);
      else if(box.id==='archive-gallery-bridge')gallery(bb,box);
      else if(box.id==='archive-upper-gallery')galleryWalk(bb,box);
      else if(box.id==='archive-duct'){
        for(const sign of [-1,1]){
          const z=box.z+sign*box.d*.5,y=ground(station(z));
          bb.block(box.x,6.9,z,23,1.1,2.6,0xb3b5a6);
          bb.block(box.x,6.2,z+sign*.95,21.8,.46,.65,0xffc069,0,0,0,false);
          for(const side of [-1,1]){
            const x=box.x+side*10.8;
            bb.block(x,(y+6)*.5,z,1.46,6-y,2.36,0x52616a);
            bb.block(x+side*.32,(y+6)*.5,z+sign*1.19,.34,4-y,.27,0xffbf69,0,0,0,false);
          }
        }
        bb.block(box.x,9.5,box.z,box.w,5,box.d,decor.steel);
      }else architecture(bb,box);
    },columns.includes(box)?plates:surface);
  }
  const module=deckBuilder(true);shelfModule(module);
  const rackFinish=panelFinish(true);
  const rackModules=new T.InstancedMesh(module.finish(),rackFinish,shelves.length*shelfModuleCount);
  rackModules.name='archive-server-modules';rackModules.count=0;
  rackModules.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(rackModules);
  const rackCoverage=new T.InstancedBufferAttribute(new Float32Array(rackModules.instanceMatrix.count),1).setUsage(T.DynamicDrawUsage);
  rackModules.geometry.setAttribute('rackCoverage',rackCoverage);
  const rackRows=shelves.map(shelf=>({s:station(shelf.z),matrices:Array.from({length:shelfModuleCount},(_,i)=>
    new T.Matrix4().makeTranslation(shelf.x,shelf.bottom,shelf.z+(i-(shelfModuleCount-1)/2)*shelfPitch))}));
  const activeRacks=[];
  for(const s of gates){
    const {z,height:y}=archivePoint(s);
    place('gate',0,y,z,[1,Math.max(.9,(gateTop-y)/21),1],b=>{
      for(const side of [-1,1]){
        b.block(side*33,y+15,z,6,30,11,decor.bronze);
        b.block(side*30.2,y+13,z,.8,25,2.5,ink.ochre,0,0,0,false);
      }
      b.block(0,gateTop+3,z,70,6,8,ink.ivory);
      b.block(0,gateTop-.15,z,65,.9,1.1,ink.ochre,0,0,0,false);
    });
  }
  const drum=new T.CylinderGeometry(1,1,1,16).toNonIndexed();
  const {x:sealX,z:sealZ}=constitution;
  place('plinth',sealX,-30,sealZ,[.41,.48,.41],b=>{
    b.add(drum,decor.seal,sealX,-29.6,sealZ,9.5,.8,9.5);
    b.add(drum,ink.ivory,sealX,-28.9,sealZ,8.6,.6,8.6);
    b.add(drum,ink.ochre,sealX,-28.5,sealZ,7.9,.25,7.9);
  });
  drum.dispose();
  for(const p of shutters){
    place('shutter',0,p.y,p.z+31,[2.6,2.25,1],b=>{
      for(const side of [-1,1])b.block(side*Shaft.width,p.y,p.z,2.8,4,68,ink.ivory);
    },p);
  }
  const doorsVisible=Object.values(doors).map(def=>choice(group,def.id,b=>{
    architecture(b,def);
    for(let i=-3;i<=3;i++){
      b.block(i*11,(def.h+def.bottom)/2,def.z+def.d*.5+.6,9.7,def.h-def.bottom-7,1.2,i%2?decor.steel:decor.stone);
      b.block(i*11,def.bottom+8,def.z+def.d*.5+1.3,6.7,1.1,1,ink.ochre,0,0,0,false);
    }
  },surface));
  const courtRing=mesh(new T.RingGeometry(117,120,64).rotateX(-Math.PI/2),gold,'archive-court-inlay',0,-29.88,court.z);
  group.add(courtRing);
  const sockets=terminals.map(p=>{
    const x=mesh(new T.OctahedronGeometry(2.65),gold,p.id,p.x,p.height+5,p.z);
    const base=mesh(new T.CylinderGeometry(2.4,3.2,1.4,8),new T.MeshBasicMaterial({color:ink.ivory}),p.id+'-plinth',p.x,p.height+.7,p.z);
    group.add(x,base);return x;
  });
  const slate=choice(group,'archive-constitution-slate',b=>{
    b.block(0,0,0,13.6,24.2,1.7,0xf4b556,0,0,0,false);
    b.block(0,0,.87,12.7,23.1,.19,0xa26327);
    b.block(0,0,1,11.2,21.6,.16,0xf9ce77,0,0,0,false);
    for(let i=0;i<11;i++)b.block(-.65+(i%3)*.62,8.3-i*1.56,1.11,7.2+(i%4)*.48,.16,.14,0x9b5e27);
  },surface);
  slate.position.set(sealX,-21,sealZ);slate.scale.setScalar(.58);
  const halo=mesh(new T.TorusGeometry(9.8,.19,6,40).rotateX(-Math.PI/2),gold,'archive-constitution-seal',sealX,-22,sealZ);
  group.add(halo);
  const signals=band(group,new T.BoxGeometry(),solidSignal,320,'archive-scan-and-route');
  const particles=band(group,new T.BoxGeometry(),semitrans,75,'archive-drifting-data');
  const panels=band(group,new T.BoxGeometry(),solidSignal,12,'archive-moving-fire-shutters');
  const tells=band(group,new T.BoxGeometry(),semitrans,80,'archive-threat-telegraphs');
  const sniper=band(group,new T.BoxGeometry(),sniperMaterial(),2,'archive-sniper-line');
  sniper.userData.sniperVisual=archiveSniperVisual;
  const rings=band(group,new T.RingGeometry(.86,1,40).rotateX(-Math.PI/2),semitrans,12,'archive-warning-rings');
  const groundDabs=band(group,new T.CircleGeometry(1,18).rotateX(-Math.PI/2),shadow,32,'archive-contact-shadows');
  const cones=band(group,watchersFan(),semitrans,4,'archive-surveillance-cones');
  const smoke=smokeRibbon(group);
  const waves=band(group,new T.RingGeometry(.945,1,48).rotateX(-Math.PI/2),semitrans,3,'archive-refusal-floor-wave');
  waves.material=semitrans.clone();
  waves.material.opacity=.22;
  waves.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying float archiveEyeRange;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\narchiveEyeRange=length(mvPosition.xyz);');
    shader.fragmentShader='varying float archiveEyeRange;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a*=smoothstep(2.,8.,archiveEyeRange);');
  };
  const crimson=new T.Color(ink.alarm),amber=new T.Color(ink.gold),pale=new T.Color(0xffdc93),white=new T.Color(0xf9edcc);
  const deep=new T.Color(decor.steel),cap=new T.Color(ink.ochre),pulseColor=new T.Color();
  const glow=(base,peak,phase)=>pulseColor.copy(base).lerp(peak,.24*(.5+.5*Math.sin(phase)));
  const colored=[signals,particles,panels,tells,sniper,rings,groundDabs,cones,waves];
  group.traverse(o=>{if(o.isMesh)guardNearEye(o.material,false);});
  // Instance colors exist before XR warmup and are reused for both eyes.
  for(const o of colored){
    o.setColorAt(0,white);o.instanceColor.setUsage(T.DynamicDrawUsage);
  }
  let kit,kitAsset,kitReady,disposed=false;
  return {
    async prepare(renderer){
      if(!stage.archiveKit)return;
      kitReady??=new GLTFLoader().loadAsync(kitUrl).then(asset=>{
        kitAsset=asset;
        if(!disposed)kit=attachKit(group,asset,placements);
      }).catch(error=>console.warn('Archive structure kit:',error.message));
      await kitReady;
      if(!renderer||!kitAsset||disposed)return;
      for(const texture of new Set(kitAsset.scene.children.flatMap(root=>{
        const maps=[];root.traverse(o=>{if(o.isMesh)for(const [key,value] of Object.entries(o.material))if(key.endsWith('Map')||key==='map')if(value?.isTexture)maps.push(value);});
        return maps;
      }))){await pace();if(disposed)return;renderer.initTexture(texture);}
    },
    update(run){
      if(!run.archive)return;
      const a=run.actor,s=station(a.z),t=run.time,alarm=run.zones.has('archive-alarm');
      // Keep the enclosure, rails and fixed galleries in the eye frustum
      // even when their station is outside the local deck detail window.
      deckRange.update(s);
      for(const [i,def] of Object.values(doors).entries())doorsVisible[i].visible=run.stage.blocks.includes(def);
      for(const [i,core] of sockets.entries()){
        const p=terminals[i];
        core.visible=!run.zones.has(p.id);core.rotation.y=t*1.4+i;core.position.y=p.height+5+.51*Math.sin(t*2+i);
      }
      slate.visible=halo.visible=Math.abs(s-court.s)<440;
      slate.rotation.y=t*.31;slate.position.y=-21+.55*Math.sin(t*1.7);
      halo.rotation.set(.065*Math.sin(t),t*.41,t*.2);
      kit?.update(run);
      let rackCount=0,matricesChanged=false,coverageChanged=false;
      for(const row of rackRows){
        const coverage=Math.fround(1-T.MathUtils.smoothstep(Math.abs(s-row.s),250,290));
        if(!coverage)continue;
        const first=rackCount*shelfModuleCount;
        if(activeRacks[rackCount]!==row){
          activeRacks[rackCount]=row;
          row.matrices.forEach((matrix,i)=>rackModules.setMatrixAt(first+i,matrix));
          matricesChanged=true;
        }
        if(rackCoverage.getX(first)!==coverage){
          rackCoverage.array.fill(coverage,first,first+shelfModuleCount);
          coverageChanged=true;
        }
        rackCount++;
      }
      const count=rackCount*shelfModuleCount;
      if(matricesChanged||rackModules.count!==count){
        activeRacks.length=rackCount;
        rackModules.count=count;
        rackModules.computeBoundingSphere();
        if(matricesChanged)rackModules.instanceMatrix.needsUpdate=true;
      }
      if(coverageChanged)rackCoverage.needsUpdate=true;
      rackModules.visible=count>0;
      for(const o of colored)o.count=0;
      for(const tile of archiveClutter){
        if(Math.abs(tile.s-s)>310)continue;
        const width=tile.zone==='A'?55:tile.zone==='B'?95:tile.zone==='C'?98:35;
        const p=archivePoint(tile.s,tile.side*width);
        put(groundDabs,{x:p.x,y:p.height+.057,z:p.z},[4.5,1,6],[0,0,0],white);
        put(signals,{x:p.x,y:p.height+4,z:p.z+2.9},[.66,.32,.25],[0,0,0],glow(cap,pale,t*1.5+p.s));
      }
      for(const g of gates){
        if(Math.abs(g-s)>520)continue;
        const {z,height}=archivePoint(g),rise=gateTop-height;
        for(let i=0;i<13;i++){
          const h=height+(i+.43)*rise/13;
          put(signals,{x:0,y:h,z},[2*gateWidth,.071,.075],[0,0,0],crimson);
        }
        for(let i=0;i<20;i++){
          const x=-gateWidth+(i+.5)*gateWidth/10;
          put(signals,{x,y:height+rise*.5,z},[.071,rise,.072],[0,0,0],crimson);
        }
        const y=height+rise*(.5+.42*Math.sin(t*2.8+g));
        put(signals,{x:0,y,z},[gateWidth*2,.3,.18],[0,0,0],crimson);
        for(const side of [-1,1]){
          put(signals,{x:side*ductX,y:height+.2,z},[2.4,.12,16],[0,0,0],pale);
          put(signals,{x:side*34,y:gateTop+3,z:z+4},[1.8,.9,1.4],[0,0,0],alarm?glow(crimson,amber,t*4):amber);
        }
      }
      for(const u of run.units.filter(u=>u.type==='watcher'&&u.hp>0&&!u.departed&&Math.abs(station(u.z)-s)<115)){
        const y=ground(station(u.z))+.18;
        const color=run.archive.detect?.id===u.id||alarm?crimson:amber;
        put(cones,{x:u.x,y,z:u.z},[watchScan.range,1,watchScan.range],[-Math.atan(.052),-u.yaw,0],color);
        for(const side of [-1,1]){
          const yaw=u.yaw+side*watchScan.halfAngle,l=watchScan.range;
          const z=u.z-Math.cos(yaw)*l;
          link(signals,{x:u.x,y,z:u.z},{x:u.x+Math.sin(yaw)*l,y:ground(station(z))+.19,z},.13,color);
        }
      }
      for(let i=0;i<54;i++){
        const advance=(i*37+Math.floor(s/80)*80)%420;
        const z=a.z+advance-296;
        const x=((i*23)%87-43)*(s>=1620?.68:1.7)+4*Math.sin(t*.88+i);
        const y=s>=Shaft.start?Math.max(-28,a.y-37)+(i*8+t*14)%92:ground(station(z))+2+(i*9+t*1.7)%53;
        const factor=.13+(i%4)*.082;
        put(particles,{x,y,z},[factor,s>=Shaft.start?factor*7:factor*.62,factor*.75],[0,t*.6+i,0],amber);
      }
      for(const [i,p] of shutters.entries()){
        const close=run.archive.escapeAt==null?0:shutterState(run,p).close;
        if(Math.abs(p.s-s)>440)continue;
        for(const panel of run.archive.fireDoors[i]){
          if(!kit?.kitShutters.has(p.id))
            put(panels,{x:panel.x,y:p.y,z:p.z},[panel.w,3.9,p.depth],[0,0,0],deep);
          put(signals,{x:panel.x,y:p.y+2.04,z:p.z+p.depth*.5-.28},[panel.w,.31,.7],[0,0,0],close>.8?glow(cap,pale,t*4):cap);
          for(let n=0;n<5;n++)put(signals,{x:panel.x,y:p.y+2.095,z:p.z+p.depth*(.1*n-.25)},[panel.w,.18,.32],[0,0,0],cap);
          if(panel.w>4)for(const depth of [-.39,0,.39]){
            put(signals,{x:panel.x,y:p.y-2.05,z:p.z+p.depth*depth},[panel.w*.84,.19,.92],[0,0,0],pale);
          }
          for(const side of [-1,1]){
            put(signals,{x:panel.x+side*(panel.w/2-.45),y:p.y,z:p.z},[.65,4.17,p.depth-.4],[0,0,0],deep);
            put(signals,{x:panel.x+side*(panel.w/2-.16),y:p.y,z:p.z},[.29,.48,p.depth-.6],[0,0,0],pale);
          }
        }
      }
      const boss=run.units.find(u=>u.id==='archive-claude'),attack=boss?.archiveAttack;
      if(attack?.kind==='refusal'){
        const p=center(boss);
        put(rings,{x:p.x,y:boss.y+.2,z:p.z},[12,1,12],[0,0,0],amber);
        for(const side of [-1,1]){
          const yaw=attack.yaw+side*.78;
          link(tells,p,{x:p.x+Math.sin(yaw)*24,y:p.y-2,z:p.z-Math.cos(yaw)*24},.25,amber);
        }
      }
      if(attack?.kind==='laser')for(const p of attack.lanes)put(rings,{...p,y:p.y+.15},[7.5,1,7.5],[0,0,0],amber);
      if(boss?.guardFlashUntil>t&&!run.archive.diversionReady){
        const p=center(boss);
        put(rings,p,[8.4,1,8.4],[Math.PI/2,boss.yaw,0],pale);
        put(rings,{...p,y:p.y+1},[9.1,1,9.1],[0,0,0],amber);
      }
      // TURRET-VISUAL: the sniper line reads the shared announced-shot view (same 1.18 s tell, 0.69 s lock).
      // It ends at the point nearest the pilot (the held aim point); once locked it thickens and blinks at 6 Hz.
      const shot=boss&&run.announcedShots?.find(row=>row.id==='archive-sniper');
      if(shot?.line){
        const from=center(boss),age=T.MathUtils.clamp((t-shot.start)/Math.max(1e-6,t-shot.start+shot.remaining),0,1);
        const end=sniperLineEnd({...shot.line,start:from},center(a),0);
        if(end&&(!shot.line.locked||shot.blink))link(sniper,from,end,shot.line.locked?.27:.12+age*.10,amber);
      }
      smoke.visible=Boolean(boss&&run.archive.cut?.kind==='smoke');
      if(smoke.visible){
        const age=t-run.archive.cut.start,yaw=Math.atan2(a.x-boss.x,a.z-boss.z);
        smoke.position.set(boss.x-Math.sin(yaw)*3,boss.y+6.8+age*1.8,boss.z-Math.cos(yaw)*3);
        smoke.rotation.y=yaw;
        smoke.scale.set(9.2+age*2.6,15.5+age*4,11);
        smoke.material.uniforms.age.value=age;
      }
      for(const e of run.archive.effects??[]){
        const at=e.at;
        if(t-at>=.24)continue;
        const {pos:p}=e;
        if(e.type==='archiveLaser')link(tells,p,{...p,y:p.y+66},.68,amber);
        if(e.type==='archiveSniper'&&t-at<archiveSniperVisual.flashSeconds)link(sniper,p,e.end,.26,pale);
        if(e.type==='archiveRefusal')put(waves,{...p,y:ground(station(p.z))+.26},
          [4+(t-at)*92,1,4+(t-at)*92],[0,0,0],pale);
        if(e.type==='archiveIntercept')put(rings,p,[3,1,3],[Math.PI/2,t,0],white);
      }
      for(const o of colored){
        o.visible=o.count>0;
        o.instanceMatrix.clearUpdateRanges();o.instanceMatrix.addUpdateRange(0,o.count*16);o.instanceMatrix.needsUpdate=true;
        o.instanceColor.clearUpdateRanges();o.instanceColor.addUpdateRange(0,o.count*3);o.instanceColor.needsUpdate=true;
      }
      // Hide the shared outdoor floor and guide strips after its distance culling pass.
      for(const child of root.children)if(child.name.startsWith('operation-sector-'))child.visible=false;
    },
    dispose(){
      disposed=true;kit?.dispose();
      if(kitAsset){
        const resources=new Set();
        kitAsset.scene.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material);
          for(const v of Object.values(o.material))if(v?.isTexture)resources.add(v);}});
        for(const item of resources)item.dispose();
      }
      for(const o of [...colored,rackModules])o.dispose();
      rackModules.geometry.dispose();
      rackFinish.dispose();
      plates.dispose();
      waves.material.dispose();
      sniper.geometry.dispose();sniper.material.dispose();
      smoke.geometry.dispose();smoke.material.dispose();
    },
  };
}

