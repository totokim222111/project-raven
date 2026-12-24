// Light that lasts for a moment: a muzzle, a blast, an engine, a blade, a burning round.
// Whatever burns reports itself while it is drawn. The few that matter most to this eye then light the deck, the walls,
// the machines, the dust and the rain around them, all from the same short list, so nothing burns without its surroundings knowing.
import * as T from 'three';

export const FIRES=6,FIRES_LITE=2;
const at=Array.from({length:FIRES},()=>new T.Vector4(0,-9e3,0,1)),tone=Array.from({length:FIRES},()=>new T.Vector3());
export const fireUniforms={fireAt:{value:at},fireTone:{value:tone},fireCount:{value:0}};

// `lite` (headsets) reads the two strongest only. The arrays are the same, the shader takes their front part.
const list=lite=>/*glsl*/`
uniform vec4 fireAt[${lite?FIRES_LITE:FIRES}];uniform vec3 fireTone[${lite?FIRES_LITE:FIRES}];uniform int fireCount;
#define FIRE_MAX ${lite?FIRES_LITE:FIRES}
`;
const body=/*glsl*/`
// p, n: a point and its normal. r: the line of sight mirrored there. paint is what it scatters, sheen what it mirrors.
vec3 fireOn(vec3 p,vec3 n,vec3 r,vec3 paint,vec3 sheen,float rough){
  vec3 sum=vec3(0.);
  if(fireCount<1)return sum;
  float sharp=mix(110.,5.,rough);
  for(int i=0;i<FIRE_MAX;i++){
    if(i>=fireCount)break;
    vec3 L=fireAt[i].xyz-p;float d=dot(L,L),left=1.-d*fireAt[i].w;
    if(left<=0.)continue;
    L*=inversesqrt(max(d,.02));
    // Fire is wide: it reaches a little round an edge, and close to it the light stops growing.
    float fall=left*left/(1.+d*.075);
    sum+=fireTone[i]*fall*(paint*max(0.,dot(n,L)*.85+.15)+sheen*pow(max(.0001,dot(r,L)),sharp)*(.22+sharp*.020));
  }
  return sum;
}
// The same for what has no surface: rain, dust, smoke.
vec3 fireIn(vec3 p){
  vec3 sum=vec3(0.);
  for(int i=0;i<FIRE_MAX;i++){
    if(i>=fireCount)break;
    vec3 L=fireAt[i].xyz-p;float d=dot(L,L),left=max(0.,1.-d*fireAt[i].w);
    sum+=fireTone[i]*left*left/(1.+d*.075);
  }
  return sum;
}
`;
// Two shaders joined into one may both bring it along.
const once=code=>`\n#ifndef FIRE_LIGHT\n#define FIRE_LIGHT\n${code}\n#endif\n`;
export const fireShader=once(list(false)+body),fireShaderLite=once(list(true)+body);
/** Both, for a shader that is compiled either way: `name` is the define that marks the light version. */
export const fireShaderBy=name=>once(`#ifdef ${name}\n${list(true)}#else\n${list(false)}#endif\n${body}`);

const pool=[],held=[],eye=new T.Vector3(),ink=new T.Color();
/** What a blast throws on its surroundings is yellower than the flame that is seen: the hidden heart is the hottest part. */
export const blastLight=0xffb468,ownBlastLight=0xffdcaa;
let count=0;
const order=(a,b)=>b.score-a.score;
export const fires={
  get count(){return fireUniforms.fireCount.value;},
  get asked(){return count;},
  /** A new frame. (x,y,z) is where the light is judged from: the machine the player looks at. */
  begin(x,y,z){eye.set(x,y,z);count=0;for(const light of held.splice(0))this.add(...light);},
  /** For lamps on what the field moves before the frame begins: they wait for begin(). Takes what add() takes. */
  keep(...light){if(held.length<8)held.push(light);},
  /** color: hex or T.Color. power: how bright it is at its heart. reach: where it ends, in world units. */
  add(x,y,z,color,power,reach){
    if(!(power>.03)||!(reach>.5)||!Number.isFinite(x+y+z))return;
    const range=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
    if(range>reach+190)return;
    if(color?.isColor)ink.copy(color);else ink.setHex(color);
    const r=ink.r*power,g=ink.g*power,b=ink.b*power;
    // A salvo that lands in one place is one light.
    for(let i=0;i<count;i++){
      const f=pool[i],near=.20*Math.min(reach,f.reach);
      const dx=x-f.x,dy=y-f.y,dz=z-f.z;
      if(dx*dx+dy*dy+dz*dz>near*near)continue;
      const w=power/(power+f.power),k=f.power>power?f.power+.35*power:power+.35*f.power,sum=k/(power+f.power);
      f.x+=dx*w;f.y+=dy*w;f.z+=dz*w;f.r=(f.r+r)*sum;f.g=(f.g+g)*sum;f.b=(f.b+b)*sum;
      f.power=k;f.reach=Math.max(f.reach,reach);f.range=Math.min(f.range,range);
      return;
    }
    if(count>=96)return;
    const f=pool[count]??(pool[count]={});count++;
    f.x=x;f.y=y;f.z=z;f.r=r;f.g=g;f.b=b;f.power=power;f.reach=reach;f.range=range;f.score=0;
  },
  /** A beam lights from the point of it that passes nearest to the eye. */
  line(a,b,color,power,reach){
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,long=x*x+y*y+z*z;
    const t=long<1e-6?0:Math.min(1,Math.max(0,((eye.x-a.x)*x+(eye.y-a.y)*y+(eye.z-a.z)*z)/long));
    this.add(a.x+x*t,a.y+y*t,a.z+z*t,color,power,reach);
  },
  /** Hand the strongest to the shaders. A light about to lose its place has already faded, so none of them pops. */
  end(limit=FIRES,gain=1){
    const room=Math.min(FIRES,limit);
    for(let i=0;i<count;i++){const f=pool[i];f.score=f.power*f.reach/(1+(f.range/34)**2);}
    if(count>1){const used=pool.splice(0,count).sort(order);pool.unshift(...used);}
    const next=count>room?pool[room].score:0,n=Math.min(room,count);
    for(let i=0;i<n;i++){
      const f=pool[i],k=gain*Math.min(1,(f.score-next)/(f.score*.4+1e-6));
      at[i].set(f.x,f.y,f.z,1/(f.reach*f.reach));tone[i].set(f.r*k,f.g*k,f.b*k);
    }
    fireUniforms.fireCount.value=n;
  },
  clear(){count=held.length=0;fireUniforms.fireCount.value=0;}
};
