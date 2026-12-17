import * as T from 'three';
import {HangarSurface} from '../render/hangar-pointer.mjs';
import {RavenWorkshop} from '../render/raven-workshop.mjs';
import {roamLabels,roamSpawn} from './hangar-roam.mjs';
import {drawUnified,ellipsis} from './hangar-boards.mjs';
import {menuIcons} from './hangar.mjs';

const states=new WeakMap(),contact=new T.Vector3(),eye=new T.Vector3(),view=new T.Vector3();
const cursor=new T.Vector2(),ray=new T.Raycaster(),pose=new T.Object3D(),turn=new T.Quaternion();
const socketCenter=new T.Vector3(),socketFacing=new T.Vector3();
// Reserve a binocular margin at each edge of the Quest 2 reference FOV.
const consoleDistance=1.36,consoleWidth=.68,consoleHeight=.914;
const internal=new Set(['generator','fcs','os']);
const clearCard={screen:'dock'};
const amber=0xffb164;
const lightboxLabels={service:['assembly','정비'],shop:['shop','상점'],arena:['arena','아레나'],
  operations:['operations','미션'],mail:['mail','메일'],boarding:['boarding','탑승'],settings:['settings','설정']};

export function stationLightboxPose({id,x,z}){
  const side=Math.sign(x);
  if(id==='service'||id==='operations')return [x-side*.55,2.10,z-1.10];
  if(id==='shop'||id==='arena')return [x-side*1.10,2.03,z-2.75];
  return [x,id==='boarding'?1.61:1.88,z];
}

function styleStation(station){
  const [icon,title]=lightboxLabels[station.id],g=station.sign.material.map.image.getContext('2d');
  g.fillStyle='#152429';g.fillRect(0,0,384,128);
  g.fillStyle='#314247';g.fillRect(5,5,374,116);
  g.fillStyle='#141f25';g.fillRect(8,8,368,110);
  g.save();g.translate(62,31);g.scale(3.02,3.02);g.strokeStyle='#e9be86';g.lineWidth=1.2;
  g.stroke(new Path2D(menuIcons[icon]??menuIcons.operations));g.restore();
  g.font='bold 55px "Malgun Gothic",sans-serif';g.fillStyle='#e4ece8';g.fillText(title,236,58);
  g.fillStyle='#9bb5ae';g.fillRect(8,113,368,5);station.sign.material.map.needsUpdate=true;
  const [x,y,z]=stationLightboxPose(station),sin=Math.sin(station.yaw),cos=Math.cos(station.yaw);
  station.sign.position.set(x+.15*cos,y,z-.15*sin);
  station.sign.rotation.y=station.yaw;station.sign.scale.set(.38,.39,1);
  station.mark.sync();station.casework.userData.baseMaterial=station.casework.material;
  station.trimLight=new T.MeshBasicMaterial({color:0xc7e1da,toneMapped:false});
  const {board}=station, update=board.update;
  const symbol=new Path2D(menuIcons[icon]);
  board.update=function(card,hover='',press='',role=''){
    if(!card.stationSummary)return update.call(this,card,hover,press,role);
    if(this.card===card&&this.hover===hover&&this.scan===station.scan)return;
    Object.assign(this,{card,hover,press,role,scan:station.scan,offset:0,maxOffset:0});
    const c=this.ctx,{width,height}=this.canvas;
    c.fillStyle='#0c232a';c.fillRect(0,0,width,height);
    c.strokeStyle='#47676a';c.lineWidth=3;c.strokeRect(19,23,width-38,height-46);
    c.fillStyle='#173a42';c.fillRect(30,35,width-60,84);
    c.textBaseline='middle';
    this.text(String(ravenStationsIndex(station.id)).padStart(2,'0'),47,77,56,'#c5ede5',750);
    c.save();c.translate(48,162);c.scale(6,6);c.strokeStyle='#98d8cd';c.lineWidth=1.4;c.stroke(symbol);c.restore();
    this.text(title,194,220,78,'#eaf7f4',760);
    const boarding=station.id==='boarding',size=boarding?62:49;
    c.font='670 '+size+'px "Malgun Gothic",sans-serif';
    const summary=boarding?card.stationSummary.split(' · ')[0]:card.stationSummary;
    const words=summary.split(/\s+/),lines=[];
    let line='';
    for(const word of words){
      const next=line?line+' '+word:word;
      if(line&&c.measureText(next).width>width-92){lines.push(line);line=word;}
      else line=next;
    }
    if(line)lines.push(line);
    for(const [i,line] of lines.slice(0,3).entries())this.text(line,48,340+i*63,size,'#d9efea',670);
    for(const [i,state] of [true,station.awake,card.fresh].entries()){
      c.fillStyle=state?(i===2?'#f5a35b':'#83e5d8'):'#355356';c.fillRect(48+i*51,532,30,16);
    }
    c.fillStyle='#9effe221';c.fillRect(32,32+station.scan*(height-71)/22,width-64,5);
    this.regions.length=0;this.regions.push({action:'station/'+station.id,x:0,y:0,w:width,h:height});
    this.texture.needsUpdate=true;
  };
}
const ravenStationsIndex=id=>Object.keys(lightboxLabels).indexOf(id)+1;

// WebGL2 immutable storage keeps the original allocation on a canvas resize.
// Swap the map as well. Otherwise the first console after a debrief or travel turns black.
function resizePanel(board,width,height){
  if(board.canvas.width===width&&board.canvas.height===height)return false;
  board.canvas.width=width;board.canvas.height=height;
  const old=board.texture;
  const map=new T.CanvasTexture(board.canvas);
  map.colorSpace=T.SRGBColorSpace;
  board.mesh.material.map=board.texture=map;
  old.dispose();
  board.dirty=true;
  return true;
}
function stationFeedback(workshop,station,config,time,reduced,aimed){
  const alarm=station.id==='boarding'&&config.signals?.boarding;
  const fresh=config.signals?.[station.id];
  const pulse=reduced?1:.76+.24*Math.sin(time*5);
  station.sign.rotation.y=station.yaw;
  station.sign.scale.set(.38,.39,1);station.mark.sync();
  station.sign.material.color.setHex(alarm?0xff615d:fresh?0xffcf95:0xc2dad5).multiplyScalar(aimed===station.id?1:fresh?pulse:.76);
  station.ring.visible=!config.overlay&&(station.awake||aimed===station.id||workshop.destination===station);
  station.casework.material=aimed===station.id?station.trimLight:station.casework.userData.baseMaterial;
  if(aimed===station.id)station.board.mesh.material.color.setScalar(1);
}

export function installWorkshop(){
  const p=RavenWorkshop.prototype,{update,highlight,dispose,mountSocket}=p;
  p.mountSocket=function(id,bay){
    mountSocket.call(this,id==='internals'?'generator':id,bay);
    if(!this.socket)return;
    const hull=bay.hulls[0].root.position;
    const offset=view.set(bay.floor.x-hull.x,0,bay.floor.z-hull.z);
    const distance=offset.length();
    if(distance<.01)offset.set(0,0,1);
    const normal=offset.normalize();
    const right=contact.set(normal.z,0,-normal.x);
    const reach=T.MathUtils.clamp(distance-1.86,.78,1.42);
    socketCenter.set(bay.floor.x,bay.eyeY-.075,bay.floor.z);
    if(distance-reach>=1.70){
      socketCenter.addScaledVector(normal,-reach-.57).addScaledVector(right,-.96);
    }else{
      // At touching distance the empty space is beside the cradle.
      const side=Math.abs(right.z)>.42?Math.sign(right.z):-1;
      socketCenter.addScaledVector(normal,-.30).addScaledVector(right,side*2.40);
    }
    socketFacing.set(bay.floor.x-socketCenter.x,0,bay.floor.z-socketCenter.z);
    for(const [i,board] of this.floating.entries()){
      board.mesh.position.copy(socketCenter);
      board.mesh.position.y+=i?.22:-.47;
      board.mesh.rotation.set(0,Math.atan2(socketFacing.x,socketFacing.z),0,'YXZ');
      board.mesh.scale.setScalar(.82);
      board.surface.sync();
    }
  };
  p.update=function(bay,config,...args){
    config.approachCue='step';
    this.bay=bay;this.config=config;
    this.vignette.name='raven-locomotion-vignette';
    for(const station of this.stations){
      if(!station.trimLight)styleStation(station);
      const summary=config.summaries?.[station.id]??station.name,fresh=!!config.signals?.[station.id];
      if(station.idle.stationSummary!==summary||station.idle.fresh!==fresh){
        station.idle=station.wake={title:station.name,message:'',stationSummary:summary,fresh,buttons:[{action:'station/'+station.id,label:'열기'}]};
      }
      station.scan=station.awake&&!args[2]?Math.floor(args[1]*5)%22:5;
      station.group.visible=true;
      station.board.mesh.visible=true;
      station.board.mesh.material.transparent=false;
      station.board.mesh.material.depthWrite=true;
    }
    if(config.travel&&resizePanel(this.wrist,760,636)){
      this.wrist.mesh.scale.setScalar(1);
      delete this.wrist.actionAt;
    }
    if(config.station==='socket'&&!config.overlay){
      for(const board of this.floating)if(resizePanel(board,760,636))delete board.actionAt;
    }
    update.call(this,bay,config,...args);
    const state=spatialState(this),cards=config.card;
    if(!config.flat)paintWalkFunds(state,config);
    for(const station of this.stations)stationFeedback(this,station,config,args[1],args[2],state.aimed);
    if(config.station==='socket'&&cards.direct)styleParts(state,'socket/'+cards.equipment.slot,0);
    markParts(this,bay,state,config);
  };
  p.highlight=function(pointers,time){
    highlight.call(this,pointers,time);
    const state=states.get(this),action=pointers.hands.right.hover||pointers.hands.left.hover;
    if(!state)return;
    const [kind,id]=action?.split('/')??[];
    const aimed=['station','visit'].includes(kind)?id:null;
    state.aimed=aimed;
    this.focusStation=aimed;
    styleParts(state,action,time);
    if(!this.config.overlay&&(aimed||kind==='socket'))paintWalkChip(state,this.config,kind,id);
    for(const station of this.stations)stationFeedback(this,station,this.config,time,false,aimed);
  };
  p.dispose=function(){
    const state=states.get(this);
    if(state){
      state.marks.geometry.dispose();state.marks.material.dispose();
      for(const surface of [state.tag,state.funds]){
        surface.material.map.dispose();surface.material.dispose();
      }
      state.bright.dispose();states.delete(this);
    }
    for(const station of this.stations)station.trimLight?.dispose();
    return dispose.call(this);
  };
}

function paintWalkFunds(state,config){
  const {bay,funds,fundsCtx}=state,card=config.card;
  funds.visible=!config.overlay&&!config.travel&&typeof card.credits==='string';
  if(!funds.visible)return;
  const text=card.announcement??(card.credits+' · B '+card.ravenB+' · 메일 '+(card.unread??0));
  if(state.fundsText!==text){
    state.fundsText=text;fundsCtx.clearRect(0,0,512,76);
    fundsCtx.fillStyle='#13242cee';fundsCtx.fillRect(0,6,512,64);
    fundsCtx.fillStyle='#d8c3a5';fundsCtx.font='bold 34px "Malgun Gothic",sans-serif';
    fundsCtx.textAlign='center';fundsCtx.textBaseline='middle';fundsCtx.fillText(ellipsis(fundsCtx,text,490),256,37);
    funds.material.map.needsUpdate=true;
  }
  funds.position.set(bay.floor.x+1.38*Math.sin(bay.heading),bay.eyeY+.63,bay.floor.z-1.38*Math.cos(bay.heading));
}

function paintWalkChip(state,config,kind,id){
  const {bay,tag,ctx}=state;
  const summary=kind==='socket'?config.socketStatus?.(id):config.summaries?.[id];
  const text=['트리거 · '+roamLabels[id],summary].filter(Boolean).join(' · ');
  if(state.tagText!==text){
    state.tagText=text;ctx.clearRect(0,0,512,76);
    ctx.fillStyle='#12242cec';ctx.fillRect(0,5,512,66);
    ctx.fillStyle='#ffb164';ctx.fillRect(0,5,5,66);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 30px "Malgun Gothic",sans-serif';
    ctx.fillStyle='#f3e5d3';ctx.fillText(ellipsis(ctx,text,490),258,38);
    tag.material.map.needsUpdate=true;
  }
  tag.visible=true;
  tag.position.set(bay.floor.x+1.38*Math.sin(bay.heading),bay.eyeY-.58,bay.floor.z-1.38*Math.cos(bay.heading));
}

function spatialState(workshop){
  if(states.has(workshop))return states.get(workshop);
  const {scene,bay}=workshop;
  const marks=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:amber,transparent:true,opacity:.82,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}),10);
  marks.name='raven-part-points';marks.frustumCulled=false;marks.count=0;marks.renderOrder=4;
  marks.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(marks);
  const idList=['ra','la','rs','ls','head','core','arms','legs','booster','internals'];
  const targets=idList.map(id=>{
    const point=new T.Object3D();
    return {id,point,surface:new HangarSurface(point,.25,.25,()=>'socket/'+id)};
  });
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=76;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const tag=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,opacity:.91,depthWrite:false,toneMapped:false}));
  tag.name='raven-aimed-label';tag.scale.set(1.23,.182,1);tag.visible=false;tag.renderOrder=5;scene.add(tag);
  const fundsCanvas=document.createElement('canvas');fundsCanvas.width=512;fundsCanvas.height=76;
  const fundsTexture=new T.CanvasTexture(fundsCanvas);fundsTexture.colorSpace=T.SRGBColorSpace;
  const funds=new T.Sprite(new T.SpriteMaterial({map:fundsTexture,transparent:true,depthWrite:false,toneMapped:false}));
  funds.name='raven-walk-funds';funds.scale.set(.96,.1425,1);funds.visible=false;scene.add(funds);
  const bright=partOutlineMaterial([1,.45,.13],[1,.86,.66]);
  const state={marks,targets,tag,bright,ctx,bay,funds,fundsCtx:fundsCanvas.getContext('2d')};
  states.set(workshop,state);return state;
}

export function partOutlineMaterial(halo,core){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{pulse:{value:1},halo:{value:new T.Vector3(...halo)},core:{value:new T.Vector3(...core)}},
    vertexShader:`attribute vec3 endpoint; attribute vec2 stroke; varying float v;
      void main(){
        vec3 eye=(modelViewMatrix*vec4(position,1.)).xyz;
        vec3 other=(modelViewMatrix*vec4(endpoint,1.)).xyz;
        vec3 normal=normalize(cross(other-eye,normalize(eye)));
        eye+=normal*stroke.x*stroke.y*.016;
        eye.z+=.009;
        v=stroke.x;
        gl_Position=projectionMatrix*vec4(eye,1.);
      }`,
    fragmentShader:`uniform float pulse; uniform vec3 halo; uniform vec3 core; varying float v;
      void main(){
        float d=abs(v);
        float stroke=1.-smoothstep(.18,.48,d);
        float glow=(1.-smoothstep(.12,1.,d))*.28;
        gl_FragColor=vec4(mix(halo,core,stroke),(stroke*.65+glow)*pulse);
      }`
  });
}

function markParts(w,bay,state,config){
  const rig=bay.hulls[0]?.inspection;
  const spinning=!!config.card.launching;
  const maintenance=w.stations.find(s=>s.id==='service');
  const atBench=Math.hypot(bay.floor.x-maintenance.x,bay.floor.z-maintenance.z)<2.5;
  const close=config.flat?atBench||Math.hypot(bay.floor.x,bay.floor.z+6.55)<5.35:w.socketNear;
  const station=w.stations.find(s=>s.id===config.station);
  const usingStation=config.station==='socket'||station?.awake||station&&w.remote===station.id;
  const near=close&&!config.overlay&&!usingStation&&!spinning;
  const selected=config.card.direct?config.card.equipment.slot:'';
  state.selected=selected;
  state.marks.visible=near;state.marks.count=0;
  if(!rig)return;
  if(!near&&!selected)return;
  const hull=bay.hulls[0].root;
  eye.set(bay.floor.x,bay.eyeY,bay.floor.z);
  w.surfaces=w.surfaces.filter(surface=>!internal.has(surface.id));
  if(!near)return;
  for(const t of state.targets){
    if(t.id==='booster'&&eye.z>hull.position.z+.71)continue;
    if(t.id==='internals')t.point.position.set(hull.position.x+1.85,1.62,hull.position.z+.30);
    else{
      const part=rig.targets.find(part=>part.id===t.id);
      if(!part)continue;
      view.copy(eye).applyMatrix4(part.inverse).sub(part.center).normalize();
      contact.copy(part.center).addScaledVector(view,4);
      part.bounds.clampPoint(contact,t.point.position);
      t.point.position.applyMatrix4(part.object.matrixWorld);
      t.point.position.addScaledVector(view.transformDirection(part.object.matrixWorld),.095);
    }
    t.point.lookAt(eye);t.surface.sync();
    pose.position.copy(t.point.position);pose.quaternion.copy(t.point.quaternion);
    pose.scale.set(.037,.052,.026);pose.updateMatrix();
    state.marks.setMatrixAt(state.marks.count++,pose.matrix);
    w.surfaces.unshift(t.surface);
  }
  state.marks.instanceMatrix.needsUpdate=true;
}

export function partOutline(edges,material){
  const positions=[],endpoints=[],stroke=[];
  const a=new T.Vector3(),b=new T.Vector3();
  for(const edge of edges){
    edge.updateMatrix();
    const attr=edge.geometry.attributes.position;
    for(let i=0;i<attr.count;i+=2){
      a.fromBufferAttribute(attr,i).applyMatrix4(edge.matrix);
      b.fromBufferAttribute(attr,i+1).applyMatrix4(edge.matrix);
      if(a.distanceToSquared(b)<1e-10)continue;
      for(const [point,other,side] of [[a,b,-1],[a,b,1],[b,a,1],[a,b,-1],[b,a,1],[b,a,-1]]){
        positions.push(point.x,point.y,point.z);endpoints.push(other.x,other.y,other.z);
        stroke.push(side,point===a?1:-1);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('endpoint',new T.Float32BufferAttribute(endpoints,3));
  geometry.setAttribute('stroke',new T.Float32BufferAttribute(stroke,2));
  const mesh=new T.Mesh(geometry,material);
  mesh.name='raven-selected-outline';mesh.renderOrder=4;
  return mesh;
}

function glowOutline(rig,slot,material){
  rig.glows??=new Map();
  if(rig.glows.has(slot))return rig.glows.get(slot);
  const mesh=partOutline(rig.shapes.get(slot),material);
  rig.group.add(mesh);rig.glows.set(slot,mesh);
  return mesh;
}

function styleParts(state,action,time,flat=false){
  if(!state)return;
  const [type,id]=action?.split('/')??[],rig=state.bay.hulls[0]?.inspection;
  if(rig){
    for(const glow of rig.glows?.values()??[])glow.visible=false;
    state.bright.uniforms.pulse.value=.78+.20*Math.sin(time*2.3);
    for(const [slot,edges] of rig.shapes){
      const high=slot===state.selected||type==='socket'&&(slot===id||id==='internals'&&internal.has(slot));
      for(const edge of edges)edge.visible=false;
      if(high)glowOutline(rig,slot,state.bright).visible=true;
    }
  }
  const target=type==='socket'?state.targets.find(t=>t.id===id)?.point:null;
  const label=!flat&&target?roamLabels[id]:'';
  state.tag.visible=!!label;
  if(label){
    target.getWorldPosition(state.tag.position);state.tag.position.y+=.19;
    if(state.tagText!==label){
      state.tagText=label;
      const c=state.ctx;
      c.clearRect(0,0,512,76);c.textAlign='center';c.textBaseline='middle';
      c.font='700 42px "Malgun Gothic", sans-serif';c.fillStyle='#ffd4a5';c.fillText(label,256,41);
      c.strokeStyle='#ffb1649a';c.beginPath();c.moveTo(131,68);c.lineTo(381,68);c.stroke();
      state.tag.material.map.needsUpdate=true;
    }
  }
}

export function prepareFlatWorkshop(bay){
  if(bay.workshop)return;
  bay.workshop=new RavenWorkshop(bay.scene);bay.outfit=null;
}
export function prepareDeckFloor(bay){
  if(bay.floor.walkLimit==null){Object.assign(bay.floor,roamSpawn(),{pitch:0});bay.calibrated=false;}
}
export function hideWorkshop(bay){
  const w=bay.workshop;
  if(!w)return;
  for(const s of w.stations){s.group.visible=s.sign.visible=s.ring.visible=false;}
  for(const board of w.floating)board.mesh.visible=false;
  w.wrist.mesh.visible=w.plinth.visible=w.vignette.visible=false;
  const state=states.get(w);if(state){state.marks.visible=state.tag.visible=state.funds.visible=false;}
  if(bay.hulls[0]?.inspection)bay.hulls[0].inspection.group.visible=false;
}

export function paintConsoleBoards(bay,card,reduced,spin=0){
  const w=bay.workshop;
  const {list,detail,wrist}=w;
  const key=card.workshop?.station??'console';
  if(w.consoleAnchor?.key!==key)w.consoleAnchor={key,x:bay.floor.x,z:bay.floor.z,y:bay.eyeY,heading:bay.heading};
  const a=w.consoleAnchor;
  eye.set(a.x,a.y,a.z);
  for(const [i,board] of [list,detail,wrist].entries()){
    const role=['list','detail','tabs'][i],tabs=role==='tabs';
    const heading=a.heading+T.MathUtils.degToRad([-22.5,22.5,0][i]);
    const elevation=T.MathUtils.degToRad(tabs?18:-5),distance=tabs?1.48:consoleDistance;
    const width=tabs?1200:960,height=tabs?64:1080;
    if(resizePanel(board,width,height)){
      board.actionAt=(u,v,previous)=>consoleAction(board,u,v,previous);
    }
    const horizontal=distance*Math.cos(elevation);
    board.mesh.position.set(a.x+horizontal*Math.sin(heading),a.y+distance*Math.sin(elevation),a.z-horizontal*Math.cos(heading));
    board.mesh.lookAt(eye);
    const boardWidth=tabs?1.48:consoleWidth,boardHeight=tabs?boardWidth*height/width:consoleHeight;
    board.mesh.scale.set(boardWidth/board.surface.width,boardHeight/board.surface.height,1);
    board.mesh.material.transparent=false;board.mesh.material.depthWrite=true;board.mesh.material.color.setScalar(1);
    board.mesh.visible=true;board.surface.sync();
    drawUnified(board,card,board.hover,role);
  }
  w.surfaces=[list.surface,detail.surface,wrist.surface];
  for(const station of w.stations){station.group.visible=station.sign.visible=station.ring.visible=false;}
  const hull=bay.hulls[0]?.root;
  if(hull){
    const slot=card.equipment?.slot;
    const angle=({ra:35,la:-35,rs:30,ls:-30,arms:40,booster:150,generator:150})[slot]??0;
    const target=Math.PI-.13+T.MathUtils.degToRad(angle)+spin;
    hull.rotation.y=reduced?target:T.MathUtils.lerp(hull.rotation.y,target,.22);
  }
  return w.surfaces;
}

function consoleAction(board,u,v,previous){
  const x=u*board.canvas.width,y=(1-v)*board.canvas.height;
  let exact='',held='',nearest='',gap=Infinity;
  for(const row of board.regions){
    if(x<row.x||x>=row.x+row.w)continue;
    const distance=Math.max(row.y-y,y-row.y-row.h,0);
    if(!distance&&!row.snap)return row.action;
    if(!distance)exact=row.action;
    if(!row.snap||distance>row.h*.25)continue;
    if(row.action===previous)held=previous;
    if(distance<gap){nearest=row.action;gap=distance;}
  }
  return held||exact||nearest;
}

export function paintFlatWorkshop(bay,hangar,card,stamp,reduced){
  const w=bay.workshop,p=hangar.roam.p;
  w.bay=bay;
  Object.assign(bay.floor,p);bay.eyeY=1.7;bay.heading=p.yaw;bay.comfort=0;
  const state=spatialState(w);
  const config={station:null,card:clearCard,overlay:false,cue:()=>{},travel:false,vignette:false,flat:true,
    summaries:hangar.stationSummaries,signals:hangar.stationSignals};
  w.remote=null;
  for(const s of w.stations)s.group.visible=s.sign.visible=true;
  w.plinth.visible=true;w.update(bay,config,null,stamp/1000,reduced,null);
  const surfaces=[...w.stations.flatMap(s=>[s.board.surface,s.mark]),...state.targets.filter(t=>state.marks.visible&&w.surfaces.includes(t.surface)).map(t=>t.surface)];
  const pick=point=>{
    ray.setFromCamera(cursor.set(point.x,point.y),bay.camera);
    const action=bay.pointers.pick(ray.ray,surfaces);
    if(bay.pointers.picked.distance>17)return '';
    return action.startsWith('visit/')?'station/'+action.split('/')[1]:action;
  };
  const pointer=hangar.roam,action=pick(pointer.cursor);
  state.aimed=action.startsWith('station/')?action.slice(8):null;
  pointer.pick=pick;
  pointer.update(hangar.station?'':action);
  styleParts(state,card.direct?'socket/'+card.equipment.slot:action,reduced?0:stamp/1000,true);
  for(const s of w.stations){
    const hover=action==='station/'+s.id;
    stationFeedback(w,s,config,stamp/1000,reduced,state.aimed);
    const board=s.board;
    if(hover||board.hover)board.update(board.card,hover?action:'',board.press,board.role);
  }
}
