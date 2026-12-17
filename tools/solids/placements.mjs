// COLLIDE-2: places a body appears at, as body-centre points (feet + 2.45 m): sortie start, checkpoints,
// service spots, wave spawns (their altitude if any) and turret mounts. New solids must keep clear of them.
export const CENTRE=2.45,PAD=1.28;
// A turret (or another fixed target: antenna, server rack) sits on its mount, often against the structure
// carrying it: its centre point must be clear (pad 0). One standing on a drawn plinth up to 2.6 m high is
// reported as stood on (it does not move, the plinth is part of its picture).
export const padOf=p=>p.kind==='mount'||p.turret?0:PAD;
export function placementPoints(stage,ground){
  const pts=[];
  const at=(kind,id,x,z,y,turret=false)=>{if(Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(y))pts.push({kind,id,x,z,y,turret});};
  // COLLIDE-9: a start on an authored deck height (chapter 9: the first escort's landing deck) starts there, as checkpoints do.
  if(stage.start)at('start','start',stage.start.x,stage.start.z,(Number.isFinite(stage.start.height)?stage.start.height:ground(stage.start.x,stage.start.z))+CENTRE);
  for(const c of stage.checkpoints??[])at('checkpoint',c.id,c.x,c.z,(Number.isFinite(c.height)?c.height:ground(c.x,c.z))+CENTRE);
  for(const c of stage.services??[])at('service',c.id,c.x,c.z,(Number.isFinite(c.height)?c.height:ground(c.x,c.z))+CENTRE);
  for(const w of stage.waves??[])for(const u of w.units??[])
    at('spawn',u.id??w.id,u.x,u.z,(Number.isFinite(u.altitude)?Math.max(u.altitude,ground(u.x,u.z)):ground(u.x,u.z))+CENTRE,/turret|emplacement|antenna|server|projector/.test((u.type??'')+' '+(u.id??'')));
  for(const e of stage.emplacements??[])at('mount',e.id,e.x,e.z,(Number.isFinite(e.y)?e.y:ground(e.x,e.z))+CENTRE);
  return pts;
}
/** The new solid a placement overlaps, or null. A solid whose top is within the 2 m step of the feet and clear above
 * is stood on (moveBody steps the body onto it): it is returned as {lifted} instead of an overlap. */
export function placementHit(space,probe,p){
  const pad=padOf(p),hit=space.solidAt(probe,p,pad);
  if(!hit)return null;
  // COLLIDE-5: a tilted box or a shell is stood on at its surface height under the point.
  const feet=p.y-CENTRE,top=hit.form?space.solidTop(hit,p.x,p.z,PAD)??hit.h:hit.h;
  const step=padOf(p)===0?2.6:2;
  if(top>feet&&top-feet<=step&&!space.solidAt(probe,{...p,y:top+.01+CENTRE},pad))return {lifted:hit,top};
  return {solid:hit};
}
