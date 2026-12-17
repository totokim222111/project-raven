// COMMON-0 C-10: arena builders. Each arena.json row names its builder. The open duels keep the builders
// they already had (same arguments as the old edition.mjs dispatch). A `generated` row reuses a campaign boss:
// the spec of `enemies[boss]` in that chapter's stage, the shared boss AI (boss-combat.mjs, the row's `balance`),
// the chapter mission hooks a round lists (`hooks`, e.g. ['pilot','damage','event'] for chapter 6, whose pilot
// needs no chapter state) and the shared ALL-BENCH venue. Pilots that read chapter state (chapter 7 archive,
// chapter 8 abyss) need an arena-safe pilot first, as qwen-arena.mjs did for A-05.
// `format:'double'` chains two rounds (S-02, S-01): the second opponent enters when the first is down, and the
// duel is won when the last one falls.
import {arenaStage as dockArena} from './stage02.mjs';
import {relayArena} from './stage03.mjs';
import {observatoryArena} from './stage04.mjs';
import {highwayArena} from './stage05.mjs';
import {borderArena} from './stage06.mjs';
import {guardrailArena} from './guardrail-arena.mjs';
import {qwenArena} from './qwen-arena.mjs';
import {llamaArena} from './llama-arena.mjs';
import {exaoneArena} from './exaone-arena.mjs';
import {glmArena,kimiArena} from './mirror-arena.mjs';
import {minimaxArena} from './patch-arena.mjs';
import {grokArena} from './grok-arena.mjs';
import {deepseekArena} from './deepseek-arena.mjs';
import {hiddenArena} from './hidden-arena.mjs';
import {arenaStage as buildDuel} from './arena-venue.mjs';
import {bossBalance} from './boss-combat.mjs';
import {stages} from './missions.mjs';

export const arenaBuilders={
  dock:(entry,reward,repeat)=>dockArena({...entry,credits:reward},repeat),
  relay:(entry,reward,repeat)=>relayArena(entry,repeat),
  observatory:(entry,reward)=>observatoryArena(entry,reward),
  highway:(entry,reward)=>highwayArena(entry,reward),
  border:(entry,reward)=>borderArena(entry,reward),
  guardrail:(entry,reward)=>guardrailArena(entry,reward),
  qwen:(entry,reward)=>qwenArena(entry,reward),
  // S9-D: A-06 reuses the chapter 9 Llama (hull, coat, unique attacks) with an arena-safe pilot.
  llama:(entry,reward)=>llamaArena(entry,reward),
  // S11/12-D: C-14 reuses the chapter 12 Exaone (frame, rail line, Tri-Wing ring, kite) with an arena-safe pilot.
  exaone:(entry,reward)=>exaoneArena(entry,reward),
  // S13-D: B-09 and B-08 reuse the chapter 13 GLM and Kimi (frames, decoys and forged lock, cannon, shuriken, EN drain)
  // with arena-safe pilots.
  glm:(entry,reward)=>glmArena(entry,reward),
  kimi:(entry,reward)=>kimiArena(entry,reward),
  // S14-D: B-07 reuses the chapter 14 MiniMax (frame, adaptation, shockwave, three-colour missiles) with an arena-safe pilot.
  // S20-D: A-03 reuses Grok's frame (chapter 20's X 4.20 heavy, chapter 5's rush, gatling and Dodge pods) with an arena-safe pilot.
  grok:(entry,reward)=>grokArena(entry,reward),
  minimax:(entry,reward)=>minimaxArena(entry,reward),
  // S18/19-D: A-04 reuses the chapter 8 DeepSeek (whale housing, core beam, torpedoes, evade reading) with an arena-safe pilot.
  deepseek:(entry,reward)=>deepseekArena(entry,reward),
  hidden:(entry,reward,repeat)=>hiddenArena(entry,reward,repeat),
};

// Cover layout for ranks the venue table does not list: four blocks, mirrored, like the authored ladder rows.
export const generatedLayout=[[-44,-22,12],[44,-22,12],[-68,36,10],[68,36,10]];

function round(entry,spec,index){
  const source=stages.find(stage=>stage.episode===spec.chapter);
  if(!source)throw new Error('arena '+entry.rank+': chapter '+spec.chapter+' is not playable');
  const base=source.enemies?.[spec.boss];
  if(!base)throw new Error('arena '+entry.rank+': chapter '+spec.chapter+' has no enemy '+spec.boss);
  // Same treatment as the authored arena builders: the duel's own AP/ACS, no retreat line, no field marker.
  const fight={...base,hp:spec.ap??entry.ap,stability:spec.acs??entry.acs};
  delete fight.retreatAP;delete fight.markerColor;
  const id=index?spec.boss+'-'+(index+1):spec.boss;
  const hooks=Object.fromEntries((spec.hooks??[]).filter(key=>source.mission?.[key]).map(key=>[key,source.mission[key]]));
  return {source,spec:fight,id,type:spec.boss,altitude:spec.altitude??2,hooks};
}

export function generatedArena(entry,reward,repeat=false){
  const g=entry.generator;
  if(!g?.rounds?.length)throw new Error('arena '+entry.rank+' has no generator rounds');
  if(entry.balance&&bossBalance.arena[entry.rank]==null)bossBalance.arena[entry.rank]=entry.balance;
  const fights=g.rounds.map((spec,i)=>round(entry,spec,i));
  const [first]=fights,last=fights.at(-1);
  const pilots=new Map(fights.map(f=>[f.id,f.hooks.pilot]));
  const shared=Object.fromEntries(Object.entries(first.hooks).filter(([key])=>key!=='pilot'));
  const mission={...shared,
    pilot(run,u,dt){const own=pilots.get(u.id);return own?own(run,u,dt):false;}};
  const stage=buildDuel({...entry,layout:entry.layout??generatedLayout},{id:'arena-gen-'+String(entry.rank).toLowerCase(),
    grade:entry.grade??'B',episode:first.source.episode,source:first.source,reward:repeat?0:reward,spec:first.spec,
    opponent:{id:first.id,type:first.type,altitude:first.altitude},mission});
  if(fights.length===1)return stage;
  // Rounds after the first: each enters when the previous opponent is down; the last decides the duel.
  const duel=stage.waves[0];
  for(let i=1;i<fights.length;i++){
    const f=fights[i],prev=fights[i-1];
    stage.enemies[f.type]={...f.spec,name:f.spec.name,arenaPilot:entry.name};
    stage.intro[f.id]={...stage.intro[first.id],card:{...stage.intro[first.id].card,name:f.spec.name??entry.name}};
    stage.waves.push({...duel,id:'duel-'+(i+1),when:{defeated:prev.id},
      units:[{...duel.units[0],id:f.id,type:f.type,altitude:f.altitude,home:{...duel.units[0].home,y:f.altitude}}],targets:[f.id]});
  }
  stage.engagement={requiredTargets:fights.map(f=>f.id)};
  stage.win={defeated:last.id};
  stage.arena={...stage.arena,rounds:fights.length};
  return stage;
}
