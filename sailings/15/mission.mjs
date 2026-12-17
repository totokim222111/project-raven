import {barrier,flight,hull,station,wave,delay,control} from '../routing.mjs';
import {patrol,watchFrames} from '../channel-watch.mjs';
import {carrier,carrierSave,rendezvous} from '../carrier.mjs';
import {rivalSpec,trackPilot} from '../rival-flight.mjs';
import {openBoss} from '../boss-combat.mjs';
import {enemies} from '../../content/stages.mjs';
import {minimaxModel} from '../patch-kit.mjs';
import {bearing,center,clamp,distance,horizontal} from '../../engine/space.mjs';

const ADAPT_MODES=['ballistic','energy','explosive'];
const ADAPT_LABEL={ballistic:'실탄 내성 (에너지/폭발 유효)',energy:'에너지 내성 (실탄/폭발 유효)',explosive:'폭발 내성 (실탄/에너지 유효)'};
const ENERGY_KINDS=new Set(['beam','laser','pulse','plasma','wave','blade','lash']);
const EXPLOSIVE_KINDS=new Set(['barrage','missile','blast','nova','grenade','mortar','proximity','ring']);

const orbit={x:0,z:-24,width:128,depth:132,orbit:1.15,height:15,amplitude:8,rate:1.12,intro:1.0};
const overdrive={...orbit,orbit:1.42,height:11,amplitude:8.5,rate:1.52};

const PATTERNS={
  remix:{name:'패치워크 리믹스 탄막',kind:'barrage',windup:.80,freeze:.28,recovery:1.25,announcedDamage:1880},
  chord:{name:'네온 하모니 플라즈마',kind:'plasma',windup:.76,freeze:.26,recovery:1.30,announcedDamage:2080},
  drop:{name:'베이스 드롭 충격파',kind:'ring',windup:.90,freeze:.34,recovery:1.40,announcedDamage:1780},
};
const order=['remix','chord','drop','remix','chord'];

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const t=speed>0?Math.min(.88,distance(center(u),p)/speed):0;
  return {x:p.x+v.x*t*fraction,y:p.y+v.y*t*fraction,z:p.z+v.z*t*fraction};
}
function startAttack(r,u,key){
  const spec=PATTERNS[key];
  const point=aimLead(r,u,key==='remix'?78:112,.52);
  const at=r.time+spec.windup,tracksUntil=at-spec.freeze;
  const attack={key,weapon:{name:spec.name,kind:spec.kind},point,yaw:bearing(u,r.actor),at,tracksUntil,
    phase:u.hp<u.maxHp*.55?2:1,received:0,recovery:spec.recovery};
  u.duelCombat={attack};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,at);
  r.emit('warning',{id:u.id,kind:spec.kind,name:spec.name,pos:center(u),windup:spec.windup,phase:attack.phase,
    announcedDamage:spec.announcedDamage,aimFreeze:spec.freeze,arsenal:true});
  return attack;
}
function releaseAttack(r,u,attack){
  const origin=center(u),a=r.actor,p2=attack.phase>=2;
  const {key,point}=attack;
  if(key==='remix'){
    const count=p2?12:8;
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?72:64)*Math.PI/180,ignition:.13,
      guidanceSeconds:2.2,terminalDistance:12,trackingRange:p2?122:108,maxTurnAngle:p2?74:66,seekerFov:86};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const yaw=baseYaw+side*(.20+rank*.11),pitch=clamp(basePitch+.10+(rank%3)*.07,-.45,.70);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,p2?82:76,390,108,198,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
  }else if(key==='chord'){
    const spreads=p2?[-.20,-.10,0,.10,.20]:[-.15,0,.15];
    for(const sp of spreads){
      const yaw=bearing(origin,point)+sp,pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,114,p2?700:610,160,220,'plasma',a.id,0,5.2,{kind:'plasma',name:attack.weapon.name});
      Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    }
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }else if(key==='drop'){
    const radius=32;
    r.emit('bossFire',{id:u.id,kind:'ring',pos:origin,radius});
    r.emit('blast',{pos:origin,radius,size:11,owner:'enemy',ownerId:u.id});
    if(distance(origin,center(a))<=radius){
      r.hit(a,p2?1780:1500,520,'enemy',center(a),1,'ring',origin,{bossAttack:attack},u.id);
    }
  }
  openBoss(r,u,'recovery',attack.recovery);
}

function pilot(r,u,dt){
  if(u.id.startsWith('jammer-')){
    u.vx=u.vy=u.vz=0;u.y=0;u.grounded=true;
    return true;
  }
  if(u.id!=='minimax')return false;
  const s=r.route,p2=u.hp<u.maxHp*.55;
  s.adaptIdx??=0;
  s.nextAdapt??=r.time+10;
  if(r.time>=s.nextAdapt){
    s.nextAdapt=r.time+(p2?8:10);
    s.adaptIdx=(s.adaptIdx+1)%ADAPT_MODES.length;
    s.adaptMode=ADAPT_MODES[s.adaptIdx];s.resonatingUntil=0;
    s.flash={text:'미니맥스 속성 전환 · '+ADAPT_LABEL[s.adaptMode],until:r.time+2.8};
    if(!s.doubaoCalled){s.doubaoCalled=true;if(r.stage.radio['s15-c'])r.radio('s15-c');}
  }
  if(p2&&!s.doubaoCalled){
    s.doubaoCalled=true;
    if(r.stage.radio['s15-c'])r.radio('s15-c');
  }
  const t=trackPilot(r,u,dt,p2?overdrive:orbit);
  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack)u.duelCombat=null;
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<=attack.tracksUntil)attack.point=aimLead(r,u,attack.key==='remix'?78:112,.52);
    if(r.time>=attack.at){
      u.duelCombat=null;
      releaseAttack(r,u,attack);
      u.nextPattern=r.time+(p2?2.35:2.95);
    }
    return true;
  }
  if(t>=(u.nextQb??2.4)){
    u.nextQb=t+(p2?2.8:3.9);
    u.flight.side*=-1;
    const face=bearing(u,r.actor),sx=Math.cos(face)*u.flight.side,sz=Math.sin(face)*u.flight.side;
    u.vx=sx*46;u.vz=sz*46;u.flight.climbUntil=r.time+.6;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:sx,dz:sz});
  }
  if(u.sortieReady&&r.time>=(u.nextPattern??=r.time+1.7)){
    const idx=(u.patternIdx??0)%order.length;
    u.patternIdx=idx+1;
    startAttack(r,u,order[idx]);
  }
  return true;
}

export function operation(){
  const sampler={...station('sampler-box','무대 음향 콘솔','샘플러 회수',-42,14,2.2,.4),legend:'유실물',readout:'샘플러',short:'패치워크 음향 샘플러'};
  const mix=[[-34,'실탄'],[0,'에너지'],[34,'폭발']].map(([x,label],i)=>({
    ...station('mix-'+i,label+' 샘플','첫 내성 지정',x,-60,2.22,-x*.011),legend:label,readout:'첫 내성',kind:'wheel'}));
  const jack=carrier(26,18);

  const blocks=[
    barrier('stage-sp-nw',-56,-56,12,12,26),
    barrier('stage-sp-ne',56,-56,12,12,26),
    barrier('stage-sp-sw',-56,14,12,12,24),
    barrier('stage-sp-se',56,14,12,12,24),
    barrier('spire-n',0,-86,18,14,36),
  ];

  return {
    unbaked:true,landscape:'patchwork-dome',ranges:[null,null],atStart:'a',inscription:'REMIX　／　ADAPT',
    limits:{x:98,z:108,ceiling:80},start:{x:0,z:76},floor:()=>-3.8,tide:()=>-4.2,
    blocks,sites:[sampler,...mix,jack],optional:sampler,
    savedRoutes:{td5umo:[0,1,4,5,6,7,8]},
    decks:[
      hull(0,62,38,46),
      hull(0,-22,136,132),
      hull(0,-78,68,24),
    ],
    look:{direction:[-.44,.42,-.79],key:0xf4c4e8,ground:0x1b1628,fog:0x322242},
    checkpoints:[carrierSave(jack)],
    bounties:{minimax:62000,jammer:6500},
    enemies:{...watchFrames,
      jammer:{...enemies.spam,name:'교란 전파탑',model:'bulwark',hp:3600,stability:9999,speed:0,range:45,radius:4.0,center:5.0,boss:null},
      minimax:rivalSpec('미니맥스 · 패치워크 퀸',minimaxModel,26400,2500,[4,1,1.41,2],{frontGuard:.55,customDuel:true,speed:34.3,range:48,cooldown:[1.54,1.13]}),
    },
    steps:[
      {...delay(2.8,'패치워크 돔 무대 진입'),observe:true},
      wave('jammer-towers',[
        flight('jammer-1','jammer',-42,-44,0),
        flight('jammer-2','jammer',42,-44,0),
        flight('jammer-3','jammer',-42,-4,0),
        flight('jammer-4','jammer',42,-4,0),
        flight('jp-1','drone',0,-38,20),
        flight('jp-2','drone',0,-8,22),
      ],'교란 전파탑 4기 파괴'),
      {...control(mix[0]),id:'first-track',label:'미니맥스가 먼저 막을 속성 선택',
        choices:()=>mix,choiceName:o=>o.legend+' 내성 부여',
        perform(r,s,o){
          const key=mix.indexOf(o);
          if(key<0)return false;
          s.adaptIdx=key;s.adaptMode=ADAPT_MODES[key];
          r.zones.add('mix-'+key);
          return true;
        }},
      patrol('monitors','샘플을 덮어쓰려는 회수반 차단',[
        ['keeper',-34,-10,6],['marshal',0,-25],['cutter',37,9,18],['keeper',45,-42,11]
      ]),
      rendezvous(jack,'dock'),
      wave('minimax-duel',[
        flight('minimax','minimax',0,-58,20),
      ],'미니맥스(패치워크 퀸) 격파','b'),
      {...delay(4.4,'교란망 해제 확인','d'),radioWait:true,observe:true},
      {...delay(3.2,'극지 설원 항로 승인','e'),radioWait:true,observe:true},
    ],
    init(r,s){
      s.adaptIdx=Math.max(0,mix.findIndex(o=>r.zones.has(o.id)));s.adaptMode=ADAPT_MODES[s.adaptIdx];s.doubaoCalled=false;
    },
    damage(r,target,amount,hit){
      if(target.id!=='minimax'||hit.by!=='player')return amount;
      const kind=hit.action;
      const mode=r.route?.adaptMode??'ballistic';
      const isEnergy=ENERGY_KINDS.has(kind)||hit.part?.energy===true||ENERGY_KINDS.has(hit.part?.kind);
      const isExplosive=!isEnergy&&(EXPLOSIVE_KINDS.has(kind)||EXPLOSIVE_KINDS.has(hit.part?.kind));
      const isBallistic=!isEnergy&&!isExplosive;
      const resisted=(mode==='energy'&&isEnergy)||(mode==='explosive'&&isExplosive)||(mode==='ballistic'&&isBallistic);
      const s=r.route,channel=isEnergy?'energy':isExplosive?'explosive':'ballistic';
      // A dense stream on one channel can teach the sampler early. The
      // triggering shot still receives the previous multiplier.
      const echo=resisted&&s.resonatingUntil>r.time&&target.stagger<=0;
      hit.impact*=echo?.35:resisted?.65:1.1;
      if(s.nextAdapt-r.time>3&&!(s.resonatingUntil>r.time)&&target.stagger<=0){
        const mix=s.samples??={};
        const band=mix[channel]??={load:0,at:r.time};
        band.load=band.load*Math.exp(-(r.time-band.at)/1.8)+amount;
        band.at=r.time;
        if(band.load>=target.maxHp*.18){
          s.samples={};s.adaptMode=channel;s.adaptIdx=ADAPT_MODES.indexOf(channel);
          s.resonatingUntil=r.time+3.2;
          s.nextAdapt=Math.max(r.time+6.25,s.nextAdapt);
          r.emit('bossRoleChange',{id:target.id,pos:center(target)});
        }
      }
      return amount*(echo?.22:resisted?.55:1.12);
    },
    pilot,
    hint(r,s){
      if(s.step?.id==='jammer-towers'){
        const left=r.units.filter(u=>u.id.startsWith('jammer-')&&u.hp>0).length;
        return {text:`교란 전파탑 파괴 · 남은 ${left}기`,color:'#ff9ee8'};
      }
      if(s.step?.id==='first-track')return {text:'왼쪽 실탄　/　중앙 에너지　/　오른쪽 폭발',color:'#ffcee8'};
      if(s.step?.id==='monitors')return {text:'첫 내성　·　'+ADAPT_LABEL[s.adaptMode],color:'#ffcee8'};
      if(s.step?.id==='minimax-duel'){
        if(s.resonatingUntil>r.time)return {text:'샘플 복제　·　'+ADAPT_LABEL[s.adaptMode],color:'#ffbb7a'};
        const left=s.nextAdapt-r.time;
        if(left>0&&left<=3)return {text:Math.ceil(left)+'초 후　·　'+ADAPT_LABEL[ADAPT_MODES[(s.adaptIdx+1)%3]],color:'#ffbb7a'};
        return {text:ADAPT_LABEL[s.adaptMode??'ballistic'],color:'#ffe08a'};
      }
      return null;
    }
  };
}
