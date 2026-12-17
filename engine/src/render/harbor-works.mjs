import * as T from 'three';
import {Batch} from './geometry.mjs';
import {impactScar,placeScar,harborDebris} from './harbor-damage.mjs';
import {harborUniforms,portLighting,setHarborLights} from './harbor-light.mjs';
import {opticalBox} from './optics.mjs';
import {reflectOnDeck} from './deck-mirror.mjs';
import {enamelHarbor} from './harbor-metal.mjs';
import {switchgear} from './quay-switchgear.mjs';

const coal=0x243c49,iron=0x47616b,steel=0x889c9d,ivory=0xddcfaa,rust=0xb96541,safety=0xefaa59,teal=0x71e0d6;
const glassMaterial=new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,
  uniforms:{...harborUniforms},
  vertexShader:`varying vec3 P,N;void main(){vec4 world=modelMatrix*vec4(position,1.);P=world.xyz;N=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*world;}`,
  fragmentShader:[portLighting,`varying vec3 P,N;void main(){
    vec3 viewDir=normalize(cameraPosition-P),normal=normalize(gl_FrontFacing?N:-N);
    float rim=pow(1.-abs(dot(normal,viewDir)),2.5);vec3 ray=reflect(-viewDir,normal);
    float horizon=smoothstep(-.12,.23,ray.y);
    vec3 ink=mix(vec3(.075,.19,.19),vec3(.37,.60,.65),horizon);
    float trace=smoothstep(.958,.982,dot(ray,normalize(vec3(-.69,.81,-.55))));
    ink+=vec3(.88,.59,.30)*trace+harborSpill(P,normal,viewDir,vec3(.1,.2,.2),.81);
    gl_FragColor=vec4(ink,.19+rim*.43+trace*.13);
    #include <colorspace_fragment>
  }`].join('\n'),
});
glassMaterial.forceSinglePass=true;
// The batching coordinates are local to a works. Every large span, cabin and tank
// is derived from the very same volume that bodies and weapon rays encounter.
function crane(b,g){
  for(const s of [-1,1]){
    const x=s*14;
    b.part('box',x,.26,0,1.25,.42,38,iron);
    b.part('plate',x,2.1,0,5.3,3.8,24,rust);
    for(const z of [-9.4,-6.3,6.3,9.4])b.part('round',x,1.04,z,2.12,5.3,2.12,coal,0,0,Math.PI/2);
    b.part('box',x,18,0,3.42,28,7.5,rust);
    for(const side of [-1,1]){
      const xx=x+side*1.93;
      for(const z of [-3.88,3.88])b.part('box',xx,18,z,.42,28,.42,safety);
      for(let i=0;i<5;i++)b.link([xx,4+i*5.5,-3.9],[xx,8.9+i*5.5,3.9],.34,ivory);
    }
    for(const xx of [x-.6,x+.6])b.part('box',xx,16.4,4.12,.16,25.8,.25,coal);
    for(let y=4;y<30;y+=1.75)b.part('box',x,y,4.22,1.5,.16,.28,ivory);
    b.part('plate',x,30.6,0,4.5,2.2,9.1,steel);
    // Twin flanges and gussets turn the wide silhouette into a bolted traveling gantry.
    for(const z of [-4.08,4.08]){
      for(const y of [6.9,16.4,26.3])b.part('plate',x,y,z,4.3,1.65,.37,rust);
      b.part('box',x+1.64,18,z,.23,26.7,.28,ivory);
    }
  }
  for(const z of [-2.65,2.65]){
    for(const y of [31.45,34.5])b.part('box',0,y,z,34,.75,.72,ivory);
    for(let i=0;i<8;i++)b.link([-16.5+i*4.1,31.6,z],[-12.4+i*4.1,34.4,z],.38,rust);
  }
  for(const s of [-1,1]){
    const x=s*2.45;
    for(const y of [35.35,38.55])b.part('box',x,y,-15,.58,.64,58,rust);
    for(let i=0;i<11;i++)b.link([x,35.55,-43+i*5.1],[x,38.45,-38+i*5.1],.32,i%2?ivory:safety);
  }
  for(const z of [-38,-22,-6,11])b.part('box',0,37.4,z,5.2,.42,.65,steel);
  b.part('plate',0,32.4,-11,5.3,5.3,6.1,coal);
  b.part('box',0,28.25,-12,6.55,.52,8,iron);
  b.part('plate',0,33.92,-12,6.6,1.9,8,ivory);
  for(const x of [-3,3])for(const z of [-15.7,-8.35])b.part('box',x,31.05,z,.34,5.1,.42,safety);
  b.part('box',0,30.15,-14.65,4.8,.47,1.15,iron);b.part('box',0,30.55,-14.55,2.9,.45,.62,teal,0,0,0,.85);
  g.part('box',0,31.0,-12,6.26,4.8,7.56,teal);
  for(const side of [-1,1]){
    const x=side*1.2;
    b.part('round',x,36.4,-36,3.0,.68,3.0,steel,0,0,Math.PI/2);
    for(const z of [-36.9,-35.1])b.part('round',x,28,z,.17,16,.17,coal);
    b.part('box',x,19.25,-36,1.0,1.6,3.5,rust);
  }
  b.part('box',0,18.4,-36,3.8,.7,3.8,ivory);
  b.part('box',0,28.4,-15.95,4.2,.45,.28,0xffc46a,0,0,0,1);
}
function vessels(b,g,skip){
  for(const [x,w,h] of [[-9,14,16],[9,12,18]]){
    b.part('round',x,.45,0,w,.9,w,coal);
    b.part('round',x,h*.49,0,w*.94,h*.88,w*.94,x<0?0xa4bcad:0x98aeb2);
    b.part('cone',x,h*.945,0,w*.95,h*.105,w*.95,ivory);
    for(const frac of [.13,.47,.78,.915])b.part('round',x,h*frac,0,w*.99,.29,w*.99,frac===.47?rust:steel);
    for(const dx of [-.59,.59])b.part('box',x+dx,h*.50,w*.482,.13,h*.88,.18,safety);
    for(let y=1.2;y<h-.8;y+=1.5)b.part('box',x,y,w*.488,1.24,.13,.19,ivory);
    b.part('round',x+2.1,h*.32,w*.395,2.4,.9,2.4,rust,Math.PI/2);
    b.part('round',x+2.1,h*.32,w*.452,1.95,.33,1.95,steel,Math.PI/2);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      b.part('box',x+2.1+.83*Math.cos(a),h*.32+.83*Math.sin(a),w*.471,.22,.21,.21,ivory);
    }
  }
  b.part('round',0,6,5,1.78,18,1.78,0xaf7d55,0,0,Math.PI/2);
  for(const x of [-6,0,6])b.part('round',x,6,5,2.25,.33,2.25,ivory,0,0,Math.PI/2);
  if(!skip.includes('pump')){
    b.part('plate',0,2.4,9,6,4.8,5,iron);b.part('box',0,3.35,11.5,3.2,.72,.15,teal,0,0,0,.8);
  }
}
function grid(b,g,skip){
  for(const x of [-7,7]){
    b.part('plate',x,3.87,0,8,7.75,11,iron);
    for(const s of [-1,1])for(let n=-3;n<=3;n++)
      b.part('box',x+s*3.94,4.1,n*1.38,.4,6.0,.42,steel);
    for(const dx of [-2,2]){
      b.part('round',x+dx,11,-4,1.0,6,1.0,0x658e8f);
      for(let n=0;n<5;n++)b.part('round',x+dx,8.5+n*1.13,-4,2.28,.45,2.28,0xa7c5b9);
    }
  }
  b.part('round',0,14.2,-4,1.0,20,1.0,0xb17e59,0,0,Math.PI/2);
  if(skip.includes('switchroom'))return;
  b.part('plate',0,2.53,11,16,5.1,6.2,iron);b.part('box',0,6.27,11,16,.62,6.2,ivory);
  b.part('box',0,4.94,8.45,15.3,2.35,.39,coal);
  for(const x of [-7.6,-2.5,2.5,7.6])b.part('box',x,5.1,13.97,.26,2.62,.35,safety);
  g.part('box',0,5.09,11.3,15.35,2.39,5.2,teal);
  for(const x of [-5,0,5])b.part('box',x,5,13.1,2.45,.63,.22,teal,0,0,0,.86);
}
const builders={crane,tanks:vessels,substation:grid};
const lampDef={
  crane:[0,28.4,-16,0xffc075,47,1.35],tanks:[0,3.35,11.8,0x77e1d8,23,.94],
  substation:[0,5.0,14.1,0x8ae8dd,28,1.08],
};
const cuboid=(b,v,color)=>{const lo=v.bottom??0;b.part('box',v.x,(lo+v.h)*.5,v.z,v.w,v.h-lo,v.d,color);};
function boxRail(b,v){
  const y=v.h+.39;
  for(const side of [-1,1]){
    for(const end of [-1,1])b.part('box',v.x+side*v.w*.46,y,v.z+end*v.d*.45,.18,.81,.18,iron);
    b.part('box',v.x+side*v.w*.46,y+.37,v.z,.16,.15,v.d*.91,safety);
  }
}
export function portStructure(b,box){
  if(!box.kind.startsWith('port-'))return false;
  for(const v of box.volumes){
    const lo=v.bottom??0,h=v.h-lo,{x,z,w,d,part}=v;
    if(part.startsWith('silo')){
      b.part('round',x,lo+h*.443,z,w*.94,h*.875,d*.94,part==='silo-a'?0x94aaa7:0x7e9b9e);
      b.part('cone',x,lo+h*.925,z,w,h*.15,d,ivory);
      for(const u of [.13,.46,.82])b.part('round',x,lo+h*u,z,w,.28,d,u===.46?rust:steel);
      for(const sx of [-.60,.60])b.part('box',x+sx,lo+h*.445,z+d*.47,.15,h*.81,.19,safety);
      for(let y=1.0;y<h*.86;y+=1.65)b.part('box',x,lo+y,z+d*.479,1.32,.16,.21,ivory);
      b.part('round',x+w*.42,lo+h*.26,z+w*.12,2.8,1.55,2.8,rust,0,0,Math.PI/2);
    }else if(part.startsWith('column')||part==='lift'||part==='stair'||part==='pylon'||part==='mast'){
      const slender=part==='lift'||part==='stair';
      if(slender)b.part('plate',x,lo+h*.5,z,w*.72,h,d*.78,coal);
      for(const sx of [-1,1])for(const sz of [-1,1])
        b.part('box',x+sx*w*.428,lo+h*.5,z+sz*d*.421,Math.max(.17,w*.11),h,Math.max(.19,d*.13),part==='mast'?steel:rust);
      const levels=Math.min(5,Math.max(2,Math.round(h/5.8)));
      for(let i=0;i<levels;i++){
        const yy=lo+i*h/levels;
        b.link([x-w*.43,yy,z+d*.43],[x+w*.43,yy+h/levels,z+d*.43],slender?.52:.28,ivory);
        b.link([x+w*.42,yy,z-d*.42],[x+w*.42,yy+h/levels,z+d*.42],slender?.49:.25,steel);
      }
      if(part==='mast')b.part('ball',x,v.h,z,.68,.7,.68,0xff9e70,0,0,0,1);
    }else if(part.startsWith('roof-rib')||part==='sensor-bridge'){
      for(const t of [.14,.88])b.part('box',x,lo+h*t,z,w,h*.20,d*.69,t>.5?ivory:rust);
      for(let i=0;i<6;i++)b.link([x-w*.5+i*w/6,lo,z+d*.31],[x-w*.5+(i+1)*w/6,v.h,z+d*.31],.34,steel);
      if(part==='sensor-bridge')b.part('box',x,lo+.12,z+d*.36,w*.63,.28,.25,teal,0,0,0,.98);
    }else if(part==='glass-cabin'){
      b.part('plate',x,lo+h*.42,z-d*.16,w*.56,h*.72,d*.46,coal);
      b.part('box',x,lo+h*.26,z+d*.31,w*.70,h*.15,d*.08,iron);
      for(let i=-2;i<=2;i++){
        const xx=x+i*w*.21;
        b.part('box',xx,lo+h*.54,z+d*.472,.27,h*.91,.26,steel);
        b.part('box',xx,lo+h*.35,z+d*.31,w*.11,h*.08,.26,teal,0,0,0,.87);
      }
      for(const dir of [-1,1])b.part('box',x+dir*w*.477,lo+h*.53,z,.33,h*.96,.33,ivory);
    }else if(part==='engine-wing'||part==='service'||part==='workbench'){
      b.part('plate',x,lo+h*.50,z,w,h,d,part==='service'?0x758c8c:iron);
      b.part('box',x,lo+h*.14,z,w,h*.23,d,coal);
      for(const side of [-1,1])for(let i=-2;i<=2;i++){
        const xx=x+w*i*.14,zz=z+side*d*.47;
        b.part('box',xx,lo+h*.47,zz,w*.082,h*.48,.27,steel);
      }
      b.part('box',x,lo+h*.73,z+d*.41,w*.66,.30,.27,part==='service'?0xffb96c:teal,0,0,0,.93);
    }else if(part==='ridge'||part==='sawtooth'||part==='hood'){
      b.part('plate',x,lo+h*.5,z,w,h,d,ivory);
      for(let i=-2;i<=2;i++)b.part('box',x,lo+h*.53,z+i*d*.162,w*.96,.23,.28,iron);
    }else if(part==='eaves'||part==='cabin-floor'){
      b.part('plate',x,lo+h*.50,z,w,h,d,part==='eaves'?ivory:rust);
      b.part('box',x,lo+h*.34,z+d*.47,w*.70,.27,.31,part==='eaves'?teal:safety,0,0,0,.77);
      for(const side of [-1,1]){
        b.part('box',x+side*w*.44,lo+h*.62,z,.31,.24,d*.68,part==='eaves'?0xf6c484:steel);
        for(const end of [-1,1])b.part('plate',x+side*w*.405,lo+h*.19,z+end*d*.38,w*.061,h*.89,d*.13,iron);
      }
    }else if(part==='feed'||part==='outlet'){
      b.part('round',x,lo+h*.49,z,w,d,h,0xb98353,Math.PI/2);
      for(const n of [-1,0,1])b.part('round',x,lo+h*.49,z+n*d*.35,w,.24,h,ivory,Math.PI/2);
    }else{cuboid(b,v,part==='foundation'?iron:steel);if(part==='loading-deck')boxRail(b,v);}
  }
  return true;
}
function baked(draw,glass=false){
  const node=new T.Group(),batch=new Batch('structure');
  draw(batch);const mesh=batch.mesh(node);if(!mesh)return null;
  if(glass){mesh.material=glassMaterial;mesh.castShadow=false;mesh.receiveShadow=false;}
  else enamelHarbor(mesh);
  return mesh;
}
function worksModel(kind,skip){
  const frame=new T.Group(),opaque=new Batch('structure'),glass=new Batch('structure');
  builders[kind](opaque,glass,skip);enamelHarbor(opaque.mesh(frame));
  const shell=glass.mesh(frame);if(shell){shell.material=glassMaterial;shell.castShadow=false;shell.receiveShadow=false;shell.name='laminated-operator-glass';}
  return frame;
}
function distantWorks(p,skip){
  const group=new T.Group(),b=new Batch('structure');
  for(const volume of p.volumes){
    if(skip.includes(volume.part))continue;
    const v={...volume,x:(volume.x-p.x)*p.direction,z:(volume.z-p.z)*p.direction},lo=v.bottom??0,h=v.h-lo;
    if(v.part.startsWith('drum')){
      b.part('round',v.x,lo+h*.46,v.z,v.w,h*.91,v.d,0x95aba8);
      b.part('cone',v.x,lo+h*.95,v.z,v.w,h*.10,v.d,ivory);
    }else if(v.part==='boom'||v.part==='truss'){
      const along=v.d>v.w;
      for(const height of [lo+.35,v.h-.35])b.part('box',v.x,height,v.z,v.w,.7,v.d,rust);
      for(let i=-2;i<=2;i++){
        const xx=along?v.x:v.x+i*v.w*.18,zz=along?v.z+i*v.d*.18:v.z;
        b.link([xx,lo,zz],[xx+(along?0:v.w*.12),v.h,zz+(along?v.d*.12:0)],.59,steel);
      }
    }else if(v.part==='insulator')b.part('round',v.x,lo+h*.5,v.z,v.w,h,v.d,ivory);
    else cuboid(b,v,v.part==='cabin'?teal:v.part.startsWith('leg')?rust:iron);
  }
  const mesh=b.mesh(group);enamelHarbor(mesh);mesh.castShadow=false;mesh.receiveShadow=false;return group;
}
function equipment(b,kind,broken){
  const coolant=kind==='coolant',panel=kind==='switchbox',w=coolant?3.6:panel?3.9:5.1,d=coolant?4.2:panel?2.1:3.1;
  b.part('plate',0,.24,0,w,.44,d,coal);
  if(broken){
    const stain=coolant?0x35706d:0x413e35;
    b.part('round',.3,.095,-.16,w*1.55,.13,d*1.57,stain);
    b.part('plate',-.25,.57,-.18,w*.74,.58,d*.62,steel,0,.21,.10);
    for(let n=0;n<5;n++){
      const a=n*2.39,dist=1.0+n*.36;
      b.part('plate',Math.sin(a)*dist,.17,Math.cos(a)*dist,.39+n*.08,.24,.41+n*.10,n%2?rust:ivory,0,a,.09);
    }
    if(coolant)b.part('ring',.35,.44,.58,2.09,2.09,1.03,teal,-1.13,.24);
    else if(panel)b.part('box',1.1,.68,.22,.29,.8,1.34,0xb88855,0,0,.53);
    return;
  }
  if(coolant){
    for(const x of [-.79,.79]){
      b.part('round',x,1.98,-.12,1.42,3.0,1.42,0x81aca8);
      b.part('ball',x,3.40,-.12,1.4,1.03,1.4,ivory);
      for(const y of [.74,2.25])b.part('round',x,y,-.12,1.50,.21,1.5,rust);
      b.part('round',x,3.86,-.12,.34,.45,.34,steel);
    }
    for(const x of [-1.66,1.66])for(const z of [-1.82,1.82])b.part('box',x,2.17,z,.22,3.76,.22,iron);
    for(const z of [-1.84,1.84])b.part('box',0,3.96,z,3.55,.27,.27,ivory);
    b.part('box',0,1.35,1.84,1.36,.8,.18,teal,0,0,0,.86);
  }else if(panel){
    b.part('box',0,2.34,-.72,3.80,3.96,.46,iron);b.part('box',0,4.17,0,3.9,.41,2.1,ivory);
    for(const x of [-1.77,1.77])b.part('box',x,2.30,0,.31,3.8,1.96,steel);
    for(const x of [-.95,0,.95]){
      b.part('round',x,2.37,-.07,.18,2.66,.18,0xbd844b);
      for(const y of [1.41,2.74,3.07])b.part('round',x,y,-.07,.56,.21,.56,teal);
    }
    b.part('box',0,.87,.03,3.51,.8,1.75,steel);b.part('box',0,3.79,1.01,2.63,.10,.06,teal,0,0,0,1);
  }else{
    b.part('plate',0,1.35,0,5.03,2.15,3.0,0xab7044);
    for(const x of [-1.63,0,1.63])b.part('box',x,1.52,0,.27,2.37,3.05,iron);
    for(const z of [-1.46,1.46])for(let j=0;j<4;j++)b.part('box',0,.91+j*.39,z,4.7,.15,.16,ivory);
    b.part('plate',0,2.48,0,4.93,.34,2.94,rust);
    b.part('box',0,2.25,1.46,2.68,.46,.16,coal);
    for(const x of [-.72,.72])b.part('box',x,2.27,1.55,1.20,.21,.11,0xffac53,0,0,0,1);
    for(const x of [-2.12,2.12]){
      b.part('plate',x,1.3,1.39,.56,1.94,.38,steel);
      for(const y of [.62,1.95])b.part('box',x,y,1.56,.23,.19,.20,ivory);
    }
  }
}
function cargoModel(kind,broken){
  const group=new T.Group();group.add(baked(b=>equipment(b,kind,broken)));
  if(kind==='switchbox'&&!broken)group.add(baked(b=>b.part('box',0,2.57,.99,3.26,2.49,.10,teal),true));
  return group;
}
function nearest(list,a,count){
  return list.map(p=>({p,d:(p.x-a.x)**2+(p.z-a.z)**2})).sort((l,r)=>l.d-r.d).slice(0,count).map(e=>e.p);
}
export function addHarbor(root,stage){
  if(!stage.harbor){setHarborLights([],[]);return;}
  const assets=new Map(),cargo=new Map(),lamps=[],proxies=[];
  for(const s of stage.structures||[]){
    if(!s.kind.startsWith('port-')||stage.sceneryFilter&&!stage.sceneryFilter(s))continue;
    const cabin=s.volumes.find(v=>v.part==='glass-cabin');
    if(cabin){
      const {x,z,w,d,h,bottom}=cabin,glass=baked(b=>b.part('plate',0,0,0,w,h-bottom,d,teal),true);
      glass.name='quarantine-control-windows';glass.position.set(x,(h+bottom)*.5,z);root.add(glass);
      lamps.push({x,y:bottom+1.7,z:z+d*.49,color:0x90e5d9,radius:37,power:1.19});
    }
    const service=s.volumes.find(v=>v.part==='service');
    if(service){
      const lo=service.bottom??0;
      lamps.push({x:service.x,y:lo+(service.h-lo)*.73,z:service.z+service.d*.41,color:0xffad63,radius:38,power:1.12});
    }
    proxies.push(...s.volumes.filter(v=>['lift','eaves','silo-a','silo-b','service','engine-wing'].includes(v.part)));
  }
  for(const p of stage.harbor.installations){
    if(stage.sceneryFilter&&!stage.sceneryFilter(p))continue;
    const skip=p.volumes.filter(v=>stage.buildingPlacements?.[p.id+'/'+v.part]).map(v=>v.part);
    const key=[p.kind,...skip].join('/');
    if(!assets.has(key))assets.set(key,worksModel(p.kind,skip));
    const lod=new T.LOD(),body=assets.get(key).clone(true);lod.name='harbor-'+p.id;lod.position.set(p.x,0,p.z);
    const proxyKey=key+'-horizon';
    if(!assets.has(proxyKey))assets.set(proxyKey,distantWorks(p,skip));
    const skyline=assets.get(proxyKey).clone(true);
    for(const shell of [body,skyline])reflectOnDeck(shell);
    body.rotation.y=skyline.rotation.y=p.direction<0?Math.PI:0;
    lod.addLevel(body,0);lod.addLevel(skyline,270,.10);lod.addLevel(new T.Group(),1050,.09);root.add(lod);
    const [dx,y,dz,color,radius,power]=lampDef[p.kind];
    lamps.push({x:p.x+dx*p.direction,y,z:p.z+dz*p.direction,color,radius,power});
    for(const b of p.volumes){
      const bottom=b.bottom??0;
      root.userData.opticalSolids.push(opticalBox(b.x,(b.h+bottom)*.5,b.z,b.w,b.h-bottom,b.d));
      if(['drum-west','drum-east','truss','leg-port','leg-starboard','transformer','switchroom'].includes(b.part))proxies.push(b);
    }
  }
  for(const p of stage.harbor.props){
    const group=new T.Group();group.name='harbor-prop-'+p.id;group.position.set(p.x,0,p.z);root.add(group);
    const models=[false,true].map(broken=>{
      const key=p.kind+broken;if(!assets.has(key))assets.set(key,cargoModel(p.kind,broken));
      const copy=assets.get(key).clone(true);reflectOnDeck(copy);group.add(copy);return copy;
    });models[1].visible=false;
    const scar=impactScar(p);group.add(scar);
    cargo.set(p.id,{group,models,scar,spec:p});
  }
  const switches=[...cargo.values()].filter(r=>r.spec.kind==='switchbox');
  if(switches.length)switchgear(root,switches,assets.get('switchboxfalse'));
  const drawDebris=harborDebris(root,stage.harbor.props),media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const upstream=root.userData.updateFieldObjects;
  let lastRun=null,version=-1,cx=Infinity,cz=Infinity;
  root.userData.updateFieldObjects=run=>{
    upstream?.(run);
    const actor=run.actor,changed=lastRun!==run||version!==(run.harbor?.revision??0);
    const moved=changed||(actor.x-cx)**2+(actor.z-cz)**2>49;
    if(moved){
      lastRun=run;version=run.harbor?.revision??0;cx=actor.x;cz=actor.z;
      const activeLights=lamps.slice(),equipmentReflectors=[];
      for(const [id,row] of cargo){
        const s=run.harbor?.props.get(id),broken=s?.hp===0,{group,models,spec}=row;
        group.visible=(spec.x-cx)**2+(spec.z-cz)**2<275**2;
        models[0].visible=!broken;models[1].visible=broken;
        if(s)placeScar(row.scar,spec,s.hp,s.scar);
        if(group.visible&&!broken&&spec.kind==='switchbox')activeLights.push({x:spec.x,y:3.8,z:spec.z+1.3,color:teal,radius:8,power:.72});
        if(group.visible&&!broken&&spec.kind==='coolant')activeLights.push({x:spec.x,y:1.35,z:spec.z+1.84,color:0x8adddf,radius:20,power:.87});
        if(group.visible&&!broken&&spec.kind==='cassette')activeLights.push({x:spec.x,y:2.27,z:spec.z+1.55,color:0xff9b44,radius:28,power:1.56});
        if(group.visible)equipmentReflectors.push(broken?{...spec,h:.72}:spec);
      }
      const fittings=nearest(equipmentReflectors,actor,2);
      setHarborLights(nearest(activeLights,actor,3),[...fittings,...nearest(proxies,actor,5-fittings.length)]);
    }
    root.userData.refreshSwitchgear?.(actor.x,actor.z,moved);
    drawDebris(run,media.matches);
  };
}
