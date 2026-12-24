// Everything that blows up. The cloud itself was burnt once in a gas simulation (tools/bake_blast.py) and photographed:
// two strips that go up from a deck, one in open air. Here a strip plays on one card per blast. The strips hold how much light
// reaches the smoke from the side and from above, so every blast is lit by its own chapter and by the fires around it.
import * as T from 'three';
import {seeded} from '../engine/space.mjs';
import {uploadActive} from './instances.mjs';
import {bossCollapse} from './boss-collapse.mjs';
import {dustShader,dustUniforms,overcast} from './air-dust.mjs';
import {blastLight,fireShader,fireUniforms,fires} from './fire-light.mjs';

const capacity=72,NOWHERE=-1e4;
const tail=new T.Vector3(),tip=new T.Vector3(),jet=new T.Vector3(),eye=new T.Vector3();
const flameTint=new T.Color(0xffa04a),heart=new T.Color(blastLight),glow=new T.Color();
const hot=new T.Color(),ember=new T.Color(0xe15b23),whiteHot=new T.Color(0xffe7a1);

const names=['ground','wake','air'],folder=new URL('../../assets/flight/blast/',import.meta.url);
const blank=new T.DataTexture(new Uint8Array(4),1,1);blank.needsUpdate=true;
const strips={ground:{value:blank},wake:{value:blank},air:{value:blank},cell:{value:256}};
let held=null,wanted=null,pending=null;
/** Loads the strips: small ones for a headset and the light tiers. Safe to call as often as one likes. */
export function prepareBlasts(renderer,lean){
  const size=lean?'-m':'';if(wanted===size)return pending;
  wanted=size;
  return pending=Promise.all(names.map(name=>new T.TextureLoader(new T.LoadingManager()).loadAsync(new URL(name+size+'.webp',folder).href))).then(sheets=>{
    if(wanted!==size){for(const t of sheets)t.dispose();return;}
    for(const [i,t] of sheets.entries()){
      t.flipY=false;t.colorSpace=T.NoColorSpace;t.minFilter=T.LinearMipmapLinearFilter;t.name='blast-'+names[i];t.needsUpdate=true;
      renderer?.initTexture?.(t);strips[names[i]].value=t;
    }
    strips.cell.value=lean?128:256;
    for(const t of held??[])t.dispose();held=sheets;
  }).catch(error=>{console.warn('Blast strips:',error.message);wanted=null;});
}

const vertex=fireShader+/* glsl */`
attribute vec4 plume;
attribute vec4 flow;
attribute vec3 pigment;
attribute float deck;
varying vec2 surface;
varying vec4 shape;
varying vec3 reactor,sunlit,warm;
varying float clearance,away,lift;
uniform vec3 dustSun,fieldSun;uniform float dustPlace;
void main(){
  surface=uv*2.-1.;shape=flow;reactor=pigment;sunlit=warm=vec3(0.);lift=1.;
  if(flow.x>=4.){
    // A strip. What goes up from a deck stands upright and only leans back towards an eye that looks down on it.
    float kind=floor(flow.x-4.),open=step(1.5,kind),foot=mix(.131,.5,open);
    vec3 d=cameraPosition-plume.xyz,right=normalize(vec3(d.z+.001,0.,-d.x));
    vec3 face=normalize(vec3(d.x,d.y*mix(.55,.85,open),d.z)),up=cross(face,right);
    // No two clouds stand alike. In open air the picture is turned to any side; one on a deck leans and is broader or slimmer.
    float turn=open*(flow.y-.5)*3.6;vec3 level=right;
    right=level*cos(turn)+up*sin(turn);up=up*cos(turn)-level*sin(turn);
    float girth=mix(mix(.86,1.24,fract(flow.y*7.31)),1.,open);up+=right*(1.-open)*(fract(flow.y*3.17)-.5)*.46;
    // deck: stretches a cloud that stands on one. One in open air is told how far below it the deck lies, and thins out towards it.
    vec3 spot=plume.xyz+(right*position.x*girth+up*(uv.y-foot)*mix(deck,1.,open))*plume.w;
    lift=mix(1.,(spot.y-plume.y)/plume.w+deck,open);
    vec4 eye=viewMatrix*vec4(spot,1.);
    surface.x*=flow.z;shape.w=plume.w;away=-eye.z;clearance=smoothstep(1.8,5.2,away);
    vec3 sun=mix(fieldSun,dustSun,dustPlace);sunlit=vec3(dot(sun,right)*flow.z,dot(sun,up),dot(sun,face));
    warm=fireIn(plume.xyz+up*plume.w*.12*(1.-open))*dustPlace;
    gl_Position=projectionMatrix*eye;
    // The cloud is as deep as it is wide. Its near side lies before the card, so that is what is held against the scene.
    vec4 front=projectionMatrix*vec4(eye.xy,eye.z+min(flow.w,max(0.,away-.6)*.62),1.);
    gl_Position.z=front.z/front.w*gl_Position.w;
    return;
  }
  vec4 eye=viewMatrix*vec4(plume.xyz,1.);
  clearance=smoothstep(1.8,4.7,-eye.z);away=-eye.z;
  eye.xy+=position.xy*plume.w;
  gl_Position=projectionMatrix*eye;
}`;
const fragment=dustShader+/* glsl */`
varying vec2 surface;
varying vec4 shape;
varying vec3 reactor,sunlit,warm;
varying float clearance,away,lift;
uniform float comfort,fine,cell;
uniform sampler2D ground,wake,air;
vec4 picture(vec2 at,float i,float lod,float kind){
  vec2 uv=(vec2(mod(i,8.),floor(i*.125+.001))+vec2(at.x,1.-at.y))*.125;
  return kind<.5?textureLod(ground,uv,lod):kind<1.5?textureLod(wake,uv,lod):textureLod(air,uv,lod);
}
void main(){
  float t=shape.x,seed=shape.y,source=0.;
  vec2 slope=vec2(length(dFdx(surface)),length(dFdy(surface)))*.5*cell;
  if(t>=4.){
    float kind=floor(t-4.),age=fract(t);
    vec2 at=surface*.5+.5;
    // The tank it was burnt in had straight walls. Bending the picture a little takes them out of its outline.
    at+=(vec2(sin(at.y*6.3+seed*41.),sin(at.x*5.7+seed*23.))+.6*vec2(sin(at.y*13.7-seed*17.),sin(at.x*12.1+seed*31.)))
      *vec2(.028,kind<1.5?.008:.026)*smoothstep(.01,.18,age);
    float curl=.5,grit=.5;
    if(fine>.5){
      // The strip is sharp from afar. Up close the smallest folds are added here, and they crawl.
      vec2 q=at*shape.w*.85+seed*37.;
      curl=dustCloud(q-vec2(0.,age*5.));grit=dustCloud(q*2.9+vec2(curl*1.4,-age*9.));
      at+=(vec2(curl,grit)-.5)*vec2(.017,.013)*smoothstep(.01,.16,age);
    }
    at=clamp(at,.004,.996);
    float beat=pow(age,.47)*63.,i=floor(beat),lod=clamp(log2(max(1.,max(slope.x,slope.y))),0.,4.5);
    vec4 f=mix(picture(at,i,lod,kind),picture(at,min(63.,i+1.),lod,kind),beat-i);
    float cover=f.a;
    // Where next to nothing covers the picture its colours are worth nothing either.
    f.b*=smoothstep(.02,.14,cover);
    float bed=smoothstep(.01,.20,lift+(curl-.5)*.10);cover*=bed;f.b*=bed;
    if(cover<.008||clearance<.01)discard;
    cover*=1.-(1.-cover)*(.35+.65*age)*grit*fine;
    // Sun from the photographed side, from above, from behind the eye, and through the thin parts when it stands behind the smoke.
    float thin=(1.-cover)*min(2.4,-log(max(.02,1.-cover)))/max(cover,.10);
    float lit=max(0.,sunlit.x)*f.r+max(0.,-sunlit.x)*(1.-f.r)*.55+max(0.,sunlit.y)*f.g+max(0.,sunlit.z)*(.40+.5*f.r)+max(0.,-sunlit.z)*thin*.9;
    // Fresh soot is nearly black. It greys as it mixes with air; what a deck gives up is paler still.
    float low=kind<1.5?1.-smoothstep(.10,.42,at.y):0.;
    vec3 soot=mix(vec3(.046,.041,.038),vec3(.150,.142,.131),smoothstep(.06,.46,age)+low*.40);
    vec3 smoke=soot*dustLight(lit,f.g)*(.86+.28*curl);
    // Other fires colour it from outside. Its own one is in the picture already.
    smoke+=(soot+.02)*min(warm,vec3(1.3))*vec3(1.,.72,.50)*(.05+.40*f.g);
    // Burning gas, seen through what has already burnt.
    vec3 tint=mix(vec3(1.),reactor/max(.2,dot(reactor,vec3(.4,.45,.15))),.42);
    // White hot at first. The folds that no light reaches have burnt out already: they are the soot between the flames.
    float fold=smoothstep(.10,.62,f.g*.55+f.r*.45);
    float h=min(1.25,f.b*(.90+.22*grit)*(1.+1.15*exp(-age*23.)))*(.40+.78*fold);
    vec3 fire=vec3(.80,.070,.006)*smoothstep(.15,.50,h)+vec3(1.9,.66,.10)*smoothstep(.26,.70,h)+vec3(2.6,2.3,1.35)*smoothstep(.60,1.02,h);
    fire*=tint*comfort*(.30+.95*f.g);
    float far=dustPlace*min(.90,1.-exp(-max(0.,away-11.)*dustFog));
    cover*=clearance*mix(.84,.97,fine)*(1.-.66*smoothstep(.20,.92,age));
    vec3 sum=dustHaze(smoke*(1.-.6*f.b),away)*cover+fire*clearance*(1.-far*.7);
    source=clamp(max(cover,max(sum.r,max(sum.g,sum.b))),0.,1.);
    if(source<.006)discard;
    gl_FragColor=vec4(sum/source,cover);
  }else if(t<=-1.){
    // During a shell transfer the remaining light closes back around the live core.
    float age=-t-1.,radius=length(surface),angle=atan(surface.y,surface.x);
    float stripe=exp(-abs(radius-.78)*70.);
    float arcs=smoothstep(-.55,.35,cos(angle*3.-seed*8.+age*1.9));
    source=stripe*(.18+.82*arcs)*sin(3.14159*age)*clearance*.73*comfort;
    if(source<.009)discard;
    gl_FragColor=vec4(reactor*1.28+vec3(.10),source*.28);
  }else{
    // A flame that stands on a wreck: broad at the foot, torn into tongues that let go at the tip.
    float age=t-2.,h=surface.y*.5+.5;
    vec2 q=vec2(surface.x*1.5+seed*17.3,h*1.9-age*shape.w+seed*9.1);
    float n=dustCloud(q),wisp=dustCloud(q*2.6+vec2(n*1.4,-age*shape.w*.8));
    float torn=dustCloud(q*5.7+vec2(wisp*2.1,-age*shape.w*1.3));
    float x=surface.x+((n-.5)*1.05+(wisp-.5)*.50+(torn-.5)*.16)*h-shape.z*h*h;
    float wide=max(.004,mix(.50,.05,pow(h,.60))*(.50+.72*wisp+.28*torn)*smoothstep(.0,.16,h));
    float body=(1.-smoothstep(wide*.10,wide,abs(x)))*(1.-smoothstep(.34,.96,h+(n-.5)*.70+(torn-.5)*.22))*smoothstep(.01,.09,h);
    float k=smoothstep(0.,.10,age)*(1.-smoothstep(.70,1.,age)),heat=body*(1.18-h*.92);
    source=body*k*clearance*comfort;
    if(source<.012)discard;
    vec3 col=mix(vec3(.62,.070,.008),vec3(1.55,.43,.055),smoothstep(.08,.42,heat));
    gl_FragColor=vec4(mix(col,vec3(1.85,1.22,.50),smoothstep(.46,.95,heat)),source*.42);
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
  g.setAttribute('deck',new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage));
  const material=overcast(new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{comfort:{value:1},fine:{value:1},...strips,...dustUniforms,...fireUniforms},
    transparent:true,depthTest:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,forceSinglePass:true}),true);
  const mesh=new T.Mesh(g,material);mesh.name='reactor-fire-and-soot';mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=3;
  scene.add(mesh);return mesh;
}
function pointAt(out,shot,t,origin,floor){
  const flight=(1-Math.exp(-1.35*t))/1.35;
  return out.set(origin.x+shot.x*flight,Math.max(floor+.05,origin.y+shot.y*flight-7.8*t*t),origin.z+shot.z*flight);
}
export class ReactorBursts{
  constructor(scene){this.mesh=cloudMesh(scene);this.active=[];this.visible=[];this.licks=[];}
  prepare(renderer,lean){return prepareBlasts(renderer,lean);}
  // `at` may go on moving: the flame is held by whatever carries it.
  lick(at,size){
    if(this.licks.length>=16)return;
    const life=1.1+Math.random()*1.3;
    this.licks.push({at,x:at.x,y:at.y,z:at.z,size,age:0,life,a:(Math.random()-.5)*.5,b:3.4*life,seed:Math.random(),pigment:flameTint,deck:NOWHERE,d:0,t:2});
  }
  /** The pressure fronts still running: where in the picture, how wide, how far off, how much they bend what is seen through them. */
  waves(camera){
    const list=this.fronts??=[],{elements:m}=camera.projectionMatrix;list.length=0;
    for(const b of this.active){
      if(b.shed)continue;
      const weight=b.round?Math.min(1,Math.max(0,(b.size-1.2)/1.7)):1;
      for(const p of b.ports){
        const age=b.age-p.delay;if(age<=0||age>=.32||weight<=0)continue;
        tip.set(b.origin.x+p.x,b.origin.y+p.y,b.origin.z+p.z).applyMatrix4(camera.matrixWorldInverse);
        const far=-tip.z;if(far<4||far>200)continue;
        const radius=b.size*p.scale*(.8+19*age-20*age*age)*m[5]/(2*far);
        const power=Math.min(.012,.075*radius)*(1-age/.32)**1.5*weight;
        if(power>.0009)list.push({x:.5+.5*m[0]*tip.x/far,y:.5+.5*m[5]*tip.y/far,radius,far,power});
      }
    }
    return list.length>1?list.sort((a,b)=>b.power-a.power):list;
  }
  clear(){this.active.length=this.visible.length=this.licks.length=0;this.mesh.visible=false;this.mesh.geometry.instanceCount=0;}
  /** An ordinary round. Gives back whether it is drawn, so that nothing else has to stand in for it. */
  impact(event,range,compact,lowMotion,deck=NOWHERE){
    const size=Math.min(Math.max(.65,(event.radius??event.size??4)*.29),compact?3.1:5.4,range*(compact?.137:.31));
    if(size<.30||range>size*163)return false;
    let overlaps=0;
    for(const b of this.active){
      if(!b.round||b.age>.69)continue;
      if(++overlaps>(lowMotion?2:compact?4:8))return false;
      if(b.age<.079&&Math.hypot(event.pos.x-b.origin.x,event.pos.y-b.origin.y,event.pos.z-b.origin.z)<size*.72)return true;
    }
    this.serial=(this.serial??0)+1;
    this.ignite({id:'wake-'+this.serial,pos:event.pos,radius:size/1.92,round:true,brief:compact,
      tint:event.proximity?0xb9a2ff:event.owner==='player'?0xffcb85:0xff974b,
      floor:event.pos.y-size,deck:Number.isFinite(deck)?deck:NOWHERE},null);
    return true;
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
    // What is still loaded in a big hull goes off after the core, here and there on it.
    if(heavy&&!shed)for(let i=0;i<(mainCore?4:2);i++){
      const a=rnd()*Math.PI*2,out=e.radius*(.35+.55*rnd());
      ports.push({delay:.16+.21*i+.13*rnd(),x:Math.cos(a)*out,y:e.radius*(rnd()*1.1-.35),z:Math.sin(a)*out,scale:1,pop:e.radius*(1.3+1.0*rnd())});
    }
    const pigment=new T.Color(e.tint??collapse?.light??0xffae6b);
    // Everything that burns over a deck knows its height, a round only when it was told.
    const deck=e.deck??(e.round||!Number.isFinite(e.floor)?NOWHERE:e.floor);
    const burst={age:0,until:0,round:e.round,origin,size,ports,embers:[],shed,pigment};
    for(const port of ports){
      if(shed){port.shell={x:e.pos.x+port.x,y:e.pos.y+port.y,z:e.pos.z+port.z,seed:rnd(),a:0,b:0,pigment,deck,life:1.12};burst.until=2.2;continue;}
      // Wide enough to swallow the hull for a moment, never so wide that nobody sees it come apart.
      const wide=(port.pop??size*(e.round?5.2:mainCore?1.72:heavy?1.95:2.35))*port.scale*(.92+.20*rnd()),y=e.pos.y+port.y;
      // Close to a deck it is the deck that shapes it. Anything higher up is torn to all sides.
      const low=y-deck<wide*.16,life=(port.pop?1.5:e.round?2.1+size*.24:mainCore?4.4:heavy?3.9:3.2)*(.92+.18*rnd())*(e.brief?.62:1);
      port.film={kind:low?rnd()<.5?0:1:2,x:e.pos.x+port.x,y:low?deck-.02:Math.max(y,deck+wide*.27),z:e.pos.z+port.z,d:wide,life,
        seed:rnd(),a:0,b:wide*(low?.38:.20),pigment,deck:low?.90+.24*rnd():Math.min(9,(Math.max(y,deck+wide*.27)-deck)/wide)};
      burst.until=Math.max(burst.until,port.delay+life);
      const sparks=port.pop?5:e.round?7:mainCore?21:heavy?16:10;
      for(let i=0;i<sparks;i++){
        const a=rnd()*Math.PI*2,speed=(heavy?24:16)*(.45+rnd()*.95);
        burst.embers.push({port,x:Math.cos(a)*speed,y:5+rnd()*speed*.9,z:Math.sin(a)*speed,delay:port.delay+rnd()*.055,life:.32+rnd()*.65,width:.045+rnd()*.068});
      }
    }
    if(this.active.length>=20)this.active.shift();this.active.push(burst);
  }
  update(view,dt,compact){
    this.visible.length=0;
    if((this.active.length||wanted==null)&&view.renderer?.initTexture)prepareBlasts(view.renderer,compact);
    // Flames that keep feeding on a wreck. They stand where they were lit and die within a second or two.
    for(let i=this.licks.length-1;i>=0;i--){
      const l=this.licks[i];l.age+=dt;
      if(l.age>=l.life){this.licks.splice(i,1);continue;}
      l.t=2+l.age/l.life;l.d=l.size*(.82+.18*Math.sin(l.age*9+l.seed*20)+.25*l.age/l.life);
      l.x=l.at.x;l.y=l.at.y+l.d*.40;l.z=l.at.z;
      fires.add(l.x,l.y,l.z,flameTint,Math.min(1.5,.35+l.size*.42)*Math.sin(Math.PI*Math.min(1,l.age/l.life))*(.8+.2*Math.sin(l.age*23+l.seed*9)),7+l.size*1.5);
    }
    const u=this.mesh.material.uniforms;
    u.comfort.value=view.lowMotion?.67:view.renderer?.xr?.isPresenting?.83:1;u.fine.value=compact?0:1;
    view.camera.getWorldPosition(eye);
    const sun=dustUniforms.dustPlace.value>.5?dustUniforms.dustSun.value:dustUniforms.fieldSun.value;
    for(let i=this.active.length-1;i>=0;i--){
      const b=this.active[i],o=b.origin;b.age+=dt;
      if(b.age>b.until){this.active.splice(i,1);continue;}
      // The fire's own light: hard at first, then the slow orange of what goes on burning inside the smoke.
      const span=b.round?.62:1.7,left=1-b.age/span;
      if(left>0&&!b.shed)fires.add(o.x,o.y+b.size*(.45+.5*b.age),o.z,glow.copy(b.pigment).lerp(heart,.65),
        Math.min(17,4+b.size*2.2)*left*Math.sqrt(left)*(view.lowMotion?.45:.86+.14*Math.sin(b.age*61+b.size*9)),12+b.size*(b.round?4.6:5.6));
      const distant=compact&&((o.x-eye.x)**2+(o.y-eye.y)**2+(o.z-eye.z)**2)>(b.size*24)**2;
      for(const p of b.ports){
        const age=b.age-p.delay,shell=p.shell,f=p.film;
        if(shell&&age>0&&age<shell.life&&(!compact||p===b.ports[0])){
          const t=age/shell.life;shell.t=-1-t;shell.d=b.size*p.scale*(1.65-1.45*t);
          shell.distance=(shell.x-eye.x)**2+(shell.y-eye.y)**2+(shell.z-eye.z)**2-.04;
          this.visible.push(shell);
        }
        if(f&&age>=0&&age<f.life&&!(distant&&p!==b.ports[0])){
          const x=eye.x-f.x,y=eye.y-f.y,z=eye.z-f.z;
          // It was photographed with the light on its right. Whoever sees the sun on the other side gets it the other way round.
          if(!f.a)f.a=sun.x*z-sun.z*x<0?-1:1;
          f.t=4+f.kind+Math.min(.998,age/f.life);f.distance=x*x+y*y+z*z;
          this.visible.push(f);
        }
        if(!b.shed&&p.delay>0&&!p.lit&&age>=0){
          p.lit=true;
          if(!distant){
            jet.set(o.x+p.x,o.y+p.y,o.z+p.z);
            view.optics.emit('blast',jet,p.scale*(view.lowMotion?.55:1.32));
          }
        }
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
    for(const l of this.licks){l.distance=(l.x-eye.x)**2+(l.y-eye.y)**2+(l.z-eye.z)**2;this.visible.push(l);}
    this.visible.sort((a,b)=>b.distance-a.distance);
    const g=this.mesh.geometry;
    const n=Math.min(capacity,this.visible.length),start=this.visible.length-n;
    for(let i=0;i<n;i++){
      const l=this.visible[start+i];
      g.attributes.plume.setXYZW(i,l.x,l.y,l.z,l.d);
      g.attributes.flow.setXYZW(i,l.t,l.seed,l.a,l.b);
      g.attributes.pigment.setXYZ(i,l.pigment.r,l.pigment.g,l.pigment.b);
      g.attributes.deck.setX(i,l.deck);
    }
    g.instanceCount=n;this.mesh.visible=n>0;
    if(n)for(const name of ['plume','flow','pigment','deck'])uploadActive(g.attributes[name],n);
  }
}
