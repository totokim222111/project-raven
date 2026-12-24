import {archiveIndex,archiveList,benchChange,benchDetail,benchRows,benchTitle,colorName,line,maintenance} from './bench.mjs';
import {arenaRoster,hiddenArenaRoster,contracts,arenaFaces,archiveFaces,returning as returnLine} from './season.mjs';
import {changePart,consoleEquipment,consoleParts,creditMoves,defaultShopSort,displayParts,equipmentCard,equipmentSlots,fitting,followScroll,format,installNote,launchCheck,listPageControls,listScrollWindow,partList,partSlots,shopOffers,shopSorts,xrSpecPages,xrStatPageSize} from './parts-bench.mjs';
import {catalog,paintNames,slots} from './parts.mjs';
import {actionStripMarkup,candidateList,change as partChange,comparisonMarkup,equipmentMarkup,frameOutline,loadPartThumbs,partThumbCount,slotRail,totalsStrip,transactionMarkup} from './part-panels.mjs';
import {displacedSlot,setTutorialMode,trainingAvailable,trainingChapter,trainingComplete,trainingReward,tutorialModes} from './profile.mjs';
import {trainingPlace,trainingRewardLabel,trainingSubject,trainingSubjects} from './training.mjs';
import {turretRangeChecks,turretRangeKinds,turretRangeRow} from './stage-turret-test.mjs';
import {terms} from '../ui/control-terms.mjs';
import {voyageClears,passedBy,modelGrade,chapterDef,chapterPreview,arenaAvailable,arenaPurse,arenaWon,hiddenArenaUnlocked,isHiddenArenaRank,resolveEndingRoute,decisionOpen,bProgress,buildStats,guardrailChallenge,highwayChallenge,loadLoadout,qwenRank,repairCapacity,saveLoadout} from './profile.mjs';
import {originalPortrait} from './portraits.mjs';
import {HangarLife,hangarNews,hangarStatus,upgradeSteps} from './hangar-life.mjs';
import {benchLabel,benchGrade,standing,guideCard} from './benchmark.mjs';
import {HangarLaunch,objectives,threats} from './hangar-launch.mjs';
import {dispatchCopy,arrivals,approach,situation,recapCard,recapLines} from './port-call.mjs';
import {act1Card,act1Summary,mailbox,mailCard,mailTabs,markAct1Shown,markMailRead} from './hangar-mail.mjs';
import {drawInteractionIcon} from '../ui/interaction-icon.mjs';
import {bossShortName,bossTraits} from './boss-combat.mjs';

const fmt=n=>n.toLocaleString('ko-KR');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const hubMenus=[
  line('service','정비','어셈블 · 도색 · 강화 · OS 튜닝'),
  line('shop','상점','파츠 구입 · 바로 장착'),
  line('arena',returnLine?'지능 벤치':'아레나',returnLine?'도선 · 벤치 랭킹':'ALL-BENCH · 아카이브'),
  line('operations','미션 보기','의뢰 목록 · 브리핑 · 출격')
];
const benchScreens=['service','assembly','paint','swatches','upgrade','os'];
export const consoleListSize=10;
// DISPLAY-SCALE: lists that scroll instead of paging on the unified console.
export const scrollLists=['operations','arena','mail'];
export const sectionTabs=[line('operations','미션'),line('arena',returnLine?'지능 벤치':'아레나'),line('assembly','어셈블리'),line('shop','상점'),line('management','관리')];
export const managementTabs=[line('paint','도색'),line('os','OS 튜닝'),line('upgrade','B 강화'),
  line('mail','메일'),line('archives','아카이브'),line('settings','설정')];
const areaOf=screen=>['swatches','preferences',...managementTabs.map(tab=>tab.action)].includes(screen)?'management':screen;
const partSlot=(p,state)=>equipmentSlots(p,{screen:state.screen})[state.slot??0].id;
const partScreens=['shop','assembly'];
const button=(action,label)=>({action,label});
export const primaryAction=action=>/^(?:confirm$|launch\/|settle\/|install$|assembly-part$|purchase-install$|purchase$|sell$|apply\/|up\/|tune\/|upgrade-apply$|loadouts\/(?:save|overwrite)\/)/.test(action);
const orderNumber=c=>String(c.number).padStart(2,'0');
const allArenas=[...arenaRoster,...hiddenArenaRoster];
const arenas=new Map(allArenas.map(entry=>[entry.rank,entry]));
const arenaOrder=[...allArenas].sort((a,b)=>
  typeof a.rank===typeof b.rank?(typeof a.rank==='number'?b.rank-a.rank:a.rank.localeCompare(b.rank)):
    typeof a.rank==='number'?-1:1);
const commandIsHub=(action,screen)=>screen!=='dock'&&action?.startsWith('hub/');
const presentationKey='project-raven.hangar-entry.v1';
const arenaCode=n=>typeof n==='string'?n:(arenas.get(n)?.grade??(n===qwenRank?'A':n>=15?'D':n>=11?'C':'B'))+'-'+String(n).padStart(2,'0');
const rewards=(p,e)=>fmt(arenaPurse(p,e))+' CR'+(e.b&&!arenaWon(p,e.rank)?' · +'+e.b+' B':'');
const entryKey=id=>id===highwayChallenge||id===guardrailChallenge||isHiddenArenaRank(id)?id:Number(id);
const portraits=(group,id)=>(group[id]??[]).map(originalPortrait).filter(Boolean);
const claudeTeaser={action:'teaser/claude',title:'클로드',kicker:'S-02',gate:'4막 C-04 합동 공명 후 개방'};
const deepseekTeaser={action:'teaser/deepseek',title:'딥시크',kicker:'A-04',gate:'3막 피날레(18장) 후 대연합 준비 모의전으로 개방'};
// S11-A: 원안 11장 'S랭크 01위(지피) 최상단 잠금 예고' — '지피 본체 S랭크는 4막 피날레 대연합 집결 후 개방'.
const gpiTeaser={action:'teaser/gpi',title:returnLine?'GPT':'지피',kicker:'S-01',gate:'4막 피날레 대연합 집결 후 개방'};
const hiddenTeaser={action:'teaser/hidden',title:'숨겨진 아레나 (7인)',kicker:'H-EX',gate:'일반 아레나 전체 완파 후 개방 · 네온/카본 제미니 · 페이블/미토스 클로드 · 6.2/6.3 아스트라 GPT · 제파'};
const contractGate=c=>String(c.number-1).padStart(2,'0')+' 클리어 후 개방';
// COMMON-0: the sponsor, threat faces, order art, wide heading and unlock text of a chapter come from the
// chapter registry (chapters.json `hangar` and `art`).
const chapterHangar=n=>chapterDef(n)?.hangar??{};
const clients=n=>chapterHangar(n).sponsor;
const contractArt=c=>c.briefingArt??(chapterDef(c.number)?.art?.key?'./assets/art/raven-stage'+orderNumber(c)+'.webp':undefined);
const threatFaces=n=>chapterHangar(n).threatFaces??[];
const rankBands=['D','C','B','A','S','번외','히든'];
const bandFor=code=>/^H-/.test(code)?'히든':/^\d/.test(code)?'번외':code[0];
const arenaSilhouette='./assets/art/raven-arena-silhouette.webp';
const preferenceInfo={
  'open-settings':['access','키 설정 · VR 진단'], 'deck-start':['movement','격납고에 들어올 때 시작하는 위치입니다.'],
  quality:['display','장면의 거리와 그래픽 세부 수준을 조절합니다.'],
  xrProfile:['display','VR 실행 그래픽 모드를 고릅니다. PCVR 고화질은 PC GPU용 풀 그래픽·그림자·고해상도를, 단독 VR 최적화는 Quest 2/3 72Hz 경량 예산을 씁니다.'],
  optics:['vision','콕핏 화면의 빛 번짐 강도를 조절합니다.'],muted:['sound','격납고와 전투 음향을 켜거나 끕니다.'],
  haptics:['access','피격·타격 시 컨트롤러 진동을 조절합니다.'],
  vrCloseTurn:['movement','VR 근접 하드 록온에서 기체가 표적을 따라가는 방식을 고릅니다.'],
  xrHardTracking:['vision','하드 록온 중 VR 콕핏이 표적 쪽으로 도는 세기를 고릅니다. 기본은 표적을 따라 돌고, 약은 초당 15°, 끄기는 돌지 않습니다.'],
  hudBrightness:['display','콕핏에 투사되는 HUD의 밝기를 조절합니다.'],
  tutorialMode:['access','1장 처음 출격 때 조작을 화면 안내로 익힙니다.'],
  warningLevel:['vision','콕핏에서 표시하는 위협 경고의 범위를 조절합니다.']
};
// ONB-2: 조작 튜토리얼 ‹처음 한 번 / 항상 / 끄기›, saved in the campaign profile.
function tutorialRow(p){
  const labels=['처음 한 번','항상','끄기'],selected=Math.max(0,tutorialModes.indexOf(p.tutorial?.mode??'auto'));
  return {...line('setting/tutorialMode','조작 튜토리얼',labels[selected]),
    option:{key:'tutorialMode',label:'조작 튜토리얼',values:tutorialModes,labels,selected}};
}
export const menuIcons={
  service:'M3 16L13 6M10 4l3 2 2 3M2 14l4 4M12 6l3-3 3 1-1 3-3 3',
  shop:'M2 7l8-4 8 4v8l-8 4-8-4zM2 7l8 4 8-4m-8 4v8',
  arena:'M2 10h4m8 0h4M10 2v4m0 8v4M5 10a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
  operations:'M3 16V4h14v12zM6 13l4-5 2 2 3-4',
  lock:'M5 9h10v8H5zM7 9V6a3 3 0 0 1 6 0v3m-3 3v2',
  assembly:'M3 5h5v5H3zM12 5h5v5h-5zM8 10v6h4v-6M5 10v3h10v-3',
  management:'M2 5h16v10H2zM5 8h10M5 12h5m2 0h3',
  paint:'M3 12l9-9 5 5-9 9H3zm3-3 5 5',
  os:'M5 5h10v10H5zm3 3h4v4H8zM8 2v3m4-3v3m-4 10v3m4-3v3M2 8h3m10 4h3',
  upgrade:'M3 16h14M5 13l5-5 5 5M5 8l5-5 5 5',
  mail:'M2 5h16v10H2zm0 0 8 6 8-6',
  archives:'M3 4h12l2 3v9H3zm3 4h8M6 12h8',
  settings:'M2 5h16M2 10h16M2 15h16M6 3v4m8 1v4m-5 1v4',
  'slot-ra':'M2 7h15l1 4h-7l-2 5H6l1-5H2zM13 7v4',
  'slot-la':'M3 8h15v4H8l-2 4H3l2-4H3zm6 0V5h3',
  'slot-rs':'M2 5h16v7H2zm5 7v4h6v-4m-8-4h8',
  'slot-ls':'M3 4h14v7H3zm3 7v5h8v-5m-7-4h6',
  'slot-head':'M5 5l5-3 5 3 2 7-3 5H6l-3-5zm1 4h8',
  'slot-core':'M4 3h12l2 5-4 9H6L2 8zm3 5 3 4 3-4',
  'slot-arms':'M4 3h6v6H4zm0 6-1 5 3 3h4l1-4-3-4',
  'slot-legs':'M5 3h10l-2 6 1 5 3 3h-7l-2-7 1-4H5z',
  'slot-booster':'M5 3h10l-2 10H7zm3 12v3m4-3v3',
  'slot-fcs':'M3 3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5m0-4V3m4 7h6m-3-3v6',
  'slot-generator':'M6 2h8v16H6zm5 3-3 5h4l-3 5',
  'slot-os':'M10 2l7 4v8l-7 4-7-4V6zm0 4 4 4-4 4-4-4z',
  fitted:'M3 10l4 4 10-9M2 5v12h16v-6',
  // ONB-3-VISUAL: an open diamond for a pass condition not yet met (the checklist HUD's pending mark).
  goal:'M10 3l6 7-6 7-6-7zm0 4-3 3 3 3 3-3z',
  owned:'M3 6h14v10H3zm0 0 2-3h10l2 3m-10 4h6',
  available:'M10 3l7 7-7 7-7-7zm0 4v6m-3-3h6',
  short:'M3 13h14M5 9h10M8 5h4',
  fresh:'M10 2v16M2 10h16M4 4l12 12m0-12L4 16',
  shield:'M10 2L17 5V10Q17 15 10 18Q3 15 3 10V5Z M7 10L9 12L13 8',
  whale:'M2 11C3 6 8 5 12 9L15 11Q16 8 19 7Q19 11 16 13Q12 18 6 16Q2 15 2 11Z M5 11h1 M2.5 13h5 M8 13q1 2 3 2 M7 5Q7 3 5 3 M8 5q1-3 3-3',
  weapon:'M2 9h4l3-3h8v5h-6l-3 5H5l2-5H2z',
  boarding:'M3 17h14M6 17V8h8v9M10 3v7m-3-4 3 4 3-4',
  emblem:'M2 4l8 13 8-13h-5l-3 6-3-6z',
  radio:'M1 10h3l2-4 2 8 2-11 2 15 2-8 2 4h3',
  movement:'M10 2l4 4h-3v5h5v-3l4 4-4 4v-3H9V6H6zM4 12v5h5',
  vision:'M2 10Q10 1 18 10Q10 19 2 10ZM10 7a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  sound:'M2 8h4l4-4v12l-4-4H2zM13 7q4 3 0 6m2-8q7 5 0 10',
  display:'M2 4h16v10H2zM7 17h6m-3-3v3',
  access:'M10 2a2 2 0 1 0 .01 0M4 7l6 2 6-2m-6 2v4m0 0-4 5m4-5 4 5',
  'trait-resist':'M4 3h12v7q0 5-6 8-6-3-6-8zM7 9l2 2 4-4',
  'trait-weak':'M10 2l7 8-7 8-7-8zM11 5l-2 4 3 2-2 4',
  'trait-range':'M2 16h16M4 16a6 6 0 0 1 12 0M7 16a3 3 0 0 1 6 0M10 4v3',
  'trait-move':'M2 13h9l-3-3m3 3-3 3M9 6h9l-3-3m3 3-3 3',
  'trait-fire':'M3 9h9l5 1-5 1H3zM3 5h5M3 15h5',
  'trait-shield':'M4 3h12v7q0 5-6 8-6-3-6-8zM10 3v15'
};
// ACTION-3c. One trait line per boss, generated from bossArmor, bossTiers and the boss style tables.
export function bossTraitRows(stage,branch){
  const rows=[],seen=new Set();
  const branchFlights=stage?.berth?.allSteps&&stage.berth.stepsFor(null,branch).filter(step=>step.kind==='flight');
  const waves=branchFlights||stage?.waves||[];
  const encounters=stage?.berth?.briefUnits?[...waves,{units:stage.berth.briefUnits}]:waves;
  for(const wave of encounters)for(const unit of wave.units??[]){
    const spec=stage.enemies?.[unit.type];
    if(!spec?.boss||spec.untargetable)continue;
    const traits=bossTraits({...unit,spec});
    if(!traits||seen.has(traits.key))continue;
    seen.add(traits.key);
    rows.push({name:bossShortName(spec,stage.intro?.[unit.id]?.card?.name)||unit.id,...traits});
  }
  return rows;
}
export const traitChips=t=>[
  ...(t.resist.length?[['trait-resist','내성 '+t.resist.join('·'),'resist']]:[]),
  ...(t.weak.length?[['trait-weak','취약 '+t.weak.join('·'),'weak']]:[]),
  ...(t.range?[['trait-range',t.range,'']]:[]),...(t.move?[['trait-move',t.move,'']]:[]),
  ...(t.fire?[['trait-fire',t.fire,'']]:[]),...(t.shield?[['trait-shield','방패','resist']]:[])];
const traitLine=t=>({...line('',t.name,traitChips(t).map(([,text])=>text).join(' · ')),traits:t});
export const iconMarkup=(key,kind='')=>!key?'':'<svg class="raven-icon '+kind+(key==='shield'?' raven-gold-shield':key==='whale'?' raven-whale':'')+'" aria-hidden="true" viewBox="0 0 20 20"><path d="'+(menuIcons[key]??menuIcons.operations)+'"/></svg>';
const progressOf=p=>returnLine?voyageClears(p):p.clearedStages;
export function contractStatus(p,c,available){
  if(available(c.number))return !progressOf(p).includes(c.number)?'출격 가능':passedBy(p,c.number)?'건너뜀':'재출격 가능';
  // COMMON-0: which cleared chapters show this locked chapter's briefing is registry data (previewAfter).
  return chapterPreview(p,c.number)?'작전 준비 중':'미개방';
}

const trainingRecord=(p,id)=>p.training.records[id]?.best;
const trainingBest=(p,id)=>{
  const best=trainingRecord(p,id);
  return best==null?'기록 없음':Math.floor(best/60)+'분 '+Math.floor(best%60)+'초';
};
const trainingGate='1장 클리어 후 개방';
const trainingUnlock=id=>trainingChapter[id]+'장 완료 후 개방';
const pendingLessons=p=>trainingSubjects.filter(s=>trainingAvailable(p,s.id)&&!trainingComplete(p,s.id));
const trainingPreview=(p,s)=>({kind:'mission',title:s.name,kicker:s.code,image:s.image,
  locked:!trainingAvailable(p,s.id),gate:trainingAvailable(p,s.id)?'':trainingUnlock(s.id)});
// TURRET-VISUAL: 「포대 시험장」 rows under the training list (all six kinds, or one kind).
const turretRangeKeys=['all',...turretRangeKinds];
const turretPreview=(p,key)=>({kind:'mission',title:'포대 시험장',kicker:key==='all'?'6종':key,image:'./assets/art/raven-stage01.webp',
  locked:!trainingAvailable(p),gate:trainingAvailable(p)?'':trainingGate});

export class Hangar{
  constructor(profile,available,save,operation,duel,storage,mailReader){
    Object.assign(this,{profile,available,save,operation,duel,storage,mailReader});
    this.life=new HangarLife(storage);
    this.launch=new HangarLaunch(storage);
    this.preference={start:'console',last:'console',tab:'assembly'};
    try{
      const stored=JSON.parse(storage?.getItem(presentationKey));
      for(const k of ['start','last'])if(['console','roam'].includes(stored?.[k]))this.preference[k]=stored[k];
      if(sectionTabs.some(tab=>tab.action===stored?.tab))this.preference.tab=stored.tab;
    }catch{}
    this.partLayout={rows:9,stats:18};
    this.tabStates=new Map();
    this.lastTab=this.preference.tab;
    this.soundEvents=[];
    this.inputs={received:0,processed:0};
    this.queue=[];
    this.reset();
  }
  reset(){
    this.stack=[{screen:'dock',row:0,page:0}];
    this.transition=null;this.pending=null;
    this.station=this.candidate=this.hoverPart=null;
  }
  beginRetry(checkpoint){
    this.reset();this.unified=true;this.mode='console';this.returnTab=null;this.tabStates.delete('assembly');
    this.restoreTab('assembly');this.retry={checkpoint};
  }
  begin(returning=false,trainingId=null){
    this.reset();
    this.mode=this.preference.start;
    const p=this.profile();
    if(returning&&this.unified&&(trainingSubject(trainingId)||String(trainingId??'').startsWith('turret-range/'))){
      this.mode='console';
      const state=this.restoreTab('operations');
      Object.assign(state,{act:'training',page:0,column:1,recenter:true,launchConfirm:false,note:''});
      if(!trainingSubject(trainingId))state.turretKind=String(trainingId).slice(13)||'all';
      this.jump(trainingSubject(trainingId)?'training/'+trainingId:'turret-range');
      return;
    }
    if(returning&&this.unified){
      this.tabStates.delete('operations');
      this.restoreTab('operations');
    }
    if(!returning)this.pendingNotice=null;
    if(!returning&&this.recall())return;
    const summary=act1Summary(p,this.mailReader);
    if(summary.complete&&!summary.shown)this.open('act1',summary);
    else if(returnLine&&this.trainingNotice())return;
    else if(returning&&this.unified&&trainingAvailable(p)&&p.clearedStages.length===1&&
        !p.training.introduced&&!p.training.rewarded.length)this.open('act1',{orientation:true});
    else if(this.receiveNotice())return;
    else if(this.unified&&this.mode==='console'){this.restoreTab(this.lastTab);this.welcome();}
    else this.reset();
  }
  // RECAP-1: after a day or more away the story so far comes before the usual arrival.
  recall(){
    const p=this.profile(),n=Math.max(0,...progressOf(p)),c=contracts[n-1];
    if(!this.pendingRecap||!returnLine||this.retry||!c||!recapLines(c,this.activeBranch(c,p,null)))return false;
    this.open('act1',{recap:n});
    return true;
  }
  trainingNotice(){
    const p=this.profile(),n=p.trainingNotice;
    if(!returnLine||!n||!trainingAvailable(p,'tr-0'+[0,1,3,5,6,7,8][n])||p.guideRead?.includes('class-'+n))return false;
    this.open('act1',{guide:'class-'+n,lesson:n,orientation:true});
    return true;
  }
  welcome(){
    if(!returnLine||this.retry)return false;
    const p=this.profile(),s=this.state.screen;
    const key=s==='arena'?'bench-intro':s==='upgrade'?'tune-intro':null;
    if((p.loopCount??1)!==1||!key||p.guideRead?.includes(key))return false;
    this.open('act1',{guide:key});
    return true;
  }
  receiveNotice(){
    if(this.trainingNotice())return true;
    const n=this.pendingNotice;
    if(!n||!returnLine||!contracts[n-1])return false;
    this.pendingNotice=null;
    this.open('act1',{notice:n});
    return true;
  }
  remember(key,value){
    this.preference[key]=value;
    try{this.storage?.setItem(presentationKey,JSON.stringify(this.preference));}catch{}
  }
  setMode(mode){
    this.reset();
    this.mode=mode;this.remember('last',mode);
    if(this.unified&&mode==='console')this.restoreTab(this.lastTab);
  }
  get previewBuild(){
    const state=this.state;
    if(this.unified){
      if(state.screen==='paint'){
        const color=this.hoverColor??state.color?.slice(6);
        if(color){
          const p=this.profile(),channel=this.rows()[state.row]?.action.slice(6);
          return this.paintCandidate?.color===color&&this.paintCandidate.channel===channel&&this.paintCandidate.profile===p?
            this.paintCandidate.build:(this.paintCandidate={color,channel,profile:p,build:{...p,paint:{...p.paint,[channel]:color}}}).build;
        }
      }
      if(!partScreens.includes(state.screen)||this.showCurrent||state.selling)return null;
      const p=this.profile(),slot=partSlot(p,state),cached=this.candidate;
      const selection=this.hoverPart??state.partId;
      const filter=state.sort+'/'+state.affordable+'/'+state.typeFilters?.get(slot)+'/'+p.credits;
      if(cached?.slot===slot&&cached.selection===selection&&cached.filter===filter&&cached.assembly===p.assembly&&cached.inventory===p.inventory)
        return cached.build;
      const rows=consoleParts(p,state,slot);
      const row=rows.find(item=>item.id===selection)??rows[0];
      if(!row)return null;
      const build={...p,assembly:fitting(p,slot,row.id==='-'?null:row.id).assembly};
      this.candidate={slot,selection,filter,assembly:p.assembly,inventory:p.inventory,build};
      return build;
    }
    if((state.screen!=='assembly'||!this.unified&&!state.direct)||!state.column)return null;
    const hover=this.hoverPart;
    if(!hover&&state.column!==2)return null;
    const p=this.profile(),cached=this.candidate;
    const slot=equipmentSlots(p,state)[state.slot].id;
    const key=hover??partList(p,state.direct?'direct':'assembly',slot)[state.part]?.id??'-';
    if(cached?.state===state&&cached.key===key&&cached.assembly===p.assembly)return cached.build;
    const build={...p,assembly:fitting(p,slot,key==='-'?null:key).assembly};
    this.candidate={state,key,assembly:p.assembly,build};
    return build;
  }
  get state(){return this.stack.at(-1);}
  status(c){
    if(this.missionData&&!this.missionData(c.number))return '작전 준비 중';
    return contractStatus(this.profile(),c,this.available);
  }
  signals(p=this.profile()){
    const operations=contracts.filter(c=>this.available(c.number)&&!progressOf(p).includes(c.number)).map(c=>c.number);
    const opponents=arenaOrder.filter(e=>arenaAvailable(p,e.rank)&&!arenaWon(p,e.rank));
    const offers=shopOffers(p);
    const spent=Object.values(p.up).reduce((sum,level)=>sum+level,0);
    const service=Array.from({length:upgradeSteps(p)},(_,i)=>spent+i+1);
    return {operations,arena:opponents.map(e=>e.rank),shop:offers.map(o=>o.id),opponents,offers,service,
      upgrade:benchRows('upgrade',null,p).filter(row=>!row.disabled).map(row=>row.action+'/'+(p.up[row.action.slice(3)]??0)),
      os:benchRows('os',null,p).filter(row=>!row.disabled).map(row=>row.action),
      archives:archiveList(p).map(a=>'archive/'+a.id)};
  }
  hubRows(p,signals){
    const {offers,opponents}=signals,next=opponents[0],steps=upgradeSteps(p);
    const fresh=Object.fromEntries(hubMenus.map(({action})=>[action,this.life.fresh(action,signals[action]).length]));
    const summary={
      service:steps?'B 강화 가능 '+steps+'단계':'보유 '+fmt(p.b)+' B',
      shop:(fresh.shop?'새 상품 '+fresh.shop+'종':offers.length?'판매 중 '+offers.length+'종':'새 상품 없음')+
        (offers.length?' · '+offers.filter(offer=>offer.price<=p.credits).length+'종 구매 가능':''),
      arena:next?'다음 상대 '+arenaCode(next.rank)+' '+next.name:'대기 중인 신규 상대 없음',
      operations:(fresh.operations?'새 의뢰 '+fresh.operations+'건':signals.operations.length?
        '출격 대기 '+signals.operations.length+'건':'재출격 가능'
      )
    };
    return hubMenus.map((r,i)=>({...r,icon:r.action,number:String(i+1).padStart(2,'0'),summary:summary[r.action],fresh:!!fresh[r.action]}));
  }
  activeBranch(c,p,state=this.state){
    if(c?.routes)return c.routes[resolveEndingRoute(p)];
    if(!c?.branches?.length)return null;
    const open=c.branches.filter(b=>decisionOpen(p,b.id));
    if(!open.length)return c.branches[0];
    const picked=state?.branchPick?.[c.number];
    if(picked){const found=open.find(b=>b.id===picked);if(found)return found;}
    const saved=(p.altBranchesCleared??[]).find(id=>open.some(b=>b.id===id));
    if(saved)return open.find(b=>b.id===saved);
    return open[0];
  }
  missionPreview(c,p,state=this.state){
    const cleared=progressOf(p).includes(c.number),status=this.status(c);
    const locked=!this.available(c.number);
    const branch=locked?null:this.activeBranch(c,p,state);
    return {kind:'mission',title:branch?.title??c.displayTitle??c.title,kicker:branch?branch.code:'의뢰 '+orderNumber(c),image:contractArt(c),
      sponsor:branch?.client??clients(c.number),reward:c.baseCR?fmt(c.baseCR)+' CR':'',
      status:locked?status:cleared&&!passedBy(p,c.number)?'첫 클리어 완료':'첫 클리어 전',
      gate:locked?(status==='미개방'?contractGate(c):status):'',locked,...(branch?{branch}:{})};
  }
  walkMission(){
    const p=this.profile(),number=this.walkMissionNumber??progressOf(p).at(-1)??1;
    return this.missionPreview(contracts[number-1]??contracts[0],p);
  }
  arenaPreview(e,p){
    if(!e)return;
    return {kind:'arena',title:e.name,kicker:returnLine?benchLabel(e.rank):arenaCode(e.rank),portraits:portraits(arenaFaces,e.rank),
      frame:e.frameName,ap:e.ap,acs:e.acs,model:e.id,
      reward:rewards(p,e),status:arenaWon(p,e.rank)?'첫 승리 보상 수령 완료':'첫 승리 상금'};
  }
  nextOpponent(){
    const p=this.profile(),entry=arenaOrder.find(e=>arenaAvailable(p,e.rank)&&!arenaWon(p,e.rank));
    return this.arenaPreview(entry,p);
  }
  socketStatus(id){
    const build=this.profile().assembly;
    return id==='internals'?['generator','fcs','os'].map(slot=>catalog[build[slot]]?.name).filter(Boolean).join(' · '):
      catalog[build[id]]?.name??'미장착';
  }
  missionGroups(p,state){
    const fresh=this.life.fresh('operations',this.signals(p).operations);
    const groups=[...new Set(contracts.map(c=>c.act))].map(act=>{
      const chapters=contracts.filter(c=>c.act===act),first=chapters[0];
      const cleared=chapters.filter(c=>progressOf(p).includes(c.number)).length;
      return {action:'act/'+act,label:act+'막',selected:act===state.act,
        value:cleared+'/'+chapters.length+'장 완료'+(act!==1&&!progressOf(p).includes(first.number-1)?' · '+contractGate(first):''),
        fresh:chapters.some(c=>fresh.includes(c.number))};
    });
    const passed=trainingSubjects.filter(s=>trainingComplete(p,s.id)).length,open=passed+pendingLessons(p).length;
    return [...groups,{action:'act/training',label:'훈련',selected:state.act==='training',
      value:trainingAvailable(p)?(passed+'/'+open+' 이수'+(open===passed?'':' · 장비 '+(open-passed)+'개 남음')):trainingGate}];
  }
  trainingCard(s,p,preview){
    const record=p.training.records[s.id],locked=preview.locked;
    const received=p.training.grants?.[s.id]==='unit'&&p.inventory.includes(s.part);
    const grant=trainingReward(p,s.id);
    const rewardItem=!locked&&(received||grant.grant==='unit')?{id:s.part,name:catalog[s.part].name,
      slot:catalog[s.part].allowed[0],credits:grant.credits,claimed:received}:null;
    return {training:s.id,lesson:s,received:received?s.part:null,rewardItem,title:s.name,kicker:s.code,image:preview.image,mission:preview,
      gate:preview.gate,briefing:locked?preview.gate:s.goal,missionPeople:[],
      facts:locked?[]:[
        line('','대여 기체',s.id==='tr-08'?'QD-01 · 4각':'과목 지정 장비'),line('','상대',s.opponents),line('','예상 시간',s.limit),
        line('',received?'지급 장비':'첫 보상',received?catalog[s.part].name:trainingRewardLabel(p,s)),line('','최고 기록',trainingBest(p,s.id)),
        ...(record?.passed?[line('','합격 횟수',record.clears+'회')]:[]),
      ],
      trainingChecks:locked?[]:s.checks,trainingPassed:trainingComplete(p,s.id),buttons:[button('confirm','시작')]};
  }
  turretCard(key,p,preview){
    const row=turretRangeRow(key),locked=preview.locked;
    return {training:'turret-range',turretRange:key,title:row.label,kicker:'포대 시험장',image:preview.image,mission:preview,
      gate:preview.gate,briefing:locked?preview.gate:'예고 · 조준 경고 · 착탄 고리 · 연기 꼬리를 실기에서 확인',missionPeople:[],
      facts:locked?[]:[line('','전장','시험장 · 평지'),line('','보상','없음 · 기록 저장 안 함'),line('','종료','일시정지 → 격납고')],
      trainingChecks:locked?[]:turretRangeChecks(key),trainingPassed:false,
      // One row, one list: the kind is chosen on the card (all six, then each kind in turn).
      buttons:[...(locked?[]:[button('turret-kind','종류 · '+(key==='all'?'6종':key)+' ›')]),button('confirm','시작')]};
  }
  arenaGroups(p){
    const rows=this.rows(),fresh=this.life.fresh('arena',this.signals(p).arena);
    return Object.fromEntries(rankBands.filter(band=>!returnLine||rows.some(r=>r.band===band)).map(band=>{
      const rivals=rows.filter(row=>row.band===band&&row.action.startsWith('duel/'));
      const ranks=rivals.map(row=>entryKey(row.action.slice(5)));
      return [band,{label:band==='번외'?band:band+' 랭크',
        value:ranks.length?ranks.filter(rank=>arenaWon(p,rank)).length+'/'+ranks.length+' 승리':
          rows.find(row=>row.band===band)?.value??'순차 개방',fresh:ranks.some(rank=>fresh.includes(rank))}];
    }));
  }
  missionCard(c,p,context,state,preview){
    const live=this.missionData?.(c.number)??context.stage;
    const best=p.contracts[c.number]?.best;
    const grade=p.stageRanks[c.number]??best?.grade;
    const branch=preview.branch??null;
    const openBranches=c.branches?.filter(b=>decisionOpen(p,b.id))??[];
    const nextBranch=branch&&openBranches.length>1?openBranches[(openBranches.findIndex(b=>b.id===branch.id)+1)%openBranches.length]:null;
    const optional=branch?.bonus??live?.optional??live?.mission?.bonusDetail?.({})?.[0];
    const threat=branch?.cast??(c.returning?c.cast:(threats[c.number-1]??c.cast));
    const sponsorFaceKey=branch?.sponsorFace??chapterHangar(c.number).sponsorFace;
    const sponsorFace=sponsorFaceKey?originalPortrait(sponsorFaceKey):null;
    const facts=[];
    const dispatch=c.returning&&!preview.locked?dispatchCopy(c,openBranches):null;
    if(dispatch?.choices.length>1)for(const choice of dispatch.choices)
      facts.push({...choice,label:(choice.offer===branch?.id?'◆ ':'◇ ')+choice.label});
    if(!preview.locked){
      for(const [label,value,faces,icon] of [
        ...(branch&&!dispatch?.choices.length?[['결단 분기',branch.code+(openBranches.length>1?' · 전환 가능':'')]]:[]),
        ['의뢰인',preview.sponsor,sponsorFace?[sponsorFace]:[],preview.sponsor==='실버핸드'?'radio':null],
        ...(dispatch?.choices.length?[]:[['목표',dispatch?approach(c,branch).goal:branch?.focus??(c.returning?c.type:objectives[c.number-1]??live?.winLabel)]]),
        ...bossTraitRows(live,branch?.id??resolveEndingRoute(p)).map(t=>[t.name,traitLine(t)]),
        ['선택 목표',optional],['위협',threat,threatFaces(c.number).flatMap(rank=>portraits(arenaFaces,rank))],
        ['보수',[c.baseCR&&'기본 '+fmt(c.baseCR)+' CR',c.maxCR&&'최대 '+fmt(c.maxCR)+' CR'].filter(Boolean).join(' · ')],
        ['최고 기록',grade?[grade,Number.isFinite(best?.time)?Math.floor(best.time/60)+'분 '+Math.floor(best.time%60)+'초':''].filter(Boolean).join(' · '):'첫 클리어 전'],
        ['해금 보상',chapterHangar(c.number).unlockText??c.displayUnlock??c.unlock]
      ])if(value?.traits)facts.push(value);
      else if(value)facts.push({...line('',label,value),portraits:faces,icon});
    }
    const full=preview.locked?c.brief:branch?.brief??live?.briefing??c.brief;
    const cause=dispatch&&situation(c,branch);
    const briefing=dispatch?.text&&!state.briefExpanded?(cause??'도선　'+dispatch.text):full;
    const route=preview.locked?contracts.filter(row=>row.act===c.act).map(row=>({id:row.number,
      number:orderNumber(row),title:row.displayTitle??row.title,cleared:progressOf(p).includes(row.number),status:this.status(row)})):null;
    return {facts,gate:preview.gate,status:preview.gate,route,act:c.act,briefing,expandedCopy:!preview.locked&&state.briefExpanded,
      message:preview.locked?c.brief:state.briefExpanded?briefing:'',missionPeople:facts.filter(r=>['의뢰인','위협'].includes(r.label)),
      buttons:[...(nextBranch?[button('branch-next','분기 전환 · '+nextBranch.code.split(' ')[0])]:[]),
        ...(!preview.locked&&briefing?[button('brief-copy',state.briefExpanded?'브리핑 접기':'브리핑 펼침')]:[]),
        button('confirm','출격')]};
  }
  duelCard(e,p,choice){
    const preview=this.arenaPreview(e,p),player=buildStats(p),played=arenaWon(p,e.rank);
    const stage=this.arenaData?.(e),opponent=stage?.waves[0]?.units[0];
    const weapons=stage?.enemies[opponent?.type]?.weapons;
    const attempts=p.arenaAttempts[e.rank]??Number(played);
    const availableB=allArenas.reduce((sum,entry)=>sum+(arenaAvailable(p,entry.rank)&&!arenaWon(p,entry.rank)?entry.b:0),0);
    const traits=bossTraitRows(stage).map(traitLine);
    return {title:e.name,kicker:preview.kicker,visual:preview,arenaRecord:{attempts,played},
      meters:[['AP',e.ap,player.ap],['ACS',e.acs,player.stability]],
      weapons:Array.isArray(weapons)?weapons.filter(w=>w?.name||catalog[w]?.name).map(w=>w.name??catalog[w].name):[],traits,
      facts:[...(returnLine?[line('','벤치 랭킹',standing(p)),line('','도선','가상 대결 · 리페어 불가')]:[line('','규칙','1대1 · 리페어 0 · 간이 장소')]),
        line('','첫 승리 보상',played?'수령 완료 · 재도전 0 CR':rewards(p,e)),
        ...(availableB?[line('','미수령 합계',fmt(availableB)+' B')]:[]),
        ...(e.unlock?[line('','해금 보상',e.unlock)]:[]),
        line('','전적','도전 '+attempts+'회'+(played?' · 승리':''))],
      status:choice.disabled?choice.value:'',buttons:[button('confirm','도전')]};
  }
  get area(){
    if(this.unified)return areaOf(this.state.screen);
    const base=this.stack[1],area=base?.screen??'dock';
    return this.unified?(base?.section??(benchScreens.includes(area)?'service':area)):area;
  }
  open(screen,id,row=0,page=0){this.stack.push({screen,id,row,page});}
  restoreTab(section,sub){
    if(section==='management'){
      const p=this.profile();
      const unread=mailbox(p,this.mailReader).some(mail=>mail.unlocked&&!mail.read);
      section=sub??this.managementSub??(unread?'mail':upgradeSteps(p)?'upgrade':'paint');
      if(section==='settings')section='preferences';
      this.managementSub=section;
    }
    let state=this.tabStates.get(section);
    if(!state){
      state={screen:section,row:0,page:0,column:1};
      if(partScreens.includes(section)){
        const p=this.profile();
        state.slots=new Map();
        if(section==='shop'){
          state.news=this.life.fresh('shop',this.signals(p).shop);
          state.slot=Math.max(0,equipmentSlots(p,state).findIndex(slot=>
            displayParts(p,'shop',slot.id).some(row=>state.news.includes(row.id))));
        }
        const slot=partSlot(p,state);
        const rows=consoleParts(p,state,slot);
        state.partId=(section==='assembly'?rows.find(row=>row.equipped):rows.find(row=>row.fresh))?.id??rows[0]?.id;
      }
      if(section==='operations'){
        const p=this.profile();
        const next=contracts[Math.min(contracts.length-1,Math.max(0,...progressOf(p)))];
        state.act=next.act;
        state.news=this.life.fresh(section,this.signals().operations);
        if(next)this.jump('orders/'+next.number,this.pages(this.rows(state),section),state);
      }
      if(section==='arena'){
        state.news=this.life.fresh(section,this.signals().arena);
        const next=this.signals().opponents[0];
        if(next)this.jump('duel/'+next.rank,this.pages(this.rows(state),section),state);
      }
      this.tabStates.set(section,state);
    }
    if(section==='shop')state.news=this.life.fresh('shop',this.signals().shop);
    this.lastTab=areaOf(section);
    this.stack.length=1;this.stack.push(state);
    this.hoverPart=this.hoverColor=null;this.showCurrent=false;
    if(!state.direct)state.quote=null;
    state.loadoutsOpen=state.overwrite=state.upgradeConfirm=false;
    state.launchConfirm=false;
    return state;
  }
  cue(env,name){
    this.soundEvents.push({name,at:env.now()});
    if(this.soundEvents.length>128)this.soundEvents.shift();
    env.cue(name);
  }
  selectSection(section,env,sub){
    section=({service:'assembly',mail:'management',settings:'management'})[section]??section;
    if(!sectionTabs.some(tab=>tab.action===section))return;
    const changed=section!==this.area||sub&&this.state.screen!==sub;
    this.restoreTab(section,sub);
    this.welcome();
    if(changed){this.remember('tab',this.lastTab);this.cue(env,'tabSwitch');this.newsCursor=null;}
    this.transition=null;
    env.draw(true);
  }
  enterStation(screen,env,slot){
    this.soundCue=env.cue;
    this.life.activity();
    if(this.unified){
      this.deckTransition={kind:'open',at:env.now(),station:screen};
      this.cue(env,'open');
      this.station=screen;
      if(screen==='assembly'){
        const state={screen:'assembly',direct:true,internalGroup:slot==='internals',column:1,row:0,page:0,slots:new Map()};
        state.slot=Math.max(0,equipmentSlots(this.profile(),{screen:'assembly'}).findIndex(row=>row.id===(slot==='internals'?'generator':slot)));
        state.partId=this.profile().assembly[partSlot(this.profile(),state)]??'-';
        this.stack.length=1;this.stack.push(state);this.hoverPart=null;
        env.draw(true);return;
      }
      const sub=screen==='mail'||screen==='settings'?screen:undefined;
      this.selectSection(screen==='boarding'?'operations':screen,env,sub);
      if(screen==='boarding')this.handleConsole({action:'confirm'},env);
      return;
    }
    this.reset();this.station=screen;
    if(screen==='mail'){this.open('mail');env.draw(true);return;}
    if(screen!=='assembly'){this.handle({action:screen},env);return;}
    this.open('service');this.open('assembly');
    this.state.internalGroup=slot==='internals';
    const index=equipmentSlots(this.profile(),this.state).findIndex(row=>row.id===slot);
    Object.assign(this.state,{direct:true,column:this.state.internalGroup?0:1,slot:Math.max(0,index),part:0});
    env.draw(true);
  }
  jump(action,pages=this.pages(),state=this.state){
    const page=pages.findIndex(rows=>rows.some(r=>r.action===action));
    if(page<0)return;
    state.page=page;
    state.row=pages[page].findIndex(r=>r.action===action);
  }
  pages(rows=this.rows(),screen=this.state.screen){
    const pages=[];
    let group;
    // DISPLAY-SCALE: the unified console scrolls the mission, arena and mail lists continuously (same as the part
    // lists): one page; the headset board slides it (left stick, laser drag) and the flat body scrolls itself.
    if(this.unified&&scrollLists.includes(screen))return rows.length?[rows]:[];
    // ONB-2b: settings rows carry two lines; a short touch screen pages them by 6 so the last value clears the pager.
    const limit=this.unified?(screen==='arena'?8:screen==='preferences'&&this.compactList?6:consoleListSize):7;
    for(const row of rows){
      if(!pages.length||pages.at(-1).length===limit||group!==row.group)pages.push([]);
      pages.at(-1).push(row);group=row.group;
    }
    return pages;
  }
  setPartLayout(rows,stats,parts=rows,columns=3){
    if(this.partLayout.rows===rows&&this.partLayout.stats===stats&&this.partLayout.parts===parts&&this.partLayout.columns===columns)return false;
    this.partLayout={rows,stats,parts,columns};
    return true;
  }
  equipmentLayout(){
    if(this.unified)return {rows:12,parts:this.partLayout.parts??15,stats:this.partLayout.stats,columns:this.partLayout.columns??3};
    // The physical shop uses eight compact rows at every viewing scale.
    return this.state.screen==='shop'&&this.station==='shop'?{rows:8,stats:5}:this.partLayout;
  }
  point(action){
    if(this.unified||partScreens.includes(this.state.screen))return false;
    const {lines,buttons,extra}=this.card();
    const row=[...lines,...buttons,...(extra?[extra]:[])].findIndex(item=>item.action===action);
    if(row<0||row===this.state.row)return false;
    this.state.row=row;
    this.life.activity();
    return true;
  }
  rows(view=this.state){
    const {screen,id}=view,p=this.profile();
    if(screen==='dock')return this.hubRows(p,this.signals(p));
    if(benchScreens.includes(screen)&&screen!=='assembly')return benchRows(screen,id,p).map(row=>{
      const key=screen==='upgrade'?row.action+'/'+(p.up[row.action.slice(3)]??0):row.action;
      return this.unified&&['os','upgrade'].includes(screen)&&!row.disabled?
        {...row,fresh:this.life.fresh(screen,[key]).length>0,newsKey:key}:row;
    });
    // 조작 튜토리얼 sits next to 조작 · 접근성 on the first page, where a new player looks for help.
    if(screen==='preferences')return [line('open-settings','조작 · 접근성','키 설정 · VR 진단'),tutorialRow(p),
      line('deck-start','격납고 시작',this.preference.start==='console'?'통합 콘솔':'걸어 다니기'),
      line('save-settings','저장','초기화 · 백업 복원'),
      ...(this.settingsRows?.()??[]).map(option=>({...line('setting/'+option.key,option.label,option.labels[option.selected]??''),option}))]
      .map(row=>({...row,icon:preferenceInfo[row.option?.key??row.action]?.[0]??'settings'}));
    if(screen==='operations'&&view.act==='training')return trainingSubjects.map(s=>{
      const record=p.training.records[s.id],locked=!trainingAvailable(p,s.id),passed=trainingComplete(p,s.id);
      const best=record?.best;
      // ONB-3-VISUAL: the record appears only once there is one (no placeholder dash).
      const result=passed?best==null?'합격':'합격 '+Math.floor(best/60)+':'+String(Math.floor(best%60)).padStart(2,'0'):record?'미달':'';
      return {...line('training/'+s.id,s.code.slice(3)+' '+s.name,locked?trainingUnlock(s.id):[s.limit,p.training.rewarded.includes(s.id)?'보상 수령':trainingRewardLabel(p,s,true),result].filter(Boolean).join(' · '),locked),
        training:s.id,course:locked?trainingChapter[s.id]+'장 이후':s.course,subject:s.name,code:s.code,passed,icon:locked?'lock':passed?'fitted':null,fresh:!locked&&!record&&!passed,
        recommended:!locked&&!passed&&p.training.recommended===s.id};
    }).concat((()=>{
      // TURRET-VISUAL: one 「포대 시험장」 row after the subjects; it carries the kind chosen on its card.
      const key=turretRangeKeys.includes(view.turretKind)?view.turretKind:'all',locked=!trainingAvailable(p);
      return [{...line('turret-range','포대 시험장',key==='all'?'6종 전체 · 보상 없음':turretRangeRow(key).label,locked),
        turretRange:key,icon:locked?'lock':'operations'}];
    })());
    if(screen==='operations')return contracts.filter(c=>!this.unified||c.act===view.act).map(c=>{
      const state=this.status(c);
      const grade=p.stageRanks[c.number]??p.contracts[c.number]?.best?.grade;
      return {...line('orders/'+c.number,orderNumber(c)+'  '+(c.displayTitle??c.title),state==='미개방'?contractGate(c):state),
        contract:c.number,grade,icon:this.available(c.number)?'operations':'lock',
        fresh:this.unified?state==='출격 가능'&&this.life.fresh(screen,[c.number]).length>0:view.news?.includes(c.number)};
    });
    if(screen==='mail')return [...mailbox(p,this.mailReader).filter(m=>m.unlocked).map(m=>
      ({...line('mail/'+m.id,m.subject,m.from),fresh:!m.read,unread:!m.read,icon:'mail',portraits:[originalPortrait(m.face)].filter(Boolean)})),
      ...(!this.unified&&archiveList(p).length?[line('archives','아카이브')]:[])];
    if(screen==='arena'){
      const duelRow=e=>{
        const played=arenaWon(p,e.rank),ready=arenaAvailable(p,e.rank);
        const extra=e.rank===guardrailChallenge;
        const locked=extra?'7장 완료 후 개방':e.rank===qwenRank?'8장 완료 후 개방':e.opensAfter?e.opensAfter+'장 완료 후 개방':e.rank===18?'2장 완료 후 개방':e.rank===13?'3장 완료 후 개방':e.rank===15?'4장 완료 후 개방':arenaCode(e.rank===12?13:e.rank+1)+' 승리 후 개방';
        return {...line('duel/'+e.rank,(extra?'번외 2':arenaCode(e.rank))+' · '+e.name,played?'승리 · '+e.unlock:ready?rewards(p,e):locked,!ready),
          icon:ready?'arena':'lock',fresh:this.unified?ready&&!played&&this.life.fresh(screen,[e.rank]).length>0:view.news?.includes(e.rank),
          portraits:portraits(arenaFaces,e.rank)};
      };
      if(returnLine){
        const ranked=arenaRoster.filter(e=>e.grade!=='S'||p.loopCount>=2)
          .filter(e=>!e.opensAfter||p.clearedStages.includes(e.opensAfter-1)||p.clearedStages.includes(e.opensAfter))
          .sort((a,b)=>(Number(b.rank)||0)-(Number(a.rank)||0));
        if(hiddenArenaUnlocked(p))ranked.push(...hiddenArenaRoster);
        return ranked.map(e=>{
          const row=duelRow(e),band=isHiddenArenaRank(e.rank)?'히든':benchGrade(e.rank);
          const gate=e.rank===1?'S등급 2위 승리 후 개방':e.rank===11||e.rank===10?'6장 완료 후 개방':e.rank===highwayChallenge?'5장 완료 후 개방':row.value;
          return {...row,band,label:benchLabel(e.rank)+' · '+e.name,value:row.disabled?gate:row.value};
        });
      }
      const rows=[...(p.unlocks.arenaS01GpiPreview?[{...line(gpiTeaser.action,gpiTeaser.kicker+' · '+gpiTeaser.title,gpiTeaser.gate,true),
        icon:'lock',portraits:[originalPortrait('raven-gpi')].filter(Boolean)}]:[]),
      ...(p.unlocks.arenaA05Qwen?[duelRow(arenas.get(qwenRank))]:[]),
      // S18/19-D: the teaser gives way to the real A-04 row once that shows (locked '18장 완료 후 개방' after chapter 17).
      ...(p.unlocks.arenaA04DeepseekPreview&&!p.clearedStages.includes(17)?[{...line(deepseekTeaser.action,'A-04 · 딥시크',deepseekTeaser.gate,true),icon:'whale'}]:[]),
      ...(p.clearedStages.includes(7)?[
      {...line(claudeTeaser.action,claudeTeaser.kicker+' · '+claudeTeaser.title,claudeTeaser.gate,true),
        icon:'shield',portraits:portraits(arenaFaces,'s02-claude')}
    ]:[]),...(p.clearedStages.includes(7)&&!p.unlocks.arenaA05Qwen?[duelRow(arenas.get(qwenRank))]:[]),
      // S9-D: a generated duel shows locked ('N장 완료 후 개방') once the chapter before it is cleared, like A-05.
      ...arenaRoster.filter(e=>e.rank!==qwenRank&&(!e.opensAfter||p.clearedStages.includes(e.opensAfter-1))&&(typeof e.rank!=='number'||e.rank>=12||p.clearedStages.includes(6))&&
      (e.rank!==15||p.clearedStages.includes(4))&&
      (e.rank!==guardrailChallenge||p.clearedStages.includes(6)||p.unlocks.guardrailChallenge2)&&
      (e.rank!==highwayChallenge||p.clearedStages.includes(5))).map(duelRow),
      ...(p.clearedStages.includes(4)?[{...line('invite/02','S-02 · '+(returnLine?'제미니':'젬')+' ✉','초대장 · 4막 C-04 합동전 후 개방',true),portraits:portraits(arenaFaces,2)}]:[]),
      // S20-D: the invitation gives way to the real A-03 row once that shows (locked '20장 완료 후 개방' after chapter 19).
      ...(p.clearedStages.includes(5)&&!p.clearedStages.includes(19)?[{...line('invite/03','A-03 · 그록 🔥','4막 C-03 합동전 후 개방',true),portraits:portraits(arenaFaces,3)}]:[]),
      ...(hiddenArenaUnlocked(p)?hiddenArenaRoster.map(duelRow):(returnLine&&p.unlocks.arenaD||p.clearedStages.includes(20))?[{...line(hiddenTeaser.action,hiddenTeaser.kicker+' · '+hiddenTeaser.title,hiddenTeaser.gate,true),icon:'lock',portraits:[arenaSilhouette]}]:[]),
      line('arena-locked','후속 랭크',p.clearedStages.includes(9)?'10장 이후 순차 개방':p.unlocks.arenaA05Qwen?'9장 이후 순차 개방':p.clearedStages.includes(7)?'8장 이후 순차 개방':p.clearedStages.includes(6)?'2막에서 개방':'6장 완료 후 개방',true),...(!this.unified?[line('archives','아카이브',archiveList(p).length?'':'아레나 보상',!archiveList(p).length)]:[])];
      if(!this.unified)return rows;
      return rows.filter(row=>row.action!=='arena-locked').map(row=>{
        const [type,value]=row.action.split('/'),rank=entryKey(value);
        const code=row.label.split(' · ')[0];
        const band=isHiddenArenaRank(rank)||code.startsWith('H-')?'히든':typeof rank==='string'&&type==='duel'?'번외':bandFor(code);
        const teaser=type!=='duel'||rank===qwenRank&&row.disabled;
        return {...row,band,teaser,portraits:teaser?[arenaSilhouette]:row.portraits};
      }).sort((a,b)=>rankBands.indexOf(a.band)-rankBands.indexOf(b.band)||
        (a.band==='번외'||a.band==='히든'?a.action.localeCompare(b.action):Number(b.label.slice(2,4))-Number(a.label.slice(2,4))));
    }
    if(screen==='archives')return archiveList(p).map(a=>{
      const newsKey='archive/'+a.id;
      return {...line(newsKey,'#'+a.id,a.title),portraits:portraits(archiveFaces,a.id),newsKey,
        fresh:this.unified&&this.life.fresh(screen,[newsKey]).length>0};
    });
    return [];
  }
  card(context={},view=this.state){return this.unified&&view===this.state?this.presentation(context):this.rawCard(context,view);}
  rawCard(context={},view=this.state){
    const {screen,id,row,page,note}=view,p=this.profile();
    const model={screen,hangar:true,frameId:'commander',equipped:'commander',accent:'#f5a35b',
      ravenProgress:bProgress(p).value,ravenB:fmt(p.b),credits:fmt(p.credits)+' CR',title:benchTitle(screen,id),kicker:'',
      message:note??'',lines:[],buttons:[],cursor:row,life:true,funds:[p.credits,p.b],
      bulletin:this.life.news??hangarNews(p)[0],silverhand:this.life.call};
    if(screen==='act1'){
      if(id.guide)return Object.assign(model,guideCard(id.guide,p,trainingSubjects.map(s=>({...s,unlock:trainingChapter[s.id]})),row));
      if(id.recap){
        const c=contracts[id.recap-1],next=contracts[id.recap];
        return Object.assign(model,recapCard(c,this.activeBranch(c,p,null),next,this.activeBranch(next,p,null),row));
      }
      if(id.notice){
        const c=contracts[id.notice-1];
        return Object.assign(model,arrivals(c,this.activeBranch(c,p),c.branches?.filter(b=>decisionOpen(p,b.id))??[],row));
      }
      if(id.orientation)Object.assign(model,{title:'기초 훈련 개방',kicker:'격납고 복귀',
        facts:[{label:'진입 경로',value:'미션 → 훈련'},{label:'실습 비용',value:'탄약비 · 수리비 무료'}]});
      else act1Card(model,id);
      if(!id.act&&this.unified&&trainingAvailable(p)){
        const remaining=pendingLessons(p);
        if(remaining.length){
          const s=remaining[0];
          model.message=id.orientation?'기본 기동과 락온이 열렸습니다. 6장까지 새 훈련이 추가됩니다. 보상은 첫 합격 시 지급됩니다.':
            '훈련이 '+remaining.length+'개 남았습니다. 첫 합격 보상은 자동으로 지급됩니다.';
          const reward=trainingReward(p,s.id);
          if(returnLine&&!id.orientation){
            model.facts=model.facts.filter(f=>f.label!=='클리어한 장'&&(f.label!=='누적 B'||id.totalB>0));
            if(!id.totalB)model.facts.push({label:'훈련 이수',value:(trainingSubjects.length-remaining.length)+' / '+trainingSubjects.length});
          }
          const bonus=reward.credits?' + '+fmt(reward.credits)+' CR':'';
          model.facts.push({label:'다음 훈련',value:s.code+' '+s.name},
            {label:'첫 합격 보상',value:reward.grant==='unit'?catalog[s.part].name+bonus:trainingRewardLabel(p,s)});
          model.buttons=[{action:'act1/training',label:'훈련 보기',selected:row===0},
            {action:'act1/close',label:'격납고로',selected:row===1}];
        }
      }
      return model;
    }
    if(context.consoleList)return model;
    if(partScreens.includes(screen)){
      model.title=screen==='shop'?'상점':'어셈블';
      const hover=context.preview!==false&&screen==='assembly'&&view.column?this.hoverPart:null;
      const hovered=hover?partList(p,view.direct?'direct':'assembly',equipmentSlots(p,view)[view.slot].id).findIndex(item=>item.id===hover):-1;
      const layout=this.equipmentLayout();
      model.equipment=equipmentCard(p,view,layout);
      if(hovered>=0){
        const preview=equipmentCard(p,{...view,column:2,part:hovered,spec:0},layout);
        model.equipment={...model.equipment,detail:preview.detail,previewPart:hover};
      }
      model.counter=screen==='shop'&&this.station==='shop';
      if(view.direct){
        model.title=view.internalGroup&&!model.equipment.column?'내부 장치':model.equipment.slotLabel;
        model.direct=true;model.frameStatus=hangarStatus(p,this.life.last);
      }
      return model;
    }
    const pages=this.pages(this.rows(view),screen),pageCount=pages.length;
    model.lines=(pages[page]??[]).map((item,i)=>({...item,selected:i===row}));
    if(screen==='dock'){
      model.title='격납고';model.extra=button('settings','설정');
      model.radio=context.radio;
      model.frameStatus=hangarStatus(p,this.life.last);
      return model;
    }
    model.buttons=[button('back','뒤로')];
    model.page=page;model.pageCount=pageCount;
    if(pageCount>1){
      model.kicker=(page+1)+' / '+pageCount;
      model.more=page+1<pageCount;
      if(page>0)model.buttons.push(button('prev','‹ 이전'));
      if(model.more)model.buttons.push(button('next','다음 ›'));
    }
    if(this.unified&&['swatches','upgrade','os'].includes(screen)){
      const choice=model.lines.find(item=>item.action===view.choice)??model.lines[row]??model.lines[0];
      model.benchDetail=benchDetail(id,p,choice);
      model.benchFeedback=screen==='upgrade'?(note&&(model.benchDetail.reason||note)):
        note||model.benchDetail.reason;
      if(screen==='upgrade')model.message=model.benchFeedback??'';
      model.lines=model.lines.map(item=>({...item,action:'pick/'+item.action,disabled:false,
        control:'',detail:'',active:item===choice,selected:item===choice}));
      model.buttons.unshift(model.benchDetail.action);
    }
    if(screen==='arena'){
      model.title=returnLine?'지능 벤치':'ALL-BENCH 아레나';
      if(returnLine)model.kicker='도선　/　벤치 랭킹　'+standing(p);
      const next=this.signals(p).opponents[0];
      const choice=model.lines[row];
      const selected=arenas.get(entryKey(choice?.action.split('/')[1]));
      if(choice?.action===claudeTeaser.action){
        model.preview={...claudeTeaser,kind:'arena',locked:true,portraits:choice.portraits};
      }else if(choice?.action===deepseekTeaser.action){
        model.preview={...deepseekTeaser,kind:'arena',locked:true};
      }else if(choice?.action===gpiTeaser.action){
        model.preview={...gpiTeaser,kind:'arena',locked:true,portraits:choice.portraits};
      }else if(selected?.rank===qwenRank&&!arenaAvailable(p,qwenRank)){
        model.preview={kind:'arena',title:selected.name,kicker:'A-05',gate:choice.value,locked:true,portraits:choice.portraits};
      }else{
        model.preview=this.arenaPreview((this.unified?selected:null)??next??selected,p);
        if(next&&(!this.unified||selected===next))model.preview.status='다음 상대 · 첫 승리 상금';
      }
    }
    if(screen==='archives')model.title='아카이브';
    if(screen==='archive'){
      const archive=archiveList(p).find(a=>a.id===id);
      Object.assign(model,{title:archive.title,kicker:'#'+id+' · '+(page+1)+' / '+archive.pages.length,message:archive.pages[page],
        portraits:portraits(archiveFaces,id)});
      if(page>0)model.buttons.push(button('prev','‹ 이전'));
      if(page+1<archive.pages.length)model.buttons.push(button('next','다음 ›'));
    }
    if(screen==='operations'){
      model.title=this.unified?'미션':'미션 보기';
      const selected=model.lines[row]??model.lines[0];
      if(selected)model.preview=selected.training?trainingPreview(p,trainingSubject(selected.training)):
        selected.turretRange?turretPreview(p,selected.turretRange):
        this.missionPreview(contracts.find(c=>c.number===selected.contract),p);
    }
    if(screen==='preferences')model.title='설정';
    if(['operations','mail','letter'].includes(screen)){
      const mails=mailbox(p,this.mailReader);
      if(this.station!=='mail'&&screen!=='letter')model.tabs=mailTabs(mails,screen==='operations'?'orders':'mail');
      if(screen!=='operations')mailCard(model,mails,screen==='mail'?model.lines[row]?.action.split('/')[1]:id);
    }
    if(screen==='brief'&&typeof id==='number'){
      const c=contracts.find(c=>c.number===id),ready=this.available(id);
      const status=ready?'':this.status(c);
      Object.assign(model,{title:c.displayTitle??c.title,kicker:'의뢰 '+orderNumber(c),message:ready?context.stage?.briefing??c.brief:c.brief,
        image:ready?(chapterDef(c.number)?.art?.briefing?c.briefingArt:undefined)??context.stage?.openingArt:status==='작전 준비 중'?c.briefingArt:undefined,status,
        wideHeading:chapterHangar(id).wideHeading===true,
        reason:note||(!ready&&status==='미개방'?'이전 의뢰를 완료하면 열립니다':'')});
      model.facts=[line('', '유형',c.type),line('','기본 보수',c.baseCR?fmt(c.baseCR)+' CR':'엔딩 특전')];
      if(this.unified&&ready&&context.stage?.winLabel)model.facts.unshift(line('','목표',context.stage.winLabel));
      model.mission=this.missionPreview(c,p);
      if(p.clearedStages.includes(id))model.unlocks=chapterHangar(id).unlockText?
        chapterHangar(id).unlockText.split(' · '):(c.displayUnlock??c.unlock).split(',').map(t=>t.trim().replace(/상점 \d+차(?:\([^)]*\))?/,'상점 신규 파츠')).filter(Boolean);
      model.buttons.push({...button('confirm','출격'),disabled:!ready});
    }
    if(screen==='brief'&&typeof id==='string'){
      const e=arenas.get(entryKey(id));
      Object.assign(model,{title:context.stage?.title??e.name,kicker:returnLine?'도선　/　'+benchLabel(e.rank):'ALL-BENCH · '+arenaCode(e.rank),wideHeading:true,
        message:context.stage?.briefing,image:context.stage?.openingArt,portraits:portraits(arenaFaces,e.rank),reason:note});
      model.facts=[line('','첫 승리 보상',arenaWon(p,e.rank)?'수령 완료':rewards(p,e)),line('','해금 보상',e.unlock)];
      if(context.spatial||this.unified){
        model.opponent=true;
        if(arenaWon(p,e.rank))model.facts[0].value='수령 완료 · 재도전 0 CR';
        model.facts.unshift(line('',e.frameName,fmt(e.ap)+' AP  ·  '+fmt(e.acs)+' ACS'));
        model.message='1:1 · 리페어 0';
        model.buttons.push(button('confirm',context.spatial?'접속':'도전'));
      }else model.buttons.push(button('confirm','도전'));
    }
    if(!this.unified&&context.spatial&&screen==='brief'&&typeof id==='number'&&context.stage?.winLabel&&this.available(id))
      model.facts.unshift(line('','목표',context.stage.winLabel));
    if(screen==='checkpoint'){
      model.title='출격 기록';model.message=context.checkpoint??'';
      model.buttons.push(button('restart','처음부터'),button('confirm','체크포인트 재개'));
    }
    model.buttons.forEach((b,i)=>{b.selected=row===model.lines.length+i;});
    return model;
  }
  presentation(context={}){
    const state=this.state,p=this.profile(),screen=state.screen,area=this.area;
    if(!this.unified||screen==='act1')return this.rawCard(context,state);
    const list=partScreens.includes(screen)?this.rawCard({...context,consoleList:true},state):this.rawCard(context,state);
    const choice=list.lines[state.row]??list.lines[0];
    let detail={...list,buttons:[]},preview=list.preview;
    if(partScreens.includes(screen)){
      detail.equipment=consoleEquipment(p,state,this.equipmentLayout(),context.preview===false?null:this.hoverPart,this.showCurrent);
      detail.title=state.direct?detail.equipment.slotLabel:screen==='shop'?'상점':'어셈블리';
      detail.direct=!!state.direct;
    }else if(screen==='operations'&&choice?.turretRange){
      preview=turretPreview(p,choice.turretRange);
      detail={...list,...this.turretCard(choice.turretRange,p,preview)};
    }else if(screen==='operations'&&choice?.training){
      const s=trainingSubject(choice.training);
      preview=trainingPreview(p,s);
      detail={...list,...this.trainingCard(s,p,preview)};
    }else if(screen==='operations'&&choice){
      const c=contracts.find(c=>c.number===choice.contract);
      preview=this.missionPreview(c,p,state);
      detail={...list,...this.missionCard(c,p,context.stage?.episode===c.number&&!context.stage.arena?context:{},state,preview),
        title:preview.title,kicker:preview.kicker,image:preview.image,mission:preview};
    }else if(screen==='arena'&&choice){
      if(choice.teaser){
        const title=choice.label.split(' · ').slice(1).join(' · ');
        preview={kind:'arena',title,kicker:choice.label.split(' · ')[0],locked:true,gate:choice.value,portraits:choice.portraits};
        const player=buildStats(p);
        detail={...list,title,kicker:preview.kicker,visual:preview,gate:choice.value,
          meters:[['AP',null,player.ap],['ACS',null,player.stability]],buttons:[]};
      }else{
        const entry=arenas.get(entryKey(choice.action.slice(5)));
        detail={...list,...this.duelCard(entry,p,choice)};
        preview=detail.visual;
      }
    }else if(screen==='archives'&&choice){
      detail=this.rawCard(context,{screen:'archive',id:archiveList(p).find(row=>'archive/'+row.id===choice.action).id,
        row:0,page:state.detailPage??0});
      const record=archiveList(p).find(row=>'archive/'+row.id===choice.action);
      const page=state.detailPage??0;
      const source=arenaRoster.find(entry=>entry.flags?.includes(record.flag??'archive'+record.id));
      detail.archiveRecord={id:record.id,source:source?(returnLine?'지능 벤치 '+benchLabel(source.rank):'아레나 '+arenaCode(source.rank))+' 승리':'',
        frame:source?.frameName,ap:source?.ap,acs:source?.acs,portraits:detail.portraits,page:page+1,count:record.pages.length};
      detail.archivePager={page:page+1,count:record.pages.length,
        buttons:[{...button('archive-page/prev','‹'),disabled:page===0},
          {...button('archive-page/next','›'),disabled:page+1>=record.pages.length}]};
      detail.buttons=[];
    }else if(screen==='paint'){
      const channel=(choice?.action??'color/armor').slice(6);
      const swatches=this.rows({screen:'swatches',id:channel});
      const color=swatches.find(row=>row.action===(this.hoverColor?'apply/'+this.hoverColor:state.color))??swatches.find(row=>row.value)??swatches[0];
      detail.benchDetail=benchDetail(channel,p,color);
      detail.swatches=swatches.map(row=>({...row,action:'swatch/'+row.action.slice(6),selected:row===color}));
      detail.paintChannels=Object.entries(paintNames).map(([key,label])=>({label,before:p.paint[key],
        after:key===channel?color.swatch:p.paint[key],beforeName:colorName(p.paint[key]),
        afterName:key===channel?color.label:colorName(p.paint[key]),active:key===channel}));
      detail.buttons=[button('paint-reset','되돌리기'),detail.benchDetail.action];
    }else if(list.benchDetail){
      detail.buttons=[list.benchDetail.action];
      if(detail.benchDetail.balance)detail.benchDetail.balance.steps=upgradeSteps(p);
      if(detail.benchDetail.tuningStatus){
        const tuning=detail.benchDetail.tuningStatus;
        tuning.portrait=portraits(arenaFaces,tuning.rank)[0];
      }
    }
    else if(screen==='preferences'&&choice){
      const controls=choice.action==='open-settings';
      detail.title=choice.label;
      const option=choice.option, selected=option?.selected??Number(this.preference.start==='console');
      const labels=option?.labels??['걸어 다니기','통합 콘솔'];
      const step=direction=>option?'set-option/'+option.key+'/'+((selected+direction+labels.length)%labels.length):'toggle-start';
      const bindings=controls?[['왼손',[['스틱',terms.move],['L3',terms.ab],['X',terms.scan+' / '+terms.interact],['Y',terms.repair],['≡','메뉴']]],
        ['오른손',[['스틱',terms.aim],['R3',terms.hard],['A',terms.rise],['B',terms.qb]]]]:[];
      detail.preferenceDetail={icon:choice.icon,value:choice.value,labels:controls?[]:labels,selected,bindings,
        description:controls?'트리거 · 손 무장 / 그립 · 어깨 무장 · L3+R3 예비 메뉴':preferenceInfo[option?.key??choice.action]?.[1]??choice.label,controls,
        diagnostics:controls?(this.settingsDiagnostics?.()??{fps:'—',tracking:'VR 세션 없음'}):null,
        // ONB-2b: the detail shows the chosen setting; the tutorial row has no neighbours to adjust with it.
        related:this.rows(state).filter(row=>!controls&&option?.key!=='tutorialMode'&&row.option&&row.option.key!=='tutorialMode'&&
          row.option.key!==option?.key&&row.icon===choice.icon)
          .map(row=>{
            const {key,selected,labels}=row.option;
            return {label:row.label,value:row.value,description:preferenceInfo[key]?.[1],
              prev:{...button('set-option/'+key+'/'+((selected+labels.length-1)%labels.length),'‹'),ariaLabel:row.label+' 이전 설정값'},
              next:{...button('set-option/'+key+'/'+((selected+1)%labels.length),'›'),ariaLabel:row.label+' 다음 설정값'}};
          }),
        prev:{...button(step(-1),'‹'),ariaLabel:choice.label+' 이전 설정값'},next:{...button(step(1),'›'),ariaLabel:choice.label+' 다음 설정값'}};
      detail.buttons=controls?[button('open-settings',choice.value)]:[];
      if(choice.action==='save-settings'){
        detail.preferenceDetail=null;
        detail.message=choice.value;detail.buttons=[button('save-settings/open','저장 관리')];
      }
    }
    if(screen==='archives'&&!choice)detail.message='해금된 아카이브가 없습니다.';
    if(screen==='arena'&&!preview)detail.message=choice?.value||(returnLine?'기록 대기 중':'아레나 대기 중');
    const loaner=Boolean(detail.lesson);
    const check=loaner?{}:launchCheck(p,this.lastFitSlot);
    if(['operations','arena'].includes(screen)){
      detail.buttons=[...detail.buttons.filter(row=>row.action!=='confirm'),...(loaner&&!detail.received?[]:[button('adjust',detail.received&&!check.reason?'지급품 보기':'기체 조정')]),...detail.buttons.filter(row=>row.action==='confirm').map(row=>({...row,
        disabled:screen==='arena'?!!choice?.disabled:!!preview?.locked,
        blocked:!!check.reason}))];
      detail.launchReason=detail.gate?'':check.reason;detail.caution=detail.gate?'':check.caution;
      if(screen==='operations'&&!preview?.locked&&!detail.training)detail.checks=[
        line('','하중',check.weight?'초과':'정상'),line('','EN',check.energy?'초과':'정상'),
        line('','리페어',String(repairCapacity(p)))];
      if(state.note)detail.reason=state.note;
      if(state.launchConfirm)detail.confirmation={title:screen==='arena'?'도전 확인':'출격 확인',reason:check.reason,
        buttons:check.reason?[{...button('adjust','기체 조정'),primary:true},button('back','취소')]:state.launchConfirm==='checkpoint'?
        [button('launch/restart','처음부터'),button('launch/resume','체크포인트 재개'),button('back','취소')]:
        [button('launch/start',screen==='arena'?'도전 확정':'출격 확정'),button('back','취소')]};
    }
    if(screen==='upgrade'&&state.upgradeConfirm)detail.confirmation={title:'강화 확인',
      reason:detail.benchDetail.facts.find(row=>row.label==='비용')?.value,
      buttons:[button('upgrade-apply','확정'),button('back','취소')]};
    if(detail.confirmation)detail.confirmation.buttons=detail.confirmation.buttons.map((row,i)=>({...row,selected:i===(state.confirmChoice??0)}));
    const signals=this.signals(p),facilities=this.hubRows(p,signals);
    this.walkMissionNumber=signals.operations.at(-1)??p.clearedStages.at(-1)??1;
    this.stationGoods=this.life.fresh('shop',signals.shop).slice(0,3);
    const unread=mailbox(p,this.mailReader).filter(mail=>mail.unlocked&&!mail.read).length;
    const steps=upgradeSteps(p);
    const missionPreview=this.walkMission();
    this.stationSummaries={...Object.fromEntries(facilities.map(row=>[row.action,row.summary])),
      operations:missionPreview.kicker.replace('의뢰 ','')+' '+missionPreview.title,
      mail:unread?'미읽은 메일 '+unread+'건':'수신함',settings:'이동 · 시야 · 소리 · 표시',
      boarding:[missionPreview.kicker,missionPreview.title].join(' · ')};
    this.stationSignals={...Object.fromEntries(facilities.map(row=>[row.action,row.fresh])),
      service:steps>0,mail:unread>0,boarding:!!check.reason};
    const managementFresh=Object.fromEntries(['os','upgrade','archives'].map(kind=>[kind,this.life.fresh(kind,signals[kind]).length]));
    const tabs=(this.retry?[]:sectionTabs).map((tab,i)=>({...tab,key:i+1,selected:tab.action===area,icon:tab.action,
      divider:i===2||i===4,action:'section/'+tab.action,
      fresh:tab.action==='management'?Object.values(managementFresh).some(Boolean):facilities.find(row=>row.action===tab.action)?.fresh,
      count:tab.action==='management'?unread:0}));
    const subtabs=area==='management'?managementTabs.map(tab=>({...tab,icon:tab.action,selected:tab.action===(screen==='preferences'?'settings':screen),
      action:'bench/'+tab.action,fresh:managementFresh[tab.action]>0,count:tab.action==='mail'?unread:0})):[]; 
    if(screen==='arena')detail.rankPath=rankBands.filter(rank=>!returnLine||(rank!=='S'||p.loopCount>=2)&&(rank!=='히든'||p.loopCount>=3)).map(rank=>({rank,active:rank===(choice?.band??bandFor(detail.kicker??''))}));
    let summary=null;
    if(screen==='paint')summary={kind:'paint',title:'저장 도색',channels:detail.paintChannels};
    if(screen==='upgrade')summary={kind:'upgrade',title:'누적 효과 · 다음 단계',tracks:detail.benchDetail.tracks};
    if(screen==='archives'){
      const records=archiveIndex(p);
      summary={kind:'archives',title:'기록 수집',records,unlocked:records.filter(row=>row.unlocked).length};
    }
    if(screen==='mail'){
      const inbox=mailbox(p,this.mailReader).filter(mail=>mail.unlocked);
      detail.mailStatus={total:inbox.length,unread};
      const m=detail.mailPreview;
      if(m){
        const contract=contracts.find(row=>row.number===m.stage);
        m.contract=contract&&{label:orderNumber(contract)+' · '+(contract.displayTitle??contract.title),action:'mail-orders/'+contract.number};
        m.invitation=m.id==='gem'?{label:'아레나 초대장',action:'section/arena'}:null;
      }
      summary={kind:'mail',title:'첨부 · 해금',total:inbox.length,unread,
        invitation:inbox.some(mail=>mail.id==='gem')?{label:'아레나 초대장',action:'mail/gem'}:null,
        stages:[...new Set(inbox.map(mail=>Number(mail.after?.slice(5))).filter(Boolean))]};
    }
    const buildSummary=assembly=>partSlots({...p,assembly},'assembly').map(row=>({...row,fitted:!!assembly[row.id]}));
    if(this.retry)Object.assign(detail,{launchReason:check.reason,retry:true,
      retryAction:{...button('retry-resume',this.retry.checkpoint?'체크포인트 재개':'처음부터 재개'),primary:true,disabled:!!check.reason}});
    return {...detail,screen,life:true,radio:context.radio,announcement:this.life.announcement,frameStatus:hangarStatus(p,this.life.last),steps,unread,grade:modelGrade(p)?.minB>=1500?modelGrade(p).label:null,
      buildSummary:buildSummary(p.assembly),
      loadouts:screen==='assembly'&&state.loadoutsOpen?p.loadouts.map((saved,index)=>({index,saved,
        names:saved?slots.filter(slot=>saved[slot.id]).map(slot=>catalog[saved[slot.id]]?.name??saved[slot.id]):[],
        mounted:saved?buildSummary(saved):null})):null,
      console:{area,sub:screen,tabs,subtabs,list,preview,station:this.station,backTo:this.returnTab,
        groups:screen==='operations'?this.missionGroups(p,state):null,bands:screen==='arena'?this.arenaGroups(p):null,summary,
        focus:state.column,scroll:state,breadcrumb:detail.equipment?.slotLabel??detail.title}};
  }
  peekPart(action=''){
    const state=this.state,p=this.profile();
    const part=partScreens.includes(state.screen)&&!state.quote&&action.startsWith('part/')&&
      consoleParts(p,state,partSlot(p,state)).some(row=>row.action===action)?action.slice(5):null;
    if(this.hoverPart===part)return false;
    this.hoverPart=part;return true;
  }
  peekPaint(action='',env){
    const color=this.state.screen==='paint'&&/^swatch\/#[a-f0-9]{6}$/i.test(action)?action.slice(7):null;
    if((this.hoverColor??null)===color)return false;
    this.hoverColor=color;
    env?.draw(false);
    return true;
  }
  submit(command,env){
    this.soundCue=env.cue;
    this.life.activity();
    if(this.unified){
      this.inputs.received++;
      this.queue.push([command,env]);
      if(this.draining)return;
      this.draining=true;
      try{
        while(this.queue.length){
          const [input,environment]=this.queue.shift();
          this.handleConsole(input,environment);this.inputs.processed++;
        }
      }finally{this.draining=false;}
      return;
    }
    if(this.transition&&env.now()<this.transition.end){
      this.pending=command;
      return;
    }
    this.transition=null;this.pending=null;
    this.handle(command,env);
  }
  tick(env){
    if(this.unified){
      const state=this.state,kind=state.screen;
      if(!['shop','operations','arena','os','upgrade','archives','mail'].includes(kind)||state.quote||state.launchConfirm||state.upgradeConfirm){
        this.newsCursor=null;return;
      }
      const row=kind==='shop'?null:this.pages()[state.page]?.[state.row];
      // Training uses completion records. A course ID is not a numerical
      // contract and cannot be marked read in the campaign's news tracker.
      if(row?.training||row?.turretRange){this.newsCursor=null;return;}
      const action=row?.action.split('/')[1];
      const id=kind==='shop'?this.hoverPart??state.partId:kind==='arena'?entryKey(action):kind==='operations'?Number(action):row?.newsKey??action;
      const needsRead=kind==='shop'?state.news?.includes(id):row?.fresh;
      const rowAction=kind==='shop'?'part/'+id:['upgrade','os'].includes(kind)?'pick/'+row?.action:row?.action;
      if(!needsRead||env.rowVisible?.(rowAction)===false){this.newsCursor=null;return;}
      const key=kind+'/'+id;
      if(this.newsCursor?.key!==key)this.newsCursor={key,at:env.now()};
      if(env.now()-this.newsCursor.at>=500){
        if(kind==='mail'){if(markMailRead(this.profile(),id,this.mailReader))this.save();}
        else this.life.visit(kind,[id]);
        state.news=state.news?.filter(item=>item!==id);env.draw();
      }
      return;
    }
    if(!this.transition||env.now()<this.transition.end)return;
    const pending=this.pending;
    this.transition=this.pending=null;
    if(pending)this.handle(pending,env);
  }
  animate(kind,basis,env){
    if(!env.reduced()&&!env.spatial&&this.mode!=='roam'){
      const duration=kind==='back'?(env.xr?170:160):env.xr?185:180;
      const at=env.now();
      this.transition={at,end:at+duration,kind,origin:basis};
    }
    env.cue(kind==='back'?'hangarBack':'open');
    env.draw(true);
  }
  handleConsole({key,action,source},env){
    if(env.busy())return;
    const state=this.state,screen=state.screen,p=this.profile();
    const [verb,arg,id]=action?.split('/')??[];
    const draw=(sound,focus=true)=>{if(sound)this.cue(env,sound);env.draw(focus);};
    if(this.retry){
      if(action==='retry-resume'||key==='confirm'&&state.column===-1){
        if(launchCheck(p,this.lastFitSlot).reason){draw('hangarDenied');return;}
        env.retryResume();return;
      }
      if(action==='back'||action==='console-close'||key==='menu'||['back','cancel'].includes(key)&&state.column<=0&&!state.loadoutsOpen){
        env.retryCancel();return;
      }
      if(['section','hub','bench','purchase','sell','loadouts'].includes(verb)||sectionTabs.some(tab=>tab.action===action)||
        action==='shop-part'||action==='service')return;
    }
    if(screen==='act1'){this.handle({key,action,source},env);return;}
    if(action==='save-settings/open'&&screen==='preferences'){env.saveSettings?.();return;}
    if(verb==='section'||verb==='hub'||sectionTabs.some(tab=>tab.action===action)||action==='service'){
      const tab=arg??action;
      if(tab==='settings'||tab==='mail')this.selectSection('management',env,tab);
      else this.selectSection(tab,env);
      return;
    }
    if(verb==='bench'){
      this.selectSection(arg==='assembly'?'assembly':'management',env,arg==='assembly'?undefined:arg);
      return;
    }
    if(action==='station-close'||action==='console-close'||key==='menu'){
      if(this.station)this.deckTransition={kind:'close',at:env.now(),station:this.station};
      this.setMode(this.mode==='roam'&&!this.station?'console':'roam');draw('hangarBack');return;
    }
    if(screen==='dock')return;
    const parts=partScreens.includes(screen);
    if(action==='back'||['back','cancel'].includes(key)){
      if(state.overwrite!==false&&state.overwrite!=null||state.loadoutsOpen||state.upgradeConfirm||state.quote||state.launchConfirm){
        if(state.overwrite!==false&&state.overwrite!=null)state.overwrite=false;
        else state.loadoutsOpen=false;
        state.quote=null;state.launchConfirm=state.upgradeConfirm=false;state.column=1;
      }else if(state.column===2)state.column=1;
      else if(state.column===1)state.column=parts&&!state.direct?0:-1;
      else if(state.column===0)state.column=-1;
      else if(this.returnTab){
        const tab=this.returnTab;this.returnTab=null;this.selectSection(tab,env);return;
      }else this.setMode('roam');
      this.hoverPart=null;draw('hangarBack');return;
    }
    if(action==='return-tab'&&this.returnTab){
      const tab=this.returnTab;this.returnTab=null;this.selectSection(tab,env);return;
    }
    if(parts){
      if(screen==='assembly'&&verb==='loadouts'){
        const index=Number(id);
        if(!arg){state.loadoutsOpen=true;state.column=2;draw('open');return;}
        if(!state.loadoutsOpen||!Number.isInteger(index)||index<0||index>=p.loadouts.length)return;
        if(arg==='save'&&p.loadouts[index]){state.overwrite=index;draw('confirm');return;}
        if(arg==='save'||arg==='overwrite'&&state.overwrite===index){
          const prior=p.loadouts[index];
          saveLoadout(p,index);
          if(!this.save()){
            p.loadouts[index]=prior;state.note='구성을 저장하지 못했습니다.';draw('hangarDenied');return;
          }
          state.note='구성 '+(index+1)+' 저장';state.overwrite=false;draw('confirm');return;
        }
        if(arg==='load'){
          const prior=p.assembly;
          const missing=loadLoadout(p,index);
          if(!missing){draw('hangarDenied');return;}
          if(!this.save()){
            p.assembly=prior;state.note='구성을 불러오지 못했습니다.';draw('hangarDenied');return;
          }
          this.showCurrent=true;this.hoverPart=null;state.partId=p.assembly[partSlot(p,state)]??'-';state.slots.clear();
          state.note=missing.length?'미보유 부품 슬롯 비움 · '+missing.join(' · '):'구성 '+(index+1)+' 불러옴';
          state.loadoutsOpen=false;state.overwrite=false;env.changedPart?.(partSlot(p,state));draw('install');return;
        }
      }
      this.handleConsoleParts({key,action,source},env,draw);
      return;
    }
    const card=this.presentation(),list=card.console.list;
    if(verb==='mail-orders'&&screen==='mail'&&card.mailPreview?.contract?.action===action){
      const contract=contracts.find(row=>row.number===Number(arg));
      const mission=this.restoreTab('operations');
      mission.act=contract.act;
      this.jump('orders/'+contract.number);
      mission.recenter=true;
      this.operation(contract.number);this.remember('tab',this.lastTab);draw('tabSwitch');return;
    }
    if(action==='adjust'){
      this.returnTab=screen;
      const next=this.restoreTab('assembly');
      const check=launchCheck(p,this.lastFitSlot);
      if(card.received&&!check.reason){
        const allowed=catalog[card.received].allowed;
        const slot=allowed.find(key=>!p.assembly[key])??allowed.find(key=>p.assembly[key]===card.received)??allowed[0];
        next.typeFilters?.delete(slot);
        this.handleConsoleParts({action:'mount/'+slot+'/'+card.received},env,draw);return;
      }
      this.handleConsoleParts({action:'slot/'+check.slot},env,draw);return;
    }
    if(action==='archives'||action?.startsWith('archive/')&&screen==='arena'){
      this.selectSection('management',env,'archives');return;
    }
    if(card.confirmation&&['up','down','left','right'].includes(key)){
      const count=card.confirmation.buttons.length,step=['up','left'].includes(key)?-1:1;
      state.confirmChoice=((state.confirmChoice??0)+step+count)%count;
      draw('move');return;
    }
    if(screen==='paint'&&state.column===2&&['up','down','left','right'].includes(key)){
      const index=card.swatches.findIndex(row=>row.selected);
      const step={up:-4,down:4,left:-1,right:1}[key],count=card.swatches.length;
      state.color='apply/'+card.swatches[(index+step+count)%count].action.slice(7);
      this.hoverColor=null;draw('move');return;
    }
    if(key==='left'||key==='right'){
      state.column=key==='left'?1:2;draw('move');return;
    }
    if(card.confirmation&&key==='confirm'){
      action=(card.confirmation.buttons[state.confirmChoice??0]??card.confirmation.buttons[0]).action;
      if(action==='back'||action==='adjust'){this.handleConsole({action},env);return;}
    }
    else if(key==='confirm'&&state.column===2)action=(card.buttons.find(row=>row.action==='confirm')??
      card.benchDetail?.action??card.buttons.find(row=>row.action!=='adjust')??card.preferenceDetail?.next)?.action;
    else if(key==='confirm'){state.column=2;draw('open');return;}
    if(action==='confirm'){
      if(screen!=='arena'&&!card.lesson&&env.xr&&env.spatial&&this.launchAreaClear?.()===false){
        state.note='레일에서 3m 이상 물러난 뒤 출격하세요.';
        draw('hangarDenied');return;
      }
      const button=card.buttons.find(row=>row.action==='confirm');
      if(!button||button.disabled){draw('hangarDenied');return;}
      const mission=list.lines[state.row]?.contract;
      state.launchConfirm=screen==='operations'&&mission&&(env.checkpointFor?.(mission)??env.parked())?'checkpoint':'start';
      state.confirmChoice=0;
      state.column=2;draw('confirm');return;
    }
    if(action?.startsWith('launch/')&&state.launchConfirm){
      if(!card.lesson&&launchCheck(p,this.lastFitSlot).reason){draw('hangarDenied');return;}
      if(!card.confirmation.buttons.some(row=>row.action===action)){draw('hangarDenied');return;}
      const row=list.lines[state.row];
      if(screen==='operations'&&row?.contract){
        const c=contracts.find(item=>item.number===row.contract);
        const picked=this.activeBranch(c,p,state);
        if(picked?.id)this.chooseBranch?.(row.contract,picked.id);
      }
      const ready=screen==='arena'?this.duel(entryKey(row.action.slice(5))):row.training?this.chooseTraining?.(row.training):
        row.turretRange?this.chooseTurretRange?.(row.turretRange):
        this.available(row.contract)&&this.operation(row.contract)!==false;
      if(!ready){state.launchConfirm=false;draw('hangarDenied');return;}
      if(screen==='arena'){
        const rank=entryKey(row.action.slice(5));
        p.arenaAttempts[rank]=(p.arenaAttempts[rank]??Number(arenaWon(p,rank)))+1;this.save();
      }
      state.launchConfirm=false;
      env.launch(action==='launch/resume'&&env.parked());return;
    }
    if(action?.startsWith('archive-page/')){
      state.detailPage=Math.max(0,Math.min(card.archivePager.count-1,(state.detailPage??0)+(arg==='next'?1:-1)));draw('move');return;
    }
    if(verb==='act'&&screen==='operations'){
      if(!card.console.groups.some(group=>group.action===action))return;
      state.act=arg==='training'?'training':Number(arg);state.page=state.row=0;state.recenter=true;this.newsCursor=null;
      if(state.act==='training'){
        const open=pendingLessons(p);
        const id=open.find(s=>s.id===p.training.recommended)?.id??open[0]?.id;
        if(id)this.jump('training/'+id);
      }
      draw('move');return;
    }
    if(action==='brief-copy'){state.briefExpanded=!state.briefExpanded;draw('move');return;}
    if(action==='branch-next'&&screen==='operations'){
      const row=list.lines[state.row];
      const c=contracts.find(item=>item.number===row?.contract);
      const open=c?.branches?.filter(b=>decisionOpen(p,b.id))??[];
      if(open.length>1){
        state.branchPick??={};
        const cur=this.activeBranch(c,p,state);
        const next=open[(open.findIndex(b=>b.id===cur?.id)+1)%open.length];
        state.branchPick[c.number]=next.id;
        this.chooseBranch?.(c.number,next.id);
        draw('confirm');return;
      }
    }
    if(action==='turret-kind'&&screen==='operations'&&list.lines[state.row]?.turretRange){
      const key=turretRangeKeys.includes(state.turretKind)?state.turretKind:'all';
      state.turretKind=turretRangeKeys[(turretRangeKeys.indexOf(key)+1)%turretRangeKeys.length];draw('move');return;
    }
    if(action==='open-settings'&&key!=='preview'){env.settings();return;}
    if(action?.startsWith('set-option/tutorialMode/')&&screen==='preferences'){
      if(setTutorialMode(this.profile(),tutorialModes[Number(action.split('/')[2])])){this.save();draw('confirm');}
      return;
    }
    if(action?.startsWith('set-option/')&&screen==='preferences'){
      const [,key,index]=action.split('/');
      if(this.setConsoleOption?.(key,Number(index)))draw('confirm');
      return;
    }
    if(action==='toggle-start'){this.remember('start',this.preference.start==='console'?'roam':'console');draw('confirm');return;}
    if(verb==='swatch'){
      if(!card.swatches?.some(row=>row.action===action))return;
      state.color='apply/'+arg;this.hoverColor=null;draw('move');return;
    }
    if(action==='paint-reset'){state.color=this.hoverColor=null;draw('hangarBack');return;}
    if(action?.startsWith('up/')&&action===card.benchDetail?.action.action&&!card.benchDetail.action.disabled){
      state.upgradeConfirm=true;state.confirmChoice=0;draw('confirm');return;
    }
    if(action&&action===card.benchDetail?.action.action||action==='upgrade-apply'&&state.upgradeConfirm){
      const button=card.benchDetail.action;
      const [verb,arg]=button.action.split('/');
      const channel=list.lines[state.row]?.action.slice(6);
      const changed=!button.disabled&&benchChange(screen==='paint'?'swatches':screen,channel,verb,arg,p);
      if(changed)this.save();
      state.upgradeConfirm=false;
      state.note=changed?({apply:'도색 저장',up:'강화 완료',tune:'OS 설정 저장'})[verb]:card.benchDetail.reason;
      draw(changed?'upgrade':'hangarDenied');return;
    }
    const pages=this.pages();
    const nextPage=key==='next'||key==='prev'?key:verb==='list'?arg:action;
    if(['next','prev'].includes(nextPage)){
      state.page=Math.max(0,Math.min(pages.length-1,state.page+(nextPage==='next'?1:-1)));
      state.row=0;state.detailPage=0;state.note='';state.recenter=true;draw('move');return;
    }
    // DISPLAY-SCALE: in the headset the left stick scrolls the mission/arena/mail list (scrollList); its single
    // steps do not also move the choice (as on the part lists).
    if(['up','down'].includes(key)&&env.xr&&this.unified&&scrollLists.includes(state.screen))return;
    let index=list.lines.findIndex(row=>row.action===action);
    if(['up','down'].includes(key))index=(state.row+(key==='up'?-1:1)+list.lines.length)%list.lines.length;
    if(index>=0){
      const row=list.lines[index];
      Object.assign(state,{row:index,column:1,detailPage:0,color:null,choice:row.action.replace(/^pick\//,''),note:'',
        briefExpanded:false,launchConfirm:false,upgradeConfirm:false});
      this.hoverColor=null;state.recenter=true;
      if(row.contract&&this.available(row.contract))this.operation(row.contract);
      if(row.disabled)this.cue(env,'hangarDenied');
      else this.cue(env,'move');
      env.pulse?.(source,false);env.draw(true);
    }
  }
  setXrSpecView(page){
    if(!xrSpecPages.includes(page)||!partScreens.includes(this.state.screen)||this.state.quote)return false;
    this.state.xrSpecView=page;this.state.statPage=0;
    return true;
  }
  // SORTIE-SKY-SHOP: continuous list scroll (headset left stick, laser drag, flat gamepad). `rows` may be fractional.
  // The view stops at both ends; the chosen card follows so it never leaves the board. Returns true when it moved.
  // DISPLAY-SCALE: continuous scroll of the mission/arena/mail list on the headset board, in board units. The board
  // reports how far the list can move (listOffsetMax) when it paints; the view stops at both ends.
  scrollList(units){
    const state=this.state;
    if(!this.unified||!scrollLists.includes(state.screen)||!units)return false;
    const max=state.listOffsetMax??0,now=Math.min(max,state.listOffset??0),next=Math.max(0,Math.min(max,now+units));
    if(Math.abs(next-now)<.01)return false;
    state.listOffset=next;state.listOffsetManual=true;
    return true;
  }
  scrollParts(rows){
    const state=this.state;
    if(!['assembly','shop'].includes(state.screen)||!rows)return false;
    const p=this.profile(),slot=partSlot(p,state),list=consoleParts(p,state,slot),layout=this.equipmentLayout();
    const w=listScrollWindow(list.length,layout,state.listScroll);
    const next=Math.max(0,Math.min(w.max,w.scroll+rows));
    if(Math.abs(next-w.scroll)<1e-4)return false;
    state.listScroll=next;
    const part=list.findIndex(row=>row.id===state.partId);
    if(part>=0&&state.column===1){
      const row=Math.floor(part/w.columns),first=Math.ceil(next-1e-3),last=Math.floor(next+w.shown-1+1e-3);
      const target=Math.max(first,Math.min(last,row));
      if(target!==row){
        const index=Math.min(list.length-1,target*w.columns+part%w.columns);
        state.partId=list[index].id;state.control=0;state.statPage=0;state.quote=null;state.picked=null;this.hoverPart=null;
      }
    }
    return true;
  }
  handleConsoleParts({key,action,source},env,draw){
    const state=this.state,p=this.profile(),slot=partSlot(p,state);
    const list=consoleParts(p,state,slot),layout=this.equipmentLayout();
    const part=Math.max(0,list.findIndex(row=>row.id===state.partId));
    const panel=consoleEquipment(p,state,layout,null,this.showCurrent);
    const [verb,arg,id]=action?.split('/')??[];
    // HANGAR-SHOP: choosing a card (pointer, laser or cursor) clears any pending confirmation.
    const select=(index,column=1,picked=true)=>{
      state.partId=list[index]?.id;state.column=column;state.control=0;state.statPage=0;state.note='';state.quote=null;
      state.picked=picked?state.partId:null;this.hoverPart=null;
      // SORTIE-SKY-SHOP: the list follows the chosen card.
      state.listScroll=followScroll(index,list.length,layout,state.listScroll);
    };
    const moveSlot=(target,item)=>{
      const index=equipmentSlots(p,{screen:state.screen}).findIndex(row=>row.id===target);
      if(index<0)return;
      state.slots.set(slot,state.partId);
      state.slot=index;
      const rows=consoleParts(p,state,target);
      const last=item??state.slots.get(target);
      state.partId=rows.find(row=>row.id===last)?.id??(state.screen==='assembly'?rows.find(row=>row.equipped)?.id:rows.find(row=>row.fresh)?.id)??rows[0]?.id;
      state.picked=item??null;
      state.column=1;state.control=0;state.statPage=0;state.quote=null;state.note='';this.hoverPart=null;
      state.listScroll=followScroll(rows.findIndex(row=>row.id===state.partId),rows.length,layout,0);
    };
    if(verb==='peek'){
      if(this.peekPart(arg?'part/'+arg:''))draw(null,false);
      return;
    }
    if(action==='current/on'||action==='current/off'){
      this.showCurrent=arg==='on';draw(null,false);return;
    }
    if(verb==='slot'||verb==='mount'){
      moveSlot(arg,id);draw('move');return;
    }
    const strip=panel.strip,controls=strip?.controls??[];
    // The chosen card pressed again is its primary action, or the confirmation while one is pending.
    const primary=()=>state.quote?strip?.confirm?.action:controls.find(row=>row.primary)?.action;
    if(verb==='part'){
      const index=list.findIndex(row=>row.id===arg);
      if(index<0){state.quote=null;state.picked=null;this.hoverPart=null;draw('hangarDenied');return;}
      if(arg===state.partId&&(state.quote||state.picked===arg))action=primary();
      else{select(index);draw('move');return;}
      if(!action){draw('hangarDenied');return;}
    }
    if(verb==='parts'){
      // SORTIE-SKY-SHOP: no pages. The X/Y shortcut scrolls by one board of rows; the choice follows.
      if(!['next','prev'].includes(arg))return;
      const w=listScrollWindow(list.length,layout,state.listScroll);
      if(!this.scrollParts((arg==='next'?1:-1)*w.shown))return;
      draw('move');return;
    }
    if(action==='expand'){
      state.expanded=!state.expanded;state.statPage=0;draw('open');return;
    }
    if(verb==='spec-view'){
      if(env.xr||arg==='summary'){
        if(this.setXrSpecView(arg))draw('open');
        return;
      }
      state.specView=['frame','part'].includes(arg)?arg:state.specView==='frame'?'part':'frame';
      state.expanded=false;state.statPage=0;state['scroll-detail']=0;draw('open');return;
    }
    if(verb==='stat-page'){
      const frame=(env.xr?state.xrSpecView:state.specView)==='frame';
      const count=frame?panel.frameStats.length:panel.detail?.displayStats.length??0;
      const pageSize=env.xr?xrStatPageSize(count):layout.stats;
      state.statPage=Math.max(0,Math.min(Math.ceil(count/pageSize)-1,(state.statPage??0)+(arg==='next'?1:-1)));
      draw('move');return;
    }
    if(verb==='filter'||verb==='type'||action==='sort'||verb==='shop-mode'){
      if(verb==='filter'){
        if(arg!=='affordable'||state.screen!=='shop'||state.selling)return;
        state.affordable=!state.affordable;
      }
      if(verb==='type'){
        state.typeFilters??=new Map();
        state.typeFilters.set(slot,arg);
      }
      if(action==='sort')state.sort=((state.sort??defaultShopSort)+1)%shopSorts.length;
      if(verb==='shop-mode')state.selling=arg==='sell';
      const rows=consoleParts(p,state,slot);
      if(!rows.some(row=>row.id===state.partId))state.partId=rows[0]?.id;
      state.listScroll=followScroll(rows.findIndex(row=>row.id===state.partId),rows.length,layout,0);
      state.quote=null;state.picked=null;this.hoverPart=null;draw('move');return;
    }
    if(action==='assembly-part'||action==='shop-part'){
      const assembly=action==='assembly-part',item=assembly?panel.detail?.id:undefined;
      this.restoreTab(assembly?'assembly':'shop');
      const next=this.state;
      next.selling=false;
      if(!assembly){next.affordable=false;next.typeFilters?.delete(slot);}
      if(assembly&&item)next.typeFilters?.delete(slot);
      this.handleConsoleParts({action:'mount/'+slot+(item?'/'+item:'')},env,draw);
      this.cue(env,'tabSwitch');return;
    }
    if(key==='left'||key==='right'){
      const step=key==='left'?-1:1;
      if(state.column===2){
        if(controls.length>1)state.control=((state.control??0)+step+controls.length)%controls.length;
        draw('move');return;
      }
      const columns=layout.columns,offset=part%columns;
      if(state.column===1&&list.length&&
        (step<0?offset>0:offset<columns-1&&part+1<list.length))select(part+step);
      else if(step<0&&state.column===1)state.column=0;
      else if(step>0&&state.column===0)state.column=1;
      draw('move');return;
    }
    if(key==='up'||key==='down'){
      const dir=key==='up'?-1:1;
      if(state.column===0){
        const slots=panel.slotRows;
        moveSlot(slots[((state.slot??0)+dir+slots.length)%slots.length].id);state.column=0;
      }else if(state.column===2){
        if(dir<0){state.column=1;state.control=0;}
      }else if(state.column===1&&list.length){
        // SORTIE-SKY-SHOP: in the headset the left stick scrolls this list continuously (scrollParts), so its
        // single steps do not also move the choice.
        if(env.xr)return;
        const columns=layout.columns;
        const next=part+dir*columns,lastRow=Math.floor((list.length-1)/columns);
        if(dir>0&&Math.floor(part/columns)>=lastRow&&controls.length){state.column=2;state.control=0;}
        else{
          const col=part%columns;
          const last=col+Math.floor((list.length-1-col)/columns)*columns;
          select(next<0?last:next>=list.length?col:next);
        }
      }
      draw('move');return;
    }
    if(key==='confirm'){
      if(state.quote)action=strip?.confirm?.action;
      else if(state.column===0){state.column=1;draw('open');return;}
      else if(state.column===2)action=controls[Math.min(state.control??0,controls.length-1)]?.action;
      else action=primary();
      if(!action){draw('hangarDenied');return;}
    }
    if(key==='prev'||key==='next'){this.handleConsoleParts({action:'parts/'+key},env,draw);return;}
    if(!strip||!action)return;
    if(action==='unquote'){
      state.quote=null;draw('hangarBack');return;
    }
    const settling=action.startsWith('settle/')?action.slice(7):null;
    if(settling&&settling!==state.quote)return;
    const target=settling?{action:settling}:controls.find(row=>row.action===action);
    if(!target||target.disabled){draw('hangarDenied');return;}
    // Buying and selling move credits, so the strip asks once in place. The rest runs at once.
    if(!settling&&creditMoves(action)){
      state.quote=action;state.control=0;this.hoverPart=null;draw('open');return;
    }
    const change=settling??action,partId=strip.id==='-'?null:strip.id;
    const shift=['install','move'].includes(change)?displacedSlot(p,slot,partId):null;
    if(!changePart(p,change,slot,partId,this.save)){
      state.note='장비 상태를 저장하지 못했습니다.';state.quote=null;draw('hangarDenied');return;
    }
    const installed=['install','move','purchase-install','remove'].includes(change);
    if(change.startsWith('purchase')){
      this.swap={slot,id:partId,until:env.now()+530,holdUntil:env.now()+700,purchase:true};
      this.cue(env,'shopBuy');
    }
    if(installed){
      this.lastFitSlot=slot;
      env.changedPart?.(slot);
      this.swap={slot,id:partId,until:env.now()+530,holdUntil:env.now()+700,purchase:change==='purchase-install'};
      this.cue(env,change==='remove'?'unequip':'equip');
      if(launchCheck(p,slot).reason)this.cue(env,'overload');
    }
    state.quote=null;state.picked=null;
    if(change==='sell'&&!p.inventory.includes(partId))state.partId=undefined;
    if(change==='remove')state.partId='-';
    if(change.startsWith('purchase'))state.flip=partId;
    if(state.column===2)state.control=0;
    this.hoverPart=null;
    state.note=shift?installNote(slot,shift):({purchase:'구매 완료','purchase-install':'구매 및 장착 완료',install:'장착 완료',move:'장착 완료',remove:'해제 완료',sell:'판매 완료'})[change];
    env.pulse?.(source,true);draw(change==='sell'?'confirm':null);
  }

  handle({key,action,source},env){
    if(env.busy())return;
    const state=this.state,{screen,id}=state,p=this.profile(),card=this.card({preview:false});
    if(screen==='act1'){
      if(['up','down','left','right'].includes(key)&&card.buttons.length>1){
        state.row=1-state.row;env.cue('move');env.draw(true);return;
      }
      if(key==='confirm'&&!action)action=card.buttons[state.row]?.action;
      if(['back','cancel'].includes(key)||action==='back')action='act1/close';
      if(!card.buttons.some(b=>b.action===action))return;
      if(id.guide){
        const old=p.guideRead,n=p.trainingNotice,introduced=p.training.introduced;
        p.guideRead=[...new Set([...(old??[]),id.guide])];
        if(id.lesson){delete p.trainingNotice;p.training.introduced=true;}
        if(this.save()===false){
          p.guideRead=old;p.trainingNotice=n;p.training.introduced=introduced;
          this.state.note='저장 공간을 확인해 주세요.';env.cue('hangarDenied');env.draw(true);return;
        }
        this.stack.pop();
        if(id.lesson){
          if(action==='act1/training'){
            this.mode='console';
            const next=this.restoreTab('operations');
            Object.assign(next,{act:'training',column:1,row:0,page:0,recenter:true,launchConfirm:false});
            this.jump('training/'+trainingSubjects.find(s=>trainingChapter[s.id]===id.lesson).id);
          }else if(!this.receiveNotice()&&this.unified&&this.mode==='console')this.restoreTab('operations');
        }
        env.cue('confirm');env.draw(true);return;
      }
      if(id.notice||id.recap){
        const n=id.notice??id.recap+1;
        if(id.recap)this.pendingRecap=false;
        this.reset();
        if(action==='act1/orders'){
          this.mode='console';this.tabStates.delete('operations');
          const state=this.restoreTab('operations');
          Object.assign(state,{act:contracts[n-1].act,column:1,launchConfirm:false,recenter:true});
          this.jump('orders/'+n);this.operation(n);
        }else if(id.recap)this.begin();
        else if(this.unified&&this.mode==='console')this.restoreTab(this.lastTab);
        env.cue(action==='act1/orders'?'confirm':'hangarBack');env.draw(true);return;
      }
      const training=action==='act1/training',previous={act1Shown:p.act1Shown,actsShown:[...(p.actsShown??[])],introduced:p.training?.introduced};
      if(!id.orientation)markAct1Shown(p,this.mailReader);
      if(!id.act&&this.unified)p.training.introduced=true;
      const written=this.save()!==false;
      if(!written){
        p.act1Shown=previous.act1Shown;p.actsShown=previous.actsShown;
        if(p.training)p.training.introduced=previous.introduced;
        env.cue('hangarDenied');
      }
      this.reset();
      if(training){
        this.pendingNotice=null;
        this.mode='console';
        const next=this.restoreTab('operations');
        Object.assign(next,{act:'training',column:1,row:0,page:0,recenter:true,launchConfirm:false});
        const first=pendingLessons(p)[0];
        if(first)this.jump('training/'+first.id);
      }else if(!this.receiveNotice()&&this.unified&&this.mode==='console')this.restoreTab('operations');
      if(!written)this.state.note='저장하지 못했습니다. 저장 공간을 확인해 주세요.';
      env.draw(true);
      return;
    }
    if(action==='station-close'){
      this.reset();env.cue('hangarBack');env.draw(true);return;
    }
    if(action?.startsWith('tab/')&&card.tabs?.some(tab=>tab.action===action)){
      const next=action==='tab/orders'?'operations':'mail';
      if(next!==screen){this.stack.pop();this.open(next);this.animate('open',0,env);}
      return;
    }
    if(commandIsHub(action,screen)) {
      this.stack.length=1;
      this.handle({action:action.slice(4),source},env);
      return;
    }
    if(card.equipment){
      this.handleEquipment({key,action,source},card.equipment,p,env);
      return;
    }
    const targets=[...card.lines,...card.buttons,...(card.extra?[card.extra]:[])];
    const n=targets.length;
    if(action?.startsWith('hub/'))action=action.slice(4);
    if(key==='menu'&&screen==='dock')action='settings';
    if(key==='back'||key==='cancel')action='back';
    if(key==='confirm'){
      action=targets[state.row]?.action;
    }
    const pageCount=screen==='archive'?archiveList(p).find(a=>a.id===id).pages.length:this.pages().length;
    if(!action&&['prev','next','left','right'].includes(key)&&pageCount>1)action=['prev','left'].includes(key)?'prev':'next';
    if(!action&&(['up','down','left','right'].includes(key))&&n){
      const dir=['up','left'].includes(key)?-1:1;
      if(card.lines.length&&((state.row===0&&dir<0&&state.page>0)||(state.row===card.lines.length-1&&dir>0&&state.page+1<pageCount))){
        state.page+=dir;state.row=dir>0?0:this.card().lines.length-1;
      }else state.row=(state.row+dir+n)%n;
      env.cue('move');env.pulse?.(source,false);env.draw();
      return;
    }
    if(!action)return;
    const index=targets.findIndex(t=>t.action===action);
    if(action!=='back'&&index<0)return;
    if(action==='back'){
      if(this.stack.length===1)return;
      this.stack.pop();
      if(this.unified&&this.state.screen==='dock')this.station=null;
      this.animate('back',this.state.row,env);
      return;
    }
    if(action==='prev'||action==='next'){
      const page=state.page+(action==='prev'?-1:1);
      if(page>=0&&page<pageCount){state.page=page;state.row=0;state.note='';env.cue('move');env.pulse?.(source,true);env.draw(true);}
      return;
    }
    const target=targets[index],origin=index;
    state.row=index;
    if(target.disabled){
      if(screen==='upgrade'&&action===card.benchDetail?.action.action)state.note=card.benchDetail.reason;
      env.cue('hangarDenied');env.draw(true);return;
    }
    if(source)env.pulse?.(source,true);
    const [verb,value]=action.split('/');
    if(this.unified&&action==='archives'){
      const section=this.area;
      this.stack.length=1;this.open('archives');this.state.section=section;
      this.animate('open',origin,env);return;
    }
    if(action==='settings'){env.settings();return;}
    if(!this.unified&&env.xr&&(screen==='brief'&&typeof id!=='string'&&action==='confirm'||screen==='checkpoint'&&['confirm','restart'].includes(action))&&
      this.launchAreaClear?.()===false){
      state.note='레일에서 3m 이상 물러난 뒤 출격하세요.';
      env.cue('hangarDenied');env.draw(true);return;
    }
    if(screen==='checkpoint'&&(action==='confirm'||action==='restart')){env.launch(action==='confirm');return;}
    if(screen==='brief'&&action==='confirm'){
      if(typeof id==='number'&&(!this.available(id)||state.unselected)){
        env.cue('hangarDenied');env.draw(true);return;
      }
      if(env.parked()){this.open('checkpoint',null,2);this.animate('open',origin,env);}
      else env.launch(false);
      return;
    }
    if(screen==='dock'){
      this.open(action);
      this.welcome();
      this.state.news=this.life.visit(action,this.signals(p)[action]);
      if(action==='operations'){
        const next=contracts.findLast(c=>this.available(c.number));
        if(next)this.jump('orders/'+next.number);
      }
    }else if(verb==='mail'){
      markMailRead(p,value,this.mailReader);this.save();this.open('letter',value);
    }else if(verb==='orders'){
      const number=Number(value);
      const ready=this.available(number)&&this.operation(number)!==false;
      this.open('brief',number,ready?1:0);
      this.state.unselected=!ready;
    }else if(verb==='duel'){
      if(!this.duel(entryKey(value)))return;
      this.open('brief',value,1);
    }else if(verb==='pick'&&card.benchDetail){
      state.choice=action.slice(5);state.note='';
      env.cue('move');env.draw(true);return;
    }else if(['apply','up','tune'].includes(verb)){
      const changed=benchChange(screen,id,verb,value,p);
      if(changed)this.save();
      state.note=changed?({apply:'도색 저장',up:'강화 완료',tune:'OS 설정 저장'})[verb]:'적재 한도 또는 보유 B를 확인하세요.';
      env.cue(changed?'upgrade':'hangarDenied');env.draw();return;
    }else if(verb==='archive'){
      this.open('archive',archiveList(p).find(a=>String(a.id)===value).id);
    }else this.open(verb==='color'?'swatches':verb,value);
    this.animate('open',origin,env);
  }
  handleEquipment({key,action,source},card,p,env){
    const state=this.state,column=card.column;
    const slots=equipmentSlots(p,state),slot=card.slot;
    const list=(state.screen==='shop'&&!p.contracts[1]?.clears?partList:displayParts)(p,state.direct?'direct':state.screen,slot);
    const move=()=>{env.cue('move');env.pulse?.(source,false);env.draw();};
    const enter=(next,kind='open')=>{
      this.hoverPart=null;
      state.column=next;state.spec=state.control=0;state.note='';state.quote=false;
      env.pulse?.(source,true);this.animate(kind,0,env);
    };
    if(key==='back'||key==='cancel'||key==='left'||action==='back'){
      if(state.quote){state.quote=false;env.draw(true);return;}
      if(state.direct&&(state.internalGroup?column===0:column===1)&&key!=='left'){
        this.reset();this.animate('back',0,env);return;
      }
      if(this.unified&&!state.direct&&column&&key!=='left')enter(0,'back');
      else if(column)enter(column-1,'back');
      else if(key!=='left'){
        this.stack.pop();if(this.unified&&this.state.screen==='dock')this.station=null;
        this.animate('back',this.state.row,env);
      }
      return;
    }
    if(key==='up'||key==='down'){
      const direction=key==='up'?-1:1;
      if(column===0)state.slot=((state.slot??0)+direction+slots.length)%slots.length;
      if(column===1&&list.length)state.part=((state.part??0)+direction+list.length)%list.length;
      if(column===2&&card.detail?.controls.length){
        const controls=card.detail.controls;
        state.control=(controls.findIndex(b=>b.selected)+direction+controls.length)%controls.length;
      }
      move();
      return;
    }
    if(key==='confirm'||key==='right'){
      if(column===2&&key==='right')return;
      action=column===0?'slot/'+slot:column===1?list[state.part??0]?.action:card.detail?.controls.find(b=>b.selected)?.action;
    }
    if(key==='prev'||key==='next')action=(column===2?'browse/':column===1?'parts/':'slots/')+key;
    if(!action)return;
    const [verb,arg]=action.split('/');
    if(verb==='slot'){
      const index=slots.findIndex(s=>s.id===arg);
      if(index<0)return;
      if(slots[index].disabled&&!state.direct){env.cue('hangarDenied');return;}
      if(state.slot!==index||!column)state.part=0;
      state.slot=index;
      if(this.unified&&!state.direct&&state.screen==='assembly'){
        state.part=Math.max(0,partList(p,'assembly',arg).findIndex(row=>row.equipped));enter(2);
      }else enter(1);
      return;
    }
    if(verb==='part'&&column){
      const index=list.findIndex(part=>part.id===arg);
      if(index<0)return;
      state.part=index;enter(2);return;
    }
    if(verb==='slots'||verb==='parts'||verb==='stats'){
      const field={slots:'slot',parts:'part',stats:'spec'}[verb];
      const pager={slots:card.slotPager,parts:card.listPager,stats:card.detail?.statPager}[verb];
      if(!pager?.some(row=>row.action===action))return;
      this.hoverPart=null;
      const layout=this.equipmentLayout();
      const size=verb==='stats'?layout.stats:verb==='parts'?layout.parts??layout.rows:layout.rows;
      state[field]=(Math.floor((state[field]??0)/size)+(arg==='prev'?-1:1))*size;
      if(verb==='slots'){state.column=0;state.part=0;}
      if(verb==='parts')state.column=1;
      if(verb==='stats'){
        const controls=this.card().equipment.detail.controls;
        state.control=controls.findIndex(b=>b.action===action);
        if(state.control<0)state.control=controls.findIndex(b=>b.action.startsWith('stats/'));
        state.control=Math.max(0,state.control);
      }
      move();return;
    }
    const detail=card.detail;
    const target=detail?.controls.find(b=>b.action===action);
    if(!target)return;
    if(target.disabled){env.cue('hangarDenied');return;}
    if(action==='quote'||action==='unquote'){
      state.quote=action==='quote';state.control=0;env.cue('confirm');env.draw(true);return;
    }
    if(verb==='browse'){
      state.part+=(arg==='prev'?-1:1);enter(2);return;
    }
    if(action==='assembly-part'){
      const index=partList(p,'assembly',slot).findIndex(part=>part.id===detail.id);
      if(this.unified)this.stack.length=1;
      this.open('assembly');
      Object.assign(this.state,{column:2,slot:state.slot,part:index,spec:0,control:0});
      env.pulse?.(source,true);this.animate('open',0,env);return;
    }
    const shift=['install','purchase-install'].includes(action)?fitting(p,slot,detail.id).moved:null;
    if(!changePart(p,action,slot,detail.id,this.save)){
      state.note='장비 상태를 저장하지 못했습니다.';
      env.cue('hangarDenied');env.draw();return;
    }
    state.quote=false;
    if(action==='remove')state.part=0;
    if(action!=='purchase'){
      env.changedPart?.(slot);
      this.swap={slot,until:env.now()+530};
      env.cue('actuator');
    }
    if(action.startsWith('purchase'))env.cue('confirm');
    state.control=state.spec=0;
    state.note=shift?installNote(slot,shift):({purchase:'구매 완료','purchase-install':'구매 및 장착 완료',install:'장착 완료',remove:'해제 완료'})[action];
    env.pulse?.(source,true);env.cue('upgrade');env.draw(true);
  }

}

const portraitMarkup=paths=>paths?.length?'<span class="raven-portraits">'+paths.map(path=>'<img alt="" src="'+esc(path)+'">').join('')+'</span>':'';
const badge=fresh=>fresh?'<b class="raven-new">NEW</b>':'';
const number=value=>fmt(Math.round(value));
function frameMarkup(card){
  const {metrics,slots,last}=card.frameStatus;
  return '<header>기체 상태 <b>LEGACY-DUMP</b></header><div class="raven-gauges">'+metrics.map(m=>
    '<div><span>'+m.label+'</span><strong>'+number(m.value)+(m.unit?' '+m.unit:'')+'</strong><meter min="0" max="'+m.max+'" value="'+m.value+'" aria-label="'+m.label+'"></meter></div>').join('')+
    '<div><span>B 진행</span><strong>'+card.ravenProgress+' / 100</strong><meter min="0" max="100" value="'+card.ravenProgress+'" aria-label="B 진행"></meter></div></div>'+
    '<div class="raven-loadout">'+slots.map(s=>'<div>'+iconMarkup('weapon')+'<small>'+esc(s.label)+'</small><b>'+esc(s.value)+'</b></div>').join('')+'</div>'+
    '<footer><span>직전 출격</span><strong>'+(last?esc(last.grade)+' · '+number(last.net??0)+' CR':'기록 없음')+'</strong></footer>';
}
// S12-A: the act finale on its card. The film when it exists, else the keyframe slides: each slowly pushes in and
// crossfades into the next (one keyframe rule per slide count, generated with the markup).
function finaleMarkup(f){
  if(f.video)return '<video class="raven-finale-film" src="'+esc(f.video)+'" autoplay muted playsinline loop></video>';
  const slides=f.slides??[],n=slides.length,seconds=f.seconds??6;
  if(n<2)return n?'<img class="raven-brief-art" alt="" src="'+esc(slides[0])+'">':'';
  const name='raven-finale-'+n,step=100/n,fade=Math.min(step*.3,8);
  const keys='@keyframes '+name+'{0%{opacity:0;transform:scale(1)}'+fade.toFixed(2)+'%{opacity:1}'+step.toFixed(2)+'%{opacity:1}'+
    (step+fade).toFixed(2)+'%{opacity:0;transform:scale(1.07)}100%{opacity:0;transform:scale(1.07)}}';
  return '<div class="raven-finale-slides" aria-label="2막 피날레"><style>'+keys+'</style>'+slides.map((src,i)=>
    '<img alt="" src="'+esc(src)+'" style="animation:'+name+' '+(n*seconds)+'s linear '+(i*seconds)+'s infinite'+(i?';opacity:0':'')+'">').join('')+'</div>';
}
function previewMarkup(p){
  if(!p)return '';
  return (p.image?'<img class="raven-preview-art" alt="" src="'+esc(p.image)+'">':portraitMarkup(p.portraits))+
    '<small>'+esc(p.kicker)+'</small><h3>'+esc(p.title)+'</h3>'+
    (p.sponsor?'<div class="raven-fact"><span>의뢰인</span><b>'+esc(p.sponsor)+'</b></div>':'')+
    (p.reward?'<div class="raven-fact"><span>'+(p.kind==='mission'?'기본 보수':'상금')+'</span><b>'+esc(p.reward)+'</b></div>':'')+
    '<div class="raven-preview-state">'+(p.locked?iconMarkup('lock'):'')+esc(p.gate||p.status)+'</div>';
}
const chrome=new WeakMap();
function countUp(node,value,prefix,suffix,previous,immediate){
  if(previous===undefined||previous===value||immediate)return;
  const started=performance.now();
  const tick=now=>{
    if(node.ravenAmount!==value)return;
    const t=Math.min(1,(now-started)/460);
    node.textContent=prefix+number(value+(previous-value)*(1-t)**3)+suffix;
    if(t<1)requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
export function paintHangarComms(element,life){
  const state=chrome.get(element);
  if(!state)return;
  const {radio,news,broadcast}=state;
  broadcast.hidden=!life.announcement;
  if(broadcast.textContent!==(life.announcement??''))broadcast.textContent=life.announcement??'';
  if(life.frameStatus?.last?.id!==state.lastSortie&&life.frameStatus){
    state.lastSortie=life.frameStatus.last?.id;
    state.status.innerHTML=frameMarkup(life);
  }
  radio.hidden=!life.silverhand||life.screen==='act1';
  if(life.silverhand)radio.querySelector('span').textContent=life.silverhand;
  if(news.textContent!==life.bulletin){
    const copy=document.createElement('span');copy.textContent=life.bulletin;
    news.replaceChildren(copy);
  }
}
function decorateHangar(element,card,readCard,focusTick){
  const nav=element.querySelector('.raven-nav'),base=element.querySelector('.raven-base');
  let state=chrome.get(element);
  if(!state){
    const status=document.createElement('aside'),radio=document.createElement('aside'),news=document.createElement('div'),broadcast=document.createElement('output');
    status.className='raven-frame-status';status.setAttribute('aria-label','기체 상태');
    radio.className='raven-silverhand';radio.role='status';radio.innerHTML=iconMarkup('radio')+'<div><b>실버핸드</b><span></span></div>';
    news.className='raven-news';news.setAttribute('aria-label','세계 소식');
    const comms=document.createElement('aside');
    comms.className='h3-comms';
    comms.append(radio,news);
    base.prepend(comms);
    const guide=element.querySelector('.roam-guide');
    if(guide)base.prepend(guide);
    broadcast.className='h2-broadcast';broadcast.hidden=true;
    base.before(status,broadcast);
    state={status,radio,news,broadcast,funds:[]};chrome.set(element,state);
    [...nav.querySelectorAll('button')].forEach((item,i)=>{
      const tab=sectionTabs[i];
      item.innerHTML='<kbd>'+(i+1)+'</kbd>'+iconMarkup(tab.action)+'<span class="raven-command-title">'+esc(tab.label)+'</span><b class="raven-new" hidden>NEW</b><small class="h1-unread" hidden></small>';
      item.setAttribute('aria-label',tab.label);item.title=tab.label;
      item.toggleAttribute('data-divider',i===2||i===4);
    });
    let focused='';
    element.addEventListener('focusin',e=>{
      const action=e.target.dataset.hangarAction;
      if(!action||element.hidden)return;
      if(focused!==action&&e.target.matches('.raven-nav button,.raven-item')){
        if(!state.restoring)focusTick?.();
        focused=action;
      }
      if(e.target.matches('.raven-item')){
        const preview=element.querySelector('.raven-active-preview');
        if(preview&&readCard)preview.innerHTML=previewMarkup(readCard().preview);
      }
    });
    element.addEventListener('pointerover',e=>{
      const target=e.target.closest('.raven-nav button');
      if(e.pointerType==='mouse'&&target&&!target.contains(e.relatedTarget))target.focus({preventScroll:true});
    });
  }
  const {status}=state;
  status.hidden=!!card.console||card.screen!=='dock';
  if(card.frameStatus){
    status.innerHTML=frameMarkup(card);
    state.lastSortie=card.frameStatus.last?.id;
    card.console?.tabs.forEach((tab,i)=>{
      const item=nav.children[i];
      item.querySelector('.raven-new').hidden=!tab.fresh;
      const count=item.querySelector('.h1-unread');
      count.hidden=!tab.count;
      count.textContent=tab.count||'';
    });
  }
  // S9-D: the large-model grade rides the existing B readout (no new HUD element).
  element.querySelector('#raven-b small').textContent=' · 강화 '+(card.steps??0)+(card.grade?' · '+card.grade:'');
  element.querySelector('#h1-mail').textContent='메일 '+(card.unread??0);
  const back=element.querySelector('#h1-return');
  back.hidden=!card.console?.backTo;
  [element.querySelector('#credits'),element.querySelector('#raven-b span')].forEach((node,i)=>{
    const value=card.funds[i],previous=state.funds[i];
    if(value===previous)return;
    node.ravenAmount=value;
    if(i)node.textContent='B '+fmt(value);
    else countUp(node,value,'',' CR',previous,matchMedia('(prefers-reduced-motion: reduce)').matches);
  });
  state.funds=card.funds;
  paintHangarComms(element,card);
}

function itemMarkup(r){
  if(r.training){
    const state=r.disabled?'잠김':r.passed?'이수':r.recommended?'추천':r.fresh?'미이수':'재도전';
    return '<button type="button" class="raven-item simulator-row" data-training-row data-hangar-action="'+esc(r.action)+'"'+
      (r.selected?' data-selected="true" aria-current="true"':'')+(r.disabled?' aria-disabled="true"':'')+
      ' aria-label="'+esc(r.course+' '+r.label+' · '+state+' · '+r.value)+'">'+
      '<span class="sim-code">'+esc(r.code)+'</span><span class="sim-level">'+esc(r.course)+'</span>'+
      '<span class="sim-title">'+esc(r.subject)+'</span>'+(r.recommended&&!r.disabled?'<b>추천</b>':'')+
      '<span class="sim-stamp" data-complete="'+r.passed+'" title="'+state+'">'+
      (r.disabled?iconMarkup('lock'):r.passed?'<svg aria-hidden="true" viewBox="0 0 32 32"><path d="m6 16 7 7 14-15" stroke="currentColor" stroke-width="3.6" fill="none"/></svg>':'')+
      '</span></button>';
  }
  const block='<small>'+esc(r.value)+(r.control?'<b class="raven-item-control">'+esc(r.control)+'</b>':'')+'</small>'+
    (r.detail?'<span class="raven-item-spec">'+esc(r.detail)+'</span>':'');
  return '<button type="button" class="raven-item" data-hangar-action="'+esc(r.action)+'"'+(r.training?' data-training-row':'')+(r.turretRange?' data-turret-row':'')+
    (r.contract?' data-contract="'+r.contract+'"':'')+(r.selected?' data-selected="true"':'')+
    (r.active?' aria-pressed="true"':'')+
    (r.disabled&&!r.teaser?' aria-disabled="true"':'')+'><span class="raven-item-name">'+
    (r.swatch?'<i style="--swatch:'+esc(r.swatch)+'"></i>':r.portraits?.length?'':iconMarkup(r.icon??(r.training?'':r.action.split('/')[0])))+
    portraitMarkup(r.portraits)+'<span class="raven-item-label">'+esc(r.label)+'</span>'+
    (r.recommended?'<b class="raven-new">추천</b>':r.unread?'<span class="h2-unread-dot"><span>미읽음</span></span>':badge(r.fresh))+
    (r.grade?'<b class="h2-grade">'+esc(r.grade)+'</b>':'')+'</span>'+block+'</button>';
}

function actionMarkup(row,label=row.label,primary=false){
  return '<button type="button" class="'+(row.primary?'primary h3-bench-action':primary?'primary':'sub-button')+'" data-hangar-action="'+esc(row.action)+'"'+
    (row.ariaLabel?' aria-label="'+esc(row.ariaLabel)+'"':'')+
    (row.selected?' aria-pressed="true"':'')+(row.disabled?' aria-disabled="true"':'')+
    (row.primary&&row.disabled?' disabled':'')+
    (row.action==='confirm'&&label==='출격'&&!row.disabled?' id="brief-go"':'')+'>'+esc(label)+'</button>';
}

const pathsMarkup=(items,active)=>'<ol class="h21-path">'+items.map(({label,value,key})=>
  '<li'+(key===active?' aria-current="step"':'')+'><b>'+esc(label)+'</b>'+(value?'<small>'+esc(value)+'</small>':'')+'</li>').join('')+'</ol>';
const frameSummary=(items,active)=>'<div class="h21-frame" data-r-content>'+frameOutline(active)+'<ul>'+items.map(row=>
  '<li'+(row.id===active?' data-active':'')+' title="'+esc(row.value)+'">'+iconMarkup('slot-'+row.id)+'<span>'+esc(row.value)+'</span></li>').join('')+'</ul></div>';
const modulePanel=(kind,body)=>'<div class="h21-module" data-module="'+kind+'" data-r-content>'+body+'</div>';
const stepper=row=>'<div class="h21-stepper">'+actionMarkup(row.prev)+'<output>'+esc(row.value)+'</output>'+actionMarkup(row.next)+'</div>';

function managementSummary(summary){
  if(!summary)return '';
  const {kind,title}=summary;
  let content;
  if(kind==='paint')content='<div class="h22-paint-saved">'+summary.channels.map(row=>'<div><i style="--swatch:'+esc(row.before)+'"></i><b>'+
    esc(row.label)+'</b><span>'+esc(row.beforeName)+'</span></div>').join('')+'</div>';
  if(kind==='upgrade')content='<div class="h22-upgrade-summary">'+summary.tracks.map(row=>'<div><b>'+esc(row.name)+'</b><span>'+esc(row.before)+
    '</span><span>'+(row.after?'→ '+esc(row.after):'최대')+'</span><small>'+(row.after?fmt(row.cost)+' B':'Lv. 20')+'</small></div>').join('')+'</div>';
  if(kind==='archives')content='<div class="h22-collection"><span>'+summary.unlocked+' / '+summary.records.length+'</span><div class="h21-mail-track" role="meter" aria-label="기록 수집" aria-valuemin="0" aria-valuemax="'+
    summary.records.length+'" aria-valuenow="'+summary.unlocked+'"><i style="--level:'+summary.unlocked/summary.records.length+'"></i></div></div><div class="h22-record-grid">'+summary.records.map(row=>
    '<div'+(row.unlocked?' data-collected':'')+' title="'+(row.unlocked?esc(row.title):'잠김')+'">'+iconMarkup(row.unlocked?'archives':'lock')+'<span>#'+esc(row.id)+'</span></div>').join('')+'</div>';
  if(kind==='mail')content='<div class="h22-mail-summary"><span>수신 '+summary.total+' · 미읽음 '+summary.unread+'</span>'+summary.stages.map(stage=>
    '<span>'+stage+'장 완료 후 수신</span>').join('')+(summary.invitation?actionMarkup(summary.invitation):'<span>접수된 첨부 없음</span>')+'</div>';
  return '<section class="h22-summary" data-summary="'+kind+'"><h3>'+esc(title)+'</h3>'+content+'</section>';
}

function benchConsole(card){
  const b=card.benchDetail;
  const heading='<h3>'+esc(b.label)+'</h3>';
  if(card.paintChannels){
    const swatches='<div class="h1-swatches">'+card.swatches.map(row=>'<button type="button" data-hangar-action="'+row.action+
      '" aria-pressed="'+row.selected+'" style="--swatch:'+row.swatch+'"><i></i><span>'+esc(row.label)+'</span></button>').join('')+'</div>';
    const pairs=card.paintChannels.map(row=>'<div'+(row.active?' data-active':'')+'><b>'+esc(row.label)+'</b><span><i style="--swatch:'+esc(row.before)+
      '"></i>'+esc(row.beforeName)+'</span><em>→</em><span><i style="--swatch:'+esc(row.after)+'"></i>'+esc(row.afterName)+'</span></div>').join('');
    return heading+swatches+modulePanel('paint',pairs);
  }
  if(b.tuningStatus){
    const t=b.tuningStatus,source=b.facts.find(row=>row.label==='해금 출처');
    return heading+modulePanel('tuning-effect','<div class="h21-effect">'+(t.amount?'<strong>'+esc(t.amount)+'</strong>':iconMarkup('os'))+
      '<div><b>'+esc(b.facts[0].value)+'</b><p>'+esc(t.effect)+'</p></div></div><div class="h21-tuning-source">'+
      (t.portrait?'<img alt="" src="'+esc(t.portrait)+'">':iconMarkup('arena'))+'<span>'+esc(source.value)+'</span></div>'+
      (t.input?'<div class="h21-input"><kbd>'+esc(t.input)+'</kbd><span>'+esc(b.facts.find(row=>row.label==='전투 조작').value)+'</span></div>':''))+
      modulePanel('lamps',t.lamps.map(row=>'<div data-state="'+row.state+'"'+(row.active?' data-active':'')+'>'+
        (row.state==='locked'?iconMarkup('lock'):'<i></i>')+'<span>'+esc(row.name)+'</span></div>').join(''));
  }
  const {amount,cost,maxed}=b.balance,chosen=b.tracks.find(row=>row.active),scale=Math.max(amount,cost,1);
  const tracks=b.tracks.map(row=>'<div class="h21-track"'+(row.active?' data-active':'')+'><header><b>'+row.name+'</b><small>Lv. '+row.level+
    '/'+row.cap+'</small></header><div class="h2-upgrade-gauge" style="grid-template-columns:repeat('+row.cap+',1fr)" aria-label="'+row.level+'/'+row.cap+'">'+Array.from({length:row.cap},(_,i)=>
    '<i'+(i<row.level?' data-filled':i===row.level&&row.next?' data-next':'')+'></i>').join('')+'</div></div>').join('');
  return heading+modulePanel('tracks',tracks)+modulePanel('upgrade-cost',b.facts.slice(0,2).map(factMarkup).join('')+
    '<div class="h22-effect-values"><span>'+esc(chosen.name)+'</span><b>'+esc(chosen.before)+'</b><em>→</em><strong>'+esc(chosen.after??'최대')+'</strong></div>')+
    '<div class="h21-budget" data-r-content><span>보유 <strong>'+fmt(amount)+' B</strong>'+
    (!maxed&&amount>=cost?' → '+fmt(amount-cost)+' B':'')+(b.balance.steps?' · 전 항목 합계 '+b.balance.steps+'회':'')+'</span><div class="h22-budget-track"><div class="h21-mail-track"><i style="--level:'+amount/scale+
    '"></i></div>'+(!maxed?'<div class="h21-mail-track"><i style="--level:'+cost/scale+'"></i></div>':'')+'</div></div>';
}

function consoleDetail(card){
  const {console:model,equipment:e}=card,preview=model.preview;
  if(e)return comparisonMarkup(e,iconMarkup);
  if(card.benchDetail)return benchConsole(card);
  const letter=card.mailPreview;
  if(card.mailStatus){
    const {total,unread}=card.mailStatus;
    return (letter?'<article class="h3-letter" data-r-content><header>'+(letter.portrait?'<img alt="" src="'+esc(letter.portrait)+'">':iconMarkup(letter.from==='실버핸드'?'radio':'mail'))+
      '<div><h3>'+esc(letter.title)+'</h3><p>'+esc(letter.from)+'</p></div></header><p class="raven-message">'+esc(letter.body)+'</p></article>':
      '<p>'+esc(card.message)+'</p>')+modulePanel('mail','<div class="h22-mail-meta"><b>수신 '+total+' · 미읽음 '+unread+'</b>'+
      (letter?.stage?'<span>'+letter.stage+'장 완료 후 수신</span>':'')+'</div>'+
      (letter?.contract?'<div class="h22-mail-links">'+(letter.invitation?actionMarkup(letter.invitation):'')+actionMarkup(letter.contract)+'</div>':''));
  }
  if(card.preferenceDetail){
    const p=card.preferenceDetail;
    const heading='<div class="h22-settings-head">'+iconMarkup(p.icon)+'<h3>'+esc(card.title)+'</h3></div>';
    if(p.controls)return modulePanel('setting',heading+'<p>'+esc(p.description)+'</p><div class="h22-controls">'+p.bindings.map(([hand,bindings],i)=>
      '<div><header><canvas width="164" height="112" aria-hidden="true" data-hand="'+(i?'right':'left')+'"></canvas><b>'+esc(hand)+'</b></header>'+
      bindings.map(([key,label])=>'<div><kbd>'+esc(key)+'</kbd><span>'+esc(label)+'</span></div>').join('')+'</div>').join('')+
      '</div><div class="h22-diagnostics">'+factMarkup(line('','VR FPS',p.diagnostics.fps))+factMarkup(line('','추적',p.diagnostics.tracking))+'</div>');
    return modulePanel('setting',heading+stepper(p)+'<p>'+esc(p.description)+'</p>'+pathsMarkup(p.labels.map((label,key)=>({label,key})),p.selected)+
      p.related.map(row=>'<div class="h22-setting-row"><b>'+esc(row.label)+'</b>'+stepper(row)+'<p>'+esc(row.description)+'</p></div>').join(''));
  }
  if(card.archiveRecord){
    const a=card.archiveRecord;
    return modulePanel('archive','<header>'+portraitMarkup(a.portraits)+'<div><small>#'+esc(a.id)+'</small><h3>'+esc(card.title)+'</h3>'+
      (a.source?'<span>'+iconMarkup('lock')+esc(a.source)+'</span>':'')+'</div></header><p class="raven-message">'+esc(card.message)+'</p>'+
      (a.frame?'<div class="h21-archive-frame">'+frameOutline()+'<div><b>'+esc(a.frame)+'</b>'+factMarkup(line('','AP',number(a.ap)))+
        factMarkup(line('','ACS',number(a.acs)))+'</div></div>':'')+
      pathsMarkup(Array.from({length:a.count},(_,i)=>({label:String(i+1).padStart(2,'0'),key:i+1})),a.page));
  }
  if(card.lesson){
    const s=card.lesson,{locked,image}=card.mission,reward=card.rewardItem;
    const record=card.facts.find(r=>r.label==='최고 기록');
    const credits=reward?.credits?' + '+format(reward.credits)+' CR':'';
    const item=reward?reward.name+(reward.claimed?'':credits):card.facts.find(r=>r.label==='첫 보상')?.value;
    return '<article class="sim-info" data-r-content><header><small>'+esc(s.code)+'　'+esc(s.course)+'</small><h3>'+esc(s.name)+'</h3></header>'+
      '<img alt="" class="sim-art" src="'+esc(image)+'">'+
      (locked?'<p>'+esc(card.gate)+'</p>':
      '<section><h4>훈련 목표</h4><p>'+esc(s.goal)+'</p><p class="sim-terrain">'+esc(s.opponents)+'　·　'+esc(s.limit)+(s.id==='tr-08'?'':'　·　지정 기체 대여')+'</p></section>'+
      '<section><h4>합격 조건</h4><ul>'+s.checks.map(c=>'<li>'+esc(c)+'</li>').join('')+'</ul></section>'+
      (item?'<div class="sim-prize"><h4>'+(reward?.claimed?'지급 완료':'첫 합격 보상')+'</h4><p>'+esc(item)+'</p></div>':'')+
      (card.trainingPassed?'<div class="sim-best">✓ 이수　'+(record?.value?'최고 기록　'+esc(record.value):'')+'</div>':''))+'</article>';
  }
  if(card.mission){
    const {image,locked}=card.mission;
    const head='<header class="h21-mission-art" data-r-content'+(locked?' data-locked':'')+'>'+
      (image?'<img alt="" src="'+esc(image)+'">':'')+'<div><small>'+esc(card.kicker)+'</small><h3>'+esc(card.title)+'</h3></div>'+
      (locked?iconMarkup('lock'):'')+'</header>';
    const people=card.missionPeople.length?'<div class="h21-mission-people" data-r-content>'+card.missionPeople.map(factMarkup).join('')+'</div>':'';
    const brief=card.briefing?'<p class="raven-message h21-briefing'+(card.expandedCopy||locked?'':' h21-excerpt')+'">'+esc(card.briefing)+'</p>':'';
    const checks=card.checks?'<div class="h2-launch-check" data-r-content><b>출격 점검</b><div>'+card.checks.map(r=>'<span'+
      (r.value==='초과'?' class="part-excess"':'')+'>'+esc(r.label)+' <b>'+esc(r.value)+'</b></span>').join('')+
      (card.caution?'<span class="h21-soft-limit">'+esc(card.caution)+'</span>':'')+'</div></div>':'';
    const facts='<div class="h21-mission-facts">'+card.facts.filter(row=>!card.missionPeople.includes(row)).map(row=>
      row.traits?traitMarkup(row):factMarkup(row,['목표','선택 목표','해금 보상'].includes(row.label))).join('')+'</div>';
    const trainingChecks=card.trainingChecks?.length?'<ul class="h21-route h21-training-checks" aria-label="합격 조건">'+
      card.trainingChecks.map(check=>'<li>'+iconMarkup(card.trainingPassed?'fitted':'goal')+'<span>'+esc(check)+'</span></li>').join('')+'</ul>':'';
    const route=card.route?'<ol class="h21-route">'+card.route.map(row=>'<li'+(row.id===Number(card.mission.kicker.slice(-2))?' aria-current="step"':'')+'>'+iconMarkup(row.cleared?'fitted':row.status==='출격 가능'?'operations':'lock')+
      '<b>'+esc(row.number)+'</b><span>'+esc(row.title)+'</span><small>'+esc(row.cleared?'완료':row.status)+'</small></li>').join('')+'</ol>':'';
    return head+people+brief+trainingChecks+(card.expandedCopy?'':facts)+checks+(!locked?'<div class="h21-deck-keys"></div>':'')+
      (card.training?'':modulePanel('acts',pathsMarkup(model.groups.filter(group=>group.action!=='act/training').map((group,i)=>
        ({label:group.label,value:group.value.split(' · ')[0],key:i+1})),card.act)+route));
  }
  const visual=card.visual,heading=(preview||card.screen==='archives'&&card.message)?
    '<header class="h2-report-head">'+portraitMarkup(visual?.portraits)+'<div><small>'+esc(card.kicker??'')+'</small><h3>'+
    esc(card.title)+'</h3>'+(visual?.frame?'<p>'+esc(visual.frame)+'</p>':'')+'</div></header>':'';
  const meters=card.meters?'<div class="h2-duel-meters"><header><span></span><span>상대</span><span>내 기체</span></header>'+
    card.meters.map(([key,rival,own])=>{
      const max=Math.max(rival,own,1);
      return '<div><b>'+esc(key)+'</b>'+[rival,own].map(value=>'<span>'+(value==null?'???':number(value))+'<i style="--level:'+(value??0)/max+'"></i></span>').join('')+'</div>';
    }).join('')+'</div>':'';
  if(card.rankPath){
    const record=card.arenaRecord;
    const prize=record&&card.facts.find(r=>r.label==='첫 승리 보상');
    const rules=record?['1대1','리페어 0',returnLine?'가상 전장':'간이 장소'].map((rule,i)=>'<span>'+iconMarkup(['arena','service','operations'][i])+rule+'</span>').join(''):
      '<span>'+iconMarkup('lock')+esc(card.gate)+'</span>';
    return heading+meters+(card.weapons?.length?'<div class="h2-weapons">'+card.weapons.map(weapon=>
      '<span>'+iconMarkup('weapon')+esc(weapon)+'</span>').join('')+'</div>':'')+
      (card.traits?.length?'<div class="h3-traits">'+card.traits.map(traitMarkup).join('')+'</div>':'')+(prize?'<div class="bench-prize"><span>'+esc(prize.label)+'</span><b>'+esc(prize.value)+'</b></div>':'')+modulePanel('arena',
      '<div class="h21-arena-frame"><canvas data-rival-thumbnail width="256" height="192" aria-label="상대 기체 정면"></canvas><div class="h21-rules">'+rules+'</div></div>'+
      pathsMarkup(card.rankPath.map(r=>({label:r.rank,key:r.active})),true)+
      (record?'<div class="h21-record">'+card.facts.filter(r=>r!==prize&&r.label!=='규칙'&&r.label!=='도선').map(factMarkup).join('')+
      '<div class="h21-mail-track"><i style="--level:'+(record.played?1/Math.max(1,record.attempts):0)+'"></i></div></div>':''));
  }
  return heading+meters+(card.weapons?.length?'<div class="h2-weapons">'+card.weapons.map(weapon=>
    '<span title="'+esc(weapon)+'">'+iconMarkup('weapon')+esc(weapon)+'</span>').join('')+'</div>':'')+
    (card.message?'<p class="raven-message">'+esc(card.message)+'</p>':'')+
    (card.status?'<p class="raven-state">'+esc(card.status)+'</p>':'')+
    (card.reason?'<p class="raven-reason">'+esc(card.reason)+'</p>':'')+
    (card.facts??[]).map(factMarkup).join('')+
    (card.checks?'<div class="h2-launch-check"><b>출격 점검</b><div>'+card.checks.map(r=>'<span'+
      (r.value==='초과'?' class="part-excess"':'')+'>'+esc(r.label)+' <b>'+esc(r.value)+'</b></span>').join('')+'</div></div>':'')+
    (card.unlocks?.length?'<h3>해금</h3><ul>'+card.unlocks.map(value=>'<li>'+esc(value)+'</li>').join('')+'</ul>':'');
}
function traitMarkup(row){
  return '<div class="raven-fact raven-traits" data-wide><span>'+esc(row.label)+'</span><b>'+traitChips(row.traits).map(([icon,text,kind])=>
    '<i'+(kind?' data-trait="'+kind+'"':'')+'>'+iconMarkup(icon)+esc(text)+'</i>').join('')+'</b></div>';
}
function factMarkup(row,wide=false){
  return '<div class="raven-fact"'+(wide===true?' data-wide':'')+'><span>'+esc(row.label)+'</span><b>'+iconMarkup(row.icon)+portraitMarkup(row.portraits)+esc(row.value)+'</b></div>';
}
function consoleRows(model){
  const heading=(group,action,compact=false)=>'<'+(action?'button type="button" data-hangar-action="'+action+'" aria-expanded="'+group.selected+'"':'div')+
    (compact?' title="'+esc(group.value)+'"':'')+' class="h2-group"><b>'+esc(group.label)+'</b>'+
    (compact?'':badge(group.fresh)+'<small>'+esc(group.value)+'</small>')+'</'+(action?'button':'div')+'>';
  if(model.groups?.at(-1).selected)return '<div class="h21-training-groups">'+
    model.groups.map(group=>heading(group,group.action,true)).join('')+'</div>'+model.list.lines.map(itemMarkup).join('');
  if(model.groups)return model.groups.map(group=>heading(group,group.action)+
    (group.selected?model.list.lines.map(itemMarkup).join(''):'')).join('');
  if(!model.bands)return model.list.lines.map(itemMarkup).join('');
  const rows=model.list.lines;
  const entries=Object.entries(model.bands);
  return entries.map(([band,group],i)=>{
    const items=rows.filter(row=>row.band===band);
    const first=rows[0]?.band??entries[0][0],last=rows.at(-1)?.band??entries.at(-1)[0];
    const start=model.list.page===0?0:entries.findIndex(([id])=>id===first);
    const end=model.list.page===model.list.pageCount-1?entries.length-1:entries.findIndex(([id])=>id===last);
    return i>=start&&i<=end?heading(group)+items.map(itemMarkup).join(''):'';
  }).join('');
}
const panelButton=(action,label,selected)=>actionMarkup({action,label,selected});
function fitComparison(section,expanded){
  const body=section.querySelector('[data-h3-body="detail"]');
  if(!body)return;
  const rows=[...body.querySelectorAll('[data-stat]')];
  const comparison=body.querySelector('.h1-comparison');
  const toggle=section.querySelector('[data-hangar-action="expand"]');
  if(!toggle||!comparison)return;
  const info=comparison.querySelector('.h1-part-info');
  const scroll=body.scrollTop;
  body.scrollTop=0;
  if(info)info.hidden=true;
  for(const row of rows)row.hidden=false;
  const limit=body.getBoundingClientRect().bottom;
  const shown=rows.filter(row=>row.getBoundingClientRect().bottom<=limit+.5).length;
  if(!expanded)rows.slice(shown).forEach(row=>row.hidden=true);
  if(info){
    info.hidden=!expanded&&shown<rows.length;
    if(!info.hidden&&!expanded&&info.getBoundingClientRect().bottom>limit+.5)info.hidden=true;
  }
  toggle.hidden=!expanded&&(!info||!info.hidden)&&shown===rows.length;
  const hint=matchMedia('(pointer: coarse)').matches?'':'[F] ';
  toggle.textContent=expanded?'접기':hint+'펼침'+(shown<rows.length?' · '+(rows.length-shown)+'행':'');
  body.scrollTop=expanded?scroll:0;
}
function rollFrameTotals(section,previous){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const cell of section.querySelectorAll('[data-roll-key]')){
    const number=cell.querySelector('[data-roll]'),after=Number(number.dataset.roll);
    const before=previous.get(cell.dataset.rollKey);
    if(before===undefined||before===after)continue;
    const start=performance.now();
    number.textContent=format(before);
    cell.animate([{backgroundColor:'#294950'},{backgroundColor:'transparent'}],{duration:220});
    const roll=now=>{
      if(!number.isConnected)return;
      const fraction=Math.min(1,(now-start)/220);
      number.textContent=format(before+(after-before)*fraction);
      if(fraction<1)requestAnimationFrame(roll);
    };
    requestAnimationFrame(roll);
  }
}
function unifiedHangar(card,element,section,focus){
  const {console:model,equipment:e}=card,{area,list,scroll}=model;
  element.dataset.hangarArea=area;element.dataset.hangarScreen=card.screen;
  section.hidden=false;section.classList.add('h3-console','h1-console');section.dataset.menu=card.screen;
  section.dataset.focus=model.focus;
  section.toggleAttribute('data-direct',!!card.direct);
  section.toggleAttribute('data-part-grid',!!e);
  delete section.dataset.transition;delete section.dataset.partColumn;
  for(const tab of element.querySelectorAll('.raven-nav button')){
    const active=tab.dataset.hangarAction==='section/'+area;
    tab.classList.toggle('current',active);tab.setAttribute('aria-pressed',String(active));
  }
  const tabbar=model.subtabs.map(row=>'<button type="button" data-hangar-action="'+esc(row.action)+'" aria-pressed="'+row.selected+
    '" title="'+esc(row.label)+'">'+iconMarkup(row.icon)+'<span>'+esc(row.label)+'</span>'+(row.count?'<b>'+row.count+'</b>':badge(row.fresh))+'</button>').join('');
  const shop=card.screen==='shop';
  const filterButtons=e&&shop&&!e.selling?panelButton('filter/affordable','예산 내',e.affordable):'';
  const filters=e?(shop?panelButton('shop-mode/buy','구매',!e.selling)+panelButton('shop-mode/sell','판매',e.selling):'')+
    panelButton('sort',shopSorts[e.sort])+filterButtons:'';
  const typeFilters=e?.filters.length?'<nav class="h3-type-filters" aria-label="부품 유형">'+e.filters.map(row=>
    '<button type="button" data-hangar-action="'+esc(row.action)+'" aria-pressed="'+row.selected+'">'+esc(row.label)+'</button>').join('')+'</nav>':'';
  const representative=e?.detail&&e.listRows.find(row=>row.id===(e.previewPart??e.selected))?.representative;
  const gridFocus=e?'<div class="h3-grid-focus" title="'+esc(e.detail?.label??e.slotLabel)+'"><b>'+
    esc(e.detail?.label??e.slotLabel)+'</b>'+(representative?'<span class="h3-focus-stat"><span class="h3-focus-marker">▲ </span>'+
    esc(representative.label)+' '+partChange(representative)+'</span>':'')+
    (e.listRows.some(row=>row.price)?'<span class="h3-grid-unit">단위 천 CR</span>':'')+'</div>':'';
  const listRows=e?'':'<div class="raven-list"'+(card.training?' data-training-list':'')+'>'+consoleRows(model)+'</div>';
  const pages=listPageControls(e,list);
  const pageButton=(row,label)=>'<button type="button" data-hangar-action="'+row.action+'" aria-label="'+label+'"'+
    (row.disabled?' disabled':'')+'>'+row.label+'</button>';
  const listPager=pages?'<nav class="h1-page-strip" aria-label="목록 쪽 넘김">'+pageButton(pages.prev,'이전 쪽')+
    '<span>'+pages.page+'/'+pages.count+'</span><span class="h1-page-dots" aria-hidden="true">'+
    Array.from({length:pages.count},(_,i)=>'<i'+(i+1===pages.page?' data-current':'')+'></i>').join('')+'</span>'+
    pageButton(pages.next,'다음 쪽')+'</nav>':'';
  const shortcut=e&&!shop&&!card.direct&&!card.retry?panelButton('shop-part','부위 상점 '+e.offerCount+'종'):'';
  const scrollControl=!e&&!pages?'<button type="button" data-list-scroll hidden>▼ 더 보기</button>':'';
  const detailButtons=(e?.detail?[...e.detail.actions,{action:'expand',label:'[F] 펼침'}]:card.buttons).map(row=>
    actionMarkup(row,row.label,!row.disabled&&primaryAction(row.action)&&!(row.action==='purchase'&&e.detail.actions.some(b=>b.action==='purchase-install')))).join('');
  const emptySlot=e&&!e.detail&&shop?'입고 예정 부위는 슬롯에서 확인할 수 있습니다.':'';
  const feedback=card.benchFeedback||e?.note;
  const presets=card.loadouts?'<div class="h2-loadouts" data-r-content><h3>구성 저장</h3>'+
    frameSummary(card.buildSummary.slice(0,4))+card.loadouts.map(({index,saved,mounted})=>'<div class="h21-preset"><b>'+String(index+1).padStart(2,'0')+'</b><span>'+
      (saved?mounted.filter(row=>row.fitted).map(row=>iconMarkup('slot-'+row.id)).join('')||'빈 구성':'빈 칸')+'</span>'+
      actionMarkup(button('loadouts/save/'+index,'저장'),'저장',true)+(saved?panelButton('loadouts/load/'+index,'불러오기'):'')+'</div>').join('')+'</div>':'';
  const quote=Number.isInteger(scroll.overwrite)?'<div class="h1-confirm" role="group" aria-label="구성 덮어쓰기"><h3>구성 '+(scroll.overwrite+1)+
    ' 덮어쓰기</h3><footer>'+actionMarkup(button('loadouts/overwrite/'+scroll.overwrite,'덮어쓰기'),'덮어쓰기',true)+panelButton('back','취소')+'</footer></div>':
    (e?.detail?.confirmation?transactionMarkup(e.detail):card.confirmation?
    '<div class="h1-confirm" role="group" aria-label="'+esc(card.confirmation.title)+'"><h3>'+esc(card.confirmation.title)+'</h3><p>'+
    esc(card.confirmation.reason||card.title)+'</p><footer>'+card.confirmation.buttons.map(row=>actionMarkup(row,row.label,primaryAction(row.action)&&
        (row.action!=='launch/restart'||!card.confirmation.buttons.some(b=>b.action==='launch/resume')))).join('')+'</footer></div>':'');
  const archive=card.archivePager?'<nav class="h1-page-strip" aria-label="본문 쪽 넘김">'+
    pageButton(card.archivePager.buttons[0],'이전 쪽')+'<span>'+card.archivePager.page+'/'+card.archivePager.count+'</span>'+
    pageButton(card.archivePager.buttons[1],'다음 쪽')+'</nav>':'';
  const active=document.activeElement?.dataset.hangarAction;
  const oldList=section.querySelector('[data-h3-body="list"]');
  const previousMetrics=new Map([...section.querySelectorAll('[data-roll-key]')].map(node=>
    [node.dataset.rollKey,Number(node.querySelector('[data-roll]').dataset.roll)]));
  const same=section.h1State===scroll;
  const scrollAreas=[...section.querySelectorAll('[data-h3-body]')];
  if(section.h1State)for(const node of scrollAreas)section.h1State['scroll-'+node.dataset.h3Body]=node.scrollTop;
  if(section.h3SpecView!==e?.specView)scroll['scroll-detail']=0;
  section.h3SpecView=e?.specView;
  section.h1State=scroll;
  if(!section.h1Size){
    section.h1Size=new ResizeObserver(()=>{
      if(section.classList.contains('h1-console')&&section.clientHeight)fitComparison(section,section.h1State.expanded);
    });
    section.h1Size.observe(section);
  }
  section.innerHTML='<div class="h3-list h3-panel"><header>'+panelButton('back','‹ 뒤로')+'<h2>'+
    esc(e?e.slotLabel:card.training?'트레이닝':list.title??card.title)+(card.training?' <small>'+list.lines.filter(r=>r.passed).length+' / '+list.lines.filter(r=>r.training&&!r.disabled).length+' 이수</small>':'')+(e?' <small>'+e.listCount+'종'+(shop&&!e.selling?' · 구매 '+e.available:'')+'</small>':'')+
    '</h2>'+(e&&card.screen==='assembly'&&!card.retry?panelButton('loadouts','구성 저장'):'')+
    (filters?'<nav class="h1-filters" aria-label="목록 정렬과 필터">'+filters+'</nav>':'')+
    '</header>'+(tabbar?'<nav class="h1-management" aria-label="관리 분류">'+tabbar+'</nav>':'')+
    '<div data-h3-body="list" class="raven-console-body'+(e?' h1-parts':'')+'">'+(e?
      slotRail(e,iconMarkup)+'<div class="h3-grid-column">'+typeFilters+gridFocus+candidateList(e,iconMarkup,scroll.flip)+'</div>':
      listRows+managementSummary(model.summary))+'</div>'+
    // HANGAR-SHOP: on the part screens the action strip shares the footer row with the page arrows.
    (e?'<footer class="h1-pager" data-strip-footer>'+actionStripMarkup(e.strip,row=>actionMarkup({...row,primary:false},row.label,row.primary&&!row.disabled))+
      listPager+shortcut+'</footer>':
      listPager||shortcut||scrollControl?'<footer class="h1-pager">'+listPager+shortcut+scrollControl+'</footer>':'')+'</div>'+
    '<div class="h3-center">'+(e?.detail?.placeholder&&!e.detail.fieldCasing&&!e.showCurrent?'<small class="h3-stage-placeholder">임시 외형</small>':'')+(e?totalsStrip(e):'')+'</div>'+
    '<div class="h3-detail h3-panel"'+(quote?' data-confirming':'')+'><div data-h3-body="detail" class="raven-console-body h21-body"'+(quote?' inert':'')+'>'+
      (presets||consoleDetail(card))+(emptySlot?'<p>'+esc(emptySlot)+'</p>':'')+'</div><footer class="h21-actions"'+(quote?' inert':'')+'>'+
      (presets?panelButton('back','닫기'):card.gate?'<span class="h21-gate">'+iconMarkup('lock')+esc(card.gate)+'</span>':
        (card.launchReason?'<span class="part-excess" role="status">출격 불가 · '+esc(card.launchReason)+'</span>':'')+archive+detailButtons+
        (card.retryAction?actionMarkup(card.retryAction):''))+
      (feedback?'<span class="h3-bench-feedback" role="status" title="'+esc(feedback)+'">'+esc(feedback)+'</span>':'')+'</footer>'+quote+'</div>'+
    (e?'<div class="h3-rotate-notice" role="note"><strong>기기를 가로로 돌려 주세요</strong><p>상점과 어셈블리는 가로 화면에서 부품 목록·기체·스펙을 함께 보여 줍니다.</p>'+
      panelButton('back','‹ 뒤로')+'</div>':'');
  for(const canvas of section.querySelectorAll('.h22-controls canvas')){
    drawInteractionIcon(canvas.getContext('2d'),{device:'xr',hand:canvas.dataset.hand,control:'stick'},2,2,2,0,true,false);
  }
  const nextList=section.querySelector('[data-h3-body="list"]');
  const oldGrid=oldList?.querySelector('.h1-candidates'),nextGrid=nextList.querySelector('.h1-candidates');
  if(e&&same&&oldGrid?.textContent===nextGrid.textContent){
    const prior=[...oldGrid.children],next=[...nextGrid.children];
    if(prior.length===next.length&&prior.every((node,i)=>node.dataset.hangarAction===next[i].dataset.hangarAction&&
      node.querySelector('.h3-thumb')?.outerHTML===next[i].querySelector('.h3-thumb')?.outerHTML)){
      prior.forEach((node,i)=>{
        for(const attr of ['data-current-row','data-selected','data-preview']){
          const value=next[i].getAttribute(attr);
          if(value===null)node.removeAttribute(attr);else node.setAttribute(attr,value);
        }
      });
      nextGrid.replaceWith(oldGrid);
    }
  }else if(!e&&same&&oldList?.textContent===nextList.textContent&&
    oldList.querySelector('.h22-summary')?.outerHTML===nextList.querySelector('.h22-summary')?.outerHTML){
    const before=[...oldList.querySelectorAll('button')],after=[...nextList.querySelectorAll('button')];
    // Completion and lock symbols are SVG. A first clear can leave all visible text unchanged.
    if(before.length===after.length&&before.every((node,i)=>node.dataset.hangarAction===after[i].dataset.hangarAction&&
      node.getAttribute('aria-label')===after[i].getAttribute('aria-label')&&node.getAttribute('aria-disabled')===after[i].getAttribute('aria-disabled'))){
      before.forEach((node,i)=>{
        for(const attr of ['data-current-row','data-selected','data-preview','aria-pressed','aria-current']){
          const value=after[i].getAttribute(attr);
          if(value===null)node.removeAttribute(attr);else node.setAttribute(attr,value);
        }
      });
      nextList.replaceWith(oldList);
    }
  }
  if(e?.detail&&!presets&&!quote)fitComparison(section,e.expanded);
  if(e)rollFrameTotals(section,previousMetrics);
  for(const node of section.querySelectorAll('[data-h3-body]'))node.scrollTop=scroll['scroll-'+node.dataset.h3Body]??0;
  if(scrollControl){
    const body=section.querySelector('[data-h3-body="list"]'),more=section.querySelector('[data-list-scroll]');
    const refresh=()=>{
      more.hidden=body.scrollHeight<=body.clientHeight+1;
      more.textContent=body.scrollTop+body.clientHeight>=body.scrollHeight-1?'▲ 처음':'▼ 더 보기';
    };
    more.onclick=()=>{
      const toEnd=body.scrollTop+body.clientHeight<body.scrollHeight-1;
      body.scrollTop=toEnd?body.scrollTop+body.clientHeight:0;
    };
    body.onscroll=refresh;refresh();
  }
  // SORTIE-SKY-SHOP: the part list scrolls inside its own element (wheel, touch drag); a new choice made by keys or
  // a gamepad brings its card into view. A re-render with the same choice keeps the reader's scroll position.
  const cards=e&&section.querySelector('.h1-candidates');
  if(cards){
    const chosen=cards.querySelector('[data-current-row]');
    if(chosen&&section.h3Chosen!==e.selected){
      const y=chosen.getBoundingClientRect(),bounds=cards.getBoundingClientRect();
      if(y.top<bounds.top)cards.scrollTop+=y.top-bounds.top;
      else if(y.bottom>bounds.bottom)cards.scrollTop+=y.bottom-bounds.bottom;
    }
    section.h3Chosen=e.selected;
  }
  if(scroll.recenter){
    const listBody=section.querySelector('[data-h3-body="list"]'),selected=listBody.querySelector('[data-selected]');
    if(selected){
      const y=selected.getBoundingClientRect(),bounds=listBody.getBoundingClientRect();
      if(y.top<bounds.top)listBody.scrollTop+=y.top-bounds.top;
      if(y.bottom>bounds.bottom)listBody.scrollTop+=y.bottom-bounds.bottom;
    }
    scroll.recenter=false;
  }
  if(!focus&&active&&document.documentElement.hasAttribute('data-pad')){
    const root=quote?section.querySelector('.h1-confirm'):presets?section.querySelector('.h3-detail'):section;
    root.querySelector('[data-hangar-action="'+CSS.escape(active)+'"]')?.focus({preventScroll:true});
  }
  if(focus){
    // HANGAR-SHOP: on the part screens the third focus column is the list strip, not the detail panel.
    const strip=e&&model.focus===2;
    const scope=model.focus===0?'.h1-slots':strip?'.h3-action-strip':model.focus===2?'.h3-detail':'.h3-list';
    const restore=(active&&section.querySelector('[data-hangar-action="'+CSS.escape(active)+'"]'));
    const target=quote?section.querySelector('.h1-confirm button'):presets?section.querySelector('.h21-preset button'):model.focus===-1?
      element.querySelector('.raven-nav .current'):section.querySelector(scope+(strip?' [aria-pressed="true"]':' [data-selected="true"]'))??restore??section.querySelector(scope+' button');
    target?.focus({preventScroll:true});
  }
}

export function flatHangar(card,element,transition,focus,readCard,focusTick){
  const {screen,lines,buttons}=card;
  const section=element.querySelector('.raven-console');
  decorateHangar(element,card,readCard,focusTick);
  if(card.screen==='dock'&&element.dataset.stationTransition==='close')return;
  section.h3Card=card;
  if(!section.h3Artwork){
    section.h3Artwork=partThumbCount()||loadPartThumbs().then(count=>{
      if(count&&section.h3Card?.equipment&&section.h3Card.console&&!element.hidden)
        unifiedHangar(section.h3Card,element,section,false);
    });
    document.addEventListener('keydown',event=>{
      if(event.code!=='KeyV'||event.altKey||event.ctrlKey||event.metaKey||element.hidden||
        section.hidden||!section.h3Card?.equipment||section.querySelector('[data-confirming]'))return;
      const view=section.querySelector('.h3-spec-switch [aria-pressed="false"]');
      if(!view)return;
      event.preventDefault();
      if(!event.repeat)view.click();
    },true);
  }
  section.classList.toggle('harbor-call',!!card.notice);
  if(card.console){unifiedHangar(card,element,section,focus);return;}
  section.classList.remove('h3-console','h1-console');
  delete element.dataset.hangarArea;
  const previousBody=section.querySelector('.raven-console-body');
  const scroll=section.dataset.menu===screen&&!transition?previousBody?.scrollTop:0;
  delete section.dataset.transition;
  section.hidden=screen==='dock';
  element.dataset.hangarScreen=screen;
  if(transition){
    element.getAnimations().filter(a=>a.id==='raven-selection').forEach(a=>a.cancel());
    const flash=element.animate([{outlineColor:'#f5a35b70'},{outlineColor:'#f5a35b00'}],{duration:180});
    flash.id='raven-selection';
  }
  for(const item of element.querySelectorAll('.raven-nav button')){
    item.classList.toggle('current',item.dataset.hangarAction==='hub/'+({brief:(card.opponent||card.kicker.startsWith('ALL-BENCH'))?'arena':'operations',checkpoint:'operations',archive:'arena',archives:'arena'}[screen]??(benchScreens.includes(screen)?'service':screen)));
    item.dataset.selected=String(screen==='dock'&&'hub/'+hubMenus[card.cursor]?.action===item.dataset.hangarAction);
  }
  element.querySelector('#settings').dataset.selected=String(screen==='dock'&&card.cursor===lines.length);
  if(section.hidden){
    if(transition){
      const nav=element.querySelector('.raven-nav');
      nav.animate([{clipPath:'inset(0 0 0 12%)',opacity:.62,transform:'translateX(-12px)'},{clipPath:'inset(0)',opacity:1,transform:'none'}],{duration:transition.end-transition.at,easing:'ease-out'});
    }
    if(focus)(element.querySelector('.raven-nav [data-selected="true"]')??element.querySelector('#settings'))?.focus({preventScroll:true});
    return;
  }
  section.dataset.menu=screen;
  if(card.equipment){
    equipmentMarkup(section,card,focus);
    applyTransition(section,transition);
    return;
  }
  delete section.dataset.partColumn;
  const groups=[];
  for(const item of lines){
    if(groups.at(-1)?.title!==item.group||!groups.length)groups.push({title:item.group,items:[]});
    groups.at(-1).items.push(itemMarkup(item));
  }
  section.innerHTML='<header><h2>'+esc(card.title)+'</h2><small>'+esc(card.kicker)+'</small></header>'+
    (card.tabs?'<nav class="raven-mail-tabs" aria-label="작전함">'+card.tabs.map(tab=>
      '<button class="sub-button" data-hangar-action="'+tab.action+'" aria-pressed="'+tab.selected+'">'+esc(tab.label)+'</button>').join('')+'</nav>':'')+
    '<div class="raven-console-inner"><div class="raven-console-body">'+(card.portraits?.length?portraitMarkup(card.portraits):card.finale?finaleMarkup(card.finale):card.image?'<img class="raven-brief-art" alt="" src="'+esc(card.image)+'">':'')+
    (card.message?'<p class="raven-message">'+esc(card.message)+'</p>':'')+
    (card.status?'<p class="raven-state">'+esc(card.status)+'</p>':'')+
    (card.reason?'<p class="raven-reason">'+esc(card.reason)+'</p>':'')+
    (card.facts??[]).map(r=>'<div class="raven-fact"><span>'+esc(r.label)+'</span><b>'+esc(r.value)+'</b></div>').join('')+
    (card.unlocks?.length?'<h3>해금</h3><ul>'+card.unlocks.map(value=>'<li>'+esc(value)+'</li>').join('')+'</ul>':'')+
    groups.map(g=>(g.title?'<h3>'+esc(g.title)+'</h3>':'')+'<div class="raven-list">'+g.items.join('')+'</div>').join('')+'</div>'+
    (card.preview?'<aside class="raven-active-preview">'+previewMarkup(card.preview)+'</aside>':'')+'</div>'+
    '<footer><span class="raven-more">'+(card.more?'▼ 더 있음':'')+'</span><div>'+buttons.map(b=>
      '<button type="button" class="'+((b.action==='confirm'||b.action==='act1/training'||b.action==='act1/close'&&buttons.length===1)?'primary':'sub-button')+'" data-hangar-action="'+b.action+'"'+
      (b.action==='confirm'&&screen==='brief'&&!b.disabled?' id="brief-go"':'')+(b.disabled?' aria-disabled="true"':'')+
      (b.selected?' data-selected="true"':'')+'>'+esc(b.label)+'</button>').join('')+'</div></footer>';
  applyTransition(section,transition);
  const body=section.querySelector('.raven-console-body'),more=section.querySelector('.raven-more');
  const watch=()=>{
    more.textContent=card.more||body.scrollHeight-body.clientHeight-body.scrollTop>1?'▼ 더 있음':'';
    const top=body.scrollTop,bottom=top+body.clientHeight;
    for(const item of body.querySelectorAll('.raven-item')){
      const y=item.offsetTop;
      item.toggleAttribute('data-partial',(y<top&&y+item.offsetHeight>top)||(y<bottom&&y+item.offsetHeight>bottom+1));
    }
  };
  body.addEventListener('scroll',watch,{passive:true});
  body.addEventListener('animationend',watch);
  if(scroll)body.scrollTop=scroll;
  watch();
  if(focus){
    const target=section.querySelector('[data-selected="true"]')??section.querySelector('button');
    chrome.get(element).restoring=true;
    target?.focus({preventScroll:true});
    chrome.get(element).restoring=false;
    if(target?.closest('.raven-console-body')){
      const parent=body.getBoundingClientRect(),child=target.getBoundingClientRect();
      if(child.top<parent.top)body.scrollTop+=child.top-parent.top;
      else if(child.bottom>parent.bottom)body.scrollTop+=child.bottom-parent.bottom;
    }
  }
  requestAnimationFrame(()=>{if(body.isConnected)watch();});
}

function applyTransition(section,transition){
  if(transition){
    const {kind,origin,at,end}=transition,back=kind==='back';
    section.dataset.transition=kind;
    section.style.setProperty('--wipe-shift',(back?-1:1)*(12+Math.min(3,origin)*5)+'px');
    section.style.setProperty('--wipe-duration',end-at+'ms');
  }
}
