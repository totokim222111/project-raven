import * as T from 'three';

// Measure displacement between simulation updates so pressing the booster against a wall produces no speed blur.
export class AssaultExposure {
  constructor(){this.reset();}
  reset(){this.amount=0;this.lastTime=null;this.speed=0;this.x=this.y=this.z=0;this.lateral=this.surge=0;}
  update(run,dt,enabled){
    if(!enabled||run.status!=='active'){this.reset();return 0;}
    const a=run.actor,elapsed=run.time-(this.lastTime??run.time);
    if(this.lastTime===null||elapsed<0||elapsed>.4){this.speed=0;this.surge=0;}
    else if(elapsed>0){
      const dx=a.x-this.x,dz=a.z-this.z,old=this.speed;
      this.speed=Math.hypot(dx,a.y-this.y,dz)/elapsed;
      const yaw=run.view?.yaw??a.yaw??0;
      const side=(Math.cos(yaw)*dx+Math.sin(yaw)*dz)/(elapsed*Math.max(1,this.speed));
      this.lateral+=(side-this.lateral)*(1-Math.exp(-elapsed*31));
      this.surge=Math.max(this.surge*Math.exp(-elapsed*10),T.MathUtils.smoothstep(this.speed-old,6,39));
    }
    this.x=a.x;this.y=a.y;this.z=a.z;this.lastTime=run.time;
    const chasing=run.swings?.some(s=>s?.phase==='drive');
    const dash=a.qb>0&&run.stage?.ravenLook;
    const drive=a.ab||chasing||dash;
    const target=drive?T.MathUtils.smoothstep(this.speed,run.frame.speed*1.05,run.frame.assaultSpeed*.96)*(dash?.88:a.ab?1:.64):0;
    this.amount+=(target-this.amount)*(1-Math.exp(-Math.min(.12,dt)*(target>this.amount?(dash?32:9):14)));
    if(target===0&&this.amount<.004)this.amount=0;
    return this.amount;
  }
}

// A short local offset in the casing. Head orientation and XR projection
// are never sampled from this oscillator. Flat cameras may use the same
// impulse for the outer lens and the spring-arm displacement.
export class FrameResponse{
  constructor(){this.reset();}
  reset(){
    this.lamp=0;this.sector='main';this.red=0;this.heat=0;
    this.x=0;this.y=0;this.age=0;this.punch=0;this.side=0;this.height=0;
  }
  strike(e,yaw,reduced){
    const hurt=e.type==='hurt',trip=e.type==='stagger'&&e.id==='player',boost=e.type==='boost';
    if(!hurt&&!trip&&!boost&&e.type!=='weaponRecoil')return;
    const n=e.normal??{x:0,y:0,z:0},c=Math.cos(yaw),s=Math.sin(yaw);
    const x=c*n.x+s*n.z,back=c*n.z-s*n.x;
    const heavy=trip||e.breaker||e.melee||e.feedback?.grade==='heavy';
    const amount=trip?1:hurt?(e.guarded?.25:heavy?.78:.35):boost?(e.kind==='qb'?.45:.29):Math.min(.65,.13+.46*(e.strength??0));
    if(hurt||trip){
      if(hurt&&amount>=this.lamp*.55){
        this.sector=back>.72?'rear':x<-.42?(back>.05?'leftRear':'left'):x>.42?(back>.05?'rightRear':'right'):'main';
      }
      this.lamp=Math.max(this.lamp,amount);
      this.red=Math.max(this.red,trip?1:hurt&&!e.guarded?amount:0);
    }
    if(reduced)return;
    if(amount>=this.punch){
      if(hurt||!trip){
        this.side=hurt?x:e.side??(boost?0:e.slot%2?-.67:.67);
        this.height=hurt?n.y:boost?-.16:.34;
      }
      this.age=0;this.punch=amount;
    }
    this.heat=Math.max(this.heat,hurt||trip?amount*.74:boost?0:amount*.31);
  }
  step(dt,reduced=false){
    this.age+=dt;
    this.lamp*=Math.exp(-dt*6.7);this.red*=Math.exp(-dt*9.4);
    this.punch*=Math.exp(-dt*14);this.heat*=Math.exp(-dt*11);
    if(reduced)this.punch=this.heat=0;
    const strength=this.punch*Math.sin(this.age*77);
    this.x=this.side*strength;this.y=strength*(this.height*.74+.36);
  }
}

// All coordinates outside the gather are eye-local. In stereo even the bilinear footprint stays inside its own eye.
export function radialGather(taps){
  return `
    float boostEdge(vec2 uv){return smoothstep(.42,1.03,length((uv-.5)*2.));}
    vec3 radialColor(sampler2D image,vec2 uv,vec4 region,vec2 texel,vec2 focus,float shutter,vec3 clean){
      float outer=boostEdge(uv);
      if(shutter<=.0001||outer<=0.)return clean;
      vec2 travel=(uv-focus)*region.zw*shutter*outer,base=region.xy+uv*region.zw;
      vec2 low=region.xy+texel*.5,high=region.xy+region.zw-texel*.5;
      vec3 color=clean;float weight=1.;
      for(int i=1;i<=${taps};i++){
        float t=(float(i)-.25)/float(${taps}),w=1.-.44*t;
        color+=texture2D(image,clamp(base-travel*t,low,high)).rgb*w;weight+=w;
      }
      return color/weight;
    }
  `;
}
