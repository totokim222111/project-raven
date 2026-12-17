// S15 chapter 15 combat: the polar server farm's surveillance drones and the 180 s survival against JEPA (P-05 (a): the
// chapter is a survival chapter; JEPA cannot be broken in chapter 15 and is not a boss to beat).
//   ① 미래 좌표 선제 포격 (원안 620): JEPA reads the pilot's velocity and lays the EM impact ring where it will be 0.8 s from
//     now; the gravity beam lands there when the ring closes. A sharp turn, a brake or a jump inside those 0.8 s beats it.
//     From 60 s every third strike is a line of three (each read afresh, 0.3 s apart).
//   ② 3중 기하학 파동 격자 (120 s, matched to T-06; readiness 어긋남 표 15): three warned lattices of laser walls along a 54 m
//     grid, 16 m high; a frame inside a cell or above the walls is safe.
//   ③ 토큰 조준 무효화: every round that reaches JEPA is read: a locked round is dodged (a short slide, the HUD lock stays the
//     pilot's), an unlocked one is refracted by the prediction barrier; neither deals damage (원안 '100% 회피·굴절').
//   ④ 150 s 직관 회피 각성 (P-09 (a)): game time slows for a moment as a warned strike closes on the pilot (the head keeps the
//     camera; nothing turns the view), the quick boost costs no EN, and JEPA's predictions fall behind (Δ0.04 s).
// Fairness: every hit is announced 0.8 s (strikes) or 1.2 s (lattice) before by its world mark and the HUD lock warning; no
// unwarned damage exists in the survival or the escape. One hit is 620 / 720 (under the bosses' 30 % of AP).
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {bearing,center,clamp,horizontal,worldMeters} from '../engine/space.mjs';
import {jepaCentre,jepaFrame,jepaRadius,jepaRules,polarDroneModel} from './jepa-kit.mjs';
import {basin,canyon,canyonX,groundHeight,rOf,station} from './prophet-layout.mjs';

export const jepaId='prophet-jepa';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s15-t'+String(n).padStart(2,'0'));

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 2.1 has no numbers for the surveillance drones: chapter 13/14's recon scale.
export const droneVolley=shot(85,98,300,28,{count:2,interval:.16,windup:.55});
export const prophetEnemies={
  drone:frame('drone','극지 감시 드론',polarDroneModel,1500,380,{center:1.8,radius:2.4,speed:20,cycle:2.5,range:48,volley:droneVolley,damage:85}),
  jepa:jepaFrame(),
};
// 원안 '선봉 정찰기 수당 +50,000' is the bounty ceiling (registry).
export const prophetBounties={drone:2500,jepa:0};
export const survivalRules={
  seconds:180,awaken:150,
  // The clock lines (원안 T-04 60 s, T-05 90 s, T-06 120 s; T-07 · T-08 at 150 s; T-09 at 180 s).
  lines:{4:60,5:90,6:120},
  // Seconds between strikes by phase start: opening, the 60 s pressure, the lattice phase, the awakening.
  cadence:[[0,3.0],[60,2.5],[120,3.4],[150,2.1]],
  first:2.4,volleyFrom:60,volleyEvery:3,volleyGap:.3,
  latticeAt:[124,133,142],latticeGap:1.9,
  t03Fallback:24,
  hover:{low:62,high:92,near:80,far:150,speed:18,limit:226},
  descent:{from:300,rate:34},depart:{rate:32,gone:330},
  slow:{scale:.42,seconds:.55,window:.32,margin:6,awaken:1.0},
  escape:{seconds:45,cadence:2.6,first:3.5,high:420},
};
const R=jepaRules,S=survivalRules;
export const clockOf=r=>r.prophet?.clockAt!=null?r.time-r.prophet.clockAt:null;
const cadenceAt=c=>S.cadence.reduce((v,[at,gap])=>c>=at?gap:v,S.cadence[0][1]);
export const eyeOf=u=>({x:u.x,y:u.y+jepaCentre,z:u.z});

// --- zone A ---------------------------------------------------------------------------------------------------------------
export function dronePilot(r,u,dt){
  const a=r.actor;
  if(!u.awake){
    const near=Math.abs(station(u)-station(a))<(u.wakeRange??190)||u.hurt>0;
    if(!near){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);u.y=(u.home?.y??u.y)+Math.sin(r.time*1.4+u.seed)*.6;return;}
    u.awake=r.time;
  }
  flyEnemy(r,u,dt);
  updateVolley(r,u,dt,droneVolley);
}

// --- JEPA's body ----------------------------------------------------------------------------------------------------------
// It descends from the cloud (T-02), hovers 62~92 m over the snow 80~150 m from the pilot inside the basin, slides aside
// when a locked round is read, rises to orbit when the 180 s are up.
export function jepaPilot(r,u,dt){
  const a=r.actor,s=r.prophet,t=r.time,x=u.x,y=u.y,z=u.z;
  if(!s){u.vx=u.vy=u.vz=0;return true;}
  // The frame the wave just stood up: down from the cloud (not on a resume).
  if(!u.prophetUp){u.prophetUp=true;u.untargetable=false;if(!s.resumed){u.descending=true;u.y=basin.floor+S.descent.from;}else u.y=basin.floor+S.hover.high;}
  u.yaw=bearing(u,a);
  if(u.jepaDepart){
    u.y+=S.depart.rate*dt;u.vy=S.depart.rate;u.vx=u.vz=0;u.untargetable=true;
    if(u.y>basin.floor+S.depart.gone){u.departed=true;u.departing=false;}
    return true;
  }
  if(u.descending){
    const goal=basin.floor+S.hover.high;
    u.y=Math.max(goal,u.y-S.descent.rate*dt);u.vx=u.vz=0;u.vy=-S.descent.rate;
    if(u.y<=goal+.01){u.descending=false;u.vy=0;r.emit('prophetArrive',{id:u.id,pos:eyeOf(u)});}
    return true;
  }
  // A read round: a short slide aside (14 m/s, under the speed cap; no teleport).
  const d=u.jepaDodge;
  if(d&&t-d.at<R.dodge.seconds){
    const k=R.dodge.slide/R.dodge.seconds;u.x+=d.dir.x*k*dt;u.z+=d.dir.z*k*dt;
  }else{
    const range=horizontal(u,a),face=Math.atan2(a.x-u.x,u.z-a.z);
    const want=range<S.hover.near?-1:range>S.hover.far?1:0;
    const side=Math.sin(t*.13+u.seed)*.6;
    let vx=(Math.sin(face)*want+Math.cos(face)*side)*S.hover.speed,vz=(-Math.cos(face)*want+Math.sin(face)*side)*S.hover.speed;
    u.x+=vx*dt;u.z+=vz*dt;
  }
  // Inside the basin (it watches from over the snowfield) and at its hover height.
  const rr=rOf(u);
  if(rr>S.hover.limit){u.x=basin.x+(u.x-basin.x)*S.hover.limit/rr;u.z=basin.z+(u.z-basin.z)*S.hover.limit/rr;}
  const lift=basin.floor+S.hover.low+(S.hover.high-S.hover.low)*(.5+.5*Math.sin(t*.21+u.seed));
  u.y+=clamp(lift-u.y,-6*dt,6*dt);
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
  u.jepaCharge=Math.max(0,(u.jepaCharge??0)-dt*1.6);
  return true;
}
// ③ A round that reached JEPA (sortie hit -> mission.damage): read and dodged (locked) or refracted (unlocked).
export function readRound(r,u,ctx){
  const s=r.prophet,a=r.actor,t=r.time;
  const locked=r.target===u&&(r.hard||r.fireControl?.engaged);
  // The barrier point that faces the shooter (the hit carries the shooter's position as its source).
  const e=eyeOf(u),src=ctx?.source&&Number.isFinite(ctx.source.x)?ctx.source:center(a);
  const dx=src.x-e.x,dy=src.y-e.y,dz=src.z-e.z,len=Math.max(1e-6,Math.hypot(dx,dy,dz)),k=(jepaRadius+1)/len;
  const pos={x:e.x+dx*k,y:e.y+dy*k,z:e.z+dz*k};
  if(locked){
    if(!(u.jepaDodge&&t-u.jepaDodge.at<R.dodge.seconds)){
      const away=Math.atan2(u.x-a.x,a.z-u.z),side=(s.dodges=(s.dodges??0)+1)%2?1:-1;
      u.jepaDodge={at:t,dir:{x:Math.cos(away)*side,z:Math.sin(away)*side}};
    }
    r.emit('prophetDodge',{id:u.id,pos:eyeOf(u)});
  }else r.emit('prophetRefract',{id:u.id,pos,normal:{x:pos.x-u.x,y:pos.y-u.y-jepaCentre,z:pos.z-u.z}});
  s.reads=(s.reads??0)+1;
  return locked?'dodge':'refract';
}

// --- ① strikes ------------------------------------------------------------------------------------------------------------
// The point the pilot's velocity reaches `lead` seconds from now (on the ground), held inside the ward; after the
// awakening the reading falls behind (it lands short of the pilot's path and scatters).
export function predictPoint(r,lead=R.predict.lead,error=false){
  const a=r.actor,v=a.travelVelocity??{x:a.vx??0,y:0,z:a.vz??0};
  let lx=v.x*lead,lz=v.z*lead;
  const len=Math.hypot(lx,lz),max=R.predict.maxLead;
  if(len>max){lx*=max/len;lz*=max/len;}
  let x=a.x+lx,z=a.z+lz;
  if(error){
    const k=R.error.behind;x-=lx*k;z-=lz*k;
    const ang=(r.prophet.errors=(r.prophet.errors??0)+1)*2.39996,spread=R.error.scatter;
    x+=Math.cos(ang)*spread;z+=Math.sin(ang)*spread;
  }
  return {x,y:groundHeight(x,z),z};
}
function holdInside(p,r){
  if(r.prophet?.escape)return p;
  const rr=Math.hypot(p.x-basin.x,p.z-basin.z),max=basin.ward-4;
  if(rr>max){p.x=basin.x+(p.x-basin.x)*max/rr;p.z=basin.z+(p.z-basin.z)*max/rr;p.y=groundHeight(p.x,p.z);}
  return p;
}
export function beginStrike(r,u,kind='predict'){
  const s=r.prophet,t=r.time,c=R.predict;
  const point=holdInside(predictPoint(r,c.lead,Boolean(s.error&&!s.escape)),r);
  const strike={id:'prophet-strike-'+(s.serial=(s.serial??0)+1),kind,at:t,fire:t+c.lead,point,fired:false,hit:false};
  (s.strikes??=[]).push(strike);
  if(u){u.attackWarningUntil=Math.max(u.attackWarningUntil??0,strike.fire);u.jepaCharge=1;}
  r.emit('warning',{id:jepaId,kind:'mortar',name:c.name,pos:point,windup:c.lead,announcedDamage:c.damage});
  r.emit('prophetPredict',{id:strike.id,pos:point,fire:strike.fire,seconds:c.lead,error:Boolean(s.error&&!s.escape)});
  if(s.error&&!s.escape&&!s.errorShown){s.errorShown=t;r.emit('prophetError',{id:jepaId,pos:point,delta:R.error.delta});}
  return strike;
}
// A strike lands when its ring closes: the beam column (7.5 m, 14 m high) hits a frame inside it once.
export function advanceStrikes(r){
  const s=r.prophet,a=r.actor,t=r.time,c=R.predict;
  if(!s?.strikes?.length)return;
  s.strikes=s.strikes.filter(k=>t-k.fire<.8);
  for(const k of s.strikes){
    if(k.fired||t<k.fire)continue;
    k.fired=true;
    const u=contact(r,jepaId),from=s.escape?{x:k.point.x+40,y:basin.floor+S.escape.high,z:k.point.z-60}:u&&!u.departed?eyeOf(u):{x:k.point.x,y:k.point.y+300,z:k.point.z};
    r.emit('prophetBeam',{id:k.id,pos:k.point,from});
    r.emit('enemyFire',{id:jepaId,pos:from,dir:{x:0,y:-1,z:0},action:'mortar'});
    if(a.hp>0&&horizontal(k.point,a)<=c.radius+(a.radius??2)*.5&&a.y-k.point.y<c.height){
      k.hit=true;
      const cast={received:0,at:k.fire,weapon:{kind:'mortar'}};
      r.hit(a,c.damage,c.impact,'enemy',center(a),1,'blast',{x:k.point.x,y:k.point.y+2,z:k.point.z},{bossAttack:cast},jepaId);
      s.strikeHits=(s.strikeHits??0)+1;
    }
  }
}
// --- ② the lattice --------------------------------------------------------------------------------------------------------
export function beginLattice(r,u){
  const s=r.prophet,t=r.time,c=R.lattice,a=r.actor,n=(s.lattices??0)+1;
  // The grid is laid off the pilot: the pilot starts between lines (a cell), the walls cut where it would go.
  const ox=a.x+c.cell*(.5+.17*n),oz=a.z+c.cell*(.5-.13*n);
  s.lattice={n,at:t,fire:t+c.tell,until:t+c.tell+c.fire,ox,oz,hit:false};s.lattices=n;
  if(u){u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);u.jepaCharge=1;}
  r.emit('warning',{id:jepaId,kind:'sweep',name:c.name,pos:{x:a.x,y:a.y,z:a.z},windup:c.tell,announcedDamage:c.damage});
  r.emit('prophetLattice',{id:jepaId,n,pos:{x:ox,y:groundHeight(ox,oz),z:oz},fire:t+c.tell});
}
export const onLine=(lattice,p,half=jepaRules.lattice.half)=>{
  const c=jepaRules.lattice.cell,fx=((p.x-lattice.ox)%c+c)%c,fz=((p.z-lattice.oz)%c+c)%c;
  return Math.min(fx,c-fx)<half||Math.min(fz,c-fz)<half;
};
export function advanceLattice(r){
  const s=r.prophet,L=s?.lattice,a=r.actor,t=r.time,c=R.lattice;
  if(!L)return;
  if(t>=L.until+.4){s.lattice=null;return;}
  if(t<L.fire||L.hit||t>L.until)return;
  if(!L.fired){L.fired=true;r.emit('prophetLatticeFire',{id:jepaId,n:L.n,pos:{x:L.ox,y:0,z:L.oz}});r.emit('enemyFire',{id:jepaId,pos:center(a),dir:{x:0,y:-1,z:0},action:'sweep'});}
  const g=groundHeight(a.x,a.z);
  if(a.hp>0&&a.y-g<c.height&&onLine(L,a,c.half+(a.radius??2)*.4)&&horizontal(a,{x:L.ox,z:L.oz})<c.reach*3){
    L.hit=true;
    const cast={received:0,at:L.fire,weapon:{kind:'sweep'}};
    r.hit(a,c.damage,c.impact,'enemy',center(a),1,'beam',{x:a.x,y:g+1,z:a.z},{bossAttack:cast},jepaId);
    s.latticeHits=(s.latticeHits??0)+1;
  }
}
// --- the survival clock ---------------------------------------------------------------------------------------------------
// Called every frame from the chapter while the clock runs (and in the escape for the orbital strikes).
export function advanceSurvival(r,u,dt){
  const s=r.prophet,t=r.time,c=clockOf(r);
  if(c==null)return;
  if(!s.escape&&c<S.seconds){
    s.nextStrike??=s.clockAt+S.first;
    if(s.volley?.left>0&&t>=s.volley.next){beginStrike(r,u,'volley');s.volley.left--;s.volley.next=t+S.volleyGap;}
    const latticeDue=S.latticeAt.find(at=>c>=at&&!(s.latticeDone??[]).includes(at));
    if(latticeDue!=null&&!s.lattice){(s.latticeDone??=[]).push(latticeDue);beginLattice(r,u);s.nextStrike=Math.max(s.nextStrike,t+S.latticeGap);}
    else if(t>=s.nextStrike&&!(s.lattice&&t<s.lattice.until)){
      s.strikeCount=(s.strikeCount??0)+1;
      beginStrike(r,u);
      if(c>=S.volleyFrom&&c<S.latticeAt[0]-4&&s.strikeCount%S.volleyEvery===0)s.volley={left:2,next:t+S.volleyGap};
      s.nextStrike=t+cadenceAt(c);
    }
  }
  if(s.escape&&!s.escape.done){
    s.escape.next??=s.escape.opened+S.escape.first;
    if(t>=s.escape.next){beginStrike(r,null,'orbital');s.escape.next=t+S.escape.cadence;}
  }
  advanceStrikes(r);
  advanceLattice(r);
}
// ④ P-09 (a): only game time slows. A warned strike about to land on the pilot (or the awakening itself) holds the clock
// at 0.42 for 0.55 s of game time; the camera, the head and the view are never moved by it.
export function slowScale(r){
  const s=r.prophet;
  return s?.slowUntil>r.time?S.slow.scale:1;
}
export function watchSlow(r){
  const s=r.prophet,a=r.actor,t=r.time;
  if(!s?.awakened||s.escape)return;
  for(const k of s.strikes??[]){
    if(k.fired||k.slowed)continue;
    const left=k.fire-t;
    if(left>0&&left<=S.slow.window&&horizontal(k.point,a)<R.predict.radius+S.slow.margin){
      k.slowed=true;s.slowUntil=Math.max(s.slowUntil??0,t+S.slow.seconds);s.slows=(s.slows??0)+1;
      r.emit('prophetSlow',{id:k.id,pos:k.point,seconds:S.slow.seconds});
    }
  }
}
export const prophetRules=S;
export {canyon,canyonX};
