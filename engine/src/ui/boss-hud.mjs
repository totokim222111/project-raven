import {staggerRatio} from '../engine/combat.mjs';

const evasions={sweep:'옆으로 이탈',mortar:'착탄 원 이탈',ring:'상승으로 회피',rain:'표식 사이로 이동',
  heal:'집중 사격으로 차단',barrage:'탄막이 모이면 옆으로 회피',charge:'돌진선 이탈',laserTrain:'조준선 사이로',missile:'폭발 반경 이탈'};

export function bossWarning(run){
  if(run.combatComplete)return '';
  if(run.actor.stagger)return 'ACS 과부하 · 스태거';
  const missionWarning=run.stage.mission?.warning?.(run);
  if(missionWarning)return missionWarning;
  const bosses=run.bosses;
  let next=null,remaining=Infinity;
  for(const b of bosses){
    const time=b.duelCombat?.attack?b.duelCombat.attack.at-run.time:b.pattern?b.pattern.windup-b.phase:b.aim?.volley?.ray?b.aim.left:Infinity;
    if(time<remaining){remaining=time;next=b;}
  }
  if(next){
    if(next.duelCombat?.attack)return next.duelCombat.attack.weapon.name;
    const p=next.pattern;
    if(!p)return next.aim.volley.name+' · 조준선 이탈';
    return [p.variant||p.name,evasions[p.kind]].filter(Boolean).join(' · ');
  }
  if(bosses.some(b=>b.stagger>0))return '보스 스태거 · 직격 기회';
  return bosses.some(b=>b.bossOpeningUntil>run.time)?'공략 기회':'';
}

// HUD-DECLUTTER 2: the danger and state notices that rode the boss tactic line (S2) until round 1. They are not
// boss tactics: the pilot's own ACS overload and a chapter's own hazard / state notice (mission.hudAlert ->
// {text, danger}). The headset shows them in the alert slot under the bore (danger red), the flat glass in the
// column status line where they were before.
export function situationAlert(run){
  if(run.combatComplete)return null;
  if(run.actor?.stagger)return {text:'ACS 과부하 · 스태거',danger:false};
  const alert=run.stage?.mission?.hudAlert?.(run);
  return alert?.text?alert:null;
}

const hpPercent=u=>u.departing&&u.spec.retreatAP===1?0:Math.ceil(100*u.hp/u.maxHp);
const bossIdentity=u=>u.spec.arenaPilot?u.spec.arenaPilot+' / '+u.spec.name:u.spec.name;

export function bossRows(run,target=run.target){
  // HUD-TOP: an escort with a compact (B1) card is shown as a column row while its card runs.
  const carded=u=>u?.intro?.type==='B1'&&u.intro.started&&!u.intro.ended;
  const authored=run.stage?.intro&&run.units.filter(u=>u.intro&&(u.intro.type!=='B1'||carded(u))&&!u.departing&&run.isThreat(u))
    .sort((a,b)=>a.intro.start-b.intro.start);
  const rows=authored?.length?authored:run.bosses;
  if(rows?.length)return rows.slice(0,2);
  return target?.spec.elite&&run.isThreat(target)?[target]:[];
}

// HUD-TOP: the separate intro title (and the frame line under it) is gone; nothing shifts the column.
export function bossStatusOffset(){return 0;}

export function bossReadout(u){
  return bossIdentity(u)+' '+hpPercent(u)+'%'+(u.bossPhase?' · '+u.bossPhase+'단계':'');
}

export function updateBossHud(host,template,run){
  const actors=bossRows(run);
  host.hidden=!actors.length;
  host.dataset.opportunity=String(!run.actor.stagger&&actors.some(u=>u.stagger>0||u.bossOpeningUntil>run.time)&&
    !actors.some(u=>u.duelCombat?.attack||u.pattern||u.aim?.volley?.ray));
  while(host.children.length>actors.length)host.lastElementChild.remove();
  for(const [i,u] of actors.entries()){
    let row=host.children[i];
    if(!row){host.append(template.content.cloneNode(true));row=host.lastElementChild;}
    const hp=row.querySelector('.hp'),acs=row.querySelector('.stagger');
    if(row.dataset.actor!==u.id){
      row.dataset.actor=u.id;
      row.querySelector('b').textContent=bossIdentity(u);
      hp.setAttribute('aria-label',bossIdentity(u)+' AP');
      hp.setAttribute('aria-valuemax',Math.ceil(u.maxHp));
      acs.removeAttribute('aria-hidden');acs.setAttribute('role','meter');acs.setAttribute('aria-label',bossIdentity(u)+' ACS');
      acs.setAttribute('aria-valuemin',0);acs.setAttribute('aria-valuemax',100);
      row.querySelectorAll('.phase-mark').forEach(mark=>mark.remove());
      for(const tier of u.spec.boss?.phases?.slice(1)||[]){
        const mark=document.createElement('span');mark.className='phase-mark';mark.style.left=tier.at*100+'%';
        mark.setAttribute('aria-hidden','true');hp.append(mark);
      }
    }
    row.dataset.staggered=String(u.stagger>0);
    row.querySelector('small').textContent=(u.bossPhase?u.bossPhase+'단계':'중장')+'  '+hpPercent(u)+'%';
    hp.setAttribute('aria-valuenow',Math.ceil(u.hp));
    hp.firstElementChild.style.transform='scaleX('+Math.max(0,u.hp/u.maxHp)+')';
    const strain=staggerRatio(u);acs.setAttribute('aria-valuenow',Math.round(strain*100));
    acs.firstElementChild.style.transform='scaleX('+strain+')';
  }
}
