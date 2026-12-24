import * as T from 'three';
import {fitBerth} from './berth.mjs';
import {cockpit} from '../render/cockpit-interior.mjs';
import {prepareCockpitArt} from '../render/cockpit-housing.mjs';
import {CockpitInstruments} from '../render/cockpit-instruments.mjs';
import {opticalInscription} from '../render/optical-combiner.mjs';
import {buildLaunchSky} from './launch-sky.mjs';

const steel=0x576673,wall=0x34414b,dark=0x172028,amber=0xffb36b,frame=0x2b3740,lamp=0xd0e5ee;
const sheetVertex='varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const instanceVertex='varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}';
function additive(vertexShader,fragmentShader,uniforms){
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,toneMapped:false,side:T.DoubleSide,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  material.forceSinglePass=true;
  return material;
}
export function buildRunway(stage,room,batch,box,panorama){
  const threshold=-17.8;
  batch(stage,room,'raven-launch-rail',b=>{
    box(b,0,-.161,-15.65,27.8,.274,4.35,dark);
    box(b,0,6.83,-15.65,27.8,.26,4.35,dark);
    for(const x of [-.88,.88]){
      box(b,x,.035,-12.64,.24,.07,10.48,dark);
      box(b,x,.065,-12.64,.094,.06,10.48,steel);
      for(let i=0;i<14;i++)box(b,x*1.28,.022,-7.83-i*.68,.14,.033,.29,amber,.85);
    }
    for(let i=0;i<14;i++)box(b,0,.019,-8.1-i*.66,2.17,.033,.12,steel,.22);
    for(const sign of [-1,1]){
      box(b,sign*8.74,3.07,threshold,8.98,6.2,.64,dark);
      box(b,sign*4.13,2.79,threshold+.39,.47,5.58,.51,steel);
      for(let i=0;i<8;i++)box(b,sign*4.13,.42+i*.64,threshold+.66,.27,.22,.039,amber,.63);
      // Frames, sunk plates, a pipe run and lamps give the nine metre bulkhead its size.
      const face=threshold+.32,mid=sign*8.86;
      for(const [y,h] of [[.20,.40],[2.42,.17],[5.93,.36]])box(b,mid,y,face+.13,8.7,h,.26,frame);
      for(let i=0;i<4;i++){
        const x=sign*(5.44+i*2.46);
        box(b,x,3.06,face+.12,.36,5.4,.24,frame);
        box(b,x,3.06,face+.26,.13,5.4,.05,steel);
        for(const y of [.74,3.1,5.3])box(b,x,y,face+.27,.50,.15,.07,dark);
        if(i%2===0)for(const s of [-1,1])box(b,x+s*.25,4.52,face+.18,.055,1.05,.10,lamp,.93);
        else box(b,x,1.74,face+.29,.16,.34,.05,amber,.72);
      }
      for(let i=0;i<3;i++){
        const x=sign*(6.67+i*2.46);
        b.part('plate',x,1.40,face+.045,1.78,1.62,.09,i===1?wall:frame);
        b.part('plate',x,4.10,face+.045,1.78,2.86,.09,i===1?frame:wall);
        for(let k=0;k<4;k++)box(b,x,3.32+k*.17,face+.10,1.10,.06,.05,dark);
      }
      for(let k=0;k<3;k++)b.part('round',mid,.62+k*.17,face+.35,.09+k*.012,8.6,.09+k*.012,k===1?steel:dark,0,0,Math.PI/2);
      for(let i=0;i<5;i++)box(b,sign*(5.0+i*1.93),.79,face+.36,.09,.56,.22,frame);
    }
    box(b,0,5.59,threshold+.08,9.0,.82,1.2,steel);
    box(b,0,6.62,threshold,27.5,1.44,.65,wall);
    box(b,0,.075,threshold+.23,8.14,.12,.42,steel,.47);
  });
  const doors=[-1,1].map(side=>{
    const door=batch(stage,room,'raven-launch-door',b=>{
      box(b,0,2.59,0,4.01,5.18,.39,wall);
      for(let i=0;i<6;i++){
        box(b,0,.42+i*.85,.18,3.90,.76,.16,i%2?wall:steel);
        box(b,side*1.77,.42+i*.85,.27,.12,.74,.025,amber,.65);
      }
      box(b,0,2.55,.27,2.65,.14,.043,dark);
    });
    door.position.set(side*2,0,threshold);return door;
  });
  const locks=[-1,1].map(side=>batch(stage,room,'raven-rail-lock',b=>{
    box(b,0,.11,0,.66,.22,.74,steel);
    box(b,0,.30,-.13,.38,.18,.45,wall);
    box(b,0,.40,-.13,.27,.027,.36,amber,.9);
  }));
  const warning=batch(stage,room,'raven-launch-warning',b=>{
    box(b,-3.75,4.96,threshold+.69,.28,.24,.31,0xe03124,1);
    box(b,3.75,4.96,threshold+.69,.28,.24,.31,0xe03124,1);
    box(b,-2.49,3.98,-7.16,.22,.24,.33,0xff3121,1);
    box(b,2.49,3.98,-7.16,.22,.24,.33,0xff3121,1);
    box(b,0,7.16,threshold+.852,8.22,.27,.07,0x2f191f);
    for(let i=-8;i<=8;i++)b.part('box',i*.46,7.16,threshold+.906,.13,.19,.052,0xff4732,0,0,-.45,.95);
  });
  const rotor=new T.InstancedMesh(new T.BoxGeometry(.27,.086,.088),
    new T.MeshBasicMaterial({color:0xff4f37,toneMapped:false}),4);
  rotor.name='raven-launch-beacons';rotor.frustumCulled=false;stage.add(rotor);
  const beaconPoints=[[-3.75,5.06,threshold+.69],[3.75,5.06,threshold+.69],[-2.49,4.11,-7.16],[2.49,4.11,-7.16]];
  const spinner=new T.Object3D();
  const alert={value:0};
  const beams=new T.InstancedMesh(new T.PlaneGeometry(5.6,2.32).translate(2.74,0,0),additive(instanceVertex,`
    varying vec2 v;uniform float alert;
    void main(){
      float spread=mix(.028,.49,v.x),edge=1.-smoothstep(0.,spread,abs(v.y-.5));
      float beam=edge*edge*pow(1.-v.x,1.36)+.28*exp(-abs(v.y-.5)*18.-v.x*15.);
      gl_FragColor=vec4(1.,.09,.047,beam*(.29+.43*alert));
    }`,{alert}),beaconPoints.length);
  beams.name='raven-launch-rotating-cones';beams.frustumCulled=false;stage.add(beams);
  const wash=new T.InstancedMesh(new T.PlaneGeometry(5.4,4.8).rotateX(-Math.PI/2),additive(instanceVertex,`
    varying vec2 v;uniform float alert;
    void main(){
      float fade=1.-smoothstep(.03,.5,length(v-.5));
      gl_FragColor=vec4(1.,.067,.023,fade*fade*(.22+.43*alert));
    }`,{alert}),beaconPoints.length);
  wash.name='raven-launch-floor-reflections';
  beaconPoints.forEach(([x,,z],i)=>{
    spinner.position.set(x*.87,.081,z+1.11);spinner.updateMatrix();wash.setMatrixAt(i,spinner.matrix);
  });
  stage.add(wash);
  // SORTIE-SKY-SHOP: the 3D sky replaces the panorama picture that stood at z -56 (`panorama` is no longer used).
  const sky=buildLaunchSky(stage,threshold);
  const exterior=batch(stage,room,'raven-launch-apron',b=>{
    box(b,0,-.16,-33,30,.32,31,0x4c5c65);
    box(b,0,-.15,-48,62,.30,8,0x637078);
    for(const side of [-1,1]){
      box(b,side*1.2,.018,-30,.12,.04,24,0xc2d7d5);
      box(b,side*3.45,.025,-28,.075,.035,21,amber,.39);
      box(b,side*8,.45,-32,2.9,.88,22,0x69757a);
      for(let i=0;i<5;i++){
        const z=-23-i*4.7;
        box(b,side*5.7,.35,z,.24,.7,.26,steel);
        box(b,side*5.7,.7,z,.30,.10,.30,amber,.9);
        box(b,side*(10+i*1.1),1.4+i*.22,z-13,4.3,2.8+i*.44,3.6,i%2?0x75878e:0x526670);
      }
    }
  });
  const spill=new T.Mesh(new T.PlaneGeometry(6.6,4.4),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{open:{value:0}},
    vertexShader:sheetVertex,
    fragmentShader:'uniform float open; varying vec2 v;void main(){float x=1.-smoothstep(open*.24,open*.51+.001,abs(v.x-.5)); gl_FragColor=vec4(.82,.89,1.,v.y*v.y*x*open*.62);}'
  }));
  spill.name='raven-launch-door-spill';spill.rotation.x=-Math.PI/2;spill.position.set(0,.12,threshold+2.2);stage.add(spill);
  const fade=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{amount:{value:0},vignette:{value:0}},
    vertexShader:'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(v,0.,1.);}',
    fragmentShader:'varying vec2 v;uniform float amount,vignette;void main(){gl_FragColor=vec4(.021,.036,.043,max(amount,smoothstep(.48,1.15,length(v))*vignette));}'
  }));
  fade.name='raven-launch-dim';fade.frustumCulled=false;fade.renderOrder=950;stage.add(fade);
  const runway={berthLit:room.uniforms?.berthLit,doors,locks,warning,spill,exterior,sky,rotor,beams,wash,alert,beaconPoints,spinner,fade,eye:new T.Vector3()};
  if(typeof document!=='undefined')runway.detail=fitBerth(stage,runway,room);
  return runway;
}

export function paintRunway(r,hull,active,stamp){
  const p=active?.pose;
  for(const [i,door] of r.doors.entries())door.position.x=(i?1:-1)*(2+4.10*(p?.door??0));
  for(const [i,lock] of r.locks.entries())lock.position.set((i?1:-1)*(1.02+.73*(p?.release??0)),0,-7.42);
  r.warning.visible=r.rotor.visible=!!p?.lamp&&p.orbit==null;
  r.alert.value=p?.lamp??0;
  r.exterior.visible=!!p?.door;
  // The turntable shot stays in the hall, so its windows keep their view.
  if(r.backdrop)r.backdrop.visible=!p?.seated||p.orbit!=null;
  for(const part of r.farHall??[])part.visible=!p?.seated||p.orbit!=null;
  // The sky is drawn from the seat cut on (hidden by the closed door and the walls until the door opens), so its
  // programs are compiled in the closed cockpit, not on the frame the door first shows it.
  if(active&&r.skyFor!==active){r.skyFor=active;r.skyPrimed=false;r.sky.setStage(active.briefing?.look);r.worn=null;}
  if(active?.sky&&r.worn!==active.sky){r.worn=active.sky;r.sky.wear(active.sky);}
  else if(!active&&r.worn){r.worn=null;r.sky.wear(null);}
  let skyMode=false;
  if(p?.seated){
    skyMode=p.door>0||p.outside?'open':r.skyPrimed?'closed':'prime';
    r.skyPrimed=true;
  }
  r.sky.paint(skyMode,r.eye.set(0,3.34+1.2+(p?.y??0),p?.z??0),stamp/1000);
  // Its outer wall is made for eyes that look back from the sky. From the turntable it would stand across the side windows.
  if(p?.orbit!=null&&skyMode==='closed')r.sky.facade.visible=false;
  if(r.rotor.visible){
    r.beaconPoints.forEach((at,i)=>{
      r.spinner.position.fromArray(at);r.spinner.rotation.y=stamp*.015+i*.9;
      r.spinner.updateMatrix();r.rotor.setMatrixAt(i,r.spinner.matrix);r.beams.setMatrixAt(i,r.spinner.matrix);
    });
    r.rotor.instanceMatrix.needsUpdate=true;
    r.beams.instanceMatrix.needsUpdate=true;
  }
  r.spill.visible=!!p?.door;r.spill.material.uniforms.open.value=p?.door??0;
  r.beams.visible=r.wash.visible=!!p?.lamp&&!p.seated;
  r.fade.visible=!!(p?.fade||active?.xr&&p?.vignette);
  r.fade.material.uniforms.amount.value=p?.fade??0;
  r.fade.material.uniforms.vignette.value=active?.xr?p.vignette:0;
  if(r.serviceGantry)r.serviceGantry.visible=p?.orbit==null;
  r.detail?.update(p,active);
  if(p)hull.root.visible=!p.seated||p.orbit!=null;
}

export function makeLaunchCockpit(stage,outfit){
  const cabin=cockpit(true),{glass,lamps}=cabin.userData.hull.userData.canopy;
  const instruments=new CockpitInstruments(cabin);
  instruments.showStartup(outfit);
  prepareCockpitArt();
  glass.material.uniforms.accent.value.setHex(outfit.sensor??0x8fdbd3);
  lamps.visible=false;
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=576;
  const hud=opticalInscription(canvas);
  hud.name='raven-launch-briefing';hud.renderOrder=900;hud.frustumCulled=false;
  stage.add(cabin,hud);
  return {cabin,instruments,hud,canvas};
}

const hudFont='"Malgun Gothic", sans-serif';
// Wrap a caption into lines that fit `width` at the current font (Korean words kept whole where they fit).
function wrap(c,text,width){
  const lines=[];let line='';
  for(const word of String(text??'').split(/\s+/).filter(Boolean)){
    const joined=line?line+' '+word:word;
    if(c.measureText(joined).width<=width){line=joined;continue;}
    if(line)lines.push(line);
    line=word;
  }
  if(line)lines.push(line);
  return lines;
}
// SORTIE-SKY-SHOP: the canopy HUD during the closed cockpit. Title, objective and threat as before; under them the
// briefing line (speaker, then the caption in pages of up to three lines, timed with the recording), or, once the
// briefing has run while the field is still being prepared, the hold status.
export function launchHudCopy(active,elapsed){
  const b=active.briefing??{},p=active.pose;
  const lines=b.caption?.text??'';
  let page=0,pages=1;
  if(lines&&active.captionPages){
    pages=active.captionPages.length;
    const start=active.seatedAt!=null?active.seatedAt+.5:.8,span=Math.max(1,active.briefEnd-start-.4);
    page=Math.min(pages-1,Math.max(0,Math.floor((elapsed-start)/span*pages)));
  }
  return {title:b.title,objective:b.objective,threat:b.threat,speaker:b.caption?.speaker??'',page,pages,
    wait:!!p?.wait,preparation:active.preparation,check:!!b.check};
}
// Sized for the headset (E-07): at the canopy HUD's 18 m distance the caption letters stay above 14 eye pixels.
const captionSize=84,captionWidth=1440;
function paintHud(seat,active,copy){
  const {canvas}=seat,c=canvas.getContext('2d'),W=canvas.width;
  c.clearRect(0,0,W,canvas.height);
  c.textAlign='center';c.strokeStyle='#03090b';c.lineJoin='round';
  const line=(text,y,size,color,weight=750)=>{
    if(!text)return;
    c.font=`${weight} ${size}px ${hudFont}`;c.fillStyle=color;c.lineWidth=Math.max(8,size*.16);
    c.shadowColor=color;c.shadowBlur=13;c.fillText(text,W/2,y,1480);c.shadowBlur=0;
    c.strokeText(text,W/2,y,1480);c.fillText(text,W/2,y,1480);
  };
  line(copy.title,96,100,'#e4fff6');
  line([copy.objective,copy.threat].filter(Boolean).join('   '),184,64,'#fff1d2',700);
  c.fillStyle='rgba(143,219,211,.42)';c.fillRect(W/2-600,222,1200,3);
  const prep=copy.preparation;
  if(prep){
    const y=copy.wait?358:566;
    c.fillStyle='#09121be6';c.fillRect(W/2-616,y-7,1232,17);
    c.fillStyle='#fdba78';c.fillRect(W/2-616,y-7,12.32*prep.percent,17);
    if(!copy.wait){
      const page=active.captionPages?.[copy.page];
      line(prep.percent+'%　 '+(page?.length>1?prep.label:prep.tip),530,44,'#ffd29a');
    }
  }
  if(copy.wait){
    line(prep?prep.label+'    '+prep.percent+'%':'발진 대기',322,71,'#ffd29a');
    line(prep?.tip,466,60,'#e9f4ff');
    return;
  }
  if(copy.check){line('계기 점검 · 정상',326,80,'#b9f2e6');return;}
  const pages=active.captionPages??[];
  if(!pages.length)return;
  if(copy.speaker)line(copy.speaker,282,54,'#8fdbd3',700);
  pages[copy.page].forEach((text,i)=>line(text,(copy.speaker?376:340)+i*96,captionSize,'#f2fbf8',680));
}
export function paintLaunchCockpit(seat,active,elapsed=0){
  const p=active?.pose,{cabin,hud,canvas}=seat;
  cabin.visible=!!p?.seated;
  hud.visible=!!((p?.briefing||p?.wait)&&active.briefing);
  if(!cabin.visible)return;
  const y=3.34+(p.y??0);
  cabin.position.set(0,y,p.z);
  hud.position.set(0,y+4.26,p.z-18);
  hud.material.uniforms.pane.value.w=p.z-1.16;
  if(!hud.visible)return;
  if(!active.captionPages&&active.briefing?.caption?.text){
    const c=canvas.getContext('2d');c.font=`680 ${captionSize}px ${hudFont}`;
    const all=wrap(c,active.briefing.caption.text,captionWidth);
    active.captionPages=[];for(let i=0;i<all.length;i+=2)active.captionPages.push(all.slice(i,i+2));
  }
  const copy=launchHudCopy(active,elapsed),key=JSON.stringify(copy);
  if(seat.copy===key&&seat.for===active)return;
  seat.copy=key;seat.for=active;
  paintHud(seat,active,copy);
  hud.material.uniforms.marks.value.needsUpdate=true;
}

export function disposeLaunchCockpit(seat){
  if(!seat)return;
  seat.cabin.traverse(obj=>{
    if(obj!==seat.cabin.userData.hull)obj.material?.dispose();
  });
  seat.hud.material.uniforms.marks.value.dispose();seat.hud.material.dispose();
  for(const texture of [seat.instruments.tex,seat.instruments.menu.tex])texture.dispose();
}
