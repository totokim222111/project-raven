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
    out.fraction=t;
    out.x=p.x+(actor.x-p.x)*t;out.y=p.y+(y-p.y)*t;out.z=p.z+(actor.z-p.z)*t;
    out.time=p.time==null?run.time:p.time+(run.time-p.time)*t;
    out.yaw=p.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*t;out.pitch=p.pitch+(view.pitch-p.pitch)*t;
    const target=run.target;
    out.contact=null;
    if(target&&(run.fireControl||target===p.target)){
      const mark=this.contact,continuous=target===p.target;
      const dx=continuous?target.x-p.tx:0,dy=continuous?target.y-p.ty:0,dz=continuous?target.z-p.tz:0;
      const blend=continuous&&dx*dx+dy*dy+dz*dz<=64?1-t:0;
      mark.body=target;mark.center=target.center;
      mark.x=target.x-dx*blend;mark.y=target.y-dy*blend;mark.z=target.z-dz*blend;
      out.contact=mark;
      // Use the displayed contact and seat to compute the chassis aim, including
      // the first frame of a switch. WebXR composes each eye's live head pose.
      const centered=run.fireControl?run.fireControl.engaged&&run.xrHardTracking!=='weak'&&run.xrHardTracking!=='off':
        run.hard&&p.hard&&continuous;
      if(centered){
        const x=mark.x-out.x,z=out.z-mark.z;
        const seatY=out.y+(run.frame?.sightHeight??actor.center)-actor.center;
        if(x*x+z*z>1e-8)out.yaw=Math.atan2(x,z);
        out.pitch=Math.atan2(mark.y+mark.center-seatY,Math.hypot(x,z));
      }
    }
    return out;
  }
}
