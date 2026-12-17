import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {flightEnamel} from './enamel.mjs';
import {loadPart} from './mech.mjs';
import {terrainHeight,unitTypes} from './field.mjs';

const item=new T.Object3D(),tint=new T.Color(),a=new T.Matrix4(),b=new T.Matrix4(),offset=new T.Matrix4(),anchor=new T.Vector3();
const attachments={spam:[['tk-01','socket_ra',1.20]],wall:[['gr-01','socket_ls',2.35]],ace:[['jb-02','socket_la',1.86],['tk-01','socket_ra',1.65]]};

const colors={spam:'#ac6a50',wall:'#a9a596',ace:'#8586a4',drone:'#bd8668',courier:'#859d9e',boss:'#bf6450'};
function fleetMaterial(source,texture,kind){
  const material=flightEnamel(source,{armor:colors[kind],trim:'#414c55',light:kind==='ace'?'#dbb776':'#f4aa68'}),enamel=material.onBeforeCompile;
  material.onBeforeCompile=shader=>{
    enamel(shader);shader.uniforms.fleetBones={value:texture};
    shader.vertexShader=`attribute vec4 skinIndex;uniform highp sampler2D fleetBones;
      mat4 bonePose(){
        int x=int(skinIndex.x+.5)*4;int y=gl_InstanceID;
        return mat4(texelFetch(fleetBones,ivec2(x,y),0),texelFetch(fleetBones,ivec2(x+1,y),0),
          texelFetch(fleetBones,ivec2(x+2,y),0),texelFetch(fleetBones,ivec2(x+3,y),0));
      }\n`+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\n mat4 articulated=bonePose();objectNormal=mat3(articulated)*objectNormal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n transformed=(articulated*vec4(transformed,1.)).xyz;');
  };
  material.customProgramCacheKey=()=> 'gulf-fleet-enamel-pose-1';return material;
}

class Squad{
  constructor(root,kind,skin,height,parent){
    this.kind=kind;this.root=root;this.skin=skin;this.height=height;this.bones=skin.skeleton.bones;
    this.joints=new Map(this.bones.map(bone=>[bone.userData.name||bone.name,bone]));
    this.base=new Map(this.bones.map(bone=>[bone,bone.quaternion.clone()]));
    this.floats=this.bones.length*16;const max=kind==='boss'||kind==='ace'||kind==='courier'?1:kind==='wall'?2:18;
    this.texture=new T.DataTexture(new Float32Array(max*this.floats),this.bones.length*4,max,T.RGBAFormat,T.FloatType);
    this.texture.minFilter=this.texture.magFilter=T.NearestFilter;this.texture.generateMipmaps=false;this.texture.needsUpdate=true;
    this.mesh=new T.InstancedMesh(skin.geometry,fleetMaterial(skin.material,this.texture,kind),max);
    this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.name='contacts-'+kind;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);parent.add(this.mesh);
  }
  pose(name,x,y=0,z=0){
    const joint=this.joints.get(name);if(!joint)return;
    joint.quaternion.copy(this.base.get(joint));if(x)joint.rotateX(x);if(y)joint.rotateY(y);if(z)joint.rotateZ(z);
  }
  place(u,run,gear){
    const i=this.mesh.count;if(i>=this.mesh.instanceMatrix.count)return;
    const kind=this.kind,time=run.time,cyc=time*(kind==='ace'?5.0:2.5)+u.id;
    if(kind==='boss'){
      for(const [side,sign] of [['R',1],['L',-1]]){
        this.pose('upper_'+side,-.08-(u.wind?.44:0),.08*Math.cos(cyc)*sign,-.08*sign);
        this.pose('claw_'+side,(u.wind?-.36:.16)*sign,.12*Math.sin(cyc+sign),.10*sign);
        this.pose('jaw_'+side,u.wind?.43:.06+.05*Math.sin(cyc+sign));
        for(let n=0;n<3;n++){
          const gait=cyc+n*2.1+sign*1.4;
          this.pose('leg_'+side+n,.08*Math.cos(gait),.06*Math.sin(gait)*sign,.05*Math.sin(gait)*sign);
          this.pose('knee_'+side+n,-.08-.12*Math.max(0,Math.sin(gait)),0,.07*Math.cos(gait)*sign);
        }
      }
      for(let j=0;j<3;j++)this.pose('tail_'+j,.08*Math.sin(time*2+j)-.04,.05*Math.sin(time+j));
    }else if(kind==='drone'||kind==='courier'){
      this.pose('rotor_L',.05*Math.sin(cyc),0,.09);this.pose('rotor_R',.05*Math.sin(cyc+1),0,-.09);
    }else{
      const stride=u.stun?0:kind==='wall'?.07:.17;
      this.pose('spine',u.stun?.16:-.10,Math.sin(cyc*.50)*.09);
      this.pose('upper_R',-.38-(u.wind?.33:0));this.pose('fore_R',-.31);this.pose('upper_L',kind==='ace'&&u.wind?-.70:.09);
      this.pose('thigh_R',Math.sin(cyc)*stride);this.pose('thigh_L',-Math.sin(cyc)*stride);
      this.pose('shin_R',.12+Math.max(0,-Math.sin(cyc))*stride);this.pose('shin_L',.12+Math.max(0,Math.sin(cyc))*stride);
    }
    this.root.updateMatrixWorld(true);this.skin.skeleton.update();
    this.texture.image.data.set(this.skin.skeleton.boneMatrices,i*this.floats);
    const size=unitTypes[kind].size,floor=terrainHeight(u.x,u.z);
    item.position.set(u.x,Math.max(floor,u.y-size*.55),u.z);
    const slip=u.dodge?Math.max(-1,Math.min(1,u.evasionX*Math.cos(u.yaw)+u.evasionZ*Math.sin(u.yaw))):0;
    item.rotation.set(u.rush?-.22:0,-u.yaw,(kind==='drone'||kind==='courier'?.10*Math.sin(cyc):0)-slip*.30,'YXZ');
    const scale=size/this.height;item.scale.setScalar(scale);
    if(kind==='wall'){item.scale.x*=1.22;item.scale.z*=1.08;}
    if(kind==='ace')item.scale.x*=.91;
    item.updateMatrix();this.mesh.setMatrixAt(i,item.matrix);
    this.mesh.setColorAt(i,tint.set(u.flash?0xffc091:u.stun?0xe39276:kind==='ace'?0xafb6e4:kind==='courier'?0xa4cbd1:0xffffff));
    for(const [id,socket,extent] of attachments[kind]||[]){
      const tag=this.joints.get(socket),g=gear[id];if(!tag||!g||g.count>=g.instanceMatrix.count)continue;
      tag.getWorldPosition(anchor);
      // The socket follows a posed arm. Mesh forward follows the corresponding bone's rest-relative rotation.
      a.makeTranslation(anchor.x,anchor.y,anchor.z);
      const bone=this.bones.indexOf(tag);b.fromArray(this.skin.skeleton.boneMatrices,bone*16);b.setPosition(0,0,0);
      a.multiply(b);offset.makeScale(extent,extent,extent);a.multiply(offset);a.premultiply(item.matrix);
      if(g.userData.attachment){const t=g.userData.attachment;offset.makeTranslation(-t[0],-t[1],-t[2]);a.multiply(offset);}g.setMatrixAt(g.count++,a);
    }
    this.mesh.count++;
  }
  flush(){if(!this.mesh.count)return;this.texture.needsUpdate=true;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;}
}

export class Fleet{
  static async load(parent){
    const gltf=await new GLTFLoader().loadAsync('./assets/units/port-fleet.glb'),squads={},gear={};
    gltf.scene.traverse(o=>{
      const kind=o.userData.frameId;if(!kind)return;
      let skin;o.traverse(m=>{if(m.isSkinnedMesh)skin=m;});
      if(!skin)throw new Error('관절 메시 누락 '+kind);
      squads[kind]=new Squad(o,kind,skin,o.userData.nativeHeight,parent);
    });
    for(const key of Object.keys(unitTypes))if(!squads[key])throw new Error('기체 조립표 누락 '+key);
    await Promise.all(['tk-01','gr-01','jb-02'].map(async id=>{
      const source=await loadPart(id);let mesh;source.traverse(m=>{if(m.isMesh)mesh=m;});
      const inst=new T.InstancedMesh(mesh.geometry,mesh.material,18);inst.count=0;inst.frustumCulled=false;
      inst.userData.attachment=source.userData.attachment;inst.instanceMatrix.setUsage(T.DynamicDrawUsage);parent.add(inst);gear[id]=inst;
    }));
    return new Fleet(squads,gear);
  }
  constructor(squads,gear){this.squads=squads;this.gear=gear;}
  draw(run){
    for(const s of Object.values(this.squads))s.mesh.count=0;for(const g of Object.values(this.gear))g.count=0;
    for(const u of run.units)if(u.hp>0&&Math.hypot(u.x-run.p.x,u.z-run.p.z)<430)this.squads[u.kind].place(u,run,this.gear);
    for(const s of Object.values(this.squads))s.flush();for(const g of Object.values(this.gear))if(g.count)g.instanceMatrix.needsUpdate=true;
  }
}
