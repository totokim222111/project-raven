import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {bearing,center,clamp,distance,horizontal,wrap} from '../dist/src/engine/space.mjs';

const alive=u=>u.hp>0;
const fire=slot=>[0,1,2,3].map(i=>i===slot);
const rest=()=>({...idleInput()});
function aim(r,i,p){
  const a=center(r.actor),flat=horizontal(a,p);
  i.lookX=clamp(wrap(bearing(a,p)-r.view.yaw),-.16,.16);
  i.lookY=clamp(Math.atan2(p.y-a.y,flat)-r.view.pitch,-.12,.12);
  return Math.hypot(i.lookX,i.lookY)<.07;
}
function move(r,i,p,stop=0){
  const delta=wrap(bearing(r.actor,p)-r.view.yaw);
  const pace=clamp((horizontal(r.actor,p)-stop)/5,0,1);
  i.x=Math.sin(delta)*pace;i.z=Math.cos(delta)*pace;
}
function shoot(r,i,u,slot,stop){
  if(!u)return;
  const on=aim(r,i,center(u)),d=distance(center(r.actor),center(u));
  if(stop!=null)move(r,i,u,stop);
  if(on&&(stop==null||d<18))i.fire=fire(slot);
}

function movement(r,i,state){
  const mark=r.guide;
  if(!mark)return;
  aim(r,i,{...mark,y:r.actor.y+r.actor.center});
  if(mark.height){
    const d=horizontal(r.actor,mark);
    const lift=r.actor.y<19&&d<36&&(r.actor.en>r.frame.en*.22||state.lift);
    if(lift&&r.actor.en>r.frame.en*.15)state.lift=true;
    if(r.actor.y>=19)state.lift=false;
    i.fly=lift;
    if(r.actor.y>=16.4||d>18)move(r,i,mark);
    return;
  }
  move(r,i,mark);
  if((r.training.qb??0)<3&&r.actor.grounded&&r.actor.en>=r.frame.qb.cost&&
    r.time>=(state.nextBoost??0)&&horizontal(r.actor,mark)>9){
    i.qb=true;state.nextBoost=r.time+.8;
  }
}

function locking(r,i,state){
  const living=r.units.filter(alive),s=r.training;
  if(!living.length)return;
  if(!s.soft){if(aim(r,i,center(living[0]))&&r.fireControl.phase==='ready')i.fire=fire(0);return;}
  const target=r.target;
  if(!target||!r.hard){
    const next=living.find(u=>u.id==='lock-1')??living[0];
    if(r.hard){i.lock=true;return;}
    if(aim(r,i,center(next))&&target===next)i.lock=true;
    return;
  }
  if(!(s.switches>=3&&s.left&&s.right)){
    if(r.time>(state.nextCycle??0)&&r.fireControl.phase==='ready'){
      const delta=wrap(bearing(r.actor,target));
      i.cycle=delta<-.8?1:delta>.8?-1:s.left?1:-1;
      state.nextCycle=r.time+.45;
    }
  }else if(r.fireControl.phase==='ready')i.fire=fire(0);
}

function evade(r,i,state){
  const attack=r.training.attack,a=r.actor;
  if(attack&&attack!==state.attack&&r.time>=attack.at-attack.weapon.windup+.13){
    i.x=a.x>8?-1:1;i.qb=true;
    state.attack=attack;state.dodge=i.x;state.until=attack.at+(attack.weapon.kind==='proximity'?3.8:1.6);
  }
  if(r.time<state.until)i.x=state.dodge;
  else move(r,i,{x:0,z:55},1);
  i.repair=a.hp<a.maxHp*.45;
}

function stagger(r,i){
  const [a,b]=r.units;
  if(!r.training.direct&&alive(a)){
    const on=aim(r,i,center(a)),d=horizontal(r.actor,a);
    move(r,i,{x:a.x-11,z:a.z+4},.5);
    if(on&&d<22)i.fire=fire(a.stagger>0?1:0);
    return;
  }
  if(!alive(b))return;
  const p={x:b.x+19,z:b.z+3},on=aim(r,i,center(b));
  move(r,i,p,.5);
  if(on&&r.actor.x>b.x+13)i.fire=fire(0);
}

function weakPoints(r,i){
  if(!r.training.scan)i.scan=true;
  const u=r.units.find(alive);
  if(!u)return;
  if(u.id==='kinetic')shoot(r,i,u,0);
  if(u.id==='explosive'){
    const on=aim(r,i,center(u));
    if(on&&r.target===u)i.fire=fire(2);
  }
  if(u.id==='acs'){
    const on=aim(r,i,center(u)),d=horizontal(r.actor,u);
    move(r,i,u,9);
    if(on&&d<13)i.fire=fire(1);
  }
}

function pursuit(r,i,state){
  const u=r.units[0],a=r.actor;
  const d=distance(center(a),center(u)),entries=r.training.entries??0;
  if(entries>=2){if(a.ab)i.ab=true;shoot(r,i,u,0);return;}
  if(d<40&&entries===1&&state.recede!==false){state.recede=true;if(a.ab)i.ab=true;return;}
  if(d>47&&state.recede)state.recede=false;
  if(state.recede)return;
  const point={...center(u),x:u.x+u.vx*.52,z:u.z+u.vz*.52};
  const on=aim(r,i,point);
  i.z=1;
  if(on&&!a.ab&&a.abPhase!=='charge'&&a.en>r.frame.en*.5&&d>40)i.ab=true;
}

function melee(r,i){
  const u=r.units.find(u=>alive(u)&&!r.training.melee.has(u.id));
  const combo=!r.training.combo&&r.units.find(u=>u.id==='ground'&&alive(u));
  const target=combo||u;
  if(!target)return;
  if(target.y>10)i.fly=r.actor.y<target.y-1&&r.actor.en>r.frame.en*.15;
  shoot(r,i,target,1,8);
}

function hoverPractice(r,i,state){
  if(r.time<.7){i.fly=true;return;}
  if(r.time<.83)return;
  if(!r.training.captured){if(!state.started)i.fly=state.started=true;return;}
  if(!r.training.evaded){i.qb=true;i.x=1;return;}
  if(r.training.hold>=3&&!state.released)i.fly=state.released=true;
}

const pilots={ 'tr-01':movement,'tr-02':locking,'tr-03':evade,'tr-04':stagger,
  'tr-05':weakPoints,'tr-06':pursuit,'tr-07':melee,'tr-08':hoverPractice };
export function trainingInput(run,state){
  const i=rest();
  if(!run.combatComplete)pilots[run.stage.trainingId](run,i,state);
  return salvoTrigger(run,i); // WEAPON-CLASS: guided triggers are held until the salvo is charged, then released
}
export function flyTraining(run,active=true,observe=()=>{}){
  const state={};
  while(run.status==='active'&&run.time<125){
    run.step(active?trainingInput(run,state):rest(),1/60);
    for(const event of run.drain())observe(event);
  }
  return run;
}
