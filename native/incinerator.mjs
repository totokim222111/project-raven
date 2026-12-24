import * as T from 'three';
import {loadArmour} from './c01-armour.mjs';
import {colossi} from './colossus.mjs';
import {lightVeil} from './socket-radiance.mjs';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {borderHeight,ground,incineratorMotion,ridgeHeight,runwayStart,station} from './border-layout.mjs';
import {combatFinishEnabled,loadFinishAtlas,finishSkinnedMaterial,prepareFinishGeometry} from '../render/semireal-finish.mjs';
const {scale,stride,stance,lift,rotations}=incineratorMotion;
// A hull this size is built from hundreds of plates. Seams, bolt rows, uneven repainting and rain streaks give
// the eye a scale to measure it by. Everything fades out before it can shimmer at a distance.
const plating=/* glsl */`
float plateHash(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float plateNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(plateHash(i),plateHash(i+vec2(1.,0.)),f.x),mix(plateHash(i+vec2(0.,1.)),plateHash(i+1.),f.x),f.y);}
vec4 plateField(vec3 p){
  vec3 face=abs(normalize(cross(dFdx(p),dFdy(p))));
  vec2 q=face.x>max(face.y,face.z)?p.zy:face.y>face.z?p.xz:p.xy;
  float row=floor(q.y/1.72),pitch=2.1+1.9*plateHash(vec2(row,7.)),shift=q.x+pitch*plateHash(vec2(row,19.));
  float column=floor(shift/pitch);
  vec2 cell=vec2(fract(shift/pitch)*pitch,fract(q.y/1.72)*1.72);
  vec2 gap=min(cell,vec2(pitch,1.72)-cell);
  float grain=max(length(fwidth(q)),.0005),edge=min(gap.x,gap.y);
  float seam=(1.-smoothstep(.018,.045+grain,edge))*(1.-smoothstep(.09,.34,grain));
  float lip=(1.-smoothstep(.05,.10+grain,edge))*(1.-smoothstep(.05,.16,grain))*(1.-seam);
  float along=gap.x<gap.y?cell.y:cell.x;
  vec2 stud=vec2(edge-.17,fract(along/.43)*.43-.215);
  float bolt=(1.-smoothstep(.032,.055+grain,length(stud)))*(1.-smoothstep(.03,.09,grain));
  return vec4(seam,lip,bolt,plateHash(vec2(column,row)+3.));
}
float plateStreak(vec3 p){return plateNoise(vec2((p.x+p.z)*2.3,p.y*.17))*.62+plateNoise(vec2((p.x-p.z)*6.7,p.y*.31))*.38;}
`;
const asset=name=>new URL('../../assets/bosses/'+name,import.meta.url).href;
const loader=new GLTFLoader();
const ax={X:new T.Vector3(1,0,0),Y:new T.Vector3(0,1,0)};
const clamp=T.MathUtils.clamp,rad=T.MathUtils.degToRad;

function skinGeometry(rows){
  const positions=[],normals=[],uvs=[],indices=[],joints=[],weights=[],v=new T.Vector3(),normal=new T.Matrix3();
  for(const {mesh,joint} of rows){
    const a=mesh.geometry.attributes,index=mesh.geometry.index,offset=positions.length/3;
    normal.getNormalMatrix(mesh.matrixWorld);
    for(let i=0;i<a.position.count;i++){
      positions.push(...v.fromBufferAttribute(a.position,i).applyMatrix4(mesh.matrixWorld).toArray());
      normals.push(...v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal).toArray());
      uvs.push(a.uv.getX(i),a.uv.getY(i));
      joints.push(joint,0,0,0);weights.push(1,0,0,0);
    }
    for(let i=0;i<index.count;i++)indices.push(offset+index.getX(i));
  }
  const g=new T.BufferGeometry();
  for(const [name,array,size] of [['position',positions,3],['normal',normals,3],['uv',uvs,2],['skinWeight',weights,4]])
    g.setAttribute(name,new T.Float32BufferAttribute(array,size));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  g.setIndex(indices);
  return g;
}

// S10-A: `options.scale` (chapter 10 uses 1.3 = 52 m) and the update options below are optional; chapter 6 passes none.
export async function loadIncinerator(options={}){
  // Chapter 12's machine wears its own armour (c01-armour.mjs) and needs nothing of the older hull but its bones.
  const [manifest,gltf,finish,armour]=await Promise.all([
    fetch(asset('c01-manifest.json')).then(r=>{if(!r.ok)throw new Error('C-01 manifest '+r.status);return r.json();}),
    options.widow?null:loader.loadAsync(asset('c01.glb')),
    !options.widow&&combatFinishEnabled()?loadFinishAtlas():null,
    options.widow?loadArmour(options.low):null,
  ]);
  const group=new T.Group(),parts=new Map(),bones=[];
  group.name='c01-incinerator';
  for(const [name,row] of Object.entries(manifest.hierarchy)){
    const bone=new T.Bone();
    bone.name=name;bone.position.fromArray(row.translationMetres);bone.quaternion.fromArray(row.rotationXYZW);
    parts.set(name,{bone,index:bones.length,rest:bone.quaternion.clone()});bones.push(bone);
  }
  for(const [name,row] of Object.entries(manifest.hierarchy))(parts.get(row.parent)?.bone??group).add(parts.get(name).bone);
  group.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones);
  skeleton.computeBoneTexture();
  const materials=new Map(),geometries=new Set(),textures=new Set(),sourceGeometries=new Set();
  const descent={value:0},ignition={value:0};
  const batches=!gltf?[]:await Promise.all([0,1].map(async lod=>{
    const byMaterial=new Map(),level=new T.Group();
    level.name='c01-lod'+lod;
    for(const row of manifest.lod.pairs){
      const node=await gltf.parser.getDependency('node',row['lod'+lod+'NodeIndex']);
      parts.get(row.parent).bone.updateWorldMatrix(true,false);
      node.updateMatrix();
      const offset=new T.Matrix4().multiplyMatrices(parts.get(row.parent).bone.matrixWorld,node.matrix);
      node.traverse(mesh=>{
        if(!mesh.isMesh)return;
        const matrix=mesh===node?offset:new T.Matrix4().multiplyMatrices(offset,mesh.matrix);
        const src=mesh.material;
        const key=src.name;
        if(!materials.has(key)){
          const m=src.clone();
          // Tin, glass and iron stay dark. Furnace grilles and lens glass supply the warm edges.
          if(m.emissiveMap||m.emissive.getHex())m.emissiveIntensity*=1.8;
          const plated=!m.emissiveMap&&!m.emissive.getHex()&&!m.transparent;
          const heated=key==='c01-structural-steel'||key==='c01-joint-heat-emissive';
          m.onBeforeCompile=shader=>{
            shader.uniforms.c01Descent=descent;
            shader.uniforms.c01Charge=ignition;
            shader.vertexShader='varying vec3 steelRest;\n'+shader.vertexShader.replace('#include <begin_vertex>',
              '#include <begin_vertex>\nsteelRest=position;');
            if(plated)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
              vec4 plate=plateField(steelRest);
              float streak=smoothstep(.42,.86,plateStreak(steelRest));
              diffuseColor.rgb*=(.80+.30*plate.w)*(1.-.70*plate.x)*(1.-.30*streak)*(1.+.24*plate.y+.30*plate.z);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11)))*vec3(.92,.86,.80),.20*streak+.35*plate.y);`)
              .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
              roughnessFactor=clamp(roughnessFactor+.20*streak+.24*plate.x-.14*plate.y-.10*(plate.w-.5),.12,1.);`);
            shader.fragmentShader='varying vec3 steelRest;uniform float c01Descent,c01Charge;\n'+(plated?plating:'')+shader.fragmentShader.replace('#include <opaque_fragment>',
              `float c01Edge=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
              vec3 c01Ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
              float sunset=max(0.,dot(c01Ray,normalize(vec3(-.52,.32,-.79))));
              float nearLens=length((steelRest-vec3(0.,22.5,21.))*vec3(.53,.96,1.));
              float furnace=length((steelRest-vec3(0.,17.,-.8))*vec3(.6,1.,.56));
              vec3 energy=vec3(1.,.146,.029)*(.74+c01Descent*1.6+c01Charge*2.6);
              ${plated?`// Furnace light rakes across the plates instead of flooding them: seams stay dark, lips catch it.
              vec3 plateNormal=normalize(cross(dFdx(steelRest),dFdy(steelRest)));
              energy*=(.16+.84*max(0.,dot(plateNormal,normalize(vec3(0.,20.,14.)-steelRest))))*
                (.62+.52*plate.w)*(1.-.82*plate.x)*(1.-.45*streak)+.42*plate.y;`:''}
              outgoingLight+=energy*(.48*exp(-nearLens*.47)+.53*exp(-furnace*.19));
              outgoingLight+=vec3(.53,.19,.08)*pow(c01Edge,3.7)*.47;
              outgoingLight+=vec3(1.,.53,.24)*(.23*pow(sunset,13.)+.76*pow(sunset,72.));
              ${heated?'outgoingLight+=vec3(.87,.26,.041)*c01Descent*pow(c01Edge,1.6);':''}
              #include <opaque_fragment>`);
          };
          m.customProgramCacheKey=()=>(heated?'c01-furnace-heat-rim':'c01-heat-rim')+(plated?'-plated':'');
          if(finish&&!m.emissiveMap&&!m.emissive.getHex())finishSkinnedMaterial(m,finish,'incinerator');
          for(const value of Object.values(m))if(value?.isTexture)textures.add(value);
          materials.set(key,m);
        }
        if(!byMaterial.has(key))byMaterial.set(key,[]);
        byMaterial.get(key).push({mesh:{geometry:mesh.geometry,matrixWorld:matrix},joint:parts.get(row.parent).index});
        sourceGeometries.add(mesh.geometry);
      });
    }
    for(const [key,rows] of byMaterial){
      const geometry=skinGeometry(rows),mesh=new T.SkinnedMesh(geometry,materials.get(key));
      if(finish)prepareFinishGeometry(geometry);
      geometries.add(geometry);mesh.bind(skeleton,new T.Matrix4());mesh.frustumCulled=false;
      level.add(mesh);
    }
    group.add(level);
    return level;
  }));
  for(const g of sourceGeometries)g.dispose();
  const legs=Object.entries(manifest.legs).map(([id,data],i)=>{
    const foot=parts.get('socket-foot-'+id).bone;
    return {id,foot,placement:new T.Vector3().fromArray(manifest.hierarchy[foot.name].pivotInRootMetres),
      planted:false,phaseShift:(i%2===Math.floor(i/4)?0:.5)+(i%4)*.04,
      joints:Object.entries(data).map(([joint,{node}])=>({...parts.get(node),axes:Object.entries(rotations[joint]).map(([axis,range])=>
        ({axis:ax[axis],min:rad(range[0]),max:rad(range[1]),angle:0}))}))};
  });
  const pivot=new T.Vector3(),axis=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),target=new T.Vector3();
  const q=new T.Quaternion(),delta=new T.Quaternion(),cross=new T.Vector3();
  const head=parts.get('c01-head'),beam=parts.get(incineratorMotion.beamSocket).bone;
  const beamAxis=new T.Vector3().fromArray(incineratorMotion.beamAxis);
  let detail=false,wasWalking=false;
  function inWorld(socket,out){return parts.get(socket).bone.getWorldPosition(out);}
  function orient(joint){
    joint.bone.quaternion.copy(joint.rest);
    for(const entry of joint.axes)joint.bone.quaternion.multiply(delta.setFromAxisAngle(entry.axis,entry.angle));
  }
  function solve(leg,goal){
    for(let pass=0;pass<3;pass++)for(let j=leg.joints.length-1;j>=0;j--){
      const joint=leg.joints[j],bone=joint.bone;
      for(const entry of joint.axes){
        bone.getWorldPosition(pivot);bone.getWorldQuaternion(q);
        axis.copy(entry.axis).applyQuaternion(q).normalize();
        leg.foot.getWorldPosition(a).sub(pivot);
        b.copy(goal).sub(pivot);
        a.addScaledVector(axis,-a.dot(axis));b.addScaledVector(axis,-b.dot(axis));
        const step=Math.atan2(cross.crossVectors(a,b).dot(axis),a.dot(b));
        entry.angle=clamp(entry.angle+step,entry.min,entry.max);
        orient(joint);
      }
    }
  }
  const glow=new T.MeshBasicMaterial({color:0xff332b,toneMapped:false});
  const lamps=[];
  const under=new T.Mesh(new T.PlaneGeometry(28,21),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
    uniforms:{ignition,descent},
    vertexShader:`uniform float descent;varying vec2 p;void main(){
      p=uv*2.-1.;vec4 eye=modelViewMatrix*vec4(0.,0.,0.,1.);
      eye.xy+=position.xy*1.7*(1.+.64*descent);gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`uniform float ignition,descent;varying vec2 p;void main(){
      float radius=dot(p,p),glow=exp(-radius*(5.-2.3*descent))*(1.-smoothstep(.62,1.,radius));
      vec3 idle=${options.widow?'vec3(1.,.19+.16*exp(-radius*8.),.034+ignition*.10)':'vec3(1.,.23+.49*exp(-radius*8.),.056+ignition*.25)'};
      vec3 furnace=mix(vec3(1.,.17,.018),vec3(1.,.82,.37),exp(-radius*12.));
      gl_FragColor=vec4(mix(idle,furnace,descent),glow*(.49+ignition*.31+descent*.46)${options.widow?'*.42':''});
      #include <colorspace_fragment>
    }`,
  }));
  under.position.set(0,15,-7);
  group.add(under);
  const eyes=new T.InstancedMesh(new T.SphereGeometry(1.28,8,6),glow,5);
  eyes.name='c01-aiming-eyes';
  const eyePose=new T.Object3D();
  for(let i=0;i<5;i++){
    eyePose.position.set((i-2)*2.8,Math.abs(i-2)*.72,.05-Math.abs(i-2)*.73);
    eyePose.scale.set(i===2?1.21:.74,i===2?.41:.24,.78);eyePose.rotation.z=(i-2)*.18;
    eyePose.updateMatrix();eyes.setMatrixAt(i,eyePose.matrix);
  }
  beam.add(eyes);
  const bezels=new T.InstancedMesh(new T.TorusGeometry(1.28,.29,6,24),
    new T.MeshStandardMaterial({color:0x634c3a,metalness:.64,roughness:.33}),5);
  for(let i=0;i<5;i++){
    eyes.getMatrixAt(i,eyePose.matrix);eyePose.matrix.elements[14]+=.42;
    bezels.setMatrixAt(i,eyePose.matrix);
    lamps.push({bone:beam,point:new T.Vector3().setFromMatrixPosition(eyePose.matrix).add(new T.Vector3(0,0,1.06)),
      w:6.3,h:4.6,color:new T.Color(0xff4a21),brightness:.5});
  }
  beam.add(bezels);
  // Resolve the outer side of each bearing once in the leg's rest frame.
  const bearings=new T.InstancedMesh(new T.TorusGeometry(2.1,.23,5,26,Math.PI*1.57),glow,8);
  bearings.frustumCulled=false;group.add(bearings);
  // The selected drum can be edge-on, or hidden from the offset
  // chase camera while it is still in the pilot's shot line. Reproject
  // its actual housing in the visor, anchored to the moving tibia.
  // The visor draws it as a laser section: outline, end races, turning rollers and one slow scan line, hardly any fill.
  const section={clock:{value:0},age:{value:0}};
  const cutaway=options.widow?new T.Mesh(
    new T.CylinderGeometry(4.51,4.51,9.98,options.low?28:56).rotateZ(Math.PI/2),
    new T.ShaderMaterial({
      transparent:true,depthWrite:false,depthTest:false,toneMapped:false,uniforms:section,
      vertexShader:`varying vec3 n,p,q;
        void main(){q=position;n=normalMatrix*normal;
          vec4 v=modelViewMatrix*vec4(position,1.);p=-v.xyz;
          gl_Position=projectionMatrix*v;}`,
      fragmentShader:`varying vec3 n,p,q;
        uniform float clock,age;
        float px;
        // A line of w pixels, whatever the distance.
        float ink(float d,float w){return 1.-smoothstep(w*.5*px,(w*.5+1.)*px,abs(d));}
        void main(){
          px=max(length(dFdx(q)),length(dFdy(q)));
          float x=abs(q.x),r=length(q.yz),turn=atan(q.z,q.y),roll=turn+clock*.42;
          float face=abs(dot(normalize(n),normalize(p)));
          float lit,fill=.026;
          if(x>4.96){
            lit=ink(r-4.44,1.7)+.75*ink(r-3.53,1.2)+.75*ink(r-1.62,1.2)+.5*ink(r-.5,1.);
            // Twelve rollers between the two races.
            float cell=mod(roll,.5235988)-.2617994;
            lit+=.62*ink(length(r*vec2(cos(cell),sin(cell))-vec2(2.575,0.))-.6,1.1)*step(1.7,r)*step(r,3.45);
            lit+=.4*ink(sin(turn*30.)*r/15.,.9)*step(3.62,r)*step(r,4.05);
            fill=.05;
          }else{
            lit=ink(x-4.9,1.8)+.6*ink(x-3.53,1.1)+.45*ink(sin(turn*30.)*.3,.9)*step(3.62,x)*step(x,4.2);
            lit+=.3*ink(sin(roll*6.)*1.5,1.)*step(x,3.4)*step(.12,face);
            lit+=1.-smoothstep(1.,2.6,face/max(1e-4,fwidth(face)));
          }
          float scan=q.x-(fract(clock*.16)*13.-6.5);
          lit+=.7*ink(scan,1.2);fill+=.11*exp(-abs(scan)*1.7);
          // It is written across the glass when the joint is picked.
          float front=age*34.-5.-q.x;
          lit=min(1.,lit)*smoothstep(0.,.9,front)+.9*ink(front,2.)*step(age,.4);
          fill*=smoothstep(0.,2.,front);
          gl_FragColor=vec4(mix(vec3(.2,.98,.84),vec3(.82,1.,.97),lit*.45),min(.96,fill+.86*lit));
          #include <colorspace_fragment>
        }`
    })):null;
  let picked=null,pickedAt=0;
  if(cutaway){
    cutaway.matrixAutoUpdate=false;cutaway.visible=false;
    cutaway.renderOrder=8;cutaway.name='C-01 · bearing section';group.add(cutaway);
  }
  const bearingHue=new T.Color();
  const rel=new T.Matrix4(),jointPose=new T.Matrix4(),invertGroup=new T.Matrix4();
  for(const leg of legs){
    const bone=parts.get('c01-leg-'+leg.id+'-tibia').bone;
    const side=new T.Vector3().setFromMatrixPosition(bone.matrixWorld);side.y=0;
    const axis=new T.Vector3(1,0,0);
    if(axis.clone().applyQuaternion(bone.getWorldQuaternion(q)).dot(side)<0)axis.negate();
    const point=axis.clone().multiplyScalar(options.widow?5.23:3.68);
    const local=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),axis));
    local.setPosition(point);
    lamps.push({bone,local,point:point.clone().addScaledVector(axis,.52),w:8.1,h:6.6,color:new T.Color(0xff631e),brightness:.42});
  }
  const shade={on:false,x:0,z:0,reach:75};
  if(armour){
    // The armour has its own eyes, bezels and bearing lamps, and it throws a shadow across the plaza.
    armour.mount(group,parts,legs,manifest.legs,lamps);
    eyes.visible=bezels.visible=bearings.visible=false;colossi.add(shade);
  }
  // Every shell above is fitted to the rest skeleton, so the size goes on last.
  group.scale.setScalar(options.scale??scale);group.updateMatrixWorld(true);
  const veil=lightVeil(group,lamps);
  // opts (S10-A): ground(x,z) floor height, walking (gait on), limp (Set of leg ids hanging slack), pitch (body tilt),
  // stride (metres per gait cycle, default the chapter 6 value), range (LOD switch distances [near, far]).
  function update(unit,run,stomp,beamTarget,opts=null){
    shade.on=group.visible=!!unit&&!unit.departed;
    if(!group.visible)return;
    ignition.value=(opts?.ignition??unit.threat??0)*(.82+.18*Math.sin(run.time*11));
    descent.value=opts?.heat??Number(unit.drop>0);
    under.material.blending=descent.value?T.NormalBlending:T.AdditiveBlending;
    glow.color.setRGB(3.55+ignition.value*3,.21+ignition.value*1.48,.034+ignition.value*.54);
    shade.x=unit.x;shade.z=unit.z;
    group.position.set(unit.x,unit.y-(opts?.crouch??0),unit.z);group.rotation.y=Math.PI-unit.yaw;
    if(opts)group.rotation.x=opts.pitch??0;
    const range=Math.hypot(unit.x-run.actor.x,unit.z-run.actor.z,unit.y-run.actor.y);
    const lod=opts?.range;
    detail=lod?(detail?range<lod[1]:range<lod[0]):run.escape?(detail?range<130:range<104):(detail?range<240:range<209);
    if(batches.length){batches[0].visible=detail;batches[1].visible=!detail;}
    const walking=opts?Boolean(opts.walking):Boolean(run.escape),grounded=opts?true:walking||unit.drop===0;
    group.updateMatrixWorld(true);
    for(const leg of legs){
      const phase=((unit.gait??0)+leg.phaseShift)%1,landed=phase<stance;
      if(!walking&&wasWalking&&!unit.pads)for(const joint of leg.joints){for(const axis of joint.axes)axis.angle=0;orient(joint);}
      if(opts?.limp?.has(leg.id)){
        // A broken leg hangs slack: the femur drops and the tibia folds, no foot contact.
        for(const [j,joint] of leg.joints.entries())for(const axis of joint.axes)
          axis.angle=clamp([0,.55,-.75,.5][j]*(axis.axis===ax.X?1:0),axis.min,axis.max);
        for(const joint of leg.joints)orient(joint);
        leg.planted=false;continue;
      }
      if(grounded){
        const swing=clamp((phase-stance)/(1-stance),0,1);
        const step=opts?.stride??stride,offset=!walking?0:landed?step*(stance/2-phase):step*stance*(T.MathUtils.smoothstep(swing,0,1)-.5);
        target.copy(leg.placement);target.z+=offset;
        group.localToWorld(target);
        target.x=leg.planted&&landed?leg.contactX:target.x;
        const s=station(target.z),wall=!opts&&target.x>41&&Math.abs(s-1552)<6.1;
        target.y=opts?opts.ground?.(target.x,target.z)??0:wall?borderHeight(1552)+50:s<runwayStart?ground(target.x,target.z):ridgeHeight(s);
        if(walking)target.y+=Math.sin(swing*Math.PI)*lift*(options.scale??scale);
        const pad=unit.pads?.[leg.id];
        if(pad)target.copy(pad);
        const bearing=unit.bearings?.[leg.id];
        if(bearing){
          for(let j=0;j<leg.joints.length;j++){
            const joint=leg.joints[j];
            for(let k=0;k<joint.axes.length;k++)joint.axes[k].angle=bearing.angles[j][k];
            orient(joint);
          }
        }else solve(leg,target);
        if(landed&&!leg.planted){
          leg.contactX=target.x;
          if(wall)stomp?.(target);
        }
      }
      leg.planted=landed&&grounded;
    }
    wasWalking=walking;
    head.bone.quaternion.copy(head.rest);
    if(beamTarget){
      head.bone.getWorldQuaternion(q);
      axis.copy(beamAxis).applyQuaternion(beam.getWorldQuaternion(delta)).applyQuaternion(q.invert());
      beam.getWorldPosition(a);
      b.subVectors(beamTarget,a).normalize().applyQuaternion(q);
      head.bone.quaternion.multiply(delta.setFromUnitVectors(axis,b));
    }
    group.updateMatrixWorld(true);
    skeleton.update();
    invertGroup.copy(group.matrixWorld).invert();
    armour?.update(unit,run,run.time,{limp:opts?.limp,picked:run.target?.id,charge:ignition.value,heat:descent.value,dead:unit.stoppedAt!=null});
    for(let i=0;i<5;i++)lamps[i].brightness=(.13+.48*ignition.value)*(armour?.alive??1);
    if(cutaway){if(!cutaway.visible)picked=null;cutaway.visible=false;}
    for(let i=0;i<legs.length;i++){
      const lamp=lamps[i+5],dead=opts?.limp?.has(legs[i].id);
      lamp.brightness=dead?0:.33+.18*descent.value+.23*ignition.value;
      if(options.widow){
        const socket=legs[i].id;
        const code='c01-leg-'+(socket[1]==='1'?'f':'r')+socket[0].toLowerCase();
        const active=!!unit.bearings?.[socket]&&run.target?.id===code;
        bearings.setColorAt(i,bearingHue.setRGB(active?.057:.37,active?4.6:.74,active?9:.38));
        lamp.color.setHex(active?0x6bffea:0xff7028);
        lamp.brightness=dead?0:active?1.3:.11;
        if(active&&!dead&&run.target.hp>0&&run.visible(run.actor,run.target)){
          cutaway.matrix.multiplyMatrices(invertGroup,lamp.bone.matrixWorld);
          cutaway.visible=true;cutaway.matrixWorldNeedsUpdate=true;
          if(picked!==socket){picked=socket;pickedAt=run.time;}
          section.clock.value=run.time;section.age.value=run.time-pickedAt;
        }
      }
      rel.multiplyMatrices(invertGroup,lamp.bone.matrixWorld);
      jointPose.multiplyMatrices(rel,lamp.local);
      if(dead)jointPose.makeScale(0,0,0);
      bearings.setMatrixAt(i,jointPose);
    }
    if(bearings.instanceColor)bearings.instanceColor.needsUpdate=true;
    bearings.instanceMatrix.needsUpdate=true;
    veil.update();
  }
  return {group,update,socket:inWorld,descent,ignition,materials,prepare(renderer){
    for(const texture of textures)renderer?.initTexture(texture);
    armour?.prepare(renderer);
    renderer?.initTexture(skeleton.boneTexture);
  },dispose(){
    armour?.dispose();colossi.delete(shade);veil.dispose();bearings.geometry.dispose();bearings.dispose();
    bezels.geometry.dispose();bezels.material.dispose();bezels.dispose();
    if(cutaway){cutaway.geometry.dispose();cutaway.material.dispose();}
    skeleton.dispose();
    for(const g of geometries)g.dispose();
    textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());
    under.geometry.dispose();under.material.dispose();eyes.geometry.dispose();eyes.dispose();glow.dispose();
    group.removeFromParent();
  }};
}
