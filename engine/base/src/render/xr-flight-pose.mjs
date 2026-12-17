// The flight simulation ticks at 60 Hz. Present the vehicle on the display clock;
// WebXR still supplies each eye's unmodified, current tracking pose on every frame.
export class XRFlightPose{
  constructor(){this.previous={};this.pose={};this.contact={};this.run=null;}
  beforeStep(run){
    const {actor,view}=run,p=this.previous;
    this.run=run;this.arrival=run.arrival;
    p.x=actor.x;p.y=actor.y+actor.center;p.z=actor.z;p.yaw=view.yaw;p.pitch=view.pitch;p.time=run.time;
    const target=run.target;
    p.target=target;p.hard=run.hard;
    if(target){p.tx=target.x;p.ty=target.y;p.tz=target.z;}
  }
  sample(run,fraction){
    const {actor,view}=run,p=this.previous,out=this.pose,y=actor.y+actor.center;
    const dx=actor.x-p.x,dy=y-p.y,dz=actor.z-p.z;
    // A checkpoint or a skipped approach can place a new chassis many metres away in one tick.
    if(this.run!==run||this.arrival!==run.arrival||dx*dx+dy*dy+dz*dz>64){
      this.beforeStep(run);fraction=1;
    }
    if(fraction==null&&this.shownRun===run)return out;
    this.shownRun=run;
    const t=Math.max(0,Math.min(1,fraction??1)),turn=view.yaw-p.yaw;
    out.x=p.x+(actor.x-p.x)*t;out.y=p.y+(y-p.y)*t;out.z=p.z+(actor.z-p.z)*t;
    out.time=p.time==null?run.time:p.time+(run.time-p.time)*t;
    out.yaw=p.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*t;out.pitch=p.pitch+(view.pitch-p.pitch)*t;
    const target=run.target;
    out.contact=null;
    if(target&&target===p.target){
      const mark=this.contact;
      const dx=target.x-p.tx,dy=target.y-p.ty,dz=target.z-p.tz;
      const blend=dx*dx+dy*dy+dz*dz<=64?t:1;
      mark.body=target;mark.center=target.center;
      mark.x=p.tx+dx*blend;mark.y=p.ty+dy*blend;mark.z=p.tz+dz*blend;
      out.contact=mark;
      // At flyby distance, interpolating two bearings cuts across the arc. Aim from the
      // displayed seat at the displayed hull so the armor, target light and rig agree.
      if(run.hard&&p.hard){
        const x=mark.x-out.x,z=out.z-mark.z;
        if(x*x+z*z>1e-8)out.yaw=Math.atan2(x,z);
        out.pitch=Math.atan2(mark.y+mark.center-out.y,Math.hypot(x,z));
      }
    }
    return out;
  }
}
