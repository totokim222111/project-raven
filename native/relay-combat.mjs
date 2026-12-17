import {center,distance,unit,wallEntry} from '../engine/space.mjs';

export function familiarPositions(body,time,phase=0,radius=14,count=4){
  const hub=center(body);
  return Array.from({length:count},(_,i)=>{
    const angle=time*1.15+i*2*Math.PI/count+phase*.6;
    return {x:hub.x+Math.sin(angle)*radius,y:hub.y+4+Math.sin(angle*2+time)*2,z:hub.z+Math.cos(angle)*radius};
  });
}

export function familiarBurst(run,positions,targets,weapon,preferred,slot){
  const friendly=slot!==undefined;
  for(const p of positions){
    const candidates=targets.filter(t=>{
      if(t.hp<=0||t.departed||t.departing)return false;
      const q=center(t);
      return distance(p,q)<weapon.range&&(!friendly||wallEntry(p,q,run.stage)===Infinity);
    });
    const target=candidates.includes(preferred)?preferred:candidates.sort((a,b)=>distance(p,center(a))-distance(p,center(b)))[0];
    if(!target)continue;
    const point=center(target),d=unit(point.x-p.x,point.y-p.y,point.z-p.z);
    const extent=friendly?8:13;
    const end={x:point.x+d.x*extent,y:point.y+d.y*extent,z:point.z+d.z*extent};
    if(friendly){
      const ao=weapon.part?.count===6,style=ao?'beam':'pulse',color=ao?0xffa43f:0xf878c4;
      const bolt=run.shot('player',p,d,weapon.velocity,weapon.damage,weapon.impact,weapon.range,style,target.id,slot,0,weapon);
      bolt.color=color;
    }else{
      const bolt=run.shot('enemy',p,d,105,weapon.damage,weapon.impact,weapon.range,'pulse',null,0);
      bolt.ownerId='muse';bolt.color=0xf878c4;
      const hit=run.trace(p,end,[],0);
      run.emit('enemyRay',{pos:p,end:hit.pos,diameter:.26,color:0xf878c4});
    }
  }
}
