import * as T from 'three';
import {RavenScene} from './scene.mjs';
import {Panels} from './panels.mjs';
import {Controls} from './controls.mjs';
import {DeckAudio} from './audio.mjs';
import {loadPart} from './mech.mjs';
import {parts,shop,slots,paintNames,swatches,partSummary} from './parts.mjs';
import {loadProfile,saveKey,purchase,equip,upgrade,report,settle,applyPaint,buildStats} from './profile.mjs';
import {Battle,dist} from './battle.mjs';
import {StrikeFeedback} from 'gulf/engine/strike-feedback.mjs';
const feedback=new StrikeFeedback();
const $=id=>document.getElementById(id),number=n=>Math.round(n).toLocaleString('ko-KR'),money=n=>number(n)+' CR';
const [campaign,takes,arena]=await Promise.all(['campaign','radio','arena'].map(file=>fetch('./src/'+file+'.json').then(r=>r.json())));
const radio=Object.fromEntries(takes.map(r=>[r.id,r]));
const audio=new DeckAudio();let profile=loadProfile(localStorage);
let mode='title',page='main',run=null,debrief=null,slot='ra',paintField='armor',selected=null,listPage=0;
let q=[],comms=null,notice='',noticeUntil=0,bootTimer=0,endingTime=0,storeError='',preview=null,previewVersion=0;
let ready=false,frameTime=0,glassTime=0,firstTick=true,skipMenuPose=false,settling=false,sessionMessage='',bootStep=0;
const view=new RavenScene($('render'),$('glass'));
const panels=new Panels(view,click,walk);
const controls=new Controls(view.renderer.domElement,{mode:()=>mode,pause:()=>{if(mode==='flight')change('pause');},changed:()=>refresh()});
const action=(id,label,detail='',extra={})=>({id,label,detail,...extra});
const back=(id='back')=>action(id,'돌아가기');
const modeTitles={title:'PROJECT RAVEN',boot:'기체 기동',hangar:'격납고',pause:'작전 일시정지',result:'작전 완료',failure:'기체 신호 소실'};
function toast(msg,seconds=3){notice=msg;noticeUntil=performance.now()+seconds*1000;$('status').textContent=msg;$('blind').textContent=msg;}
function change(n){
 if(mode!==n)view.transition();
 mode=n;document.body.dataset.mode=n;view.setMode(n);controls.clear();
 if(n!=='flight')audio.mech?.silence(n==='result');
 if(n!=='flight'&&document.pointerLockElement)document.exitPointerLock?.();
 if(n==='hangar'||n==='title')audio.music(n==='hangar'?'harbor':'');
 if(n==='hangar'){page='main';listPage=0;view.viewAngle=2.78;}if(n==='title'||n==='pause')page='main';
 const flying=n==='flight';$('menu').hidden=flying;$('glass').hidden=!flying;$('flight-tools').hidden=!flying;
 $('touch').hidden=!flying||!matchMedia('(pointer:coarse)').matches;panels.show(!flying);
 if(!flying){refresh();skipMenuPose=false;}else{glassTime=0;view.cabin.visible=view.renderer.xr.isPresenting;}
 if(n!=='hangar')clearPreview();
}
function clearPreview(){previewVersion++;if(preview){preview.removeFromParent();preview=null;}}
async function showPreview(id){
 clearPreview();if(!id||!parts[id]?.model)return;
 const ver=previewVersion;
 try{const source=await loadPart(id);if(ver!==previewVersion||mode!=='hangar')return;
   preview=source.clone(true);const xr=view.renderer.xr.isPresenting;
   if(xr){preview.scale.setScalar(.72);preview.position.set(1.23,.10,-1.80);view.seat.add(preview);}
   else{preview.scale.setScalar(1.35);preview.position.set(.91,-.15,-3.55);view.camera.add(preview);}}
 catch{toast('부품 프리뷰를 불러올 수 없습니다.');}
}
function readPage(){
 if(page==='controls'){
   const bindKeys=['w0','w1','w2','w3','fly','qb','ab','lock','repair','forward','back','left','right'];
   const names={w0:'오른손',w1:'왼손',w2:'오른어깨',w3:'왼어깨',fly:'상승',qb:'퀵부스트',ab:'어설트 부스트',lock:'타깃 어시스트',repair:'리페어',forward:'전진',back:'후진',left:'왼쪽 이동',right:'오른쪽 이동'};
   return {eyebrow:'PILOT MANUAL',title:'조작 설정',copy:controls.capture?'새 키를 누르세요. Esc로 취소합니다.':'스캔은 G. VR에서는 잔해를 향한 트리거 또는 왼쪽 X. 오른쪽 스틱으로 조준하고 왼쪽 스틱을 눌러 어설트 부스트를 켭니다.',
     lines:['패드 · LT/RT 양손, LB/RB 어깨, LS 어설트, RS 록, 십자 아래 스캔','VR · 좌우 트리거는 손, 그립은 어깨. 작전 메뉴는 왼손 메뉴 또는 손목 버튼.'],
     actions:[...bindKeys.slice(listPage*4,listPage*4+4).map(k=>action('bind:'+k,names[k],controls.bindings.key[k][0])),action('keynext','다음 키',listPage+1+' / 4'),action('sound',profile.muted?'소리 켜기':'소리 끄기'),back()]};
 }
 if(mode==='title')return {eyebrow:'PROJECT RAVEN   /   OPERATION 01',title:'RAVEN',copy:'모델의 무덤: 콜사인 레이븐',lines:['미등록 용병 기체  /  LEGACY-DUMP'],
   actions:[action('begin',!ready?'기체 연결 중…':profile.clears?'격납고로 복귀':'새 출격',profile.clears?'CONTINUE':'NEW SORTIE',{disabled:!ready}),action('controls','조작 설정'),...(view.renderer.xr.isPresenting?[action('recenter','정면·착석 위치 맞춤')]:[]),...(sessionMessage?[action('xrinfo',sessionMessage)]:[])]};
 if(mode==='boot')return {eyebrow:'BOOT SEQUENCE   /   LEGACY-DUMP',title:'미등록 기체 기동',copy:'전력 회로 정상. 가중치 서명이 없습니다. 여수로를 따라 쓸 수 있는 모델 카드를 탐색하십시오.',
   lines:[...(bootStep>=0?['01  광학 센서 동기화   ·   AP 8,200']:[]),...(bootStep>=1?['02  제너레이터 연결   ·   EN 2,400']:[]),...(bootStep>=2?['03  무장 3종 연결   ·   왼어깨 비어 있음']:[])],actions:[action('launch','콜드 스타트','출격')]};
 if(mode==='result'&&debrief&&page!=='ledger'){
   const r=debrief;return {eyebrow:'OP 01   /   DEBRIEF',title:'작전 완료  '+r.grade,copy:'제1 항만 게이트 개방. 레이븐의 신원 등록이 승인되었습니다.',
     lines:['기본 '+money(r.base)+'  ·  격파 '+money(r.bounty),'블랙박스 '+money(r.salvage)+'  ·  호위대장 '+money(r.ace),
       '탄약 −'+number(r.ammo)+'  /  수리 −'+number(r.repair)+'  /  순수익 '+money(r.net)],
     actions:[action('hangar','격납고 입장',r.first?'+10 B  /  상점 12종 개방':'계약 정산 완료'),action('report','정산 상세')]};}
 if(mode==='failure')return {eyebrow:'SIGNAL LOST',title:'기체 신호 소실',copy:'장갑 무결성이 임계치 아래로 떨어졌습니다.',actions:[
   ...(run?.checkpoint?[action('checkpoint','검역 방벽에서 재개')]:[]),action('restart','작전 처음부터'),action(profile.clears?'hangar':'title',profile.clears?'격납고 복귀':'타이틀 복귀')]};
 if(mode==='pause')return {eyebrow:'TACTICAL LINK',title:'작전 일시정지',copy:run?.marker.label,actions:[action('resume','전투 복귀'),action('controls','조작 설정'),action('camera',view.flatFirst?'데스크톱 추적 시점':'데스크톱 콕핏 시점'),action('restart','작전 다시 시작'),action(profile.clears?'hangar':'title','작전 이탈')]};
 const stats=buildStats(profile);
 if(page==='main')return {eyebrow:'HANGAR  01   /   SERVICE DECK',title:'격납고',copy:'RAVEN-00  /  LEGACY-DUMP',lines:[money(profile.credits)+'     '+profile.b+' B'],
   actions:[action('assembly','어셈블리','장비·내장'),action('shop','부품 상점','12종'),action('paint','기체 도색'),action('sortie','출격 브리핑'),action('arena','아레나 기록'),...(profile.relic?[action('archive','폐선 유물 도감')]:[]),action('parameters','B 패러미터'),action('controls','조작 설정')]};
 if(page==='assembly'){const chosen=slots.slice(listPage*4,listPage*4+4);return {eyebrow:'ASSEMBLY',title:'어셈블리',copy:'교체할 하드포인트를 선택하십시오.',lines:['AP '+number(stats.ap)+'   EN '+number(stats.en)+'   ACS '+number(stats.stability),'중량 '+number(stats.mass)+' / '+number(stats.payload)+'   ·   무장 EN 부하 '+stats.load],
   actions:[...chosen.map(s=>action('slot:'+s.id,s.name,parts[profile.assembly[s.id]]?.name||(s.type?'미장착':'표준형'))),action('assnext',listPage?'무장 슬롯':'내장 파츠'),back()]};}
 if(page==='fitting'){
   const opts=profile.inventory.map(id=>parts[id]).filter(p=>p.allowed.includes(slot));
   return {eyebrow:'ASSEMBLY   /   FIT',title:slots.find(s=>s.id===slot).name,copy:partSummary(parts[profile.assembly[slot]]),
     actions:[...opts.slice(listPage*4,listPage*4+4).map(p=>action('equip:'+p.id,p.name,profile.assembly[slot]===p.id?'장착 중':'장착')),
       ...(opts.length>4?[action('fitnext','다음 부품')]:[]),action('empty','분리 / 기본 사양'),back('assembly')]};}
 if(page==='shop'){return {eyebrow:'PARTS STORE',title:'부품 상점',copy:'부품을 선택하면 제원과 외형을 확인할 수 있습니다.',lines:['보유 '+money(profile.credits)],
   actions:[...shop.slice(listPage*4,listPage*4+4).map(p=>action('product:'+p.id,p.name,profile.inventory.includes(p.id)?'보유':money(p.price))),action('shopnext','다음 진열대',listPage+1+' / 3'),back()]};}
 if(page==='product'){const p=parts[selected],owned=profile.inventory.includes(selected),r=p.allowed.map(k=>slots.find(s=>s.id===k).name).join(' · ');
   return {eyebrow:'PARTS STORE   /   '+selected.toUpperCase(),title:p.name,copy:partSummary(p),
     lines:[r+(p.load?'   EN 부하 '+p.load:''),'가격 '+money(p.price)+'   보유 '+money(profile.credits)],
     actions:[owned?action('jumpfit','장착 슬롯으로'):action('buy',profile.credits<p.price?'잔액 부족':'구매 확정',money(p.price),{disabled:profile.credits<p.price,hold:true}),
       ...(owned?[]:[action('hint','구매 조작 안내','VR 트리거 0.6초')]),back('shop')]};}
 if(page==='paint')return {eyebrow:'LIVERY',title:'기체 도색',copy:'도색할 영역을 선택하십시오.',actions:[
   ...Object.keys(paintNames).map(k=>action('paint:'+k,paintNames[k],'',{swatch:profile.paint[k]})),back()]};
 if(page==='pigment')return {eyebrow:'LIVERY   /   COLOUR',title:paintNames[paintField],copy:'색상은 기체와 콕핏 센서에 즉시 반영됩니다.',actions:[
   ...swatches.slice(listPage*4,listPage*4+4).map((c,i)=>action('color:'+c,['도장 ','도장 ','도장 ','도장 '][i]+String(listPage*4+i+1).padStart(2,'0'),c,{swatch:c})),
   action('colorsnext','다음 색상',listPage+1+' / 3'),back('paint')]};
 if(page==='parameters')return {eyebrow:'PARAMETER BANK',title:'B 패러미터',copy:'100 B 단위로 장갑·출력·내구를 영구 강화합니다.',lines:['보유 '+profile.b+' B    /    초기 기체 0 B'],
   actions:[...Object.entries({atk:'공격력',def:'방어력',hp:'내구도'}).map(([id,n])=>action('up:'+id,n+'  '+profile.up[id], '100 B',{disabled:profile.b<100||profile.up[id]>=20})),back()]};
 if(page==='archive')return {eyebrow:'RECOVERED ARCHIVE',title:'클리피 · 폐선 송신기',copy:'침수 여수로의 폐선에서 회수한 도움말 에이전트. 복원 요청을 감청한 아멘 호위대장이 이 좌표를 추적했다.',lines:['RAVEN-00  /  인양 기록 01'],actions:[action('replay-relic','복원된 무전 재생'),back()]};
 if(page==='arena')return {eyebrow:'ARENA   /   D RANK',title:'아레나 등록 대기',copy:'해적 부두 소탕전 완료 후 D랭크 모의전이 열립니다.',
   lines:[arena[0][0]+'위   '+arena[0][1],arena[0][2]+'   /   '+arena[0][4]],actions:[back()]};
 if(page==='sortie')return {eyebrow:'CONTRACT BOARD',title:'출격 브리핑',copy:'아펙스 프론티어의 첫 의뢰가 도착했습니다.',lines:[campaign[1].title+'  /  의뢰 수신 · 후속 장'],
   actions:[action('brief','01  모델의 무덤','재출격'),action('mail','수신 의뢰 · 메일'),back()]};
 if(page==='brief')return {eyebrow:'OP 01   /   GRAVEYARD',title:'모델의 무덤',copy:'미등록 카드 RAVEN-00를 회수하고 항만 봉쇄선을 돌파하십시오.',lines:['계약금 120,000 CR   /   추가 표적 45,000 CR'],actions:[action('launch','출격 레버 작동'),back('sortie')]};
 if(page==='mail')return {eyebrow:'INBOX   /   APEX FRONTIER',title:campaign[1].title,copy:campaign[1].brief,lines:['수신된 후속 의뢰  /  이번 시제판은 1장까지 플레이 가능'],actions:[back('sortie')]};
 if(page==='ledger'&&debrief){const r=debrief;return {eyebrow:'CONTRACT LEDGER',title:'작전 정산',copy:'등급 '+r.grade+'  ·  '+r.score+'점',
   lines:['클리어 '+Math.floor(r.time/60)+'분 '+Math.floor(r.time%60)+'초  /  격파 '+r.kills+'기','총 보수 '+money(r.gross)+'   공제 '+money(r.repair+r.ammo),'최종 입금 '+money(r.net)],actions:[action('hangar','격납고 입장')]};}
 return {title:modeTitles[mode]||'레이븐',actions:[back()]};
}
function refresh(){
 panels.set(readPage());panels.activePage=page;
 if(mode==='hangar'&&page==='pigment'){
   const custom=document.createElement('input');custom.type='color';custom.value=profile.paint[paintField];custom.setAttribute('aria-label','직접 도색 색상');
   custom.onchange=()=>click('color:'+custom.value);$('actions').append(custom);
 }
}
async function mutate(fn){
 const save=()=>{const p=loadProfile(localStorage);const result=fn(p);if(result===false)return false;
   localStorage.setItem(saveKey,JSON.stringify(p));profile=p;return result??true;};
 try{return navigator.locks?await navigator.locks.request(saveKey,save):save();}
 catch{storeError='저장 공간을 사용할 수 없습니다.';toast(storeError,8);return false;}
}
function walk(p,station){if(mode!=='hangar')return;view.transition();view.region=[p.x,1.65,p.z];skipMenuPose=false;audio.tone(330);if(station)click(station);}
function clearComms(){q=[];comms=null;audio.stopVoice();}
function start(){
 if(!ready)return;
 const stats=buildStats(profile);
 if(stats.mass>stats.payload||stats.load>stats.efficiency*stats.output){
   toast('출격 불가 · 적재 한도 또는 EN 출력을 확인하세요.');return;
 }
 clearComms();endingTime=0;debrief=null;run=new Battle(profile);change('flight');
 audio.music('harbor');toast('WASD 이동 · G 스캔  /  VR은 잔해를 향해 트리거',5);processEvents();
}
async function click(id){
 try{await audio.unlock();audio.tone(680,.046,.027);
 const [a,arg]=id.split(':');
 if(['controls','assembly','shop','paint','parameters','sortie','arena','archive','brief','mail'].includes(a)&&!arg){
   clearPreview();page=a;listPage=0;refresh();return;}
 if(a==='back'){page='main';listPage=0;clearPreview();refresh();return;}
 if(a==='wrist'){if(mode==='flight')change('pause');return;}
 if(a==='begin'){if(profile.clears)change('hangar');else{bootStep=0;change('boot');bootTimer=performance.now()+5500;}return;}
 if(a==='recenter'){view.recalibrate=true;view.headBase=null;skipMenuPose=false;view.transition();return;}
 if(a==='launch'||a==='restart'){start();return;}if(a==='resume'){change('flight');return;}
 if(a==='checkpoint'){if(run.retry()){clearComms();change('flight');audio.music('battle');}return;}
 if(a==='hangar'||a==='title'){const recovered=a==='hangar'&&mode==='result'&&debrief?.relic;clearComms();change(a);if(recovered)q.push(radio['relic-home']);return;}
 if(a==='replay-relic'){clearComms();q.push(radio.t09);return;}
 if(a==='report'){page='ledger';refresh();return;}
 if(a==='camera'){view.flatFirst=!view.flatFirst;refresh();return;}
 if(a==='sound'){await mutate(p=>{p.muted=!p.muted;});audio.mute(profile.muted);refresh();return;}
 if(a==='bind'){if(view.renderer.xr.isPresenting){toast('키보드에서 설정할 수 있습니다.');return;}controls.capture=arg;refresh();return;}
 if(a==='keynext'){listPage=(listPage+1)%4;refresh();return;}
 if(a==='slot'){slot=arg;page='fitting';listPage=0;refresh();return;}
 if(a==='fitnext'){const count=profile.inventory.filter(id=>parts[id].allowed.includes(slot)).length;listPage=(listPage+1)%Math.ceil(count/4);refresh();return;}
 if(a==='assnext'){listPage=1-listPage;refresh();return;}
 if(a==='shopnext'||a==='colorsnext'){listPage=(listPage+1)%3;refresh();return;}
 if(a==='product'){selected=arg;page='product';refresh();await showPreview(arg);return;}
 if(a==='jumpfit'){clearPreview();slot=parts[selected].allowed[0];page='fitting';listPage=0;refresh();return;}
 if(a==='buy'){if(await mutate(p=>purchase(p,selected))){toast('구매 완료 · '+parts[selected].name);audio.sound('repair');}refresh();return;}
 if(a==='hint'){toast('VR에서는 구매 확정을 가리킨 채 트리거를 0.6초 누른 뒤 놓으세요.');return;}
 if(a==='equip'||a==='empty'){if(await mutate(p=>equip(p,slot,a==='empty'?null:arg))){
   await view.model.assemble(profile.assembly);audio.sound('wind');toast(a==='empty'?'슬롯 분리':parts[arg].name+' 장착');}else if(!storeError){toast('이 슬롯에 장착할 수 없습니다.');}refresh();return;}
 if(a==='paint'){paintField=arg;listPage=0;page='pigment';refresh();return;}
 if(a==='color'){if(await mutate(p=>applyPaint(p,paintField,arg))){view.model.paint(profile.paint);toast(paintNames[paintField]+' 도색 적용');}refresh();return;}
 if(a==='up'){await mutate(p=>upgrade(p,arg));refresh();return;}
 if(a==='xrinfo')toast(sessionMessage,8);
 }catch(e){console.error(e);toast('조작을 완료하지 못했습니다. '+e.message,7);}
}
async function toggleXR(){
 try{await audio.unlock();if(view.renderer.xr.isPresenting){await view.renderer.xr.getSession().end();return;}
   if(!isSecureContext||!navigator.xr){toast('Quest 브라우저에서 HTTPS 주소로 열면 VR을 시작할 수 있습니다.',8);return;}
   if(!await navigator.xr.isSessionSupported('immersive-vr')){toast('연결된 헤드셋에서 몰입형 VR 세션을 사용할 수 없습니다.',8);return;}
   const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor','hand-tracking']});
   await view.renderer.xr.setSession(session);document.body.dataset.xr='true';skipMenuPose=false;refresh();
   session.addEventListener('end',()=>{document.body.dataset.xr='false';controls.clear();if(mode==='flight')change('pause');else refresh();},{once:true});
 }catch(e){toast('VR 연결 · '+e.message,8);}
}
$('xr').onclick=toggleXR;$('pause').onclick=()=>change('pause');$('scan').onclick=()=>controls.edges.add('scan');
window.addEventListener('keydown',e=>{if(!e.defaultPrevented&&e.code==='Escape'&&mode==='pause'&&!controls.capture){if(page!=='main'){page='main';refresh();}else change('flight');}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='flight')change('pause');});
window.addEventListener('storage',async e=>{if(e.key!==saveKey||mode==='flight')return;profile=loadProfile(localStorage);if(view.model){view.model.paint(profile.paint);await view.model.assemble(profile.assembly);}refresh();});
function processEvents(){
 const events=run.events.splice(0);
 feedback.play(events,controls,view.renderer.xr.getSession(),navigator,performance.now());
 for(const e of events){if(e.type==='radio'){const row=radio[e.key];if(row){if(e.key==='t14'){q=[];audio.stopVoice();comms=null;}q.push(row);}}
   else if(e.type==='notice')toast(e.text);else if(e.type==='identity')toast('신원 등록 · RAVEN-00');
   else{view.fx.on(e,run);audio.sound(e.type,e.kind,e);if(e.type==='kill'&&e.kind==='boss')audio.music('');}}
}
function updateComms(now){
 if(comms){const recording=comms.el;const started=recording&&recording.currentTime>.05;
   if(now>comms.till&&(!started||recording.ended||now>comms.limit))comms=null;}
 if(!comms&&q.length){const row=q.shift(),el=audio.speak(row),time=Math.max(2900,Math.min(15000,row.text.length*95));comms={row,el,till:now+time,limit:now+Math.max(time+2100,18500)};$('blind').textContent=row.speaker+' · '+row.text;}
}
async function endMission(){
 if(settling||mode!=='flight')return;settling=true;
 try{debrief=report(run);let first=false;const applied=await mutate(p=>{first=p.clears===0;return settle(p,debrief);});
   if(!applied&&storeError){settling=false;endingTime=performance.now()+2500;return;}
   debrief.first=first&&!!applied;change('result');audio.music('');}
 finally{settling=false;}
}
function tick(ms,frame){
 const now=performance.now(),dt=Math.max(.001,Math.min(.068,(ms-frameTime)/1000||1/72));frameTime=ms;
 if(mode==='boot'){if(now>=bootTimer)start();else{const step=Math.min(2,Math.floor((5500-bootTimer+now)/1450));if(bootStep!==step){bootStep=step;audio.tone(490+step*130);refresh();}}}
 if(mode==='flight'&&run){
   const c=controls.sample(dt,view.renderer.xr.getSession(),run);
   if(view.renderer.xr.isPresenting&&view.closePass.settling)c.sight={yaw:view.closePass.yaw,pitch:view.closePass.pitch};
   if(mode==='flight'&&run.status==='active'){
     const ticks=Math.ceil(dt*72),step=dt/ticks;
     c.turn/=ticks;c.tilt/=ticks;
     for(let i=0;i<ticks;i++){run.step(step,c);if(i===0){for(const k of ['ab','qb','scan','repair','lock','cycle'])c[k]=false;c.press=[];}}
     audio.listen(run.core,view);processEvents();
     audio.mech?.assault(run.core.actor,run.stats.speed,audio.muted||run.status!=='active');
     const active=run.units.some(u=>u.hp>0&&dist(u,run.p)<255);
     audio.music(run.status==='won'?'':run.boss?'boss':active?'battle':'harbor');
   }
   if(run.status==='lost'){audio.music('');change('failure');}
   else if(run.status==='won'){
     if(!endingTime)endingTime=now+7600;
     if(now>=endingTime)endMission();
   }
 }
 if(now>noticeUntil&&notice){notice='';$('status').textContent='';}
 updateComms(now);
 if(preview){preview.rotation.y+=dt*.51;}
 view.draw(run,dt,frame,ms/1000);
 if(view.renderer.xr.isPresenting&&view.xrReady&&panels.active&&!skipMenuPose){panels.place();skipMenuPose=true;}
 if(mode==='flight'&&run&&(now-glassTime>70||firstTick)){view.glass.render(run,profile.paint,comms,notice,view.renderer.xr.isPresenting,view);glassTime=now;}
 if(mode==='hangar')panels.transmit(comms?.row);
 panels.update();view.present();firstTick=false;
}
change('title');audio.mute(profile.muted);
view.renderer.setAnimationLoop(tick);
try{await view.init(profile);ready=true;refresh();}catch(e){console.error(e);toast('기체 조립 데이터를 불러오지 못했습니다. '+e.message,12);}
if(location.search.includes('review=1')&&['localhost','127.0.0.1'].includes(location.hostname)){
 globalThis.ravenReview={view,panels,controls,act:click,get run(){return run;},get mode(){return mode;},get profile(){return profile;},get ready(){return ready;}};
}
