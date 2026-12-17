import edition from '../dist/src/raven/edition.mjs';
import {observatoryArena} from '../dist/src/raven/stage04.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {arenaRoster} from '../dist/src/raven/script.mjs';

export const observatory=edition.stages[3];
export const duo=arenaRoster.find(e=>e.rank===15);
// ACTION-3c: the harder SD·Midjourney pair is flown with the CR-02 core from the chapter 4 shop as well.
export const stage04Assembly={ra:'ln-01',la:'jb-04',rs:'grn-02',ls:'fm-01',legs:'kv-01',fcs:'att-l1',core:'cr-02'};
export function observatoryRun(arena=false,profile=freshProfile(),record=null,up={atk:1,hp:1}){
  Object.assign(profile.assembly,stage04Assembly);
  Object.assign(profile.up,up);
  return new ContractSortie(arena?observatoryArena(duo,70000):observatory,outfit(profile),record);
}
