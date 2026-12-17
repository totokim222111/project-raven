import {staggerRatio} from '../engine/combat.mjs';

const evasions={sweep:'옆으로 이탈',mortar:'착탄 원 이탈',ring:'상승으로 회피',rain:'표식 사이로 이동',
  heal:'집중 사격으로 차단',barrage:'탄막이 모이면 옆으로 회피',charge:'돌진선 이탈',laserTrain:'조준선 사이로',missile:'폭발 반경 이탈'};

export function bossWarning(run){
  if(run.actor.stagger)return 'ACS 과부하 · 스태거';
  const bosses=run.bosses;
  let next=null,remaining=Infinity;
  for(const b of bosses){
    const time=b.pattern?b.pattern.windup-b.phase:b.aim?.volley?.ray?b.aim.left:Infinity;
    if(time<remaining){remaining=time;next=b;}
  }
  if(next){
    const p=next.pattern;
    if(!p)return next.aim.volley.name+' · 조준선 이탈';
    return [p.variant||p.name,evasions[p.kind]].filter(Boolean).join(' · ');
  }
  return bosses.some(b=>b.stagger>0)?'보스 스태거 · 직격 기회':'';
}

export function bossReadout(u){
  return u.spec.name+' '+Math.ceil(100*u.hp/u.maxHp)+'%'+(u.bossPhase?' · '+u.bossPhase+'단계':'');
}

export function updateBossHud(host,template,run){
  const actors=run.bosses,target=run.target;
  if(!actors.length&&target?.spec.elite&&run.isThreat(target))actors.push(target);
  host.hidden=!actors.length;
  host.dataset.opportunity=String(!run.actor.stagger&&actors.some(u=>u.stagger>0)&&!actors.some(u=>u.pattern||u.aim?.volley?.ray));
  while(host.children.length>actors.length)host.lastElementChild.remove();
  for(const [i,u] of actors.entries()){
    let row=host.children[i];
    if(!row){host.append(template.content.cloneNode(true));row=host.lastElementChild;}
    const hp=row.querySelector('.hp'),acs=row.querySelector('.stagger');
    if(row.dataset.actor!==u.id){
      row.dataset.actor=u.id;
      row.querySelector('b').textContent=u.spec.name;
      hp.setAttribute('aria-label',u.spec.name+' AP');
      hp.setAttribute('aria-valuemax',Math.ceil(u.maxHp));
      acs.removeAttribute('aria-hidden');acs.setAttribute('role','meter');acs.setAttribute('aria-label',u.spec.name+' ACS');
      acs.setAttribute('aria-valuemin',0);acs.setAttribute('aria-valuemax',100);
      row.querySelectorAll('.phase-mark').forEach(mark=>mark.remove());
      for(const tier of u.spec.boss?.phases?.slice(1)||[]){
        const mark=document.createElement('span');mark.className='phase-mark';mark.style.left=tier.at*100+'%';
        mark.setAttribute('aria-hidden','true');hp.append(mark);
      }
    }
    row.dataset.staggered=String(u.stagger>0);
    row.querySelector('small').textContent=(u.bossPhase?u.bossPhase+'단계':'중장')+'  '+Math.ceil(100*u.hp/u.maxHp)+'%';
    hp.setAttribute('aria-valuenow',Math.ceil(u.hp));
    hp.firstElementChild.style.transform='scaleX('+Math.max(0,u.hp/u.maxHp)+')';
    const strain=staggerRatio(u);acs.setAttribute('aria-valuenow',Math.round(strain*100));
    acs.firstElementChild.style.transform='scaleX('+strain+')';
  }
}
