// Cinematics share a clock with the sortie. No camera transform is sent to XR.
// A cold start is a briefing. Resumed fights keep their exact checkpoint state.
import {approach,monitor,transmission,receiveFlight} from './intercept-net.mjs';
import {berthZ,ferryMotion} from './vessel-support.mjs';
import {center,clamp,wallEntry} from '../engine/space.mjs';
import {beginHush,headline,skipHush,tickHush} from './boss-hush.mjs';

const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const lerp=(a,b,t)=>a+(b-a)*t;
const alive=u=>u.hp>0&&!u.departed;
const shots=new Set([1,6,7,9,11,13,14,15,27,28,29]);
function play(r,kind,duration,unit=null){
  const s=r.route;
  s.director.film={kind,duration,age:0,unit,armed:false};
  r.cinematicSkipped=false;
}
export function board(r,record,retry=false){
  const s=r.route;
  if(!s||s.director)return;
  s.interceptRadio={sent:new Set(),waiting:[],next:0,down:-Infinity,dash:-Infinity};
  s.director={film:null,seen:new Set(),fast:!!record||retry};
  if(!record)receiveFlight(r,r.units);
  if(s.director.fast)return;
  const first=r.stage.episode===1;
  // Existing calls stay on the same caption / audio lane, including subtitles only routes.
  const key=s.plan.atStartFor?.(s.branch)??s.plan.atStart;
  const line='s'+String(r.stage.episode).padStart(2,'0')+'-'+key;
  if(key&&r.stage.radio[line]){
    s.director.opening=line;
    if(r.stage.radio[line][4])r.comms.prefetch?.('sounding-'+line);
  }
  play(r,'chart',first?13.8:6.2);
}
export function arrivalShot(r,units){
  const s=r.route,d=s?.director,n=r.stage.episode;
  if(!d||d.fast||d.film)return;
  beginHush(r,units);
  // Every headline boss gets a cut on a flat screen. Armoured line units keep theirs only in the
  // listed ports, and so does the headset: a cut there would hold the seat, so it gets the sound alone.
  const rival=(shots.has(n)||!d.seated?units.find(headline):null)??(shots.has(n)?units.find(u=>u.inbound&&u.spec.boss&&u.faction==='enemy'):null);
  // The Leviathan's heart sits inside the hull. No camera out here can see it.
  if(!rival||rival.type==='heart'||d.seen.has(rival.id)||r.units.some(u=>u.faction==='enemy'&&alive(u)&&!units.includes(u)&&!u.spec.fieldModel))return;
  d.seen.add(rival.id);
  play(r,'arrival',rival.type==='astral'?1.94:3.02,rival);
}
export function directStep(r,s){
  const d=s.director,n=r.stage.episode;
  if(!d||!s.step)return;
  if(s.step.cut){
    play(r,'interception',s.step.seconds);
    return;
  }
  if(d.fast)return;
  if(n===7&&s.step.id==='outriders')play(r,'rescue',3.6,s.astra);
  if(n===22&&s.index===1)play(r,'evidence',3.1);
  if(n===30&&s.step.observe&&s.index===s.steps.length-1)play(r,'crossing',s.step.seconds);
  if(n===1&&s.step.line==='k')play(r,'manifest',s.step.seconds);
}
export function tickDirection(r,input,dt){
  const s=r.route,d=s?.director;
  if(!d)return false;
  d.seated=!!input.xrInput;
  tickHush(r,dt);
  const film=d.film;
  if(!film){monitor(r);return false;}
  const first=r.stage.episode===1;
  const {kind}=film;
  const live=kind==='interception'||kind==='manifest'||kind==='crossing';
  const press=!!input.fire?.[0];
  if(!press)film.armed=true;
  const skip=input.skipCinematic||film.armed&&press&&film.age>.28;
  if(skip&&press)s.consumed='right';
  const last=film.age;
  film.age+=dt;
  if(live){
    film.age=s.elapsed+dt;
    if(skip){
      const boss=kind==='interception';
      const keys=boss?['s28-td','s28-te','s28-tf']:kind==='crossing'?['s30-'+s.step.line]:['s01-k'];
      for(const key of keys)r.comms.skip(key);
      s.callAt=null;
      if(boss){s.executed=s.veto=s.limit=s.foundered=true;}
      s.since=r.time-s.step.seconds;
      r.cinematicSkipped=true;
    }
    return false;
  }
  // Only the cast in frame moves. No hidden combat, mission timers or damage.
  if(kind==='chart'){
    if(!s.started&&d.opening&&last<.44&&film.age>=.44){s.started=true;r.radio(d.opening);}
    if(first&&last<5.85&&film.age>=5.85)transmission(r,'net-order',null,false);
  }
  if(kind==='rescue'&&s.callAt!=null){
    r.radio('s07-g');s.callAt=null;
  }
  if(kind==='arrival'){
    for(const u of r.units)if(alive(u)&&u.inbound)approach(r,u,dt);
  }
  if(skip||film.age>=film.duration){
    if(skip){
      r.cinematicSkipped=true;
      if(kind==='arrival')skipHush(r);
      if(kind==='chart'&&d.opening){
        r.comms.skip(d.opening);r.comms.skip('net-order');s.started=true;
      }
    }
    d.film=null;
  }
  return true;
}
export function finishDirection(s){
  if(s.director)s.director.film=null;
}
const camera=(x,y,z,tx,ty,tz,fov)=>({x,y,z,aim:{x:tx,y:ty,z:tz},fov});
function shot(a,b,t){
  const v=a.map((x,i)=>lerp(x,b[i],t));
  return camera(...v);
}
// Wide shot, focal length and the side of the second cut are tied to the port.
// Coordinates are relative to the pilot. The last two numbers are lens and cut.
const entrances=[
  null,null,
  [-26,39,12,  0,18,-69,41, 1],  // sluice III
  [ 21,18, 6,  5,13,-39,45,-1],  // projector
  [  6,48,17,  0,19,-69,57,-1],  // stereo inspection
  [ 24,15,15,  7, 8,-50,39, 1],  // southern fairway
  [-16,27, 8, -1,37,-162,32,1],  // lighthouse
  [ 13,24, 8,  9, 7,-81,42,-1],
  [  1,83,11,  0, 1,-104,56,1],
  [-24,33, 6,  8,21,-102,43,1],
  [  4,64,16,  0, 6,-99,55,-1],
  [ 25,36,12,-24, 8,-91,49,-1],
  [-10,13,16,  0,26,-91,48, 1],
  [ 26,42, 5, -8, 8,-100,49,-1],
  [  0,57,22,  0,12,-93,52, 1],
  [-16,19, 8,  3,19,-90,47, 1],
  [  9,24,16, -7,22,-120,43,-1],
  [-31,24, 3, -2,27,-125,44, 1],
  [  2,15,19,  0,23,-100,53,-1],
  [ 25,48, 7,  0,10,-93,54,-1],
  [-19,12,11,  0,16,-131,40,1],
  [-34,42, 5, -6,22,-105,46,1],
  [ 19,18,10, -8,12,-83,41,-1],
  [  2,67, 7,  0,11,-107,53,1],
  [-27,23,14,  8,19,-114,44,1],
  [  8,14, 7, -4,11,-63,40,-1],
  [-27,55,12,  0,14,-102,51,1],
  [ 14,35,16,-12,13,-100,44,-1],
  [ -6,14,22,  0,43,-135,56,1],
  [-23,42,12,  9,15,-111,48,1],
  [  0,11,15,  0,11,-120,38,-1],
];
function openingTrack(r){
  const a=r.actor,n=r.stage.episode;
  const [x,y,z,tx,ty,tz,lens,side]=entrances[n];
  const wide=[a.x+x,a.y+y,a.z+z,a.x+tx,a.y+ty,a.z+tz,lens];
  const end=[a.x+x*.72+side*3,a.y+y*.82,a.z+z-7,a.x+tx,a.y+ty*.93,a.z+tz,lens-3];
  // Test the whole dolly before playback, including both frame edges.
  // The shot is cached on this reel. Never steer a live camera around a wall.
  const field=r.stage.sightline??r.stage;
  function clear(from,to,subject){
    const p=shot(from,to,0),q=shot(from,to,1);
    if(wallEntry(p,q,field)<1)return false;
    for(const t of [0,.5,1]){
      const view=shot(from,to,t);
      for(const dx of [-.85,0,.85]){
        if(wallEntry(view,{x:subject.x+dx,y:subject.y,z:subject.z},field,subject.id)<.984)return false;
      }
    }
    return true;
  }
  if(wallEntry(shot(wide,end,0),shot(wide,end,1),field)<1){
    wide[1]=a.y+66;end[1]=a.y+55;
  }
  // The archive spine, the floodlit inland dock and the two closing
  // gates are part of the scene itself. Frame them before the first input.
  const inserts={
    13:[[18,8,5,0,3,-24,39],[14,6,3,0,3,-24,36]],
    17:[[22,32,-46,0,35,-86,47],[15,36,-49,0,38,-86,44]],
    18:[[-11,5,44,0,21,-14,45],[-7,7,39,0,20,-14,43]],
    20:[[-10,3,68,20,11,-63,48],[-6,4,62,20,11,-63,46]],
    22:[[-7,8,45,-27,13,-6,41],[-9,6,38,-26,12,-9,40]],
    24:[[12,12,42,0,13,-65,49],[7,10,34,0,14,-65,46]],
    26:[[-10,6,59,0,25,-24,48],[-6,5,52,0,25,-24,46]],
    28:[[12,7,64,0,30,-39,46],[6,8,59,0,30,-39,43]],
    30:[[6,3,64,0,5,-58,36],[2,3,55,0,5,-58,33]]
  };
  const insert=inserts[n];
  if(insert&&wallEntry(shot(...insert,0),shot(...insert,1),field)>=1)return [wide,end,...insert];
  const first=r.route.step?.site;
  // Work lights and controls enter the frame from the same side as the route.
  if(first&&!first.passive&&[2,3,5,7,8,10,11,13,16,19,21,25,27,29].includes(n)){
    const c=Math.cos(first.yaw??0),s=Math.sin(first.yaw??0);
    const subject={...first,y:first.y+.55};
    for(const d of [side,-side]){
      const pose=(u,v,h,f)=>[first.x+c*d*u+s*v,first.y+h,first.z+c*v-s*d*u,subject.x,subject.y,subject.z,f];
      const from=pose(7.6,10.1,2.7,39),to=pose(4.3,9,1.3,36);
      if(clear(from,to,subject))return [wide,end,from,to];
    }
  }
  const subject={x:a.x,y:a.y+2.42,z:a.z};
  for(const d of [side,-side,0]){
    const pose=(u,h,z,look)=>[a.x+d*u,a.y+h,a.z+z,a.x-d*.74,subject.y,a.z-look,38];
    const from=pose(8,n%3===0?4.9:1.42,8.4,1.86),to=pose(5.6,2.53,8.5,1);
    if(clear(from,to,subject))return [wide,end,from,to];
  }
  return [wide,end];
}
function departure(r,f,t){
  const [a,b,c,d]=f.track??=openingTrack(r);
  const splice=3.54;
  if(!c)return shot(a,b,ease(t/f.duration));
  return t<splice?shot(a,b,ease(t/splice)):shot(c,d,ease((t-splice)/(f.duration-splice)));
}
export function filmCamera(r){
  const s=r.route,f=s?.director?.film;
  if(!f)return null;
  const t=f.age,p=ease(t/f.duration),n=r.stage.episode;
  if(f.kind==='interception'){
    const c={fov:46,aim:{}};
    s.step.camera({position:{set(x,y,z){Object.assign(c,{x,y,z});}}},
      {set(x,y,z){Object.assign(c.aim,{x,y,z});}},t,s.hitAt);
    return c;
  }
  if(f.kind==='crossing'){
    const a=r.actor,side=s.branch==='sovereign'?-1:1;
    return camera(a.x+side*(6+13*p),a.y+2+10*p,a.z+10+14*p,a.x,a.y+4.5,a.z-4*p,42);
  }
  if(f.kind==='manifest'){
    const z=berthZ+ferryMotion(r,s).z;
    return camera(19-p*8,6+p*2,z+30-p*4,0,5.1,z,34);
  }
  if(f.kind==='rescue'){
    const u=f.unit;
    return camera(u.x+5.4-3.7*p,u.y+2.75+.96*p,u.z+12.7-2.12*p,u.x-.48,u.y+3.32,u.z,36);
  }
  if(f.kind==='evidence'){
    const o=s.steps[0].site;
    return camera(o.x+5.6-p*2,o.y+3.1,o.z+6.1-p*1.5,o.x,o.y,o.z,36);
  }
  if(f.kind==='arrival'){
    // A headline hull fills the frame from the first moment, seen from below against the sky.
    const u=f.unit,o=center(u),near=r.route.hush?.cast.includes(u),distance=near?lerp(5.4,3.9,p)*Math.max(4.3,u.radius):lerp(75,22,p);
    const dx=r.actor.x-u.x,dz=r.actor.z-u.z,flat=Math.hypot(dx,dz)||1;
    const side=near?lerp(-.3,.2,p)*distance:lerp(-19,9,p),drop=near?lerp(.38,.13,p)*distance:lerp(24,5,p);
    return camera(o.x+(dx*distance-dz*side)/flat,Math.max(2,o.y-drop),o.z+(dz*distance+dx*side)/flat,
      o.x,o.y+.25,o.z,lerp(41,34,p));
  }
  if(n===1){
    if(t<4.65)return shot([42,65,46,2,1,-22,48],[23,53,32,0,1,-17,44],t/4.65);
    if(t<9.7)return shot([-11,3.9,9,1,5,-13,36],[-5.7,3.2,7.4,1,4.7,-14,34],(t-4.65)/5.05);
    return shot([8,3.3,56,-2,4,48,44],[6.6,3.7,55,-2.7,4.3,48,41],(t-9.7)/4.1);
  }
  return departure(r,f,t);
}

