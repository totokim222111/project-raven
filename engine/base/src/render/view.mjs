import {reliefEntry,reliefHeight} from '../content/campaign/relief.mjs';
import {lightStage} from './environment-light.mjs';
import {harborUniforms} from './harbor-light.mjs';
import {noteWeaponDirection} from './waist-drive.mjs';
import * as T from 'three';
import {createSortieRenderer} from './loading-resources.mjs';
import {makeRig,pose,cockpit,reactToContact} from './rigs.mjs';
import {ContactEffects,CockpitDamage} from './contacts.mjs';
import {cockpitRadio} from './cockpit-radio.mjs';
import {CabinAperture,mountInstrument,panelInLenses} from './cockpit-interior.mjs';
import {prepareCockpitArt} from './cockpit-housing.mjs';
import {SightGlass} from '../ui/sight-glass.mjs';
import {OpticalCombiner} from './optical-combiner.mjs';
import {HarborAtmosphere} from './harbor-atmosphere.mjs';
import {onTarget,sightState} from '../ui/target-sight.mjs';
import {XrTarget} from './xr-target.mjs';
import {ClosePassView} from './xr-close-tracking.mjs';
import {CockpitInstruments} from './cockpit-instruments.mjs';
import {cameraBearing,CockpitCourse} from './course-marker.mjs';
import {missionContact} from '../engine/navigation.mjs';
import {world} from './world.mjs';
import {WorkMarker} from './work-marker.mjs';
import {Film,sunLight,aimSun,GpuCost} from './lighting.mjs';
import {at,boxEntry,clamp,ease,wallEntry,wrap} from '../engine/space.mjs';
import {isMelee} from '../content/weapons.mjs';
import {opticalBox,BattleOptics} from './optics.mjs';
import {LightStrokes} from './light-strokes.mjs';
import {FlightFieldBatches} from './field-batches.mjs';
import {FlightTraffic} from './flight-traffic.mjs';
import {armorLights,mountArmor,poseArmor,releaseArmor,weaponFlash} from './articulated-armor.mjs';
import {loadModel} from './model-library.mjs';
import {Slipstream} from './slipstream.mjs';
import {applySessionQuality,standaloneHeadset} from './xr-budget.mjs';
import {AssaultExposure} from './assault-blur.mjs';
import {AssaultExhaust} from './assault-exhaust.mjs';
import {Instances,uploadActive} from './instances.mjs';
import {Ordnance,hostileColor,alliedColor,drawBlastFront} from './ordnance.mjs';
import {MeleeTrails} from './melee-trails.mjs';
import {Wreckage} from './wreckage.mjs';
import {DeckMirror,reflectOnDeck} from './deck-mirror.mjs';
import {bossWarnings} from './threat-marks.mjs';
import {ServiceMarkers} from './service-markers.mjs';
import {LoadingCard} from './loading-card.mjs';
import {MissionBay} from './mission-bay.mjs';
import {FleetHangar} from './fleet-hangar.mjs';
const tmp=new T.Vector3(),camGoal=new T.Vector3(),aim=new T.Vector3();
const horizontalRing=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
const effectColor=new T.Color();
function softMap(ring=false){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d');
  const g=ctx.createRadialGradient(32,32,0,32,32,32);
  if(ring){g.addColorStop(0,'transparent');g.addColorStop(.72,'transparent');g.addColorStop(.84,'rgba(255,255,255,.20)');g.addColorStop(.90,'white');}
  else {g.addColorStop(0,'white');g.addColorStop(.18,'rgba(255,255,255,.85)');g.addColorStop(.52,'rgba(255,255,255,.25)');}
  g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new T.CanvasTexture(canvas);
}
export class BattleView{
  constructor(host,stage,quality,onLost,renderer=null){
    this.host=host;this.stage=stage;this.renderer=renderer??createSortieRenderer();
    if(this.renderer.domElement.parentElement!==host)host.append(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();onLost();});
    this.scene=new T.Scene();this.scene.background=new T.Color(0x9fb9ba);
    this.standalone=standaloneHeadset(navigator);
    const compact=this.compactFlight(quality);
    const field=(stage.buildWorld||world)(stage,compact,compact||quality==='low'||quality!=='high'&&navigator.maxTouchPoints>0);
    this.fieldBatches=new FlightFieldBatches(field);this.traffic=new FlightTraffic(this.scene);this.scene.add(field);this.updateFieldObjects=field.userData.updateFieldObjects;this.optics=new BattleOptics(this.scene,stage,field);
    this.atmosphere=new HarborAtmosphere(this.scene,stage);
    this.sun=sunLight(this.scene);armorLights(this.scene);lightStage(stage,this.scene,this.sun,this.optics.disc);this.renderer.shadowMap.type=T.PCFShadowMap;this.film=new Film();
    this.gpu=new GpuCost(this.renderer.getContext());this.probe=null;this.fallbackHold=0;
    const {x,z,ceiling}=stage.limits,far=Math.max(680,Math.ceil(Math.hypot(2*x,2*z,ceiling)+160));
    this.rig=new T.Group();this.camera=new T.PerspectiveCamera(63,1,.12,far);this.rig.add(this.camera);this.scene.add(this.rig);
    this.flatEyes=[this.camera];this.hullFrusta=[new T.Frustum(),new T.Frustum()];
    this.clipMatrix=new T.Matrix4();this.hullBounds=new T.Sphere();
    this.cabin=cockpit();this.rig.add(this.cabin);this.seated=false;this.seatAngle=0;
    this.radioPanel=cockpitRadio(this.cabin);
    this.cockpitDamage=new CockpitDamage(this.cabin);
    this.workMarker=new WorkMarker(this.scene);
    this.serviceMarkers=new ServiceMarkers(this.scene,stage);
    this.glass=new SightGlass(document.getElementById('sight-glass'));this.combiner=new OpticalCombiner(this.glass.canvas);
    this.sight=this.combiner.windshield;this.scene.add(this.sight);
    this.xrTarget=new XrTarget(this.scene,this.combiner);this.closePass=new ClosePassView();
    this.xrCourse=new CockpitCourse(this.combiner,this.cabin);this.courseContact=null;
    this.weaponKeys=['LMB','RMB','E','Q'];this.eyeCenter=new T.Vector3();this.eyeRotation=new T.Quaternion();this.seatCorrection=new T.Quaternion();
    this.actors=new Map();this.group=new T.Group();this.scene.add(this.group);this.fx=[];this.time=0;this.shake=0;this.impactBlur=0;
    this.contacts=new ContactEffects(this.scene);
    this.ordnance=new Ordnance(this.scene);
    this.melee=new MeleeTrails(this.scene);this.wrecks=new Wreckage(this.group);
    const soft=softMap();this.blobMaterial=new T.MeshBasicMaterial({map:soft,color:0x0e2631,transparent:true,opacity:.70,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    this.flightShadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),this.blobMaterial,160);
    this.flightShadows.name='flight-contact-shadows';this.flightShadows.count=0;this.flightShadows.visible=false;
    this.flightShadows.instanceMatrix.setUsage(T.DynamicDrawUsage);this.flightShadows.frustumCulled=false;this.flightShadows.renderOrder=1;
    this.scene.add(this.flightShadows);
    const basic=()=>new T.MeshBasicMaterial({toneMapped:false});
    const light=(opacity=1)=>new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
    this.streaks=new LightStrokes(this.scene,880+720,'tracer');
    this.beams=new LightStrokes(this.scene,720);
    this.waves=new Instances(this.scene,new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:softMap(true),transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,toneMapped:false}),60);
    this.facing=new T.Quaternion();
    this.rings=new Instances(this.scene,new T.RingGeometry(.965,1,72).rotateX(-Math.PI/2),light(.87),132);
    this.pillars=new Instances(this.scene,new T.CylinderGeometry(.54,.58,1,16,1,true),light(.21),50);
    this.flares=new Instances(this.scene,new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,toneMapped:false}),370);
    this.chips=new Instances(this.scene,new T.IcosahedronGeometry(.5,0),basic(),240);
    this.vapor=new Instances(this.scene,new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:soft,transparent:true,opacity:.30,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}),155);
    this.flightEffects=[this.waves,this.rings,this.pillars,this.flares,this.chips,this.vapor];
    this.dustAt=0;
    this.resetCamera=true;this.quality=quality;this.scale=1;this.samples=[];this.lastAdjust=0;
    this.motionPreference=matchMedia('(prefers-reduced-motion: reduce)');this.lowMotion=this.motionPreference.matches;
    this.motionPreference.addEventListener('change',e=>{this.lowMotion=e.matches;if(e.matches)this.assault.reset();});
    this.xrHud=this.makeXrHud();
    const rim=[[-1.048,.14,-.975],[1.048,.14,-.975],[0,1.044,-.974],[0,-1.045,-.974]];
    this.cockpitDamage.sectors.forEach(({mesh},i)=>{const [x,y,z]=rim[i];mountInstrument(mesh,{x,y,z,rx:0,ry:0});});
    this.aperture=new CabinAperture(this.cabin,[this.xrHud.mesh,this.radioPanel.mesh,this.radioPanel.signal,this.xrCourse.radar.mesh,...this.cockpitDamage.sectors.map(s=>s.mesh)]);
    this.interiorScreens=[this.xrHud.mesh,this.radioPanel.mesh,this.xrCourse.radar.mesh];
    this.assault=new AssaultExposure();this.slipstream=new Slipstream(this.scene);
    this.driveJets=new AssaultExhaust(this.scene);
    this.deckMirror=new DeckMirror();
    for(const object of [this.driveJets.flow,this.driveJets.igniters,this.wrecks.reactors.mesh,this.wrecks.plates.mesh,this.beams.mesh])reflectOnDeck(object);
    this.sun.layers.enable(1);
    this.setQuality(quality);
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();
  }
  changeStage(stage){
    if(this.stage.id===stage.id)return;
    this.traffic.releaseStage();
    this.atmosphere.mesh.material.uniforms.weatherNoise.value.dispose();
    const old=this.fieldBatches;old.set(false);old.field.removeFromParent();
    if(this.stage.episode===1)this.harborField=old;
    else {old.dispose();old.field.userData.dispose?.();}
    for(const root of [this.atmosphere.mesh,this.serviceMarkers.root]){
      root.removeFromParent();root.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
    }
    this.stage=stage;lightStage(stage,this.scene,this.sun,this.optics.disc);
    const compact=this.compactFlight(this.quality);
    const field=stage.episode===1&&this.harborField?this.harborField.field:world(stage,compact,compact||this.quality==='low'||this.quality!=='high'&&navigator.maxTouchPoints>0);
    this.fieldBatches=stage.episode===1&&this.harborField?this.harborField:new FlightFieldBatches(field);
    this.scene.add(field);harborUniforms.portSky.value=field.userData.panorama;
    this.updateFieldObjects=field.userData.updateFieldObjects;
    this.optics.solids=stage.blocks.map(b=>opticalBox(b.x,((b.bottom??0)+b.h)/2,b.z,b.w,b.h-(b.bottom??0),b.d)).concat(field.userData.opticalSolids??[]);
    this.atmosphere=new HarborAtmosphere(this.scene,stage);this.serviceMarkers=new ServiceMarkers(this.scene,stage);
    this.camera.far=Math.max(680,Math.ceil(Math.hypot(2*stage.limits.x,2*stage.limits.z,stage.limits.ceiling)+160));
    this.camera.updateProjectionMatrix();this.flightBudget=null;this.configureField();
  }
  setQuality(q){
    this.quality=q;this.autoCeiling=document.body.classList.contains('touch-play')?.94:1.08;
    this.scale=q==='low'?.74:q==='high'?1.25:this.autoCeiling;
    this.probe=null;this.fallbackHold=0;this.lastAdjust=this.time;
    applySessionQuality(this.renderer,q);this.configureField();this.resize();
  }
  compactFlight(quality){return this.renderer.xr.isPresenting&&(this.standalone||quality!=='high');}
  configureField(){
    const immersive=this.renderer.xr.isPresenting,compact=this.compactFlight(this.quality);
    // More depth separation on distant flight paths while retaining the interior within arm's reach.
    const near=immersive ? .24 : .12;
    if(this.camera.near!==near){this.camera.near=near;this.camera.updateProjectionMatrix();}
    this.renderer.shadowMap.enabled=this.quality!=='low'&&!compact;
    if(this.stage.setting)this.fieldBatches.field.userData.setFlightSky?.(compact||this.quality==='low'||this.quality!=='high'&&navigator.maxTouchPoints>0);
    if(this.flightBudget===compact)return;
    this.flightBudget=compact;
    // The stereo flight pass draws both emissions into the same target. Deck reflections keep their own beam list.
    this.beams.destination=compact?this.streaks:null;
    this.glass.economy=compact;this.glass.setLayout(this.glass.layout);
    const field=this.fieldBatches.field;
    if(this.run)field.userData.prepareEquipment?.(compact);
    this.atmosphere.setCompact(compact);this.combiner.uniforms.economy.value=compact;
    if(!this.stage.setting)field.userData.setFlightSky?.(compact);field.userData.setFlightDeck?.(compact);this.fieldBatches.set(compact);
    this.slipstream.mesh.visible=false;
    if(compact){
      if(this.run?.stage.id===this.stage.id)this.traffic.prepareStage(this.stage,this.run.frame.id);
      this.primeDrive=true;
    }
  }
  resize(){
    if(this.renderer.xr.isPresenting)return;
    const w=this.host.clientWidth||window.innerWidth,h=this.host.clientHeight||window.innerHeight;
    const density=Math.min(window.devicePixelRatio||1,this.quality==='high'?1.65:1.35);
    this.renderer.setPixelRatio(density*Math.max(1,this.scale));
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
    // The pilot's optical inscriptions retain at least one sample per CSS pixel, even when scenery scales down.
    this.film.resize(Math.max(1,Math.floor(w*density*this.scale)),Math.max(1,Math.floor(h*density*this.scale)));
  }
  sample(dt){
    if(dt<=0||dt>.16||this.renderer.xr.isPresenting||document.hidden)return;
    this.samples.push(dt*1000);if(this.samples.length>160)this.samples.shift();
    if(this.quality!=='auto'||this.samples.length<100||this.time-this.lastAdjust<4)return;
    const avg=this.samples.slice(-80).reduce((a,b)=>a+b,0)/80;
    const measured=this.gpu.samples>=6;
    if(!measured && this.time<this.fallbackHold)return;
    if(!measured && this.probe){
      if(avg>this.probe.avg*.93){
        this.scale=this.probe.scale;this.resize();this.fallbackHold=this.time+25;
      }
      this.probe=null;this.lastAdjust=this.time;return;
    }
    const load=measured?this.gpu.ms:avg,high=measured?16:23,low=measured?10.5:15.5;
    const next=load>high?Math.max(.66,this.scale-.09):load<low?Math.min(this.autoCeiling,this.scale+.04):this.scale;
    if(!measured&&next<this.scale)this.probe={scale:this.scale,avg};
    if(Math.abs(next-this.scale)>.001){this.scale=next;this.lastAdjust=this.time;this.resize();}
  }
  makeXrHud(){return new CockpitInstruments(this.cabin);}
  compactArmor(){return this.flightBudget||this.quality==='low'||(this.quality!=='high'&&document.body.classList.contains('touch-play'));}
  async prepareArmor(frame){
    if(this.flightBudget)this.traffic.prepareStage(this.stage,frame);
    const suffix=this.compactArmor()?'-compact':'';
    const needed=this.stage.episode===1?[loadModel('boss'+suffix)]:[];
    if(frame==='luna'&&!this.renderer.xr.isPresenting)needed.push(loadModel('player'+suffix));
    if(this.fieldBatches.field.userData.prepareEquipment)needed.push(this.fieldBatches.field.userData.prepareEquipment(this.flightBudget));
    await Promise.allSettled(needed);
  }
  radioXR(message){this.radioPanel.update(message);this.radioPanel.signal.visible=false;}
  enterSeat(){
    this.standalone=standaloneHeadset(navigator);this.configureField();
    this.flightSamples=null;this.glass.dirty=true;this.seated=false;this.seatAngle=0;this.xrHud.leave();
    return prepareCockpitArt();
  }
  leaveSeat(){this.leaveMissionBay();this.cabin.visible=false;this.sight.visible=false;this.xrTarget.mesh.visible=false;this.seated=false;this.radioXR(null);this.xrHud.leave();this.xrCourse.hide();this.loadingCard?.leave();
    this.assault.reset();this.slipstream.mesh.visible=false;this.configureField();
    this.rig.position.set(0,0,0);this.rig.rotation.set(0,0,0);this.resetCamera=true;}
  hudXR(rows,menu,art){this.xrHud.update(rows,menu,this,art);}
  bind(run){
    this.driveJets.clear();
    this.wrecks.reset();this.atmosphere.reset();
    for(const obj of this.actors.values()){
      this.group.remove(obj.root,obj.shadow);
      releaseArmor(obj);
      if(!obj.sharedGeometry)obj.root.traverse(m=>m.geometry?.dispose());
      obj.shadow.geometry.dispose();
    }
    this.actors.clear();this.fx=[];this.optics.reset();this.run=run;this.resetCamera=true;this.shake=0;this.contactKick=null;this.impactBlur=0;this.dustAt=0;
    this.courseContact=null;this.xrCourse.hide();
    this.contacts.reset();this.ordnance.clear();this.melee.reset();this.cockpitDamage.reset();this.serviceMarkers.reset();this.assault.reset();
  }
  actor(id,model,elite=false){
    if(!this.actors.has(id)){
      const r=id==='player'?makeRig(model,elite):this.traffic.rig(model,elite);reflectOnDeck(r.root);this.group.add(r.root);
      r.shadow=new T.Mesh(new T.PlaneGeometry(1,1),this.blobMaterial);r.shadow.rotation.x=-Math.PI/2;r.shadow.renderOrder=1;this.group.add(r.shadow);
      this.actors.set(id,r);
    }
    return this.actors.get(id);
  }
  puff(pos,color,count,size,force){
    const limited=this.quality==='low'||this.renderer.xr.isPresenting;
    const mult=(limited ? .62 : 1)*(this.lowMotion ? .68 : 1);
    for(let i=0;i<Math.ceil(count*mult);i++){
      const a=Math.random()*6.28,v=(.3+Math.random())*force,life=.22+Math.random()*.42;
      this.fx.push({kind:i%3?'chip':'glow',p:{...pos},v:{x:Math.cos(a)*v,y:(.2+Math.random())*v,z:Math.sin(a)*v},life,max:life,color,size:size*(.3+Math.random())});
    }
    if(this.fx.length>340)this.fx.splice(0,this.fx.length-340);
  }
  events(events){
    const cameraImpulse=!this.renderer.xr.isPresenting&&!this.lowMotion;
    for(const e of events){
      if(e.type==='end')this.clearAssault();
      this.serviceMarkers.event(e);this.atmosphere.event(e,this.run.time);
      if(e.type==='hit'||e.type==='hurt'){
        const rig=this.actors.get(e.id);
        if(e.type==='hit'&&e.swingId!=null)this.melee.contact(e,this.run.stage);
        if(rig&&e.normal)reactToContact(rig,e,this.lowMotion);
        if(e.type==='hit'||!this.renderer.xr.isPresenting)this.contacts.strike(e);
        if(e.type==='hurt')this.cockpitDamage.hit(e.normal);
        const close=e.melee||isMelee(e.action)||e.action==='charge';
        this.optics.emit(e.type==='hurt'?'incoming':close?'meleeContact':e.guarded?'stagger':'impact',e.pos,clamp(e.force??.4,.4,1.15));
        if(close&&cameraImpulse&&(e.swingHold>0||e.type==='hurt'))this.impactBlur=Math.max(this.impactBlur,(e.finisher||e.direct) ? .72 : .56);
        if(cameraImpulse&&e.type==='hit'&&e.hitStopSeconds){
          if(e.swingHold>0&&!this.contactKick)this.contactKick={age:0,life:e.hitStopSeconds+.036,hand:e.slot%2?-1:1,amplitude:(e.action==='smash'?.23:e.action==='lash'?.145:.19)*(e.finisher?1.14:1)};
        }else if(close&&cameraImpulse)this.shake=Math.max(this.shake,e.guarded?.095:e.direct?.21:.15);
      }
      if(e.type==='projectileImpact')this.ordnance.contact(e,this);
      if(e.type==='enemyFire'&&e.dir){noteWeaponDirection(this.actors.get(e.id),e.dir);this.ordnance.muzzle(e,this.run.time,true);}
      if(e.type==='bossFire'&&e.dir)noteWeaponDirection(this.actors.get(e.id),e.dir);
      if(e.type==='propBreak'&&this.stage.fragile&&Math.hypot(e.pos.x-this.run.actor.x,e.pos.z-this.run.actor.z)<190){
        this.puff(e.pos,e.kind==='coolant'?0x96dfe0:0xffb760,22,1.05,11);
        this.optics.emit('blast',e.pos,.73);
      }
      if(e.type==='shellShed')this.wrecks.capture(e,this.actor(e.id,e.model),this.run.stage,releaseArmor);
      const hullLost=e.type==='destroy'&&e.id!=='player'&&e.model;
      if(hullLost){
        const rig=this.actor(e.id,e.model,e.impactClass==='warden');
        const body=e.boss&&this.run.units.find(b=>b.id===e.id);
        const boss=e.boss&&body?.role!=='projection'&&body?.faction!=='ally'&&body?.faction!=='neutral';
        this.wrecks.capture(boss===e.boss?e:{...e,boss},rig,this.run.stage,releaseArmor);
        this.optics.emit('blast',e.pos,boss?1.7:e.heavy?1.10:.75);
        const a=this.run.actor,d=Math.hypot(e.pos.x-a.x,e.pos.y-a.y-a.center,e.pos.z-a.z);
        if(cameraImpulse){
          const falloff=1/(1+(d/46)**2);
          this.shake=Math.max(this.shake,(boss?.70:e.heavy?.40:.19)*falloff);
          this.impactBlur=Math.max(this.impactBlur,(boss?.83:e.heavy?.49:.23)*falloff);
        }
        if(e.height-e.floor<e.radius){
          const size=boss?2.8:e.heavy?1.9:1.4,lanes=this.quality==='low'||this.renderer.xr.isPresenting?5:9;
          for(let i=0;i<lanes;i++){
            const angle=i*Math.PI*2/lanes+e.yaw,dx=Math.cos(angle),dz=Math.sin(angle);
            this.fx.push({kind:'smoke',p:{x:e.pos.x+dx*e.radius*.62,y:e.floor+.24,z:e.pos.z+dz*e.radius*.62},
              v:{x:dx*size*3,y:.85,z:dz*size*3},size:e.radius*size,life:.67,max:.67,color:0xa8957e});
          }
        }
      }
      if(e.type==='blast'||(e.type==='destroy'&&!hullLost)){
        const size=e.boss?9:e.size||3.3,allied=e.type==='blast'&&e.owner==='player',color=allied?alliedColor:hostileColor;
        this.puff(e.pos,allied?0xbef7ff:0xffb653,e.boss?58:23,size*.28,size*2.3);
        this.optics.emit(allied?'alliedBlast':'blast',e.pos,clamp(size/5,.70,1.75));
        this.fx.push({kind:'wave',p:{...e.pos},ground:e.pos.y<3.4,size:e.radius?2*e.radius:size*3,life:.44,max:.44,color});
        if(e.type==='blast'&&e.radius>0&&e.high==null)this.fx.push({kind:'blastFront',p:{...e.pos},radius:e.radius,size:e.radius,life:.36,max:.36,color});
        for(let i=0;i<(e.boss?16:6);i++){const a=Math.random()*Math.PI*2;
          this.fx.push({kind:'smoke',p:{...e.pos},v:{x:Math.cos(a)*size,y:size*(1.2+Math.random()),z:Math.sin(a)*size},size:size*1.4,life:.92,max:.92,color:0x4f5558});}
        this.fx.push({kind:'flash',p:{...e.pos},life:.24,max:.24,color,size:size*3.8});
        if(cameraImpulse)this.shake=Math.max(this.shake,e.boss?.40:.09);
      }
      if(e.type==='beam'||e.type==='enemyRay'){
        const hostile=e.type==='enemyRay',life=hostile?.16:.21;
        const diameter=e.diameter??(hostile?1.24:.86);
        const color=hostile?0xff824a:e.action==='wave'?0x879cff:e.action==='rail'?0x89dfff:0x4cf1cc;
        this.fx.push({kind:'beam',p:e.pos,end:e.end,life,max:life,size:diameter,color});
        this.optics.lightBeam(e.pos,e.end,diameter,color,life);
        if(e.contact)this.optics.emit(e.heavy?'rail':'beam',e.end,e.heavy?1:.7);
      }
      if(e.type==='slash'){
        const a=this.run.actor;
        if(a.grounded){
          const side=e.side==='right'||e.slot===0?1:-1,dx=Math.cos(a.yaw)*side,dz=Math.sin(a.yaw)*side;
          const pos={x:a.x+dx*.91,y:a.y+.16,z:a.z+dz*.91};
          this.fx.push({kind:'smoke',p:pos,v:{x:dx*2.5,y:.74,z:dz*2.5},size:e.hit?1.53:1.07,life:.30,max:.30,color:0xb0aaa1});
        }
      }
      if(e.type==='fire'){
        const rig=this.actors.get('player'),melee=isMelee(e.action);

        if(!melee)this.ordnance.muzzle(weaponFlash(rig,e),this.run.time,false);
        if(rig&&!melee&&e.slot<2)rig.arms[e.slot===0?1:0].userData.kick=1;
        const optical=['rail','beam','laser','wave','pulse'].includes(e.action);
        if(!melee)this.optics.emit(optical?(e.action==='rail'?'rail':'beam'):'muzzle',e.pos,optical?.82:.67);
        if(!melee)this.fx.push({kind:'flash',p:e.pos,life:.085,max:.085,color:optical?0xa8ffef:0xffdc8d,size:optical?3.8:2.65});
      }
      if(e.type==='weaponRecoil'&&cameraImpulse){
        this.shake=Math.max(this.shake,e.strength*.105);
      }
      if(e.type==='enemyRay'||e.type==='bossBeam'){
        this.fx.push({kind:'flash',p:e.pos,life:.11,max:.11,size:3.8,color:0xffc188});
      }
      if(e.type==='bossMissile'||e.type==='bossDash'||e.type==='bossPhase'){
        const phase=e.type==='bossPhase';
        this.fx.push({kind:'wave',p:{...e.pos},ground:false,life:phase?.45:.16,max:phase?.45:.16,size:phase?14:3.3,color:hostileColor});
        if(phase||e.type==='bossDash')this.optics.emit('incoming',e.pos,phase?1.2:.8);
        if(e.type==='bossDash')this.puff(e.pos,0xe19a73,10,.52,9);
      }
      if(e.type==='boost'&&cameraImpulse)this.shake=e.kind==='ab'?.105:.073;
      if(e.type==='stagger'||e.type==='interrupt'){
        if(e.id!=='player'||!this.renderer.xr.isPresenting)this.contacts.strike(e,true);
        this.puff(e.pos,0xffc650,21,.4,12);this.optics.emit('stagger',e.pos);
        this.fx.push({kind:'wave',p:e.pos,ground:false,life:.32,max:.32,size:8,color:0xffd070});
      }
      if(e.type==='repair'||e.type==='zone'||e.type==='service')this.puff(e.pos,0x8dffb9,22,.67,9);
      if(e.type==='hurt'&&cameraImpulse)this.shake=Math.max(this.shake,.15);
    }
  }
  follow(run,dt,chassis=null){
    const a=run.actor,v=run.view,xr=this.renderer.xr.isPresenting;this.xrHud.mesh.visible=xr;this.cabin.visible=xr;
    if(xr){
      this.aperture.fit(this.renderer.xr.getCamera().cameras);
      if(!this.seated){
        this.closePass.clear();
        const eyes=this.renderer.xr.getCamera().cameras;
        if(eyes.length){
          this.cabin.position.set(0,0,0);
          for(const eye of eyes)this.cabin.position.add(tmp.setFromMatrixPosition(eye.matrix));
          this.cabin.position.multiplyScalar(1/eyes.length);
          this.seatAngle=this.aperture.heading;
          this.cabin.rotation.y=this.seatAngle;this.seated=true;
        }
      }
      const seat=this.closePass.sample(run,chassis?.yaw??v.yaw,chassis?.pitch??v.pitch,dt,this.gentleCloseTurn);
      this.rig.rotation.set(seat.pitch,-seat.yaw,0,'YXZ');
      this.seatCorrection.setFromAxisAngle(T.Object3D.DEFAULT_UP,-this.seatAngle);
      this.rig.quaternion.multiply(this.seatCorrection);
      this.rig.position.set(chassis?.x??a.x,chassis?.y??(a.y+a.center),chassis?.z??a.z)
        .sub(tmp.copy(this.cabin.position).applyQuaternion(this.rig.quaternion));
      this.resetCamera=true;return;
    }
    this.closePass.clear();this.seated=false;this.rig.position.set(0,0,0);this.rig.rotation.set(0,0,0);
    if(run.arrival&&!this.lowMotion){
      const t=run.arrival.age/14.6;
      this.camera.position.set(a.x+19*(1-t)+3,a.y+5+5*(1-t),a.z+14-t*3);
      this.camera.lookAt(a.x,a.y+3.3,a.z-4-16*t);this.resetCamera=true;return;
    }
    const s=Math.sin(v.yaw),c=Math.cos(v.yaw),p=v.pitch,d=a.ab?14:11.5;
    const height=run.hard?5.25:4.7,side=run.hard?3.65:2.55;
    aim.set(a.x+side*c,a.y+height,a.z+side*s);
    camGoal.set(aim.x-s*d*Math.cos(p),aim.y+1.55-Math.sin(p)*d,aim.z+c*d*Math.cos(p));
    let fraction=Math.min(1,reliefEntry(aim,camGoal,run.stage.relief));for(const box of run.stage.blocks)fraction=Math.min(fraction,boxEntry(aim,camGoal,box,.34));
    if(fraction<1)camGoal.lerpVectors(aim,camGoal,Math.max(.08,fraction-.035));
    camGoal.y=Math.max(.8+reliefHeight(run.stage.relief,camGoal.x,camGoal.z),camGoal.y);
    if(this.resetCamera)this.camera.position.copy(camGoal);else this.camera.position.lerp(camGoal,ease(15,dt));
    const t=run.target;
    if(run.hard&&t)aim.set(t.x,t.y+t.center,t.z);
    else{
      // Converge the over-shoulder camera on the simulated bore at the contact's range.
      const r=t?Math.max(3,run.targetDistance):105,flat=r*Math.cos(p);
      aim.set(a.x+s*flat,a.y+a.center+r*Math.sin(p),a.z-c*flat);
    }
    if(this.shake&&!this.lowMotion){
      this.camera.position.x+=Math.sin(this.time*91)*this.shake*.3;
      this.camera.position.y+=Math.cos(this.time*77)*this.shake*.3;
    }
    if(this.contactKick&&!this.lowMotion){
      const k=this.contactKick,t=k.age/k.life,thrust=k.amplitude*Math.pow(1-t,2)*Math.cos(t*4.3);
      this.camera.position.x+=thrust*k.hand*c;this.camera.position.z+=thrust*k.hand*s;this.camera.position.y+=thrust*.63;
    }
    this.resetCamera=false;this.camera.lookAt(aim);const fov=(this.camera.aspect<1.5?69:62)+this.assault.amount*8;
    if(Math.abs(this.camera.fov-fov)>.04){this.camera.fov+=(fov-this.camera.fov)*ease(8,dt);this.camera.updateProjectionMatrix();}
  }
  marks(run){
    const rings=this.rings,buf=this.pillars;
    if(run.arrival)return;
    const next=run.guide;
    if(next){
      const pulse=this.lowMotion?.5:(1+Math.sin(this.time*3))*.5,y=next.height;
      rings.add(next.x,y+.19,next.z,next.radius,1,next.radius,0x69e5ee);
      rings.add(next.x,y+.22,next.z,2.2+pulse*.65,1,2.2+pulse*.65,0xa4fff3);
      buf.add(next.x,y+4.8,next.z,.19,9.6,.19,0x5cdbe4);
      this.flares.add(next.x,y+8.9,next.z,2.6,2.6,1,0xa8fff6,this.facing);
    }
    for(const u of run.units){
      if(u.hp<=0||u.departed)continue;
      if((u.barrier||u.spec.model==='rival-minimax'&&u.copied&&u.hurt>1.3)&&Math.hypot(u.x-run.actor.x,u.z-run.actor.z)<230){
        const r=u.radius*1.62,y=u.y+u.center,color=u.barrier==='symphony'?0xcf92ed:u.barrier?0x91ebf4:0xffbbda;
        const angle=this.lowMotion?0:this.time*.62;
        for(let j=0;j<3;j++){
          const a=angle+j*Math.PI*2/3,px=u.x+Math.sin(a)*r,pz=u.z+Math.cos(a)*r;
          this.streaks.line({x:px,y:y-r*.38,z:pz},{x:px,y:y+r*.38,z:pz}, .15,color,'edge',.85);
          this.flares.add(px,y,pz,1.38,1.38,1,color,this.facing);
        }
        rings.add(u.x,y-r*.39,u.z,r,1,r,color);rings.add(u.x,y+r*.39,u.z,r,1,r,color);
      }
      if(!u.aim)continue;
      const m=u.aim,origin={x:u.x,y:u.y+u.center,z:u.z},point=m.point;
      const t=clamp(1-m.left/m.volley.windup,0,1);
      const col=t>.68?0xffb076:0xdc594d;
      const cutoff=wallEntry(origin,point,run.stage);
      const end=cutoff<1?at(origin,point,cutoff):point;
      this.streaks.line(origin,end,(m.volley.ray?.18:.095)+.12*t,col,'warning',.81+.27*t);
      if(m.volley.ray){const r=.45+.50*t;rings.add(end.x,end.y,end.z,r,1,r,col);}
      const size=(m.volley.ray?3.2:1.2)+2*t;this.flares.add(origin.x,origin.y,origin.z,size,size,1,col,this.facing);
    }
    for(const h of run.hazards)if(h.ownerId==='ice-sighting'&&h.age<0){
      const r=3.6+(1+Math.sin(h.age*7))*.65;rings.add(h.end.x,.26,h.end.z,r,1,r,0xffa670);
      this.streaks.line(h.pos,h.end,.17,0xff9564,'warning',.87);
    }
    bossWarnings(this,run);
    for(const z of run.stage.zones)if(!run.zones.has(z.id)){
      const r=3.9+Math.sin(this.time*2)*.6;rings.add(z.x,.16,z.z,r,1,r,0x79ecbf);buf.add(z.x,6,z.z,.27,12,.27,0x76eabd);
      this.flares.add(z.x,3,z.z,2.4,2.4,1,0x99ffcf,this.facing);
    }
  }
  prepareFleetHangar(){
    if(!(this.missionBay instanceof FleetHangar)){
      this.leaveMissionBay();this.missionBay=new FleetHangar();this.bayReveal=.38;
    }
    return this.missionBay.ready;
  }
  drawMissionBay(presentation,dt,controls){
    const r=this.renderer;
    if(!presentation)return false;
    if(presentation.screen==='result'){
      if(!(this.missionBay instanceof MissionBay)){this.leaveMissionBay();this.missionBay=new MissionBay();this.bayReveal=.38;}
    }else if(!(this.missionBay instanceof FleetHangar))this.prepareFleetHangar().catch(()=>{});
    this.bayReveal=Math.max(0,this.bayReveal-dt);
    const departure=presentation.screen==='launch'?Math.max(0,((presentation.departure||0)-.78)/.22):0;
    this.shadeScene(this.missionBay.scene,Math.max(this.bayReveal/.38,departure,(this.missionBay.warp||0)/.21));
    const auto=r.info.autoReset;
    if(auto){r.info.reset();r.info.autoReset=false;}
    const before=r.info.render.calls;
    try{this.missionBay.draw(r,presentation,dt,this.lowMotion,controls);}
    finally{this.stereoCalls=r.info.render.calls-before;r.info.autoReset=auto;}
    return true;
  }
  shadeScene(scene,amount){
    if(amount<.001){this.shade?.removeFromParent();return;}
    if(!this.shade){
      const material=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
        uniforms:{amount:{value:0}},
        vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:'uniform float amount;void main(){gl_FragColor=vec4(.014,.025,.031,amount);}'});
      this.shade=new T.Mesh(new T.PlaneGeometry(2,2),material);
      this.shade.name='mission-fade';this.shade.frustumCulled=false;this.shade.renderOrder=10000;
    }
    if(this.shade.parent!==scene)scene.add(this.shade);
    this.shade.material.uniforms.amount.value=Math.min(1,amount);
  }
  leaveMissionBay(){this.shade?.removeFromParent();if(this.missionBay){this.missionBay.dispose();this.missionBay=null;}}
  drawLoading(card){
    if(!this.renderer.xr.isPresenting)return false;
    this.loadingCard??=new LoadingCard();
    this.rig.updateWorldMatrix(true,false);
    if(this.renderer.xr.getCamera().cameras.length)this.renderer.xr.updateCamera(this.camera);
    this.loadingCard.draw(this.renderer,this.camera,card);
    return true;
  }
  draw(run,dt,wallDt=dt,showSight=true,chassis=null){
    this.loadingCard?.leave();this.configureField();
    this.assault.update(run,dt,showSight&&!this.lowMotion);
    this.time+=dt;this.impactBlur*=Math.exp(-dt*13);
    if(this.impactBlur<.018||this.lowMotion||this.renderer.xr.isPresenting)this.impactBlur=0;
    this.shake=Math.max(0,this.shake-dt*.65);
    if(this.contactKick){this.contactKick.age+=dt;if(this.contactKick.age>=this.contactKick.life||this.renderer.xr.isPresenting)this.contactKick=null;}
    this.sample(wallDt);this.follow(run,dt,chassis);
    const xr=this.renderer.xr.isPresenting;
    this.rig.updateWorldMatrix(true,false);
    if(xr&&this.renderer.xr.getCamera().cameras.length)this.renderer.xr.updateCamera(this.camera);
    this.camera.updateWorldMatrix(true,false);this.camera.getWorldQuaternion(this.facing);
    this.workMarker.update(run);this.serviceMarkers.update(run,dt);this.cockpitDamage.update(dt,this.lowMotion);this.updateFieldObjects?.(run);
    this.fieldBatches.update(run.actor);
    this.courseContact=missionContact(run,this.courseContact?.id);
    this.optics.update(dt,this.camera,xr,this.quality==='low',this.lowMotion,run.hazards.find(h=>h.age>=0&&(h.kind==='sweep'||h.kind==='laser')),run.actor);
    const glowTime=this.lowMotion?0:this.time;
    this.beams.mesh.material.uniforms.clock.value=this.streaks.mesh.material.uniforms.clock.value=glowTime;
    const liveGlass=showSight&&run.status==='active';
    const xrEyes=xr?this.renderer.xr.getCamera().cameras:this.flatEyes;
    this.sight.visible=xr&&liveGlass&&this.seated&&xrEyes.length>0;this.combiner.screenOn=!xr&&liveGlass;
    this.xrTarget.mesh.visible=false;
    let headYaw=0;
    this.flatContact=null;
    if(this.combiner.screenOn){
      const state=sightState(run),target=run.target;
      if(!run.arrival&&onTarget(state))this.flatContact=this.project(target,target.center);
      const texture=this.flatContact?.visible?this.xrTarget.materialFor(state).uniforms.marks.value:null;
      this.combiner.track(this.flatContact,texture,this.glass.layout);
    }
    if(this.sight.visible){
      this.eyeRotation.setFromRotationMatrix(xrEyes[0].matrixWorld);
      const ray=tmp.set(0,0,-1).applyQuaternion(this.eyeRotation);
      headYaw=wrap(this.closePass.yaw-Math.atan2(ray.x,-ray.z));
      this.combiner.seat(this.cabin,this.aperture);
      this.glass.fitStereo(xrEyes,this.combiner.neutralWidth);
      this.xrTarget.update(sightState(run),chassis?.contact??run.target,this.closePass.settling);
    }
    this.combiner.expose(this.optics,this.lowMotion,xr,headYaw);
    if(liveGlass){
      this.combiner.cool(run,this.glass.mountOrder);
      if(this.glass.update(run,this.weaponKeys,this.courseContact,xr?run.actor.yaw:this.courseHeading()))this.combiner.upload(this.glass);
    }
    if(this.sight.visible)this.xrCourse.update(run,this.courseContact,this.time,this.glass.channels);
    else this.xrCourse.hide();
    // Patrols stay in the simulation on a speed run. Pose distant hulls only when an eye can see them.
    const eyes=xrEyes.length?xrEyes:this.flatEyes;
    for(let i=0;i<eyes.length;i++){
      const eye=eyes[i],frustum=this.hullFrusta[i]??(this.hullFrusta[i]=new T.Frustum());
      this.clipMatrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
      frustum.setFromProjectionMatrix(this.clipMatrix,eye.coordinateSystem,eye.reversedDepth);
    }
    this.eyeCenter.setFromMatrixPosition(eyes[0].matrixWorld);
    if(eyes.length===2)this.eyeCenter.lerp(tmp.setFromMatrixPosition(eyes[1].matrixWorld),.5);
    if(this.flightBudget&&eyes[0]){
      this.eyeRotation.setFromRotationMatrix(eyes[0].matrixWorld);
      this.fieldBatches.select(this.eyeCenter,this.eyeRotation,this.hullFrusta,eyes.length);
    }
    // Select each effect once against the union of the current eye frusta.
    for(const batch of this.flightEffects)batch.visibleTo(xr?this.hullFrusta:null,eyes.length);
    if(xr){
      this.cabin.updateWorldMatrix(true,false);
      for(const screen of this.interiorScreens){
        if(!screen.visible)continue;
        screen.matrixWorld.multiplyMatrices(this.cabin.matrixWorld,screen.matrix);
        screen.layers.mask=panelInLenses(screen,this.hullFrusta,eyes.length)?1:0;
      }
      this.driveJets.eye.value.copy(this.eyeCenter);
      const forward=this.driveJets.forward.value;
      // XRManager supplies composed eye matrices without parenting the two cameras to the rig.
      // getWorldDirection() would recompute those matrices in tracking space and discard the flight pose.
      forward.setFromMatrixColumn(eyes[0].matrixWorld,2).negate();
      if(eyes.length===2)forward.sub(tmp.setFromMatrixColumn(eyes[1].matrixWorld,2)).normalize();
    }
    this.flightShadows.count=0;
    this.driveJets.begin(run,this.lowMotion,this.seated,chassis?.time);this.traffic.begin();
    for(const b of [run.actor,...run.units]){
      let visible=b.hp>0&&!b.departed;
      const dx=b.x-run.actor.x,dz=b.z-run.actor.z;
      const distanceSq=dx*dx+dz*dz;
      if(run.story&&distanceSq>(b.spec?.boss?1250:this.flightBudget?320:580)**2)visible=false;
      if(visible&&distanceSq>(this.flightBudget?35*35:350*350)){
        this.hullBounds.center.set(b.x,b.y+b.center,b.z);this.hullBounds.radius=b.radius+22;
        visible=eyes.some((_,i)=>this.hullFrusta[i].intersectsSphere(this.hullBounds));
      }
      if(!visible){
        if(this.wrecks.hulls.has(b.id))continue;
        const parked=this.actors.get(b.id);
        if(parked?.root.parent){parked.root.visible=parked.shadow.visible=false;this.group.remove(parked.root,parked.shadow);}
        continue;
      }
      const type=b===run.actor?run.frame.id:b.spec.model;
      const r=this.actor(b.id,type,b.spec?.fieldBoss);
      if(!r.root.parent)this.group.add(r.root,r.shadow);
      const placement=chassis?.contact,display=placement?.body===b?placement:b;
      r.root.visible=!(xr&&b===run.actor);r.shadow.visible=true;
      if(b===run.actor?!xr&&type==='luna':type==='shrimp')mountArmor(r,type,this.compactArmor());
      const radius=b.spec?.boss?13:b.radius*2.5;
      let instanced=false;
      if(this.flightBudget&&b!==run.actor&&!b.spec.boss&&!b.spec.elite&&!b.spec.fieldBoss){
        const near=b.id===run.targetId?123:71;
        r.distant=distanceSq>(near+(r.distant?0:16))**2;
        if(r.distant&&this.traffic.pools.has(type)){
          r.root.position.set(display.x,display.y,display.z);r.root.rotation.y=-b.yaw;
          instanced=this.traffic.add(type,r.root,this.hullFrusta,eyes.length);
          if(instanced){r.root.visible=false;r.shadow.visible=distanceSq<140**2;}
        }
      }
      if(!instanced){
        pose(r,b,run.time,dt,b===run.actor,b===run.actor?run.view.yaw:b.yaw);
        if(display!==b)r.root.position.set(display.x,display.y,display.z);
        else if(xr&&chassis&&b===run.actor)r.root.position.set(chassis.x,chassis.y-b.center,chassis.z);
        if(r.root.visible)poseArmor(r,b,run.time,dt);
        if(this.flightBudget&&b!==run.actor&&this.traffic.addPosed(type,r,b.spec.fieldBoss,this.hullFrusta,eyes.length))r.root.visible=false;
      }
      if(b.type==='courier'){
        const lamp={x:b.x,y:b.y+b.center+1.6,z:b.z},pulse=.5+.5*Math.sin(run.time*8);
        this.flares.add(lamp.x,lamp.y,lamp.z,3.2+pulse*2.6,2.2+pulse,1,0xffcb6a,this.facing);
      }
      const floor=b.grounded?b.y:0;
      r.shadow.position.set(b.x+1,.085+floor,b.z+.7);r.shadow.scale.set(radius*1.2,Math.max(radius*.55,radius-b.y*.10),1);
      if(this.flightBudget&&r.shadow.visible&&this.flightShadows.count<this.flightShadows.instanceMatrix.count){
        r.shadow.updateMatrix();this.flightShadows.setMatrixAt(this.flightShadows.count++,r.shadow.matrix);r.shadow.visible=false;
      }
      if(!instanced||distanceSq<190**2)this.driveJets.add(run,b,r,this.lowMotion);
    }
    this.wrecks.updateHulls(this,dt,run.stage,eyes.length);
    this.flightShadows.visible=this.flightShadows.count>0;uploadActive(this.flightShadows.instanceMatrix,this.flightShadows.count);
    this.driveJets.end();this.traffic.end();
    this.marks(run);
    this.contacts.update(dt,this.quality==='low'||xr,this.lowMotion,this.streaks,this);
    const a=run.actor;
    if(run.time>=this.dustAt && a.grounded && Math.hypot(a.travelVelocity?.x??0,a.travelVelocity?.z??0)>8){
      this.dustAt=run.time+(this.quality==='low'?.11:.052);
      for(const side of [-1,1]){
        const {x:vx,z:vz}=a.travelVelocity,p={x:a.x+side*.55-vx*.035,y:a.y+.22,z:a.z-vz*.035};
        this.fx.push({kind:'smoke',p,v:{x:-vx*.12,y:1.1,z:-vz*.12},size:a.ab?3.4:1.7,life:.47,max:.47,color:0xc0bba3});
      }
    }
    this.atmosphere.update(run,this.quality==='low',xr,this.lowMotion);
    this.wrecks.updateDebris(this,dt,run.stage);
    this.ordnance.update(this,run,this.quality==='low'||xr,this.lowMotion);
    this.melee.update(this,dt,this.quality==='low'||xr,this.lowMotion);
    for(let i=this.fx.length-1;i>=0;i--){
      const f=this.fx[i];f.life-=dt;if(f.life<=0){this.fx.splice(i,1);continue;}
      const t=f.life/f.max,s=f.size*(f.kind==='flash'?.5+t*.7:.35+t*.65);
      if(f.v){f.p.x+=f.v.x*dt;f.p.y+=f.v.y*dt;f.p.z+=f.v.z*dt;if(f.kind!=='smoke')f.v.y-=dt*13;}
      if(f.kind==='blastFront')drawBlastFront(this,f,1-t,this.lowMotion||this.quality==='low'||xr);
      else if(f.kind==='chip')this.chips.add(f.p.x,f.p.y,f.p.z,s,s*.68,s*.75,f.color);
      else if(f.kind==='smoke'){const size=f.size*(1.55-t)*Math.min(1,t*3);this.vapor.add(f.p.x,f.p.y,f.p.z,size,size*.85,1,f.color,this.facing);}
      else if(f.kind==='beam'){
        this.beams.line(f.p,f.end,f.size,f.color,'beam',t*(.52+.53*t));
      }else if(f.kind==='wave'){
        const diameter=f.size*(.18+Math.sqrt(1-t)*.82);
        effectColor.setHex(f.color).multiplyScalar(t*t*(this.lowMotion?.43:.87));
        this.waves.add(f.p.x,f.ground?f.p.y+.05:f.p.y,f.p.z,diameter,diameter,1,effectColor,f.ground?horizontalRing:this.facing);
      }
      else this.flares.add(f.p.x,f.p.y,f.p.z,s,s,1,f.color,this.facing);
    }
    for(const bucket of [this.streaks,this.beams,this.waves,this.rings,this.pillars,this.flares,this.chips,this.vapor])bucket.end();
    aimSun(this.sun,run.actor);
    if(!xr&&this.quality==='auto')this.gpu.begin();
    this.deckMirror.draw(this.renderer,this.scene,this.camera,run,this.time,this.quality);
    this.renderFrame(xr&&xrEyes.length>0);
    if(xr&&liveGlass)this.recordHeadsetFrame(wallDt,run.actor.ab&&run.actor.speedMps>run.frame.speed);
    this.gpu.end();
  }
  renderFrame(eyesReady=false){
    const r=this.renderer,amount=this.lowMotion?0:Math.max(this.assault.amount,r.xr.isPresenting?0:this.impactBlur);
    if(r.xr.isPresenting){
      const auto=r.info.autoReset,updateEyes=r.xr.cameraAutoUpdate;
      if(auto){r.info.reset();r.info.autoReset=false;}
      const before=r.info.render.calls;
      try{
        if(eyesReady)r.xr.cameraAutoUpdate=false;
        this.slipstream.update(amount,this.time,this.run?.actor.travelVelocity);
        if(this.primeDrive){
          // Prepare the stereo programs on the covered preview, including the normally dark valves.
          const meshes=[this.slipstream.mesh,this.driveJets.flow,this.driveJets.wash,this.driveJets.igniters];
          const shown=meshes.map(m=>m.visible);
          try{
            for(const m of meshes)m.visible=true;
            r.render(this.scene,this.camera);this.primeDrive=false;
          }finally{meshes.forEach((m,i)=>{m.visible=shown[i];});}
          return;
        }
        r.render(this.scene,this.camera);
      }finally{
        this.stereoCalls=r.info.render.calls-before;r.info.autoReset=auto;r.xr.cameraAutoUpdate=updateEyes;
      }
      return;
    }
    if(this.quality==='low'&&this.film.target.width<r.domElement.width)this.film.drawScaled(r,this.scene,this.camera,amount);
    else if(this.quality!=='low'||amount>0)this.film.draw(r,this.scene,this.camera,this.optics,amount,this.quality==='low');
    else r.render(this.scene,this.camera);
    this.combiner.drawFlat(r);
  }
  recordHeadsetFrame(seconds,boost){
    if(!(seconds>0&&seconds<1))return;
    this.flightSamples??={flight:{},boost:{}};
    const m=boost?this.flightSamples.boost:this.flightSamples.flight;
    m.frames=(m.frames??0)+1;m.time=(m.time??0)+seconds;m.calls=(m.calls??0)+this.stereoCalls;
    if(m.time>=.45){
      m.fps=Math.round(m.frames/m.time);m.draws=Math.round(m.calls/m.frames);
      m.time=m.frames=m.calls=0;
    }
  }
  frameReadout(){
    if(!this.flightSamples)return '';
    const {flight,boost}=this.flightSamples;
    const value=(name,q)=>q.fps?name+' '+q.fps+' fps · '+q.draws+'콜':'';
    return [value('최근 비행',flight),value('AB',boost)].filter(Boolean).join('    |    ');
  }
  clearAssault(){
    const hadBlur=this.assault.amount>0;this.assault.reset();this.driveJets.clear();this.slipstream.mesh.visible=false;
    if(hadBlur&&!this.renderer.xr.isPresenting)this.renderFrame();
  }
  courseBearing(anchor){return cameraBearing(this.camera,anchor);}
  courseHeading(){this.camera.getWorldDirection(tmp);return Math.atan2(tmp.x,-tmp.z);}
  project(a,height){
    tmp.set(a.x,a.y+height,a.z).project(this.camera);
    return {x:(tmp.x+1)*50,y:(1-tmp.y)*50,visible:tmp.z>-1&&tmp.z<1&&Math.abs(tmp.x)<.98&&Math.abs(tmp.y)<.94};
  }
}
