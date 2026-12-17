import * as T from 'three';

const identity=new T.Matrix4(),up=new T.Vector3(0,1,0);
const leftLight=new T.Color(0x86ede7),rightLight=new T.Color(0xffdfa1);
const idle=new T.Color(0x9cc4cc),paper=new T.Color(0xfafff2);
const hands=['left','right'];

// The painted face and its interactive rectangle share the same transform and UVs.
export class HangarSurface{
  constructor(object,width,height,actionAt){
    this.object=object;this.width=width;this.height=height;this.actionAt=actionAt;
    this.inverse=new T.Matrix4();this.normal=new T.Vector3();this.point=new T.Vector3();
    this.local=new T.Vector3();this.sync();
  }
  sync(){
    this.object.updateWorldMatrix(true,false);
    this.inverse.copy(this.object.matrixWorld).invert();
    this.normal.setFromMatrixColumn(this.object.matrixWorld,2).normalize();
    this.offset=this.normal.dot(this.point.setFromMatrixPosition(this.object.matrixWorld));
  }
  signed(point){return this.normal.dot(point)-this.offset;}
  test(ray,tip,out){
    let distance;
    if(tip){
      distance=this.signed(tip);
      if(distance<-.04||distance>.095||Math.abs(distance)>=Math.abs(out.distance))return;
      this.point.copy(tip).addScaledVector(this.normal,-distance);
    }else{
      const facing=ray.direction.dot(this.normal);
      if(facing>=-.012)return;
      distance=-this.signed(ray.origin)/facing;
      if(distance<.014||distance>=out.distance)return;
      ray.at(distance,this.point);
    }
    this.local.copy(this.point).applyMatrix4(this.inverse);
    const u=this.local.x/this.width+.5,v=this.local.y/this.height+.5;
    if(u<0||v<0||u>1||v>1)return;
    out.distance=distance;out.surface=this;out.point.copy(this.point);out.action=this.actionAt(u,v);
  }
}

export function boardSurface(board){
  const {width,height}=board.mesh.geometry.parameters;
  return new HangarSurface(board.mesh,width,height,(u,v)=>board.actionAt(u,v));
}

const hit=()=>({distance:16,point:new T.Vector3(),surface:null,action:''});
function nearest(list,ray,tip,out){
  out.distance=tip?Infinity:16;out.surface=null;out.action='';
  for(const surface of list)surface.test(ray,tip,out);
  return out;
}
function handState(){
  return {source:null,ray:new T.Ray(),far:hit(),near:hit(),tip:new T.Vector3(),previousTip:new T.Vector3(),
    lockNormal:new T.Vector3(),lockPoint:new T.Vector3(),lockOffset:0,touchLock:false,hadTip:false,down:true,nativeDown:false,nativeEdge:false,hover:'',seen:false};
}
export function handTracking(xr){
  const session=xr.isPresenting&&xr.getSession();
  if(session)for(const source of session.inputSources)if(source.hand)return true;
  return false;
}
export class HangarPointers{
  constructor(scene){
    this.hands={left:handState(),right:handState()};this.matrix=new T.Matrix4();
    this.part=new T.Object3D();this.center=new T.Vector3();this.finger=new T.Vector3();this.picked=hit();
    const geometry=new T.CylinderGeometry(1,1,1,8);
    const material=new T.ShaderMaterial({toneMapped:false,transparent:true,depthWrite:false,
      vertexShader:`
        varying vec3 ink,world,nrm;varying vec2 disc;varying float spot;
        void main(){
          mat4 pose=modelMatrix*instanceMatrix;
          vec4 p=pose*vec4(position,1.);world=p.xyz;ink=instanceColor;
          nrm=mat3(normalize(pose[0].xyz),normalize(pose[1].xyz),normalize(pose[2].xyz))*normal;
          disc=position.xz;spot=float(length(pose[1].xyz)<length(pose[0].xyz));
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 ink,world,nrm;varying vec2 disc;varying float spot;
        void main(){
          float core=abs(dot(normalize(nrm),normalize(cameraPosition-world)));
          float face=length(disc);
          float ring=smoothstep(.51,.68,face)*(1.-smoothstep(.85,1.,face));
          float dotCenter=1.-smoothstep(.15,.36,face);
          float light=mix(core, max(ring,dotCenter),spot);
          vec3 color=ink*(.45+.65*light)+vec3(.30)*pow(light,5.);
          gl_FragColor=vec4(color,mix(.14,.96,light));
          #include <colorspace_fragment>
        }`});
    this.mesh=new T.InstancedMesh(geometry,material,8);
    this.mesh.name='hangar-laser-pointers';this.mesh.count=0;this.mesh.frustumCulled=false;
    this.mesh.renderOrder=12;this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.setColorAt(0,idle);this.mesh.instanceColor.setUsage(T.DynamicDrawUsage);scene.add(this.mesh);
    this.start=e=>{const h=this.hands[e.inputSource.handedness];if(h?.source===e.inputSource){h.nativeDown=true;h.nativeEdge=true;}};
    this.end=e=>{const h=this.hands[e.inputSource.handedness];if(h?.source===e.inputSource)h.nativeDown=false;};
    this.blur=()=>{if(this.session.visibilityState!=='visible')this.reset();};
  }
  reset(){
    for(const side of hands)Object.assign(this.hands[side],{source:null,hover:'',down:true,hadTip:false,touchLock:false,nativeEdge:false,nativeDown:false});
    this.mesh.count=0;this.mesh.visible=false;this.action='';
  }
  bind(session){
    if(this.session===session)return;
    for(const [type,fn] of [['selectstart',this.start],['selectend',this.end],['visibilitychange',this.blur]]){
      this.session?.removeEventListener(type,fn);session?.addEventListener(type,fn);
    }
    this.session=session;this.reset();
  }
  pick(ray,surfaces){return nearest(surfaces,ray,null,this.picked).action;}
  segment(center,direction,radius,length,color){
    const part=this.part,i=this.mesh.count++;
    part.position.copy(center);part.quaternion.setFromUnitVectors(up,direction);
    part.scale.set(radius,length,radius);part.updateMatrix();
    this.mesh.setMatrixAt(i,part.matrix);this.mesh.setColorAt(i,color);
  }
  update(xr,world,surfaces,context){
    this.bind(xr.isPresenting?xr.getSession():null);
    const frame=xr.isPresenting&&xr.getFrame();
    this.mesh.count=0;this.mesh.visible=false;this.action='';
    if(!frame||this.session.visibilityState!=='visible'){this.reset();return;}
    const reference=xr.getReferenceSpace(),changed=this.context!==context;
    this.context=context;
    for(const side of hands){const h=this.hands[side];h.seen=false;h.hover='';}
    for(const source of this.session.inputSources){
      const side=source.handedness,h=this.hands[side];
      if(!h||h.seen||source.targetRayMode!=='tracked-pointer')continue;
      const pose=frame.getPose(source.targetRaySpace,reference);
      const joint=source.hand?.get('index-finger-tip');
      const tip=joint&&frame.getJointPose?.(joint,reference);
      if(!pose&&!tip)continue;
      h.seen=true;
      const fresh=h.source!==source;
      if(fresh){
        h.source=source;h.down=true;h.hadTip=false;h.touchLock=false;h.nativeDown=false;h.nativeEdge=false;
      }
      const matrix=world??identity;
      const pressed=!!(source.gamepad?.buttons[0]?.pressed||h.nativeDown);
      const click=!fresh&&!changed&&!h.down&&(pressed||h.nativeEdge);
      h.down=pressed;h.nativeEdge=false;
      let close=null,far=null;
      if(tip){
        h.tip.setFromMatrixPosition(this.matrix.fromArray(tip.transform.matrix)).applyMatrix4(matrix);
        const distal=source.hand.get('index-finger-phalanx-distal');
        const knuckle=distal&&frame.getJointPose(distal,reference);
        if(knuckle){
          this.center.setFromMatrixPosition(this.matrix.fromArray(knuckle.transform.matrix)).applyMatrix4(matrix);
          this.finger.subVectors(h.tip,this.center);const length=this.finger.length();
          if(length>.001){
            this.center.lerp(h.tip,.5);this.finger.multiplyScalar(1/length);
            this.segment(this.center,this.finger,.004,length,idle);
          }
        }
        this.segment(h.tip,up,.0065,.010,side==='left'?leftLight:rightLight);
        close=nearest(surfaces,null,h.tip,h.near);
        if(h.touchLock){
          const withdrew=h.lockNormal.dot(h.tip)-h.lockOffset>.053;
          // A newly opened desk can sit behind the previous, now invisible, menu.
          const movedClear=h.tip.distanceToSquared(h.lockPoint)>.055**2&&
            (!close.surface||((h.lockSurface!==close.surface||h.lockContext!==context)&&close.distance>.045));
          if(withdrew||movedClear)h.touchLock=false;
        }
        if(close.surface&&!h.touchLock&&!pressed&&!changed&&h.hadTip){
          const threshold=T.MathUtils.clamp(tip.radius||.008,.004,.015)+.003;
          if(close.distance<=threshold&&close.surface.signed(h.previousTip)>threshold){
            h.touchLock=true;h.lockPoint.copy(h.tip);h.lockSurface=close.surface;h.lockContext=context;
            h.lockNormal.copy(close.surface.normal);h.lockOffset=close.surface.offset;
            if(close.action&&!this.action)this.action=close.action;
          }
        }
        h.previousTip.copy(h.tip);
      }
      h.hadTip=!!tip;
      if(pose){
        this.matrix.fromArray(pose.transform.matrix).premultiply(matrix);
        h.ray.origin.setFromMatrixPosition(this.matrix);h.ray.direction.set(0,0,-1).transformDirection(this.matrix);
        far=nearest(surfaces,h.ray,null,h.far);
      }
      const direct=close?.surface&&close.distance<.075;
      const target=direct?close:far;
      h.hover=target?.action||'';
      if(!direct&&!h.touchLock&&click&&h.hover&&!this.action)this.action=h.hover;
      const light=side==='left'?leftLight:rightLight;
      if(pose&&!direct){
        const len=far.surface?far.distance:1.45;
        this.center.copy(h.ray.origin).addScaledVector(h.ray.direction,len*.5);
        this.segment(this.center,h.ray.direction,.002+.0005*len,len,h.hover?light:idle);
      }
      if(target?.surface){
        const radius=direct ? .009 : .009+Math.min(.021,far.distance*.002);
        this.center.copy(target.point).addScaledVector(target.surface.normal,.004);
        this.segment(this.center,target.surface.normal,radius,.003,h.hover?(pressed||h.touchLock?paper:light):idle);
      }
    }
    for(const side of hands){const h=this.hands[side];if(!h.seen){h.source=null;h.hadTip=false;}}
    if(this.mesh.count){this.mesh.visible=true;this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor.needsUpdate=true;}
  }
  dispose(){this.bind(null);this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();}
}
