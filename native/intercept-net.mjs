// Return Line. The approach uses the combat body, including on a checkpoint
// restored in mid-flight. Flight state contains only numbers and plain points.
import {bearing,center,clamp,wallEntry,terrainHeight} from '../engine/space.mjs';
import {intercepts,takeLengths,reactions} from './return-log.mjs';

const staticTypes=new Set(['battery','jammer','lostAstra','relay','emitter','lifeboat','flagship','witness']);
const flying=u=>u?.hp>0&&!u.departed&&!u.departing;
const hostile=u=>flying(u)&&u.faction!=='ally'&&u.faction!=='neutral';
const eligible=u=>(u.spec.speed>0||u.type==='runner')&&!u.spec.giant&&!u.spec.fieldModel&&!u.emplacement&&!staticTypes.has(u.type)&&u.id!=='jepa-prophet'&&u.id!=='distant-63';
const clips=new Map(intercepts.map(x=>[x[0],x]));
const callSigns={'rx-contact':'외항 관제','net-contact':'경계기','net-lead':'요격 편대장','net-raven':'정찰기','net-late':'지역 관제',
  'net-zero':'식별 관제','net-split':'편대장','net-lost':'추적기','net-port':'외항 경비대','net-wing':'호위기','net-break':'요격기','net-pursuit':'추적기'};
export function transmission(r,key,source,incidental=true){
  const row=clips.get(key)??reactions[key],comms=r.comms;
  if(!row||!comms)return false;
  const takeId='sounding-'+key,silver=row[1]==='silverhand';
  return comms.offer({key,takeId,text:row[2],speaker:silver?'실버핸드':callSigns[key],
    speakerId:silver?'silverhand':'dan',face:null,image:null,team:silver?'ally':'enemy',hostile:!silver,
    color:silver?'#bde6dc':'#ffa47c',priority:incidental?1:7,incidental,sourceUnit:source?.id,
    duration:takeLengths[takeId],captionOnly:!takeLengths[takeId]});
}
function queue(r,key,source,delay=0,life=6){
  const net=r.route.interceptRadio;
  if(!net||net.sent.has(key)||!source)return;
  const at=r.time+delay;
  net.sent.add(key);net.waiting.push({key,source,at,until:at+life});
}
// A boost command by itself says nothing about what another pilot witnessed.
// At ignition, record an imminent crossing of the original position, then
// check actual displacement, damage and sight again after the crossing.
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function watchManeuver(r,net){
  const a=r.actor,o=center(a);
  let witness,nearest=112;
  for(const u of r.units){
    if(!hostile(u)||u.spec.boss||!eligible(u)||u.inbound)continue;
    const d=range(o,u);
    if(d<nearest&&r.visible(u,a)){nearest=d;witness=u;}
  }
  if(!witness)return;
  let crossing=Infinity;
  for(const p of r.projectiles??[]){
    if(p.owner!=='enemy')continue;
    const x=o.x-p.x,y=o.y-p.y,z=o.z-p.z;
    const t=(x*p.vx+y*p.vy+z*p.vz)/(p.vx*p.vx+p.vy*p.vy+p.vz*p.vz);
    if(t>.025&&t<.39&&t<=p.life&&Math.hypot(x-p.vx*t,y-p.vy*t,z-p.vz*t)<(a.radius??1.5)+.45)
      crossing=Math.min(crossing,t);
  }
  net.observe={at:r.time,origin:o,hp:a.hp,witness,nearest,crossing,yaw:witness.yaw};
}
function react(r,net){
  const test=net.observe;
  if(!test)return;
  const {witness:u,origin,hp,at,nearest,crossing,yaw}=test,a=r.actor,age=r.time-at;
  if(age>1.3||a.hp<hp||!hostile(u)||u.inbound){net.observe=null;return;}
  if(age<.16||!r.visible(u,a))return;
  const now=center(a),travel=range(origin,now),distance=range(now,u);
  const behind=(now.x-u.x)*Math.sin(yaw)-(now.z-u.z)*Math.cos(yaw)<0;
  const flanked=behind&&distance<30&&nearest-distance>4&&travel>7;
  const rushed=nearest>25&&distance<20&&travel>13&&nearest-distance>11;
  const avoided=age>=crossing+.055&&travel>4;
  if(!flanked&&!rushed&&!avoided)return;
  net.observe=null;
  queue(r,flanked?'net-lost':r.stage.episode>=13?'net-break':'net-pursuit',u,0,1.85);
}
export function monitor(r){
  const net=r.route.interceptRadio;
  if(net?.observe)react(r,net);
  if(!net||!net.waiting.length||r.comms.busy||r.time<net.next)return;
  for(let i=0;i<net.waiting.length;i++){
    const a=net.waiting[i];
    if(!hostile(a.source)||r.time>a.until){net.waiting.splice(i--,1);continue;}
    if(a.at>r.time)continue;
    net.waiting.splice(i,1);
    if(transmission(r,a.key,a.source)){
      net.next=r.time+2.5;
      if(a.key==='net-contact'||a.key==='net-zero'){
        const lead=r.units.find(u=>hostile(u)&&u.waveId===a.source.waveId&&u!==a.source);
        if(lead)queue(r,a.key==='net-zero'?'net-split':'net-lead',lead,2.6,4);
      }
    }
    break;
  }
}
export function listen(r,type,data){
  const net=r.route?.interceptRadio;
  if(!net)return;
  if(type==='boost'&&(data.kind==='qb'||data.kind==='ab')&&r.stage.episode>5)watchManeuver(r,net);
  if(type!=='destroy'||data.id===r.actor.id)return;
  for(const call of r.comms.queue)if(call.sourceUnit===data.id)r.comms.skip(call.key);
  const active=r.comms.active;
  if(active?.sourceUnit===data.id)r.comms.skip(active.key);
  const lost=r.units.find(u=>u.id===data.id);
  if(!lost||lost.faction!=='enemy'||!eligible(lost))return;
  if(r.campaignProfile?.loopCount>=3&&r.stage.episode===1&&reactions['rx-contact']&&!net.sent.has('rx-contact')){
    // The harbour controller sees the first loss; the downed pilot cannot speak.
    if(transmission(r,'rx-contact',null,false))net.sent.add('rx-contact');
  }
  const wing=r.units.find(u=>hostile(u)&&u.waveId===lost.waveId&&u!==lost&&!u.spec.boss&&eligible(u));
  if(wing){
    if(lost.spec.boss||lost.id===net.lead)queue(r,'net-wing',wing,.2,4);
  }
  net.down=r.time;
}

// Prefer a clear, oblique approach from beyond the field. Sweep a margin
// either side of the centre line, then try a steeper drop behind the port.
function course(r,u,index){
  const d={x:u.x,y:u.y,z:u.z};
  // A fleeing courier joins its moving route at the time it finishes approach.
  const span=(u.spec.boss?3.38:2.58)+.17*(index%4);
  if(u.type==='runner')Object.assign(d,{x:26*Math.sin(span*.18),y:16+5*Math.sin(span*.38),z:56-span*3.35});
  const radius=u.radius;
  const angle=bearing(r.actor,d)+(index%2?-1:1)*(.44+.19*(index%3));
  const distance=u.spec.boss?158:113+9*(index%4);
  const deck=terrainHeight(u,r.stage);
  if(Number.isFinite(deck))d.y=Math.max(d.y,deck);
  const grounded=d.y<=deck+.1&&u.spec.model!=='drone';
  const to={x:d.x,y:d.y+u.center,z:d.z};
  let start;
  for(const [turn,scale,lift] of [[0,1,1],[1.28,1,1],[-1.28,1,1],[0,.38,1.45],[0,0,1.6]]){
    const dx=Math.sin(angle+turn),dz=-Math.cos(angle+turn);
    const p={x:d.x+dx*distance*scale,z:d.z+dz*distance*scale,y:d.y+(grounded?58:76)*lift};
    const clear=side=>{
      const x=side*radius*dz*.72,z=-side*radius*dx*.72;
      return wallEntry({x:p.x+x,y:p.y+u.center,z:p.z+z},{x:to.x+x,y:to.y,z:to.z+z},r.stage)===Infinity;
    };
    if(clear(0)&&clear(1)&&clear(-1)){start=p;break;}
  }
  if(!start){
    // Covered berth. Approach from the longest unobstructed side under the roof.
    let best=0;
    for(let j=0;j<8;j++){
      const a=angle+j*Math.PI/4,dx=Math.sin(a)*66,dz=-Math.cos(a)*66;
      const reach=Math.min(1,wallEntry(to,{x:to.x+dx,y:to.y,z:to.z+dz},r.stage))-.07;
      if(reach>best){best=reach;start={x:d.x+dx*reach,z:d.z+dz*reach,y:d.y};}
    }
    if(!start)return null;
  }
  return {start,d,age:0,span,grounded};
}
function pose(u,p,t,dt){
  const q=1-(1-t)**1.6;
  const x=p.start.x+(p.d.x-p.start.x)*q,y=p.start.y+(p.d.y-p.start.y)*q,z=p.start.z+(p.d.z-p.start.z)*q;
  if(dt>0){u.vx=(x-u.x)/dt;u.vy=(y-u.y)/dt;u.vz=(z-u.z)/dt;}
  u.x=x;u.y=y;u.z=z;u.grounded=false;
}
export function receiveFlight(r,units){
  const s=r.route;
  if(!s?.director)return;
  let first=null;
  for(const [i,u] of units.entries()){
    if(!eligible(u)||!flying(u)||u.faction==='neutral'||u.inbound)continue;
    const p=course(r,u,i);
    if(!p)continue;
    u.inbound=p;
    if(u.type==='astral'){
      // The same pilot was just seen above the berth during the interception.
      const escort=r.units.find(v=>v.id==='distant-63'&&flying(v));
      if(escort){
        p.start={x:escort.x,y:escort.y+escort.center-u.center,z:escort.z};
        escort.departed=true;
      }
      p.span=2.36;
    }
    pose(u,p,0,0);p.yaw=u.yaw=bearing(u,p.d);
    if(hostile(u)&&!u.spec.boss)first??=u;
  }
  if(!first)return;
  const n=r.stage.episode;
  if(first.waveId==='quarantine'&&!s.director.fast){
    const lead=units.find(u=>u!==first&&eligible(u)&&hostile(u));
    s.interceptRadio.lead=lead?.id??first.id;
    for(const [key,source] of [['net-contact',first],['net-lead',lead]]){
      if(source&&transmission(r,key,source,false))s.interceptRadio.sent.add(key);
    }
    return;
  }
  s.interceptRadio.lead=first.id;
  const key=first.waveId==='horizon'?'net-port':n<7?'net-contact':n<19?'net-raven':n%2?'net-late':'net-zero';
  if(key==='net-port'&&!s.director.fast){
    if(!s.interceptRadio.sent.has(key)&&transmission(r,key,first,false))s.interceptRadio.sent.add(key);
  }else if(key!=='net-contact'&&!r.comms.busy&&!s.interceptRadio.sent.has(key)&&transmission(r,key,first,false)){
    s.interceptRadio.sent.add(key);
    const second=units.find(u=>u!==first&&eligible(u)&&hostile(u)&&!u.spec.boss);
    if(key==='net-zero'&&second)queue(r,'net-split',second,2.6,6);
  }else queue(r,key,first,.08,8);
}
export function approach(r,u,dt){
  const p=u.inbound;
  if(!p)return false;
  // A pilot intercepted on final approach breaks formation here, not at
  // the scripted landing mark. Stay on the surveyed corridor until inside.
  if(u.spec.ace&&u.spec.boss&&u.spec.frontGuard&&u.faction==='enemy'&&u.hp<u.maxHp&&!r.cinematic){
    const {x,z,ceiling}=r.stage.limits;
    if(Math.abs(u.x)<x-u.radius&&Math.abs(u.z)<z-u.radius&&u.y<ceiling-2*u.radius){
      u.inbound=null;u.sortieReady=true;u.entryAt=r.time;u.yaw=bearing(u,r.actor);
      u.vx=u.vy=u.vz=0;u.flight.climbUntil=r.time+.31;
      r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.cos(u.yaw)*u.flight.side,dz:Math.sin(u.yaw)*u.flight.side,approach:'break'});
      return false;
    }
  }
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  const before=p.age;
  p.age+=dt;
  const t=clamp(p.age/p.span,0,1);
  pose(u,p,t,dt);
  // Its own entrance picture needs a face: from that cut on it slides in looking at the pilot.
  if(r.route?.director?.film?.unit===u)p.faced=true;
  const turn=p.faced?1:clamp((t-.42)/.58,0,1),angle=bearing(u,r.actor)-p.yaw;
  u.yaw=p.yaw+Math.atan2(Math.sin(angle),Math.cos(angle))*turn*turn*(3-2*turn);
  if(!before||before<p.span*.67&&t>=.67){
    const flat=Math.max(1,Math.hypot(u.vx,u.vz));
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:u.vx/flat,dz:u.vz/flat,approach:before?'brake':'entry',heavy:!!u.spec.boss});
  }
  if(t>=1){
    Object.assign(u,p.d);
    u.inbound=null;u.grounded=p.grounded;u.vx=u.vy=u.vz=0;u.yaw=bearing(u,r.actor);
    u.cool=Math.max(.42,u.cool??0);
    if(p.grounded)r.emit('blast',{pos:{...p.d},owner:'enemy',ownerId:u.id,size:1.44,radius:2.6});
  }
  return true;
}

