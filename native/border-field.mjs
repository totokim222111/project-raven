import * as T from 'three';
import {pace} from '../render/frame-budget.mjs';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {fieldLight} from '../render/environment-light.mjs';
import {sceneryUrl} from './field-landmarks.mjs';
import {loadFieldFloor} from './field-floor.mjs';
import {loadDecals} from './field-decals.mjs';
import {approachDetail,lodWeight,opaqueDetail,sceneryRange} from './scenery-lod.mjs';
import {projectedBounds} from './relay-holograms.mjs';
import {borderLandmarks} from './landmark-placements.mjs';
import {loadIncinerator} from './incinerator.mjs';
import {borderSignals} from './border-signals.mjs';
import {bannerPowered,beamX,borderRules,shieldActive} from './stage06.mjs';
import {bannerHeight,bannerStations,bannerTerminal,bannerWidth,borderCover,borderHeight,borderPoint,borderServiceGroups,closedGate,
  collapseStations,collapseWarning,exitHalfWidth,exitLine,ground,incineratorMotion,incineratorRidge,observation,observationCover,plaza,
  rearGate,ridgeHeight,roadWidth,runwayEnd,runwayPitch,runwayStart,station,towerSites} from './border-layout.mjs';

const loader=new GLTFLoader(),smoke=0x28221a,hot=0xff9b24,blue=0x3b82f6,green=0x10b981;
const tmp=new T.Vector3(),temp=new T.Object3D();
const bootVec=new T.Vector3(),endVec=new T.Vector3();
const nearRange={'customs-arch-gate':110,'observation-pod':108,'sovereign-server-core':102,
  'border-watchtower':80,'border-wall-segment':88,'wall-pylon':92,'checkpoint-booth':40,'runway-segment':95};
const unitBox=new T.BoxGeometry(1,1,1);
const grey=0x46576b;

function frieze(clock,heat,skyTint){
  const m=new T.ShaderMaterial({
    side:T.BackSide,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{clock,heat,skyTint},
    vertexShader:`
      varying vec3 ray;
      void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);p.z=p.w*.99998;gl_Position=p;}`,
    fragmentShader:`
      uniform float clock,heat;
      uniform vec3 skyTint;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        vec3 sun=normalize(vec3(-.48,.36,.80));
        float sunRay=max(0.,dot(d,sun));
        float cloud=.5+.5*sin(d.y*22.+1.8*sin(d.x*6.+d.z*3.));
        cloud*=.62+.38*sin(d.z*13.-d.x*3.+d.y*31.);
        float greyHaze=smoothstep(-.08,.73,d.y);
        vec3 cold=mix(vec3(.55,.64,.71),vec3(.21,.315,.49),greyHaze)*(.87+.19*cloud);
        cold+=vec3(.97,.88,.72)*(.13*pow(sunRay,9.)+.27*smoothstep(.996,.9995,sunRay));
        float gap=d.y-.42+.15*sin(d.x*6.+d.z*3.)+.074*sin(d.x*21.-d.z*9.);
        float fire=exp(-abs(gap)*10.)*(.60+.27*cos(d.x*16.+d.z*11.));
        float soot=smoothstep(.29,.69,cloud+.17*sin(d.x*9.+d.z*11.+d.y*53.-clock*.19));
        vec3 burn=mix(vec3(.29,.13,.035),skyTint,fire+.33*(1.-greyHaze));
        burn=mix(burn,vec3(.038,.027,.017),soot*.83);
        gl_FragColor=vec4(mix(cold,burn,heat),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),m);
  mesh.name='border-winter-sky';mesh.renderOrder=-16;mesh.frustumCulled=false;
  return mesh;
}
function terrain(){
  const points=[],index=[];
  const edge=(s,x)=>[x,ground(x,borderPoint(s).z),borderPoint(s).z];
  function strip(start,end,lanes){
    for(let s=start;s<end;s+=10){
      const q=Math.min(end,s+10);
      for(let i=1;i<lanes(s).length;i++){
        const l=lanes(s),r=lanes(q),n=points.length/3;
        points.push(...edge(s,l[i-1]),...edge(s,l[i]),...edge(q,r[i]),...edge(q,r[i-1]));
        index.push(n,n+1,n+2,n,n+2,n+3);
      }
    }
  }
  strip(-150,runwayStart,s=>{
    const w=roadWidth(s);return [-310,-149,-w,-27,0,27,w,149,310];
  });
  strip(runwayEnd,2430,()=>[-51,-28,0,28,51]);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setIndex(index);
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color:grey}));
  mesh.name='border-concrete-and-shelter';
  return mesh;
}
function mountains(){
  const pos=[],rgb=[],ink=new T.Color();
  for(let ring=0;ring<2;ring++){
    const radius=ring?2500:1450,count=132;
    const ridge=i=>49+ring*75+97*Math.abs(Math.sin(i*.405+ring))+120*Math.pow(Math.abs(Math.cos(i*.585)),5)
      +19*Math.sin(i*2.63+ring)+12*Math.cos(i*1.73);
    for(let i=0;i<count;i++){
      const point=(j,y,add=0)=>{
        const angle=j*Math.PI*2/count;
        return [(radius+add)*Math.cos(angle),y,(radius+add)*Math.sin(angle)];
      };
      const a=point(i,ridge(i),80),b=point(i+1,ridge(i+1),80),
        c=point(i,-130),d=point(i+1,-130),m=point(i+.44,(ridge(i)+ridge(i+1))*.28,15);
      const tri=(v,w,q,color)=>{pos.push(...v,...w,...q);for(let j=0;j<3;j++)rgb.push(...ink.setHex(color).toArray());};
      tri(a,m,b,ring?0xc9d2df:0xa6b5c8);
      tri(a,c,m,ring?0x9bafc3:0x8293aa);
      tri(m,d,b,ring?0xaebed1:0x91a3bc);
      tri(c,d,m,ring?0x8b9cb0:0x76889f);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  return new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
}
function ravine(){
  const positions=[],colors=[],tint=new T.Color();
  const sample=(s,side)=>{
    const p=borderPoint(s),ridge=46+9*Math.sin(s*.026)+4*Math.cos(s*.074);
    return [[side*(ridge-4),-124,p.z],[side*ridge,p.height-28+6*Math.sin(s*.041),p.z],
      [side*(ridge+11),p.height+10+9*Math.cos(s*.033),p.z]];
  };
  for(let s=runwayStart;s<2470;s+=20)for(const sign of [-1,1]){
    const near=sample(s,sign),far=sample(s+20,sign);
    for(let ledge=0;ledge<2;ledge++){
      const corners=[near[ledge],far[ledge],far[ledge+1],near[ledge+1]];
      const shade=(ledge?0x48576d:0x202934)+(Math.floor(s/20)%5)*0x030303;
      for(const i of [0,1,2,0,2,3]){
        positions.push(...corners[i]);
        colors.push(...tint.setHex(shade).multiplyScalar(i<2?.75:1).toArray());
      }
    }
    if(sign<0){
      const inner=s=>[incineratorRidge.inner,ridgeHeight(s),borderPoint(s).z];
      const outer=s=>[incineratorRidge.outer,ridgeHeight(s),borderPoint(s).z];
      for(const [j,corners] of [[near[2],far[2],inner(s+20),inner(s)],[inner(s),inner(s+20),outer(s+20),outer(s)]].entries()){
        for(const i of [0,1,2,0,2,3]){
          positions.push(...corners[i]);colors.push(...tint.setHex(j?0x636d79:0x48576d).multiplyScalar(.92+(Math.floor(s/20)%4)*.044).toArray());
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const dustAtlas={value:null},crackUV={value:new T.Vector4()};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{dustAtlas,crackUV});
    shader.vertexShader='varying vec3 rock;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nrock=position;');
    shader.fragmentShader='varying vec3 rock;uniform sampler2D dustAtlas;uniform vec4 crackUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float seam=rock.y*.56+rock.z*.21+sin(rock.z*.112)*1.4+sin(rock.x*1.3+rock.y*.39)*.25;
      float bedding=smoothstep(.62,.98,abs(sin(seam)));
      float grit=sin(dot(rock,vec3(2.11,9.1,3.7)))*sin(dot(rock,vec3(4.6,4.3,1.24)));
      float soot=smoothstep(.46,.91,.5+.34*sin(rock.z*.084+rock.x*.22)+.18*sin(seam*.55));
      diffuseColor.rgb*=.92+.12*grit-(.24*bedding+.36*soot);
      vec2 stoneUV=vec2(fract(rock.z/68.),(rock.y+47.)/40.+.31*sin(floor(rock.z/68.)*1.82));
      vec4 deposit=texture2D(dustAtlas,crackUV.xy+clamp(stoneUV,0.,1.)*crackUV.zw);
      float fissure=deposit.a*smoothstep(.07,.25,stoneUV.y)*(1.-smoothstep(.80,.96,stoneUV.y));
      diffuseColor.rgb=diffuseColor.rgb*(1.-fissure*.55)+vec3(.42,.042,.007)*fissure*deposit.g;
    `);
  };
  const mesh=new T.Mesh(geo,material);
  mesh.userData.attachAtlas=decals=>{
    const rect=decals.tiles.get('crack-burn'),a=decals.atlasSize;
    crackUV.value.set((rect.x+.5)/a,1-(rect.y+rect.h-.5)/a,(rect.w-1)/a,(rect.h-1)/a);
    dustAtlas.value=decals.atlas;
  };
  return mesh;
}
function crateBatches(root){
  const surfaces=new T.MeshStandardMaterial({roughness:.88}),glow=new T.MeshBasicMaterial({toneMapped:false});
  const range=sceneryRange(),meshes=[];
  for(let edge=0;edge<24;edge+=3){
    const parts=[],emits=[];
    const add=(s,x,lift,w,h,d,c,lamp=false)=>{
      const p=borderPoint(s,x,lift);
      (lamp?emits:parts).push([p.x,p.height,p.z,w,h,d,c]);
    };
    for(const {s,x,zone,side} of borderServiceGroups){
      if(s<edge*100||s>=(edge+3)*100)continue;
      if(zone==='D'){
        add(s,x,-9,5,25,7,0x252e3e);
        add(s,x,3.2,12,1.2,14,0x454355);
        add(s,x,5.4,6.7,3.5,7.5,0x575169);
        add(s-4,x,5.6,6.3,.48,.37,0xff513a,true);
        add(s+4,x+side*4.2,7.7,1.2,8.3,1.2,0x43485b);
        add(s+4,x+side*4.2,12,2.8,1.5,2.4,0xff6935,true);
        continue;
      }
      const accent=zone==='A'?(side<0?0x145bea:0x399cc0):zone==='B'?0x159ca6:side<0?0x254f8c:0x14684f;
      add(s,x,.62,7.5,1.22,9.4,0x202a3a);
      add(s+2,x,1.8,4.8,2.3,5.6,zone==='B'?0xa1b5c9:0x3c4d64);
      add(s-4,x,1.7,5.6,2.5,3.45,accent);
      for(const xOff of [-2.7,0,2.7])add(s-4,x+xOff,1.66,.29,2.72,3.58,0x596d80);
      add(s-6,x,2.4,5.0,.41,.29,accent,true);
      add(s+18,x*.84,.93,6.4,1.82,3.5,0x252f3f);
      add(s+18,x*.84,1.68,5.8,.28,2.85,accent);
      for(const xOff of [-2,2])add(s+2,x+xOff,2.9,1.3,.31,1.2,accent,true);
    }
    for(const [i,b] of observationCover.entries()){
      const s=station(b.z),x=b.x,h=b.h-b.bottom;
      if(s<edge*100||s>=(edge+3)*100)continue;
      add(s,x,.28,b.w+.8,1,b.d+1.2,0x253b47);
      add(s,x,h*.44,b.w,h*.92,b.d, i%2?0x7c9ba9:0x3c596c);
      for(const side of [-1,1])add(s,x+side*b.w*.45,h*.5,.62,h,b.d+.36,0x546d7b);
      for(const side of [-1,1]){
        add(s+side*(b.d*.5+.14),x,h*.62,b.w*.67,h*.27,.19,0x2394aa,true);
        add(s,x+side*(b.w*.5+.14),h*.62,.19,h*.21,b.d*.63,0x277f9b,true);
      }
      if(i%3===1){
        for(const side of [-1,1]){
          add(s,x+side*b.w*.25,h*.87,b.w*.37,h*.25,b.d*.86,0x607787);
          add(s+b.d*.45,x+side*b.w*.25,h*.94,b.w*.27,.2,.35,0x52dbd9,true);
        }
      }else{
        add(s+b.d*.39,x,h*.56,b.w*.82,h*.58,b.d*.31,0x203b4b);
        add(s-b.d*.51,x,h*.69,b.w*.83,.13,.26,0x5bbecf,true);
        add(s,x,h*.89,b.w*.72,.31,b.d*.75,0x819aa5);
      }
      add(s-5,x*.55,.4,2,.8,2.8,0x3e5264);
    }
    const s=(edge+1.5)*100;
    const make=(rows,mat,part)=>{
      const mesh=new T.InstancedMesh(unitBox.clone(),mat,rows.length),ink=new T.Color();
      rows.forEach(([x,y,z,w,h,d,color],i)=>{
        temp.position.set(x,y,z);temp.rotation.set(0,0,0);temp.scale.set(w,h,d);temp.updateMatrix();
        mesh.setMatrixAt(i,temp.matrix);mesh.setColorAt(i,ink.setHex(color));
      });
      mesh.name='border-service-'+s+'-'+part;
      mesh.computeBoundingSphere();
      root.add(mesh);meshes.push(mesh);range.add(mesh,s-540,s+540,44);
    };
    make(parts,surfaces,'shell');make(emits,glow,'lights');
  }
  return {update:range.update,
    dispose(){
      range.dispose();
      surfaces.dispose();glow.dispose();
      for(const mesh of meshes){mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();}
    }};
}
function courtyardWalls(){
  const walls=borderCover.filter(box=>box.id.startsWith('plaza-edge-'));
  const material=new T.MeshStandardMaterial({roughness:.87});
  const mesh=new T.InstancedMesh(unitBox,material,walls.length*16),color=new T.Color();
  const lamps=new T.InstancedMesh(unitBox,new T.MeshBasicMaterial({toneMapped:false}),walls.length*5);
  let index=0;
  const part=(x,y,z,w,h,d,shade)=>{
    temp.position.set(x,y,z);temp.rotation.set(0,0,0);temp.scale.set(w,h,d);temp.updateMatrix();
    mesh.setMatrixAt(index,temp.matrix);mesh.setColorAt(index++,color.setHex(shade));
  };
  for(const [wall,b] of walls.entries()){
    const side=Math.sign(b.x),accent=side<0?blue:green;
    part(b.x,(b.h+b.bottom)/2,b.z,b.w,b.h-b.bottom,b.d,0x47566a);
    part(b.x-side*5.8,b.h-5,b.z,2.0,2.7,b.d,accent);
    part(b.x-side*6.8,b.bottom+2.5,b.z,1.2,1.1,b.d,0x283848);
    for(let i=-2;i<=2;i++){
      const z=b.z+i*14.5;
      part(b.x-side*6.55,b.bottom+21.5,z,2.4,39,1.7,i%2?0x657990:0x3e4b60);
      part(b.x-side*6.07,b.bottom+17,z+6,1.05,22,9.6,i%2?0x354356:0x526578);
      temp.position.set(b.x-side*7,b.h-8,z+5.7);
      temp.scale.set(.55,.52,9.7);temp.updateMatrix();
      const lamp=5*wall+i+2;
      lamps.setMatrixAt(lamp,temp.matrix);lamps.setColorAt(lamp,color.setHex(accent));
    }
    for(const height of [9,28,32])part(b.x-side*6.55,b.bottom+height,b.z,1.35,.65,b.d,0x314252);
  }
  mesh.name='sovereign-courtyard-ribs';lamps.name='sovereign-courtyard-lamps';// COLLIDE-4: names for the collider families
  return [mesh,lamps];
}
function stripeGeometry(){
  const p=[],colors=[],tint=new T.Color();
  const lane=(a,b,x,w,ink)=>{
    const q=borderPoint(a),r=borderPoint(b);
    const corners=[[x-w/2,q.height+.065,q.z],[x+w/2,q.height+.065,q.z],
      [x+w/2,r.height+.065,r.z],[x-w/2,r.height+.065,r.z]];
    for(const i of [0,1,2,0,2,3]){
      p.push(...corners[i]);colors.push(...tint.setHex(ink).toArray());
    }
  };
  for(let s=-80;s<runwayStart;s+=12){
    lane(s,s+11,-28,.74,0x276cd3);lane(s,s+11,28,.76,0x328aa9);
    if(s<620)for(const x of [-18,-9,0,9,18])lane(s,s+6,x,.18,0xbbc7c9);
    if(s>=plaza.entrance&&s<plaza.exit)for(const side of [-1,1])lane(s,s+10,side*(roadWidth(s)-4),1.1,side<0?0x295eb4:0x0d8760);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}));
}
function finishGate(){
  const mesh=new T.InstancedMesh(unitBox,new T.MeshBasicMaterial({toneMapped:false}),23);
  const {height:y,z}=borderPoint(exitLine);
  const color=new T.Color();
  let n=0;
  const part=(x,lift,w,h,d,ink,offset=0)=>{
    temp.position.set(x,y+lift,z+offset);temp.rotation.set(0,0,0);temp.scale.set(w,h,d);temp.updateMatrix();
    mesh.setMatrixAt(n,temp.matrix);mesh.setColorAt(n++,color.setHex(ink));
  };
  for(const side of [-1,1]){
    const x=side*(exitHalfWidth-3.8);
    part(x,6,3.2,12,3.8,0x234f5b);part(x,7.45,1.85,9.5,4.1,0x55f0e8);
    part(x-side*4,11.55,9.8,1.55,3.8,0xd7fffc);
  }
  for(let i=0;i<16;i++)part((i-7.5)*5.8,.08,5.4,.14,2.5,i%2?0xadfffa:0x1eb3b2);
  part(0,.05,94,.08,4.8,0x234f5b);
  mesh.name='border-finish-gate';return mesh;
}
function hexPanel(width,height,tint,clock,cap){
  const material=new T.ShaderMaterial({uniforms:{clock,cap,ink:{value:new T.Color(tint)},aspect:{value:width/height}},
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,forceSinglePass:true,
    vertexShader:`varying vec2 p;varying vec4 clip;void main(){p=uv;clip=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clip;}`,
    fragmentShader:`
      uniform float clock,cap,aspect;
      uniform vec3 ink;
      varying vec2 p;varying vec4 clip;
      void main(){
        vec2 q=p-.5;
        vec2 ndc=clip.xy/clip.w;
        float hud=(1.-smoothstep(.64,.84,abs(ndc.x)))*(1.-smoothstep(.57,.74,ndc.y))*
          smoothstep(-.81,-.59,ndc.y);
        float edge=min(.50-max(abs(q.x),abs(q.y)),.87-abs(q.x)-abs(q.y));
        vec2 h=p*vec2(aspect,1.)*7.;
        vec2 grid=vec2(1.,1.73205);
        vec2 a=mod(h,grid)-grid*.5,b=mod(h-grid*.5,grid)-grid*.5;
        vec2 cell=abs(dot(a,a)<dot(b,b)?a:b);
        float hex=max(cell.x,dot(cell,vec2(.5,.866)));
        float lines=smoothstep(.45,.49,hex);
        vec2 button=vec2(abs(abs(q.x)-.16),abs(q.y+.21));
        float buttons=(1.-smoothstep(.065,.085,button.x))*(1.-smoothstep(.04,.065,button.y));
        float scan=1.-smoothstep(.002,.075,abs(p.y-fract(clock*.29)));
        float rim=1.-smoothstep(.014,.047,edge);
        float alpha=smoothstep(0.,.014,edge)*min(1.,rim*.84+hud*min(cap,.08+lines*.12+scan*.24+buttons*.25));
        if(alpha<.01)discard;
        gl_FragColor=vec4(ink*(.7+rim*.78+scan*.55),alpha);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(new T.PlaneGeometry(width,height),material);
}

function loadKits(root,scenes){
  const rigs=[],materials=new Set(),textures=new Set(),geometries=new Set();
  const scannerLamps=new Set();
  for(const scene of scenes)scene.traverse(mesh=>{
    const m=mesh.material;
    if(!m||scannerLamps.has(m)||!['customs-arch-gate-lamps','checkpoint-booth-lamps'].includes(m.name))return;
    scannerLamps.add(m);
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <map_fragment>',`#include <map_fragment>
          float scanner=smoothstep(.08,.46,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.r*vec3(.10,.58,1.),scanner);`)
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          totalEmissiveRadiance=mix(totalEmissiveRadiance,totalEmissiveRadiance.r*vec3(.11,.62,1.),scanner);`);
    };
  });
  const clip=new T.Matrix4(),frusta=[new T.Frustum(),new T.Frustum()];
  const find=name=>scenes.map(s=>s.getObjectByName(name)).find(Boolean);
  const group=new T.Group();
  group.name='border-architecture';root.add(group);
  for(const [key,placements] of Object.entries(borderLandmarks)){
    const name=key.split('__')[1],reach=nearRange[name];
    const distant=name==='border-wall-segment'||name==='wall-pylon',templates=[0,1].map(level=>find(name+'-lod'+level));
    if(templates.some(t=>!t))throw new Error('Border GLB missing '+name);
    const runway=name==='runway-segment',booth=name==='checkpoint-booth';
    if(distant||runway||booth){
      const batches=templates.map(template=>{
        template.updateWorldMatrix(true,true);
        const meshes=[];
        template.traverse(m=>{
          if(!m.isMesh)return;
          const mesh=new T.InstancedMesh(m.geometry,m.material,placements.length);
          mesh.name=m.name;
          mesh.frustumCulled=false;mesh.count=0;
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
          const piece=Number(m.name.match(/chunk-(\d+)/)?.[1]??0)-1;
          group.add(mesh);meshes.push({mesh,local:m.matrixWorld.clone(),position:m.position.clone(),piece,arm:m.name.includes('-barrier-arm-')});
        });
        return meshes;
      });
      const matrix=new T.Matrix4(),pieceMatrix=new T.Matrix4(),piecePose=new T.Object3D();
      const states=placements.map(row=>{
        const point=new T.Vector3().fromArray(row.position),pose=new T.Object3D();
        pose.position.copy(point);pose.rotation.set(row.pitch??0,row.yaw,0,'YXZ');
        if(row.pitch)pose.translateY(14*(1-Math.cos(row.pitch)));
        pose.updateMatrix();
        return {point,matrix:pose.matrix.clone(),level:1,visible:true,id:row.index,s:row.s,
          bounds:new T.Sphere(point.clone().add(new T.Vector3(0,booth?3:runway?9:26,0)),booth?10:runway?29:36)};
      });
      let previous='';
      rigs.push({update(run,eyes){
        const a=run.actor,t=run.flightTime??run.time;
        // The continuous walls cover both sides of the crossing in stereo.
        // Their textured silhouette tier avoids a full-detail swap at each span.
        const stereoWall=eyes.length>1&&name==='border-wall-segment';
        for(const state of states){
          const range=Math.hypot(state.point.x-a.x,state.point.z-a.z,state.point.y+24-a.y);
          state.level=!stereoWall&&range<reach+(state.level===0?18:0)?0:1;
          state.visible=(distant||range<810)&&(!eyes.length||eyes.some((_,i)=>frusta[i].intersectsSphere(state.bounds)));
        }
        const stamp=states.map(s=>s.visible?s.level:'-').join('');
        if(stamp===previous&&(!runway||!run.escape)&&!booth)return;
        previous=stamp;
        batches.forEach((meshes,level)=>{
          const visible=states.filter(s=>s.visible&&s.level===level);
          for(const {mesh,local,position,piece,arm} of meshes){
            let count=0;
            for(const entry of visible){
              const fallAt=piece>=0?run.escape?.chunks[entry.id]?.[piece]:null;
              const age=t-(fallAt??Infinity);
              if(age>=2.6)continue;
              if(fallAt!=null&&age>=-collapseWarning){
                const fall=Math.max(0,age),shake=age<0?.46*Math.sin(t*38+piece):0;
                piecePose.position.copy(position);piecePose.position.y+=shake-15.8*fall**2;
                piecePose.rotation.set(.56*fall,0,(piece%2?1:-1)*(.31*fall+shake*.19));
                piecePose.updateMatrix();pieceMatrix.copy(piecePose.matrix);
              }else if(arm){
                piecePose.position.copy(position);
                piecePose.rotation.set(0,0,run.zones.has('border-terminal-bonus')?1.38:.43+.11*Math.sin(t*1.4+entry.s));
                piecePose.updateMatrix();pieceMatrix.copy(piecePose.matrix);
              }else pieceMatrix.copy(local);
              mesh.setMatrixAt(count++,matrix.multiplyMatrices(entry.matrix,pieceMatrix));
            }
            mesh.count=count;mesh.instanceMatrix.needsUpdate=count>0;
          }
        });
      },dispose(){for(const batch of batches)for(const {mesh} of batch)mesh.dispose();}});
      continue;
    }
    for(const row of placements){
      const rig=new T.Group(),levels=templates.map(template=>template.clone(true));
      rig.name=name;rig.position.fromArray(row.position);rig.rotation.set(row.pitch??0,row.yaw,0,'YXZ');
      if(row.pitch)rig.translateY(14*(1-Math.cos(row.pitch)));
      rig.add(...levels);group.add(rig);
      const detail=opaqueDetail(levels,materials,'vBorderPoint');
      levels.forEach((level,i)=>{
        const compiled=new Set();
        level.traverse(mesh=>{
          if(i!==0||!mesh.isMesh||compiled.has(mesh.material))return;
          const m=mesh.material;
          compiled.add(m);
          const compile=m.onBeforeCompile;
          m.onBeforeCompile=(shader,renderer)=>{
            // The progressive-detail mask stays in world space for both eyes.
            shader.vertexShader='varying vec3 vBorderPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
              '#include <begin_vertex>\nvBorderPoint=(modelMatrix*vec4(position,1.)).xyz;');
            shader.fragmentShader='varying vec3 vBorderPoint;\n'+shader.fragmentShader;
            compile.call(m,shader,renderer);
          };
        });
      });
      let weight=0,lastTime=0;
      rigs.push({update(run){
        const a=run.actor,t=run.flightTime??run.time;
        const range=tmp.set(rig.position.x-a.x,rig.position.y+6-a.y,rig.position.z-a.z).length();
        rig.visible=range<890;
        weight=approachDetail(weight,lodWeight(range,reach,32),Math.max(0,t-lastTime));
        lastTime=t;detail.set(weight);
      }});
    }
  }
  for(const scene of scenes)scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const m=mesh.material;materials.add(m);geometries.add(mesh.geometry);
    for(const value of Object.values(m))if(value?.isTexture)textures.add(value);
  });
  return {update(run,eyes){
    for(const [i,eye] of eyes.entries()){
      clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
      frusta[i].setFromProjectionMatrix(clip,eye.coordinateSystem,eye.reversedDepth);
    }
    rigs.forEach(r=>r.update(run,eyes));
  },async prepare(r){for(const t of textures){await pace();r?.initTexture(t);}},dispose(){
    group.removeFromParent();
    rigs.forEach(r=>r.dispose?.());textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());
  }};
}

function burnMarks(decals,root){
  const geo=atlasPlane(decals,'crack-burn',27,12);
  const m=new T.MeshBasicMaterial({map:decals.atlas,transparent:true,depthWrite:false,toneMapped:false});
  const mesh=new T.InstancedMesh(geo,m,12);mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=2;root.add(mesh);
  let old=[];
  return {update(rows){
    if(rows===old&&mesh.count===rows.length)return;
    old=rows;
    mesh.count=rows.length;
    for(const [i,{s,x}] of rows.entries()){
      const p=borderPoint(s,x);
      temp.position.set(x,p.height+.15,p.z);temp.rotation.set(-Math.PI/2,0,0);
      temp.scale.set(.48,1.5,1);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);
    }
    mesh.instanceMatrix.needsUpdate=mesh.count>0;
  },dispose(){mesh.dispose();geo.dispose();m.dispose();}};
}
function particles(root,clock,heat){
  const pos=[];
  for(let i=0;i<384;i++)pos.push((i*.6180339)%1,(i*.35719)%1,(i*.85379)%1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{clock,heat,eye:{value:new T.Vector3()},stack:{value:Array.from({length:4},()=>new T.Vector3())},engineOn:{value:0}},
    vertexShader:`
      uniform float clock,heat,engineOn;uniform vec3 eye,stack[4];
      varying float fade,ash,coal;
      void main(){
        vec3 seed=position;
        vec3 p=eye+vec3(fract(seed.x+clock*.017)*146.-73.,fract(seed.y-clock*.049)*49.-20.,fract(seed.z+clock*.010)*162.-81.);
        float age=fract(seed.x+clock*(.15+seed.z*.11));
        ash=engineOn*step(.60,seed.y);coal=step(.86,seed.y);
        if(ash>.5){
          vec3 origin=stack[gl_VertexID % 4];
          p=origin+vec3(age*(seed.z-.37)*56.,age*(31.+seed.y*30.),age*47.*(seed.z-.20));
        }
        vec4 v=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        fade=ash>.5?smoothstep(0.,.12,age)*(1.-smoothstep(.58,1.,age)):.62*smoothstep(3.,14.,-v.z);
        gl_PointSize=ash>.5?clamp((coal>.5?4.:63.+134.*age)*33./max(9.,-v.z),2.,coal>.5?8.:85.):1.8;
      }`,
    fragmentShader:`
      uniform float heat;varying float fade,ash,coal;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float lobes=1.+.10*cos(p.x*16.+p.y*8.)+.12*sin(p.y*22.);
        float radius=length(p)*mix(1.,lobes,ash*(1.-coal));
        float f=(1.-smoothstep(.12,.5,radius))*fade;
        vec3 ink=mix(vec3(.76,.87,.92),vec3(1.,.12,.022),heat);
        if(ash>.5)ink=mix(vec3(.027,.018,.023),vec3(1.,.092,.012),coal);
        gl_FragColor=vec4(ink,f*(ash>.5?(coal>.5?.84:.36):.56));
        #include <colorspace_fragment>
      }`,
  });
  const points=new T.Points(g,m);
  points.name='border-snow-smoke-embers';points.frustumCulled=false;
  root.add(points);
  return m.uniforms;
}
function blastDoors(root,clock){
  const armor=new T.MeshStandardMaterial({roughness:.83,metalness:.28});
  const safety=new T.MeshBasicMaterial({color:0xf39338,toneMapped:false});
  const panels=[closedGate,rearGate].map(location=>{
    const hatch=new T.Group(),span=80,wall=new T.InstancedMesh(unitBox,armor,25);
    const sign=new T.InstancedMesh(unitBox,safety,8),ink=new T.Color();
    const part=(batch,i,x,y,z,w,h,d,color)=>{
      temp.position.set(x,y,z);temp.rotation.set(0,0,0);temp.scale.set(w,h,d);temp.updateMatrix();
      batch.setMatrixAt(i,temp.matrix);
      if(color!=null)batch.setColorAt(i,ink.setHex(color));
    };
    part(wall,0,0,10.5,0,span,21,2.4,0x283343);
    for(let i=0;i<8;i++){
      const x=(i-3.5)*10;
      part(wall,1+i*3,x,12.5,0,9.45,12.4,3.2,i%2?0x55667c:0x3d5066);
      part(wall,2+i*3,x,4.1,0,9.45,3.8,3.05,0x44566a);
      part(wall,3+i*3,x,20.15,0,9.45,2.4,3.2,0x617289);
      part(sign,i,x,6.35,0,7.65,.26,3.38);
    }
    wall.name='border-blast-door';sign.name='border-blast-door-signs';// COLLIDE-4: collider family names
    hatch.add(wall,sign);
    const marker=hexPanel(span-4,17,0xff7e35,clock,{value:.49});
    marker.position.set(0,15,1.62);hatch.add(marker);
    hatch.position.set(0,location.drawnBottom??location.bottom,location.z);root.add(hatch);// COLLIDE-4: drawn height kept
    return {hatch,location};
  });
  return run=>{
    for(const {hatch,location} of panels){
      const wanted=run.stage.blocks.includes(location);
      hatch.visible=wanted;
    }
  };
}
function shield(root,clock){
  const group=new T.Group(),flash={value:0};
  const shape=new T.Shape();
  shape.moveTo(-6,-3.2);shape.lineTo(-4.8,-4.7);shape.lineTo(4.8,-4.7);shape.lineTo(6,-3.2);
  shape.lineTo(6,2.65);shape.lineTo(3.7,4.6);shape.lineTo(-3.7,4.6);shape.lineTo(-6,2.65);shape.closePath();
  const shieldPlate=new T.Mesh(new T.ShapeGeometry(shape),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    uniforms:{clock,flash},
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform float clock,flash;varying vec2 p;
      void main(){
        float x=abs(p.x),y=p.y;
        float d=min(min(6.-x,min(4.6-y,y+4.7)),min((9.25-x-y*1.18)*.7,(8.56-x+y*.8)*.77));
        float rim=1.-smoothstep(.12,.49,d);
        float inset=1.-smoothstep(.02,.07,abs(d-.82));
        float scan=exp(-abs(y-4.5+9.*fract(clock*.46))*1.7);
        gl_FragColor=vec4(mix(vec3(.02,.36,.18),vec3(.37,1.,.62),rim+inset*.24)+flash*.37,
          min(.95,.13+rim*.78+inset*.39+scan*.17+flash*.26));
        #include <colorspace_fragment>
      }`,
  }));
  shieldPlate.name='aegis-plate';
  const arc=Math.acos(borderRules.shield.frontCos),radius=12;
  const sector=new T.Mesh(new T.CircleGeometry(radius,32,Math.PI/2-arc,arc*2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,forceSinglePass:true,uniforms:{clock,arc:{value:arc}},
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform float clock,arc;varying vec2 p;
      void main(){
        float r=length(p),a=abs(atan(p.x,max(.001,p.y)));
        float rim=max(smoothstep(11.58,11.94,r),smoothstep(arc-.04,arc,a));
        float crests=(1.-smoothstep(.04,.16,abs(fract((p.y-abs(p.x)*.42)*.25-clock*.56)-.5)))*
          smoothstep(.1,2.2,r);
        gl_FragColor=vec4(vec3(.035,.79,.27)+rim*.18,.20+rim*.72+crests*.28);
        #include <colorspace_fragment>
      }`,
  }));
  sector.name='aegis-front-sector';sector.rotation.x=-Math.PI/2;
  group.add(sector,shieldPlate);root.add(group);
  return {group,sector,shieldPlate,flash};
}

function cookieCable(i,clock){
  const s=bannerStations[i],p=bannerTerminal(i),edge=Math.sign(p.x)*bannerWidth/2;
  const points=[p,borderPoint(p.s,edge),borderPoint(s,edge)];
  const positions=[],uvs=[];
  for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j],length=Math.hypot(b.x-a.x,b.z-a.z);
    const dx=(b.z-a.z)*.58/length,dz=(a.x-b.x)*.58/length;
    for(const [end,side] of [[0,-1],[0,1],[1,1],[0,-1],[1,1],[1,-1]]){
      const q=end?b:a;positions.push(q.x+dx*side,q.height+.19,q.z+dz*side);
      uvs.push((j-1+end)/2,side*.5+.5);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  const material=new T.ShaderMaterial({side:T.DoubleSide,toneMapped:false,uniforms:{clock,power:{value:1}},
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float clock,power;varying vec2 p;
      void main(){
        float rail=smoothstep(.25,.46,abs(p.y-.5));
        float pulse=pow(.5+.5*cos(6.283*(p.x*2.7-clock*.95)),9.);
        gl_FragColor=vec4(vec3(.025,.052,.08)+power*(1.-rail)*vec3(.12,.53,.94)*(.56+pulse*1.4),1.);
        #include <colorspace_fragment>
      }`,
  });
  const cable=new T.Mesh(geometry,material);
  cable.name='cookie-power-cable-'+(i+1);
  return cable;
}

function terminalBeacons(root,clock){
  const height=27;
  const material=new T.ShaderMaterial({
    uniforms:{clock},transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    vertexShader:`varying vec2 p;void main(){
      p=uv;vec3 origin=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      vec2 forward=cameraPosition.xz-origin.xz;
      vec2 right=normalize(vec2(forward.y,-forward.x)+vec2(.0001,0.));
      vec3 world=origin+vec3(right.x*position.x,position.y,right.y*position.x);
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader:`uniform float clock;varying vec2 p;void main(){
      float x=abs(p.x-.5),core=exp(-18.*x),halo=exp(-8.*x)*(1.-smoothstep(.28,.5,x));
      float pulse=pow(.5+.5*cos(27.*p.y-clock*6.),7.);
      gl_FragColor=vec4(.18+.55*core,.62+.37*core,1.,(halo*.29+core*(.49+pulse*.30))*(1.-smoothstep(.7,1.,p.y)));
      #include <colorspace_fragment>
    }`,
  });
  const beacons=new T.InstancedMesh(new T.PlaneGeometry(5.6,height).translate(0,height/2,0),material,bannerStations.length);
  beacons.name='cookie-terminal-beacons';beacons.frustumCulled=false;beacons.count=0;root.add(beacons);
  let previous=-1;
  return (run,visible)=>{
    const mask=visible?bannerStations.reduce((bits,_,i)=>bits|(Number(bannerPowered(run,i))<<i),0):0;
    if(mask===previous)return;
    previous=mask;
    beacons.count=0;
    for(const i of bannerStations.keys()){
      if(!(mask&(1<<i)))continue;
      const p=bannerTerminal(i);
      temp.matrix.makeTranslation(p.x,p.height,p.z);
      beacons.setMatrixAt(beacons.count++,temp.matrix);
    }
    if(beacons.count)beacons.instanceMatrix.needsUpdate=true;
  };
}

function sweepStrip(clock,predictive=false){
  const width=borderRules.escape.beamWidth*2;
  const mesh=new T.Mesh(new T.PlaneGeometry(predictive?width:30,predictive?borderRules.escape.beamDepth*2:width),new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,toneMapped:false,
    uniforms:{clock,fill:{value:0},side:{value:1},firing:{value:0},predictive:{value:Number(predictive)}},
    vertexShader:`uniform float fill,predictive;varying vec2 p;varying vec3 eye;void main(){
      p=uv;vec3 surface=position;
      surface.z+=predictive*uv.y*(.28+smoothstep(.56,1.,fill)*1.25);
      vec4 v=modelViewMatrix*vec4(surface,1.);eye=v.xyz;gl_Position=projectionMatrix*v;
    }`,
    fragmentShader:`
      uniform float clock,fill,side,firing,predictive;varying vec2 p;varying vec3 eye;
      void main(){
        if(predictive>.5){
          float edge=smoothstep(.38,.47,max(abs(p.x-.5),abs(p.y-.5)));
          float marks=smoothstep(.77,.9,fract(p.y*7.+abs(p.x-.5)*2.6-clock*1.9));
          float armed=smoothstep(.56,1.,fill),beat=.86+.14*sin(clock*20.);
          vec3 ink=mix(vec3(1.,.45,.09),vec3(1.,.94,.70),edge*.66+marks*.28);
          float a=min(.9,(.29+.43*armed+edge*.13+marks*.14)*beat+.06*firing);
          gl_FragColor=vec4(ink,mix(min(a,.19),a,smoothstep(8.,12.,length(eye))));
        }else{
        float travel=side>0.?1.-p.x:p.x,dist=abs(p.y-.5);
        float border=smoothstep(.36,.405,dist),core=1.-smoothstep(.09,.24,dist);
        float front=1.-smoothstep(fill-.026,fill+.026,travel);
        float chevron=1.-smoothstep(.06,.18,abs(fract(travel*5.5-dist*1.8-clock*1.35)-.5));
        float beat=.70+.30*sin(clock*17.);
        vec3 color=mix(vec3(1.,.71,.16)+core*vec3(.26,.31,.82),vec3(1.,.008,.025),border);
        float alpha=beat*mix(.20+border*.57,.65+chevron*.32,front);
        if(firing>.5)alpha=max(alpha,.58+border*.16);
        alpha=mix(min(alpha,.16),alpha,smoothstep(8.,12.,length(eye)));
        gl_FragColor=vec4(color,alpha);
        }
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name='incineration-sweep-warning';mesh.visible=false;
  return mesh;
}

function additiveBeam(){
  const group=new T.Group();
  for(const [size,color,opacity,falloff] of [[1,0xfff5bb,.92,.55],[2.75,0xff9a37,.75,2.8]]){
    const mesh=new T.Mesh(new T.CylinderGeometry(1.8*size,.66*size,1,12,1,true),new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
      uniforms:{ink:{value:new T.Color(color)},opacity:{value:opacity},falloff:{value:falloff}},
      vertexShader:`varying vec3 n,v;void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=-eye.xyz;
        gl_Position=projectionMatrix*eye;}`,
      fragmentShader:`uniform vec3 ink;uniform float opacity,falloff;varying vec3 n,v;
        void main(){
        float alpha=opacity*pow(max(0.,dot(normalize(n),normalize(v))),falloff);
        gl_FragColor=vec4(ink,mix(min(alpha,.045),alpha,smoothstep(8.,12.,length(v))));
        #include <colorspace_fragment>
      }`,
    }));
    group.add(mesh);
  }
  group.name='incineration-beam';group.visible=false;
  return group;
}

function landingShock(){
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{age:{value:0}},
    vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float age;varying vec2 p;void main(){
      float r=length(p),noise=.03*sin(atan(p.y,p.x)*18.+age*5.);
      float shell=exp(-abs(r-.77+noise)*23.)+.32*exp(-abs(r-.67)*11.);
      gl_FragColor=vec4(1.,.47,.20,shell*(1.-age)*.5);
      #include <colorspace_fragment>
    }`,
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);
  mesh.name='c01-landing-shock';mesh.visible=false;mesh.rotation.x=-Math.PI/2;
  return mesh;
}

function atlasPlane(decals,name,w,h){
  const cell=decals.tiles.get(name),size=decals.atlasSize,geometry=new T.PlaneGeometry(w,h);
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    uv.setXY(i,(cell.x+.5+u*(cell.w-1))/size,1-(cell.y+.5+(1-v)*(cell.h-1))/size);
  }
  return geometry;
}

function heraldry(root,decals,clock){
  const court=new T.Group(),pod=new T.Group(),at=borderPoint(observation.s,observation.x);
  court.position.set(0,borderHeight(plaza.center)+23,borderPoint(plaza.center).z+10.6);
  pod.position.set(at.x,at.height,at.z);
  root.add(court,pod);
  const uniforms={clock,atlas:{value:decals.atlas}};
  for(const [x,color] of [[-14,blue],[14,green]]){
    const mesh=new T.Mesh(atlasPlane(decals,'crest-sovereign',25,25),new T.ShaderMaterial({
      uniforms:{...uniforms,ink:{value:new T.Color(color)}},
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
      vertexShader:`varying vec2 tile;varying float y;void main(){tile=uv;y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform sampler2D atlas;uniform vec3 ink;uniform float clock;varying vec2 tile;varying float y;
        void main(){vec4 crest=texture2D(atlas,tile);
          float line=.69+.31*sin(y*2.4+clock*4.);
          gl_FragColor=vec4(ink*(.89+line*.55),crest.a*line*(.87+.13*sin(clock*3.+y*.16)));
          #include <colorspace_fragment>
        }`,
    }));
    mesh.position.x=x;court.add(mesh);
  }
  court.name='sovereign-plaza-crests';
  const rails=new T.InstancedMesh(unitBox,new T.MeshStandardMaterial({color:0x7896a6,roughness:.71}),8);
  let index=0;
  for(const side of [-1,1]){
    for(const z of [-5,5]){
      temp.position.set(side*8,8.5,z);temp.rotation.set(0,0,side*.16);temp.scale.set(2.4,18.5,3.6);
      temp.updateMatrix();rails.setMatrixAt(index++,temp.matrix);
      temp.position.set(side*7,17.5,z);temp.rotation.set(0,0,side*.36);temp.scale.set(2,6.5,3.4);
      temp.updateMatrix();rails.setMatrixAt(index++,temp.matrix);
    }
  }
  pod.add(rails);
  const beacon=new T.Mesh(new T.CylinderGeometry(3.7,1.2,49,12,1,true).translate(0,24.5,0),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,uniforms:{clock},
    vertexShader:`varying vec2 p;varying vec3 n,v;void main(){p=uv;vec4 e=modelViewMatrix*vec4(position,1.);
      n=normalize(normalMatrix*normal);v=-e.xyz;gl_Position=projectionMatrix*e;}`,
    fragmentShader:`uniform float clock;varying vec2 p;varying vec3 n,v;
      void main(){
        float spine=pow(max(0.,dot(normalize(n),normalize(v))),1.9);
        float pulse=smoothstep(.63,.98,fract(p.y*4.-clock*.64));
        gl_FragColor=vec4(.27,.91,1.,spine*(.19+.48*pulse)*(1.-smoothstep(.63,1.,p.y)));
        #include <colorspace_fragment>
      }`,
  }));
  beacon.position.y=13;pod.add(beacon);
  const mark=new T.Mesh(new T.PlaneGeometry(22,22),new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,forceSinglePass:true,
    uniforms:{clock},vertexShader:`varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float clock;varying vec2 q;
      void main(){
        float ring=abs(length(q)-.84);
        float aperture=max(abs(q.x)+abs(q.y)-.84,min(abs(q.x-q.y+.11),abs(q.x+q.y-.11))-.097);
        float glyph=max(1.-smoothstep(.004,.055,aperture),1.-smoothstep(.015,.06,ring));
        float scan=.73+.27*sin(q.y*57.-clock*5.);
        gl_FragColor=vec4(mix(vec3(.09,.72,.82),vec3(.68,1.,.98),step(.0,-aperture)),glyph*scan*.84);
        #include <colorspace_fragment>
      }`,
  }));
  mark.position.set(0,27,6);pod.add(mark);pod.name='neutral-observation-beacon';
  return s=>{court.visible=s>935&&s<1750;pod.visible=s>390&&s<1240;mark.rotation.y=.17*Math.sin(clock.value*1.3);};
}

function crackEffects(root,decals,clock){
  const positions=atlasPlane(decals,'crack-burn',14.8,runwayPitch/3).rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({
    uniforms:{atlas:{value:decals.atlas},clock},transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D atlas;uniform float clock;varying vec2 p;void main(){
      vec4 crack=texture2D(atlas,p);
      gl_FragColor=vec4(1.,.30+.22*crack.g,.018,pow(crack.a,.71)*(.76+.20*sin(clock*19.)));
      #include <colorspace_fragment>
    }`,
  });
  const fissures=new T.InstancedMesh(positions,material,36);
  fissures.name='runway-heated-fissures';fissures.frustumCulled=false;fissures.count=0;root.add(fissures);
  const capacity=144,points=new T.BufferGeometry();
  const locations=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  const ages=new T.BufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage);
  points.setAttribute('position',locations);points.setAttribute('dustAge',ages);points.setDrawRange(0,0);
  const dust=new T.Points(points,new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`attribute float dustAge;varying float age;void main(){
      vec4 eye=modelViewMatrix*vec4(position,1.);age=dustAge;
      gl_Position=projectionMatrix*eye;gl_PointSize=clamp((2.6+7.*age)*360./max(3.,-eye.z),2.,62.);
    }`,
    fragmentShader:`varying float age;void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float noise=.83+.13*sin(p.x*12.+p.y*6.)+.12*sin(p.x*5.-p.y*15.);
      float edge=1.-smoothstep(.21,1.,length(p)*noise);
      gl_FragColor=vec4(mix(vec3(.18,.105,.076),vec3(.43,.25,.16),1.-age),edge*(1.-age)*.43);
      #include <colorspace_fragment>
    }`,
  }));
  dust.name='runway-collapse-dust';dust.frustumCulled=false;root.add(dust);
  return run=>{
    let count=0,puffs=0;
    const t=run.time;
    for(const [row,pieces] of (run.escape?.chunks??[]).entries())for(const [i,s] of collapseStations(row).entries()){
      const age=t-pieces[i];
      if(age< -collapseWarning||age>1.5||Math.abs(station(run.actor.z)-s)>160)continue;
      const p=borderPoint(s,i%2?7.5:-7.5);
      if(age<0&&count<fissures.instanceMatrix.count){
        const rise=(borderHeight(s+1)-borderHeight(s-1))/2;
        temp.position.set(p.x,p.height+.30,p.z);temp.rotation.set(Math.atan(-rise),0,0);
        temp.scale.setScalar(1);temp.updateMatrix();fissures.setMatrixAt(count++,temp.matrix);
      }
      for(let j=0;j<8&&puffs<capacity;j++){
        const d=T.MathUtils.euclideanModulo((age+collapseWarning)*1.9+j*.618,1);
        locations.setXYZ(puffs,p.x+Math.sin(j*7.6)*(2.3+d*4),p.height+.6+d*(age<0?3.7:8),
          p.z+Math.cos(j*9.41)*(2.4+d*4));ages.setX(puffs++,d);
      }
    }
    fissures.count=count;
    if(count)fissures.instanceMatrix.needsUpdate=true;
    points.setDrawRange(0,puffs);
    if(puffs){locations.needsUpdate=true;ages.needsUpdate=true;}
  };
}
export function attachBorder(root,stage){
  const scenery=new T.Group(),clock={value:0},heat={value:0},exposure={value:1};
  const scene=root.parent,priorFog=scene?.fog,fog=new T.FogExp2(stage.ravenLook.fog,.00067);
  scenery.name='border-field';scenery.userData.serviceGroups=borderServiceGroups;
  if(scene?.isScene)scene.fog=fog;
  const oldFloor=root.getObjectByName('operation-flight-deck');
  if(oldFloor)oldFloor.visible=false;
  const paint=root.getObjectByName('panorama-paint');
  if(paint)paint.visible=false;
  root.add(scenery);
  const road=terrain(),originalRoad=road.material,sky=frieze(clock,heat,{value:new T.Color(hot)});
  const peaks=mountains(),gorge=ravine(),hotPeaks=new T.Color(0xe87c59),hotGorge=new T.Color(0xd98369);
  const groundRift=new T.Mesh(new T.PlaneGeometry(5700,5700),new T.MeshBasicMaterial({color:0x525a6e}));
  groundRift.position.y=-123;groundRift.rotation.x=-Math.PI/2;
  // COLLIDE-4: names for the collider families (tools/solids/families.mjs); nothing drawn changes.
  peaks.name='border-mountains';groundRift.name='border-ground-rift';gorge.name='border-ravine';
  const stripes=stripeGeometry();stripes.name='border-lane-stripes';
  scenery.add(road,sky,peaks,groundRift,gorge,stripes,...courtyardWalls());
  const finish=stage.arenaRank?null:finishGate();
  if(finish)scenery.add(finish);
  const signals=stage.arenaRank?null:borderSignals(clock,fog);
  if(signals)scenery.add(signals.mesh);
  const props=crateBatches(scenery),updateDoors=blastDoors(scenery,clock),aegis=shield(scenery,clock);
  const cannonRing=new T.Mesh(new T.RingGeometry(.92,1,32),new T.MeshBasicMaterial({color:0xffa844,
    transparent:true,opacity:.55,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false,forceSinglePass:true}));
  cannonRing.frustumCulled=false;cannonRing.rotation.x=-Math.PI/2;scenery.add(cannonRing);
  const sparks=new T.InstancedMesh(unitBox,new T.MeshBasicMaterial({color:0xffd581,toneMapped:false}),18);
  sparks.frustumCulled=false;sparks.count=0;sparks.name='aegis-ricochet-sparks';scenery.add(sparks);
  const banner=bannerStations.map((s,i)=>{
    const p=borderPoint(s),cap={value:.79},cable=cookieCable(i,clock);
    const panel=hexPanel(bannerWidth,bannerHeight,i===1?0x779eff:0x238dff,clock,cap);
    panel.position.set(0,p.height+bannerHeight/2,p.z);panel.name='cookie-banner-'+(i+1);
    const post=new T.InstancedMesh(unitBox,new T.MeshStandardMaterial({color:0x203749,roughness:.71}),4);
    post.name='cookie-banner-posts';// COLLIDE-4: collider family name
    for(const [j,side] of [-1,1].entries()){
      const x=side*(bannerWidth/2+.65);
      temp.position.set(x,p.height+5.6,p.z);temp.rotation.set(0,0,0);temp.scale.set(1.3,11.4,2.3);
      temp.updateMatrix();post.setMatrixAt(j*2,temp.matrix);
      temp.position.set(x,p.height+.5,p.z);temp.scale.set(4.9,1.45,4.2);
      temp.updateMatrix();post.setMatrixAt(j*2+1,temp.matrix);
    }
    scenery.add(post,panel,cable);
    return {panel,post,cable,cap,bounds:new T.Box3(new T.Vector3(-bannerWidth/2,p.height,p.z-.2),
      new T.Vector3(bannerWidth/2,p.height+bannerHeight,p.z+.2)),projection:{}};
  });
  const snow=particles(scenery,clock,heat);
  const updateTerminals=terminalBeacons(scenery,clock);
  const charge=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0xff624f,
    transparent:true,opacity:.38,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
  charge.visible=false;scenery.add(charge);
  const dashLane=sweepStrip(clock);
  dashLane.name='mistral-thrust-lane';scenery.add(dashLane);
  const spotMaterial=new T.MeshBasicMaterial({color:0x9fd9ff,transparent:true,depthWrite:false,opacity:.25,toneMapped:false,side:T.DoubleSide});
  const searchlights=towerSites.map(([x,s])=>{
    const p=borderPoint(s,x,30),mesh=new T.Mesh(new T.PlaneGeometry(4.3,87),spotMaterial);
    mesh.position.set(p.x,p.height,p.z);scenery.add(mesh);
    return {mesh,p};
  });
  const warning=sweepStrip(clock,true),laser=additiveBeam();scenery.add(warning,laser);
  const shock=landingShock();scenery.add(shock);
  const barrierSweep=new T.InstancedMesh(unitBox,new T.MeshBasicMaterial({color:0x46baff,toneMapped:false}),18);
  barrierSweep.frustumCulled=false;barrierSweep.name='border-barrier-sweep';scenery.add(barrierSweep);// COLLIDE-4: family name
  const rubbles=new T.InstancedMesh(unitBox,new T.MeshStandardMaterial({color:0x5d4f56,roughness:.94}),40);
  rubbles.frustumCulled=false;rubbles.count=0;rubbles.name='runway-collapse-rubble';scenery.add(rubbles);// COLLIDE-4: family name
  const debris=[];
  const streak=point=>{
    for(let j=0;j<6;j++)debris.push({x:point.x,y:point.y,z:point.z,start:clock.value,
      dx:(j-2.5)*6,dz:Math.sin(j*8.3)*16,dy:8+(j%3)*7,r:1.9+j%3});
  };
  const points=[...bannerStations.flatMap(s=>[-24,24].map(x=>[x,s,blue,.39])),
    [69,820,0x31d2df,.65],[-68,935,0x33b6d5,.35],[-23,1350,blue,.275],[23,1350,green,.31],
    [-10,1750,hot,.39],[10,1970,hot,.44],[0,2295,0x6aefe5,.47]];
  const spots=points.map(([x,s,color,gain])=>[x,borderPoint(s).z,14,11,color,borderHeight(s),gain]);
  let preparing,floor,decals,kits,c01,burn,updateCracks,updateHeraldry,disposed=false,landingShown=false,rimReady=false;
  const clearColor=new T.Color(stage.ravenLook.fog),soot=new T.Color(smoke);
  const warm=new T.Color(0x856137),coldKey=fieldLight.fieldKey.value.clone(),coldShade=fieldLight.fieldShade.value.clone();
  const warmKey=new T.Color(0xffc27c),warmShade=new T.Color(0x8c6a48);
  const approach=new T.Box3(),markerView={},enemyView={};
  const oldProjection=root.userData.updateFieldProjections;
  root.userData.updateFieldProjections=(run,eyes,dt,h)=>{
    oldProjection?.(run,eyes,dt,h);
    if(!rimReady){
      const rim=scene?.getObjectByName('formation-rival-hyperclova')?.material.uniforms.bossRim;
      // The traffic batch and its articulated source share the same boss rim uniform.
      if(rim&&!stage.arenaRank){rim.value.setHex(0x7adcac);rimReady=true;}
    }
    kits?.update(run,eyes);
    for(const entry of banner){
      if(!entry.panel.visible)continue;
      let alpha=.79;
      for(const eye of eyes){
        const box=entry.projection;
        if(!projectedBounds(entry.bounds,eye,box,tmp))continue;
        for(const u of run.units){
          if(u.hp<=0||u.departed||u.faction==='neutral')continue;
          const r=Math.max(3,u.radius*1.6);
          approach.min.set(u.x-r,u.y,u.z-r);approach.max.set(u.x+r,u.y+u.center+r,u.z+r);
          if(!projectedBounds(approach,eye,enemyView,tmp)||box.near>enemyView.far)continue;
          if(Math.max(box.left-enemyView.right,enemyView.left-box.right,box.bottom-enemyView.top,enemyView.bottom-box.top)<.055)alpha=.15;
        }
      }
      entry.cap.value=alpha<=.15?.15:Math.min(alpha,entry.cap.value+Math.max(dt,.01)*2.8);
    }
  };
  return {
    prepare(renderer){return preparing??=(async()=>{
      const result=await Promise.allSettled([
        loadFieldFloor(root,{...stage,floorMeshes:[road],floorHeight:ground},spots,exposure,clock),
        loadDecals(stage,ground,clock),
        Promise.all(['hd.glb','kit.glb'].map(name=>loader.loadAsync(sceneryUrl(6,name)))).then(rows=>loadKits(scenery,rows.map(r=>r.scene))),
        ...(stage.arenaRank?[]:[loadIncinerator()]),
      ]);
      const reject=result.find(r=>r.status==='rejected');
      if(disposed||reject){
        result.forEach(r=>{if(r.status==='fulfilled')r.value.dispose();});
        if(reject)throw reject.reason;
        return;
      }
      [floor,decals,kits,c01]=result.map(r=>r.value);
      floor.attach();scenery.add(decals.group);burn=burnMarks(decals,scenery);
      gorge.userData.attachAtlas(decals);
      updateCracks=crackEffects(scenery,decals,clock);
      updateHeraldry=heraldry(scenery,decals,clock);
      if(c01){c01.group.visible=false;scenery.add(c01.group);await pace();c01.prepare(renderer);}
      for(const texture of [...floor.textures,decals.atlas]){await pace();renderer?.initTexture(texture);}
      await kits.prepare(renderer);
    })();},
    update(run){
      const a=run.actor,t=run.flightTime??run.time,s=station(a.z);
      if(finish)finish.visible=s>1920;
      clock.value=t;
      // The approaching incinerator warms the courtyard as the shield pilot retreats.
      const heatStart=run.duoDefeatedAt;
      const ignition=run.escape?1:heatStart==null?0:T.MathUtils.smoothstep(run.time-heatStart,0,1.2);
      heat.value=1-(1-ignition)**1.85;
      const ambient=heat.value;
      clearColor.setHex(stage.ravenLook.fog).lerp(warm,ambient);
      fieldLight.fieldKey.value.copy(coldKey).lerp(warmKey,ambient);
      fieldLight.fieldShade.value.copy(coldShade).lerp(warmShade,ambient);
      fog.color.copy(clearColor);
      const hemi=scene?.getObjectByName('armor-skylight');
      if(hemi){
        hemi.color.setHex(stage.ravenLook.key).lerp(warmKey,ambient);
        hemi.groundColor.setHex(stage.setting.light.shade).lerp(warmShade,ambient);
      }
      groundRift.material.color.setHex(0x525a6e).lerp(soot,ambient);
      peaks.material.color.setHex(0xffffff).lerp(hotPeaks,ambient);
      gorge.material.color.setHex(0xffffff).lerp(hotGorge,ambient);
      floor?.uniforms.fogColor.value.copy(clearColor);
      floor?.uniforms.sunTint.value.setHex(stage.ravenLook.key).lerp(warmKey,ambient);
      floor?.update(run);props.update(s);signals?.update(s);updateDoors(run);updateHeraldry?.(s);updateCracks?.(run);
      for(const decal of decals?.group.children??[])decal.visible=decal.name.includes('-D-')?s>1410:
        decal.name.includes('-A-')?s<850:decal.name.includes('-B-')?s>385&&s<1310:s>875&&s<1830;
      for(const [i,{panel,post,cable}] of banner.entries()){
        cable.visible=post.visible=!stage.arenaRank&&s<730;
        panel.visible=post.visible&&bannerPowered(run,i);
        cable.material.uniforms.power.value=Number(panel.visible);
      }
      updateTerminals(run,!stage.arenaRank&&s<730);
      barrierSweep.visible=s<700&&!stage.arenaRank;
      if(barrierSweep.visible)for(let i=0;i<18;i++){
        const p=borderPoint([214,346,497][Math.floor(i/6)],(i%6-2.5)*9);
        temp.position.set(p.x,p.height+1.2+((t*(4.1+Math.floor(i/6)*.32)+i*.19)%28),p.z+8.95);
        temp.rotation.set(0,0,0);temp.scale.set(8.3,.18,.17);temp.updateMatrix();barrierSweep.setMatrixAt(i,temp.matrix);
      }
      if(barrierSweep.visible)barrierSweep.instanceMatrix.needsUpdate=true;
      const holder=run.units.find(u=>u.type==='hyperclova'),mistral=run.units.find(u=>u.type==='mistral');
      const cannonTracking=holder?.cannonAt!=null||holder?.cannonLandingAt>t;
      const cannonHit=holder?.cannonImpact,impactAge=t-(cannonHit?.at??-Infinity);
      const cannonPoint=cannonTracking?holder.cannonTarget:impactAge<.42?cannonHit:null;
      cannonRing.visible=!!cannonPoint&&!run.escape;
      if(cannonRing.visible){
        cannonRing.position.set(cannonPoint.x,ground(cannonPoint.x,cannonPoint.z)+.23,cannonPoint.z);
        cannonRing.scale.setScalar(cannonTracking?22:cannonHit.radius*(.45+impactAge*1.31));
        cannonRing.material.opacity=cannonTracking?.72+.22*Math.sin(t*18):.85*(1-impactAge/.42);
      }
      charge.visible=Boolean(mistral?.hp>0&&!mistral.departed&&mistral.dashPhase==='warning');
      dashLane.visible=charge.visible&&Math.abs(mistral.y-ground(mistral.x,mistral.z))<6;
      if(charge.visible){
        charge.position.set(mistral.x,mistral.y+mistral.center,mistral.z);
        charge.scale.setScalar(2.7+.55*Math.sin(t*27));
      }
      if(dashLane.visible){
        const {x,z,yaw}=mistral,dx=Math.sin(yaw),dz=-Math.cos(yaw),length=41;
        dashLane.position.set(x+dx*length*.5,ground(x,z)+.26,z+dz*length*.5);
        dashLane.rotation.set(-Math.PI/2,0,Math.PI/2-yaw,'YXZ');
        dashLane.scale.set(length/30,.32,1);
        dashLane.material.uniforms.side.value=-1;
        dashLane.material.uniforms.fill.value=T.MathUtils.clamp(1-(mistral.attackAt-t)/.87,0,1);
      }
      aegis.group.visible=shieldActive(run,holder);
      if(aegis.group.visible){
        const {x,y,z,yaw}=holder,offset=y-ground(x,z);
        aegis.group.position.set(x,y,z);aegis.group.rotation.y=-yaw;
        aegis.sector.position.y=.20-offset;
        aegis.shieldPlate.position.set(0,5.1,-4.9);
      }
      const flash=holder?.shieldFlash,age=flash?t-flash.at:Infinity;
      sparks.count=age<.39?18:0;
      aegis.flash.value=Math.max(0,1-age/.19);
      if(sparks.count){
        const forward=Math.sin(flash.yaw),right=Math.cos(flash.yaw);
        for(let i=0;i<sparks.count;i++){
          const spread=(i-8.5)*1.7,advance=7+14*Math.abs(Math.sin(i*8.1));
          temp.position.set(flash.x+(advance*forward+spread*right)*age,
            flash.y+((i%6)-1)*2.8*age-12*age*age,flash.z+(spread*forward-advance*right)*age);
          temp.rotation.set(i*.42,.3+i*.62,i*.64);temp.scale.set(.12,.12,.93*(1-age/.45));
          temp.updateMatrix();sparks.setMatrixAt(i,temp.matrix);
        }
        sparks.instanceMatrix.needsUpdate=true;
      }
      spotMaterial.opacity=mistral?.dashPhase==='warning'?.42:.20;
      for(const [i,{mesh,p}] of searchlights.entries()){
        mesh.visible=s>940&&s<1680;
        mesh.rotation.set(.97,0,.49*Math.sin(t*.82+i*Math.PI/2));
        mesh.position.set(p.x+24*Math.sin(t*.82+i*Math.PI/2),p.height-15,p.z+21);
      }
      const spider=run.units.find(u=>u.id==='c01'),active=spider&&c01;
      const beam=run.escape?.beam;
      if(beam)endVec.set(beam.ignited?beamX(beam,t):beam.x,borderHeight(beam.s)+.5,borderPoint(beam.s).z);
      else if(spider?.threat)endVec.set(a.x,a.y+1,a.z);
      c01?.update(spider,run,streak,beam||spider?.threat?endVec:null);
      snow.eye.value.set(a.x,a.y,a.z);
      snow.engineOn.value=active?1:0;
      if(active)for(const [i,v] of snow.stack.value.entries())c01.socket('socket-stack-'+(i+1),v);
      if(run.dropAt!=null&&run.zones.has('border-landed')&&!landingShown&&active){
        landingShown=true;
        for(let i=-3;i<=3;i++){
          streak({x:spider.x+i*15,y:spider.y+5,z:spider.z+Math.sin(i)*17});
        }
      }
      const landingAge=t-(run.dropAt??Infinity)-borderRules.escape.dropSeconds;
      shock.visible=landingAge>=0&&landingAge<1.6&&active&&!run.escape;
      if(shock.visible){
        shock.position.set(spider.x,spider.y+.32,spider.z);
        shock.scale.setScalar(14+landingAge*92);
        shock.material.uniforms.age.value=landingAge/1.6;
      }
      warning.visible=!!beam&&!run.combatComplete;
      laser.visible=Boolean(active)&&warning.visible&&beam.ignited;
      if(warning.visible){
        const p=borderPoint(beam.s,beam.x),depth=borderRules.escape.beamDepth;
        const rise=(borderHeight(beam.s+depth)-borderHeight(beam.s-depth))/(2*depth);
        warning.position.set(p.x,p.height+.38,p.z);
        warning.rotation.x=-Math.PI/2+Math.atan(rise);warning.scale.y=Math.hypot(1,rise);
        const u=warning.material.uniforms;
        u.fill.value=T.MathUtils.clamp(1-(beam.fire-t)/borderRules.escape.warning,0,1);
        u.firing.value=Number(beam.ignited);u.side.value=beam.side;
      }
      if(laser.visible){
        c01.socket(incineratorMotion.beamSocket,bootVec);
        tmp.copy(endVec).sub(bootVec);
        laser.position.copy(bootVec).addScaledVector(tmp,.5);
        laser.scale.y=tmp.length();laser.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,tmp.normalize());
      }
      while(debris.length&&t-debris[0].start>2.1)debris.shift();
      rubbles.count=Math.min(rubbles.instanceMatrix.count,debris.length);
      for(let i=0;i<rubbles.count;i++){
        const d=debris[debris.length-rubbles.count+i],age=t-d.start;
        temp.position.set(d.x+d.dx*age,d.y+d.dy*age-16*age**2,d.z+d.dz*age);
        temp.rotation.set(age*2,i*.95+age,.42*age);temp.scale.set(d.r,d.r*.52,d.r*1.46);
        temp.updateMatrix();rubbles.setMatrixAt(i,temp.matrix);
      }
      if(rubbles.count)rubbles.instanceMatrix.needsUpdate=true;
      if(run.escape)burn?.update(run.escape.burns);
    },
    dispose(){
      disposed=true;floor?.dispose();decals?.dispose();kits?.dispose();c01?.dispose();burn?.dispose();props.dispose();
      if(scene?.fog===fog)scene.fog=priorFog;
      scenery.removeFromParent();
      scenery.traverse(node=>{
        if(node.isInstancedMesh)node.dispose();
        if(node.geometry!==unitBox)node.geometry?.dispose();
        node.material?.dispose();
      });
      originalRoad.dispose();
    },
  };
}
