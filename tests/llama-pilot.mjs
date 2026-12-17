// S9-D: A-06 test pilot. The A-05 pattern (flight pilot, hard lock on the duellist, the shared arsenal dodge) plus
// a quick boost on Llama's own tells, as the chapter 9 pilot does: the bazooka, the carpet and the free volley.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {bearing,center,clamp,horizontal,wrap} from '../dist/src/engine/space.mjs';
import {flightPilot} from '../engine/tools/flight-pilot.mjs';
import {evadeBossFire} from './combat-pilot.mjs';

function llamaPilotInput(run,state){
  const input=flightPilot(run,'fast',state),a=run.actor,boss=run.boss;
  if(!boss)return input;
  if(!run.fireControl.engaged&&run.fireControl.phase!=='ready')input.fire[0]=false;
  if(run.target!==boss||!run.fireControl.engaged){
    input.lock=run.target===boss?!run.hard:Boolean(run.hard&&run.target);
    input.lookX=clamp(wrap(bearing(a,boss)-run.view.yaw),-.08,.08);
    input.lookY=clamp(Math.atan2(center(boss).y-center(a).y,horizontal(a,boss))-run.view.pitch,-.05,.05);
    input.x=.12;input.z=.8;
  }
  // Charged weapons (PL-03, LR-05, RG-01) let go at a full charge, as the measuring pilots do.
  for(const [slot,weapon] of run.frame.weapons.entries())
    if(input.fire[slot]&&weapon.part?.charged&&run.mounts[slot].charge>.78)input.fire[slot]=false;
  evadeBossFire(run,input,state);
  const attack=boss.arkAttack,t=run.time;
  // React 0.30 s or more after the tell starts (the same human delay as the measuring pilots).
  const lead=attack?.kind==='volley'?.34:.26;
  if(attack&&!state.noEvade&&attack.at-t<lead&&attack.at>=t&&t-(attack.started??=t)>=.30-1e-8&&
     a.en>=run.frame.qb.cost&&a.qbLock<=0&&!a.stagger){
    state.side=-(state.side??1);
    input.x=state.side;input.z=0;input.qb=true;input.ab=false;
  }
  return input;
}

export const llamaPilot=(run,...rest)=>salvoTrigger(run,llamaPilotInput(run,...rest));
