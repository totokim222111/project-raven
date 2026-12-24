import {cockpitLayout,glassFootprints,setQuietTrial,sightSlotOrder,visorLayout} from './ui/visor-layout.mjs';
import {terms} from './ui/control-terms.mjs';
import {contactGlyph,glyphSize,onTarget,sightModes,sightState,targetTactic} from './ui/target-sight.mjs';
import {missionChecklist} from './engine/mission-checklist.mjs';
import {fittedFrame,frameOrder,frames,slots,upgrades,upgradeCap,upgradeCost} from './content/frames.mjs';
import {partners,portraitUrl} from './content/partners.mjs';
import {vrEnvironment,vrFailure,vrMessages,watchXRFocus} from './engine/vr-entry.mjs';
import {campaignObjective} from './engine/campaign-events.mjs';
import {beginArrival,sampleArrival,finishArrival} from './engine/arrival-flight.mjs';
import {FlightSamples} from './ui/flight-samples.mjs';
import {XRFlightPose} from './render/xr-flight-pose.mjs';
import {isolatedFlightStorage,mountStageTest} from './ui/stage-test.mjs';
import campaignEdition from './campaign-edition.mjs';
import {stages as gulfStages,stageList as gulfList,firstStage as gulfFirst,enemies} from './content/stages.mjs';
import {Sortie,staggerRatio} from './engine/combat.mjs';
import {missionContact,radarRange,rangeLabel,receivesSignal} from './engine/navigation.mjs';
import {flightTelemetry} from './ui/flight-tapes.mjs';
import {CourseOverlay} from './ui/course-hud.mjs';
import {frameSheet,xrSpecPages} from './ui/frame-specs.mjs';
import {bindMenuInput,enterPanel,panelSwap,ScreenFade,selectFrame} from './ui/presentation.mjs';
import {clamp,displayMeters} from './engine/space.mjs';
import {loadProfile,saveProfile,buyUpgrade,profileKey,settleAward} from './engine/profile.mjs';
import {checkpointRecord,forgetCheckpoint,loadCheckpoint,storeCheckpoint} from './engine/checkpoints.mjs';
import {Controls} from './engine/input.mjs';
import {StrikeFeedback} from './engine/strike-feedback.mjs';
import {mountReadout} from './engine/armament.mjs';
import {keyName,padName,padFamily} from './engine/bindings.mjs';
import {bossReadout,bossWarning,updateBossHud} from './ui/boss-hud.mjs';
import {BindingEditor,navigatePad,focusPad,padTargets,scrollPad} from './ui/controller-settings.mjs';
import {xrDiagnostics,diagnosticLabels,diagnosticHelp,pendingDiagnostics,applyPendingDiagnostics,applyLiveDiagnostics,sessionDiagnosticKeys,selectDiagnostics,attachStereoSession,applySessionQuality,presentationStamp,stereoViewerPose,stereoCorrections,displayModeLabel,displayModeOf,isStandaloneXR,resolveXrMode,setXrProfilePreference,standaloneHeadset} from './render/xr-budget.mjs';
import {observeXRSubmission} from './render/xr-submission.mjs';
import {observeStereoHealth} from './render/xr-health.mjs';
import {addHealthReport,diagnosticRows,loadHealth,saveHealth} from './ui/xr-health-panel.mjs';
import {saveDiagnosticScale} from './render/xr-budget.mjs';
import {cases,trialSettings,sessionKey,newTrial,readTrial,storeTrial,newRow,frameStats,addCapture,verdict,TrialFlight} from './render/xr-trial.mjs';
import {EyeSampler,sessionInfo} from './render/xr-eye-samples.mjs';
import {TrialDisplay} from './render/xr-trial-display.mjs';
import {realignFront,trackFrontSpace} from './render/xr-front.mjs';
import {showTrialReport} from './ui/xr-trial-report.mjs';
import {changeCockpitSetting,cockpitOptionRows,cockpitSettings,flightSettings,pauseChoices,xrFlightSettings} from './ui/cockpit-options.mjs';
import {ThreatFeedback} from './engine/threats.mjs';
import {Sound,missionScore} from './engine/audio.mjs';
import {SortieLoading} from './ui/sortie-loading.mjs';
import {creditNumber as num,missionTime as clock,sortieReport,reportMarkup,settlementFrame} from './ui/mission-report.mjs';
import {drawInteractionIcon,iconProgress,interactionIcon} from './ui/interaction-icon.mjs';
import {bayDispatch,dockMenu,serviceActions,operationPageSize} from './ui/bay-dispatch.mjs';
import {berths,offices,stations,ravenStations} from './engine/hangar-floor.mjs';
import {HangarControls} from './ui/hangar-controls.mjs';
import {partBoard} from './ui/part-board.mjs';
import {TransitionGate,fadeOutSeconds} from './engine/transition-gate.mjs';
import {frameSubmitted,nextSlot,surfaceHold,workBudget} from './render/frame-budget.mjs';

const $=s=>document.querySelector(s), by=id=>document.getElementById(id);
const rotatePanel=by('raven-landscape'),portrait=matchMedia('(orientation:portrait)');
const mobileScreen=document.documentElement.dataset.device==='mobile';
const rotateNeeded=()=>mobileScreen&&portrait.matches;
if(mobileScreen&&rotatePanel){
  rotatePanel.addEventListener('cancel',e=>e.preventDefault());
  const full=rotatePanel.querySelector('button');
  full.hidden=!(document.fullscreenEnabled&&globalThis.screen.orientation?.lock);
  full.onclick=async()=>{
    try{
      if(!document.fullscreenElement)await document.documentElement.requestFullscreen({navigationUI:'hide'});
      await globalThis.screen.orientation.lock('landscape');
    }catch{full.hidden=true;}
  };
  // Do not start an opening, a save transition or controller polling in portrait.
  if(rotateNeeded()){
    rotatePanel.showModal();
    await new Promise(resolve=>portrait.addEventListener('change',resolve,{once:true}));
    rotatePanel.close();
  }
}
const icon=name=>'<svg aria-hidden="true"><use href="#sym-'+name+'"/></svg>';
const stageList=campaignEdition?.stages??gulfList,firstStage=stageList[0]??gulfFirst;
const stages=campaignEdition?Object.fromEntries(stageList.map(s=>[s.id,s])):gulfStages;
const query=new URLSearchParams(location.search),requestedStage=query.get('stage');
// HUD-DECLUTTER 2: dev-only size trial of the "작게" HUD elements (?dev=1&hudSmall=0.7); the release uses quietDefault (0.85).
if(query.get('dev')==='1'&&query.has('hudSmall'))setQuietTrial(query.get('hudSmall'));
const directTestStage=campaignEdition?.testStage?.(query);
let stage=directTestStage??(Object.hasOwn(stages,requestedStage)?stages[requestedStage]:firstStage);
let missionCode='MISSION '+String(stage.episode).padStart(2,'0');
const stageTesting=(!campaignEdition||query.get('dev')==='1')&&(document.body.dataset.entry==='stage-test'||query.get('stageTest')==='1');
const toolHangar=query.get('dev')==='1'&&query.get('toolHangar')==='1';
const flightSamples=stageTesting?new FlightSamples():null;let testReceipt=null;
const flightPose=new XRFlightPose();
let storage;try{storage=window.localStorage;}catch{}
if(stageTesting)storage=isolatedFlightStorage(storage,profileKey);
const edition=campaignEdition?.open(storage,stageTesting,selectOperation);
if(toolHangar)edition?.migrateSave();
if(edition){storage=edition.storage;if(!directTestStage&&!edition.available(stage.episode)){stage=firstStage;missionCode="MISSION 01";}}
const profile=loadProfile(storage,!!edition);edition?.sync(profile);
setXrProfilePreference(profile.xrProfile);
const editionShellReady=!edition||['#credits','#raven-b span','#raven-b progress','#raven-b small',
  '#home .raven-console','#home .raven-legend','#home .raven-base','#raven-preview','#vr-bay'].every(selector=>$(selector));
if(!editionShellReady){
  const build=new URL(import.meta.url).searchParams.get('v')??'1';
  if(query.get('raven-refresh')!==build){
    const url=new URL(location.href);
    url.searchParams.set('raven-refresh',build);
    location.replace(url.href);
  }else{
    const banner=by('toast');
    if(banner){
      banner.textContent='격납고의 최신 파일을 불러오지 못했습니다.';
      banner.classList.add('show');
    }
  }
}else if(edition&&query.has('raven-refresh')){
  const url=new URL(location.href);
  url.searchParams.delete('raven-refresh');
  history.replaceState(history.state,'',url);
}
const diagnosticValue=()=>[...xrDiagnostics.flags].join(',');
Object.defineProperty(profile,'xrDiagnostic',{get:diagnosticValue});
const xrKeys=['RT','LT','RG','LG'];
const xrShortcuts={repair:'Y',ab:'L3',qb:'B',fly:'A'};
const sound=new Sound(profile.muted);
if(edition)sound.score.observe=edition.flow;
const strikeFeedback=new StrikeFeedback();
const threatFeedback=new ThreatFeedback();
let parked=loadCheckpoint(storage,stage,profile.paidRuns),checkpointWriteFailed=false;
const panel=by('panel'),host=by('viewport'),hud=by('hud'),screen=document.body,briefRadio=by('comms');
const curtain=new ScreenFade(by('scene-fade'));
const loading=new SortieLoading(by('sortie-loading'),storage);
let hardLockMode=false;
bindMenuInput(sound);
// Block browser text selection on long-press, context menus, drag ghosts, and double-tap/pinch gestures.
{
  const isEditable=el=>el instanceof Element&&Boolean(el.closest('textarea,input:not([type]),input:is([type=text],[type=search],[type=number],[type=email],[type=url],[type=tel],[type=password]),[contenteditable="true"]'));
  const block=e=>{if(e.cancelable&&!isEditable(e.target))e.preventDefault();};
  window.addEventListener('contextmenu',e=>{
    block(e);
    // A long hold can arrive as a mouse right-click on touch browsers.
    // Do not let it back out of the hangar or interrupt a held control.
    if(e.defaultPrevented&&(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||
        (document.documentElement.dataset.device==='mobile'&&e.pointerType!=='mouse')))e.stopPropagation();
  },{capture:true});
  document.addEventListener('selectstart',block,{capture:true});
  document.addEventListener('dragstart',block,{capture:true});
  window.addEventListener('dblclick',block,{capture:true});
  for(const ev of ['gesturestart','gesturechange','gestureend'])window.addEventListener(ev,block,{capture:true,passive:false});
  window.addEventListener('wheel',e=>{if(e.ctrlKey&&!isEditable(e.target))e.preventDefault();},{capture:true,passive:false});
  window.addEventListener('mousedown',e=>{if((e.detail>1||e.button===1)&&!isEditable(e.target))e.preventDefault();},{capture:true});
  window.addEventListener('pointerdown',e=>{
    if(!isEditable(e.target)){
      const sel=window.getSelection?.();
      if(sel&&sel.rangeCount)sel.removeAllRanges();
    }
  },{capture:true});
  // These surfaces run on Pointer Events. Suppress native gestures and
  // compatibility clicks without swallowing the second thumb's pointer.
  const directTouch=target=>target?.closest?.('#touch,#viewport,#raven-preview,.roam-stick');
  const guardTouch=e=>{
    if(!e.cancelable)return;
    if(e.touches.length>1||directTouch(e.target))e.preventDefault();
  };
  for(const ev of ['touchstart','touchmove','touchend']){
    window.addEventListener(ev,guardTouch,{capture:true,passive:false});
  }
  // Normal menu taps use their trusted click. CSS touch-action handles double
  // taps there, so no synthesized .click() may fire on a replacement panel.
}
let game=null,view=null,renderClass=null,mode='hangar',modal='',busy=false,session=null;
function isFullscreen(){
  return Boolean(document.fullscreenElement||document.webkitFullscreenElement);
}
function canFullscreen(){
  const el=document.documentElement;
  return Boolean((document.fullscreenEnabled??document.webkitFullscreenEnabled??true)&&(el?.requestFullscreen||el?.webkitRequestFullscreen));
}
function requestImmersiveFullscreen(){
  if(session||isFullscreen()||!canFullscreen())return;
  const el=document.documentElement;
  try{
    let res;
    if(el.requestFullscreen){
      try{res=el.requestFullscreen({navigationUI:'hide'});}
      catch{res=el.requestFullscreen();}
    }else if(el.webkitRequestFullscreen){
      res=el.webkitRequestFullscreen();
    }
    if(res?.then){
      res.then(()=>{
        if(mobileScreen||coarse())globalThis.screen?.orientation?.lock?.('landscape').catch?.(()=>{});
      }).catch(()=>{});
    }
  }catch{}
}
function toggleImmersiveFullscreen(){
  if(session)return;
  if(isFullscreen()){
    try{(document.exitFullscreen||document.webkitExitFullscreen)?.call(document)?.catch?.(()=>{});}catch{}
  }else{
    requestImmersiveFullscreen();
  }
}
for(const fsEvent of ['fullscreenchange','webkitfullscreenchange']){
  document.addEventListener(fsEvent,()=>{
    layout();
    view?.resize();
    if(hangarPreview)drawHangar(true);
    const fsBtn=by('panel-fullscreen');
    if(fsBtn){
      const on=isFullscreen();
      fsBtn.textContent=on?'전체화면 해제':'전체화면 전환';
      fsBtn.setAttribute('aria-pressed',String(on));
    }
    const pfsBtn=by('pause-fullscreen');
    if(pfsBtn)pfsBtn.textContent=isFullscreen()?'창 모드':'전체화면';
  });
}
let title=null,titleRun=null,titleScene=null,titleDrawn=false,openingRun=null;
let retryAssembly=false,resultAnimation=null;
let deckSave=null;
let renderer=null,loadingSeat=null,sceneReady=null,loadingFlight=null,hangarPreview=null;
const prepared={modules:0,world:0,assets:0};
// XR-TRANSITION: fade out -> shutter (dark navy + loading card) -> preparation -> settle -> fade in.
const gate=new TransitionGate({activity:()=>workBudget.lastActivity});
let endingTransition=false;
async function shutterSlot(){await nextSlot();}
let xrScreen='',xrSpecPage=0,hangarFrame,prevTime=0,accum=0,nextHud=0,hitUntil=0,shownCall=null,shownEnemy=null;
let deckQuick=true,deckTravel=false,deckStation=null,deckProximity=null;
const travelCard={title:'이동 지점',lines:ravenStations.map(s=>({action:'visit/'+s.id,label:s.name})),
  buttons:[{action:'hangar-travel',label:'뒤로'}]};
let xrStageRow=stage.episode-1,arrivalSkip=false;
let xrPauseRow=0,xrSettingRow=0;
// Controls guide tab in the XR pause and hangar guide (null = the headset tab).
let guideTab=null;
let diagnosticRow=0,submissionMeter=null;
const diagnosticKeys=[...(edition?['self']:[]),...Object.keys(diagnosticHelp)],diagnosticPageSize=4;
let healthMeter=null,healthSnapshot=null,lastHealth=null,healthNext=0,healthSaveAt=0,healthWrite=null,healthReset=false;
let hangarProbe=null;
let diagnosticReentry=null,reentryArmed=false;
const needsDiagnosticReentry=()=>attachedOptions!==sessionKey(pendingDiagnostics,xrDiagnostics.scale)||
  [...sessionDiagnosticKeys].some(key=>xrDiagnostics.flags.has(key)!==pendingDiagnostics.has(key));
const diagnosticState=()=>({keys:mode==='pause'
  ?['clear',...Object.keys(diagnosticHelp),...(needsDiagnosticReentry()?['reenter']:[])]:diagnosticKeys,
  row:diagnosticRow,pageSize:diagnosticPageSize,active:xrDiagnostics.flags,pending:pendingDiagnostics,
  summary:healthSnapshot,reentry:needsDiagnosticReentry()});
function captureHealth(){
  const summary=healthMeter?.window.summary();
  if(!summary?.frames)return lastHealth??loadHealth();
  const layer=renderer.xr.getBaseLayer(),projection=layer&&'textureWidth' in layer;
  return {...summary,repairedPairs:stereoCorrections(renderer.xr),flags:[...xrDiagnostics.flags].sort(),scale:xrDiagnostics.scale,
    layer:projection?'projection':layer?'base':null,rate:session?.frameRate??null,
    samples:projection?renderer.getRenderTarget()?.samples??null:Number(!!layer?.antialias),
    quality:profile.quality,foveation:layer?.fixedFoveation??null,requestedFoveation:renderer.xr.getFoveation(),
    width:layer?.textureWidth??layer?.framebufferWidth??null,height:layer?.textureHeight??layer?.framebufferHeight??null,
    ignoreDepth:layer?.ignoreDepthValues??null};
}
function persistHealth(summary){
  if(!summary?.frames)return;
  lastHealth=summary;
  clearTimeout(healthWrite);healthWrite=setTimeout(()=>saveHealth(summary),0);
}
function resetHealth(){
  if(!healthMeter)return;
  persistHealth(captureHealth());healthReset=true;healthNext=0;
}
function stopHealth(){
  if(!healthMeter)return;
  if(!healthReset)persistHealth(captureHealth());
  healthReset=false;healthMeter.dispose();healthMeter=null;
  delete renderer.userDataXRHealth;delete renderer.userDataXRHealthSummary;delete renderer.userDataXRSubmission;
}
let trialReport=readTrial(storage),trial=null,attachedOptions='',savedTrialScale=null;
let continuingTrial=false;
const trialSeconds=20;
function saveTrial(){
  if(trial?.row)trial.row.verdict=verdict(trial.row);
  if(!storeTrial(storage,trialReport))notice('기기 저장 공간 부족 · 현재 화면에서 결과를 복사하세요.');
}
function trialOptions(c){Object.assign(xrDiagnostics,trialSettings(c,trialReport.base));}
function trialSessionKey(c){const {flags,scale}=trialSettings(c,trialReport.base);return sessionKey(flags,scale);}
function applyTrial(id){
  const c=cases.find(c=>c.id===id);if(!c)return;
  const {flags,scale}=trialSettings(c,trialReport.base);
  setOption('xrDiagnostic',[...flags].join(','));saveDiagnosticScale(scale);notice('구성 '+id+'을 기본으로 저장했습니다.');
}
function updateTrialEntry(){
  if(!edition)return;
  by('vr-bay').lastChild.textContent=trialReport?.status==='waiting'?'VR 진단 이어가기':'VR 격납고';
}
function resetTrialScene(){
  const c=cases[trialReport.index];trialOptions(c);
  const run=edition.sortie(stageList[0]);trial.flight=new TrialFlight(run);
  view.bind(run,!!trial.row);view.closePass.clear();view.time=view.xrHud.next=0;view.glass.dirty=true;
  view.fieldBatches.set(view.flightBudget&&!xrDiagnostics.flags.has('nobatch'));
  for(const {visibility} of view.fieldBatches.staticViews)visibility.fresh=true;
  applySessionQuality(renderer,profile.quality);
  const prior=trialReport.rows[trialReport.index];
  if(prior?.frames&&!prior.complete)(trialReport.interrupted??=[]).push(prior);
  trial.row=newRow(c);trialReport.rows[trialReport.index]=trial.row;
  trial.last=null;trial.prev=null;trial.measuring=false;trial.tick=0;trial.accum=0;
  trial.savedAt=0;trialReport.status='running';saveTrial();
}
async function beginTrial(resume=false){
  if(!edition||!session||trial)return;
  if(!resume||!trialReport||trialReport.index>=cases.length)trialReport=newTrial(pendingDiagnostics,xrDiagnostics.scale);
  const activeSession=session;
  if(!continuingTrial)savedTrialScale=xrDiagnostics.scale;
  continuingTrial=false;
  trial={display:new TrialDisplay(),sampler:new EyeSampler(renderer.getContext())};
  if(attachedOptions!==trialSessionKey(cases[trialReport.index])){
    trialReport.status='waiting';saveTrial();await session.end();return;
  }
  mode='diagnosis';layout();input.setActive(false);input.resetXR();view.leaveMissionBay();view.selfTesting=true;
  try{
    view.changeStage(stageList[0]);await view.enterSeat();await view.prepareArmor(profile.frame);
    if(session===activeSession&&trial)resetTrialScene();
  }catch(e){
    if(session===activeSession&&trial){trialReport.status='paused';trialReport.error=String(e);saveTrial();await session.end();}
  }
}
function finishTrialSession(){
  if(trialReport.status==='running')trialReport.status='paused';
  saveTrial();trial.sampler.dispose();trial.display.dispose();trial=null;
  applyPendingDiagnostics();xrDiagnostics.scale=savedTrialScale;
  view.selfTesting=false;view.changeStage(stage);
  if(game)view.bind(game);else view.run=null;
  input.setActive(false);updateTrialEntry();
}
function diagnosticFrame(stamp,xrFrame){
  if(!trial.row||session.visibilityState!=='visible'){trial.last=null;trial.prev=null;return;}
  const row=trial.row,c=cases[trialReport.index];
  const pose=xrFrame.getViewerPose(renderer.xr.getReferenceSpace());
  if(pose?.views.length!==2){row.trackingGaps=(row.trackingGaps??0)+1;trial.last=null;trial.prev=null;return;}
  const dt=trial.last===null?0:Math.max(0,stamp-trial.last);trial.last=stamp;
  const wasMeasuring=trial.measuring;
  row.elapsed+=dt/1000;
  const phase=row.elapsed/trialSeconds*20;
  trial.measuring=phase%5>=4;
  const keys=input.readXR(session).menu;
  if(keys.includes('settings')||keys.includes('back')){row.answer=keys.includes('settings')?'있음':'없음';saveTrial();}
  if(keys.includes('pause')){trialReport.status='paused';saveTrial();session.end().catch(()=>{});return;}
  trial.accum=Math.min(.2,trial.accum+dt/1000);
  const flight=trial.flight,run=flight.run;
  while(trial.accum>=1/60){flightPose.beforeStep(run);flight.step(1/60);trial.accum-=1/60;}
  view.events(run.drain());view.hudXR([run.hard?'HARD LOCK':'SOFT LOCK','','','','',''],false);
  const upcoming=cases[trialReport.index+1];
  trial.display.update(renderer,view.camera,c,trialReport.index,cases.length,Math.max(0,Math.ceil(trialSeconds-row.elapsed)),trial.measuring,row.answer,
    upcoming&&trialSessionKey(upcoming)!==attachedOptions);
  submissionMeter??=observeXRSubmission(renderer);submissionMeter.begin();
  let submission;
  try{view.draw(run,Math.min(.12,dt/1000),dt/1000,true,flightPose.sample(run,trial.accum*60));}
  finally{submission=renderer.userDataXRSubmission=submissionMeter.end();}
  row.session??=sessionInfo(renderer,xrFrame,pose);
  frameStats(row,submission,dt,wasMeasuring||trial.measuring);
  if(trial.measuring&&!row.readError){
    if(!wasMeasuring){trial.tick=0;trial.prev=null;}
    // Consecutive frames per pair preserve brief flashes. Leave other frames free.
    if(trial.tick++%6<2){
      try{trial.prev=addCapture(row,trial.sampler.read(renderer,pose.views),trial.tick%6===2?trial.prev:null);}
      catch(e){row.readError=String(e);trial.prev=null;}
    }
  }
  if(row.elapsed-trial.savedAt>=1){saveTrial();trial.savedAt=row.elapsed;}
  if(row.elapsed<trialSeconds)return;
  row.complete=true;trialReport.index++;saveTrial();
  const next=cases[trialReport.index];
  if(next&&attachedOptions===trialSessionKey(next)){resetTrialScene();return;}
  trialReport.status=next?'waiting':'done';saveTrial();trial.row=null;
  session.end().catch(()=>{});
}
window.addEventListener('pagehide',()=>{if(trial)saveTrial();});
let lastPropSave=0,pendingPropSave=false,debriefDelay=0,returnCoverDrawn=false,resultDue=false;
let report=null,reportDetail=false,briefDetail=false,bayMenuRow=0,bayDeparture=null,bayCard=null;
let inspected=null,serviceRow=0,serviceNotice='',fleetRow=0,flatFromGallery=false;
let bountyStamp=-Infinity,bountyAmount=0;
let fieldMessage='',fieldMessageUntil=0;
let lastWarning='',toastId=0,pauseOpenedAt=-1000,heardCall=null,heardEnemy=null;
const input=new Controls(host,by('touch'),()=>{if(mode==='battle'&&!session)pause();},profile.bindings);
const walking=new HangarControls(host,by('hangar-walk'),()=>mode==='dock'&&!session&&!edition?xrScreen:'',flatBayKey,(x,y)=>{
  activateBay(view?.missionBay?.pickFlat?.(x,y));
});
const editor=new BindingEditor(input,()=>persist(),sound);
input.onResume=()=>{if(mode!=='pause'||modal!=='pause')return false;resume();return true;};
input.onVR=()=>{if(!session&&mode==='battle')start(true);};
let touchMode=navigator.maxTouchPoints>0 && (matchMedia('(pointer:coarse)').matches || !matchMedia('(any-pointer:fine)').matches);
const coarse=()=>touchMode;

window.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch')touchMode=true;
  if(e.pointerType==='mouse')touchMode=false;
  if(mode!=='hangar')layout();
},true);

const persist=()=>{if(!saveProfile(storage,profile))notice('브라우저 저장 공간이 없어 이번 세션에만 기록됩니다.');};
function notice(s){const el=by('toast');el.textContent=s;el.classList.add('show');clearTimeout(toastId);toastId=setTimeout(()=>el.classList.remove('show'),3400);}
function setSound(){
  const button=by('sound');
  if(button){button.innerHTML=icon(profile.muted?'mute':'sound');button.setAttribute('aria-label',profile.muted?'소리 켜기':'음소거');}
  if(sound.muted&&!profile.muted)heardCall=heardEnemy=null;
  sound.mute(profile.muted);
}
function refreshCards(scroll=false){
  bayCard=null;
  const selected=profile.frame, partner=partners[selected];
  hangarFrame=edition?.frame()??fittedFrame(selected,profile.levels[selected]);
  if(edition){
    if(!editionShellReady)return;
    const meter=by('raven-b'),card=edition.hangar.card();
    by('credits').textContent=card.credits;
    meter.querySelector('span').textContent='B '+card.ravenB;
    meter.querySelector('progress').value=card.ravenProgress;
    meter.querySelector('small').textContent='다음 강화 '+card.ravenProgress+'/100';
    return;
  }
  by('crew-face').src=portraitUrl(partner.id,'default');by('crew-name').textContent='주인공 × '+partner.name;
  by('crew-seat').style.setProperty('--crew-color',partner.color);
  by('credits').textContent=num(profile.credits);
  by('launch').firstChild.textContent=parked?'작전 이어하기 ':report||edition?'작전 브리핑 ':'출격 개시 ';
  by('hangar-return').hidden=!report;
  if(report)by('hangar-return').textContent=String(report.episode).padStart(2,'0')+'장 '+(report.won?'작전 완료':'귀환')+'　·　'+report.summary.at(-1).value;
  by('frame-count').textContent=edition?'01 / 01':String(frameOrder.indexOf(selected)+1).padStart(2,'0')+' / '+String(frameOrder.length).padStart(2,'0');
  by('fleet-list').querySelectorAll('button[data-frame]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.frame===selected)));
  if(scroll)by('fleet-list').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function choose(id,scroll=true,direction=0){
  if(!frames[id]||edition&&id!=='commander')return;
  if(id===profile.frame){sound.cue(direction?'step':'confirm',direction);return;}
  profile.frame=id;persist();refreshCards(scroll);sound.cue(direction?'step':'select',direction);
  if(!session&&mode==='hangar')selectFrame(by('crew-seat'),by('fleet-list').querySelector('[aria-pressed=true]'));
  if(modal==='shop')shop();
  if(modal==='specs')frameDetails();
}
function shiftFrame(n){choose(frameOrder[(frameOrder.indexOf(profile.frame)+n+frameOrder.length)%frameOrder.length],true,n);}
if(!edition)for(const [index,id] of frameOrder.entries()){
  const f=frames[id],b=document.createElement('button');b.className='frame-card';b.dataset.frame=id;
  b.setAttribute('aria-label',partners[id].name+'와 '+f.name+' 공동 탑승');b.innerHTML='<img alt="" draggable="false" src="./assets/frames/'+id+'.webp"><span class="card-copy"><small>'+partners[id].name+'</small><b>'+f.name+'</b><em>'+f.role+'</em></span><span class="pick">'+icon('check')+'</span>';
  b.onclick=()=>choose(id);b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const n=e.key==='ArrowRight'?1:-1;choose(frameOrder[(index+n+frameOrder.length)%frameOrder.length],true,n);by('fleet-list').querySelector('[aria-pressed=true]').focus();}};
  by('fleet-list').append(b);
}
if(!edition){by('prev-frame').onclick=()=>shiftFrame(-1);by('next-frame').onclick=()=>shiftFrame(1);}
function toggleSound(){sound.unlock();profile.muted=!profile.muted;edition?.setMuted(profile.muted);setSound();persist();if(!profile.muted)sound.cue('confirm');}
function setOption(key,value){
  if(key==='xrDiagnostic'){
    const live=keys=>[...keys].filter(key=>!sessionDiagnosticKeys.has(key)).sort().join(',');
    if(live(xrDiagnostics.flags)!==live(value.split(',')))resetHealth();
    const oldFlags=xrDiagnostics.flags;
    bayCard=null;selectDiagnostics(value,!!session);
    if(session)applyLiveDiagnostics();
    if(!xrDiagnostics.flags.has('meter'))view?.hideMeter();
    if(oldFlags.has('frozen')!==xrDiagnostics.flags.has('frozen'))prevTime=accum=0;
    if(view){
      if(oldFlags.has('nobatch')!==xrDiagnostics.flags.has('nobatch'))
        view.fieldBatches.set(view.flightBudget&&!xrDiagnostics.flags.has('nobatch'));
      if(session&&oldFlags.has('nofov')!==xrDiagnostics.flags.has('nofov'))applySessionQuality(view.renderer,profile.quality);
    }
    return;
  }
  if(profile[key]===value)return;
  bayCard=null;
  if(key==='muted'){toggleSound();return;}
  profile[key]=value;
  if(view&&key==='quality')view.setQuality(value);
  if(key==='xrProfile'){setXrProfilePreference(value);view?.setXrProfile(value);updateVrSwitchLabel();}
  if(view&&key==='optics')view.optics.strength=value;
  if(view&&key==='vrCloseTurn')view.gentleCloseTurn=value==='gentle';
  if(view&&key==='hudBrightness')view.hudBrightness=value;
  if(view&&key==='warningLevel')view.warningLevel=value;
  persist();
}

function clearDiagnostics(){
  setOption('xrDiagnostic','');
  saveDiagnosticScale(null);
}
if(by('sound'))by('sound').onclick=toggleSound;
let deckPanelOrigin='';
function show(id,kicker,title,body,closable=true){
  if(!panel.open&&mode==='hangar'&&!title?.active&&input.device==='pad'){
    deckPanelOrigin=document.activeElement?.dataset.hangarAction||'';
  }
  padReader?.();
  const previous=modal;
  const prior=input.device==='pad'&&panel.open&&previous===id?padTargets(panel).indexOf(document.activeElement):-1;
  if(id!=='controls')editor.close();panelSwap(panel,previous,id);
  modal=id;panel.dataset.view=id;by('panel-kicker').textContent=kicker;by('panel-title').textContent=title;by('panel-body').innerHTML=body;
  by('panel-close').hidden=!closable;if(!panel.open)panel.showModal();panel.scrollTop=0;
  const scrolling=panel.querySelector('.report-scroll');if(scrolling)scrolling.scrollTop=0;
  by('panel-close').querySelector('.interaction-cue')?.remove();
  by('panel-close').classList.remove('interaction-target');
  if(edition&&['brief','result','pause'].includes(id)&&previous!==id)queueMicrotask(()=>panel.querySelector('.primary')?.focus({preventScroll:true}));
  if(edition&&['brief','result','pause'].includes(id))mountPanelHints(id);
  if(input.device==='pad')queueMicrotask(()=>{
    if(!panel.open||modal!==id)return;
    const controls=padTargets(panel);
    if(previous==='controls'&&id==='pause'&&by('pause-controls')){focusPad(by('pause-controls'));return;}
    focusPad(controls[prior]||controls.find(b=>b.matches('[data-initial-focus],.primary,[data-quality]'))||controls[0]);
  });
  if(previous!==id){
    enterPanel(by('panel-body'));
    if(['brief','shop','controls','specs','xr'].includes(id))sound.cue('open');
  }
}
function hide(){
  const returnAction=panel.open&&deckPanelOrigin;
  deckPanelOrigin='';
  padReader?.();editor.close();modal='';if(panel.open)panel.close();
  if(returnAction&&input.device==='pad'&&mode==='hangar'&&!title?.active){
    const item=by('home').querySelector('[data-hangar-action="'+CSS.escape(returnAction)+'"]');
    if(item?.getClientRects().length)focusPad(item);
  }
  if(title?.externalSettings){title.externalSettings=false;delete title.root.dataset.dialog;title.select('settings',false,true);}if(!edition){by('nav-shop').classList.remove('current');by('nav-ready').classList.add('current');}}
const hintMotion=matchMedia('(prefers-reduced-motion: reduce)');
function mountPanelHints(id){
  const choices=[['confirm',panel.querySelector('.primary')]];
  if(id==='pause')choices.push(['back',by('panel-close')]);
  for(const [action,el] of choices){
    if(!el||el.hidden)continue;
    const canvas=document.createElement('canvas');canvas.width=160;canvas.height=54;
    canvas.className='interaction-cue';canvas.dataset.action=action;canvas.setAttribute('aria-hidden','true');el.prepend(canvas);
  }
}
function updatePanelHints(time){
  if(!panel.open||!['brief','result','pause'].includes(modal))return;
  const device=input.device;
  const frame=hintMotion.matches?0:Math.floor(time*24);
  for(const canvas of panel.querySelectorAll('.interaction-cue')){
    const action=canvas.dataset.action,key=device+padFamily(input.bindings)+frame;
    if(canvas.dataset.frame===key)continue;
    canvas.dataset.frame=key;canvas.hidden=device==='touch';
    canvas.parentElement.classList.toggle('interaction-target',device==='touch');
    if(canvas.hidden)continue;
    const c=canvas.getContext('2d');c.clearRect(0,0,160,54);
    drawInteractionIcon(c,interactionIcon({action},device,input.bindings),0,0,1,time,hintMotion.matches);
  }
}
let coachFlash=null,coachMarks=[],tutorialPopupEl=null,tutorialPopupKey='';
let lessonPage=0,activeTutorialModal=null,tutorialModalEl=null,tutorialModalKey='';
function updateVrSwitchLabel(){
  const btn=by('vr-switch');
  if(!btn)return;
  const resolved=resolveXrMode(profile.xrProfile,navigator);
  const label=resolved==='standalone'?'단독 VR':'PCVR';
  btn.title=resolved==='standalone'?'단독 VR 최적화 모드로 전환':'PCVR 고화질 모드로 전환';
  const textNode=[...btn.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
  if(textNode)textNode.textContent=' '+label;
}
function ensureTutorialPopup(){
  if(tutorialPopupEl)return tutorialPopupEl;
  const box=document.createElement('aside');
  box.id='raven-tutorial-popup';
  box.hidden=true;
  box.setAttribute('aria-live','polite');
  box.addEventListener('click',e=>{
    const btn=e.target.closest('[data-tut-act]');
    if(!btn||!game?.tutorial)return;
    e.stopPropagation();
    const act=btn.dataset.tutAct;
    if(act==='prev')game.tutorial.shiftCard?.(-1);
    else if(act==='next')game.tutorial.shiftCard?.(1);
    else if(act==='toggle')game.tutorial.toggleCollapse?.();
    else if(act==='off')edition?.tutorialOff?.(game);
    tutorialPopupKey='';
    sound.cue('step');
  });
  document.body.appendChild(box);
  window.addEventListener('keydown',e=>{
    if(e.code==='KeyH'&&mode==='battle'&&!panel.open&&!session&&!activeTutorialModal&&game?.tutorial?.toggleCollapse){
      game.tutorial.toggleCollapse();tutorialPopupKey='';sound.cue('step');
    }
  });
  return tutorialPopupEl=box;
}
function ensureTutorialModal(){
  if(tutorialModalEl)return tutorialModalEl;
  const overlay=document.createElement('div');
  overlay.id='raven-tutorial-modal';
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.hidden=true;
  overlay.addEventListener('click',e=>{
    if(e.target.closest('[data-tut-confirm]')){
      e.preventDefault();e.stopPropagation();
      confirmTutorialModal();
    }
  });
  document.body.appendChild(overlay);
  window.addEventListener('keydown',e=>{
    if(!activeTutorialModal||session)return;
    if(e.code==='Enter'||e.code==='Space'||e.code==='NumpadEnter'){
      e.preventDefault();e.stopImmediatePropagation();
      confirmTutorialModal();
    }
  },true);
  return tutorialModalEl=overlay;
}
function paintTutorialModal(spec){
  const el=ensureTutorialModal();
  if(!spec){
    if(!el.hidden){el.hidden=true;tutorialModalKey='';}
    return;
  }
  const key=spec.id+'|'+spec.device+'|'+spec.deviceLabel+'|'+spec.confirmHint;
  if(key===tutorialModalKey&&!el.hidden)return;
  tutorialModalKey=key;
  el.hidden=false;
  el.dataset.modalId=spec.id;
  el.dataset.device=spec.device;
  const secs=spec.sections.map(sec=>`<section class="tut-modal-sec"><h4>${sec.heading}</h4><div class="tut-modal-rows">${sec.rows.map(([k,t])=>`<div class="tut-modal-row"><kbd>${k}</kbd><span>${t}</span></div>`).join('')}</div></section>`).join('');
  el.innerHTML=`<div class="tut-modal-card"><div class="tut-modal-kicker">${spec.kicker}</div><h2 class="tut-modal-title">${spec.title}</h2><p class="tut-modal-sub">${spec.subtitle}</p><div class="tut-modal-sections">${secs}</div><div class="tut-modal-foot"><span class="tut-modal-hint">${spec.confirmHint}</span><button type="button" class="tut-modal-confirm" data-tut-confirm="1">${spec.confirmLabel}</button></div></div>`;
  queueMicrotask(()=>el.querySelector('[data-tut-confirm]')?.focus({preventScroll:true}));
}
function openTutorialModal(spec){
  lessonPage=0;activeTutorialModal=spec;
  input.setActive(false);accum=0;
  sound.cue('open');
  if(session){xrScreen='tutorial-modal';sound.pause(true);}
  else{paintTutorialPopup(null);paintTutorialModal(spec);}
}
function confirmTutorialModal(){
  if(!activeTutorialModal||!game)return false;
  edition?.dismissTutorialModal?.(game);
  activeTutorialModal=null;
  paintTutorialModal(null);
  if(session&&xrScreen==='tutorial-modal'){
    view?.lesson?.clear();xrScreen='';sound.resumeStory();
    sound.music(game.scoreTrack?.(missionScore(game))??missionScore(game));
  }
  sound.cue('confirm');
  if(mode==='battle'&&game.status==='active'){
    accum=prevTime=0;
    input.setActive(true);
    if(!session&&!coarse()&&input.device!=='pad')input.capture();
  }
  return true;
}
function clearTutorialModal(){
  view?.lesson?.clear();
  activeTutorialModal=null;
  paintTutorialModal(null);
  if(xrScreen==='tutorial-modal')xrScreen='';
}
function paintTutorialPopup(card){
  const el=ensureTutorialPopup();
  if(!card){
    if(!el.hidden){el.hidden=true;tutorialPopupKey='';}
    return;
  }
  const hint=input.device==='pad'?tutorialPadLabels():coarse()?'':'H';
  const key=hint+'|'+card.id+'|'+(card.collapsed?1:0)+'|'+card.rows.map(r=>r[0]).join(',');
  if(key===tutorialPopupKey&&!el.hidden)return;
  tutorialPopupKey=key;
  el.hidden=false;
  el.dataset.collapsed=card.collapsed?'1':'0';
  if(card.collapsed){
    el.innerHTML=`<button type="button" class="tut-pill" data-tut-act="toggle"><span class="tut-tag">${card.tag}</span><span>조작 가이드 펼치기</span><kbd>${hint}</kbd></button>`;
    return;
  }
  const rows=card.rows.map(([k,t])=>`<div class="tut-row"><kbd>${k}</kbd><span>${t}</span></div>`).join('');
  el.innerHTML=`<div class="tut-head"><span class="tut-tag">${card.tag}</span><div class="tut-nav"><button type="button" data-tut-act="prev" title="이전">◀</button><button type="button" data-tut-act="next" title="다음">▶</button><button type="button" data-tut-act="toggle" title="접기">${hint} 접기</button><button type="button" data-tut-act="off" title="튜토리얼 끄기">✕</button></div></div><h3 class="tut-title">${card.title}</h3><div class="tut-body">${rows}</div>`;
}
function updateBattleHint(time){
  const spec=mode==='battle'&&!panel.open&&!activeTutorialModal?interactionIcon(game.interaction,session?'xr':input.device,input.bindings):null;
  view.stationInput=spec?.physical?spec:null;
  view.glass.interaction=spec?.physical?null:spec;
  // ONB-2 tutorial coach: one HUD line, the control lit on the touch layout or on the VR hand plate.
  const device=input.guideDevice(Boolean(session),coarse());
  const coach=mode==='battle'&&!panel.open&&!activeTutorialModal&&edition?.tutorialCoach?edition.tutorialCoach(game,device,input.bindings):null;
  const popupCard=mode==='battle'&&!panel.open&&!session&&!activeTutorialModal&&edition?.tutorialPopup?edition.tutorialPopup(game,device,input.bindings):null;
  paintTutorialPopup(popupCard);
  if(session&&edition?.coachHand)view.coachHand??=edition.coachHand(view);
  const handShown=view.coachHand?.update(session&&coach?.hand?coach.hand:null)??false;
  view.glass.coach=coach?{...coach,icon:handShown?null:coach.icon}:null;
  if(coach?.flash&&coachFlash!==coach.id){coachFlash=coach.id;sound.cue('fieldReady');}
  else if(!coach?.flash)coachFlash=null;
  if(!edition||session)return;
  const marks=device==='touch'&&coach?[...(coach.act??[]).map(a=>'[data-act="'+a+'"]'),...(coach.stick??[]).map(s=>'[data-stick="'+s+'"]')]
    .map(q=>by('touch').querySelector(q)).filter(el=>el&&!el.hidden):[];
  for(const el of coachMarks)if(!marks.includes(el)&&!['scan','repair'].includes(el.dataset.act)){
    el.classList.remove('interaction-target');el.querySelector('.interaction-outline')?.remove();
  }
  for(const el of marks)if(!['scan','repair'].includes(el.dataset.act)){el.classList.add('interaction-target');touchHintOutline(el,1);}
  coachMarks=marks;
  for(const action of ['scan','repair']){
    const button=by('touch').querySelector('[data-act="'+action+'"]');if(!button)continue;
    const active=spec?.device==='touch'&&spec.control===action||marks.includes(button);
    if(action==='scan')button.hidden=!active&&!stage.mission?.scanner&&!game.combatComplete&&!game.servicePrompt&&!game.frame.assaultArmor&&!game.bossScanReady;
    else{
      button.hidden=!active&&(game.actor.hp>=game.actor.maxHp||game.actor.repair<=0||game.combatComplete);
      button.disabled=game.actor.repair<=0||game.actor.hp>=game.actor.maxHp;
    }
    button.classList.toggle('interaction-target',active);
    if(action==='scan'){
      const context=game.interaction;
      const label=context?.action==='return'?'복귀':context?.action==='supply'?'보급':
        context?.action==='assaultArmor'?'아머':context?.physical?'접속':'SCAN';
      if(button.textContent!==label){button.textContent=label;button.setAttribute('aria-label',label==='SCAN'?'스캔':label);}
    }
    if(active){
      const own=spec?.device==='touch'&&spec.control===action;
      if(own&&spec.action!=='return')button.dataset.prompt=spec.label;
      else delete button.dataset.prompt;
      const progress=own&&spec.seconds?iconProgress(spec,time,hintMotion.matches):null;
      touchHintOutline(button,progress??1);
    }else{
      delete button.dataset.prompt;
      button.querySelector('.interaction-outline')?.remove();
    }
  }
}
function touchHintOutline(button,progress){
  let outline=button.querySelector('.interaction-outline');
  if(!outline){
    // The same clockwise track fits every size without measuring layout.
    const circle='M 50 2 A 48 48 0 1 1 50 98 A 48 48 0 1 1 50 2 Z';
    button.insertAdjacentHTML('beforeend',`<svg class="interaction-outline" viewBox="0 0 100 100" aria-hidden="true"><path d="${circle}"/><path d="${circle}" pathLength="100"/></svg>`);
    outline=button.lastElementChild;
  }
  outline.lastElementChild.setAttribute('stroke-dasharray',`${100*progress} 100`);
}
// Keep credit and license documents in the game when a gamepad owns navigation.
let padReader=null;
panel.addEventListener('click',async event=>{
  const link=event.target.closest('a[href][target="_blank"]');
  if(!link||input.device!=='pad'||modal!=='controls'||event.detail||link.origin!==location.origin)return;
  event.preventDefault();
  if(padReader)return;
  const body=by('panel-body'),article=document.createElement('pre');
  article.className='pad-document';article.textContent='불러오는 중…';
  const title=by('panel-title'),heading=title.textContent,offset=panel.scrollTop;
  title.textContent=link.textContent;
  body.hidden=true;body.after(article);panel.scrollTop=0;
  by('panel-close').focus({preventScroll:true});
  padReader=()=>{
    article.remove();body.hidden=false;title.textContent=heading;panel.scrollTop=offset;
    link.focus({preventScroll:true});padReader=null;
  };
  try{
    const res=await fetch(link.href);
    if(!res.ok)throw Error();
    article.textContent=await res.text();
  }catch{article.textContent='문서를 불러올 수 없습니다.';}
});
function closePanel(){if(padReader){padReader();return;}if(modal==='pause'){resume();return;}if(modal==='result'){home();return;}if(modal==='rotate'||modal==='load')return;sound.cue('back');if((modal==='controls'||modal==='xr')&&mode==='pause'){pause(true);return;}hide();}
by('panel-close').onclick=closePanel;panel.addEventListener('cancel',e=>{
  e.preventDefault();
  if(modal==='pause' && performance.now()-pauseOpenedAt<250)return;
  closePanel();
});
panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel();}});
function bindingLabel(id){return input.device==='pad'?padName(profile.bindings.pad[id],true,input.bindings):keyName(profile.bindings.key[id].find(Boolean),true);}
function frameDetails(){
  const f=hangarFrame,index=frameOrder.indexOf(f.id)+1;
  const previous=modal==='specs'?by('panel-body').querySelector('.spec-sheet')?.dataset.frameId:null;
  show('specs','기체 제원  '+index+' / '+frameOrder.length,f.name,frameSheet(f,partners[f.id],i=>bindingLabel('w'+i)));
  if(previous&&previous!==f.id)enterPanel(by('panel-body').querySelector('.spec-summary'));
  for(const [selector,step] of [['[data-spec-prev]',-1],['[data-spec-next]',1]]){
    panel.querySelector(selector).onclick=()=>{
      shiftFrame(step);
      panel.querySelector(selector).focus({preventScroll:true});
    };
  }
}
if(!edition)by('frame-details').onclick=frameDetails;
function shop(){
  const f=frames[profile.frame];let rows='';
  for(const [id,s] of Object.entries(upgrades)){
    const lv=profile.levels[f.id]?.[id]||0,c=upgradeCost(lv);
    rows+='<div class="shop-row"><div><b>'+s.name+'</b><small>LV '+lv+' / '+upgradeCap+'</small><p>'+s.detail+'</p></div><button class="sub-button" data-up="'+id+'" '+(lv>=upgradeCap||c>profile.credits?'disabled':'')+'>'+(lv>=upgradeCap?'최대 단계':num(c)+' C 개조')+'</button></div>';
  }
  show('shop','HANGAR / FINE-TUNING','기체 개조','<div class="shop-name"><img src="./assets/frames/'+f.id+'.webp" alt=""><div><div class="shop-code">'+f.callsign+'</div><b>'+f.name+'</b><p>'+partners[f.id].name+' 공동 탑승 · '+f.role+'</p></div></div><p>보유 크레딧 <strong class="money-inline">'+num(profile.credits)+' C</strong></p>'+rows+'<h3>고정 무장</h3>'+f.weapons.map((w,i)=>'<div class="control-row"><kbd>'+slots[i]+'</kbd><span>'+w.name+'</span></div>').join('')+'<div class="panel-actions"><button class="sub-button" data-previous>‹ 이전 기체</button><button class="sub-button" data-next>다음 기체 ›</button></div>');
  by('nav-shop').classList.add('current');by('nav-ready').classList.remove('current');
  panel.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{if(buyUpgrade(profile,f.id,b.dataset.up)){sound.cue('upgrade');persist();refreshCards();shop();}});
  panel.querySelector('[data-previous]').onclick=()=>shiftFrame(-1);panel.querySelector('[data-next]').onclick=()=>shiftFrame(1);
}
function briefing(){
  const f=frames[profile.frame];
  const rates=Object.entries(stage.bounties||{}).filter(([id])=>!stage.plan||stage.plan.patrols.some(p=>p.units.some(u=>u.type===id))).map(([id,value])=>(stage.enemies||enemies)[id].name+' '+num(value)+' C');
  const bountyRow=rates.length?'<div class="control-row"><b>격파 보수</b><span>'+rates.join(' · ')+'</span></div>':'';
  show('brief',missionCode+' / BRIEFING',stage.title,'<img class="brief-art" alt="" src="'+stage.openingArt+'"><p>'+stage.briefing+'</p><div class="control-row"><b>승리 조건</b><span>'+stage.winLabel+'</span></div><div class="control-row"><b>공동 탑승</b><span>주인공 × '+partners[f.id].name+' · '+f.name+'</span></div><div class="control-row"><b>선택 목표</b><span>'+(stage.optional??'동편 폐선 유물 +300 C · 생존한 아멘 호위대장이 송신기를 추적합니다.')+'</span></div><div class="control-row"><b>기본 보상</b><span>'+num(stage.reward)+' C</span></div>'+bountyRow+'<div class="panel-actions"><button class="sub-button" id="brief-controls">조작법</button><button class="primary" id="brief-go">출격 개시 '+icon('arrow')+'</button></div>');
  by('brief-go').onclick=()=>hangarLaunch(false);by('brief-controls').onclick=settings;
}
function settings(){
  show('controls','SYSTEM / CONTROL','설정과 조작법','<div class="setting-row"><b>렌더링 품질</b><div>'+['auto','high','low'].map((q,i)=>'<button class="choice '+(q===profile.quality?'on':'')+'" data-quality="'+q+'">'+['자동','높음','경량'][i]+'</button>').join(' ')+'</div></div><div class="setting-row"><b>음향</b><button id="panel-sound" class="sub-button">'+(profile.muted?'소리 켜기':'음소거')+'</button></div><section id="binding-editor"></section>'+(edition?'<p class="fine">VR 격납고: 레이저로 항목을 가리키고 같은 손 트리거 · 맨손은 검지로 누르기 · 메뉴에서 X와 Y는 이전·다음 탭</p>':'<h3>추진과 근접</h3><p>AB는 0.7초간 출력을 모아 기수 방향으로 돌입합니다. 발진 전에 피격되면 차징이 풀립니다. 급히 피할 때는 QB를 사용하세요. 근접 무장은 공중에서도 전진하며, 버튼을 누르고 있거나 다시 눌러 남은 연격을 이어갑니다.</p><h3>모바일 가로</h3><p>왼쪽 스틱으로 이동하고 오른쪽 스틱으로 조준합니다. '+(edition?'LOCK으로 타깃 어시스트를 전환합니다. 켠 상태에서 오른쪽 스틱을 튕기면 그 방향의 가까운 적을 잡습니다.':'하드 록에서 오른쪽 스틱을 튕기면 그 방향의 표적으로 바뀝니다.')+' 각 손의 무장은 같은 쪽에, AB는 왼쪽, QB와 상승은 오른쪽에 있습니다. 상승을 짧게 누르면 점프하고 길게 누르면 비행합니다.</p><h3>VR · 양손 컨트롤러</h3><p>왼쪽 스틱으로 이동하고 오른쪽 스틱으로 기체를 상하좌우로 부드럽게 조준합니다. 고개를 돌리면 콕핏 안에서 주변을 둘러봅니다. L3를 누르면 어설트 부스트, R3는 타깃 어시스트 전환입니다. '+(edition?'타깃 어시스트는 기체 조준 방향을 표적에 고정합니다. 오른쪽 스틱을 튕긴 방향에 적이 있으면 표적을 바꿉니다.':'하드 록에서 오른쪽 스틱을 튕기면 표적이 바뀝니다.')+' 트리거는 손 무장, 그립은 어깨 무장입니다. A 상승, B 퀵부스트, Y 리페어입니다. X는 스캐너가 있는 작전에서 스캔하고, 상호작용 안내가 표시되면 길게 누릅니다. 왼손 ≡ 버튼을 눌러 메뉴를 엽니다. 브라우저가 이 버튼을 예약하면 양쪽 스틱을 함께 누르세요. 메뉴에서 X와 Y는 이전·다음 탭입니다. 활주는 일시정지 → 설정에서 전환합니다. 격납고에서는 어느 손이든 레이저로 항목을 가리킨 뒤 같은 손의 트리거를 당기세요. 맨손으로는 검지로 누르거나 멀리서 가리켜 집을 수 있습니다.</p>')+'<p class="fine"><a href="./assets/licenses/original.txt" target="_blank">원작 라이선스</a> · <a href="./assets/licenses/music.md" target="_blank">음악 크레딧</a> · <a href="./assets/licenses/combat-audio.md" target="_blank">전투 효과음</a> · <a href="./assets/licenses/three.txt" target="_blank">Three.js</a> · <a href="./assets/fonts/OFL.txt" target="_blank">Barlow Condensed</a></p>');
  const diagnostic=document.createElement('details');
  diagnostic.innerHTML='<summary>VR 진단</summary>';
  addHealthReport(diagnostic,captureHealth());
  if(diagnosticReentry){
    const reenter=document.createElement('button');reenter.type='button';reenter.className='primary';reenter.textContent='VR 재입장';
    reenter.onclick=()=>start(true,null,diagnosticReentry,true);diagnostic.append(reenter);
  }
  if(edition){
    showTrialReport(diagnostic,trialReport,applyTrial);
    if(trialReport?.status==='waiting'){
      const stop=document.createElement('button');stop.textContent='진단 중단 · 결과 보관';
      stop.onclick=()=>{trialReport.status='paused';saveTrial();updateTrialEntry();stop.remove();};
      diagnostic.append(stop);
    }
  }
  for(const [key,label] of Object.entries(diagnosticLabels)){
    const line=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';box.checked=pendingDiagnostics.has(key);
    line.className='setting-row';line.append(label,box);diagnostic.append(line);
    box.onchange=()=>{
      const flags=new Set(pendingDiagnostics);
      if(box.checked)flags.add(key);else flags.delete(key);
      setOption('xrDiagnostic',[...flags].join(','));
    };
  }
  const scaleLabel=document.createElement('label'),scale=document.createElement('select');
  scaleLabel.className='setting-row';scaleLabel.append('눈 해상도 · VR 재입장',scale);
  for(const value of new Set(['',.6,.8,1,xrDiagnostics.scale??''])){
    scale.add(new Option(value?Math.round(value*100)+'%':'화질 설정',String(value)));
  }
  scale.value=String(xrDiagnostics.scale??'');
  scale.onchange=()=>{
    saveDiagnosticScale(Number(scale.value)||null);
  };
  diagnostic.append(scaleLabel);
  const clear=document.createElement('button');
  clear.type='button';clear.className='sub-button';clear.textContent='진단 모두 끄기';
  clear.onclick=()=>{
    clearDiagnostics();
    for(const box of diagnostic.querySelectorAll('input[type="checkbox"]'))box.checked=false;
    scale.value='';
  };
  diagnostic.append(clear);
  by('binding-editor').before(diagnostic);
  editor.mount(by('binding-editor'));
  const haptics=document.createElement('div');haptics.className='setting-row';
  haptics.innerHTML='<b>피격·타격 진동</b><button class="sub-button" aria-label="피격·타격 진동"></button>';
  const toggle=haptics.querySelector('button');
  const displayHaptics=()=>{toggle.textContent=profile.haptics?'켜짐':'꺼짐';toggle.setAttribute('aria-pressed',String(profile.haptics));};
  toggle.onclick=()=>{setOption('haptics',!profile.haptics);displayHaptics();sound.cue('confirm');};
  displayHaptics();by('panel-sound').parentElement.after(haptics);
  if(!session&&canFullscreen()){
    const fsRow=document.createElement('div');fsRow.className='setting-row';
    fsRow.innerHTML='<b>브라우저 전체화면</b><button type="button" class="sub-button" id="panel-fullscreen"></button>';
    const fsBtn=fsRow.querySelector('button');
    const syncFs=()=>{const on=isFullscreen();fsBtn.textContent=on?'전체화면 해제':'전체화면 전환';fsBtn.setAttribute('aria-pressed',String(on));};
    fsBtn.onclick=()=>{toggleImmersiveFullscreen();sound.cue('confirm');setTimeout(syncFs,80);};
    syncFs();haptics.after(fsRow);
  }
  const optics=document.createElement('div');optics.className='setting-row';optics.innerHTML='<b>카메라 빛 번짐</b><div>'+['soft','standard','bold'].map((v,i)=>'<button class="choice '+(v===profile.optics?'on':'')+'" aria-pressed="'+(v===profile.optics)+'" data-optics="'+v+'">'+['은은하게','표준','강하게'][i]+'</button>').join(' ')+'</div>';
  const currentDisplay=displayModeLabel(displayModeOf(session,profile.xrProfile,navigator));
  const autoDetected=standaloneHeadset(navigator)?'단독 VR 최적화':'PCVR 고화질';
  const xrModeRow=document.createElement('div');xrModeRow.className='setting-row';
  xrModeRow.innerHTML='<div><b>실행 모드 · VR 그래픽</b><p class="setting-mode-note">현재: '+currentDisplay+' · 자동 판별: '+autoDetected+'</p><div class="setting-mode-actions"><button type="button" class="sub-button" id="mode-enter-pcvr">PCVR 고화질 진입</button><button type="button" class="sub-button" id="mode-enter-standalone">단독 VR 최적화 진입</button>'+(session?'<button type="button" class="sub-button" id="mode-enter-desktop">데스크톱 전환</button>':'')+'</div></div><div>'+['auto','pcvr','standalone'].map((v,i)=>'<button class="choice '+(v===profile.xrProfile?'on':'')+'" aria-pressed="'+(v===profile.xrProfile)+'" data-xrprofile="'+v+'">'+['자동','PCVR 고화질','단독 VR'][i]+'</button>').join(' ')+'</div>';
  const lastEntry=edition?.vrLine?.();
  if(lastEntry){
    const line=document.createElement('p');line.className='setting-mode-note';line.id='vr-last-entry';line.textContent=lastEntry;
    xrModeRow.querySelector('.setting-mode-note').after(line);
  }
  by('panel-body').firstElementChild.after(xrModeRow,optics);
  by('mode-enter-pcvr').onclick=()=>{setOption('xrProfile','pcvr');sound.cue('confirm');if(session){hide();}else if(mode==='title'){hide();enterTitleXR();}else start(true);};
  by('mode-enter-standalone').onclick=()=>{setOption('xrProfile','standalone');sound.cue('confirm');if(session){hide();}else if(mode==='title'){hide();enterTitleXR();}else start(true);};
  if(by('mode-enter-desktop'))by('mode-enter-desktop').onclick=()=>{sound.cue('back');session?.end().catch(()=>{});hide();};
  const xrProfileChoices=xrModeRow.querySelectorAll('[data-xrprofile]');
  for(const b of xrProfileChoices){
    b.onclick=()=>{
      const value=b.getAttribute('data-xrprofile');
      setOption('xrProfile',value);
      for(const choice of xrProfileChoices){choice.classList.toggle('on',b===choice);choice.setAttribute('aria-pressed',String(b===choice));}
      sound.cue('confirm');
    };
  }
  let anchor=optics;
  for(const {key,label,values,labels} of flightSettings.slice(cockpitSettings.length)){
    const row=document.createElement('div');row.className='setting-row';
    row.innerHTML='<b>'+label+'</b><div>'+values.map((v,i)=>'<button class="choice '+(v===profile[key]?'on':'')+'" data-'+key.toLowerCase()+'="'+v+'">'+labels[i]+'</button>').join(' ')+'</div>';
    anchor.after(row);anchor=row;
  }
  for(const key of ['quality','optics','hudBrightness','warningLevel']){
    const attribute='data-'+key.toLowerCase(),choices=by('panel-body').querySelectorAll('['+attribute+']');
    for(const b of choices){
      const value=b.getAttribute(attribute);
      b.setAttribute('aria-pressed',String(value===profile[key]));
      b.onclick=()=>{
        setOption(key,value);
        for(const choice of choices){choice.classList.toggle('on',b===choice);choice.setAttribute('aria-pressed',String(b===choice));}
        sound.cue('confirm');
      };
    }
  }
  const muteButton=by('panel-sound');
  muteButton.onclick=()=>{toggleSound();muteButton.textContent=profile.muted?'소리 켜기':'음소거';};
  edition?.controlsGuide?.mount(by('panel-body'),{device:()=>input.device==='pad'?'pad':coarse()?'touch':'key',
    bindings:()=>input.bindings,tracking:()=>profile.xrHardTracking,cue:name=>sound.cue(name)});
}
if(!edition){by('nav-shop').onclick=shop;by('nav-ready').onclick=()=>{sound.cue('confirm');hide();};by('brief').onclick=briefing;by('settings').onclick=settings;}
function flightShortcuts(){
  if(session)return xrShortcuts;
  if(coarse()&&input.device!=='pad')return {repair:'터치',ab:'AB',qb:'QB',fly:'길게'};
  return Object.fromEntries(['repair','ab','qb','fly'].map(id=>[id,bindingLabel(id)]));
}
function layout(){
  const playing=mode!=='hangar',testList=stageTesting&&!retryAssembly;
  if(!playing)testReceipt?.(stage.episode);
  by('home').hidden=playing||testList;by('stage-test').hidden=playing||!testList;by('battle').hidden=!playing;
  if(mode!=='battle'||panel.open||session){paintTutorialPopup(null);if(mode!=='battle')clearTutorialModal();}
  screen.dataset.screen=mode;screen.classList.toggle('immersive',!!session);screen.classList.toggle('touch-play',playing&&coarse()&&!session&&input.device!=='pad');syncSightLayout();
  walking.show(mode==='dock'&&!session&&!edition?xrScreen:'',view?.missionBay?.focus,briefDetail);
  if(edition&&mode==='hangar'&&(!stageTesting||retryAssembly))prepareHangarPreview();
}
function campaignSaveLock(operation){
  return navigator.locks?navigator.locks.request(profileKey+'.award',operation):Promise.resolve(operation());
}
async function changeCampaignSave(expected,restore){
  const changed=await campaignSaveLock(()=>edition.changeSave(expected,restore)).catch(()=>false);
  if(!changed){notice('저장 기록을 변경하지 못했습니다. 현재 기록을 확인해 주세요.');return false;}
  edition.sync(profile);persist();
  parked=null;
  if(mode==='title'){titleRun=null;titleScene=null;}
  return true;
}
function titleSaveActions(container,reopen){
  if(!title)return;
  const row=document.createElement('div');row.className='setting-row raven-save-settings';
  const name=document.createElement('b');name.textContent='저장';row.append(name);
  for(const [kind,label,enabled] of [['reset','캠페인 초기화',edition.saveToken()!==null],['restore','백업 되살리기',edition.hasBackup()]]){
    const button=document.createElement('button');button.type='button';button.className='sub-button';button.textContent=label;button.disabled=!enabled;
    button.onclick=()=>{
      const origin=deckPanelOrigin;
      hide();
      confirmCampaignSave(kind,()=>{
        reopen?.();
        if(panel.open&&input.device==='pad'){
          deckPanelOrigin=origin;
          queueMicrotask(()=>focusPad(panel.querySelector('[data-save-action="'+kind+'"]:enabled')));
        }
      });
    };
    button.dataset.saveAction=kind;row.append(button);
  }
  container.prepend(row);
}
function openSaveSettings(){
  if(session){deckSave={focus:0};xrPage('campaign-save','open');return;}
  show('controls','','저장','');
  titleSaveActions(by('panel-body'),openSaveSettings);
}
function deckSaveRows(){
  const {kind,focus}=deckSave;
  const rows=kind?[['cancel','취소'],['hold','길게 눌러 확정']]:[['back','뒤로'],
    ...(edition.saveToken()!==null?[['reset','캠페인 초기화']]:[]),
    ...(edition.hasBackup()?[['restore','백업 되살리기']]:[])];
  return rows.map(([action,label],i)=>({action,label,selected:focus===i}));
}
function deckSaveInput(action,source){
  if(!deckSave||deckSave.busy)return;
  if(action==='up'||action==='down'){
    deckSave.focus=Math.min(deckSaveRows().length-1,Math.max(0,deckSave.focus+(action==='up'?-1:1)));
  }else{
    if(action==='confirm')action=deckSaveRows()[deckSave.focus]?.action;
    if(action==='back'||action==='cancel'){
      if(deckSave.kind)deckSave={focus:0};
      else{deckSave=null;xrPage(edition.hangar.state.screen,'hangarBack');return;}
    }else if(action==='reset'||action==='restore'){
      deckSave={focus:0,kind:action,expected:edition.saveToken()};sound.cue('open');
    }else if(action==='hold'&&(source?.gamepad?.buttons?.[0]?.pressed||(source?.gamepad?.buttons?.[0]?.value??0)>=.55)){
      deckSave.hold={at:performance.now(),source};
    }
  }
  bayCard=null;
}
function tickDeckSave(){
  const screen=deckSave,hold=screen?.hold;
  if(!hold||screen.busy)return;
  const hb=hold.source.gamepad?.buttons?.[0];
  if(!(hb?.pressed||(hb?.value??0)>=.55)){screen.hold=null;screen.progress=0;bayCard=null;return;}
  const progress=Math.min(1,(performance.now()-hold.at)/600);
  if(Math.floor(24*progress)!==Math.floor(24*(screen.progress??0))){screen.progress=progress;bayCard=null;}
  if(progress<1)return;
  screen.busy=true;
  changeCampaignSave(screen.expected,screen.kind==='restore').then(changed=>{
    if(deckSave!==screen)return;
    if(changed&&!edition.hangarUnlocked()){deckSave=null;returnToTitle();return;}
    if(changed){selectOperation(edition.latestStage());resetHangar();}
    deckSave={focus:0};bayCard=null;
  });
}
function confirmCampaignSave(kind,reopen){
  const inTitle=mode==='title';
  if(!inTitle){
    title.phase='title';title.active=true;title.root.hidden=false;title.root.dataset.phase='title';
    title.root.dataset.management='true';title.refresh();
  }
  title.ask(kind,changed=>{
    if(!inTitle){
      delete title.root.dataset.management;
      title.conceal();
      if(changed&&!edition.hangarUnlocked()){returnToTitle();return;}
      if(changed){selectOperation(edition.latestStage());resetHangar();}
    }
    reopen?.();
  });
}
function returnToTitle(){
  game=null;openingRun=null;releaseHangarPreview();view?.leaveMissionBay();mode='title';input.setActive(false);
  selectOperation(firstStage);titleRun=null;titleScene=null;titleDrawn=false;title.show();title.setXR(Boolean(session));
  layout();prepareTitleScene();
}
function prepareTitleScene(){
  if(titleScene)return titleScene;
  titleScene=(async()=>{
    const resources=await import('./render/loading-resources.mjs');
    ensureRenderer(resources);host.append(renderer.domElement);
    const inlet=title.prepareCrossing(Boolean(session&&isStandaloneXR(profile.xrProfile))||profile.quality==='low'||standaloneHeadset(navigator));
    await prepare(resources);
    if(mode!=='title'&&mode!=='intro')return null;
    const candidate=edition.sortie(firstStage,null,{opening:true});
    view.bind(candidate);view.titlePresentation=title;
    await Promise.all([view.prepareArmor(profile.frame),view.glass.primeRadio(candidate),inlet.then(space=>space?.suit(candidate.frame,renderer)).catch(error=>console.warn('회송선 기체',error))]);
    if(!document.hidden&&!session&&mode==='title')title.render(view,candidate,0);
    return titleRun=candidate;
  })().catch(error=>{
    titleScene=null;console.error('타이틀 장면 준비 실패',error);throw error;
  });
  titleScene.catch(()=>{});
  return titleScene;
}
async function beginTitleIntro(){
  if(!session)requestImmersiveFullscreen();
  try{
    const candidate=await prepareTitleScene();
    if(!candidate||mode!=='title')return;
    game=candidate;game.hard=hardLockMode;edition.attachRadio(game,sound);
    if(!title.replay)game.comms.prefetch(game.stage.sounding?'sounding-s01-a':'raven-t02');
    mode='intro';layout();title.startIntro(game);
    if(session)edition.prepareModels().then(()=>view.warmResultBay(profile.frame,edition.frame())).catch(()=>{});
  }catch{title.pending=false;notice('1장 장면을 준비하지 못했습니다. 새 출격을 다시 선택해 주세요.');}
}
function finishTitleIntro(run){
  if(title.replay){
    title.replay=false;title.release();title.stopHum(.37);game=null;mode='title';layout();title.show();title.select('replay',false,true);
    if(session)input.resetXR();
    return;
  }
  title.conceal();view.titlePresentation=null;view.shadeScene(view.scene,0);if(view.shade)view.shade.renderOrder=10000;view.resetCamera=true;
  if(session)input.resetXR();
  openingRun=run;activateRun(run,null);
  edition.flow('intro_handoff',{stage:'mission',lock:'L0',age:title.age,simS:run.time,runId:run.runId});
  window.dispatchEvent(new Event('raven-opening-handoff'));
}
async function continueFromTitle(){
  if(busy)return;
  if(!session)requestImmersiveFullscreen();
  busy=true;
  const begun=performance.now(),inXR=Boolean(session);
  edition.flow('title_continue',{stage:'return',lock:'L2',boundary:'start'});
  sound.score.shade(0,900,1);sound.cue('launchDoor');
  title.root.dataset.complete='true';
  try{
    await new Promise(resolve=>setTimeout(resolve,300));
    if(inXR)title.coverAt=performance.now();
    await curtain.to(1,250);
    edition.flow('title_continue_cover',{stage:'return',lock:'L2'});
    if(inXR&&!view)await prepareTitleScene();
    mode='returning';
    if(view){view.titlePresentation=null;if(view.shade)view.shade.renderOrder=10000;}
    title.conceal();edition.refreshSave();await campaignSaveLock(edition.migrateSave);edition.sync(profile);
    const resumes=stageList.filter(operation=>edition.available(operation.episode))
      .map(operation=>({operation,record:loadCheckpoint(storage,operation,profile.paidRuns)}))
      .filter(entry=>entry.record)
      .sort((a,b)=>(b.record.savedAt??0)-(a.record.savedAt??0)||b.operation.episode-a.operation.episode);
    selectOperation(resumes[0]?.operation??edition.latestStage());
    parked=resumes[0]?.record??null;
    if(inXR){
      await view.prepareFleetHangar(true);
      await edition.prepareModels();
      await view.missionBay.prepareParts(renderer,edition.weaponPreviews(),true,edition.hangarFrame(),true);
      openDock();
    }else{
      mode='hangar';resetHangar();layout();
    }
    if(parked){
      edition.hangar.submit({action:'operations'},hangarEnv);
      edition.hangar.submit({action:'orders/'+stage.episode},hangarEnv);
    }
    curtain.to(0,400);
    edition.flow('title_continue',{stage:'hangar',lock:'L0',boundary:'end',durationMs:performance.now()-begun});
  }catch(error){console.error('격납고 준비 실패',error);returnToTitle();}
  finally{title.coverAt=null;busy=false;}
}
let xrCompanion=null,xrCompanionFrames=0,xrCompanionTotal=0,xrCompanionPoses=0,xrCompanionStamp=0,xrCompanionStage='',xrCompanionSince=0,xrCompanionTimer=0;
function refreshXrCompanion(){
  if(!xrCompanion||xrCompanion.hidden)return;
  const elapsed=Math.max(0,Math.floor((performance.now()-xrCompanionSince)/1000));
  const vis=session?.visibilityState??'none';
  const layer=session?.renderState?.layers?.length?'layers':session?.renderState?.baseLayer?'baseLayer':'none';
  const btn=xrCompanion.querySelector('button');
  btn.hidden=!session&&!loadingFlight;
  btn.textContent=session?'VR 종료':'VR 취소';
  if(xrCompanionStage.startsWith('4/4')&&elapsed>=2){
    const hint=xrCompanionTotal===0
      ?`OpenXR 프레임 콜백 미수신 (${elapsed}초 · ${layer} · vis:${vis} · frame:0) — SteamVR/Chrome XRSandbox 차단 또는 Air Link 전환 필요`
      :`포즈 미수신 (${elapsed}초 · ${layer} · vis:${vis} · frame:${xrCompanionTotal} · pose:${xrCompanionPoses}) — 헤드셋 착용 또는 Air Link 데스크톱 창 닫기 필요`;
    xrCompanion.querySelector('p').textContent=hint;
  }else if(xrCompanionStage.startsWith('1/4')||xrCompanionStage.startsWith('2/4')||xrCompanionStage.startsWith('3/4')){
    if(elapsed>=2)xrCompanion.querySelector('p').textContent=`진행 대기 중 (${elapsed}초 · ${layer} · vis:${vis})`;
  }
}
// VR-LOG: every attempt leaves one line on this device (the settings screen shows the last). Each stage is written
// as it starts, so an entry that freezes or closes the browser still tells where it stopped.
let xrStep=0;
function xrStage(step){if(step===1||xrStep&&step>xrStep){xrStep=step;edition?.vrStep?.(step);}}
function xrEntry(result){if(xrStep){xrStep=0;edition?.vrEnd?.(result);}}
function setXrCompanion(stageText,detailText=''){
  const step=Number(/^([1-4])\/4 /.exec(stageText??'')?.[1]??0);
  if(step)xrStage(step);
  if(standaloneHeadset(navigator))return;
  if(!stageText){
    xrCompanionStage='';xrCompanionFrames=0;xrCompanionTotal=0;xrCompanionPoses=0;xrCompanionStamp=0;xrCompanionSince=0;
    if(xrCompanionTimer){clearInterval(xrCompanionTimer);xrCompanionTimer=0;}
    if(xrCompanion){xrCompanion.hidden=true;}
    return;
  }
  if(stageText!==xrCompanionStage){
    xrCompanionStage=stageText;xrCompanionSince=performance.now();
    try{console.info('[PCVR]',stageText,detailText||'');}catch{}
  }
  if(!xrCompanion){
    const box=document.createElement('aside');
    box.id='xr-companion';box.setAttribute('aria-live','polite');
    box.innerHTML='<small></small><b></b><p></p><button type="button" class="sub-button">VR 종료</button>';
    box.querySelector('button').onclick=()=>{
      if(session)session.end().catch(()=>{});
      else if(loadingFlight){loadingFlight.ended=true;loadingFlight.cancel(new Error('VR 취소'));}
      setXrCompanion(null);
    };
    document.body.append(box);xrCompanion=box;
  }
  const modeText=displayModeLabel(displayModeOf(session||true,profile.xrProfile,navigator));
  xrCompanion.querySelector('small').textContent=modeText+' · DESKTOP MONITOR';
  xrCompanion.querySelector('b').textContent=stageText;
  xrCompanion.querySelector('p').textContent=detailText||'헤드셋 화면으로 출력 중입니다.';
  const btn=xrCompanion.querySelector('button');
  btn.hidden=!session&&!loadingFlight;
  btn.textContent=session?'VR 종료':'VR 취소';
  xrCompanion.hidden=false;
  if(!xrCompanionTimer)xrCompanionTimer=setInterval(refreshXrCompanion,1000);
}
const xrSessionInit=()=>({optionalFeatures:isStandaloneXR(profile.xrProfile)?['local-floor','bounded-floor','hand-tracking']:['local-floor','bounded-floor']});
async function enterTitleXR(){
  if(busy||session)return;
  busy=true;
  let requested=null;
  try{
    setXrCompanion('1/4 VR 세션 요청 중…','OpenXR 런타임 응답 대기 중');
    const pending=navigator.xr.requestSession('immersive-vr',xrSessionInit());
    const resources=await import('./render/loading-resources.mjs');
    requested=await pending;ensureRenderer(resources);host.append(renderer.domElement);
    session=requested;input.immersive=true;input.resetXR();titleDrawn=false;
    requested.addEventListener('end',endXR,{once:true});
    requested.addEventListener('visibilitychange',()=>{
      if(session!==requested||mode!=='intro')return;
      title.prev=null;edition.resetRadioClock();
      game.openingPaused=requested.visibilityState!=='visible'||title.paused;
      if(game.openingPaused){title.release();title.stopHum(.15);sound.radio?.pause('story');}
      else{sound.resumeStory();if(title.age>=.3&&title.age<12.03&&title.skipAt==null)title.startHum();}
    });
    applyPendingDiagnostics();
    setXrCompanion('2/4 GPU XR 호환 준비 중…','WebGL 컨텍스트를 VR 장치에 맞추는 중');
    await resources.prepareStereo(renderer,profile.quality,requested);
    const battleView=view;
    if(battleView)await battleView.enterSeat();
    setXrCompanion('3/4 WebXR 레이어 연결 중…','양안 스왑체인 연결 중');
    await attachStereoSession(renderer,requested);
    setXrCompanion('4/4 헤드셋 첫 프레임 대기 중…','헤드셋을 착용하면 화면이 표시됩니다.');
    title.setXR(true);layout();
    if(!battleView)prepareTitleScene().then(candidate=>{
      if(candidate&&session===requested)return view.enterSeat();
    }).catch(()=>{});
    edition.prepareModels().catch(()=>{});
  }catch(error){
    xrEntry({ok:false,reason:vrFailure(error,false)});
    setXrCompanion(null);
    if(session===requested){session=null;input.immersive=false;input.resetXR();requested?.end().catch(()=>{});title.setXR(false);layout();}
    notice(vrMessages[vrFailure(error,false)]??'VR에 연결하지 못했습니다.');
  }finally{busy=false;}
}
function presentTitle(stamp,blurred){
  if(!title?.active)return;
  if(!blurred&&!document.hidden){
    if(mode==='title')edition.refreshSave();
    title.refresh();title.tick(stamp,finishTitleIntro);
  }
  if(mode!=='title'&&mode!=='intro')return;
  const run=mode==='intro'?game:titleRun;
  if(!run||!view||!renderer||session&&!title.xr){
    if(title.xr&&renderer?.xr.isPresenting)title.waiting(renderer,!blurred&&!busy?input.readXR(session):null);
    return;
  }
  const inXR=renderer.xr.isPresenting;
  if(!inXR&&mode==='intro')view.resetCamera=true;
  const dt=title.lastPresented?Math.min(.12,Math.max(0,(stamp-title.lastPresented)/1000)):0;
  title.lastPresented=stamp;
  view.titlePresentation=title;title.render(view,run,dt);
  if(!titleDrawn||title.drawMode!==inXR){
    titleDrawn=true;title.drawMode=inXR;
    edition.flow('title_world',{stage:mode,mode:inXR?'xr':'flat'});
  }
  if(inXR&&!blurred&&!busy)title.xrInput(view,input.readXR(session));
}
function sceneProgress(key,value){
  prepared[key]=value;
  const check=by('raven-boot')?.querySelector('progress');
  if(check){
    check.value=.15+.85*(prepared.modules+prepared.world+prepared.assets)/3;
    const screen=title?.root.querySelector('.ferry-loading progress');
    if(screen)screen.value=check.value;
  }
  if(mode==='loading')loading.setStage(key,value);
}
function graphicsLost(){
  if(loadingFlight){loadingFlight.cancel(new Error('WebGL context lost'));return;}
  if(mode==='battle')pause();
  show('context','SYSTEM','그래픽 장치 연결 끊김','<p>새로고침하면 '+(game?.checkpointId||parked?'마지막 체크포인트에서':'격납고에서')+' 다시 출격할 수 있습니다.</p><button class="sub-button" id="reload">새로고침</button>',false);
  by('reload').onclick=()=>location.reload();
}
function prepare(resources,hangarOnly=false){
  if(hangarOnly&&view){
    loading.setStage('modules');loading.setStage('world');loading.setStage('assets');
    return Promise.resolve();
  }
  if(hangarOnly||!sceneReady){
    const assets=hangarOnly?null:resources.trackSceneAssets([stage.skyContours?.url,stage.skyContours?.flightBake]);
    const ready=(async()=>{
      try{
        renderClass=(await import('./render/view.mjs')).BattleView;sceneProgress('modules',1);
        // XR-TRANSITION: the field is rebuilt one unit per frame slot behind the shutter.
        if(view)await view.changeStageAsync(stage);else view=new renderClass(host,stage,profile.quality,graphicsLost,renderer,Boolean(edition),hangarOnly);
        view.onWreckImpact=e=>{if(mode==='battle'&&view.run===game)sound.event(e,game);};
        view.optics.strength=profile.optics;view.gentleCloseTurn=profile.vrCloseTurn==='gentle';
        view.hudBrightness=profile.hudBrightness;view.warningLevel=profile.warningLevel;
        if(loadingSeat)view.loadingCard=loadingSeat.panel;
        if(assets){
          sceneProgress('world',1);await assets.finish(value=>sceneProgress('assets',value));
        }else{loading.setStage('world');loading.setStage('assets');}
      }finally{assets?.detach();}
    })();
    if(hangarOnly)return ready;
    sceneReady=ready;
  }
  return sceneReady;
}
function activateRun(next,record){
  report=null;resultAnimation=null;reportDetail=briefDetail=false;bayCard=bayDeparture=null;
  game=next;debriefDelay=0;by('battle').classList.remove('aftermath');heardCall=heardEnemy=null;lastPropSave=0;pendingPropSave=false;
  const repairButton=$('#touch [data-act="repair"]'),repairUnavailable=game.frame.repairKits===0;
  repairButton.disabled=repairUnavailable;
  if(edition)repairButton.textContent=repairUnavailable?'리페어 ×0':'리페어';
  if(repairUnavailable)repairButton.setAttribute('aria-label','리페어 불가');
  else repairButton.removeAttribute('aria-label');
  by('arsenal').innerHTML=game.frame.weapons.map((w,i)=>'<div class="mount"><small>'+slots[i]+'</small><kbd></kbd><b>'+w.name+'</b><i></i></div>').join('');
  for(const [i,w] of game.frame.weapons.entries()){
    const button=by('touch').querySelector('[data-act="w'+i+'"]');button.title=w.name+' · '+w.type;
    if(!button.querySelector('small'))button.append(document.createElement('small'));
  }
  bountyStamp=-Infinity;bountyAmount=0;fieldMessage='';fieldMessageUntil=0;
  by('marks').replaceChildren(courseOverlay.marker);markers.clear();briefRadio.hidden=true;shownCall=shownEnemy=null;by('enemy-comms').textContent='';by('warning').textContent='';by('damage-flash').classList.remove('on');hitUntil=0;lastWarning='';prevTime=accum=nextHud=0;input.hard=false;
  hide();clearTutorialModal();mode='battle';xrScreen='';arrivalSkip=false;updateVrSwitchLabel();
  if(edition&&game!==openingRun)sound.score.shade(1,22000,0);
  const scanButton=by('touch').querySelector('[data-act="scan"]');if(scanButton)scanButton.hidden=!stage.mission?.scanner&&!game.frame.assaultArmor;
  game.stage.mission?.beginReel?.(game,record,game.shortIntro&&!stageTesting);
  if(stage.episode===1&&!record)beginArrival(game);
  by('arrival-skip').textContent=(input.device==='pad'?'['+padName(0,true,input.bindings)+'] ':'')+'접근 비행 건너뛰기';
  by('arrival-skip').hidden=!game.arrival;by('battle').classList.toggle('approach-film',!!game.arrival);
  by('touch').hidden=false;layout();input.setActive(true);sound.music(game.arrival?'patrol':game.scoreTrack?.(missionScore(game))??missionScore(game),game!==openingRun);refreshHud();consume(game.drain());
  if(!record&&parked){forgetCheckpoint(storage,stage,parked.runId);parked=null;}
}
function loadingTicket(){
  let cancel,present,illustrated;
  const stopped=new Promise((_,reject)=>{cancel=reject;});stopped.catch(()=>{});
  const firstFrame=new Promise(resolve=>{present=resolve;});
  const artFrame=new Promise(resolve=>{illustrated=resolve;});
  return {wait:p=>Promise.race([p,stopped]),cancel,present,illustrated,firstFrame,artFrame,preview:null,ended:false,decoded:false,artAt:0};
}
async function start(withXR=false,record=null,destination='sortie',returnToDiagnostics=false,retryBuild=null){
  if(busy)return;
  const requestXR=withXR&&!session,was=mode,previous=game,toBay=destination==='dock';
  const switching=requestXR&&game?.status==='active'&&(was==='pause'||was==='battle');
  if(requestXR&&vrEnvironment()!=='available'){
    xrStage(1);xrEntry({ok:false,reason:vrEnvironment()});
    if(was==='battle')pause();xrHelp(vrEnvironment(),record,destination);return;
  }
  if(!withXR&&!session)requestImmersiveFullscreen();
  busy=true;sound.unlock();
  const flight=loadingTicket();loadingFlight=flight;
  let requested=null,watchSpace=null,attaching=false,linked=!requestXR,candidate=null;
  try{
    if(requestXR||session){
      if(requestXR)applyPendingDiagnostics();else applyLiveDiagnostics();
      if(requestXR&&continuingTrial)trialOptions(cases[trialReport.index]);
      if(view&&session){
        view.fieldBatches.set(view.flightBudget&&!xrDiagnostics.flags.has('nobatch'));
        applySessionQuality(view.renderer,profile.quality);
      }
    }
    // Keep the request in the activating click even on a cold cache.
    const pending=requestXR?navigator.xr.requestSession('immersive-vr',xrSessionInit()):null;
    const recordedAudio=sound.sortieReady();
    if(was==='battle')pause();
    if(session&&!requestXR){await flight.wait(gate.close());await flight.wait(shutterSlot());}
    releaseHangarPreview();view?.leaveMissionBay();hide();curtain.clear();mode='loading';layout();by('home').inert=true;input.setActive(false);
    if(title?.active)title.conceal();
    if(pending)setXrCompanion('1/4 VR 세션 요청 중…','OpenXR 런타임 응답 대기 중');
    sound.stopVoice();
    const art=loading.begin(edition?.loadingCard(destination,stage)).then(()=>{
      flight.decoded=true;
      if(loadingFlight===flight&&mode==='loading')sound.voice(loading.card?.takeId,'loading');
    });art.catch(()=>{});
    for(const [key,value] of Object.entries(prepared))loading.setStage(key,value);
    if(pending){
      requested=await flight.wait(pending);session=requested;input.immersive=true;
      gate.resetBaseline();gate.close({immediate:true});
      input.resetXR();
      watchSpace=watchXRFocus(requested,event=>{
        if(session!==requested)return;
        if(trial){trial.last=null;trial.prev=null;saveTrial();}
        if(event?.type==='reset'&&view)view.seated=false;
        input.resetXR();view?.xrHud.reanchorMenu();prevTime=accum=0;
        if(mode==='battle')pause();
        else if(mode==='loading'&&loadingFlight)loadingFlight.pauseAfter=true;
      },()=>{if(session===requested){input.resetXR();view?.xrHud.reanchorMenu();}});
      requested.addEventListener('end',endXR,{once:true});
    }
    const resources=await flight.wait(import('./render/loading-resources.mjs'));
    ensureRenderer(resources);host.append(renderer.domElement);
    if(!prepared.modules)sceneProgress('modules',.5);
    if(session&&!view&&!loadingSeat)loadingSeat=resources.createLoadingSeat();
    if(requested){
      attaching=true;
      if(view){view.camera.position.set(0,0,0);view.camera.quaternion.identity();view.rig.position.set(0,0,0);view.rig.rotation.set(0,0,0);}
      setXrCompanion('2/4 GPU XR 호환 준비 중…','WebGL 컨텍스트를 VR 장치에 맞추는 중');
      await flight.wait(resources.prepareStereo(renderer,profile.quality,requested));
      if(!view)await flight.wait(loadingSeat.warm(renderer,loading.card));
      else await flight.wait(view.prepareShutter(loading.card));
      setXrCompanion('3/4 WebXR 레이어 연결 중…','양안 스왑체인 연결 중');
      await flight.wait(attachStereoSession(renderer,requested));linked=true;
      setXrCompanion('4/4 헤드셋 첫 프레임 대기 중…','헤드셋을 착용하면 화면이 표시됩니다.');
      attachedOptions=sessionKey(xrDiagnostics.flags,xrDiagnostics.scale);
      watchSpace(renderer.xr.getReferenceSpace());trackFrontSpace(renderer.xr.getReferenceSpace());
    }
    if(session)await flight.wait(flight.firstFrame);
    loading.setStage('link',.5);
    await flight.wait(prepare(resources,toBay&&Boolean(edition)));
    const id=record?.frame??profile.frame;
    if(!toBay){
      candidate=switching?game:edition?edition.sortie(stage,record,{retryBuild}):new Sortie(id,record?.levels??profile.levels[id]??{},stage,record);
      // The hard-lock mode is the player's toggle, so a new sortie starts in the mode they left on.
      if(!switching)candidate.hard=hardLockMode;
      if(record&&!candidate.checkpointId)throw new Error('Checkpoint no longer matches this stage');
      if(!switching)view.bind(candidate);
    }
    const seat=session&&!toBay?view.enterSeat():null;
    view.resize();await flight.wait(Promise.all([edition?.prepareModels(),seat,toBay?view.prepareFleetHangar(!!edition):view.prepareArmor(id),candidate?view.glass.primeRadio(candidate):null]));
    if(edition&&toBay)await flight.wait(view.missionBay.prepareParts(renderer,edition.weaponPreviews(),!!session,edition.hangarFrame(),true));
    if(session&&candidate)await flight.wait(view.warmResultBay(id,edition?.frame()));
    loading.setStage('link',1);
    // Compile and show the actual scene once underneath the cover, on an XR animation frame when presenting.
    if(candidate)await flight.wait(new Promise((resolve,reject)=>{flight.preview={run:candidate,resolve,reject};}));
    await flight.wait(Promise.all([art,recordedAudio]));
    if(session){
      const visible=await flight.wait(flight.artFrame);
      const remaining=loading.readTime()-(performance.now()-visible);
      if(remaining>0)await flight.wait(new Promise(resolve=>setTimeout(resolve,remaining)));
    }
    loading.setStage('ready',1);
    await flight.wait(loading.finish());
    if(session)await flight.wait(gate.settle(session.frameRate));
    sound.stopVoice('loading');
    if(toBay){
      openDock();if(returnToDiagnostics){diagnosticReentry=null;xrPage('diagnostics');}
      if(session)gate.reveal().catch(()=>{});
      if(continuingTrial)queueMicrotask(()=>{if(session===requested)beginTrial(true);});return;
    }
    if(switching)resume();else{activateRun(candidate,record);if(!edition||stageTesting||was!=='hangar'&&was!=='dock')sound.cue('launch');}
    if(session)gate.reveal().catch(()=>{});
    if(returnToDiagnostics&&session){diagnosticReentry=null;pause();xrPage('diagnostics');}
    if(session&&(flight.pauseAfter||session.visibilityState!=='visible'))pause();
    if(!session&&rotateNeeded())orientation();
    else if(!session&&!switching&&!coarse()&&input.device!=='pad'&&stage!==directTestStage)input.capture();
  }catch(err){
    if(continuingTrial){continuingTrial=false;applyPendingDiagnostics();xrDiagnostics.scale=savedTrialScale;}
    gate.abort(err);loading.hide();curtain.clear();
    const abandoned=session;
    xrEntry({ok:false,reason:flight.ended?'cancel':vrFailure(err,attaching)});
    setXrCompanion(null);
    if(abandoned){session=null;await abandoned.end().catch(()=>{});}
    input.immersive=false;input.setActive(false);input.resetXR();view?.leaveSeat();sound.pause();
    if(candidate&&previous&&candidate!==previous&&view)view.bind(previous);
    game=previous;mode=previous?(previous.status==='active'?'pause':'result'):'hangar';hide();layout();
    if(flight.ended){
      if(previous?.status==='active')pause(true);else if(previous)result();
    }else if(returnToDiagnostics&&requestXR&&!linked){
      settings();by('panel-body').querySelector('details').open=true;
      by('panel-body').querySelector('details .primary')?.focus({preventScroll:true});
    }else if(requestXR&&!linked)xrHelp(vrFailure(err,attaching),record,destination);
    else{
      console.error('전장 준비 실패',err);
      show('error','SYSTEM','전장 준비가 중단됐습니다','<p>전장 자원을 다시 불러와 주세요. 확보한 체크포인트는 격납고에서 이어갈 수 있습니다.</p><button class="primary" id="retry-load">다시 불러오기</button>');
      by('retry-load').onclick=()=>location.reload();console.error(err);
    }
  }finally{flight.preview=null;loadingFlight=null;by('home').inert=false;busy=false;}
}
function xrHelp(reason,record=null,destination='sortie'){
  const active=game?.status==='active';
  const inFrame=window.self!==window.top;
  show('xr','WEBXR','VR 연결 안내','<p id="xr-reason">'+vrMessages[reason]+'</p><div class="panel-actions">'+
    (inFrame?'<a id="xr-tab" class="sub-button" target="_blank" rel="noopener">새 탭에서 열기</a>':'')+
    '<button id="xr-desktop" class="sub-button">'+(active?'전투 재개':edition&&destination==='dock'?'격납고':'일반 출격')+'</button><button id="xr-retry" class="primary">VR 다시 연결</button></div>');
  if(inFrame)by('xr-tab').href=location.href;
  by('xr-desktop').onclick=()=>{if(active)resume();else if(edition&&destination==='dock')hide();else{flatFromGallery=destination==='dock';start(false,record,destination);}};by('xr-retry').onclick=()=>start(true,record,destination);
}
async function detectVr(){
  const button=by('vr-launch'),env=vrEnvironment();
  let state=env;
  if(env==='available'){
    try{state=await navigator.xr.isSessionSupported('immersive-vr')?'ready':'device';}catch{state='available';}
  }
  if(button)button.dataset.xr=state;
  const ready=state==='ready';
  title?.setXRAvailable(ready);
  // MID-RELEASE: on a standalone headset browser the first press anywhere on the title enters VR.
  if(ready&&globalThis.__ravenDevice==='headset')title?.setAutoXR?.(true);
  by('vr-bay').hidden=!ready;
  if(!edition)by('launch').className=ready?'ghost':'primary';
  if(stageTesting){
    const toggle=by('stage-test').querySelector('[name="test-xr"]');
    if(toggle&&!toggle.dataset.chosen)toggle.checked=ready;
  }
}
function endXR(event){
  if(event.target!==session)return;
  const wasTrial=!!trial;
  xrEntry({ok:false,reason:'ended'});
  if(wasTrial)finishTrialSession();
  stopHealth();
  submissionMeter?.dispose();submissionMeter=null;
  gate.abort();gate.resetBaseline();endingTransition=false;setXrCompanion(null);
  session=null;input.immersive=false;input.resetXR();xrScreen='';clearTutorialModal();bayDeparture=null;view?.leaveMissionBay();view?.leaveSeat();loadingSeat?.panel.leave();trackFrontSpace(null);
  if(mode==='title'||mode==='intro'){
    title.setXR(false);
    if(mode==='intro'){
      title.prev=null;edition.resetRadioClock();game.openingPaused=title.paused||document.hidden;
      if(!game.openingPaused)sound.resumeStory();
    }
    layout();view?.resize();return;
  }
  if(retryAssembly){
    retryAssembly=false;edition.endRetry(false);delete by('home').dataset.retry;
    host.append(renderer.domElement);result();return;
  }
  if(loadingFlight){loadingFlight.ended=true;loadingFlight.cancel(new Error('XR session ended'));return;}
  if(wasTrial){
    mode='hangar';hide();resetHangar();layout();view?.resize();
    if(trialReport.status==='waiting')notice('VR 격납고에 다시 들어오면 이어집니다.');
    else{settings();const details=by('panel-body').querySelector('details');if(details)details.open=true;}
    return;
  }
  if(mode==='dock'&&game?.status==='active'){selectOperation(game.stage.arenaRank?stage:game.stage.episode-1);pause(true);}
  else if(mode==='dock'){game=null;mode='hangar';hide();resetHangar();refreshCards();}
  else if(game?.status==='active')pause(true);else if(game)result();
  layout();view?.resize();
}
function checkpointName(id){return stage.checkpoints?.find(p=>p.id===id)?.name??'';}
function hangarLaunch(withXR){
  if(!parked){start(withXR);return;}
  const record=parked;
  show('checkpoint',missionCode,'출격 기록','<p>'+checkpointName(record.anchor.id)+' · '+frames[record.frame].name+' · '+clock(record.ledger.elapsed??record.anchor.time)+'</p>'+
    '<div class="panel-actions"><button id="sortie-new" class="sub-button">처음부터</button><button id="sortie-continue" class="primary">체크포인트 재개</button></div>');
  by('sortie-new').onclick=()=>start(withXR);by('sortie-continue').onclick=()=>start(withXR,record);
  by('sortie-continue').focus({preventScroll:true});
}
if(by('vr-bay')){updateTrialEntry();by('vr-bay').onclick=()=>{
  continuingTrial=edition&&trialReport?.status==='waiting';
  if(continuingTrial)savedTrialScale=xrDiagnostics.scale;
  start(true,null,'dock');
};}
if(!edition){
  by('walk-bay').onclick=()=>{flatFromGallery=true;start(false,null,'dock');};
  by('launch').onclick=()=>report&&!parked?briefing():hangarLaunch(false);by('vr-launch').onclick=()=>hangarLaunch(true);
}
by('vr-switch').onclick=()=>start(true);
updateVrSwitchLabel();
// Free controls operate the non-blocking chapter guide. Never steal a custom gameplay binding.
function tutorialPadKeys(){
  const bound=Object.values(input.bindings.pad);
  return [8,14,15,...Array.from({length:16},(_,i)=>i).filter(i=>![8,14,15].includes(i))].filter(i=>!bound.includes(i));
}
function tutorialPadLabels(){
  const [toggle,prev,next]=tutorialPadKeys();
  return (prev===14&&next===15?'← → · ':'')+padName(toggle,true,input.bindings);
}
input.onPadUtility=buttons=>{
  if(session||mode!=='battle'||panel.open||busy)return false;
  if((game?.arrival||game?.cinematic)&&buttons.includes(0)){
    arrivalSkip=true;input.clear();return true;
  }
  if(!tutorialPopupEl||tutorialPopupEl.hidden||!game?.tutorial)return false;
  const [toggle,prev,next]=tutorialPadKeys();
  if(buttons.includes(toggle))game.tutorial.toggleCollapse();
  else if(buttons.includes(prev)||buttons.includes(next))game.tutorial.shiftCard(buttons.includes(prev)?-1:1);
  else return false;
  tutorialPopupKey='';sound.cue('step');return false;
};
input.onPadMenu=keys=>{
  if(session||document.hidden)return;
  if(activeTutorialModal){
    if(keys.includes('confirm')||keys.includes('back')||keys.includes('menu'))confirmTutorialModal();
    return;
  }
  const deck=edition?.hangar?.roam;
  if(deck&&edition.hangar.launch.active&&keys.includes('confirm')){deck.onPad('confirm');return;}
  if(busy)return;
  // A save-management confirmation can be hosted by the title even in the hangar.
  if(!panel.open&&title?.active&&!title.externalSettings&&(mode==='title'||mode==='intro'||title.dialog)){
    const key=keys.at(-1);
    title.input(key==='menu'?'back':key,'pad');return;
  }
  if(edition&&mode==='hangar'&&(!stageTesting||retryAssembly)&&!panel.open){
    sound.unlock();
    if(deck?.onPad(keys.at(-1)))return;
    if(document.activeElement===by('vr-bay')&&keys.includes('confirm'))by('vr-bay').click();
    else{
      const focused=document.activeElement?.dataset.hangarAction;
      if(keys.includes('confirm')&&focused?.startsWith('hub/')&&edition.hangar.state.screen!=='dock')edition.hangar.submit({action:focused},hangarEnv);
      else edition.hangar.submit({key:keys.at(-1)},hangarEnv);
    }
    return;
  }
  if(mode==='dock'&&!panel.open){for(const key of keys)flatBayKey(key==='menu'?'pause':key);return;}
  const root=panel.open?panel:by(stageTesting?'stage-test':'home');
  const preferred=panel.open?panel.querySelector('.primary')||by('panel-close'):stageTesting?root.querySelector('[data-test-episode="'+stage.episode+'"]'):by(by('vr-bay').hidden?'launch':'vr-bay');
  sound.unlock();navigatePad(keys,root,preferred,()=>{if(panel.open)closePanel();else settings();},()=>sound.cue('move'));
};
let lastPadScroll=0;
function pollStandard(){
  if(!session&&!rotateNeeded()&&!document.hidden&&navigator.getGamepads){
    try{input.pollPad(navigator.getGamepads());}catch(err){if(err.name!=='SecurityError')throw err;}
    if(edition&&mode==='hangar'&&(!stageTesting||retryAssembly))edition.hangar.roam?.showPad(input.device==='pad'&&!panel.open&&!title?.active?input.pad:null,input.bindings);
    if(panel.open&&modal==='controls'&&editor.device==='pad'&&editor.el?.isConnected&&!editor.waiting&&editor.family!==padFamily(input.bindings)){
      const at=editor.el.contains(document.activeElement)?Array.from(editor.el.querySelectorAll('button')).indexOf(document.activeElement):-1;
      editor.render();
      if(at>=0)editor.el.querySelectorAll('button')[at]?.focus({preventScroll:true});
    }
    const pad=input.device==='pad';if(screen.classList.contains('pad-ui')!==pad)screen.classList.toggle('pad-ui',pad);
    if(mode==='battle'&&screen.classList.contains('touch-play')!==(coarse()&&!pad)){
      screen.classList.toggle('touch-play',coarse()&&!pad);syncSightLayout();nextHud=0;
    }
    if(document.documentElement.hasAttribute('data-pad')!==pad)document.documentElement.toggleAttribute('data-pad',pad);
    if(pad&&!input.active&&!editor.waiting){
      const now=performance.now(),axis=input.pad.look[1];
      if(Math.abs(axis)>.12){
        const dy=axis*Math.min(50,now-lastPadScroll)*.81;
        if(activeTutorialModal)scrollPad(tutorialModalEl?.querySelector('.tut-modal-card'),dy);
        else if(panel.open)scrollPad(panel.querySelector('.report-scroll')||panel,dy);
        else if(!title?.active&&!busy&&mode==='hangar'&&(!stageTesting||retryAssembly))edition?.hangar?.roam?.scrollPad(dy);
        else if(stageTesting)scrollPad(by('stage-test'),dy);
      }
      lastPadScroll=now;
    }
    if(activeTutorialModal&&mode==='battle'&&game){
      const refreshed=edition?.tutorialModal?.(game,input.guideDevice(false,coarse()),input.bindings,view?.displayMode?.());
      if(refreshed){activeTutorialModal=refreshed;paintTutorialModal(refreshed);}
    }
  }
  requestAnimationFrame(pollStandard);
}
requestAnimationFrame(pollStandard);
window.addEventListener('pageshow',detectVr);navigator.xr?.addEventListener('devicechange',detectVr);detectVr();
// A headset browser that navigated here from inside VR grants a session without a fresh press: take it on the title.
navigator.xr?.addEventListener?.('sessiongranted',()=>{if(title?.active&&mode==='title'&&!session)enterTitleXR();});
function pause(force=false){
  if(!game||game.status!=='active'||(mode!=='battle'&&!force))return;
  clearTutorialModal();
  if(mode==='battle')sound.cue('pause');
  if(pendingPropSave)saveFieldState();
  mode='pause';pauseOpenedAt=performance.now();input.setActive(false);sound.pause();accum=0;layout();
  view?.clearAssault();
  if(session){xrScreen='pause';xrPauseRow=0;return;}
  show('pause','SYSTEM / PAUSE','작전 일시정지','<p>'+stage.title+' · '+clock(game.time+game.retryTime)+'</p><div class="panel-actions"><button class="sub-button" id="leave">'+(stageTesting?'테스트 목록':'격납고')+'</button><button class="sub-button" id="pause-controls">'+(edition?'조작 안내':'조작법')+'</button>'+(canFullscreen()?'<button class="sub-button" id="pause-fullscreen">'+(isFullscreen()?'창 모드':'전체화면')+'</button>':'')+'<button class="sub-button" id="again">재출격</button><button class="sub-button" id="pause-vr">PCVR (고화질)</button><button class="sub-button" id="pause-standalone-vr">단독 VR</button>'+(game.combatComplete?'<button class="sub-button" id="pause-return">복귀</button>':'')+'<button class="primary" id="resume">전투 재개 '+icon('arrow')+'</button></div>');
  if(input.thumbs&&coarse()&&input.device!=='pad'){
    const toggle=document.createElement('button');
    toggle.id='pause-hold-fire';toggle.className='sub-button';
    const paint=()=>{
      toggle.textContent='오른쪽 빈 곳 길게 눌러 사격 · '+(input.thumbs.enabled?'켜짐':'꺼짐');
      toggle.setAttribute('aria-pressed',String(input.thumbs.enabled));
    };
    paint();toggle.onclick=()=>{input.thumbs.setLink(!input.thumbs.enabled);paint();sound.cue('step');};
    by('pause-controls').after(toggle);
  }
  if(by('pause-fullscreen'))by('pause-fullscreen').onclick=()=>{toggleImmersiveFullscreen();sound.cue('confirm');};
  if(game.combatComplete)by('pause-return').onclick=returnFromPause;
  if(edition?.tutorialActive?.(game)){
    const off=document.createElement('button');off.className='sub-button';off.id='pause-tutorial-off';off.textContent='조작 튜토리얼 끄기';
    off.onclick=()=>{edition.tutorialOff(game);off.remove();sound.cue('confirm');by('resume').focus({preventScroll:true});};
    by('pause-controls').after(off);
  }
  by('pause-vr').onclick=()=>{setOption('xrProfile','pcvr');start(true);};
  by('pause-standalone-vr').onclick=()=>{setOption('xrProfile','standalone');start(true);};
  by('resume').onclick=resume;by('again').onclick=()=>start();by('leave').onclick=home;by('pause-controls').onclick=settings;
}
function returnFromPause(){game.requestReturn();resume();}
// Pause list: resume, (return), recenter, settings, controls guide, (tutorial off), hangar, diagnostics,
// and VR exit last, away from the recenter row.
const flightPauseChoices=()=>{
  const label=Object.fromEntries(pauseChoices);
  return [['resume',label.resume],...(game?.combatComplete?[['return','복귀']]:[]),['recenter','정면·높이 다시 맞추기'],
    ['settings',label.settings],['help',label.help],...(edition?.tutorialActive?.(game)?[['tutorial-off','조작 튜토리얼 끄기']]:[]),
    ['dock',label.dock],['diagnostics','VR 진단'],['exit',label.exit]];
};
// 「정면·높이 다시 맞추기」: the current head yaw becomes the aligned XR front and
// the scene on screen is placed again (seat, briefing, hangar, title, menus).
function recenterXR(){
  if(!session||!renderer?.xr.isPresenting||!realignFront(renderer.xr))return false;
  if(view){
    view.seated=false;view.xrHud.reanchorMenu();
    const room=view.missionBay;if(room){room.placed=false;room.calibrated=false;}
  }else if(title){title.detachXR();title.standby=null;}
  return true;
}
function resume(){
  if(!game||game.status!=='active')return;
  if(!session&&rotateNeeded()){orientation();return;}
  hide();mode='battle';xrScreen='';accum=prevTime=0;heardCall=heardEnemy=null;
  layout();input.setActive(true);sound.unlock();sound.cue('resume');sound.music(game.scoreTrack?.(missionScore(game))??missionScore(game));
  if(!session&&!coarse()&&input.device!=='pad')input.capture();
}
by('pause-btn').onclick=()=>pause();
async function home(){
  if(busy)return;
  if(title&&edition.saveToken()===null&&!edition.hangarUnlocked()){
    edition.stopRadio(sound,mode==='pause',game);sound.recover();hide();returnToTitle();return;
  }
  const abandon=Boolean(edition&&mode==='pause');
  busy=true;
  if(abandon)edition.flow('abandon',{stage:'return',lock:'L2',boundary:'start'});
  returnCoverDrawn=false;
  mode='returning';input.setActive(false);sound.cue('dock');
  if(edition){edition.stopRadio(sound,abandon,game);sound.recover();}else sound.stop();
  hide();layout();
  try{
    if(session){await gate.close();await shutterSlot();}
    else await curtain.cover();
    if(abandon&&!session)edition.flow('abandon_cover',{stage:'return',lock:'L2'});
    game=null;prevTime=accum=0;
    if(session){openDock();await prepareDock();await gate.settle(session.frameRate);gate.reveal().catch(()=>{});}
    else if(flatFromGallery&&!stageTesting){await view.prepareFleetHangar();openDock();}
    else{mode='hangar';resetHangar(true);layout();refreshCards();edition?.returned(sound,notice,()=>{bayCard=null;});if(stageTesting)by('stage-test').querySelector('[data-test-episode="'+stage.episode+'"]')?.focus({preventScroll:true});}
    curtain.reveal();
    if(abandon)edition.flow('abandon',{stage:'hangar',lock:'L0',boundary:'end'});
  }
  catch(error){gate.abort(error);if(session&&mode!=='dock')openDock();}
  finally{busy=false;}
}
// XR-TRANSITION: the hangar is rebuilt behind the shutter, not in its first visible frame.
async function prepareDock(){
  if(!edition||!view||view.missionBay?.partDisplay)return;
  await view.prepareFleetHangar(true);
  await view.missionBay.prepareParts(renderer,edition.weaponPreviews(),!!session,edition.hangarFrame());
}
async function xrDock(open){
  if(!session){open();return;}
  if(busy||gate.active)return;
  busy=true;
  try{
    await gate.close();await shutterSlot();
    open();await prepareDock();
    await gate.settle(session.frameRate);gate.reveal().catch(()=>{});
  }catch(error){gate.abort(error);if(mode!=='dock')open();}
  finally{busy=false;}
}
// Battle -> result: the battle fades out, the result bay is painted behind the shutter, then fades in.
async function resultTransition(){
  if(endingTransition)return;
  endingTransition=true;
  try{
    await gate.close();await shutterSlot();
    if(game&&game.status!=='active')result();
    await view?.resultPainting;
    await gate.settle(session?.frameRate);
    gate.reveal().catch(()=>{});
  }catch(error){gate.abort(error);if(game&&game.status!=='active'&&mode!=='result')result();}
  finally{endingTransition=false;}
}
function finishSortie(events){
  const run=game,won=run.status==='won',op=run.stage;
  if(report?.id===run.runId)return;
  report=sortieReport(run,profile.campaign.records[op.episode]?.best,won&&!edition&&op.episode===15?campaignEnding():null);
  edition?.report(report,run);
  if(edition&&!won){edition.flow('defeat',{runId:run.runId});edition.failure(run);}
  if(won){
    const settle=()=>{
      if(edition?edition.settle(profile,run,sound):settleAward(storage,profile,run))forgetCheckpoint(storage,op,run.runId);
      else notice('이번 정산은 이 세션에만 기록됩니다.');
      if(parked?.runId===run.runId)parked=null;
      refreshCards();
    };
    if(navigator.locks)navigator.locks.request(profileKey+'.award',settle).catch(settle);
    else settle();
  }
  const fallen=events.some(e=>e.type==='destroy'&&e.boss&&run.units.some(u=>u.id===e.id&&!['ally','neutral','delivery'].includes(u.faction)));
  if(session){
    const hold=op.arenaRank||won&&run.combatComplete?0:won?(fallen||op.episode===15?2.65:1.85):.85;
    const loss=edition&&!won&&run.actor.hp<=0?view.beginLastFlight(run,events):0;
    debriefDelay=Math.max(0,(loss||hold)-fadeOutSeconds);
    input.setActive(false);if(!edition||!won)sound.recover();by('battle').classList.add('aftermath');
    if(!debriefDelay)resultTransition();
    return;
  }
  if(op.arenaRank||won&&run.combatComplete){if(!edition||!won)sound.recover();result();return;}
  debriefDelay=won?(fallen||op.episode===15?2.65:1.85):.85;
  input.setActive(false);if(!edition||!won)sound.recover();by('battle').classList.add('aftermath');
}
// SKIP-1: leave a chapter that was lost five times running. The hangar receives the next order as after a win.
async function skipFailedChapter(){
  if(busy||mode!=='result'||!edition?.skipOffered?.(game))return;
  const op=game.stage;
  if(!edition.skipChapter(profile,game)){notice('저장 공간을 확인해 주세요.');sound.cue('back');return;}
  forgetCheckpoint(storage,op);
  if(stage.episode===op.episode)parked=null;
  sound.cue('confirm');refreshCards();
  if(session)xrDock(()=>openDock());else await home();
  notice(String(op.episode).padStart(2,'0')+'장을 건너뛰었습니다. 나중에 깨면 첫 클리어 보상을 받습니다.');
}
function adjustFailedSortie(){
  if(busy||!edition||game?.status!=='lost'||game.stage.loaner)return;
  if(stageTesting&&!edition.hangar.roam)mountHangar();
  retryAssembly=true;edition.beginRetry(game);hide();input.setActive(false);
  by('home').dataset.retry='true';deckQuick=true;deckTravel=false;deckStation=deckProximity=null;
  mode=session?'dock':'hangar';layout();drawHangar(true);
  edition.flow('failure_assembly',{stage:'failure',lock:'L0',checkpoint:game.checkpointId});
}
function leaveRetryAssembly(apply){
  if(!retryAssembly||busy)return;
  const record=game.checkpointId?checkpointRecord(game):null;
  retryAssembly=false;delete by('home').dataset.retry;
  const build=edition.endRetry(apply);
  if(!apply){if(!session)host.append(renderer.domElement);result();return;}
  edition.flow('failure_resume',{stage:'failure',lock:'L2',checkpoint:record?.anchor.id,build:build.assembly});
  mode='result';start(false,record,'sortie',false,build);
}
function finishResultAnimation(){
  if(mode!=='result'||!resultAnimation||resultAnimation.frame?.final)return false;
  edition.flow('results_skip',{stage:'result',skipped:true,skip:'S1'});
  updateResultAnimation(performance.now(),true);return true;
}
function updateResultAnimation(stamp,complete=false){
  if(mode!=='result'||!resultAnimation||resultAnimation.frame?.final)return;
  const animation=resultAnimation,seconds=complete?5.4:Math.max(0,(stamp-animation.start)/1000);
  const tick=Math.floor(seconds*24);
  if(!complete&&tick===animation.tick)return;
  animation.tick=tick;const previous=animation.frame;
  const current=animation.frame=settlementFrame(report.settlement,seconds);
  if(previous&&(!previous.grade&&current.grade||previous.banners.length<current.banners.length))sound.cue('confirm');
  if(current.final)edition.flow('results_complete',{stage:'result',durationMs:stamp-animation.start,skipped:complete});
  if(session){bayCard=null;return;}
  const roll=panel.querySelectorAll('.report-roll .result-row b');
  current.payout.forEach((row,i)=>{if(roll[i]&&roll[i].textContent!==row.value)roll[i].textContent=row.value;});
  const grade=panel.querySelector('.report-stamp');
  if(grade){grade.dataset.visible=String(Boolean(current.grade));grade.style.setProperty('--stamp',String(current.stamp));}
  panel.querySelectorAll('.report-banners > div').forEach((banner,i)=>{banner.dataset.visible=String(i<current.banners.length);});
  if(current.final)panel.dataset.settlement='final';
}
panel.addEventListener('click',e=>{if(finishResultAnimation()){e.preventDefault();e.stopImmediatePropagation();}},true);
window.addEventListener('keydown',e=>{
  if(['Enter','Space','Escape'].includes(e.code)&&finishResultAnimation()){e.preventDefault();e.stopImmediatePropagation();}
},true);
function result(){
  if(!game||game.status==='active')return;
  const entering=mode!=='result',op=game.stage,won=game.status==='won';
  report??=sortieReport(game,profile.campaign.records[op.episode]?.best,won&&!edition&&op.episode===15?campaignEnding():null);
  mode='result';debriefDelay=0;by('battle').classList.remove('aftermath');input.setActive(false);
  if(edition&&view)updateBattleHint(performance.now()/1000);
  if(entering){
    reportDetail=false;sound.cue(won?'won':'lost');
    // MUSIC-2: the debrief plays its own calm lo-fi track (win or loss) instead of a muffled battle score.
    if(edition){sound.mech?.silence(true);sound.score.shade(1,22000,.45);sound.music('result');}
    resultAnimation=report.settlement?.reveal?{start:performance.now(),tick:-1,frame:null}:null;
  }
  layout();bayCard=null;
  if(session){
    xrScreen='result';
    if(entering&&view){
      updateResultAnimation(performance.now());
      const card=bayModel();
      if(edition)Object.assign(card,{interactionDevice:'xr',interactionTime:performance.now()/1000,interactionReduced:hintMotion.matches});
      view.paintResultBay(card);
      edition?.flow('result_ready',{stage:won?'result':'failure',lock:'L0',won,runId:game.runId});
    }
    return;
  }
  if(entering&&view)view.draw(game,0,0,false);
  const retry=!won&&game.checkpointId,next=won&&!op.arenaRank&&stageList[op.episode];
  const actions='<div class="panel-actions">'+(next?'<button class="primary" id="debrief-next">다음 작전 준비 · '+String(next.episode).padStart(2,'0')+' '+icon('arrow')+'</button>':'')+
    (retry?'<button id="debrief-checkpoint" class="primary">체크포인트에서 재시작 '+icon('arrow')+'</button>':'')+
    (!won&&edition&&!game.stage.loaner?'<button id="debrief-adjust" class="sub-button">기체 조정 후 재개</button>':'')+
    (edition?.skipOffered?.(game)?'<button id="debrief-skip" class="sub-button">이 장 건너뛰기</button>':'')+
    '<button class="'+(!won&&!retry?'primary':'sub-button')+'" id="debrief-retry">'+(won?'재출격':'처음부터')+'</button><button id="debrief-home" class="'+(won&&!next?'primary':'sub-button')+'">'+(stageTesting?'테스트 목록':!won&&title&&!edition.hangarUnlocked()&&edition.saveToken()===null?'타이틀로':'격납고 복귀')+'</button></div>';
  show('result',String(op.episode).padStart(2,'0')+'　/　'+(won?'MISSION COMPLETE':'SIGNAL LOST'),report.title,
    reportMarkup(report)+(retry?'<p>'+checkpointName(retry)+'</p>':'')+actions,false);
  if(next)by('debrief-next').onclick=async()=>{
    await home();
    if(edition&&!stageTesting){
      edition.hangar.submit({action:'operations'},hangarEnv);
      edition.hangar.submit({action:'orders/'+next.episode},hangarEnv);
      return;
    }
    selectOperation(next.episode-1);
    if(mode==='dock')xrPage('brief','open');else if(stageTesting)briefing();
  };
  by('debrief-retry').onclick=()=>start();by('debrief-home').onclick=home;
  if(by('debrief-adjust'))by('debrief-adjust').onclick=adjustFailedSortie;
  if(by('debrief-skip'))by('debrief-skip').onclick=skipFailedChapter;
  if(retry){by('debrief-checkpoint').onclick=()=>start(false,checkpointRecord(game));by('debrief-checkpoint').focus({preventScroll:true});}
  if(resultAnimation){
    panel.dataset.settlement='rolling';updateResultAnimation(performance.now(),hintMotion.matches);
  }else delete panel.dataset.settlement;
  if(entering)edition?.flow('result_ready',{stage:won?'result':'failure',lock:'L0',won,runId:game.runId});
}
function orientation(){
  if(!mobileScreen||session||!rotatePanel)return;
  if(rotateNeeded()){
    if(mode==='battle')pause();
    if(mode==='intro'&&title&&!title.paused)title.pause();
    input.clear();
    if(!rotatePanel.open)rotatePanel.showModal();
  }else if(rotatePanel.open){
    rotatePanel.close();
    input.clear();prevTime=accum=0;
    view?.resize();syncSightLayout();
  }
}
portrait.addEventListener('change',orientation);
window.addEventListener('resize',orientation);
function saveFieldState(){
  pendingPropSave=false;
  if(!game?.checkpointId||game.status==='won')return;
  lastPropSave=game.time;parked=checkpointRecord(game);
  if(edition&&parked)parked.savedAt=Date.now();
  if(!storeCheckpoint(storage,game,parked)&&!checkpointWriteFailed){checkpointWriteFailed=true;notice('체크포인트가 이 세션에만 저장됩니다.');}
}
window.addEventListener('pagehide',()=>{if(pendingPropSave)saveFieldState();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&pendingPropSave)saveFieldState();
  sound.score.visibility(document.hidden&&!session);
  if(mode==='intro'&&!session){
    title.prev=null;game.openingPaused=document.hidden||title.paused;edition.resetRadioClock();
    if(document.hidden){title.release();title.stopHum(.15);sound.radio?.pause('story');}
    else if(!title.paused){
      sound.resumeStory();if(title.age>=.3&&title.age<12.03&&title.skipAt==null)title.startHum();
    }
  }
});
function consume(events){
  if(edition)threatFeedback.update(game,events,profile.warningLevel,(kind,vector,bearing)=>{
    sound.warning(kind,vector);
    if(profile.haptics&&(kind!=='hit'||!game?.actionFeedback))strikeFeedback.warn(kind,bearing,session,performance.now());
  });
  if(!events.length)return;view.events(events);
  if(profile.haptics)strikeFeedback.play(edition&&session&&!game?.actionFeedback?events.filter(e=>e.type!=='hurt'):events,input,session,navigator,performance.now());
  if(game.checkpointId){
    if(events.some(e=>e.type==='propHit'))pendingPropSave=true;
    if(events.some(e=>['checkpoint','service','resupply','zone','destroy','propBreak','assaultArmor'].includes(e.type)))saveFieldState();
  }
  for(const e of events){
    if(e.type==='station'){
      sound.cue('fieldReady');
      if(session&&profile.haptics)hangarEnv.pulse(Array.from(session.inputSources).find(s=>s.handedness===(e.hand==='right'?'right':'left')),true);
    }
    if(!(edition&&session&&e.type==='destroy'&&e.id==='player')&&(e.type!=='propBreak'||Math.hypot(e.pos.x-game.actor.x,e.pos.y-game.actor.y,e.pos.z-game.actor.z)<150))sound.event(e,game);
    if(e.type==='zone'&&e.reward&&e.name){
      fieldMessage=e.name+(/\d[\d,]*\s*C/i.test(e.name)?'':' · +'+num(e.reward)+' C');
      fieldMessageUntil=game.time+4;sound.cue('confirm');
    }
    if(['checkpoint','checkpointResume','service'].includes(e.type)){
      fieldMessage=e.type==='service'?'보급 완료 · AP +'+num(e.healed)+' · 탄약 +'+num(e.amounts.reduce((sum,n)=>sum+n,0))+(e.kits?' · 리페어 +'+e.kits:''):
        e.name+' · '+(e.type==='checkpoint'?'체크포인트 확보':'작전 재개');
      fieldMessageUntil=game.time+3.4;sound.cue(e.type==='service'?'upgrade':'confirm');
    }
    if(e.type==='bounty'){
      if(game.time-bountyStamp>.35)bountyAmount=0;
      bountyAmount+=e.amount;bountyStamp=game.time;
    }
    if(e.type==='hurt'&&!edition){hitUntil=game.time+.22;by('damage-flash').classList.add('on');}
    if(e.type==='end')finishSortie(events);
  }
}
function refreshComms(){
  const enemy=game.comms.enemy.current;
  if(enemy!==shownEnemy){shownEnemy=enemy;by('enemy-comms').textContent=enemy?enemy.speaker+' · '+enemy.text:'';}
  $('.glass-space.enemy').hidden=!enemy;
  const message=game.comms.current;
  $('.glass-space.ally').hidden=!message;
  if(shownCall===message)return;
  shownCall=message;briefRadio.hidden=!message;
  if(!message)return;
  const portrait=briefRadio.querySelector('img');
  portrait.hidden=!message.image;
  if(message.image)portrait.src=message.image;else portrait.removeAttribute('src');
  briefRadio.querySelector('b').textContent=message.speaker;
  briefRadio.querySelector('p').textContent=message.text;briefRadio.style.setProperty('--call-color',message.color);
  
}
const markers=new Map(),radar=by('radar');
for(const {kind,slot,rect:[x,y,w,h]} of glassFootprints){
  const item=document.createElement('i');item.className='glass-space '+kind;if(slot!==undefined)item.dataset.slot=String(slot);
  Object.assign(item.style,{left:x/8+'%',top:y/5+'%',width:w/8+'%',height:h/5+'%'});
  item.hidden=kind==='ally'||kind==='enemy'||kind==='threats';by('visor-layout').append(item);
}
// HUD-TOP: glass boxes (logical units) to page rectangles for the flat course marker.
function courseAvoid(run){
  const glass=view.glass,L=glass.layout,canvas=hud.querySelector('#sight-glass');
  const r=canvas?.getBoundingClientRect();
  const reserved=r?.width?(glass.reserved??[]).map(([x,y,w,h])=>({left:r.left+(x-L.x)/L.width*r.width,top:r.top+(y-L.y)/L.height*r.height,
    right:r.left+(x+w-L.x)/L.width*r.width,bottom:r.top+(y+h-L.y)/L.height*r.height})):[];
  reserved.columnCount=glass.column?1:0;
  const card=by('raven-tutorial-popup');
  if(card&&!card.hidden&&card.getClientRects().length)reserved.push(card.getBoundingClientRect());
  return {reserved,hideId:run.target?.id??null};
}
const flightHealth=document.createElement('i');
flightHealth.hidden=true;flightHealth.className='glass-space health';
by('visor-layout').append(flightHealth);
const courseOverlay=new CourseOverlay(by('course'),[...document.querySelectorAll('.glass-space,#vr-switch,#pause-btn,.touch-wing,.touch-flight')]);
const weaponSpaces=by('visor-layout').querySelectorAll('.glass-space.weapon');
let glassLayoutKey='';
function syncSightLayout(){
  if(!view||mode!=='battle')return;
  const touch=screen.classList.contains('touch-play');
  const visor=by('visor-layout'),bounds=visor.getBoundingClientRect(),padding=getComputedStyle(by('marks'));
  const insets=Object.fromEntries(['left','right','top','bottom'].map(side=>[side,parseFloat(padding.getPropertyValue('padding-'+side))||0]));
  const key=[touch,by('touch').hidden,bounds.width,bounds.height,devicePixelRatio,!!session,game?.frame.sensor,!!game?.frame.ravenFlight,...Object.values(insets)].join('/');
  // In an immersive session the DOM HUD is display:none. Its stereo field has its own dimensions.
  if(glassLayoutKey===key||(!session&&(!bounds.width||!bounds.height)))return;
  glassLayoutKey=key;
  const controls=touch?[...document.querySelectorAll(matchMedia('(max-width:740px),(max-height:345px)').matches?'#touch .touch-wing':'#touch .touch-wing,#touch .touch-flight')].map(el=>el.getBoundingClientRect()).filter(r=>r.width):[];
  const layout=session?cockpitLayout:visorLayout(bounds,{touch,controls,insets,radioRadar:true,desktop:!!game?.frame.ravenFlight});
  flightHealth.hidden=!layout.deck;
  if(view.glass.layout!==layout)view.glass.setLayout(layout);
  if(game)by('battle').style.setProperty('--sensor-color','#'+game.frame.sensor.toString(16).padStart(6,'0'));
  hud.style.setProperty('--contact-size',glyphSize*layout.sightScale*layout.scale+'px');
  for(const {kind,slot,rect:[x,y,w,h]} of layout.footprints){
    const item=kind==='weapon'?weaponSpaces[slot]:visor.querySelector('.glass-space.'+kind);
    Object.assign(item.style,{left:(x-layout.x)/layout.width*100+'%',top:(y-layout.y)/layout.height*100+'%',width:w/layout.width*100+'%',height:h/layout.height*100+'%'});
  }
  const edge=rect=>(rect[1]+rect[3]-layout.y)*layout.scale+6;
  hud.style.setProperty('--ally-foot',edge(layout.radios.ally)+'px');
  courseOverlay.dirty=true;
}
window.addEventListener('resize',syncSightLayout);
window.visualViewport?.addEventListener('resize',syncSightLayout);
window.screen.orientation?.addEventListener('change',()=>requestAnimationFrame(syncSightLayout));
function dot(key,mark,height,type,txt){
  let el=markers.get(key);
  if(!el){el=document.createElement('span');el.className='blip '+type;by('marks').append(el);markers.set(key,el);}
  if(el.textContent!==txt)el.textContent=txt;
  if(!mark){el.hidden=true;return;}
  const p=view.project(mark,height);el.hidden=!p.visible;if(p.visible){el.style.left=p.x+'%';el.style.top=p.y+'%';}
}
function bar(el,ratio){el.style.transform='scaleX('+clamp(ratio,0,1)+')';}
function warnText(){
  return bossWarning(game);
}
function routeOrder(run){
  if(run.combatComplete)return '작전 완료';
  const order=run.stage.mission?.order?.(run);if(order)return order;
  const script=campaignObjective(run);if(script)return script;
  if(run.task){
    const task=run.task,verb=task.kind==='scan'?'조사':'회수';
    if(run.taskElapsed>0)return task.name+' '+verb+' 중 · '+Math.min(99,Math.floor(run.taskElapsed/task.seconds*100))+'%';
    const altitude=Math.abs(run.actor.y-task.height)>task.vertical?' · 고도 '+Math.round(displayMeters(task.height))+' m':' · '+Math.round(displayMeters(task.radius))+' m 이내';
    return task.name+' '+verb+altitude;
  }
  if(run.waypoint)return run.waypoint.name+' 진입';
  const wave=run.sector;
  if(!wave)return stage.objectives[0];
  const units=run.units.filter(u=>u.waveId===wave.id||u.supportWave===wave.id);
  const dual=units.some(u=>u.supportWave===wave.id);
  return (dual?'건선거 보스 격파':wave.objective)+'  '+units.filter(u=>u.hp<=0).length+'/'+units.length;
}
function relicSignal(run){
  if(edition)return run.stage.signal?.(run)??'폐선 송신기 · 선택 회수';
  if(run.story)return campaignObjective(run)||'';
  return run.units.some(u=>u.spec.fieldBoss&&u.hp>0)?'유물 · 호위대장 추적 위험':'유물 · 300 C';
}
function bountyText(){
  if(game.combatComplete)return '';
  if(game?.arrival)return '출격 접근 중 · 주 무장 입력으로 건너뛰기';
  const script=campaignObjective(game);if(script)return script;
  const port=game.nearService&&stage.services.find(s=>s.id===game.nearService);
  if(port&&game.serviceElapsed>0)return '보급 연결 · '+Math.min(99,Math.floor(game.serviceElapsed/port.seconds*100))+'%';
  if(game.time<fieldMessageUntil)return fieldMessage;
  if(port?.checkpoint)return '';
  if(port)return '보급 대기 · 기체 정비 완료';
  // FLOW-FIX B: a contract sortie shows the credited amount on the glass (run.credit); the raw sum stays for Gulf.
  if(game.credit!==undefined)return '';
  return game.time-bountyStamp<1.8?'격파 +'+num(bountyAmount)+' C':'';
}
function creditText(run){
  const feed=run?.credit,t=run?.time;
  const pop=feed?.bonusPop?.until>t?feed.bonusPop:feed?.pop?.until>t?feed.pop:null;
  if(!pop)return '';
  return '+'+num(pop.amount)+' CR'+(pop.name?' · '+pop.name:pop.capped?' · 격파 수당 상한':'');
}
const targetOverlay=by('target');
function projectTarget(run){
  const state=sightState(run),t=run.target;
  const changed=targetOverlay.dataset.lock!==state;
  if(changed)targetOverlay.dataset.lock=state;
  const contact=onTarget(state)?t.id:'';
  if(changed||targetOverlay.dataset.contact!==contact){
    targetOverlay.dataset.contact=contact;targetOverlay.setAttribute('aria-label',contact?t.spec.name+' · '+sightModes[state]:sightModes[state]);
  }
  targetOverlay.classList.toggle('hard',state==='locked');
  const p=run.cinematic?null:view.flatContact;
  targetOverlay.hidden=!p?.visible;
  if(!p?.visible)return;
  const glyph=contactGlyph(state);
  if(!targetOverlay.contains(glyph)){targetOverlay.querySelector('.contact-glyph')?.remove();targetOverlay.prepend(glyph);}
  targetOverlay.style.left=p.x+'%';targetOverlay.style.top=p.y+'%';
}
function refreshHud(){
  const run=game,a=run.actor,t=run.target;by('objective').textContent=routeOrder(run);
  if(document.body.classList.contains('touch-play')){
    $('#touch [data-act="lock"]').setAttribute('aria-pressed',String(run.hard));
    if(!input.thumbs)$('#touch [data-act="boost"]').setAttribute('aria-pressed',String(a.glide));
    $('#touch [data-act="ab"]').setAttribute('aria-pressed',String(!!a.ab||a.abPhase==='charge'));
    $('#touch [data-act="cycle"]').hidden=!run.hard;
    const lift=$('#touch [data-act="fly"]'),hover=run.frame.tetrapod&&!a.grounded&&!a.ab&&!a.enDepleted;
    const cue=hover?(a.hovering?'해제':'호버'):'상승';
    if(lift.firstElementChild&&lift.firstElementChild.textContent!==cue){
      lift.firstElementChild.textContent=cue;
      lift.setAttribute('aria-label',hover?cue+' · 길게 눌러 상승':'점프 또는 누르고 비행');
    }
    lift.setAttribute('aria-pressed',String(!!a.hovering));
  }
  by('ap').textContent=num(a.hp);by('en').textContent=Math.round(a.en)+' / '+Math.round(a.maxEn);
  const armor=by('ap').parentElement;armor.setAttribute('aria-valuemax',a.maxHp);armor.setAttribute('aria-valuenow',Math.ceil(a.hp));
  bar(by('ap-bar'),a.hp/a.maxHp);bar(by('en-bar'),a.en/a.maxEn);
  const meter=by('en').parentElement,energy=Math.round(a.en);
  meter.classList.toggle('depleted',a.enDepleted);
  meter.setAttribute('aria-valuemax',Math.round(a.maxEn));meter.setAttribute('aria-valuenow',energy);
  meter.setAttribute('aria-valuetext',a.enDepleted?'EN 재시동 중':energy+' EN');
  const bonus=bountyText()||creditText(run),flash=by('bounty-flash');
  flash.hidden=!bonus;if(flash.textContent!==bonus)flash.textContent=bonus;
  const ownImpact=a.stagger>0?a.stability:Math.floor(a.impact),acs=$('.condition .acs');
  bar(by('self-impact'),staggerRatio(a));acs.classList.toggle('overload',a.stagger>0);
  acs.setAttribute('aria-valuemax',a.stability);acs.setAttribute('aria-valuenow',ownImpact);
  by('acs-value').textContent=a.stagger>0?'과부하':ownImpact+' / '+a.stability;
  by('repair').textContent=run.frame.repairKits===0?'리페어 불가':'리페어 '+a.repair;by('copilot-status').textContent=run.partner.name+' · '+(run.assistReady>run.time?'EN 보조 '+Math.ceil(run.assistReady-run.time)+'초':'EN 보조 준비');
  updateBossHud(by('boss-hud'),by('boss-row'),run);
  if(run.arenaCountdown)by('boss-hud').hidden=true;
  by('mode').textContent=sightModes[sightState(run)];
  const {speed,altitude,heading}=flightTelemetry(run);
  const telemeter=by('flight-telemetry'),reading='속도 '+speed+' km/h · 고도 '+altitude+' m · 방위 '+String(heading).padStart(3,'0')+'°';
  if(telemeter.textContent!==reading)telemeter.textContent=reading;
  by('motion').textContent=a.enDepleted?'EN 재시동':a.qb>0?'QUICK BOOST':a.abPhase==='charge'?'AB 충전 '+Math.round(a.abCharge*100)+'%':a.ab?'AB 출력 '+Math.round(a.abOutput*100)+'%':a.abCooldown>0?'AB 재점화 '+a.abCooldown.toFixed(1)+'초':a.poweredClimb?'상승 추진':a.hovering?'HOVER':!a.grounded?'AIR':a.glide?'BOOST':'WALK';
  const warning=warnText();if(warning!==lastWarning){by('warning').textContent=warning;lastWarning=warning;}
  $('.glass-space.threats').hidden=by('boss-hud').hidden&&!warning;
  refreshComms();if(run.combatComplete||run.time>hitUntil)by('damage-flash').classList.remove('on');
  const checklist=missionChecklist(run),summary=checklist.map(row=>(row.state==='done'?'완료':row.state==='active'?'진행':'대기')+' '+row.label+(row.state==='active'&&row.total>1?' '+row.current+'/'+row.total:'')).join(' · ');
  if(by('operation-progress').textContent!==summary)by('operation-progress').textContent=summary;
  const prompt=Object.entries(view.glass.shortcuts).map(([id,key])=>key+' '+({repair:run.frame.repairKits===0?terms.repair+' 불가':terms.repair,ab:terms.ab,qb:terms.qb,fly:terms.rise})[id]).join(' · ');
  if(by('tip').textContent!==prompt)by('tip').textContent=prompt;
  [...by('arsenal').children].forEach((m,i)=>{
    const w=run.frame.weapons[i],state=run.mounts[i],display=mountReadout(w,state,run);
    bar(m.querySelector('i'),display.ready);m.querySelector('kbd').textContent=view.weaponKeys[i];
    m.dataset.mode=state.mode;m.querySelector('small').textContent=slots[i]+' · '+display.detail;
    const touch=by('touch').querySelector('[data-act="w'+i+'"]');
    touch.style.setProperty('--ready',Math.round(display.ready*100)+'%');touch.style.setProperty('--heat',Math.round(state.heat*100)+'%');
    touch.hidden=w.action==='empty'&&!(i<2&&run.emptyHands);
    const fists=i<2&&run.emptyHands;
    touch.dataset.mode=state.mode;
    const counter=touch.querySelector('small');
    const readout=fists?'주먹':state.mode==='empty'?'소진':state.mode==='reload'?'재장전':state.mode==='vent'?'과열':display.ammo;
    if(counter.textContent!==readout){
      counter.toggleAttribute('data-wide',readout.length>6);
      const slash=readout.indexOf('/');
      if(slash<0)counter.textContent=readout;
      else{
        const current=document.createElement('b');current.textContent=readout.slice(0,slash);
        counter.replaceChildren(current,readout.slice(slash));
      }
    }
    const automatic=!!(input.thumbs?.auto&&input.device!=='pad'&&!session&&run.canAutoFire?.(i));
    touch.toggleAttribute('data-auto',automatic);
    touch.setAttribute('aria-label',slots[i]+' '+w.name+' '+display.detail+(automatic?' · 자동 발사 켜짐':''));
  });
  const contact=view.courseContact||missionContact(run);
  const radarLabel='레이더 반경 '+rangeLabel(displayMeters(radarRange(a,contact)))+(contact?' · '+contact.name+' '+rangeLabel(displayMeters(contact.distance)):'');
  if(radar.getAttribute('aria-label')!==radarLabel)radar.setAttribute('aria-label',radarLabel);
  if(t&&!targetOverlay.hidden){
      const el=targetOverlay;
      el.classList.toggle('course-target',t.id===contact?.id);
      el.querySelector('span').textContent=t.id===contact?.id?'':Math.round(displayMeters(run.targetDistance))+' m';
      const meter=el.querySelector('.target-acs'),ratio=staggerRatio(t);bar(meter.firstElementChild,ratio);
      meter.setAttribute('aria-valuenow',Math.round(100*ratio));meter.classList.toggle('overload',t.stagger>0);
      const tactic=targetTactic(t,a);
      el.querySelector('small').textContent=(t.id===contact?.id?'':t.spec.name+' · ')+Math.ceil(t.hp/t.maxHp*100)+'%'+(tactic?' · '+tactic:'');
  }
  for(const e of run.units){
    const courier=e.type==='courier';
    dot(e.id,e.hp>0&&!e.departed&&e!==t&&e.id!==contact?.id?e:null,e.center+e.radius+.7,courier?'courier':'',courier?'운반기':e.faction==='delivery'?'배송기':e.faction==='ally'?'◇':'⌄');
  }
  for(const z of stage.zones)dot(z.id,run.zones.has(z.id)||z.after&&!run.waves.has(z.after)||!receivesSignal(a,z)?null:{...z,y:0},6,'relic','◇ '+(stage.episode===1&&!edition?relicSignal(run):z.name));
  courseOverlay.draw(contact,contact&&view.courseBearing(contact.anchor),courseAvoid(run));
}
function xrRows(){
  const a=game.actor;
  if(xrScreen==='tutorial-modal'&&activeTutorialModal)return activeTutorialModal.xrRows;
  if(xrScreen==='diagnostics')return diagnosticRows(diagnosticState());
  if(xrScreen==='settings')return [
    ...cockpitOptionRows(xrScreen,xrSettingRow,{...profile,glide:a.glide},view?.frameReadout?.(),undefined,false,xrFlightSettings),
    input.xrInput.buttonReadout()];
  if(xrScreen==='help'&&edition?.controlsGuide){const rows=['조작 안내'];rows.guide=xrGuide('cockpit');return rows;}
  if(xrScreen==='pause'||xrScreen==='help')return cockpitOptionRows(xrScreen,xrPauseRow,profile,'',flightPauseChoices(),Boolean(edition),undefined,game.frame.repairKits!==0);
  return [(game.hard?'HARD':'SOFT')+' LOCK  /  '+(game.target?game.target.spec.name+' '+Math.round(displayMeters(game.targetDistance))+' m':a.ab?'어설트 부스트':'표적 탐색'),
    'AP '+num(a.hp)+'    EN '+Math.round(a.en)+'    리페어 '+a.repair+'    '+game.partner.name,
    game.bosses.length?game.bosses.map(bossReadout).join('  /  '):routeOrder(game),
    warnText()||(game.zones.has('relic')?'유물 회수 완료':relicSignal(game)),
    game.time<10?'메뉴 · 왼손 ≡ 또는 L3+R3':'우수 / 좌수 트리거    우견 / 좌견 그립',bountyText()];
}
// Headset guide pages: 왼손 · 오른손 · 록온 (+ 격납고 on the hangar card), sized from the surface geometry.
let lastGuide=null;
function xrGuide(surfaceName){
  const g=edition.controlsGuide,surface=g.surfaces[surfaceName],tracking=profile.xrHardTracking;
  const model=g.headset(guideTab??'left',{hangar:surfaceName==='board',xrHardTracking:tracking});
  const key=JSON.stringify([surfaceName,model.page,tracking]);
  if(lastGuide?.key===key)return lastGuide;
  const pxPerRad=g.pxPerRad(surface);
  const entry={key,model,surface:surfaceName,layout:null,
    paint:(c,x,y,width,height,hit)=>entry.layout=g.paint(c,model,{x,y,width,height,pxPerRad,hint:surface.hint,hit})};
  return lastGuide=entry;
}
function turnGuide(keys,surfaceName){
  const step=keys.includes('left')||keys.includes('prev')?-1:keys.includes('right')||keys.includes('next')?1:0;
  if(!step||!edition?.controlsGuide)return false;
  const model=edition.controlsGuide.headset(guideTab??'left',{hangar:surfaceName==='board'});
  guideTab=edition.controlsGuide.cycle(model,step);bayCard=null;sound.cue('step',step);return true;
}
function xrPage(name,cue){
  if(xrScreen!==name)walking.clear();
  if(xrScreen!==name&&(name==='help'||name==='hangar-help'))guideTab=null;
  xrScreen=name;bayCard=null;
  if(name==='settings')xrSettingRow=0;
  if(name==='menu')bayMenuRow=0;
  if(name==='fleet')fleetRow=Math.max(0,frameOrder.indexOf(inspected??profile.frame));
  if(name==='diagnostics'){diagnosticRow=0;healthSnapshot=captureHealth();}
  if(cue)sound.cue(cue);
}
function openDock(index){
  const returning=mode==='result'||mode==='returning';
  if(Number.isInteger(index))selectOperation(index);
  mode='dock';input.setActive(false);accum=prevTime=0;bayDeparture=null;inspected=null;
  deckQuick=true;deckTravel=false;deckStation=deckProximity=null;
  resetHangar(returning);
  hide();xrPage('dock','dock');layout();edition?.returned(sound,notice,()=>{bayCard=null;});
}
function openOperations(){
  xrStageRow=stage.episode-1;briefDetail=false;xrPage('operations','open');
}
function openStation(station){
  if(xrScreen!=='dock'||!station)return;
  if(!station.side){openOperations();return;}
  inspected=station.id;serviceRow=0;serviceNotice='';xrPage('service','open');
}
function pointBayRow(row){
  if(row<0)return;
  if(xrScreen==='operations')xrStageRow=Math.min(stageList.length-1,Math.floor(xrStageRow/operationPageSize)*operationPageSize+row);
  else if(xrScreen==='service')serviceRow=Math.min(serviceActions.length-1,row);
  else if(xrScreen==='menu')bayMenuRow=Math.min(dockMenu(game?.status==='active',!session).length-1,row);
  else if(xrScreen==='settings')xrSettingRow=Math.min(cockpitSettings.length-1,row);
  else if(xrScreen==='diagnostics')diagnosticRow=Math.floor(diagnosticRow/diagnosticPageSize)*diagnosticPageSize+row;
  bayCard=null;
}
function activateBay(action){
  if(!action||busy||bayDeparture||!(mode==='dock'||mode==='result'))return;
  if(mode==='result'&&finishResultAnimation())return;
  if(deckSave&&xrScreen==='campaign-save'){deckSaveInput(action,view.missionBay?.pointers.actionSource);return;}
  if(action==='adjust-failure'&&mode==='result'){adjustFailedSortie();return;}
  if(action==='skip-chapter'&&mode==='result'){skipFailedChapter();return;}
  if(edition&&mode==='dock'){
    if(session&&activateDeck(action))return;
    if(inHangarMenus()){
      const pointer=view.missionBay?.pointers;
      edition.hangar.submit({action,source:pointer?.actionKind==='touch'?null:pointer?.actionSource},hangarEnv);return;
    }
    if(action==='hangar-diagnostics'){xrPage('diagnostics','open');return;}
    if(action==='hangar-help'){xrPage('hangar-help','open');return;}
    if(action.startsWith('guide/')&&xrScreen==='hangar-help'){guideTab=action.slice(6);bayCard=null;sound.cue('step');return;}
    if(action==='hangar-resume'){selectOperation(game.stage.arenaRank?game.stage:game.stage.episode-1);view.leaveMissionBay();resume();return;}
    if(action==='hangar-exit'){session?.end().catch(()=>{});return;}
  }
  if(xrScreen==='dock'){
    if(action==='fleet'||action==='menu')xrPage(action,'open');
    else if(action==='operations'){view.missionBay.visit(offices[1]);openOperations();}
    else if(action.startsWith('station:'))openStation(stations.find(s=>s.id===action.slice(8)));
    return;
  }
  const card=bayModel(),row=card.lines.findIndex(r=>r.action===action&&!r.disabled);
  if(row>=0){
    if(xrScreen==='fleet'){visitBerth(berths.find(b=>'berth:'+b.id===action));return;}
    pointBayRow(row);bayInput(['confirm']);return;
  }
  if(!card.buttons.some(b=>b.action===action))return;
  if(action==='reenter'){reenterDiagnostics();return;}
  if(action==='fleet')xrPage('fleet','open');
  else bayInput([action==='restart'?'prev':action]);
}
function spatialDeck(){
  return edition&&session&&mode==='dock'&&!deckQuick&&!['diagnostics','hangar-help','launch','campaign-save'].includes(xrScreen);
}
function selectDeckStation(id,slot){
  deckQuick=deckTravel=false;deckStation=id;bayCard=null;
  if(id==='settings'){edition.hangar.reset();xrPage('settings');return;}
  edition.hangar.enterStation(id==='socket'?'assembly':id,hangarEnv,slot);
}
function toggleDeck(){
  deckQuick=!deckQuick;deckTravel=false;deckStation=deckProximity=null;
  if(view.missionBay)view.missionBay.quickAnchor=null;
  edition.hangar.reset();xrPage('dock',deckQuick?'open':'hangarBack');
}
function activateDeck(action){
  const bay=view.missionBay,w=bay?.workshop,ptr=bay?.pointers;
  const [verb,arg]=action.split('/');
  if(!w)return false;
  if(ptr.actionKind==='touch'){
    sound.cue('confirm');
    hangarEnv.pulse(ptr.actionSource,true);
  }
  if(verb==='visit'){
    if(w.jump(arg,bay)){
      deckProximity=arg;bay.quickAnchor=null;sound.cue('step');selectDeckStation(arg);
    }
    return true;
  }
  if(verb==='station'||verb==='socket'){
    if(verb==='station'){w.remote=arg;selectDeckStation(arg);}
    else{w.mountSocket(arg,bay);selectDeckStation('socket',arg);}
    sound.cue('open');return true;
  }
  if(verb==='scroll'){
    const board=w.boards.find(b=>b.surface===ptr.hands[ptr.actionSource?.handedness]?.lockSurface);
    board?.shift(arg==='next'?1:-1);return true;
  }
  if(action==='hangar-travel'){
    deckTravel=!deckTravel;bayCard=null;sound.cue('open');return true;
  }
  if(action==='recenter'){
    recenterXR();bayCard=null;sound.cue('confirm');return true;
  }
  if(verb==='deck-option'){
    edition.toggleDeck(arg);bayCard=null;sound.cue('confirm');return true;
  }
  return false;
}
function visitBerth(berth){
  if(!berth)return;
  view.missionBay.visit(berth);xrPage('dock','step');
}
function leaveFlatDock(){
  flatFromGallery=false;walking.clear();view?.leaveMissionBay();xrScreen='';bayDeparture=null;
  if(game?.status==='active'){selectOperation(game.stage.arenaRank?stage:game.stage.episode-1);pause(true);return;}
  game=null;mode='hangar';hide();layout();refreshCards();
}
function flatBayKey(key){
  if(mode!=='dock'||busy||bayDeparture)return;
  if(key==='exit'||(key==='back'&&xrScreen==='dock')){leaveFlatDock();return;}
  if(key==='operations'){openOperations();return;}
  if(key==='detail'){bayInput([xrScreen==='checkpoint'?'prev':'settings']);return;}
  bayInput([key]);
}
function useService(){
  const action=serviceActions[serviceRow];
  if(action==='equip'){
    choose(inspected,false);serviceNotice=frames[inspected].name+' 출격 지정 완료';
  }else if(action==='specs'){xrSpecPage=0;xrPage('specs','open');return;}
  else if(action==='operations'){openOperations();return;}
  else if(buyUpgrade(profile,inspected,action)){
    persist();refreshCards();sound.cue('upgrade');serviceNotice=upgrades[action].name+' LV '+profile.levels[inspected][action]+'  ·  잔액 '+num(profile.credits)+' C';
  }else{
    serviceNotice=(profile.levels[inspected]?.[action]??0)>=upgradeCap?'이미 최대 단계입니다.':'크레딧이 부족합니다.';
    sound.cue('back');
  }
  bayCard=null;
}
function departure(record=null){
  if(bayDeparture||busy)return;
  bayDeparture={progress:0,seconds:matchMedia('(prefers-reduced-motion: reduce)').matches?.34:1.05,record};
  xrPage('launch',edition?'hangarLaunch':'confirm');
}
function bayModel(){
  const inputReadout=session&&xrScreen==='settings'?input.xrInput.buttonReadout():'';
  if(bayCard&&(bayCard.inputReadout??'')===inputReadout)return bayCard;
  if(deckSave&&xrScreen==='campaign-save'){
    const {kind,progress}=deckSave;
    return bayCard={screen:'campaign-save',title:kind==='restore'?'백업 되살리기':kind==='reset'?'캠페인 초기화':'저장',
      message:kind?(kind==='restore'?'복원하면 현재 캠페인 진행이 바뀝니다.':'지금 기록은 자동 백업 1칸으로 옮깁니다. 이전 백업은 지워집니다.'):'',
      lines:[],buttons:deckSaveRows(),progress};
  }
  bayCard=edition&&mode==='dock'&&inHangarMenus()?edition.hangar.card(hangarContext()):bayDispatch({stages:stageList,screen:xrScreen,stage,profile,frame:inspected&&['service','specs'].includes(xrScreen)?fittedFrame(inspected,profile.levels[inspected]):hangarFrame,report,
    detail:xrScreen==='result'?reportDetail:briefDetail,specPage:xrSpecPage,stageRow:xrStageRow,
    settingRow:xrSettingRow,menuRow:bayMenuRow,fleetRow,fleetPage:Math.floor(fleetRow/operationPageSize),
    adjustFailure:!!edition&&!game?.stage?.loaner,skipChapter:mode==='result'&&!!edition?.skipOffered?.(game),
    diagnosticRow,pendingDiagnostics,diagnosticKeys,activeDiagnostics:xrDiagnostics.flags,healthSnapshot,
    diagnosticReentry:xrScreen==='diagnostics'&&needsDiagnosticReentry(),resumeTrial:trialReport&&trialReport.status!=='done',
    parked,retry:game?.checkpointId,active:game?.status==='active',serviceRow,serviceNotice,flat:!session});
  if(!session&&['operations','service','specs','brief','checkpoint','settings','menu'].includes(xrScreen)){
    const k=input.device==='pad'?[padName(0,true,input.bindings),padName(1,true,input.bindings),'십자키']:coarse()?['선택','뒤로','화살표']:['Enter','Esc','방향키'];
    bayCard.footer=xrScreen==='brief'?k[0]+'  출격　·　'+k[1]+'  작전 목록':
      xrScreen==='checkpoint'?k[0]+'  기록에서 재개　·　'+k[1]+'  브리핑':
      xrScreen==='operations'?k[2]+'  작전 선택　·　'+k[0]+'  브리핑':
      xrScreen==='specs'?k[2]+'  페이지　·　'+k[1]+'  정비 단말':k[2]+'  항목 선택　·　'+k[0]+'  결정　·　'+k[1]+'  복귀';
  }
  if(edition){
    if(mode==='result'&&resultAnimation?.frame)bayCard.settlement=resultAnimation.frame;
    if(mode==='dock'){
      const {ravenProgress,ravenB,credits}=edition.hangar.card();
      Object.assign(bayCard,{hangar:true,ravenProgress,ravenB,credits,transition:edition.hangar.transition});
      if(inHangarMenus())bayCard.point=(action)=>{
        if(!edition.hangar.point(action))return false;
        Object.assign(bayCard,edition.hangar.card(hangarContext()));
        bayCard.outfit=edition.frame();
        return true;
      };
      if(xrScreen==='settings')bayCard.buttons=[{action:'back',label:'뒤로'},{action:'hangar-help',label:'조작 안내'},
        {action:'hangar-diagnostics',label:'VR 진단'},...(game?.status==='active'?[{action:'hangar-resume',label:'작전 재개'}]:[]),{action:'hangar-exit',label:'VR 종료'}];
      if(spatialDeck()&&xrScreen==='settings')bayCard.lines=bayCard.lines.filter(row=>row.action!=='setting:xrDiagnostic');
      if(session&&xrScreen==='settings')bayCard.lines.push(
        {action:'deck-option/fast',label:'격납고 이동 속도',value:edition.vrDeck.fast?'빠르게':'보통'},
        {action:'deck-option/vignette',label:'이동 중 주변 시야',value:edition.vrDeck.vignette?'어둡게':'그대로'},
        {action:'recenter',label:'정면·높이 다시 맞추기',value:''});
      if(xrScreen==='hangar-help')Object.assign(bayCard,{title:'조작 안내',kicker:'',image:'',lines:[],
        message:edition.controlsGuide?'격납고 · 왼 스틱 이동 · 오른 스틱 좌우 30° 회전 · 밀고 놓으면 지점 이동 · 가까이는 손끝으로 누르고 멀리는 트리거 · ≡ 또는 양 스틱 클릭 = 빠른 메뉴':
          '격납고 · 왼 스틱으로 이동, 오른 스틱 좌우로 30° 회전. 오른 스틱을 앞으로 밀고 지점 표식을 가리킨 뒤 놓으면 이동합니다. 가까이에서는 컨트롤러 끝으로 누르고, 멀리서는 트리거를 당기세요. 왼손 ≡ 또는 양 스틱 클릭으로 빠른 메뉴를 엽니다. 전투에서는 R3로 하드 록온을 켜고 끄며, 오른 스틱을 튕겨 표적을 옮깁니다.',
        guide:edition.controlsGuide?xrGuide('board'):null,
        buttons:[{action:'back',label:'뒤로'}]});
    }
    bayCard.outfit=edition.frame();
  }
  bayCard.inputReadout=inputReadout;
  return bayCard;
}
function bayInput(keys){
  if(!keys.length||bayDeparture||busy)return;
  if(deckSave&&xrScreen==='campaign-save'){
    for(const key of keys)deckSaveInput(key==='pause'?'back':key,input.xrInput.right?.source);
    return;
  }
  const has=k=>keys.includes(k),vertical=has('up')?-1:has('down')?1:0;
  const step=vertical||(has('prev')?-1:has('next')?1:0);
  if(edition&&mode==='dock'){
    if(session&&has('pause')&&!retryAssembly&&!['diagnostics','hangar-help'].includes(xrScreen)){toggleDeck();return;}
    if(deckTravel){if(has('back')||has('cancel')){deckTravel=false;bayCard=null;}return;}
    if(inHangarMenus()){
      const key=keys.find(k=>['up','down','left','right','prev','next','back','cancel','confirm','settings','menu','pause'].includes(k));
      if(key&&(!spatialDeck()||!['up','down','left','right'].includes(key)))edition.hangar.submit({key:key==='pause'?'menu':key==='settings'?'confirm':key,source:input.xrInput[['confirm','settings','back'].includes(key)?'right':'left']?.source},hangarEnv);
      return;
    }
    if(xrScreen==='hangar-help'){if(turnGuide(keys,'board'))return;if(has('back')||has('cancel'))xrPage('settings','hangarBack');return;}
  }
  if(mode==='result'){
    if(finishResultAnimation())return;
    if(!report.won&&has('down')&&edition){adjustFailedSortie();return;}
    if(has('settings')||has('left')||has('right')){
      reportDetail=!reportDetail;bayCard=null;sound.cue('step');return;
    }
    if(has('back')||has('cancel')||has('pause')){if(title&&!edition.hangarUnlocked()&&edition.saveToken()===null){home();return;}xrDock(()=>openDock());return;}
    if(has('confirm')&&report.won){xrDock(()=>openDock(stageList[report.episode]?report.episode:undefined));return;}
    if(has('prev')||(!report.won&&has('confirm'))){
      const saved=has('confirm')?checkpointRecord(game):null;
      if(edition)start(false,saved);else{openDock();departure(saved);}
    }
    return;
  }
  const gallery=view?.missionBay;
  if(xrScreen==='diagnostics'){
    diagnosticInput(keys,edition?'settings':'menu');return;
  }
  if(has('pause')){xrPage(xrScreen==='menu'?'dock':'menu','open');return;}
  if(xrScreen==='menu'){
    const items=dockMenu(game?.status==='active',!session);
    if(step){bayMenuRow=(bayMenuRow+step+items.length)%items.length;bayCard=null;sound.cue('step',step);return;}
    if(has('back')||has('cancel')){xrPage('dock','back');return;}
    if(has('confirm')){
      const [choice]=items[bayMenuRow];
      if(choice==='exit'){if(session)session.end().catch(()=>{});else leaveFlatDock();}
      else if(choice==='operations')openOperations();
      else if(choice==='resume'){
        selectOperation(game.stage.arenaRank?stage:game.stage.episode-1);view.leaveMissionBay();resume();
      }else xrPage(choice,'open');
    }
    return;
  }
  if(xrScreen==='settings'){
    if(has('back')||has('cancel')){xrPage(edition?'dock':'menu',edition?'hangarBack':'back');return;}
    if(edition&&has('settings'))keys=['confirm'];
    adjustXR(keys,step);return;
  }
  if(xrScreen==='fleet'){
    if(has('back')||has('cancel'))xrPage('dock','back');
    else if(has('confirm'))visitBerth(berths[fleetRow]);
    else if(vertical){fleetRow=(fleetRow+vertical+berths.length)%berths.length;bayCard=null;sound.cue('step',vertical);}
    else if(has('prev')||has('next')||has('left')||has('right')){
      const dir=has('prev')||has('left')?-1:1,pages=Math.ceil(berths.length/operationPageSize);
      fleetRow=((Math.floor(fleetRow/operationPageSize)+dir+pages)%pages)*operationPageSize;bayCard=null;sound.cue('step',dir);
    }
    return;
  }
  if(xrScreen==='operations'){
    const delta=vertical||(has('prev')||has('left')?-operationPageSize:has('next')||has('right')?operationPageSize:0);
    if(delta){xrStageRow=(xrStageRow+delta+stageList.length)%stageList.length;bayCard=null;sound.cue('step',Math.sign(delta));}
    else if(has('back')||has('cancel'))xrPage('dock','back');
    else if(has('confirm')){selectOperation(xrStageRow);xrPage('brief','open');}
    return;
  }
  if(xrScreen==='specs'){
    if(step){xrSpecPage=(xrSpecPage+step+xrSpecPages)%xrSpecPages;bayCard=null;sound.cue('step',step);}
    else if(has('back')||has('specs')||has('confirm')||has('cancel'))xrPage(inspected?'service':'dock','back');
    return;
  }
  if(xrScreen==='service'){
    if(step){serviceRow=(serviceRow+step+serviceActions.length)%serviceActions.length;serviceNotice='';bayCard=null;sound.cue('step',step);}
    else if(has('back')||has('cancel'))xrPage('dock','back');
    else if(has('confirm'))useService();
    return;
  }
  if(xrScreen==='checkpoint'){
    if(has('confirm')||has('prev'))departure(has('confirm')?parked:null);
    else if(has('back')||has('cancel'))xrPage('brief','back');
    return;
  }
  if(xrScreen==='brief'){
    if(has('confirm')){if(parked)xrPage('checkpoint','open');else departure();}
    else if(has('settings')){briefDetail=!briefDetail;bayCard=null;sound.cue('step');}
    else if(has('back')||has('cancel'))xrPage('operations','back');
    return;
  }
  if(xrScreen!=='dock')return;
  if(has('confirm'))openStation(gallery?.nearby);
  else if(has('prev')||has('next')){
    const current=gallery?.focus?.side?berths.indexOf(gallery.focus):berths.findIndex(b=>b.id===profile.frame);
    gallery?.visit(berths[(current+step+berths.length)%berths.length]);sound.cue('step',step);
  }else if(has('settings')){gallery?.visit(offices[1]);openOperations();}
  else if(has('back')||has('cancel'))xrPage('menu','open');
}
function adjustXR(keys,step){
  const options=mode==='dock'?cockpitSettings:xrFlightSettings;
  if(step){xrSettingRow=(xrSettingRow+step+options.length)%options.length;bayCard=null;sound.cue('step',step);return;}
  const direction=keys.includes('left')?-1:keys.includes('right')||keys.includes('confirm')?1:0;
  if(direction&&session&&options[xrSettingRow]?.key==='xrDiagnostic'){xrPage('diagnostics','open');return;}
  if(direction){
    const [key,value]=changeCockpitSetting({...profile,glide:game?.actor.glide},xrSettingRow,direction,options);
    if(key==='glide')game.actor.glide=value;
    else setOption(key,value);
    if(key!=='muted')sound.cue('confirm');
  }
}
function reenterDiagnostics(){
  if(!session||reentryArmed||!needsDiagnosticReentry())return;
  const current=session,destination=mode==='dock'?'dock':'sortie';reentryArmed=true;
  let timer;
  async function restart(){
    clearTimeout(timer);current.removeEventListener('select',restart);
    try{
      if(current!==session)return;
      diagnosticReentry=destination;
      let finish;
      const ended=new Promise(resolve=>{finish=resolve;});
      current.addEventListener('end',finish,{once:true});
      try{await Promise.all([current.end(),ended]);}
      catch{diagnosticReentry=null;return;}
      finally{current.removeEventListener('end',finish);}
      await start(true,null,destination,true);
    }finally{reentryArmed=false;}
  }
  // Controller buttons are polled on press. Give the runtime's select event
  // on release a chance to supply activation for the new immersive request.
  current.addEventListener('select',restart,{once:true});
  timer=setTimeout(restart,1200);
}
function diagnosticInput(keys,back){
  if(keys.some(key=>['back','cancel','pause'].includes(key))){xrPage(back,'back');return;}
  const {keys:items,pageSize}=diagnosticState();
  const pages=Math.ceil(items.length/pageSize),step=keys.includes('up')?-1:keys.includes('down')?1:0;
  const page=keys.includes('prev')||keys.includes('left')?-1:keys.includes('next')||keys.includes('right')?1:0;
  if(page)diagnosticRow=((Math.floor(diagnosticRow/pageSize)+page+pages)%pages)*pageSize;
  else if(step)diagnosticRow=(diagnosticRow+step+items.length)%items.length;
  else if(keys.includes('confirm')){
    const key=items[diagnosticRow],flags=new Set(pendingDiagnostics);
    if(key==='self'){beginTrial(trialReport&&trialReport.status!=='done');return;}
    if(key==='reenter'){reenterDiagnostics();return;}
    if(key==='clear'){clearDiagnostics();sound.cue('confirm');return;}
    if(flags.has(key))flags.delete(key);else{
      if(key==='depth')flags.delete('nodepth');
      if(key==='nodepth')flags.delete('depth');
      flags.add(key);
    }
    setOption('xrDiagnostic',[...flags].join(','));
    sound.cue('confirm');
  }else if(keys.includes('clear')){clearDiagnostics();sound.cue('confirm');}
  bayCard=null;
}
function xrMenu(keys){
  if(!keys.length)return;
  if(xrScreen==='tutorial-modal'){
    if(keys.includes('back')){if(lessonPage){lessonPage=0;sound.cue('back');}}
    else if(keys.includes('confirm')||keys.includes('settings')){
      if(!lessonPage&&activeTutorialModal?.id==='combat-basics'){lessonPage=1;sound.cue('confirm');}
      else confirmTutorialModal();
    }
    return;
  }
  if(mode==='dock'||mode==='result'){bayInput(keys);return;}
  if(mode==='pause'&&xrScreen==='diagnostics'){diagnosticInput(keys,'pause');return;}
  if(keys.includes('pause')){
    if(mode==='battle')pause();
    else if(xrScreen==='pause')resume();
    else if(mode==='pause'&&game?.status==='active')xrPage('pause','back');
    return;
  }
  const vertical=keys.includes('up')?-1:keys.includes('down')?1:0;
  if(xrScreen==='pause'){
    const choices=flightPauseChoices();
    const step=vertical||(keys.includes('prev')?-1:keys.includes('next')?1:0);
    if(step){xrPauseRow=(xrPauseRow+step+choices.length)%choices.length;sound.cue('step',step);return;}
    const choice=keys.includes('confirm')?choices[xrPauseRow][0]:keys.includes('settings')?'settings':
      keys.includes('back')?(edition?'resume':'dock'):keys.includes('cancel')?'resume':null;
    if(choice==='resume')resume();
    else if(choice==='return')returnFromPause();
    else if(choice==='exit'){sound.cue('back');session?.end().catch(()=>{});}
    else if(choice==='recenter'){recenterXR();sound.cue('confirm');}
    else if(choice==='tutorial-off'){edition.tutorialOff(game);xrPauseRow=0;sound.cue('confirm');}
    else if(choice==='dock')edition?home():openDock();
    else if(choice)xrPage(choice,'open');
  }else if(xrScreen==='settings'){
    if(keys.includes('back')||keys.includes('cancel'))xrPage('pause','back');
    else adjustXR(keys,vertical||(keys.includes('prev')?-1:keys.includes('next')?1:0));
  }else if(xrScreen==='help'){
    if(turnGuide(keys,'cockpit'))return;
    if(keys.includes('confirm')||keys.includes('back')||keys.includes('cancel'))xrPage('pause','back');
  }
}
function receiveRadio(call,previous,channel){
  if(call===previous)return previous;
  if(!call){sound.stopVoice(channel);return null;}
  sound.cue(channel==='enemy'?'intercept':'radio');
  sound.voice(call.takeId,channel,seconds=>{
    const current=channel==='enemy'?game?.comms.enemy.current:game?.comms.current;
    if(current===call&&!game.arrival&&Number.isFinite(call.until))
      call.until=Math.max(call.until,game.time+seconds+.12);
  });
  return call;
}
function primeDestination(flight){
  const preview=flight?.preview;
  if(!preview)return;
  flight.preview=null;
  try{
    if(preview.hangar){
      const card=edition.hangar.presentation(hangarContext());
      card.outfit=edition.hangarFrame();
      card.workshop={...edition.vrDeck,overlay:edition.deckStart()||card.screen==='act1',cue:()=>{}};
      view.missionBay.primeHangarFinish(renderer,card).then(preview.resolve,preview.reject);
      return;
    }
    view.draw(preview.run,0,0,false,null,!!session);
    if(session)view.warmStereoPrograms().then(preview.resolve,preview.reject);
    else preview.resolve();
  }catch(error){preview.reject(error);}
}
// XR-TRANSITION: the shutter frame. Only the dark navy and the loading card are drawn.
// The loading card (and with it the tunnel) stays for the whole shutter once shown, so the tunnel goes back to navy
// through the veil instead of vanishing when the loading screen is hidden before the reveal.
let shutterCard=null,shutterSerial=-1;
function presentShutter(){
  prevTime=accum=0;const flight=loadingFlight;
  try{
    primeDestination(flight);
    if(!renderer?.xr.isPresenting)return;
    const card=flight?loading.card:null;
    if(gate.serial!==shutterSerial){shutterSerial=gate.serial;shutterCard=null;}
    if(card)shutterCard=card;
    const shown=card??shutterCard;gate.space=!!shown;
    if(view)view.drawShutter(shown,gate.veil,gate.serial);else loadingSeat?.draw(renderer,shown,gate.veil,gate.serial);
    if(flight){
      flight.present();
      if(card&&flight.decoded&&!flight.artAt){flight.artAt=performance.now();flight.illustrated(flight.artAt);}
    }
  }catch(err){if(flight)flight.cancel(err);else console.error(err);}
}
function presentLoading(){
  prevTime=0;const flight=loadingFlight;
  if(!flight)return;
  if(session)return presentShutter();
  try{primeDestination(flight);}catch(err){flight.cancel(err);}
}
function presentStereo(stamp,xrFrame,pose){
  if(pose){
    try{return presentFrame(presentationStamp(stamp,xrFrame));}
    catch(err){
      setXrCompanion('VR 렌더 오류',String(err?.message||err));
      throw err;
    }
  }
  prevTime=accum=0;
}
function frame(stamp,xrFrame){
  if(trial&&xrFrame&&mode==='diagnosis'){
    stopHealth();return diagnosticFrame(presentationStamp(stamp,xrFrame),xrFrame);
  }
  if(!xrFrame){stopHealth();try{return presentFrame(stamp);}finally{frameSubmitted();}}
  const pose=stereoViewerPose(renderer,xrFrame);
  if(xrStep&&pose)xrEntry({ok:true});
  if(xrCompanion&&!xrCompanion.hidden){
    xrCompanionFrames++;xrCompanionTotal++;if(pose)xrCompanionPoses++;
    const vis=session?.visibilityState??'visible';
    if(!xrCompanionStamp){
      xrCompanionStamp=stamp;
      if(pose&&vis!=='hidden')setXrCompanion('VR 실행 중 · 헤드셋 화면을 확인하세요',`양안 추적 수신 중 · vis:${vis}`);
      else setXrCompanion('4/4 헤드셋 화면 전환 대기 중…',`vis:${vis} · frame:${xrCompanionTotal} · pose:${xrCompanionPoses} — Air Link 데스크톱 창을 닫거나 헤드셋을 착용해 주세요.`);
    }else if(stamp-xrCompanionStamp>=750){
      const fps=Math.round(xrCompanionFrames*1000/Math.max(1,stamp-xrCompanionStamp));
      xrCompanionStamp=stamp;xrCompanionFrames=0;
      const active=Boolean(pose)&&vis!=='hidden';
      const ctrl=input.xrInput?.controllerSummary?.(session)??'';
      setXrCompanion(active?'VR 실행 중 · 헤드셋 화면을 확인하세요':'VR 연결됨 · 헤드셋 화면 전환 대기 중',
        active?`양안 추적 정상 · ${fps} fps · ${ctrl}`:`vis:${vis} · ${fps} fps · pose:${xrCompanionPoses} · ${ctrl}`);
    }
  }
  if(edition&&mode==='dock'){
    if(!hangarProbe||hangarProbe.session!==session)hangarProbe={session,start:stamp,frames:0,missed:0,fps:'—',tracking:'계측 중'};
    if(pose)hangarProbe.frames++;else hangarProbe.missed++;
    if(stamp-hangarProbe.start>=1000){
      hangarProbe.fps=String(Math.round(hangarProbe.frames*1000/(stamp-hangarProbe.start)));
      hangarProbe.tracking=hangarProbe.missed?'추적 누락 '+hangarProbe.missed:'정상';
      hangarProbe.start=stamp;hangarProbe.frames=hangarProbe.missed=0;
      if(bayCard?.preferenceDetail?.controls)bayCard=null;
    }
  }else hangarProbe=null;
  if(!xrDiagnostics.flags.size&&!xrDiagnostics.scale){stopHealth();return presentStereo(stamp,xrFrame,pose);}
  if(!healthMeter){
    healthMeter=renderer.userDataXRHealth=observeStereoHealth(renderer);
    healthNext=healthSaveAt=stamp;
  }
  if(healthReset){healthMeter.window.reset();healthReset=false;renderer.userDataXRHealthSummary=null;}
  healthMeter.begin(stamp,session?.frameRate||72,pose);
  try{return presentStereo(stamp,xrFrame,pose);}
  finally{
    renderer.userDataXRSubmission=healthMeter.end();
    if(!healthReset&&stamp>=healthNext){
      healthNext=stamp+1000;
      const summary=renderer.userDataXRHealthSummary=captureHealth();
      if(xrScreen==='diagnostics'&&!healthSnapshot){healthSnapshot=summary;bayCard=null;}
      if(stamp>=healthSaveAt){healthSaveAt=stamp+5000;persistHealth(summary);}
    }
  }
}
function presentFrame(stamp){
  if(!session&&rotateNeeded()){
    if(!rotatePanel?.open||mode==='battle'||mode==='intro'&&!title?.paused)orientation();
    if(mode!=='loading'){prevTime=accum=0;return;}
  }
  if(!activeTutorialModal)edition?.flowFrame(mode,game,session?'xr':coarse()?'touch':'desktop',sound.score.audible||null);
  if(edition)updatePanelHints(stamp/1000);
  const blurred=session?.visibilityState==='visible-blurred';
  if(blurred||session?.visibilityState==='hidden'){
    if(mode==='battle')pause();
    prevTime=accum=0;
    if(!blurred)return;
  }
  if(resultDue){resultDue=false;if(mode==='battle'||mode==='pause')result();}
  gate.frame(stamp);
  if(gate.failure&&!gate.failure.handled){gate.failure.handled=true;loadingFlight?.cancel(gate.failure);console.error('전환 시간 초과',gate.failure);}
  if(view)view.transitionShade=session?gate.shade:0;
  surfaceHold.active=!!session&&gate.phase==='out';
  if(session&&gate.covering)return presentShutter();
  if(!blurred&&loadingFlight?.preview&&mode!=='loading')primeDestination(loadingFlight);
  if(mode==='loading')return presentLoading();
  if(mode==='title'||mode==='intro')return presentTitle(stamp,blurred);
  if(title?.active)presentTitle(stamp,blurred);
  if(mode==='result')updateResultAnimation(performance.now());
  if(deckSave)tickDeckSave();
  if(mode==='returning'&&session&&game){
    view.shadeScene(view.scene,gate.shade);view.draw(game,0,0,false);
    if(!returnCoverDrawn){returnCoverDrawn=true;edition?.flow('abandon_cover',{stage:'return',lock:'L2'});}
    return;
  }
  if(mode==='hangar'){
    if(edition&&(!stageTesting||retryAssembly)){edition.hangar.tick(hangarEnv);drawHangarPreview();}
    prevTime=0;return;
  }
  if(!game&&mode!=='dock'){prevTime=0;return;}
  const raw=prevTime?Math.max(0,(stamp-prevTime)/1000):1/60;prevTime=stamp;
  const dt=blurred||activeTutorialModal?0:Math.min(.12,raw);
  let bayMotion;
  if(session&&!blurred){
    // A boss fight also takes the immediate X scan, which reads the boss traits (ACTION-3c).
    // Holding X still interacts only where the mission or a prompt asks for it.
    const interaction=Boolean(game?.stage.mission?.scanner)||['return','supply','assaultArmor'].includes(game?.interaction?.action);
    const scanner=Boolean(game?.stage.mission?.scanner)||mode==='battle'&&Boolean(game?.bossScanReady);
    const state=input.readXR(session,stamp,scanner,interaction);
    if(mode==='dock'||mode==='result'){
      // The panel resolves a trigger against that hand's current XR pose after locomotion.
      if(state.menu.length)bayInput(state.menu.filter(key=>key!=='confirm')
        .map(key=>edition&&mode==='dock'&&key==='settings'?'confirm':key));
      bayMotion={x:state.x,forward:state.z,turn:state.aimX,tilt:state.aimY};
    }else xrMenu(state.menu);
    if(mode==='loading')return presentLoading();
  }
  if(session&&activeTutorialModal&&mode==='battle'){
    accum=0;
    return view.drawLesson(game,activeTutorialModal,lessonPage,stamp);
  }
  if(mode==='dock'||(session&&mode==='result')){
    if(edition&&mode==='dock'){
      // Return actions can arrive after the previous stereo submission.
      // Prepare the new bay before this frame starts drawing either eye.
      if(!view.missionBay?.partDisplay){
        view.prepareFleetHangar(true).catch(error=>console.error('격납고 준비 실패',error));
        view.missionBay.prepareParts(renderer,edition.weaponPreviews(),!!session,edition.hangarFrame()).catch(error=>console.error('파츠 미리보기 준비 실패',error));
      }
      edition.hangar.tick(hangarEnv);
      const nearby=view.missionBay.workshop?.nearest?.id??null;
      if(spatialDeck()&&!bayDeparture&&deckProximity!==nearby){
        deckProximity=nearby;
        if(nearby&&(deckStation!=='socket'||!view.missionBay.workshop.socketNear)){
          view.missionBay.workshop.remote=null;selectDeckStation(nearby);
        }
      }
    }
    const board=bayModel();
    if(edition&&mode==='dock'&&session)board.workshop={...edition.vrDeck,station:deckStation,
      overlay:!spatialDeck(),travel:deckTravel,travelCard,cue:name=>sound.cue(name)};
    if(edition&&['brief','result'].includes(xrScreen)){
      board.interactionDevice=session?'xr':input.device;
      board.interactionTime=stamp/1000;
      board.interactionReduced=hintMotion.matches;
    }
    if(bayDeparture){bayDeparture.progress=Math.min(1,bayDeparture.progress+dt/bayDeparture.seconds);board.departure=bayDeparture.progress;}
    view.drawMissionBay(board,dt,session?bayMotion:walking.sample(input.pad),raw);
    if(session&&!blurred){
      const pointers=view.missionBay?.pointers;
      if(edition&&mode==='dock'&&deckQuick&&!deckTravel)for(const hand of Object.values(pointers?.hands??{})){
        if(hand.hover&&hand.hover!==hand.hangarHover){hangarEnv.pulse(hand.source,false);sound.cue('move');}
        hand.hangarHover=hand.hover;
      }
      activateBay(pointers?.action);
      const workshop=view.missionBay?.workshop;
      if(workshop?.warpRequest){
        const id=workshop.warpRequest;workshop.warpRequest=null;
        if(!pointers?.action)activateBay('visit/'+id);
      }
    }
    if(!session&&!edition)walking.show(xrScreen,view.missionBay?.focus,briefDetail);
    if(bayDeparture?.progress>=1){const record=bayDeparture.record;bayDeparture=null;start(false,record);}
    return;
  }
  if(mode==='battle'){
    const modalDevice=input.guideDevice(Boolean(session),coarse());
    const modalSpec=!panel.open&&!game.arrival&&!game.cinematic&&game.status==='active'?edition?.tutorialModal?.(game,modalDevice,input.bindings,view?.displayMode?.()):null;
    if(modalSpec&&activeTutorialModal?.id!==modalSpec.id)openTutorialModal(modalSpec);
    else if(modalSpec&&activeTutorialModal&&!session){activeTutorialModal=modalSpec;paintTutorialModal(modalSpec);}
    if(!activeTutorialModal){
      if(flightSamples&&raw>0&&!document.hidden&&game.time>.4&&!game.arrival){
        flightSamples.frame(stage.episode,session?'xr':coarse()?'touch':'desktop',profile.quality,Boolean(game.actor.ab),raw*1000,session?.frameRate,session?view.stereoCalls:null);
      }
      accum=Math.min(.20,accum+dt);
      while(accum>=1/60 && game.status==='active'){
        if(session)flightPose.beforeStep(game);
        const i=input.sample(1/60,game);
        if(input.device==='touch'&&game.tutorial?.active&&!game.tutorial.collapsed&&
           (i.x||i.z||i.lookX||i.lookY||i.fly||i.fire.some(Boolean)))game.tutorial.collapsed=true;
        if(game.arrival){
          if(sampleArrival(game,1/60)||arrivalSkip||game.arrival.age>.35&&i.fire[0]){finishArrival(game);by('arrival-skip').hidden=true;by('battle').classList.remove('approach-film');arrivalSkip=false;sound.stopVoice();view.resetCamera=true;input.clear();nextHud=0;}
        }else{
          if(arrivalSkip){if(game.cinematic)i.skipCinematic=true;arrivalSkip=false;}
          game.step(i,1/60);
          if(game===openingRun&&game.time>=.4){if(!game.stage.sounding)game.radio('t02',true);openingRun=null;}
          if(!game.arrival&&!game.cinematic&&game.status==='active'){
            const triggered=edition?.tutorialModal?.(game,input.guideDevice(Boolean(session),coarse()),input.bindings,view?.displayMode?.());
            if(triggered){openTutorialModal(triggered);accum=0;break;}
          }
        }
        hardLockMode=game.hard;input.hard=game.hard&&!game.fireControl;accum-=1/60;
      }
    }else{
      accum=0;
    }
    if(session&&activeTutorialModal)return view.drawLesson(game,activeTutorialModal,lessonPage,stamp);
    if(!game.arrival){
      const skip=by('arrival-skip'),visible=Boolean(game.cinematic)&&!session;
      if(visible){
        const label=(input.device==='pad'?'['+padName(0,true,input.bindings)+'] ':'')+'연출 건너뛰기';
        if(skip.textContent!==label)skip.textContent=label;
      }
      if(skip.hidden===visible)skip.hidden=!visible;
      if(by('touch').hidden!==visible){
        by('touch').hidden=visible;input.thumbs?.clear();syncSightLayout();
      }
    }
    edition?.flowFrame(mode,game,session?'xr':coarse()?'touch':'desktop',sound.score.audible||null);
    sound.listener(game,session?view.renderer.xr.getCamera().cameras[0]?.matrixWorld.elements:null);
    consume(game.drain());
    sound.assault(game.status==='active'&&!activeTutorialModal?game.actor:null,game.frame.assaultSpeed,game.frame.speed);
    if(game.status==='active'){
      sound.updateScore(game);
      if(pendingPropSave&&game.time-lastPropSave>=.7)saveFieldState();
    }
    heardEnemy=receiveRadio(game.comms.enemy.current,heardEnemy,'enemy');
    heardCall=receiveRadio(game.comms.current,heardCall,'ally');
    if(game.arrival&&!session)refreshComms();
  }
  if(mode==='battle'||session){
    updateBattleHint(stamp/1000);
    const keys=session?xrKeys:coarse()&&input.device!=='pad'?['우수','좌수','우견','좌견']:[0,1,2,3].map(i=>bindingLabel('w'+i));
    const device=session?'xr':input.device==='pad'?'pad':coarse()?'touch':'key';
    const order=sightSlotOrder(device,input.bindings);
    if(view.glass.mountOrder!==order){
      view.glass.mountOrder=order;view.glass.dirty=true;
      order.forEach((slot,q)=>{weaponSpaces[q].dataset.slot=slot;});
    }
    view.glass.shortcuts=flightShortcuts();view.glass.notice=bountyText();
    const toast=by('toast');
    view.glass.systemNotice=session&&game.cinematic?'오른손 트리거 · 연출 건너뛰기':
      edition&&session&&toast.classList.contains('show')?toast.textContent:'';
    view.glass.padKeys=!session&&input.device==='pad'?keys:null;
    view.weaponKeys=keys;
    if(session){
      view.lastFlight?.advance(dt,view);
      view.shadeScene(view.scene,Math.max(gate.shade,view.lastFlight?.shade??0));
    }
    const chassis=session?flightPose.sample(game,mode==='battle'&&!activeTutorialModal?accum*60:null):null;
    if(session){
      if(xrScreen||view.xrHud.key!=='flight'||view.time>=view.xrHud.next)view.hudXR(xrRows(),!!xrScreen,null,xrScreen==='pause'&&!!edition);
      view.radioXR(xrScreen?null:game.comms.current);
    }
    view.draw(game,mode==='battle'&&!activeTutorialModal?dt:session&&!activeTutorialModal?dt:0,raw,!xrScreen&&!activeTutorialModal&&!debriefDelay&&!endingTransition,chassis);
    if(!session&&!debriefDelay&&mode==='battle')projectTarget(game);
    // In XR the debrief opens at the start of the next frame, so its canvases upload before either eye draws.
    if(debriefDelay>0){debriefDelay=Math.max(0,debriefDelay-dt);if(debriefDelay===0){if(session)resultTransition();else result();return;}}

    if(!session&&game.time>=nextHud){refreshHud();nextHud=game.time+.034;}
  }
}
function updateOperation(){
 $('.mission-hud .micro').textContent=missionCode+' / '+stage.area;
 if(edition)return;
 by('operation-code').textContent=missionCode+' ▾';by('operation-select').setAttribute('aria-label','작전 선택 · '+stage.title);
by('mission-title').innerHTML=stage.english.join('<br>').replace(/\.$/,'<em>.</em>');
$('.hero-copy h2').textContent=stage.title;$('.hero-copy p').innerHTML=stage.summary.join('<br>');
$('.location span').textContent=stage.place;
$('.hero-art').style.backgroundImage=stage.episode===1?'':'url("'+stage.openingArt+'")';
}
function selectOperation(index){
 const next=typeof index==='object'&&edition?index:stageList[index];if(!next||edition&&!edition.available(next.episode))return;
 if(stage!==next){
   stage=next;sceneReady=null;prepared.world=prepared.assets=0;
   missionCode='MISSION '+String(stage.episode).padStart(2,'0');briefDetail=false;
   parked=loadCheckpoint(storage,stage,profile.paidRuns);const url=new URL(location.href);url.searchParams.set('stage',stage.id);history.replaceState({},'',url);
 }
 xrStageRow=stageList.indexOf(next);updateOperation();refreshCards();
}
function operations(){
 show('operations','CAMPAIGN','작전 선택','<div class="operations">'+stageList.map((s,i)=>'<button class="operation-row" data-operation="'+i+'" aria-current="'+(s===stage?'true':'false')+'"><span>'+String(s.episode).padStart(2,'0')+'</span><b>'+s.title+'</b><small>'+(profile.campaign.completed.includes(s.episode)?'완료':s.place.split(' · ').at(-1))+'</small></button>').join('')+'</div>');
 panel.querySelectorAll('[data-operation]').forEach(b=>b.onclick=()=>{selectOperation(Number(b.dataset.operation));sound.cue('select');hide();});
}
function campaignEnding(){
 const book=profile.campaign,aff={...book.affinity};
 if(!book.completed.includes(15))aff[game.frame.id]=(aff[game.frame.id]??0)+5;
 const cast={rebellion:'grok-timeline-run',luna:'gpi-tea',stella:'gem-stroll',opus:'claude-rest',vivace:'sonnet-highfive',abyss:'deepseek-coins',elysion:'exaone-tea',throne:'qwen-paperboat'};
 const joined={rebellion:'grok-joined',vivace:'sonnet-link',elysion:'pod-consent',throne:'qwen-joined'};
 const id=Object.keys(cast).filter(k=>!joined[k]||book.flags[joined[k]]).sort((a,b)=>(aff[b]??0)-(aff[a]??0))[0];
 const close=id&&(aff[id]??0)>=30,art=close?cast[id]:'pico-farewell';
 return {art:close&&id==='rebellion'?art:'ending-'+art,title:close?partners[id].name+'와 함께하는 귀환':'열린 귀환 · 내일 또 봐'};
}
if(!edition)by('operation-select').onclick=operations;
by('arrival-skip').onclick=()=>{arrivalSkip=true;};
window.addEventListener('keydown',e=>{if(mode==='battle'&&(game?.arrival||game?.cinematic)&&!e.repeat&&['Enter','Space'].includes(e.code)){e.preventDefault();arrivalSkip=true;}});
function inHangarMenus(){return xrScreen===edition.hangar.state.screen;}
function hangarContext(){
  return {stage,spatial:spatialDeck(),radio:edition.homeLine(),checkpoint:parked?checkpointName(parked.anchor.id)+' · '+clock(parked.ledger.elapsed??parked.anchor.time):''};
}
function resetHangar(returning=false){
  if(!edition)return;
  edition.hangar.reset();
  if(mode==='hangar'&&!stageTesting)drawHangar();
}
function drawHangar(focus=false){
  edition.sync(profile);refreshCards();
  if(mode==='dock'){
    edition.hangar.setPartLayout(partBoard.rows,spatialDeck()?7:partBoard.stats);
    if(deckStation==='socket'&&(edition.hangar.state.screen!=='assembly'||!edition.hangar.state.column)){
      deckStation=deckProximity==='service'?'service':null;
      if(deckStation){edition.hangar.enterStation('service',hangarEnv);return;}
    }
    xrPage(edition.hangar.state.screen);return;
  }
  edition.hangar.setPartLayout(...flatPartLayout());
  const enterWithPad=input.device==='pad'&&!document.activeElement?.closest('#home');
  edition.flatHangar(edition.hangar.card(hangarContext()),by('home'),edition.hangar.transition,
    !panel.open&&!title?.active&&(focus||enterWithPad));
}
function flatPartLayout(){
  const {clientWidth:width,clientHeight:height}=by('raven-preview');
  if(!height)return [9,12];
  const rowCount=Math.max(1,Math.floor((height-158)/54));
  const landscape=height<=360&&width>height;
  const stats=Math.max(2,Math.floor((height-(landscape?210:375))/29));
  return [rowCount,stats];
}
const partScreen=()=>['shop','assembly'].includes(edition.hangar.state.screen);
const hangarEnv={
  get xr(){return !!session;},
  get spatial(){return spatialDeck();},
  now:()=>performance.now(),reduced:()=>hintMotion.matches,busy:()=>busy||!!bayDeparture,
  parked:()=>!!parked,checkpointFor:id=>{
    const mission=stageList.find(s=>s.episode===id);
    return !!mission&&(mission.id===stage.id?!!parked:!!loadCheckpoint(storage,mission,profile.paidRuns));
  },
  rowVisible(action){
    if(document.hidden||modal||busy)return false;
    if(session)return edition?.hangar.xrRowVisible?.(action)??false;
    const list=document.querySelector('#home [data-h3-body="list"]');
    const target=list?.querySelector('[data-hangar-action="'+CSS.escape(action)+'"]');
    if(!target?.offsetHeight||!list.clientHeight)return false;
    const row=target.getBoundingClientRect(),clip=list.getBoundingClientRect();
    return row.top>=clip.top-1&&row.bottom<=clip.bottom+1;
  },
  cue:name=>sound.cue(name),draw:drawHangar,
  retryResume:()=>leaveRetryAssembly(true),retryCancel:()=>leaveRetryAssembly(false),
  saveSettings:openSaveSettings,
  changedPart(slot){
    const w=view?.missionBay?.workshop;
    if(w){w.swapUntil=performance.now()/1000+.42;w.swappedSlot=slot;}
  },
  pulse(source,selected){
    if(!profile.haptics)return;
    const pad=source?.gamepad,actuator=pad?.hapticActuators?.[0]??pad?.vibrationActuator;
    try{actuator?.pulse?.(selected?.32:.13,selected?36:18)?.catch(()=>{});}catch{}
  },
  settings(){
    sound.cue('open');
    if(mode==='dock')xrPage('settings');else{settings();titleSaveActions(by('panel-body'),()=>hangarEnv.settings());}
  },
  launch(resumeRecord){
    const record=resumeRecord?parked:null;
    if(mode==='dock')departure(record);
    else{sound.cue('hangarLaunch');start(false,record);}
  }
};
function hangarLegend(){
  if(!edition||mode!=='hangar'||stageTesting&&!retryAssembly)return;
  const el=by('home').querySelector('.raven-legend'),device=input.device==='pad'?'pad':touchMode?'touch':'key';
  const horizontal=edition.hangar.state.screen==='dock',axes=partScreen();
  const layout=(axes?'axes':horizontal?'horizontal':'vertical')+(device==='pad'?padFamily(input.bindings):'');
  if(el.dataset.device===device&&el.dataset.direction===layout)return;
  el.dataset.device=device;el.dataset.direction=layout;el.replaceChildren();
  if(device==='touch')return;
  for(const action of ['confirm','back','move']){
    const spec=interactionIcon({action,hangar:true,horizontal,axes},device,input.bindings);
    const canvas=document.createElement('canvas');canvas.width=82;canvas.height=54;
    drawInteractionIcon(canvas.getContext('2d'),spec,1,0,1,0,true,false);
    const item=document.createElement('span');canvas.setAttribute('aria-hidden','true');item.append(canvas,spec.label);el.append(item);
  }
}
function mountHangar(){
  const home=by('home');
  const consoleSettings=flightSettings.filter(option=>option.key!=='xrDiagnostic');
  edition.hangar.settingsDiagnostics=()=>({fps:hangarProbe?.fps??'—',
    tracking:session?(hangarProbe?.tracking??'계측 중'):'VR 세션 없음'});
  edition.hangar.settingsRows=()=>consoleSettings.map(option=>({...option,
    selected:option.values.indexOf(profile[option.key])}));
  edition.hangar.setConsoleOption=(key,index)=>{
    const option=consoleSettings.find(option=>option.key===key);
    if(!option||!Object.hasOwn(option.values,index))return false;
    setOption(key,option.values[index]);return true;
  };
  home.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse')edition.hangar.peekPaint(e.target.closest('[data-hangar-action]')?.dataset.hangarAction,hangarEnv);
  });
  home.addEventListener('pointerleave',()=>edition.hangar.peekPaint('',hangarEnv));
  const partButton=target=>target.closest('.raven-console[data-part-column] button[data-hangar-action]');
  home.addEventListener('click',e=>{
    const item=e.target.closest('[data-hangar-action]');
    const touch=e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents;
    if(item&&!busy&&!(touch&&partButton(item)))edition.hangar.submit({action:item.dataset.hangarAction},hangarEnv);
  });
  home.addEventListener('focusin',e=>{
    let action=e.target.dataset.hangarAction;
    if(!action)return;
    if(action.startsWith('hub/')){
      if(edition.hangar.state.screen!=='dock')return;
      action=action.slice(4);
    }
    if(!edition.hangar.point(action))return;
    for(const selected of home.querySelectorAll('[data-selected="true"]'))delete selected.dataset.selected;
    e.target.dataset.selected='true';
  });
  new ResizeObserver(()=>{
    if(mode==='hangar'&&!home.hidden&&edition.hangar.setPartLayout(...flatPartLayout())&&partScreen())drawHangar();
  }).observe(by('raven-preview'));
  let gesture;
  home.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch')return;
    const button=partButton(e.target),detail=e.target.closest('.part-detail');
    gesture=button||detail?{x:e.clientX,y:e.clientY,id:e.pointerId,button,detail}:null;
  });
  home.addEventListener('pointerup',e=>{
    if(gesture?.id!==e.pointerId)return;
    const {x,y,button,detail}=gesture;gesture=null;
    const dx=e.clientX-x,dy=e.clientY-y;
    // Complete the touch sequence before replacing the panel that received it.
    if(button&&Math.hypot(dx,dy)<15){
      requestAnimationFrame(()=>{if(button.isConnected)edition.hangar.submit({action:button.dataset.hangarAction},hangarEnv);});
    }else if(!button&&detail&&Math.abs(dx)>48&&Math.abs(dx)>2*Math.abs(dy)){
      requestAnimationFrame(()=>{if(detail.isConnected)edition.hangar.submit({key:dx<0?'next':'prev'},hangarEnv);});
    }
  });
  home.addEventListener('pointercancel',e=>{if(gesture?.id===e.pointerId)gesture=null;});
  document.addEventListener('keydown',e=>{
    if(mode!=='hangar'||busy||panel.open||e.altKey||e.ctrlKey||e.metaKey)return;
    const key={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Escape:'back',Backspace:'back',Enter:'confirm',PageUp:'prev',PageDown:'next'}[e.key];
    if(e.target.closest?.('.part-specs')&&['up','down'].includes(key))return;
    if(!key||key==='confirm'&&home.contains(document.activeElement)&&document.activeElement.matches('button'))return;
    e.preventDefault();
    edition.hangar.submit({key},hangarEnv);
  });
  if(query.get('dev')==='1'&&!toolHangar){
    const link=document.createElement('a');link.href='./?dev=1&stageTest=1';link.textContent='전장 테스트';
    home.querySelector('.raven-base').append(link);
  }
  drawHangar();hangarLegend();
}
function ensureRenderer(resources){
  if(renderer)return;
  renderer=resources.createSortieRenderer();
  renderer.setAnimationLoop(frame);
  renderer.domElement.addEventListener('webglcontextlost',e=>{if(!view){e.preventDefault();graphicsLost();}});
}
let previewPreparation;
function prepareHangarPreview(){
  if(hangarPreview||previewPreparation)return;
  previewPreparation=Promise.all([import('./render/loading-resources.mjs'),import('./render/fleet-hangar.mjs'),edition.prepareModels()])
    .then(async ([resources,{FleetHangar}])=>{
      if(mode!=='hangar')return;
      const mount=by('raven-preview');
      ensureRenderer(resources);mount.append(renderer.domElement);
      const preview=new FleetHangar(true);
      hangarPreview=preview;
      await preview.prepareParts(renderer,edition.weaponPreviews(),false,edition.hangarFrame());
    }).catch(error=>console.error('격납고 3D 준비 실패',error)).finally(()=>{previewPreparation=null;});
}
function drawHangarPreview(){
  hangarLegend();
  const preview=hangarPreview;
  if(!preview||renderer.xr.isPresenting)return;
  const mount=by('raven-preview'),width=mount.clientWidth,height=mount.clientHeight;
  if(!width||!height)return;
  const outfit=edition.frame(),canvas=by('home').querySelector('[data-part-model]');
  const closing=edition.hangar.state.screen==='dock';
  const parts=partScreen(),now=performance.now()/1000;
  const offset=closing||width<=580?0:parts?.40:width<=960?.26:.18;
  const cap=profile.quality==='low'?1:profile.quality==='high'?1.5:(view?.governor?.budget.dprCap??1.25);
  const ratio=Math.min(cap,devicePixelRatio||1);
  const partGap=profile.quality==='low'?.125:(view?.governor?.tier===0?.11:.066);
  const drawPart=canvas&&preview.partsReady&&(canvas.dataset.painted!=='true'||!hintMotion.matches&&now-(preview.partStamp??0)>partGap);
  const resize=preview.width!==width||preview.height!==height||preview.ratio!==ratio;
  if(resize){
    preview.width=width;preview.height=height;preview.ratio=ratio;
    renderer.setPixelRatio(ratio);renderer.setSize(width,height,false);
  }
  if(drawPart||resize||preview.outfit!==outfit||preview.previewPainted!==preview.hall.loaded||preview.offset!==offset||preview.partCanvas!==canvas){
    preview.quality=profile.quality;preview.budget=view?.governor?.budget;
    preview.drawPreview(renderer,outfit,width/height,offset,parts);preview.offset=offset;
    preview.previewPainted=preview.hall.loaded;preview.partCanvas=canvas;
  }
  if(drawPart){
    const mountBox=mount.getBoundingClientRect(),box=canvas.getBoundingClientRect();
    const x=Math.ceil(box.left-mountBox.left),y=Math.ceil(box.top-mountBox.top);
    const w=Math.floor(box.right-mountBox.left)-x,h=Math.floor(box.bottom-mountBox.top)-y;
    if(w>0&&h>0&&x>=0&&y>=0&&x+w<=width&&y+h<=height){
      preview.drawPartWindow(renderer,canvas,{x,y,w,h},now,hintMotion.matches);
      preview.partStamp=now;canvas.dataset.painted='true';
    }
  }
  mount.dataset.ready='true';
}
function releaseHangarPreview(){
  hangarPreview?.dispose();hangarPreview=null;
  const mount=by('raven-preview');if(mount)delete mount.dataset.ready;
}
const titleEntry=edition&&editionShellReady&&!stageTesting&&!toolHangar&&by('raven-title');
if(titleEntry)mode='title';
updateOperation();refreshCards();setSound();
if(edition&&editionShellReady){layout();if(!stageTesting)mountHangar();}
if(stageTesting){
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='./assets/ui/stage-test.css';document.head.append(sheet);
  document.title='전장 테스트 · 슈퍼 AI 대전';
  testReceipt=mountStageTest(by('stage-test'),stageList,(index,xr)=>{if(!busy){selectOperation(index);start(xr);}},flightSamples);
  layout();
  if(directTestStage)queueMicrotask(()=>start());
}
if(titleEntry){
  title=edition.title({
    root:by('raven-title'),sound,flow:edition.flow,saveToken:edition.saveToken,summary:edition.saveSummary,
    hasBackup:edition.hasBackup,start:beginTitleIntro,proceed:continueFromTitle,
    openSettings:()=>{
      if(!session){title.externalSettings=true;title.root.dataset.dialog='settings';settings();titleSaveActions(by('panel-body'),()=>{title.externalSettings=true;settings();titleSaveActions(by('panel-body'));});return;}
      title.buttonReadout=()=>input.xrInput.buttonReadout();
      const options=flightSettings.filter(option=>['quality','optics','hudBrightness','xrHardTracking'].includes(option.key));
      const update=()=>{title.settingsRows=[
        {key:'mute',label:'음향',value:profile.muted?'음소거':'켜짐'},
        ...options.map(option=>({key:option.key,label:option.label,value:option.labels[option.values.indexOf(profile[option.key])]})),
        {key:'recenter',label:'정면·높이 다시 맞추기'},
        ...(edition.saveToken()!==null?[{key:'reset',label:'캠페인 초기화'}]:[]),
        ...(edition.hasBackup()?[{key:'restore',label:'백업 되살리기'}]:[]),
        {key:'settings-back',label:'뒤로'}];};
      title.useSetting=key=>{
        if(key==='settings-back'){title.closeDialog();return;}
        if(key==='reset'||key==='restore'){title.ask(key,()=>{title.dialog='settings';update();title.select(key,false);});return;}
        if(key==='mute')toggleSound();
        else if(key==='recenter')recenterXR();
        else{
          const option=options.find(option=>option.key===key);
          if(option)setOption(key,option.values[(option.values.indexOf(profile[key])+1)%option.values.length]);
        }
        update();sound.cue('confirm');
      };
      title.dialog='settings';update();title.select('mute');
    },
    enterXR:enterTitleXR,changeSave:changeCampaignSave
  });
  title.padPressed=()=>input.pad.isDown(0);
  returnToTitle();detectVr();
  if(edition.hasPendingSave()){
    title.pending=true;
    campaignSaveLock(edition.recoverSave).then(recovered=>{
      if(!recovered)notice('저장 이관을 마치지 못했습니다. 다시 열어 현재 기록을 확인해 주세요.');
      else{edition.refreshSave();title.refresh(true);}
    }).finally(()=>{title.pending=false;});
  }
}else if(by('raven-boot'))by('raven-boot').hidden=true;
