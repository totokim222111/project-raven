import * as T from 'three';

// TURRET-VISUAL: world-space telegraphs from the emplacement contract.
// - `announcedShots[].line` (ER fast round): a thin aiming laser from the muzzle, thicker and blinking once locked.
// - `emplacementImpacts` (EM): a ground ring at the predicted impact with an inner ring closing on the time left,
//   and for an air-timed burst a three-ring sphere at the burst point.
// Red is the danger ink; everything here only appears while a round is aimed or in flight at the pilot.
const danger=0xff4a3a,burst=0xff9a5c,allied=0x62e9ff;
const verticalX=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2);
const verticalZ=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2);
const tint=new T.Color();

export function sniperLineEnd(line,player,stop=6){
  const dx=line.end.x-line.start.x,dy=line.end.y-line.start.y,dz=line.end.z-line.start.z,length=Math.hypot(dx,dy,dz);
  if(length<1e-6)return null;
  const ux=dx/length,uy=dy/length,uz=dz/length;
  // Stop short of the pilot so the laser converges on the cockpit without crossing either eye.
  const along=(player.x-line.start.x)*ux+(player.y-line.start.y)*uy+(player.z-line.start.z)*uz;
  const reach=Math.max(0,Math.min(length,along-stop));
  return {x:line.start.x+ux*reach,y:line.start.y+uy*reach,z:line.start.z+uz*reach};
}
// Width (m) and strength of the ER aiming laser: thin while tracking, thick and blinking (6 Hz) once locked.
export function sniperLineStyle(line,blink){
  return line.locked?{width:.2,strength:blink?1:.22}:{width:.055,strength:.62};
}
// Inner ring radius of an impact marker: the full radius at announcement, closing to zero at impact.
export function impactInner(radius,remaining,total){
  return radius*Math.max(0,Math.min(1,total>0?remaining/total:0));
}

export class TurretWarnings{
  constructor(){this.totals=new Map();}
  draw(view,run){
    // WEAPON-CLASS: the pilot's own locked arc round reuses the impact ring, thin and in the allied ink (never red):
    // the predicted ground point, its blast radius, and the inner ring closing on the flight time left.
    for(const impact of run.playerArcImpacts??[]){
      const g=impact.ground,r=impact.radius,inner=impactInner(r,impact.remaining,impact.seconds);
      view.rings.add(g.x,g.y+.12,g.z,r,1,r,tint.setHex(allied).multiplyScalar(.8));
      if(inner>.15)view.rings.add(g.x,g.y+.14,g.z,inner,1,inner,tint.setHex(allied).multiplyScalar(.5));
    }
    const emplacements=new Set((run.emplacements??[]).map(e=>e.id));
    if(!emplacements.size){this.totals.clear();return;}
    const a=run.actor,player={x:a.x,y:a.y+a.center,z:a.z};
    for(const shot of run.announcedShots??[]){
      if(!shot.line||!emplacements.has(shot.sourceId))continue;
      const end=sniperLineEnd(shot.line,player);
      if(!end)continue;
      const style=sniperLineStyle(shot.line,shot.blink);
      view.streaks.line(shot.line.start,end,style.width,danger,'warning',style.strength);
    }
    const live=new Set();
    for(const impact of run.emplacementImpacts??[]){
      live.add(impact.id);
      if(!this.totals.has(impact.id))this.totals.set(impact.id,impact.remaining);
      const total=this.totals.get(impact.id),g=impact.ground;
      if(Math.hypot(g.x-a.x,g.z-a.z)>420)continue;
      const r=impact.radius,inner=impactInner(r,impact.remaining,total);
      const pulse=view.lowMotion?.8:.72+.28*Math.cos(run.time*Math.PI*6);
      view.rings.add(g.x,g.y+.12,g.z,r,1,r,tint.setHex(danger).multiplyScalar(.85*pulse));
      view.rings.add(g.x,g.y+.12,g.z,r*1.07,1,r*1.07,tint.setHex(danger).multiplyScalar(.5*pulse));
      if(inner>.15)view.rings.add(g.x,g.y+.14,g.z,inner,1,inner,tint.setHex(danger).multiplyScalar(.55));
      view.pillars.add(g.x,g.y+1.6,g.z,.16,3.2,.16,danger);
      if(impact.air){
        const c=impact.air.center,ar=impact.air.radius;
        tint.setHex(burst).multiplyScalar(.7*pulse);
        view.rings.add(c.x,c.y,c.z,ar,1,ar,tint);
        view.rings.add(c.x,c.y,c.z,ar,1,ar,tint,verticalX);
        view.rings.add(c.x,c.y,c.z,ar,1,ar,tint,verticalZ);
      }
    }
    for(const id of this.totals.keys())if(!live.has(id))this.totals.delete(id);
  }
}
