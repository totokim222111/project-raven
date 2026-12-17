// S15 chapter 15 test pilot: the same inputs a player has (no teleport, no forced damage).
// Farm: fight the nearest awake surveillance drone, scan a beacon when its signal is near (chapter-entry run), otherwise fly
// the avenue's middle to the basin gate; dock at the supply point.
// Basin (180 s): keep moving on a wide circle round JEPA with a slow weave; as a strike ring closes on the pilot (0.25~0.6 s
// left) quick-boost across the line of flight; climb over a warned lattice (or step into the cell's middle); fire at JEPA
// once in a while (it reads every round). Escape: down the canyon's middle at full boost, side-stepping the orbital rings.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
// Map knowledge the page can read too (no dist imports: the capture runs this source inline).
const origin=850,basin={x:0,z:origin-820,r:300,ward:292,floor:10},canyonFrom=1120,canyonTo=1660,exitLine=1590;
const farm=s=>s<=40?0:s<=440?20*(s-40)/400:s<=480?20:20-6*clamp((s-480)/40,0,1);
const canyonX=s=>s<=canyonFrom?0:46*Math.sin(clamp((s-canyonFrom)/(canyonTo-canyonFrom),0,1)*Math.PI*1.6);
const canyonAt=s=>s<=canyonFrom?14:s>=1580?-40:14-54*(s-canyonFrom)/(1580-canyonFrom);
const station=p=>origin-p.z;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const strikeRadius=7.5,cell=54,wallHeight=16,wallHalf=3.5;
function prophetPilotInput(run,state){
  const a=run.actor,v=run.view,t=run.time,z=run.zones,s=run.prophet;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.42&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const steer=(p,{boost=true}={})=>{
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=p.height-a.y;
    face(yaw,Math.atan2(dy,Math.max(15,d)));
    move(yaw,Math.min(1,d/7));
    i.fly=dy>1.2||state.stalled&&d>2;
    if(a.ab&&(d<37||Math.abs(angle(yaw-v.yaw))>.52||i.fly))i.z=-1;
    if(boost&&d>92&&a.abPhase==='idle'&&a.en>a.maxEn*.62&&!i.fly&&Math.abs(i.lookX)<.045)i.ab=true;
  };
  const aim=u=>{
    const d=range(a,u),velocity=u.travelVelocity??{x:0,y:0,z:0},lead=Math.min(.16,d/590);
    const p={x:u.x+velocity.x*lead,z:u.z+velocity.z*lead};
    face(heading(a,p),Math.atan2(u.y+u.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
    if((Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,u)){
      const reach=Math.hypot(d,u.y+u.center-a.y-2.45);
      i.fire=[reach<143,reach<28,reach<139,reach<129];
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
    }
  };
  const fight=u=>{
    aim(u);
    if(a.ab){i.z=-1;return;}
    const d=range(a,u),yaw=heading(a,u),drift=.35*Math.sign(Math.sin(t*.5));
    const forward=clamp((d-24)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,zz=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-zz),Math.min(1,Math.hypot(x,zz)));
    i.fly=u.y+2-a.y>3&&a.en>a.maxEn*.22;
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(s?.escape)return escape(run,state,i,{face,move,steer});
  if(s?.clockAt!=null)return survive(run,state,i,{face,move,aim});
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  const st=station(a);
  // A beacon's signal nearby: scan for it (the chapter-entry run takes the optional row).
  if(!state.fast&&!z.has('prophet-b')&&run.stage.mission.interaction?.(run)==='scan')i.interactHeld=true;
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&u.faction!=='ally'&&u.type!=='jepa'&&run.visible(a,u)&&range(a,u)<110&&(u.awake||u.squadron);
  const foes=run.units.filter(usable).sort((u,w)=>Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a));
  if(foes[0]&&!z.has('prophet-b')){fight(foes[0]);return i;}
  // Beacons off the avenue: a short detour (chapter-entry run) until the three are read.
  if(!state.fast&&s&&s.beacons.size<3){
    const left=run.stage.mission.beaconSites?.filter(b=>!s.beacons.has(b.id)&&station(b)>st-30&&station(b)<st+110);
    if(left?.length){const b=left[0];steer({x:b.x,z:b.z,height:b.top+8},{boost:false});return i;}
  }
  // The supply point before the gate (once), then into the basin.
  const port=run.stage.services.find(sv=>sv.id==='prophet-survival-service');
  if(port&&!state.skipSupply&&!s?.supplied&&run.checkpointId!=='prophet-survival-supply'&&st<port.z*-1+origin+40){
    steer({x:port.x,z:port.z,height:port.height+4},{boost:range(a,port)>140});return i;
  }
  const n=Math.min(600,st+50);
  steer({x:clamp(a.x*.5,-24,24),z:origin-n,height:farm(Math.min(n,520))+12});
  return i;
}
// The 180 s: a wide weaving circle round JEPA; quick boosts across a closing ring; climbing over the lattice.
function survive(run,state,i,{face,move,aim}){
  const a=run.actor,t=run.time,s=run.prophet,u=run.units.find(w=>w.id==='prophet-jepa'&&!w.departed);
  const ground=basin.floor+4*(Math.hypot(a.x-basin.x,a.z-basin.z)/basin.r)**2;
  // The lattice: above the walls while it is warned and firing (or into the cell's middle when low on EN).
  const L=s.lattice;
  if(L&&!state.noEvade&&t<L.until+.1){
    const fx=((a.x-L.ox)%cell+cell)%cell,fz=((a.z-L.oz)%cell+cell)%cell;
    const onLine=Math.min(fx,cell-fx)<wallHalf+3||Math.min(fz,cell-fz)<wallHalf+3;
    if(a.en>run.frame.qb.cost*.6||a.y-ground>wallHeight)i.fly=a.y-ground<wallHeight+6;
    else if(onLine){const cx=L.ox+(Math.floor((a.x-L.ox)/cell)+.5)*cell,cz=L.oz+(Math.floor((a.z-L.oz)/cell)+.5)*cell;
      const yaw=heading(a,{x:cx,z:cz});move(yaw,1);if(u)aim(u);return i;}
  }
  // A closing ring on the pilot: quick-boost across the line of flight (0.25~0.6 s before it lands).
  if(!state.noEvade&&a.qbLock<=0&&!a.stagger&&(a.en>=run.frame.qb.cost||run.frame.qb.cost===0)){
    for(const k of s.strikes??[]){
      if(k.fired)continue;
      const left=k.fire-t,vx=a.travelVelocity?.x??0,vz=a.travelVelocity?.z??0;
      const there={x:a.x+vx*Math.max(0,left),z:a.z+vz*Math.max(0,left)};
      if(left>.6||left<.12||range(there,k.point)>strikeRadius+5)continue;
      // Across the velocity, away from the ring's centre.
      const along=Math.atan2(vx,-vz),side=Math.sign((a.x-k.point.x)*Math.cos(along)+(a.z-k.point.z)*Math.sin(along))||(state.side=-(state.side??1));
      const escape=along+side*Math.PI/2;
      i.x=Math.sin(escape-run.view.yaw);i.z=Math.cos(escape-run.view.yaw);i.qb=true;i.ab=false;state.dodged=k.id;
      if(u)aim(u);i.fire=[false,false,false,false];
      return i;
    }
  }
  // The circle: radius 150~200 round the basin centre, the direction weaving every few seconds; boost on long legs.
  const rr=Math.hypot(a.x-basin.x,a.z-basin.z),phi=Math.atan2(a.x-basin.x,a.z-basin.z);
  if(Math.sin(t*.31+(state.seed??0))>.97)state.turn=-(state.turn??1);
  const dirn=state.turn??1,want=150+40*Math.sin(t*.17);
  const tangent=phi+dirn*Math.PI/2,radial=clamp((want-rr)/40,-1,1);
  let x=Math.sin(tangent)+Math.sin(phi)*radial,zz=Math.cos(tangent)+Math.cos(phi)*radial;
  const weave=Math.sin(t*1.3)*.45;x+=Math.cos(tangent)*weave;zz-=Math.sin(tangent)*weave;
  const yaw=Math.atan2(x,-zz);
  move(yaw,1);
  // Fire at JEPA now and then (every round is read); otherwise look where it goes.
  if(u&&(Math.sin(t*.4)>.6||!s.t03Asked))aim(u);else face(yaw,0);
  if(!state.noEvade&&a.y-ground>3&&!(L&&t<L.until))i.fly=false;
  return i;
}
// The 45 s: down the canyon's middle at full boost; side-step a ring that closes on the line.
function escape(run,state,i,{face,move,steer}){
  const a=run.actor,t=run.time,s=run.prophet,st=station(a);
  if(!state.noEvade&&a.qbLock<=0&&!a.stagger&&a.en>=run.frame.qb.cost){
    for(const k of s.strikes??[]){
      if(k.fired)continue;
      const left=k.fire-t,vx=a.travelVelocity?.x??0,vz=a.travelVelocity?.z??0;
      const there={x:a.x+vx*Math.max(0,left),z:a.z+vz*Math.max(0,left)};
      if(left>.6||left<.12||range(there,k.point)>strikeRadius+5)continue;
      const along=Math.atan2(vx,-vz),side=Math.sign(canyonX(st)-a.x)||1;
      const out=along+side*Math.PI/2;
      i.x=Math.sin(out-run.view.yaw);i.z=Math.cos(out-run.view.yaw);i.qb=true;i.ab=false;
      return i;
    }
  }
  const n=Math.min(canyonTo-20,st+60);
  const p={x:canyonX(n),z:origin-n,height:Math.max(canyonAt(n),canyonAt(st))+10};
  if(st<canyonFrom-20)p.x=clamp(p.x,-30,30);
  steer(p);
  return i;
}
export const prophetPilot=(run,state,...rest)=>{
  const input=prophetPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
