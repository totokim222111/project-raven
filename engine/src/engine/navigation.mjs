import {clamp} from './space.mjs';

const metres=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0});
export const rangeLabel=distance=>metres.format(distance)+' m';

export const receivesSignal=(actor,zone)=>zone.signalRange==null||Math.hypot(actor.x-zone.x,actor.z-zone.z)<=zone.signalRange;

export function missionContact(run,previousId){
  if(run.status!=='active')return null;
  const a=run.actor,next=run.waypoint,task=run.task;
  const supply=run.bossSupply;
  if(supply){
    const point={x:supply.x,y:supply.height,z:supply.z};
    return {id:supply.id,kind:'route',name:supply.name,point,anchor:{...point,y:point.y+3},
      distance:Math.hypot(point.x-a.x,point.y-a.y,point.z-a.z)};
  }
  const directed=run.stage?.mission?.contact?.(run);
  if(directed){
    const point={x:directed.x,y:directed.height??directed.y??0,z:directed.z};
    return {id:directed.id,kind:'route',name:directed.name,point,anchor:{...point,y:directed.anchorY??point.y+4},
      distance:Math.hypot(point.x-a.x,point.y-a.y,point.z-a.z)};
  }
  const wave=run.sector,n=run.stage?.episode;
  const marker=run.cardMarker;
  if(marker&&!task&&!next){
    const point={x:marker.x,y:marker.height,z:marker.z};
    return {id:wave.id+'/card',kind:'scan',name:marker.name,point,anchor:{...point,y:point.y+3},
      distance:Math.hypot(point.x-a.x,point.y-a.y,point.z-a.z)};
  }
  if(run.story&&wave){
    const toll=n===4&&wave.storyIndex===3&&!run.story.flags['toll-resolved'];
    if(toll||n===14&&wave.storyIndex===4&&!run.story.flags.symphony){
      const point={x:wave.site.x,y:wave.site.height,z:wave.site.z};return {id:wave.id+'/toll',kind:'route',name:toll?'톨게이트 통과 · 그록과 내기':'심포니 수신 발판',point,anchor:{...point,y:point.y+4},distance:Math.hypot(point.x-a.x,point.y-a.y,point.z-a.z)};
    }
    const k=wave.storyIndex,signal=n===12&&(k===2&&!run.story.flags['resonance-gpi']||k===4&&!run.story.flags['resonance-claude'])||n===15&&k===5;
    const subject=signal&&run.units.find(u=>u.id===wave.allUnits[0]?.id);
    if(subject){const point={x:subject.x,y:subject.y,z:subject.z};return {id:subject.id,kind:'scan',name:n===15?'라스트 프롬프트':'공명 송수신기',point,anchor:{...point,y:point.y+3},distance:Math.hypot(point.x-a.x,point.y-a.y,point.z-a.z)};}
  }
  if(task||next){
    const destination=task||run.guide||next;
    const point={x:destination.x,y:destination.height??0,z:destination.z};
    return {id:task?'task/'+run.sector.id:next.id,kind:task?task.kind:'route',name:destination.name,point,anchor:{...point,y:point.y+(task?2.8:5)},
      distance:Math.hypot(point.x-a.x,point.y-a.y,point.z-a.z)};
  }
  const roster=run.story&&wave?.allUnits;
  const sectorUnits=run.units.filter(u=>u.hp>0&&!u.departed&&u.faction!=='ally'&&u.faction!=='neutral'&&(!run.sector||u.waveId===run.sector.id||u.supportWave===run.sector.id||roster?.some(sp=>sp.id===u.id)));
  const required=run.sector?.targets?.length&&sectorUnits.filter(u=>run.sector.targets.includes(u.id)||u.supportWave===run.sector.id);
  const units=required?.length?required:sectorUnits;
  if(!units.length)return null;
  const dist=u=>Math.hypot(u.x-a.x,u.y+u.center-a.y-a.center,u.z-a.z);
  const subject=units.find(u=>u.spec.boss&&run.hard&&u.id===run.targetId)||units.find(u=>u.spec.boss&&!u.spec.fieldBoss)||units.find(u=>u.spec.boss)||units.find(u=>run.hard&&u.id===run.targetId)||
    units.find(u=>u.id===previousId)||units.find(u=>u.id===run.targetId)||
    units.reduce((best,u)=>dist(u)<dist(best)?u:best);
  const point={x:subject.x,y:subject.y+subject.center,z:subject.z};
  return {id:subject.id,name:subject.spec.name,kind:subject.spec.boss?'boss':'hostile',point,
    anchor:{...point,y:point.y+subject.radius+1.5},distance:dist(subject)};
}

// x/right, y/up, z/back are in the actual camera or binocular head basis.
export function projectBearing(x,y,z,fx=1,fy=1,offsetX=0,offsetY=0){
  const front=z<-.001;
  const px=front?(x*fx/-z-offsetX):0,py=front?(-y*fy/-z+offsetY):0;
  let dx=front?px:x*fx,dy=front?py:(-y+Math.max(0,z)*.64)*fy;
  if(Math.abs(dx)+Math.abs(dy)<1e-7){dx=0;dy=front?-1:1;}
  return {x:(1+px)/2,y:(1+py)/2,dx,dy,front};
}

const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;

// The anchor is the centre of the complete icon and caption. Obstacles are reserved HUD rectangles.
export function placeCourse(bearing,width,height,frame,box,obstacles=[]){
  const hw=Math.min(box.w/2,(frame.right-frame.left)/2),hh=Math.min(box.h/2,(frame.bottom-frame.top)/2);
  const left=frame.left+hw,right=frame.right-hw,top=frame.top+hh,bottom=frame.bottom-hh;
  const clear=(x,y)=>!obstacles.some(r=>overlap({left:x-hw,right:x+hw,top:y-hh,bottom:y+hh},r));
  const sx=bearing.x*width,sy=bearing.y*height;
  if(bearing.front&&sx>=left&&sx<=right&&sy>=top&&sy<=bottom){
    if(clear(sx,sy))return {x:sx,y:sy,edge:false,angle:0,rear:false};
    let nearest=null,best=Infinity;
    const consider=(x,y)=>{
      if(x<left||x>right||y<top||y>bottom)return;
      const cost=(x-sx)**2+(y-sy)**2;
      if(cost<best&&clear(x,y)){best=cost;nearest={x,y,edge:false,offset:true,angle:Math.atan2(sy-y,sx-x),rear:false};}
    };
    for(const r of obstacles){
      const lx=r.left-hw-2,rx=r.right+hw+2,ty=r.top-hh-2,by=r.bottom+hh+2;
      consider(lx,sy);consider(rx,sy);consider(sx,ty);consider(sx,by);
      consider(lx,ty);consider(rx,ty);consider(lx,by);consider(rx,by);
    }
    if(nearest)return nearest;
  }
  const cx=clamp(width/2,left,right),cy=clamp(height/2,top,bottom);
  const dx=bearing.dx*width,dy=bearing.dy*height;
  const k=Math.min(dx>0?(right-cx)/dx:dx<0?(left-cx)/dx:Infinity,dy>0?(bottom-cy)/dy:dy<0?(top-cy)/dy:Infinity);
  const ex=clamp(cx+dx*k,left,right),ey=clamp(cy+dy*k,top,bottom);
  let bx=ex,by=ey,best=Infinity;
  function tryAt(x,y){
    if(x<left||x>right||y<top||y>bottom||!clear(x,y))return;
    const cost=(x-ex)**2+(y-ey)**2;
    if(cost<best){best=cost;bx=x;by=y;}
  }
  tryAt(ex,ey);
  if(best!==0){
    // Nearest clear perimeter point is either its projection or beside an expanded obstacle corner.
    const xs=[left,right,ex],ys=[top,bottom,ey];
    for(const r of obstacles){xs.push(r.left-hw-1,r.right+hw+1);ys.push(r.top-hh-1,r.bottom+hh+1);}
    for(const x of xs){tryAt(x,top);tryAt(x,bottom);}
    for(const y of ys){tryAt(left,y);tryAt(right,y);}
    if(!Number.isFinite(best))for(const x of xs)for(const y of ys)tryAt(x,y);
  }
  return {x:bx,y:by,edge:true,angle:Math.atan2(dy,dx),rear:!bearing.front};
}

// Keep the optical fix on the actual bearing. Only the reading moves around
// instruments. Both the physical glass and the flat sight use this placement.
// HUD-TOP: an edge pin (an off-screen bearing) slides along the edge around `pinObstacles` (the top
// column); a pin inside the field stays on the true bearing.
export function placeCourseCallout(bearing,width,height,frame,box,obstacles,previousSide=1,glyphSize=24,pinObstacles=[],lift=0){
  let pin=placeCourse(bearing,width,height,frame,{w:glyphSize,h:glyphSize});
  if(pin.edge&&pinObstacles.length)pin=placeCourse(bearing,width,height,frame,{w:glyphSize,h:glyphSize},pinObstacles);
  const halfW=Math.min(box.w/2,(frame.right-frame.left)/2),halfH=Math.min(box.h/2,(frame.bottom-frame.top)/2);
  const offset=halfW+glyphSize*.5+5;
  const side=pin.x+offset+halfW>frame.right?-1:pin.x-offset-halfW<frame.left?1:previousSide;
  const x=clamp(pin.x+side*offset,frame.left+halfW,frame.right-halfW);
  // Keep the world-space diamond stationary and lift the caption clear
  // of painted station numbers. The leader always ends on the true bearing.
  const y=clamp(pin.y-(pin.edge?0:lift),frame.top+halfH,frame.bottom-halfH);
  const reading=placeCourse({front:true,x:x/width,y:y/height,dx:x-width/2||side,dy:y-height/2},
    width,height,frame,box,obstacles);
  const endX=clamp(pin.x,reading.x-halfW,reading.x+halfW),endY=clamp(pin.y,reading.y-halfH,reading.y+halfH);
  const dx=endX-pin.x,dy=endY-pin.y,distance=Math.hypot(dx,dy);
  const length=Math.max(0,distance-glyphSize*.52-3);
  const angle=Math.atan2(dy,dx);
  return {pin,reading,side,leader:{x:endX-dx/Math.max(distance,1)*2,y:endY-dy/Math.max(distance,1)*2,length,angle}};
}

export function radarRange(actor,contact){
  const extent=contact?Math.hypot(contact.point.x-actor.x,contact.point.z-actor.z):0;
  const required=Math.max(125,extent*1.13),base=10**Math.floor(Math.log10(required));
  return ([1,1.25,2,2.5,4,5,8,10].find(n=>n*base>=required)??10)*base;
}

export function radarPosition(point,actor,yaw,range,radius){
  const dx=point.x-actor.x,dz=point.z-actor.z,c=Math.cos(yaw),s=Math.sin(yaw),scale=radius/range;
  return {x:(dx*c+dz*s)*scale,y:(-dx*s+dz*c)*scale};
}
