// MISSILE-2: how each guided weapon leaves its launcher, by part id.
//   'vertical' (VLS): the round climbs `verticalLaunch.rise`, turns over toward its target within `verticalLaunch.turn`
//                     and dives onto it from above, so it reaches over cover. Guidance, damage, rounds and tracking
//                     range are the weapon's own and unchanged.
//   'front':          the round leaves forward and tracks at once (the pods' original flight).
// Default rule: a multi-tube launcher firing 8 or more rounds at a time launches vertically, a smaller rack from the
// front. API-6 is the one exception: it is sold as "수직 플라즈마 미사일" and always climbed, so it stays vertical.
// A guided weapon held in a hand always launches from the front, whatever this table says.
// A new guided weapon (chapter 9 on) only needs a row here; without one the default rule applies.
export const launchModes=Object.freeze({
  'api-4':'front',     // 4 rounds
  'plm-03':'front',    // 3 rounds
  'api-6':'vertical',  // 6 rounds, named vertical (exception to the 8-round rule)
  'api-8':'vertical',  // 8 rounds
  'msl-10':'vertical', // 10 rounds
  'api-12':'vertical', // 12 rounds
  'msl-12':'vertical', // 12 rounds (S10-D), climbs leaning alternately left and right (part.crossLean)
  'msl-16':'vertical', // 16 rounds (chapter 9 shop, 4x4 cells)
  'msl-08':'vertical', // 24 rounds (S11/12-D), the orbital scatter pod (submunitions are data: part.submunitions)
  'msl-14':'vertical', // 14 rounds (S11/12-D), the electronic tracking pod
  'msl-18':'vertical', // 18 rounds (S15-D), the swarm interceptor pod (eighteen locks)
  'msl-20':'vertical', // 20 rounds (S17-D), the heat-seeking carpet pod (twenty locks)
});
export const launchLabels=Object.freeze({vertical:'수직',front:'정면'});
// World metres (36 display metres) of straight climb above the launch point, then the turn-over time in seconds.
// `lean` tips the climb a little toward the target so a salvo fans out instead of stacking in one column.
export const verticalLaunch=Object.freeze({rise:12,turn:.22,lean:.12});
export const verticalRounds=8;
const hands=new Set(['ra','la',0,1]);
const shoulders=new Set(['rs','ls']);
// `slot` is the hardpoint the weapon sits on ('ra'/'la'/'rs'/'ls' or the mount index 0-3); without one the part's own
// fitting decides (a hand-only weapon is front, anything that fits a shoulder reads its row).
export function launchMode(part,slot=null){
  if(!part||part.trajectory!=='guided')return null;
  if(hands.has(slot))return 'front';
  if(slot==null&&part.allowed&&!part.allowed.some(s=>shoulders.has(s)))return 'front';
  return launchModes[part.id]??((part.burst??1)>=verticalRounds?'vertical':'front');
}
export const launchLabel=(part,slot=null)=>launchLabels[launchMode(part,slot)]??'';
