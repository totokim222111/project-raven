import * as T from 'three';
import {ratio} from './sounder.mjs';
import {sequence,fieldMap} from './tide-surface.mjs';
import {middle} from './c03-rig.mjs';
import {lightIndex} from './leviathan-bed.mjs';

const finish=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
function foreshore(root,low){
  const material=new T.ShaderMaterial({
    // hull: where the axis of the car with the vault passes and how far out it is hollow. run: along it.
    uniforms:{ground:{value:fieldMap()},hull:{value:new T.Vector4(0,-9999,0,0)},run:{value:new T.Vector4(1,0,0,0)}},
    vertexShader:`
      attribute float fresh;
      varying vec3 world,face;
      varying float split;
      void main(){
        world=position;face=normal;split=fresh;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D ground;uniform vec4 hull,run;
      varying vec3 world,face;
      varying float split;
      void main(){
        vec3 q=world-hull.xyz;float along=dot(q,run.xyz);
        if(abs(along)<run.w&&length(q-run.xyz*along)<hull.w)discard;
        vec3 N=normalize(face),V=normalize(cameraPosition-world);
        vec2 uv=world.xz+world.y*vec2(.26,.59);
        vec4 f=texture2D(ground,uv*.008),fine=texture2D(ground,uv*.066);
        float stratum=sin(.67*world.y+.055*world.x+f.g*4.+fine.r);
        N=normalize(N+vec3(fine.rg-.5,f.b-.5)*.57);
        vec3 sun=normalize(vec3(.57,.31,-1.));
        float light=max(0.,dot(N,sun));
        float wet=1.-smoothstep(-2.,5.,world.y+f.r*2.);
        vec3 base=mix(vec3(.043,.029,.043),vec3(.138,.088,.073),f.r+split*.42);
        base*=.69+fine.g*.54+.13*stratum;
        vec3 col=base*(.62+light*1.58);
        float gleam=pow(max(0.,dot(reflect(-V,N),sun)),12.);
        col+=vec3(1.33,.45,.25)*gleam*(.08+.46*wet);
        col+=vec3(.46,.26,.15)*smoothstep(.36,1.,light)*split;
        float fog=1.-exp(-max(0.,length(cameraPosition-world)-14.)*.0035);
        float ray=pow(max(.0,dot(-V,sun)),9.);
        col=mix(col,vec3(.145,.094,.158)+vec3(.84,.33,.19)*ray,fog*.91);
        gl_FragColor=vec4(col,1.);
        ${finish}
      }`
  });
  const mesh=new T.Mesh(new T.BufferGeometry(),material);
  mesh.name='K17 · fractured seabed';mesh.frustumCulled=false;
  mesh.visible=false;root.add(mesh);
  let bed=null,revision=-1;
  const {hull,run}=material.uniforms;
  return (next,car)=>{
    hull.value.set(car.c.x*ratio,car.c.y*ratio,car.c.z*ratio,17*ratio);run.value.set(car.f.x,car.f.y,car.f.z,7.3*ratio);
    if(next!==bed){
      bed=next;revision=-1;
      mesh.geometry.dispose();
      const g=mesh.geometry=new T.BufferGeometry();
      g.setIndex(new T.BufferAttribute(low?lightIndex():bed.index,1));
      for(const [k,buffer,n] of [['position',bed.points,3],['normal',bed.slope,3],['fresh',bed.fresh,1]])
        g.setAttribute(k,new T.BufferAttribute(buffer,n).setUsage(T.DynamicDrawUsage));
      mesh.visible=true;
    }
    if(bed.revision===revision)return;
    revision=bed.revision;
    for(const a of Object.values(mesh.geometry.attributes))a.needsUpdate=true;
  };
}

// Periodic noise, including the derivative towards the sun. Two advected
// samples create fine billow edges without repeating a flat smoke silhouette.
function weatherMap(low){
  const n=low?128:256,rand=sequence(7416),size=n*n;
  const pixels=new Uint8Array(size*4),density=new Float32Array(size);
  const smooth=x=>x*x*(3-2*x);
  for(let k=4;k<=n/2;k*=2){
    const grid=Float32Array.from({length:k*k},()=>rand()-.5);
    const amp=.68*Math.pow(k/4,-.67);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=x*k/n,v=y*k/n,i=Math.floor(u),j=Math.floor(v),a=smooth(u-i),b=smooth(v-j);
      const l=(i+1)%k,h=j*k,w=(j+1)%k*k;
      density[y*n+x]+=amp*((1-a)*(grid[h+i]*(1-b)+grid[w+i]*b)+a*(grid[h+l]*(1-b)+grid[w+l]*b));
    }
  }
  const clip=v=>Math.max(0,Math.min(255,128+v*255));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=y*n+x,i=n/32;
    const light=density[(y+i)%n*n+(x+i)%n];
    pixels[k*4]=clip(density[k]);
    pixels[k*4+1]=clip(density[x*n+(y+n/2)%n]);
    pixels[k*4+2]=clip((density[k]-light)*2.6);
    pixels[k*4+3]=255;
  }
  const map=new T.DataTexture(pixels,n,n);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}
const cloudVertex=`
  attribute vec4 body,life;
  varying vec2 p;
  varying vec4 fade;
  void main(){
    p=position.xy*2.;
    float seed=life.x,age=life.y;
    float a=seed*39.+age*(seed-.5)*1.5;
    mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
    vec4 mv=viewMatrix*vec4(body.xyz,1.);
    vec2 offset=spin*p*body.w;
    offset.y*=life.z<.5?.82:life.z<1.5?.48:1.24;
    mv.xy+=offset;
    fade=life;
    gl_Position=projectionMatrix*mv;
  }`;
const cloudFragment=`
  varying vec2 p;varying vec4 fade;
  uniform sampler2D vapour;
  void main(){
    float age=fade.y,q=dot(p,p);
    if(q>1.) discard;
    vec2 a=vec2(fade.x*7.8,fade.x*11.3)+p*.42;
    vec3 curl=texture2D(vapour,a*.61+age*vec2(-.09,.06)).rgb;
    vec3 grain=texture2D(vapour,a+(curl.rg-.5)*.22+vec2(.29,.19)*age).rgb;
    float cloud=(curl.r*.48+grain.g*.52);
    float d=1.-q+(cloud-.55)*1.1;
    float w=smoothstep(.04,.94,d)*smoothstep(.0,.32,1.-q);
    float lit=clamp(.28+.41*grain.b+.4*curl.b-.38*cloud+.13*p.y,0.,1.);
    vec3 cool=mix(vec3(.13,.098,.132),vec3(.82,.58,.489),lit);
    vec3 dust=mix(vec3(.057,.035,.053),vec3(.54,.257,.149),lit*lit);
    vec3 col=fade.z<.5?dust:fade.z<1.5?cool:mix(cool,vec3(1.47,.91,.562),.45+grain.b*.34);
    float rim=smoothstep(.4,1.,grain.b)*smoothstep(.21,.95,q)*smoothstep(.32,.65,cloud);
    col+=vec3(1.,.56,.28)*rim*.56;
    float alpha=fade.w*w*smoothstep(0.,.074,age)*(1.-smoothstep(.25,1.,age));
    gl_FragColor=vec4(col,alpha);
    ${finish}
  }`;
const spallVertex=`
  attribute vec4 body,life;
  varying vec3 col;
  vec3 rotateAxis(vec3 v,vec3 axis,float angle){
    float s=sin(angle),c=cos(angle);
    return v*c+cross(axis,v)*s+axis*dot(axis,v)*(1.-c);
  }
  void main(){
    float seed=life.x;
    vec3 R=normalize(vec3(sin(seed*121.),.71,cos(seed*93.)));
    vec3 v=position*vec3(.58+.31*seed,.27+seed*.48,1.);
    v.x+=v.y*(seed-.5);v.z+=v.x*.26;
    v*=.82+.39*fract(sin(dot(position,vec3(13.,17.,23.))+seed*71.)*47.);
    float a=seed*27.+life.y*(4.+seed*16.);
    vec3 n=rotateAxis(normal,R,a);
    vec3 pos=body.xyz+rotateAxis(v,R,a)*body.w;
    float s=max(0.,dot(n,vec3(.57,.48,-.66)));
    float edge=pow(1.-abs(dot(n,normalize(cameraPosition-pos))),3.);
    col=vec3(.048,.029,.04)+vec3(.38,.2,.085)*(s*s+edge*.42);
    col*=.48+seed;
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`;
const glintVertex=`
  attribute vec4 body,life;
  varying vec3 col;
  void main(){
    vec4 mv=viewMatrix*vec4(body.xyz,1.);
    vec3 vel=mat3(viewMatrix)*life.xyz;
    vec2 ray=normalize(vel.xy+vec2(.0001));
    mv.xy+=vec2(-ray.y,ray.x)*position.x*body.w+
           ray*position.y*min(13.,length(vel.xy)*.075);
    col=vec3(1.82,1.07,.67)*life.w;
    gl_Position=projectionMatrix*mv;
  }`;
const solid=`
  varying vec3 col;
  void main(){
    gl_FragColor=vec4(col,1.);
    ${finish}
  }`;

// A fixed pool per material. Compact the living instances at render time.
// No lifetime allocations, sorting of individual draw calls or screen overlays.
function pool(root,label,count,source,vertexShader,fragmentShader,map){
  const g=new T.InstancedBufferGeometry().copy(source);
  source.dispose();
  const attr=()=>new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage);
  const body=attr(),life=attr();
  g.setAttribute('body',body);g.setAttribute('life',life);
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,depthWrite:!map,transparent:!!map,
    uniforms:map?{vapour:{value:map}}:{}});
  const mesh=new T.Mesh(g,material);
  mesh.name=label;mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=map?4:0;
  root.add(mesh);
  const points=Array.from({length:count},()=>({active:false}));
  let cursor=0;
  function emit(x,y,z,vx,vy,vz,r,age,seed,mode=0,opacity=1){
    const a=points[cursor];cursor=(cursor+1)%count;
    a.x=x;a.y=y;a.z=z;a.vx=vx;a.vy=vy;a.vz=vz;
    a.scale=r;a.seed=seed;a.elapsed=0;a.life=age;a.mode=mode;a.alpha=opacity;a.active=true;
  }
  function draw(glint=false){
    let k=0;
    for(const a of points)if(a.active){
      const t=a.elapsed/a.life;
      body.setXYZW(k,a.x,a.y,a.z,a.scale*(map ? .5+Math.sqrt(t)*1.33 : 1));
      if(glint)life.setXYZW(k,a.vx,a.vy,a.vz,a.alpha*(1.-t));
      else life.setXYZW(k,a.seed,t,a.mode,a.alpha);
      k++;
    }
    mesh.visible=k>0;g.instanceCount=k;
    if(k)for(const at of [life,body]){
      at.clearUpdateRanges();at.addUpdateRange(0,k*4);at.needsUpdate=true;
    }
  }
  return {points,emit,draw,clear(){for(const a of points)a.active=false;}};
}

export {weatherMap,cloudVertex,cloudFragment,spallVertex,solid,pool};
export function buildSurge(root,low){
  const surface=foreshore(root,low),map=weatherMap(low);
  const cloud=pool(root,'C03 · undertow',low?112:320,new T.PlaneGeometry(),cloudVertex,cloudFragment,map);
  const rock=pool(root,'C03 · spall',low?205:710,new T.IcosahedronGeometry(1),spallVertex,solid);
  const spray=pool(root,'C03 · salt rain',low?340:1100,new T.PlaneGeometry(),glintVertex,solid);
  const heights=new Float32Array(32),xs=new Float32Array(32),zs=new Float32Array(32);
  let rand=sequence(),last=-1,previousBed,strike;
  function eject(bed,p,k,rise,force){
    const along=(k===0?.18+.28*rand():rand()-.5)*(p.s1-p.s0);
    const cy=(p.c.y+p.f.y*along)*ratio;
    const radius=p.r*ratio;
    const a=k===0?Math.PI*(rand()*1.27-.14):Math.PI*(.17+.63*rand());
    const dx=Math.cos(a),dz=Math.sin(a);
    const reach=Math.sqrt(Math.max(0,radius**2-(cy-7)**2))+7+rand()*18;
    const x=(p.c.x+p.f.x*along)*ratio+dx*reach,z=Math.min(-147,(p.c.z+p.f.z*along)*ratio+dz*reach);
    const y=Math.max(.4,bed.height(x,z)+2);
    const speed=(rise?1:.72)*(.69+.31*force);
    const push=(rise?30:48)*(.55+rand())*speed;
    const vx=dx*push,vz=dz*push;
    const power=rand(),jet=speed*(53+power*87);
    if(rand()<.68){
      const steam=rand()<.29?2:0;
      cloud.emit(x,y,z,vx*.54,jet*(steam?.45:.22),vz*.62,14+rand()*21,2.2+rand()*2.5,rand(),steam,steam?.64:.91);
    }
    if(rand()<.51)cloud.emit(x,y,z,vx*1.5,3+rand()*6,vz*1.18,34+rand()*40,4.2+rand()*2.7,rand(),1,.6);
    const pieces=low?3:6;
    for(let j=0;j<pieces;j++){
      const w=j===0?2.2+rand()*5.8:.31+rand()**3*2.44;
      rock.emit(x+rand()*9-4,y,z+rand()*8-4,vx+rand()*25-12,jet*(.48+rand()*.6),vz+rand()*17-8,w,5,rand());
    }
    for(let j=0;j<(low?6:12);j++){
      spray.emit(x+rand()*13-6,y,z+rand()*10-5,vx*1.13+rand()*21-10,jet*(.69+rand()*.61),vz*1.12+rand()*12-6,.37+rand()*.87,1+rand()*1.64,rand(),0,.73+rand()*.72);
    }
  }
  function fall(batch,dt,bed,heavy){
    for(const p of batch.points)if(p.active){
      p.elapsed+=dt;
      p.x+=p.vx*dt;p.y+=(p.vy-34*dt)*dt;p.z+=p.vz*dt;
      if(p.z> -134){p.z=-134;p.vz=-Math.abs(p.vz)*.24;}
      p.vy-=68*dt;
      const ground=Math.max(-2,bed.height(p.x,p.z));
      if(p.y<ground||p.elapsed>=p.life){
        if(heavy&&p.scale>3.1&&p.vy<0)
          cloud.emit(p.x,ground+1,p.z,p.vx*.36,6+rand()*12,p.vz*.32,5+p.scale*1.9,.9+rand(),rand(),ground<0?2:0,.74);
        p.active=false;
      }
    }
  }
  function update(bed,frames,t,tow){
    if(!bed)return;
    surface(bed,frames[middle]);
    const reset=previousBed!==bed||t<last||t-last>.75;
    if(reset){
      last=t;previousBed=bed;rand=sequence(761);strike=null;
      rock.clear();spray.clear();cloud.clear();
      for(let k=0;k<frames.length;k++){
        const p=frames[k].c;heights[k]=p.y*ratio;xs[k]=p.x*ratio;zs[k]=p.z*ratio;
      }
      rock.draw();spray.draw();cloud.draw();
      return;
    }
    const dt=t-last;
    if(dt<1/90-.00001)return;
    last=t;
    for(const a of cloud.points)if(a.active){
      a.elapsed+=dt;
      if(a.elapsed>=a.life){a.active=false;continue;}
      const drag=Math.exp(-dt*(a.mode===1?.61:.97));
      a.x+=(a.vx+6)*dt;a.y+=(a.vy+2)*dt;a.z=Math.min(-133,a.z+a.vz*dt);
      a.vx*=drag;a.vy*=drag;a.vz*=drag;
    }
    fall(rock,dt,bed,true);fall(spray,dt,bed,false);
    const hit=bed.impact;
    if(hit&&hit!==strike&&t-hit.at<.3){
      strike=hit;
      // A crown of ballistic fans springs from the actual drill crossing.
      const count=low?14:32;
      for(let i=0;i<count;i++){
        const a=(i+rand()*.66)*Math.PI*2/count,dx=Math.cos(a),dz=Math.sin(a);
        const r=51+rand()*52,x=hit.x+r*dx,z=Math.min(-149,hit.z+r*dz);
        const y=Math.max(2,bed.height(x,z)+4);
        const speed=52+rand()*63;
        const vx=dx*speed+hit.dx*33,vz=dz*speed+hit.dz*28,up=(hit.rise?1:.85)*(72+rand()*85);
        cloud.emit(x,y,z,vx*.47,up*.44,vz*.59,27+rand()*27,2.4+rand()*2.4,rand(),0,.91);
        cloud.emit(x,y,z,vx*.98,5+rand()*15,vz,44+rand()*29,3+rand()*2,rand(),1,.77);
        for(let j=1;j<=3;j++)cloud.emit(x+dx*j*7,y+j*9,z+dz*j*5,vx*.57,up*(.54+j*.07),vz*.57,19-j*2,1.44+rand()*.61,rand(),2,.55);
        for(let j=0;j<8;j++)rock.emit(x+rand()*8,y,z,vx+rand()*23-11,up*(.58+.49*rand()),vz+rand()*16-8,j===0?4+rand()*6:.64+rand()**3*3,5.5,rand());
        for(let j=0;j<14;j++)spray.emit(x+rand()*12,y,z,vx+rand()*35-16,up*(.65+rand()*.48),vz,.41+rand()*.91,1.8+rand(),rand(),0,1.32);
      }
    }
    for(let k=0;k<frames.length;k++){
      const p=frames[k],y=p.c.y*ratio,radius=p.r*ratio;
      const x=p.c.x*ratio,z=p.c.z*ratio;
      const drag=Math.hypot(x-xs[k],z-zs[k])/dt;xs[k]=x;zs[k]=z;
      const speed=(y-heights[k])/dt;heights[k]=y;
      if(p.film||Math.abs(p.c.x*ratio)>570||p.c.z*ratio< -595||Math.abs(y-7)>radius+21)continue;
      const scrape=Math.max(0,1-Math.abs(y-7)/(radius+8))*Math.min(.39,(drag-14)/240);
      const energy=Math.min(1,Math.max(0,(Math.abs(speed)-12)/94,scrape));
      if(energy>0){
        const freq=(k===0?42:10)*energy*(low?.56:1);
        const bursts=Math.floor(Math.min(.12,dt)*freq+rand());
        for(let m=0;m<bursts;m++)eject(bed,p,k,speed>0,energy);
      }else if(tow.progress<1&&rand()<dt*.82){
        const x=p.c.x*ratio+(rand()-.5)*70,z=Math.min(-153,p.c.z*ratio+radius+14);
        cloud.emit(x,Math.max(0,bed.height(x,z)),z,9,4,7,48,4.6,rand(),1,.41);
      }
    }
    cloud.draw();spray.draw(true);rock.draw();
  }
  return {update,dispose(){map.dispose();}};
}

