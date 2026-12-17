import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {HangarLaunch,filmStart,launchSeconds} from '../dist/src/raven/hangar-launch.mjs';
import {launchSampleCues,sortieAudioTimeline} from '../dist/src/engine/sound-bank.mjs';
import {cachedBake,kitCache,kitCacheKey} from '../dist/src/raven/field-building-kits.mjs';

const dist=new URL('../dist/',import.meta.url);
const read=path=>readFileSync(new URL(path,dist),'utf8');

// SORTIE-SKY-SHOP: the film clock keeps the XR-TRANSITION times for the door and the rail; it now starts once the
// field is ready and runs on into the open sky (end 9.10 s).
const sortieTimeline={end:9.10,power:.3,unlock:.788,latches:[.795,.882],door:.85,stop:3.6,alarm:3.665,ignition:4.1,release:4.147,railCatch:3.44,sky:6.0};

test('launch fallback cues keep their film-clock times from the moment the door sequence starts',()=>{
  let now=0;const heard=[];
  const launch=new HangarLaunch(null,()=>now);
  launch.start(true,name=>heard.push([name,now/1000]),{title:'t',objective:'o',threat:'h',seconds:4,lineId:null});
  for(;now<=9000;now+=1000/72)launch.tick();
  assert.equal(launch.active.phase,'hold');assert.equal(launch.active.goAt,null);assert.deepEqual(heard,[]);
  launch.release();
  const go=now/1000;
  for(;!launch.active.finished&&now<30000;now+=1000/72)launch.tick();
  assert.ok(launch.active.finished);
  const cues=launchSampleCues(false).filter(([,at])=>at>=filmStart);
  assert.deepEqual(heard.map(([name])=>name),cues.map(([name])=>name));
  heard.forEach(([name,t],i)=>{
    const expected=go+cues[i][1]-filmStart;
    assert.ok(t>=expected-1e-6&&t-expected<2/72,name+' '+t+' vs '+expected);
  });
  const timeline=sortieAudioTimeline(false);
  for(const [key,value] of Object.entries(sortieTimeline)){
    if(Array.isArray(value))value.forEach((v,i)=>assert.ok(Math.abs(timeline[key][i]-v)<.002,key));
    else assert.ok(Math.abs(timeline[key]-value)<.002,key);
  }
  assert.ok(Math.abs(launchSeconds-9.10)<1e-9);
});

test('the deck launch prepares the field during the cockpit briefing and opens the door only when it is ready',()=>{
  const main=read('src/main.mjs');
  const start=main.indexOf('if(deckLaunch){'),end=main.indexOf("    if(was==='battle')pause();",start);
  assert.ok(start>0&&end>start);
  const block=main.slice(start,end);
  const at=text=>{const i=block.indexOf(text);assert.ok(i>=0,text);return i;};
  const order=['edition.beginLaunch(','edition.launchSeated()','prepare(resources','view.bind(candidate)','view.prepareArmor(id)',
    'view.warmResultBay(','flight.preview={run:candidate','steadyFrames(','edition.releaseLaunch()','await flight.wait(launch)',
    'activateRun(candidate,record)','gate.reveal()'];
  order.reduce((previous,text)=>{const i=at(text);assert.ok(i>previous,text+' follows the previous step');return i;},-1);
  // No loading card and no shutter before the launch: the closed cockpit is where the field is prepared.
  for(const text of ['loading.begin(','gate.close(','loading.hide()'])assert.ok(!block.includes(text),text);
  assert.doesNotMatch(main,/preparationAtCut/,'no preparation runs behind the moving launch film');
  // The shutter still covers every other XR scene change.
  for(const text of ['async function resultTransition(','async function xrDock(','function presentShutter(',
    'if(session&&gate.covering)return presentShutter();'])
    assert.ok(main.includes(text),text);
  // The local cut may cover more of the scene but must never uncover the gate.
  assert.match(main,/if\(session\)\{\s*view\.lastFlight\?\.advance\(dt,view\);\s*view\.shadeScene\(view\.scene,Math\.max\(gate\.shade,view\.lastFlight\?\.shade\?\?0\)\);\s*\}/);
});

test('a console fading out keeps its last painting, and repaints once the fade is over',async()=>{
  globalThis.Path2D??=class{moveTo(){}lineTo(){}arc(){}arcTo(){}closePath(){}quadraticCurveTo(){}roundRect(){}rect(){}bezierCurveTo(){}};
  // Import before the document stand-in: modules that load textures at import time skip that work without a document.
  const {drawUnified}=await import('../dist/src/raven/hangar-boards.mjs');
  const {surfaceHold}=await import('../dist/src/render/frame-budget.mjs');
  const {default:edition}=await import('../dist/src/raven/edition.mjs');
  const {freshProfile,saveKey}=await import('../dist/src/raven/profile.mjs');
  globalThis.document??={fonts:{load:()=>Promise.resolve()}};
  const memory=new Map([[saveKey,JSON.stringify({...freshProfile(),credits:500000,clearedStages:[1]})]]);
  const app=edition.open({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},false,()=>{});
  const hangar=app.hangar;hangar.unified=true;
  const env={xr:true,now:()=>0,reduced:()=>true,busy:()=>false,cue(){},draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
  hangar.submit({action:'section/assembly',source:'pad'},env);
  let paints=0;
  // Text is measured from the font size, as the board fits labels by shrinking them.
  const px=t=>Number(/(\d+(?:\.\d+)?)px/.exec(t.font??'40px')?.[1]??40);
  const ctx=new Proxy({},{get:(t,k)=>k==='measureText'?text=>{const w=String(text).length*px(t)*.7;
    return {width:w,actualBoundingBoxAscent:px(t)*.78,actualBoundingBoxDescent:px(t)*.02,actualBoundingBoxLeft:0,actualBoundingBoxRight:w};}:
    k==='fillRect'?()=>{paints++;}:k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k in t?t[k]:()=>{},
    set:(t,k,v)=>{t[k]=v;return true;}});
  const board={ctx,canvas:{width:1408,height:1296},regions:[],texture:{},partArtwork:true,partFont:true};
  try{
    drawUnified(board,hangar.card(),'','list');
    const first=paints;assert.ok(first>0);
    surfaceHold.active=true;
    hangar.submit({action:'slot/ls',source:'pad'},env);
    drawUnified(board,hangar.card(),'confirm','list');
    assert.equal(paints,first,'no repaint while the scene fades out');
    surfaceHold.active=false;
    drawUnified(board,hangar.card(),'','list');
    assert.ok(paints>first,'repaints after the fade');
  }finally{surfaceHold.active=false;}
});

test('the shutter shows the still loading tunnel and the card together on the aligned front, apart from the world',async()=>{
  const {LoadingCard}=await import('../dist/src/render/loading-card.mjs');
  const {realignFront,frontYaw,headYaw}=await import('../dist/src/render/xr-front.mjs');
  const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?()=>({width:10}):()=>({addColorStop(){}}),set:(t,k,v)=>{t[k]=v;return true;}});
  globalThis.document??={};
  const create=document.createElement;
  document.createElement=()=>({width:0,height:0,getContext:()=>ctx});
  let card;
  try{card=new LoadingCard();}finally{if(create)document.createElement=create;else delete document.createElement;}
  // Only the shutter's own scene: tunnel, veil and card stand. No battle, hangar or result bay object is in it.
  assert.deepEqual(card.scene.children.map(o=>o.name).sort(),['xr-loading-stand','xr-loading-tunnel','xr-shutter-veil']);
  const look=(yaw,eyes=[-.032,.032].map(x=>{const e=new T.PerspectiveCamera();e.position.set(x,1.6,0);e.rotation.y=yaw;e.updateMatrixWorld(true);return e;}))=>eyes;
  const deg=r=>Math.round(r*180/Math.PI*1000)/1000+0;
  // Head turned 35 degrees: the tunnel and the card still face the aligned front.
  const turned=look(35*Math.PI/180);
  card.show({key:'s1'},0);card.place(new T.PerspectiveCamera(),turned);
  assert.ok(card.room.visible&&card.anchor.visible&&!card.veil.visible,'tunnel and card shown, veil cleared');
  assert.equal(deg(card.room.rotation.y),deg(frontYaw()));
  assert.equal(deg(headYaw(card.anchor.quaternion)),deg(frontYaw()));
  assert.notEqual(deg(card.room.rotation.y),35);
  // After 「정면·높이 다시 맞추기」 toward that head direction, both follow the new aligned front together.
  realignFront({getReferenceSpace:()=>null,getCamera:()=>({cameras:turned})});
  card.place(new T.PerspectiveCamera(),look(0));
  assert.equal(deg(card.room.rotation.y),35);assert.equal(deg(headYaw(card.anchor.quaternion)),35);
  // The veil brings the tunnel up from navy and back; a shutter without a card stays navy.
  card.show({key:'s1'},.5);assert.ok(card.veil.visible&&card.veil.material.opacity===.5);
  card.show(null,0);assert.ok(!card.room.visible&&!card.anchor.visible&&!card.veil.visible);
  // Session-start compile sees the tunnel shader even while the tunnel is hidden.
  let seen;card.everything(()=>{seen=[card.room.visible,card.anchor.visible,card.veil.visible];});
  assert.deepEqual(seen,[true,true,true]);assert.ok(!card.room.visible);
  // Each shutter is placed at the current eyes: a pilot who walked across the hangar since the last shutter
  // stands inside the tunnel again, while one shutter keeps its place however the head moves.
  let eyes=look(0);
  const renderer={xr:{isPresenting:false,getCamera:()=>({cameras:eyes}),updateCamera(){},getReferenceSpace:()=>null},
    initTexture(){},render(){}};
  card.draw(renderer,new T.PerspectiveCamera(),{key:'s1'},0,7);
  const first=card.room.position.clone();
  eyes=look(0).map(e=>{e.position.x+=6;e.updateMatrixWorld(true);return e;});
  card.draw(renderer,new T.PerspectiveCamera(),{key:'s1'},0,7);
  assert.ok(card.room.position.distanceTo(first)<1e-9,'one shutter keeps its place');
  card.draw(renderer,new T.PerspectiveCamera(),{key:'s1'},0,8);
  assert.ok(Math.abs(card.room.position.x-first.x-6)<1e-9,'the next shutter is placed at the eyes again');
  // Preparation moves the camera rig (the seat): the tunnel and the card move with it, keeping their place in
  // front of the pilot instead of staying behind in the old spot.
  const rig=new T.Group();rig.position.set(40,0,-25);rig.rotation.y=.7;rig.updateMatrixWorld(true);
  const yaw0=card.room.rotation.y,relative=card.room.position.clone().sub(eyes[0].getWorldPosition(new T.Vector3()));
  const anchorFromEye=card.anchor.position.clone().sub(eyes[0].getWorldPosition(new T.Vector3()));
  for(const e of eyes){rig.add(e);e.updateMatrixWorld(true);}
  card.draw(renderer,new T.PerspectiveCamera(),{key:'s1'},0,8);
  const eyeWorld=eyes[0].getWorldPosition(new T.Vector3()),turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.7);
  assert.ok(card.room.position.clone().sub(eyeWorld).distanceTo(relative.clone().applyQuaternion(turn))<1e-6,'the tunnel moved with the rig');
  assert.ok(card.anchor.position.clone().sub(eyeWorld).distanceTo(anchorFromEye.clone().applyQuaternion(turn))<1e-6,'the card moved with the rig');
  assert.ok(Math.abs(new T.Euler().setFromQuaternion(card.room.quaternion,'YXZ').y-(yaw0+.7))<1e-6,'the tunnel turned with the rig');
});

test('the walkable hangar loading places the tunnel around the pilot in an offset space and passes the veil on',async()=>{
  const {installDeckLoading}=await import('../dist/src/raven/edition.mjs');
  const calls=[];
  class Plate{draw(...args){calls.push(args.slice(2));}}
  installDeckLoading(Plate,T);
  const plate=Object.assign(new Plate(),{middle:new T.Vector3(),anchor:new T.Object3D(),room:new T.Group(),veil:new T.Mesh(),position:new T.Vector3()});
  // A teleported pilot: the viewer pose in the hangar's offset reference space is far from its origin.
  let at={x:14,y:1.6,z:-9};
  const renderer={xr:{getReferenceSpace:()=>'space',getFrame:()=>({getViewerPose:()=>({transform:{position:at}})})}};
  const loadingCard={key:'s1'};
  plate.draw(renderer,null,loadingCard,.4,3);
  assert.deepEqual(plate.room.position.toArray(),[14,1.6,-9],'the tunnel stands around the pilot');
  assert.deepEqual(plate.veil.position.toArray(),[14,1.6,-9]);
  assert.ok(plate.anchor.position.distanceTo(plate.room.position)>1.8&&plate.anchor.position.distanceTo(plate.room.position)<1.84);
  assert.deepEqual(calls.at(-1).slice(1),[.4,3],'veil and shutter reach the shared drawing code');
  // The same shutter keeps its place; the next one is placed at the pilot again.
  at={x:20,y:1.6,z:-9};
  plate.draw(renderer,null,loadingCard,0,3);assert.equal(plate.room.position.x,14);
  plate.draw(renderer,null,loadingCard,0,4);assert.equal(plate.room.position.x,20);
});

test('baked kit arrays are reused for the same chapter and module, and rebuilt for another',()=>{
  let bakes=0;
  const make=()=>{bakes++;const g=new T.BoxGeometry(1,1,1);g.setAttribute('kitBase',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*4),4));return g;};
  const key=kitCacheKey(3,'relay-kit-lod0');
  const a=cachedBake(key,make),b=cachedBake(key,make);
  assert.equal(bakes,1);assert.ok(kitCache.hits>=1);
  assert.notEqual(a,b,'each visit gets its own geometry');
  assert.equal(a.attributes.position.array,b.attributes.position.array,'the CPU arrays are shared');
  assert.equal(a.index.array,b.index.array);
  cachedBake(kitCacheKey(4,'relay-kit-lod0'),make);
  cachedBake(kitCacheKey(3,'relay-kit-lod1'),make);
  assert.equal(bakes,3);
  assert.notEqual(kitCacheKey(3,'x'),kitCacheKey(3,'x',.5));
});
