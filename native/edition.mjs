import {failureReview} from './flight-record.mjs';
import {stage as stage1} from './stage.mjs';
import {arenaStage as dockArena} from './stage02.mjs';
import {relayArena} from './stage03.mjs';
import {observatoryArena} from './stage04.mjs';
import {highwayArena} from './stage05.mjs';
import {borderArena} from './stage06.mjs';
import {guardrailArena} from './guardrail-arena.mjs';
import {arenaRoster,hiddenArenaRoster,contracts,mails,returning as onVoyage} from './season.mjs';
import {stages} from './missions.mjs';
import {Hangar,flatHangar,paintHangarComms} from './hangar.mjs';
import {hangarEntry} from './hangar-entry.mjs';
import {preparationAtCut} from './hangar-launch.mjs';
import {ContractSortie,outfit} from './sortie.mjs';
import {markTutorial,setTutorialMode,tutorialFinished,trainingAvailable,trainingChapter,trainingReward,trainingIds} from './profile.mjs';
import {openLogbook,entryLine,dayAway,skipStreak} from './logbook.mjs';
import {defeatDiagnosis,recommendTraining,trainingResultRows,trainingRewardLabel,trainingStage,trainingSubject,trainingTitle} from './training.mjs';
import {coachFor} from './tutorial.mjs';
import {CoachHand} from './coach-hand.mjs';
import {loadProfile,preserveBeforeMigration,saveKey,backupKey,pendingSaveKey,flightPrefix,campaignBackup,changeCampaign,recoverCampaign,arenaAvailable,arenaPurse,arenaWon,qwenRank,settle as pay,chapterDef,chapterOpen,earnedB,gradeCrossings,recordDecision,finishCrossing,passCrossing,unflown,voyageClears,limitBuild,crossingReward} from './profile.mjs';
import {qwenArena} from './qwen-arena.mjs';
import {sampleData} from './benchmark.mjs';
import {arenaBuilders,generatedArena} from './arena-generator.mjs';
import {setReturnPortrait} from './portraits.mjs';
import {saveProfile as saveFlight} from '../engine/profile.mjs';
import {missionTime} from '../ui/mission-report.mjs';
import {checkpointKey} from '../engine/checkpoints.mjs';
import {TitleFlight} from './title.mjs';
import {flow,flowFrame} from './flow-log.mjs';
import {controlsGuide} from './controls-guide.mjs';
import {turretRangeKinds,turretRangeStage,turretTestFromQuery} from './stage-turret-test.mjs';
import {frontEpoch,frontYaw} from '../render/xr-front.mjs';
const fmt=n=>Math.round(n).toLocaleString('ko-KR');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const row=(label,value)=>({label,value:String(value)});
// S9-D: the grade banner text (original sheet wording: stage_06 4 '중견 모델', stage_09 4 '대형 모델급(Large-Scale Core)').
const gradeBanner=g=>'시스템 등급 승격 · '+g.label;
const debit=n=>Math.round(n)?'−'+fmt(n):'0';
const stagesByNumber=new Map(stages.map(s=>[s.episode,s]));

// Keep the loading scene in headset reference space. The combat rig can move
// while the destination is being prepared under the loading cover. The card
// stands level, 1.82 m ahead on the aligned XR front; head yaw and pitch while
// loading do not move it.
export function installDeckLoading(LoadingCard,{PerspectiveCamera,Vector3}){
  const camera=new PerspectiveCamera(65,1,.12,20),forward=new Vector3();
  const draw=LoadingCard.prototype.draw;
  // XR-TRANSITION: the shutter's tunnel stands around the pilot with the card (it stayed at the scene origin, so in
  // an offset reference space, as in the walkable hangar, the pilot saw the card alone), each shutter is placed anew,
  // and the shutter veil reaches the shared drawing code.
  LoadingCard.prototype.draw=function(renderer,_camera,card,veil=0,shutter=null){
    const xr=renderer.xr,space=xr.getReferenceSpace(),yaw=frontYaw(xr);
    const stale=this.deckLoadingCard!==card||this.frontEpoch!==frontEpoch()||this.deckShutter!==shutter;
    const pose=stale&&space&&xr.getFrame()?.getViewerPose(space);
    if(pose){
      forward.set(-Math.sin(yaw),0,-Math.cos(yaw));
      this.middle.copy(pose.transform.position);
      this.anchor.up.set(0,1,0);
      this.anchor.position.copy(this.middle).addScaledVector(forward,1.82);
      this.anchor.lookAt(this.middle);
      this.room.position.copy(this.middle);this.room.rotation.set(0,yaw,0);
      this.veil?.position.copy(this.middle);
      this.deckLoadingCard=card;this.deckShutter=shutter;this.frontEpoch=frontEpoch();
      this.shutter=shutter;this.rig=null;
    }
    if(this.deckLoadingCard===card)this.active=this.ready=true;
    return draw.call(this,renderer,camera,card,veil,shutter);
  };
}

if(typeof document!=='undefined'){
  const [{LoadingCard},three]=await Promise.all([import('../render/loading-card.mjs'),import('three')]);
  installDeckLoading(LoadingCard,three);
}
function open(source,testing=false,select=()=>{}){
  const key=k=>flightPrefix+k;
  const optionalRead=k=>{try{return source?.getItem(k)??null;}catch{return null;}};
  const checkpointKeys=stages.map(s=>key(checkpointKey(s)));
  let generation=optionalRead(backupKey),activeSave=optionalRead(saveKey);
  const stillCurrent=()=>optionalRead(pendingSaveKey)===null&&optionalRead(backupKey)===generation;
  const checkWrite=k=>{if(checkpointKeys.includes(key(k))&&!stillCurrent())throw new Error('Campaign replaced');};
  const storage={getItem:k=>optionalRead(key(k)),setItem(k,v){checkWrite(k);source.setItem(key(k),v);},
    removeItem(k){checkWrite(k);source?.removeItem(key(k));}};
  // HANGAR-SHOP: keep the pre-v6 save once before the migrated profile is first written back.
  if(source)preserveBeforeMigration(source);
  let p=loadProfile(source),retryProfile=null,frame=null,signature='',models=null,deckScene,preparingModels;
  // ONB-2: a tutorial choice made before any save exists (or in a sortie that was lost) waits here for the next save.
  let tutorialChoice=null;
  const deckKey='project-raven.vr-hangar.v1',vrDeck={fast:false,vignette:true};
  try{
    const saved=JSON.parse(source?.getItem(deckKey));
    vrDeck.fast=saved?.fast===true;vrDeck.vignette=saved?.vignette!==false;
  }catch{}
  // Device notes (logbook.mjs). A day or more since the last one brings the story so far with the next arrival.
  const book=openLogbook(source);
  let noted=-Infinity;
  function persist(){
    try{
      if(!stillCurrent()||optionalRead(saveKey)!==activeSave)return false;
      const next=JSON.stringify(p);source.setItem(saveKey,next);activeSave=next;tutorialChoice=null;return true;
    }catch{return false;}
  }
  // The separate stage picker uses an isolated memory store. Never seed the player's save.
  const trial=testing&&onVoyage?new URLSearchParams(globalThis.location?.search).get('route'):null;
  const trialId=trial==='true-agi'?'act4-doseon-scan':trial==='sovereign'?'act4-sovereign':null;
  let hasMute=false;
  try{
    const prior=JSON.parse(source?.getItem(saveKey));
    hasMute=typeof prior?.muted==='boolean';
    const storedFlight=JSON.parse(storage.getItem('super-ai-wars.gulf-sortie.v1'));
    if(storedFlight?.frame&&storedFlight.frame!=='commander')storage.setItem('super-ai-wars.gulf-sortie.v1',JSON.stringify({...storedFlight,frame:'commander'}));
  }catch{}
  function fitted(build=p){
    const f=outfit(build);
    f.attachWeapon=(socket,slot)=>models?.attachWeapon(f,socket,slot);
    if(f.treads)f.attachTracks=(root,livery)=>models?.attachTracks(root,livery);
    if(f.legModel)f.attachLegs=(hip,shin,side)=>models?.attachLegs(f,hip,shin,side)??false;
    // S20-D: FM-03's launched Dodge pods are drawn by the same hooks (models.mjs drawDogePods).
    if(f.weapons.some(w=>w.id==='fm-02'||w.part?.ram)){
      f.mountBaoBits=(rig,group)=>models?.mountBaoBits(f,rig,group);
      f.drawBaoBits=(view,run)=>models?.drawBaoBits(view,run);
    }
    f.prepareWeaponModels=modelReady;return f;
  }
  function current(){const s=JSON.stringify([p.assembly,p.paint,p.up,p.unlocks,p.osTuning,p.inventory.includes('os-exp'),p.inventory.includes('os-res')]);if(signature!==s){frame=fitted();signature=s;}return frame;}
  const modelReady=()=>preparingModels??=Promise.all([import('./models.mjs'),import('./hangar-scene.mjs')])
    .then(async ([kit,scene])=>{
      const [,finish]=await Promise.all([kit.prepareWeapons(),scene.loadRavenHangarFinish()]);
      models=kit;signature='';
      scene.installHangarScene(hangar,name=>hangar.soundCue?.(name),finish);deckScene=scene;
    }).catch(error=>{preparingModels=null;throw error;});
  function sync(profile){
    if(hasMute)profile.muted=p.muted;else p.muted=!!profile.muted;
    profile.frame='commander';profile.credits=p.credits;profile.paidRuns=[...p.history];
    profile.campaign.completed=stages.filter(s=>journey().includes(s.episode)).map(s=>s.episode);
    profile.campaign.records={};
    profile.clears=Object.values(p.contracts).reduce((sum,c)=>sum+c.clears,0);
    for(const [id,c] of Object.entries(p.contracts))if(c.best){
      profile.campaign.records[id]={best:c.best.time,last:c.best.time,frame:'commander',clears:c.clears,reward:c.best.net,kills:c.best.kills};
    }
  }
  let returnLines=[],returnRun=null,failedRadio=null;
  let arrivalAudio=null;
  let radioStamp=null,shownHome=null,lastDeckCall,lastAnnouncement;
  // COMMON-0: a chapter is flown once the chapters its registry entry requires are cleared.
  const journey=()=>onVoyage?voyageClears(p):p.clearedStages;
  const available=id=>stagesByNumber.has(id)&&((testing&&onVoyage)||(chapterOpen(p,id)&&(!onVoyage||id===1||journey().includes(id-1))));
  // C-10: each arena row names its builder (arena.json `builder`); `generated` rows reuse a campaign boss.
  const arenaStage=(entry,repeat)=>{
    const reward=arenaPurse(p,entry);
    const stage=(arenaBuilders[entry.builder]??generatedArena)(entry,reward,repeat);
    if(onVoyage){
      stage.benchmark=sampleData(entry);
      stage.place=stage.area='지능 벤치 · '+stage.benchmark.rank;
      stage.title=stage.benchmark.rank+' · '+entry.name;
      stage.briefing=stage.benchmark.hint;
    }
    return stage;
  };
  const findArena=rank=>arenaRoster.find(e=>e.rank===rank)??hiddenArenaRoster.find(e=>e.rank===rank);
  function chooseDuel(rank){
    const entry=findArena(rank);
    if(!entry||!arenaAvailable(p,rank))return false;
    select(arenaStage(entry,arenaWon(p,rank)));return true;
  }
  const hangar=new Hangar(()=>retryProfile??p,available,()=>retryProfile?true:persist(),n=>{
    if(!available(n))return false;
    const index=stages.indexOf(stagesByNumber.get(n));
    if(index<0)return false;
    select(index);return true;
  },chooseDuel,source);
  const selectedBranches=new Map();
  const visit=()=>{if(onVoyage&&!testing&&book.visit(Date.now())>=dayAway)hangar.pendingRecap=true;};
  visit();
  if(onVoyage&&typeof location!=='undefined'&&new URLSearchParams(location.search).has('recap'))hangar.pendingRecap=true;
  // SKIP-1: only the chapter that holds the voyage up is counted; replays, the bench, training and the finale are not.
  const streakOf=run=>{
    const s=run?.stage,n=s?.episode;
    return onVoyage&&!testing&&s?.sounding&&!s.trainingId&&!s.arenaRank&&!s.emplacementTest&&n<30&&!journey().includes(n)?n:0;
  };
  hangar.missionData=id=>stagesByNumber.get(id);
  hangar.chooseBranch=(n,id)=>{if(id)selectedBranches.set(n,id);};
  hangar.arenaData=entry=>arenaStage(entry,arenaWon(p,entry.rank));
  hangar.chooseTraining=id=>{
    if(!trainingAvailable(p,id)||!trainingSubject(id))return false;
    select(trainingStage(id,p));return true;
  };
  // TURRET-VISUAL: the hangar's 「포대 시험장」 rows enter the existing turret range data (no reward, no save).
  hangar.chooseTurretRange=key=>{
    if(!trainingAvailable(p)||!(key==='all'||turretRangeKinds.includes(key)))return false;
    select(turretRangeStage(key));return true;
  };
  const deck=hangarEntry(hangar,current,fitted);
  const runGenerations=new WeakMap();
  const api={storage,available,hangar,preparationAtCut,flow,flowFrame,controlsGuide,...deck,
    title:options=>new TitleFlight(options),
    saveToken:()=>optionalRead(saveKey),
    // ONB-2 tutorial: coach line for the HUD, interactive popup card + pause confirmation modals for Act 1, VR hand plate.
    tutorialCoach:(run,device,bindings)=>coachFor(run,device,bindings),
    tutorialPopup:(run,device,bindings)=>run?.tutorial?.popup?.(device,bindings)??null,
    tutorialModal:(run,device,bindings,xrMode)=>run?.tutorial?.modal?.(device,bindings,xrMode)??null,
    dismissTutorialModal:run=>run?.tutorial?.dismissModal?.()??false,
    tutorialActive:run=>Boolean(run?.tutorial?.active),
    tutorialOff(run){
      if(!run?.tutorial)return false;
      run.tutorial.stop();setTutorialMode(p,'off');tutorialChoice='off';
      // A first sortie before any save keeps the choice in memory; the next save writes it.
      if(optionalRead(saveKey)!==null)persist();
      return true;
    },
    tutorialMode:()=>p.tutorial?.mode??'auto',
    setTutorialMode(mode){if(!setTutorialMode(p,mode))return false;tutorialChoice=mode;if(optionalRead(saveKey)!==null)persist();return true;},
    coachHand:view=>new CoachHand(view),
    hasPendingSave:()=>optionalRead(pendingSaveKey)!==null,
    recoverSave(){
      try{return recoverCampaign(source);}catch{return false;}
    },
    migrateSave(){
      try{
        const saved=JSON.parse(activeSave);
        if(saved&&(saved.version<p.version||trainingIds.some(id=>p.training.grants?.[id]&&!saved.training?.grants?.[id])))return persist();
      }catch{return false;}
      return true;
    },
    refreshSave(){
      if(api.hasPendingSave())return;
      if(optionalRead(saveKey)===activeSave&&stillCurrent())return;
      generation=optionalRead(backupKey);activeSave=optionalRead(saveKey);p=loadProfile(source);
      try{hasMute=typeof JSON.parse(activeSave)?.muted==='boolean';}catch{hasMute=false;}
      signature='';
    },
    hasBackup:()=>Boolean(campaignBackup(source)),
    hangarUnlocked:()=>trainingAvailable(p),
    latestStage:()=>stages.find(s=>available(s.episode)&&!journey().includes(s.episode))??stages.findLast(s=>available(s.episode)),
    saveSummary(){
      const next=api.latestStage(),last=Math.max(1,...journey());
      return {chapter:last,title:stagesByNumber.get(last)?.title??stage1.title,next:next.title,
        credits:fmt(p.credits),b:fmt(p.b+100*Object.values(p.up).reduce((n,level)=>n+level,0)),loop:p.loopCount,
        time:missionTime(p.playSeconds||Object.values(p.contracts).reduce((n,c)=>n+(c.best?.time??0),0))};
    },
    changeSave(expected,restore){
      try{
        if(!source||!changeCampaign(source,checkpointKeys,expected,restore))return false;
      }catch{return false;}
      generation=optionalRead(backupKey);activeSave=optionalRead(saveKey);p=loadProfile(source);
      hasMute=false;signature='';returnLines=[];returnRun=null;book.clearStreak();hangar.pendingRecap=false;hangar.reset();return true;
    },
    beginRetry(run){
      retryProfile=structuredClone(run.stage.loaner?p:{...p,...run.frame.build});
      hangar.beginRetry(Boolean(run.checkpointId));
    },
    endRetry(apply){
      const draft=retryProfile;
      retryProfile=null;hangar.retry=null;hangar.reset();
      if(!apply||!draft)return null;
      return {assembly:draft.assembly,paint:draft.paint,up:draft.up};
    },
    flatHangar(card,element,transition,focus){
      hangar.flatCard=card;
      hangar.compactList=matchMedia('(pointer: coarse)').matches&&innerHeight<=520;
      hangar.roam?.paint();
      flatHangar(card,element,transition,focus,()=>hangar.card(),()=>hangar.soundCue?.('move'));
    },
    contractState:c=>hangar.status(c),setMuted(value){hasMute=true;p.muted=value;if(activeSave!==null)persist();},
    vrDeck,toggleDeck(key){
      if(!Object.hasOwn(vrDeck,key))return;
      vrDeck[key]=!vrDeck[key];
      try{source.setItem(deckKey,JSON.stringify(vrDeck));}catch{}
    },
    frame:current,weaponPreviews:()=>models.weaponPreviews(),prepareModels:modelReady,sync,
    homeLine:()=>returnRun?.comms.onAir,
    loadingCard(destination,stage=stages[0]??stage1){
      const dock=destination==='dock';
      if(!dock&&stage.trainingId){
        const s=trainingSubject(stage.trainingId);
        return {key:stage.id,partner:'pico',color:'#a7c9bf',arena:true,name:stage.place,portrait:null,
          caption:'훈련 '+s.code+' · '+s.name+' · 예상 '+s.limit+' · 첫 클리어 보상 '+trainingRewardLabel(p,s),src:stage.openingArt};
      }
      if(!dock&&stage.emplacementTest){
        const key=stage.turretRangeKey??'all';
        return {key:stage.id,partner:'pico',color:'#a7c9bf',arena:true,name:stage.title,portrait:null,
          caption:['포대 시험장',key==='all'?'6종 전체':key,'보상 없음','일시정지 → 격납고'].join('  ·  '),src:stage.openingArt};
      }
      if(!dock&&stage.arena){
        const {format,name,portrait}=stage.arena;
        return {key:stage.id,partner:'pico',color:'#a7c9bf',arena:true,name:stage.place,portrait,
          caption:[stage.benchmark?.rank??format,name,fmt(stage.reward)+' CR','1:1 · 리페어 0'].join('  ·  '),src:stage.openingArt};
      }
      const place=stage.place?.split(/\s*·\s*/).filter(segment=>segment!==stage.title).join(' · ');
      const destinationLabel=dock?'제1 도크':'의뢰 '+String(stage.episode).padStart(2,'0');
      return {key:dock?'raven-deck':stage.id,partner:'pico',color:'#a7c9bf',name:dock?'정비 데크':stage.title,
        caption:[destinationLabel,dock?'정비 단말과 작전실 연결':place].filter(Boolean).join(' · '),
        src:dock?'./assets/art/key-visual.webp':stage.openingArt};
    },
    sortie(s,record,options){
      const campaignProfile=trialId&&s.sounding&&s.episode>=23?{
        ...p,loopCount:3,endingsUnlocked:['frontier','sovereign'],altBranchesCleared:['act3-doseon-trace',trialId]
      }:p;
      if(onVoyage&&record&&s.episode>=24){
        const expected=s.berth?.resolveBranch?.({campaignProfile});
        if(!record.ledger?.zones?.includes('crossing-'+expected))record=null;
      }
      if(s.trainingId)s=trainingStage(s.trainingId,p);
      if(s.arenaRank)s=arenaStage(findArena(s.arenaRank),arenaWon(p,s.arenaRank));
      // ONB-2: chapter 1 from the start shows the tutorial once (or always), never on a checkpoint.
      const mode=p.tutorial?.mode??'auto';
      const directCh1=typeof location!=='undefined'&&new URLSearchParams(location.search).get('stage')==='return-01';
      const learn=s.tutorial?.harbor?(s.episode===1&&directCh1||!p.clearedStages.includes(s.episode)):s.episode===1&&s.tutorial&&!tutorialFinished(p);
      if(s.tutorial&&!record&&options?.tutorial==null&&(mode==='always'||mode==='auto'&&learn))
        options={...options,tutorial:{mode,seen:[...p.tutorial.seen],onComplete:id=>markTutorial(p,id)}};
      const build=options?.retryBuild??record?.build;
      const frame=s.loaner?{...fitted(s.loaner),loaner:true}:
        build?fitted({...build,up:limitBuild(build.up,p),unlocks:p.unlocks,osTuning:p.osTuning,inventory:p.inventory}):current();
      const run=new ContractSortie(s,frame,record,{...options,branch:options?.branch??selectedBranches.get(s.episode)??null,campaignProfile});
      runGenerations.set(run,generation);return run;
    },
    // Offered on the defeat screen once the same chapter was lost five times running.
    skipOffered:run=>run?.status==='lost'&&book.losses(streakOf(run)||-1)>=skipStreak,
    skipChapter(profile,run){
      if(!api.skipOffered(run)||!stillCurrent()||runGenerations.get(run)!==generation)return false;
      const prior=p,n=run.stage.episode,saved=optionalRead(saveKey);
      const latest=saved===activeSave?p:loadProfile(source),draft=structuredClone(latest);
      if(!passCrossing(draft,n,run.route?.branch,run.route?.decision))return false;
      const was=activeSave;activeSave=saved;p=draft;
      if(!persist()){p=prior;activeSave=was;sync(profile);return false;}
      book.clearStreak();returnRun=null;returnLines=[];
      hangar.pendingNotice=n+1;
      sync(profile);return saveFlight(storage,profile);
    },
    vrStep:step=>book.vrStep(step,Date.now()),
    vrEnd:result=>book.vrEnd(result,Date.now()),
    vrLine:()=>entryLine(book.vr),
    settle(profile,run){
      if(!stillCurrent()||runGenerations.has(run)&&runGenerations.get(run)!==generation)return false;
      const seen=[...(p.tutorial?.seen??[])];
      const latest=loadProfile(source);if(latest.history.length>=p.history.length){p=latest;activeSave=optionalRead(saveKey);}
      // Steps seen in earlier sorties of this session (a loss writes nothing) and an unsaved choice join this save.
      for(const id of seen)markTutorial(p,id);
      if(tutorialChoice)setTutorialMode(p,tutorialChoice);
      const r=run.ledger,first=unflown(p,r.contractId),saved=latest.history.includes(r.id);
      if(run.status==='won'&&streakOf(run))book.clearStreak();
      // Steps seen in this sortie survive the reload above and are saved with the win.
      for(const id of run.tutorial?.completed??[])markTutorial(p,id);
      if(run.tutorial?.stopped)setTutorialMode(p,'off');
      if(r.trainingId){
        const prior=p,draft=structuredClone(p);
        if(!pay(draft,r))return false;
        draft.playSeconds+=r.time;
        if(r.passed&&run.retryBuild&&!run.stage.loaner)draft.assembly={...run.retryBuild.assembly};
        p=draft;
        if(!persist()){p=prior;sync(profile);return false;}
        returnRun=run;returnLines=[];
        sync(profile);return saveFlight(storage,profile);
      }
      const advancingPort=onVoyage&&run.status==='won'&&run.route&&!voyageClears(p).includes(run.stage.episode);
      if(pay(p,r)){
        if(run.status==='won'&&onVoyage&&run.route){
          const applied=finishCrossing(p,run.stage.episode,run.route.branch,run.route.decision);
          if(applied&&advancingPort&&run.stage.episode<30)hangar.pendingNotice=run.stage.episode+1;
          if(applied&&run.stage.episode===30){
            run.ending=run.route.branch;
            selectedBranches.clear();
            if(hangar.state)hangar.state.branchPick={};
          }
        }else if(run.status==='won'&&run.route?.decision)recordDecision(p,run.route.decision);
        p.playSeconds+=r.time??0;
        if(run.retryBuild)p.assembly={...run.retryBuild.assembly};
        returnRun=run;
        // The chapter's return calls (registry debrief.returnRadio): on the first clear, or when a ledger flag is set.
        returnLines=[...(chapterDef(r.contractId)?.debrief?.returnRadio.find(call=>call.first?first:r[call.flag])?.lines??[])];
      }
      if(!saved&&!persist()){sync(profile);return false;}
      sync(profile);return saveFlight(storage,profile);
    },
    report(report,run){
      if(report.message==='공동 기체 AP 소진')report.message='기체 대파';
      if(run.stage.trainingId){
        const r=run.ledger,s=trainingSubject(r.trainingId),claimed=p.training.rewarded.includes(s.id);
        const reward=report.won?trainingReward(p,s.id):{credits:0};
        const code=s.part.toUpperCase();
        const banner=reward.grant==='unit'?code+' 지급 · 어셈블리에서 장착':
          reward.grant==='credits'?code+' 최대 보유 · '+fmt(reward.replacement)+' CR 대체 지급':null;
        report.trainingId=s.id;report.kicker='훈련 · '+s.code;
        report.title=report.won?'훈련 합격':'훈련 미달';
        report.image=run.stage.openingArt;report.message='';
        report.summary=[row('기록 시간',missionTime(r.time)),row('획득 크레딧',fmt(reward.credits)+' CR')];
        report.details=[row('첫 클리어 보상',!report.won?'0 CR':claimed?'이미 수령 · 0 CR':reward.credits?fmt(reward.credits)+' CR':code+' 1개'),
          ...(reward.grant==='unit'&&reward.credits?[row('지급 장비',code+' 1개')]:[]),
          row('탄약비 · 수리비','0 / 0 CR')];
        report.steps=[];
        report.settlement={reveal:report.won,payout:[...report.details,report.summary.at(-1)],
          review:[report.summary[0],...trainingResultRows(run).map(item=>row(item.label,item.value))],
          combat:[],grade:null,banners:banner?[banner]:[]};
        return;
      }
      if(run.stage.emplacementTest){
        report.trainingId='turret-range/'+(run.stage.turretRangeKey??'all');report.kicker='포대 시험장';
        report.title='시험 종료';report.image=run.stage.openingArt;report.message='';
        report.summary=[row('시험 시간',missionTime(run.time)),row('획득 크레딧','0 CR')];
        report.details=[row('보수','0 CR'),row('탄약비 · 수리비','0 / 0 CR')];report.steps=[];
        report.settlement={reveal:false,payout:[...report.details,report.summary.at(-1)],review:[report.summary[0]],combat:[],grade:null,banners:[]};
        return;
      }
      if(run.stage.arenaRank){
        report.arena=run.stage.benchmark?.rank??run.stage.arena.format;
        report.kicker=report.arena+(onVoyage?'　/　지능 벤치':'　/　ARENA');
        report.summary[0]=row('결투 시간',missionTime(report.won?run.ledger.time:run.time));
        report.summary.splice(1,2,row(onVoyage?'상대 랭킹':'대결 순위',report.arena));
        report.image=run.stage.openingArt;
        if(!report.won){
          report.title='모의전 패배';
          report.settlement=failureReview(run,report,defeatDiagnosis(run,p));
          report.details=[row('탄약비 · 수리비','0 / 0 CR')];
          return;
        }
        const r=run.ledger;
        const entry=findArena(r.arenaRank);
        report.details=[row('상금',fmt(r.net?entry.credits:0)+' CR'),row('탄약비 · 수리비','0 / 0 CR')];
        if(entry.b)report.details.push(row(onVoyage?'첫 승리 보상':'첫 승리 패러미터',r.net?'+'+entry.b+' B':'이미 획득'));
        if((typeof entry.rank==='string'||entry.rank===qwenRank||entry.grade==='A'||entry.grade==='S')&&r.net)report.details.push(row('해금',entry.unlock));
        if(r.net>entry.credits)report.details.splice(1,0,row('D랭크 제패','+'+fmt(r.net-entry.credits)+' CR'));
        report.summary.at(-1).value=fmt(r.net)+' CR';
        const unlock=report.details.find(line=>line.label==='해금');
        // S9-D (S-1 a): the first win that lifts lifetime B over a grade line announces the grade once.
        const grades=gradeCrossings(earnedB(p),arenaWon(p,entry.rank)?0:entry.b).map(gradeBanner);
        report.settlement={reveal:true,payout:[...report.details.filter(line=>line!==unlock),report.summary.at(-1)],
          review:report.summary.slice(0,-1),combat:[],grade:null,banners:[...(unlock?[unlock.value]:[]),...grades]};
        return;
      }
      const combat=report.details.slice(0,report.won?-4:-1),record=report.details.at(-1);
      report.image=run.stage.openingArt;
      if(!report.won){
        report.summary.at(-1).value='0 CR';
        const recommendation=run.actor?.hp<=0&&run.stats&&run.frame?.weapons&&run.mounts?recommendTraining(run,p):null;
        if(recommendation||run.bossEngaged>0)run.recommendedTraining=recommendation;
        report.settlement=failureReview(run,report,defeatDiagnosis(run,p),
          recommendation?trainingTitle(trainingSubject(recommendation)):'');
        return;
      }
      const r=run.ledger;
      const [bonusName,...amounts]=run.stage.mission.bonusDetail?.(r)??['선택 목표',r.bonus];
      report.details=[row('기본 보수',fmt(r.base)+' CR'),row(bonusName,amounts.map(fmt).join(' / ')+' CR'),
        row('격파 수당',fmt(r.bounty)+' CR'),row('탄약비 · 수리비',debit(r.ammo)+' / '+debit(r.repair)+' CR'),row('평가',r.grade+'　'+r.score)];
      // COMMON-0: the chapter's own debrief rows and unlock line come from the registry (debrief.rows/unlockLine).
      const debrief=chapterDef(r.contractId)?.debrief;
      for(const extra of debrief?.rows??[])report.details.push(row(extra.label,p.clearedStages.includes(r.contractId)?extra.repeat:extra.first));
      if(debrief?.unlockLine)report.details.push(row('해금',debrief.unlockLine));
      const next=r.contractId+1;
      if(!run.stage.sounding&&next<=30&&!stagesByNumber.has(next))report.details.push(row(next+'장 의뢰','작전 준비 중'));
      report.summary.at(-1).value=fmt(r.net)+' CR';report.message=run.stage.radio.clear.slice(0,2).join('　');
      const first=unflown(p,r.contractId);
      const announced=report.details.find(item=>item.label==='해금')?.value.split(' · ')??[];
      if(first){
      const courses=trainingIds.filter(id=>trainingChapter[id]===r.contractId&&!trainingAvailable(p,id));
      if(run.stage.sounding&&courses.length)announced.unshift('훈련 개방　'+courses.map(id=>trainingSubject(id).name).join(' · '));
      announced.push(...debrief?.firstBanners??[]);
    }
      if(first&&mails.some(mail=>mail.after==='stage'+String(r.contractId).padStart(2,'0')))announced.push('메일 도착');
      const gain=crossingReward(p,r.contractId);
      const grades=gradeCrossings(earnedB(p),gain).map(gradeBanner);
      const ratings=['시간','기체 보존','운용 효율','전술 보너스'].map((label,i)=>({label,value:r.ratings?.[i]??0}));
      report.settlement={reveal:true,grade:r.grade,ratings,banners:first?[...announced.slice(0,4-grades.length),...grades]:grades,
        payout:[...report.details.slice(0,3),row('탄약비',debit(r.ammo)+' CR'),row('수리비',debit(r.repair)+' CR'),
          row('획득 크레딧',fmt(r.net)+' CR'),
          row('누적 B',fmt(earnedB(p)+gain)+' B'+(run.stage.sounding&&gain?'  (+'+gain+')':''))],
        review:[report.details[4],record,...report.summary.slice(0,-1),row('기준 시간',missionTime(r.par??r.time)),
          row('리페어 사용',String(run.frame.repairKits-run.actor.repair)),...report.details.slice(5)],
        combat};
      if(onVoyage&&run.stage.episode===30&&report.won){
        report.title=run.stage.victory;
        report.settlement.banners=[run.stage.victory,'다음 항해 · 1화부터 재개','장비 · 벤치 기록 · 보유 자금 계승'];
      }
    },
    returned(){
      if(!returnLines.length)return;
      for(const key of returnLines.splice(0))returnRun.radio(key);
    },
    failure(run){
      const held=streakOf(run);
      if(held)book.lost(held);
      if(run.recommendedTraining!==undefined&&p.training.recommended!==run.recommendedTraining){
        const previous=p.training.recommended;
        p.training.recommended=run.recommendedTraining;
        if(!persist())p.training.recommended=previous;
      }
      run.comms.retire('failure');
      if(run.training?.guided&&!run.comms.busy)run.radio('gdn-return');
      if(run.comms.busy)failedRadio=run.comms;
    },
    attachRadio(run,sound){run.comms.attach(sound,failedRadio===run.comms?null:failedRadio);},
    stopRadio(sound,abandon=false,run=null){
      if(abandon){
        run?.comms.retire('abandon');
        if(failedRadio&&failedRadio!==run?.comms)failedRadio.retire('abandon');
        failedRadio=null;
      }
      sound.radio?.stop(undefined,!!failedRadio?.busy||run?.status==='won'&&run.comms.busy);
    },
    waitForRadio(run,sound,paused=false){
      if(run?.status==='lost')return;
      const channel=run?.comms??returnRun?.comms;
      if(!channel?.busy)return;
      if(channel.run?.stage.trainingId){channel.retire('abandon');return;}
      if(paused){channel.retiring=true;sound.resumeStory();}
      return channel.wait();
    },
    resetRadioClock(){radioStamp=null;},
    advanceRadio(run,mode,stamp,refresh,sound){
      const channel=run?.comms??returnRun?.comms;
      const advancing=['battle','result','hangar','returning'].includes(mode)||
        mode==='intro'&&!run?.openingPaused||mode==='dock'&&run?.status!=='active'||channel?.retiring;
      const dt=radioStamp===null?0:Math.max(0,(stamp-radioStamp)/1000);
      radioStamp=stamp;
      if(stamp-noted>60000){noted=stamp;visit();}
      if(advancing)channel?.advance(dt);
      if(failedRadio&&(!advancing||channel!==failedRadio))failedRadio.advance(dt);
      if(failedRadio&&!failedRadio.busy)failedRadio=null;
      const home=mode==='hangar'||mode==='dock';
      const reception=home&&hangar.state.screen==='act1'&&(hangar.state.id?.notice||hangar.state.id?.guide)?hangar.state.id:null;
      if(arrivalAudio&&arrivalAudio!==reception){
        sound?.stopVoice?.('dispatch');arrivalAudio=null;
      }
      if(reception&&!arrivalAudio&&!channel?.busy&&sound){
        arrivalAudio=reception;
        const take=hangar.card().voice;
        if(take)sound.voice?.(take,'dispatch',undefined,'도선');
      }
      deck.tickHangar(home);
      // SORTIE-SKY-SHOP: deck calls and chimes wait while the launch runs (no deck radio over the briefing).
      const commsHome=home&&!hangar.retry&&hangar.state.screen!=='act1'&&!hangar.launch.active;
      if(hangar.life.advance(commsHome,stamp,p,commsHome?hangar.signals(p):null,run??returnRun)){
        if(hangar.life.call&&hangar.life.call!==lastDeckCall)hangar.soundCue?.('radio');
        if(hangar.life.announcement&&hangar.life.announcement!==lastAnnouncement)hangar.soundCue?.('hangarChime');
        lastDeckCall=hangar.life.call;
        lastAnnouncement=hangar.life.announcement;
        if(mode==='hangar')paintHangarComms(document.getElementById('home'),hangar.card());
        refresh();
      }
      deckScene?.mixHangarAmbience(home&&!hangar.launch.active,hangar.state.screen!=='dock',stamp);
      if(mode==='hangar')deckScene?.advanceFlatHangar(stamp);
      const call=home&&returnRun?.comms.onAir;
      if(shownHome!==call){
        shownHome=call;
        const caption=document.getElementById('raven-home-radio');
        if(!caption)return;
        caption.hidden=!call;
        if(call){
          setReturnPortrait(caption.querySelector('.raven-return-portrait'),call);
          caption.querySelector('b').textContent=call.speaker;
          caption.querySelector('.return-copy').innerHTML=call.text.split(/([A-Za-z0-9]+(?:[./-][A-Za-z0-9]+)*)/g)
            .map((part,i)=>i%2?'<span class="return-term">'+esc(part)+'</span>':esc(part)).join('');
        }
        refresh();
      }
    },
  };
  return api;
}
export default {stages,open,testStage:turretTestFromQuery};
