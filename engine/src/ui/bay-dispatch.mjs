import {frames,frameOrder,upgrades,upgradeCap,upgradeCost} from '../content/frames.mjs';
import {partners} from '../content/partners.mjs';
import {stageList} from '../content/stages.mjs';
import {cockpitSettings} from './cockpit-options.mjs';
import {diagnosticHelp} from '../render/xr-budget.mjs';
import {healthCaption} from './xr-health-panel.mjs';
import {xrFrameSheet} from './frame-specs.mjs';
import {creditNumber,missionTime,stationLine as line} from './mission-report.mjs';

const number=n=>String(n).padStart(2,'0');
const funds=n=>creditNumber(n)+' C';
const image=stage=>'./assets/stage-test/'+number(stage.episode)+'.webp';
const button=(action,label)=>({action,label});
const back=label=>button('back',label);
const pages=[button('prev','‹  이전 쪽'),button('next','다음 쪽  ›')];
export const dockMenu=(active,flat=false)=>[...(active?[['resume','중단한 작전 재개']]:[]),['operations','작전 목록'],['settings','콕핏 설정'],...(!flat?[['diagnostics','VR 진단']]:[]),['fleet','기체 둘러보기'],['exit',flat?'격납고 나가기':'VR 종료']];
export const serviceActions=['equip',...Object.keys(upgrades),'specs','operations'];
export const operationPageSize=5;

export function bayDispatch(state){
  const {screen,stage,profile,frame,report,detail,specPage,stageRow,settingRow,menuRow,parked,active}=state;
  const roster=state.stages??stageList,next=roster[stageRow],id=screen==='result'?report.frameId:frame.id;
  const base={screen,frameId:id,equipped:profile.frame,accent:partners[id].color,outcome:'',image:'',lines:[],buttons:[],message:'',footer:''};
  if(screen==='result'){
    const again=state.retry?'체크포인트에서 재시작':'재출격';
    const action=report.won?(roster[report.episode]?'다음 작전 준비':'격납고') : again;
    return {...base,kicker:'작전 '+number(report.episode)+'　/　'+(report.won?'회수 완료':'회수 신호'),title:report.title,
      outcome:report.won?'won':'lost',image:report.image,message:report.message,lines:detail?report.details:report.summary,
      settlement:report.settlement,reportDetail:detail,
      buttons:[...(!report.won||roster[report.episode]?[back('격납고로')]:[]),button('settings',detail?'정산 요약':report.settlement?'전투 기록':'보수 상세'),
        ...(state.skipChapter?[button('skip-chapter','이 장 건너뛰기')]:[]),
        ...(!report.won&&state.adjustFailure?[button('adjust-failure','기체 조정 후 재개')]:[]),
        ...(report.won||state.retry?[button('restart',report.won?'재출격':'처음부터')]:[]),button('confirm',action)],footer:action};
  }
  if(screen==='menu')return {...base,kicker:'정비 데크',title:'격납고 메뉴',
    lines:dockMenu(active,state.flat).map(([key,name],i)=>({...line(i===menuRow?'❯':'',name),action:'menu:'+key})),buttons:[back('통로로')],footer:'통로로'};
  if(screen==='diagnostics'){
    const {diagnosticKeys:keys=Object.keys(diagnosticHelp),diagnosticRow:cursor,pendingDiagnostics:pending,
      activeDiagnostics:active=pending,healthSnapshot:summary,diagnosticReentry:reentry}=state;
    const page=Math.floor(cursor/4);
    return {...base,kicker:healthCaption(summary)+'　·　'+(page+1)+' / '+Math.ceil(keys.length/4),title:'VR 진단',compactRows:true,labelFraction:.34,
      lines:keys.slice(page*4,page*4+4).map((key,i)=>key==='self'
        ?{...line((cursor===page*4+i?'❯ ':'')+(state.resumeTrial?'자가 진단 이어가기':'자가 진단 시작'),'자동 비행 · A 떨림 있음 / B 없음'),action:'diag:self'}
        :{...line((cursor===page*4+i?'❯ ':'')+key+'　'+(pending.has(key)?'켜짐':'꺼짐'),
          (active.has(key)!==pending.has(key)?'재입장 대기 · ':'')+diagnosticHelp[key]),action:'diag:'+key}),
      buttons:[back('뒤로'),button('prev','이전'),button('next','다음'),button('clear','진단 모두 끄기'),...(reentry?[button('reenter','VR 재입장')]:[])],
      footer:summary?'기록 설정 '+(summary.flags.join(', ')||'기본')+' · 지연 '+summary.delayed+'회':'meter를 켜면 진단 코드가 표시됩니다.'};
  }
  if(screen==='fleet'){
    const page=state.fleetPage||0,first=page*operationPageSize;
    return {...base,kicker:'함대 정비 통로　/　'+(page+1)+' · '+Math.ceil(frameOrder.length/operationPageSize),title:'기체 둘러보기',
      message:'기체를 고르면 해당 정비대로 이동합니다.',
      lines:frameOrder.slice(first,first+operationPageSize).map((key,i)=>({...line((first+i===state.fleetRow?'❯ ':'')+number(first+i+1)+'　'+partners[key].name,frames[key].name+(key===profile.frame?'　·　출격 지정':'')),action:'berth:'+key})),
      buttons:[back('통로로'),...pages],footer:'기체 정비대 이동'};
  }
  if(screen==='service'){
    const selected=state.serviceRow??0,levels=profile.levels[id]??{};
    const rows=serviceActions.map((action,i)=>{
      const name=action==='equip'?'출격 기체 지정':action==='specs'?'기체 제원':action==='operations'?'작전 목록':upgrades[action].name;
      const lv=levels[action]||0,cost=upgradeCost(lv);
      const value=action==='equip'?(id===profile.frame?'지정됨':partners[id].name+'와 출격'):action==='specs'?frame.role:
        action==='operations'?'브리핑 열기':lv>=upgradeCap?'LV '+lv+' · 최대':'LV '+lv+' → '+(lv+1)+'    '+funds(cost)+(profile.credits<cost?' · 부족':'');
      return {...line((selected===i?'❯ ':'')+name,value),action:'service:'+action,
        disabled:action==='equip'?id===profile.frame:!!upgrades[action]&&(lv>=upgradeCap||profile.credits<cost)};
    });
    return {...base,title:frame.name,kicker:partners[id].name+'　/　정비 단말',image:'./assets/frames/'+id+'.webp',
      message:state.serviceNotice||'보유 '+funds(profile.credits)+'  ·  '+(upgrades[serviceActions[selected]]?.detail??frame.role),
      lines:rows,buttons:[back('통로로'),button('fleet','다른 기체')],footer:'기체 정비'};
  }
  if(screen==='settings')return {...base,kicker:'정비 데크',title:'콕핏 설정',
    lines:cockpitSettings.map((s,i)=>({...line((i===settingRow?'❯ ':'')+s.label,s.labels[s.values.indexOf(profile[s.key]??'')]??'조합'),action:'setting:'+s.key})),
    buttons:[back('메뉴로')],footer:'항목을 눌러 변경'};
  if(screen==='specs'){
    const rows=xrFrameSheet(frame,specPage);
    return {...base,kicker:frame.name+'　/　제원 '+(specPage+1)+'·4',title:['장갑과 전원','추진 성능','무장 출력','무장 재사용'][specPage],
      lines:(specPage<2?rows.slice(0,-1):rows.slice(1)).map(s=>line('',s)),buttons:[back('정비 단말'),...pages],footer:'기체 제원'};
  }
  if(screen==='operations'){
    const first=Math.floor(stageRow/operationPageSize)*operationPageSize,record=profile.campaign.records[next.episode];
    return {...base,kicker:'작전 선택　'+number(next.episode)+' / '+roster.length,title:'전술 브리핑',image:image(next),
      message:next.place+'  ·  '+funds(next.reward)+(record?'  ·  최고 '+missionTime(record.best):''),
      lines:roster.slice(first,first+operationPageSize).map(s=>({...line((s===next?'❯ ':'')+number(s.episode),s.title+(profile.campaign.completed.includes(s.episode)?'　✓':'')),action:'operation:'+s.episode})),
      buttons:[back('통로로'),...pages],footer:'작전 브리핑'};
  }
  if(screen==='checkpoint'&&parked)return {...base,kicker:'기체 회수 기록',title:'체크포인트 재개',
    lines:[line('위치',stage.checkpoints.find(p=>p.id===parked.anchor.id)?.name??parked.anchor.id),line('기체',frames[parked.frame].name),line('경과 시간',missionTime(parked.ledger.elapsed??parked.anchor.time))],
    buttons:[back('브리핑으로'),button('restart','처음부터'),button('confirm','기록에서 재개')],footer:'기록에서 재개'};
  if(screen==='brief'||screen==='launch'){
    const first=stage.plan?.sites[0]?.name??stage.waves[0].site?.name??stage.objectives[0];
    if(screen==='launch')return {...base,kicker:'작전 '+number(stage.episode),title:'출격 허가',image:stage.openingArt,
      message:stage.title,lines:[line('공동 탑승',partners[id].name+' · '+frame.name),line('진입 지점',first)],footer:'계류 해제 중'};
    return {...base,kicker:'작전 '+number(stage.episode)+'　/　브리핑',title:stage.title,image:stage.openingArt,
      message:detail?stage.briefing:stage.winLabel,lines:detail?[line('선택 목표',stage.optional??'폐선의 유물 회수'),line('공동 탑승',partners[id].name+' · '+frame.name)]:
        [line('전역',stage.place),line('첫 목표',first),line('기본 보수',funds(stage.reward))],
      buttons:[back('작전 목록'),button('settings',detail?'목표 요약':'작전 상세'),button('confirm',parked?'출격 기록 확인':'출격')],footer:'출격 브리핑'};
  }
  return {...base,kicker:'함대 정비 통로',title:frame.name,image:'./assets/frames/'+id+'.webp',
    lines:[line('출격 예정',number(stage.episode)+'　'+stage.title),line('잔액',funds(profile.credits))],
    footer:'양손 중 편한 손으로 가리켜 선택'};
}
