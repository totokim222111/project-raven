import {prepareCanvas} from './xr-budget.mjs';
import {renderStereoScene} from './xr-resources.mjs';
import {drawPlain,hallAir} from './plain-tone.mjs';
import {pace} from './frame-budget.mjs';
import * as T from 'three';
import {berths,offices,stations,newWalk,nearbyStation,walkFloor,visitStation,moveRavenFloor,walkRavenFloor,ravenSnap} from '../engine/hangar-floor.mjs';
import {MissionBoard} from './mission-board.mjs';
import {partBoard} from '../ui/part-board.mjs';
import {HangarPointers,HangarSurface,boardSurface,handTracking} from './hangar-pointer.mjs';
import {buildHall,hangarFinishes,hallMaterial} from './hangar-hall.mjs';
import {displayFrame} from './mission-bay.mjs';
import {berthBuffers,berthedHull} from './hangar-models.mjs';
import {mountArmor,releaseArmor} from './articulated-armor.mjs';
import {RavenWorkshop,inspectRavenRig,disposeModules} from './raven-workshop.mjs';
import {frontEpoch,frontYaw} from './xr-front.mjs';

const white=0xffe6b3;
const consoleHullX=3.2;
function sign(width,height,title,sub='',color='#b7f1d6'){
  const c=document.createElement('canvas');c.width=1024;c.height=sub?242:122;
  const g=c.getContext('2d');
  g.fillStyle='#162c33';g.fillRect(0,0,c.width,c.height);g.fillStyle=color;g.fillRect(0,0,13,c.height);
  g.font='bold '+(sub?75:65)+'px "Malgun Gothic",sans-serif';g.fillText(title,41,sub?100:86,946);
  if(sub){g.font='47px "Malgun Gothic",sans-serif';g.fillStyle='#d8dfd8';g.fillText(sub,43,193,944);}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  return new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:t,toneMapped:false,side:T.DoubleSide}));
}
export class FleetHangar{
  constructor(single=false){
    this.single=single;
    this.scene=new T.Scene();this.scene.name='fleet-hangar';this.scene.background=new T.Color(0xb9d6dc);
    this.camera=new T.PerspectiveCamera(68,1,.12,115);
    this.tracking=new T.Group();this.tracking.add(this.camera);this.scene.add(this.tracking);
    this.floor=newWalk();this.hulls=[];this.forward=new T.Vector3();
    this.physical=new T.Vector3();this.previousHead=new T.Vector3();this.axis=new T.Vector3();
    this.heading=0;this.physicalYaw=0;this.alignedYaw=0;this.angleOffset=0;this.closed=false;
    this.finishes=hangarFinishes();this.room=hallMaterial(this.finishes);this.armor=hallMaterial(this.finishes,true);
    this.hall=buildHall(this.scene,this.room,single);
    this.scene.add(new T.HemisphereLight(0xe4f4ff,0x849085,2.1));
    const sun=new T.DirectionalLight(0xffe3b2,2.45);sun.position.set(-20,30,-11);this.scene.add(sun);
    this.dispatch=new MissionBoard(false,single);this.board=this.dispatch.mesh;
    this.board.material.depthTest=this.board.material.depthWrite=false;this.board.renderOrder=9;
    this.stand=new T.Group();this.stand.add(this.board);this.scene.add(this.stand);
    const bezel=new T.Mesh(new T.BoxGeometry(2.50,1.49,.072),new T.MeshStandardMaterial({color:0x344851,metalness:.45,roughness:.46}));
    bezel.material.depthTest=bezel.material.depthWrite=false;bezel.renderOrder=8;
    this.bezel=bezel;bezel.position.z=-.053;this.stand.add(bezel);this.stand.visible=false;
    if(single){
      Object.assign(this.floor,{x:0,z:0,yaw:0,pitch:0});
      this.panelTargets=[boardSurface(this.dispatch)];
      this.pointers=new HangarPointers(this.scene);this.stand.visible=true;
      this.bezel.visible=false;
      this.resetTracking=()=>{this.calibrated=false;};
      this.ready=Promise.resolve();
      return;
    }
    this.entrance=sign(4.8,1.01,'01–09    기체 정비      ↑   작전실','좌현  01 · 03 · 05 · 07 · 09      우현  02 · 04 · 06 · 08');
    this.entrance.position.set(0,3.64,-1.45);this.scene.add(this.entrance);
    this.selection=sign(1.38,.23,'출격 지정','','#91f4bd');this.scene.add(this.selection);
    this.rail=new MissionBoard(true);this.scene.add(this.rail.mesh);this.rail.mesh.visible=false;
    this.panelTargets=[boardSurface(this.dispatch)];this.railSurface=boardSurface(this.rail);
    this.stations=stations.map(s=>{
      const face=new T.Object3D(),a=s.side?-s.side*1.02:0;
      face.rotation.y=a;face.position.set(s.deskX+.11*Math.sin(a),1.24,s.deskZ+.11*Math.cos(a));
      const action='station:'+s.id;
      return new HangarSurface(face,1.80,.674,()=>action);
    });
    this.aisleTargets=[this.railSurface,...this.stations];
    this.pointers=new HangarPointers(this.scene);
    this.halo=new T.Mesh(new T.RingGeometry(.62,.70,40),new T.MeshBasicMaterial({color:white,side:T.DoubleSide,toneMapped:false}));
    this.halo.rotation.x=-Math.PI/2;this.scene.add(this.halo);
    this.ray=new T.Raycaster();this.cursor=new T.Vector2();
    this.focus=offices[0];this.resetTracking=()=>{this.calibrated=false;};
    this.ready=berthBuffers().then(buffers=>{
      if(this.closed)return;
      for(const [i,b] of berths.entries()){
        const h=berthedHull(buffers[i],this.armor);
        h.root.name='display-'+b.id;h.root.position.set(b.x,.295,b.z);
        h.root.rotation.y=b.side*2.16;this.hulls.push(h);this.scene.add(h.root);
        if(b.id==='luna')mountArmor(h,b.id,true);
      }
    });
    this.ready.catch(()=>{});
  }
  reenter(){
    this.floor=newWalk();
    if(this.single)Object.assign(this.floor,{x:0,z:0,yaw:0,pitch:0});
    this.calibrated=false;this.quickAnchor=null;this.screen=null;
    this.playerScreen=null;this.focus=offices[0];this.nearby=null;this.warp=0;
    if(this.workshop)this.workshop.nearest=this.workshop.remote=null;
    this.pointers.reset();
  }
  visit(s){
    if(!s)return;
    visitStation(this.floor,s);this.focus=s;this.angleOffset=this.floor.yaw-this.alignedYaw;
    this.heading=this.floor.yaw;this.screen='';this.warp=.21;
  }
  placePanel(vr,hand){
    const a=this.heading,d=hand ? .57 : 2.32;
    const height=this.board.geometry.parameters.height,width=this.board.geometry.parameters.width;
    this.stand.scale.setScalar(hand ? .31 : vr?1:2*d*Math.tan(this.camera.fov*Math.PI/360)*Math.min(.75/height,.83*this.camera.aspect/width));
    this.stand.position.set(this.floor.x+Math.sin(a)*d,this.eyeY-.12,this.floor.z-Math.cos(a)*d);
    this.stand.rotation.y=-a;this.stand.updateMatrixWorld(true);
    this.panelTargets[0].sync();
  }
  directory(hand,dt,reposition){
    const a=this.heading,m=this.rail.mesh,f=this.floor;
    const sideways=Math.cos(a-this.railHeading)<.18,away=Math.hypot(f.x-this.railX,f.z-this.railZ)>(hand ? .55 : 1.15);
    this.railAway=sideways||away?(this.railAway||0)+dt:0;
    if(reposition||this.railHeading===undefined||this.railAway>.5){
      const d=hand ? .48 : 1.44;
      m.position.set(f.x+Math.sin(a)*d,this.eyeY-(hand ? .24 : .55),f.z-Math.cos(a)*d);
      m.rotation.set(-.24,-a,0,'YXZ');m.scale.setScalar(hand ? .47 : 1);
      this.railX=f.x;this.railZ=f.z;this.railHeading=a;this.railAway=0;this.railSurface.sync();
    }
    const s=this.nearby?.side?this.nearby:null,key=(s?.id??'')+'/'+hand;
    if(key!==this.railKey){
      this.railKey=key;
      this.railCard={message:hand?'검지로 누르기  ·  멀리서는 가리켜 집기':'레이저로 가리킨 뒤 트리거를 당기세요',
        buttons:[{action:'fleet',label:'기체 이동'},...(s?[{action:'station:'+s.id,label:'정비 단말'}]:[]),
          {action:'operations',label:'작전실'},{action:'menu',label:'메뉴'}]};
    }
  }
  pose(renderer,input,dt,walking,workshop=null){
    const xr=renderer.xr,vr=xr.isPresenting,p=this.floor;
    const eyes=vr?xr.getCamera().cameras:[];
    this.physical.set(0,0,0);this.forward.set(0,0,-1);
    if(eyes.length){
      for(const eye of eyes)this.physical.add(this.axis.setFromMatrixPosition(eye.matrix));
      this.physical.multiplyScalar(1/eyes.length);this.forward.setFromMatrixColumn(eyes[0].matrix,2).negate();
      const space=xr.getReferenceSpace();
      if(space!==this.space){this.space?.removeEventListener?.('reset',this.resetTracking);this.space=space;
        space?.addEventListener?.('reset',this.resetTracking);this.calibrated=false;
        this.floorSpace=null;
        if(workshop)xr.getSession().requestReferenceSpace('local-floor').then(floor=>{
          if(this.space===space&&!this.closed)this.floorSpace=floor;
        }).catch(()=>{});
      }
      if(Math.hypot(this.forward.x,this.forward.z)>.05)this.physicalYaw=Math.atan2(this.forward.x,-this.forward.z);
    }
    // Hangar yaw turns right for positive values. In VR the floor heading is laid
    // on the aligned XR front, never on the head direction at entry.
    if(vr){
      this.alignedYaw=-frontYaw(xr);
      if(this.frontEpoch!==frontEpoch()){this.frontEpoch=frontEpoch();this.calibrated=false;}
    }else this.alignedYaw=this.physicalYaw;
    if(!this.calibrated){this.previousHead.copy(this.physical);this.baseHeight=this.physical.y;
      this.angleOffset=p.yaw-this.alignedYaw;this.calibrated=true;}
    const change=this.axis.copy(this.physical).sub(this.previousHead);
    const co=Math.cos(this.angleOffset),sn=Math.sin(this.angleOffset);
    const dx=co*change.x-sn*change.z,dz=sn*change.x+co*change.z;
    if(workshop)moveRavenFloor(p,dx,dz);
    else{p.x+=dx;p.z+=dz;}
    this.previousHead.copy(this.physical);
    // The shared renderer uses a local space for flight. Anchor the deck to the
    // floor without changing the reference space used by flight or diagnostics.
    const floorPose=workshop&&this.floorSpace&&xr.getFrame()?.getPose(this.floorSpace,this.space);
    const heightOffset=floorPose?-floorPose.transform.position.y:1.61-this.baseHeight;
    this.eyeY=this.physical.y+heightOffset;
    if(workshop){
      const turn=input&&!workshop.overlay&&input.tilt>-.70?input.turn:0;
      const snap=ravenSnap(turn||0,this.snapReady??true);
      this.snapReady=snap.ready;this.angleOffset+=snap.angle;
      this.vrWarp=Math.max(0,(this.vrWarp||0)-dt);
      const moving=input&&!workshop.overlay&&walkRavenFloor(p,input.x,input.forward,this.angleOffset+this.physicalYaw,dt,workshop.fast);
      this.comfort=T.MathUtils.lerp(this.comfort||0,moving?1:0,Math.min(1,dt*11));
    }else if(walking&&input){
      this.angleOffset+=Math.max(-1,Math.min(1,input.turn||0))*dt*1.62+(input.dragX||0);
      if(!vr)p.pitch=T.MathUtils.clamp(p.pitch-(input.tilt||0)*dt*1.30-(input.dragY||0),-.90,.98);
    }
    this.heading=p.yaw=this.angleOffset+this.physicalYaw;
    if(!workshop&&walking&&input)walkFloor(p,input.x||0,input.forward||0,this.heading,dt);
    this.tracking.rotation.y=-this.angleOffset;
    this.axis.copy(this.physical).applyQuaternion(this.tracking.quaternion);
    this.tracking.position.set(p.x-this.axis.x,vr?heightOffset:0,p.z-this.axis.z);
    if(!vr){this.camera.position.set(0,1.61,0);this.camera.rotation.set(p.pitch,0,0);
      const canvas=renderer.domElement;const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      if(aspect!==this.camera.aspect){this.camera.aspect=aspect;this.camera.updateProjectionMatrix();}}
    this.tracking.updateMatrixWorld(true);
  }
  pickFlat(x,y){
    this.ray.setFromCamera(this.cursor.set(x,y),this.camera);
    return this.pointers.pick(this.ray.ray,this.stand.visible?this.panelTargets:this.stations);
  }
  mountPlayer(outfit){
    if(!outfit||this.outfit===outfit)return;
    const previous=this.hulls[0];
    if(previous){
      previous.root.removeFromParent();
      if(previous.inspection){previous.inspection.group.removeFromParent();disposeModules(previous.inspection.group);}
      previous.airframe?.dispose();
      previous.root.traverse(mesh=>{if(!mesh.userData.flightPlate)mesh.geometry?.dispose();});
    }
    this.outfit=outfit;
    const palette=this.ravenFinish?.palette(outfit)??outfit;
    const hull=displayFrame('commander',this.armor,palette,this.workshop?rig=>inspectRavenRig(rig,outfit):null);
    if(hull.inspection)hull.root.add(hull.inspection.group);
    hull.root.name='display-commander';
    hull.root.position.set(0,.24,-6.55);hull.root.rotation.y=Math.PI-.13;
    this.ravenFinish?.mount(hull,outfit);
    this.hulls[0]=hull;this.scene.add(hull.root);
  }
  drawPreview(renderer,outfit,aspect,offset,parts=false){
    this.mountPlayer(outfit);
    this.stand.visible=false;
    this.camera.fov=48;
    const width=1000*aspect;
    this.camera.setViewOffset(width,1000,-width*offset,0,width,1000);
    this.camera.position.set(0,2.9,parts?5.1:3.4);this.camera.lookAt(0,2.45,-6.55);
    renderer.render(this.scene,this.camera);
  }
  async prepareParts(renderer,previews,vr){
    const scene=vr?this.scene:new T.Scene();
    this.parts=previews;
    this.partRoom=scene;
    if(!vr){
      scene.background=new T.Color(0x111f27);
      scene.add(new T.HemisphereLight(0xe4f4ff,0x849085,2.1));
      const light=new T.DirectionalLight(0xffe3b2,2.45);light.position.set(-2,5,4);scene.add(light);
      this.partCamera=new T.PerspectiveCamera(37,1,.08,20);
    }
    const group=this.partDisplay=new T.Group();
    const indices=new Set(),vertices=new Set(),textures=new Set();
    for(const {pivot} of previews.values()){
      group.add(pivot);
      pivot.traverse(o=>{
        if(!o.isMesh)return;
        if(o.geometry.index)indices.add(o.geometry.index);
        for(const attr of Object.values(o.geometry.attributes))vertices.add(attr);
        for(const uniform of Object.values(o.material.uniforms??{}))if(uniform.value?.isTexture)textures.add(uniform.value);
        for(const texture of Object.values(o.material))if(texture?.isTexture)textures.add(texture);
      });
    }
    for(const texture of textures){await pace();renderer.initTexture(texture);}
    await pace();
    if(vr)renderer.initTexture(this.dispatch.equipmentPaper.texture);
    await pace();
    renderer.prepareXRBuffers?.(indices,vertices);
    await renderer.compileAsync(group,vr?renderer.xr.getCamera():this.partCamera,scene);
    for(const {pivot} of previews.values())pivot.visible=false;
    if(!this.closed){scene.add(group);this.partsReady=true;}
  }
  showPart(id,time,reduced){
    const model=this.partsReady&&this.parts.get(id);
    if(this.displayedPart!==model){
      if(this.displayedPart)this.displayedPart.pivot.visible=false;
      if(model)model.pivot.visible=true;
      this.displayedPart=model;
    }
    if(model)model.pivot.rotation.set(.1,reduced?.64:time*.44+.64,-.1);
    return model;
  }
  drawPartWindow(renderer,canvas,rect,time,reduced){
    const model=this.showPart(canvas.dataset.partModel,time,reduced);
    if(!model)return;
    const {x,y,w,h}=rect;
    const ratio=renderer.getPixelRatio(),source=renderer.domElement;
    const camera=this.partCamera;
    camera.aspect=w/h;camera.updateProjectionMatrix();
    camera.position.set(0,.10*model.size,model.size*(camera.aspect<1?1.78/camera.aspect:1.78));
    camera.lookAt(0,0,0);
    const size=new T.Vector2();renderer.getSize(size);
    const bottom=size.y-y-h;
    renderer.setViewport(x,bottom,w,h);renderer.setScissor(x,bottom,w,h);renderer.setScissorTest(true);
    try{
      renderer.render(this.partRoom,camera);
      canvas.width=Math.floor(w*ratio);canvas.height=Math.floor(h*ratio);
      canvas.getContext('2d').drawImage(source,Math.floor(x*ratio),source.height-Math.floor(bottom*ratio)-canvas.height,
        canvas.width,canvas.height,0,0,canvas.width,canvas.height);
    }finally{
      renderer.setScissorTest(false);renderer.setViewport(0,0,size.x,size.y);
    }
  }
  drawPlayerHangar(renderer,p,dt,reduced,input,prepareOnly=false){
    const config=p.workshop;
    if(config&&!this.workshop){
      this.workshop=new RavenWorkshop(this.scene);
      this.outfit=null;
    }
    this.mountPlayer(p.outfit);
    const unified=p.console&&!p.direct;
    const consoleOpen=unified&&config?.overlay&&!config.travel;
    if(config)this.hulls[0].root.position.x=consoleOpen?consoleHullX:0;
    const spatial=config&&p.screen!=='launch';
    if(!prepareOnly)this.pose(renderer,input,dt,false,config);
    if(spatial){
      const w=this.workshop,time=performance.now()/1000,deck={...config,card:p};
      // Build hit regions before resolving the two poses. Upload changed paper only in stereo preparation.
      w.update(this,deck,input,time,reduced,renderer.xr);
      for(const station of w.stations)station.sign.visible=!consoleOpen;
      if(!config.overlay||config.travel){
        this.quickAnchor=null;
        this.stand.visible=false;this.launchSeat&&(this.launchSeat.visible=false);
        this.hulls[0].root.visible=true;
        this.room.uniforms.progress.value=0;
        const shop=w.stations.find(s=>s.id==='shop');
        w.showPart(this,config.station==='shop'&&p.screen==='shop'&&(shop.awake||w.remote==='shop')?p.equipment:null,time,reduced);
        if(prepareOnly)return;
        this.pointers.update(renderer.xr,this.tracking.matrixWorld,w.surfaces,'world/'+p.screen+'/'+(config.station??''),true);
        w.highlight(this.pointers,time);
        const prepKey=(this.outfit?.id??'')+'|'+(p.equipment?.id??'')+'|'+(config.station??'')+'|'+this.hulls.length;
        const needPrep=this.stereoPrepKey!==prepKey;
        this.stereoPrepKey=prepKey;
        drawPlain(renderer,hallAir,()=>renderStereoScene(renderer,this.scene,this.camera,null,needPrep));
        return;
      }
      if(w.module)w.module.visible=false;
    }else if(this.workshop){
      for(const m of [...this.workshop.floating,this.workshop.wrist])m.mesh.visible=false;
      this.workshop.vignette.visible=false;
      this.hulls[0].inspection.group.visible=false;
    }
    this.stand.visible=true;
    const {left,right}=this.pointers.hands,panel=this.dispatch;
    const hub=p.screen==='dock';
    const parts=!!p.equipment&&(!p.console||p.direct);
    const preview=parts||['paint','swatches'].includes(p.screen);
    const position=parts?[8.0,.24,-10.85]:preview?[2.57,.24,-7.9]:[0,.24,-6.55];
    if(!config)this.hulls[0].root.position.set(...position);
    const transition=p.transition;
    const remain=transition&&!reduced?T.MathUtils.clamp((transition.end-performance.now())/(transition.end-transition.at),0,1):0;
    const easing=remain**1.65,back=transition?.kind==='back',origin=transition?.origin??0;
    const scale=1+(back?.07:-.13)*easing;
    this.stand.scale.setScalar((parts?.86:preview?.585:.66)*scale);
    const offset=preview?T.MathUtils.degToRad(parts?7:21):0,distance=parts?1.89:preview?1.95:hub?2.11:1.96;
    const a=config&&!prepareOnly?(this.quickAnchor??={x:this.floor.x,z:this.floor.z,heading:this.heading,eye:this.eyeY}):
      {x:0,z:0,heading:0,eye:1.61};
    this.stand.position.set(a.x+Math.sin(a.heading-offset)*distance,(parts?2.18:hub?1.53:2.25)+a.eye-1.61+(back?1:-1)*Math.min(.20,origin*.045)*easing,a.z-Math.cos(a.heading-offset)*distance);
    this.stand.rotation.set(hub?T.MathUtils.degToRad(-17):0,-a.heading+(preview&&!parts?.095:0),0,'YXZ');
    if(unified){
      const reach=1.96,lateral=-.50;
      this.stand.scale.setScalar(.60);
      this.stand.position.set(a.x+Math.sin(a.heading)*reach+Math.cos(a.heading)*lateral,
        a.eye+.58,a.z-Math.cos(a.heading)*reach+Math.sin(a.heading)*lateral);
      this.stand.rotation.set(-.09,-a.heading,0,'YXZ');
    }
    if(p.point&&!parts)panel.update(p);
    else panel.update(p,left.hover,right.hover);
    const sync=()=>{
      this.board.scale.x=parts?.90*partBoard.width/1408:1;
      this.board.scale.y=panel.contentScale;
      this.board.position.y=-this.board.geometry.parameters.height*panel.contentScale/2;
      this.panelTargets[0].sync();
    };
    sync();
    const previousLeft=left.hover,previousRight=right.hover;
    if(!prepareOnly)this.pointers.update(renderer.xr,this.tracking.matrixWorld,this.panelTargets,p.screen,!!config);
    if(!prepareOnly&&p.peekPart){
      const hovered=[right.hover,left.hover].find(action=>action.startsWith('part/'));
      if(p.peekPart(hovered)){
        panel.dirty=true;
        this.mountPlayer(p.outfit);
        if(consoleOpen)this.hulls[0].root.position.x=consoleHullX;
      }
    }
    const stable=this.playerScreen===p.screen&&!remain;
    if(!prepareOnly)this.playerScreen=p.screen;
    const pointed=!prepareOnly&&(this.pointers.action||stable&&((right.hover!==previousRight&&right.hover)||(left.hover!==previousLeft&&left.hover)));
    if(!parts&&p.point&&pointed&&p.point(pointed)){
      panel.dirty=true;panel.update(p);
      this.mountPlayer(p.outfit);
      if(!config)this.hulls[0].root.position.set(...position);
    }else if(!p.point||parts)panel.update(p,left.hover,right.hover);
    sync();
    const detail=p.equipment?.detail;
    const part=this.showPart(detail?.model,performance.now()/1000,reduced);
    if(part){
      if(p.console&&p.screen==='shop'){
        if(detail.dedicatedModel)part.pivot.position.set(3.95,1.25,-5.1);
        else part.pivot.position.set(2.2,1.15,-5.9);
      }
      else part.pivot.position.set(3.94,4.75,-6.45);
      part.pivot.scale.setScalar(detail.modelScale*.55);
    }
    const launch=p.screen==='launch'?p.departure??0:0;
    if(this.launchSeat){
      const seated=renderer.xr.isPresenting&&launch>.58;
      if(seated&&!this.launchSeat.visible){
        this.launchSeat.position.copy(this.physical);
        this.launchSeat.rotation.y=this.angleOffset;
        this.launchSeat.userData.lamps.material.uniforms.pulse.value.fill(0);
        this.launchSeat.userData.glass.material.uniforms.accent.value.setHex(p.outfit?.sensor??0x8fdbd3);
      }
      this.launchSeat.visible=seated;
      this.hulls[0].root.visible=!seated;
      this.stand.visible=!seated;
    }
    this.room.uniforms.progress.value=launch;
    for(const [i,door] of this.hall.doors.entries())door.position.x=(i?1:-1)*(5.83+3.12*launch);
    if(renderer.xr.isPresenting)prepareCanvas(renderer,panel.texture);
    if(prepareOnly)return;
    drawPlain(renderer,hallAir,()=>renderStereoScene(renderer,this.scene,this.camera,null,!!config));
  }
  draw(renderer,p,dt,reduced,input){
    if(this.single){this.drawPlayerHangar(renderer,p,dt,reduced,input);return;}
    const walk=p.screen==='dock';this.pose(renderer,input,Math.min(.065,Math.max(0,dt||0)),walk);
    const xr=renderer.xr,hand=handTracking(xr),changed=this.screen!==p.screen||hand!==this.hand;
    this.nearby=nearbyStation(this.floor.x,this.floor.z);
    this.stand.visible=!walk;
    this.rail.mesh.visible=walk&&xr.isPresenting;
    if(this.rail.mesh.visible)this.directory(hand,dt,changed);
    if(!walk&&changed)this.placePanel(xr.isPresenting,hand);
    this.screen=p.screen;this.hand=hand;this.frameId=p.equipped??p.frameId;
    const panel=walk?this.rail:this.dispatch,card=walk?this.railCard:p,{left,right}=this.pointers.hands;
    if(walk&&card)card.ravenProgress=p.ravenProgress;
    if(card)panel.update(card,left.hover,right.hover);
    if(!walk){
      this.board.scale.y=this.bezel.scale.y=panel.contentScale;
      this.panelTargets[0].sync();
    }
    this.pointers.mesh.material.depthTest=walk;
    this.pointers.update(xr,this.tracking.matrixWorld,walk?this.aisleTargets:this.panelTargets,p.screen);
    if(card)panel.update(card,left.hover,right.hover);
    const pointed=left.hover.startsWith('station:')?left.hover:right.hover;
    const s=this.focus=(walk&&pointed.startsWith('station:')&&stations.find(s=>pointed==='station:'+s.id))||this.nearby;
    this.halo.visible=walk&&!!s;if(s)this.halo.position.set(s.deskX,.041,s.deskZ);
    const equipped=berths.find(b=>b.id===this.frameId)??berths[0];
    this.selection.position.set(equipped.x,5.31,equipped.z);this.selection.rotation.y=Math.atan2(this.floor.x-equipped.x,this.floor.z-equipped.z);
    for(const [i,h] of this.hulls.entries()){
      const b=berths[i],distance=Math.hypot(this.floor.x-b.x,this.floor.z-b.z);
      // Keep full assembly detail at the adjacent berth. From the next aisle,
      // use its authored silhouette with a three-metre stereo hysteresis band.
      const near=distance<(xr.isPresenting?(h.close?18:15):(h.close?25:21));
      if(p.outfit&&b.id===p.outfit.id){
        if(h.outfit!==p.outfit){
          if(h.custom){h.custom.removeFromParent();h.custom.traverse(o=>o.geometry?.dispose());}
          h.outfit=p.outfit;h.custom=displayFrame(b.id,this.armor,p.outfit).root;
          h.custom.position.set(0,0,0);h.custom.rotation.set(0,0,0);h.root.add(h.custom);
        }
        h.custom.visible=near;h.mesh.visible=!near;
      }
      if(near!==h.close){h.close=near;h.mesh.geometry.setDrawRange(near?0:h.near,near?h.near:h.far);}
      if(h.reviewArmor?.asset){h.reviewArmor.asset.visible=near;h.mesh.visible=!near;}
    }
    const t=p.screen==='launch'?T.MathUtils.clamp(p.departure||0,0,1):0;
    this.room.uniforms.progress.value=t;
    for(let i=0;i<2;i++)this.hall.doors[i].position.x=(i?1:-1)*(5.83+3.12*(reduced?Number(t>.5):t*t*(3-2*t)));
    this.warp=Math.max(0,(this.warp||0)-dt);
    if(xr.isPresenting&&card)prepareCanvas(renderer,panel.texture);
    drawPlain(renderer,hallAir,()=>renderStereoScene(renderer,this.scene,this.camera));
  }
  dispose(){
    this.closed=true;this.partDisplay?.removeFromParent();this.space?.removeEventListener?.('reset',this.resetTracking);
    for(const h of this.hulls){h.airframe?.dispose();releaseArmor(h);if(h.inspection)disposeModules(h.inspection.group);}
    this.workshop?.dispose();
    this.bezel.material.dispose();
    this.launchSeat?.removeFromParent();
    this.board.removeFromParent();this.dispatch.dispose();this.rail?.mesh.removeFromParent();this.rail?.dispose();this.pointers.dispose();
    this.scene.traverse(m=>{if(m.isMesh)m.geometry.dispose();});
    for(const m of [this.entrance,this.selection])if(m){m.material.map.dispose();m.material.dispose();}
    this.halo?.material.dispose();
    this.hall.dispose();this.room.dispose();this.armor.dispose();this.finishes.panels.value.dispose();this.finishes.floorShadow.value.dispose();this.scene.clear();
  }
}
