import * as T from 'three';
import {seeded} from '../engine/space.mjs';
import {uploadActive} from './instances.mjs';
import {bossCollapse} from './boss-collapse.mjs';

const capacity=168;
const tail=new T.Vector3(),tip=new T.Vector3(),jet=new T.Vector3(),eye=new T.Vector3();
const hot=new T.Color(),ember=new T.Color(0xe15b23),whiteHot=new T.Color(0xffe7a1);
const vertex=/* glsl */`
attribute vec4 plume;
attribute vec4 flow;
attribute vec3 pigment;
varying vec2 surface;
varying vec4 shape;
varying vec3 reactor;
varying float clearance;
void main(){
  surface=uv*2.-1.;shape=flow;reactor=pigment;
  vec4 eye=viewMatrix*vec4(plume.xyz,1.);
  clearance=smoothstep(1.8,4.7,-eye.z);
  eye.xy+=position.xy*plume.w;
  gl_Position=projectionMatrix*eye;
}`;
const fragment=/* glsl */`
varying vec2 surface;
varying vec4 shape;
varying vec3 reactor;
varying float clearance;
uniform float comfort;
float hash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*.1031);
  a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
float noiseField(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
void main(){
  float t=shape.x,seed=shape.y;
  float source=0.;
  if(t<=-1.){
    // During a shell transfer the remaining light closes back around the live core.
    float age=-t-1.,radius=length(surface),angle=atan(surface.y,surface.x);
    float stripe=exp(-abs(radius-.78)*70.);
    float arcs=smoothstep(-.55,.35,cos(angle*3.-seed*8.+age*1.9));
    source=stripe*(.18+.82*arcs)*sin(3.14159*age)*clearance*.73*comfort;
    if(source<.009)discard;
    gl_FragColor=vec4(reactor*1.28+vec3(.10),source*.28);
  }else if(t<0.){
    // A local pressure front. Its open centre leaves the hull and the next target visible.
    float age=-t,angle=atan(surface.y,surface.x),radius=length(surface);
    // Compressed air is thin and round. It thins further as it spreads and breaks into arcs.
    float rim=.88+.004*sin(5.*angle+seed*9.);
    float shell=exp(-abs(radius-rim)*mix(70.,150.,age)),skirt=smoothstep(.45,rim,radius)*step(radius,rim)*(1.-age);
    float arc=.22+.78*pow(.5+.5*cos(angle*2.-seed*6.),2.)*(.72+.28*cos(angle*5.+seed*3.));
    float alpha=(shell*.46*arc+skirt*skirt*skirt*.085)*pow(1.-age,2.1)*clearance;
    if(alpha<.013)discard;
    source=alpha*comfort;
    gl_FragColor=vec4(mix(reactor*1.10,vec3(1.08,1.02,.94),shell),source*.54);
  }else{
  vec2 p=mat2(shape.z,-shape.w,shape.w,shape.z)*surface;
  float radius=length(p);
  if(radius>1.04||clearance<.01)discard;
  vec2 q=p*2.65+vec2(seed*23.7,seed*8.4-t*.85);
  float n=noiseField(q),fine=noiseField(q*2.16+vec2(n-t*.74,n+t*.55));
  float grit=noiseField(q*5.3+vec2(fine*1.7-t*1.1,n*1.3+t*.8));
  float edge=radius+(n-.5)*.40+(fine-.5)*.175+(grit-.5)*.075;
  float cover=1.-smoothstep(.74,.96,edge);
  if(cover<.015)discard;
  float fold=clamp((n-.40)*1.55+fine*.38+(grit-.5)*.34+.02,0.,1.);
  float sphere=sqrt(max(0.,1.-radius*radius));
  float light=clamp(.22+sphere*.4-surface.x*.22+surface.y*.26+fold*.29,0.,1.);
  vec3 smoke=mix(vec3(.032,.028,.026),vec3(.39,.38,.335),light*light);
  float heat=clamp(1.52-1.74*t-edge*.73+(fold-.55)*.93,0.,1.);
  vec3 col=mix(smoke,vec3(.47,.084,.022),smoothstep(.12,.49,heat));
  col=mix(col,vec3(1.22,.32,.044),smoothstep(.48,.72,heat));
  col=mix(col,reactor*1.50+vec3(.13,.08,.04),smoothstep(.68,.92,heat));
  col=mix(col,vec3(1.55,1.35,.86),smoothstep(.89,1.,heat));
  // Embers live deep in the folds and go out one pocket at a time.
  float pocket=smoothstep(.50+.38*t,.78+.30*t,fine*.62+grit*.38+(n-.5)*.35);
  float rimFire=pocket*smoothstep(.18,.38,t)*(1.-smoothstep(.46,.82,t))*(1.-smoothstep(.40,.84,edge));
  col+=reactor*1.26*rimFire;
  float depth=cover*smoothstep(0.,.06,t+.018)*(1.-smoothstep(.60,1.,t))*clearance;
  // Only the cooler, sooty folds absorb much of the yard behind them.
  // Bright seams keep their colour and radiance as the gas thins at the boundary.
  float burning=smoothstep(.27,.76,heat);
  float soot=depth*(.60+.29*fold)*(1.-burning);
  float flame=depth*burning*(.48+.35*fine+.23*rimFire)*comfort;
  source=soot+flame;
  gl_FragColor=vec4(col,min(.90,soot+flame*.47));
  }
  #include <colorspace_fragment>
  gl_FragColor.rgb*=source;
}`;

function cloudMesh(scene){
  const quad=new T.PlaneGeometry(1,1),g=new T.InstancedBufferGeometry();
  g.index=quad.index;g.setAttribute('position',quad.attributes.position);g.setAttribute('uv',quad.attributes.uv);
  for(const name of ['plume','flow']){
    g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage));
  }
  g.setAttribute('pigment',new T.InstancedBufferAttribute(new Uint8Array(capacity*3),3,true).setUsage(T.DynamicDrawUsage));
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{comfort:{value:1}},
    transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor});
  const mesh=new T.Mesh(g,material);mesh.name='reactor-fire-and-soot';mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=3;
  scene.add(mesh);return mesh;
}
function pointAt(out,shot,t,origin,floor){
  const flight=(1-Math.exp(-1.35*t))/1.35;
  return out.set(origin.x+shot.x*flight,Math.max(floor+.05,origin.y+shot.y*flight-7.8*t*t),origin.z+shot.z*flight);
}
export class ReactorBursts{
  constructor(scene){this.mesh=cloudMesh(scene);this.active=[];this.visible=[];}
  clear(){this.active.length=this.visible.length=0;this.mesh.visible=false;this.mesh.geometry.instanceCount=0;}
  impact(event,range,compact,lowMotion){
    const size=Math.min(Math.max(.65,(event.radius??event.size??4)*.29),compact?3.1:5.4,range*(compact?.137:.31));
    if(size<.30||range>size*163)return;
    let overlaps=0;
    for(const b of this.active){
      if(!b.round||b.age>.69)continue;
      if(++overlaps>(lowMotion?2:compact?4:8))return;
      if(b.age<.079&&Math.hypot(event.pos.x-b.origin.x,event.pos.y-b.origin.y,event.pos.z-b.origin.z)<size*.72)return;
    }
    this.serial=(this.serial??0)+1;
    this.ignite({id:'wake-'+this.serial,pos:event.pos,radius:size/1.92,round:true,
      tint:event.proximity?0xb9a2ff:event.owner==='player'?0xffcb85:0xff974b,
      floor:event.pos.y-size},null);
  }
  ignite(e,collapse=bossCollapse(e)){
    let seed=971;
    for(const c of e.id)seed=(Math.imul(seed,33)+c.charCodeAt(0))>>>0;
    // The escort captain carries the same two-point reactor as the armored bulwark.
    const mainCore=e.boss&&e.impactClass!=='warden'&&e.model!=='bulwark',heavy=e.heavy||e.boss;
    const rnd=seeded(seed),size=e.radius*(mainCore?3.12:heavy?2.52:1.92);
    const origin={...e.pos,floor:e.floor},ports=[{delay:0,x:0,y:0,z:0,scale:1}],shed=!!collapse?.shed;
    if(collapse){
      ports.length=0;
      const cos=Math.cos(e.yaw),sin=Math.sin(e.yaw);
      for(const [i,[across,up,aft]] of collapse.breaches.entries()){
        ports.push({delay:[0,.19,.43][i],x:(across*cos-aft*sin)*e.radius,y:up*e.radius,z:(across*sin+aft*cos)*e.radius,scale:[.91,.80,1.10][i]});
      }
    }else if(heavy){
      const side=rnd()<.5?-1:1,dx=Math.cos(e.yaw)*size*.30*side,dz=Math.sin(e.yaw)*size*.30*side;
      ports.push({delay:mainCore?.19:.17,x:dx,y:size*.15,z:dz,scale:mainCore?.94:.74});
      if(mainCore)ports.push({delay:.43,x:-dx,y:size*.10,z:-dz,scale:1.10});
    }
    const pigment=new T.Color(e.tint??collapse?.light??0xffae6b);
    const burst={age:0,round:e.round,origin,size,ports,lobes:[],embers:[],shed,pigment};
    for(const port of ports){
      port.shell={x:e.pos.x+port.x,y:e.pos.y+port.y,z:e.pos.z+port.z,angle:0,spin:0,seed:rnd(),pigment,
        life:e.round?.205:shed?1.12:mainCore?.59:heavy?.45:.34};
      if(shed)continue;
      const count=e.round?3:mainCore?6:heavy?5:4;
      for(let i=0;i<count;i++){
        const a=(i+rnd()*.56)*Math.PI*2/count,r=i?size*(.16+rnd()*.29):0;
        burst.lobes.push({port,delay:port.delay+(i?.028+rnd()*.13:0),life:(e.round?.68:mainCore?1.63:heavy?1.43:1.02)*(.94+rnd()*.30),
          dx:Math.cos(a)*r,dz:Math.sin(a)*r,dy:(.06+rnd()*.33)*size,radius:size*port.scale*(i?.86+rnd()*.45:1.54),
          seed:rnd(),angle:rnd()*6.28,spin:(rnd()-.5)*1.4,essential:i<2,pigment});
      }
      const sparks=e.round?7:mainCore?21:heavy?16:10;
      for(let i=0;i<sparks;i++){
        const a=rnd()*Math.PI*2,speed=(heavy?24:16)*(.45+rnd()*.95);
        burst.embers.push({port,x:Math.cos(a)*speed,y:5+rnd()*speed*.9,z:Math.sin(a)*speed,delay:port.delay+rnd()*.055,life:.32+rnd()*.65,width:.045+rnd()*.068});
      }
    }
    if(this.active.length>=12)this.active.shift();this.active.push(burst);
  }
  update(view,dt,compact){
    this.visible.length=0;
    this.mesh.material.uniforms.comfort.value=view.lowMotion?.67:view.renderer?.xr?.isPresenting?.83:1;
    view.camera.getWorldPosition(eye);
    for(let i=this.active.length-1;i>=0;i--){
      const b=this.active[i],o=b.origin;b.age+=dt;
      if(b.age>(b.round?1.08:2.65)){this.active.splice(i,1);continue;}
      const distant=compact&&((o.x-eye.x)**2+(o.y-eye.y)**2+(o.z-eye.z)**2)>(b.size*24)**2;
      for(const p of b.ports){
        const shell=p.shell,age=(b.age-p.delay)/shell.life;
        if(age>0&&age<1&&!(b.round&&compact)&&(!compact||p===b.ports[0])&&(!view.lowMotion||b.shed)){
          shell.t=b.shed?-1-age:-age;
          shell.d=b.shed?b.size*p.scale*(1.65-1.45*age):b.size*p.scale*(1.23+5.1*(1-Math.pow(1-age,2.6)));
          shell.distance=(shell.x-eye.x)**2+(shell.y-eye.y)**2+(shell.z-eye.z)**2-.04;
          this.visible.push(shell);
        }
        if(!b.shed&&p.delay>0&&!p.lit&&b.age>=p.delay){
          p.lit=true;
          if(!distant){
            jet.set(o.x+p.x,o.y+p.y,o.z+p.z);
            view.optics.emit('blast',jet,p.scale*(view.lowMotion?.55:1.32));
          }
        }
      }
      for(const l of b.lobes){
        const age=b.age-l.delay,t=age/l.life;if(t<0||t>1||(compact&&!l.essential)||(distant&&l!==b.lobes[0]))continue;
        const roll=1-Math.exp(-3.5*t);
        l.x=o.x+l.port.x+l.dx*(.34+roll);l.z=o.z+l.port.z+l.dz*(.34+roll);
        l.y=o.y+l.port.y+l.dy*roll+b.size*t*t*.60;
        l.d=l.radius*(.23+roll*1.33);l.t=t;l.distance=(l.x-eye.x)**2+(l.y-eye.y)**2+(l.z-eye.z)**2;
        this.visible.push(l);
      }
      if(distant)continue;
      for(let k=0;k<b.embers.length;k+=compact?2:1){
        const shot=b.embers[k],t=b.age-shot.delay;if(t<0||t>=shot.life)continue;
        const p=shot.port;jet.set(o.x+p.x,o.y+p.y,o.z+p.z);
        pointAt(tip,shot,t,jet,o.floor);pointAt(tail,shot,Math.max(0,t-.052),jet,o.floor);
        if(tip.y<=o.floor+.06)continue;
        hot.copy(whiteHot).lerp(b.pigment,Math.min(1,t/.15)).lerp(ember,t/shot.life);
        view.streaks.line(tail,tip,shot.width*(1-t/shot.life*.55),hot,'tracer',1-t/shot.life*.62,shot.delay);
      }
    }
    this.visible.sort((a,b)=>b.distance-a.distance);
    const g=this.mesh.geometry;
    const n=Math.min(capacity,this.visible.length),start=this.visible.length-n;
    for(let i=0;i<n;i++){
      const l=this.visible[start+i],a=l.angle+l.spin*l.t;
      g.attributes.plume.setXYZW(i,l.x,l.y,l.z,l.d);
      g.attributes.flow.setXYZW(i,l.t,l.seed,Math.cos(a),Math.sin(a));
      g.attributes.pigment.setXYZ(i,l.pigment.r,l.pigment.g,l.pigment.b);
    }
    g.instanceCount=n;this.mesh.visible=n>0;
    if(n)for(const name of ['plume','flow','pigment'])uploadActive(g.attributes[name],n);
  }
}
