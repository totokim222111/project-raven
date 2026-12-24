// COLLIDE-4: the flat chase camera's spring arm. Frames can stand on drawn structures now, so the boom from the
// frame to the camera meets pylons, parapets and roofs. The arm keeps the camera outside every physics collider:
//  - the arm starts at the frame's head (a low parapet behind a standing frame no longer folds the arm into the hull),
//    lowered under a roof;
//  - a soft probe (wider than the camera) shortens the arm smoothly before a collider reaches it, and the arm
//    comes back slowly once the way is clear;
//  - when the clear arm would end inside the frame itself, the camera rises over the obstacle;
//  - a hard clamp on the final camera point (after floor, shake and kick) keeps it out of every collider.
// Flat play only: the cockpit view and XR never move a third-person camera (X-1, D-14).
import {boxEntry,clamp,ease,forSolidsAlong,solidEntry} from '../engine/space.mjs';
import {reliefEntry} from '../content/campaign/relief.mjs';

export const ARM_PAD=.7,ARM_SOFT=1.6,ARM_MIN=3.6;
const BESIDE=2.4;
const LIFTS=[0,2.5,5,10];
const from={x:0,y:0,z:0},to={x:0,y:0,z:0},lifted={x:0,y:0,z:0},local0={x:0,y:0,z:0},local1={x:0,y:0,z:0};
const both=[1,1];

/** Contact fractions [soft, hard] of the segment a-b with the world (ground, relief, colliders, camera walls).
 * Colliders are convex: a segment that starts inside a collider's soft hull is judged by its hard hull, one that
 * starts inside the hard hull by the bare collider, and one that starts inside the collider itself cannot leave it
 * along this segment (ignored). */
export function armClear(stage,a,b,soft=ARM_SOFT,hard=ARM_PAD,out=both){
  const ground=Math.min(1,reliefEntry(a,b,stage.relief),stage.groundEntry?.(a,b)??Infinity);
  const length=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  let s=ground,h=ground;
  forSolidsAlong(stage,a,b,Math.max(soft,hard),r=>{
    if(r.source.camera===false)return;// MERGE-COLLIDE9: a collider marked camera:false blocks bodies and shots only
    let t=solidEntry(a,b,r,soft);
    if(t===Infinity||t>=s&&t>=h)return;
    // A wall the frame already stands beside is within the wide probe from the first step. It is in the way only when
    // the arm really meets it; otherwise strafing along any wall folded the camera onto the frame's head.
    if(t*length<BESIDE&&solidEntry(a,b,r,hard)===Infinity)return;
    if(t>0){if(t<s)s=t;if(t>=h)return;}
    t=solidEntry(a,b,r,hard);
    if(t===0){t=solidEntry(a,b,r,0);if(t===0)return;}
    if(t<h)h=t;
    if(t<s)s=t;
  });
  for(const box of stage.cameraWalls??[]){
    const sn=Math.sin(box.yaw),c=Math.cos(box.yaw);
    const turn=(p,q)=>{const x=p.x-box.x,z=p.z-box.z;q.x=box.x+x*c-z*sn;q.y=p.y;q.z=box.z+x*sn+z*c;return q;};
    turn(a,local0);turn(b,local1);
    const ts=boxEntry(local0,local1,box,soft),th=boxEntry(local0,local1,box,hard);
    if(ts>0&&ts<s)s=ts;
    if(th>0&&th<h)h=th;
  }
  out[0]=Math.min(s,h);out[1]=h;
  return out;
}

export class SpringArm{
  constructor(){this.fraction=1;this.lift=0;this.fresh=true;this.rest=0;this.pivot={x:0,y:0,z:0};}
  reset(){this.fresh=true;}
  /** The arm's root: the frame's head, lowered under anything overhead. */
  pivotFor(stage,a){
    const p=this.pivot,base=a.y+Math.max(a.center,3.15),top=a.y+Math.max(2*a.center,4.9)+.9;
    from.x=to.x=p.x=a.x;from.z=to.z=p.z=a.z;from.y=base;to.y=top;
    const h=armClear(stage,from,to,ARM_PAD,ARM_PAD)[1];
    p.y=h>=1?top:base+(top-base)*Math.max(0,h-.12);
    return p;
  }
  /** Pull the camera goal toward the pivot (smoothed) and lift it over obstacles that would fold the arm. */
  aim(stage,pivot,goal,dt,snap=false){
    if(snap)this.fresh=true;
    const fresh=this.fresh;this.fresh=false;
    const dx=goal.x-pivot.x,dz=goal.z-pivot.z;
    if(Math.hypot(dx,goal.y-pivot.y,dz)<.05)return goal;
    let [s,h]=armClear(stage,pivot,goal),length=Math.hypot(dx,goal.y-pivot.y,dz);
    // Lift: the lowest raise whose clear arm stays out of the frame (hysteresis on the way down). A failed search
    // waits 0.2 s before the next one (a roof overhead: no raise helps).
    let target=0;
    this.rest=Math.max(0,this.rest-dt);
    if(Math.min(1,h)*length<ARM_MIN||this.lift>0){
      target=this.lift;
      if(this.rest===0||fresh){
        let best=-1,bestLength=Math.min(1,h)*length;
        for(const lift of LIFTS){
          if(lift===0){if(bestLength>=ARM_MIN+(this.lift>.5?1.5:0)){best=0;break;}continue;}
          lifted.x=goal.x;lifted.y=goal.y+lift;lifted.z=goal.z;
          const clear=Math.min(1,armClear(stage,pivot,lifted)[1])*Math.hypot(dx,lifted.y-pivot.y,dz);
          if(clear>=ARM_MIN+(lift<this.lift-.5?1.5:0)){best=lift;break;}
          if(clear>bestLength+1){bestLength=clear;best=lift;}
        }
        if(best<0)this.rest=.2;else target=best;
      }
    }
    this.lift=fresh?target:this.lift+(target-this.lift)*ease(target>this.lift?9:1.6,dt);
    if(this.lift<.02)this.lift=0;
    if(this.lift>0){
      goal.y+=this.lift;
      [s,h]=armClear(stage,pivot,goal);length=Math.hypot(dx,goal.y-pivot.y,dz);
    }
    // The soft probe sets where the arm wants to be; the hard contact is a ceiling it never passes.
    const want=s>=1?1:Math.max(0,(s*length-.25)/length);
    const limit=h>=1?1:Math.max(0,(h*length-.3)/length);
    this.fraction=fresh?want:this.fraction+(want-this.fraction)*ease(want<this.fraction?12:2.4,dt);
    this.fraction=clamp(Math.min(this.fraction,limit),0,1);
    if(this.fraction<1){
      goal.x=pivot.x+(goal.x-pivot.x)*this.fraction;
      goal.y=pivot.y+(goal.y-pivot.y)*this.fraction;
      goal.z=pivot.z+(goal.z-pivot.z)*this.fraction;
    }
    return goal;
  }
  /** Final camera point: the stage's camera floor, out of the frame's own hull, then the hard clamp along the arm
   * (after shake and kick). */
  settle(stage,a,pivot,position){
    if(stage.cameraFloor){
      const floor=stage.cameraFloor(position.x,position.z,a);
      if(floor!=null)position.y=Math.max(position.y,floor+1.2);
    }
    // A folded arm (or the smoothing catching up) can leave the camera in the frame's head: rise above it.
    const head=a.y+2*a.center+.35;
    if(position.y<head&&position.y>a.y&&Math.hypot(position.x-a.x,position.z-a.z)<a.radius*.8){
      from.x=to.x=position.x;from.z=to.z=position.z;from.y=position.y;to.y=head;
      const h=armClear(stage,from,to,ARM_PAD,ARM_PAD)[1];
      position.y+=(head-position.y)*(h>=1?1:Math.max(0,h-.1));
    }
    const h=armClear(stage,pivot,position,ARM_PAD,ARM_PAD)[1];
    if(h<1){
      const length=Math.hypot(position.x-pivot.x,position.y-pivot.y,position.z-pivot.z);
      const t=Math.max(0,length>0?(h*length-.3)/length:0);
      position.x=pivot.x+(position.x-pivot.x)*t;
      position.y=pivot.y+(position.y-pivot.y)*t;
      position.z=pivot.z+(position.z-pivot.z)*t;
    }
    return position;
  }
}

/** The chase seat of a view that can leave out what stands between the camera and the frame (render/cutaway.mjs).
 * It never folds: a wall at the frame's shoulder moves the camera in over the head, a wall at its back brings it no
 * nearer than SEAT_NEAR, and the opening shows the frame through the rest. Floors, hills and the authored camera
 * walls still hold it, with the same hard clamp as the arm. */
export const SEAT_NEAR=6.4;
const THIN=3.4;
const S={x:0,y:0,z:0},E={x:0,y:0,z:0},H={x:0,y:0,z:0},open={};
const under=(r,a)=>r.h<=a.y+1.35;
const groundOnly=stage=>{open.relief=stage.relief;open.cameraWalls=stage.cameraWalls;open.groundEntry=stage.groundEntry?.bind(stage);return open;};
function reach(stage,a,from,to,thin){
  let h=1;const length=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
  if(length<.05)return 1;
  forSolidsAlong(stage,from,to,ARM_PAD,r=>{
    if(r.source.camera===false||under(r,a))return;
    let t=solidEntry(from,to,r,ARM_PAD);
    if(t===0){t=solidEntry(from,to,r,0);if(t===0)return;}
    if(t>=h)return;
    if(thin){const back=solidEntry(to,from,r,ARM_PAD);if(back>0&&back<=1&&(1-back-t)*length<THIN)return;}
    h=t;
  });
  return h;
}
export class ChaseSeat{
  constructor(){this.side=1;this.back=1;this.fresh=true;}
  /** a: the frame; yaw, pitch: where the player aims; goal: the shoulder seat, `behind` metres back. Moves goal. */
  aim(stage,a,yaw,side,height,behind,pitch,goal,dt,snap=false){
    if(snap)this.fresh=true;
    const fresh=this.fresh;this.fresh=false;
    const s=Math.sin(yaw),c=Math.cos(yaw),slope=Math.cos(pitch);
    H.x=a.x;H.y=a.y+height;H.z=a.z;S.x=a.x+side*c;S.y=H.y;S.z=a.z+side*s;
    const wide=reach(stage,a,H,S,false),room=wide>=1?1:Math.max(0,wide-.12);
    this.side=fresh?room:Math.min(this.side+(room-this.side)*ease(room<this.side?14:3,dt),wide);
    // With no room at the shoulder the camera looks over the head instead, so the frame never covers its own target.
    const over=(1-this.side)*2.3;
    S.x=a.x+side*this.side*c;S.y=a.y+height+over;S.z=a.z+side*this.side*s;
    E.x=S.x-s*behind*slope;E.y=S.y-Math.sin(pitch)*behind;E.z=S.z+c*behind*slope;
    const free=reach(stage,a,S,E,true),near=Math.min(1,SEAT_NEAR/behind);
    const want=free>=1?1:Math.max(near,free-.35/behind);
    this.back=fresh?want:this.back+(want-this.back)*ease(want<this.back?10:2.6,dt);
    // Where the wall leaves room for the short seat the camera stays out of it, but it never crosses the whole
    // distance in one frame: the opening covers the few frames in between.
    const hold=Math.max(near,free-.05/behind);
    if(free<1&&this.back>hold)this.back=fresh?hold:Math.max(hold,this.back-42*dt/behind);
    goal.x=S.x+(E.x-S.x)*this.back;goal.y=S.y+(E.y-S.y)*this.back;goal.z=S.z+(E.z-S.z)*this.back;
    // The roof or deck under the frame: ride over it instead of dipping through.
    forSolidsAlong(stage,S,goal,ARM_PAD,r=>{
      if(r.source.camera===false||!under(r,a)||r.h+.8<=goal.y)return;
      if(solidEntry(S,goal,r,ARM_PAD)!==Infinity)goal.y=r.h+.8;
    });
    return goal;
  }
  settle(stage,a,pivot,position){
    if(stage.cameraFloor){
      const floor=stage.cameraFloor(position.x,position.z,a);
      if(floor!=null)position.y=Math.max(position.y,floor+1.2);
    }
    const h=armClear(groundOnly(stage),pivot,position,ARM_PAD,ARM_PAD)[1];
    if(h<1){
      const length=Math.hypot(position.x-pivot.x,position.y-pivot.y,position.z-pivot.z);
      const t=Math.max(0,length>0?(h*length-.3)/length:0);
      for(const k of ['x','y','z'])position[k]=pivot[k]+(position[k]-pivot[k])*t;
    }
    return position;
  }
}
