import {FlightLesson} from './flight-lesson.mjs';
import {projectFilm} from './desktop-film.mjs';
import {puffMaterial,puffCode,chunkMaterial,softDeck} from './air-dust.mjs';
import {DesktopGovernor,XRGovernor,isTouchOnly} from './perf-governor.mjs';
import {squadronType} from '../engine/enemy-flight.mjs';
import {reliefHeight} from '../content/campaign/relief.mjs';
import {fieldLight,lightStage} from './environment-light.mjs';
import {harborUniforms} from './harbor-light.mjs';
import {noteWeaponDirection} from './waist-drive.mjs';
import * as T from 'three';
import {createSortieRenderer} from './loading-resources.mjs';
import {levelFor} from './field-frame.mjs';
import {makeRig,pose,cockpit,reactToContact} from './rigs.mjs';
import {ContactEffects,CockpitDamage} from './contacts.mjs';
import {cockpitRadio} from './cockpit-radio.mjs';
import {CabinAperture,mountInstrument,panelInLenses,frameShock,settleFrame} from './cockpit-interior.mjs';
import {canopySectors,prepareCockpitArt} from './cockpit-housing.mjs';
import {threatDisplay} from '../engine/threats.mjs';
import {SightGlass} from '../ui/sight-glass.mjs';
import {visorDepth} from '../ui/visor-layout.mjs';
import {OpticalCombiner} from './optical-combiner.mjs';
import {HarborAtmosphere} from './harbor-atmosphere.mjs';
import {onTarget,sightState} from '../ui/target-sight.mjs';
import {XrTarget} from './xr-target.mjs';
import {ClosePassView} from './xr-close-tracking.mjs';
import {CockpitInstruments} from './cockpit-instruments.mjs';
import {cameraBearing,CockpitCourse} from './course-marker.mjs';
import {missionContact} from '../engine/navigation.mjs';
import {targetable} from '../engine/campaign-events.mjs';
import {world} from './world.mjs';
import {WorkMarker} from './work-marker.mjs';
import {terrainHeight} from '../engine/space.mjs';
import {Film,sunLight,aimSun,GpuCost} from './lighting.mjs';
import {at,clamp,colliderEdges,distance,ease,horizontal,physicsRecords,wallEntry,wrap} from '../engine/space.mjs';
import {isMelee} from '../content/weapons.mjs';
import {canRicochet} from '../engine/combat.mjs';
import {opticalBox,BattleOptics} from './optics.mjs';
import {LightStrokes} from './light-strokes.mjs';
import {FlightFieldBatches} from './field-batches.mjs';
import {frameOf,notePilotEvent} from './rival-rig.mjs';
import {hullKey} from './rival-hull.mjs';
import {LastFlight,lastFlightSeconds} from './last-flight.mjs';
import {FlightTraffic} from './flight-traffic.mjs';
import {armorLights,mountArmor,poseArmor,releaseArmor,weaponFlash} from './articulated-armor.mjs';
import {loadModel} from './model-library.mjs';
import {Slipstream} from './slipstream.mjs';
import {applySessionQuality,displayModeLabel,displayModeOf,getXrProfilePreference,isStandaloneXR,setXrProfilePreference,xrDiagnostics,prepareCanvas} from './xr-budget.mjs';
import {FrameMeter} from './xr-frame-meter.mjs';
import {frontEpoch,frontYaw,headPose,seatEye} from './xr-front.mjs';
import {renderStereoScene,warmStereoScene} from './xr-resources.mjs';
import {AssaultExposure,FrameResponse} from './assault-blur.mjs';
import {AssaultExhaust} from './assault-exhaust.mjs';
import {Instances,uploadActive} from './instances.mjs';
import {OrbitBits} from './bit-drones.mjs';
import {bossLamp} from './rival-catalog.mjs';
import {Ordnance,hostileColor,alliedColor,drawBlastFront} from './ordnance.mjs';
import {MeleeTrails} from './melee-trails.mjs';
import {Wreckage} from './wreckage.mjs';
import {DeckMirror,reflectOnDeck,deckReflectionLayer} from './deck-mirror.mjs';
import {bossWarnings} from './threat-marks.mjs';
import {bossMarkers} from './boss-markers.mjs';
import {ServiceMarkers} from './service-markers.mjs';
import {LoadingCard,shutterColor} from './loading-card.mjs';
import {pace} from './frame-budget.mjs';
import {MissionBay} from './mission-bay.mjs';
import {FleetHangar} from './fleet-hangar.mjs';
import {prepareSortieFinish,finishPlayerRig,updateCombatPaint} from './semireal-finish.mjs';
import {openPlace,placeUniforms} from './place-light.mjs';
import {blastLight,fires,ownBlastLight} from './fire-light.mjs';
import {drawPlain} from './plain-tone.mjs';
import {drawTurretGlows,ensureTurretMount,loadTurretKit,poseTurret,turretLook,turretModelId,turretMuzzleWorld,turretShade,warmTurretKit} from './turret-models.mjs';
const poseTurretWreck=(r,b,time,dt,state)=>poseTurret(r,b,time,dt,state,null);
const tmpColor=new T.Color();
import {TurretWarnings} from './turret-warnings.mjs';
import {SpringArm,ChaseSeat} from './camera-boom.mjs';
import {Cutaway,cutUniforms,lensUniforms} from './cutaway.mjs';
// No film pass follows a headset frame or the lightest desktop tier. The materials close with the film's curve instead.
const drawToned=(view,draw)=>view.stage.sounding?drawPlain(view.renderer,placeUniforms.placeAir.value,draw):draw();
const tmp=new T.Vector3(),camGoal=new T.Vector3(),aim=new T.Vector3();
const cameraPivot=new T.Vector3(),cameraFrom=new T.Vector3(),cameraTo=new T.Vector3();
function contactOnScreen(unit,eyes,point){
  for(const eye of eyes){
    point.set(unit.x,unit.y+unit.center,unit.z).applyMatrix4(eye.matrixWorldInverse);
    if(point.z>=0)continue;
    point.applyMatrix4(eye.projectionMatrix);
    if(Math.abs(point.x)<=1&&Math.abs(point.y)<=1&&Math.abs(point.z)<=1)return true;
  }
  return false;
}
// COLLIDE-2 dev view (?colliders=1): every physics collider as outlines. Blue authored blocks, green new solids,
// yellow course boundaries, red authored blocks retired from physics (physics:false, still drawn).
// Read once at load: later address rewrites (raven-refresh, xrdiag, stage) keep or drop other parameters only.
const colliderFlag=typeof location!=='undefined'&&/[?&]colliders=1(&|$)/.test(location.search??'');
function drawColliders(view,stage){
  const records=physicsRecords(stage);
  const stamp=stage.blocks.length+'/'+(stage.solids?.length??0)+'/'+records.length;
  if(view.colliderStamp===stamp)return;
  view.colliderStamp=stamp;
  const group=view.colliderOverlay;
  for(const c of [...group.children]){c.geometry.dispose();c.material.dispose();c.removeFromParent();}
  const ink={legacy:[],solid:[],boundary:[],retired:[]},corner=(r,x,z)=>[r.x+x*r.c+z*r.s,r.z-x*r.s+z*r.c];
  const outline=(list,r)=>{
    if(r.form){list.push(...colliderEdges(r));return;}// COLLIDE-5: tilted boxes and shells
    const ring=r.shape==='cyl'?Array.from({length:16},(_,i)=>{const a=i*Math.PI/8;return [r.x+Math.cos(a)*r.r,r.z+Math.sin(a)*r.r,Math.cos(a)*r.r,Math.sin(a)*r.r];}):
      [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>[...corner(r,x*r.hx,z*r.hz),x*r.hx,z*r.hz]);
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length];
      const top=p=>r.shape==='cyl'?[p[0],p[1]]:corner(r,p[2]*r.taper,p[3]*r.taper);
      const ta=top(a),tb=top(b);
      list.push(a[0],r.bottom,a[1],b[0],r.bottom,b[1], ta[0],r.h,ta[1],tb[0],r.h,tb[1], a[0],r.bottom,a[1],ta[0],r.h,ta[1]);
    }
  };
  for(const r of records)outline(r.source.boundary?ink.boundary:r.legacy?ink.legacy:ink.solid,r);
  for(const b of stage.blocks)if(b.physics===false)outline(ink.retired,{x:b.x,z:b.z,hx:b.w/2,hz:b.d/2,c:1,s:0,taper:1,bottom:b.bottom??0,h:b.h});
  for(const [key,color] of [['legacy',0x4fa8ff],['solid',0x58ff8a],['boundary',0xffd54a],['retired',0xff4a4a]]){
    if(!ink[key].length)continue;
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ink[key],3));
    const lines=new T.LineSegments(g,new T.LineBasicMaterial({color,depthTest:false,transparent:true,opacity:.85,toneMapped:false}));
    lines.renderOrder=999;lines.frustumCulled=false;group.add(lines);
  }
}
const horizontalRing=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
const effectColor=new T.Color();
const sparkX=new T.Vector3(),sparkY=new T.Vector3(),sparkZ=new T.Vector3(),sparkFrame=new T.Matrix4(),sparkWhite=new T.Color(0xfff3d8);
const chunkTurn=new T.Quaternion(),chunkAxis=new T.Vector3();
function boundStereoExhaust(jets,eyes){
  const matrices=jets.flow.instanceMatrix.array;
  const {thrust,surface}=jets.flow.geometry.attributes;
  let visible=0;
  for(let i=0;i<jets.emitters.length*jets.shells;i++){
    const start=i*16,x=matrices[start+12],y=matrices[start+13],z=matrices[start+14];
    const radius=.53*Math.hypot(matrices[start],matrices[start+1],matrices[start+2]);
    const length=.55*Math.hypot(matrices[start+8],matrices[start+9],matrices[start+10]);
    // Bound the billboard wake before projection. A nozzle that straddles
    // either eye's near volume must use the same reduction in both eyes.
    let depth=Infinity;
    for(const eye of eyes){
      const m=eye.matrixWorldInverse.elements;
      depth=Math.min(depth,-(m[2]*x+m[6]*y+m[10]*z+m[14])-eye.near);
    }
    const scale=T.MathUtils.smoothstep(depth,1.3*length+4*radius+.6,1.3*length+4*radius+3.2);
    if(scale===0)continue;
    for(let axis=0;axis<3;axis++){
      matrices[start+axis]*=.53*scale;
      matrices[start+4+axis]*=.53*scale;
      matrices[start+8+axis]*=.55*scale;
    }
    if(visible!==i){
      matrices.copyWithin(visible*16,start,start+16);
      thrust.array.copyWithin(visible*4,i*4,(i+1)*4);
      surface.array.copyWithin(visible*2,i*2,(i+1)*2);
    }
    visible++;
  }
  return visible;
}
function softMap(ring=false){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d');
  const g=ctx.createRadialGradient(32,32,0,32,32,32);
  if(ring){g.addColorStop(0,'transparent');g.addColorStop(.72,'transparent');g.addColorStop(.84,'rgba(255,255,255,.20)');g.addColorStop(.90,'white');}
  else {g.addColorStop(0,'white');g.addColorStop(.18,'rgba(255,255,255,.85)');g.addColorStop(.52,'rgba(255,255,255,.25)');}
  g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new T.CanvasTexture(canvas);
}
export class BattleView{
  constructor(host,stage,quality,onLost,renderer=null,curvedCanopy=false,hangarOnly=false){
    this.host=host;this.stage=stage;this.renderer=renderer??createSortieRenderer();
    if(this.renderer.domElement.parentElement!==host)host.append(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();onLost();});
    this.scene=new T.Scene();this.scene.background=new T.Color(0x9fb9ba);
    this.xrProfile=getXrProfilePreference();
    this.standalone=isStandaloneXR(this.xrProfile,navigator);
    this.governor=new DesktopGovernor(this.renderer);
    this.governor.setQuality(quality);
    this.xrGovernor=new XRGovernor(this.standalone);
    const compact=this.compactFlight(quality);
    const cheapField=compact||quality==='low'||(quality==='auto'&&(this.governor.tier===0||isTouchOnly()));
    this.fieldPending=hangarOnly;
    const field=hangarOnly?new T.Group():(stage.buildWorld||world)(stage,compact,cheapField);
    this.fieldBatches=new FlightFieldBatches(field);this.traffic=new FlightTraffic(this.scene);this.scene.add(field);this.updateFieldObjects=field.userData.updateFieldObjects;this.optics=new BattleOptics(this.scene,stage,field);
    this.traffic.setStageLook(stage);
    this.atmosphere=new HarborAtmosphere(this.scene,stage);
    this.sun=sunLight(this.scene);armorLights(this.scene);lightStage(stage,this.scene,this.sun,this.optics.disc);this.renderer.shadowMap.type=T.PCFShadowMap;this.film=new Film();
    this.gpu=new GpuCost(this.renderer.getContext());this.probe=null;this.fallbackHold=0;
    const {x,z,ceiling}=stage.limits,far=Math.max(680,stage.fieldDistance??0,Math.ceil(Math.hypot(2*x,2*z,ceiling)+160));
    this.rig=new T.Group();this.camera=new T.PerspectiveCamera(63,1,.12,far);this.rig.add(this.camera);this.scene.add(this.rig);
    this.flatEyes=[this.camera];this.hullFrusta=[new T.Frustum(),new T.Frustum()];
    this.clipMatrix=new T.Matrix4();this.hullBounds=new T.Sphere();
    this.cabin=cockpit(curvedCanopy);this.rig.add(this.cabin);this.seated=false;this.seatAngle=0;
    this.canopy=this.cabin.userData.hull.userData.canopy;
    this.hudBrightness='standard';this.warningLevel='all';
    this.threatPoint=new T.Vector3();
    this.radioPanel=cockpitRadio(this.cabin);
    this.cockpitDamage=new CockpitDamage(this.cabin);
    this.workMarker=new WorkMarker(this.scene);
    this.serviceMarkers=new ServiceMarkers(this.scene,stage);
    this.glass=new SightGlass(document.getElementById('sight-glass'),curvedCanopy);this.combiner=new OpticalCombiner(this.glass.canvas,curvedCanopy);
    this.sight=this.combiner.windshield;this.scene.add(this.sight);
    this.xrTarget=new XrTarget(this.scene,this.combiner);this.closePass=new ClosePassView();
    this.xrCourse=new CockpitCourse(this.combiner,this.cabin);this.courseContact=null;
    this.weaponKeys=['LMB','RMB','E','Q'];this.eyeCenter=new T.Vector3();this.eyeRotation=new T.Quaternion();this.seatCorrection=new T.Quaternion();
    this.actors=new Map();this.group=new T.Group();this.scene.add(this.group);this.fx=[];this.time=0;this.shake=0;this.impactBlur=0;
    this.contacts=new ContactEffects(this.scene);
    this.ordnance=new Ordnance(this.scene);this.turretWarnings=new TurretWarnings();
    this.melee=new MeleeTrails(this.scene);this.wrecks=new Wreckage(this.group);
    const soft=softMap();this.blobMaterial=new T.MeshBasicMaterial({map:soft,color:0x0e2631,transparent:true,opacity:.70,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    if(stage.ravenLook)this.blobMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
      blending:T.MultiplyBlending,premultipliedAlpha:true,polygonOffset:true,polygonOffsetFactor:-1,
      vertexShader:`varying vec2 q;
        void main(){q=uv*2.-1.;mat4 frame=modelMatrix;
          #ifdef USE_INSTANCING
            frame=frame*instanceMatrix;
          #endif
          gl_Position=projectionMatrix*viewMatrix*frame*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 q;
        void main(){float f=1.-smoothstep(.04,1.,length(q));gl_FragColor=vec4(vec3(1.-.55*f*f),1.);}`
    });
    const shadowFace=stage.ravenLook?new T.CircleGeometry(.5,16):new T.PlaneGeometry(1,1);
    this.flightShadows=new T.InstancedMesh(shadowFace,this.blobMaterial,160);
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
    this.flares=new Instances(this.scene,new T.PlaneGeometry(1,1),softDeck(new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,toneMapped:false})),370);
    this.chips=new Instances(this.scene,new T.IcosahedronGeometry(.5,0),chunkMaterial(),240);
    this.vapor=new Instances(this.scene,new T.PlaneGeometry(1,1),puffMaterial(),155);
    this.bits=new OrbitBits(this.scene,24);
    this.bossMarkers=bossMarkers(this.scene,this.eyeCenter);
    this.flightEffects=[this.waves,this.rings,this.pillars,this.flares,this.chips,this.bits,this.vapor,this.bossMarkers];
    this.effectBuckets=[this.streaks,this.beams,...this.flightEffects];
    this.dustAt=0;
    this.resetCamera=true;this.quality=quality;this.scale=1;this.samples=[];this.lastAdjust=0;
    this.motionPreference=matchMedia('(prefers-reduced-motion: reduce)');this.lowMotion=this.motionPreference.matches;
    this.motionPreference.addEventListener('change',e=>{this.lowMotion=e.matches;if(e.matches)this.assault.reset();});
    this.xrHud=this.makeXrHud();
    const rim=[[-1.048,.14,-.975],[1.048,.14,-.975],[0,1.044,-.974],[0,-1.045,-.974]];
    this.cockpitDamage.sectors.forEach(({mesh},i)=>{const [x,y,z]=rim[i];mountInstrument(mesh,{x,y,z,rx:0,ry:0});});
    this.aperture=new CabinAperture(this.cabin,[this.xrHud.mesh,this.radioPanel.mesh,this.radioPanel.signal,this.xrCourse.radar.mesh,...this.cockpitDamage.sectors.map(s=>s.mesh)]);
    this.interiorScreens=[this.xrHud.mesh,this.radioPanel.mesh,this.xrCourse.radar.mesh];
    this.canvasPanels=[this.sight,this.xrTarget.mesh,this.xrCourse.mesh,this.xrCourse.radar.mesh,
      this.xrHud.mesh,this.xrHud.menu.mesh,this.xrHud.guide.mesh,this.radioPanel.mesh];
    this.assault=new AssaultExposure();this.response=new FrameResponse();this.slipstream=new Slipstream(this.scene);
    this.rig.add(this.slipstream.mesh);
    this.driveJets=new AssaultExhaust(this.scene);
    this.deckMirror=new DeckMirror();
    for(const object of [this.driveJets.flow,this.driveJets.igniters,this.wrecks.reactors.mesh,this.wrecks.plates.mesh,this.beams.mesh])reflectOnDeck(object);
    this.sun.layers.enable(deckReflectionLayer);
    this.setQuality(quality);
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();
  }
  changeStage(stage){for(const _ of this.changeSteps(stage));}
  // XR-TRANSITION: the same steps, yielding to the next frame between units behind the shutter.
  async changeStageAsync(stage){for(const _ of this.changeSteps(stage))await pace();}
  *changeSteps(stage){
    if(this.stage.id===stage.id&&!this.fieldPending)return;
    this.traffic.releaseStage();
    this.traffic.setStageLook(stage);
    this.atmosphere.mesh.material.uniforms.weatherNoise.value.dispose();
    const old=this.fieldBatches;old.set(false);old.field.removeFromParent();
    if(this.stage.episode===1&&!this.fieldPending)this.harborField=old;
    else {old.dispose();old.field.userData.dispose?.();}
    for(const root of [this.atmosphere.mesh,this.serviceMarkers.root]){
      root.removeFromParent();root.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
    }
    yield 'release';
    this.stage=stage;lightStage(stage,this.scene,this.sun,this.optics.disc);
    const compact=this.compactFlight(this.quality);
    const cheapField=compact||this.quality==='low'||(this.quality==='auto'&&(this.governor.tier===0||isTouchOnly()));
    const field=stage.episode===1&&this.harborField?this.harborField.field:
      (stage.buildWorld||world)(stage,compact,cheapField);
    yield 'world';
    this.fieldBatches=stage.episode===1&&this.harborField?this.harborField:new FlightFieldBatches(field);
    this.scene.add(field);harborUniforms.portSky.value=field.userData.panorama;
    // COLLIDE-2 dev view: ?colliders=1 draws every physics collider outline (off in normal play). The overlay is
    // rebuilt for the new field on the next frame (COLLIDE-4: see colliderFlag).
    this.colliderOverlay?.removeFromParent();this.colliderOverlay=null;this.colliderStamp=null;
    this.updateFieldObjects=field.userData.updateFieldObjects;
    this.optics.solids=stage.blocks.map(b=>opticalBox(b.x,((b.bottom??0)+b.h)/2,b.z,b.w,b.h-(b.bottom??0),b.d)).concat(field.userData.opticalSolids??[]);
    this.atmosphere=new HarborAtmosphere(this.scene,stage);this.serviceMarkers=new ServiceMarkers(this.scene,stage);
    this.camera.far=Math.max(680,stage.fieldDistance??0,Math.ceil(Math.hypot(2*stage.limits.x,2*stage.limits.z,stage.limits.ceiling)+160));
    this.fieldPending=false;
    yield 'atmosphere';
    // Pack the static field before configureField switches the batches on (stereo compact flight).
    if(this.compactFlight(this.quality)&&!xrDiagnostics.flags.has('nobatch'))yield* this.fieldBatches.steps();
    this.camera.updateProjectionMatrix();this.flightBudget=null;this.configureField();
  }
  setQuality(q){
    this.quality=q;
    const budget=this.governor.setQuality(q);
    this.autoCeiling=1.0;
    this.scale=budget.scale;
    this.probe=null;this.fallbackHold=0;this.lastAdjust=this.time;
    applySessionQuality(this.renderer,q,undefined,this.xrGovernor.relief,this.standalone);
    this.applyPerformanceBudget();
    this.configureField();this.resize();
  }
  setXrProfile(pref){
    this.xrProfile=setXrProfilePreference(pref);
    this.standalone=isStandaloneXR(this.xrProfile,navigator);
    this.xrGovernor.setStandalone(this.standalone);
    if(this.renderer.xr.isPresenting){
      this.xrGovernor.reset();
      applySessionQuality(this.renderer,this.quality,undefined,this.xrGovernor.relief,this.standalone);
      this.configureField();
      this.applyPerformanceBudget();
    }
  }
  displayMode(){
    return displayModeOf(this.renderer.xr.isPresenting?this.renderer.xr.getSession?.()||true:null,this.xrProfile,navigator);
  }
  applyPerformanceBudget(){
    const xr=this.renderer.xr.isPresenting;
    const field=this.fieldBatches?.field;
    if(xr){
      const xb=this.xrGovernor.budget;
      if(this.traffic?.watch){this.traffic.watch.mediumCap=xb.watchCap;this.traffic.watch.claimCap=xb.watchClaimCap;}
      if(this.xrHud)this.xrHud.deskInterval=xb.deskInterval;
      if(field?.userData?.setRainDensity){
        const base=field.userData.dockLevel?1:(this.standalone?.15:1);
        field.userData.setRainDensity(base*xb.rainScale);
      }
      if(!this.standalone){
        this.renderer.shadowMap.enabled=!this.stage.ravenLook&&this.quality!=='low'&&!this.flightBudget&&xb.shadow!==false;
      }
      applySessionQuality(this.renderer,this.quality,undefined,xb.relief,this.standalone);
      return;
    }
    const db=this.governor.budget;
    this.scale=db.scale;
    if(this.traffic?.watch){this.traffic.watch.mediumCap=17200;this.traffic.watch.claimCap=23500;}
    if(field?.userData?.setRainDensity)field.userData.setRainDensity(db.rainScale);
  }
  compactFlight(quality){return this.renderer.xr.isPresenting&&(this.standalone||quality==='low');}
  configureField(){
    const immersive=this.renderer.xr.isPresenting,compact=this.compactFlight(this.quality);
    // More depth separation on distant flight paths while retaining the interior within arm's reach.
    const near=immersive ? .24 : .12;
    if(this.camera.near!==near){this.camera.near=near;this.camera.updateProjectionMatrix();}
    this.renderer.shadowMap.enabled=!this.stage.ravenLook&&this.quality!=='low'&&!compact&&(immersive?this.xrGovernor.budget.shadow!==false:this.governor.tier>0);
    if(this.stage.setting)this.fieldBatches.field.userData.setFlightSky?.(!!this.stage.ravenLook||compact||this.quality==='low'||(!immersive&&this.quality==='auto'&&(this.governor.tier===0||isTouchOnly())));
    if(this.flightBudget===compact)return;
    this.flightBudget=compact;
    // The stereo flight pass draws both emissions into the same target. Deck reflections keep their own beam list.
    this.beams.destination=compact?this.streaks:null;
    this.glass.economy=compact;this.glass.setLayout(this.glass.layout);
    const field=this.fieldBatches.field;
    if(this.run)field.userData.prepareEquipment?.(compact,this.renderer)?.catch(error=>console.error(error));
    this.atmosphere.setCompact(compact||!!this.stage.ravenLook);
    if(!this.stage.setting)field.userData.setFlightSky?.(compact);field.userData.setFlightDeck?.(compact||!!this.stage.ravenLook&&!this.stage.setting);this.fieldBatches.set(compact&&!xrDiagnostics.flags.has('nobatch'));
    this.slipstream.mesh.visible=false;
    this.applyPerformanceBudget();
    if(compact){
      if(this.run?.stage.id===this.stage.id)this.traffic.prepareStage(this.stage,this.run.frame.id);
    }
  }
  resize(){
    if(this.renderer.xr.isPresenting||this.renderer.domElement.parentElement!==this.host)return;
    const w=this.host.clientWidth||window.innerWidth,h=this.host.clientHeight||window.innerHeight;
    const b=this.governor.budget;
    // Keep HUD text crisp without allocating tablet-sized framebuffers.
    const cap=b.handheld?Math.min(b.dprCap,Math.sqrt(1100000/(w*h))):b.dprCap;
    const density=Math.min(window.devicePixelRatio||1,cap);
    this.renderer.setPixelRatio(density);
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
    // The pilot's optical inscriptions retain at least one sample per CSS pixel, even when scenery scales down.
    this.film.resize(Math.max(1,Math.floor(w*density*this.scale)),Math.max(1,Math.floor(h*density*this.scale)));
  }
  sample(dt){
    if(dt<=0||document.hidden)return;
    if(this.renderer.xr.isPresenting){
      const session=this.renderer.xr.getSession?.();
      const targetHz=session?.frameRate||(this.standalone?72:90);
      if(this.xrGovernor.sample(dt,targetHz))this.applyPerformanceBudget();
      return;
    }
    const gpuMs=this.gpu.samples>=6?this.gpu.ms:null;
    if(this.governor.sample(dt,gpuMs)){
      this.scale=this.governor.scale;
      this.lastAdjust=this.time;
      this.applyPerformanceBudget();
      this.resize();
    }
  }
  makeXrHud(){return new CockpitInstruments(this.cabin);}
  compactArmor(){return this.flightBudget||this.quality==='low'||(this.quality!=='high'&&document.body.classList.contains('touch-play'));}
  async prepareArmor(frame){
    const suffix=this.compactArmor()?'-compact':'';
    const models=[];
    if(this.stage.episode===1&&!this.stage.sounding)models.push('boss');
    if(frame==='luna'&&!this.renderer.xr.isPresenting)models.push('player');
    const needed=models.map(model=>loadModel(model+suffix));
    if(this.fieldBatches.field.userData.prepareEquipment)needed.push(this.fieldBatches.field.userData.prepareEquipment(this.flightBudget,this.renderer));
    // TURRET-VISUAL: the turret part atlases load with the stage armour, under the same loading cover.
    if(Object.entries(this.stage.enemies??{}).some(([type,spec])=>turretLook(spec,type)))
      needed.push(loadTurretKit().then(()=>warmTurretKit(this.renderer)));
    needed.push(this.wrecks.reactors.prepare(this.renderer,!!this.flightBudget||this.quality==='low'||this.lowMotion));
    await prepareSortieFinish(this,frame,models,needed);
  }
  warmStereoPrograms(){
    // Instance colour is a shader define. The first live tracer must use the
    // same program as the empty pool precompiled under the loading card.
    for(const batch of this.effectBuckets)if(!batch.mesh.instanceColor)batch.mesh.setColorAt(0,effectColor);
    this.xrTarget.mesh.material??=this.xrTarget.materialFor('tracked');
    return warmStereoScene(this.renderer,this.scene,this.camera,this.canvasPanels);
  }
  radioXR(message){this.radioPanel.update(this.canopy?null:message);this.radioPanel.signal.visible=false;}
  enterSeat(){
    this.standalone=isStandaloneXR(this.xrProfile,navigator);this.xrGovernor.setStandalone(this.standalone);this.xrGovernor.reset();this.configureField();this.applyPerformanceBudget();
    this.flightSamples=null;this.glass.dirty=true;this.seated=false;this.seatAngle=0;this.xrHud.leave();
    return prepareCockpitArt();
  }
  leaveSeat(){this.frameImpact=null;settleFrame(this.cabin.userData.hull,0,null,null,0,true);this.clearLastFlight();this.meter?.mesh.removeFromParent();this.leaveMissionBay(false);this.clearWarmBays();this.cabin.visible=false;this.sight.visible=false;this.xrTarget.mesh.visible=false;this.seated=false;this.radioXR(null);this.xrHud.leave();this.xrCourse.hide();this.loadingCard?.leave();
    this.assault.reset();this.assaultVisual=0;this.slipstream.mesh.visible=false;this.xrGovernor.reset();this.configureField();this.applyPerformanceBudget();
    this.rig.position.set(0,0,0);this.rig.rotation.set(0,0,0);this.resetCamera=true;}
  // The seat faces the aligned XR front, never the head direction at seating.
  // A turned head is swung back about the neck pivot so the eye stays put.
  seatXR(eyes){
    if(!eyes.length)return false;
    const yaw=frontYaw(this.renderer.xr),head=this.seatHead??=new T.Quaternion();
    seatEye(headPose(eyes,this.cabin.position,head),head,yaw,this.cabin.position);
    this.cabinSeatX=this.cabin.position.x;
    this.seatAngle=yaw;this.cabin.rotation.y=yaw;this.seated=true;this.seatEpoch=frontEpoch();
    return true;
  }
  drawLesson(run,spec,page,stamp){(this.lesson??=new FlightLesson()).draw(this.renderer,run.frame,spec,page,stamp);}
  hudXR(rows,menu,art,icons){this.xrHud.update(rows,menu,this,art,icons);}
  beginLastFlight(run,events){
    this.lastFlight=new LastFlight(run,events);this.response.reset();
    this.ordnance.clear();
    this.melee.reset();this.contacts.reset();
    return lastFlightSeconds;
  }
  clearLastFlight(){
    this.lastFlight?.restore();this.lastFlight=null;
  }
  gazeOffset(){
    const eye=this.renderer.xr.getCamera().cameras[0],m=eye?.matrix.elements;
    return m?Math.atan2(-m[8],m[10])+this.seatAngle:0;
  }
  bind(run,reuseActors=false){
    if(run?.stage?.selectDocks)run.stage.selectDocks(run,Boolean(this.fieldBatches.field.userData.dockLevel));
    this.clearLastFlight();
    this.driveJets.clear();fires.clear();
    this.wrecks.reset();this.atmosphere.reset();this.traffic.begin();this.traffic.end();
    if(!reuseActors)for(const obj of this.actors.values()){
      this.group.remove(obj.root,obj.shadow);
      releaseArmor(obj);
      const bits=obj.baoFlight?.mesh;
      if(bits){bits.removeFromParent();bits.geometry.dispose();bits.dispose();}
      obj.airframe?.dispose();
      if(!obj.sharedGeometry)obj.root.traverse(m=>{if(!m.userData.flightPlate)m.geometry?.dispose();});
      obj.shadow.geometry.dispose();
    }
    if(!reuseActors)this.actors.clear();
    this.fx=[];this.optics.reset();this.run=run;this.resetCamera=true;this.turretWreckAt=new Map();this.turretRuns=new WeakMap();this.shake=0;this.contactKick=null;this.cabinImpact=null;this.frameImpact=null;this.impactBlur=0;this.dustAt=0;
    this.courseContact=null;this.xrCourse.hide();
    this.response.reset();this.contacts.reset();this.ordnance.clear();this.melee.reset();this.cockpitDamage.reset();this.serviceMarkers.reset();this.assault.reset();
  }
  actor(id,model,elite=false){
    if(!this.actors.has(id)){
      const r=id==='player'?makeRig(model,elite,this.run.frame.build?this.run.frame:null):this.traffic.rig(model,elite,this.stage.berth?.livery?.(this.run,id));
      reflectOnDeck(r.root);this.group.add(r.root);
      if(r.airframe)r.airframe.setLevel(this.flightBudget?'flight':levelFor(this.renderer,this.quality));
      if(id==='player')this.run.frame.mountBaoBits?.(r,this.group);
      if(id==='player'&&this.traffic.finish)finishPlayerRig(r,this.run.frame,this.playerFinish,this.weaponFinishes,this.traffic.finish);
      r.shadow=new T.Mesh(new T.PlaneGeometry(1,1),this.blobMaterial);r.shadow.rotation.x=-Math.PI/2;r.shadow.renderOrder=1;this.group.add(r.shadow);
      this.actors.set(id,r);
    }
    return this.actors.get(id);
  }
  // Where a hostile ray stops on steel or stone: a hot spot, light on what stands round it, sparks, a mark on the ground.
  sear(e,diameter,color){
    const {pos,end}=e,a=this.run.actor,L=distance(pos,end)||1,stage=this.run.stage;
    if(this.time-(this.searAt??-1)<.05||Math.hypot(end.x-a.x,end.y-a.y,end.z-a.z)>170)return;
    const along=k=>({x:end.x+(end.x-pos.x)/L*k,y:end.y+(end.y-pos.y)/L*k,z:end.z+(end.z-pos.z)/L*k});
    const past=along(1.5),ground=past.y<=terrainHeight({...past,radius:.3},stage);
    if(!ground&&wallEntry(pos,past,stage)===Infinity)return;
    this.searAt=this.time;const spot=along(-.35);
    this.optics.emit('incoming',spot,1.3);
    this.fx.push({kind:'flash',p:spot,life:.20,max:.20,color,size:diameter*2.6});
    this.puff(spot,0xffb27a,this.quality==='low'||this.renderer.xr.isPresenting?4:10,.26,10);
    this.fx.push({kind:'smoke',p:{...spot},v:{x:0,y:1.7,z:0},size:diameter*1.1,life:.7,max:.7,color:0x5c5f62,deck:ground?spot.y-.3:-1e4});
    if(ground)this.wrecks.burns.lay(end,diameter*.95,stage,1,22);
  }
  puff(pos,color,count,size,force,solid=true){
    const limited=this.quality==='low'||this.renderer.xr.isPresenting;
    const mult=(limited ? .62 : 1)*(this.lowMotion ? .68 : 1);
    const floor=solid&&count>5&&this.run?.stage?.blocks?terrainHeight({...pos,radius:.4},this.run.stage):-1e4;
    for(let i=0;i<Math.ceil(count*mult);i++){
      const a=Math.random()*6.28,v=(.3+Math.random())*force,life=.22+Math.random()*.42;
      const chunk=solid==='chips'||solid===true&&i%4===0,kind=!solid?'glow':chunk?'chip':'spark',fast=kind==='spark'?1.55:1;
      this.fx.push({kind,p:{...pos},v:{x:Math.cos(a)*v*fast,y:(.2+Math.random())*v*fast,z:Math.sin(a)*v*fast},life,max:life,color,floor,
        size:size*(.3+Math.random())*(kind==='chip'&&!limited?.72:1),turn:Math.random()*6.28,spin:(Math.random()-.5)*26});
    }
    if(this.fx.length>340)this.fx.splice(0,this.fx.length-340);
  }
  events(events){
    const cameraImpulse=!this.renderer.xr.isPresenting&&!this.lowMotion&&!this.run.stage.steadyFlightCamera;
    for(const e of events){
      if(e.type==='destroy'&&e.id==='player'&&this.renderer.xr.isPresenting&&this.run.stage.ravenLook)continue;
      const effect=e.feedback;
      if(this.run.stage.ravenLook)this.response.strike(e,this.run.view.yaw,this.lowMotion);
      if((e.type==='borderLanding'||e.type==='breach')&&effect?.power&&e.pos){
        if(this.renderer.xr.isPresenting&&!this.lowMotion)this.frameImpact=frameShock(e,this.run);
      }else if(effect?.mm&&!this.lowMotion&&effect.mm>=(this.cabinImpact?.mm??0))
        this.cabinImpact={mm:effect.mm,life:effect.seconds,age:0,hz:effect.hz??23,side:e.slot%2?-1:1};
      if(effect?.desktopM&&cameraImpulse&&effect.desktopM>=(this.contactKick?.amplitude??0))
        this.contactKick={age:0,life:effect.desktopSeconds,hand:e.slot%2?-1:1,amplitude:effect.desktopM};
      if(e.type==='squadronAim')this.optics.emit('muzzle',e.pos,.43);
      if(e.type==='end')this.clearAssault();
      this.serviceMarkers.event(e);this.atmosphere.event(e,this.run.time);
      if(e.type==='hit'||e.type==='hurt'){
        const rig=this.actors.get(e.id);
        if(e.type==='hit'&&e.swingId!=null)this.melee.contact(e,this.run.stage);
        if(rig&&e.normal)reactToContact(rig,e,this.lowMotion);
        if(e.type==='hit'||!this.renderer.xr.isPresenting)this.contacts.strike(e);
        if(e.type==='hurt'&&!this.canopy)this.cockpitDamage.hit(e.normal);
        if(e.type==='hit'&&(effect?.grade==='heavy'||effect?.grade==='weak'))
          this.fx.push({kind:'flash',p:e.pos,life:Math.min(.1,effect.flash),max:Math.min(.1,effect.flash),color:0xffd995,size:2.4});
        if(effect?.grade==='weak')this.puff(e.pos,0xffd078,24,.5,12);
        const close=e.melee||isMelee(e.action)||e.action==='charge';
        this.optics.emit(e.type==='hurt'?'incoming':close?'meleeContact':e.guarded?'stagger':'impact',e.pos,clamp(e.force??.4,.4,1.15));
        if(close&&cameraImpulse&&(e.swingHold>0||e.type==='hurt'))this.impactBlur=Math.max(this.impactBlur,(e.finisher||e.direct) ? .72 : .56);
        if(!effect&&cameraImpulse&&e.type==='hit'&&e.hitStopSeconds){
          if(e.swingHold>0&&!this.contactKick)this.contactKick={age:0,life:e.hitStopSeconds+.036,hand:e.slot%2?-1:1,amplitude:(e.action==='smash'?.23:e.action==='lash'?.145:.19)*(e.finisher?1.14:1)};
        }else if(!effect&&close&&cameraImpulse)this.shake=Math.max(this.shake,e.guarded?.095:e.direct?.21:.15);
      }
      if(e.type==='projectileImpact')this.ordnance.contact(e,this);
      if(e.type==='enemyFire'&&e.dir){
        const shooter=this.actors.get(e.id);noteWeaponDirection(shooter,e.dir);
        // TURRET-VISUAL: a turret recoils and flashes at its own muzzle empty (the round leaves the contract muzzle).
        let flash=e;
        if(shooter?.turret){shooter.turret.fired=this.run.time;const m=turretMuzzleWorld(shooter);if(m)flash={...e,pos:{x:m.x,y:m.y,z:m.z}};}
        this.ordnance.muzzle(flash,this.run.time,true);
      }
      if(e.type==='enemyFire'||e.type==='bossFire'||e.type==='enemyBoost')notePilotEvent(this.actors.get(e.id),e);
      if(e.type==='bossFire'&&e.dir)noteWeaponDirection(this.actors.get(e.id),e.dir);
      if(e.type==='propBreak'&&this.stage.fragile&&Math.hypot(e.pos.x-this.run.actor.x,e.pos.z-this.run.actor.z)<190){
        this.puff(e.pos,e.kind==='coolant'?0x96dfe0:0xffb760,22,1.05,11);
        this.optics.emit('blast',e.pos,.73);
      }
      if(e.type==='shellShed')this.wrecks.capture(e,this.actor(e.id,e.model),this.run.stage,releaseArmor);
      const hullLost=e.type==='destroy'&&e.id!=='player'&&e.model;
      const turretLost=hullLost&&!e.squadron&&this.turretUnit(e.id);
      if(hullLost&&e.squadron){
        const xr=this.renderer.xr.isPresenting;
        const reactors=this.wrecks.reactors;
        if(!xr)reactors.ignite(e,null);
        else if(reactors.active.filter(b=>b.squadron&&b.age<.34).length<2){
          const a=this.run.actor,range=Math.hypot(e.pos.x-a.x,e.pos.y-a.y-a.center,e.pos.z-a.z);
          reactors.ignite({...e,heavy:false,radius:Math.min(e.radius,range*.018)},null);
          const burst=reactors.active.at(-1);
          burst.squadron=true;
        }
        this.puff(e.pos,0xffcc7d,xr?7:14,xr?.42:.63,8.5,xr?'chips':true);
        const rig=this.actors.get(e.id);
        if(rig){this.group.remove(rig.root,rig.shadow);this.actors.delete(e.id);}
      }else if(hullLost){
        const rig=turretLost?null:this.actor(e.id,e.model,e.impactClass==='warden');
        const body=e.boss&&this.run.units.find(b=>b.id===e.id);
        const boss=e.boss&&body?.role!=='projection'&&body?.faction!=='ally'&&body?.faction!=='neutral';
        if(turretLost)this.turretWreckAt.set(e.id,this.run.time);
        else this.wrecks.capture(boss===e.boss?e:{...e,boss},rig,this.run.stage,releaseArmor);
        this.optics.emit('blast',e.pos,boss?1.7:e.heavy?1.10:.75);
        const a=this.run.actor,d=Math.hypot(e.pos.x-a.x,e.pos.y-a.y-a.center,e.pos.z-a.z);
        if(cameraImpulse&&!effect){
          const falloff=1/(1+(d/46)**2);
          this.shake=Math.max(this.shake,(boss?.70:e.heavy?.40:.19)*falloff);
          this.impactBlur=Math.max(this.impactBlur,(boss?.83:e.heavy?.49:.23)*falloff);
        }
        if(e.height-e.floor<e.radius){
          const size=boss?2.8:e.heavy?1.9:1.4,lanes=this.quality==='low'||this.renderer.xr.isPresenting?5:9;
          for(let i=0;i<lanes;i++){
            const angle=i*Math.PI*2/lanes+e.yaw,dx=Math.cos(angle),dz=Math.sin(angle);
            this.fx.push({kind:'smoke',p:{x:e.pos.x+dx*e.radius*.62,y:e.floor+.24,z:e.pos.z+dz*e.radius*.62},
              v:{x:dx*size*3,y:.85,z:dz*size*3},size:e.radius*size,life:.67,max:.67,color:0xa8957e,deck:e.floor});
          }
        }
      }
      if(e.type==='smoke')this.fx.push({kind:'smoke',p:{...e.pos},v:{x:0,y:1.5,z:0},size:10,life:1.6,max:1.6,color:0x79848a});
      let burning=false;
      if(e.type==='blast'&&this.run.stage.ravenLook){
        const a=this.run.actor,range=Math.hypot(e.pos.x-a.x,e.pos.y-a.y-a.center,e.pos.z-a.z);
        const light=this.renderer.xr.isPresenting||this.quality==='low';
        burning=this.wrecks.reactors.impact(e,range,light,this.lowMotion,terrainHeight({...e.pos,radius:.4},this.run.stage));
        if(range<170)this.wrecks.burns.blast(e,this.run.stage,light);
        if(cameraImpulse&&range<42)this.impactBlur=Math.max(this.impactBlur,.40*(1-range/42));
      }
      if(e.type==='blast'&&e.proximity){
        const color=0xcaadff,a=this.run.actor;
        const range=Math.hypot(a.x-e.pos.x,a.y+a.center-e.pos.y,a.z-e.pos.z);
        this.fx.push({kind:'blastFront',p:{...e.pos},proximity:true,radius:e.radius,size:e.radius,life:.29,max:.29,color});
        this.fx.push({kind:'flash',p:{...e.pos},life:.10,max:.10,color,size:Math.min(e.size,range*.18)});
        this.puff(e.pos,color,5,.20,4.2);
        this.optics.emit('blast',e.pos,.45);
      }else if(e.type==='blast'||(e.type==='destroy'&&!hullLost)){
        const size=e.boss?9:e.size||3.3,allied=e.type==='blast'&&e.owner==='player',color=allied?alliedColor:hostileColor;
        const xr=this.renderer.xr.isPresenting,a=this.run.actor;
        const visual=xr?Math.min(size,Math.hypot(e.pos.x-a.x,e.pos.y-a.y-a.center,e.pos.z-a.z)*.116):Math.min(size,6.7);
        this.puff(e.pos,allied?0xffdaa3:0xffb653,e.boss?58:xr?6:17,visual*.21,visual*2.3);
        this.optics.emit(allied?'alliedBlast':'blast',e.pos,clamp(size/5,.70,1.75));
        if(!this.run.stage.ravenLook||e.type==='destroy')this.fx.push({kind:'wave',p:{...e.pos},ground:e.pos.y<3.4,size:e.radius?2*e.radius:size*3,life:.44,max:.44,color});
        if(e.type==='blast'&&e.radius>0&&e.high==null)this.fx.push({kind:'blastFront',p:{...e.pos},burning,radius:e.radius,size:e.radius,life:.47,max:.47,color,
          floor:terrainHeight({...e.pos,radius:.4},this.run.stage)});
        const deck=terrainHeight({...e.pos,radius:.4},this.run.stage);
        // The cloud brings its own smoke. Loose puffs only stand in for it where it is not drawn.
        for(let i=0;i<(burning?0:e.boss?16:xr?2:5);i++){const a=Math.random()*Math.PI*2;
          this.fx.push({kind:'smoke',p:{...e.pos},v:{x:Math.cos(a)*size,y:size*(1.2+Math.random()),z:Math.sin(a)*size},size:visual*1.3,life:.92,max:.92,color:0x4f5558,deck});}
        const flash=this.run.stage.episode===8?.095:burning?.12:.24;
        this.fx.push({kind:'flash',p:{...e.pos},life:flash,max:flash,color,size:visual*(burning?1.35:xr?1.85:2.65)});this.fx.at(-1).deck=deck;
        if(cameraImpulse)this.shake=Math.max(this.shake,e.boss?.40:.09);
      }
      if(e.type==='beam'||e.type==='enemyRay'){
        const hostile=e.type==='enemyRay',life=hostile?.16:.21;
        const diameter=e.diameter??(hostile?1.24:.86);
        const color=hostile?0xff6a2c:e.action==='wave'?0x8d7cff:e.action==='rail'?0xa9cdff:0x6fa6ff;
        // A ray that strikes the machine stays on it: at seventy metres a second it would otherwise end in empty air behind.
        const a=this.run.actor,rider=hostile&&Math.hypot(e.end.x-a.x,e.end.y-a.y-a.center,e.end.z-a.z)<a.radius+2.4?a:null;
        this.fx.push({kind:'beam',p:e.pos,end:e.end,life,max:life,size:diameter,color:e.color??color,rider,
          ride:rider&&{x:e.end.x-a.x,y:e.end.y-a.y,z:e.end.z-a.z}});
        this.optics.lightBeam(e.pos,e.end,diameter,color,life);
        if(e.contact)this.optics.emit(e.heavy?'rail':'beam',e.end,e.heavy?1:.7);
        else if(hostile&&!e.hit&&this.run.stage.ravenLook)this.sear(e,diameter,e.color??color);
      }
      if(e.type==='slash'){
        const a=this.run.actor;
        if(a.grounded){
          const side=e.side==='right'||e.slot===0?1:-1,dx=Math.cos(a.yaw)*side,dz=Math.sin(a.yaw)*side;
          const pos={x:a.x+dx*.91,y:a.y+.16,z:a.z+dz*.91};
          this.fx.push({kind:'smoke',p:pos,v:{x:dx*2.5,y:.74,z:dz*2.5},size:e.hit?1.53:1.07,life:.30,max:.30,color:0xb0aaa1,deck:a.y});
        }
      }
      if(e.type==='fire'){
        const rig=this.actors.get('player'),melee=isMelee(e.action);

        if(!melee)this.ordnance.muzzle(weaponFlash(rig,e),this.run.time,false);
        if(rig&&!melee&&e.slot<2)rig.arms[e.slot===0?1:0].userData.kick=1;
        const optical=['rail','beam','laser','wave','pulse'].includes(e.action);
        if(!melee)this.optics.emit(optical?(e.action==='rail'?'rail':'beam'):'muzzle',e.pos,optical?.82:.67);
        if(!melee)this.fx.push({kind:'flash',p:e.pos,life:.085,max:.085,color:optical?0xc4d8ff:0xffb866,size:optical?3.0:2.4});
        if(e.salvoCount>1&&e.pos){
          // DISPLAY-SCALE: a pod salvo ignites cell by cell. Each round adds a hot ignition point at its own
          // cell and one short smoke puff blown back off the pod, so the sequence reads "ta-da-da-dang".
          const d=e.dir??{x:0,y:1,z:0};
          this.fx.push({kind:'flash',p:{...e.pos},life:.06,max:.06,color:0xfff1c4,size:1.55});
          this.fx.push({kind:'smoke',p:{...e.pos},v:{x:-d.x*1.6,y:.55-d.y*.8,z:-d.z*1.6},size:.92,life:.34,max:.34,color:0xb9b3aa});
        }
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
        this.puff(e.pos,0xffc650,effect?.grade==='stagger'?8:21,.4,12);this.optics.emit('stagger',e.pos);
        this.fx.push({kind:'wave',p:e.pos,ground:false,life:.32,max:.32,size:8,color:0xffd070});
      }
      if(e.type==='repair'||e.type==='zone'||e.type==='service'){
        const anchor=this.renderer.xr.isPresenting?e.xrPosition:null;
        const color=this.run.stage.mission?.fxInk?.[e.type]??0x8dffb9;
        this.puff(anchor??e.pos,color,anchor?8:22,.67,9,anchor?false:'spark');
      }
      if(e.type==='hurt'&&cameraImpulse)this.shake=Math.max(this.shake,effect?.grade==='light'?.035:effect?.grade==='heavy'?.11:.15);
    }
  }
  drawBossSeal(run){
    const seal=run.bossSeal;
    if(!seal){if(this.bossSealMesh)this.bossSealMesh.visible=false;return;}
    if(!this.bossSealMesh){
      const material=new T.MeshStandardMaterial({color:0x425765,metalness:.38,roughness:.52,emissive:0x49301e,emissiveIntensity:.38});
      this.bossSealMesh=new T.Mesh(new T.BoxGeometry(),material);
      this.bossSealMesh.name='boss-encounter-seal';
      this.scene.add(this.bossSealMesh);
    }
    const {block:b}=seal,fraction=clamp((run.time-seal.start)/1.2,0,1),height=b.h-b.bottom;
    const mesh=this.bossSealMesh;
    mesh.visible=fraction>0;
    mesh.scale.set(b.w,height*Math.max(.01,fraction),b.d);
    mesh.position.set(b.x,b.h-height*fraction/2,b.z);
  }
  follow(run,dt,chassis=null){
    hullKey.value.w=0;this.cutaway?.clearView();
    const a=run.actor,v=run.view,xr=this.renderer.xr.isPresenting;this.xrHud.mesh.visible=xr;this.cabin.visible=xr;
    if(!xr)this.frameImpact=null;
    if(xr){
      const shell=this.cabin.userData.hull;
      if(this.lowMotion||this.lastFlight?.external||run.cinematic&&!run.cinematic.viewOnly){
        this.frameImpact=null;
        settleFrame(shell,run.time,null,null,0,true);
      }
      this.aperture.fit(this.renderer.xr.getCamera().cameras);
      if(!this.seated||this.seatEpoch!==frontEpoch()){
        this.closePass.clear();
        this.seatXR(this.renderer.xr.getCamera().cameras);
      }
      if(this.lastFlight?.external){
        const seat=this.lastFlight.seat;
        this.cabin.visible=this.xrHud.mesh.visible=false;
        this.rig.rotation.set(0,-seat.yaw-this.seatAngle,0,'YXZ');
        this.rig.position.set(seat.x,seat.y,seat.z).sub(tmp.copy(this.cabin.position).applyQuaternion(this.rig.quaternion));
        return;
      }
      const film=run.cinematic;
      // Preserve the presented seat at the cut boundary. Three still submits
      // live WebXR eye poses relative to this seat on every render.
      if(film&&!film.viewOnly&&this.xrSeatRun===run&&this.xrSeatLook){this.xrSeatCut=true;this.resetCamera=true;return;}
      const previousSeat=this.xrSeatCut&&this.xrSeatRun===run?{
        position:this.rig.position.clone(),...this.xrSeatLook
      }:null;
      this.xrSeatCut=false;
      if(this.xrSeatRun!==run)this.xrSeatRelease=null;
      this.xrSeatRun=run;
      const yaw=chassis?.yaw??v.yaw,pitch=chassis?.pitch??v.pitch;
      const seat=this.closePass.sample(run,yaw,pitch,dt,!run.fireControl&&this.gentleCloseTurn);
      this.rig.rotation.set(seat.pitch,-seat.yaw,0,'YXZ');
      this.seatCorrection.setFromAxisAngle(T.Object3D.DEFAULT_UP,-this.seatAngle);
      this.rig.quaternion.multiply(this.seatCorrection);
      this.cabin.position.x=this.cabinSeatX??0;
      this.rig.position.set(chassis?.x??a.x,chassis?.y??(a.y+a.center),chassis?.z??a.z)
        .sub(tmp.copy(this.cabin.position).applyQuaternion(this.rig.quaternion));
      if(previousSeat){
        this.xrSeatRelease={position:previousSeat.position.sub(this.rig.position),
          yaw:wrap(previousSeat.yaw-seat.yaw),pitch:previousSeat.pitch-seat.pitch};
      }
      let shownYaw=seat.yaw,shownPitch=seat.pitch;
      if(this.xrSeatRelease){
        const release=this.xrSeatRelease,{position}=release,length=position.length();
        const angle=Math.hypot(release.yaw,release.pitch);
        this.rig.position.add(position);
        shownYaw+=release.yaw;shownPitch+=release.pitch;
        // The chassis has only yaw and pitch. Composing a quaternion offset
        // during the return can introduce roll when both axes change.
        this.rig.rotation.set(shownPitch,-shownYaw,0,'YXZ');
        this.rig.quaternion.multiply(this.seatCorrection);
        if(length<=.04&&angle<=.014)this.xrSeatRelease=null;
        else{
          position.multiplyScalar(Math.max(0,1-.04/Math.max(.04,length)));
          const remaining=Math.max(0,1-.014/Math.max(.014,angle));
          release.yaw*=remaining;release.pitch*=remaining;
        }
      }
      const look=this.xrSeatLook??={};
      look.yaw=shownYaw;look.pitch=shownPitch;
      if(this.frameImpact&&run.time-this.frameImpact.at>=this.frameImpact.life)this.frameImpact=null;
      settleFrame(shell,run.time,this.frameImpact,this.cabinImpact,this.response.x,this.lowMotion);
      this.resetCamera=true;return;
    }
    this.closePass.clear();this.seated=false;this.xrSeatRun=this.xrSeatRelease=null;this.xrSeatCut=false;
    this.rig.position.set(0,0,0);this.rig.rotation.set(0,0,0);
    const cut=!this.lowMotion&&!run.cinematic?.viewOnly&&run.stage.mission?.filmCamera?.(run,this.fieldBatches?.field?.userData?.daylight?.sunDir?.value);
    if(cut){
      this.camera.position.set(cut.x,cut.y,cut.z);
      this.camera.lookAt(cut.aim.x,cut.aim.y,cut.aim.z);
      this.camera.fov=cut.fov;this.camera.updateProjectionMatrix();
      if(cut.key)hullKey.value.set(cut.key.x,cut.key.y,cut.key.z,cut.key.w);
      this.resetCamera=true;return;
    }
    if(run.arrival&&!this.lowMotion){
      const t=run.arrival.age/14.6;
      this.camera.position.set(a.x+19*(1-t)+3,a.y+5+5*(1-t),a.z+14-t*3);
      this.camera.lookAt(a.x,a.y+3.3,a.z-4-16*t);this.resetCamera=true;return;
    }
    const s=Math.sin(v.yaw),c=Math.cos(v.yaw),p=v.pitch;
    const t=run.target,lock=run.fireControl,tracking=run.hard&&t;
    const centered=tracking&&(!lock||run.xrHardTracking!=='weak'&&run.xrHardTracking!=='off');
    const anchor=t&&(!lock||tracking)&&run.stage.bossCamera?.[t.id];
    const boss=anchor&&run.targetDistance<anchor.range;
    const shoulder=lock?tracking:run.hard;
    // Leave the near feet and thrust cones above the lower instrument strip.
    // Contract and cockpit cameras retain their own authored framing.
    const chase=run.frame.ravenFlight&&this.glass.layout.deck&&!boss&&!run.stage.mission?.cameraOffset;
    const quad=chase&&run.frame.tetrapod,jet=chase&&!this.lowMotion?this.assaultVisual??0:0;
    const restDistance=chase?(quad?11.25:9.71):11.5,restHeight=chase?(quad?1.96:2.10):4.7;
    const d=boss?anchor.distance:chase?restDistance+jet*3.25:a.ab?14:restDistance;
    const height=boss?anchor.height:chase?restHeight+(shoulder?.52:0)+jet*.826:shoulder?5.25:restHeight;
    const side=boss?anchor.shoulder:chase?(shoulder?3.62:quad?3.47:2.96):shoulder?3.65:2.55;
    cameraPivot.set(a.x,a.y+Math.max(a.center,3.15),a.z);
    camGoal.set(a.x+side*c-s*d*Math.cos(p),a.y+height+1.55-Math.sin(p)*d,a.z+side*s+c*d*Math.cos(p));
    const ground=(run.stage.cameraFloor??run.stage.groundHeight)?.call(run.stage,camGoal.x,camGoal.z,a)??
      reliefHeight(run.stage.relief,camGoal.x,camGoal.z);
    camGoal.y=Math.max(.8+ground,camGoal.y);
    // COLLIDE-4: spring arm from the frame's head: smooth pull-in before colliders, slow return, lift over parapets.
    // Where the world can be opened between camera and frame, the seat keeps its distance instead of folding.
    const roomy=!!this.fieldBatches?.field?.userData?.daylight?.cutOn;let squat=0;
    const folding=this.springArm??=new SpringArm(),armPivot=folding.pivotFor(run.stage,a);
    const arm=roomy?this.chaseSeat??=new ChaseSeat():folding;
    if(roomy){
      arm.aim(run.stage,a,v.yaw,side,height+1.55,d,p,camGoal,dt,this.resetCamera);
      const deck=(run.stage.cameraFloor??run.stage.groundHeight)?.call(run.stage,camGoal.x,camGoal.z,a)??reliefHeight(run.stage.relief,camGoal.x,camGoal.z);
      // Aiming up at a giant from the floor: the seat cannot go lower, so the lens opens to keep the frame in the picture.
      squat=clamp((.8+deck-camGoal.y)/7,0,1);
      camGoal.y=Math.max(.8+deck,camGoal.y);
    }else arm.aim(run.stage,armPivot,camGoal,dt,this.resetCamera);
    // QB outruns the normal shoulder boom, especially during a close pass.
    const quickEvade=chase&&a.qb>0;
    const boomVelocity=this.hardBoomVelocity??=new T.Vector3();
    if(this.resetCamera||!centered)boomVelocity.set(0,0,0);
    if(this.resetCamera)this.camera.position.copy(camGoal);
    else if(centered&&run.fireControl){
      // Aim from the current camera position to keep the lock centred.
      const spring=2/(quickEvade ? .024 : .08),decay=Math.exp(-spring*dt);
      const offset=cameraFrom.copy(this.camera.position).sub(camGoal);
      const velocity=cameraTo.copy(boomVelocity).addScaledVector(offset,spring);
      this.camera.position.copy(camGoal).addScaledVector(offset,decay).addScaledVector(velocity,dt*decay);
      boomVelocity.addScaledVector(velocity,-spring*dt).multiplyScalar(decay);
    }else this.camera.position.lerp(camGoal,ease(quickEvade?54:15,dt));
    if(centered)aim.set(t.x,t.y+t.center,t.z);
    else{
      const r=!lock&&t?Math.max(3,run.targetDistance):105,flat=r*Math.cos(p);
      aim.set(a.x+s*flat,a.y+(run.frame.sightHeight??a.center)+r*Math.sin(p),a.z-c*flat);
    }
    if(this.shake&&!this.lowMotion){
      this.camera.position.x+=Math.sin(this.time*91)*this.shake*.3;
      this.camera.position.y+=Math.cos(this.time*77)*this.shake*.3;
    }
    if(this.contactKick&&!this.lowMotion){
      const k=this.contactKick,t=k.age/k.life,thrust=k.amplitude*Math.pow(1-t,2)*Math.cos(t*4.3);
      this.camera.position.x+=thrust*k.hand*c;this.camera.position.z+=thrust*k.hand*s;this.camera.position.y+=thrust*.63;
    }
    if(!this.lowMotion&&run.stage.ravenLook&&!run.stage.steadyFlightCamera){
      const offset=this.response.x*.106;
      this.camera.position.x-=offset*c;this.camera.position.z-=offset*s;this.camera.position.y-=this.response.y*.089;
    }
    // Camera floor, then the hard clamp: the camera point never enters a collider.
    arm.settle(run.stage,a,armPivot,this.camera.position);
    if(lock){
      // A close pass can leave the boom on the opposite side of the pilot.
      // Never retain that transient target-facing rotation as a steering bias.
      if(centered){
        this.camera.lookAt(aim);
      }else{
        const reach=105+restDistance;
        const yaw=v.yaw-Math.atan2(side,reach);
        const pitch=v.pitch+Math.atan2((run.frame.sightHeight??a.center)-restHeight-1.55,Math.hypot(reach,side));
        this.camera.rotation.set(clamp(pitch,-Math.PI/2,Math.PI/2),-wrap(yaw),0,'YXZ');
      }
    }else this.camera.lookAt(aim);
    if(roomy){this.camera.updateMatrixWorld(true);(this.cutaway??=new Cutaway()).update(run.stage,a,this.camera,dt,this.resetCamera);}
    this.resetCamera=false;const fov=(this.camera.aspect<1.5?69:62)+(this.assaultVisual??0)*8+squat*10;
    if(Math.abs(this.camera.fov-fov)>.04){this.camera.fov+=(fov-this.camera.fov)*ease(8,dt);this.camera.updateProjectionMatrix();}
  }
  marks(run){
    const rings=this.rings,buf=this.pillars;
    for(const h of run.hazards)if(h.soup&&h.age<0)
      rings.add(h.pos.x,h.pos.y+.16,h.pos.z,h.radius,1,h.radius,0xf43f5e);
    for(const h of run.hazards){
      if(h.orbital){
        const p=h.pos,sky={x:p.x,y:run.stage.limits.ceiling,z:p.z};
        rings.add(p.x,p.y+.18,p.z,h.radius,1,h.radius,h.age<0?0xf25e4a:0x2563eb);
        this.streaks.line(sky,p,h.age<0?.12:1.7,h.age<0?0xff7964:0xe0f2fe,h.age<0?'warning':'beam',.8);
        if(h.age>=0)buf.add(p.x,(sky.y+p.y)/2,p.z,2.6,sky.y-p.y,2.6,0x2563eb);
      }
      if(h.color&&h.kind==='sweep'){
        this.streaks.line(h.pos,h.end,h.age<0?.17:h.radius,h.age<0?0xf25e4a:h.color,h.age<0?'warning':'beam',.82);
      }
    }
    this.bits.setClock(this.lowMotion?0:run.time);
    for(const f of run.stellarBits??[])this.bits.bit(f,run.actor,0,bossLamp('rival-gem-neon'),1.15);
    for(const f of run.soupFields??[])if(run.time>=f.start)
      rings.add(f.pos.x,f.pos.y+.16,f.pos.z,8,1,8,0xfb923c);
    const bits=this.actors.get('player')?.baoFlight?.mesh;
    if(bits)bits.visible=false;
    run.frame.drawBaoBits?.(this,run);
    for(const f of run.playerFamiliars??[])if(f.baoSlot==null)this.bits.bit(f,run.target?.hp>0?run.target:null,run.actor.yaw,0xffc98a,.9);
    for(const f of run.museFamiliars??[])this.bits.bit(f,run.actor,0,bossLamp('rival-muse'),1.1);
    if(run.flashUntil>run.time)for(const f of run.echoes){
      const s=1.1+(run.flashUntil-run.time)*5;
      this.flares.add(f.x,f.y,f.z,s,s,1,0xffc48a,this.facing);
    }
    for(const p of run.stage.catapults??[]){
      const ready=p.id!=='lift-spire'||run.units.some(u=>u.id==='muse'&&u.hp===0)||run.priorDefeats.has('muse');
      const color=ready?0xfb923c:0x46566b;
      rings.add(p.x,p.height+.12,p.z,6,1,6,color);
      if(ready)buf.add(p.x,p.height+2.5,p.z,.18,5,.18,color);
    }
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
      const mark=run.stage.mission?.marker?.(u,run);
      if(mark!=null){
        const radius=u.radius*1.3,color=mark.color??mark;
        if(mark.height)buf.add(u.x,u.y+mark.height/2,u.z,.22,mark.height,.22,color);
        rings.add(u.x,u.y+.2,u.z,radius,1,radius,color);
        this.flares.add(u.x,u.y+2*u.center+1.5,u.z,1.8,1.8,1,color,this.facing);
      }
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
      if(u.bossOpeningUntil>run.time&&!u.departing&&horizontal(u,run.actor)<145){
        const side=(u.duelWeakSide??0)*u.radius*.82;
        const close=clamp((u.bossOpeningUntil-run.time)/.36,0,1);
        const radius=u.radius*(side?.41:1.22)*(.71+.29*close);
        rings.add(u.x+Math.cos(u.yaw)*side,u.y+u.center,u.z+Math.sin(u.yaw)*side,radius,1,radius,0xffc975);
      }
      if(run.bossScan?.until>run.time&&!u.shieldBroken&&run.bossScan.rows.some(row=>row.id===u.id&&row.shield)){
        // ACTION-3c. Scanning a shielded boss draws its front arc in the scan teal for the scan window.
        const y=u.y+u.center,reach=u.radius*1.32,fade=clamp((run.bossScan.until-run.time)/.5,0,1);
        let last=null;
        for(let k=0;k<=6;k++){
          const yaw=u.yaw+(k/6-.5)*1.92,p={x:u.x+Math.sin(yaw)*reach,y,z:u.z-Math.cos(yaw)*reach};
          if(last)this.streaks.line(last,p,.15,0x83e5d8,'edge',.62*fade);
          last=p;
        }
      }
      if(u.duelGuard&&u.stagger<=0&&horizontal(u,run.actor)<145){
        const x=u.x+Math.sin(u.yaw)*u.radius,z=u.z-Math.cos(u.yaw)*u.radius,y=u.y+u.center;
        const dx=Math.cos(u.yaw)*u.radius*.68,dz=Math.sin(u.yaw)*u.radius*.68;
        this.streaks.line({x:x-dx,y,z:z-dz},{x:x+dx,y,z:z+dz},.16,0x93e4e6,'edge',.77);
      }
      const cast=u.duelCombat?.attack;
      const charging=cast&&cast.index===0;
      const arsenal=charging&&!cast.signature;
      const castAim=charging&&{point:cast.point,left:cast.at-run.time,volley:{...cast.weapon,ray:cast.weapon.kind==='laser'}};
      const m=(arsenal&&cast.weapon.kind!=='barrage'?castAim:u.aim)||castAim;
      if(!m)continue;
      const origin={x:u.x,y:u.y+u.center,z:u.z},point=m.point;
      const t=clamp(1-m.left/m.volley.windup,0,1);
      const col=m.volley.kind==='proximity'?0xbea5ff:m.volley.color??(t>.68?0xffb076:0xdc594d);
      const reach=m===castAim&&m.volley.ray&&m.volley.range;
      const factor=reach?Math.max(1,reach/Math.max(1,distance(origin,point))):1;
      const limit=factor===1?point:at(origin,point,factor);
      const cutoff=wallEntry(origin,limit,run.stage);
      const end=cutoff<1?at(origin,limit,cutoff):limit;
      this.streaks.line(origin,end,(m.volley.ray?.18:.095)+.12*t,col,'warning',.81+.27*t);
      if(m.volley.ray){const r=.45+.50*t;rings.add(end.x,end.y,end.z,r,1,r,col);}
      const size=(m.volley.ray?1.7:.8)+1.1*t;this.flares.add(origin.x,origin.y,origin.z,size,size,1,col,this.facing);
    }
    for(const h of run.hazards)if(h.ownerId==='ice-sighting'&&h.age<0){
      const r=3.6+(1+Math.sin(h.age*7))*.65;rings.add(h.end.x,.26,h.end.z,r,1,r,0xffa670);
      this.streaks.line(h.pos,h.end,.17,0xff9564,'warning',.87);
    }
    bossWarnings(this,run);
    this.turretWarnings.draw(this,run);
    for(const z of run.stage.zones)if(!run.zones.has(z.id)){
      const r=3.9+Math.sin(this.time*2)*.6;rings.add(z.x,.16,z.z,r,1,r,0x79ecbf);buf.add(z.x,6,z.z,.27,12,.27,0x76eabd);
      this.flares.add(z.x,3,z.z,2.4,2.4,1,0x99ffcf,this.facing);
    }
  }
  prepareFleetHangar(single=false){
    if(!(this.missionBay instanceof FleetHangar)||this.missionBay.single!==single){
      this.leaveMissionBay(false);this.bayReveal=.38;
      const parked=this.parkedHangar;
      if(parked?.single===single){
        this.missionBay=parked;this.parkedHangar=null;parked.reenter();
        return parked.ready;
      }
      this.missionBay=new FleetHangar(single);
      if(single&&this.canopy){
        const shell=this.cabin.userData.hull,seat=new T.Mesh(shell.geometry,shell.userData.flatFinish??shell.material);
        seat.name='launch-canopy';seat.visible=false;
        for(const key of ['glass','lamps']){
          const source=this.canopy[key],overlay=new T.Mesh(source.geometry,source.material);
          seat.userData[key]=overlay;seat.add(overlay);
        }
        this.missionBay.launchSeat=seat;
        this.missionBay.tracking.add(seat);
      }
    }
    return this.canopy&&single?Promise.all([this.missionBay.ready,prepareCockpitArt()]):this.missionBay.ready;
  }
  async warmResultBay(frameId,outfit){
    if(!this.renderer.xr.isPresenting)return;
    await pace();
    const room=this.warmResult??=new MissionBay();
    this.shadeScene(room.scene,1);
    try{await pace();await room.warm(this.renderer,frameId,outfit);}
    finally{if(this.shade.parent===room.scene)this.shade.removeFromParent();}
  }
  // XR-TRANSITION: paint, then upload in separate frame units behind the shutter.
  paintResultBay(card){
    const room=this.warmResult;
    if(!room)return this.resultPainting=Promise.resolve();
    return this.resultPainting=(async()=>{
      await pace();room.dispatch.update(card);
      await pace();room.dispatch.flush(this.renderer);prepareCanvas(this.renderer,room.dispatch.texture);
      if(room.dispatch.iconPaper){await pace();prepareCanvas(this.renderer,room.dispatch.iconPaper.texture);}
    })();
  }
  clearWarmBays(){
    this.parkedHangar?.dispose();this.parkedHangar=null;
    this.warmResult?.dispose();this.warmResult=null;
  }
  updateMeter(camera,scene,dt){
    if(!this.renderer.xr.isPresenting||this.selfTesting||!xrDiagnostics.flags.has('meter')){
      this.hideMeter();return;
    }
    this.meter??=new FrameMeter();
    this.meter.update(this.renderer,camera,scene,dt,xrDiagnostics.flags.has('nomsaa'),this.gpu);
  }
  hideMeter(){this.meter?.mesh.removeFromParent();}
  drawMissionBay(presentation,dt,controls,wallDt=dt){
    const r=this.renderer;
    if(!presentation)return false;
    if(presentation.screen==='result'){
      if(!(this.missionBay instanceof MissionBay)){
        this.leaveMissionBay();this.missionBay=this.warmResult??new MissionBay();this.warmResult=null;this.bayReveal=.38;
      }
    }else if(!(this.missionBay instanceof FleetHangar)||this.missionBay.single!==!!presentation.hangar)this.prepareFleetHangar(!!presentation.hangar).catch(()=>{});
    this.bayReveal=Math.max(0,this.bayReveal-dt);
    const departure=presentation.screen==='launch'?Math.max(0,((presentation.departure||0)-.78)/.22):0;
    this.shadeScene(this.missionBay.scene,Math.max(this.transitionShade||0,presentation.hangar?0:Math.max(this.bayReveal/.38,departure,(this.missionBay.warp||0)/.21)));
    const auto=r.info.autoReset;
    if(auto){r.info.reset();r.info.autoReset=false;}
    const before=r.info.render.calls;
    this.updateMeter(this.missionBay.camera,this.missionBay.scene,wallDt);
    if(this.meter?.mesh.parent&&r.xr.isPresenting)this.gpu.begin();
    try{this.missionBay.draw(r,presentation,dt,this.lowMotion,controls);}
    finally{this.gpu.end();this.stereoCalls=r.info.render.calls-before;r.info.autoReset=auto;}
    return true;
  }
  shadeScene(scene,amount){
    if(amount<.001){this.shade?.removeFromParent();return;}
    if(!this.shade){
      const material=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,toneMapped:false,
        uniforms:{amount:{value:0},tint:{value:new T.Color(shutterColor)}},
        vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:'uniform float amount;uniform vec3 tint;void main(){gl_FragColor=vec4(tint,amount);'+String.fromCharCode(10)+'#include <colorspace_fragment>'+String.fromCharCode(10)+'}'});
      this.shade=new T.Mesh(new T.PlaneGeometry(2,2),material);
      this.shade.name='mission-fade';this.shade.frustumCulled=false;this.shade.renderOrder=10000;
    }
    if(this.shade.parent!==scene)scene.add(this.shade);
    this.shade.material.uniforms.amount.value=Math.min(1,amount);
  }
  leaveMissionBay(keep=true){
    this.shade?.removeFromParent();
    const room=this.missionBay;
    if(!room)return;
    this.missionBay=null;
    if(keep&&this.renderer.xr.isPresenting&&room instanceof FleetHangar&&room.single){
      this.parkedHangar?.dispose();this.parkedHangar=room;
    }else room.dispose();
  }
  drawLoading(card){return this.drawShutter(card);}
  // XR-TRANSITION shutter: dark navy and, during a sortie load, the loading tunnel and the card on the aligned front.
  drawShutter(card=null,veil=0,shutter=null){
    if(!this.renderer.xr.isPresenting)return false;
    this.loadingCard??=new LoadingCard();
    this.loadingCard.draw(this.renderer,this.camera,card,veil,shutter);
    return true;
  }
  prepareShutter(card=null){
    this.loadingCard??=new LoadingCard();
    return this.loadingCard.prepare(this.renderer,this.camera,card);
  }
  draw(run,dt,wallDt=dt,showSight=true,chassis=null,prepareOnly=false){
    if(prepareOnly&&this.renderer.xr.isPresenting){
      showSight=true;
      if(this.xrHud.raven)this.hudXR([],false);
    }
    this.presentationFraction=chassis?.fraction??null;
    this.loadingCard?.leave();this.configureField();
    this.assault.update(run,dt,showSight&&!this.lowMotion);
    this.response.step(dt,this.lowMotion);
    const boostGain=run.stage.ravenLook?Math.min(this.renderer.xr.isPresenting?.58:.88,this.assault.speed/86+this.assault.surge*.11):1;
    this.assaultVisual=this.assault.amount*boostGain;
    this.time+=dt;this.impactBlur*=Math.exp(-dt*13);
    if(this.impactBlur<.018||this.lowMotion||this.renderer.xr.isPresenting)this.impactBlur=0;
    this.shake=Math.max(0,this.shake-dt*.65);
    if(this.contactKick){this.contactKick.age+=dt;if(this.contactKick.age>=this.contactKick.life||this.renderer.xr.isPresenting)this.contactKick=null;}
    if(this.cabinImpact){
      this.cabinImpact.age+=dt;
      if(this.cabinImpact.age>=this.cabinImpact.life)this.cabinImpact=null;
    }
    this.sample(wallDt);this.follow(run,dt,chassis);this.drawBossSeal(run);
    this.titlePresentation?.scene(this,run,innerHeight<=540);
    const xr=this.renderer.xr.isPresenting;
    if(this.titlePresentation)this.xrHud.mesh.visible=xr&&this.titlePresentation.phase==='intro'&&this.titlePresentation.age>=7.6;
    this.rig.updateWorldMatrix(true,false);
    const xrEyes=xr?this.renderer.xr.getCamera().cameras:this.flatEyes;
    if(xr&&xrEyes.length){
      this.renderer.xr.updateCamera(this.camera);
      this.xrHud.anchorMenu(xrEyes);
    }
    this.camera.updateWorldMatrix(true,false);this.camera.getWorldQuaternion(this.facing);
    const eyes=xrEyes.length?xrEyes:this.flatEyes;
    lensUniforms.hair.value=2/Math.max(1,xr&&eyes[0].viewport?eyes[0].viewport.w:this.renderer.domElement.height*this.governor.budget.scale);
    for(let i=0;i<eyes.length;i++){
      const eye=eyes[i],frustum=this.hullFrusta[i]??(this.hullFrusta[i]=new T.Frustum());
      this.clipMatrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
      frustum.setFromProjectionMatrix(this.clipMatrix,eye.coordinateSystem,eye.reversedDepth);
      if(xr)for(const plane of frustum.planes)plane.constant+=xrDiagnostics.flags.has('nocull')?1e9:.15;
    }
    const field=this.fieldBatches.field;
    field.userData.flightView=xr?this.hullFrusta:null;
    this.workMarker.update(run);this.serviceMarkers.update(run,dt);this.cockpitDamage.update(dt,this.lowMotion);this.updateFieldObjects?.(run,this);
    if(colliderFlag){
      // COLLIDE-4: the address flag alone switches the outlines on, also for the field the view was built with
      // (that one never passes through changeSteps).
      if(!this.colliderOverlay||this.colliderOverlay.parent!==this.scene){
        this.colliderOverlay?.removeFromParent();
        this.colliderOverlay=new T.Group();this.colliderOverlay.name='collider-overlay';this.scene.add(this.colliderOverlay);this.colliderStamp=null;
      }
      drawColliders(this,run.stage);
    }
    this.serviceMarkers.root.visible=!this.titlePresentation&&!this.lastFlight;
    if(this.titlePresentation||this.lastFlight)this.workMarker.root.visible=false;
    this.fieldBatches.update(run.actor);
    this.courseContact=missionContact(run,this.courseContact?.id);
    this.optics.update(dt,this.camera,xr,this.quality==='low',this.lowMotion,run.hazards.find(h=>h.age>=0&&(h.kind==='sweep'||h.kind==='laser')),run.actor);
    const compactRavenEffects=xr&&Boolean(run.stage.ravenLook);
    let squadronAlive=0;
    if(compactRavenEffects)for(let idx=0;idx<run.units.length;idx++){const u=run.units[idx];if(u.squadron&&u.hp>0&&!u.departed&&++squadronAlive>=8)break;}
    const denseSquadron=squadronAlive>=8;
    const compactSquadronModel=denseSquadron?run.stage.enemies?.[squadronType]?.model:null;
    const retreat=compactRavenEffects&&run.units.some(unit=>unit.spec.boss&&unit.departing&&!unit.departed);
    this.streaks.radiusScale=retreat?.24:compactRavenEffects?.42:1;
    this.beams.radiusScale=retreat?.38:compactRavenEffects?.58:1;
    const glowTime=this.lowMotion?0:this.time;
    this.beams.mesh.material.uniforms.clock.value=this.streaks.mesh.material.uniforms.clock.value=glowTime;
    const hudOff=xr&&(!!this.lastFlight||xrDiagnostics.flags.has('nohud'));
    const liveGlass=showSight&&!hudOff&&(run.status==='active'||!!run.comms.play&&run.comms.busy);
    this.sight.visible=xr&&liveGlass&&this.seated&&xrEyes.length>0;this.combiner.screenOn=!xr&&liveGlass;
    this.xrTarget.mesh.visible=false;
    this.flatContact=null;
    if(this.combiner.screenOn&&!run.fireControl){
      const state=sightState(run),target=run.target;
      if(!run.arrival&&onTarget(state))this.flatContact=this.project(target,target.center);
      const texture=this.flatContact?.visible?this.xrTarget.materialFor(state).uniforms.marks.value:null;
      this.combiner.track(this.flatContact,texture,this.glass.layout);
    }else if(this.combiner.screenOn)this.combiner.track(null,null,this.glass.layout);
    if(this.sight.visible){
      const tiled=Boolean(this.combiner.tiles)&&!xrDiagnostics.flags.has('latehud');
      if(tiled!==this.glass.tiled){this.glass.tiled=tiled;this.glass.setLayout(this.glass.layout);}
      this.combiner.useTiles(tiled);
      this.combiner.seat(this.cabin,this.aperture);
      this.glass.fitStereo(xrEyes,this.combiner.neutralWidth);
      if(!run.fireControl)this.xrTarget.update(sightState(run),chassis?.contact??run.target,this.closePass.settling);
    }
    if(run.fireControl){
      const projection=(xrEyes[0]??this.camera).projectionMatrix.elements;
      const fov=run.lockFov??=[0,0];
      fov[0]=(1+Math.abs(projection[8]))/projection[0];
      fov[1]=(1+Math.abs(projection[9]))/projection[5];
      this.lockEyes=eyes;
      // The XR stick belongs to the chassis optic. The headset may be looking elsewhere.
      if(xr)run.hardAimVisible=null;
      else run.hardAimVisible??=unit=>contactOnScreen(unit,this.lockEyes,tmp);
    }
    const alerts=liveGlass?threatDisplay(run,this.warningLevel,unit=>{
      for(const eye of xrEyes){
        const p=this.threatPoint.set(unit.x,unit.y+unit.center,unit.z).applyMatrix4(eye.matrixWorldInverse);
        if(p.z>=0)continue;
        p.applyMatrix4(eye.projectionMatrix);
        if(Math.abs(p.x)<=1&&Math.abs(p.y)<=1)return true;
      }
      return false;
    }):null;
    this.glass.threats=alerts;
    const pulse=this.lowMotion?.78:.60+.40*Math.cos(Math.PI*6*run.time);
    if(this.canopy&&xr){
      this.canopy.glass.material.uniforms.accent.value.setHex(run.frame.sensor);
      const r=this.response,side=r.sector.toLowerCase().includes('left')?-1:r.sector.toLowerCase().includes('right')?1:0;
      this.cabin.userData.hull.material.uniforms.transient.value.set(side,r.lamp*(this.lowMotion?.18:1),this.assaultVisual);
      this.canopy.lamps.visible=Boolean(this.response.lamp>.025||alerts?.lamps.size||alerts?.shotLamps?.size);
      const power=this.canopy.lamps.material.uniforms.pulse.value;
      // TURRET-VISUAL: an announced shot off the glass lights its sector with the shot's own 6 Hz blink.
      canopySectors.forEach((sector,i)=>{power[i]=Math.max(this.response.sector===sector?this.response.lamp:0,alerts?.lamps.has(sector)?pulse:0,this.lowMotion?Math.min(.78,alerts?.shotLamps?.get(sector)??0):alerts?.shotLamps?.get(sector)??0);});
    }
    const sky=this.scene.background,setting=this.stage.setting;
    const environmental=setting?.nightFog!=null?Math.min(1,setting.skyGain??.26):
      sky?.isColor?Math.min(1,Math.sqrt(.2126*sky.r+.7152*sky.g+.0722*sky.b)): .62;
    const skyward=tmp.set(0,0,-1).applyQuaternion(this.facing).y;
    const ambient=clamp(environmental+.22*skyward,0,1);
    this.combiner.expose(this.optics,this.lowMotion,xr,this.hudBrightness,alerts,pulse,ambient);
    if(xr&&xrDiagnostics.flags.has('noscreen'))this.combiner.uniforms.scatter.value=0;
    if(liveGlass){
      this.glass.openingAge=this.titlePresentation?.phase==='intro'?this.titlePresentation.age:null;
      this.combiner.cool(run,this.glass.mountOrder);
      const marks=run.fireControl&&this.lockMarks(run,xr,chassis);
      if(this.glass.update(run,this.weaponKeys,this.courseContact,xr?run.actor.yaw:this.courseHeading(),marks))this.combiner.upload(this.glass);
      else if(this.combiner.tiles?.pending&&this.sight.visible)this.combiner.tiles.read(this.glass.ctx,[]);
    }
    if(this.sight.visible)this.xrCourse.update(run,this.courseContact,this.time,this.glass.channels,this.glass.reserved);
    else this.xrCourse.hide();
    // Patrols stay in the simulation on a speed run. Pose distant hulls only when an eye can see them.
    this.fieldBatches.field.userData.updateFieldProjections?.(run,eyes,wallDt,this.renderer.domElement.height);
    this.eyeCenter.setFromMatrixPosition(eyes[0].matrixWorld);
    if(eyes.length===2)this.eyeCenter.lerp(tmp.setFromMatrixPosition(eyes[1].matrixWorld),.5);
    if(this.fieldBatches.active&&eyes[0]){
      this.eyeRotation.setFromRotationMatrix(eyes[0].matrixWorld);
      this.fieldBatches.select(this.eyeCenter,this.eyeRotation,this.hullFrusta,eyes.length);
    }
    // Select each effect once against the union of the current eye frusta.
    for(const batch of this.flightEffects)batch.visibleTo(xr?this.hullFrusta:null,eyes.length);
    if(hudOff)this.xrHud.mesh.visible=this.radioPanel.mesh.visible=false;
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
    if(this.traffic.finish)updateCombatPaint(this.playerFinish,run.frame);
    fires.begin(run.actor.x,run.actor.y+run.actor.center,run.actor.z);
    this.driveJets.begin(run,this.lowMotion,this.seated,chassis?.time);this.traffic.begin();
    this.traffic.rankPilots(run,this.actors,this.hullFrusta,eyes.length,this.flightBudget);
    const turrets=this.turretFrame(run,environmental);
    for(let i=-1;i<run.units.length;i++){
      const b=i<0?run.actor:run.units[i];
      if(turrets&&i>=0&&b.hp<=0&&!b.departed&&this.drawTurretWreck(run,b,turrets,dt,eyes))continue;
      const loss=i<0?this.lastFlight:null;
      let visible=(b.hp>0||loss?.hullVisible)&&!b.departed&&!b.spec?.fieldModel&&(!this.titlePresentation||i<0);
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
      const type=b===run.actor?run.frame.id:(turrets&&turretModelId(b.spec,b.type))||frameOf(b.type,b.spec);
      const r=this.actor(b.id,type,b.spec?.fieldBoss);
      const lying=this.wrecks.hulls.get(b.id);if(lying?.rig===r&&lying.ground&&b.hp>0)this.wrecks.release(lying); // It is back on its feet.
      const raven=!!run.stage.ravenLook;
      const floor=raven?terrainHeight(b,run.stage):b.grounded?b.y:0;
      // Share the shadow's deck sample with both full and instanced leg rigs.
      if(b!==run.actor)r.groundHt=raven?floor:undefined;
      if(r.turret)this.prepareTurret(r,b,run,turrets);
      if(!r.root.parent)this.group.add(r.root,r.shadow);
      const attachment=b.trainSocket&&this.fieldBatches.field.userData.highwayAttachment?.(b.trainSocket);
      const placement=chassis?.contact,display=attachment||(placement?.body===b?placement:b);
      const ownCockpit=xr&&b===run.actor&&!loss?.external;
      r.root.visible=!ownCockpit||!!r.tracks;r.shadow.visible=true;
      if(r.tracks)r.body.visible=r.tracks.waist.visible=!ownCockpit;
      if(r.airframe)r.airframe.panels.visible=!ownCockpit;
      if(b===run.actor?!xr&&type==='luna':type==='shrimp')mountArmor(r,type,this.compactArmor(),this.traffic.finish);
      const radius=b.spec?.boss?13:b.radius*2.5;
      let instanced=false;
      const onWatch=i>=0&&this.traffic.watch?.supports(type);
      if(!onWatch&&(this.flightBudget||b.squadron)&&b!==run.actor&&!b.spec.boss&&!b.spec.elite&&!b.spec.fieldBoss){
        const near=run.stage.sceneryHullLOD?(b.id===run.targetId?74:42):(b.id===run.targetId?123:71);
        r.distant=distanceSq>(near+(r.distant?0:16))**2;
        if((r.distant||b.squadron&&xr||type===compactSquadronModel)&&this.traffic.pools.has(type)){
          r.root.position.set(display.x,display.y,display.z);r.root.rotation.y=-b.yaw;
          instanced=this.traffic.add(type,r.root,this.hullFrusta,eyes.length);
          if(instanced){r.root.visible=false;r.shadow.visible=distanceSq<140**2;}
        }
      }
      if(!instanced){
        if(r.pilot){
          if(!raven)r.groundHt=terrainHeight(b,run.stage);
          const budget=this.flightBudget;
          // The two escorts share the articulated patrol rig during C-02.
          // Keep the same joint and socket set for both eyes throughout the raid.
          r.rangeLight=b===run.target&&b.faction==='enemy'&&!run.occluded
            ?Math.min(1,Math.max(0,(distanceSq-16**2)/1500)):0;
          r.closePilot=!(budget&&run.stage.episode===18&&b.faction==='ally')&&this.traffic.heroPilots.includes(b.id);
          const closeLevel=budget?'flight':this.governor.budget.airframe==='flight'?'flight':levelFor(this.renderer,this.quality);
          r.airframe.setLevel(r.closePilot?closeLevel:budget||distanceSq>235**2?'patrol':'flight');
        }else if(r.airframe)r.airframe.setLevel(this.flightBudget?'flight':this.governor.budget.airframe==='flight'?'flight':levelFor(this.renderer,this.quality));
        if(!loss?.pivots.length)pose(r,b,run.time,dt,b===run.actor,b===run.actor?run.view.yaw:b.yaw);
        if(loss)loss.animate(r);
        else if(display!==b)r.root.position.set(display.x,display.y,display.z);
        else if(xr&&chassis&&b===run.actor)r.root.position.set(chassis.x,chassis.y-b.center,chassis.z);
        else if(r.pilot||b===run.actor)this.easeStep(r,b,dt);
        if(r.root.visible)poseArmor(r,b,run.time,dt);
        if(onWatch&&this.traffic.watch.show(type,r,b,distanceSq,run.time,this.hullFrusta,eyes.length,this.flightBudget,b.id===run.targetId)){
          r.root.visible=false;
        }else if(!r.pilot&&(this.flightBudget||b.squadron)&&b!==run.actor&&this.traffic.addPosed(type,r,b.spec.fieldBoss,this.hullFrusta,eyes.length))r.root.visible=false;
      }
      if(b.type==='courier'){
        const lamp=r.watched?.eye??{x:b.x,y:b.y+b.center+.34,z:b.z},pulse=.5+.5*Math.sin(run.time*8);
        if(!r.watched||r.watched.visible)this.flares.add(lamp.x,lamp.y,lamp.z,.91+pulse*.67,.68+pulse*.49,1,0xffb451,this.facing);
      }
      const water=run.stage.deckCut?.water;
      const shadowY=water!=null&&floor<water&&b.y>=water?water:floor;
      const height=Math.max(0,b.y-shadowY);
      r.shadow.position.set(b.x,.095+shadowY,b.z);r.shadow.scale.set(radius*1.36,Math.max(radius*.62,radius*1.25-height*.09),1);
      if(onWatch&&r.watched?.visible&&r.watched.model==='foundry'&&height<1.35){
        const pad=this.footPad??=new T.Object3D(),scale=r.watched.scale;
        for(const foot of r.watched.pads){
          if(this.flightShadows.count>=this.flightShadows.instanceMatrix.count)break;
          const weight=Math.max(0,Math.min(1,1.04-(foot.y-shadowY)*1.17));
          if(weight<.12)continue;
          pad.rotation.set(-Math.PI*.5,-b.yaw,0,'YXZ');
          pad.position.set(foot.x,shadowY+.068,foot.z);
          pad.scale.set(scale*.59*weight,scale*.68*weight,1);
          pad.updateMatrix();
          this.flightShadows.setMatrixAt(this.flightShadows.count++,pad.matrix);
        }
        r.shadow.scale.multiplyScalar(1.56);
      }
      if(run.stage.sounding&&b===run.actor&&!ownCockpit){
        // Plant each foot through the existing instanced contact pass.
        const pad=this.footPad??=new T.Object3D();
        const legs=r.legs??r.airframe?.legs;
        if(legs&&height<1.8)for(const leg of legs){
          if(!leg.ankle||this.flightShadows.count>=this.flightShadows.instanceMatrix.count)continue;
          leg.ankle.getWorldPosition(tmp);
          const weight=Math.min(1,Math.max(0,(2.2-(tmp.y-shadowY))/1.6));
          if(weight<.03)continue;
          pad.rotation.set(-Math.PI*.5,-b.yaw,0,'YXZ');
          pad.position.set(tmp.x,.079+shadowY,tmp.z);
          pad.scale.set(1.77+weight*.65,2.45+weight*.71,1);pad.updateMatrix();
          this.flightShadows.setMatrixAt(this.flightShadows.count++,pad.matrix);
        }
        r.shadow.scale.multiplyScalar(1.74);
      }
      if(raven&&!this.lastFlight&&b.spec?.boss&&!b.untargetable&&b.faction!=='ally'&&b.faction!=='neutral'&&b.role!=='projection'){
        const markerY=b.y+.18;
        const markerHeight=b.center*2.5+2;
        let minimumHeight=0;
        for(const eye of eyes){
          const space=tmp.set(b.x,markerY,b.z).applyMatrix4(eye.matrixWorldInverse);
          const depth=-space.z;
          if(depth<=0)continue;
          const pixels=xr?eye.viewport.w:this.renderer.domElement.height;
          const lift=88/(pixels*eye.projectionMatrix.elements[5]),m=eye.matrixWorldInverse.elements;
          const vertical=m[5]+(space.y/depth+lift)*m[6];
          minimumHeight=Math.max(minimumHeight,lift*depth/(.88*Math.max(.22,vertical)));
        }
        const lift=minimumHeight>markerHeight?minimumHeight:0;
        this.bossMarkers.add(b.x,markerY,b.z,Math.max(b.radius*.94,lift*.24),lift,1,b.spec.markerColor??0xffbd7a);
      }
      if((this.flightBudget||raven)&&r.shadow.visible&&this.flightShadows.count<this.flightShadows.instanceMatrix.count){
        r.shadow.updateMatrix();this.flightShadows.setMatrixAt(this.flightShadows.count++,r.shadow.matrix);r.shadow.visible=false;
      }
      if(r.turret&&r.root.visible)drawTurretGlows(this,r,turrets.night);
      if(!this.lastFlight&&r.watched?.visible!==false&&(!instanced||distanceSq<190**2))this.driveJets.add(run,b,r,this.lowMotion);
    }
    this.wrecks.updateHulls(this,dt,run.stage,eyes.length);
    this.flightShadows.visible=this.flightShadows.count>0;uploadActive(this.flightShadows.instanceMatrix,this.flightShadows.count);
    const exhaustInstances=compactRavenEffects?boundStereoExhaust(this.driveJets,eyes):null;
    this.driveJets.end();
    if(compactRavenEffects){
      this.driveJets.flow.count=exhaustInstances;
      this.driveJets.flow.visible=exhaustInstances>0;
    }
    this.traffic.end();
    if(!this.lastFlight)this.marks(run);
    this.contacts.update(dt,this.quality==='low'||xr,this.lowMotion,this.streaks,this);
    const a=run.actor;
    if(run.time>=this.dustAt && a.grounded && Math.hypot(a.travelVelocity?.x??0,a.travelVelocity?.z??0)>8){
      const fxScale=xr?this.xrGovernor.budget.fxScale:this.governor.budget.fxScale;
      const few=this.quality==='low'||fxScale<.7,beat=few?.11:.052;
      this.dustAt=run.time+beat;
      const maxFx=Math.round((xr?88:140)*fxScale);
      if(this.fx.length<maxFx){
        // Torn off along the ground just covered and pushed out to both sides of the run. Even pairs read as cotton wool.
        const {x:vx,z:vz}=a.travelVelocity,pace=Math.hypot(vx,vz),dx=vx/pace,dz=vz/pace,gone=Math.min(9,pace*beat);
        const n=xr||few?1:gone>3.2?3:gone>1.4?2:1;
        for(let k=0;k<n;k++)for(const side of [-1,1]){
          const back=(k+Math.random())/n*gone+.2,out=side*(.4+.5*Math.random()),push=side*(1.1+2.3*Math.random()),life=.34+.3*Math.random();
          this.fx.push({kind:'smoke',p:{x:a.x-dx*back-dz*out,y:a.y+.15+.17*Math.random(),z:a.z-dz*back+dx*out},
            v:{x:-vx*.07-dz*push,y:.35+.85*Math.random(),z:-vz*.07+dx*push},
            size:(a.ab?3.1:1.6)*(.62+.72*Math.random()),life,max:life,color:0xc0bba3,deck:a.y,flat:.52});
        }
      }
    }
    if(run.stage.setting?.altitudeSky){
      const {from,to,zenith,nadir}=run.stage.setting.altitudeSky;
      const t=T.MathUtils.smoothstep(run.stage.mission?.skyAltitude?.(run)??run.actor.y,from,to);
      const {key,shade}=run.stage.setting.light;
      const ink=this.altitudeInk??=new T.Color();
      fieldLight.fieldKey.value.setHex(key).lerp(ink.setHex(zenith),t).multiplyScalar(1.36);
      this.sun.color.setHex(key).lerp(ink,t);
      fieldLight.fieldShade.value.setHex(shade).lerp(ink.setHex(nadir),t).multiplyScalar(1.15);
    }
    this.atmosphere.update(run,this.quality==='low',xr,this.lowMotion,xr?this.hullFrusta:null,eyes.length,
      xr&&xrDiagnostics.flags.has('nofog'),retreat||xr&&xrDiagnostics.flags.has('nofx'));
    this.wrecks.updateDebris(this,dt,run.stage);
    if(!this.lastFlight){this.ordnance.update(this,run,this.quality==='low'||xr,this.lowMotion);}
    this.melee.update(this,dt,this.quality==='low'||xr,this.lowMotion);
    for(let i=this.fx.length-1;i>=0;i--){
      const f=this.fx[i];f.life-=dt;if(f.life<=0){this.fx.splice(i,1);continue;}
      const t=f.life/f.max,s=f.size*(f.kind==='flash'?.22+t*.58:.35+t*.65);
      if(f.v){
        f.p.x+=f.v.x*dt;f.p.y+=f.v.y*dt;f.p.z+=f.v.z*dt;if(f.kind!=='smoke')f.v.y-=dt*13;
        // Hot metal skips off the deck instead of falling through it.
        if(f.floor>-1e3&&f.p.y<f.floor+.05&&f.v.y<0){f.p.y=f.floor+.05;f.v.y*=-.42;f.v.x*=.66;f.v.z*=.66;}
      }
      if(f.kind==='blastFront')drawBlastFront(this,f,1-t,this.lowMotion||this.quality==='low'||xr);
      else if(f.kind==='chip'){
        // A pickup or zone can emit at the actor's position. Keep the entire
        // particle outside the canopy clearance sphere of either XR eye.
        const clearance=1+s*.5;
        if(!xr||!eyes.some(eye=>tmp.setFromMatrixPosition(eye.matrixWorld).distanceToSquared(f.p)<clearance**2))
          this.chips.add(f.p.x,f.p.y,f.p.z,s,s*.42,s*.75,effectColor.setHex(f.color).multiplyScalar(xr?.25+.95*t*t:1.5*t*t*t*t),
            chunkTurn.setFromAxisAngle(chunkAxis.set(Math.sin(f.turn??0),.4,Math.cos(f.turn??0)).normalize(),(f.turn??0)+(f.spin??0)*(f.max-f.life)));
      }
      else if(f.kind==='spark'){
        // A hot sliver stretched along its own flight: white first, then the colour of cooling steel.
        const speed=Math.hypot(f.v.x,f.v.y,f.v.z)||1,long=s*.42+Math.min(2.8,speed*.062)*(.35+.65*t),wide=Math.min(.30,.05+s*.16)*(.4+.6*t);
        sparkX.set(f.v.x/speed,f.v.y/speed,f.v.z/speed);sparkZ.subVectors(this.eyeCenter,tmp.set(f.p.x,f.p.y,f.p.z));
        sparkY.crossVectors(sparkZ,sparkX);
        if(sparkY.lengthSq()>1e-6){
          sparkY.normalize();sparkZ.crossVectors(sparkX,sparkY);
          effectColor.setHex(f.color).lerp(sparkWhite,Math.max(0,t-.45)*1.1).multiplyScalar(this.quality==='low'||xr?.4+.6*t:.35+2.6*t*t);
          this.flares.add(f.p.x,f.p.y,f.p.z,long,wide,1,effectColor,chunkTurn.setFromRotationMatrix(sparkFrame.makeBasis(sparkX,sparkY,sparkZ)));
        }
      }
      else if(f.kind==='smoke'){
        const size=f.size*(1.75-t*1.05);f.seed??=(this.puffs=((this.puffs??0)+.61803)%1);
        const n=this.vapor.n;this.vapor.add(f.p.x,f.p.y,f.p.z,f.flat?size*1.34:size,size*(f.flat??.88),puffCode(f.seed,1-t),f.color,this.facing);
        this.vapor.over(n,f.deck);
      }
      else if(f.kind==='beam'){
        const on=f.rider;
        this.beams.line(f.p,on?{x:on.x+f.ride.x,y:on.y+f.ride.y,z:on.z+f.ride.z}:f.end,f.size*(.22+.78*Math.min(1,t*1.5)),f.color,'beam',Math.min(1,t*2.6)*(.62+.43*t));
      }else if(f.kind==='wave'){
        const diameter=f.size*(.18+Math.sqrt(1-t)*.82);
        effectColor.setHex(f.color).multiplyScalar(t*t*(this.lowMotion?.43:.87));
        this.waves.add(f.p.x,f.ground?f.p.y+.05:f.p.y,f.p.z,diameter,diameter,1,effectColor,f.ground?horizontalRing:this.facing);
      }
      else if(run.stage.ravenLook){
        // White at the heart and gone a few metres out. The ground gets real light instead of a coloured disc.
        const n=this.flares.n,k=xr||this.quality==='low'?1:1+1.7*t;
        this.flares.add(f.p.x,f.p.y,f.p.z,s*1.12,s*1.12,2,effectColor.setHex(f.color).lerp(sparkWhite,.22+.5*t).multiplyScalar(k),this.facing);
        if(f.deck!=null)this.flares.over(n,f.deck);
        fires.add(f.p.x,f.p.y+.5,f.p.z,f.color===hostileColor?blastLight:f.color===alliedColor?ownBlastLight:f.color,Math.min(15,2+f.size*.75)*t*(this.lowMotion?.4:1),10+f.size*1.3);
      }
      else{const n=this.flares.n;this.flares.add(f.p.x,f.p.y,f.p.z,s,s,1,f.color,this.facing);if(f.deck!=null)this.flares.over(n,f.deck);}
    }
    if(retreat){
      // Keep the departing boss readable through lingering impact and vapor effects.
      for(const bucket of [this.waves,this.flares,this.vapor]){
        const data=bucket.mesh.instanceMatrix.array;
        for(let i=0;i<bucket.n;i++)for(let axis=0;axis<8;axis++)data[i*16+axis]*=.54;
      }
    }
    fires.end(xr||this.quality==='low'?2:this.quality==='auto'&&this.governor.tier<2?3:6);
    for(const bucket of this.effectBuckets)bucket.end();
    if(!run.stage.ravenLook)aimSun(this.sun,run.actor);
    if(!prepareOnly&&!this.selfTesting&&(xr?(xrDiagnostics.flags.size||xrDiagnostics.scale):this.quality==='auto'))this.gpu.begin();
    if(!run.stage.sounding)this.deckMirror.draw(this.renderer,this.scene,this.camera,run,this.time,this.quality);
    if(xr){
      if(this.sight.visible)this.combiner.prepare(this.renderer);
      if(!xrDiagnostics.flags.has('latehud'))for(const mesh of this.canvasPanels){
        if(mesh.visible&&mesh.layers.mask)prepareCanvas(this.renderer,mesh.material.map??mesh.material.uniforms?.marks?.value);
      }
      this.updateMeter(this.camera,this.scene,wallDt);
    }
    if(prepareOnly&&xr)return;
    this.drawBattle(xr&&xrEyes.length>0);
    if(xr&&liveGlass)this.recordHeadsetFrame(wallDt,run.actor.ab&&run.actor.speedMps>run.frame.speed);
    this.gpu.end();
  }
  drawBattle(eyesReady=false){
    // Machines take the chapter's light only while the battle itself is drawn.
    const close=openPlace(this.camera);
    try{this.renderFrame(eyesReady);}finally{close();}
  }
  renderFrame(eyesReady=false){
    const r=this.renderer,amount=this.lowMotion?0:Math.max(this.assaultVisual??0,r.xr.isPresenting?0:Math.max(this.response.heat,this.impactBlur));
    if(r.xr.isPresenting){
      const auto=r.info.autoReset,updateEyes=r.xr.cameraAutoUpdate;
      const flags=xrDiagnostics.flags,hidden=[];
      const hide=mesh=>{if(mesh?.visible){hidden.push(mesh);mesh.visible=false;}};
      if(auto){r.info.reset();r.info.autoReset=false;}
      const before=r.info.render.calls;
      try{
        if(eyesReady&&!flags.has('autocam'))r.xr.cameraAutoUpdate=false;
        this.slipstream.update(amount,this.time,this.run?.actor.travelVelocity);
        if(this.slipstream.mesh.visible){
          const [left,right]=r.xr.getCamera().cameras,mesh=this.slipstream.mesh;
          if(left){
            mesh.position.copy(left.position);mesh.quaternion.copy(left.quaternion);
            if(right){mesh.position.lerp(right.position,.5);mesh.quaternion.slerp(right.quaternion,.5);}
          }
        }
        if(flags.has('noscreen'))hide(this.slipstream.mesh);
        if(flags.has('nofx')){
          for(const mesh of [this.slipstream.mesh,this.driveJets.flow,this.driveJets.igniters,this.driveJets.wash,
            this.ordnance.wakes.mesh,this.melee.surface.mesh,...this.effectBuckets.filter(b=>b!==this.chips&&b!==this.bits).map(b=>b.mesh)])hide(mesh);
          for(const sector of this.cockpitDamage.sectors)hide(sector.mesh);
        }
        if(flags.has('nohud')){
          for(const mesh of [this.workMarker.root,this.serviceMarkers.root,this.radioPanel.signal,...this.canvasPanels])
            if(mesh!==this.xrHud.menu.mesh&&mesh!==this.xrHud.guide.mesh)hide(mesh);
        }
        if(flags.has('terrain')){
          for(const obj of this.scene.children)if(obj!==this.fieldBatches.field&&obj!==this.rig&&!obj.isLight)hide(obj);
          for(const obj of this.rig.children)if(obj!==this.camera){
            if(obj===this.cabin&&(this.xrHud.menu.mesh.visible||this.xrHud.guide.mesh.visible)){
              for(const child of obj.children)if(child!==this.xrHud.menu.mesh&&child!==this.xrHud.guide.mesh)hide(child);
            }else hide(obj);
          }
        }
        drawToned(this,()=>renderStereoScene(r,this.scene,this.camera,this.canvasPanels));
      }finally{
        for(const mesh of hidden)mesh.visible=true;
        this.stereoCalls=r.info.render.calls-before;r.info.autoReset=auto;r.xr.cameraAutoUpdate=updateEyes;
      }
      return;
    }
    const b=this.governor.budget;
    cutUniforms.cutSteps.value=b.filmMode==='direct'?1:Math.max(1,b.filmSamples);
    if(this.stage.sounding&&b.filmMode!=='direct'){
      this.fieldBatches.field.userData.preWater?.(r,this.scene,this.camera,this.run?.actor,
        this.quality==='high'||this.scale>.94,b);
      const response=this.response;
      const lateral=response.heat>.06?response.side:this.assault.lateral;
      const dockSun=b.hbao?this.fieldBatches.field.userData.daylight:null;
      const fw=Math.round(r.domElement.width*b.scale),fh=Math.round(r.domElement.height*b.scale);
      const bloom=b.filmMode==='lite'?0:.19+response.heat*.042;
      if(!projectFilm(r,this.scene,this.camera,{width:fw,height:fh,samples:b.filmSamples,dockSun,rich:b.filmMode==='full',lamps:this.fieldBatches.field.userData.lampField,exposure:1.03,rush:amount,kickX:lateral,kickY:response.height,
        hit:this.lowMotion?0:response.red,streak:.4+response.heat*.16,vignette:.31,bloom,silhouette:this.entranceOutline(),
        waves:this.lowMotion?null:this.wrecks.reactors.waves(this.camera)}))drawToned(this,()=>r.render(this.scene,this.camera));
    }else if(this.stage.sounding){
      this.fieldBatches.field.userData.preWater?.(r,this.scene,this.camera,this.run?.actor,false,b);
      drawToned(this,()=>{
        if(b.scale<.98&&this.film.target.width<r.domElement.width)this.film.drawScaled(r,this.scene,this.camera,amount);
        else r.render(this.scene,this.camera);
      });
    }else if(this.stage.ravenLook||this.stage.setting?.nightFog!=null){
      if(amount>0)this.film.draw(r,this.scene,this.camera,this.optics,amount,true);
      else if(b.scale<.98&&this.film.target.width<r.domElement.width)this.film.drawScaled(r,this.scene,this.camera,0);
      else r.render(this.scene,this.camera);
    }else if((this.quality==='low'||b.filmMode==='direct')&&this.film.target.width<r.domElement.width)this.film.drawScaled(r,this.scene,this.camera,amount);
    else if(this.quality!=='low'||amount>0)this.film.draw(r,this.scene,this.camera,this.optics,amount,this.quality==='low');
    else r.render(this.scene,this.camera);
    this.combiner.drawFlat(r);
  }
  /** A kerb or a deck lip lifts the body within one step of the simulation. Draw the climb over the next tenth. */
  easeStep(r,b,dt){
    const climbed=b.y-(r.stoodAt??b.y)-Math.max(0,b.vy??0)*dt;r.stoodAt=b.y;
    if(climbed>.3&&climbed<2.6&&dt>0)r.behind=Math.min(2.6,(r.behind??0)+climbed);
    if(!r.behind)return;
    r.behind*=Math.exp(-15*dt);
    if(r.behind<.02)r.behind=0;
    r.root.position.y-=r.behind;
  }
  // A boss cut opens on an outline: the hull stays dark until its theme lands. Flat view only.
  entranceOutline(){
    const run=this.run,shade=this.lowMotion?null:run?.stage.mission?.entranceShade?.(run);
    if(!shade)return null;
    const c=this.camera,m=c.matrixWorldInverse.elements,{x,y,z}=shade.at;
    return {amount:shade.amount,range:Math.max(1,-(m[2]*x+m[6]*y+m[10]*z+m[14]))+shade.depth};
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
    const modeTag=displayModeLabel(this.displayMode());
    if(!this.flightSamples)return modeTag;
    const {flight,boost}=this.flightSamples;
    const value=(name,q)=>q.fps?name+' '+q.fps+' fps · '+q.draws+'콜':'';
    return [modeTag,value('최근 비행',flight),value('AB',boost)].filter(Boolean).join('    |    ');
  }
  clearAssault(){
    const hadBlur=this.assault.amount>0;this.assault.reset();this.assaultVisual=0;this.driveJets.clear();fires.clear();this.slipstream.mesh.visible=false;
    if(hadBlur&&!this.renderer.xr.isPresenting)this.drawBattle();
  }
  courseBearing(anchor){return cameraBearing(this.camera,anchor);}
  lockMarks(run,xr,chassis){
    const box=this.glass.layout,a=run.actor,{yaw,pitch}=run.view,lock=run.fireControl;
    const depth=Math.max(3,run.targetDistance||105),width=this.combiner.neutralWidth;
    const project=(x,y,z)=>{
      tmp.set(x,y,z);
      if(xr){
        this.sight.worldToLocal(tmp);
        const depthFromSeat=visorDepth-tmp.z*width;
        return depthFromSeat>0?{x:400+800*tmp.x*visorDepth/depthFromSeat,y:250-800*tmp.y*visorDepth/depthFromSeat}:null;
      }
      tmp.project(this.camera);
      return tmp.z<1&&tmp.z>-1?{x:400+tmp.x*box.width/2,y:250-tmp.y*box.height/2}:null;
    };
    const along=(yaw,pitch,side=0)=>project(a.x+depth*Math.sin(yaw)*Math.cos(pitch)+side*Math.cos(yaw),
      a.y+run.frame.sightHeight+depth*Math.sin(pitch),a.z-depth*Math.cos(yaw)*Math.cos(pitch)+side*Math.sin(yaw));
    const bore={x:400,y:250};
    const radius=(box.boreRadius-9)*box.sightScale;
    const ringRadius=(box.projected?9:Math.min(10,8/box.scale))*Math.min(1,box.sightScale);
    if(this.lockMarkRun!==run){this.lockMarkRun=run;this.lastLockMark=null;}
    const target=run.target;
    const t=xr&&chassis?.contact?.body===target?chassis.contact:target;
    const primary=t&&project(t.x,t.y+t.center,t.z);
    const extent=t&&project(t.x,t.y+t.center+target.radius,t.z);
    const minSide=box.projected?24:(box.touch?19:25)/box.scale;
    const side=clamp(extent&&primary?2.3*Math.hypot(extent.x-primary.x,extent.y-primary.y):0,minSide,minSide*1.55);
    const inside=primary&&primary.x>=box.left&&primary.x<=box.right&&primary.y>=box.top&&primary.y<=box.bottom;
    if(inside)this.lastLockMark={id:lock.id,primary,side};
    const retained=lock.phase==='lost'&&!inside&&this.lastLockMark?.id===lock.id?this.lastLockMark:null;
    let ring=null;
    if(lock.ring){
      const origin=along(yaw,pitch);
      const point=along(lock.ring.yaw,lock.ring.pitch);
      const dx=point&&origin?point.x-origin.x:Math.sin(wrap(lock.ring.yaw-yaw))*box.width;
      const dy=point&&origin?point.y-origin.y:-Math.sin(lock.ring.pitch-pitch)*box.height;
      const rim=lock.ring.displaced?radius+ringRadius+4:radius-ringRadius-6;
      const q=Math.min(1,Math.max(0,rim)/Math.max(.001,Math.hypot(dx,dy)));
      ring={x:bore.x+dx*q,y:bore.y+dy*q};
    }
    const onGlass=(u,lift=0)=>{
      const p=project(u.x,u.y+u.center+lift,u.z);
      return p&&p.x>=box.left&&p.x<=box.right&&p.y>=box.top&&p.y<=box.bottom?p:null;
    };
    // DISPLAY-SCALE: with no target held, the hostile nearest the bore beyond the capture range (display
    // 350 m) gets a faint bracket and its range, so an unlockable contact reads apart from a lockable one.
    // Glass only: the acquisition rules in engine/armament.mjs are untouched.
    let far=null;
    const capture=run.frame.captureRange;
    if(capture&&!target&&!run.arrival){
      const eye={x:a.x,y:a.y+(run.frame.sightHeight??a.center),z:a.z};
      let best=Infinity;
      for(const u of run.units){
        if(!targetable(u)||u.departing)continue;
        const d=distance(eye,{x:u.x,y:u.y+u.center,z:u.z});
        if(d<=capture||d>capture*3)continue;
        const p=onGlass(u);
        if(!p)continue;
        const off=Math.hypot(p.x-400,p.y-250);
        if(off>radius*2.6||off>=best||!run.visible(a,u))continue;
        const e=onGlass(u,u.radius);
        best=off;far={id:u.id,x:p.x,y:p.y,distance:d,side:clamp(e?2.3*Math.hypot(e.x-p.x,e.y-p.y):0,minSide,minSide*1.55)};
      }
    }
    // Multi-lock pods (API-8, API-12): every extra contact the pod is locking gets a small numbered mark.
    const locks=[];
    const pods=run.missileLocks,salvo=run.salvoMarks;
    // WEAPON-CLASS: while a guided salvo charges, every dealt target gets the yellow salvo mark and its round count.
    if(salvo){
      for(const mark of salvo){
        const u=run.units.find(b=>b.id===mark.id),p=u&&onGlass(u);
        if(p)locks.push({...mark,x:p.x,y:p.y,salvo:true,held:target?.id===mark.id});
      }
    }else if(pods&&target&&pods.primary===target.id){
      const order=new Map();
      for(const [slot,w] of run.frame.weapons.entries()){
        if(!(w.maxLocks>1))continue;
        for(const [id,time] of pods.slots[slot]??[]){
          const done=time>=w.lockTime-1e-6,known=order.get(id);
          if(known){known.done||=done;known.progress=Math.max(known.progress,time/w.lockTime);continue;}
          const u=run.units.find(b=>b.id===id);
          const p=u&&onGlass(u);
          if(p)order.set(id,{id,x:p.x,y:p.y,done,progress:Math.min(1,time/w.lockTime)});
        }
      }
      [...order.values()].forEach((mark,i)=>locks.push({...mark,n:i+2}));
    }
    const outOfRange=Boolean(capture&&target&&run.targetDistance>capture);
    let ricochetRange=false;
    if((run.stage?.sounding||run.stage?.ricochet)&&target&&!outOfRange){
      let maxEff=0;
      for(let s=0;s<2;s++){
        const w=run.frame.weapons[s];
        if(canRicochet(w))maxEff=Math.max(maxEff,w.effectiveRange);
      }
      ricochetRange=maxEff>0&&run.targetDistance>maxEff*1.08;
    }
    return {bore,radius,primary:retained?.primary??(inside?primary:null),side:retained?.side??side,ring,ringRadius,far,locks,
      outOfRange,ricochetRange};
  }
  // TURRET-VISUAL: emplacement rows (`run.emplacements`) and announced shots by source, once per frame.
  turretUnit(id){const u=this.run?.units.find(v=>v.id===id);return Boolean(u&&turretLook(u.spec,u.type));}
  turretFrame(run,environmental){
    this.turretRuns??=new WeakMap();
    if(!this.turretRuns.has(run))this.turretRuns.set(run,run.units.some(u=>turretLook(u.spec,u.type))||
      Object.entries(run.stage.enemies??{}).some(([type,spec])=>turretLook(spec,type)));
    if(!this.turretRuns.get(run))return null;
    const night=clamp(1.25-environmental*1.6,0,1);
    turretShade.rimStrength.value=.28+.85*night;turretShade.reflect.value=.62-.22*night;
    const states=this._turretStates??=new Map();
    const shots=this._turretShots??=new Map();
    states.clear();shots.clear();
    const emplacements=run.emplacements;
    if(emplacements)for(let i=0;i<emplacements.length;i++)states.set(emplacements[i].id,emplacements[i]);
    const announced=run.announcedShots;
    if(announced)for(let i=0;i<announced.length;i++){const shot=announced[i];if(shot.directionWarning&&shot.kind!=='boss')shots.set(shot.sourceId,shot);}
    return {states,shots,night,eye:this.eyeCenter};
  }
  prepareTurret(r,b,run,frame){
    const t=r.turret;
    if(t.unit!==b.id){
      t.unit=b.id;t.look=turretLook(b.spec,b.type)??t.look;t.scaled.scale.setScalar(t.look.scale??1);
    }
    r.turretState=frame.states.get(b.id)??null;
    r.turretDistance=frame.eye.distanceTo(tmp.set(b.x,b.y,b.z));
    // A turret hung in a shaft gets its wall bracket (chapter hint), also once it runs on the shared state.
    if(b.spec.turretMount)ensureTurretMount(r,b.spec.turretMount,b);
    if(r.turretState){r.turretShot=frame.shots.get(b.id)??null;return;}
    // Legacy turret hulls: awake inside their reach; a held aim with a wind-up blinks red like a telegraph.
    // Their base stays fixed.
    r.turretBaseYaw=b.spec.turretBaseYaw??0;
    const a=run.actor,range=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),reach=(b.spec.volley?.reach??b.spec.range??120)*1.15;
    r.turretAwake=run.status==='active'&&!run.combatComplete&&range<=reach;
    r.turretTarget={x:a.x,y:a.y+a.center,z:a.z};
    const aim=b.aim,windup=aim?.volley?.windup??0;
    r.turretShot=aim&&windup>=.5?{blink:aim.left<.3||Math.floor((windup-aim.left)*12)%2===0,grade:(aim.volley.damage??0)>=500?'heavy':'light',
      kind:aim.volley.ray?'laser':null,start:run.time-(windup-aim.left),remaining:aim.left,locked:aim.left<.3}:null;
  }
  drawTurretWreck(run,b,frame,dt,eyes){
    if(!turretLook(b.spec,b.type))return false;
    const r=this.actor(b.id,turretModelId(b.spec,b.type));
    if(!r.turret)return false;
    this.hullBounds.center.set(b.x,b.y+b.center,b.z);this.hullBounds.radius=b.radius+4;
    const seen=eyes.some((_,i)=>this.hullFrusta[i].intersectsSphere(this.hullBounds))&&
      (b.x-run.actor.x)**2+(b.z-run.actor.z)**2<(this.flightBudget?260:420)**2;
    if(!seen){if(r.root.parent){r.root.visible=r.shadow.visible=false;}return true;}
    if(!r.root.parent)this.group.add(r.root,r.shadow);
    r.root.visible=true;
    this.prepareTurret(r,b,run,frame);
    const state=r.turretState?{...r.turretState,destroyed:true}:{destroyed:true,baseYaw:b.yaw??0,yaw:b.yaw??0,pitch:0,coverOpen:1,awake:false,aiming:false};
    r.turretShot=null;
    const display=b.trainSocket&&this.fieldBatches.field.userData.highwayAttachment?.(b.trainSocket);
    poseTurretWreck(r,b,run.time,dt,state);
    if(display)r.root.position.set(display.x,display.y,display.z);
    const floor=terrainHeight(b,run.stage),radius=b.radius*2.5;
    r.shadow.visible=true;r.shadow.position.set(b.x,.095+floor,b.z);r.shadow.scale.set(radius*1.2,radius*.9,1);
    if(this.flightShadows.count<this.flightShadows.instanceMatrix.count){
      r.shadow.updateMatrix();this.flightShadows.setMatrixAt(this.flightShadows.count++,r.shadow.matrix);r.shadow.visible=false;
    }
    // Scorched: a dense smoke column for 8 s after the kill, then a thin one.
    const age=run.time-(this.turretWreckAt.get(b.id)??-60),every=age<8?.32:1.25;
    r.turretSmokeAt??=0;
    if(run.time>=r.turretSmokeAt&&!this.lowMotion){
      r.turretSmokeAt=run.time+every;
      const p={x:r.root.position.x+(Math.random()-.5)*.8,y:r.root.position.y+1.6,z:r.root.position.z+(Math.random()-.5)*.8};
      this.fx.push({kind:'smoke',p,v:{x:(Math.random()-.5)*.6,y:age<8?2.6:1.5,z:(Math.random()-.5)*.6},size:age<8?4.2:2.8,
        life:age<8?2.6:2.2,max:age<8?2.6:2.2,color:age<8?0x7a746c:0x8a8c8e});
    }
    // Embers in the scorched housing for the first 6 s.
    if(age<6){
      const glow=(1-age/6)*(this.lowMotion?.6:.55+.45*Math.sin(run.time*11+b.x));
      this.flares.add(r.root.position.x,r.root.position.y+1.25,r.root.position.z,1.3*glow+.2,1.3*glow+.2,1,
        tmpColor.setHex(0xff7a2e).multiplyScalar(.75*glow),this.facing);
    }
    return true;
  }
  courseHeading(){this.camera.getWorldDirection(tmp);return Math.atan2(tmp.x,-tmp.z);}
  project(a,height){
    tmp.set(a.x,a.y+height,a.z).project(this.camera);
    return {x:(tmp.x+1)*50,y:(1-tmp.y)*50,visible:tmp.z>-1&&tmp.z<1&&Math.abs(tmp.x)<.98&&Math.abs(tmp.y)<.94};
  }
}
