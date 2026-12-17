import {emplacementRules,emplacements} from '../content/emplacements.mjs';

export function optionalEmplacement(id,type,x,altitude,z,yaw,activeWhen,options={}){
  return {id,type,x,z,altitude,emplacement:{yaw,activeWhen,introRange:true,optionalReward:emplacementRules.bounty,...options}};
}

// Add combat contacts without changing the parent wave's sector, required targets or story.
export function placeEmplacements(stage,placements,independent=[]){
  const attached=Object.entries(placements).map(([wave,units])=>({id:wave+'-emplacements',when:{after:wave},units}));
  const emplacementDeployments=[...attached,...independent];
  const enemies={...stage.enemies};
  for(const {units} of emplacementDeployments){
    for(const {type} of units)enemies[type]=emplacements[type];
  }
  return {...stage,emplacementDeployments,enemies};
}
