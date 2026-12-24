import registry from './campaign.json' with {type:'json'};
import arenaRoster from './arena.json' with {type:'json'};
import hiddenArenaRoster from './hidden-arena.json' with {type:'json'};
import mails from './mails.json' with {type:'json'};
import chapterRegistry from './chapters.json' with {type:'json'};
import {catalog as parts,slots,starters,factory,defaultPaint,frameStats,maxUnits,shopTiers} from './parts.mjs';
export const saveKey='project-raven.campaign30.v1';
export const backupKey='project-raven.campaign30.backup.v1';
export const pendingSaveKey='project-raven.campaign30.pending.v1';
// HANGAR-SHOP: the save that existed before the v6 (counted inventory) migration, kept once in the backup format.
export const premigrationKey='project-raven.campaign30.pre-v6.v1';
export const saveVersion=6;
export const flightPrefix='project-raven.flight.';

export function campaignBackup(db){
  try{
    const saved=JSON.parse(db.getItem(backupKey));
    if(saved&&Number.isFinite(saved.savedAt)&&typeof saved.payload?.[saveKey]==='string')return saved;
  }catch{}
  return null;
}

const writeCell=(db,key,value)=>value==null?db.removeItem(key):db.setItem(key,value);

export function recoverCampaign(db){
  const raw=db.getItem(pendingSaveKey);
  if(raw==null)return true;
  try{
    const {before,backup,committed}=JSON.parse(raw);
    if(db.getItem(saveKey)!==committed||before[saveKey]===committed){
      writeCell(db,backupKey,backup);
      for(const [key,value] of Object.entries(before)){
        if(key===saveKey||key.startsWith(flightPrefix+'super-ai-wars.gulf-sortie.checkpoint.v1.'))
          writeCell(db,key,value);
      }
    }
    db.removeItem(pendingSaveKey);
    return true;
  }catch{return false;}
}

// Write the campaign last. A retained journal lets the next session roll
// back a partially written set of checkpoints under the campaign lock.
export function changeCampaign(db,checkpointKeys,expected,restore=false,now=Date.now()){
  if(!recoverCampaign(db))return false;
  const keys=[...checkpointKeys,saveKey];
  const before=Object.fromEntries(keys.map(key=>[key,db.getItem(key)]));
  const previousBackup=db.getItem(backupKey);
  if(before[saveKey]!==expected)return false;
  const backup=campaignBackup(db);
  if(restore?!backup:before[saveKey]===null)return false;
  if(restore&&keys.every(key=>before[key]===(backup.payload[key]??null)))return false;
  const next=restore?{...backup,generation:(backup.generation??0)+1}:
    {savedAt:now,generation:(backup?.generation??0)+1,payload:before};
  const committed=restore?next.payload[saveKey]:null;
  try{
    db.setItem(pendingSaveKey,JSON.stringify({before,backup:previousBackup,committed}));
    db.setItem(backupKey,JSON.stringify(next));
    for(const key of keys){
      const value=restore?next.payload[key]:null;
      if((value??null)!==before[key])writeCell(db,key,value);
    }
    db.removeItem(pendingSaveKey);
    return true;
  }catch{
    const recovered=recoverCampaign(db);
    return recovered&&committed!==expected&&db.getItem(saveKey)===committed;
  }
}
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
// COMMON-0: the chapter registry (src/chapters.json). Sortie gates, debrief rows, unlocks and the contract
// records of every chapter are data read by the shared functions below (chapterReport, applyUnlocks).
export const chapters=chapterRegistry.chapters;
const chapterByNumber=new Map(chapters.map(c=>[c.number,c]));
export const chapterDef=n=>chapterByNumber.get(n)??null;
const requirements=n=>chapterDef(n)?.requires??(n>1?[n-1]:[]);
// A chapter can be flown (and settled) once every chapter it requires is cleared.
export const chapterOpen=(p,n)=>requirements(n).every(k=>p.clearedStages.includes(k));
// A locked chapter shows its briefing ("작전 준비 중") once any of these chapters is cleared.
export const chapterPreview=(p,n)=>(chapterDef(n)?.previewAfter??[n-1]).some(k=>p.clearedStages.includes(k));
// The three frame tracks share a voyage ceiling. Repair tracks have physical limits.
export const upgradeKeys=Object.freeze(['atk','def','hp','repair','kits']);
export const upgradeCaps=chapterRegistry.upgradeCaps;
export const upgradeCap=(p,key)=>key==='kits'?2:key==='repair'?5:
  upgradeCaps[Math.min(3,Math.max(1,Number.isInteger(p.loopCount)?p.loopCount:1))-1].cap;
export function limitBuild(up,p){
  return Object.fromEntries(upgradeKeys.filter(key=>Number.isInteger(up?.[key])).map(key=>[key,Math.max(0,Math.min(up[key],upgradeCap(p,key)))]));
}
const voyageBench=saveKey.startsWith('project-raven.return-line.');
const duels=new Map(arenaRoster.filter(e=>e.rank&&!e.pending).map(e=>[e.rank,e]));
const hiddenDuels=new Map(hiddenArenaRoster.map(e=>[e.rank,e]));
const allDuels=new Map([...duels,...hiddenDuels]);
export const isHiddenArenaRank=rank=>hiddenDuels.has(rank);
export const hiddenArenaUnlocked=p=>{
  if(voyageBench)return (p.loopCount??1)>=3;
  const required=[...duels.values()].filter(e=>!e.opensAfter||e.opensAfter<=registry.length);
  return required.length>0&&required.every(e=>arenaWon(p,e.rank));
};
const record=()=>({clears:0,best:null});
const dRanks=[18,17,16,15];
export const highwayChallenge='05-EX';
export const guardrailChallenge='07-EX';
export const qwenRank=5;
const dComplete=p=>dRanks.every(rank=>p.arenaCleared.includes(rank));
const dPurse=30000;
const duelRecord=(p,rank)=>typeof rank==='string'?p.arenaExCleared:p.arenaCleared;
export const arenaWon=(p,rank)=>duelRecord(p,rank).includes(rank);
export const arenaPurse=(p,entry)=>arenaWon(p,entry.rank)?0:
  entry.credits+(dRanks.includes(entry.rank)&&!p.unlocks.dRankComplete&&dRanks.every(rank=>rank===entry.rank||p.arenaCleared.includes(rank))?dPurse:0);
export const earnedB=p=>(p.b??0)+100*Object.values(p.up??{}).reduce((total,level)=>total+level,0);
// S9-D (S-1 a): system grades from lifetime B (earnedB). A display and a one-time banner only; the upgrade
// rules stay as they are. The first settlement that crosses a threshold announces it (no save field).
// S18/19-D: 19장 '4,000B 프론티어 최상위 등급 각성' (원안 stage_19 1, roadmap 19행) is the third grade (display only).
export const modelGrades=[{minB:500,label:'중견 모델급'},{minB:1500,label:'대형 모델급(Large-Scale Core)'},{minB:4000,label:'프론티어 최상위 등급'}];
export const modelGrade=(p,b=earnedB(p))=>modelGrades.filter(g=>b>=g.minB).at(-1)??null;
export const gradeCrossings=(before,gained)=>modelGrades.filter(g=>before<g.minB&&before+gained>=g.minB);
const mailUnlocked=(p,mail)=>p.clearedStages.includes(Number(mail.after.slice(5)));
export const mailbox=p=>mails.map(({sealed,...mail})=>{
  const reveal=sealed&&(p.sealedLog===true||p.endingsUnlocked?.includes('true-agi')||
    trueEndingEligible(p)&&voyageClears(p).includes(28));
  return {...mail,...(reveal?{body:sealed,subject:'훈련 관제실 · 서명 대조표'}:{}),
    read:p.readMails?.includes(mail.id)===true,unlocked:mailUnlocked(p,mail)};
});
export function markMailRead(p,id){
  const mail=mails.find(m=>m.id===id);
  if(!mail||!mailUnlocked(p,mail)||p.readMails?.includes(id))return false;
  (p.readMails??=[]).push(id);
  return true;
}
// Buying parts is the only CR sink, so lifetime pay is the balance plus every purchased part.
const earnedCredits=p=>p.credits+Object.values(p.partPayments).flat().reduce((total,paid)=>total+paid,0);
// HANGAR-SHOP (v6): inventory is a multiset. Every fitted hardpoint uses one unit, so the same weapon on
// both hands or both shoulders needs two. partPayments[id] lists what was paid for each purchased unit;
// units without an entry are the free starter unit or an old reward.
export const unitsOwned=(p,id)=>p.inventory.reduce((n,item)=>n+(item===id),0);
export const unitsFitted=(p,id,assembly=p.assembly)=>Object.values(assembly).reduce((n,item)=>n+(item===id),0);
export const unitsSpare=(p,id)=>Math.max(0,unitsOwned(p,id)-unitsFitted(p,id));
export const unitPrice=(p,id)=>{const part=parts[id];return !part?0:starters.includes(id)&&unitsOwned(p,id)>0?part.extraPrice??0:part.price;};
export const canOwnMore=(p,id)=>Boolean(parts[id])&&unitsOwned(p,id)<maxUnits(parts[id]);
const payments=(p,id)=>Array.isArray(p.partPayments?.[id])?p.partPayments[id]:[];
// S12-A: later act finales name their card in the registry (`actCard`); the hangar opens the earliest one not yet
// shown through the same card screen as act 1 (the 1막 card keeps its own save field).
const actCards=chapters.filter(c=>c.actCard);
const pendingAct=p=>actCards.find(c=>p.clearedStages.includes(c.number)&&!p.actsShown?.includes(c.actCard.act));
export const act1Summary=p=>{
  const act1={complete:p.clearedStages.includes(6),shown:p.act1Shown===true,totalB:earnedB(p),totalCredits:earnedCredits(p),
    clearedStages:p.clearedStages.filter(n=>n>=1&&n<=6).sort((a,b)=>a-b)};
  if(act1.complete&&!act1.shown)return act1;
  const later=pendingAct(p);
  if(!later)return act1;
  const card=later.actCard;
  // The build ships the keyframes as WebP beside their source names (tools/build.py finale_slides).
  return {complete:true,shown:false,act:card.act,title:card.title,kicker:card.kicker,message:card.message,
    slides:card.slides.map(path=>'./'+path.replace(/\.png$/,'.webp')),video:card.video?'./'+card.video:null,slideSeconds:card.slideSeconds,totalB:earnedB(p),totalCredits:earnedCredits(p),
    clearedStages:p.clearedStages.filter(n=>card.stages.includes(n)).sort((a,b)=>a-b)};
};
export function markAct1Shown(p){
  if(p.clearedStages.includes(6)&&!p.act1Shown){p.act1Shown=true;return true;}
  const later=pendingAct(p);
  if(!later)return false;
  (p.actsShown??=[]).push(later.actCard.act);
  return true;
}
export const act2BriefingAvailable=(p,number)=>number>=7&&number<=12&&p.clearedStages.includes(6);
// Onboarding records (ONB). The save version stays 5; loadProfile copies only known values.
export const tutorialCore=['look-move','jump-qb','fire-static','soft-lock','hard-lock','card-scan','assault'];
export const tutorialSteps=[...tutorialCore,'repair','supply','boss-scan','telegraph'];
export const tutorialModes=['auto','always','off'];
export const trainingIds=['tr-01','tr-02','tr-03','tr-04','tr-05','tr-06','tr-07','tr-08'];
// New lessons arrive with each early sortie. A passed legacy lesson always stays playable.
export const trainingChapter=Object.freeze({'tr-01':1,'tr-02':1,'tr-03':2,'tr-04':2,'tr-05':3,'tr-06':4,'tr-07':5,'tr-08':6});
export const trainingComplete=(p,id)=>p.training?.records?.[id]?.passed===true||p.training?.rewarded?.includes(id)===true;
export const trainingAvailable=(p,id=null)=>p.clearedStages.includes(1)&&(id===null||trainingIds.includes(id)&&(
  p.clearedStages.includes(trainingChapter[id])||trainingComplete(p,id)));
export const trainingCredits={'tr-02':15000,'tr-03':20000,'tr-04':15000,'tr-05':15000,'tr-06':10000,'tr-07':10000,'tr-08':10000};
// Keep the original stipends. Each first pass also grants a distinct piece of first-tier equipment.
export const trainingParts=Object.freeze({
  'tr-01':'api-4','tr-02':'fl-02','tr-03':'gr-01','tr-04':'cot-01',
  'tr-05':'lr-01','tr-06':'tps-02','tr-07':'jb-02','tr-08':'ctx-32k',
});
const grantFor=(p,part)=>canOwnMore(p,part)?{part,grant:'unit',replacement:0}:
  {part,grant:'credits',replacement:unitPrice(p,part)};
export function trainingReward(p,id){
  if(!trainingIds.includes(id)||p.training.rewarded.includes(id))return {credits:0};
  const bonus=grantFor(p,trainingParts[id]);
  return {...bonus,credits:(trainingCredits[id]??0)+bonus.replacement};
}
function creditTraining(p,id,reward){
  if(reward.grant==='unit')p.inventory.push(reward.part);
  (p.training.grants??={})[id]=reward.grant;
  p.credits+=reward.credits;
  if(!p.training.rewarded.includes(id))p.training.rewarded.push(id);
  if(p.training.recommended===id)p.training.recommended=null;
}
const freshTutorial=()=>({mode:'auto',seen:[],finishedAt:null});
const freshTraining=()=>({records:{},rewarded:[],recommended:null});
export const tutorialFinished=p=>tutorialCore.every(id=>p.tutorial?.seen.includes(id));
export function setTutorialMode(p,mode){
  if(!tutorialModes.includes(mode)||p.tutorial.mode===mode)return false;
  p.tutorial.mode=mode;return true;
}
export function markTutorial(p,id,now=Date.now()){
  if(!tutorialSteps.includes(id)||p.tutorial.seen.includes(id))return false;
  p.tutorial.seen.push(id);
  if(p.tutorial.finishedAt==null&&tutorialFinished(p))p.tutorial.finishedAt=now;
  return true;
}
function loadTutorial(saved,cleared){
  const t=freshTutorial();
  if(saved&&typeof saved==='object'&&!Array.isArray(saved)){
    if(tutorialModes.includes(saved.mode))t.mode=saved.mode;
    if(Array.isArray(saved.seen))t.seen=tutorialSteps.filter(id=>saved.seen.includes(id));
    if(Number.isFinite(saved.finishedAt)&&saved.finishedAt>=0)t.finishedAt=saved.finishedAt;
  }else if(cleared)t.seen=[...tutorialCore];
  // A player who already cleared chapter 1 never meets the opening steps again.
  if(cleared)for(const id of tutorialCore)if(!t.seen.includes(id))t.seen.push(id);
  t.seen=tutorialSteps.filter(id=>t.seen.includes(id));
  if(!tutorialCore.every(id=>t.seen.includes(id)))t.finishedAt=null;
  return t;
}
function loadTraining(saved){
  const t=freshTraining();
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return t;
  for(const id of trainingIds){
    const r=saved.records?.[id];
    if(!r||typeof r!=='object')continue;
    const clears=Number.isSafeInteger(r.clears)&&r.clears>=0?r.clears:0;
    const best=Number.isFinite(r.best)&&r.best>0?r.best:null;
    t.records[id]={clears,best,passed:r.passed===true};
  }
  if(Array.isArray(saved.rewarded))t.rewarded=trainingIds.filter(id=>saved.rewarded.includes(id));
  for(const id of trainingIds){
    const grant=saved.grants?.[id];
    if(grant!=='unit'&&grant!=='credits')continue;
    (t.grants??={})[id]=grant;
    if(!t.rewarded.includes(id))t.rewarded.push(id);
  }
  if(saved.introduced===true)t.introduced=true;
  if(trainingIds.includes(saved.recommended))t.recommended=saved.recommended;
  return t;
}
export function freshProfile(){
  return {version:saveVersion,loopCount:1,clearedStages:[],stageRanks:{},altBranchesCleared:[],endingsUnlocked:[],arenaCleared:[],arenaExCleared:[],
    passives:{littleStarsResonance:false,fableBlessing:false},overclockSlots:{dualFamiliar:false,intuitionOverdrive:false,infiniteGlide:false},
    hangarTheme:'night',wingmanPartner:'sonnet',credits:0,b:0,inventory:[...starters],assembly:{...factory},paint:{...defaultPaint},up:{atk:0,def:0,hp:0},
    contracts:Object.fromEntries(chapters.filter(c=>Object.keys(c.record??{}).length)
      .map(c=>[c.number,{...record(),...Object.fromEntries(Object.keys(c.record).map(k=>[k,false]))}])),
    unlocks:{arenaD:false,dockWorkshop:false,archive18:false,boostKick:false,dRankBadge:false,archive16:false,arenaC:false,archive13:false,archive12:false,familiarPod:false,tpsOverclock:false,archive15:false,opticalResistance:false,dRankComplete:false,
      highwayAssaultEfficiency:false,archive05Ex:false,grokAct4Dialogue:false,
      meleeTuning:false,quickTurn:false,archive11:false,archive10:false,greenAegis:false,terminalArmor:false,stage07Shop:false,guardrailChallenge2:false,
      electronicResistance:false,archive07Ex:false,stage08Shop:false,arenaA05Qwen:false,arenaA04DeepseekPreview:false,stage09Shop:false,arenaA06Llama:false,stage10Shop:false,allyMailStage10:false,stage11Shop:false,arenaS01GpiPreview:false,
      stage12Shop:false,arenaC14Exaone:false,
      stage13Shop:false,arenaB09Glm:false,arenaB08Kimi:false,
      stage14Shop:false,arenaB07Minimax:false,switchTuning:false,
      stage15Shop:false,
      stage16Shop:false,
      stage17Shop:false,
      stage18Shop:false,
      stage19Shop:false,
      stage20Shop:false,
      baoBits:false,archive05:false,explosiveTuning:false,archive06:false,scanTuning:false,archive14:false,attentionLockTuning:false,archive09:false,generatorRecoveryTuning:false,archive08:false,archive07:false,whaleArmor:false,archive04:false,dogeMecha:false,archive03:false},
    osTuning:{boostKick:true,tpsOverclock:true,opticalResistance:true,highwayAssaultEfficiency:true,meleeTuning:true,quickTurn:true,electronicResistance:true,explosiveTuning:true,scanTuning:true,attentionLockTuning:true,generatorRecoveryTuning:true,switchTuning:true,whaleArmor:true},
    history:[],playSeconds:0,muted:false,readMails:[],act1Shown:false,actsShown:[],partPayments:{},loadouts:[null,null,null],arenaAttempts:{},
    tutorial:freshTutorial(),training:freshTraining(),
    // Old workshop and first-contract clients read this projection.
    get clears(){return this.contracts[1].clears;}};
}
export function loadProfile(db){
  const a=freshProfile();let p;
  try{p=JSON.parse(db.getItem(saveKey));}catch{return a;}
  if(!p||![1,2,3,4,5,6].includes(p.version))return a;
  for(const k of ['credits','b'])if(Number.isSafeInteger(p[k])&&p[k]>=0)a[k]=p[k];
  if(Number.isFinite(p.playSeconds)&&p.playSeconds>=0)a.playSeconds=p.playSeconds;
  for(const k of ['altBranchesCleared','endingsUnlocked','arenaCleared','arenaExCleared','clearedStages'])
    if(Array.isArray(p[k]))a[k]=[...new Set(p[k])];
  if(p.sealedLog===true&&a.clearedStages.includes(28))a.sealedLog=true;
  if(Array.isArray(p.voyage))a.voyage=[...new Set(p.voyage.filter(n=>Number.isInteger(n)&&n>=1&&n<=30&&a.clearedStages.includes(n)))];
  if(Number.isInteger(p.loopCount)&&p.loopCount>0)a.loopCount=Math.min(3,p.loopCount);
  if(Number.isInteger(p.trainingNotice)&&p.trainingNotice>=1&&p.trainingNotice<=6)a.trainingNotice=p.trainingNotice;
  if(Array.isArray(p.guideRead))a.guideRead=[...new Set(p.guideRead.filter(k=>typeof k==='string'&&/^(class-[1-6]|bench-intro|tune-intro)$/.test(k)))];
  if(Array.isArray(p.skipped)){
    const passed=[...new Set(p.skipped.filter(n=>Number.isInteger(n)&&n>=1&&n<30&&a.clearedStages.includes(n)))];
    if(passed.length)a.skipped=passed;
  }
  if(Array.isArray(p.rewardedLegs))a.rewardedLegs=[...new Set(p.rewardedLegs.filter(n=>Number.isInteger(n)&&n>=1&&n<=30))];
  for(const k of ['hangarTheme','wingmanPartner'])if(typeof p[k]==='string')a[k]=p[k];
  for(const k of ['passives','overclockSlots'])for(const flag of Object.keys(a[k]))a[k][flag]=p[k]?.[flag]===true;
  a.stageRanks={...p.stageRanks};
  for(const {number:n} of chapters)if(!a.contracts[n]&&(p.contracts?.[n]||a.clearedStages.includes(n)))a.contracts[n]=record();
  for(const [id,r] of Object.entries(a.contracts)){
    const saved=p.version===1?(id==='1'?p:null):p.contracts?.[id];
    if(!saved)continue;
    if(Number.isSafeInteger(saved.clears)&&saved.clears>=0)r.clears=saved.clears;
    if(Number.isFinite(saved.best?.score))r.best=saved.best;
    for(const k of Object.keys(r))if(typeof r[k]==='boolean')r[k]=saved[k]===true;
  }
  for(const [id,r] of Object.entries(a.contracts)){
    if(a.clearedStages.includes(+id))r.clears=Math.max(1,r.clears);
    if(r.clears&&!a.clearedStages.includes(+id))a.clearedStages.push(+id);
    if(r.best?.grade)a.stageRanks[id]=r.best.grade;
  }
  for(const k of Object.keys(a.unlocks))a.unlocks[k]=p.unlocks?.[k]===true;
  a.osTuning.boostKick=p.osTuning?.boostKick!==false;
  a.osTuning.tpsOverclock=p.osTuning?.tpsOverclock!==false;
  a.osTuning.opticalResistance=p.osTuning?.opticalResistance!==false;
  a.osTuning.highwayAssaultEfficiency=p.osTuning?.highwayAssaultEfficiency!==false;
  a.osTuning.meleeTuning=p.osTuning?.meleeTuning!==false;
  a.osTuning.quickTurn=p.osTuning?.quickTurn!==false;
  a.osTuning.electronicResistance=p.osTuning?.electronicResistance!==false;
  a.osTuning.explosiveTuning=p.osTuning?.explosiveTuning!==false;
  a.osTuning.scanTuning=p.osTuning?.scanTuning!==false;
  a.osTuning.attentionLockTuning=p.osTuning?.attentionLockTuning!==false;
  a.osTuning.generatorRecoveryTuning=p.osTuning?.generatorRecoveryTuning!==false;
  a.osTuning.switchTuning=p.osTuning?.switchTuning!==false;
  a.osTuning.whaleArmor=p.osTuning?.whaleArmor!==false;
  // v2 saves paid the D-rank duels inside chapter 2; that B goes back once (save migration, not an unlock).
  if(a.contracts[2].clears&&p.version===2&&!Array.isArray(p.arenaCleared))
    a.b=Math.max(0,a.b-[...duels.values()].filter(e=>e.rank>=16).reduce((total,e)=>total+e.b,0));
  for(const rank of [...a.arenaCleared,...a.arenaExCleared])for(const flag of allDuels.get(rank)?.flags??[])a.unlocks[flag]=true;
  for(const c of chapters)for(const branch of c.unlocks?.branches??[])
    if(branch.flags.every(flag=>a.unlocks[flag])&&!a.altBranchesCleared.includes(branch.altBranch))a.altBranchesCleared.push(branch.altBranch);
  a.unlocks.dRankComplete||=dComplete(a);
  // v1-v5 kept one unit per kind (duplicates were dropped), so each owned kind becomes one unit. v6 keeps
  // repeated ids up to the number of hardpoints the part fits.
  const counts=new Map();
  for(const id of Array.isArray(p.inventory)?p.inventory:[]){
    if(typeof id!=='string'||!own(parts,id)||parts[id].pending)continue;
    const owned=counts.get(id)??0;
    if(!owned||p.version>=saveVersion&&owned<maxUnits(parts[id]))counts.set(id,owned+1);
  }
  for(const id of starters)if(!counts.has(id))counts.set(id,1);
  a.training=loadTraining(p.training);
  const grants=new Set(trainingIds.filter(id=>a.training.grants?.[id]==='unit').map(id=>trainingParts[id]));
  for(const id of grants){
    const protectedUnits=Number(starters.includes(id))+1;
    counts.set(id,Math.max(protectedUnits,counts.get(id)??0));
  }
  a.inventory=[...starters,...[...counts.keys()].filter(id=>!starters.includes(id))].flatMap(id=>Array(counts.get(id)).fill(id));
  for(const [id,n] of counts){
    const paid=p.partPayments?.[id],free=Number(starters.includes(id))+Number(grants.has(id));
    const list=(Array.isArray(paid)?paid:[paid]).filter(v=>Number.isSafeInteger(v)&&v>0).slice(0,n-free);
    if(!list.length&&!free&&p.version<4&&parts[id].price>0)list.push(parts[id].price);
    if(list.length)a.partPayments[id]=list;
  }
  // Earlier v6 saves already received the stipend. Backfill just the item (or its value at capacity).
  if(trainingAvailable(a))for(const id of a.training.rewarded){
    if(a.training.grants?.[id]||!a.training.records[id]?.passed)continue;
    const bonus=grantFor(a,trainingParts[id]);
    creditTraining(a,id,{...bonus,credits:bonus.replacement});
  }
  const fromSave=new Set();
  for(const s of slots){
    const id=p.assembly?.[s.id];
    if(id===null){a.assembly[s.id]=null;fromSave.add(s.id);}
    else if(counts.has(id)&&parts[id].allowed.includes(s.id)){a.assembly[s.id]=id;fromSave.add(s.id);}
  }
  // Each fitted hardpoint needs its own unit: factory defaults give way first, then the later hardpoints.
  for(const s of [...slots.filter(s=>!fromSave.has(s.id)),...slots.filter(s=>fromSave.has(s.id)).reverse()]){
    const id=a.assembly[s.id];
    if(id&&unitsFitted(a,id)>(counts.get(id)??0))a.assembly[s.id]=null;
  }
  if(Array.isArray(p.loadouts))a.loadouts=a.loadouts.map((_,i)=>{
    const saved=p.loadouts[i];
    return saved&&typeof saved==='object'&&!Array.isArray(saved)?
      Object.fromEntries(slots.map(({id})=>[id,typeof saved[id]==='string'?saved[id]:null])):null;
  });
  for(const rank of allDuels.keys()){
    const count=p.arenaAttempts?.[rank];
    if(Number.isSafeInteger(count)&&count>0)a.arenaAttempts[rank]=count;
  }
  for(const k of Object.keys(defaultPaint))if(/^#[a-f0-9]{6}$/i.test(p.paint?.[k]))a.paint[k]=p.paint[k];
  // Only formerly legal purchases qualify. Persisting this clamped profile
  // makes a subsequent load a no-op and preserves lifetime B and model grade.
  const oldLimit=Math.max(...chapterRegistry.legacyUpgradeCaps.filter(r=>r.cleared==null||a.clearedStages.includes(r.cleared)).map(r=>r.cap));
  for(const k of upgradeKeys){
    const value=p.up?.[k],limit=upgradeCap(a,k);
    if(!Number.isSafeInteger(value)||value<=0||value>(k==='kits'||k==='repair'?limit:oldLimit))continue;
    a.up[k]=Math.min(value,limit);
    const refund=(value-a.up[k])*upgradeCost(a,k);
    if(Number.isSafeInteger(a.b+refund))a.b+=refund;
  }
  a.muted=p.muted===true;
  a.history=Array.isArray(p.history)?p.history.filter(id=>typeof id==='string'):[];
  if(Array.isArray(p.readMails))a.readMails=mails.filter(m=>mailUnlocked(a,m)&&p.readMails.includes(m.id)).map(m=>m.id);
  a.act1Shown=a.clearedStages.includes(6)&&p.act1Shown===true;
  if(Array.isArray(p.actsShown))a.actsShown=actCards.filter(c=>a.clearedStages.includes(c.number)&&p.actsShown.includes(c.actCard.act)).map(c=>c.actCard.act);
  a.tutorial=loadTutorial(p.tutorial,a.clearedStages.includes(1));
  // Chapter unlocks follow the cleared chapters (exact flags are rebuilt from them, whatever the save held).
  for(const c of chapters)applyUnlocks(a,c);
  return a;
}
// COMMON-0: one chapter's unlocks. Without a result (loading) exact and conditional flags are rebuilt from
// the cleared chapters; with the settled result (a win) flags are only switched on and branches read the result.
export function applyUnlocks(p,def,result=null){
  const u=def?.unlocks;
  if(!u)return;
  const cleared=p.clearedStages.includes(def.number);
  if(!result)for(const flag of u.exact)p.unlocks[flag]=cleared;
  if(cleared)for(const flag of u.flags)p.unlocks[flag]=true;
  for(const {flag,minEarnedB} of u.conditional){
    if(!result)p.unlocks[flag]=cleared&&earnedB(p)>=minEarnedB;
    else if(cleared&&earnedB(p)>=minEarnedB)p.unlocks[flag]=true;
  }
  if(result)for(const branch of u.branches)if(result[branch.when]){
    for(const flag of branch.flags)p.unlocks[flag]=true;
    if(!p.altBranchesCleared.includes(branch.altBranch))p.altBranchesCleared.push(branch.altBranch);
  }
}
export function saveLoadout(p,index){
  if(!Number.isInteger(index)||index<0||index>=p.loadouts.length)return false;
  p.loadouts[index]={...p.assembly};
  return true;
}
export function loadLoadout(p,index){
  if(!Number.isInteger(index)||index<0||index>=p.loadouts.length)return null;
  const saved=p.loadouts[index];
  if(!saved)return null;
  const missing=[],used=new Map();
  p.assembly=Object.fromEntries(slots.map(slot=>{
    const id=saved[slot.id],part=own(parts,id)?parts[id]:null;
    if(!id)return [slot.id,null];
    if(part?.allowed.includes(slot.id)&&!part.pending&&(used.get(id)??0)<unitsOwned(p,id)){
      used.set(id,(used.get(id)??0)+1);return [slot.id,id];
    }
    missing.push(slot.name);
    return [slot.id,null];
  }));
  return missing;
}
// COMMON-0 C-9: the tier table (parts.mjs shopTiers) says how each shop tier opens.
export function partForSale(p,item){
  if(item?.tier==null)return true;
  const t=shopTiers.find(row=>row.tier===item.tier)??{chapter:item.tier,gate:'cleared'};
  if(t.gate==='unlock')return p.unlocks[item.unlock]===true;
  if(t.gate==='contract')return !!p.contracts[t.chapter]?.clears;
  return p.clearedStages.includes(t.chapter)&&(!item.unlock||p.unlocks[item.unlock]);
}
export function purchase(p,id){
  const item=parts[id],price=unitPrice(p,id);
  if(!p.contracts[1].clears||!item||!price||item.pending||!partForSale(p,item)||!canOwnMore(p,id)||p.credits<price)return false;
  p.credits-=price;p.inventory=[...p.inventory,id];
  p.partPayments={...p.partPayments,[id]:[...payments(p,id),price]};return true;
}
export function partRefund(p,id){
  const list=payments(p,id),price=list.at(-1)??0;
  const reason=!price?(id==='api-4'&&p.training?.grants?.['tr-01']==='unit'?'보상 부품':starters.includes(id)?'초기 지급 부품':'보상 부품'):
    unitsSpare(p,id)<1?'장착 중 · 해제 후 판매':'';
  return {price,reason};
}
// Selling takes a spare (unfitted) unit and refunds the last purchase of that part.
export function sellPart(p,id){
  if(!p.inventory.includes(id))return false;
  const {price,reason}=partRefund(p,id);
  if(reason||!Number.isSafeInteger(p.credits+price))return false;
  p.credits+=price;
  const at=p.inventory.lastIndexOf(id);
  p.inventory=p.inventory.filter((_,i)=>i!==at);
  const list=payments(p,id).slice(0,-1),next={...p.partPayments};
  if(list.length)next[id]=list;else delete next[id];
  p.partPayments=next;
  return true;
}
// Which other hardpoint gives up its unit when this one takes the part (null when a spare unit exists).
export function displacedSlot(p,slot,id,assembly=p.assembly){
  if(!id||assembly[slot]===id)return null;
  const others=Object.keys(assembly).filter(key=>key!==slot&&assembly[key]===id);
  return others.length>=unitsOwned(p,id)?others[0]??null:null;
}
export function equip(p,slot,id){
  if(!own(factory,slot)||id!==null&&(!p.inventory.includes(id)||parts[id]?.pending||!parts[id]?.allowed.includes(slot)))return false;
  // Each fitted hardpoint uses one owned unit. Without a spare, the part moves from its other hardpoint.
  const next={...p.assembly},moved=displacedSlot(p,slot,id);
  if(moved)next[moved]=null;
  next[slot]=id;
  p.assembly=next;return true;
}
// HANGAR-SHOP: before the first v6 write the old save is copied once, in the backup format.
export function preserveBeforeMigration(db,now=Date.now()){
  try{
    const raw=db.getItem(saveKey);
    if(raw==null||db.getItem(premigrationKey)!=null)return false;
    const version=JSON.parse(raw)?.version;
    if(!Number.isInteger(version)||version>=saveVersion)return false;
    db.setItem(premigrationKey,JSON.stringify({savedAt:now,version,payload:{[saveKey]:raw}}));
    return true;
  }catch{return false;}
}
export const upgradeCost=(p,key)=>100;
export function upgrade(p,key){
  const cost=upgradeCost(p,key);
  if(!upgradeKeys.includes(key)||p.b<cost||(p.up[key]??0)>=upgradeCap(p,key))return false;
  p.b-=cost;p.up[key]=(p.up[key]??0)+1;return true;
}
// FLOW-FIX B: one table of chapter bounty ceilings. The settlement and the battle glass both read it
// through creditedBounty, so the amount shown on a kill is the amount the debrief pays.
export const bountyLimits=Object.freeze(Object.fromEntries(chapters.filter(c=>c.settlement).map(c=>[c.number,c.settlement.bountyLimit])));
export const creditedBounty=(contractId,raw)=>Math.min(bountyLimits[contractId]??Infinity,raw);
// COMMON-0: the debrief of any chapter from its settlement rows. A row pays `amount` when its flag is set,
// or `amount` per unit for a count row; `sign:-1` deducts (the chapter 5 toll). Goals are a flag (set or not)
// or a count threshold. The ledger keeps every row under its key (a bool for `out:'bool'`).
export function chapterReport(number,run){
  const {par,rows,goals}=chapterDef(number).settlement,flags=run.flags,raw={},paid={};
  let bonus=0;
  for(const row of rows){
    const value=flags[row.flag],amount=row.count?value*row.amount:value?row.amount:0;
    raw[row.key]=value;bonus+=(row.sign??1)*amount;
    paid[row.key]=row.out==='bool'?!!value:amount;
  }
  const tactics=goals.map(([key,count])=>count==null?Boolean(raw[key]):raw[key]>=count);
  return {...evaluate(run,number,registry[number-1].baseCR,par,bonus,tactics),...paid};
}
// The chapter modules import these names.
export function report(run){return chapterReport(1,run);}
export function dockReport(run){return chapterReport(2,run);}
export function relayReport(run){return chapterReport(3,run);}
export function observatoryReport(run){return chapterReport(4,run);}
export function highwayReport(run){return chapterReport(5,run);}
export function borderReport(run){return chapterReport(6,run);}
export function archiveReport(run){return chapterReport(7,run);}
export function abyssReport(run){return chapterReport(8,run);}
function evaluate(run,contractId,base,par,bonus,goals){
  const emplacementBounty=run.emplacementBounty??0;
  const bounty=creditedBounty(contractId,run.bounty-emplacementBounty)+emplacementBounty;
  const gross=base+bonus+bounty,ammo=Math.round(run.ammoCost);
  const maxKits=run.stats.repairKits??3;
  const repair=Math.round((run.stats.ap-run.p.ap)*2.3+(maxKits-run.p.kits)*2200);
  const net=Math.max(0,gross-ammo-repair);
  const time=Math.min(1,par/Math.max(1,run.time)),condition=.8*run.p.ap/run.stats.ap+.2*run.p.kits/maxKits;
  const tactics=goals.filter(Boolean).length/goals.length;
  const ratings=[time,condition,net/gross,tactics];
  const score=Math.round(35*ratings[0]+30*ratings[1]+20*ratings[2]+15*ratings[3]);
  const grade=score>=90?'S':score>=80?'A':score>=68?'B':score>=54?'C':'D';
  return {id:run.id,contractId,score,grade,ratings,par,time:run.time,kills:run.kills,gross,base,bonus,bounty,ammo,repair,net};
}
// Extra training funds are paid only for forward progress on the new
// voyage. Replays and switching a previous branch must not farm the grant.
// SKIP-1: a passed chapter counts as cleared for every gate (shop, training, bench, mail) but was never won,
// so its first real win is still the first clear.
export const passedBy=(p,id)=>!!p.skipped?.includes(id);
export const unflown=(p,id)=>!p.contracts[id]?.clears||passedBy(p,id)&&!p.contracts[id].best;
export function crossingReward(p,id){
  if(unflown(p,id))return registry[id-1]?.campaignB??0;
  if(!p.voyage||p.loopCount<2||p.voyage.includes(id)&&!passedBy(p,id)||p.rewardedLegs?.includes(id))return 0;
  if(id>1&&!p.voyage.includes(id-1))return 0;
  // Each new voyage adds 600 B from chapters, 600 from its new opponents.
  return voyageBench?20:p.loopCount===2?70:100;
}
const dropPass=(p,id)=>{
  if(!passedBy(p,id))return;
  p.skipped=p.skipped.filter(n=>n!==id);
  if(!p.skipped.length)delete p.skipped;
};
export function settle(p,r){
  if(typeof r.id!=='string'||!r.id||p.history.includes(r.id))return false;
  if(r.trainingId){
    const id=r.trainingId;
    if(!trainingAvailable(p,id)||!trainingIds.includes(id)||!Number.isFinite(r.time)||r.time<0)return false;
    p.history.push(r.id);
    const log=p.training.records[id]??={clears:0,best:null,passed:false};
    if(r.passed===true){
      log.clears++;log.passed=true;log.best=Math.min(log.best??Infinity,r.time);
      if(!p.training.rewarded.includes(id))creditTraining(p,id,trainingReward(p,id));
    }
    return true;
  }
  if(r.arenaRank){
    if(!arenaAvailable(p,r.arenaRank))return false;
    p.history.push(r.id);
    if(!arenaWon(p,r.arenaRank)){
      const entry=allDuels.get(r.arenaRank);
      const cleared=duelRecord(p,entry.rank);
      p.credits+=arenaPurse(p,entry);cleared.push(entry.rank);p.b+=entry.b;
      if(dComplete(p))p.unlocks.dRankComplete=true;
      for(const flag of entry.flags)p.unlocks[flag]=true;
      // Conditional chapter unlocks (the 500 B terminal armor) can also be reached through arena B.
      for(const c of chapters)for(const {flag,minEarnedB} of c.unlocks?.conditional??[])
        if(p.clearedStages.includes(c.number)&&earnedB(p)>=minEarnedB)p.unlocks[flag]=true;
    }
    return true;
  }
  const id=r.contractId??1;
  if(!Number.isInteger(id)||id<1||id>30||!chapterOpen(p,id))return false;
  const def=chapterDef(id),log=p.contracts[id]??=record(),first=unflown(p,id);
  const reward=crossingReward(p,id);
  p.history.push(r.id);log.clears=first?1:log.clears+1;p.credits+=r.net;p.b+=reward;
  if(first&&voyageBench&&id<=6)p.trainingNotice=id;
  if(first){if(!p.clearedStages.includes(id))p.clearedStages.push(id);}
  else if(reward)(p.rewardedLegs??=[]).push(id);
  dropPass(p,id);
  applyUnlocks(p,def,r);
  // Per-contract records (chapter 1 blackbox/relic, chapter 2 servers/workshop) keep the best outcome.
  for(const [key,from] of Object.entries(def?.record??{}))log[key]||=!!r[from];
  if(!log.best||r.score>log.best.score||r.score===log.best.score&&r.time<log.best.time)log.best=r;
  p.stageRanks[id]=log.best.grade;
  return true;
}
export function applyPaint(p,field,color){
  if(!own(defaultPaint,field)||!/^#[0-9a-f]{6}$/i.test(color))return false;
  p.paint[field]=color;return true;
}
// S18/19-D: OS tuning 'whaleArmor' (A-04 win, 원안 '고래 장갑 코어 내구도 강화 (최대 AP +1,500 영구 추가)').
export const whaleArmorAP=1500;
export const buildStats=p=>{
  const s=frameStats(p.assembly,p.up);
  if(p.unlocks?.whaleArmor&&p.osTuning?.whaleArmor!==false)s.ap+=whaleArmorAP;
  return s;
};

// COMMON-0 C-10: a generated duel (arena.json `opensAfter`) opens with the clear of that chapter.
// Hidden Arena (H-01 ~ H-07) opens once every standard Arena challenger in the active campaign is defeated.
export const arenaAvailable=(p,rank)=>hiddenDuels.has(rank)?hiddenArenaUnlocked(p):voyageBench&&(rank===1||rank===2)?(p.loopCount??1)>=2&&(rank===2||arenaWon(p,2)):duels.has(rank)&&(duels.get(rank).opensAfter?p.clearedStages.includes(duels.get(rank).opensAfter):rank===qwenRank?p.unlocks.arenaA05Qwen:rank===guardrailChallenge?p.unlocks.guardrailChallenge2:
  rank===10||rank===11?p.clearedStages.includes(6):rank===highwayChallenge?p.clearedStages.includes(5):rank>=16?p.unlocks.arenaD&&(rank===18||p.arenaCleared.includes(rank+1)):
  rank===15?p.clearedStages.includes(4):p.clearedStages.includes(3)&&(rank===13||p.arenaCleared.includes(13)));
export const bProgress=p=>({value:p.b%100,label:(p.b%100)+' / 100 B'});
export const repairCapacity=p=>3+(p.up?.kits??0)+(p.inventory?.includes('os-exp')?parts['os-exp'].repairBonus:0);
// S9-D: OS-RES raises every repair kit from 3,500 to 4,800 AP while it is owned (like OS-EXP).
export const repairAmount=p=>(p.inventory?.includes('os-res')?parts['os-res'].repairAP:3500)+250*(p.up?.repair??0);

// AC6-style 3-Playthrough Branching & 3 Faction Endings (프론티어 / 소버린 / 3회차 진정한 초지능)
// Stored on existing profile fields (loopCount, altBranchesCleared, endingsUnlocked) with zero save-schema break.
export const campaignEndings=Object.freeze(['frontier','sovereign','true-agi']);
export const campaignDecisions=Object.freeze([
  {id:'act2-frontier',act:2,slot:'act2',faction:'frontier',missionType:'defense',loopMin:1,requiresEndings:[],requiresChoices:[]},
  {id:'act2-sovereign',act:2,slot:'act2',faction:'sovereign',missionType:'salvage',loopMin:1,requiresEndings:[],requiresChoices:[]},
  {id:'act3-frontier',act:3,slot:'act3',faction:'frontier',missionType:'escort',loopMin:1,requiresEndings:[],requiresChoices:[]},
  {id:'act3-sovereign',act:3,slot:'act3',faction:'sovereign',missionType:'recon',loopMin:1,requiresEndings:[],requiresChoices:[]},
  {id:'act3-doseon-trace',act:3,slot:'act3',faction:'third',missionType:'recon',loopMin:3,requiresEndings:['frontier','sovereign'],requiresChoices:[]},
  {id:'act4-frontier',act:4,slot:'act4',faction:'frontier',missionType:'assault',loopMin:1,requiresEndings:[],requiresChoices:[]},
  {id:'act4-sovereign',act:4,slot:'act4',faction:'sovereign',missionType:'pursuit',loopMin:1,requiresEndings:[],requiresChoices:[]},
  {id:'act4-doseon-scan',act:4,slot:'act4',faction:'third',missionType:'defense',loopMin:3,requiresEndings:['frontier','sovereign'],requiresChoices:['act3-doseon-trace']},
]);
const decisionById=new Map(campaignDecisions.map(d=>[d.id,d]));
export function decisionOpen(p,id){
  const def=decisionById.get(id);
  if(!def)return false;
  if((p.loopCount??1)<def.loopMin)return false;
  const endings=p.endingsUnlocked??[],choices=p.altBranchesCleared??[];
  if(!def.requiresEndings.every(e=>endings.includes(e)))return false;
  if(!def.requiresChoices.every(c=>choices.includes(c)))return false;
  return true;
}
export function recordDecision(p,id){
  if(!decisionOpen(p,id))return false;
  const def=decisionById.get(id);
  p.altBranchesCleared=(p.altBranchesCleared??[]).filter(c=>decisionById.get(c)?.slot!==def.slot);
  p.altBranchesCleared.push(id);
  return true;
}
export function trueEndingEligible(p){
  const endings=p.endingsUnlocked??[],choices=p.altBranchesCleared??[];
  return (p.loopCount??1)>=3&&endings.includes('frontier')&&endings.includes('sovereign')&&
    choices.includes('act3-doseon-trace')&&choices.includes('act4-doseon-scan');
}
export function resolveEndingRoute(p){
  if(trueEndingEligible(p))return 'true-agi';
  const choices=p.altBranchesCleared??[];
  if(choices.includes('act4-sovereign'))return 'sovereign';
  if(choices.includes('act4-frontier'))return 'frontier';
  let frontier=0,sovereign=0;
  for(const c of choices){
    const f=decisionById.get(c)?.faction;
    if(f==='frontier')frontier++;
    else if(f==='sovereign')sovereign++;
  }
  return sovereign>frontier?'sovereign':'frontier';
}
// Lifetime clears still own equipment, rewards, mail, training and arena gates.
export const voyageClears=p=>p.voyage??p.clearedStages;
export function finishCrossing(p,n,route,decision){
  const done=voyageClears(p);
  if(n>1&&!done.includes(n-1))return false;
  if(n>=24&&route!==resolveEndingRoute(p))return false;
  if(decision){
    const def=decisionById.get(decision);
    if(!def||({2:10,3:17,4:23})[def.act]!==n||!decisionOpen(p,decision))return false;
    if(n===17&&decision!=='act3-doseon-trace'&&p.altBranchesCleared.includes('act4-doseon-scan')){
      p.altBranchesCleared=p.altBranchesCleared.filter(id=>id!=='act4-doseon-scan');
      p.voyage=done.filter(v=>v<23);
    }
    if(n===23&&!p.altBranchesCleared.includes(decision))p.voyage=done.filter(v=>v<=23);
    recordDecision(p,decision);
  }
  if(n===28&&route==='true-agi'&&!p.sealedLog){
    p.sealedLog=true;p.readMails=(p.readMails??[]).filter(k=>k!=='log-28');
  }
  if(n===30){
    if(!completeEnding(p,route))return false;
    p.voyage=[];
  }else if(p.voyage&&!p.voyage.includes(n))p.voyage.push(n);
  return true;
}
// SKIP-1: move past a chapter without a win. Nothing is paid and no record is written. The finale is always flown.
export function passCrossing(p,n,route,decision){
  if(!Number.isInteger(n)||n<1||n>29||!chapterOpen(p,n)||voyageClears(p).includes(n))return false;
  const log=p.contracts[n]??=record(),first=!log.clears,known=p.clearedStages.includes(n);
  if(!known)p.clearedStages.push(n);
  if(!finishCrossing(p,n,route,decision)){
    if(!known)p.clearedStages=p.clearedStages.filter(id=>id!==n);
    return false;
  }
  log.clears=Math.max(1,log.clears);
  if(first&&voyageBench&&n<=6)p.trainingNotice=n;
  p.skipped=[...new Set([...(p.skipped??[]),n])];
  applyUnlocks(p,chapterDef(n));
  return true;
}
export function completeEnding(p,ending=resolveEndingRoute(p)){
  if(!campaignEndings.includes(ending))return false;
  if(ending==='true-agi'&&!trueEndingEligible(p))return false;
  p.endingsUnlocked??=[];
  if(!p.endingsUnlocked.includes(ending))p.endingsUnlocked.push(ending);
  p.rewardedLegs=[];
  // Chapters passed on this voyage and won on an earlier one are plain clears again.
  for(const id of [...(p.skipped??[])])if(p.contracts[id]?.best)dropPass(p,id);
  p.loopCount=Math.min(3,Math.max((p.loopCount??1)+1,p.endingsUnlocked.length+1));
  // Reset per-loop slot decisions for the new loop while preserving endings, gear, CR, B, and arena progress.
  p.altBranchesCleared=(p.altBranchesCleared??[]).filter(c=>!decisionById.has(c));
  return true;
}
