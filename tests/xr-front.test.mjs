import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {installDeckLoading} from '../dist/src/raven/edition.mjs';
import {TitleFlight} from '../dist/src/raven/title.mjs';
import {LoadingCard} from '../dist/src/render/loading-card.mjs';
import {CockpitInstruments} from '../dist/src/render/cockpit-instruments.mjs';
import {frontEpoch,frontYaw,realignFront,trackFrontSpace,neckOffset} from '../dist/src/render/xr-front.mjs';

// The battle view, briefing room and hangar build canvases while their modules
// load. A silent stand-in document lets the placement methods run in Node.
const inert=()=>new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:key==='then'?undefined:inert(),
  apply:()=>inert(),construct:()=>inert(),set:()=>true});
globalThis.document??=inert();globalThis.window??=globalThis;globalThis.Image??=class{};
const fetch=globalThis.fetch,warn=console.warn;
globalThis.fetch=async()=>({ok:false,status:404});console.warn=()=>{};
const [{BattleView},{MissionBay},{FleetHangar}]=await Promise.all([
  import('../dist/src/render/view.mjs'),import('../dist/src/render/mission-bay.mjs'),import('../dist/src/render/fleet-hangar.mjs')]);
globalThis.fetch=fetch;console.warn=warn;

const DEG=Math.PI/180,TOLERANCE=.5*DEG;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const yawOf=q=>{const f=new T.Vector3(0,0,-1).applyQuaternion(q);return Math.atan2(-f.x,-f.z);};
const near=(actual,expected,label)=>assert.ok(Math.abs(wrap(actual-expected))<=TOLERANCE,
  `${label}: ${(actual/DEG).toFixed(2)}° != ${(expected/DEG).toFixed(2)}°`);

class Space{
  constructor(){this.listeners=new Set();}
  addEventListener(type,fn){if(type==='reset')this.listeners.add(fn);}
  removeEventListener(type,fn){this.listeners.delete(fn);}
  reset(){for(const fn of [...this.listeners])fn({type:'reset'});}
}
// The head turns about a fixed neck pivot, as a seated pilot does.
const neckPivot=new T.Vector3(.12,1.18,.35),neck=new T.Vector3().fromArray(neckOffset);
const head={yaw:0,pitch:0,parent:null};
const headRotation=()=>new T.Quaternion().setFromEuler(new T.Euler(head.pitch,head.yaw,0,'YXZ'));
const headCenter=()=>neckPivot.clone().sub(neck.clone().applyQuaternion(headRotation()));
function eyes(){
  const q=headRotation(),center=headCenter();
  return [-1,1].map(side=>{
    const eye=new T.PerspectiveCamera(90,1,.1,100);
    eye.matrix.compose(new T.Vector3(side*.032,0,0).applyQuaternion(q).add(center),q,new T.Vector3(1,1,1));
    eye.matrixWorld.copy(eye.matrix);
    if(head.parent){head.parent.updateMatrixWorld(true);eye.matrixWorld.premultiply(head.parent.matrixWorld);}
    return eye;
  });
}
let space=new Space();
const xr={isPresenting:true,getReferenceSpace:()=>space,getCamera:()=>({cameras:eyes()}),
  getSession:()=>({inputSources:[],requestReferenceSpace:()=>Promise.reject(new Error('none'))}),
  getFrame:()=>({getViewerPose:()=>({transform:{position:headCenter(),orientation:headRotation()}}),getPose:()=>null}),
  updateCamera(){}};
const renderer={xr,render(){},domElement:{clientWidth:1,clientHeight:1}};

// One live object per scene, driven by the shipped placement methods.
const seat={renderer,cabin:new T.Group()};
const rig=new T.Group();rig.add(seat.cabin);
const bay=()=>({stand:new T.Group(),anchor:new T.Group(),center:new T.Vector3(),placed:false,recenter(){},
  material:{uniforms:{roomFromWorld:{value:new T.Matrix4()}}},panelTargets:[{sync(){}}]});
const hangar=()=>({floor:{x:2,z:-3,yaw:.7,pitch:0},physical:new T.Vector3(),forward:new T.Vector3(),axis:new T.Vector3(),
  previousHead:new T.Vector3(),tracking:new T.Group(),camera:new T.PerspectiveCamera(),heading:0,physicalYaw:0,alignedYaw:0,
  angleOffset:0,calibrated:false,closed:false,resetTracking(){}});
const card=()=>({middle:new T.Vector3(),forward:new T.Vector3(),position:new T.Vector3(),anchor:new T.Object3D(),room:new T.Group()});
const menu=()=>({cabin:seat.cabin,point:new T.Vector3(),rotation:new T.Quaternion(),other:new T.Quaternion(),
  menu:{mesh:new T.Object3D()},guide:{mesh:new T.Object3D()}});
class DeckCard{draw(){}}
installDeckLoading(DeckCard,T);

// Each scene reports the reference-space yaw it uses as its front.
function sceneFronts(){
  const fronts={};
  seat.seated=false;BattleView.prototype.seatXR.call(seat,eyes());
  fronts.cockpit=seat.cabin.rotation.y;assert.equal(seat.seatAngle,seat.cabin.rotation.y);
  const room=bay();MissionBay.prototype.align.call(room,xr);
  fronts.briefing=room.anchor.rotation.y;
  const deck=hangar(),spawn=deck.floor.yaw;FleetHangar.prototype.pose.call(deck,renderer,null,0,false,null);
  // Hangar heading h lies along world yaw -h; tracking turns reference space by -angleOffset.
  fronts.hangar=deck.angleOffset-spawn;
  const plate=card(),view=eyes();LoadingCard.prototype.place.call(plate,null,view);
  const center=view[0].matrixWorld.elements.slice(12,15).map((v,i)=>(v+view[1].matrixWorld.elements[12+i])/2);
  fronts.loading=Math.atan2(-(plate.anchor.position.x-center[0]),-(plate.anchor.position.z-center[2]));
  assert.ok(Math.abs(plate.anchor.position.y-center[1])<1e-9,'loading card stays at eye height');
  near(yawOf(plate.anchor.quaternion),fronts.loading,'loading card faces the pilot');
  const deckCard=new DeckCard();Object.assign(deckCard,card());
  DeckCard.prototype.draw.call(deckCard,renderer,null,{key:'card'});
  fronts.ravenLoading=Math.atan2(-(deckCard.anchor.position.x-deckCard.middle.x),-(deckCard.anchor.position.z-deckCard.middle.z));
  const title={attachXR(){},paintXR(){},xrInput(){},detachXR(){}};
  TitleFlight.prototype.waiting.call(title,renderer,null);
  fronts.title=title.standby.cabin.rotation.y;
  const plates=menu();rig.updateMatrixWorld(true);CockpitInstruments.prototype.placeMenu.call(plates,eyes());
  plates.cabin.add(plates.menu.mesh);plates.menu.mesh.updateMatrixWorld(true);
  fronts.menu=yawOf(plates.menu.mesh.getWorldQuaternion(new T.Quaternion()));
  assert.ok(plates.menu.mesh.quaternion.angleTo(new T.Quaternion())<TOLERANCE,'menu matches the seat front in the cockpit');
  plates.menu.mesh.removeFromParent();
  return fronts;
}
function expectFronts(expected,label){
  for(const [scene,yaw] of Object.entries(sceneFronts()))near(yaw,expected,`${label} ${scene}`);
}

test('every VR scene placed with the head turned +40° faces the aligned front, not the head',()=>{
  trackFrontSpace(space);head.yaw=40*DEG;head.pitch=0;
  expectFronts(0,'turned head');
  head.pitch=-25*DEG;expectFronts(0,'turned and lowered head');
  head.pitch=0;
});

test('「정면·높이 다시 맞추기」 makes the current head yaw the front; the headset reset returns it to 0',()=>{
  head.yaw=40*DEG;
  const epoch=frontEpoch();
  assert.equal(realignFront(xr),true);assert.ok(frontEpoch()!==epoch);
  near(frontYaw(xr),40*DEG,'aligned front');
  head.yaw=-10*DEG;expectFronts(40*DEG,'after realign');
  space.reset();
  near(frontYaw(xr),0,'after reset');
  head.yaw=40*DEG;expectFronts(0,'after reset');
  realignFront(xr);space=new Space();
  near(frontYaw(xr),0,'a new session space');
});

test('two sorties in a row keep the same cockpit front whatever the head does in between',()=>{
  trackFrontSpace(space);
  head.yaw=40*DEG;seat.seated=false;BattleView.prototype.seatXR.call(seat,eyes());
  const first=seat.seatAngle;
  head.yaw=-35*DEG;seat.seated=false;seat.seatAngle=0;BattleView.prototype.seatXR.call(seat,eyes());
  near(seat.seatAngle,first,'second sortie');near(first,0,'first sortie');
});

test('a seat taken with the head turned about the neck keeps the front-facing eye position',()=>{
  trackFrontSpace(space);
  for(const front of [0,30*DEG]){
    if(front){head.yaw=front;realignFront(xr);}
    head.yaw=front;head.pitch=0;seat.seated=false;BattleView.prototype.seatXR.call(seat,eyes());
    const facing=seat.cabin.position.clone();
    assert.ok(facing.distanceTo(headCenter())<1e-9,'a level head on the front seats at its own eye centre');
    for(const turn of [40,-40]){
      head.yaw=front+turn*DEG;seat.seated=false;BattleView.prototype.seatXR.call(seat,eyes());
      const distance=seat.cabin.position.distanceTo(facing);
      assert.ok(distance<.01,`turned ${turn}°: seat eye moved ${(distance*100).toFixed(2)} cm`);
      const room=bay();MissionBay.prototype.align.call(room,xr);
      assert.ok(room.anchor.position.distanceTo(facing)<.01,'briefing stand eye position');
    }
  }
  space.reset();head.yaw=0;
});

test('the loading card and menu follow the eyes’ parent transform without leaving the aligned front',()=>{
  trackFrontSpace(space);head.yaw=40*DEG;
  head.parent=new T.Group();head.parent.position.set(30,4,-12);head.parent.rotation.y=1.1;
  const plate=card();LoadingCard.prototype.place.call(plate,null,eyes());
  near(yawOf(plate.anchor.quaternion),1.1,'world loading card');
  assert.ok(Math.abs(plate.room.rotation.y-1.1)<TOLERANCE);
  head.parent=null;
});
