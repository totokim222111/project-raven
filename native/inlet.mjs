// The first and last sailing. Never move a tracked eye to match a film cut.
import * as T from 'three';
import {dockAir,fieldMap,Lenses} from './tide-surface.mjs';
import {skyChart,skyMood} from './cloudscape.mjs';
import {probeView} from './probe-sheet.mjs';
import {terminal,returnBoat,pier,bow,curb} from './tide-terminal.mjs';
import {KitPlacer} from './harbor-kit.mjs';
import {projectFilm} from '../render/desktop-film.mjs';
import {borrowPlace} from '../render/place-light.mjs';
import {drawPlain} from '../render/plain-tone.mjs';
import {lampChart} from '../render/lamp-chart.mjs';
import {cutUniforms} from '../render/cutaway.mjs';
import {renderStereoScene} from '../render/xr-resources.mjs';
import {makeRig} from '../render/rigs.mjs';
import {prepareFieldFrame} from '../render/field-frame.mjs';
import {loadFinishAtlas,combatMaterial,finishPlayerRig,updateCombatPaint} from '../render/semireal-finish.mjs';
import * as equipment from './models.mjs';
const clip=x=>Math.min(1,Math.max(0,x)),ease=x=>{x=clip(x);return x*x*(3-2*x);};
const {sin,cos}=Math;
const bells=[1.2,2.39,5.55];
export function pulse(t){
  let level=0;
  for(const at of bells){const d=t-at;if(d>=0)level=Math.max(level,Math.exp(-d*2.19)*ease(d*35));}
  return level;
}
const target=new T.Vector3();
// The machine stands enlarged beside the ferry.
const grown=2.41;
// What keeps lamplight off the water: the wharf itself and the two long quays (see tide-terminal.mjs).
const wharf=[{x:0,z:12,w:32.24,d:25,h:curb},{x:62,z:-32,w:41.7,d:143,h:3.26},{x:-62,z:-32,w:41.7,d:143,h:3.26}];
function look(c,x,y,z,tx,ty,tz,fov){
  c.position.set(x,y,z);c.lookAt(tx,ty,tz);c.fov=fov;c.updateProjectionMatrix();
}
export class Crossing {
  constructor(compact){
    this.compact=compact;
    this.space=new T.Scene();this.space.name='return line';
    this.space.background=new T.Color(0x28313c);
    this.camera=new T.PerspectiveCamera(36,1,.06,899);
    // The first picture of the game has the chapters' whole finish: marched clouds, wet steel, lamp pools, place light.
    const mood=skyMood(0);
    const env=this.air=dockAir(this.space,compact,{
      clouds:fieldMap(),cloudsReady:0,skyMood:new T.Vector4(...mood),sunSize:mood[4],
      harborView:fieldMap(),viewReady:0,lampChart:fieldMap(),lampGain:0,berthSpan:new T.Vector2(0,320),
      ...(compact?{}:{berthLight:fieldMap(),berthBlend:0}),
      skyLight:new T.Vector3(.203,.265,.362),waterLight:new T.Vector3(.66,.285,.118),
      air:new T.Vector3(.030,.035,.047),sunDir:new T.Vector3(-.105,.150,-.983).normalize(),fog:.0044,wet:.8,
      // The left floodlight of the wharf is the key light on the machine.
      spot:new T.Vector3(-9.5,16,10),spotGain:3.8
    });
    this.clouds=skyChart(0,compact);
    this.clouds.loaded.then(t=>{if(t&&!this.closed){env.uniforms.clouds.value=t;env.uniforms.cloudsReady.value=1;}});
    // Before sunrise: a dark sky over a burning horizon, the baked surroundings of chapter 29.
    this.probe=probeView(29,t=>{
      if(this.closed)return;
      env.uniforms.harborView.value=t;env.uniforms.viewReady.value=1;
    },new T.LoadingManager());
    this.kit=new KitPlacer(this.space,env,compact);
    env.fixedLights=[];
    terminal(this.space,env,compact,this.kit);pier(this.space,env,compact,this.kit);
    const lamps=new Lenses();lamps.collect(this.space,env);lamps.mesh(this.space,env);this.lamps=lamps.field();
    this.ship=returnBoat(this.space,env,compact,this.kit);
    this.space.add(new T.HemisphereLight(0x94b8da,0x58382d,.873));
    const key=new T.DirectionalLight(0xffd4ad,1.75);key.position.set(-4,8,-4);this.space.add(key);
    const lens=new Lenses();lens.add(0,0,0,0xff912a,1.7,.43);
    this.eye=lens.mesh(this.space,env);this.eye.visible=false;
  }
  async suit(frame,renderer=null){
    const wait=ms=>new Promise(done=>setTimeout(done,ms));
    const [atlas,,,,pools]=await Promise.all([loadFinishAtlas(),prepareFieldFrame(!this.compact),equipment.prepareWeapons(),this.kit.apply(),
      lampChart({lamps:this.lamps,solids:wharf,length:320,low:this.compact}),Promise.race([this.clouds.loaded,wait(4000)])]);
    if(this.closed){pools.dispose();return;}
    this.pools=pools;this.air.uniforms.lampChart.value=pools;this.air.uniforms.lampGain.value=1;
    // The deck sheets are large and the first chapter needs them anyway. They arrive behind the menu.
    if(renderer)this.space.userData.prepareEquipment?.(this.compact,renderer);
    const build={...frame,frameLevel:this.compact?'flight':'hangar'};
    build.attachWeapon=(socket,i)=>equipment.attachWeapon(build,socket,i);
    if(build.legModel)build.attachLegs=(hip,shin,s)=>equipment.attachLegs(build,hip,shin,s);
    if(build.treads)build.attachTracks=(root,livery)=>equipment.attachTracks(root,livery);
    const paint=this.paint=combatMaterial(atlas,{player:true});updateCombatPaint(paint,build);
    const rig=makeRig('commander',false,build);this.gear=new Map();
    finishPlayerRig(rig,build,paint,this.gear,atlas);
    this.rig=rig;
    rig.root.scale.setScalar(grown);this.space.add(rig.root);
  }
  close(){
    this.closed=true;this.kit?.dispose();this.air.clearMirror();
    this.clouds.release();this.probe.dispose();this.pools?.dispose();this.air.shadows?.dispose?.();
    if(this.rig){
      const r=this.rig;r.root.removeFromParent();r.airframe?.dispose();
      this.paint?.dispose();for(const m of this.gear?.values()??[])m.dispose();
    }
    const set=new Set();
    this.space.traverse(o=>{if(o.geometry&&!o.userData?.sharedKitGeom)set.add(o.geometry);if(o.material)set.add(o.material);if(o.material?.map?.isCanvasTexture)set.add(o.material.map);});
    for(const resource of set)resource.dispose();
  }
  receiver(screen,t,distance,level,open){
    screen.mesh.visible=true;
    const bucket=Math.floor(t*10);
    if(bucket===this.bucket)return;
    this.bucket=bucket;
    const {ctx:c,tex,canvas}=screen;
    c.save();c.scale(canvas.width/528,canvas.height/238);
    c.fillStyle='#091218';c.fillRect(0,0,528,238);
    c.fillStyle='#9caeb8';c.font='500 26px "Chakra Petch",sans-serif';c.textAlign='left';
    c.fillText('K – 17',22,39);
    c.textAlign='right';c.fillStyle='#eaf7ff';c.fillText(Math.round(distance)+' m',505,39);
    c.strokeStyle='#30434d';c.lineWidth=1;
    for(let i=0;i<26;i++)c.fillRect(i*19+24,56,1,i%5?4:9);
    for(let y=78;y<=180;y+=34){c.beginPath();c.moveTo(24,y);c.lineTo(504,y);c.stroke();}
    c.strokeStyle='#f5ac61';c.lineWidth=3;c.beginPath();
    for(let x=0;x<480;x++){
      const age=(t+5-x/63)%11;
      const a=1+Math.abs(4*sin(x*.54+t))+pulse(age)*52;
      c.lineTo(x+24,128+a*sin(x*.8-t*4));
    }
    c.stroke();c.textAlign='left';c.fillStyle='#b5cbd7';c.font='500 24px "Raven KR",sans-serif';
    c.fillText(open>.86?'승선판 전개':distance>17?'접안 중':'계류',22,218);
    c.fillStyle=level>.1?'#ff9e43':'#4d5d66';
    for(let i=0;i<8;i++)c.fillRect(319+i*24,199,18,19);
    c.restore();tex.needsUpdate=true;
  }
  direct(view,title,run,dt){
    const renderer=view.renderer,xr=renderer.xr.isPresenting;
    const reel=title.phase==='intro';
    const t=title.screenTest??(reel?title.age:(performance.now()-title.started)*.001),steady=title.motion.matches;
    const clock=steady?0:t;
    const signal=pulse(reel?t:(t+1.03)%11);
    const approach=reel?ease((t+.82)/7.95):1;
    const open=reel?ease((t-6.31)/4.38):.0;
    const ship=this.ship,shipZ=-4.39-bow-33.45*(1-approach);
    ship.root.position.set(-1.74*(1-approach),.079*sin(clock*1.28),shipZ);
    ship.pose(clock,open);
    const env=this.air;
    cutUniforms.cutOn.value=0;
    env.uniforms.lantern.value.set(0,6.34,shipZ+11.36);
    env.rain.userData.enabled=!steady;
    env.rain.visible=!steady;
    const rig=this.rig;
    if(rig){
      const shift=sin(.78*clock),wake=reel?ease((t-9.96)/1.74):.29;
      rig.root.visible=!xr;rig.root.position.set(4.02,curb-.11,4.42);
      rig.root.rotation.y=2.37;rig.body.rotation.y=-.215+.018*shift;
      rig.body.rotation.x=-.064+.009*shift;rig.body.position.y=rig.bindY+.016*shift;
      rig.head.rotation.y=-.217-.391*wake+.077*sin(.291*clock);
      rig.head.rotation.x=.294-.32*wake+.024*cos(.724*clock);
      for(const [i,arm] of rig.arms.entries()){
        arm.rotation.x=.12+.014*shift;arm.rotation.z=i?.105:-.136;
        rig.forearms[i].rotation.x=-.162+(i?.14:.0);
      }
      rig.airframe?.bindUpdate();
      this.eye.visible=!xr;
      this.eye.position.set(0,.141,-.491);rig.head.localToWorld(this.eye.position);
    }
    const cover=title.coverAt==null?0:ease((performance.now()-title.coverAt)/250);
    const opening=title.skipAt==null?1:1-ease((t-title.skipAt)/.38);
    const light=(1-cover)*(reel?Math.min(ease(t*1.64),1-ease((t-12.21)/.646),opening):1.);
    if(xr){
      env.clearMirror();
      view.sample(dt);
      const xrRain=this.compact?1:.15;
      env.setRainDensity(steady?0:xrRain*(view.xrGovernor?.budget.rainScale??1));
      view.configureField();view.follow(run,dt,null);
      view.rig.rotation.set(0,-view.seatAngle,0);
      view.rig.position.set(0,5.21,9.55).sub(target.copy(view.cabin.position).applyQuaternion(view.rig.quaternion));
      this.space.add(view.rig);
      try{
        this.receiver(view.xrHud,clock,9.55-shipZ-bow,signal,open);
        title.attachXR(view);title.paintXR();
        for(const mesh of title.group.children)mesh.material.opacity=1-cover;
        view.rig.updateWorldMatrix(true,true);
        env.tick(clock,signal,view.rig.position);
        renderStereoScene(renderer,this.space,view.camera);
      }finally{view.scene.add(view.rig);}
    }else{
      view.sample(dt);
      const b=view.governor?.budget;
      const cam=this.camera;
      cam.aspect=renderer.domElement.width/Math.max(1,renderer.domElement.height);
      const sway=sin(clock*.115),wide=Math.min(1.57,Math.max(.88,1.64/cam.aspect));
      if(!reel||steady){
        look(cam,-.32+.48*sway,8.87+.18*sin(clock*.135),12.52+.29*cos(clock*.101),1.69,9.97,4.1,34.29*wide);
      }else if(t<3.42){
        look(cam,-24.61+t*.59,1.13+t*.17,10.91,2,8.86,-43.18,34*wide);
      }else if(t<6.43){
        const a=t-3.42;look(cam,9.65-a*1.24,9.23-a*.412,shipZ+22.58,0,6.27,shipZ+11.12,24*wide);
      }else if(t<10.46){
        const a=t-6.43;look(cam,-1.23+a*.175,3.22+a*.105,4.21-a*.542,0,4.45,-9.76,35.6*wide);
      }else{
        const a=t-10.46;look(cam,-.45+.49*a,9.57+.143*a,8.147-.41*a,3.48,11.09,4.32,34*wide);
      }
      env.setRainDensity(steady?0:(b?.rainScale??1));
      env.tick(clock,signal,cam.position);
      const shut=borrowPlace(env.uniforms,cam,.35);
      try{
      if(rig)env.shadows?.update(renderer,this.space,{x:rig.root.position.x,y:rig.root.position.y,z:rig.root.position.z,center:5.1,reach:grown},
        (b?.shadowMode??1)>0,b?.shadowMode||1);
      if(this.compact||b?.filmMode==='direct'){
        env.clearMirror();
        drawPlain(renderer,env.uniforms.air.value,()=>{
          if(b&&b.scale<.98&&view.film?.target?.width<renderer.domElement.width)view.film.drawScaled(renderer,this.space,cam,0);
          else renderer.render(this.space,cam);
        });
      }else{
        const portrait=!reel||t>=10.46;
        const reflectMode=b?.reflectMode??1,reflectScale=b?.reflectScale??.45;
        if(!portrait&&!steady&&reflectMode>0)env.reflect(renderer,this.space,cam,0,reflectScale,reflectMode);
        else if(reflectMode===0)env.clearMirror();
        const scale=b?.scale??1;
        const fw=Math.round(renderer.domElement.width*scale),fh=Math.round(renderer.domElement.height*scale);
        const aperture=b?.bokeh===false?0:(portrait?6.3:3.92);
        const bloom=b?.filmMode==='lite'?0:.221;
        if(!projectFilm(renderer,this.space,cam,{width:fw,height:fh,samples:b?.filmSamples??4,
          dockSun:b?.hbao===false||!env.shadows?null:env.uniforms,lamps:this.lamps,rich:(b?.filmMode??'full')==='full',
          exposure:1.03,bloom,streak:1.14,vignette:.62,shutter:light,
          focus:!reel?8.85:t<3.42?51:t<6.43?14:t<10.46?12:5.11,aperture}))
          drawPlain(renderer,env.uniforms.air.value,()=>renderer.render(this.space,cam));
      }
      }finally{shut();}
    }
    title.root.dataset.background='true';title.root.dataset.inlet='true';
  }
}
