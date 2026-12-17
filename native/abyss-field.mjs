import * as T from 'three';
import {pace} from '../render/frame-budget.mjs';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {prepareArchiveWorldEffects} from './archive-field.mjs';
import {lodMask,sceneryRange,sceneryWeight} from './scenery-lod.mjs';
import {boxEntry,center} from '../engine/space.mjs';
import {contact,deepId,qwenId,bitPositions} from './abyss-combat.mjs';
import {covers,deckVolumes,dome,floor,gate,ink,platforms,point,props,stall,station,valves} from './abyss-layout.mjs';

export {prepareArchiveWorldEffects};

const color={concrete:0x516576,steel:0x314b5c,trim:0x7794a2,seal:0x1a3144,deck:0x293e52};
const kitUrl='./assets/models/structures/stage08-structures.glb';
const identity=new T.Object3D();

function eyeClip(material,fade=false){
  material.userData.archiveEyeClip=true;
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,'$&\nif(gl_FragCoord.w>1.)discard;\n');
    if(fade)shader.fragmentShader=shader.fragmentShader.replace(/}\s*$/,
      'gl_FragColor.a*=smoothstep(1.,8.,1./gl_FragCoord.w);\n}');
  };
  material.customProgramCacheKey=()=>key+'-coolant-eye'+Number(fade);
  return material;
}
function waterFinish(material,water){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.uniforms.abyssWater=water;
    shader.vertexShader='varying vec3 abyssWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
      `vec4 abyssVertex=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        abyssVertex=instanceMatrix*abyssVertex;
      #endif
      abyssWorld=(modelMatrix*abyssVertex).xyz;
      #include <project_vertex>`);
    shader.fragmentShader='varying vec3 abyssWorld; uniform float abyssWater;\n'+shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',`
      float haze=1.-exp(-distance(cameraPosition,abyssWorld)*.0052*abyssWater);
      vec2 marks=abyssWorld.xz*.126+abyssWorld.y*vec2(.047,-.038);
      float ripple=1.-abs(sin(marks.x)*.59+sin(marks.y+sin(marks.x)*.66)*.41);
      float caustic=smoothstep(.81,1.,ripple)*(.55+.45*sin(marks.x-marks.y));
      float bands=smoothstep(-.62,.8,sin(dot(abyssWorld,vec3(.063,.024,.031))));
      vec3 scatter=mix(vec3(.021,.096,.164),vec3(.029,.134,.218),bands);
      gl_FragColor.rgb=mix(gl_FragColor.rgb+vec3(.009,.041,.068)*caustic*abyssWater,scatter,haze*.83);
      #include <tonemapping_fragment>`);
  };
  material.customProgramCacheKey=()=>key+'-seawater';
  return material;
}
function buildBatch(group,name,build,materials){
  const surface=[],lighting=[],glass=[];
  function geometry(source,tint,x,y,z,rx=0,ry=0,rz=0,layer=0){
    const geom=source.index?source.toNonIndexed():source;
    if(source!==geom)source.dispose();
    const rgb=new T.Color(),positions=geom.attributes.position,count=positions.count;
    const values=new Float32Array(count*3);
    for(let n=0;n<count;n++)rgb.setHex(typeof tint==='function'?tint(n,positions):tint).toArray(values,n*3);
    geom.setAttribute('color',new T.BufferAttribute(values,3));
    identity.position.set(x,y,z);identity.rotation.set(rx,ry,rz);identity.updateMatrix();
    geom.applyMatrix4(identity.matrix);
    [surface,lighting,glass][layer].push(geom);
  }
  const box=(x,y,z,w,h,d,tint,rx=0,ry=0,rz=0,layer=0)=>geometry(new T.BoxGeometry(w,h,d),tint,x,y,z,rx,ry,rz,layer);
  const drum=(x,y,z,top,bottom,h,n,tint,rx=0,ry=0,rz=0,layer=0)=>
    geometry(new T.CylinderGeometry(top,bottom,h,n),tint,x,y,z,rx,ry,rz,layer);
  const sphere=(x,y,z,rx,ry,rz,tint,tilt=0,layer=0)=>{
    const g=new T.SphereGeometry(1,14,7);g.scale(rx,ry,rz);
    geometry(g,tint,x,y,z,0,0,tilt,layer);
  };
  const ring=(x,y,z,r,w,tint,rx=0,rz=0,layer=1)=>
    geometry(new T.RingGeometry(r-w,r,36),tint,x,y,z,rx,0,rz,layer);
  build({box,drum,sphere,ring,geometry});
  const node=new T.Group();node.name=name;group.add(node);
  for(const [i,layer] of [surface,lighting,glass].entries()){
    if(!layer.length)continue;
    const mesh=new T.Mesh(mergeGeometries(layer),materials[i]);
    mesh.name=name+['-metal','-emitters','-glass'][i];
    node.add(mesh);
    for(const source of layer)source.dispose();
  }
  return node;
}
function pipeSection(b,s,width,height,type){
  const {z}=point(s),base=floor(s),glass=type==='C';
  for(const side of [-1,1]){
    const x=side*width;
    b.box(x,base+2,z,4.8,4,23.75,color.steel);
    b.box(x-side*2.6,base+3.8,z,.7,.38,23.6,ink.aqua,0,0,0,1);
    if(glass){
      b.box(x,base+20,z,.33,32,22.9,0x3195bd,0,0,0,2);
      b.box(x,base+35.5,z,3,1.5,23.8,color.steel);
    }else{
      for(let tier=0;tier<4;tier++){
        const y=base+height*(tier+.5)/4;
        b.box(x,y,z,1.8,height/4-.34,23.55,tier%2?color.steel:color.seal);
        b.box(x-side*1.1,y,z+9,.5,height/4-.8,2.2,tier%2?ink.blue:ink.aqua,0,0,0,1);
      }
      b.drum(x-side*4,base+19,z,1.6,1.6,23.8,8,color.trim,Math.PI/2);
    }
    // The support overlaps the sill along z. Its cheeks stand clear of the
    // sill's sides so the two colours cannot compete at the same eye depth.
    b.box(x,base+height*.44,z+11.5,5.18,height*.89,1.8,color.trim);
  }
  if(glass){
    b.box(0,base+40,z,87,.3,22.4,0x2e82a7,0,0,0,2);
    b.box(0,base+40.8,z+11.6,88,2.2,2.7,color.steel);
    b.box(0,base+39.4,z+11.6,84,.5,1.1,ink.aqua,0,0,0,1);
  }else{
    b.box(0,base+height+1.15,z,width*2,2,23.9,color.seal,type==='B'?-Math.atan(135/650):0);
    b.box(0,base+height,z+11.5,width*2,3,3.15,color.trim);
    b.box(0,base+height-1.65,z+11.3,width*1.85,.7,1.8,ink.aqua,0,0,0,1);
  }
}
function segment(b,s){
  const {z}=point(s),base=floor(s),type=s<600?'A':s<1250?'B':s<1750?'C':'D';
  const width=type==='A'?91:type==='D'?85:80,grade=type==='B'?-Math.atan(135/650):0;
  for(let j=0;j<6;j++){
    const x=(j-2.5)*width/6;
    b.box(x,base-.49,z,width/6-.25,.94,23.92,[color.deck,0x32485b,0x39576b][(j+Math.floor(s/24))%3],grade);
  }
  for(const side of [-1,1]){
    b.box(side*(width*.43),base+.09,z,2.4,.14,23.5,ink.blue,grade,0,0,1);
    b.box(side*(width*.393),base+.13,z+8,1.5,.16,8.5,ink.aqua,grade,0,0,1);
    b.box(side*2.2,base+.063,z,1.25,.09,10.8,type==='A'?ink.gold:ink.blue,grade,0,0,1);
  }
  if(type==='A'){
    for(const side of [-1,1]){
      b.box(side*48,base-.6,z,5.9,9,23.7,color.concrete);
      b.box(side*48.6,base+4.2,z,6.4,.72,23.62,color.trim);
      b.box(side*46,base+2.6,z,.55,.66,23.33,ink.aqua,0,0,0,1);
      b.box(side*52.5,base-6,z,8,11.8,19.7,color.steel,0,side*.28);
    }
  }else if(type!=='C')pipeSection(b,s,type==='D'?44:40,type==='D'?44:57,type);
}
function clutter(b,p){
  const x=p.side*(p.zone==='A'?39:p.zone==='B'?35:37), y=p.height,z=p.z;
  if(p.kind===0){
    b.box(x,y+1.7,z,5,3.4,7.4,color.seal);
    b.box(x-p.side*2.57,y+2.3,z,.3,.7,4.9,ink.aqua,0,0,0,1);
  }else if(p.kind===1){
    for(let j=0;j<3;j++)b.drum(x-p.side*j*2.5,y+1.3,z,1.05,1.23,2.65,8,j?color.trim:color.steel);
    b.box(x,y+3.2,z,6.6,.6,3.5,color.steel);
  }else{
    b.box(x,y+5,z,1.1,10,1.2,color.trim);
    b.box(x-p.side*2.7,y+10,z,6.4,1.1,1.8,color.steel);
    b.box(x-p.side*3.4,y+9.37,z,3.3,.23,1.6,p.zone==='A'?ink.gold:ink.aqua,0,0,0,1);
  }
}
function dumplings(b){
  const {x,z,height:y}=stall;
  b.box(x,y+.5,z,14,1,21,0x735242);
  for(const side of [-1,1])for(const end of [-1,1]){
    b.box(x+side*6.6,y+4,z+end*9,.44,8,.44,color.trim);
  }
  for(const side of [-1,1]){
    b.box(x+side*3.7,y+8.2,z,7.8,.53,22,0xc88d11,0,0,-side*.27);
    b.box(x+side*7.12,y+7.14,z,.35,1.52,22.05,ink.amber,0,0,0,1);
  }
  b.box(x+4,y+2.2,z,5.5,4.4,15.8,0x6c2f18);
  b.box(x+3.5,y+4.46,z,7.3,.22,16.4,0xe1bd7f);
  b.drum(x+2.5,y+5.5,z-3,2.55,2.62,1.9,14,0x94744d);
  b.drum(x+2.5,y+6.64,z-3,1.94,2.53,.42,14,0xd1a96c);
  for(let j=0;j<4;j++)b.sphere(x+1.1+j*.83,y+5.1,z+3, .38,.29,.42,0xeacc9e);
  b.box(x-4.8,y+.07,z,5.2,.12,13,ink.amber,0,0,0,1);
}
function turbine(b,p){
  const y=p.height,z=p.z,x=p.x;
  b.box(x,y+1.8,z,7.5,3.6,6.5,color.seal);
  b.drum(x,y+5.7,z,3.55,3.55,2.4,12,color.trim,Math.PI/2);
  b.ring(x,y+5.7,z+1.34,3.38,.45,ink.aqua);
  b.box(x,y+4.1,z+3,6.9,.22,8.5,ink.blue,0,0,0,1);
}
function shaftLandmark(b,p,i){
  const {z,height:y}=p,x=(i%2?-1:1)*33;
  b.drum(x,y+28,z,8.8,8.8,56,12,0x153345);
  for(let j=0;j<5;j++){
    b.drum(x,y+6+j*10.8,z,9.7,9.7,1.2,12,color.trim);
    b.drum(x,y+7.03+j*10.8,z,9.18,9.18,.45,12,j%2?ink.blue:ink.aqua,0,0,0,1);
  }
  for(const offset of [-9.2,9.2]){
    b.drum(x*.73,y+28,z+offset,1.05,1.05,56,8,color.steel);
    b.box(x*.69,y+30,z+offset,.65,39,.83,ink.blue,0,0,0,1);
  }
  b.drum(x>0?24:-24,y+22,z,5.2,5.2,4.6,12,color.trim,0,0,Math.PI/2);
  b.drum(x>0?21:-21,y+22,z,4.8,4.8,1,12,color.seal,0,0,Math.PI/2);
}
function tunnelReflections(b){
  for(let s=1275;s<1750;s+=50){
    const {z}=point(s);
    for(const side of [-1,1]){
      b.box(side*41.15,-100.5,z,1,37,1.55,color.trim);
      b.box(side*40.58,-104,z,.16,9.5,1.25,0x4597ba,0,0,-side*.12,1);
      b.box(side*40.8,-96.5,z-7,.20,.35,31,0x7eccee,0,0,0,1);
      b.box(side*37.5,-86,z-8,.45,6,31,0x46a1c5,0,0,-side*.31,2);
    }
  }
}
function arena(b){
  for(const p of props.filter(p=>p.zone==='D'&&p.s>=1950)){
    const drift=Math.abs(p.s-dome.s);
    const rim=drift<149?Math.sqrt(149**2-drift**2)+8:45;
    const x=rim*p.side;
    b.box(x,-111,p.z,9,18,8,color.steel);
    b.box(x,-102,p.z,8.1,1.2,7.6,p.kind?ink.blue:ink.gold,0,0,0,1);
  }
  for(const p of platforms){
    const {x,z,height:y}=p;
    for(let n=0;n<6;n++){
      const angle=n*Math.PI/3+Math.PI/6;
      b.box(x+Math.sin(angle)*17.8,y+.12,z+Math.cos(angle)*17.8,17,.18,1.7,n%3?ink.blue:ink.gold,0,angle,0,1);
    }
  }
  for(let i=0;i<32;i++){
    const a=i*Math.PI*2/32,x=Math.sin(a),z=Math.cos(a),step=2*Math.PI*dome.radius/32;
    if(i<=1||i>=31)continue;
    const steelLight=(n,p)=>p.getY(n)>0?0x436878:0x1e3446;
    const panelLight=(n,p)=>p.getY(n)>0?(i%2?0x31576a:0x375c6d):(i%2?0x182d40:0x1c3548);
    b.box(x*150,-105,dome.z+z*150,step,32,5.1,steelLight,0,a);
    b.box(x*146.9,-107,dome.z+z*146.9,step-1,23,1.2,panelLight,0,a);
    for(const y of [-101.5,-111.9])b.geometry(new T.PlaneGeometry(step-1.1,.40),0x527787,
      x*146.20,y,dome.z+z*146.20,0,a+Math.PI);
    b.box(x*146,-107,dome.z+z*146,.55,22,1.7,color.trim,0,a);
    b.box(x*147,-91,dome.z+z*147,step,.52,2.4,i%4?ink.aqua:ink.gold,0,a,0,1);
  }
  const rings=[[150,-90],[140,-55],[113,-29],[78,-15],[48,-10]];
  const slice=Math.PI/16,c=Math.cos(slice/2),s=Math.sin(slice/2);
  for(let n=0;n<32;n++){
    const a=n*slice;
    for(let j=0;j<rings.length-1;j++){
      const [r0,y0]=rings[j],[r1,y1]=rings[j+1],avg=(r0+r1)/2,dy=y1-y0;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute([
        -r0*s,y0,r0*c, r1*s,y1,r1*c, r0*s,y0,r0*c,
        -r0*s,y0,r0*c, -r1*s,y1,r1*c, r1*s,y1,r1*c,
      ],3));
      g.computeVertexNormals();g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(12),2));
      const top=[0x264e63,0x1f4458,0x25495d,0x1c3f52][j];
      const foot=[0x132c41,0x17384a,0x163244,0x132f43][j];
      b.geometry(g,i=>i===0||i===2||i===3?foot:top,0,0,dome.z,0,a);
      // Outer face of the same band (reversed winding, outward normals): standing on the roof (COLLIDE-5 shell) shows
      // the roof underfoot instead of the arena below. Same pigments, +2 triangles per panel.
      const outer=new T.BufferGeometry();
      outer.setAttribute('position',new T.Float32BufferAttribute([
        -r0*s,y0,r0*c, r0*s,y0,r0*c, r1*s,y1,r1*c,
        -r0*s,y0,r0*c, r1*s,y1,r1*c, -r1*s,y1,r1*c,
      ],3));
      outer.computeVertexNormals();outer.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(12),2));
      b.geometry(outer,i=>i===0||i===1||i===3?foot:top,0,0,dome.z,0,a);
      b.geometry(new T.PlaneGeometry(2*r0*s,.58),n%4===0?ink.blue:color.trim,
        Math.sin(a)*(r0*c-.9),y0+.35,dome.z+Math.cos(a)*(r0*c-.9),0,a+Math.PI,0,n%4===0?1:0);
      if(n%2===0){
        const theta=a+slice/2,tilt=Math.atan2(dy,r0-r1);
        b.box(Math.sin(theta)*(avg-1.6),(y0+y1)/2-1,dome.z+Math.cos(theta)*(avg-1.6),1.8,2.3,
          Math.hypot(r0-r1,dy)+.45,color.trim,tilt,theta);
        b.box(Math.sin(theta)*(avg-2.9),(y0+y1)/2-2,dome.z+Math.cos(theta)*(avg-2.9),.46,.65,
          Math.hypot(r0-r1,dy)*.83,j%2?ink.aqua:ink.blue,tilt,theta,0,1);
      }
    }
  }
  b.drum(0,-9.8,dome.z,48,48,.4,32,color.seal);
  b.ring(0,-10.04,dome.z,48,1.3,ink.aqua,Math.PI/2);
  for(const p of covers.filter(p=>p.id!=='abyss-core')){
    b.box(p.x,(p.h+p.bottom)/2,p.z,p.w,p.h-p.bottom,p.d,color.steel);
    for(const side of [-1,1]){
      b.box(p.x+side*p.w*.42,(p.h+p.bottom)/2,p.z,p.w*.15,p.h-p.bottom+.25,p.d+.3,color.trim);
      b.box(p.x,(p.h+p.bottom)/2,p.z+side*p.d*.51,p.w*.16,p.h-p.bottom-3,.32,ink.gold,0,0,0,1);
    }
    b.box(p.x,p.h+.11,p.z,p.w+.2,.27,p.d+.2,ink.orange,0,0,0,1);
  }
}
function whale(b){
  const z=0;
  b.sphere(0,0,z,41,17,23,0x0d385b,0,1);
  b.sphere(30,-3,z,23,12,14,0x0d365e,-.18,1);
  b.sphere(52,-8,z,24,6,10,0x0b3458,-.33,1);
  for(const side of [-1,1]){
    b.sphere(72,-9,z+side*12,13,2.3,17,0x0d365e,.20,1);
    b.sphere(-3,-12,z+side*18,20,4,10,0x164b72,-.37,1);
  }
  for(let j=0;j<5;j++)b.sphere(-30+j*11,-4+j*.5,z+20,4,.55,1.6,j%2?0x226091:0x327ab0,0,1);
}
function backdrop(){
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,toneMapped:false,uniforms:{depth:{value:0}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=clip.xyww;
      }
    `,fragmentShader:`
      uniform float depth;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float h=d.y;
        vec3 top=vec3(.0015,.004,.014),edge=vec3(.024,.053,.122);
        vec3 sky=mix(edge,top,smoothstep(-.07,.38,h));
        float moon=dot(d,normalize(vec3(-.26,.18,-1.)));
        sky+=vec3(.016,.041,.073)*pow(max(0.,moon),28.);
        sky=mix(sky,vec3(.52,.71,.91),smoothstep(.99961,.99972,moon));
        vec2 rayPlane=d.xz/(.45+max(0.,h));
        float shaft=exp(-pow((rayPlane.x+rayPlane.y*.34+.21)*2.5,2.));
        vec3 sea=mix(vec3(.012,.047,.091),vec3(.036,.182,.31),smoothstep(-.53,.68,h));
        sea+=vec3(.010,.052,.087)*shaft*smoothstep(-.08,.65,h);
        float beams=smoothstep(-.65,.84,sin((rayPlane.x*.90+rayPlane.y*.35)*14.));
        sea+=vec3(.008,.023,.035)*beams*smoothstep(-.72,.02,h);
        gl_FragColor=vec4(mix(sky,sea,depth),1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const object=new T.Mesh(new T.SphereGeometry(600,30,18),material);
  object.name='abyss-maritime-sky';object.renderOrder=-20;object.frustumCulled=false;
  return object;
}
function coolantSurface(name,domePool=false){
  const geo=domePool?new T.CircleGeometry(150,64).rotateX(-Math.PI/2):new T.PlaneGeometry(990,820).rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({uniforms:{clock:{value:0},deep:{value:Number(domePool)},coverage:{value:1}},
    vertexShader:`
      varying vec3 P;
      void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}
    `,fragmentShader:`
      uniform float clock;
      uniform float deep,coverage;
      varying vec3 P;
      ${lodMask}
      void main(){
        if(gl_FragCoord.w>1.)discard;
        if(coverage<1.&&lodNoise(P)>=coverage)discard;
        vec2 q=P.xz;
        float swell=sin(q.x*.088+q.y*.18-clock*1.4)+.44*sin(q.x*.17-q.y*.24+clock*.8);
        float spark=pow(clamp(.25+.56*sin(q.y*.31+q.x*.11+swell*1.4-clock),0.,1.),6.);
        float edge=pow(clamp(1.-normalize(cameraPosition-P).y,0.,1.),2.);
        vec3 base=mix(vec3(.013,.045,.094),vec3(.013,.128,.24),deep);
        vec3 light=mix(vec3(.096,.31,.46),vec3(.037,.42,.77),deep);
        vec3 c=base*(.84+.12*swell)+light*(spark*.75+edge*.17);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `});
  const mesh=new T.Mesh(geo,material);mesh.name=name;return mesh;
}
function motes(name,count,colorValue,size,ring=false){
  const m=new T.MeshBasicMaterial({color:colorValue,opacity:.24,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 moteUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nmoteUV=uv;');
    shader.fragmentShader='varying vec2 moteUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      `#include <map_fragment>
      float spot=length(moteUV-.5);
      diffuseColor.a*=(1.-smoothstep(.10,.49,spot))${ring?'*(.30+.70*smoothstep(.18,.36,spot))':''};`);
  };
  m.customProgramCacheKey=()=>ring?'abyss-soft-ring':'abyss-soft-disc';
  eyeClip(m,true);
  const p=new T.InstancedMesh(new T.PlaneGeometry(1,1),m,count);
  p.instanceMatrix.setUsage(T.DynamicDrawUsage);p.frustumCulled=false;p.name=name;p.userData.size=size;return p;
}
function lightPools(){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{coverage:{value:0}},
    vertexShader:`
      varying vec2 uvGlow;
      void main(){uvGlow=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}
    `,fragmentShader:`
      uniform float coverage;
      varying vec2 uvGlow;
      void main(){
        float fade=1.-smoothstep(.01,.49,length(uvGlow-.5));
        gl_FragColor=vec4(1.,.30,.024,coverage*fade*fade*.27*smoothstep(1.,8.,1./gl_FragCoord.w));
      }
    `,
  });
  const pools=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),material,3);
  pools.name='stall-warm-light-pools';
  const matrix=new T.Matrix4();
  for(const [i,[x,z,r]] of [[-4.1,2,6.1],[-1,4.2,4.7],[2.2,-.5,3.8]].entries()){
    matrix.makeScale(r*2,1,r*1.74).setPosition(stall.x+x,stall.height+.17,stall.z+z);
    pools.setMatrixAt(i,matrix);
  }
  return pools;
}
function bitMesh(){
  const g=new T.OctahedronGeometry(1);
  const edges=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<g.attributes.position.count;i++)edges[i*3+i%3]=1;
  g.setAttribute('edges',new T.BufferAttribute(edges,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      attribute vec3 edges;
      varying vec3 edge;
      varying vec3 world;
      void main(){
        vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
        edge=edges;world=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }
    `,fragmentShader:`
      varying vec3 edge;
      varying vec3 world;
      void main(){
        float d=distance(world,cameraPosition);
        float line=1.-smoothstep(.016,.098,min(edge.x,min(edge.y,edge.z)));
        float alpha=d>=8.?1.:.30*smoothstep(1.,6.,d);
        gl_FragColor=vec4(mix(vec3(.46,.062,.014),vec3(1.,.73,.32),line),alpha);
      }
    `,
  });
  const bits=new T.InstancedMesh(g,material,6);bits.frustumCulled=false;bits.count=0;
  bits.name='abyss-bao-bits';return bits;
}
function prepareKit(scene,group,water){
  const materials=new Set();
  const placements={
    s08_dumpling_stall:[stall],
    s08_pressure_tunnel:Array.from({length:10},(_,i)=>point(1275+50*i,0,-121.4)),
    s08_hex_platform:platforms,
    s08_cooling_tower:[point(dome.s,0,-120)],
    s08_data_whale:[point(1450,72,-87)],
  };
  const fadeMeters={
    s08_dumpling_stall:[28,40],s08_pressure_tunnel:[82,106],s08_hex_platform:[68,92],
    s08_cooling_tower:[90,115],s08_data_whale:[110,145],
  };
  const kits=new Map();
  for(const [name,points] of Object.entries(placements)){
    const lods=[0,1].map(n=>scene.getObjectByName(name+'_LOD'+n));
    if(lods.some(lod=>!lod))throw new Error('Missing cooling plant LOD: '+name);
    const rows=lods.map((lod,level)=>{
      const batches=[];
      lod.traverse(part=>{
        if(!part.isMesh)return;
        const material=part.material;
        if(!materials.has(material)){
          materials.add(material);
          if(material.transparent){
            material.opacity=.16;
            material.color.setHex(0x769eb7);
            material.forceSinglePass=true;material.depthWrite=false;
            eyeClip(material,true);
          }else {
            waterFinish(eyeClip(material),water);
          }
          const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
          material.onBeforeCompile=(shader,renderer)=>{
            compile.call(material,shader,renderer);
            shader.vertexShader='attribute float lodFade; varying float kitFade; varying vec3 kitPoint;\n'+
              shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
              kitFade=lodFade;
              kitPoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`);
            shader.fragmentShader=lodMask+'varying float kitFade; varying vec3 kitPoint;\n'+shader.fragmentShader.replace(
              /void main\s*\(\s*\)\s*\{/,`$&
              float stipple=lodNoise(kitPoint*.25);
              if(kitFade>=0. ? stipple>=kitFade : stipple<1.+kitFade)discard;
            `);
          };
          material.customProgramCacheKey=()=>key+'-stage08-lod';
        }
        const g=part.geometry.clone();
        g.setAttribute('lodFade',new T.InstancedBufferAttribute(new Float32Array(points.length),1).setUsage(T.DynamicDrawUsage));
        const instanced=new T.InstancedMesh(g,material,points.length);
        instanced.name=part.name;
        if(name==='s08_data_whale')instanced.frustumCulled=false;
        else{
          // Every active subset is packed from these fixed world placements.
          const matrix=new T.Matrix4();
          for(const [i,p] of points.entries())instanced.setMatrixAt(i,matrix.makeTranslation(p.x,p.height,p.z));
          instanced.computeBoundingSphere();
        }
        instanced.count=0;group.add(instanced);
        batches.push(instanced);
      });
      return {level,batches};
    });
    kits.set(name,{points,rows});
  }
  const update=(a,whalePose,deckFade,showWhale)=>{
    const matrix=new T.Matrix4();
    for(const [name,{points,rows}] of kits){
      const whale=name==='s08_data_whale';
      for(const {level,batches} of rows){
        let n=0;
        for(const p of points){
          const pos=whale?whalePose.position:p;
          const y=whale?pos.y:p.height;
          const d=Math.hypot(pos.x-a.x,y-a.y,pos.z-a.z),[lo,hi]=fadeMeters[name];
          const low=T.MathUtils.smoothstep(d,lo,hi),weight=(level===0?1-low:low)*(deckFade.get(p)??1);
          if(weight<=0||d>375||(whale&&(!showWhale||Math.abs(station(pos.z)-station(a.z))>310)))continue;
          matrix.makeRotationY(whale?whalePose.rotation.y:0).setPosition(pos.x,y,pos.z);
          for(const batch of batches){
            batch.setMatrixAt(n,matrix);
            batch.geometry.attributes.lodFade.setX(n,level===0?weight:-weight);
          }
          n++;
        }
        for(const batch of batches){
          batch.count=n;
          if(n){batch.instanceMatrix.needsUpdate=true;batch.geometry.attributes.lodFade.needsUpdate=true;}
        }
      }
    }
  };
  return {update,materials};
}
export function attachAbyss(root,stage){
  const group=new T.Group();group.name='abyssal-coolant';
  for(const child of root.children)if(child.name==='operation-flight-deck'||child.name.startsWith('operation-sector-'))child.visible=false;
  if(root.children[0])root.children[0].visible=false;
  root.add(group);
  const sky=backdrop(),water={value:0};group.add(sky);
  const surface=waterFinish(eyeClip(new T.MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.24})),water);
  const lighting=eyeClip(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide}));
  const glass=eyeClip(new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.14,toneMapped:false,
    side:T.DoubleSide,forceSinglePass:true,depthWrite:false}),true);
  const materials=[surface,lighting,glass],batch=(name,build)=>buildBatch(group,name,build,materials);
  const range=sceneryRange();
  for(let from=0;from<1950;from+=96){
    const row=batch('coolant-plant-'+from,b=>{
      for(let s=from+12;s<Math.min(from+96,1950);s+=24)segment(b,s);
      for(const p of props.filter(p=>p.s>=from&&p.s<from+96))clutter(b,p);
    });
    // COLLIDE-4: bands reach R opaque (plan.md 6.2). ACT2-FINAL: R is now 316.7 m (SN-02 950 m shown / 3), so ±415.
    range.add(row,from+48-415,from+48+415,44);
  }
  const tunnelShell=batch('abyss-pressure-tunnel-fallback',b=>{
    for(let s=1262;s<1750;s+=24)pipeSection(b,s,43,41,'C');
  });
  const deckShell=batch('abyss-platforms-fallback',b=>{
    for(const {x,z,height:y,radius:r} of platforms){
      b.drum(x,y-1,z,r,r-1.8,2,6,color.deck,0,Math.PI/2);
      b.drum(x,y-2.8,z,r-2.5,r-4.7,2.2,6,color.steel,0,Math.PI/2);
    }
  });
  const towerShell=batch('abyss-tower-fallback',b=>{
    const p=covers[0];
    b.box(p.x,(p.h+p.bottom)/2,p.z,p.w,p.h-p.bottom,p.d,0x345364);
    for(const side of [-1,1])b.box(side*8,-100,p.z+11.18,2,.3+37,.36,ink.aqua,0,0,0,1);
  });
  const food=batch('abyss-dumpling-stall',dumplings);
  const glow=lightPools();group.add(glow);
  const valvesGroup=batch('abyss-valves',b=>valves.forEach(p=>turbine(b,p)));
  const shafts=batch('abyss-vertical-turbines',b=>valves.forEach((p,i)=>shaftLandmark(b,p,i)));
  const reflections=batch('abyss-pressure-glass-reflections',tunnelReflections);
  const arenaGroup=batch('abyss-core-dome',arena);
  const seal=batch('abyss-floodgate',b=>{
    for(let x=-40;x<=40;x+=10){
      b.box(x,32,gate.z,9.7,35,5,color.steel);
      b.box(x,21,gate.z+2.56,8.3,1.4,.20,ink.gold,0,0,0,1);
    }
  });
  const entrance=batch('abyss-flood-control',b=>{
    for(const side of [-1,1]){
      const x=side*51;
      for(let i=0;i<5;i++){
        b.box(x,20+i*11.5,gate.z,12.2,11.3,31.6,i%2?color.trim:color.steel);
        b.box(x-side*4.8,21+i*11.5,gate.z+16,2.4,8.5,.39,i%2?ink.blue:ink.aqua,0,0,0,1);
      }
      b.box(x,75,gate.z,18,4.2,34,color.seal);
      b.box(x,77.4,gate.z,6.5,.6,17,ink.gold,0,0,0,1);
    }
    b.box(0,62,gate.z,94,7.9,14.6,color.steel);
    b.box(0,57.8,gate.z+2,88,.35,10,ink.aqua,0,0,0,1);
  });
  const horizon=batch('abyss-horizon',b=>{
    for(const side of [-1,1])for(let n=0;n<10;n++){
      const x=side*(150+n*44),z=780-n*31;
      b.box(x,-7,z,31,23+n%4*7,21,n%2?0x102649:0x132644,0,n*.33,0,1);
      b.box(x,-16,z-225,40,32,26,0x102035,0,n*.29,0,1);
      for(let k=0;k<4;k++)b.box(x+(k-1.5)*4,4+n%4*3.5,z+11,.65,.53,.44,0x3f9ab5,0,0,0,1);
    }
  });
  const wrecks=batch('abyss-crossfire-wrecks',b=>{
    for(const p of props.filter(p=>p.zone==='C')){
      const x=p.side*29;
      b.box(x,p.height+1.1,p.z,8,2.2,9,color.seal,.38,.32,.18);
      b.box(x,p.height+2,p.z+2,7,.7,2,p.side===1?ink.orange:ink.aqua,0,-.4,.15,1);
    }
  });
  // COLLIDE-4: every collider band is drawn opaque out to R=280 m on both sides, fades unchanged (plan.md 6.2).
  // COLLIDE-5: 3 m more where the check found a band a fraction of a metre short of R (valves, shafts, wrecks, dome).
  // ACT2-FINAL: the longest reach R rose from 280 to 316.7 m (SN-02); every collider band below reaches 320 m on both sides.
  range.add(entrance,207,989,54);
  range.add(food,191,933);
  range.add(horizon,-6000,704,58);
  range.add(valvesGroup,405,1467);
  range.add(shafts,398,1474);
  range.add(reflections,1160,1820);
  range.add(wrecks,898,2062);
  range.add(tunnelShell,929,2073);
  for(const group of [arenaGroup,deckShell,towerShell])range.add(group,1577,8000,54);
  const whaleGroup=batch('abyss-data-whale',whale);
  const sea=coolantSurface('breakwater-sea'),pool=coolantSurface('core-coolant-surface',true);
  sea.position.set(0,-.1,990);pool.position.set(0,-120.24,dome.z);group.add(sea,pool);
  const vapor=motes('dumpling-steam',26,0xffdf9f,1.45);
  const spray=motes('breakwater-wave-spray',96,0xaad4ff,1.31);
  const bubbles=motes('abyss-bubbles',96,0x72d7ff,.76,true);
  const sparks=motes('abyss-wreck-sparks',26,0xffbd64,.83);
  const activity=new T.InstancedMesh(new T.OctahedronGeometry(1),lighting.clone(),18);
  eyeClip(activity.material);activity.material.vertexColors=false;activity.count=0;activity.frustumCulled=false;
  activity.name='abyss-mission-emitters';
  const tint=new T.Color();activity.setColorAt(0,tint.setHex(ink.aqua));
  activity.instanceMatrix.setUsage(T.DynamicDrawUsage);activity.instanceColor.setUsage(T.DynamicDrawUsage);
  const bits=bitMesh();
  const deckFade=new Map();
  const flashMaterial=eyeClip(new T.MeshBasicMaterial({transparent:true,opacity:.29,depthWrite:false,
    blending:T.AdditiveBlending,toneMapped:false}),true);
  const flash=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),flashMaterial,4);
  flash.count=0;flash.frustumCulled=false;flash.name='abyss-rival-contact-flashes';
  const rayMaterial=eyeClip(new T.MeshBasicMaterial({transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,toneMapped:false}));
  const compileRay=rayMaterial.onBeforeCompile;
  rayMaterial.onBeforeCompile=(shader,renderer)=>{
    compileRay.call(rayMaterial,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace(/}\s*$/,
      'if(gl_FragCoord.w>.125)gl_FragColor.a*=.30*smoothstep(1.,6.,1./gl_FragCoord.w);\n}');
  };
  rayMaterial.customProgramCacheKey=()=> 'abyss-fired-traces';
  const traces=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,7,1,true),rayMaterial,52);
  traces.count=0;traces.frustumCulled=false;traces.name='abyss-fired-traces';
  const up=new T.Vector3(0,1,0),direction=new T.Vector3();
  const rotorMaterial=eyeClip(new T.MeshBasicMaterial({color:0x4a9ebd}));
  const rotor=new T.InstancedMesh(new T.BoxGeometry(.29,.66,3.8),rotorMaterial,18);
  rotor.count=0;rotor.frustumCulled=false;rotor.name='abyss-turbine-blades';
  group.add(vapor,spray,bubbles,sparks,activity,bits,flash,traces,rotor);
  let prepared,kit,closed=false;
  return {
    async prepare(renderer){
      prepared??=(async()=>{
        if(!stage.abyssKit)return;
        const document=await new GLTFLoader().loadAsync(kitUrl);
        if(closed)return;
        kit=prepareKit(document.scene,group,water);
        if(renderer)for(const material of kit.materials)
          for(const v of Object.values(material))if(v?.isTexture){await pace();renderer.initTexture(v);}
      })();
      await prepared;
    },
    update(run){
      if(!run.abyss)return;
      const a=run.actor,s=station(a.z),t=run.time,r=run.abyss;
      sky.position.set(a.x,a.y,a.z);
      water.value=T.MathUtils.smoothstep(s,620,750);
      sky.material.uniforms.depth.value=water.value;
      range.update(s);
      seal.visible=s<825&&!run.zones.has('abyss-safe');
      const foodNearby=s>260&&s<800;
      const glowCoverage=sceneryWeight(s,367,655,34);
      glow.material.uniforms.coverage.value=glowCoverage;glow.visible=glowCoverage>0;
      const seaCoverage=sceneryWeight(s,-6000,703,54),poolCoverage=sceneryWeight(s,1725,8000,54);
      sea.material.uniforms.coverage.value=seaCoverage;sea.visible=seaCoverage>0;
      pool.material.uniforms.coverage.value=poolCoverage;pool.visible=poolCoverage>0;
      sea.material.uniforms.clock.value=pool.material.uniforms.clock.value=t;
      if(kit)food.visible=tunnelShell.visible=deckShell.visible=towerShell.visible=false;
      const showWhale=r.whaleAt!=null&&s>1190&&s<1780;
      whaleGroup.visible=!kit&&showWhale;
      whaleGroup.position.set(100+Math.sin(t*.21)*8,-84+Math.cos(t*.28)*8,point(1450).z+Math.cos(t*.16)*47);
      whaleGroup.rotation.y=kit?Math.sin(t*.14)*.20:Math.PI/2+Math.sin(t*.14)*.20;
      vapor.visible=foodNearby; spray.visible=s<628;
      bubbles.visible=s>=607;
      const sparksCoverage=sceneryWeight(s,1050,1870,44);
      sparks.material.opacity=.24*sparksCoverage;sparks.visible=sparksCoverage>0;
      identity.rotation.set(run.view.pitch,-run.view.yaw,0,'YXZ');
      const put=(mesh,index,x,y,z,scale)=>{
        identity.position.set(x,y,z);identity.scale.setScalar(mesh.userData.size*scale);
        identity.updateMatrix();mesh.setMatrixAt(index,identity.matrix);
      };
      for(const [mesh,base] of [[vapor,{x:stall.x+(kit?2.15:2.5),y:stall.height+(kit?2.43:6.4),z:stall.z+(kit?.74:-3)}],
        [bubbles,{x:0,y:a.y-14,z:a.z-67}],[sparks,{x:27,y:a.y-1,z:a.z-48}]]){
        if(!mesh.visible)continue;
        const steam=mesh===vapor;
        for(let i=0;i<mesh.count;i++){
          const age=(t*(steam?.77:.55)+i*.213)%1,angle=i*2.399;
          const radius=steam?1.2+age*4:28;
          put(mesh,i,base.x+Math.sin(angle+age)*radius,base.y+age*(steam?11:55),
            base.z+Math.cos(angle)*radius+(steam?0:(i%9-4)*14),steam?.75+age*.78:.65+age*.5);
        }
        mesh.instanceMatrix.needsUpdate=true;
      }
      if(spray.visible){
        for(let i=0;i<spray.count;i++){
          const age=(t*.87+i*.371)%1,side=i%2?1:-1;
          const z=a.z+73-(i%24)*8-6*age;
          const crest=(.5+.5*Math.sin(z*.14-t*2.25))**4;
          put(spray,i,side*(50+Math.sin(i*2.39)*4+4*age),9+Math.sin(age*Math.PI)*19*crest,z,.7+crest*.55);
        }
        spray.instanceMatrix.needsUpdate=true;
      }
      let count=0;
      const lamp=(p,scale,hex)=>{
        identity.position.set(p.x,p.y,p.z);identity.scale.set(...scale);identity.rotation.set(0,t*.74,0);
        identity.updateMatrix();activity.setMatrixAt(count,identity.matrix);activity.setColorAt(count++,tint.setHex(hex));
      };
      if(s<620)for(let i=0;i<5;i++){
        const at=126+i*103;if(Math.abs(at-s)>290)continue;
        const p=point(at,i%2?45:-45);lamp({...p,y:p.height+7.1},[1.1,.70+Math.sin(t*3+i)*.24,1.1],i%2?ink.gold:ink.aqua);
      }
      if(s>=604&&s<1280)for(const [i,p] of valves.entries()){
        const occupied=run.zones.has(p.id);
        lamp({...p,y:p.height+7.5},[.8+Math.sin(t*6+i)*.23,2.6,.65],occupied?ink.gold:ink.aqua);
      }
      if(poolCoverage>0)for(let i=0;i<3;i++){
        const k=Math.sqrt(poolCoverage),width=(8+i*1.1)*k;
        lamp({x:0,y:-78+i*3,z:dome.z},[width,.64*k,width],ink.aqua);
      }
      const q=contact(run,qwenId),attack=q?.abyssAttack;
      bits.count=0;
      if(q&&!run.combatComplete&&(attack?.bits||q.hp>0&&q.bossPhase===2)){
        const poses=attack?.bits??(r.bitLayout?.until>t?r.bitLayout.poses:bitPositions(q,t,14));
        for(const [i,p] of poses.entries()){
          identity.position.set(p.x,p.y,p.z);identity.rotation.set(.28,t*.86+i*.51,.12);
          identity.scale.set(1.07,.78,1.44);identity.updateMatrix();
          bits.setMatrixAt(i,identity.matrix);
        }
        bits.count=poses.length;bits.instanceMatrix.needsUpdate=true;
      }
      activity.count=count;activity.instanceMatrix.needsUpdate=true;activity.instanceColor.needsUpdate=true;
      flash.count=traces.count=0;
      const trace=(from,to,hex,width)=>{
        direction.set(to.x-from.x,to.y-from.y,to.z-from.z);
        const length=direction.length();
        if(length<.02||traces.count>=traces.instanceMatrix.count)return;
        identity.position.set((from.x+to.x)/2,(from.y+to.y)/2,(from.z+to.z)/2);
        identity.scale.set(width,length,width);
        identity.quaternion.setFromUnitVectors(up,direction.multiplyScalar(1/length));
        identity.updateMatrix();traces.setMatrixAt(traces.count,identity.matrix);
        traces.setColorAt(traces.count++,tint.setHex(hex));
      };
      for(const id of [deepId,qwenId]){
        const f=contact(run,id)?.rivalFlash;
        if(f&&t-f.at<.095){
          direction.set(a.x-f.pos.x,a.y+a.center-f.pos.y,a.z-f.pos.z).normalize();
          const x=f.pos.x+direction.x*2.6,y=f.pos.y+direction.y*2.6,z=f.pos.z+direction.z*2.6;
          const size=1.48+(t-f.at)*17;
          for(const [scale,hex] of [[size,f.side],[size*.55,0xffeacb]]){
            identity.position.set(x,y,z);identity.scale.setScalar(scale);identity.rotation.set(0,0,0);
            identity.updateMatrix();flash.setMatrixAt(flash.count,identity.matrix);
            flash.setColorAt(flash.count++,tint.setHex(hex));
          }
          if(f.start)trace(f.start,{x,y,z},f.side,.23);
        }
      }
      for(const f of r.bitTraces??[])if(f&&t-f.at<.095)trace(f.start,f.end,ink.orange,.19);
      for(const p of run.projectiles){
        if(!p.ink||Math.hypot(p.x-a.x,p.z-a.z)>175)continue;
        const missile=p.style==='missile',back=Math.min(p.age,(missile?6:10)/p.speed);
        trace({x:p.x-p.vx*back,y:p.y-p.vy*back,z:p.z-p.vz*back},p,p.ink,missile?.25:.17);
      }
      if(flash.count){flash.instanceMatrix.needsUpdate=true;flash.instanceColor.needsUpdate=true;}
      if(traces.count){traces.instanceMatrix.needsUpdate=true;traces.instanceColor.needsUpdate=true;}
      rotor.count=0;
      if(shafts.visible){
        for(const [i,p] of valves.entries())for(let blade=0;blade<6;blade++){
          const side=i%2?-1:1,angle=blade*Math.PI/3+t*(i%2?-.86:1.2);
          identity.position.set(side*20.35,p.height+22+Math.cos(angle)*2.2,p.z+Math.sin(angle)*2.2);
          identity.scale.setScalar(1);identity.rotation.set(Math.PI/2-angle,0,0);
          identity.updateMatrix();rotor.setMatrixAt(rotor.count++,identity.matrix);
        }
        rotor.instanceMatrix.needsUpdate=true;
      }
      const deep=contact(run,deepId);
      deckFade.clear();
      if(run.abyssViewYaw!=null&&r.diveAt!=null&&r.left==null){
        const age=t-r.diveAt,eye=center(a),body=center(deep);
        const reveal=Math.max(1-T.MathUtils.smoothstep(age,0,.14),T.MathUtils.smoothstep(age,1,1.6));
        if(reveal<1)for(const deck of deckVolumes){
          if(boxEntry(eye,body,deck,deep.radius*.42)<1)deckFade.set(deck.platform,reveal);
        }
      }
      kit?.update(a,whaleGroup,deckFade,showWhale);
    },
    dispose(){
      closed=true;group.removeFromParent();
      const geometry=new Set(),materials=new Set();
      group.traverse(o=>{
        if(o.geometry)geometry.add(o.geometry);
        for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)materials.add(m);
        if(o.isInstancedMesh)o.dispose();
      });
      for(const g of geometry)g.dispose();
      for(const m of materials)m.dispose();
    },
  };
}
