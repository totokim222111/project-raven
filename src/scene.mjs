import * as T from 'three';
import {MeleeTrails} from 'gulf/render/melee-trails.mjs';
import {ClosePassView} from 'gulf/render/xr-close-tracking.mjs';
import {AssaultExposure} from 'gulf/render/assault-blur.mjs';
import {Slipstream} from 'gulf/render/slipstream.mjs';
import {cockpit} from 'gulf/render/rigs.mjs';
import {prepareCockpitArt} from 'gulf/render/cockpit-housing.mjs';
import {makeField,makeBay} from './yard.mjs';
import {Mechanism} from './mech.mjs';
import {Glass} from './glass.mjs';
import {Fleet} from './fleet.mjs';
import {terrainHeight} from './field.mjs';
import {registrationCard} from './opening.mjs';
const temp=new T.Object3D(),vec=new T.Vector3(),vec2=new T.Vector3(),up=new T.Vector3(0,1,0);
function additive(c){return new T.MeshBasicMaterial({color:c,transparent:true,opacity:.78,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,side:T.DoubleSide});}
class Effects{
 constructor(parent){
   this.events=[];this.age=0;
   this.streak=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,5),additive(0xffffff),400);
   this.halo=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),additive(0xffffff),240);
   this.rings=new T.InstancedMesh(new T.TorusGeometry(1,.008,4,52),additive(0xffffff),18);this.rings.material.opacity=.46;this.rings.material.side=T.FrontSide;
   this.trails=new MeleeTrails(parent);
   for(const m of [this.streak,this.halo,this.rings]){m.count=0;m.frustumCulled=false;parent.add(m);}
   const instance=(mesh,x,y,z,sx,sy,sz,color,rotation)=>{
     temp.position.set(x,y,z);temp.rotation.set(0,0,0);if(rotation?.isQuaternion)temp.quaternion.copy(rotation);
     temp.scale.set(sx,sy,sz);this.put(mesh,color);
   };
   const lines={line:(a,b,width,color,mode,strength=1)=>{
     vec.subVectors(b,a);const length=vec.length();if(length<.001)return;
     temp.position.addVectors(a,b).multiplyScalar(.5);temp.quaternion.setFromUnitVectors(up,vec.multiplyScalar(1/length));
     temp.scale.set(width,length,width);this.put(this.streak,color,strength);
   }};
   this.trailView={streaks:lines,beams:lines,rings:{add:(...v)=>instance(this.rings,...v)},flares:{add:(...v)=>instance(this.halo,...v)}};
 }
 put(mesh,color,intensity=1){
   if(mesh.count>=mesh.instanceMatrix.count)return;
   temp.updateMatrix();mesh.setMatrixAt(mesh.count,temp.matrix);mesh.setColorAt(mesh.count++,vecColor.set(color).multiplyScalar(intensity));
 }
 on(e,run){
   const p=e.pos||run.p;
   if(e.type==='hit'&&e.melee)this.trails.contact(e,run.core.stage);
   if(['hit','projectileImpact','blast','beam','kill','slam','scan','tell','guard','phase2','enemyDash'].includes(e.type))
     this.events.push({type:e.type,x:p.x,y:p.y,z:p.z,end:e.end,radius:e.radius,t:0,
       life:e.type==='kill'?.83:e.type==='tell'?.92:e.type==='beam'?.14:e.type==='hit'?.20:.42,boss:e.kind==='boss'||e.boss});
 }
 draw(run,dt,view){
   const {streak,halo,rings}=this;for(const m of [streak,halo,rings])m.count=0;
   const put=(mesh,color,intensity=1)=>this.put(mesh,color,intensity);
   for(const r of run.rings){
     temp.position.set(r.x,r.y,r.z);temp.rotation.set(-Math.PI/2,0,0);temp.scale.set(r.radius,r.radius,2.5);put(rings,0xff724d);
   }
   for(const s of run.shots){
     temp.position.set(s.x,s.y,s.z);
     const player=s.owner==='player',kind=s.weapon?.part?.kind??s.style,beam=kind==='redbeam',heavy=kind==='heavyOrb',
       big=heavy||['blast','missile','vertical','barrage'].includes(kind);
     temp.quaternion.setFromUnitVectors(up,vec.set(s.vx,s.vy,s.vz).normalize());
     const radius=heavy?1.6:beam?.62:big?.62:.27;
     temp.scale.set(radius,beam?15:heavy?4.5:big?5.8:3.5,radius);
     const color=player?(kind==='vertical'?0xcc8eff:0x8cf8ff):heavy?0xff5546:beam?0xff4b55:
       kind==='spiral'?0xd69aff:kind==='barrage'?0xffbf66:0xff9275;
     put(streak,color);temp.scale.setScalar(heavy?2.5:big||beam?1.18:.56);put(halo,color);
   }
   const tv=this.trailView;tv.run=run.core;tv.renderer=view.renderer;tv.rig=view.rig;tv.seated=view.flatFirst||view.renderer.xr.isPresenting;
   tv.facing=view.camera.quaternion;this.trails.update(tv,dt,tv.seated,tv.seated);
   for(const e of this.events){e.t+=dt;const k=Math.min(1,e.t/e.life);temp.rotation.set(0,0,0);temp.position.set(e.x,e.y,e.z);
     if(e.type==='beam'){
       const end=e.end;vec.set(end.x-e.x,end.y-e.y,end.z-e.z);const len=vec.length();
       if(len>.01){temp.position.addScaledVector(vec,.5);temp.quaternion.setFromUnitVectors(up,vec.multiplyScalar(1/len));temp.scale.set(.55*(1-k),len,.55*(1-k));put(streak,0xc4fdff);}
     }else if(e.type==='blast'){
       temp.scale.setScalar((e.radius||13)*(.18+.82*k));put(halo,0xffab66,1-k);
     }else if(e.type==='scan'||e.type==='tell'||e.type==='guard'){temp.rotation.x=-Math.PI/2;const rr=e.type==='scan'?5+k*78:4+k*16;temp.scale.setScalar(rr);put(rings,e.type==='tell'?0xff6b47:0x87ded6,e.type==='scan'?.70*(1-k)**1.3:1-k*.58);}
     else{
       const n=e.type==='kill'?9:e.type==='slam'?6:3,extent=e.boss?34:e.type==='kill'?13:3.8;
       for(let j=0;j<n;j++){const a=j*2.399;temp.position.set(e.x+Math.cos(a)*k*extent,e.y+Math.sin((j+1)*1.5)*k*extent+5*k,e.z+Math.sin(a)*k*extent);
         temp.scale.setScalar(Math.max(.01,(1-k)*(e.boss?9:e.type==='kill'?3.3:1.5)));put(halo,j%3?0xffa761:0xffe6b7);}
     }}
   this.events=this.events.filter(e=>e.t<e.life);
   for(const m of [streak,halo,rings]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 }
}
const vecColor=new T.Color();
export class RavenScene{
 constructor(host,overlay){
   this.host=host;this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance',stencil:false});
   this.renderer.setPixelRatio(Math.min(1.6,devicePixelRatio||1));this.renderer.outputColorSpace=T.SRGBColorSpace;
   this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.18;this.renderer.xr.enabled=true;
   this.renderer.xr.setReferenceSpaceType('local-floor');this.renderer.xr.setFramebufferScaleFactor(.80);host.append(this.renderer.domElement);
   this.scene=new T.Scene();this.scene.background=new T.Color(0x647582);this.scene.fog=new T.FogExp2(0x75848a,.0015);
   this.camera=new T.PerspectiveCamera(65,1,.09,3300);this.rig=new T.Group();this.rig.add(this.camera);this.scene.add(this.rig);
   this.headYaw=0;this.closePass=new ClosePassView();this.recalibrate=false;this.seat=new T.Group();this.rig.add(this.seat);this.cabin=cockpit();this.seat.add(this.cabin);this.cabin.visible=false;prepareCockpitArt().catch(()=>{});
   this.glass=new Glass(overlay,this.seat,this.cabin);
   this.shade=new T.Mesh(new T.SphereGeometry(.55,12,6),new T.MeshBasicMaterial({color:0x050a0c,side:T.BackSide,depthTest:false,depthWrite:false,transparent:true,toneMapped:false}));
   this.shade.renderOrder=1000;this.shade.frustumCulled=false;this.shade.visible=false;this.scene.add(this.shade);this.fading=0;
   new T.TextureLoader().load('./assets/basin-light.webp',t=>{t.mapping=T.EquirectangularReflectionMapping;t.colorSpace=T.SRGBColorSpace;this.scene.environment=t;this.scene.environmentIntensity=.67;});
   this.scene.add(new T.HemisphereLight(0xd3e5ef,0x827860,1.78));const sun=new T.DirectionalLight(0xffdfb0,2.25);sun.position.set(-80,115,88);this.scene.add(sun);
   const rim=new T.DirectionalLight(0x91bbcd,1.06);rim.position.set(55,39,-68);this.scene.add(rim);
   const skyTex=new T.TextureLoader().load('./assets/canal-dawn.webp');skyTex.colorSpace=T.SRGBColorSpace;
   this.sky=new T.Mesh(new T.SphereGeometry(2450,56,18),new T.MeshBasicMaterial({map:skyTex,side:T.BackSide,fog:false,depthWrite:false,toneMapped:false}));this.sky.renderOrder=-10;this.scene.add(this.sky);
   this.titleCard=registrationCard();this.scene.add(this.titleCard);
   this.field=makeField();this.bay=makeBay();this.scene.add(this.field.root,this.bay);
   this.enemyGroup=new T.Group();this.field.root.add(this.enemyGroup);this.fleet=null;this.fx=new Effects(this.field.root);
   this.exposure=new AssaultExposure();this.slipstream=new Slipstream(this.field.root);
   this.goal=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({wireframe:true,color:0x98ece1,toneMapped:false}));
   this.field.root.add(this.goal);
   this.mode='title';this.headBase=null;this.flatFirst=false;this.model=null;this.open=0;this.viewAngle=2.78;this.bayRadius=15;this.bayElevation=.16;this.region=[0,1.65,5.7];this.xrReady=false;
   const canvas=this.renderer.domElement,pointers=new Map();let pinch=0;
   const inspecting=()=>this.mode==='hangar'&&!this.renderer.xr.isPresenting;
   canvas.addEventListener('pointerdown',e=>{if(!inspecting())return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);pinch=0;});
   canvas.addEventListener('pointermove',e=>{
     if(!inspecting()||!pointers.has(e.pointerId))return;const old=pointers.get(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);
     if(pointers.size===2){const [a,b]=pointers.values(),d=Math.hypot(a[0]-b[0],a[1]-b[1]);
       if(pinch>5)this.bayRadius=T.MathUtils.clamp(this.bayRadius*pinch/Math.max(4,d),9.6,20);pinch=d;}
     else{this.viewAngle-=(e.clientX-old[0])*.008;this.bayElevation=T.MathUtils.clamp(this.bayElevation+(e.clientY-old[1])*.004,-.08,.67);}
   });
   const release=e=>{pointers.delete(e.pointerId);pinch=0;};canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
   canvas.addEventListener('wheel',e=>{if(!inspecting())return;e.preventDefault();this.bayRadius=T.MathUtils.clamp(this.bayRadius*Math.exp(e.deltaY*.001),9.6,20);},{passive:false});
   this.scene.add(this.rig);this.resize();this.onResize=()=>this.resize();window.addEventListener('resize',this.onResize);
   this.renderer.xr.addEventListener('sessionstart',()=>{this.headBase=null;this.headYaw=0;this.recalibrate=true;this.renderer.xr.setFoveation?.(.78);this.xrReady=false;});
   this.renderer.xr.addEventListener('sessionend',()=>{this.headBase=null;this.headYaw=0;this.seat.quaternion.identity();this.rig.rotation.set(0,0,0);this.rig.position.set(0,0,0);this.camera.position.set(0,0,0);this.seat.position.set(0,0,0);this.resize();});
 }
 async init(profile){[this.model,this.fleet]=await Promise.all([Mechanism.create(profile),Fleet.load(this.enemyGroup)]);this.scene.add(this.model.root);}
 resize(){if(this.renderer.xr.isPresenting)return;const w=this.host.clientWidth||innerWidth,h=this.host.clientHeight||innerHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
 transition(){this.fading=performance.now()+280;const el=document.getElementById('shutter');if(!this.renderer.xr.isPresenting)el.animate([{opacity:.88},{opacity:0}],{duration:280,easing:'ease-out'});}
 setMode(mode){
   this.mode=mode;const battle=['flight','pause','result','failure'].includes(mode);
   this.field.root.visible=battle;this.bay.visible=mode==='hangar';this.glass.mesh.visible=false;
   this.titleCard.visible=mode==='title';this.sky.material.color.set(mode==='title'?0x39434b:mode==='boot'?0x24292c:0xffffff);
   if(!battle&&this.model){this.model.reset();this.model.root.visible=true;}
   if(mode==='flight')this.open=0;this.scene.fog.color.set(0x75848a);
   if(!battle)this.region=[4.4,1.65,8.8];
   this.snap=true;this.fx.events.length=0;this.fx.trails.reset();this.closePass.clear();this.exposure.reset();this.slipstream.mesh.visible=false;
 }
 draw(run,dt,frame,now){
   const xr=this.renderer.xr.isPresenting,battle=this.field.root.visible;
   if(xr&&!this.headBase&&frame){const pose=frame.getViewerPose(this.renderer.xr.getReferenceSpace());
     if(pose){const p=pose.transform.position;this.headBase=new T.Vector3(p.x,p.y,p.z);this.seat.position.copy(this.headBase);
       if(this.recalibrate){const o=pose.transform.orientation,q=new T.Quaternion(o.x,o.y,o.z,o.w);
         this.headYaw=new T.Euler().setFromQuaternion(q,'YXZ').y;this.seat.quaternion.setFromAxisAngle(up,this.headYaw);this.recalibrate=false;}this.xrReady=true;}}
   if(battle&&run){
     this.slipstream.update(this.exposure.update(run.core,dt,this.mode==='flight'),run.time,run.core.actor.travelVelocity);
     this.field.updateVisibility(run.p.z);this.fleet?.draw(run);this.fx.draw(run,dt,this);this.model?.animate(run,now);
     if(this.model)this.model.root.visible=!xr&&!this.flatFirst;
     const p=run.p,goal=run.marker;this.goal.position.set(goal.x,goal.y+1.3,goal.z);this.goal.rotation.y=now*.85;this.goal.scale.setScalar(run.phase==='scan'?3.3:5);this.goal.visible=run.status==='active';
     if(run.status==='won'){this.open=Math.min(1,this.open+dt*.32);this.scene.fog.color.set(0x75848a).lerp(vecColor.set(0xc69b82),this.open*.64);this.sky.material.color.setRGB(1,1-this.open*.10,1-this.open*.18);}
     this.field.gates.forEach((door,i)=>door.position.x=(i?1:-1)*(32+61*this.open));
     if(xr){
       const seat=this.closePass.sample(run.core,p.yaw,p.pitch,dt,true);
       this.rig.rotation.set(seat.pitch,-seat.yaw-this.headYaw,0,'YXZ');
       vec.copy(this.headBase||up).applyQuaternion(this.rig.quaternion);
       this.rig.position.set(p.x-vec.x,p.y+1-vec.y,p.z-vec.z);
     }else{
       this.rig.position.set(0,0,0);this.rig.rotation.set(0,0,0);
       const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
       if(this.flatFirst){this.camera.position.set(p.x,p.y+1,p.z);this.camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');}
       else{const cp=Math.cos(p.pitch),sp=Math.sin(p.pitch),arm=19*cp+5.8*sp;
         vec.set(p.x-sin*arm+cos*3.9,p.y+5.8*cp-19*sp,p.z+cos*arm+sin*3.9);
         vec.y=Math.max(vec.y,terrainHeight(vec.x,vec.z)+2.4);this.camera.position.lerp(vec,this.snap?1:1-Math.exp(-dt*18));
         const eye={x:p.x,y:p.y+1,z:p.z},range=435;
         const end={x:p.x+sin*cp*range,y:eye.y+sp*range,z:p.z-cos*cp*range};
         const mark=run.core.trace(eye,end,run.units,0).pos;vec2.set(mark.x,mark.y,mark.z);
         this.camera.lookAt(vec2);}
     }
   }else{
     if(this.model)this.model.root.visible=this.mode==='hangar';
     this.titleCard.position.set(this.region[0]-1.22,2.03,this.region[2]-2.6);this.titleCard.rotation.set(.055,now*.47,-.06);
     if(xr){this.rig.rotation.set(0,-this.headYaw,0);vec.copy(this.headBase||up).applyQuaternion(this.rig.quaternion);this.rig.position.set(this.region[0]-vec.x,this.region[1]-vec.y,this.region[2]-vec.z);}
     else{const a=this.viewAngle+Math.sin(now*.06)*.035;this.rig.rotation.set(0,0,0);this.rig.position.set(0,0,0);
       const r=this.bayRadius,h=this.bayElevation;this.camera.position.set(Math.sin(a)*r*Math.cos(h),4.4+r*Math.sin(h),Math.cos(a)*r*Math.cos(h));const offset=this.mode==='hangar'?-2.35:0;this.camera.lookAt(offset*Math.cos(a),4.5,-offset*Math.sin(a));}
   }
   this.snap=false;this.cabin.visible=battle&&(xr||this.flatFirst)&&this.mode==='flight'||xr&&this.mode==='boot';
   if(!xr&&this.flatFirst&&battle){this.seat.position.copy(this.camera.position);this.seat.quaternion.copy(this.camera.quaternion);}
   else if(!xr){this.seat.position.set(0,0,0);this.seat.quaternion.identity();}
   this.sky.position.copy(xr?this.rig.position:this.camera.position);
   this.shade.visible=xr&&performance.now()<this.fading;
   if(this.shade.visible){this.shade.position.copy(this.headBase||up);this.rig.localToWorld(this.shade.position);this.shade.material.opacity=Math.max(0,(this.fading-performance.now())/280)*.92;}
 }
 present(){this.renderer.render(this.scene,this.camera);}
}
