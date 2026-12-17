import {center,clamp,distance,unit,wallEntry} from './space.mjs';

export const defaultWarningLead=2.4;
export const warningPeriod=(eta,horizon=defaultWarningLead)=>.115+.51*clamp(eta/horizon,0,1);
export const proximityRound=p=>p.owner==='enemy'&&(p.bossRound==='proximity'||p.weapon?.fuseRadius>0);
export const incomingCandidate=p=>p.owner==='enemy'&&p.weapon?.incoming!==false&&
  (p.emplacementIncoming||p.damage>=500||proximityRound(p)||p.weapon?.blastRadius>0);

export function incomingThreats(run){
  const a=run.actor,player=center(a),velocity=a.travelVelocity??{x:0,y:0,z:0};
  const threats=[];
  for(const p of run.projectiles){
    if(!incomingCandidate(p)||p.life<=0)continue;
    const w=p.weapon,kind=w?.kind??p.bossRound??p.style??'projectile';
    // Raven S14-D: a sensor head may warn earlier (frame.warningLead seconds, HD-06).
    const horizon=(w?.warningLead??defaultWarningLead)+(run.frame?.warningLead??0);
    const always=w?.warningFromLaunch===true;
    const x=player.x-p.x,y=player.y-p.y,z=player.z-p.z;
    const direction=unit(p.x-player.x,p.y-player.y,p.z-player.z);
    const vx=p.vx-velocity.x,vy=p.vy-velocity.y,vz=p.vz-velocity.z,v2=vx*vx+vy*vy+vz*vz;
    const t=(x*vx+y*vy+z*vz)/v2;
    let eta=null;
    if(p.impactPrediction)eta=p.life;
    else if(v2>=1&&t>0&&t<=p.life+.12){
      const miss=Math.hypot(x-vx*t,y-vy*t,z-vz*t),margin=proximityRound(p)&&w?.fuseRadius
        ?Math.max(a.radius+.35,w.fuseRadius):a.radius+(w?.blastRadius||.35);
      if(miss<=margin){
        eta=Math.max(0,t-Math.sqrt(Math.max(0,margin*margin-miss*miss)/v2));
        const point={x:p.x+p.vx*eta,y:p.y+p.vy*eta,z:p.z+p.vz*eta};
        if(wallEntry(p,point,run.stage)<1)eta=null;
      }
    }
    if(always&&eta==null)eta=clamp(Number.isFinite(t)?t:p.life,0,p.life);
    const started=always||eta!=null&&eta<=horizon;
    threats.push({id:p.id,x:p.x,y:p.y,z:p.z,direction,eta,kind,started,damage:p.damage,
      distance:distance(p,player),period:warningPeriod(eta??horizon,horizon)});
  }
  return threats.sort((a,b)=>(a.eta??Infinity)-(b.eta??Infinity));
}
