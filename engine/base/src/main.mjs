import {cockpitLayout,glassFootprints,sightSlotOrder,visorLayout} from './ui/visor-layout.mjs';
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
import {stages,stageList,firstStage,enemies} from './content/stages.mjs';
import {Sortie,staggerRatio} from './engine/combat.mjs';
import {missionContact,radarRange,rangeLabel,receivesSignal} from './engine/navigation.mjs';
import {flightTelemetry} from './ui/flight-tapes.mjs';
import {CourseOverlay} from './ui/course-hud.mjs';
import {frameSheet,xrSpecPages} from './ui/frame-specs.mjs';
import {bindMenuInput,enterPanel,panelSwap,ScreenFade,selectFrame} from './ui/presentation.mjs';
import {clamp} from './engine/space.mjs';
import {loadProfile,saveProfile,buyUpgrade,profileKey,settleAward} from './engine/profile.mjs';
import {checkpointRecord,forgetCheckpoint,loadCheckpoint,storeCheckpoint} from './engine/checkpoints.mjs';
import {Controls} from './engine/input.mjs';
import {StrikeFeedback} from './engine/strike-feedback.mjs';
import {mountReadout} from './engine/armament.mjs';
import {keyName,padName} from './engine/bindings.mjs';
import {bossReadout,bossWarning,updateBossHud} from './ui/boss-hud.mjs';
import {BindingEditor,navigatePad} from './ui/controller-settings.mjs';
import {changeCockpitSetting,cockpitOptionRows,cockpitSettings,pauseChoices} from './ui/cockpit-options.mjs';
import {Sound,missionScore} from './engine/audio.mjs';
import {SortieLoading} from './ui/sortie-loading.mjs';
import {creditNumber as num,missionTime as clock,sortieReport,reportMarkup} from './ui/mission-report.mjs';
import {bayDispatch,dockMenu,serviceActions,operationPageSize} from './ui/bay-dispatch.mjs';
import {berths,offices,stations} from './engine/hangar-floor.mjs';
import {HangarControls} from './ui/hangar-controls.mjs';

const $=s=>document.querySelector(s), by=id=>document.getElementById(id);
const icon=name=>'<svg aria-hidden="true"><use href="#sym-'+name+'"/></svg>';
const requestedStage=new URLSearchParams(location.search).get('stage');
let stage=Object.hasOwn(stages,requestedStage)?stages[requestedStage]:firstStage;
let missionCode='MISSION '+String(stage.episode).padStart(2,'0');
const stageTesting=document.body.dataset.entry==='stage-test'||new URLSearchParams(location.search).get('stageTest')==='1';
const flightSamples=stageTesting?new FlightSamples():null;let testReceipt=null;
const flightPose=new XRFlightPose();
let storage;try{storage=window.localStorage;}catch{}
if(stageTesting)storage=isolatedFlightStorage(storage,profileKey);
const profile=loadProfile(storage),sound=new Sound(profile.muted);
const strikeFeedback=new StrikeFeedback();
let parked=loadCheckpoint(storage,stage,profile.paidRuns),checkpointWriteFailed=false;
const panel=by('panel'),host=by('viewport'),hud=by('hud'),screen=document.body,briefRadio=by('comms');
const curtain=new ScreenFade(by('scene-fade'));
const loading=new SortieLoading(by('sortie-loading'),storage);
bindMenuInput(sound);
let game=null,view=null,renderClass=null,mode='hangar',modal='',busy=false,session=null;
let renderer=null,loadingSeat=null,sceneReady=null,loadingFlight=null;
const prepared={modules:0,world:0,assets:0};
let xrScreen='',xrSpecPage=0,hangarFrame,prevTime=0,accum=0,nextHud=0,hitUntil=0,shownCall=null,shownEnemy=null;
let xrStageRow=stage.episode-1,arrivalSkip=false;
let xrPauseRow=0,xrSettingRow=0;
let lastPropSave=0,pendingPropSave=false,debriefDelay=0;
let report=null,reportDetail=false,briefDetail=false,bayMenuRow=0,bayDeparture=null,bayCard=null;
let inspected=null,serviceRow=0,serviceNotice='',fleetRow=0,flatFromGallery=false;
let bountyStamp=-Infinity,bountyAmount=0;
let fieldMessage='',fieldMessageUntil=0;
let lastWarning='',toastId=0,portraitPaused=false,pauseOpenedAt=-1000,heardCall=null,heardEnemy=null;
const input=new Controls(host,by('touch'),()=>{if(mode==='battle'&&!session)pause();},profile.bindings);
const walking=new HangarControls(host,by('hangar-walk'),()=>mode==='dock'&&!session?xrScreen:'',flatBayKey,(x,y)=>{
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
const rotateNeeded=()=>coarse()&&matchMedia('(orientation:portrait)').matches;
const persist=()=>{if(!saveProfile(storage,profile))notice('브라우저 저장 공간이 없어 이번 세션에만 기록됩니다.');};
function notice(s){const el=by('toast');el.textContent=s;el.classList.add('show');clearTimeout(toastId);toastId=setTimeout(()=>el.classList.remove('show'),3400);}
function setSound(){
  by('sound').innerHTML=icon(profile.muted?'mute':'sound');
  by('sound').setAttribute('aria-label',profile.muted?'소리 켜기':'음소거');
  if(sound.muted&&!profile.muted)heardCall=heardEnemy=null;
  sound.mute(profile.muted);
}
function refreshCards(scroll=false){
  bayCard=null;
  const selected=profile.frame, partner=partners[selected];
  hangarFrame=fittedFrame(selected,profile.levels[selected]);
  by('crew-face').src=portraitUrl(partner.id,'default');by('crew-name').textContent='주인공 × '+partner.name;
  by('crew-seat').style.setProperty('--crew-color',partner.color);
  by('credits').textContent=num(profile.credits);
  by('launch').firstChild.textContent=parked?'작전 이어하기 ':report?'작전 브리핑 ':'출격 개시 ';
  by('hangar-return').hidden=!report;
  if(report)by('hangar-return').textContent=String(report.episode).padStart(2,'0')+'장 '+(report.won?'작전 완료':'귀환')+'　·　'+report.summary.at(-1).value;
  by('frame-count').textContent=String(frameOrder.indexOf(selected)+1).padStart(2,'0')+' / '+String(frameOrder.length).padStart(2,'0');
  by('fleet-list').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.frame===selected)));
  if(scroll)by('fleet-list').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function choose(id,scroll=true,direction=0){
  if(!frames[id])return;
  if(id===profile.frame){sound.cue(direction?'step':'confirm',direction);return;}
  profile.frame=id;persist();refreshCards(scroll);sound.cue(direction?'step':'select',direction);
  if(!session&&mode==='hangar')selectFrame(by('crew-seat'),by('fleet-list').querySelector('[aria-pressed=true]'));
  if(modal==='shop')shop();
  if(modal==='specs')frameDetails();
}
function shiftFrame(n){choose(frameOrder[(frameOrder.indexOf(profile.frame)+n+frameOrder.length)%frameOrder.length],true,n);}
for(const [index,id] of frameOrder.entries()){
  const f=frames[id],b=document.createElement('button');b.className='frame-card';b.dataset.frame=id;
  b.setAttribute('aria-label',partners[id].name+'와 '+f.name+' 공동 탑승');b.innerHTML='<img alt="" draggable="false" src="./assets/frames/'+id+'.webp"><span class="card-copy"><small>'+partners[id].name+'</small><b>'+f.name+'</b><em>'+f.role+'</em></span><span class="pick">'+icon('check')+'</span>';
  b.onclick=()=>choose(id);b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const n=e.key==='ArrowRight'?1:-1;choose(frameOrder[(index+n+frameOrder.length)%frameOrder.length],true,n);by('fleet-list').querySelector('[aria-pressed=true]').focus();}};
  by('fleet-list').append(b);
}
by('prev-frame').onclick=()=>shiftFrame(-1);by('next-frame').onclick=()=>shiftFrame(1);
function toggleSound(){sound.unlock();profile.muted=!profile.muted;setSound();persist();if(!profile.muted)sound.cue('confirm');}
function setOption(key,value){
  if(profile[key]===value)return;
  bayCard=null;
  if(key==='muted'){toggleSound();return;}
  profile[key]=value;
  if(view&&key==='quality')view.setQuality(value);
  if(view&&key==='optics')view.optics.strength=value;
  if(view&&key==='vrCloseTurn')view.gentleCloseTurn=value==='gentle';
  persist();
}
by('sound').onclick=toggleSound;
function show(id,kicker,title,body,closable=true){
  const previous=modal;if(id!=='controls')editor.close();panelSwap(panel,previous,id);
  modal=id;panel.dataset.view=id;by('panel-kicker').textContent=kicker;by('panel-title').textContent=title;by('panel-body').innerHTML=body;
  by('panel-close').hidden=!closable;if(!panel.open)panel.showModal();panel.scrollTop=0;
  if(input.device==='pad'&&previous!==id)queueMicrotask(()=>{if(panel.open)(panel.querySelector('.primary, [data-quality]')||by('panel-close')).focus({preventScroll:true});});
  if(previous!==id){
    enterPanel(by('panel-body'));
    if(['brief','shop','controls','specs','xr'].includes(id))sound.cue('open');
  }
}
function hide(){editor.close();modal='';if(panel.open)panel.close();by('nav-shop').classList.remove('current');by('nav-ready').classList.add('current');}
function closePanel(){if(modal==='pause'){resume();return;}if(modal==='result'){home();return;}if(modal==='rotate'||modal==='load')return;sound.cue('back');if((modal==='controls'||modal==='xr')&&mode==='pause'){pause(true);return;}hide();}
by('panel-close').onclick=closePanel;panel.addEventListener('cancel',e=>{
  e.preventDefault();
  if(modal==='pause' && performance.now()-pauseOpenedAt<250)return;
  closePanel();
});
panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel();}});
function bindingLabel(id){return input.device==='pad'?padName(profile.bindings.pad[id],true):keyName(profile.bindings.key[id].find(Boolean),true);}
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
by('frame-details').onclick=frameDetails;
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
  show('controls','SYSTEM / CONTROL','설정과 조작법','<div class="setting-row"><b>렌더링 품질</b><div>'+['auto','high','low'].map((q,i)=>'<button class="choice '+(q===profile.quality?'on':'')+'" data-quality="'+q+'">'+['자동','높음','경량'][i]+'</button>').join(' ')+'</div></div><div class="setting-row"><b>음향</b><button id="panel-sound" class="sub-button">'+(profile.muted?'소리 켜기':'음소거')+'</button></div><section id="binding-editor"></section><h3>추진과 근접</h3><p>AB는 0.7초간 출력을 모아 기수 방향으로 돌입합니다. 발진 전에 피격되면 차징이 풀립니다. 급히 피할 때는 QB를 사용하세요. 근접 무장은 공중에서도 전진하며, 버튼을 누르고 있거나 다시 눌러 남은 연격을 이어갑니다.</p><h3>모바일 가로</h3><p>왼쪽 스틱으로 이동하고 오른쪽 스틱으로 조준합니다. 하드 록에서 오른쪽 스틱을 튕기면 그 방향의 표적으로 바뀝니다. 각 손의 무장은 같은 쪽에, AB는 왼쪽, QB와 상승은 오른쪽에 있습니다. 상승을 짧게 누르면 점프하고 길게 누르면 비행합니다.</p><h3>VR · 양손 컨트롤러</h3><p>왼쪽 스틱으로 이동하고 오른쪽 스틱으로 기체를 상하좌우로 부드럽게 조준합니다. 고개를 돌리면 콕핏 안에서 주변을 둘러봅니다. L3를 누르면 어설트 부스트, R3는 록 전환입니다. 하드 록에서 오른쪽 스틱을 튕기면 표적이 바뀝니다. 트리거는 손 무장, 그립은 어깨 무장입니다. A 상승, B 퀵부스트, X 수리, Y 짧게는 활주입니다. 왼손 ≡ 버튼을 눌러 메뉴를 엽니다. 브라우저가 이 버튼을 예약하면 왼손 Y를 0.6초 누르거나 양쪽 스틱을 함께 누르세요. 전투 일시정지 메뉴에서는 왼쪽 스틱으로 선택하고 트리거로 결정합니다. 격납고에서는 어느 손이든 레이저로 항목을 가리킨 뒤 같은 손의 트리거를 당기세요. 맨손으로는 검지로 누르거나 멀리서 가리켜 집을 수 있습니다.</p><p class="fine"><a href="./assets/licenses/original.txt" target="_blank">원작 라이선스</a> · <a href="./assets/licenses/music.md" target="_blank">음악 크레딧</a> · <a href="./assets/licenses/combat-audio.md" target="_blank">전투 효과음</a> · <a href="./assets/licenses/three.txt" target="_blank">Three.js</a> · <a href="./assets/fonts/OFL.txt" target="_blank">Barlow Condensed</a></p>');
  editor.mount(by('binding-editor'));
  const haptics=document.createElement('div');haptics.className='setting-row';
  haptics.innerHTML='<b>피격·타격 진동</b><button class="sub-button" aria-label="피격·타격 진동"></button>';
  const toggle=haptics.querySelector('button');
  const displayHaptics=()=>{toggle.textContent=profile.haptics?'켜짐':'꺼짐';toggle.setAttribute('aria-pressed',String(profile.haptics));};
  toggle.onclick=()=>{setOption('haptics',!profile.haptics);displayHaptics();sound.cue('confirm');};
  displayHaptics();by('panel-sound').parentElement.after(haptics);
  const optics=document.createElement('div');optics.className='setting-row';optics.innerHTML='<b>카메라 빛 번짐</b><div>'+['soft','standard','bold'].map((v,i)=>'<button class="choice '+(v===profile.optics?'on':'')+'" aria-pressed="'+(v===profile.optics)+'" data-optics="'+v+'">'+['은은하게','표준','강하게'][i]+'</button>').join(' ')+'</div>';
  by('panel-body').firstElementChild.after(optics);
  for(const key of ['quality','optics']){
    const choices=by('panel-body').querySelectorAll('[data-'+key+']');
    for(const b of choices){
      b.setAttribute('aria-pressed',String(b.dataset[key]===profile[key]));
      b.onclick=()=>{
        const value=b.dataset[key];
        setOption(key,value);
        for(const choice of choices){choice.classList.toggle('on',b===choice);choice.setAttribute('aria-pressed',String(b===choice));}
        sound.cue('confirm');
      };
    }
  }
  const muteButton=by('panel-sound');
  muteButton.onclick=()=>{toggleSound();muteButton.textContent=profile.muted?'소리 켜기':'음소거';};
}
by('nav-shop').onclick=shop;by('nav-ready').onclick=()=>{sound.cue('confirm');hide();};by('brief').onclick=briefing;by('settings').onclick=settings;
function flightShortcuts(){
  if(session)return {repair:'X',ab:'L3',qb:'B',fly:'A'};
  if(coarse()&&input.device!=='pad')return {repair:'터치',ab:'AB',qb:'QB',fly:'길게'};
  return Object.fromEntries(['repair','ab','qb','fly'].map(id=>[id,bindingLabel(id)]));
}
function layout(){
  const playing=mode!=='hangar';if(!playing)testReceipt?.(stage.episode);by('home').hidden=playing||stageTesting;by('stage-test').hidden=playing||!stageTesting;by('battle').hidden=!playing;
  screen.dataset.screen=mode;screen.classList.toggle('immersive',!!session);screen.classList.toggle('touch-play',playing&&coarse()&&!session);syncSightLayout();
  walking.show(mode==='dock'&&!session?xrScreen:'',view?.missionBay?.focus,briefDetail);
}
function sceneProgress(key,value){
  prepared[key]=value;
  if(mode==='loading')loading.setStage(key,value);
}
function graphicsLost(){
  if(loadingFlight){loadingFlight.cancel(new Error('WebGL context lost'));return;}
  if(mode==='battle')pause();
  show('context','SYSTEM','그래픽 장치 연결 끊김','<p>새로고침하면 '+(game?.checkpointId||parked?'마지막 체크포인트에서':'격납고에서')+' 다시 출격할 수 있습니다.</p><button class="sub-button" id="reload">새로고침</button>',false);
  by('reload').onclick=()=>location.reload();
}
function prepare(resources){
  if(!sceneReady){
    const assets=resources.trackSceneAssets([stage.skyContours?.url,stage.skyContours?.flightBake]);
    sceneReady=(async()=>{
      try{
        renderClass=(await import('./render/view.mjs')).BattleView;sceneProgress('modules',1);
        if(view)view.changeStage(stage);else view=new renderClass(host,stage,profile.quality,graphicsLost,renderer);
        view.onWreckImpact=e=>{if(mode==='battle'&&view.run===game)sound.event(e,game);};
        view.optics.strength=profile.optics;view.gentleCloseTurn=profile.vrCloseTurn==='gentle';
        if(loadingSeat)view.loadingCard=loadingSeat.panel;
        sceneProgress('world',1);
        await assets.finish(value=>sceneProgress('assets',value));
      }finally{assets.detach();}
    })();
  }
  return sceneReady;
}
function activateRun(next,record){
  report=null;reportDetail=briefDetail=false;bayCard=bayDeparture=null;
  game=next;debriefDelay=0;by('battle').classList.remove('aftermath');heardCall=heardEnemy=null;lastPropSave=0;pendingPropSave=false;
  by('arsenal').innerHTML=game.frame.weapons.map((w,i)=>'<div class="mount"><small>'+slots[i]+'</small><kbd></kbd><b>'+w.name+'</b><i></i></div>').join('');
  for(const [i,w] of game.frame.weapons.entries()){
    const button=by('touch').querySelector('[data-act="w'+i+'"]');button.title=w.name+' · '+w.type;
    if(!button.querySelector('small'))button.append(document.createElement('small'));
  }
  bountyStamp=-Infinity;bountyAmount=0;fieldMessage='';fieldMessageUntil=0;
  by('marks').replaceChildren(courseOverlay.marker);markers.clear();briefRadio.hidden=true;shownCall=shownEnemy=null;by('enemy-comms').textContent='';by('warning').textContent='';by('damage-flash').classList.remove('on');hitUntil=0;lastWarning='';prevTime=accum=nextHud=0;input.hard=false;
  hide();mode='battle';xrScreen='';arrivalSkip=false;
  if(stage.episode===1&&!record)beginArrival(game);
  by('arrival-skip').hidden=!game.arrival;by('battle').classList.toggle('approach-film',!!game.arrival);
  layout();input.setActive(true);sound.music(game.arrival?'patrol':missionScore(game),true);refreshHud();consume(game.drain());
  if(!record&&parked){forgetCheckpoint(storage,stage,parked.runId);parked=null;}
}
function loadingTicket(){
  let cancel,present,illustrated;
  const stopped=new Promise((_,reject)=>{cancel=reject;});stopped.catch(()=>{});
  const firstFrame=new Promise(resolve=>{present=resolve;});
  const artFrame=new Promise(resolve=>{illustrated=resolve;});
  return {wait:p=>Promise.race([p,stopped]),cancel,present,illustrated,firstFrame,artFrame,preview:null,ended:false,decoded:false,artAt:0};
}
async function start(withXR=false,record=null,destination='sortie'){
  if(busy)return;
  const requestXR=withXR&&!session,was=mode,previous=game,toBay=destination==='dock';
  const switching=requestXR&&game?.status==='active'&&(was==='pause'||was==='battle');
  if(requestXR&&vrEnvironment()!=='available'){
    if(was==='battle')pause();xrHelp(vrEnvironment(),record,destination);return;
  }
  busy=true;sound.unlock();
  const flight=loadingTicket();loadingFlight=flight;
  let requested=null,watchSpace=null,attaching=false,linked=!requestXR,candidate=null;
  try{
    // Keep the request in the activating click even on a cold cache.
    const pending=requestXR?navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor','hand-tracking']}):null;
    const recordedAudio=sound.sortieReady();
    if(was==='battle')pause();
    view?.leaveMissionBay();hide();curtain.clear();mode='loading';layout();by('home').inert=true;input.setActive(false);
    sound.stopVoice();
    const art=loading.begin().then(()=>{
      flight.decoded=true;
      if(loadingFlight===flight&&mode==='loading')sound.voice(loading.card?.takeId,'loading');
    });art.catch(()=>{});
    for(const [key,value] of Object.entries(prepared))loading.setStage(key,value);
    if(pending){
      requested=await flight.wait(pending);session=requested;input.immersive=true;
      input.resetXR();
      watchSpace=watchXRFocus(requested,event=>{
        if(session!==requested)return;
        if(event?.type==='reset'&&view)view.seated=false;
        input.resetXR();view?.xrHud.reanchorMenu();prevTime=accum=0;
        if(mode==='battle')pause();
        else if(mode==='loading'&&loadingFlight)loadingFlight.pauseAfter=true;
      },()=>{if(session===requested){input.resetXR();view?.xrHud.reanchorMenu();}});
      requested.addEventListener('end',endXR,{once:true});
    }
    const resources=await flight.wait(import('./render/loading-resources.mjs'));
    if(!renderer){
      renderer=resources.createSortieRenderer();host.append(renderer.domElement);renderer.setAnimationLoop(frame);
      renderer.domElement.addEventListener('webglcontextlost',e=>{if(!view){e.preventDefault();graphicsLost();}});
    }
    if(!prepared.modules)sceneProgress('modules',.5);
    if(session&&!view&&!loadingSeat)loadingSeat=resources.createLoadingSeat();
    if(requested){
      attaching=true;
      if(view){view.camera.position.set(0,0,0);view.camera.quaternion.identity();view.rig.position.set(0,0,0);view.rig.rotation.set(0,0,0);}
      resources.prepareStereo(renderer,profile.quality,requested);
      await flight.wait(renderer.xr.setSession(requested));linked=true;
      watchSpace(renderer.xr.getReferenceSpace());
    }
    if(session)await flight.wait(flight.firstFrame);
    loading.setStage('link',.5);
    await flight.wait(prepare(resources));
    const id=record?.frame??profile.frame;
    if(!toBay){
      candidate=switching?game:new Sortie(id,record?.levels??profile.levels[id]??{},stage,record);
      if(record&&!candidate.checkpointId)throw new Error('Checkpoint no longer matches this stage');
      if(!switching)view.bind(candidate);
    }
    const seat=session&&!toBay?view.enterSeat():null;
    view.resize();await flight.wait(Promise.all([seat,toBay?view.prepareFleetHangar():view.prepareArmor(id),candidate?view.glass.primeRadio(candidate):null]));
    loading.setStage('link',1);
    // Compile and show the actual scene once underneath the cover, on an XR animation frame when presenting.
    if(candidate)await flight.wait(new Promise((resolve,reject)=>{flight.preview={run:candidate,resolve,reject};}));
    await flight.wait(Promise.all([art,recordedAudio]));
    if(session){
      const visible=await flight.wait(flight.artFrame);
      const remaining=1350-(performance.now()-visible);
      if(remaining>0)await flight.wait(new Promise(resolve=>setTimeout(resolve,remaining)));
    }
    loading.setStage('ready',1);
    await flight.wait(loading.finish());
    sound.stopVoice('loading');
    if(toBay){openDock();return;}
    if(switching)resume();else{activateRun(candidate,record);sound.cue('launch');}
    if(session&&(flight.pauseAfter||session.visibilityState!=='visible'))pause();
    if(!session&&rotateNeeded())orientation();
    else if(!session&&!switching&&!coarse()&&input.device!=='pad')input.capture();
  }catch(err){
    loading.hide();curtain.clear();
    const abandoned=session;
    if(abandoned){session=null;await abandoned.end().catch(()=>{});}
    input.immersive=false;input.setActive(false);input.resetXR();view?.leaveSeat();sound.pause();
    if(candidate&&previous&&candidate!==previous&&view)view.bind(previous);
    game=previous;mode=previous?(previous.status==='active'?'pause':'result'):'hangar';hide();layout();
    if(flight.ended){
      if(previous?.status==='active')pause(true);else if(previous)result();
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
    '<button id="xr-desktop" class="sub-button">'+(active?'전투 재개':'일반 출격')+'</button><button id="xr-retry" class="primary">VR 다시 연결</button></div>');
  if(inFrame)by('xr-tab').href=location.href;
  by('xr-desktop').onclick=()=>{if(active)resume();else{flatFromGallery=destination==='dock';start(false,record,destination);}};by('xr-retry').onclick=()=>start(true,record,destination);
}
async function detectVr(){
  const button=by('vr-launch'),env=vrEnvironment();
  let state=env;
  if(env==='available'){
    try{state=await navigator.xr.isSessionSupported('immersive-vr')?'ready':'device';}catch{state='available';}
  }
  button.dataset.xr=state;
  const ready=state==='ready';
  by('vr-bay').hidden=!ready;
  by('launch').className=ready?'ghost':'primary';
  if(stageTesting){
    const toggle=by('stage-test').querySelector('[name="test-xr"]');
    if(toggle&&!toggle.dataset.chosen)toggle.checked=ready;
  }
}
function endXR(event){
  if(event.target!==session)return;
  session=null;input.immersive=false;input.resetXR();xrScreen='';bayDeparture=null;view?.leaveMissionBay();view?.leaveSeat();loadingSeat?.panel.leave();
  if(loadingFlight){loadingFlight.ended=true;loadingFlight.cancel(new Error('XR session ended'));return;}
  if(mode==='dock'&&game?.status==='active'){selectOperation(game.stage.episode-1);pause(true);}
  else if(mode==='dock'){game=null;mode='hangar';hide();refreshCards();}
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
by('vr-bay').onclick=()=>start(true,null,'dock');
by('walk-bay').onclick=()=>{flatFromGallery=true;start(false,null,'dock');};
by('launch').onclick=()=>report&&!parked?briefing():hangarLaunch(false);by('vr-launch').onclick=()=>hangarLaunch(true);
by('vr-switch').onclick=()=>start(true);
input.onPadMenu=keys=>{
  if(busy||session||document.hidden)return;
  if(mode==='dock'){for(const key of keys)flatBayKey(key==='menu'?'pause':key);return;}
  const root=panel.open?panel:by(stageTesting?'stage-test':'home');
  const preferred=panel.open?panel.querySelector('.primary')||by('panel-close'):stageTesting?root.querySelector('[data-test-episode="'+stage.episode+'"]'):by(by('vr-bay').hidden?'launch':'vr-bay');
  sound.unlock();navigatePad(keys,root,preferred,()=>{if(panel.open)closePanel();else settings();},()=>sound.cue('move'));
};
function pollStandard(){
  if(!session&&!document.hidden&&navigator.getGamepads){
    try{input.pollPad(navigator.getGamepads());}catch(err){if(err.name!=='SecurityError')throw err;}
    const pad=input.device==='pad';if(screen.classList.contains('pad-ui')!==pad)screen.classList.toggle('pad-ui',pad);
  }
  requestAnimationFrame(pollStandard);
}
requestAnimationFrame(pollStandard);
window.addEventListener('pageshow',detectVr);navigator.xr?.addEventListener('devicechange',detectVr);detectVr();
function pause(force=false){
  if(!game||game.status!=='active'||(mode!=='battle'&&!force))return;
  if(mode==='battle')sound.cue('pause');
  if(pendingPropSave)saveFieldState();
  mode='pause';pauseOpenedAt=performance.now();input.setActive(false);sound.pause();accum=0;layout();
  view?.clearAssault();
  if(session){xrScreen='pause';xrPauseRow=0;return;}
  show('pause','SYSTEM / PAUSE','작전 일시정지','<p>'+stage.title+' · '+clock(game.time+game.retryTime)+'</p><div class="panel-actions"><button class="sub-button" id="leave">'+(stageTesting?'테스트 목록':'격납고')+'</button><button class="sub-button" id="pause-controls">조작법</button><button class="sub-button" id="again">재출격</button><button class="sub-button" id="pause-vr">VR로 전환</button><button class="primary" id="resume">전투 재개 '+icon('arrow')+'</button></div>');
  by('pause-vr').onclick=()=>start(true);
  by('resume').onclick=resume;by('again').onclick=()=>start();by('leave').onclick=home;by('pause-controls').onclick=settings;
}
function resume(){
  if(!game||game.status!=='active')return;
  if(!session&&rotateNeeded()){orientation();return;}
  hide();mode='battle';xrScreen='';accum=prevTime=0;heardCall=heardEnemy=null;
  layout();input.setActive(true);sound.unlock();sound.cue('resume');sound.music(missionScore(game));
  if(!session&&!coarse()&&input.device!=='pad')input.capture();
}
by('pause-btn').onclick=()=>pause();
async function home(){
  if(busy)return;busy=true;mode='returning';input.setActive(false);sound.cue('dock');sound.stop();hide();layout();
  try{
    await curtain.cover();game=null;prevTime=accum=0;
    if(flatFromGallery&&!stageTesting){await view.prepareFleetHangar();openDock();}
    else{mode='hangar';layout();refreshCards();if(stageTesting)by('stage-test').querySelector('[data-test-episode="'+stage.episode+'"]').focus({preventScroll:true});}
    curtain.reveal();
  }
  finally{busy=false;}
}
function finishSortie(events){
  const run=game,won=run.status==='won',op=run.stage;
  if(report?.id===run.runId)return;
  report=sortieReport(run,profile.campaign.records[op.episode]?.best,won&&op.episode===15?campaignEnding():null);
  if(won){
    const settle=()=>{
      if(settleAward(storage,profile,run))forgetCheckpoint(storage,op,run.runId);
      else notice('이번 정산은 이 세션에만 기록됩니다.');
      if(parked?.runId===run.runId)parked=null;
      refreshCards();
    };
    if(navigator.locks)navigator.locks.request(profileKey+'.award',settle).catch(settle);
    else settle();
  }
  const fallen=events.some(e=>e.type==='destroy'&&e.boss&&run.units.some(u=>u.id===e.id&&!['ally','neutral','delivery'].includes(u.faction)));
  debriefDelay=won?(fallen||op.episode===15?2.65:1.85):.85;
  input.setActive(false);sound.recover();by('battle').classList.add('aftermath');
}
function result(){
  if(!game||game.status==='active')return;
  const entering=mode!=='result',op=game.stage,won=game.status==='won';
  report??=sortieReport(game,profile.campaign.records[op.episode]?.best,won&&op.episode===15?campaignEnding():null);
  mode='result';debriefDelay=0;by('battle').classList.remove('aftermath');input.setActive(false);
  if(entering){reportDetail=false;sound.cue(won?'won':'lost');}
  layout();bayCard=null;
  if(session){xrScreen='result';return;}
  const retry=!won&&game.checkpointId,next=won&&stageList[op.episode];
  const actions='<div class="panel-actions">'+(next?'<button class="primary" id="debrief-next">다음 작전 준비 · '+String(next.episode).padStart(2,'0')+' '+icon('arrow')+'</button>':'')+
    (retry?'<button id="debrief-checkpoint" class="primary">체크포인트 재개 '+icon('arrow')+'</button>':'')+
    '<button class="'+(!won&&!retry?'primary':'sub-button')+'" id="debrief-retry">'+(won?'재출격':'처음부터')+'</button><button id="debrief-home" class="'+(won&&!next?'primary':'sub-button')+'">'+(stageTesting?'테스트 목록':'격납고 복귀')+'</button></div>';
  show('result',String(op.episode).padStart(2,'0')+'　/　'+(won?'MISSION COMPLETE':'SIGNAL LOST'),report.title,
    reportMarkup(report)+(retry?'<p>'+checkpointName(retry)+'</p>':'')+actions,false);
  if(next)by('debrief-next').onclick=async()=>{await home();selectOperation(next.episode-1);if(mode==='dock')xrPage('brief','open');else if(stageTesting)briefing();};
  by('debrief-retry').onclick=()=>start();by('debrief-home').onclick=home;
  if(retry){by('debrief-checkpoint').onclick=()=>start(false,checkpointRecord(game));by('debrief-checkpoint').focus({preventScroll:true});}
}
function orientation(){
  if(session||!game)return;
  if(rotateNeeded()&&game.status==='active'&&['battle','pause'].includes(mode)){
    if(mode==='battle')pause();portraitPaused=true;
    show('rotate','DISPLAY','기기를 가로로 돌려 주세요','<p>가로로 돌리면 조작 버튼을 펼치고 전투 재개 화면으로 돌아갑니다.</p><button id="rotate-exit" class="sub-button">격납고</button>',false);by('rotate-exit').onclick=()=>{portraitPaused=false;home();};
  }else if(portraitPaused&&!rotateNeeded()){portraitPaused=false;pause(true);}
}
window.addEventListener('resize',orientation);
function saveFieldState(){
  pendingPropSave=false;
  if(!game?.checkpointId||game.status==='won')return;
  lastPropSave=game.time;parked=checkpointRecord(game);
  if(!storeCheckpoint(storage,game,parked)&&!checkpointWriteFailed){checkpointWriteFailed=true;notice('체크포인트가 이 세션에만 저장됩니다.');}
}
window.addEventListener('pagehide',()=>{if(pendingPropSave)saveFieldState();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&pendingPropSave)saveFieldState();
  sound.score.visibility(document.hidden&&!session);
});
function consume(events){
  if(!events.length)return;view.events(events);
  if(profile.haptics)strikeFeedback.play(events,input,session,navigator,performance.now());
  if(game.checkpointId){
    if(events.some(e=>e.type==='propHit'))pendingPropSave=true;
    if(events.some(e=>['checkpoint','service','resupply','zone','destroy','propBreak'].includes(e.type)))saveFieldState();
  }
  for(const e of events){
    if(e.type!=='propBreak'||Math.hypot(e.pos.x-game.actor.x,e.pos.y-game.actor.y,e.pos.z-game.actor.z)<150)sound.event(e,game);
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
    if(e.type==='hurt'){hitUntil=game.time+.22;by('damage-flash').classList.add('on');}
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
  briefRadio.querySelector('img').src=message.image;briefRadio.querySelector('b').textContent=message.speaker;
  briefRadio.querySelector('p').textContent=message.text;briefRadio.style.setProperty('--call-color',message.color);
  
}
const markers=new Map(),radar=by('radar');
for(const {kind,slot,rect:[x,y,w,h]} of glassFootprints){
  const item=document.createElement('i');item.className='glass-space '+kind;if(slot!==undefined)item.dataset.slot=String(slot);
  Object.assign(item.style,{left:x/8+'%',top:y/5+'%',width:w/8+'%',height:h/5+'%'});
  item.hidden=kind==='ally'||kind==='enemy'||kind==='threats';by('visor-layout').append(item);
}
const courseOverlay=new CourseOverlay(by('course'),[...document.querySelectorAll('.glass-space,#vr-switch,#pause-btn,.touch-wing,.touch-flight')]);
const weaponSpaces=by('visor-layout').querySelectorAll('.glass-space.weapon');
let glassLayoutKey='';
function syncSightLayout(){
  if(!view||mode!=='battle')return;
  const touch=screen.classList.contains('touch-play');
  const visor=by('visor-layout'),bounds=visor.getBoundingClientRect(),padding=getComputedStyle(by('marks'));
  const insets=Object.fromEntries(['left','right','top','bottom'].map(side=>[side,parseFloat(padding.getPropertyValue('padding-'+side))||0]));
  const key=[touch,bounds.width,bounds.height,devicePixelRatio,!!session,game?.frame.sensor,...Object.values(insets)].join('/');
  // In an immersive session the DOM HUD is display:none. Its stereo field has its own dimensions.
  if(glassLayoutKey===key||(!session&&(!bounds.width||!bounds.height)))return;
  glassLayoutKey=key;
  const controls=touch?[...document.querySelectorAll('#touch .touch-wing,#touch .touch-flight')].map(el=>el.getBoundingClientRect()).filter(r=>r.width):[];
  const layout=session?cockpitLayout:visorLayout(bounds,{touch,controls,insets});
  view.glass.setLayout(layout);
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
  const script=campaignObjective(run);if(script)return script;
  if(run.task){
    const task=run.task,verb=task.kind==='scan'?'조사':'회수';
    if(run.taskElapsed>0)return task.name+' '+verb+' 중 · '+Math.min(99,Math.floor(run.taskElapsed/task.seconds*100))+'%';
    const altitude=Math.abs(run.actor.y-task.height)>task.vertical?' · 고도 '+Math.round(task.height)+' m':' · '+task.radius+' m 이내';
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
  if(run.story)return campaignObjective(run)||'';
  return run.units.some(u=>u.spec.fieldBoss&&u.hp>0)?'유물 · 호위대장 추적 위험':'유물 · 300 C';
}
function bountyText(){
  if(game?.arrival)return '출격 접근 중 · 주 무장 입력으로 건너뛰기';
  const script=campaignObjective(game);if(script)return script;
  const port=game.nearService&&stage.services.find(s=>s.id===game.nearService);
  if(port&&game.serviceElapsed>0)return '보급 연결 · '+Math.min(99,Math.floor(game.serviceElapsed/port.seconds*100))+'%';
  if(game.time<fieldMessageUntil)return fieldMessage;
  if(port)return '보급 대기 · 기체 정비 완료';
  return game.time-bountyStamp<1.8?'격파 +'+num(bountyAmount)+' C':'';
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
  const p=view.flatContact;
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
    $('#touch [data-act="boost"]').setAttribute('aria-pressed',String(a.glide));
  }
  by('ap').textContent=num(a.hp);by('en').textContent=Math.round(a.en)+' / '+Math.round(a.maxEn);
  const armor=by('ap').parentElement;armor.setAttribute('aria-valuemax',a.maxHp);armor.setAttribute('aria-valuenow',Math.ceil(a.hp));
  bar(by('ap-bar'),a.hp/a.maxHp);bar(by('en-bar'),a.en/a.maxEn);
  const meter=by('en').parentElement,energy=Math.round(a.en);
  meter.classList.toggle('depleted',a.enDepleted);
  meter.setAttribute('aria-valuemax',Math.round(a.maxEn));meter.setAttribute('aria-valuenow',energy);
  meter.setAttribute('aria-valuetext',a.enDepleted?'EN 재시동 중':energy+' EN');
  const bonus=bountyText(),flash=by('bounty-flash');
  flash.hidden=!bonus;if(flash.textContent!==bonus)flash.textContent=bonus;
  const ownImpact=a.stagger>0?a.stability:Math.floor(a.impact),acs=$('.condition .acs');
  bar(by('self-impact'),staggerRatio(a));acs.classList.toggle('overload',a.stagger>0);
  acs.setAttribute('aria-valuemax',a.stability);acs.setAttribute('aria-valuenow',ownImpact);
  by('acs-value').textContent=a.stagger>0?'과부하':ownImpact+' / '+a.stability;
  by('repair').textContent='수리 '+a.repair;by('copilot-status').textContent=run.partner.name+' · '+(run.assistReady>run.time?'EN 보조 '+Math.ceil(run.assistReady-run.time)+'초':'EN 보조 준비');
  updateBossHud(by('boss-hud'),by('boss-row'),run);
  by('mode').textContent=sightModes[sightState(run)];
  const {speed,altitude,heading}=flightTelemetry(run);
  const telemeter=by('flight-telemetry'),reading='속도 '+speed+' km/h · 고도 '+altitude+' m · 방위 '+String(heading).padStart(3,'0')+'°';
  if(telemeter.textContent!==reading)telemeter.textContent=reading;
  by('motion').textContent=a.enDepleted?'EN 재시동':a.qb>0?'QUICK BOOST':a.abPhase==='charge'?'AB 충전 '+Math.round(a.abCharge*100)+'%':a.ab?'AB 출력 '+Math.round(a.abOutput*100)+'%':a.abCooldown>0?'AB 재점화 '+a.abCooldown.toFixed(1)+'초':a.poweredClimb?'상승 추진':!a.grounded?'AIR':a.glide?'BOOST':'WALK';
  const warning=warnText();if(warning!==lastWarning){by('warning').textContent=warning;lastWarning=warning;}
  $('.glass-space.threats').hidden=by('boss-hud').hidden&&!warning;
  refreshComms();if(run.time>hitUntil)by('damage-flash').classList.remove('on');
  const checklist=missionChecklist(run),summary=checklist.map(row=>(row.state==='done'?'완료':row.state==='active'?'진행':'대기')+' '+row.label+(row.state==='active'&&row.total>1?' '+row.current+'/'+row.total:'')).join(' · ');
  if(by('operation-progress').textContent!==summary)by('operation-progress').textContent=summary;
  const prompt=Object.entries(view.glass.shortcuts).map(([id,key])=>key+' '+({repair:'리페어',ab:'돌입',qb:'회피',fly:'상승'})[id]).join(' · ');
  if(by('tip').textContent!==prompt)by('tip').textContent=prompt;
  [...by('arsenal').children].forEach((m,i)=>{
    const w=run.frame.weapons[i],state=run.mounts[i],display=mountReadout(w,state,run);
    bar(m.querySelector('i'),display.ready);m.querySelector('kbd').textContent=view.weaponKeys[i];
    m.dataset.mode=state.mode;m.querySelector('small').textContent=slots[i]+' · '+display.detail;
    const touch=by('touch').querySelector('[data-act="w'+i+'"]');
    touch.style.setProperty('--ready',Math.round(display.ready*100)+'%');touch.style.setProperty('--heat',Math.round(state.heat*100)+'%');
    touch.dataset.mode=state.mode;touch.querySelector('small').textContent=display.compact;
    touch.setAttribute('aria-label',slots[i]+' '+w.name+' '+display.detail);
  });
  const contact=view.courseContact||missionContact(run);
  const radarLabel='레이더 반경 '+rangeLabel(radarRange(a,contact))+(contact?' · '+contact.name+' '+rangeLabel(contact.distance):'');
  if(radar.getAttribute('aria-label')!==radarLabel)radar.setAttribute('aria-label',radarLabel);
  if(t&&!targetOverlay.hidden){
      const el=targetOverlay;
      el.classList.toggle('course-target',t.id===contact?.id);
      el.querySelector('span').textContent=t.id===contact?.id?'':Math.round(run.targetDistance)+' m';
      const meter=el.querySelector('.target-acs'),ratio=staggerRatio(t);bar(meter.firstElementChild,ratio);
      meter.setAttribute('aria-valuenow',Math.round(100*ratio));meter.classList.toggle('overload',t.stagger>0);
      const tactic=targetTactic(t,a);
      el.querySelector('small').textContent=(t.id===contact?.id?'':t.spec.name+' · ')+Math.ceil(t.hp/t.maxHp*100)+'%'+(tactic?' · '+tactic:'');
  }
  for(const e of run.units){
    const courier=e.type==='courier';
    dot(e.id,e.hp>0&&!e.departed&&e!==t&&e.id!==contact?.id?e:null,e.center+e.radius+.7,courier?'courier':'',courier?'운반기':e.faction==='delivery'?'배송기':e.faction==='ally'?'◇':'⌄');
  }
  for(const z of stage.zones)dot(z.id,run.zones.has(z.id)||!receivesSignal(a,z)?null:{...z,y:0},6,'relic','◇ '+(stage.episode===1?relicSignal(run):z.name));
  courseOverlay.draw(contact,contact&&view.courseBearing(contact.anchor));
}
function xrRows(){
  const a=game.actor;
  if(xrScreen==='settings')return cockpitOptionRows(xrScreen,xrSettingRow,profile,view?.frameReadout?.());
  if(xrScreen==='pause'||xrScreen==='help')return cockpitOptionRows(xrScreen,xrPauseRow,profile);
  return [(game.hard?'HARD':'SOFT')+' LOCK  /  '+(game.target?game.target.spec.name+' '+Math.round(game.targetDistance)+' m':a.ab?'어설트 부스트':'표적 탐색'),
    'AP '+num(a.hp)+'    EN '+Math.round(a.en)+'    수리 '+a.repair+'    '+game.partner.name,
    game.bosses.length?game.bosses.map(bossReadout).join('  /  '):routeOrder(game),
    warnText()||(game.zones.has('relic')?'유물 회수 완료':relicSignal(game)),
    game.time<10?'메뉴 · 왼손 ≡ 또는 Y 0.6초':'우수 / 좌수 트리거    우견 / 좌견 그립',bountyText()];
}
function xrPage(name,cue){
  if(xrScreen!==name)walking.clear();
  xrScreen=name;bayCard=null;
  if(name==='settings')xrSettingRow=0;
  if(name==='menu')bayMenuRow=0;
  if(name==='fleet')fleetRow=Math.max(0,frameOrder.indexOf(inspected??profile.frame));
  if(cue)sound.cue(cue);
}
function openDock(index){
  if(Number.isInteger(index))selectOperation(index);
  mode='dock';input.setActive(false);accum=prevTime=0;bayDeparture=null;inspected=null;
  hide();xrPage('dock','dock');layout();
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
  bayCard=null;
}
function activateBay(action){
  if(!action||busy||bayDeparture||!(mode==='dock'||mode==='result'))return;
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
  if(action==='fleet')xrPage('fleet','open');
  else bayInput([action==='restart'?'prev':action]);
}
function visitBerth(berth){
  if(!berth)return;
  view.missionBay.visit(berth);xrPage('dock','step');
}
function leaveFlatDock(){
  flatFromGallery=false;walking.clear();view?.leaveMissionBay();xrScreen='';bayDeparture=null;
  if(game?.status==='active'){selectOperation(game.stage.episode-1);pause(true);return;}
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
  xrPage('launch','confirm');
}
function bayModel(){
  if(bayCard)return bayCard;
  bayCard=bayDispatch({screen:xrScreen,stage,profile,frame:inspected&&['service','specs'].includes(xrScreen)?fittedFrame(inspected,profile.levels[inspected]):hangarFrame,report,
    detail:xrScreen==='result'?reportDetail:briefDetail,specPage:xrSpecPage,stageRow:xrStageRow,
    settingRow:xrSettingRow,menuRow:bayMenuRow,fleetRow,fleetPage:Math.floor(fleetRow/operationPageSize),
    parked,retry:game?.checkpointId,active:game?.status==='active',serviceRow,serviceNotice,flat:!session});
  if(!session&&['operations','service','specs','brief','checkpoint','settings','menu'].includes(xrScreen)){
    const k=input.device==='pad'?['A','B','십자키']:coarse()?['선택','뒤로','화살표']:['Enter','Esc','방향키'];
    bayCard.footer=xrScreen==='brief'?k[0]+'  출격　·　'+k[1]+'  작전 목록':
      xrScreen==='checkpoint'?k[0]+'  기록에서 재개　·　'+k[1]+'  브리핑':
      xrScreen==='operations'?k[2]+'  작전 선택　·　'+k[0]+'  브리핑':
      xrScreen==='specs'?k[2]+'  페이지　·　'+k[1]+'  정비 단말':k[2]+'  항목 선택　·　'+k[0]+'  결정　·　'+k[1]+'  복귀';
  }
  return bayCard;
}
function bayInput(keys){
  if(!keys.length||bayDeparture||busy)return;
  const has=k=>keys.includes(k),vertical=has('up')?-1:has('down')?1:0;
  const step=vertical||(has('prev')?-1:has('next')?1:0);
  if(mode==='result'){
    if(has('settings')||has('left')||has('right')){
      reportDetail=!reportDetail;bayCard=null;sound.cue('step');return;
    }
    if(has('back')||has('cancel')||has('pause')){openDock();return;}
    if(has('confirm')&&report.won){openDock(stageList[report.episode]?report.episode:undefined);return;}
    if(has('prev')||(!report.won&&has('confirm'))){
      const saved=has('confirm')?checkpointRecord(game):null;
      openDock();departure(saved);
    }
    return;
  }
  const gallery=view?.missionBay;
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
        selectOperation(game.stage.episode-1);view.leaveMissionBay();resume();
      }else xrPage(choice,'open');
    }
    return;
  }
  if(xrScreen==='settings'){
    if(has('back')||has('cancel')){xrPage('menu','back');return;}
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
  if(step){xrSettingRow=(xrSettingRow+step+cockpitSettings.length)%cockpitSettings.length;bayCard=null;sound.cue('step',step);return;}
  const direction=keys.includes('left')?-1:keys.includes('right')||keys.includes('confirm')?1:0;
  if(direction){const [key,value]=changeCockpitSetting(profile,xrSettingRow,direction);setOption(key,value);if(key!=='muted')sound.cue('confirm');}
}
function xrMenu(keys){
  if(!keys.length)return;
  if(mode==='dock'||mode==='result'){bayInput(keys);return;}
  if(keys.includes('pause')){
    if(mode==='battle')pause();
    else if(xrScreen==='pause')resume();
    else if(mode==='pause'&&game?.status==='active')xrPage('pause','back');
    return;
  }
  const vertical=keys.includes('up')?-1:keys.includes('down')?1:0;
  if(xrScreen==='pause'){
    if(vertical){xrPauseRow=(xrPauseRow+vertical+pauseChoices.length)%pauseChoices.length;sound.cue('step',vertical);return;}
    const choice=keys.includes('confirm')?pauseChoices[xrPauseRow][0]:keys.includes('settings')?'settings':
      keys.includes('prev')?'help':keys.includes('next')?'exit':keys.includes('back')?'dock':keys.includes('cancel')?'resume':null;
    if(choice==='resume')resume();
    else if(choice==='exit'){sound.cue('back');session?.end().catch(()=>{});}
    else if(choice==='dock')openDock();
    else if(choice)xrPage(choice,'open');
  }else if(xrScreen==='settings'){
    if(keys.includes('back')||keys.includes('cancel'))xrPage('pause','back');
    else adjustXR(keys,vertical||(keys.includes('prev')?-1:keys.includes('next')?1:0));
  }else if(xrScreen==='help'&&(keys.includes('confirm')||keys.includes('back')||keys.includes('cancel')))xrPage('pause','back');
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
function presentLoading(){
  prevTime=0;const flight=loadingFlight;
  if(!flight)return;
  try{
    if(flight.preview){const preview=flight.preview;flight.preview=null;view.draw(preview.run,0,0,false);preview.resolve();}
    if(session&&renderer?.xr.isPresenting&&loading.card){
      if(view)view.drawLoading(loading.card);else loadingSeat.draw(renderer,loading.card);
      flight.present();
      if(flight.decoded&&!flight.artAt){flight.artAt=performance.now();flight.illustrated(flight.artAt);}
    }
  }catch(err){flight.cancel(err);}
}
function frame(stamp){
  const blurred=session?.visibilityState==='visible-blurred';
  if(blurred||session?.visibilityState==='hidden'){
    if(mode==='battle')pause();
    prevTime=accum=0;
    if(!blurred)return;
  }
  if(mode==='loading')return presentLoading();
  if(mode==='hangar'||(!game&&mode!=='dock')){prevTime=0;return;}
  const raw=prevTime?Math.max(0,(stamp-prevTime)/1000):1/60;prevTime=stamp;
  const dt=blurred?0:Math.min(.12,raw);
  let bayMotion;
  if(session&&!blurred){
    const state=input.readXR(session);
    if(mode==='dock'||mode==='result'){
      // The panel resolves a trigger against that hand's current XR pose after locomotion.
      if(state.menu.length)bayInput(state.menu.filter(key=>key!=='confirm'));
      bayMotion={x:state.x,forward:state.z,turn:state.aimX,tilt:state.aimY};
    }else xrMenu(state.menu);
    if(mode==='loading')return presentLoading();
  }
  if(mode==='dock'||(session&&mode==='result')){
    const board=bayModel();
    if(bayDeparture){bayDeparture.progress=Math.min(1,bayDeparture.progress+dt/bayDeparture.seconds);board.departure=bayDeparture.progress;}
    view.drawMissionBay(board,dt,session?bayMotion:walking.sample(input.pad));
    if(session&&!blurred)activateBay(view.missionBay?.pointers.action);
    if(!session)walking.show(xrScreen,view.missionBay?.focus,briefDetail);
    if(bayDeparture?.progress>=1){const record=bayDeparture.record;bayDeparture=null;start(false,record);}
    return;
  }
  if(mode==='battle'){
    if(flightSamples&&raw>0&&!document.hidden&&game.time>.4&&!game.arrival){
      flightSamples.frame(stage.episode,session?'xr':coarse()?'touch':'desktop',profile.quality,Boolean(game.actor.ab),raw*1000,session?.frameRate,session?view.stereoCalls:null);
    }
    accum=Math.min(.20,accum+dt);
    while(accum>=1/60 && game.status==='active'){
      if(session)flightPose.beforeStep(game);
      const i=input.sample(1/60);
      if(game.arrival){
        if(sampleArrival(game,1/60)||arrivalSkip||game.arrival.age>.35&&i.fire[0]){finishArrival(game);by('arrival-skip').hidden=true;by('battle').classList.remove('approach-film');arrivalSkip=false;sound.stopVoice();view.resetCamera=true;input.clear();nextHud=0;}
      }else game.step(i,1/60);
      input.hard=game.hard;accum-=1/60;
    }
    sound.listener(game,session?view.renderer.xr.getCamera().cameras[0]?.matrixWorld.elements:null);
    consume(game.drain());
    sound.assault(game.status==='active'?game.actor:null,game.frame.assaultSpeed);
    if(game.status==='active'){
      sound.updateScore(game);
      if(pendingPropSave&&game.time-lastPropSave>=.7)saveFieldState();
    }
    heardEnemy=receiveRadio(game.comms.enemy.current,heardEnemy,'enemy');
    heardCall=receiveRadio(game.comms.current,heardCall,'ally');
    if(game.arrival&&!session)refreshComms();
  }
  if(mode==='battle'||session){
    const keys=session?['RT','LT','RG','LG']:coarse()&&input.device!=='pad'?['우수','좌수','우견','좌견']:[0,1,2,3].map(i=>bindingLabel('w'+i));
    const device=session?'xr':input.device==='pad'?'pad':coarse()?'touch':'key';
    const order=sightSlotOrder(device,input.bindings);
    if(view.glass.mountOrder!==order){
      view.glass.mountOrder=order;view.glass.dirty=true;
      order.forEach((slot,q)=>{weaponSpaces[q].dataset.slot=slot;});
    }
    view.glass.shortcuts=flightShortcuts();view.glass.notice=bountyText();
    view.weaponKeys=keys;
    if(session&&debriefDelay>0)view.shadeScene(view.scene,1-debriefDelay/.34);
    const chassis=session?flightPose.sample(game,mode==='battle'?accum*60:null):null;
    view.draw(game,mode==='battle'?dt:session?dt:0,raw,!xrScreen&&!debriefDelay,chassis);
    if(!session&&!debriefDelay&&mode==='battle')projectTarget(game);
    if(debriefDelay>0){debriefDelay=Math.max(0,debriefDelay-dt);if(debriefDelay===0){result();return;}}
    if(session){view.hudXR(xrRows(),!!xrScreen);view.radioXR(xrScreen?null:game.comms.current);}
    if(!session&&game.time>=nextHud){refreshHud();nextHud=game.time+.034;}
  }
}
function updateOperation(){
 by('operation-code').textContent=missionCode+' ▾';by('operation-select').setAttribute('aria-label','작전 선택 · '+stage.title);
by('mission-title').innerHTML=stage.english.join('<br>').replace(/\.$/,'<em>.</em>');
$('.hero-copy h2').textContent=stage.title;$('.hero-copy p').innerHTML=stage.summary.join('<br>');
$('.location span').textContent=stage.place;$('.mission-hud .micro').textContent=missionCode+' / '+stage.area;
$('.hero-art').style.backgroundImage=stage.episode===1?'':'url("'+stage.openingArt+'")';
}
function selectOperation(index){
 const next=stageList[index];if(!next)return;
 if(stage!==next){
   stage=next;sceneReady=null;prepared.world=prepared.assets=0;
   missionCode='MISSION '+String(stage.episode).padStart(2,'0');briefDetail=false;
   parked=loadCheckpoint(storage,stage,profile.paidRuns);const url=new URL(location.href);url.searchParams.set('stage',stage.id);history.replaceState({},'',url);
 }
 xrStageRow=index;updateOperation();refreshCards();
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
by('operation-select').onclick=operations;
by('arrival-skip').onclick=()=>{arrivalSkip=true;};
window.addEventListener('keydown',e=>{if(mode==='battle'&&game?.arrival&&['Enter','Space'].includes(e.code)){e.preventDefault();arrivalSkip=true;}});
updateOperation();refreshCards();setSound();
if(stageTesting){
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='./assets/ui/stage-test.css';document.head.append(sheet);
  document.title='전장 테스트 · 슈퍼 AI 대전';
  testReceipt=mountStageTest(by('stage-test'),stageList,(index,xr)=>{if(!busy){selectOperation(index);start(xr);}},flightSamples);
  layout();
}
