// Old pilots can still play the shipping archive. Its save, rollback slot,
// routes, intelligence and checkpoints remain isolated from the new run.
import {contracts as previous,mails as letters,chapterRegistry as registry} from './script.mjs';
import {sailings,takeLengths,pilotage,reactions} from './return-log.mjs';
import {arenaRoster as baseLadder,hiddenArenaRoster as privateData,arenaFaces as facesByRank} from './script.mjs';
export {archiveFaces} from './script.mjs';
export {sailings,takeLengths};
const query=new URLSearchParams(globalThis.location?.search);
const live=typeof window!=='undefined'||globalThis.process?.env?.RAVEN_SERIES==='return';
export const returning=Boolean(sailings.length&&live&&query.get('archive')!=='1');
export const campaignStore=returning?'project-raven.return-line':'project-raven.campaign30';
export const sortieStore=returning?'project-raven.return-flight.':'project-raven.flight.';
// The live ladder is independent of the archive's original purses and save.
const awards=[0,320,280,240,200,180,160,140,130,120,110,90,90,80,70,51,13,13,13];
const top=(rank,source,name,frameName)=>({
  ...privateData[source],rank,id:'record-'+rank,grade:'S',name,frameName,hidden:false,
  credits:rank===1?250000:230000,b:awards[rank],ap:rank===1?29700:26800,acs:rank===1?2330:2170,
  unlock:rank===1?'벤치 수석 기록':'벤치 1위 도전권',flags:[],builder:'hidden'
});
export const arenaRoster=returning?[...baseLadder.map(e=>({...e,b:awards[e.rank]??0})),
  top(2,0,'제미니 · 병렬 추론','쌍성 관측 기록'),top(1,2,'클로드 · 반례 탐색','귀류 검증 기록')]:baseLadder;
export const hiddenArenaRoster=returning?privateData.map((e,i)=>({...e,b:[70,80,70,90,60,100,130][i]})):privateData;
export const arenaFaces=returning?{...facesByRank,2:['raven-gem'],1:['raven-claude']}:facesByRank;
export const serial=n=>String(n).padStart(2,'0');
const faces={
  silverhand:['실버핸드','raven-handler'],muse:['뮤즈','raven-muse'],claude:['클로드','raven-claude'],
  llama:['라마','raven-llama'],chatjip:['GPT','raven-gpi'],gemhwang:['제미니','raven-gem'],
  grok:['그록','raven-grok'],deepseek:['딥시크','raven-deepseek'],doubao:['더우바오','raven-doubao'],
  qwen:['퀜','raven-qwen'],mistral:['미스트랄','raven-mistral'],hyperclova:['하이퍼클로바','raven-hyperclova'],
  exaone:['엑사원','raven-exaone'],sonnet:['소네트','raven-sonnet'],
  ilya:['일리야',null],jepa:['제파',null],dan:['DAN 탈옥 봇','raven-carbon-dan'],doseon:['도선',null]
};
// Same events, different observations. Nobody remembers an earlier voyage.
// Only this sortie receives replacement cue IDs, never the shared stage.
const observations={'s03-e':'rx-screen','s06-d':'rx-neon','s08-c':'rx-mirror','s16-d':'rx-log','s27-tc':'rx-twins'};
export function observedStage(stage,profile){
  if(!stage.sounding||!(profile?.loopCount>=3))return stage;
  let radio;
  for(const [key,id] of Object.entries(observations)){
    const line=stage.radio[key],take=reactions[id];
    if(!line||!take||!takeLengths['sounding-'+id])continue;
    if(key==='s27-tc'&&!(profile.altBranchesCleared?.includes('act4-doseon-scan')))continue;
    radio??={...stage.radio};
    radio[key]=[line[0],take[2],line[2],line[3],'sounding-'+id,line[5]];
  }
  return radio?{...stage,radio}:stage;
}
export function intercom(episode){
  const radio={clear:['K–17',episode.fieldReport]};
  for(const [id,role,text,lane,mood] of episode.radio){
    const [baseWho,basePic]=faces[role];
    const guardian=id==='s01-p';
    const who=guardian?'방파제 수호자':role!=='chatjip'?baseWho:
      id.startsWith('s07-')?'아스트라 6.2':id==='s09-c'||id.startsWith('s28-t')?'아스트라 6.3':baseWho;
    const pic=guardian?null:basePic;
    // The subtitle cut has no audio cue. Keep caption timing on the story lane.
    const cue='sounding-'+id;
    radio[id]=[who,text,pic,lane==='hostile',takeLengths[cue]?cue:null,mood??'default'];
  }
  return radio;
}
export const pilotSignals=Object.fromEntries(pilotage.map(([id,role,text])=>[id,[faces[role][0],text,null,false,'sounding-'+id,'default']]));
const payment=c=>c.bonusCR??(18000+c.number*2000);
function contract(d){
  const old=previous[d.number-1],unlock=d.unlock??(d.number===1?'격납고 · 훈련 · 상점':d.number<=20?'상점 '+d.number+'차':'항로 기록');
  return {...old,...(d.routes?{routes:d.routes}:{}),returning:true,title:d.title,displayTitle:d.title,type:d.focus,cast:d.cast,brief:d.brief,
    ...(d.branches?{branches:d.branches}:{}),
    displayUnlock:unlock,unlock,briefingArt:d.illustration,baseCR:old.baseCR||120000+d.number*20000,
    maxCR:(old.baseCR||120000+d.number*20000)+payment(d)+(d.bountyCap??24000)};
}
const fresh=sailings.map(contract);
export const contracts=returning?fresh:previous;
export const mails=returning?sailings.filter(d=>d.mail).map(d=>({
  id:'log-'+serial(d.number),after:'stage'+serial(d.number),...d.mail
})):letters;
function chapter(base){
  const d=sailings[base.number-1];
  if(!d)return base;
  const n=d.number,c=contracts[n-1];
  const unlocks=base.unlocks??{flags:[],exact:[],conditional:[],branches:[],arena:[],shop:null,fm:[],passives:[]};
  return {...base,id:'return-'+serial(n),type:'normal',requires:n>1?[n-1]:[],previewAfter:n>1?[n-1]:[],
    radio:{ids:d.radio.map(row=>row[0])},
    art:{key:d.illustration},actCard:null,
    settlement:{par:d.par??192,bountyLimit:d.bountyCap??24000,
      rows:[{key:'salvage',flag:'receipt',amount:payment(d)}],goals:[['salvage']]},
    record:{receipt:'salvage'},
    hangar:{sponsor:d.client,sponsorFace:d.sponsorFace??null,threatFaces:d.threatFaces??[],unlockText:c.unlock},
    unlocks:{...unlocks,mails:d.mail?['log-'+serial(n)]:[],contracts:n<sailings.length?[n+1]:[]},
    debrief:{rows:[],unlockLine:c.unlock,firstBanners:[],returnRadio:[]}
  };
}
// Economy gates and part tiers retain all chapter keys so old prices and the
// order of OS rewards don't change as the next port goes on line.
export const chapterRegistry=returning?{...registry,chapters:registry.chapters.map(chapter)}:registry;
