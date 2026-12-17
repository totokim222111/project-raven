import {center,distance,unit} from './space.mjs';

export const aimBlinkHz=6;
export const damageGrade=damage=>damage>=1000?'critical':damage>=500?'heavy':'light';

export function announceShot(run,id,fields){
  const shot={id,start:run.time,...fields};
  (run.shotAnnouncements??=new Map()).set(id,shot);
  if(shot.sound&&!shot.legacyStartCue)run.emit('aimWarning',{id:shot.sourceId,shotId:id,pos:shot.origin,phase:'start',kind:shot.kind});
  return shot;
}

export function advanceAnnouncement(run,shot){
  if(!shot||shot.locked||shot.lockAt==null||run.time+1e-8<shot.lockAt)return;
  shot.locked=true;
  if(shot.sound)run.emit('aimWarning',{id:shot.sourceId,shotId:shot.id,pos:shot.origin,phase:'lock',kind:shot.kind});
}

export function endAnnouncement(run,id){run.shotAnnouncements?.delete(id);}

export function recordBossAnnouncement(run,event,data){
  if(event==='warning'&&data.windup>0&&data.pos&&data.kind!=='heal'){
    const source=run.units.find(u=>u.id===data.id);
    if(source?.rivalId||['ally','neutral','delivery'].includes(source?.faction))return;
    announceShot(run,'boss:'+data.id,{sourceId:data.id,kind:'boss',attackKind:data.kind,origin:source?center(source):data.pos,
      fire:run.time+data.windup,lockAt:data.aimFreeze>0?run.time+data.windup-data.aimFreeze:null,
      damage:data.announcedDamage??source?.pattern?.damage??0,directionWarning:true,
      sound:data.aimFreeze>0,legacyStartCue:true});
  }else if(event==='bossFire'||event==='bossArsenalFire'||event==='interrupt'||event==='destroy')
    endAnnouncement(run,'boss:'+data.id);
}

export function advanceBossAnnouncements(run){
  for(const shot of run.shotAnnouncements?.values()??[]){
    if(shot.kind!=='boss')continue;
    if(run.time>shot.fire+1e-8)endAnnouncement(run,shot.id);
    else advanceAnnouncement(run,shot);
  }
}

export function announcedShots(run){
  if(run.status!=='active'||run.combatComplete||run.arrival)return [];
  const player=center(run.actor);
  return [...run.shotAnnouncements?.values()??[]].filter(s=>s.fire+1e-8>=run.time).map(s=>{
    const remaining=Math.max(0,s.fire-run.time),locked=Boolean(s.locked||s.lockAt!=null&&run.time+1e-8>=s.lockAt);
    const blink=locked||Math.floor(Math.max(0,run.time-s.start)*aimBlinkHz*2+1e-8)%2===0;
    const {id,sourceId,kind,attackKind,origin,damage,start,directionWarning}=s;
    let line=null;
    if(kind==='sniperFast'&&s.target){
      const d=unit(s.target.x-origin.x,s.target.y-origin.y,s.target.z-origin.z),reach=s.lineReach??distance(origin,s.target);
      line={start:origin,end:{x:origin.x+d.x*reach,y:origin.y+d.y*reach,z:origin.z+d.z*reach},locked};
    }
    return {id,sourceId,kind,attackKind,origin,remaining,locked,damage,grade:damageGrade(damage),start,
      distance:distance(origin,player),blink,directionWarning,line};
  });
}
