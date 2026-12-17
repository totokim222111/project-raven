import * as T from 'three';
import {ravenHull,ravenStations,ravenApproach} from '../engine/hangar-floor.mjs';
import {HangarSurface} from './hangar-pointer.mjs';
import {WorkshopBoard,standbyCard} from './workshop-board.mjs';

const amber=0xffb164;
const mounted=['ra','la','rs','ls'];
const byId=new Map(ravenStations.map(s=>[s.id,s]));
const basic=(color)=>new T.MeshBasicMaterial({color,toneMapped:false});

function box(group,material,x,y,z,w,h,d){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);group.add(mesh);return mesh;
}
function plaque(name){
  const c=document.createElement('canvas');c.width=384;c.height=128;
  const g=c.getContext('2d');
  g.fillStyle='#18242a';g.fillRect(0,0,384,128);
  g.fillStyle='#ffb164';g.fillRect(0,118,384,8);
  g.beginPath();g.moveTo(0,0);g.lineTo(57,0);g.lineTo(69,8);g.lineTo(0,8);g.fill();
  g.font='bold 76px "Malgun Gothic",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(name,192,62);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  return new T.Mesh(new T.PlaneGeometry(2.05,.683),new T.MeshBasicMaterial({map:texture,toneMapped:false}));
}
function makeStation(s,scene,metal,trim,edge){
  const terminal=s.id==='settings',table=s.id==='operations',group=new T.Group();
  group.name='station-'+s.id;group.position.set(s.x,0,s.z);group.rotation.y=s.yaw;
  scene.add(group);
  const board=new WorkshopBoard(s.id,terminal?1.22:1.42),screenWidth=board.surface.width,screenHeight=board.surface.height;
  board.mesh.position.set(0,table?1.14:s.id==='boarding'?1.10:1.37,.178);
  board.mesh.rotation.x=table?-.48:s.id==='boarding'?-.21:-.12;
  box(group,metal,0,.10,-.013,table?1.28:.81,.20,.58);
  box(group,trim,0,.55,-.044,terminal?.29:.52,.96,.32);
  const casework=box(group,metal,0,board.mesh.position.y,.119,screenWidth+.085,screenHeight+.075,.102);
  casework.rotation.x=board.mesh.rotation.x;
  const sill=box(group,trim,0,board.mesh.position.y-screenHeight/2-.036,.123,screenWidth+.065,.034,.13);
  if(table)sill.scale.z=2.65;
  group.add(board.mesh);board.surface.sync();
  const sign=plaque(s.name);
  sign.position.set(s.x+(s.id==='boarding'?1.75:0),2.71,s.z);scene.add(sign);
  const mark=new HangarSurface(sign,2.05,.683,()=>'visit/'+s.id);
  const arrival=ravenApproach(s),ring=new T.Mesh(new T.RingGeometry(.67,.71,32),edge);
  ring.rotation.x=-Math.PI/2;ring.position.set(arrival.x,.013,arrival.z);scene.add(ring);
  return {...s,board,group,sign,mark,ring,casework,sill,idle:standbyCard(s),awake:false};
}

function moduleShape(slot,id){
  const group=new T.Group(),seed=Array.from(id??'base').reduce((n,c)=>n+c.charCodeAt(0),0);
  const metal=new T.MeshStandardMaterial({color:0x363f46,metalness:.32,roughness:.6});
  const plate=new T.MeshStandardMaterial({color:id?0x88867c:0x535f60,metalness:.38,roughness:.48});
  const seal=basic(id?amber:0xa6afb0);
  const shell=slot==='generator'||slot==='booster';
  box(group,metal,0,0,0,.42,.25,shell?.28:.19);
  box(group,plate,0,.09,.025,.37,.071,shell?.22:.16);
  for(let i=0;i<(id?3+seed%3:2);i++){
    const x=-.143+i*.057;
    box(group,plate,x,-.023,.118,.035,.144,.045);
    box(group,seal,x,.059,.145,.025,.015,.012);
  }
  if(shell)for(const x of [-.156,.156])box(group,metal,x,-.10,.015,.065,.14,.25);
  return group;
}
const partBounds={
  ra:[1.16,1.69,-.43,.41,.37,.46],la:[-1.16,1.69,-.43,.41,.37,.46],
  rs:[.89,3.55,-.07,.54,.44,.52],ls:[-.89,3.55,-.07,.54,.44,.52],
  head:[0,3.63,0,.60,.57,.58],core:[0,2.69,-.54,.59,.31,.19],
  legs:[0,1.04,-.08,.91,.96,.57],booster:[0,2.58,1.02,.24,.19,.19],
  generator:[0,2.06,.75,.25,.18,.15],fcs:[0,3.04,-.64,.24,.15,.17],
  arms:[1.18,2.62,-.07,.36,.24,.41],os:[-.45,2.51,-.56,.13,.12,.12],
};

class PartSurface{
  constructor(root,id,bounds){
    this.object=root;this.bounds=bounds;this.id=id;
    this.inverse=new T.Matrix4();this.normal=new T.Vector3();
    this.local=new T.Vector3();this.point=new T.Vector3();this.ray=new T.Ray();this.center=bounds.getCenter(new T.Vector3());
  }
  sync(){this.inverse.copy(this.object.matrixWorld).invert();}
  signed(point){
    const p=this.local.copy(point).applyMatrix4(this.inverse);
    const b=this.bounds;
    return Math.max(b.min.x-p.x,p.x-b.max.x,b.min.y-p.y,p.y-b.max.y,b.min.z-p.z,p.z-b.max.z);
  }
  contact(tip,out,reach){
    const distance=this.signed(tip);
    if(distance>reach||Math.abs(distance)>=Math.abs(out.distance))return;
    this.bounds.clampPoint(this.local,this.point);
    this.point.applyMatrix4(this.object.matrixWorld);
    out.distance=distance;out.surface=this;out.point.copy(this.point);out.action='socket/'+this.id;
  }
  test(ray,_tip,out){
    this.ray.copy(ray).applyMatrix4(this.inverse);
    if(!this.ray.intersectBox(this.bounds,this.point))return;
    this.point.applyMatrix4(this.object.matrixWorld);
    const d=this.point.distanceTo(ray.origin);
    if(d<.014||d>=out.distance)return;
    this.normal.copy(this.local.copy(this.point).applyMatrix4(this.inverse).sub(this.center)).transformDirection(this.object.matrixWorld);
    out.distance=d;out.surface=this;out.point.copy(this.point);out.action='socket/'+this.id;
  }
}

export function inspectRavenRig(rig,outfit){
  const group=new T.Group(),outline=new T.LineBasicMaterial({color:amber,transparent:true,opacity:.65,depthWrite:false,toneMapped:false});
  const targets=[],regions=new Map(),shapes=new Map();
  function append(id,mesh){
    const edge=new T.LineSegments(new T.EdgesGeometry(mesh.geometry,35),outline);
    edge.applyMatrix4(mesh.matrixWorld);
    edge.renderOrder=3;group.add(edge);
    if(!shapes.has(id))shapes.set(id,[]);
    shapes.get(id).push(edge);
  }
  for(const [id,parents] of [['head',[rig.head]],['legs',rig.tracks?[rig.tracks.root]:rig.legs.map(leg=>leg.hip)],['arms',[rig.arms[1]]]]){
    for(const parent of parents)parent.traverse(mesh=>{if(mesh.isMesh&&mesh.userData.ravenSlot==null)append(id,mesh);});
  }
  if(rig.tracks)regions.set('legs',new T.Box3().setFromObject(rig.tracks.root));
  for(const id of mounted){
    const bounds=new T.Box3();
    rig.root.traverse(mesh=>{
      if(!mesh.isMesh||mounted[mesh.userData.ravenSlot]!==id)return;
      mesh.geometry.computeBoundingBox();bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
      append(id,mesh);
    });
    if(!bounds.isEmpty())regions.set(id,bounds.expandByScalar(.025));
  }
  const assembly=outfit.build?.assembly??{};
  for(const [id,values] of Object.entries(partBounds)){
    const [x,y,z,hx,hy,hz]=values;
    let bounds=regions.get(id);
    if(!bounds){
      const center=new T.Vector3(x,y,z),radius=new T.Vector3(hx,hy,hz);
      bounds=new T.Box3(center.clone().sub(radius),center.clone().add(radius));
    }
    if(['core','fcs','booster','generator','os'].includes(id)||mounted.includes(id)&&!shapes.has(id)){
      const module=moduleShape(id,assembly[id]);
      module.position.set(x,y,z);
      if(id==='core')module.scale.set(2.15,1.9,1);
      if(z<0)module.rotation.y=Math.PI;
      group.add(module);module.updateWorldMatrix(true,true);
      module.traverse(mesh=>{if(mesh.isMesh)append(id,mesh);});
    }else if(assembly[id]&&['head','legs','arms'].includes(id)&&!(id==='legs'&&rig.tracks)){
      const module=moduleShape(id,assembly[id]);
      module.position.set(x+(id==='legs'?.56:0),y,z-hz+.08);
      module.rotation.y=Math.PI;module.scale.setScalar(id==='head'?.6:1);
      group.add(module);
    }
    targets.push(new PartSurface(group,id,bounds));
  }
  return {group,outline,targets,shapes};
}

export class RavenWorkshop{
  constructor(scene){
    this.scene=scene;
    const metal=this.metal=new T.MeshStandardMaterial({color:0x25333b,metalness:.45,roughness:.56});
    const trim=this.trim=new T.MeshStandardMaterial({color:0x56616a,metalness:.38,roughness:.48});
    const edge=this.edge=basic(amber);
    this.stations=ravenStations.map(s=>makeStation(s,scene,metal,trim,edge));
    this.plinth=new T.Group();this.plinth.name='shop-part-pedestal';scene.add(this.plinth);
    this.plinth.position.set(-9.17,0,-4.83);
    for(const [y,r,h,mat] of [[.12,.28,.24,metal],[.56,.16,.67,trim],[.92,.26,.075,metal],[.96,.215,.012,edge]]){
      const mesh=new T.Mesh(new T.CylinderGeometry(r,r,h,8),mat);
      mesh.position.y=y;this.plinth.add(mesh);
    }
    const platform=box(scene,metal,-3.65,.037,-1.53,.98,.115,.90);
    platform.name='maintenance-platform';
    box(scene,edge,-3.65,.098,-1.105,.96,.008,.03);
    const plinth=box(scene,metal,ravenHull.x,.09,ravenHull.z,2.8,.19,1.82);
    plinth.name='raven-service-cradle';
    for(const z of [-7.46,-5.64])box(scene,trim,0,.061,z,3,.12,.07);
    this.list=new WorkshopBoard('socket-list',.80);this.detail=new WorkshopBoard('socket-detail',.86);
    this.wrist=new WorkshopBoard('quick-travel',.65);
    this.floating=[this.list,this.detail];this.boards=[...this.stations.map(s=>s.board),...this.floating,this.wrist];
    for(const board of [...this.floating,this.wrist]){scene.add(board.mesh);board.mesh.visible=false;}
    this.parts=new Map();
    this.target=new T.Vector3();this.direction=new T.Vector3();this.wristPose=new T.Vector3();
    this.vignette=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      transparent:true,depthTest:false,depthWrite:false,toneMapped:false,uniforms:{amount:{value:0}},
      vertexShader:'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(v,0.,1.);}',
      fragmentShader:'varying vec2 v;uniform float amount;void main(){gl_FragColor=vec4(0.,0.,0.,smoothstep(.45,1.16,length(v))*amount);}'
    }));
    this.vignette.frustumCulled=false;this.vignette.renderOrder=75;this.vignette.visible=false;scene.add(this.vignette);
  }
  jump(id,bay){
    const station=byId.get(id);
    if(!station)return false;
    const {x,z,yaw}=ravenApproach(station);
    Object.assign(bay.floor,{x,z,yaw});bay.angleOffset=yaw-(bay.alignedYaw??bay.physicalYaw);
    bay.vrWarp=.16;bay.pointers.reset();this.socket=null;this.nearest=station;this.remote=null;return true;
  }
  chooseStation(bay,input,p){
    const {x,z}=bay.floor;
    const selecting=!!input&&input.tilt<-.70&&!p.overlay;
    let target=null,best=.16,nearest=null,range=2.5;
    for(const s of this.stations){
      const distance=Math.hypot(x-s.x,z-s.z);
      const wake=distance<2.5;
      if(wake&&!s.awake){p.cue(p.approachCue??'open');s.wakeAt=performance.now()/1000;}
      if(!wake&&s.awake&&this.remote===s.id)this.remote=null;
      s.awake=wake;
      if(wake&&distance<range){range=distance;nearest=s;}
      s.sign.rotation.y=Math.atan2(x-s.sign.position.x,z-s.sign.position.z);
      s.mark.sync();
      if(!selecting)continue;
      const aim=Math.cos(bay.heading-Math.atan2(s.x-x,z-s.z));
      if(aim>best){target=s;best=aim;}
    }
    if(selecting&&this.aimedStation)target=this.aimedStation;
    if(!selecting&&this.teleportHeld&&input?.tilt>-.28&&this.destination&&!p.overlay){
      this.warpRequest=this.destination.id;
    }
    this.teleportHeld=selecting;this.destination=selecting?target:null;
    this.nearest=nearest;
    for(const s of this.stations){
      const marked=target===s;
      s.sign.scale.setScalar(marked?1.19:s.awake?.63:1);
      s.ring.scale.setScalar(marked?1.28:1);
      s.ring.visible=true;
    }
    return selecting;
  }
  mountSocket(id,bay){
    const target=bay.hulls[0]?.inspection?.targets.find(t=>t.id===id);
    if(!target)return;
    const pos=this.target.copy(target.center).applyMatrix4(target.object.matrixWorld);
    const normal=this.direction.set(bay.floor.x-pos.x,0,bay.floor.z-pos.z).normalize();
    if(normal.lengthSq()<.01)normal.set(0,0,1);
    const side=new T.Vector3(normal.z,0,-normal.x);
    pos.addScaledVector(normal,.38);
    pos.y=T.MathUtils.clamp(bay.eyeY-.10,1.11,1.65);
    this.list.mesh.position.copy(pos).addScaledVector(side,-.435);
    this.detail.mesh.position.copy(pos).addScaledVector(side,.435);
    for(const board of this.floating){
      board.mesh.rotation.set(-.12,Math.atan2(normal.x,normal.z),0,'YXZ');
      board.surface.sync();
    }
    this.socket=id;
  }
  update(bay,p,input,time,reduced,xr){
    const selecting=this.chooseStation(bay,input,p);
    const {x,z}=bay.floor,inspection=bay.hulls[0]?.inspection;
    const service=byId.get('service');
    const nearby=Math.hypot(x-ravenHull.x,z-ravenHull.z)<3.5||Math.hypot(x-service.x,z-service.z)<2.5;
    this.socketNear=nearby;
    const pulse=Math.max(0,(this.swapUntil??0)-time)/.42;
    const activeSocket=p.station==='socket'&&p.card.equipment?.column>0&&this.socket;
    for(const station of this.stations){
      const active=station.id===p.station;
      let card=station.idle;
      if(active&&(station.awake||this.remote===station.id)&&!p.overlay&&p.card.screen!=='dock')card=p.card;
      else if(station.awake){
        if(station.wake?.message!==station.idle.message)station.wake={title:station.name,message:station.idle.message,buttons:[{action:'station/'+station.id,label:'트리거로 열기'}]};
        card=station.wake;
      }
      station.board.update(card,station.board.hover,station.board.press);
      const waking=T.MathUtils.clamp((time-(station.wakeAt??0))/.24,0,1);
      station.board.mesh.material.color.setScalar(station.awake?.49+.51*(reduced?1:waking):this.remote===station.id?.87:.49);
    }
    if(inspection){
      inspection.group.visible=true;inspection.group.updateWorldMatrix(true,true);
      inspection.outline.opacity=pulse?.87:reduced?.66:.50+.19*Math.sin(time*3.35);
      for(const [id,edges] of inspection.shapes)for(const edge of edges){
        edge.visible=!p.overlay&&nearby&&(!activeSocket||this.socket===id);
      }
      inspection.outline.color.setHex(pulse?0xffd2a3:amber);
      for(const target of inspection.targets)target.sync();
    }
    this.list.mesh.visible=!!activeSocket&&nearby&&!p.overlay;
    this.detail.mesh.visible=this.list.mesh.visible&&!!p.card.equipment?.detail;
    if(this.list.mesh.visible)this.list.update(p.card,this.list.hover,this.list.press,'list');
    if(this.detail.mesh.visible)this.detail.update(p.card,this.detail.hover,this.detail.press,'detail');
    this.wrist.mesh.visible=p.travel;
    if(p.travel){
      const a=bay.heading;
      this.wrist.mesh.position.set(x+Math.sin(a)*.70,bay.eyeY-.27,z-Math.cos(a)*.70);
      let facing=-a;
      for(const source of xr.getSession().inputSources){
        if(source.handedness!=='left'||!source.gripSpace)continue;
        const pose=xr.getFrame()?.getPose(source.gripSpace,xr.getReferenceSpace());
        if(!pose)continue;
        const wrist=this.wristPose.copy(pose.transform.position).applyMatrix4(bay.tracking.matrixWorld);
        this.wrist.mesh.position.copy(wrist);
        this.wrist.mesh.position.x+=Math.sin(a)*.20;
        this.wrist.mesh.position.z-=Math.cos(a)*.20;
        this.wrist.mesh.position.y+=.22;
        facing=Math.atan2(x-this.wrist.mesh.position.x,z-this.wrist.mesh.position.z);
        break;
      }
      this.wrist.mesh.rotation.set(-.25,facing,0,'YXZ');this.wrist.surface.sync();
      this.wrist.update(p.travelCard,this.wrist.hover,this.wrist.press);
    }
    const surfaces=p.travel?[this.wrist.surface]:[];
    if(!p.overlay){
      if(selecting)surfaces.push(...this.stations.map(s=>s.mark));
      else{
        surfaces.push(...this.stations.filter(s=>s.awake||s.id===p.station&&this.remote===s.id).map(s=>s.board.surface));
        for(const board of this.floating)if(board.mesh.visible)surfaces.unshift(board.surface);
        if(nearby&&!activeSocket)surfaces.push(...(inspection?.targets??[]));
      }
    }
    this.surfaces=surfaces;
    const shade=Math.max(bay.comfort,(bay.vrWarp||0)/.16*.64);
    this.vignette.visible=!p.overlay&&shade>.001&&p.vignette;
    this.vignette.material.uniforms.amount.value=shade*.62;
  }
  highlight(pointers,time){
    const {right,left}=pointers.hands;
    const hand=[right,left].find(h=>h.touchLock&&h.lockAction&&h.direct)??(right.hover?right:left);
    const surface=hand.direct?hand.near.surface:hand.far.surface;
    this.aimedStation=this.stations.find(s=>s.mark===surface)??null;
    const hovered=this.boards.find(b=>b.surface===surface);
    if(pointers.actionKind==='touch'){
      this.pressBoard=this.boards.find(b=>b.surface===pointers.hands[pointers.actionSource.handedness].lockSurface);
      this.pressAction=pointers.action;
      this.pressUntil=time+.13;
    }
    for(const board of this.boards){
      if(!board.card||!this.surfaces.includes(board.surface))continue;
      const hover=board===hovered?hand.hover:'',press=board===this.pressBoard&&time<this.pressUntil?this.pressAction:'';
      board.update(board.card,hover,press,board.role);
    }
  }
  showPart(bay,e,time,reduced){
    const d=e?.detail;
    if(!d?.id){bay.showPart(null,time,reduced);if(this.module)this.module.visible=false;return;}
    const model=bay.showPart(d.model,time,reduced);
    if(this.module)this.module.visible=false;
    if(!model&&!d.model){
      if(!this.parts.has(d.id)){
        const group=moduleShape(d.slot,d.id);this.scene.add(group);this.parts.set(d.id,group);
      }
      this.module=this.parts.get(d.id);this.module.visible=true;
    }
    const pivot=model?.pivot??this.module;
    if(!pivot)return;
    pivot.position.set(-4.22,1.43+(!reduced?Math.sin(time*1.7)*.023:0),-3.66);
    pivot.rotation.set(.12,reduced?.65:time*.50,0);
    pivot.scale.setScalar(1);
    if(model)pivot.scale.setScalar(.68/Math.max(.1,model.size));
  }
  dispose(){
    for(const b of this.boards)b.dispose();
    for(const s of this.stations){s.sign.material.map.dispose();s.sign.material.dispose();}
    for(const group of this.parts.values())disposeModules(group);
    this.metal.dispose();this.trim.dispose();this.edge.dispose();this.vignette.material.dispose();
  }
}

export function disposeModules(group){
  const materials=new Set();
  group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)materials.add(o.material);});
  for(const material of materials)material.dispose();
}

