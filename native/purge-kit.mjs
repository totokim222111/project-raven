// S17: the METR PURGE-07 frame, one definition for chapter 17 and every later meeting (23·27장 METR 계열, an arena).
// METR 소거 처분기 (PURGE-07) 〈공중 삭제 지휘 병기〉 follows the S17 three-view sheet
// (art-source/stage17/keyart/stage17-purge-sheet.png, candidate b), itself grown out of the original Super AI Wars
// regulation drone (pack/art/mech/regulation-drone.webp, P-13 (b): METR = original look-alikes): a wide armoured
// visor-helmet hull of matte black iron and dark navy plates with brushed gold trim and a gold balance-scale crest, one huge
// round camera eye under the heavy brow plate (cold white), a blue beacon lamp on top, a long deletion beam cannon slung
// under the hull (stacked emitter rings, a wide lens muzzle), a vertical halo ring of gold padlock emitter nodes behind it,
// shingled armour scales, four ducted hover thrusters and two main thrusters underneath, drone bay hatches on both flanks
// and radiator fin rows on the back. The body fills the 22 m hit sphere; the cannon reaches 29 m forward to its muzzle.
// While it charges the emitter rings burn red (danger); overheated, the radiator fins glow amber.
// The pieces join the hull's tinted batch (the same semi-real S2 combat finish, rim and wear). No human figure anywhere.
// A field that shows these frames awaits preparePurgeKit() before the traffic templates.
// Also here: the METR purge drone, the forced-shutdown bomber and the killswitch elite of chapter 17's waves.
import {enemies} from '../content/stages.mjs';
import {hullDesigns} from '../content/campaign/hulls.mjs';

export const purgeModel='rival-purge-07',purgeDroneModel='rival-purge-drone',purgeBomberModel='rival-purge-bomber',
  killswitchEliteModel='rival-killswitch-elite-17';
// sRGB, from the S17 sheet (원안 2.2 palette: storm slate, the drones' cold red scan for danger only).
export const purgePaint={iron:0x15181f,navy:0x1e2a4a,navyDeep:0x141c33,gold:0xc9a95a,goldBright:0xe2c47a,eye:0xeef6ff,
  beacon:0x38bdf8,steel:0x6b7380,glass:0x10141c,danger:0xef4444,heat:0xff9a3c,hover:0x7cc8ff,white:0xd8dde6,ceramic:0xc9c2b2};
// The hull unit is designRadius/1.65 = 13.3 m; the drawn body is about 22 m across (= the 11 m hit radius, S17-POLISH).
export const purgeSize={width:22,designRadius:22};
const hullScale=purgeSize.designRadius/1.65;
// Height of the hull centre over the unit origin (aerial base 1.06 x scale), its hit radius, the muzzle in hull units.
export const purgeCentre=1.06*hullScale,purgeRadius=11;
export const muzzleLocal={x:0,y:-.62,z:-2.2};
// The muzzle's world point for a unit (yaw: the hull's -z faces bearing(u, target)).
export function muzzleOf(u){
  const s=hullScale,yaw=u.yaw??0,f={x:Math.sin(yaw),z:-Math.cos(yaw)};
  return {x:u.x+f.x*(-muzzleLocal.z)*s,y:u.y+purgeCentre+muzzleLocal.y*s,z:u.z+f.z*(-muzzleLocal.z)*s};
}
let geometry=null,loading=null;
export const purgeKitReady=()=>Boolean(geometry);
export function preparePurgeKit(){
  loading??=import('../render/geometry.mjs').then(m=>{geometry=m;}).catch(error=>{loading=null;console.warn('PURGE-07 kit unavailable',error);});
  return loading;
}
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);
// The lens hull's workshop tones (iron joints, seal, steel, the warm bore) follow the sheet.
const tables={
  purge:{0x293640:0x15181f,0x17232d:0x0d1016,0x9babad:0x6b7380,0xffb97a:0xeef6ff},
  drone:{0x293640:0x15171d,0x17232d:0x0b0c10,0x9babad:0x3a3f4a,0xffb97a:0xef4444},
  elite:{0x293640:0x141c33,0x17232d:0x0d1324,0x9babad:0xd8dde6,0xffb97a:0x38bdf8},
};
const toned=Object.fromEntries(Object.entries(tables).map(([k,t])=>[k,Object.entries(t).map(([from,to])=>[rgb(Number(from)),rgb(to)])]));
function retone(root,key){
  root.traverse(mesh=>{
    const tint=mesh.isMesh&&mesh.geometry.attributes.tint;
    if(!tint)return;
    for(let i=0;i<tint.count;i++){
      const r=tint.getX(i),g=tint.getY(i),b=tint.getZ(i);
      for(const [from,to] of toned[key])if(Math.abs(from[0]-r)+Math.abs(from[1]-g)+Math.abs(from[2]-b)<1e-4){tint.setXYZ(i,...to);break;}
    }
    tint.needsUpdate=true;
  });
}
const fold=body=>{for(const c of body.children){if(c.isMesh||c.children.some(k=>k.isMesh))c.scale.setScalar(1e-4);if(c.userData?.role==='main'){c.userData.throatRadius=.001;}}};
// Hull units: -z is the front (the eye and the muzzle), +y up. 1 unit = hullScale metres (13.3 m).
// S17-POLISH: drawn to the hit radius (보이는 것 = 닿는 것): the armoured body sits inside the 11 m hit sphere round the hull
// centre (|p| <= 0.83 unit; the halo's lock nodes reach 0.9), only the long cannon reaches out under it to the muzzle
// that the beam leaves from (muzzleLocal, unchanged). Read at a distance as the sheet does: a LONG visor-helmet hull
// (navy brow plate with the big gold balance crest, one white camera eye), shingled armour scales down its back and flanks,
// chevron drone hatches, the gold padlock halo behind, four ducted hover thrusters and two main thrusters underneath.
const EMITTERS=7,emitterZ=k=>-.56-k*.19;
function dressPurge({root,body}){
  const dressing={pose:posePurge,halo:null,charge:null,heat:null,hover:[]};
  if(!geometry)return dressing;
  retone(root,'purge');
  fold(body);
  const {addBatch,node}=geometry,p=purgePaint;
  addBatch(body,b=>{
    // The long body: an iron keel, the navy hull over it, tapering to the tail.
    b.part('plate',0,-.12,.04,.86,.42,1.36,p.iron);
    b.part('plate',0,.04,.0,.98,.5,1.2,p.navy);
    b.part('plate',0,.0,.56,.74,.42,.42,p.navyDeep,.12);
    // The helmet brow: a wide navy visor plate leaning over the eye, a gold rim along its edge, a second plate behind it.
    b.part('plate',0,.27,-.38,1.04,.18,.56,p.navy,-.26);
    b.part('plate',0,.33,-.06,.9,.14,.4,p.navyDeep,-.1);
    b.part('plate',0,.205,-.665,.98,.035,.05,p.gold,-.26,0,0,.12);
    for(const sx of [-1,1])b.part('plate',sx*.5,.25,-.42,.04,.07,.52,p.gold,-.26,0,0,.12);
    // The balance-scale crest on the brow (large, a little self-lit so it reads across the arena): pillar, beam, two pans on
    // their cords, a base, laurel sprays to both sides.
    const cy=.27,cz=-.655,tilt=-.26;
    b.part('plate',0,cy+.02,cz,.035,.2,.02,p.goldBright,tilt,0,0,.3);
    b.part('plate',0,cy+.115,cz-.02,.36,.03,.02,p.goldBright,tilt,0,0,.3);
    b.part('plate',0,cy-.085,cz+.02,.14,.03,.02,p.goldBright,tilt,0,0,.3);
    b.part('round',0,cy+.14,cz-.025,.05,.02,.05,p.goldBright,Math.PI/2+tilt,0,0,.3);
    for(const sx of [-1,1]){
      b.link([sx*.17,cy+.115,cz-.03],[sx*.13,cy+.03,cz-.012],.008,p.goldBright,.008,.3);
      b.link([sx*.17,cy+.115,cz-.03],[sx*.21,cy+.03,cz-.012],.008,p.goldBright,.008,.3);
      b.part('round',sx*.17,cy+.025,cz-.012,.12,.015,.05,p.goldBright,Math.PI/2+tilt,0,0,.3);
      for(let k=0;k<5;k++)b.part('plate',sx*(.25+k*.042),cy-.06+k*.034,cz+.005,.045,.016,.012,p.gold,tilt,0,sx*(.5+k*.22),.2);
    }
    // The eye under the brow: a gold-ringed housing, a dark lens ring, the cold white iris.
    b.part('round',0,-.04,-.6,.5,.1,.5,p.gold,Math.PI/2);
    b.part('round',0,-.04,-.65,.4,.04,.4,p.glass,Math.PI/2);
    b.part('round',0,-.04,-.675,.27,.02,.27,p.eye,Math.PI/2,0,0,1);
    b.part('round',0,-.04,-.69,.11,.01,.11,0xffffff,Math.PI/2,0,0,1);
    for(const sx of [-1,1]){b.part('plate',sx*.34,.04,-.58,.18,.05,.04,p.beacon,0,0,0,.7);}
    // Shingled armour scales (비늘 판) down the back and the flanks: rows that overlap toward the tail, navy and the
    // sheet's pale ceramic, each with a gold lower edge.
    // The sheet's colour order: navy scales along the spine, a pale ceramic band down each upper flank, iron below.
    for(let r=0;r<4;r++)for(let k=-1;k<=1;k++){
      const z=-.02+r*.17,x=k*.27,col=k?(r%2?p.navyDeep:p.navy):(r%2?p.navy:p.navyDeep);
      b.part('plate',x,.31-r*.02,z,.27,.05,.2,col,.16);
      b.part('plate',x,.285-r*.02,z+.1,.25,.02,.02,p.gold,.16,0,0,.1);
    }
    for(const sx of [-1,1]){
      for(let r=0;r<2;r++)for(let k=0;k<4;k++){
        const z=-.32+k*.24,y=.16-r*.2,col=r?p.iron:(k%2?p.white:p.ceramic);
        b.part('plate',sx*(.5+r*.02),y,z,.05,.18,.26,col,0,0,sx*(.18+r*.1));
        b.part('plate',sx*(.515+r*.02),y-.09,z,.02,.02,.24,p.gold,0,0,sx*(.18+r*.1),.1);
      }
      // Drone bay hatches with gold chevrons (the sheet's side panels) under the scales.
      b.part('plate',sx*.47,-.2,.02,.06,.2,.5,p.iron);
      for(let k=0;k<3;k++){b.part('plate',sx*.505,-.25+k*.05,.02-.05,.02,.025,.14,p.goldBright,0,0,0,.15);
        b.part('plate',sx*.505,-.25+k*.05,.02+.05,.02,.025,.14,p.goldBright,0,0,0,.15);}
      b.part('plate',sx*.505,-.12,.02,.015,.015,.4,p.beacon,0,0,0,.7);
    }
    // Blue beacon and an antenna on top; radiator fin banks on the back (they glow amber when overheated: `heat`).
    b.part('round',0,.4,-.12,.14,.04,.14,p.steel);
    b.part('round',0,.46,-.12,.1,.1,.1,p.beacon,0,0,0,.95);
    b.link([.2,.38,.0],[.24,.62,.04],.018,p.steel);b.part('ball',.24,.63,.04,.05,.05,.05,p.gold);
    for(const sx of [-1,1])for(let k=0;k<6;k++)b.part('plate',sx*(.12+k*.055),.36,.5,.022,.16,.28,p.steel);
    // The cannon mount under the hull, the long barrel out to the muzzle with stacked emitter rings, the lens muzzle.
    b.part('plate',0,-.42,-.18,.34,.24,.56,p.iron);
    b.part('round',0,-.62,-1.28,.24,1.8,.24,p.steel,Math.PI/2);
    b.part('round',0,-.62,-.5,.32,.4,.32,p.navy,Math.PI/2);
    for(const sx of [-1,1])b.link([sx*.12,-.36,-.4],[sx*.09,-.55,-1.85],.035,p.gold);
    for(let k=0;k<EMITTERS;k++)b.part('round',0,-.62,emitterZ(k),.38,.07,.38,k%2?p.gold:p.iron,Math.PI/2);
    b.part('round',0,-.62,-2.1,.44,.16,.44,p.iron,Math.PI/2);
    b.part('round',0,-.62,-2.17,.34,.03,.34,p.glass,Math.PI/2);
    b.part('ring',0,-.62,-2.13,.66,.66,1.4,p.gold);
    // Two main thrusters low at the tail, blue glow (under-hull propulsion, with the hover ducts).
    for(const sx of [-1,1]){b.part('round',sx*.2,-.3,.66,.2,.16,.2,p.iron,Math.PI/2);b.part('round',sx*.2,-.3,.745,.15,.02,.15,p.hover,Math.PI/2,0,0,.9);}
  });
  // The charge: the emitter rings and the muzzle burn red while the beam charges (danger).
  const charge=node(body,0,0,0);charge.name='purge-charge';charge.visible=false;
  addBatch(charge,b=>{
    for(let k=0;k<EMITTERS;k++)b.part('round',0,-.62,emitterZ(k),.4,.05,.4,p.danger,Math.PI/2,0,0,1);
    b.part('round',0,-.62,-2.19,.32,.02,.32,p.danger,Math.PI/2,0,0,1);
  });
  dressing.charge=charge;
  // Overheat: the radiator fins and the barrel glow amber (the four-second opening).
  const heat=node(body,0,0,0);heat.name='purge-heat';heat.visible=false;
  addBatch(heat,b=>{
    for(const sx of [-1,1])for(let k=0;k<6;k++)b.part('plate',sx*(.12+k*.055),.37,.5,.026,.12,.25,p.heat,0,0,0,1);
    b.part('round',0,-.62,-1.28,.26,1.6,.26,p.heat,Math.PI/2,0,0,.6);
  });
  dressing.heat=heat;
  // The halo of gold padlock emitter nodes behind the hull (it turns slowly; faster while charging).
  const halo=node(body,0,.1,.62);halo.name='purge-halo';
  addBatch(halo,b=>{
    b.part('ring',0,0,0,1.72,1.72,1.6,p.iron);
    b.part('ring',0,0,0,1.6,1.6,.8,p.gold);
    for(let k=0;k<10;k++){const a=k/10*Math.PI*2,x=Math.sin(a)*.69,y=Math.cos(a)*.69;
      b.part('plate',x,y,0,.13,.12,.07,p.gold,0,0,-a,.08);
      // The shackle: a gold U over the lock body, standing out from the ring.
      const ox=Math.sin(a),oy=Math.cos(a);
      for(const s2 of [-1,1])b.part('box',x+ox*.08+Math.cos(a)*s2*.04,y+oy*.08-Math.sin(a)*s2*.04,0,.018,.06,.02,p.goldBright,0,0,-a);
      b.part('box',x+ox*.115,y+oy*.115,0,.1,.018,.02,p.goldBright,0,0,-a);
      b.part('plate',x,y,-.04,.035,.035,.01,0x0b0c10,0,0,-a);
      const a2=a+Math.PI/10;b.part('plate',Math.sin(a2)*.69,Math.cos(a2)*.69,-.02,.035,.12,.02,p.beacon,0,0,-a2,.8);}
  });
  dressing.halo=halo;
  // Four ducted hover thrusters underneath with blue glow discs.
  for(const [x,z] of [[-.38,-.3],[.38,-.3],[-.38,.36],[.38,.36]]){
    const ring=node(body,x,-.4,z);ring.name='purge-hover';
    addBatch(ring,b=>{b.part('ring',0,0,0,.62,.62,1.6,p.steel,Math.PI/2);b.part('round',0,-.01,0,.2,.05,.2,p.iron);
      b.part('round',0,-.04,0,.22,.015,.22,p.hover,0,0,0,.85);for(let k=0;k<4;k++)b.part('plate',0,.01,0,.24,.02,.025,p.iron,0,k*Math.PI/4);
      for(let k=0;k<4;k++)b.part('plate',Math.sin(k*Math.PI/2)*.27,0,Math.cos(k*Math.PI/2)*.27,.05,.05,.05,p.gold,0,k*Math.PI/2);});
    dressing.hover.push(ring);
  }
  return dressing;
}
// The halo turns, the hover rings sway, the charge and the heat show the cannon's state.
function posePurge(d,c,u,time){
  const charging=u.purgeCharge>0,hot=u.purgeHot===true;
  if(d.halo)d.halo.rotation.z=time*(charging?.9:.18);
  for(const [i,ring] of d.hover.entries()){ring.rotation.x=Math.sin(time*1.3+i)*.06;ring.rotation.z=Math.cos(time*1.1+i*.7)*.06;}
  if(d.charge){d.charge.visible=charging;if(charging){const k=.98+.04*Math.sin(time*30);d.charge.scale.set(k,k,1);}}
  if(d.heat)d.heat.visible=hot;
}
// METR 삭제 드론: the lens hull in matte black with one crimson scan eye (원안 'matte-black crimson-eyed purge drones').
function dressDrone({root,body}){
  if(!geometry)return null;
  retone(root,'drone');
  const {addBatch}=geometry,p=purgePaint;
  addBatch(body,b=>{
    b.part('ring',0,.02,0,2.2,2.2,1.0,p.iron,Math.PI/2);
    b.part('round',0,-.05,-.74,.9,.14,.9,0x0b0c10,Math.PI/2);
    b.part('round',0,-.05,-.82,.46,.06,.46,p.danger,Math.PI/2,0,0,.9);
    for(let k=0;k<4;k++){const a=k*Math.PI/2+.4;b.part('fin',Math.sin(a)*.95,0,Math.cos(a)*.95,.36,.05,.46,0x2a2f38,0,a,0);}
  });
  return null;
}
// 강제 종료 폭격기: the parcel hull, heavier, black with two bomb pods and a red bay lamp.
function dressBomber({root,body}){
  if(!geometry)return null;
  retone(root,'drone');
  const {addBatch}=geometry,p=purgePaint;
  addBatch(body,b=>{
    b.part('plate',0,.1,0,2.3,.5,1.9,p.iron);
    for(const sx of [-1,1]){b.part('round',sx*.62,-.42,.0,.42,1.5,.42,0x23262e,Math.PI/2);b.part('round',sx*.62,-.42,-.78,.3,.1,.3,p.danger,Math.PI/2,0,0,.85);}
    b.part('plate',0,-.24,.0,.8,.1,.8,0x0b0c10);
    b.part('plate',0,.38,-.6,1.2,.05,.2,p.gold,0,0,0,.1);
  });
  return null;
}
// 킬스위치 정예기: the bastion hull in navy and white with a sapphire visor and a beacon (원작 규정 감시 드론 계열).
function dressElite({root,body}){
  if(!geometry)return null;
  retone(root,'elite');
  const {addBatch}=geometry,p=purgePaint;
  addBatch(body,b=>{
    b.part('round',0,1.18,-.05,.24,.16,.24,p.beacon,0,0,0,.95);
    b.part('plate',0,.92,-.52,.9,.14,.08,p.beacon,0,0,0,.85);
    b.part('ring',0,.6,.62,1.8,1.8,1.0,p.gold);
  });
  return null;
}
const register=(id,design)=>{if(!hullDesigns[id])hullDesigns[id]=design;};
register(purgeModel,{id:'purge-07',shape:'lens',paint:purgePaint.navy,trim:purgePaint.gold,light:purgePaint.eye,radius:purgeSize.designRadius,dress:dressPurge});
register(purgeDroneModel,{id:'purge-drone',shape:'lens',paint:0x15171d,trim:0x2a2f38,light:purgePaint.danger,radius:2.4,dress:dressDrone});
register(purgeBomberModel,{id:'purge-bomber',shape:'parcel',paint:0x1a1c22,trim:0x3a3f4a,light:purgePaint.danger,radius:5.4,dress:dressBomber});
register(killswitchEliteModel,{id:'killswitch-elite',shape:'bastion',paint:purgePaint.navy,trim:purgePaint.white,light:purgePaint.beacon,radius:4.2,dress:dressElite});

// --- the frame (one definition) -----------------------------------------------------------------------------------------
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.67,rotation:[]},{at:.33,rotation:[]}]};
// 원안 3: AP 26,500, ACS 2,900. The registry bossBalance row scales the AP (tier 0 = spec-type).
export const purgeFrame=(rest={})=>({...enemies.spam,guard:null,fieldBoss:false,boss:emptyBoss,name:'METR 소거 처분기',model:purgeModel,
  hp:26500,stability:2900,speed:18,center:purgeCentre,radius:purgeRadius,hullScale:1,staggerDuration:2.2,directMultiplier:1.2,
  impactRecovery:520,markerColor:0xe8f4ff,volley:null,unarmed:true,flightRole:'fixed',altitude:0,...rest});
// 원안 3: ① 강제 소거 직격 빔 (1,600, aimed at the dome; a pilot standing in the line takes it, the dome none),
// ② 360도 삭제 펄스 링 (380), ③ 삭제 드론 4기 주기적 재소환. Brief S17 4: 5 s charge -> broken by the body (or an EMP)
// -> 4 s overheat (the damage window). Without an EMP part on the pilot's side the EMP stays a data slot (`emp.part`).
export const purgeRules={
  // The pilot who stands in the line takes the 원안 1,600 under its '실드 전개 시 피해 75% 경감' (400): the frame's shield field
  // is what the key art shows flaring against the beam. The dome then takes nothing.
  beam:{name:'강제 소거 직격 빔',charge:5,lock:1.2,fire:1.1,damage:1600,blocked:.25,impact:420,radius:2.4,dome:20},
  overheat:{name:'과열',seconds:4},
  cool:2.4,
  pulse:{name:'360도 삭제 펄스 링',tell:1.0,damage:380,impact:150,speed:46,reach:150,height:5,every:[0,9,7],double:.65},
  summon:{count:4,every:45,cap:4,first:24},
  // Seconds from one charge's end (overheat or cool done) to the next charge, by phase.
  cycle:[7.5,6,5],
  // Damage taken outside the overheat (the armoured hull and the closed vents) and inside it.
  armor:{closed:.34,open:1},
  // Phase 3 moves to a new station after every overheat, faster (still under the 43.4 m/s cap); a charge never waits more
  // than `settle` seconds for the station.
  hover:{low:78,high:96,speed:16,fast:30,settle:7},descent:{from:300,rate:30},
  emp:{part:'emp-01',interrupt:true},
};
export const purgeInk=purgePaint;
