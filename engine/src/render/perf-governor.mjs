// Adaptive performance budgets for Desktop (spec-aware auto FPS) and WebXR (Quest 2 72Hz stereo relief).
// Zero per-frame heap allocations; all XR relief knobs apply symmetrically to both eyes.

const softwarePattern=/\b(?:SwiftShader|llvmpipe|Software|Microsoft Basic Render|WARP)\b/i;
const lowGpuPattern=/\b(?:Intel.*(?:HD Graphics [2-6]\d\d|UHD Graphics 6[0-2]0|GMA|Bay Trail|Cherry Trail)|Mali-G[35]\d|Adreno \(TM\) [345]\d\d)\b/i;
const highGpuPattern=/\b(?:RTX\s*(?:20[6-9]0|30[6-9]0|40[6-9]0|50[6-9]0|A\d{4}|[2-5]\d{3}\s*(?:Ti|SUPER))|GTX\s*(?:10[78]0|1660)|RX\s*(?:6[6-9]\d0|7[6-9]\d0|90[6-9]0)|Radeon\s+PRO|Apple\s+M[2-9]\s*(?:Pro|Max|Ultra)|Arc\s+(?:A7\d0|B5\d0)|Quadro\s+RTX)\b/i;
const integratedGpuPattern=/\b(?:Intel.*(?:UHD|Iris|HD Graphics|Arc.*Graphics)|Radeon\(TM\)\s+Graphics|Vega\s*[3-8]\b|GeForce\s+MX\d+|GTX\s*(?:7\d0|9\d0|1050)|Apple\s+M1\b)\b/i;

export const DESKTOP_TIERS=Object.freeze([
  Object.freeze({tier:0,name:'경량',scale:.72,floor:.62,ceil:.80,dprCap:1.0,filmMode:'direct',filmSamples:0,hbao:false,reflectMode:0,reflectScale:0,shadowMode:0,airframe:'flight',rainScale:.25,fxScale:.5,bokeh:false,skin:false}),
  Object.freeze({tier:1,name:'성능',scale:.85,floor:.72,ceil:.92,dprCap:1.15,filmMode:'lite',filmSamples:0,hbao:false,reflectMode:2,reflectScale:.30,shadowMode:0,airframe:'flight',rainScale:.55,fxScale:.75,bokeh:false,skin:true}),
  Object.freeze({tier:2,name:'균형',scale:.96,floor:.84,ceil:1.0,dprCap:1.25,filmMode:'medium',filmSamples:2,hbao:true,reflectMode:2,reflectScale:.36,shadowMode:2,airframe:'hangar',rainScale:.80,fxScale:1.0,bokeh:true,skin:true}),
  Object.freeze({tier:3,name:'최고',scale:1.0,floor:.92,ceil:1.0,dprCap:1.45,filmMode:'full',filmSamples:4,hbao:true,reflectMode:1,reflectScale:.45,shadowMode:1,airframe:'hangar',rainScale:1.0,fxScale:1.0,bokeh:true,skin:true}),
]);

export const EXPLICIT_HIGH=Object.freeze({
  tier:3,name:'높음',scale:1.0,floor:1.0,ceil:1.0,dprCap:1.65,filmMode:'full',filmSamples:4,hbao:true,
  reflectMode:1,reflectScale:.45,shadowMode:1,airframe:'hangar',rainScale:1.0,fxScale:1.0,bokeh:true,skin:true
});
export const EXPLICIT_LOW=Object.freeze({
  tier:0,name:'낮음',scale:.74,floor:.74,ceil:.74,dprCap:1.0,filmMode:'direct',filmSamples:0,hbao:false,
  reflectMode:0,reflectScale:0,shadowMode:0,airframe:'flight',rainScale:.30,fxScale:.5,bokeh:false,skin:false
});

export const XR_RELIEF_LEVELS=Object.freeze([
  Object.freeze({relief:0,foveationBoost:0,rainScale:1.0,watchCap:17200,watchClaimCap:23500,fxScale:1.0,deskInterval:.122,shadow:false}),
  Object.freeze({relief:1,foveationBoost:.15,rainScale:.55,watchCap:11500,watchClaimCap:16500,fxScale:.68,deskInterval:.20,shadow:false}),
  Object.freeze({relief:2,foveationBoost:.30,rainScale:.25,watchCap:7200,watchClaimCap:11000,fxScale:.45,deskInterval:.26,shadow:false}),
]);

export const PCVR_RELIEF_LEVELS=Object.freeze([
  Object.freeze({relief:0,foveationBoost:0,rainScale:1.0,watchCap:17200,watchClaimCap:23500,fxScale:1.0,deskInterval:.055,shadow:true}),
  Object.freeze({relief:1,foveationBoost:.10,rainScale:.80,watchCap:14000,watchClaimCap:19500,fxScale:.85,deskInterval:.085,shadow:true}),
  Object.freeze({relief:2,foveationBoost:.20,rainScale:.55,watchCap:10000,watchClaimCap:14500,fxScale:.65,deskInterval:.122,shadow:false}),
]);

export function isTouchOnly(env=globalThis){
  const mm=env?.matchMedia;
  if(typeof mm!=='function')return false;
  return Boolean(mm('(pointer: coarse)')?.matches&&!mm('(any-pointer: fine)')?.matches);
}

export function probeRendererInfo(renderer){
  let name='',maxTextureSize=4096,maxSamples=4;
  try{
    const gl=renderer?.getContext?.();
    if(gl){
      const dbg=gl.getExtension?.('WEBGL_debug_renderer_info');
      if(dbg)name=String(gl.getParameter?.(dbg.UNMASKED_RENDERER_WEBGL)||'');
      if(!name)name=String(gl.getParameter?.(gl.RENDERER)||'');
      maxTextureSize=Number(gl.getParameter?.(gl.MAX_TEXTURE_SIZE))||maxTextureSize;
      if(gl.MAX_SAMPLES!=null)maxSamples=Number(gl.getParameter?.(gl.MAX_SAMPLES))||0;
    }
    if(renderer?.capabilities){
      maxTextureSize=renderer.capabilities.maxTextureSize||maxTextureSize;
      if(renderer.capabilities.maxSamples!=null)maxSamples=renderer.capabilities.maxSamples;
    }
  }catch{}
  return {name,maxTextureSize,maxSamples};
}

export function classifyHardware(renderer,env=globalThis){
  const info=renderer&&typeof renderer.name==='string'&&!renderer.getContext?renderer:probeRendererInfo(renderer);
  const nav=env?.navigator??{};
  const cores=Number(nav.hardwareConcurrency)||4;
  const memory=Number(nav.deviceMemory)||8;
  const dpr=Number(env?.devicePixelRatio)||1;
  const touchOnly=isTouchOnly(env);
  const gpu=info.name||'';
  let tier=2;
  if(softwarePattern.test(gpu)||lowGpuPattern.test(gpu)||info.maxTextureSize<4096||info.maxSamples<2||(memory<=4&&cores<=4)){
    tier=0;
  }else if(highGpuPattern.test(gpu)&&!touchOnly){
    tier=3;
  }else if(integratedGpuPattern.test(gpu)||touchOnly||(dpr>=2&&cores<=6)){
    tier=1;
  }
  return {tier,gpu,cores,memory,dpr,touchOnly,maxTextureSize:info.maxTextureSize,maxSamples:info.maxSamples};
}

export function desktopBudget(quality,tier,scaleOverride){
  if(quality==='high')return EXPLICIT_HIGH;
  if(quality==='low')return EXPLICIT_LOW;
  const base=DESKTOP_TIERS[Math.max(0,Math.min(DESKTOP_TIERS.length-1,tier|0))];
  const scale=scaleOverride==null?base.scale:Math.max(base.floor,Math.min(base.ceil,scaleOverride));
  return scale===base.scale?base:{...base,scale};
}

function statsFromRing(ring,count,scratch){
  let sum=0;
  for(let i=0;i<count;i++){const v=ring[i];sum+=v;scratch[i]=v;}
  const view=count===scratch.length?scratch:scratch.subarray(0,count);
  view.sort();
  const p95=view[Math.min(count-1,Math.floor(count*.95))];
  return {avg:sum/count,p95};
}

// On phones keep the inexpensive scene pass. Spend available GPU time on
// pixels instead of enabling desktop shadows/reflections after a quiet stretch.
const handheld=Object.freeze({...DESKTOP_TIERS[0],handheld:true,name:'모바일',
  dprCap:1.65,scale:.84,floor:.62,ceil:1});

export class DesktopGovernor{
  constructor(renderer=null,env=globalThis){
    this.hardware=classifyHardware(renderer,env);
    this.handheld=env?.document?.documentElement?.dataset?.device==='mobile';
    this.quality='auto';
    this.tier=this.handheld?0:this.hardware.tier;
    this.scale=this.handheld?handheld.scale:DESKTOP_TIERS[this.tier].scale;
    this.budget=this.handheld?handheld:desktopBudget('auto',this.tier,this.scale);
    this.ring=new Float32Array(45);
    this.scratch=new Float32Array(45);
    this.head=0;this.count=0;
    this.clock=0;this.overTime=0;this.underTime=0;this.cooldownUntil=0;
    this.avgMs=16.67;this.p95Ms=16.67;this.fps=60;
    this.changes=0;
  }
  setQuality(quality){
    this.quality=quality;
    if(quality==='auto'){
      this.tier=this.handheld?0:this.hardware.tier;
      this.scale=this.handheld?handheld.scale:DESKTOP_TIERS[this.tier].scale;
    }else if(quality==='high'){
      this.tier=3;this.scale=EXPLICIT_HIGH.scale;
    }else{
      this.tier=0;this.scale=EXPLICIT_LOW.scale;
    }
    this.budget=this.handheld&&quality==='auto'?handheld:desktopBudget(quality,this.tier,this.scale);
    this.resetWindow();
    return this.budget;
  }
  resetWindow(){
    this.head=0;this.count=0;this.overTime=0;this.underTime=0;this.cooldownUntil=this.clock+.75;
  }
  sample(wallDt,gpuMs=null){
    if(!(wallDt>0))return false;
    if(wallDt>.5){this.overTime=0;this.underTime=0;return false;}
    const dt=Math.max(.002,Math.min(.25,wallDt));
    const ms=dt*1000;
    this.clock+=dt;
    this.ring[this.head]=ms;
    this.head=(this.head+1)%this.ring.length;
    if(this.count<this.ring.length)this.count++;
    if(this.count<10)return false;
    const {avg,p95}=statsFromRing(this.ring,this.count,this.scratch);
    this.avgMs=avg;this.p95Ms=p95;this.fps=Math.round(1000/Math.max(1,avg));
    if(this.quality!=='auto'||this.clock<this.cooldownUntil)return false;

    const load=gpuMs!=null&&Number.isFinite(gpuMs)?Math.max(gpuMs,avg*.78):avg;
    const severe=load>28||avg>34;
    const slow=load>20.5||(gpuMs!=null&&gpuMs>15.8);
    // A VSync-limited 60 Hz phone can never meet a 13.8 ms recovery gate.
    const fast=this.handheld?avg<17.6&&p95<20&&(gpuMs==null||gpuMs<12.8):
      avg<13.8&&p95<16.6&&(gpuMs==null||gpuMs<10.2);

    if(slow){
      this.overTime+=dt;this.underTime=0;
      const need=severe?.45:.85;
      if(this.overTime<need)return false;
      return this.stepDown(severe);
    }
    this.overTime=Math.max(0,this.overTime-dt*1.5);
    if(fast){
      this.underTime+=dt;
      const need=this.handheld?2.5:this.scale<DESKTOP_TIERS[this.tier].ceil-.01?3.0:4.5;
      if(this.underTime<need)return false;
      return this.stepUp(avg<12.2&&(gpuMs==null||gpuMs<8.8));
    }
    this.underTime=0;
    return false;
  }
  adjustHandheld(delta){
    const next=Math.min(handheld.ceil,Math.max(handheld.floor,+(this.scale+delta).toFixed(2)));
    this.overTime=this.underTime=0;
    if(next===this.scale)return false;
    this.scale=next;this.budget={...handheld,scale:next};
    this.cooldownUntil=this.clock+(delta<0 ? .9 : 2);
    this.changes++;
    return true;
  }
  stepDown(severe){
    if(this.handheld)return this.adjustHandheld(severe?-.12:-.06);
    const spec=DESKTOP_TIERS[this.tier];
    let nextTier=this.tier,nextScale=this.scale;
    if(severe&&this.tier>0){
      nextTier=this.tier-1;
      nextScale=DESKTOP_TIERS[nextTier].scale;
    }else if(this.scale>spec.floor+.015){
      nextScale=Math.max(spec.floor,+(this.scale-.07).toFixed(2));
    }else if(this.tier>0){
      nextTier=this.tier-1;
      nextScale=DESKTOP_TIERS[nextTier].scale;
    }else{
      nextScale=Math.max(.62,+(this.scale-.06).toFixed(2));
    }
    if(nextTier===this.tier&&Math.abs(nextScale-this.scale)<.005){
      this.overTime=0;this.cooldownUntil=this.clock+1.5;return false;
    }
    this.tier=nextTier;this.scale=nextScale;
    this.budget=desktopBudget('auto',this.tier,this.scale);
    this.overTime=0;this.underTime=0;this.cooldownUntil=this.clock+1.2;
    this.changes++;
    return true;
  }
  stepUp(strongHeadroom){
    if(this.handheld)return this.adjustHandheld(.06);
    const spec=DESKTOP_TIERS[this.tier];
    let nextTier=this.tier,nextScale=this.scale;
    if(this.scale<spec.ceil-.01){
      nextScale=Math.min(spec.ceil,+(this.scale+(strongHeadroom?.09:.05)).toFixed(2));
    }else if(strongHeadroom&&this.tier<DESKTOP_TIERS.length-1){
      nextTier=this.tier+1;
      nextScale=DESKTOP_TIERS[nextTier].floor;
    }else{
      this.underTime=0;return false;
    }
    this.tier=nextTier;this.scale=nextScale;
    this.budget=desktopBudget('auto',this.tier,this.scale);
    this.overTime=0;this.underTime=0;this.cooldownUntil=this.clock+(nextTier!==this.tier?3.5:2.0);
    this.changes++;
    return true;
  }
  readout(){
    const pct=Math.round(this.scale*100);
    return this.quality==='auto'
      ?`자동(${this.budget.name}) · ${pct}% · ${this.fps} fps`
      :`${this.budget.name} · ${pct}% · ${this.fps} fps`;
  }
}

export class XRGovernor{
  constructor(standalone=true){
    this.standalone=standalone;
    this.levels=standalone?XR_RELIEF_LEVELS:PCVR_RELIEF_LEVELS;
    this.relief=0;
    this.budget=this.levels[0];
    this.ring=new Float32Array(48);
    this.scratch=new Float32Array(48);
    this.head=0;this.count=0;
    this.clock=0;this.overTime=0;this.underTime=0;this.cooldownUntil=0;
    this.avgMs=standalone?13.89:11.11;this.p95Ms=this.avgMs;this.fps=standalone?72:90;
    this.changes=0;
  }
  setStandalone(standalone){
    const next=Boolean(standalone);
    this.standalone=next;
    this.levels=next?XR_RELIEF_LEVELS:PCVR_RELIEF_LEVELS;
    this.relief=Math.min(this.relief,this.levels.length-1);
    this.budget=this.levels[this.relief];
  }
  reset(){
    this.relief=0;this.budget=this.levels[0];
    this.head=0;this.count=0;this.overTime=0;this.underTime=0;this.cooldownUntil=this.clock+1.0;
  }
  sample(wallDt,refreshHz){
    if(!(wallDt>0))return false;
    if(wallDt>.5){this.overTime=0;this.underTime=0;return false;}
    const dt=Math.max(.002,Math.min(.25,wallDt));
    const ms=dt*1000;
    this.clock+=dt;
    this.ring[this.head]=ms;
    this.head=(this.head+1)%this.ring.length;
    if(this.count<this.ring.length)this.count++;
    if(this.count<16)return false;
    const {avg,p95}=statsFromRing(this.ring,this.count,this.scratch);
    this.avgMs=avg;this.p95Ms=p95;this.fps=Math.round(1000/Math.max(1,avg));
    if(this.clock<this.cooldownUntil)return false;

    const fallbackHz=this.standalone?72:90;
    const target=1000/Math.max(60,Math.min(120,refreshHz||fallbackHz));
    // At 72 Hz three late frames in 48 still average only 14.76 ms.
    // Respond to repeated display misses, never to a single long load.
    const full=this.count===this.ring.length;
    const tail=this.standalone&&full&&p95>target*1.50;
    const severe=avg>target*1.24;
    if(tail||avg>target*1.08){
      this.overTime+=dt;this.underTime=0;
      if(this.overTime<(tail?.36:severe?.50:.90))return false;
      if(this.relief<this.levels.length-1){
        this.relief++;this.budget=this.levels[this.relief];
        this.overTime=0;this.underTime=0;this.cooldownUntil=this.clock+1.4;
        this.changes++;return true;
      }
      this.overTime=0;this.cooldownUntil=this.clock+1.5;return false;
    }
    this.overTime=Math.max(0,this.overTime-dt*1.5);
    // A healthy, refresh-locked headset cannot average 7% faster than its display.
    // Let a stable standalone session recover gradually after the burst is over.
    const steady=this.standalone?full&&avg<=target*1.015&&this.scratch[this.count-1]<target*1.45:avg<target*.93;
    if(steady&&p95<target*1.05&&this.relief>0){
      this.underTime+=dt;
      if(this.underTime<4.5)return false;
      this.relief--;this.budget=this.levels[this.relief];
      this.overTime=0;this.underTime=0;this.cooldownUntil=this.clock+2.5;
      this.changes++;return true;
    }
    this.underTime=0;
    return false;
  }
}
