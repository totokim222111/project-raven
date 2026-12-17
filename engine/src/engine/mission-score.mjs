const scores=new WeakMap();
const storyCues={'radio/convoyEscape':12,'zone/relic':8};
const resolvedChase=new Set(['convoyCut','convoyCutLate','convoyDelivered']);
const probeInterval=.22,combatGrace=2.65;

function stateFor(run){
  let state=scores.get(run);
  if(!state||run.time<state.time){
    state={time:run.time,next:0,contacts:new Map(),combatAt:-Infinity,combat:false,boss:false,eventUntil:0,commitment:null};
    scores.set(run,state);
  }
  state.time=run.time;
  return state;
}
function contact(state,id){
  let signal=state.contacts.get(id);
  if(!signal){signal={visibleSince:Infinity,exchanged:-Infinity,boss:false};state.contacts.set(id,signal);}
  return signal;
}

// Only a real exchange with a particular hull is remembered. A spawn, a passing
// round elsewhere and firing into empty sky cannot open combat music.
export function hearScoreEvent(run,e){
  if(!run?.actor||!run.units)return;
  const state=stateFor(run);
  if(e.type==='radio'||e.type==='zone'){
    if(e.type==='radio'&&resolvedChase.has(e.key)&&state.eventKey==='radio/convoyEscape'){
      state.eventUntil=0;state.eventKey=null;
    }
    const key=e.type+'/'+(e.key??e.id);
    const discovery=e.type==='zone'&&run.stage.zones?.some(z=>z.id===e.id&&z.reward>0);
    const seconds=run.stage?.musicEvents?.[key]??storyCues[key]??(discovery?6:0);
    if(seconds>0&&!state.boss&&!state.commitment){state.eventKey=key;state.eventUntil=run.time+seconds;}
    return;
  }
  if(e.type==='destroy'||e.type==='formationClear'){
    state.contacts.delete(e.id);state.next=0;
    return;
  }
  if(e.type==='fire'){
    const front=run.story?.front,target=front&&run.target;
    if(target?.formation&&target.formation===front.id&&run.isThreat(target)&&Math.hypot(target.x-run.actor.x,target.z-run.actor.z)<190)
      state.commitment=front.id;
    return;
  }
  if(!['enemyFire','warning','bossFire','bossBeam','bossDash','counterAim','hit','hurt'].includes(e.type))return;
  if(e.type==='hurt'){
    // An incoming shot can survive its launcher and still pose an immediate local threat.
    if(e.id==='player'&&(!run.stage.encounters||state.commitment))state.combatAt=run.time;
    return;
  }
  if(!e.id)return;
  const unit=run.units.find(u=>u.id===e.id);
  if(!unit||unit.hp<=0||unit.departed||unit.barrier||unit.faction==='ally'||unit.faction==='neutral')return;
  if(run.stage.encounters&&!unit.spec.boss&&(unit.patrol||unit.station)&&!unit.formation&&e.type!=='hit'&&unit.hurt<=0)return;
  const p=run.actor,range=Math.hypot(unit.x-p.x,(unit.y+unit.center)-(p.y+p.center),unit.z-p.z);
  if(range>(unit.spec.boss?230:200))return;
  const signal=contact(state,unit.id);
  signal.exchanged=run.time;
  if(unit.spec.boss||unit.formation)state.next=0;
  if(!unit.formation&&!unit.spec.boss)state.combatAt=run.time;
  else if(e.type==='hit'&&unit.formation===run.story?.front?.id)state.commitment=unit.formation;
}

function probe(run,state){
  state.next=run.time+probeInterval;state.boss=false;state.combat=false;
  const pilot=run.actor;
  const visit=run.story?.front;
  if(visit?.id!==state.frontId){state.frontId=visit?.id;state.settled=Infinity;}
  if(visit){
    const passing=pilot.ab||pilot.abPhase==='charge'||(pilot.speedMps??0)>Math.max(15,run.frame.speed*.74);
    state.settled=passing?Infinity:Math.min(state.settled,run.time);
  }
  for(const u of run.units){
    let signal=state.contacts.get(u.id);
    if(u.hp<=0){if(signal)state.contacts.delete(u.id);continue;}
    if(u.departed||u.barrier||u.faction==='ally'||u.faction==='neutral')continue;
    const boss=!!u.spec.boss&&!u.spec.formationMid,engaged=run.isThreat(u);
    const front=u.formation&&run.story?.front?.id===u.formation?run.story.front:null;
    const objective=run.sector?.targets?.includes(u.id)&&u.waveId===run.sector?.id;
    if(run.stage.encounters&&!boss&&!front&&(u.station||u.patrol)&&!objective&&u.hurt<=0&&!(u.id===run.targetId&&run.aimTime>.8))continue;
    const reach=boss?(u.spec.boss.engageRange??155):Math.min(127,u.spec.volley?.reach??112);
    const range=Math.hypot(u.x-pilot.x,u.y+u.center-pilot.y-pilot.center,u.z-pilot.z);
    const exchange=signal&&run.time-signal.exchanged<1.8;
    if(boss&&signal?.boss&&engaged&&run.sector?.site&&(objective||run.sector.targets?.includes(u.id))&&
      Math.hypot(run.sector.site.x-pilot.x,run.sector.site.z-pilot.z)<245){state.boss=true;continue;}
    if(!engaged||range>reach+(boss?47:29)){
      if(signal){signal.boss=false;signal.visibleSince=Infinity;signal.exchanged=-Infinity;}
      continue;
    }
    if(boss&&signal?.boss){state.boss=true;continue;}
    const action=!!(u.aim||u.pattern||u.bossMotion||u.hurt>0||exchange);
    // Normal guards can be marked alert as soon as their wave spawns. Confirm
    // a sight line to the pilot across two consecutive sensor samples first.
    const visible=range<=reach&&!action&&(boss||!state.combat)&&run.visible(u,pilot);
    if(!visible&&!action){if(signal)signal.visibleSince=Infinity;continue;}
    signal=signal??contact(state,u.id);
    if(visible)signal.visibleSince=Math.min(signal.visibleSince,run.time);
    if(!action&&run.time-signal.visibleSince<(boss?.43:.66))continue;
    if(boss){signal.boss=true;state.boss=true;}
    else{
      if(front){
        // Passing a cordon under AB leaves its theme in reserve. A real attack commits immediately.
        const engagedTarget=run.hard&&u.id===run.targetId&&run.aimTime>.55;
        if(state.commitment!==front.id&&u.hurt<=0&&!engagedTarget&&run.time-state.settled<1.5)continue;
        state.commitment=front.id;
      }else if(objective&&run.sector.site)state.commitment=run.sector.id;
      state.combat=true;state.combatAt=run.time;
    }
  }
  if(state.commitment){
    const front=run.story?.front,site=run.sector?.site;
    const held=front?.id===state.commitment||
      run.sector?.id===state.commitment&&site&&Math.hypot(pilot.x-site.x,pilot.z-site.z)<215&&
      run.units.some(u=>u.hp>0&&!u.departed&&run.sector.targets.includes(u.id));
    if(!held){state.commitment=null;if(!state.combat)state.combatAt=-Infinity;}
  }
  if(state.boss||state.commitment){state.eventUntil=0;state.eventKey=null;}
}

export function missionScore(run,eventUntil=0){
  if(run.story?.flags.harmless)return 'patrol';
  const state=stateFor(run);
  if(run.time>=state.next)probe(run,state);
  if(state.boss)return 'boss';
  if(state.commitment)return 'combat';
  if(run.time<Math.max(state.eventUntil,eventUntil))return 'event';
  return state.combat||run.time-state.combatAt<combatGrace?'combat':'patrol';
}
