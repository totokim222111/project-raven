import {returning} from './season.mjs';
import {padTargets,padNeighbor,focusPad,scrollPad} from '../ui/controller-settings.mjs';
import {padName,padFamily} from '../engine/bindings.mjs';
import {moveRavenFloor,ravenApproach,ravenStations} from '../engine/hangar-floor.mjs';

export const mailStation=ravenStations.find(s=>s.id==='mail');
export const roamSpawn=()=>({x:0,z:3.45,yaw:0,pitch:.075,walkLimit:-16.76});
export const roamLabels={
  service:'정비 벤치',shop:'상점 진열대',arena:returning?'지능 벤치':'아레나 통신실',operations:'미션 홀로테이블',mail:'메일 · 아카이브',boarding:'탑승 · 출격',settings:'설정',
  ra:'오른손',la:'왼손',rs:'오른어깨',ls:'왼어깨',head:'머리',core:'코어',arms:'팔',
  legs:'다리',booster:'부스터',internals:'내부 장치'
};
export function movePilot(p,side,forward,dt,fast){
  const distance=Math.min(.065,Math.max(0,dt))*(fast?4.65:2.65)/Math.max(1,Math.hypot(side,forward));
  const dx=(side*Math.cos(p.yaw)+forward*Math.sin(p.yaw))*distance;
  const dz=(side*Math.sin(p.yaw)-forward*Math.cos(p.yaw))*distance;
  moveRavenFloor(p,dx,dz);
}
const mouse=(x,y)=>({x,y});
const center=mouse(0,0);
const movement=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight']);
const destinations=ravenStations.filter(s=>s.id!=='settings');
export const sectionIds=['operations','arena','assembly','shop','management'];
const closeControl=(id,label)=>'<button type="button" class="sub-button" data-deck-control="'+id+'">'+label+'</button>';

export function mountRoam(hangar,home,env,available){
  const preview=home.querySelector('#raven-preview');
  const controls=document.createElement('div');
  controls.className='roam-controls';
  controls.innerHTML=closeControl('walk','콘솔 닫기')+closeControl('console','통합 콘솔')+
    closeControl('close','닫기')+'<i class="roam-sight" aria-hidden="true"></i>'+
    '<output class="roam-name"></output><output class="roam-launch"></output>'+
    '<aside class="roam-guide"><b>정비 데크</b><span class="roam-key-guide">WASD 이동 · Shift 달리기 · 드래그 시점 · 1–6 접근</span>'+
    '<span class="roam-touch-guide">왼쪽 스틱 이동 · 오른쪽 드래그 시점</span></aside>'+
    '<nav class="roam-stations" aria-label="스테이션 이동">'+destinations.map((s,i)=>
      '<button type="button" data-visit="'+s.id+'"><kbd>'+(i+1)+'</kbd> '+s.name+'</button>').join('')+'</nav>'+
    '<button type="button" class="roam-use" data-deck-control="use"></button>'+
    '<div class="roam-stick" aria-label="이동 스틱"><i></i></div>';
  home.append(controls);
  const shot=controls.querySelector('.roam-sight');
  const stick=controls.querySelector('.roam-stick'),thumb=stick.firstElementChild,launch=controls.querySelector('.roam-launch');
  const keys=new Set(),p=roamSpawn(),touch={x:0,y:0};
  const use=controls.querySelector('.roam-use');
  const touchInput=matchMedia('(pointer: coarse)');
  let nearby=null,targetAction='';
  const gestures=new Map();
  const clear=()=>{keys.clear();gestures.clear();touch.x=touch.y=0;thumb.style.transform='';};
  const unlock=()=>{if(document.pointerLockElement===preview)document.exitPointerLock();};
  const enter=mode=>{
    if(mode==='roam'&&!hangar.walked){Object.assign(p,roamSpawn());hangar.walked=true;home.dataset.roamIntro='true';}
    hangar.setMode(mode);clear();unlock();input.cursor=center;env.draw(true);
  };
  const close=()=>{hangar.submit({action:'station-close'},env);clear();};
  controls.addEventListener('click',event=>{
    const action=event.target.closest('[data-deck-control]')?.dataset.deckControl;
    const station=event.target.closest('[data-visit]')?.dataset.visit;
    if(station)visit(station);
    if(action==='walk'||action==='console')enter(action==='walk'?'roam':'console');
    if(action==='close')close();
    if(action==='use')input.click(targetAction);
  });
  const visit=id=>{
    const station=ravenStations.find(s=>s.id===id);
    if(!station)return;
    if(hangar.station)close();
    Object.assign(p,ravenApproach(station),{pitch:.095});
    p.x+=.60*Math.sin(station.yaw);p.z+=.60*Math.cos(station.yaw);
    home.dataset.roamIntro='false';
    clear();input.cursor=center;hangar.life.activity();
  };
  const viewPoint=e=>{
    const r=preview.getBoundingClientRect();
    return mouse((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
  };
  const look=(x,y)=>{
    p.yaw+=x*.0028;p.pitch=Math.max(-1.13,Math.min(1.12,p.pitch-y*.0028));
    hangar.life.activity();
  };
  // Keep selection in the game model, but focus the actual live control. Redraws replace the whole console.
  const actionOf=b=>b?.dataset.hangarAction;
  const confirmation='.h1-confirm,[data-strip="confirm"]';
  const sheet=()=>home.querySelector(confirmation)||
    (home.querySelector('.h2-loadouts')?.closest('.h3-detail'))||null;
  const choices=()=>padTargets(sheet()||home,'button[data-hangar-action],button[data-list-scroll],#vr-bay,button[data-deck-control="close"],.raven-base a[href]');
  const find=(list,id)=>id&&list.find(b=>actionOf(b)===id);
  const selected=list=>list.find(b=>b.matches('.part-row[data-selected],.raven-item[data-selected]'))||
    list.find(b=>b.matches('.part-row,.raven-item,.h1-slot[aria-pressed="true"]'))||
    list.find(b=>b.matches('.primary'))||list[0];
  const returns=new Map();
  let inspectAt=null,inspecting=false,orbitAt=0;
  function inspect(pad){
    const now=performance.now(),dt=Math.min(.05,(now-orbitAt)/1000);
    orbitAt=now;
    if(!pad||!inParts()||hangar.launch.active||!available()||hangar.state.quote||hangar.state.loadoutsOpen){
      inspectAt=null;
      if(inspecting)hangar.showCurrent=false;
      inspecting=false;return;
    }
    const [x,y]=pad.look;
    if(Math.abs(x)>.15){
      orbit.yaw=Math.max(-.61,Math.min(.61,orbit.yaw-x*1.28*dt));orbit.until=now+3000;
    }
    if(inspectAt==null)return;
    if(pad.isDown(2)){
      if(!inspecting&&now-inspectAt>=330){
        inspecting=true;hangar.submit({action:'current/on'},env);
      }
      if(inspecting&&Math.abs(y)>.4){orbit.zoom=y<0?1:0;orbit.until=now+3000;}
    }else{
      inspectAt=null;
      hangar.submit({action:inspecting?'current/off':'expand'},env);inspecting=false;
    }
  }
  function deckPad(key){
    const state=hangar.state,modal=sheet(),quote=modal?.matches(confirmation);
    const list=choices(),current=list.includes(document.activeElement)?document.activeElement:selected(list);
    const id=actionOf(current);
    const send=action=>hangar.submit({action},env);
    function restore(action){
      const live=choices();
      focusPad(find(live,action)||selected(live));
    }
    function move(to){
      if(!to)return;
      const dest=actionOf(to);
      if(to.matches('.part-row')&&dest!=='part/'+state.partId||
          to.matches('.h1-slot')&&to.getAttribute('aria-pressed')!=='true'||
          to.matches('.raven-item')&&!to.hasAttribute('data-selected')){
        hangar.submit({action:dest,key:'preview'},env);restore(dest);
      }else{
        if(to!==current)env.cue('move');
        focusPad(to);
      }
    }
    function run(fn,keep){
      const level=quote?2:modal?1:0;
      fn();
      if(hangar.launch.active||home.hidden||document.querySelector('dialog[open]')||!available())return;
      const next=sheet(),depth=next?.matches(confirmation)?2:next?1:0;
      if(depth>level){returns.set(depth,id);focusPad(selected(choices()));}
      else if(depth<level){restore(returns.get(level));returns.delete(level);}
      else restore(keep);
    }
    if(modal&&(key==='back'||key==='menu')){run(()=>send('back'));return true;}
    if(key==='confirm'&&current){
      if(!id){current.click();return true;}
      if(!modal&&id==='back'){return deckPad('back');}
      if(!modal&&current.matches('.h1-slot')){restore('part/'+state.partId);return true;}
      if(!modal&&current.matches('.part-row')){
        state.column=1;run(()=>hangar.submit({key:'confirm'},env),id);return true;
      }
      if(!modal&&current.matches('.raven-item')&&id!=='open-settings'){
        if(!current.hasAttribute('data-selected')){move(current);return true;}
        const detail=list.filter(b=>b.closest('.h3-detail'));
        const target=detail.find(b=>b.matches('.primary,[data-hangar-action="confirm"]'))||
          detail.find(b=>b.closest('.h21-actions'))||detail[0];
        if(target)move(target);else env.cue('hangarDenied');
        return true;
      }
      const stay=/^(shop-mode|filter|sort|type|spec-view|loadouts|swatch|archive-page|set-option|toggle-start|brief-copy|branch-next|turret-kind|expand)(\/|$)/.test(id);
      run(()=>send(id),stay?id:null);return true;
    }
    if(!modal&&(key==='back'||key==='menu')){
      if(state.expanded){run(()=>send('expand'));return true;}
      if(state.briefExpanded){run(()=>send('brief-copy'));return true;}
      if(key==='back'&&current?.closest('.h3-detail,.h3-action-strip,.h1-filters')&&list.some(b=>b.matches('.part-row,.raven-item'))){
        move(selected(list));return true;
      }
      if(hangar.retry){send('back');return true;}
      if(hangar.station)close();
      else if(hangar.returnTab)send('return-tab');
      else enter('roam');
      return true;
    }
    if(['up','down','left','right','previousControl','nextControl'].includes(key)||modal){
      if(modal&&!['up','down','left','right','previousControl','nextControl','section-','section+'].includes(key))return true;
      const axis=key==='up'||key==='down',dir=key==='down'?1:-1;
      let next;
      if(quote&&axis)key=dir>0?'nextControl':'previousControl';
      if(!modal&&current){
        // In a narrow hangar a scrolled part can lie underneath the header.
        // Left/right belong to the current filter strip before spatial lookup.
        const strip=current.closest('.h1-filters,.h3-type-filters');
        if(strip&&(key==='left'||key==='right')){
          const row=list.filter(b=>strip.contains(b));
          next=row[row.indexOf(current)+(key==='left'?-1:1)];
        }
        if(key==='up'&&current.closest('.h3-type-filters'))next=find(list,'shop-mode/'+(state.selling?'sell':'buy'))||find(list,'loadouts');
        if(key==='down'&&current.closest('.h1-filters'))next=list.find(b=>b.closest('.h3-type-filters')&&b.getAttribute('aria-pressed')==='true')||selected(list);
        if(key==='down'&&current.closest('.h3-type-filters'))next=selected(list);
        if(key==='down'&&id==='loadouts')next=selected(list);
        if(key==='up'&&current.closest('.h3-action-strip'))next=selected(list);
        if(key==='up'&&current.closest('.h1-filters,.h3-list header')&&!next)next=find(list,'section/'+hangar.area);
        // A scrolled card can share screen coordinates with the sticky filter and footer.
        // Walk the grid itself before crossing those boundaries.
        const group=['.h1-slot','.part-row','.raven-item'].find(s=>current.matches(s));
        if(group&&axis){
          const rows=list.filter(b=>b.matches(group));
          if(group==='.part-row'){
            const x=current.getBoundingClientRect().left;
            next=padNeighbor(rows.filter(b=>Math.abs(b.getBoundingClientRect().left-x)<3),current,key);
          }else next=rows[rows.indexOf(current)+dir];
          if(!next&&group==='.part-row'){
            if(dir>0)next=list.find(b=>b.closest('.h3-action-strip'));
            else next=list.find(b=>b.closest('.h3-type-filters')&&b.getAttribute('aria-pressed')==='true')||
              list.find(b=>b.closest('.h3-type-filters'))||find(list,'loadouts')||find(list,'shop-mode/buy');
          }
          if(!next)next=padNeighbor(list.filter(b=>b===current||!b.matches('.h1-slot,.part-row,.raven-item')),current,key);
        }
        if(group==='.part-row'&&!axis&&['left','right'].includes(key)){
          const y=current.getBoundingClientRect().top;
          next=padNeighbor(list.filter(b=>b.matches('.part-row')&&Math.abs(b.getBoundingClientRect().top-y)<3),current,key);
          if(!next)next=key==='left'?list.find(b=>b.matches('.h1-slot[aria-pressed="true"]')):
            list.find(b=>b.closest('.h3-action-strip'))||list.find(b=>b.closest('.h3-detail'));
        }
        if(key==='right'&&group==='.h1-slot')next=selected(list);
        if(key==='left'&&current.closest('.h3-detail')&&list.some(b=>b.matches('.raven-item'))&&
          !padNeighbor(list.filter(b=>b.closest('.h3-detail')),current,'left'))next=selected(list);
        if(key==='right'&&group==='.raven-item')next=list.find(b=>b.closest('.h3-detail'));
      }
      next??=padNeighbor(list,current,key);
      move(next||current);return true;
    }
    return false;
  }
  const input={
    scrollPad(amount){
      if(inspectAt!=null||!available()||hangar.launch.active||hangar.mode==='roam'&&!hangar.station)return;
      const dialog=sheet();
      const body=dialog?.matches('.h1-confirm')?dialog:home.querySelector('[data-h3-body="detail"],.raven-console-body');
      scrollPad(body,amount);
    },
    p,cursor:center,
    showPad(pad,b){
      input.pad=pad;inspect(pad);
      const family=pad?padFamily(b)??'xbox':'',screen=hangar.state.screen;
      const key=[family,screen,hangar.mode,!!hangar.station,hangar.state.expanded].join('/');
      const legend=home.querySelector('.h3-tab-keys');
      const toggle=home.querySelector('[data-hangar-action="expand"]');
      const guide=screen==='operations'?home.querySelector('.h21-deck-keys'):null;
      const reception=screen==='act1'?home.querySelector('.harbor-call footer'):null;
      if(input.padGuide===key&&legend===input.legend&&input.toggle===toggle&&guide===input.guide&&reception===input.reception)return;
      input.guide=guide;input.reception=reception;
      input.toggle=toggle;
      input.padGuide=key;input.legend=legend;
      const cap=i=>padName(i,true,b);
      input.useName=pad?cap(0):'';
      if(guide){
        guide.replaceChildren();
        if(pad){
          const branching=home.querySelector('[data-hangar-action="branch-next"]');
          for(const [index,label] of [[0,'결정'],[1,'뒤로'],[2,'브리핑'],[3,branching?'분기 전환':'기체 조정']]){
            const group=document.createElement('span'),icon=document.createElement('b');
            icon.textContent=cap(index);group.append(icon,label);guide.append(group);
          }
        }
      }
      if(reception)for(const button of reception.querySelectorAll('[data-hangar-action]')){
        if(pad)button.dataset.keycap=cap(button.dataset.hangarAction==='act1/close'&&!button.classList.contains('primary')?1:0);
        else delete button.dataset.keycap;
      }
      if(toggle)toggle.textContent=toggle.textContent.replace(/^\[.+?\] /,'['+(pad?cap(2):'F')+'] ');
      const walk=home.querySelector('.roam-key-guide');
      if(walk)walk.textContent=pad?'왼쪽 이동 · 오른쪽 시점 · 십자키 이동처 · '+cap(9)+' 콘솔':'WASD 이동 · Shift 달리기 · 드래그 시점 · 1–6 접근';
      if(legend){
        const page=screen==='operations'?'막·훈련':hangar.area==='management'?'분류':
          screen==='assembly'||screen==='shop'?'부위':'';
        const secondary=page?cap(6)+'/'+cap(7)+' '+page+'  ·  ':'';
        legend.textContent=pad&&guide?cap(4)+' / '+cap(5)+'  탭　　 '+cap(6)+' / '+cap(7)+'  막·훈련':pad?cap(4)+'/'+cap(5)+' 탭  ·  '+secondary+cap(10)+'/'+cap(11)+' 순서 이동  ·  '+cap(0)+' 확정  ·  '+cap(1)+' 뒤로':
          'Q/E 탭 · 방향키 이동 · Enter 확정 · Esc 뒤로';
        const benchmark=screen==='arena'&&pad;
        legend.toggleAttribute('data-bench-legend',benchmark);
        if(benchmark){
          legend.replaceChildren();
          for(const [keys,verb] of [[cap(4)+'/'+cap(5),'탭'],[cap(10)+'/'+cap(11),'순서 이동'],[cap(0),'확정'],[cap(1),'뒤로']]){
            const pair=document.createElement('span'),name=document.createElement('b');
            name.textContent=keys;pair.append(name,' '+verb+' ');legend.append(pair);
          }
        }
      }
      for(const el of home.querySelectorAll('.raven-nav kbd,.roam-stations kbd')){
        if(el.dataset.code==null)el.dataset.code=el.textContent;
        el.hidden=!!pad;
        el.textContent=pad?'':el.dataset.code;
      }
    },
    onPad(button){
      const state=hangar.state,{screen}=state;
      if(hangar.launch.active){
        if(button==='confirm'&&!hangar.launch.skip())hangar.launch.skipBriefing();
        return true;
      }
      if(!available())return false;
      if(screen==='act1'){
        const key=({menu:'back',previousControl:'up',nextControl:'down'})[button]||button;
        hangar.submit({key},env);return true;
      }
      if(hangar.mode==='roam'&&!hangar.station){
        const route=document.activeElement?.dataset.visit;
        if(button==='menu'||button==='back')enter('console');
        else if(button==='view')env.settings();
        else if(button==='confirm'){
          if(route){visit(route);document.activeElement.blur();}
          else input.click(targetAction);
        }else if(['section-','section+'].includes(button)||[12,13,14,15].some(i=>input.pad?.isDown(i))){
          const stations=padTargets(controls,'button[data-visit]'),dir=['section-','up','left'].includes(button)?-1:1;
          const at=route?stations.indexOf(document.activeElement):dir===1?-1:0;
          focusPad(stations[(at+dir+stations.length)%stations.length]);env.cue('move');
        }
        return true;
      }
      if(inspectAt!=null)return true;
      if(deckPad(button))return true;
      const send=action=>hangar.submit({action},env);
      {
        if(button==='section-'||button==='section+'){
          if(hangar.retry)return true;
          const index=sectionIds.indexOf(hangar.area);
          send('section/'+sectionIds[(index+(button==='section+'?1:4))%5]);
          return true;
        }
        const parts=screen==='assembly'||screen==='shop';
        if(button==='group-'||button==='group+'){
          const delta=button==='group+'?1:-1;
          if(parts) {
            const rows=hangar.presentation().equipment?.slotRows;
            if(rows?.length)send('slot/'+rows[((state.slot??0)+delta+rows.length)%rows.length].id);
          }else if(screen==='operations'||hangar.area==='management'){
            const {console:ui}=hangar.presentation();
            const rows=screen==='operations'?ui.groups:ui.subtabs;
            const at=rows.findIndex(o=>o.selected);
            if(rows.length)send(rows[(at+delta+rows.length)%rows.length].action);
          }else button=delta>0?'next':'prev';
          if(parts||screen==='operations'||hangar.area==='management')return true;
        }
        if(button==='detail'){
          if(parts)inspectAt=performance.now();
          else if(screen==='operations')send('brief-copy');
          return true;
        }
        if(button==='option'){
          if(screen==='assembly'&&!hangar.retry)send('shop-part');
          else if(screen==='shop')send('sort');
          else if(screen==='operations')send(home.querySelector('[data-hangar-action="branch-next"]')?'branch-next':'adjust');
          return true;
        }
        if(button==='view'){env.settings();return true;}
      }
      if(['confirm','back','up','down','left','right','next','prev','menu'].includes(button))
        hangar.submit({key:button},env);
      return true;
    },
    advance(dt){
      if(!available()||hangar.mode!=='roam'||hangar.station||hangar.launch.active){keys.clear();return;}
      const pad=input.pad;
      if(pad&&(pad.look[0]||pad.look[1])){
        const delta=Math.min(dt,.065);
        p.yaw+=pad.look[0]*2.29*delta;
        p.pitch=Math.max(-1.13,Math.min(1.12,p.pitch-pad.look[1]*1.71*delta));
        hangar.life.activity();input.cursor=center;
      }
      const x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+touch.x+(pad?.move[0]??0);
      const y=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+touch.y-(pad?.move[1]??0);
      if(x||y){
        if(document.activeElement?.dataset.visit)document.activeElement.blur();
        home.dataset.roamIntro='false';
        movePilot(p,x,y,dt,keys.has('ShiftLeft')||keys.has('ShiftRight')||pad?.isDown(10));
        hangar.life.activity();
      }
    },
    update(action){
      const [kind,id]=action?.split('/')??[];
      const candidate=ravenStations.reduce((best,s)=>{
        const gap=Math.hypot(s.x-p.x,s.z-p.z);
        return gap<(best?.gap??2.5)?{...s,gap}:best;
      },null);
      if(candidate?.id!==nearby?.id&&candidate)env.cue('step');
      nearby=candidate;
      const aimed=kind==='station'?ravenStations.find(s=>s.id===id):null;
      input.aimedStation=aimed?.id;
      const station=aimed??nearby,usable=station&&Math.hypot(p.x-station.x,p.z-station.z)<=2.5;
      const target=kind==='socket'?action:usable?'station/'+station.id:'';
      if(targetAction!==target&&target)env.cue('move');
      targetAction=target;
      const summary=kind==='socket'?hangar.socketStatus(id):station?hangar.stationSummaries?.[station.id]:'';
      const verb=target?input.useName||(touchInput.matches?'사용':'E / 클릭'):'접근';
      const label=kind==='socket'?roamLabels[id]:station?.name;
      const hint=label?[verb+' · '+label,summary].filter(Boolean).join('  ·  '):'';
      if(use.textContent!==hint)use.textContent=hint;
      use.toggleAttribute('aria-disabled',!target);
      shot.toggleAttribute('data-target',!!action);
    },
    paint(){
      const active=hangar.launch.active,screen=hangar.state.screen;
      if(active){
        if(home.dataset.deckView!=='launch')home.dataset.launchFrom=home.dataset.deckView;
        home.dataset.deckView='launch';
        home.dataset.launchPhase=active.phase;
        home.toggleAttribute('data-launch-skip',active.skip);
        launch.textContent=active.phase==='fold'?'출격 승인':active.skip?'아무 키나 눌러 발진 건너뛰기':active.pose.briefing?'아무 키나 눌러 브리핑 건너뛰기':'';
        unlock();
      }else{
        delete home.dataset.launchPhase;delete home.dataset.launchFrom;home.removeAttribute('data-launch-skip');
        home.dataset.deckView=screen==='act1'?'act1':hangar.mode!=='roam'?'console':
          hangar.station==='assembly'?'part':hangar.station?'station':'roam';
        const transition=hangar.deckTransition;
        const elapsed=transition?performance.now()-transition.at:Infinity;
        if(elapsed<(transition?.kind==='open'?500:250)&&!env.reduced())home.dataset.stationTransition=transition.kind;
        else delete home.dataset.stationTransition;
      }
    },
    click(action){
      if(!action)return false;
      const [verb,arg]=action.split('/');
      if(verb==='station'||verb==='socket'){
        if(verb==='station'){
          const s=ravenStations.find(s=>s.id===arg);
          if(!s||Math.hypot(s.x-p.x,s.z-p.z)>2.5)return true;
        }
        unlock();clear();
        hangar.enterStation(verb==='socket'?'assembly':arg,env,arg);return true;
      }
      hangar.submit({action},env);return true;
    }
  };
  const navigate=e=>{
    if(!available()||e.altKey||e.ctrlKey||e.metaKey)return;
    if(hangar.launch.active){if(!e.repeat&&!hangar.launch.skip())hangar.launch.skipBriefing();e.preventDefault();e.stopImmediatePropagation();return;}
    if(hangar.state.screen==='act1')return;
    const roam=hangar.mode==='roam',locked=document.pointerLockElement===preview;
    const panel=!roam||!!hangar.station;
    if(panel&&['Tab','KeyF','KeyX','Enter'].includes(e.code)&&['assembly','shop'].includes(hangar.state.screen)){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat)hangar.submit(e.code==='Enter'?{key:'confirm'}:{action:{Tab:'current/on',KeyF:'expand',KeyX:'sort'}[e.code]},env);
      return;
    }
    const digit=/^(?:Digit|Numpad)([1-6])$/.exec(e.code)?.[1];
    if(digit&&(!panel||digit<6)||panel&&['KeyQ','KeyE'].includes(e.code)){
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      if(!panel)visit(destinations[Number(digit)-1]?.id);
      else{
        const current=Math.max(0,sectionIds.indexOf(hangar.area));
        const index=digit?Number(digit)-1:(current+(e.code==='KeyQ'?4:1))%5;
        hangar.submit({action:'section/'+sectionIds[index]},env);
      }
      return;
    }
    if(roam&&!hangar.station&&e.code==='KeyE'&&targetAction){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)input.click(targetAction);return;
    }
    if(roam&&!hangar.station&&(e.code==='Tab'||e.code==='KeyC')){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)enter('console');return;
    }
    if(e.code==='Escape'&&(hangar.state.screen==='dock'||roam)){
      e.preventDefault();e.stopImmediatePropagation();
      if(locked)unlock();
      else if(hangar.station){
        const state=hangar.state;
        hangar.submit(state.launchConfirm||state.quote||state.upgradeConfirm||state.loadoutsOpen?{key:'back'}:{action:'station-close'},env);
      }
      else if(!roam)enter('roam');
      return;
    }
    if(roam&&!hangar.station&&movement.has(e.code)){
      keys.add(e.code);e.preventDefault();e.stopImmediatePropagation();
    }
  };
  document.addEventListener('keydown',navigate,true);
  document.addEventListener('keyup',e=>{
    keys.delete(e.code);
    if(e.code==='Tab'&&hangar.showCurrent)hangar.submit({action:'current/off'},env);
  },true);
  home.addEventListener('contextmenu',e=>{
    if(!available()||hangar.launch.active||hangar.mode==='roam'&&!hangar.station)return;
    e.preventDefault();hangar.submit({key:'back'},env);
  });
  document.addEventListener('pointerlockchange',()=>{input.cursor=center;clear();});
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clear();unlock();}
    else input.paint();
  });
  home.addEventListener('pointerup',e=>{
    if(hangar.launch.active&&(hangar.launch.skip()||hangar.launch.skipBriefing())){
      e.stopImmediatePropagation();e.preventDefault();
    }
  },true);
  const inParts=()=>['assembly','shop'].includes(hangar.state.screen);
  const orbit=hangar.orbit={yaw:0,zoom:0,until:0};
  let hold=0;
  const interactive=()=>available()&&hangar.mode==='roam'&&!hangar.station&&!hangar.launch.active;
  const start=(e,isStick)=>{
    if(!interactive()||isStick&&hangar.station||e.button!==0)return;
    const target=e.currentTarget;
    gestures.set(e.pointerId,{x:e.clientX,y:e.clientY,travel:0,stick:isStick,target});
    target.setPointerCapture(e.pointerId);
    if(e.pointerType==='touch'){
      home.dataset.deckTouch='true';
      if(!isStick)input.cursor=viewPoint(e);
    }
  };
  stick.addEventListener('pointerdown',e=>start(e,true));
  preview.addEventListener('pointerdown',e=>{
    if(!available()||hangar.launch.active||!inParts()){start(e,false);return;}
    if(e.button!==0)return;
    const prior=[...gestures.values()].find(g=>g.orbit);
    if(prior){orbit.zoom=1-orbit.zoom;orbit.until=performance.now()+3000;}
    gestures.set(e.pointerId,{x:e.clientX,y:e.clientY,orbit:true});
    preview.setPointerCapture(e.pointerId);
    if(e.pointerType==='touch'&&!prior)hold=setTimeout(()=>hangar.submit({action:'current/on'},env),350);
  });
  document.addEventListener('pointermove',e=>{
    const g=gestures.get(e.pointerId);
    if(g?.orbit){
      const dx=e.clientX-g.x;
      if(Math.abs(dx)>2){
        clearTimeout(hold);orbit.yaw=Math.max(-.61,Math.min(.61,orbit.yaw-dx*.006));
        orbit.until=performance.now()+3000;g.x=e.clientX;
      }
      return;
    }
    if(!interactive())return;
    if(document.pointerLockElement===preview){
      if(!hangar.station)look(e.movementX,e.movementY);
      return;
    }
    if(e.pointerType!=='touch'||g&&!g.stick)input.cursor=viewPoint(e);
    if(!g)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(g.stick){
      const d=Math.max(45,Math.hypot(dx,dy));touch.x=dx/d;touch.y=-dy/d;
      thumb.style.transform='translate('+touch.x*28+'px,'+(-touch.y)*28+'px)';
    }else if(!hangar.station){
      g.travel+=Math.hypot(dx,dy);g.x=e.clientX;g.y=e.clientY;look(dx,dy);
    }else if(e.pointerType==='touch'&&Math.abs(dy)>27){
      input.scroll?.(-Math.sign(dy));g.travel+=Math.abs(dy);g.y=e.clientY;
    }
  });
  const end=(e,cancel=false)=>{
    const g=gestures.get(e.pointerId);
    if(!g)return;
    gestures.delete(e.pointerId);
    if(g.orbit){
      clearTimeout(hold);
      if(hangar.showCurrent)hangar.submit({action:'current/off'},env);
      return;
    }
    if(g.stick){touch.x=touch.y=0;thumb.style.transform='';return;}
    if(cancel||g.travel>12||!interactive())return;
    const locked=document.pointerLockElement===preview,point=locked?center:viewPoint(e);
    if(input.click(input.pick?.(point)))return;
  };
  for(const node of [stick,preview]){
    node.addEventListener('pointerup',e=>end(e));
    node.addEventListener('pointercancel',e=>end(e,true));
    node.addEventListener('lostpointercapture',e=>end(e,true));
  }
  preview.addEventListener('wheel',e=>{
    if(inParts()){
      orbit.zoom=e.deltaY<0?1:0;orbit.until=performance.now()+3000;e.preventDefault();
    }
  },{passive:false});
  hangar.roam=input;
}

export function startSetting(hangar,element,cue){
  const row=document.createElement('div');
  row.className='setting-row';row.innerHTML='<b>격납고 시작</b><div>'+
    ['console','roam'].map((mode,i)=>'<button type="button" class="choice" data-deck-start="'+mode+'">'+
      ['통합 콘솔','걸어 다니기'][i]+'</button>').join(' ')+'</div>';
  const buttons=row.querySelectorAll('button');
  const sync=()=>buttons.forEach(button=>{
    const active=hangar.preference.start===button.dataset.deckStart;
    button.classList.toggle('on',active);button.setAttribute('aria-pressed',String(active));
  });
  buttons.forEach(button=>button.onclick=()=>{hangar.remember('start',button.dataset.deckStart);sync();cue('confirm');});
  sync();element.firstElementChild.after(row);
}
