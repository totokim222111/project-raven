import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {bearing,center,clamp,horizontal,wrap} from '../dist/src/engine/space.mjs';
import {flightPilot} from '../engine/tools/flight-pilot.mjs';
import {evadeBossFire} from './combat-pilot.mjs';

function qwenPilotInput(run,state){
  const input=flightPilot(run,'fast',state),a=run.actor,boss=run.boss;
  // WEAPON-CLASS: the salvo charge takes the locks, so the pilot no longer waits for the FCS missile lock.
  if(!run.fireControl.engaged&&run.fireControl.phase!=='ready')input.fire[0]=false;
  if(run.target!==boss||!run.fireControl.engaged){
    input.lock=run.target===boss?!run.hard:Boolean(run.hard&&run.target);
    input.lookX=clamp(wrap(bearing(a,boss)-run.view.yaw),-.08,.08);
    input.lookY=clamp(Math.atan2(center(boss).y-center(a).y,horizontal(a,boss))-run.view.pitch,-.05,.05);
    input.x=.12;input.z=.8;
  }
  if(state.openingEvade&&run.time<state.openingEvade)input.fire.fill(false);
  evadeBossFire(run,input,state);
  return input;
}

// WEAPON-CLASS: guided triggers are held while the pilot wants to fire and released once the salvo is charged.
export const qwenPilot=(run,...rest)=>{
  const input=qwenPilotInput(run,...rest),charge=run.mounts[2]?.salvo,pod=run.frame.weapons[2];
  // WEAPON-CLASS: against the duel's cover and feints the pilot lets the pod go at 80 % of its salvo dealt
  // (MSL-10: 8 of 10 rounds) instead of waiting for the full charge; otherwise the trigger is held as usual.
  if(pod?.salvoSeconds&&input.fire[2]&&charge?.deal.length>=Math.ceil(.8*pod.projectiles)){input.fire[2]=false;input.salvoTriggered=true;}
  // MISSILE-2: the same 80 % rule for the single auto charge on the lock (tap at 8 of 10 rounds).
  input.salvoFraction=[1,1,.8,1];
  return salvoTrigger(run,input);
};
