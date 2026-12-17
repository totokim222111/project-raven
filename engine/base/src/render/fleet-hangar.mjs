import * as T from 'three';
import {berths,offices,stations,newWalk,nearbyStation,walkFloor,visitStation} from '../engine/hangar-floor.mjs';
import {MissionBoard} from './mission-board.mjs';
import {HangarPointers,HangarSurface,boardSurface,handTracking} from './hangar-pointer.mjs';
import {buildHall,hangarFinishes,hallMaterial} from './hangar-hall.mjs';
import {berthBuffers,berthedHull} from './hangar-models.mjs';
import {mountArmor,releaseArmor} from './articulated-armor.mjs';

const white=0xffe6b3;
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
  constructor(){
    this.scene=new T.Scene();this.scene.name='fleet-hangar';this.scene.background=new T.Color(0xb9d6dc);
    this.camera=new T.PerspectiveCamera(68,1,.12,115);
    this.tracking=new T.Group();this.tracking.add(this.camera);this.scene.add(this.tracking);
    this.floor=newWalk();this.hulls=[];this.forward=new T.Vector3();
    this.physical=new T.Vector3();this.previousHead=new T.Vector3();this.axis=new T.Vector3();
    this.heading=0;this.physicalYaw=0;this.angleOffset=0;this.closed=false;
    this.finishes=hangarFinishes();this.room=hallMaterial(this.finishes);this.armor=hallMaterial(this.finishes,true);
    this.hall=buildHall(this.scene,this.room);
    this.scene.add(new T.HemisphereLight(0xe4f4ff,0x849085,2.1));
    const sun=new T.DirectionalLight(0xffe3b2,2.45);sun.position.set(-20,30,-11);this.scene.add(sun);
    this.dispatch=new MissionBoard();this.board=this.dispatch.mesh;
    this.board.material.depthTest=this.board.material.depthWrite=false;this.board.renderOrder=9;
    this.stand=new T.Group();this.stand.add(this.board);this.scene.add(this.stand);
    const bezel=new T.Mesh(new T.BoxGeometry(2.50,1.49,.072),new T.MeshStandardMaterial({color:0x344851,metalness:.45,roughness:.46}));
    bezel.material.depthTest=bezel.material.depthWrite=false;bezel.renderOrder=8;
    bezel.position.z=-.053;this.stand.add(bezel);this.stand.visible=false;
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
  visit(s){
    if(!s)return;
    visitStation(this.floor,s);this.focus=s;this.angleOffset=this.floor.yaw-this.physicalYaw;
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
  pose(renderer,input,dt,walking){
    const xr=renderer.xr,vr=xr.isPresenting,p=this.floor;
    const eyes=vr?xr.getCamera().cameras:[];
    this.physical.set(0,0,0);this.forward.set(0,0,-1);
    if(eyes.length){
      for(const eye of eyes)this.physical.add(this.axis.setFromMatrixPosition(eye.matrix));
      this.physical.multiplyScalar(1/eyes.length);this.forward.setFromMatrixColumn(eyes[0].matrix,2).negate();
      const space=xr.getReferenceSpace();
      if(space!==this.space){this.space?.removeEventListener?.('reset',this.resetTracking);this.space=space;
        space?.addEventListener?.('reset',this.resetTracking);this.calibrated=false;}
      if(Math.hypot(this.forward.x,this.forward.z)>.05)this.physicalYaw=Math.atan2(this.forward.x,-this.forward.z);
    }
    if(!this.calibrated){this.previousHead.copy(this.physical);this.baseHeight=this.physical.y;
      this.angleOffset=p.yaw-this.physicalYaw;this.calibrated=true;}
    const change=this.axis.copy(this.physical).sub(this.previousHead);
    const co=Math.cos(this.angleOffset),sn=Math.sin(this.angleOffset);
    p.x+=co*change.x-sn*change.z;p.z+=sn*change.x+co*change.z;
    this.previousHead.copy(this.physical);
    this.eyeY=1.61+this.physical.y-this.baseHeight;
    if(walking&&input){
      this.angleOffset+=Math.max(-1,Math.min(1,input.turn||0))*dt*1.62+(input.dragX||0);
      if(!vr)p.pitch=T.MathUtils.clamp(p.pitch-(input.tilt||0)*dt*1.30-(input.dragY||0),-.90,.98);
    }
    this.heading=p.yaw=this.angleOffset+this.physicalYaw;
    if(walking&&input)walkFloor(p,input.x||0,input.forward||0,this.heading,dt);
    this.tracking.rotation.y=-this.angleOffset;
    this.axis.copy(this.physical).applyQuaternion(this.tracking.quaternion);
    this.tracking.position.set(p.x-this.axis.x,vr?1.61-this.baseHeight:0,p.z-this.axis.z);
    if(!vr){this.camera.position.set(0,1.61,0);this.camera.rotation.set(p.pitch,0,0);
      const canvas=renderer.domElement;const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      if(aspect!==this.camera.aspect){this.camera.aspect=aspect;this.camera.updateProjectionMatrix();}}
    this.tracking.updateMatrixWorld(true);
  }
  pickFlat(x,y){
    this.ray.setFromCamera(this.cursor.set(x,y),this.camera);
    return this.pointers.pick(this.ray.ray,this.stand.visible?this.panelTargets:this.stations);
  }
  draw(renderer,p,dt,reduced,input){
    const walk=p.screen==='dock';this.pose(renderer,input,Math.min(.065,Math.max(0,dt||0)),walk);
    const xr=renderer.xr,hand=handTracking(xr),changed=this.screen!==p.screen||hand!==this.hand;
    this.nearby=nearbyStation(this.floor.x,this.floor.z);
    this.stand.visible=!walk;
    this.rail.mesh.visible=walk&&xr.isPresenting;
    if(this.rail.mesh.visible)this.directory(hand,dt,changed);
    if(!walk&&changed)this.placePanel(xr.isPresenting,hand);
    this.screen=p.screen;this.hand=hand;this.frameId=p.equipped??p.frameId;
    const panel=walk?this.rail:this.dispatch,card=walk?this.railCard:p,{left,right}=this.pointers.hands;
    if(card)panel.update(card,left.hover,right.hover);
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
      const near=distance<(h.close?25:21);
      if(near!==h.close){h.close=near;h.mesh.geometry.setDrawRange(near?0:h.near,near?h.near:h.far);}
      if(h.reviewArmor?.asset){h.reviewArmor.asset.visible=near;h.mesh.visible=!near;}
    }
    const t=p.screen==='launch'?T.MathUtils.clamp(p.departure||0,0,1):0;
    this.room.uniforms.progress.value=t;
    for(let i=0;i<2;i++)this.hall.doors[i].position.x=(i?1:-1)*(5.83+3.12*(reduced?Number(t>.5):t*t*(3-2*t)));
    this.warp=Math.max(0,(this.warp||0)-dt);
    renderer.render(this.scene,this.camera);
  }
  dispose(){
    this.closed=true;this.space?.removeEventListener?.('reset',this.resetTracking);
    for(const h of this.hulls)releaseArmor(h);
    this.board.removeFromParent();this.dispatch.dispose();this.rail.mesh.removeFromParent();this.rail.dispose();this.pointers.dispose();
    this.scene.traverse(m=>{if(m.isMesh)m.geometry.dispose();});
    for(const m of [this.entrance,this.selection]){m.material.map.dispose();m.material.dispose();}
    this.halo.material.dispose();this.stand.children[0]?.material.dispose();
    this.hall.dispose();this.room.dispose();this.armor.dispose();this.finishes.panels.value.dispose();this.finishes.floorShadow.value.dispose();this.scene.clear();
  }
}
