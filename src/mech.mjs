import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {parts} from './parts.mjs';
import {flightEnamel} from './enamel.mjs';
const loader=new GLTFLoader(),cache=new Map();
const url=id=>new URL('../assets/models/'+id+'.glb',import.meta.url).href;
function exhaust(){
  const points=[],coords=[],indices=[];
  for(const nozzle of [-.86,.86]){
    const start=points.length/3;
    for(let j=0;j<=6;j++)for(const edge of [-1,1]){
      points.push(nozzle,0,0);coords.push(edge,j/6);
    }
    for(let j=0;j<6;j++){
      const i=start+j*2;indices.push(i,i+1,i+2,i+1,i+3,i+2);
    }
    // A radial sprite gives the nozzle a soft light even straight down the exhaust axis.
    const i=points.length/3;
    for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]]){points.push(nozzle,0,0);coords.push(x,2+y*.5);}
    indices.push(i,i+1,i+2,i+1,i+3,i+2);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));g.setIndex(indices);
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    uniforms:{plumeLength:{value:1},plumeWidth:{value:1},burn:{value:0},thrustAxis:{value:new T.Vector3(0,0,1)}},
    vertexShader:`uniform float plumeLength,plumeWidth;uniform vec3 thrustAxis;varying vec2 vUv;
      void main(){vUv=uv;vec3 anchor=(modelViewMatrix*vec4(position,1.)).xyz;
        if(uv.y>1.)anchor.xy+=vec2(uv.x,(uv.y-2.)*2.)*.48*plumeWidth;
        else{vec3 axis=mat3(modelViewMatrix)*thrustAxis;vec2 side=vec2(-axis.y,axis.x);
          side=length(side)>.001?normalize(side):vec2(1.,0.);
          float w=(.33+.22*sin(uv.y*3.14159))*(1.-.91*uv.y)*plumeWidth;
          anchor+=axis*(uv.y*plumeLength);anchor.xy+=side*uv.x*w;}
        gl_Position=projectionMatrix*vec4(anchor,1.);}`,
    fragmentShader:`varying vec2 vUv;uniform float burn;
      void main(){bool nozzle=vUv.y>1.;float t=nozzle?0.:vUv.y;
        float radius=nozzle?length(vec2(vUv.x,(vUv.y-2.)*2.)):abs(vUv.x);
        float soft=max(0.,1.-radius*radius);float alpha=soft*soft*pow(1.-t,1.35)*burn;
        vec3 plasma=mix(vec3(.12,.45,.97),vec3(.69,.98,1.),soft*(1.-t));
        gl_FragColor=vec4(plasma,alpha*(nozzle?.40:.70));}`});
  const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.visible=false;mesh.position.set(0,5.7,1.1);return mesh;
}
export function loadPart(id){
  if(!cache.has(id))cache.set(id,loader.loadAsync(url(id)).then(g=>{
    if(id!=='legacy-dump')g.scene.traverse(o=>{if(o.userData.attachment)g.scene.userData.attachment=o.userData.attachment;if(o.isMesh)o.material=flightEnamel(o.material);});return g.scene;}).catch(e=>{cache.delete(id);throw e;}));
  return cache.get(id);
}
export class Mechanism{
  constructor(root,paint){
    this.root=root;this.joints={};this.mats=[];this.mounts={};this.bases={};this.version=0;
    root.traverse(o=>{
      if(o.isBone){const name=o.userData.name||o.name;this.joints[name]=o;this.bases[name]=o.quaternion.clone();}
      if(o.isMesh){o.frustumCulled=false;o.material=flightEnamel(o.material,paint);this.mats.push(o.material);}
    });
    root.updateMatrixWorld(true);
    for(const side of ['ra','la','rs','ls']){
      const bone=this.joints['socket_'+side];if(!bone)throw Error('누락된 기체 소켓 '+side);
      const socket=new T.Group();socket.name='mount_'+side;
      socket.quaternion.copy(bone.getWorldQuaternion(new T.Quaternion()).invert()).multiply(root.getWorldQuaternion(new T.Quaternion()));
      bone.add(socket);this.mounts[side]=socket;
    }
    this.jet=exhaust();this.root.add(this.jet);
  }
  static async create(profile){
    const model=await loadPart('legacy-dump');const m=new Mechanism(cloneRig(model),profile.paint);
    await m.assemble(profile.assembly);m.reset();return m;
  }
  paint(p){for(const m of this.mats)for(const [k,v] of Object.entries(p))m.userData.paint[k].value.set(v);}
  async assemble(a){
    const revision=++this.version;
    const loaded=await Promise.all(Object.keys(this.mounts).map(async s=>[s,a[s]?await loadPart(a[s]):null]));
    if(this.version!==revision)return;
    for(const [s,template] of loaded){
      const mount=this.mounts[s];mount.clear();if(!template)continue;
      const model=template.clone(true),part=parts[a[s]],size=part.size;
      model.name=part.id;model.scale.setScalar(size);
      const anchor=template.userData.attachment;
      if(anchor){model.position.fromArray(anchor).multiplyScalar(-size);
        if(s.endsWith('a')){model.position.x+=s==='ra'?.13:-.13;model.position.z-=.17;}
        else model.position.y+=.045;
      }else model.position.set(0,s.endsWith('s')?.38:-.15,s.endsWith('s')?.10:-size*.21);
      mount.add(model);
    }
  }
  pose(name,x=0,y=0,z=0){
    const b=this.joints[name];if(!b)return;
    b.quaternion.copy(this.bases[name]);b.rotateX(x);b.rotateY(y);b.rotateZ(z);
  }
  reset(){this.root.position.set(0,0,0);this.root.rotation.set(0,0,0);this.jet.visible=false;
    for(const [k,q] of Object.entries(this.bases))this.joints[k].quaternion.copy(q);
    this.pose('spine',-.06,-.035);this.pose('upper_R',-.15,0,-.11);this.pose('upper_L',-.10,0,.12);
    this.pose('fore_R',-.30);this.pose('fore_L',-.21);this.pose('thigh_R',.11,0,-.06);this.pose('thigh_L',.045,0,.065);
    this.pose('shin_R',-.15);this.pose('shin_L',-.105);this.pose('foot_R',.04);this.pose('foot_L',.055);}
  animate(run,t){
    const p=run.p,spd=Math.hypot(p.vx,p.vz),speed=run.stats.speed;
    const lean=Math.min(.33,spd/speed*.13),stride=Math.sin(t*7)*Math.min(.12,spd/speed*.10);
    const swing=run.core.swings[1],brace=run.core.braces[0]??run.core.braces[2]??run.core.braces[3];
    const twist=swing?(swing.phase==='windup'?-.47*swing.phaseT:swing.phase==='active'?-.47+.99*swing.phaseT:.52*(1-swing.phaseT))*swing.strokeSign:0;
    const kick=brace?(brace.phase==='windup'?.19*brace.phaseT:.35*(1-brace.phaseT)):0;
    this.root.position.set(p.x,p.y-5.2,p.z);
    const lateral=p.vx*Math.cos(p.bodyYaw)+p.vz*Math.sin(p.bodyYaw),forward=p.vx*Math.sin(p.bodyYaw)-p.vz*Math.cos(p.bodyYaw);
    const lower=spd>4?Math.atan2(lateral,Math.max(speed*.38,Math.abs(forward)))*.30:0;
    this.root.rotation.y=-p.bodyYaw-lower;this.pose('pelvis',0,0,-lateral/speed*.04);
    this.pose('head',-p.pitch*.36,-lower*.35);
    this.pose('pack',p.ab?-.10:0);
    this.pose('spine',-.09-lean+kick,lower+twist);
    this.pose('upper_R',-.14-(run.racks[0].cool>.08?.11:0));this.pose('upper_L',swing?-.66:0,0,twist*1.6);
    this.pose('fore_R',-.23-(run.racks[0].cool>.08?.18:0));this.pose('fore_L',swing?-.62:-.10);
    this.pose('hand_R',run.racks[0].cool>.08?.12:0);this.pose('hand_L',swing?-.22:0);
    this.pose('shoulder_R',-.06,0,-lean*.18);this.pose('shoulder_L',-.06,0,lean*.18);
    this.pose('foot_R',-lean*.52+stride*.32);this.pose('foot_L',-lean*.52-stride*.32);
    this.pose('thigh_L',lean+stride);this.pose('thigh_R',lean-stride);this.pose('shin_L',lean*.7-stride);this.pose('shin_R',lean*.7+stride);
    this.jet.visible=spd>1.6||p.vy>2||p.charging>0;
    if(this.jet.visible){const jet=this.jet.material.uniforms;
      jet.plumeLength.value=p.charging?1.4:Math.min(11,.55+spd/speed*3+Math.max(0,p.vy)/10);
      jet.plumeWidth.value=p.ab?1.55:1;jet.burn.value=p.charging?.28+.55*(1-p.charging/.7):Math.min(1,.17+spd/speed*.57+Math.max(0,p.vy)/38);
      if(spd<3&&Math.abs(p.vy)<3)jet.thrustAxis.value.set(0,0,1);
      else{const a=p.bodyYaw+lower,c=Math.cos(a),s=Math.sin(a);jet.thrustAxis.value.set(-p.vx*c-p.vz*s,-Math.max(0,p.vy),p.vx*s-p.vz*c).normalize();}}
  }
}
