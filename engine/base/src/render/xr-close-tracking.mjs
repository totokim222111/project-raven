// Only the automatically turning chassis is rate-limited. The XR runtime supplies the eyes and head pose.
export const closeTurnRate=100*Math.PI/180;
export class ClosePassView{
  clear(){this.run=null;this.settling=false;}
  sample(run,yaw,pitch,dt,enabled){
    const target=run.hard?run.target:null;
    const continuous=enabled&&this.enabled&&this.run===run;
    const near=target&&run.targetDistance>0&&run.targetDistance<26;
    if(continuous&&(near||this.settling)){
      const turn=Math.atan2(Math.sin(yaw-this.yaw),Math.cos(yaw-this.yaw)),tilt=pitch-this.pitch;
      const length=Math.hypot(turn,tilt),allowed=closeTurnRate*Math.min(.05,Math.max(0,dt));
      this.settling=length>allowed+.00001;
      if(this.settling){yaw=this.yaw+turn*allowed/length;pitch=this.pitch+tilt*allowed/length;}
    }else this.settling=false;
    this.enabled=enabled;this.run=run;this.yaw=yaw;this.pitch=pitch;
    return this;
  }
}
