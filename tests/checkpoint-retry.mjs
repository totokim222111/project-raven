import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';

// ACTION-3c. A shot-down verification pilot takes the failure menu's default: restart at the last
// checkpoint (an arena duel restarts from the start), at most three times per chapter. Each retry
// mirrors the pilot's strafing side so the next attempt is not a replay of the same inputs.
export const shotDownRetries=3;
export function retryAfterLoss(run,relaunch,receipt,pilotState){
  if(run.status!=='lost'||receipt.length>=shotDownRetries)return null;
  const record=run.checkpointId?checkpointRecord(run):null;
  receipt.push({checkpoint:record?.anchor.id??null,time:Math.round(run.time*10)/10});
  if(pilotState){
    for(const key of Object.keys(pilotState))delete pilotState[key];
    pilotState.side=pilotState.mirror=receipt.length%2?-1:1;
  }
  return relaunch(record);
}
