import * as T from 'three';

const identity=new T.Matrix4(),up=new T.Vector3(0,1,0);
const leftLight=new T.Color(0x86ede7),rightLight=new T.Color(0xffdfa1);
const idle=new T.Color(0x9cc4cc),paper=new T.Color(0xfafff2);
const hands=['left','right'];
export const controllerTouch={reach:.5,offset:.072,radius:.011,contact:.014,release:.052,drag:.065};
const amber=new T.Color(0xffb164);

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
  test(ray,tip,out,previous){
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
    out.distance=distance;out.surface=this;out.point.copy(this.point);
    out.action=this.actionAt(u,v,previous?.surface===this?previous.action:undefined);
  }
  contact(tip,out,reach){
    const distance=this.signed(tip);
    if(distance<-.045||distance>reach||Math.abs(distance)>=Math.abs(out.distance))return;
    this.point.copy(tip).addScaledVector(this.normal,-distance);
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
function nearest(list,ray,tip,out,previous){
  out.distance=tip?Infinity:16;out.surface=null;out.action='';
  for(const surface of list)surface.test(ray,tip,out,previous);
  return out;
}
function handState(){
  return {source:null,ray:new T.Ray(),far:hit(),near:hit(),tip:new T.Vector3(),previousTip:new T.Vector3(),
    lockNormal:new T.Vector3(),lockPoint:new T.Vector3(),lockLocal:new T.Vector3(),lockOffset:0,
    laserHover:{surface:null,action:''},trigger:null,touchLock:false,hadTip:false,down:true,nativeDown:false,nativeEdge:false,hover:'',seen:false};
}
function isBareHand(source){
  if(!source?.hand)return false;
  const g=source.gamepad;
  return !g||((g.axes?.length??0)<2&&(g.buttons?.length??0)<2);
}
export function handTracking(xr){
  const session=xr.isPresenting&&xr.getSession();
  if(session)for(const source of session.inputSources)if(isBareHand(source))return true;
  return false;
}
export class HangarPointers{
  constructor(scene){
    this.hands={left:handState(),right:handState()};this.matrix=new T.Matrix4();
    this.part=new T.Object3D();this.center=new T.Vector3();this.finger=new T.Vector3();this.picked=hit();
    this.swept=hit();this.sample=new T.Vector3();this.triggerHit=hit();this.triggerRay=new T.Ray();
    this.tips=new T.Group();scene.add(this.tips);
    const dot=new T.SphereGeometry(controllerTouch.radius,8,6),ink=new T.MeshBasicMaterial({color:0xffb164,toneMapped:false});
    for(const side of hands){const tip=new T.Mesh(dot,ink);tip.visible=false;this.tips.add(tip);this.hands[side].dot=tip;}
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
    this.start=e=>{
      const h=this.hands[e.inputSource.handedness],frame=this.tracked;
      if(h?.source!==e.inputSource)return;
      h.nativeDown=true;h.nativeEdge=true;
      const pose=frame&&e.frame?.getPose(e.inputSource.targetRaySpace,frame.reference);
      if(!pose)return;
      this.matrix.fromArray(pose.transform.matrix).premultiply(frame.world);
      const ray=this.triggerRay;
      ray.origin.setFromMatrixPosition(this.matrix);ray.direction.set(0,0,-1).transformDirection(this.matrix);
      const picked=nearest(frame.surfaces,ray,null,this.triggerHit,h.laserHover);
      h.trigger={surface:picked.surface,action:picked.action,context:this.context};
    };
    this.end=e=>{const h=this.hands[e.inputSource.handedness];if(h?.source===e.inputSource)h.nativeDown=false;};
    this.blur=()=>{if(this.session.visibilityState!=='visible')this.reset();};
  }
  reset(){
    for(const side of hands){
      const h=this.hands[side];h.dot.visible=false;
      Object.assign(h,{source:null,hover:'',down:true,hadTip:false,touchLock:false,nativeEdge:false,nativeDown:false,trigger:null,laserDrag:null});
      h.laserHover.surface=null;h.laserHover.action='';
    }
    this.tracked=null;
    this.mesh.count=0;this.mesh.visible=false;this.action='';this.actionSource=null;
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
  contact(h,surfaces,context,changed,pressed){
    const {contact,release,drag,reach}=controllerTouch,close=h.near;
    close.distance=Infinity;close.surface=null;close.action='';
    for(const surface of surfaces)surface.contact?.(h.tip,close,reach);
    const lock=h.lockSurface;
    if(h.touchLock){
      const distance=lock.signed(h.tip);
      // A hand that travels through the glass must still withdraw from its front.
      if(distance>release||(!surfaces.includes(lock)&&h.tip.distanceTo(h.lockPoint)>.16))h.touchLock=false;
      else if(lock.drag&&h.lockContext===context&&surfaces.includes(lock)&&Math.abs(distance)<.075){
        // SORTIE-SKY-SHOP: a surface with a continuous list follows the finger.
        this.sample.copy(h.tip).applyMatrix4(lock.inverse);
        const dy=this.sample.y-h.lockLocal.y;
        if(Math.abs(dy)>=.002){lock.drag(dy,h.lockAction);h.lockLocal.copy(this.sample);}
      }else if(lock.scroll&&h.lockContext===context&&surfaces.includes(lock)&&Math.abs(distance)<.075){
        this.sample.copy(h.tip).applyMatrix4(lock.inverse);
        const dy=this.sample.y-h.lockLocal.y;
        if(Math.abs(dy)>=drag){
          const action=lock.scroll(Math.sign(dy),h.lockAction);
          h.lockLocal.copy(this.sample);
          if(action&&!this.action){this.action=action;this.actionSource=h.source;this.actionKind='scroll';}
        }
      }
    }
    if(!h.touchLock&&!pressed&&h.hadTip&&!changed){
      const hit=this.swept;hit.surface=null;hit.distance=Infinity;hit.action='';
      for(const surface of surfaces){
        if(!surface.contact)continue;
        const before=surface.signed(h.previousTip),after=surface.signed(h.tip);
        if(before<=contact||after>contact)continue;
        this.sample.copy(h.previousTip).lerp(h.tip,(before-contact)/(before-after));
        surface.contact(this.sample,hit,contact+.002);
      }
      if(hit.surface){
        h.touchLock=true;h.lockSurface=hit.surface;h.lockContext=context;h.lockAction=hit.action;
        h.lockPoint.copy(hit.point);if(hit.surface.inverse)h.lockLocal.copy(hit.point).applyMatrix4(hit.surface.inverse);
        if(hit.action&&!this.action){this.action=hit.action;this.actionSource=h.source;this.actionKind='touch';}
      }
    }
    h.previousTip.copy(h.tip);h.hadTip=true;
    return close;
  }
  update(xr,world,surfaces,context,controllers=false){
    this.bind(xr.isPresenting?xr.getSession():null);
    const frame=xr.isPresenting&&xr.getFrame();
    this.mesh.count=0;this.mesh.visible=false;this.action='';this.actionSource=null;this.actionKind='';
    if(!frame||this.session.visibilityState!=='visible'){this.reset();return;}
    const reference=xr.getReferenceSpace(),changed=this.context!==context;
    this.context=context;
    this.tracked={reference,world:world??identity,surfaces};
    for(const side of hands){const h=this.hands[side];h.seen=false;h.hover='';h.dot.visible=false;h.direct=false;}
    for(const source of this.session.inputSources){
      const side=source.handedness,h=this.hands[side];
      if(!h||h.seen||source.targetRayMode!=='tracked-pointer')continue;
      const pose=frame.getPose(source.targetRaySpace,reference);
      const joint=isBareHand(source)?source.hand?.get('index-finger-tip'):null;
      const tip=joint&&frame.getJointPose?.(joint,reference);
      if(!pose&&!tip)continue;
      h.seen=true;
      const fresh=h.source!==source;
      if(fresh){
        h.source=source;h.down=true;h.hadTip=false;h.touchLock=false;h.nativeDown=false;h.nativeEdge=false;
        h.trigger=null;h.laserHover.surface=null;h.laserHover.action='';
      }
      const matrix=world??identity;
      const b0=source.gamepad?.buttons?.[0];
      const pressed=!!(b0?.pressed||(b0?.value??0)>=.55||h.nativeDown);
      const click=!fresh&&!changed&&!h.down&&(pressed||h.nativeEdge);
      const trigger=h.trigger;
      const released=h.down&&!pressed;
      h.down=pressed;h.nativeEdge=false;h.trigger=null;
      let close=null,far=null;
      if(tip&&!controllers){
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
            if(close.action&&!this.action){this.action=close.action;this.actionSource=source;}
          }
        }
        h.previousTip.copy(h.tip);
      }
      if(!controllers)h.hadTip=!!tip;
      if(pose){
        this.matrix.fromArray(pose.transform.matrix).premultiply(matrix);
        h.ray.origin.setFromMatrixPosition(this.matrix);h.ray.direction.set(0,0,-1).transformDirection(this.matrix);
        far=nearest(surfaces,h.ray,null,h.far,changed?null:h.laserHover);
      }
      if(controllers){
        if(tip)h.tip.setFromMatrixPosition(this.matrix.fromArray(tip.transform.matrix)).applyMatrix4(matrix);
        else{
          const grip=source.gripSpace&&frame.getPose(source.gripSpace,reference);
          if(grip)this.matrix.fromArray(grip.transform.matrix).premultiply(matrix);
          else this.matrix.fromArray(pose.transform.matrix).premultiply(matrix);
          h.tip.set(0,0,-controllerTouch.offset).applyMatrix4(this.matrix);
        }
        close=this.contact(h,surfaces,context,changed,pressed);
      }
      const direct=controllers?!!(close?.surface||h.touchLock||
        far?.surface&&far.distance<=controllerTouch.reach):close?.surface&&close.distance<.075;
      h.direct=direct;
      if(controllers&&direct){h.dot.visible=true;h.dot.position.copy(h.tip);}
      const target=direct?close:far;
      h.hover=target?.action||'';
      h.laserHover.surface=direct?null:far?.surface;
      h.laserHover.action=direct?'':h.hover;
      const clicked=trigger?.context===context&&(!trigger.surface||surfaces.includes(trigger.surface))?trigger.action:h.hover;
      // SORTIE-SKY-SHOP: on a surface with a continuous list, a laser press on a card waits for the release:
      // moving while held drags the list (no click), releasing in place clicks the card.
      const drag=h.laserDrag;
      if(drag){
        if(drag.context!==context||!surfaces.includes(drag.surface)){h.laserDrag=null;}
        else if(pressed){
          if(far?.surface===drag.surface){
            const y=drag.surface.local.y,dy=y-drag.y;drag.y=y;drag.moved+=Math.abs(dy);
            if(drag.moved>.012&&dy)drag.surface.drag(dy,drag.action);
          }
        }else{
          h.laserDrag=null;
          if(drag.moved<=.012&&!this.action){this.action=drag.action;this.actionSource=source;this.actionKind='laser';}
        }
      }else if(!direct&&!h.touchLock&&click&&clicked&&!this.action){
        if(pressed&&far?.surface?.drag&&/^(?:part|duel|teaser|invite|orders|training|mail)\//.test(clicked))h.laserDrag={surface:far.surface,y:far.surface.local.y,action:clicked,moved:0,context};
        else{this.action=clicked;this.actionSource=source;this.actionKind='laser';}
      }
      if(released&&!pressed&&h.laserDrag&&!drag)h.laserDrag=null;
      const light=controllers?amber:side==='left'?leftLight:rightLight;
      if(pose&&!direct){
        const len=far.surface?far.distance:1.45;
        this.center.copy(h.ray.origin).addScaledVector(h.ray.direction,len*.5);
        this.segment(this.center,h.ray.direction,.002+.0005*len,len,h.hover?light:idle);
      }
      if(target?.surface&&(!controllers||!direct)){
        const radius=direct ? .009 : .009+Math.min(.021,far.distance*.002);
        this.center.copy(target.point).addScaledVector(target.surface.normal,.004);
        this.segment(this.center,target.surface.normal,radius,.003,h.hover?(pressed||h.touchLock?paper:light):idle);
      }
    }
    for(const side of hands){const h=this.hands[side];if(!h.seen){h.source=null;h.hadTip=false;}}
    if(this.mesh.count){this.mesh.visible=true;this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor.needsUpdate=true;}
  }
  dispose(){
    this.bind(null);this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();
    this.tips.removeFromParent();this.tips.children[0].geometry.dispose();this.tips.children[0].material.dispose();
  }
}
