import * as T from 'three';

// Measure displacement between simulation updates so pressing the booster against a wall produces no speed blur.
export class AssaultExposure {
  constructor(){this.reset();}
  reset(){this.amount=0;this.lastTime=null;this.speed=0;this.x=this.y=this.z=0;}
  update(run,dt,enabled){
    if(!enabled||run.status!=='active'){this.reset();return 0;}
    const a=run.actor,elapsed=run.time-(this.lastTime??run.time);
    if(this.lastTime===null||elapsed<0||elapsed>.4)this.speed=0;
    else if(elapsed>0)this.speed=Math.hypot(a.x-this.x,a.y-this.y,a.z-this.z)/elapsed;
    this.x=a.x;this.y=a.y;this.z=a.z;this.lastTime=run.time;
    const chasing=run.swings?.some(s=>s?.phase==='drive');
    const target=a.ab||chasing?T.MathUtils.smoothstep(this.speed,run.frame.speed*1.05,run.frame.assaultSpeed*.96)*(a.ab?1:.64):0;
    this.amount+=(target-this.amount)*(1-Math.exp(-Math.min(.12,dt)*(target>this.amount?9:14)));
    if(target===0&&this.amount<.004)this.amount=0;
    return this.amount;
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
